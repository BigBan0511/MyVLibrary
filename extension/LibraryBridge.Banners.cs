using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace MyVLibrary
{
    /// <summary>
    /// The strip across the top of the front with the platform's name, painted from a folder of banners the player
    /// chooses in the shelf's settings (none comes with the extension). The folder is only read.
    /// </summary>
    public partial class LibraryBridge
    {
        private volatile Dictionary<Guid, string> bannerFiles = new Dictionary<Guid, string>();
        private int bannerTurn;

        /// <summary>Settings → Cases → Platform banner: choose the folder, or stop using it.</summary>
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

            plugin.Settings.BannerFolder = dir;
            plugin.SavePluginSettings(plugin.Settings);
            RefreshBanners();
        }

        /// <summary>Looks in the folder again, away from Playnite's window, and tells every open shelf.</summary>
        private void RefreshBanners()
        {
            var turn = ++bannerTurn;
            var dir = plugin.Settings.BannerFolder ?? "";
            if (dir.Length == 0)
            {
                bannerFiles = new Dictionary<Guid, string>();
                Broadcast(new Dictionary<string, object> { ["type"] = "banners", ["dir"] = "" });
                return;
            }

            var asks = Db.Platforms.Select(p => new BannerFolder.Ask { Id = p.Id, Name = p.Name ?? "", SpecId = p.SpecificationId }).ToList();
            /* the platforms there are games of: the ones worth saying they have no banner. A game without a platform is a PC one on the shelf */
            var showHidden = plugin.Settings.ShowHidden;
            var used = new HashSet<string>();
            foreach (var g in Db.Games.Where(g => showHidden || !g.Hidden)) used.Add(g.Platforms?.FirstOrDefault()?.Name ?? "PC");
            if (used.Contains("PC") && asks.All(a => a.Name != "PC")) asks.Add(new BannerFolder.Ask { Id = Guid.Empty, Name = "PC", SpecId = "pc_windows" });

            Task.Run(() =>
            {
                var message = new Dictionary<string, object> { ["type"] = "banners", ["dir"] = dir };
                var found = new Dictionary<Guid, string>();
                try
                {
                    if (!Directory.Exists(dir)) message["gone"] = true;
                    else found = BannerFolder.Find(dir, asks);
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
                OnUi(() =>
                {
                    /* another folder was chosen meanwhile: that one's answer counts */
                    if (turn != bannerTurn) return;
                    bannerFiles = found;
                    Broadcast(message);
                });
            });
        }

        private static string Stamp(string file)
        {
            try { var i = new FileInfo(file); return i.Length + "|" + i.LastWriteTimeUtc.Ticks; }
            catch { return ""; }
        }

        /// <summary>A platform's banner as it is (they may be see-through), on a worker thread, from LoadMedia.</summary>
        private MediaFile LoadBanner(Guid platform)
        {
            if (!bannerFiles.TryGetValue(platform, out var path) || !File.Exists(path) || new FileInfo(path).Length > BannerFolder.MaxBytes) return null;
            var ext = Path.GetExtension(path).ToLowerInvariant();
            return new MediaFile { Bytes = File.ReadAllBytes(path), ContentType = ext == ".png" ? "image/png" : ext == ".webp" ? "image/webp" : ext == ".gif" ? "image/gif" : ext == ".bmp" ? "image/bmp" : "image/jpeg" };
        }
    }
}
