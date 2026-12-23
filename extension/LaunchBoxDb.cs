using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Xml;

namespace MyVLibrary
{
    /// <summary>
    /// LaunchBox's games database (free, with no account): which pictures of each game it has (front, back, spine,
    /// full wraparound, disc and cartridge label), found by the game's name and platform, and the pictures themselves.
    /// The whole database comes as one zip that LaunchBox puts up every day (Metadata.zip, about 110 MB). It is
    /// downloaded the first time it is needed and boiled down to a small index of only what is used here (names,
    /// platforms, years and picture file names); the zip itself is not kept. Nothing here depends on Playnite.
    /// </summary>
    internal sealed class LaunchBoxDb
    {
        internal static string ZipUrl = "https://gamesdb.launchbox-app.com/Metadata.zip";
        internal static string ImageUrl = "https://images.launchbox-app.com/";

        /* written into the index: an index made by another version is made again */
        private const int IndexVersion = 1;
        private const string IndexFile = "index.bin";

        /* the kinds of picture kept, as LaunchBox names them, and the part of the case each one is for */
        private static readonly string[] TypeNames = { "", "Box - Front", "Box - Front - Reconstructed", "Box - Back", "Box - Back - Reconstructed", "Box - Spine", "Box - Full", "Disc", "Cart - Front" };
        private static readonly string[] TypeKinds = { "", "front", "front", "back", "back", "spine", "full", "disc", "disc" };

        private readonly string dir;
        /* (the folder it keeps its files in: the other places' lists go beside them) */
        internal string Dir => dir;
        private readonly object gate = new object();
        private Index index;
        private Task loading;
        private DateTime lastUse;
        private Timer idle;

        public LaunchBoxDb(string dir)
        {
            this.dir = dir;
        }

        /// <summary>What is going on: being downloaded or indexed (and how far along), and what is there already.</summary>
        public sealed class State
        {
            public string Busy;
            public double Progress;
            public string Error;
            public bool Ready;
            public DateTime? Date;
            public int Games;
        }

        private readonly State state = new State();

        public State Status()
        {
            lock (gate)
            {
                var s = new State { Busy = state.Busy, Progress = state.Progress, Error = state.Error, Ready = index != null || File.Exists(Path.Combine(dir, IndexFile)) };
                var ix = index;
                if (ix != null)
                {
                    s.Date = ix.Date;
                    s.Games = ix.Games.Length;
                }
                else if (s.Ready)
                {
                    try
                    {
                        s.Date = File.GetLastWriteTimeUtc(Path.Combine(dir, IndexFile));
                    }
                    catch
                    {
                    }
                }

                return s;
            }
        }

        // ---------- what is kept of the database ----------

        private struct Img
        {
            public byte Type;
            public byte Ext;
            public ushort Region;
            public Guid File;
            /* a file name that is not a GUID with an extension (none so far, but just in case) */
            public string Other;
        }

        private sealed class Game
        {
            public long Id;
            public ushort Platform;
            public short Year;
            public string Name;
            public string[] Alts;
            public string Key;
            public string[] AltKeys;
            public Img[] Images;
        }

        private sealed class Index
        {
            public DateTime Date;
            public string ETag;
            public string[] Platforms;
            public string[] Regions;
            public Game[] Games;
            public Dictionary<string, List<Game>> ByKey;
            public Dictionary<string, int> PlatformByKey;
        }

        private static readonly string[] Exts = { "", ".jpg", ".png", ".jpeg", ".webp", ".gif" };

        private static string FileOf(Img i) => i.Other ?? (i.File.ToString("D") + Exts[i.Ext]);

        // ---------- getting it ready ----------

        /// <summary>
        /// The index, made if there is none (downloading the database) or remade when asked to. progress gets what is
        /// being done ("download", "index") and how far along it is (0 to 1).
        /// </summary>
        public Task EnsureAsync(bool refresh, Action<string, double> progress, CancellationToken ct)
        {
            Task t;
            lock (gate)
            {
                lastUse = DateTime.UtcNow;
                if (!refresh && index != null) return Task.FromResult(0);
                if (loading == null)
                {
                    state.Error = null;
                    /* (the index is in place before the task is over: whoever waits for it finds it there) */
                    loading = Task.Run(() =>
                    {
                        try
                        {
                            var ix = Load(refresh, progress, ct);
                            lock (gate) index = ix;
                        }
                        catch (Exception e)
                        {
                            lock (gate) state.Error = e is OperationCanceledException ? "cancelled" : e.GetBaseException().Message;
                            throw;
                        }
                        finally
                        {
                            lock (gate)
                            {
                                state.Busy = null;
                                loading = null;
                            }
                        }
                    });
                }

                t = loading;
            }

            KeepAlive();
            return t;
        }

        private void Report(Action<string, double> progress, string what, double k)
        {
            lock (gate)
            {
                state.Busy = what;
                state.Progress = k;
            }

            progress?.Invoke(what, k);
        }

        private Index Load(bool refresh, Action<string, double> progress, CancellationToken ct)
        {
            Directory.CreateDirectory(dir);
            var file = Path.Combine(dir, IndexFile);
            if (!refresh && File.Exists(file))
            {
                try
                {
                    return ReadIndex(file);
                }
                catch (Exception)
                {
                    // made by another version, or cut short: it is made again
                }
            }

            var zip = Path.Combine(dir, "Metadata.zip");
            string etag;
            try
            {
                etag = Download(zip, progress, ct);
                var ix = Build(zip, etag, progress, ct);
                WriteIndex(file + ".part", ix);
                if (File.Exists(file)) File.Delete(file);
                File.Move(file + ".part", file);
                /* reading the whole database leaves a few hundred MB behind that only the index needed: let them go now */
                GC.Collect();
                return ix;
            }
            finally
            {
                try
                {
                    if (File.Exists(zip)) File.Delete(zip);
                    if (File.Exists(zip + ".part")) File.Delete(zip + ".part");
                }
                catch
                {
                }
            }
        }

        internal static HttpClient NewClient(TimeSpan timeout)
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            var http = new HttpClient { Timeout = timeout };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Playnite MyVLibrary");
            return http;
        }

        private string Download(string zip, Action<string, double> progress, CancellationToken ct)
        {
            Report(progress, "download", 0);
            using (var http = NewClient(TimeSpan.FromMinutes(30)))
            using (var res = http.GetAsync(ZipUrl, HttpCompletionOption.ResponseHeadersRead, ct).GetAwaiter().GetResult())
            {
                res.EnsureSuccessStatusCode();
                var total = res.Content.Headers.ContentLength ?? 110L * 1024 * 1024;
                using (var input = res.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                using (var output = File.Create(zip + ".part"))
                {
                    var buffer = new byte[256 * 1024];
                    long got = 0, shown = 0;
                    int read;
                    while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        ct.ThrowIfCancellationRequested();
                        output.Write(buffer, 0, read);
                        got += read;
                        if (got - shown > 2 * 1024 * 1024)
                        {
                            shown = got;
                            Report(progress, "download", Math.Min(.999, (double)got / total));
                        }
                    }
                }

                if (File.Exists(zip)) File.Delete(zip);
                File.Move(zip + ".part", zip);
                return res.Headers.ETag?.Tag;
            }
        }

        /// <summary>Counts what is read through it, to say how far along the reading is.</summary>
        private sealed class Counting : Stream
        {
            private readonly Stream inner;
            public long Count;
            public Counting(Stream inner) { this.inner = inner; }
            public override bool CanRead => true;
            public override bool CanSeek => false;
            public override bool CanWrite => false;
            public override long Length => throw new NotSupportedException();
            public override long Position { get => Count; set => throw new NotSupportedException(); }
            public override void Flush() { }
            public override int Read(byte[] buffer, int offset, int count) { var n = inner.Read(buffer, offset, count); Count += n; return n; }
            public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
            public override void SetLength(long value) => throw new NotSupportedException();
            public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
            protected override void Dispose(bool disposing) { if (disposing) inner.Dispose(); base.Dispose(disposing); }
        }

        private static readonly HashSet<string> Fields = new HashSet<string> { "DatabaseID", "Name", "Platform", "ReleaseYear", "ReleaseDate", "AlternateName", "FileName", "Type", "Region" };

        /// <summary>Reads Metadata.xml from the zip, keeping only the games that have some picture of the kinds used here.</summary>
        private Index Build(string zip, string etag, Action<string, double> progress, CancellationToken ct)
        {
            Report(progress, "index", 0);
            var platforms = new List<string>();
            var platformAt = new Dictionary<string, int>(StringComparer.Ordinal);
            var regions = new List<string> { "" };
            var regionAt = new Dictionary<string, int>(StringComparer.Ordinal) { [""] = 0 };
            var types = new Dictionary<string, byte>(StringComparer.OrdinalIgnoreCase);
            for (var t = 1; t < TypeNames.Length; t++) types[TypeNames[t]] = (byte)t;

            var games = new Dictionary<long, Game>();
            var alts = new Dictionary<long, List<string>>();
            var images = new Dictionary<long, List<Img>>();
            var date = DateTime.UtcNow;

            using (var archive = ZipFile.OpenRead(zip))
            {
                var entry = archive.Entries.FirstOrDefault(e => string.Equals(e.Name, "Metadata.xml", StringComparison.OrdinalIgnoreCase));
                if (entry == null) throw new InvalidDataException("Metadata.xml is not in the zip");
                date = entry.LastWriteTime.UtcDateTime;
                var total = Math.Max(1, entry.Length);
                using (var raw = new Counting(entry.Open()))
                {
                    /* the file has character references to control characters here and there, which XML does not allow:
                       they are let through rather than stopping the whole reading */
                    var settings = new XmlReaderSettings { CheckCharacters = false, DtdProcessing = DtdProcessing.Ignore, IgnoreWhitespace = true, IgnoreComments = true, IgnoreProcessingInstructions = true };
                    using (var r = XmlReader.Create(raw, settings))
                    {
                        var f = new Dictionary<string, string>(StringComparer.Ordinal);
                        long shown = 0;
                        r.MoveToContent();
                        while (!r.EOF)
                        {
                            if (r.NodeType != XmlNodeType.Element || r.Depth != 1)
                            {
                                r.Read();
                                continue;
                            }

                            var kind = r.LocalName;
                            if (kind != "Game" && kind != "GameAlternateName" && kind != "GameImage")
                            {
                                r.Skip();
                                continue;
                            }

                            ReadRecord(r, f);
                            if (raw.Count - shown > 4 * 1024 * 1024)
                            {
                                shown = raw.Count;
                                ct.ThrowIfCancellationRequested();
                                Report(progress, "index", Math.Min(.99, (double)raw.Count / total));
                            }

                            if (!f.TryGetValue("DatabaseID", out var sid) || !long.TryParse(sid, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) || id == 0) continue;
                            if (kind == "Game")
                            {
                                f.TryGetValue("Name", out var name);
                                if (string.IsNullOrWhiteSpace(name)) continue;
                                f.TryGetValue("Platform", out var plat);
                                plat = (plat ?? "").Trim();
                                if (!platformAt.TryGetValue(plat, out var pi))
                                {
                                    pi = platforms.Count;
                                    platforms.Add(plat);
                                    platformAt[plat] = pi;
                                }

                                short year = 0;
                                if (f.TryGetValue("ReleaseYear", out var sy) && short.TryParse(sy, NumberStyles.Integer, CultureInfo.InvariantCulture, out var y)) year = y;
                                else if (f.TryGetValue("ReleaseDate", out var sd) && sd != null && sd.Length >= 4 && short.TryParse(sd.Substring(0, 4), NumberStyles.Integer, CultureInfo.InvariantCulture, out var y2)) year = y2;
                                games[id] = new Game { Id = id, Platform = (ushort)pi, Year = year, Name = name.Trim() };
                            }
                            else if (kind == "GameAlternateName")
                            {
                                if (!f.TryGetValue("AlternateName", out var alt) || string.IsNullOrWhiteSpace(alt)) continue;
                                if (!alts.TryGetValue(id, out var list)) alts[id] = list = new List<string>(2);
                                list.Add(alt.Trim());
                            }
                            else
                            {
                                if (!f.TryGetValue("Type", out var type) || type == null || !types.TryGetValue(type.Trim(), out var tc)) continue;
                                if (!f.TryGetValue("FileName", out var fn) || string.IsNullOrWhiteSpace(fn)) continue;
                                f.TryGetValue("Region", out var reg);
                                reg = (reg ?? "").Trim();
                                if (!regionAt.TryGetValue(reg, out var ri))
                                {
                                    ri = regions.Count;
                                    regions.Add(reg);
                                    regionAt[reg] = ri;
                                }

                                var img = new Img { Type = tc, Region = (ushort)ri };
                                fn = fn.Trim();
                                var dot = fn.LastIndexOf('.');
                                var ext = dot > 0 ? Array.IndexOf(Exts, fn.Substring(dot).ToLowerInvariant()) : -1;
                                if (ext > 0 && Guid.TryParseExact(fn.Substring(0, dot), "D", out var g))
                                {
                                    img.File = g;
                                    img.Ext = (byte)ext;
                                }
                                else img.Other = fn;

                                if (!images.TryGetValue(id, out var list)) images[id] = list = new List<Img>(4);
                                list.Add(img);
                            }
                        }
                    }
                }
            }

            var kept = new List<Game>();
            foreach (var g in games.Values)
            {
                if (!images.TryGetValue(g.Id, out var list)) continue;
                g.Images = list.ToArray();
                g.Alts = alts.TryGetValue(g.Id, out var a) ? a.Where(x => !string.Equals(x, g.Name, StringComparison.OrdinalIgnoreCase)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray() : new string[0];
                kept.Add(g);
            }

            var ix = new Index { Date = date, ETag = etag, Platforms = platforms.ToArray(), Regions = regions.ToArray(), Games = kept.OrderBy(g => g.Id).ToArray() };
            Keys(ix);
            Report(progress, "index", 1);
            return ix;
        }

        /// <summary>One record's own fields (only those used here), leaving the reader just past its end.</summary>
        private static void ReadRecord(XmlReader r, Dictionary<string, string> f)
        {
            f.Clear();
            if (r.IsEmptyElement)
            {
                r.Read();
                return;
            }

            var depth = r.Depth;
            r.Read();
            while (!r.EOF && !(r.Depth == depth && r.NodeType == XmlNodeType.EndElement))
            {
                if (r.NodeType == XmlNodeType.Element && r.Depth == depth + 1)
                {
                    var n = r.LocalName;
                    if (Fields.Contains(n) && !r.IsEmptyElement) f[n] = r.ReadElementContentAsString();
                    else r.Skip();
                }
                else r.Read();
            }

            r.Read();
        }

        private static void Keys(Index ix)
        {
            ix.ByKey = new Dictionary<string, List<Game>>(StringComparer.Ordinal);
            void add(string k, Game g)
            {
                if (string.IsNullOrEmpty(k)) return;
                if (!ix.ByKey.TryGetValue(k, out var l)) ix.ByKey[k] = l = new List<Game>(1);
                if (!l.Contains(g)) l.Add(g);
            }

            foreach (var g in ix.Games)
            {
                g.Key = Key(g.Name);
                g.AltKeys = g.Alts.Select(Key).Where(k => k.Length > 0 && k != g.Key).Distinct().ToArray();
                add(g.Key, g);
                foreach (var k in g.AltKeys) add(k, g);
            }

            ix.PlatformByKey = new Dictionary<string, int>(StringComparer.Ordinal);
            for (var i = 0; i < ix.Platforms.Length; i++)
            {
                var k = PlatformKey(ix.Platforms[i]);
                if (k.Length > 0 && !ix.PlatformByKey.ContainsKey(k)) ix.PlatformByKey[k] = i;
            }
        }

        // ---------- the index on disk ----------

        private static void WriteIndex(string file, Index ix)
        {
            using (var w = new BinaryWriter(new BufferedStream(File.Create(file), 1 << 16), Encoding.UTF8))
            {
                w.Write(0x424C564D); // "MVLB"
                w.Write(IndexVersion);
                w.Write(ix.Date.ToBinary());
                w.Write(ix.ETag ?? "");
                w.Write(ix.Platforms.Length);
                foreach (var p in ix.Platforms) w.Write(p);
                w.Write(ix.Regions.Length);
                foreach (var p in ix.Regions) w.Write(p);
                w.Write(ix.Games.Length);
                foreach (var g in ix.Games)
                {
                    w.Write(g.Id);
                    w.Write(g.Platform);
                    w.Write(g.Year);
                    w.Write(g.Name);
                    w.Write((byte)Math.Min(255, g.Alts.Length));
                    foreach (var a in g.Alts.Take(255)) w.Write(a);
                    w.Write((ushort)Math.Min(65535, g.Images.Length));
                    foreach (var i in g.Images.Take(65535))
                    {
                        w.Write(i.Type);
                        w.Write(i.Region);
                        w.Write(i.Other == null ? i.Ext : (byte)0);
                        if (i.Other == null) w.Write(i.File.ToByteArray());
                        else w.Write(i.Other);
                    }
                }
            }
        }

        private static Index ReadIndex(string file)
        {
            using (var r = new BinaryReader(new BufferedStream(File.OpenRead(file), 1 << 16), Encoding.UTF8))
            {
                if (r.ReadInt32() != 0x424C564D || r.ReadInt32() != IndexVersion) throw new InvalidDataException("index");
                var ix = new Index { Date = DateTime.FromBinary(r.ReadInt64()), ETag = r.ReadString() };
                ix.Platforms = new string[r.ReadInt32()];
                for (var i = 0; i < ix.Platforms.Length; i++) ix.Platforms[i] = r.ReadString();
                ix.Regions = new string[r.ReadInt32()];
                for (var i = 0; i < ix.Regions.Length; i++) ix.Regions[i] = r.ReadString();
                ix.Games = new Game[r.ReadInt32()];
                for (var n = 0; n < ix.Games.Length; n++)
                {
                    var g = new Game { Id = r.ReadInt64(), Platform = r.ReadUInt16(), Year = r.ReadInt16(), Name = r.ReadString() };
                    g.Alts = new string[r.ReadByte()];
                    for (var i = 0; i < g.Alts.Length; i++) g.Alts[i] = r.ReadString();
                    g.Images = new Img[r.ReadUInt16()];
                    for (var i = 0; i < g.Images.Length; i++)
                    {
                        var img = new Img { Type = r.ReadByte(), Region = r.ReadUInt16(), Ext = r.ReadByte() };
                        if (img.Ext > 0) img.File = new Guid(r.ReadBytes(16));
                        else img.Other = r.ReadString();
                        if (img.Type >= TypeNames.Length || img.Ext >= Exts.Length) throw new InvalidDataException("index");
                        g.Images[i] = img;
                    }

                    ix.Games[n] = g;
                }

                Keys(ix);
                return ix;
            }
        }

        /* the index takes some memory: it is let go after a while unused, and read again from disk when needed */
        private void KeepAlive()
        {
            lock (gate)
            {
                if (idle != null) return;
                idle = new Timer(_ =>
                {
                    lock (gate)
                    {
                        if (loading != null || DateTime.UtcNow - lastUse < TimeSpan.FromMinutes(10)) return;
                        index = null;
                        idle?.Dispose();
                        idle = null;
                    }
                }, null, TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(5));
            }
        }

        // ---------- names ----------

        private static readonly Regex Brackets = new Regex(@"\([^)]*\)|\[[^\]]*\]", RegexOptions.Compiled);
        private static readonly Regex NonWord = new Regex(@"[^a-z0-9]+", RegexOptions.Compiled);
        private static readonly Dictionary<string, string> Roman = new Dictionary<string, string>
        {
            ["ii"] = "2", ["iii"] = "3", ["iv"] = "4", ["v"] = "5", ["vi"] = "6", ["vii"] = "7", ["viii"] = "8", ["ix"] = "9", ["x"] = "10",
            ["xi"] = "11", ["xii"] = "12", ["xiii"] = "13", ["xiv"] = "14", ["xv"] = "15", ["xvi"] = "16"
        };

        /// <summary>
        /// A name as it is compared: without accents, brackets, punctuation or a leading "The", with "&amp;" as "and" and
        /// Roman numbers as figures ("Final Fantasy VII" and "Final Fantasy 7" are the same game).
        /// </summary>
        internal static string Key(string name)
        {
            if (string.IsNullOrWhiteSpace(name)) return "";
            var s = Brackets.Replace(name, " ").Normalize(NormalizationForm.FormD);
            var b = new StringBuilder(s.Length);
            foreach (var ch in s)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark) continue;
                b.Append(ch);
            }

            s = b.ToString().ToLowerInvariant().Replace("&", " and ").Replace("'", "").Replace("’", "");
            s = NonWord.Replace(s, " ").Trim();
            if (s.EndsWith(" the")) s = s.Substring(0, s.Length - 4);
            var words = s.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).Select(w => Roman.TryGetValue(w, out var n) ? n : w).ToList();
            if (words.Count > 1 && words[0] == "the") words.RemoveAt(0);
            return string.Join(" ", words);
        }

        /* the main title alone: "Ratchet & Clank: Going Commando" → "ratchet and clank" */
        private static readonly Regex Subtitle = new Regex(@"\s*(:| - | – | — ).*$", RegexOptions.Compiled);
        internal static string MainKey(string name) => string.IsNullOrWhiteSpace(name) ? "" : Key(Subtitle.Replace(Brackets.Replace(name, " "), ""));

        internal static string PlatformKey(string name) => NonWord.Replace((name ?? "").ToLowerInvariant(), "");

        /* Playnite's platforms (by their specification id) and what LaunchBox calls them */
        private static readonly Dictionary<string, string[]> PlatformNames = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["pc_windows"] = new[] { "Windows", "Windows 3.X" },
            ["pc_dos"] = new[] { "MS-DOS" },
            ["pc_linux"] = new[] { "Linux" },
            ["macintosh"] = new[] { "Apple Mac OS" },
            ["sony_playstation"] = new[] { "Sony Playstation" },
            ["sony_playstation2"] = new[] { "Sony Playstation 2" },
            ["sony_playstation3"] = new[] { "Sony Playstation 3" },
            ["sony_playstation4"] = new[] { "Sony Playstation 4" },
            ["sony_playstation5"] = new[] { "Sony Playstation 5" },
            ["sony_psp"] = new[] { "Sony PSP", "Sony PSP Minis" },
            ["sony_vita"] = new[] { "Sony Playstation Vita" },
            ["nintendo_nes"] = new[] { "Nintendo Entertainment System", "Nintendo Famicom" },
            ["nintendo_famicom_disk"] = new[] { "Nintendo Famicom Disk System" },
            ["nintendo_super_nes"] = new[] { "Super Nintendo Entertainment System", "Nintendo Super Famicom" },
            ["nintendo_64"] = new[] { "Nintendo 64", "Nintendo 64DD" },
            ["nintendo_gamecube"] = new[] { "Nintendo GameCube" },
            ["nintendo_wii"] = new[] { "Nintendo Wii" },
            ["nintendo_wiiu"] = new[] { "Nintendo Wii U" },
            ["nintendo_switch"] = new[] { "Nintendo Switch" },
            ["nintendo_switch2"] = new[] { "Nintendo Switch 2" },
            ["nintendo_gameboy"] = new[] { "Nintendo Game Boy" },
            ["nintendo_gameboycolor"] = new[] { "Nintendo Game Boy Color" },
            ["nintendo_gameboyadvance"] = new[] { "Nintendo Game Boy Advance" },
            ["nintendo_ds"] = new[] { "Nintendo DS" },
            ["nintendo_dsi"] = new[] { "Nintendo DSi", "Nintendo DS" },
            ["nintendo_3ds"] = new[] { "Nintendo 3DS" },
            ["nintendo_virtualboy"] = new[] { "Nintendo Virtual Boy" },
            ["sega_genesis"] = new[] { "Sega Genesis", "Sega Mega Drive" },
            ["sega_mastersystem"] = new[] { "Sega Master System" },
            ["sega_gamegear"] = new[] { "Sega Game Gear" },
            ["sega_saturn"] = new[] { "Sega Saturn" },
            ["sega_dreamcast"] = new[] { "Sega Dreamcast" },
            ["sega_cd"] = new[] { "Sega CD", "Sega Mega-CD" },
            ["sega_32x"] = new[] { "Sega 32X" },
            ["sega_sg1000"] = new[] { "Sega SG-1000" },
            ["xbox"] = new[] { "Microsoft Xbox" },
            ["xbox360"] = new[] { "Microsoft Xbox 360" },
            ["xbox_one"] = new[] { "Microsoft Xbox One" },
            ["xbox_series"] = new[] { "Microsoft Xbox Series X/S" },
            ["atari_2600"] = new[] { "Atari 2600" },
            ["atari_5200"] = new[] { "Atari 5200" },
            ["atari_7800"] = new[] { "Atari 7800" },
            ["atari_jaguar"] = new[] { "Atari Jaguar", "Atari Jaguar CD" },
            ["atari_lynx"] = new[] { "Atari Lynx" },
            ["atari_st"] = new[] { "Atari ST" },
            ["atari_8bit"] = new[] { "Atari 800", "Atari XEGS" },
            ["nec_turbografx_16"] = new[] { "NEC TurboGrafx-16", "NEC PC Engine" },
            ["nec_turbografx_cd"] = new[] { "NEC TurboGrafx-CD", "NEC PC Engine-CD" },
            ["nec_supergrafx"] = new[] { "NEC PC Engine SuperGrafx" },
            ["nec_pcfx"] = new[] { "NEC PC-FX" },
            ["snk_neogeo_aes"] = new[] { "SNK Neo Geo AES", "SNK Neo Geo MVS" },
            ["snk_neogeo_cd"] = new[] { "SNK Neo Geo CD" },
            ["snk_neogeopocket"] = new[] { "SNK Neo Geo Pocket" },
            ["snk_neogeopocket_color"] = new[] { "SNK Neo Geo Pocket Color" },
            ["3do"] = new[] { "3DO Interactive Multiplayer" },
            ["philips_cdi"] = new[] { "Philips CD-i" },
            ["commodore_64"] = new[] { "Commodore 64", "Commodore 128" },
            ["commodore_amiga"] = new[] { "Commodore Amiga" },
            ["commodore_amiga_cd32"] = new[] { "Commodore Amiga CD32" },
            ["coleco_vision"] = new[] { "ColecoVision" },
            ["mattel_intellivision"] = new[] { "Mattel Intellivision" },
            ["vectrex"] = new[] { "GCE Vectrex" },
            ["bandai_wonderswan"] = new[] { "WonderSwan" },
            ["bandai_wonderswan_color"] = new[] { "WonderSwan Color" },
            ["microsoft_msx"] = new[] { "Microsoft MSX" },
            ["microsoft_msx2"] = new[] { "Microsoft MSX2" },
            ["sinclair_zxspectrum"] = new[] { "Sinclair ZX Spectrum" },
            ["amstrad_cpc"] = new[] { "Amstrad CPC" },
            ["sharp_x68000"] = new[] { "Sharp X68000" },
            ["nec_pc98"] = new[] { "NEC PC-9801" },
            ["apple_2"] = new[] { "Apple II" }
        };

        /* common short and alternative names a platform may have in Playnite, in its key form */
        private static readonly Dictionary<string, string> PlatformAliases = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["pc"] = "pc_windows", ["pcwindows"] = "pc_windows", ["windows"] = "pc_windows", ["dos"] = "pc_dos", ["pcdos"] = "pc_dos",
            ["ps1"] = "sony_playstation", ["psx"] = "sony_playstation", ["playstation"] = "sony_playstation", ["sonyplaystation"] = "sony_playstation",
            ["ps2"] = "sony_playstation2", ["playstation2"] = "sony_playstation2", ["sonyplaystation2"] = "sony_playstation2",
            ["ps3"] = "sony_playstation3", ["playstation3"] = "sony_playstation3", ["sonyplaystation3"] = "sony_playstation3",
            ["ps4"] = "sony_playstation4", ["playstation4"] = "sony_playstation4", ["sonyplaystation4"] = "sony_playstation4",
            ["ps5"] = "sony_playstation5", ["playstation5"] = "sony_playstation5", ["sonyplaystation5"] = "sony_playstation5",
            ["psp"] = "sony_psp", ["playstationportable"] = "sony_psp", ["sonyplaystationportable"] = "sony_psp",
            ["vita"] = "sony_vita", ["psvita"] = "sony_vita", ["playstationvita"] = "sony_vita", ["sonyplaystationvita"] = "sony_vita",
            ["nes"] = "nintendo_nes", ["famicom"] = "nintendo_nes", ["snes"] = "nintendo_super_nes", ["supernes"] = "nintendo_super_nes", ["superfamicom"] = "nintendo_super_nes", ["nintendosnes"] = "nintendo_super_nes", ["nintendosupernes"] = "nintendo_super_nes", ["supernintendo"] = "nintendo_super_nes", ["nintendofamilycomputerdisksystem"] = "nintendo_famicom_disk",
            ["n64"] = "nintendo_64", ["gamecube"] = "nintendo_gamecube", ["ngc"] = "nintendo_gamecube", ["gcn"] = "nintendo_gamecube", ["wii"] = "nintendo_wii", ["wiiu"] = "nintendo_wiiu", ["switch"] = "nintendo_switch",
            ["gb"] = "nintendo_gameboy", ["gameboy"] = "nintendo_gameboy", ["gbc"] = "nintendo_gameboycolor", ["gameboycolor"] = "nintendo_gameboycolor", ["gameboycolour"] = "nintendo_gameboycolor", ["gba"] = "nintendo_gameboyadvance", ["gameboyadvance"] = "nintendo_gameboyadvance",
            ["nds"] = "nintendo_ds", ["ds"] = "nintendo_ds", ["3ds"] = "nintendo_3ds", ["n3ds"] = "nintendo_3ds",
            ["genesis"] = "sega_genesis", ["megadrive"] = "sega_genesis", ["segamegadrive"] = "sega_genesis", ["mastersystem"] = "sega_mastersystem", ["gamegear"] = "sega_gamegear", ["saturn"] = "sega_saturn", ["dreamcast"] = "sega_dreamcast", ["segacd"] = "sega_cd", ["megacd"] = "sega_cd",
            ["xbox"] = "xbox", ["xbox360"] = "xbox360", ["xboxone"] = "xbox_one", ["xboxseries"] = "xbox_series", ["microsoftxboxseries"] = "xbox_series", ["xboxseriesx"] = "xbox_series", ["xboxseriesxs"] = "xbox_series",
            ["pcengine"] = "nec_turbografx_16", ["turbografx16"] = "nec_turbografx_16", ["neogeo"] = "snk_neogeo_aes"
        };

        /* the same platforms by any of their names, in key form: Playnite's id, LaunchBox's names and the short ones */
        private static readonly Lazy<Dictionary<string, string>> SpecByName = new Lazy<Dictionary<string, string>>(() =>
        {
            var d = new Dictionary<string, string>(StringComparer.Ordinal);
            void add(string key, string spec) { if (key.Length > 0 && !d.ContainsKey(key)) d[key] = spec; }
            foreach (var p in PlatformNames) add(PlatformKey(p.Key), p.Key);
            foreach (var p in PlatformAliases) add(p.Key, p.Value);
            foreach (var p in PlatformNames) foreach (var n in p.Value) add(PlatformKey(n), p.Key);
            return d;
        });

        /// <summary>Playnite's id for a platform by any of its usual names ("PS2", "Sega Mega Drive"), or null.</summary>
        internal static string SpecOf(string name) => SpecByName.Value.TryGetValue(PlatformKey(name), out var spec) ? spec : null;

        /// <summary>The LaunchBox platforms a Playnite game is on (by spec id first, then by name).</summary>
        private static HashSet<int> PlatformsOf(Index ix, IEnumerable<string> specIds, IEnumerable<string> names)
        {
            var found = new HashSet<int>();
            void byName(string lb)
            {
                if (ix.PlatformByKey.TryGetValue(PlatformKey(lb), out var i)) found.Add(i);
            }

            foreach (var id in (specIds ?? Enumerable.Empty<string>()).Where(x => !string.IsNullOrEmpty(x)))
            {
                if (PlatformNames.TryGetValue(id, out var lbs)) foreach (var lb in lbs) byName(lb);
            }

            foreach (var n in (names ?? Enumerable.Empty<string>()).Where(x => !string.IsNullOrWhiteSpace(x)))
            {
                byName(n);
                var k = PlatformKey(n);
                if (PlatformAliases.TryGetValue(k, out var spec) && PlatformNames.TryGetValue(spec, out var lbs)) foreach (var lb in lbs) byName(lb);
                /* "Sony PlayStation 2" in Playnite, "Sony Playstation 2" in LaunchBox: the key form already makes them one;
                   without the maker's name ("PlayStation 2"), the platform is looked for among those that end with it */
                if (k.Length >= 3) for (var i = 0; i < ix.Platforms.Length; i++) if (PlatformKey(ix.Platforms[i]).EndsWith(k, StringComparison.Ordinal) && PlatformKey(ix.Platforms[i]).Length - k.Length <= 12) found.Add(i);
            }

            return found;
        }

        // ---------- searching ----------

        public sealed class Picture
        {
            public string Kind;
            public string Type;
            public string Region;
            public string File;
        }

        public sealed class Match
        {
            public long Id;
            public string Name;
            public string Platform;
            public int Year;
            public int Score;
            /* the only one that can be this game: the same name on the same platform, and nothing else as good */
            public bool Sure;
            public List<Picture> Pictures;
        }

        /* the regions to prefer, first to last, for each choice of the page; the rest come after, as they are */
        private static readonly Dictionary<string, string[]> RegionOrders = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["es"] = new[] { "Spain", "Europe", "World", "", "United Kingdom", "France", "Italy", "Germany", "Australia", "North America", "United States", "Canada", "Japan" },
            ["eu"] = new[] { "Europe", "World", "", "United Kingdom", "Germany", "France", "Spain", "Italy", "Australia", "North America", "United States", "Canada", "Japan" },
            ["na"] = new[] { "North America", "United States", "Canada", "World", "", "Europe", "United Kingdom", "Australia", "Japan" },
            ["jp"] = new[] { "Japan", "Asia", "World", "", "North America", "United States", "Europe", "Korea" }
        };

        private static int RegionRank(string region, string[] order)
        {
            var i = Array.IndexOf(order, region ?? "");
            return i >= 0 ? i : order.Length + 1;
        }

        /// <summary>
        /// The games of the database that may be this one, best first: the same name (or one of its other names) on the
        /// same platform scores highest; a close name, or no platform to go by, lower. From 95 up it is a sure match (Sure).
        /// </summary>
        public List<Match> Find(string name, IEnumerable<string> specIds, IEnumerable<string> platformNames, int? year, string region, int max = 8)
        {
            Index ix;
            lock (gate)
            {
                ix = index;
                lastUse = DateTime.UtcNow;
            }

            var found = new List<Match>();
            if (ix == null || string.IsNullOrWhiteSpace(name)) return found;
            var key = Key(name);
            var main = MainKey(name);
            var plats = PlatformsOf(ix, specIds, platformNames);
            var order = RegionOrders.TryGetValue(region ?? "", out var o) ? o : RegionOrders["eu"];
            var scored = new Dictionary<Game, int>();
            void score(Game g, int s)
            {
                /* the platform decides a lot: the same game is a different case on each */
                if (plats.Count > 0) s += plats.Contains(g.Platform) ? 30 : -60;
                /* the year: a release a year or two apart is the same game in another region; far apart, a remake */
                if (year.HasValue && year > 0 && g.Year > 0)
                {
                    var dy = Math.Abs(g.Year - year.Value);
                    s += dy <= 1 ? 6 : dy <= 3 ? 0 : -10;
                }
                if (!scored.TryGetValue(g, out var had) || had < s) scored[g] = s;
            }

            if (key.Length > 0 && ix.ByKey.TryGetValue(key, out var same)) foreach (var g in same) score(g, g.Key == key ? 70 : 66);
            if (main.Length > 0 && main != key && ix.ByKey.TryGetValue(main, out var mains)) foreach (var g in mains) score(g, 40);

            /* nothing with that very name: the closest names on the same platforms */
            if (scored.Count(p => p.Value >= 60) == 0 && key.Length > 0)
            {
                var want = key.Split(' ');
                foreach (var g in ix.Games)
                {
                    if (plats.Count > 0 && !plats.Contains(g.Platform)) continue;
                    var best = Close(want, g.Key);
                    foreach (var k in g.AltKeys) best = Math.Max(best, Close(want, k));
                    if (best >= .6) score(g, (int)Math.Round(best * 57));
                }
            }

            foreach (var p in scored.OrderByDescending(p => p.Value).ThenByDescending(p => p.Key.Images.Length).Take(max))
            {
                var g = p.Key;
                found.Add(new Match
                {
                    Id = g.Id,
                    Name = g.Name,
                    Platform = ix.Platforms[g.Platform],
                    Year = g.Year,
                    Score = p.Value,
                    Pictures = g.Images
                        .OrderBy(i => Array.IndexOf(TypeKinds, TypeKinds[i.Type]))
                        .ThenBy(i => RegionRank(ix.Regions[i.Region], order))
                        .ThenBy(i => i.Type)
                        .Select(i => new Picture { Kind = TypeKinds[i.Type], Type = TypeNames[i.Type], Region = ix.Regions[i.Region], File = FileOf(i) })
                        .ToList()
                });
            }

            if (found.Count > 0 && found[0].Score >= Sure && (found.Count == 1 || found[1].Score < found[0].Score)) found[0].Sure = true;
            return found;
        }

        internal const int Sure = 95;

        /* how alike two names are, by their words (0 to 1); a word with a letter more, less or wrong is the same word */
        private static double Close(string[] want, string key)
        {
            if (string.IsNullOrEmpty(key)) return 0;
            var have = key.Split(' ');
            var used = new bool[have.Length];
            var common = 0.0;
            foreach (var w in want)
            {
                var best = -1;
                var near = false;
                for (var i = 0; i < have.Length && best < 0; i++) if (!used[i] && have[i] == w) best = i;
                for (var i = 0; i < have.Length && best < 0; i++) if (!used[i] && w.Length >= 4 && have[i].Length >= 4 && OneOff(w, have[i])) { best = i; near = true; }
                if (best < 0) continue;
                used[best] = true;
                common += near ? .85 : 1;
            }

            return 2.0 * common / (want.Length + have.Length);
        }

        /* one letter added, removed or changed */
        private static bool OneOff(string a, string b)
        {
            if (Math.Abs(a.Length - b.Length) > 1) return false;
            int i = 0, j = 0, diff = 0;
            while (i < a.Length && j < b.Length)
            {
                if (a[i] == b[j]) { i++; j++; continue; }
                if (++diff > 1) return false;
                if (a.Length > b.Length) i++;
                else if (b.Length > a.Length) j++;
                else { i++; j++; }
            }

            return diff + (a.Length - i) + (b.Length - j) <= 1;
        }

        // ---------- the pictures ----------

        private static readonly Regex SafeFile = new Regex(@"^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp|gif)$", RegexOptions.Compiled | RegexOptions.IgnoreCase);

        public static bool IsFile(string file) => !string.IsNullOrEmpty(file) && SafeFile.IsMatch(file);

        /// <summary>One picture of the database, as it is (bytes and type), or an exception saying why not.</summary>
        public static async Task<Tuple<byte[], string>> PictureAsync(string file, CancellationToken ct)
        {
            if (!IsFile(file)) throw new ArgumentException("file");
            using (var http = NewClient(TimeSpan.FromSeconds(60)))
            using (var res = await http.GetAsync(ImageUrl + file, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false))
            {
                res.EnsureSuccessStatusCode();
                var type = (res.Content.Headers.ContentType?.MediaType ?? "").ToLowerInvariant();
                if (!type.StartsWith("image/"))
                {
                    var ext = Path.GetExtension(file).ToLowerInvariant();
                    type = ext == ".png" ? "image/png" : ext == ".webp" ? "image/webp" : ext == ".gif" ? "image/gif" : "image/jpeg";
                }

                if ((res.Content.Headers.ContentLength ?? 0) > 40L * 1024 * 1024) throw new IOException("too big");
                var bytes = await res.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
                if (bytes.Length > 40 * 1024 * 1024) throw new IOException("too big");
                return Tuple.Create(bytes, type);
            }
        }
    }
}
