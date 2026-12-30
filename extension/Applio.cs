using Microsoft.Win32;
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MyVLibrary
{
    /// <summary>
    /// The voices the player has in Applio (github.com/IAHispano/Applio), a program that turns one voice into another.
    /// A Windows voice reads the title and Applio, without its window, changes it into the chosen one. Everything
    /// happens on this computer. Applio's folder is only read: what is made is kept in the extension's own.
    /// </summary>
    internal static class Applio
    {
        public const string Prefix = "applio:";
        private const long MostKept = 200L * 1024 * 1024;
        private static readonly TimeSpan Rest = TimeSpan.FromMinutes(4), GetReady = TimeSpan.FromSeconds(60), OneTitle = TimeSpan.FromSeconds(150);

        public class Model
        {
            /* what the page sends back: where it is, from the folder of the voices */
            public string Id;
            public string Name;
            public string Pth;
            public string Index;
        }

        // ---------- where it is ----------

        private static string Python(string root) => Path.Combine(root, "data", "runtime", ".venv", "Scripts", "python.exe");
        private static string Runner(string root) => Path.Combine(root, "app", "backend", "python", "inference", "runtime.py");

        public static bool IsRoot(string dir)
        {
            try { return !string.IsNullOrEmpty(dir) && File.Exists(Python(dir)) && File.Exists(Runner(dir)); }
            catch { return false; }
        }

        /// <summary>The folder chosen by the player, the one Windows says it was installed in, or the usual one; null if none is right.</summary>
        public static string Find(string chosen)
        {
            if (!string.IsNullOrEmpty(chosen))
            {
                if (IsRoot(chosen)) return chosen;
                try { var inside = Path.Combine(chosen, "Applio"); if (IsRoot(inside)) return inside; } catch (ArgumentException) { }
            }

            foreach (var hive in new[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
            {
                try
                {
                    using (var root = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
                    using (var k = root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Applio"))
                    {
                        var dir = (k?.GetValue("InstallLocation") as string)?.Trim().Trim('"');
                        if (IsRoot(dir)) return dir;
                    }
                }
                catch { /* not allowed to look: the usual folder */ }
            }

            var usual = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Applio");
            return IsRoot(usual) ? usual : null;
        }

        [DataContract]
        private class Config
        {
            [DataMember] public string logs_dir { get; set; }
        }

        /// <summary>The voices, one folder each with its .pth (and its .index, if it has one).</summary>
        public static List<Model> Models(string root)
        {
            var list = new List<Model>();
            if (root == null) return list;
            var home = Path.Combine(root, "data", "runtime", "logs");
            try
            {
                var other = Read<Config>(File.ReadAllBytes(Path.Combine(root, "data", "config.json")))?.logs_dir;
                if (!string.IsNullOrWhiteSpace(other) && Directory.Exists(other)) home = other;
            }
            catch { /* its settings cannot be read: the usual folder */ }

            if (!Directory.Exists(home)) return list;
            foreach (var dir in new[] { home }.Concat(Directory.GetDirectories(home)))
            {
                string[] pths, indexes;
                try
                {
                    pths = Directory.GetFiles(dir, "*.pth");
                    indexes = Directory.GetFiles(dir, "*.index");
                }
                catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { continue; }

                foreach (var pth in pths)
                {
                    var name = Path.GetFileNameWithoutExtension(pth);
                    /* halves of a voice still being trained */
                    if (name.StartsWith("G_", StringComparison.Ordinal) || name.StartsWith("D_", StringComparison.Ordinal) || new FileInfo(pth).Length == 0) continue;
                    var index = indexes.FirstOrDefault(i => string.Equals(Path.GetFileNameWithoutExtension(i), name, StringComparison.OrdinalIgnoreCase));
                    if (index == null && dir != home && pths.Length == 1) index = indexes.FirstOrDefault();
                    list.Add(new Model { Id = Prefix + (dir == home ? "" : Path.GetFileName(dir) + "/") + Path.GetFileName(pth), Name = name.Replace('_', ' ').Trim(), Pth = pth, Index = index ?? "" });
                }
            }

            return list.OrderBy(m => m.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
        }

        // ---------- saying it ----------

        private static readonly SemaphoreSlim turn = new SemaphoreSlim(1, 1);

        /// <summary>The sentence in that voice (WAV): the one kept from before, or a new one. tone: semitones up or down.</summary>
        public static async Task<byte[]> Say(string root, string own, Model model, string text, int tone)
        {
            var reader = NewVoice.Reader();
            var key = Key(model.Pth, Stamp(model.Pth), Stamp(model.Index), tone.ToString(), reader?.Name ?? "", text);
            var kept = Path.Combine(own, "voices", key + ".wav");
            var ready = Kept(kept);
            if (ready != null) return ready;

            await turn.WaitAsync().ConfigureAwait(false);
            try
            {
                ready = Kept(kept);
                if (ready != null) return ready;
                Directory.CreateDirectory(Path.Combine(own, "voices"));
                var plain = reader == null ? null : await reader.Say(text).ConfigureAwait(false);
                if (plain == null) plain = await Voice.Say(text, "").ConfigureAwait(false);
                if (plain == null) return null;

                string from = Path.Combine(own, "from.wav"), to = Path.Combine(own, "to.wav");
                File.WriteAllBytes(from, plain);
                File.Delete(to);
                await Convert(root, own, new Order
                {
                    command = "infer",
                    inputPath = from,
                    outputPath = to,
                    @params = new Settings { pthPath = model.Pth, indexPath = model.Index, pitch = tone }
                }).ConfigureAwait(false);
                if (!File.Exists(to) || new FileInfo(to).Length < 1000) return null;
                File.Move(to, kept);
                try { File.Delete(from); } catch (IOException) { }
                Tidy(Path.Combine(own, "voices"));
                return File.ReadAllBytes(kept);
            }
            finally
            {
                turn.Release();
            }
        }

        private static byte[] Kept(string file)
        {
            try
            {
                if (!File.Exists(file)) return null;
                File.SetLastWriteTimeUtc(file, DateTime.UtcNow);
                return File.ReadAllBytes(file);
            }
            catch (IOException) { return null; }
        }

        private static string Stamp(string file)
        {
            if (string.IsNullOrEmpty(file)) return "";
            var i = new FileInfo(file);
            return i.Exists ? i.Length + "|" + i.LastWriteTimeUtc.Ticks : "";
        }

        private static string Key(params string[] parts)
        {
            using (var sha = SHA1.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(string.Join("\n", parts)))).Replace("-", "").ToLowerInvariant();
        }

        /* the titles not heard for longest go when there are too many */
        private static void Tidy(string dir)
        {
            try
            {
                var all = new DirectoryInfo(dir).GetFiles("*.wav").OrderByDescending(f => f.LastWriteTimeUtc).ToList();
                long sum = 0;
                foreach (var f in all) { sum += f.Length; if (sum > MostKept) f.Delete(); }
            }
            catch (IOException) { }
        }

        // ---------- Applio at work: a program without a window that takes one order per line ----------

        [DataContract]
        private class Settings
        {
            [DataMember] public string pthPath { get; set; }
            [DataMember] public string indexPath { get; set; }
            [DataMember] public int pitch { get; set; }
            [DataMember] public double indexRate { get; set; } = .75;
            [DataMember] public double protect { get; set; } = .5;
            [DataMember] public string f0Method { get; set; } = "rmvpe";
            [DataMember] public string embedderModel { get; set; } = "contentvec";
            [DataMember] public string exportFormat { get; set; } = "WAV";
        }

        [DataContract]
        private class Order
        {
            [DataMember] public string command { get; set; }
            [DataMember] public string id { get; set; }
            [DataMember] public string inputPath { get; set; }
            [DataMember] public string outputPath { get; set; }
            [DataMember] public Settings @params { get; set; }
        }

        [DataContract]
        private class Answer
        {
            [DataMember] public string type { get; set; }
            [DataMember] public string id { get; set; }
            [DataMember] public string error { get; set; }
        }

        private static readonly object gate = new object();
        private static Process worker;
        private static string workerRoot;
        private static TaskCompletionSource<bool> started, done;
        private static string doing;
        private static int orders;
        private static Timer rest;

        private static async Task Convert(string root, string own, Order order)
        {
            Task<bool> up, answer;
            Process p;
            lock (gate)
            {
                rest?.Change(Timeout.Infinite, Timeout.Infinite);
                if (worker != null && workerRoot != root) StopNow();
                if (worker == null) Launch(root, own);
                p = worker;
                up = started.Task;
                done = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                answer = done.Task;
                doing = order.id = "mvl" + ++orders;
            }

            try
            {
                await Within(up, GetReady).ConfigureAwait(false);
                var line = Encoding.UTF8.GetBytes(Write(order) + "\n");
                await p.StandardInput.BaseStream.WriteAsync(line, 0, line.Length).ConfigureAwait(false);
                await p.StandardInput.BaseStream.FlushAsync().ConfigureAwait(false);
                await Within(answer, OneTitle).ConfigureAwait(false);
            }
            catch (TimeoutException)
            {
                Stop();
                throw;
            }
            finally
            {
                lock (gate) if (worker != null)
                {
                    if (rest == null) rest = new Timer(_ => Stop());
                    rest.Change(Rest, Timeout.InfiniteTimeSpan);
                }
            }
        }

        private static async Task Within(Task<bool> work, TimeSpan limit)
        {
            if (await Task.WhenAny(work, Task.Delay(limit)).ConfigureAwait(false) != work) throw new TimeoutException("Applio no ha contestado a tiempo");
            await work.ConfigureAwait(false);
        }

        private static void Launch(string root, string own)
        {
            var info = new ProcessStartInfo(Python(root), "-B \"" + Runner(root) + "\" worker")
            {
                WorkingDirectory = Path.Combine(root, "data", "runtime"),
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8
            };
            /* nothing is written in Applio's folder, and nothing is asked of the internet */
            var env = info.EnvironmentVariables;
            env.Remove("PYTHONHOME");
            env.Remove("PYTHONPATH");
            env["PYTHONDONTWRITEBYTECODE"] = "1";
            env["PYTHONUTF8"] = "1";
            env["APPLIO_BACKEND_ROOT"] = Path.Combine(root, "app", "backend", "applio");
            env["HF_HUB_OFFLINE"] = "1";
            env["TRANSFORMERS_OFFLINE"] = "1";
            env["NUMBA_CACHE_DIR"] = Seed(Path.Combine(root, "data", "cache", "numba"), Path.Combine(own, "numba"));
            env["LIBROSA_CACHE_DIR"] = Folder(Path.Combine(own, "librosa"));
            env["TORCHINDUCTOR_CACHE_DIR"] = Folder(Path.Combine(own, "torch"));

            var p = new Process { StartInfo = info, EnableRaisingEvents = true };
            var up = started = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            var last = "";
            p.OutputDataReceived += (s, e) =>
            {
                if (string.IsNullOrEmpty(e.Data)) return;
                Answer a = null;
                try { if (e.Data[0] == '{') a = Read<Answer>(Encoding.UTF8.GetBytes(e.Data)); } catch (SerializationException) { }
                if (a == null) { last = e.Data; return; }
                if (a.type == "ready") up.TrySetResult(true);
                else if (a.type == "done" || a.type == "error")
                    lock (gate) if (a.id == null || a.id == doing)
                    {
                        if (a.type == "done") done?.TrySetResult(true);
                        else done?.TrySetException(new InvalidOperationException("Applio: " + a.error));
                    }
            };
            p.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) last = e.Data; };
            p.Exited += (s, e) => Gone(p, up, last);
            p.Start();
            worker = p;
            workerRoot = root;
            p.BeginOutputReadLine();
            p.BeginErrorReadLine();
        }

        private static void Gone(Process p, TaskCompletionSource<bool> up, string last)
        {
            var why = new InvalidOperationException("Applio se ha cerrado" + (last.Length > 0 ? ": " + last : ""));
            up.TrySetException(why);
            /* nobody may be waiting for it any more */
            up.Task.ContinueWith(t => t.Exception, TaskContinuationOptions.OnlyOnFaulted);
            lock (gate)
            {
                if (worker != p) return;
                worker = null;
                done?.TrySetException(why);
                done?.Task.ContinueWith(t => t.Exception, TaskContinuationOptions.OnlyOnFaulted);
            }
        }

        /// <summary>Lets go of the graphics card: after a while without titles, when a game starts and when Playnite closes.</summary>
        public static void Stop()
        {
            lock (gate) StopNow();
        }

        private static void StopNow()
        {
            var p = worker;
            if (p == null) return;
            worker = null;
            var why = new OperationCanceledException("Applio ya no hace falta");
            started?.TrySetException(why);
            started?.Task.ContinueWith(t => t.Exception, TaskContinuationOptions.OnlyOnFaulted);
            done?.TrySetException(why);
            done?.Task.ContinueWith(t => t.Exception, TaskContinuationOptions.OnlyOnFaulted);
            try { p.StandardInput.Close(); } catch { /* it had already closed */ }
            try { if (!p.HasExited) p.Kill(); } catch { /* it had already closed */ }
        }

        // ---------- small things ----------

        private static string Folder(string dir)
        {
            Directory.CreateDirectory(dir);
            return dir;
        }

        /* what Applio has already worked out for this computer, so that the first title does not take minutes */
        private static string Seed(string from, string to)
        {
            if (Directory.Exists(to)) return to;
            Directory.CreateDirectory(to);
            try
            {
                foreach (var f in Directory.Exists(from) ? Directory.GetFiles(from, "*", SearchOption.AllDirectories) : new string[0])
                {
                    var copy = to + f.Substring(from.Length);
                    Directory.CreateDirectory(Path.GetDirectoryName(copy));
                    File.Copy(f, copy, true);
                }
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { /* it will be worked out again */ }
            return to;
        }

        private static T Read<T>(byte[] json) where T : class
        {
            using (var s = new MemoryStream(json)) return new DataContractJsonSerializer(typeof(T)).ReadObject(s) as T;
        }

        private static string Write<T>(T what)
        {
            using (var s = new MemoryStream())
            {
                new DataContractJsonSerializer(typeof(T)).WriteObject(s, what);
                return Encoding.UTF8.GetString(s.ToArray());
            }
        }
    }

    /// <summary>
    /// The newer voices of Windows 10 and 11, more than the ones older programs see. Reached by name, because the
    /// extension is built for .NET Framework and would otherwise need more files with it.
    /// </summary>
    internal sealed class NewVoice
    {
        private static readonly Type Synth = Get("Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType=WindowsRuntime");
        private static readonly Type Sound = Get("Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media, ContentType=WindowsRuntime");
        private readonly object info;

        public string Name { get; }
        public string Lang { get; }
        private bool Man { get; }

        private NewVoice(object info)
        {
            this.info = info;
            Name = (string)Prop(info, "DisplayName") ?? "";
            Lang = (string)Prop(info, "Language") ?? "";
            Man = Prop(info, "Gender")?.ToString() == "Male";
        }

        private static Type Get(string name)
        {
            try { return Type.GetType(name, false); }
            catch { return null; /* a Windows without them */ }
        }

        private static object Prop(object o, string name) => o.GetType().GetProperty(name)?.GetValue(o);

        /// <summary>
        /// Who reads for Applio: the voice chosen in Windows or, if it is a woman's, a man's of the same language, as
        /// a deep voice changes into most others better. Null: there are none.
        /// </summary>
        public static NewVoice Reader()
        {
            try
            {
                if (Synth == null || Sound == null) return null;
                var own = Synth.GetProperty("DefaultVoice").GetValue(null);
                var first = own == null ? null : new NewVoice(own);
                if (first != null && first.Man) return first;
                var all = ((IEnumerable)Synth.GetProperty("AllVoices").GetValue(null)).Cast<object>().Select(v => new NewVoice(v)).ToList();
                return all.FirstOrDefault(v => v.Man && first != null && Tongue(v.Lang) == Tongue(first.Lang)) ?? first ?? all.FirstOrDefault();
            }
            catch { return null; }
        }

        private static string Tongue(string lang) => lang.Split('-')[0].ToLowerInvariant();

        /// <summary>The sentence as a sound file (WAV), or null.</summary>
        public async Task<byte[]> Say(string text)
        {
            object synth = null;
            try
            {
                synth = Activator.CreateInstance(Synth);
                Synth.GetProperty("Voice").SetValue(synth, info);
                var asking = Synth.GetMethod("SynthesizeTextToStreamAsync").Invoke(synth, new object[] { text });
                var bridge = Assembly.Load("System.Runtime.WindowsRuntime, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089");
                var asTask = bridge.GetType("System.WindowsRuntimeSystemExtensions").GetMethods().First(m => m.Name == "AsTask" && m.GetParameters().Length == 1 && m.GetParameters()[0].ParameterType.Name == "IAsyncOperation`1");
                var task = (Task)asTask.MakeGenericMethod(Sound).Invoke(null, new[] { asking });
                await task.ConfigureAwait(false);
                var asStream = bridge.GetType("System.IO.WindowsRuntimeStreamExtensions").GetMethods().First(m => m.Name == "AsStreamForRead" && m.GetParameters().Length == 1);
                using (var s = (Stream)asStream.Invoke(null, new[] { Prop(task, "Result") }))
                using (var wav = new MemoryStream())
                {
                    s.CopyTo(wav);
                    return wav.Length > 100 ? wav.ToArray() : null;
                }
            }
            catch { return null; /* the older voices are tried next */ }
            finally
            {
                (synth as IDisposable)?.Dispose();
            }
        }
    }
}
