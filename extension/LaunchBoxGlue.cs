using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace MyVLibrary
{
    /// <summary>
    /// The page's "lb" messages: pictures for the case from LaunchBox's games database (LaunchBoxDb.cs).
    ///   status            what there is (and what is going on: downloading, indexing)
    ///   update            the database downloaded again
    ///   cancel            stops a download under way
    ///   find   id, name   the games of the database that may be this one, with all their pictures (name: to search by another);
    ///                     kind: another place to look in instead (ArtSources.cs: "steam", "sgdb", "libretro"; notes: the key)
    ///   pics   kind, url  the covers of one of SteamGridDB's games (url: its number), for the one picked in the list
    ///   save   id, kind, url   that picture (url: its file in the database, or an address one of the other places gave)
    ///          kept as the game's picture of that kind
    ///   auto   id, kind, data  the sure match only, and of it the first picture of each kind asked for (kind: "back,spine,disc")
    /// data is the regions to prefer ("es", "eu", "na", "jp"). The answers come back as type "lb" with the same act
    /// ("found" for find, "saved" for save). Everything slow runs off the window's thread; the answers and the saving
    /// go back to it. Nothing here knows about Playnite: how to read a game and how to keep a picture are handed in.
    /// </summary>
    internal sealed class LaunchBoxGlue
    {
        public sealed class GameInfo
        {
            public string Name;
            public int? Year;
            public List<string> SpecIds;
            public List<string> Platforms;
            /* its number in the Steam store, when the game is Steam's */
            public string SteamId;
        }

        private static readonly string[] Kinds = { "front", "back", "spine", "full", "disc" };

        private readonly LaunchBoxDb db;
        private readonly Action<Exception, string> log;
        private CancellationTokenSource cancel = new CancellationTokenSource();
        private DateTime shown;

        public LaunchBoxGlue(string dir, Action<Exception, string> log)
        {
            db = new LaunchBoxDb(dir);
            this.log = log;
        }

        /// <summary>
        /// One message. ui: the window's thread (the answers and the saving go there); post: sends to the page;
        /// game: what the library knows of a game, by its id; keep: keeps a picture (id, kind, data address).
        /// </summary>
        public void Handle(string act, string id, string name, string kind, string url, string data, string notes,
            SynchronizationContext ui, Action<object> post, Func<string, GameInfo> game, Action<string, string, string> keep)
        {
            Action<object> send = msg =>
            {
                if (ui != null) ui.Post(_ => Try(() => post(msg)), null);
                else Try(() => post(msg));
            };

            switch (act)
            {
                case "status":
                    send(Status());
                    break;
                case "cancel":
                    cancel.Cancel();
                    cancel = new CancellationTokenSource();
                    break;
                case "update":
                    Ready(true, send).ContinueWith(t => send(Status()), TaskScheduler.Default);
                    break;
                case "find":
                    if (kind == "steam" || kind == "sgdb" || kind == "libretro") FindElsewhere(kind, id, name, data, notes, send, game);
                    else Find(id, name, data, send, game);
                    break;
                case "pics":
                    Pics(id, url, notes, send);
                    break;
                case "save":
                    Save(id, kind, url, ui, send, keep);
                    break;
                case "auto":
                    Auto(id, kind, data, ui, send, game, keep);
                    break;
            }
        }

        private void Try(Action a)
        {
            try
            {
                a();
            }
            catch (Exception e)
            {
                log?.Invoke(e, "LaunchBox");
            }
        }

        private Dictionary<string, object> Status()
        {
            var s = db.Status();
            return new Dictionary<string, object>
            {
                ["type"] = "lb",
                ["act"] = "status",
                ["ready"] = s.Ready,
                ["busy"] = s.Busy,
                ["progress"] = Math.Round(s.Progress, 3),
                ["error"] = s.Error,
                ["date"] = s.Date?.ToString("yyyy-MM-dd"),
                ["games"] = s.Games
            };
        }

        /// <summary>The database ready to be searched, telling the page how the download and the indexing go.</summary>
        private Task Ready(bool refresh, Action<object> send)
        {
            var ct = cancel.Token;
            return db.EnsureAsync(refresh, (what, k) =>
            {
                var now = DateTime.UtcNow;
                if ((now - shown).TotalMilliseconds < 400 && k < 1) return;
                shown = now;
                send(new Dictionary<string, object> { ["type"] = "lb", ["act"] = "status", ["ready"] = false, ["busy"] = what, ["progress"] = Math.Round(k, 3) });
            }, ct);
        }

        private static GameInfo Info(string id, string name, Func<string, GameInfo> game)
        {
            var g = string.IsNullOrEmpty(id) ? null : game(id);
            if (g == null && string.IsNullOrWhiteSpace(name)) return null;
            g = g ?? new GameInfo();
            /* searched by another name: the platform and the year still help */
            if (!string.IsNullOrWhiteSpace(name)) g.Name = name.Trim();
            return g;
        }

        private static List<object> Results(List<LaunchBoxDb.Match> found)
        {
            return found.Select(r => (object)new Dictionary<string, object>
            {
                ["id"] = r.Id,
                ["name"] = r.Name,
                ["platform"] = r.Platform,
                ["year"] = r.Year > 0 ? (object)r.Year : null,
                ["score"] = r.Score,
                ["sure"] = r.Sure,
                ["pictures"] = r.Pictures.Select(p => (object)new Dictionary<string, object> { ["kind"] = p.Kind, ["type"] = p.Type, ["region"] = p.Region, ["file"] = p.File }).ToList()
            }).ToList();
        }

        private void Find(string id, string name, string region, Action<object> send, Func<string, GameInfo> game)
        {
            var g = Info(id, name, game);
            Action<Dictionary<string, object>> reply = more =>
            {
                var msg = new Dictionary<string, object> { ["type"] = "lb", ["act"] = "found", ["id"] = id, ["query"] = g?.Name };
                foreach (var p in more) msg[p.Key] = p.Value;
                send(msg);
            };
            if (g == null || string.IsNullOrWhiteSpace(g.Name))
            {
                reply(new Dictionary<string, object> { ["results"] = new List<object>() });
                return;
            }

            Ready(false, send).ContinueWith(t =>
            {
                if (t.IsFaulted || t.IsCanceled)
                {
                    reply(new Dictionary<string, object> { ["error"] = Why(t) });
                    return;
                }

                try
                {
                    reply(new Dictionary<string, object> { ["results"] = Results(db.Find(g.Name, g.SpecIds, g.Platforms, g.Year, region)) });
                }
                catch (Exception e)
                {
                    log?.Invoke(e, "LaunchBox find");
                    reply(new Dictionary<string, object> { ["error"] = e.Message });
                }
            }, TaskScheduler.Default);
        }

        private static string Why(Task t) => t.IsCanceled ? "cancelled" : t.Exception?.GetBaseException() is UnauthorizedAccessException ? "key" : t.Exception?.GetBaseException().Message ?? "error";

        private static List<object> Results(List<ArtSources.Hit> found)
        {
            return found.Select(r => (object)new Dictionary<string, object>
            {
                ["id"] = r.Id,
                ["name"] = r.Name,
                ["platform"] = r.Platform,
                ["year"] = r.Year > 0 ? (object)r.Year : null,
                ["sure"] = r.Sure,
                ["pictures"] = Pics(r.Pictures)
            }).ToList();
        }

        private static List<object> Pics(List<ArtSources.Pic> pics) => pics.Select(p => (object)new Dictionary<string, object>
        {
            ["kind"] = p.Kind, ["type"] = p.Type, ["region"] = p.Region, ["file"] = p.File, ["thumb"] = p.Thumb,
            ["w"] = p.Width > 0 ? (object)p.Width : null, ["h"] = p.Height > 0 ? (object)p.Height : null
        }).ToList();

        /// <summary>The same as Find, in Steam, SteamGridDB or libretro's lists (ArtSources.cs).</summary>
        private void FindElsewhere(string source, string id, string name, string region, string key, Action<object> send, Func<string, GameInfo> game)
        {
            var g = Info(id, name, game);
            Action<Dictionary<string, object>> reply = more =>
            {
                var msg = new Dictionary<string, object> { ["type"] = "lb", ["act"] = "found", ["id"] = id, ["source"] = source, ["query"] = g?.Name };
                foreach (var p in more) msg[p.Key] = p.Value;
                send(msg);
            };
            if (g == null || string.IsNullOrWhiteSpace(g.Name))
            {
                reply(new Dictionary<string, object> { ["results"] = new List<object>() });
                return;
            }

            /* searched by another name, the Steam number no longer says which game it is */
            var steamId = string.IsNullOrWhiteSpace(name) ? g.SteamId : null;
            var ct = cancel.Token;
            Task<List<ArtSources.Hit>> work = source == "steam" ? ArtSources.SteamAsync(g.Name, steamId, ct)
                : source == "sgdb" ? ArtSources.SgdbAsync(key, g.Name, steamId, ct)
                : ArtSources.LibretroAsync(db.Dir, g.Name, g.SpecIds, region, ct);
            work.ContinueWith(t =>
            {
                if (t.IsFaulted || t.IsCanceled)
                {
                    if (t.IsFaulted && !(t.Exception.GetBaseException() is UnauthorizedAccessException)) log?.Invoke(t.Exception.GetBaseException(), "Pictures from " + source);
                    reply(new Dictionary<string, object> { ["error"] = Why(t) });
                    return;
                }

                reply(new Dictionary<string, object> { ["results"] = Results(t.Result) });
            }, TaskScheduler.Default);
        }

        /// <summary>The covers of one SteamGridDB game (the list shows them only for the one picked).</summary>
        private void Pics(string id, string sgdbId, string key, Action<object> send)
        {
            ArtSources.SgdbGridsAsync(key, sgdbId, cancel.Token).ContinueWith(t =>
            {
                var msg = new Dictionary<string, object> { ["type"] = "lb", ["act"] = "pics", ["id"] = id, ["source"] = "sgdb", ["hit"] = sgdbId };
                if (t.IsFaulted || t.IsCanceled)
                {
                    if (t.IsFaulted && !(t.Exception.GetBaseException() is UnauthorizedAccessException)) log?.Invoke(t.Exception.GetBaseException(), "Pictures from SteamGridDB");
                    msg["error"] = Why(t);
                }
                else msg["pictures"] = Pics(t.Result);
                send(msg);
            }, TaskScheduler.Default);
        }

        /* a picture as the card hands one over: a data address */
        private static string DataUrl(Tuple<byte[], string> pic) => "data:" + pic.Item2 + ";base64," + Convert.ToBase64String(pic.Item1);

        private void Save(string id, string kind, string file, SynchronizationContext ui, Action<object> send, Action<string, string, string> keep)
        {
            Action<bool, string> done = (ok, error) => send(new Dictionary<string, object> { ["type"] = "lb", ["act"] = "saved", ["id"] = id, ["kind"] = kind, ["file"] = file, ["ok"] = ok, ["error"] = error });
            var elsewhere = ArtSources.IsPicture(file);
            if (string.IsNullOrEmpty(id) || !Kinds.Contains(kind) || !(elsewhere || LaunchBoxDb.IsFile(file)))
            {
                done(false, "bad request");
                return;
            }

            (elsewhere ? ArtSources.PictureAsync(file, cancel.Token) : LaunchBoxDb.PictureAsync(file, cancel.Token)).ContinueWith(t =>
            {
                if (t.IsFaulted || t.IsCanceled)
                {
                    if (t.IsFaulted) log?.Invoke(t.Exception.GetBaseException(), "LaunchBox picture " + file);
                    done(false, Why(t));
                    return;
                }

                var data = DataUrl(t.Result);
                Action store = () =>
                {
                    try
                    {
                        keep(id, kind, data);
                        done(true, null);
                    }
                    catch (Exception e)
                    {
                        log?.Invoke(e, "LaunchBox save");
                        done(false, e.Message);
                    }
                };
                if (ui != null) ui.Post(_ => store(), null);
                else store();
            }, TaskScheduler.Default);
        }

        /// <summary>For filling in what is missing across the library: only a sure match, and only the kinds asked for.</summary>
        private void Auto(string id, string kinds, string region, SynchronizationContext ui, Action<object> send, Func<string, GameInfo> game, Action<string, string, string> keep)
        {
            var g = Info(id, null, game);
            var want = (kinds ?? "").Split(',').Select(k => k.Trim()).Where(k => Kinds.Contains(k)).Distinct().ToList();
            Action<Dictionary<string, object>> reply = more =>
            {
                var msg = new Dictionary<string, object> { ["type"] = "lb", ["act"] = "auto", ["id"] = id };
                foreach (var p in more) msg[p.Key] = p.Value;
                send(msg);
            };
            if (g == null || string.IsNullOrWhiteSpace(g.Name) || want.Count == 0)
            {
                reply(new Dictionary<string, object> { ["result"] = "none", ["saved"] = new List<object>() });
                return;
            }

            var ct = cancel.Token;
            Ready(false, send).ContinueWith(async t =>
            {
                if (t.IsFaulted || t.IsCanceled)
                {
                    reply(new Dictionary<string, object> { ["result"] = "error", ["error"] = Why(t), ["saved"] = new List<object>() });
                    return;
                }

                var saved = new List<object>();
                try
                {
                    var found = db.Find(g.Name, g.SpecIds, g.Platforms, g.Year, region, 2);
                    var best = found.FirstOrDefault();
                    if (best == null || !best.Sure)
                    {
                        reply(new Dictionary<string, object> { ["result"] = best == null ? "none" : "unsure", ["match"] = best?.Name, ["saved"] = saved });
                        return;
                    }

                    foreach (var kind in want)
                    {
                        if (ct.IsCancellationRequested) break;
                        var pic = best.Pictures.FirstOrDefault(p => p.Kind == kind);
                        if (pic == null) continue;
                        var got = await LaunchBoxDb.PictureAsync(pic.File, ct).ConfigureAwait(false);
                        var data = DataUrl(got);
                        var kept = new TaskCompletionSource<bool>();
                        Action store = () =>
                        {
                            try
                            {
                                keep(id, kind, data);
                                kept.SetResult(true);
                            }
                            catch (Exception e)
                            {
                                log?.Invoke(e, "LaunchBox save");
                                kept.SetResult(false);
                            }
                        };
                        if (ui != null) ui.Post(_ => store(), null);
                        else store();
                        if (await kept.Task.ConfigureAwait(false)) saved.Add(kind);
                    }

                    reply(new Dictionary<string, object> { ["result"] = "ok", ["match"] = best.Name, ["platform"] = best.Platform, ["saved"] = saved });
                }
                catch (Exception e)
                {
                    if (!(e is OperationCanceledException)) log?.Invoke(e, "LaunchBox auto");
                    reply(new Dictionary<string, object> { ["result"] = "error", ["error"] = e is OperationCanceledException ? "cancelled" : e.Message, ["saved"] = saved });
                }
            }, TaskScheduler.Default);
        }
    }
}
