using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows.Media.Imaging;

namespace MyVLibrary
{
    /// <summary>
    /// The player's own folder of platform banners (one picture per platform, as many Playnite themes carry):
    /// which file is for which platform. Files may be called like the platform ("Sony PlayStation 2.png"), like
    /// Playnite's id for it ("sony_playstation2.png") or by a common short name ("PS2.png"), in the folder itself
    /// or in the ones inside it. Nothing is copied or changed.
    /// The same for the shops PC games come from (FindStores): by the game's source ("Steam.png") or by the id of the
    /// library that brought it, as some themes do.
    /// </summary>
    public static class BannerFolder
    {
        public class Ask
        {
            public Guid Id;
            public string Name;
            public string SpecId;
        }

        /// <summary>Where a game comes from: its source in Playnite, and the library that brought it.</summary>
        public class StoreAsk
        {
            public string Key;
            public string Source;
            public Guid Library;
            public string LibraryName;
        }

        /// <summary>A shop under its several names, and the libraries that bring its games.</summary>
        private class Shop
        {
            public readonly HashSet<Guid> Ids;
            public readonly HashSet<string> Names;

            public Shop(string ids, params string[] names)
            {
                Ids = new HashSet<Guid>(ids.Split(' ').Select(Guid.Parse));
                Names = new HashSet<string>(names.Select(LaunchBoxDb.PlatformKey));
            }
        }

        private static readonly Shop[] Shops =
        {
            new Shop("cb91dfc9-b977-43bf-8e70-55f46e410fab", "Steam"),
            new Shop("00000002-dbd1-46c6-b5d0-b1ba559d10e4", "Epic", "Epic Games", "Epic Games Store", "Epic Game Store", "Epic Store", "EGS"),
            new Shop("aebe8b7c-6dc3-4a66-af31-e7375c6b5e9e", "GOG", "GOG.com", "GOG Galaxy"),
            new Shop("85dd7072-2f20-4e76-a007-41035e390724", "EA app", "EA", "EA Desktop", "EA Play", "Electronic Arts", "Origin"),
            new Shop("c2f038e5-8b92-4877-91f1-da9094155fc5", "Ubisoft Connect", "Ubisoft", "Uplay"),
            new Shop("e3c26a3d-d695-4cb7-a769-5ff7612c7edd", "Battle.net", "Blizzard", "Blizzard Battle.net"),
            new Shop("7e4fbb5e-2ae3-48d4-8ba0-6b30e7a4e287", "Xbox", "Xbox app"),
            new Shop("402674cd-4af6-4886-b6ec-0e695bfa0688", "Amazon", "Amazon Games", "Prime Gaming", "Amazon Prime Gaming"),
            new Shop("00000001-ebb2-4eec-abcb-7c89937a42bb", "itch.io", "itch"),
            new Shop("96e8c4bc-ec5c-4c8b-87e7-18ee5a690626", "Humble", "Humble Bundle", "Humble App", "Humble Store"),
            new Shop("88409022-088a-4de8-805a-fdbac291f00a", "Rockstar Games", "Rockstar", "Rockstar Games Launcher"),
            new Shop("317a5e2e-eac1-48bc-adb3-fb9e321afd3f 91d13c6f-63d3-42ed-a100-6f811a8387ea", "Riot Games", "Riot", "Riot Client"),
            new Shop("0e2e793e-e0dd-4447-835c-c44a1fd506ec", "Bethesda", "Bethesda.net", "Bethesda Launcher")
        };

        private class Entry
        {
            public string Path;
            public string Key;
            public string Spec;
            public string Bare;
        }

        private static readonly HashSet<string> Extensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif" };
        private static readonly string[] Makers = { "sony", "nintendo", "sega", "microsoft", "nec", "snk", "bandai", "commodore", "coleco", "mattel", "amstrad", "sinclair", "sharp", "apple", "atari", "philips" };
        private const int MaxFiles = 6000, MaxFolders = 600, MaxDepth = 4;
        internal const long MaxBytes = 12L * 1024 * 1024;

        /// <summary>The file of each platform that has one. Slow folders are fine: it is called on a worker thread.</summary>
        public static Dictionary<Guid, string> Find(string root, IEnumerable<Ask> platforms)
        {
            var found = new Dictionary<Guid, string>();
            var files = Files(root).Select(f =>
            {
                var name = Path.GetFileNameWithoutExtension(f);
                var key = LaunchBoxDb.PlatformKey(name);
                return new Entry { Path = f, Key = key, Spec = LaunchBoxDb.SpecOf(name), Bare = Bare(key) };
            }).Where(e => e.Key.Length > 0).ToList();
            if (files.Count == 0) return found;

            foreach (var p in platforms)
            {
                var key = LaunchBoxDb.PlatformKey(p.Name);
                var spec = string.IsNullOrEmpty(p.SpecId) ? LaunchBoxDb.SpecOf(p.Name) : p.SpecId;
                var specKey = LaunchBoxDb.PlatformKey(spec);
                var bare = Bare(key);
                /* the closest name first: the platform's own, Playnite's id, another name for it, the name without its maker */
                var tests = new Func<Entry, bool>[]
                {
                    e => key.Length > 0 && e.Key == key,
                    e => specKey.Length > 0 && e.Key == specKey,
                    e => specKey.Length > 0 && string.Equals(e.Spec, spec, StringComparison.OrdinalIgnoreCase),
                    e => bare.Length > 2 && e.Bare == bare
                };
                foreach (var test in tests)
                {
                    var hits = files.Where(test).Select(e => e.Path).ToList();
                    if (hits.Count == 0) continue;
                    /* the same platform in several folders (a banner here, a square badge there): the longest one is the banner */
                    found[p.Id] = hits.Count == 1 ? hits[0] : hits.OrderByDescending(Shape).First();
                    break;
                }
            }

            return found;
        }

        private class StoreFile
        {
            public string Path;
            public string Name;
            public string Key;
            public Guid Id;
            public Shop Shop;
        }

        /// <summary>The picture of each place games come from, for those that have one.</summary>
        public static Dictionary<string, string> FindStores(string root, IEnumerable<StoreAsk> stores)
        {
            var found = new Dictionary<string, string>();
            var files = Files(root).Select(f =>
            {
                var name = Path.GetFileNameWithoutExtension(f).Trim();
                Guid.TryParse(name, out var id);
                var key = id == Guid.Empty ? LaunchBoxDb.PlatformKey(name) : "";
                return new StoreFile { Path = f, Name = name, Key = key, Id = id, Shop = ShopOf(key, id) };
            }).ToList();
            if (files.Count == 0) return found;

            foreach (var s in stores)
            {
                var source = (s.Source ?? "").Trim();
                var key = LaunchBoxDb.PlatformKey(source);
                var shop = ShopOf(key, Guid.Empty);
                var libraryKey = LaunchBoxDb.PlatformKey(s.LibraryName);
                var libraryShop = ShopOf(libraryKey, s.Library);
                /* the source is what the player reads in Playnite, and it counts first; then, the library that brought the game */
                var tests = new List<Func<StoreFile, bool>>
                {
                    f => source.Length > 0 && string.Equals(f.Name, source, StringComparison.OrdinalIgnoreCase),
                    f => key.Length > 0 && f.Key == key,
                    f => shop != null && f.Shop == shop,
                    f => s.Library != Guid.Empty && f.Id == s.Library,
                    f => libraryKey.Length > 0 && f.Key == libraryKey,
                    f => libraryShop != null && f.Shop == libraryShop
                };
                /* "Xbox" is a shop and also a console: a picture with the library's id is the shop's for certain */
                if (shop != null && LaunchBoxDb.SpecOf(source) != null) tests.Insert(0, f => shop.Ids.Contains(f.Id));
                foreach (var test in tests)
                {
                    var hits = files.Where(test).Select(f => f.Path).ToList();
                    if (hits.Count == 0) continue;
                    found[s.Key] = hits.Count == 1 ? hits[0] : hits.OrderByDescending(Shape).First();
                    break;
                }
            }

            return found;
        }

        private static Shop ShopOf(string key, Guid id) => Shops.FirstOrDefault(s => id != Guid.Empty && s.Ids.Contains(id)) ?? Shops.FirstOrDefault(s => key.Length > 0 && s.Names.Contains(key));

        private static string Bare(string key)
        {
            foreach (var m in Makers) if (key.Length > m.Length + 2 && key.StartsWith(m, StringComparison.Ordinal)) return key.Substring(m.Length);
            return key;
        }

        /// <summary>The pictures in the folder and the ones inside it, up to a limit (someone may point at a whole disk).</summary>
        internal static List<string> Files(string root)
        {
            var list = new List<string>();
            var todo = new Queue<KeyValuePair<string, int>>();
            todo.Enqueue(new KeyValuePair<string, int>(root, 0));
            var folders = 0;
            while (todo.Count > 0 && list.Count < MaxFiles && folders++ < MaxFolders)
            {
                var at = todo.Dequeue();
                try
                {
                    foreach (var f in Directory.EnumerateFiles(at.Key).Where(f => Extensions.Contains(Path.GetExtension(f))).OrderBy(f => f, StringComparer.OrdinalIgnoreCase))
                    {
                        if (list.Count >= MaxFiles) break;
                        if (new FileInfo(f).Length <= MaxBytes) list.Add(f);
                    }

                    if (at.Value < MaxDepth) foreach (var d in Directory.EnumerateDirectories(at.Key).OrderBy(d => d, StringComparer.OrdinalIgnoreCase)) todo.Enqueue(new KeyValuePair<string, int>(d, at.Value + 1));
                }
                catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { /* a folder that cannot be read is passed over */ }
            }

            return list;
        }

        /// <summary>Width / height, or 0 for a picture Windows cannot read (the page may still).</summary>
        private static double Shape(string file)
        {
            try
            {
                using (var s = File.OpenRead(file))
                {
                    var f = BitmapDecoder.Create(s, BitmapCreateOptions.DelayCreation | BitmapCreateOptions.IgnoreColorProfile, BitmapCacheOption.None).Frames[0];
                    return (double)f.PixelWidth / Math.Max(1, f.PixelHeight);
                }
            }
            catch { return 0; }
        }
    }
}
