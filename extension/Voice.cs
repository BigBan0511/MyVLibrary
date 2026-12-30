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
            OnUi(() => host.Post(new Dictionary<string, object> { ["type"] = "voices", ["list"] = list }));
        });

        /// <summary>id: which question this answers; name: the voice; data: what to say.</summary>
        private void Speak(ShelfHost host, PageMessage m)
        {
            var text = (m.data ?? "").Trim();
            if (text.Length > LongestSentence) text = text.Substring(0, LongestSentence);
            Task.Run(async () =>
            {
                byte[] wav = null;
                try { if (text.Length > 0) wav = await Voice.Say(text, m.name).ConfigureAwait(false); }
                catch (Exception e) { logger.Warn(e, "MyVLibrary: la voz de Windows no ha podido hablar"); }
                OnUi(() => host.Post(new Dictionary<string, object> { ["type"] = "spoken", ["id"] = m.id, ["wav"] = wav == null ? null : Convert.ToBase64String(wav) }));
            });
        }
    }
}
