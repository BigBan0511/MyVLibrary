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
    /// </summary>
    public static class BannerFolder
    {
        public class Ask
        {
            public Guid Id;
            public string Name;
            public string SpecId;
        }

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
