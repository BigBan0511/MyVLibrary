using Playnite.SDK.Models;
using Playnite.SDK.Plugins;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;

namespace MyVLibrary
{
    /// <summary>
    /// The strip across the top of the front with the platform's name, painted from a folder of banners the player
    /// chooses in the shelf's settings (none comes with the extension). The folder is only read. A second folder, if the
    /// player wants it, has the ones of the shops PC games come from, which go instead of the platform's.
    /// </summary>
    public partial class LibraryBridge
    {
        private volatile Dictionary<Guid, string> bannerFiles = new Dictionary<Guid, string>();
        private int bannerTurn;
        /* the places games come from that were looked for last time: a game from a new one makes it look again */
        private readonly HashSet<string> storesAsked = new HashSet<string>();

        /// <summary>Settings → Cases → Platform banner, or Store banner: choose the folder, or stop using it.</summary>
        private void BannersAction(ShelfHost host, PageMessage m)
        {
            string dir;
            if (m.act == "clear") dir = "";
            else if (m.act == "pick")
            {
                try { dir = api.Dialogs.SelectFolder(); }
                catch (Exception e)
                {
                    logger.Warn(e, "MyVLibrary: no se ha podido abrir el diálogo de la carpeta");
                    Notice(host, Loc.S("No se ha podido abrir la ventana para elegir la carpeta.", "Could not open the window to choose the folder."));
                    return;
                }

                if (string.IsNullOrEmpty(dir)) return;
            }
            else return;

            if (m.kind == "store") plugin.Settings.StoreBannerFolder = dir; else plugin.Settings.BannerFolder = dir;
            plugin.SavePluginSettings(plugin.Settings);
            RefreshBanners();
        }

        /// <summary>Where a game comes from, as the page makes it from the record: its source and its library's id.</summary>
        private static string StoreKey(Game g) => (g.Source?.Name ?? "") + "|" + LibraryId(g);

        private static string LibraryId(Game g) => g.PluginId == Guid.Empty ? "" : g.PluginId.ToString();

        private bool AnyBanners => !string.IsNullOrEmpty(plugin.Settings.BannerFolder) || !string.IsNullOrEmpty(plugin.Settings.StoreBannerFolder);

        /// <summary>A game has come from somewhere new: its banner is looked for.</summary>
        private void StoresOf(IEnumerable<Game> games)
        {
            if (!string.IsNullOrEmpty(plugin.Settings.StoreBannerFolder) && games.Any(g => !storesAsked.Contains(StoreKey(g)))) RefreshBanners();
        }

        private Dictionary<string, string> LibraryNames()
        {
            var names = new Dictionary<string, string>();
            try { foreach (var p in api.Addons.Plugins.OfType<LibraryPlugin>()) names[p.Id.ToString()] = p.Name; }
            catch (Exception e) { logger.Warn(e, "MyVLibrary: no se han podido leer los nombres de las bibliotecas"); }
            return names;
        }

        /// <summary>Looks in the folder again, away from Playnite's window, and tells every open shelf.</summary>
        private void RefreshBanners()
        {
            var turn = ++bannerTurn;
            var dir = plugin.Settings.BannerFolder ?? "";
            var storeDir = plugin.Settings.StoreBannerFolder ?? "";
            storesAsked.Clear();
            if (!AnyBanners)
            {
                bannerFiles = new Dictionary<Guid, string>();
                Broadcast(new Dictionary<string, object> { ["type"] = "banners", ["dir"] = "" });
                return;
            }

            var asks = Db.Platforms.Select(p => new BannerFolder.Ask { Id = p.Id, Name = p.Name ?? "", SpecId = p.SpecificationId }).ToList();
            /* the platforms there are games of: the ones worth saying they have no banner. A game without a platform is a PC one on the shelf */
            var showHidden = plugin.Settings.ShowHidden;
            var used = new HashSet<string>();
            var libraries = LibraryNames();
            var stores = new List<BannerFolder.StoreAsk>();
            foreach (var g in Db.Games.Where(g => showHidden || !g.Hidden))
            {
                used.Add(g.Platforms?.FirstOrDefault()?.Name ?? "PC");
                if (storeDir.Length == 0 || !storesAsked.Add(StoreKey(g))) continue;
                libraries.TryGetValue(LibraryId(g), out var library);
                stores.Add(new BannerFolder.StoreAsk { Key = StoreKey(g), Source = g.Source?.Name, Library = g.PluginId, LibraryName = library });
            }

            if (used.Contains("PC") && asks.All(a => a.Name != "PC")) asks.Add(new BannerFolder.Ask { Id = Guid.Empty, Name = "PC", SpecId = "pc_windows" });

            Task.Run(() =>
            {
                var message = new Dictionary<string, object> { ["type"] = "banners", ["dir"] = dir };
                var found = new Dictionary<Guid, string>();
                try
                {
                    if (dir.Length > 0 && !Directory.Exists(dir)) message["gone"] = true;
                    else if (dir.Length > 0) found = BannerFolder.Find(dir, asks);
                }
                catch (Exception e)
                {
                    logger.Warn(e, "MyVLibrary: no se ha podido leer la carpeta de banners");
                    message["gone"] = true;
                }

                var map = new Dictionary<string, object>();
                foreach (var a in asks) if (found.TryGetValue(a.Id, out var file)) map[a.Name] = a.Id + "?v=" + Hash(file + "|" + Stamp(file));
                message["map"] = map;
                message["have"] = used.Count(map.ContainsKey);
                message["missing"] = used.Where(n => !map.ContainsKey(n)).OrderBy(n => n, StringComparer.CurrentCultureIgnoreCase).ToList();
                message["store"] = Stores(storeDir, stores, libraries, found);
                OnUi(() =>
                {
                    /* another folder was chosen meanwhile: that one's answer counts */
                    if (turn != bannerTurn) return;
                    bannerFiles = found;
                    Broadcast(message);
                });
            });
        }

        /// <summary>What the page needs of the shops' banners; their files are added to the ones it may ask for.</summary>
        private static Dictionary<string, object> Stores(string dir, List<BannerFolder.StoreAsk> asks, Dictionary<string, string> libraries, Dictionary<Guid, string> files)
        {
            var store = new Dictionary<string, object> { ["dir"] = dir, ["libs"] = libraries };
            if (dir.Length == 0) return store;
            var map = new Dictionary<string, object>();
            try
            {
                if (!Directory.Exists(dir)) store["gone"] = true;
                else
                {
                    foreach (var f in BannerFolder.FindStores(dir, asks))
                    {
                        /* an id of its own for the file: the page never sees, nor asks for, a path */
                        Guid id;
                        using (var md5 = MD5.Create()) id = new Guid(md5.ComputeHash(Encoding.UTF8.GetBytes(f.Value.ToLowerInvariant())));
                        files[id] = f.Value;
                        map[f.Key] = id + "?v=" + Hash(f.Value + "|" + Stamp(f.Value));
                    }
                }
            }
            catch (Exception e)
            {
                logger.Warn(e, "MyVLibrary: no se ha podido leer la carpeta de banners de las tiendas");
                store["gone"] = true;
            }

            store["map"] = map;
            return store;
        }

        private static string Stamp(string file)
        {
            try { var i = new FileInfo(file); return i.Length + "|" + i.LastWriteTimeUtc.Ticks; }
            catch { return ""; }
        }

        /// <summary>A banner (a platform's or a shop's) as it is (they may be see-through), on a worker thread, from LoadMedia.</summary>
        private MediaFile LoadBanner(Guid platform)
        {
            if (!bannerFiles.TryGetValue(platform, out var path) || !File.Exists(path) || new FileInfo(path).Length > BannerFolder.MaxBytes) return null;
            var ext = Path.GetExtension(path).ToLowerInvariant();
            return new MediaFile { Bytes = File.ReadAllBytes(path), ContentType = ext == ".png" ? "image/png" : ext == ".webp" ? "image/webp" : ext == ".gif" ? "image/gif" : ext == ".bmp" ? "image/bmp" : "image/jpeg" };
        }
    }
}
