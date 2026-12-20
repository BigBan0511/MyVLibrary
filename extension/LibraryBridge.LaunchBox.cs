using System;
using System.IO;
using System.Linq;
using System.Threading;

namespace MyVLibrary
{
    /// <summary>
    /// Pictures for the case found on the internet, in LaunchBox's games database, Steam, SteamGridDB or libretro's
    /// lists: the card's "Search the internet" and Settings' "Fill in what is missing" (the page's "lb" messages,
    /// LaunchBoxGlue.cs, ArtSources.cs). What is chosen is kept
    /// exactly as a picture added by hand from the card (SetArt), under the same names.
    /// </summary>
    public partial class LibraryBridge
    {
        private LaunchBoxGlue launchBox;

        private void LaunchBoxAction(ShelfHost host, PageMessage m)
        {
            if (launchBox == null)
            {
                launchBox = new LaunchBoxGlue(Path.Combine(plugin.GetPluginUserDataPath(), "launchbox"), (e, what) => logger.Warn(e, "MyVLibrary: " + what));
            }

            launchBox.Handle(m.act, m.id, m.name, m.kind, m.url, m.data, m.notes, SynchronizationContext.Current, host.Post, LaunchBoxGame,
                (id, kind, data) => SetArt(host, new PageMessage { type = "setArt", id = id, kind = kind, data = data }));
        }

        private LaunchBoxGlue.GameInfo LaunchBoxGame(string id)
        {
            var g = Find(id);
            if (g == null) return null;
            var platforms = g.Platforms ?? Enumerable.Empty<Playnite.SDK.Models.Platform>();
            return new LaunchBoxGlue.GameInfo
            {
                Name = g.Name,
                Year = g.ReleaseYear,
                SpecIds = platforms.Select(p => p.SpecificationId).Where(s => !string.IsNullOrEmpty(s)).ToList(),
                Platforms = platforms.Select(p => p.Name).Where(s => !string.IsNullOrEmpty(s)).ToList(),
                SteamId = g.PluginId.ToString().Equals(ArtSources.SteamPlugin, StringComparison.OrdinalIgnoreCase) ? g.GameId : null
            };
        }
    }
}
