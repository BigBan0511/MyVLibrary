using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Text;

namespace MyVLibrary
{
    /// <summary>
    /// Pictures for the case from other places than LaunchBox's database (LaunchBoxDb.cs):
    ///   steam      Steam's own portrait covers, by the game's number in the store (found by name when the game is not
    ///              Steam's), no key needed
    ///   sgdb       SteamGridDB, covers made by its users in many styles; it asks for a key of your own (free, from
    ///              its website: Preferences, API)
    ///   libretro   the libretro thumbnails: box fronts of the consoles of old, by the exact names of the No-Intro
    ///              and Redump lists; the list of each console is read once and kept for a month. When its server is
    ///              down, the same lists and pictures come from its copy on GitHub
    /// Every one answers with the same shape as LaunchBox's results; a picture's "file" is the address to fetch it from,
    /// and only addresses on the hosts below are ever fetched.
    /// </summary>
    internal static class ArtSources
    {
        internal const string SteamPlugin = "cb91dfc9-b977-43bf-8e70-55f46e410fab";
        /* (where each place answers; the checks point them at a server of their own) */
        internal static string SteamStore = "https://store.steampowered.com/";
        internal static string SteamApi = "https://api.steampowered.com/";
        internal static string SteamCdn = "https://shared.cloudflare.steamstatic.com/store_item_assets/";
        internal static string SgdbApi = "https://www.steamgriddb.com/api/v2/";
        internal static string LibretroRoot = "https://thumbnails.libretro.com/";
        internal static string LibretroGitApi = "https://api.github.com/repos/libretro-thumbnails/";
        internal static string LibretroGitRaw = "https://raw.githubusercontent.com/libretro-thumbnails/";

        private static readonly string[] Hosts =
        {
            "shared.cloudflare.steamstatic.com", "cdn.cloudflare.steamstatic.com", "shared.akamai.steamstatic.com",
            "cdn.akamai.steamstatic.com", "shared.fastly.steamstatic.com", "cdn.fastly.steamstatic.com", "steamcdn-a.akamaihd.net",
            "cdn2.steamgriddb.com", "cdn.steamgriddb.com", "thumbnails.libretro.com"
        };

        internal sealed class Hit
        {
            public string Id;
            public string Name;
            public string Platform;
            public int Year;
            public bool Sure;
            public List<Pic> Pictures = new List<Pic>();
        }

        internal sealed class Pic
        {
            public string Kind = "front";
            public string File;
            public string Thumb;
            public string Region;
            public string Type;
            public int Width;
            public int Height;
        }

        /// <summary>An address one of the sources gave: https, and on one of their hosts.</summary>
        public static bool IsPicture(string url)
        {
            if (string.IsNullOrEmpty(url) || url.Length > 600) return false;
            if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps) return false;
            var host = u.Host.ToLowerInvariant();
            /* (anyone can keep files on GitHub: only libretro's) */
            if (host == "raw.githubusercontent.com") return u.AbsolutePath.StartsWith("/libretro-thumbnails/", StringComparison.Ordinal);
            return Hosts.Contains(host);
        }

        public static async Task<Tuple<byte[], string>> PictureAsync(string url, CancellationToken ct)
        {
            if (!IsPicture(url)) throw new ArgumentException("url");
            using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(60)))
            using (var res = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false))
            {
                res.EnsureSuccessStatusCode();
                var type = (res.Content.Headers.ContentType?.MediaType ?? "").ToLowerInvariant();
                if (!type.StartsWith("image/"))
                {
                    var path = new Uri(url).AbsolutePath.ToLowerInvariant();
                    type = path.EndsWith(".png") ? "image/png" : path.EndsWith(".webp") ? "image/webp" : path.EndsWith(".gif") ? "image/gif" : "image/jpeg";
                }

                if ((res.Content.Headers.ContentLength ?? 0) > 40L * 1024 * 1024) throw new IOException("too big");
                var bytes = await res.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
                if (bytes.Length > 40 * 1024 * 1024) throw new IOException("too big");
                return Tuple.Create(bytes, type);
            }
        }

        private static async Task<object> JsonAsync(string url, string bearer, CancellationToken ct)
        {
            using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(30)))
            using (var req = new HttpRequestMessage(HttpMethod.Get, url))
            {
                if (!string.IsNullOrEmpty(bearer)) req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", bearer);
                using (var res = await http.SendAsync(req, ct).ConfigureAwait(false))
                {
                    if ((int)res.StatusCode == 401 || (int)res.StatusCode == 403) throw new UnauthorizedAccessException("key");
                    if ((int)res.StatusCode == 404) return null;
                    res.EnsureSuccessStatusCode();
                    return Parse(await res.Content.ReadAsStringAsync().ConfigureAwait(false));
                }
            }
        }

        /* ---------- a small JSON reader: objects as dictionaries, arrays as lists, numbers as doubles ---------- */

        internal static object Parse(string json)
        {
            var i = 0;
            var v = Value(json, ref i);
            return v;
        }

        private static void Space(string s, ref int i) { while (i < s.Length && char.IsWhiteSpace(s[i])) i++; }

        private static object Value(string s, ref int i)
        {
            Space(s, ref i);
            if (i >= s.Length) throw new FormatException("json");
            var c = s[i];
            if (c == '{')
            {
                var d = new Dictionary<string, object>();
                i++; Space(s, ref i);
                if (i < s.Length && s[i] == '}') { i++; return d; }
                while (true)
                {
                    Space(s, ref i);
                    var k = Text(s, ref i);
                    Space(s, ref i);
                    if (i >= s.Length || s[i] != ':') throw new FormatException("json");
                    i++;
                    d[k] = Value(s, ref i);
                    Space(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    if (i < s.Length && s[i] == '}') { i++; return d; }
                    throw new FormatException("json");
                }
            }

            if (c == '[')
            {
                var l = new List<object>();
                i++; Space(s, ref i);
                if (i < s.Length && s[i] == ']') { i++; return l; }
                while (true)
                {
                    l.Add(Value(s, ref i));
                    Space(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    if (i < s.Length && s[i] == ']') { i++; return l; }
                    throw new FormatException("json");
                }
            }

            if (c == '"') return Text(s, ref i);
            if (string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return true; }
            if (string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return false; }
            if (string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return null; }
            var start = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            if (i == start) throw new FormatException("json");
            return double.Parse(s.Substring(start, i - start), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture);
        }

        private static string Text(string s, ref int i)
        {
            if (i >= s.Length || s[i] != '"') throw new FormatException("json");
            i++;
            var b = new StringBuilder();
            while (i < s.Length && s[i] != '"')
            {
                var c = s[i++];
                if (c != '\\') { b.Append(c); continue; }
                if (i >= s.Length) break;
                var e = s[i++];
                switch (e)
                {
                    case 'n': b.Append('\n'); break;
                    case 't': b.Append('\t'); break;
                    case 'r': b.Append('\r'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'u':
                        if (i + 4 <= s.Length) { b.Append((char)Convert.ToInt32(s.Substring(i, 4), 16)); i += 4; }
                        break;
                    default: b.Append(e); break;
                }
            }

            i++;
            return b.ToString();
        }

        internal static object At(object o, string key) => o is Dictionary<string, object> d && d.TryGetValue(key, out var v) ? v : null;
        internal static IEnumerable<object> List(object o) => o is List<object> l ? l : Enumerable.Empty<object>();
        internal static string Str(object o) => o == null ? null : o is double d ? d.ToString("0.##########", System.Globalization.CultureInfo.InvariantCulture) : Convert.ToString(o, System.Globalization.CultureInfo.InvariantCulture);
        internal static int Int(object o) { try { return o == null ? 0 : Convert.ToInt32(o, System.Globalization.CultureInfo.InvariantCulture); } catch { return 0; } }

        /* ---------- Steam ---------- */

        /// <summary>The covers of the game in Steam: by its number when Playnite knows it, else the store's search by name.</summary>
        public static async Task<List<Hit>> SteamAsync(string name, string appId, CancellationToken ct)
        {
            var hits = new List<Hit>();
            if (!string.IsNullOrEmpty(appId) && Regex.IsMatch(appId, @"^\d{1,10}$"))
            {
                hits.Add(new Hit { Id = appId, Name = name, Platform = "Steam", Sure = true });
            }
            else if (!string.IsNullOrWhiteSpace(name))
            {
                var found = await JsonAsync(SteamStore + "api/storesearch/?l=english&cc=US&term=" + Uri.EscapeDataString(name.Trim()), null, ct).ConfigureAwait(false);
                var key = LaunchBoxDb.Key(name);
                foreach (var it in List(At(found, "items")).Take(8))
                {
                    var id = Str(At(it, "id"));
                    if (string.IsNullOrEmpty(id) || Str(At(it, "type")) != "app") continue;
                    var n = Str(At(it, "name"));
                    hits.Add(new Hit { Id = id, Name = n, Platform = "Steam", Sure = LaunchBoxDb.Key(n) == key });
                }
            }

            /* the store tells where its pictures are (new games keep them under a hashed folder); without that answer,
               the usual place */
            var assets = new Dictionary<string, Dictionary<string, object>>();
            if (hits.Count > 0)
            {
                try
                {
                    var input = "{\"ids\":[" + string.Join(",", hits.Select(h => "{\"appid\":" + h.Id + "}")) + "],\"context\":{\"language\":\"english\",\"country_code\":\"US\"},\"data_request\":{\"include_assets\":true}}";
                    var res = await JsonAsync(SteamApi + "IStoreBrowseService/GetItems/v1?input_json=" + Uri.EscapeDataString(input), null, ct).ConfigureAwait(false);
                    foreach (var item in List(At(At(res, "response"), "store_items")))
                    {
                        var id = Str(At(item, "appid")) ?? Str(At(item, "id"));
                        if (id != null && At(item, "assets") is Dictionary<string, object> a) assets[id] = a;
                    }
                }
                catch (OperationCanceledException) { throw; }
                catch
                {
                }
            }

            foreach (var h in hits)
            {
                if (assets.TryGetValue(h.Id, out var a) && Str(At(a, "asset_url_format")) is string fmt)
                {
                    foreach (var f in new[] { Str(At(a, "library_capsule_2x")), Str(At(a, "library_capsule")) }.Where(f => !string.IsNullOrEmpty(f)).Distinct())
                    {
                        var url = SteamCdn + fmt.Replace("${FILENAME}", f);
                        h.Pictures.Add(new Pic { File = url, Thumb = url, Type = f.Contains("2x") ? "600x900 2x" : "600x900" });
                    }
                }

                if (h.Pictures.Count == 0)
                {
                    h.Pictures.Add(new Pic { File = SteamCdn + "steam/apps/" + h.Id + "/library_600x900_2x.jpg", Thumb = SteamCdn + "steam/apps/" + h.Id + "/library_600x900.jpg", Type = "600x900 2x" });
                    h.Pictures.Add(new Pic { File = SteamCdn + "steam/apps/" + h.Id + "/library_600x900.jpg", Type = "600x900" });
                }
            }

            return hits;
        }

        /* ---------- SteamGridDB ---------- */

        /// <summary>The games of SteamGridDB that may be this one (by its Steam number when it has one), the first with its covers.</summary>
        public static async Task<List<Hit>> SgdbAsync(string key, string name, string appId, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(key)) throw new UnauthorizedAccessException("key");
            key = key.Trim();
            var hits = new List<Hit>();
            if (!string.IsNullOrEmpty(appId) && Regex.IsMatch(appId, @"^\d{1,10}$"))
            {
                var g = At(await JsonAsync(SgdbApi + "games/steam/" + appId, key, ct).ConfigureAwait(false), "data");
                if (g != null) hits.Add(SgdbHit(g, true));
            }

            if (hits.Count == 0 && !string.IsNullOrWhiteSpace(name))
            {
                var nk = LaunchBoxDb.Key(name);
                foreach (var g in List(At(await JsonAsync(SgdbApi + "search/autocomplete/" + Uri.EscapeDataString(name.Trim()), key, ct).ConfigureAwait(false), "data")).Take(8))
                {
                    var h = SgdbHit(g, false);
                    h.Sure = LaunchBoxDb.Key(h.Name) == nk;
                    hits.Add(h);
                }
            }

            if (hits.Count > 0) hits[0].Pictures = await SgdbGridsAsync(key, hits[0].Id, ct).ConfigureAwait(false);
            return hits;
        }

        private static Hit SgdbHit(object g, bool sure)
        {
            var when = At(g, "release_date");
            var year = 0;
            if (when != null)
            {
                try { year = DateTimeOffset.FromUnixTimeSeconds(Convert.ToInt64(when, System.Globalization.CultureInfo.InvariantCulture)).Year; } catch { }
            }

            return new Hit { Id = Str(At(g, "id")), Name = Str(At(g, "name")), Platform = "SteamGridDB", Year = year, Sure = sure };
        }

        /// <summary>The portrait covers of one SteamGridDB game, the best liked first.</summary>
        public static async Task<List<Pic>> SgdbGridsAsync(string key, string id, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(key)) throw new UnauthorizedAccessException("key");
            if (string.IsNullOrEmpty(id) || !Regex.IsMatch(id, @"^\d{1,12}$")) return new List<Pic>();
            var res = await JsonAsync(SgdbApi + "grids/game/" + id + "?dimensions=600x900,342x482,660x930&types=static&nsfw=false", key.Trim(), ct).ConfigureAwait(false);
            return List(At(res, "data")).Select(p => new
            {
                pic = new Pic
                {
                    File = Str(At(p, "url")), Thumb = Str(At(p, "thumb")), Region = Str(At(p, "language")),
                    Type = Str(At(p, "style")), Width = Int(At(p, "width")), Height = Int(At(p, "height"))
                },
                score = Int(At(p, "score")) + Int(At(p, "upvotes")) - Int(At(p, "downvotes"))
            }).Where(x => IsPicture(x.pic.File)).OrderByDescending(x => x.score).Take(40).Select(x => x.pic).ToList();
        }

        /* ---------- libretro ---------- */

        private static readonly Dictionary<string, string> Libretro = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["sony_playstation"] = "Sony - PlayStation", ["sony_playstation2"] = "Sony - PlayStation 2", ["sony_playstation3"] = "Sony - PlayStation 3",
            ["sony_psp"] = "Sony - PlayStation Portable", ["sony_vita"] = "Sony - PlayStation Vita",
            ["nintendo_nes"] = "Nintendo - Nintendo Entertainment System", ["nintendo_famicom_disk"] = "Nintendo - Family Computer Disk System",
            ["nintendo_super_nes"] = "Nintendo - Super Nintendo Entertainment System", ["nintendo_64"] = "Nintendo - Nintendo 64",
            ["nintendo_gamecube"] = "Nintendo - GameCube", ["nintendo_wii"] = "Nintendo - Wii", ["nintendo_wiiu"] = "Nintendo - Wii U",
            ["nintendo_gameboy"] = "Nintendo - Game Boy", ["nintendo_gameboycolor"] = "Nintendo - Game Boy Color",
            ["nintendo_gameboyadvance"] = "Nintendo - Game Boy Advance", ["nintendo_ds"] = "Nintendo - Nintendo DS",
            ["nintendo_3ds"] = "Nintendo - Nintendo 3DS", ["nintendo_virtualboy"] = "Nintendo - Virtual Boy",
            ["sega_genesis"] = "Sega - Mega Drive - Genesis", ["sega_mastersystem"] = "Sega - Master System - Mark III",
            ["sega_gamegear"] = "Sega - Game Gear", ["sega_saturn"] = "Sega - Saturn", ["sega_dreamcast"] = "Sega - Dreamcast",
            ["sega_cd"] = "Sega - Mega-CD - Sega CD", ["sega_32x"] = "Sega - 32X", ["sega_sg1000"] = "Sega - SG-1000",
            ["atari_2600"] = "Atari - 2600", ["atari_5200"] = "Atari - 5200", ["atari_7800"] = "Atari - 7800", ["atari_jaguar"] = "Atari - Jaguar",
            ["atari_lynx"] = "Atari - Lynx", ["atari_st"] = "Atari - ST",
            ["nec_turbografx_16"] = "NEC - PC Engine - TurboGrafx 16", ["nec_turbografx_cd"] = "NEC - PC Engine CD - TurboGrafx-CD",
            ["nec_supergrafx"] = "NEC - PC Engine SuperGrafx", ["nec_pcfx"] = "NEC - PC-FX",
            ["snk_neogeopocket"] = "SNK - Neo Geo Pocket", ["snk_neogeopocket_color"] = "SNK - Neo Geo Pocket Color", ["snk_neogeo_cd"] = "SNK - Neo Geo CD",
            ["3do"] = "The 3DO Company - 3DO", ["coleco_vision"] = "Coleco - ColecoVision", ["mattel_intellivision"] = "Mattel - Intellivision",
            ["vectrex"] = "GCE - Vectrex", ["bandai_wonderswan"] = "Bandai - WonderSwan", ["bandai_wonderswan_color"] = "Bandai - WonderSwan Color",
            ["microsoft_msx"] = "Microsoft - MSX", ["microsoft_msx2"] = "Microsoft - MSX2", ["commodore_64"] = "Commodore - 64",
            ["commodore_amiga"] = "Commodore - Amiga", ["sinclair_zxspectrum"] = "Sinclair - ZX Spectrum", ["amstrad_cpc"] = "Amstrad - CPC",
            ["xbox"] = "Microsoft - Xbox", ["pc_dos"] = "DOS"
        };

        /* the region a name says, as LaunchBoxDb's regions: (Spain), (Europe), (USA), (Japan) */
        private static string RegionOf(string n)
        {
            var s = n.ToLowerInvariant();
            if (s.Contains("(spain") || s.Contains(", spain")) return "es";
            if (s.Contains("(europe") || s.Contains(", europe") || s.Contains("(uk") || s.Contains("(france") || s.Contains("(germany") || s.Contains("(italy")) return "eu";
            if (s.Contains("(usa") || s.Contains(", usa") || s.Contains("(world")) return "na";
            if (s.Contains("(japan") || s.Contains(", japan")) return "jp";
            return "";
        }

        private static readonly Regex Href = new Regex("href=\"([^\"]+\\.png)\"", RegexOptions.Compiled | RegexOptions.IgnoreCase);

        /* one box of a list: its name, and whether that file is only a link holding the name of another one (GitHub has those) */
        private sealed class Box
        {
            public string Name;
            public bool Link;
            public int Score;
        }

        private static string LibretroRepo(string sys) => sys.Replace(' ', '_');

        /// <summary>
        /// The boxes in libretro's list for the game's console whose names are this game, the preferred region first.
        /// They come from libretro's server; when it does not answer (or has the list but no longer the pictures), from
        /// its copy on GitHub.
        /// </summary>
        public static async Task<List<Hit>> LibretroAsync(string dir, string name, IList<string> specIds, string region, CancellationToken ct)
        {
            var sys = (specIds ?? new List<string>()).Select(s => Libretro.TryGetValue(s, out var v) ? v : null).FirstOrDefault(v => v != null);
            if (sys == null || string.IsNullOrWhiteSpace(name)) return new List<Hit>();
            var kept = KeptList(LibretroFile(dir, sys, ""), false);
            /* (its list already came from GitHub, this month: the server that did not answer is not waited for again) */
            var list = kept == null && KeptList(LibretroFile(dir, sys, "-github"), false) != null ? null : kept ?? await LibretroServerAsync(dir, sys, ct).ConfigureAwait(false);
            if (list != null)
            {
                var hits = LibretroHits(LibretroPick(list, name, region), sys, LibretroRoot + Uri.EscapeDataString(sys) + "/Named_Boxarts/");
                if (hits.Count == 0 || await ThereAsync(hits[0].Pictures[0].File, ct).ConfigureAwait(false)) return hits;
            }

            var root = LibretroGitRaw + Uri.EscapeDataString(LibretroRepo(sys)) + "/HEAD/Named_Boxarts/";
            var boxes = LibretroPick(await LibretroGitAsync(dir, sys, ct).ConfigureAwait(false), name, region);
            await Task.WhenAll(boxes.Where(b => b.Link).Select(b => FollowAsync(b, root, ct))).ConfigureAwait(false);
            return LibretroHits(boxes, sys, root);
        }

        /* the lists put the article after the title, even with a subtitle: "Legend of Zelda, The - Ocarina of Time (Europe)",
           and "_" for what a file name cannot have: "Sonic _ Knuckles"
           (and so may a library made from the files' names: both sides are read the same way) */
        private static readonly Regex Article = new Regex(@"^([^(]+?), (The|An|A|El|La|Los|Las|Le|Les|L'|Der|Die|Das|Il|Lo|Gli|I|O|Os|As)(?= - | \(|$)", RegexOptions.Compiled);
        private static string Title(string n) => Article.Replace(n, "$2 $1").Replace(" _ ", " & ");

        private static List<Box> LibretroPick(List<string> names, string name, string region)
        {
            name = Title(name.Trim());
            var key = LaunchBoxDb.Key(name);
            var main = LaunchBoxDb.MainKey(name);
            var order = new[] { region ?? "", "es", "eu", "na", "jp", "" }.Distinct().ToList();
            return names.Select(n => new Box { Name = n.TrimStart('/'), Link = n[0] == '/' })
                .Select(b =>
                {
                    var title = Title(b.Name);
                    var k = LaunchBoxDb.Key(title);
                    b.Score = k == key ? 2 : main.Length > 0 && (LaunchBoxDb.MainKey(title) == main || k.StartsWith(key + " ")) ? 1 : 0;
                    return b;
                })
                .Where(b => b.Score > 0)
                .OrderByDescending(b => b.Score).ThenBy(b => { var i = order.IndexOf(RegionOf(b.Name)); return i < 0 ? 99 : i; }).ThenBy(b => b.Name.Length)
                .Take(8).ToList();
        }

        private static List<Hit> LibretroHits(List<Box> boxes, string sys, string root)
        {
            var hits = new List<Hit>();
            foreach (var b in boxes)
            {
                /* (a link that led nowhere) */
                if (b.Link) continue;
                var url = root + Uri.EscapeDataString(b.Name) + ".png";
                /* (two names for the same picture: once is enough) */
                if (hits.Any(h => h.Pictures[0].File == url)) continue;
                hits.Add(new Hit { Id = b.Name, Name = b.Name, Platform = sys, Sure = b.Score == 2 && hits.Count == 0, Pictures = { new Pic { File = url, Thumb = url, Region = RegionOf(b.Name) } } });
            }

            return hits;
        }

        /// <summary>A link's box becomes the one it leads to.</summary>
        private static async Task FollowAsync(Box box, string root, CancellationToken ct)
        {
            try
            {
                using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(15)))
                {
                    for (var i = 0; i < 3 && box.Link; i++)
                    {
                        using (var res = await http.GetAsync(root + Uri.EscapeDataString(box.Name) + ".png", ct).ConfigureAwait(false))
                        {
                            res.EnsureSuccessStatusCode();
                            /* (the last step: what the link before led to is a picture) */
                            if ((res.Content.Headers.ContentType?.MediaType ?? "").StartsWith("image/")) { box.Link = false; return; }
                            var to = (await res.Content.ReadAsStringAsync().ConfigureAwait(false)).Trim();
                            to = to.Substring(to.LastIndexOf('/') + 1);
                            if (to.Length > 300 || !to.EndsWith(".png", StringComparison.OrdinalIgnoreCase)) return;
                            box.Name = to.Substring(0, to.Length - 4);
                        }
                    }
                }
            }
            catch when (!ct.IsCancellationRequested)
            {
            }
        }

        /// <summary>Whether an address still has its picture.</summary>
        private static async Task<bool> ThereAsync(string url, CancellationToken ct)
        {
            try
            {
                using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(10)))
                using (var req = new HttpRequestMessage(HttpMethod.Head, url))
                using (var res = await http.SendAsync(req, ct).ConfigureAwait(false)) return res.IsSuccessStatusCode;
            }
            catch when (!ct.IsCancellationRequested)
            {
                return false;
            }
        }

        private static string LibretroFile(string dir, string sys, string more)
        {
            var folder = Path.Combine(dir, "libretro");
            Directory.CreateDirectory(folder);
            return Path.Combine(folder, Regex.Replace(sys, @"[^A-Za-z0-9]+", "_") + more + ".txt");
        }

        private static List<string> KeptList(string file, bool evenOld)
        {
            if (!File.Exists(file) || (!evenOld && DateTime.UtcNow - File.GetLastWriteTimeUtc(file) >= TimeSpan.FromDays(30))) return null;
            var names = File.ReadAllLines(file).Where(l => l.Length > 0).ToList();
            return names.Count > 0 ? names : null;
        }

        /// <summary>The names of a console's boxes in libretro's server; null when it does not answer or has none.</summary>
        private static async Task<List<string>> LibretroServerAsync(string dir, string sys, CancellationToken ct)
        {
            string html;
            try
            {
                using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(15)))
                using (var res = await http.GetAsync(LibretroRoot + Uri.EscapeDataString(sys) + "/Named_Boxarts/", ct).ConfigureAwait(false))
                {
                    if (!res.IsSuccessStatusCode) return null;
                    html = await res.Content.ReadAsStringAsync().ConfigureAwait(false);
                }
            }
            catch when (!ct.IsCancellationRequested)
            {
                return null;
            }

            var names = Href.Matches(html).Cast<Match>().Select(m => Uri.UnescapeDataString(m.Groups[1].Value))
                .Where(h => !h.Contains("/")).Select(h => h.Substring(0, h.Length - 4)).Distinct().ToList();
            if (names.Count == 0) return null;
            File.WriteAllLines(LibretroFile(dir, sys, ""), names);
            return names;
        }

        /// <summary>The same list from the console's project on GitHub, read in one go; a link's name starts with "/".</summary>
        private static async Task<List<string>> LibretroGitAsync(string dir, string sys, CancellationToken ct)
        {
            var file = LibretroFile(dir, sys, "-github");
            var names = KeptList(file, false);
            if (names != null) return names;
            try
            {
                using (var http = LaunchBoxDb.NewClient(TimeSpan.FromSeconds(30)))
                using (var res = await http.GetAsync(LibretroGitApi + Uri.EscapeDataString(LibretroRepo(sys)) + "/git/trees/HEAD:Named_Boxarts", ct).ConfigureAwait(false))
                {
                    res.EnsureSuccessStatusCode();
                    names = List(At(Parse(await res.Content.ReadAsStringAsync().ConfigureAwait(false)), "tree"))
                        .Select(f => new { path = Str(At(f, "path")) ?? "", link = Str(At(f, "mode")) == "120000" })
                        .Where(f => f.path.Length > 4 && f.path.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
                        .Select(f => (f.link ? "/" : "") + f.path.Substring(0, f.path.Length - 4)).ToList();
                }

                if (names.Count == 0) throw new IOException("empty list");
                File.WriteAllLines(file, names);
                return names;
            }
            catch (Exception e) when (!ct.IsCancellationRequested)
            {
                /* neither place answers: an old list is better than none (the page knows "down" and says it in words) */
                return KeptList(file, true) ?? throw new IOException("down: " + e.Message);
            }
        }
    }
}
