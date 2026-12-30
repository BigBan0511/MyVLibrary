using Playnite.SDK;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Speech.Synthesis;
using System.Threading;
using System.Threading.Tasks;

namespace MyVLibrary
{
    /// <summary>
    /// The voice of the talking shell: the text-to-speech voices installed in Windows. Playnite is a 32-bit program,
    /// so the older voices many people keep (Loquendo's among them) are here too, unlike in the page's own browser.
    /// Nothing leaves the computer.
    /// </summary>
    internal static class Voice
    {
        public class Item
        {
            /* only for one of Applio's; the Windows ones go by their name */
            public string id { get; set; }
            public string name { get; set; }
            public string lang { get; set; }
            public bool loq { get; set; }
            public bool def { get; set; }
        }

        /* the voices are asked one at a time: some engines do not like company */
        private static readonly SemaphoreSlim turn = new SemaphoreSlim(1, 1);

        public static async Task<List<Item>> List()
        {
            await turn.WaitAsync().ConfigureAwait(false);
            try
            {
                using (var s = new SpeechSynthesizer())
                {
                    var own = "";
                    try { own = s.Voice?.Name ?? ""; } catch { /* no voice at all */ }
                    return s.GetInstalledVoices().Where(v => v.Enabled).Select(v => v.VoiceInfo).Select(v => new Item
                    {
                        name = v.Name,
                        lang = v.Culture?.Name ?? "",
                        loq = Loquendo(v),
                        def = v.Name == own
                    }).ToList();
                }
            }
            finally
            {
                turn.Release();
            }
        }

        private static bool Loquendo(VoiceInfo v)
        {
            bool Is(string s) => s != null && s.IndexOf("loquendo", StringComparison.OrdinalIgnoreCase) >= 0;
            return Is(v.Name) || Is(v.Description) || Is(v.Id) || (v.AdditionalInfo?.Values.Any(Is) ?? false);
        }

        /// <summary>The sentence as a sound file (WAV), or null when there is nobody to say it.</summary>
        public static async Task<byte[]> Say(string text, string voice)
        {
            await turn.WaitAsync().ConfigureAwait(false);
            try
            {
                using (var s = new SpeechSynthesizer())
                using (var wav = new MemoryStream())
                {
                    /* a voice that has been uninstalled since: the one Windows uses */
                    if (!string.IsNullOrEmpty(voice)) try { s.SelectVoice(voice); } catch (ArgumentException) { }
                    /* a little slower, to be understood; one of Loquendo's speaks as it always has */
                    s.Rate = Loquendo(s.Voice) ? 0 : -1;
                    s.SetOutputToWaveStream(wav);
                    s.Speak(text);
                    s.SetOutputToNull();
                    return wav.Length > 100 ? wav.ToArray() : null;
                }
            }
            finally
            {
                turn.Release();
            }
        }
    }

    public partial class LibraryBridge
    {
        private const int LongestSentence = 300;

        private void SendVoices(ShelfHost host) => Task.Run(async () =>
        {
            var list = new List<Voice.Item>();
            try { list = await Voice.List().ConfigureAwait(false); }
            catch (Exception e) { logger.Warn(e, "MyVLibrary: no se han podido leer las voces de Windows"); }
            var applio = false;
            try
            {
                var root = Applio.Find(plugin.Settings.ApplioFolder);
                applio = root != null;
                if (applio)
                {
                    var lang = NewVoice.Reader()?.Lang ?? list.FirstOrDefault(v => v.def)?.lang ?? "";
                    list.AddRange(Applio.Models(root).Select(v => new Voice.Item { id = v.Id, name = v.Name, lang = lang }));
                }
            }
            catch (Exception e) { logger.Warn(e, "MyVLibrary: no se han podido leer las voces de Applio"); }
            OnUi(() => host.Post(new Dictionary<string, object> { ["type"] = "voices", ["list"] = list, ["applio"] = applio }));
        });

        /// <summary>The player shows where Applio is, when it has not been found on its own.</summary>
        private void ApplioAction(ShelfHost host, PageMessage m)
        {
            if (m.act != "pick") return;
            string dir;
            try { dir = api.Dialogs.SelectFolder(); }
            catch (Exception e)
            {
                logger.Warn(e, "MyVLibrary: no se ha podido abrir el diálogo de la carpeta");
                Notice(host, Loc.S("No se ha podido abrir la ventana para elegir la carpeta.", "Could not open the window to choose the folder."));
                return;
            }

            if (string.IsNullOrEmpty(dir)) return;
            var root = Applio.IsRoot(dir) ? dir : Applio.IsRoot(Path.Combine(dir, "Applio")) ? Path.Combine(dir, "Applio") : null;
            if (root == null)
            {
                Notice(host, Loc.S("En esa carpeta no está Applio, o aún no has terminado de instalarlo (ábrelo una vez).", "Applio is not in that folder, or its installation is not finished (open it once)."));
                return;
            }

            plugin.Settings.ApplioFolder = root;
            plugin.SavePluginSettings(plugin.Settings);
            SendVoices(host);
        }

        private byte[] SayWithApplio(string id, string text, int tone)
        {
            var root = Applio.Find(plugin.Settings.ApplioFolder);
            var model = Applio.Models(root).FirstOrDefault(v => v.Id == id);
            if (model == null) return null;
            var own = Path.Combine(plugin.GetPluginUserDataPath(), "cache", "applio");
            return Applio.Say(root, own, model, text, Math.Max(-24, Math.Min(24, tone))).GetAwaiter().GetResult();
        }

        /// <summary>id: which question this answers; name: the voice; data: what to say; tone: for one of Applio's, how much higher or lower.</summary>
        private void Speak(ShelfHost host, PageMessage m)
        {
            var text = (m.data ?? "").Trim();
            if (text.Length > LongestSentence) text = text.Substring(0, LongestSentence);
            Task.Run(async () =>
            {
                byte[] wav = null;
                var failed = false;
                var applio = m.name != null && m.name.StartsWith(Applio.Prefix, StringComparison.Ordinal);
                try { if (text.Length > 0) wav = applio ? SayWithApplio(m.name, text, m.tone ?? 0) : await Voice.Say(text, m.name).ConfigureAwait(false); }
                catch (OperationCanceledException) { /* a game has started, or Playnite is closing */ }
                catch (Exception e) { failed = true; logger.Warn(e, applio ? "MyVLibrary: la voz de Applio no ha podido hablar" : "MyVLibrary: la voz de Windows no ha podido hablar"); }
                OnUi(() => host.Post(new Dictionary<string, object> { ["type"] = "spoken", ["id"] = m.id, ["wav"] = wav == null ? null : Convert.ToBase64String(wav), ["failed"] = failed }));
            });
        }
    }
}
