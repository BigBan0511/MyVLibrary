
/* =====================================================================
   PLAYNITE BRIDGE
   The MyVLibrary extension hosts this page in WebView2. Both sides talk
   with small JSON messages; covers come from https://media.myvlibrary/
   (resized and cached by the extension). With ?mock the same code runs
   against a pretend Playnite, for testing in a normal browser.
   ===================================================================== */
const MEDIA = 'https://media.myvlibrary/';
/* Playnite's platforms, to move a game to another one from its card */
let PLATFORMS = [];
const PLAT_SHORT = [
  [/playstation 5|ps5/i, 'PS5'], [/playstation 4|ps4/i, 'PS4'], [/playstation 3|ps3/i, 'PS3'], [/playstation 2|ps2/i, 'PS2'], [/playstation vita|psvita|ps vita/i, 'VITA'], [/psp|playstation portable/i, 'PSP'], [/playstation|psx|ps1/i, 'PS1'],
  [/xbox series/i, 'XSX'], [/xbox one/i, 'XONE'], [/xbox 360/i, 'X360'], [/xbox/i, 'XBOX'],
  [/switch 2/i, 'SWITCH 2'], [/switch/i, 'SWITCH'], [/wii u/i, 'WII U'], [/wii/i, 'WII'], [/gamecube/i, 'GC'], [/nintendo 64|n64/i, 'N64'], [/super nintendo|snes|super famicom/i, 'SNES'], [/nintendo entertainment|nes\b|famicom/i, 'NES'],
  [/3ds/i, '3DS'], [/nintendo ds|\bnds\b/i, 'DS'], [/game boy advance|gba/i, 'GBA'], [/game boy color|gbc/i, 'GBC'], [/game boy/i, 'GB'],
  [/dreamcast/i, 'DC'], [/saturn/i, 'SATURN'], [/sega cd|mega-cd|mega cd/i, 'MEGA CD'], [/genesis|mega drive/i, 'MD'], [/master system/i, 'SMS'], [/game gear/i, 'GG'],
  [/neo ?geo/i, 'NEO GEO'], [/pc engine|turbografx/i, 'PCE'], [/3do/i, '3DO'], [/arcade|mame/i, 'ARCADE'],
  [/windows|pc\b|\(windows\)|dos/i, 'PC'], [/linux/i, 'LINUX'], [/mac/i, 'MAC'], [/android/i, 'ANDROID'], [/ios/i, 'IOS']
];
function shortPlat(name) { if (!name) return 'PC'; for (const [re, s] of PLAT_SHORT) if (re.test(name)) return s; return name.split(/\s+/).pop().slice(0, 7).toUpperCase(); }
function defaultPal(seed) { const h = hash(seed) % 360; return [hslHex(h, .35, .14), hslHex(h + 10, .3, .3), hslHex(h + 160, .55, .55), hslHex(h + 30, .6, .8), '#f6f2ea']; }
function htmlToText(html) {
  if (!html) return '';
  if (!/[<&]/.test(html)) return html.trim();
  /* DOMParser builds an inert document: no scripts run, no images load */
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed').forEach(n => n.remove());
  doc.querySelectorAll('br').forEach(n => n.replaceWith('\n'));
  doc.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr').forEach(n => n.append('\n\n'));
  return (doc.body.textContent || '').replace(/[ \t ]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
}
/* a cover's colours: a dark base for the spine and plastic, its strongest colour as accent */
function paletteOf(img) {
  const W = 24, H = 34, c = mkCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, W, H); let d;
  try { d = x.getImageData(0, 0, W, H).data; } catch (e) { return null; }
  let r = 0, g = 0, b = 0, n = 0, best = null, bestS = -1, light = null, bestL = -1;
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2]; r += R; g += G; b += B; n++;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
    const score = s * (l > .25 && l < .78 ? 1 : .35); if (score > bestS) { bestS = score; best = [R, G, B]; }
    if (l > bestL) { bestL = l; light = [R, G, B]; }
  }
  const hx = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const avg = hx([r / n, g / n, b / n]);
  return [mix(avg, '#000000', .5), avg, hx(best), mix(hx(light), '#ffffff', .25), '#f6f2ea'];
}

const LIB = {
  pending: new Map(), pendingFetch: new Map(), fetched: new Map(), imgs: new Map(), queue: [], loading: 0, statusIds: {}, catIds: {}, booted: null, bootRes: null, hostPad: false, front: null, paused: false,
  send(type, data = {}) { const m = Object.assign({ type }, data); try { if (HOST) HOST.postMessage(m); else if (MOCK) MOCKHOST.receive(m); } catch (e) { console.error(e); } },
  boot() { this.booted = new Promise(res => { this.bootRes = res; }); this.send('ready', { version: 1 }); return this.booted; },
  /* films and series: their pictures come from Jellyfin, through the extension */
  coverUrl(g, w) { if (g.music) return MOCK ? `mock:cover:${g.coverId}:${w}` : `${MEDIA}nd/cover/${encodeURIComponent(g.coverId)}?w=${w}`; if (g.video) return MOCK ? `mock:cover:${g.jf}:${w}` : `${MEDIA}jf/${g.jf}/Primary?w=${w}&v=${encodeURIComponent(g.ver || '')}`; return MOCK ? `mock:cover:${g.id}:${w}` : `${MEDIA}cover/${g.id}?w=${w}&v=${encodeURIComponent(g.ver || '')}`; },
  logoUrl(g) { if (g.video) return MOCK ? `mock:logo:${g.jf}:0` : `${MEDIA}jf/${g.jf}/Logo?w=640&v=${encodeURIComponent(g.ver || '')}`; return MOCK ? `mock:logo:${g.id}:0` : `https://extra.myvlibrary/${g.id}/Logo.png`; },
  bgUrl(g, w) { if (g.video) return MOCK ? `mock:bg:${g.jf}:${w}` : `${MEDIA}jf/${g.jf}/Backdrop?w=${w}&v=${encodeURIComponent(g.ver || '')}`; return MOCK ? `mock:bg:${g.id}:${w}` : `${MEDIA}bg/${g.id}?w=${w}&v=${encodeURIComponent(g.ver || '')}`; },
  img(url) {
    if (this.imgs.has(url)) return this.imgs.get(url);
    const p = MOCK && url.startsWith('mock:') ? Promise.resolve(MOCKHOST.image(url)) : new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    this.imgs.set(url, p); if (this.imgs.size > 900) { const k = this.imgs.keys().next().value; this.imgs.delete(k); }
    return p;
  },
  /* the game's real pictures, from its ExtraMetadata folder (or, in the pretend Playnite, kept in memory) */
  manualUrl(g) { return MOCK && /^blob:/.test(g.manualVer) ? g.manualVer : `${MEDIA}manual/${g.id}?v=${encodeURIComponent(g.manualVer)}`; },
  scanUrl(g, kind) { const v = g.scans && g.scans[kind]; if (!v) return null; return /^(data|mock):/.test(v) ? v : `https://extra.myvlibrary/${encodeURIComponent(g.id)}/${v}`; },
  scansFor(g, kinds) {
    if (!g.real || !g.scans) return Promise.resolve(false);
    const key = g.scanKey, jobs = kinds.filter(k => g.scans[k] && !g.scanLoaded[k]).map(k => { g.scanLoaded[k] = true; return this.img(this.scanUrl(g, k)).then(img => { if (!img || g.scanKey !== key) return; g.scanImg[k] = img; if (k === 'full') splitWrap(g, img); }); });
    return jobs.length ? Promise.all(jobs).then(() => true) : Promise.resolve(false);
  },
  needsSpineArt(g) { return !!g.scans && ((g.scans.spine && !g.scanLoaded.spine) || (g.scans.full && !g.scanLoaded.full)); },
  /* the illustrated spines want the background picture, small (films, series and albums keep their own spines) */
  needsSpineBg(g) { return prefs.spine !== 'plain' && !g.video && !g.music && g.hasBg && !g.bgSmall && !g.bg && !g.bgTried; },
  /* spines need a small cover each: load them a few at a time, nearest first */
  pageShown(list) {
    if (!PLAYNITE) return;
    this.queue = list.filter(g => g.real && ((g.hasCover && !g.coverSmall) || (g.hasLogo && !g.logo) || this.needsSpineArt(g) || this.needsSpineBg(g)));
    for (let k = 0; k < 6; k++) this.pump();
    /* the face-out ones show their front: load it straight away */
    navOrder.filter(c => c.faceOut).forEach(c => { this.bigCover(c.g); const S = c.g.scans; if (S && (S.front || S.full)) this.scansFor(c.g, ['front', 'full']).then(n => { if (n) this.refresh(c.g, false); }); });
  },
  pump() {
    if (this.loading >= 6) return; const g = this.queue.shift(); if (!g) return; this.loading++;
    const jobs = [];
    if (g.hasCover && !g.coverSmall) jobs.push(this.img(this.coverUrl(g, 200)).then(img => { if (img) { g.coverSmall = img; if (!g.palFromCover) { const p = paletteOf(img); if (p) { g.pal = p; g.palFromCover = true; } } } }));
    if (g.hasLogo && !g.logo) jobs.push(this.img(this.logoUrl(g)).then(img => { if (img) g.logo = img; }));
    if (this.needsSpineArt(g)) jobs.push(this.scansFor(g, ['spine', 'full']));
    if (this.needsSpineBg(g)) { g.bgTried = true; jobs.push(this.img(this.bgUrl(g, 480)).then(img => { if (img) g.bgSmall = img; })); }
    Promise.all(jobs).then(() => { this.loading--; this.refresh(g, false); this.pump(); });
  },
  refresh(g, detail) {
    /* (in the row of covers every case faces out, and all it shows is its cover: the rest waits until it is in your hands) */
    for (const c of casesOf(g)) { c.dirty = true; c.refreshSpine(); c.edgeTint(); if (detail && c === active || c.faceOut || c === active) c.ensureDetail(); }
  },
  bigCover(g) {
    if (!g.real || !g.hasCover || g.cover || g.bigLoading) return g.bigLoading || Promise.resolve();
    return (g.bigLoading = this.img(this.coverUrl(g, 720)).then(i => { if (i) { g.cover = i; if (!g.palFromCover) { const p = paletteOf(i); if (p) { g.pal = p; g.palFromCover = true; } } } g.bigLoading = null; this.refresh(g, false); }));
  },
  /* the cover at twice the size, for a case printed fine (the one in your hands, the ones at the front of the row of
     covers). Only the last few games asked for keep theirs: a library gone through cover by cover would otherwise
     hold every one of them in memory */
  hiList: [],
  shrunk(im, w) { const iw = imgW(im), ih = imgH(im); if (!iw || iw <= w) return im; const c = mkCanvas(w, Math.round(ih * w / iw)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; },
  hiCover(g) {
    if (!g.real || !g.hasCover) return Promise.resolve();
    const i = this.hiList.indexOf(g); if (i >= 0) this.hiList.splice(i, 1); this.hiList.push(g);
    while (this.hiList.length > 8) { const o = this.hiList.shift(); if (o.coverHi) { this.imgs.delete(this.coverUrl(o, 1440)); if (o.cover === o.coverHi) o.cover = o.coverMid || this.shrunk(o.coverHi, 720); o.coverHi = null; } }
    if (g.coverHi || g.hiLoading) return g.hiLoading || Promise.resolve();
    return (g.hiLoading = this.img(this.coverUrl(g, 1440)).then(i => { g.hiLoading = null; if (!i || !this.hiList.includes(g)) return; g.coverMid = g.cover && g.cover !== i ? g.cover : g.coverMid; g.cover = g.coverHi = i; }));
  },
  /* pointing at a game is a good moment to start loading what its case will need */
  prefetch(g) { if (!PLAYNITE || !g || !g.real) return; this.bigCover(g); if (!g.video && !g.music && !g.detailLoaded && !g.detailLoading) this.detail(g); },
  /* everything the case needs in your hands: the big cover, the background, the description.
     Picking waits a moment for it; whatever arrives later still gets painted on */
  prepare(g, timeout = 1500) {
    /* (in your hands the case is printed fine: its cover is asked for at twice the size) */
    const jobs = [hiK() > 1 ? this.hiCover(g) : this.bigCover(g), this.scansFor(g, SCAN_KINDS), manualCoverFor(g)];
    if (g.hasBg && !g.bg) jobs.push(this.img(this.bgUrl(g, 1280)).then(i => { if (i) g.bg = i; }));
    if (!g.detailLoaded && !g.video && !g.music) jobs.push(g.detailLoading || this.detail(g));
    const all = Promise.all(jobs).then(() => { this.refresh(g, true); this.media(g); });
    return Promise.race([all, new Promise(r => setTimeout(r, timeout))]).then(() => this.refresh(g, true));
  },
  detail(g) {
    return (g.detailLoading = new Promise(res => {
      const done = () => { g.detailLoading = null; res(); };
      this.pending.set(g.id, done); this.send('detail', { id: g.id });
      setTimeout(() => { if (this.pending.get(g.id) === done) { this.pending.delete(g.id); done(); } }, 4000);
    }));
  },
  /* pictures and trailer from the description (or from Extra Metadata Loader), for the back and the TV */
  media(g) {
    if (!g.real || g.mediaLoading || g.mediaDone) return;
    g.mediaLoading = true; const jobs = [];
    (g.imageUrls || []).slice(0, 6).forEach(u => jobs.push(this.fetchRemote(g, u).then(local => local && this.img(local)).then(i => { if (i && imgW(i) >= 200) (g.shots = g.shots || []).push(i); })));
    const remoteVideo = !g.trailerUrl && (g.videoUrls || [])[0];
    if (remoteVideo) jobs.push(this.fetchRemote(g, remoteVideo).then(local => { if (local) g.trailerUrl = local; }));
    Promise.all(jobs).then(() => { g.mediaLoading = false; g.mediaDone = true; this.refresh(g, true); if (active && active.g === g) startTrailer(active); });
  },
  fetchRemote(g, url) {
    if (MOCK) return Promise.resolve(MOCKHOST.remote(url));
    if (this.fetched.has(url)) return this.fetched.get(url);
    const p = new Promise(res => { this.pendingFetch.set(url, res); this.send('fetch', { id: g.id, url }); setTimeout(() => { if (this.pendingFetch.get(url) === res) { this.pendingFetch.delete(url); res(null); } }, 90000); });
    this.fetched.set(url, p); return p;
  },
  start(g) { this.send('start', { id: g.id }); },
  /* a series' seasons and a season's episodes, asked for when the series is picked */
  jfAsk(type, key, data) {
    return new Promise(res => {
      const done = v => { if (this.pending.get(key) === done) this.pending.delete(key); res(v); };
      this.pending.set(key, done); this.send(type, data);
      setTimeout(() => { if (this.pending.get(key) === done) { this.pending.delete(key); toast(T('Jellyfin no ha contestado.')); res(null); } }, 15000);
    });
  },
  jfSeasons(g) { return this.jfAsk('jfSeasons', 'S:' + g.jf, { id: g.jf }); },
  jfEpisodes(g, s) { return this.jfAsk('jfEpisodes', 'E:' + s.id, { id: g.jf, season: s.id }); },
  /* a film or series from Jellyfin, as the shelf keeps it */
  fromVideo(r, old) {
    const now = Date.now(), days = iso => { if (!iso) return null; const t = Date.parse(iso); return isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 864e5)); };
    const g = old || { id: 'jf:' + r.id, jf: r.id, video: true, real: true, cats: [], ach: [0, 0], hours: 0, font: 'saira', tag: '', tpos: 'top', artOpt: {}, tear: 0 };
    Object.assign(g, {
      kind: r.type === 'Series' ? 'series' : 'movie', t: r.name || T('Sin título'), sort: r.sort || r.name || '', year: r.year || null, lib: r.lib || T('Vídeo'), libOrder: r.libOrder ?? 99,
      genre: (r.genres || []).slice(0, 2).join(' / '), genres: r.genres || [], sum: r.overview || '', runtime: r.runtime || 0, played: !!r.played, pos: r.pos || 0,
      last: days(r.lastPlayed), added: days(r.added), dev: (r.studios || []).slice(0, 2).join(', '), pub: '', ageRating: r.rating || '', community: r.community || null,
      episodes: r.episodes ?? null, hasCover: !!r.hasCover, hasBg: !!r.hasBg, hasLogo: !!r.hasLogo, sessions: r.played ? 1 : 0, installed: true
    });
    g.status = g.kind === 'series' ? (r.played ? VSTAT.watched : r.unplayed === 0 ? VSTAT.watched : r.unplayed != null && r.episodes && r.unplayed < r.episodes ? VSTAT.partial : VSTAT.none) : videoStatus(g);
    if (old && old.ver !== r.ver) { g.cover = g.coverSmall = g.bg = g.coverHi = g.coverMid = null; g.palFromCover = false; }
    g.ver = r.ver || ''; if (!g.pal) g.pal = defaultPal(g.id);
    if (!old) {
      g.wrapped = g.kind === 'movie' ? !g.played && !g.pos && g.last === null : g.status === VSTAT.none && g.last === null;
      g.dust = g.wrapped ? 0 : dustFor(g.last !== null ? g.last : (g.added ?? 0));
      restoreUi(g); if (g.wrapped) g.dust = 0; g.dust0 = g.dust;
    }
    resolveFmt(g);
    return g;
  },
  setVideos(m) {
    const old = new Map(GAMES.filter(g => g.video).map(g => [g.id, g]));
    for (let i = GAMES.length - 1; i >= 0; i--) if (GAMES[i].video && !(active && active.g === GAMES[i])) GAMES.splice(i, 1);
    (m.items || []).forEach(r => { const o = old.get('jf:' + r.id); if (o && active && active.g === o) this.fromVideo(r, o); else GAMES.push(this.fromVideo(r, o)); });
    this.player = m.player || '';
    renderSysbar(); if (mode === 'shelf' && !busy) relayout(); else pendingRelayout = true;
  },
  /* music from Navidrome: a song's sound comes through the extension, which keeps it on disk while it plays */
  trackUrl(t) { return `${MEDIA}nd/stream/${encodeURIComponent(t.id)}?f=${encodeURIComponent(t.suffix || '')}`; },
  musicItem(old, pre, id, kind, t, year, extra) {
    const gid = `nd:${pre}:${id}`, g = old.get(gid) || { id: gid, music: true, real: true, cats: [], ach: [0, 0], hours: 0, sessions: 0, status: '', font: 'saira', tag: '', tpos: 'top', artOpt: {}, tear: 0, wrapped: false, notes: '' };
    Object.assign(g, { kind, nd: id, t: t || T('Sin título'), sort: t || '', year: year || null, sec: { album: 'Álbumes', artist: 'Artistas', song: 'Canciones', playlist: 'Listas' }[kind], last: null, added: null, installed: true }, extra);
    g.secOrder = MSEC.indexOf(g.sec); g.hasCover = !!g.coverId; if (!g.pal) g.pal = defaultPal(gid);
    if (g.dust == null) { g.dust = 0; restoreUi(g); g.dust0 = g.dust; }
    resolveMusicFmt(g); return g;
  },
  musicItems(m, old) {
    const out = [], albums = new Map(), TR = new Map(), withSongs = new Set();
    (m.albums || []).forEach(a => { const g = this.musicItem(old, 'al', a.id, 'album', a.name, a.year, { artist: a.artist || '', artistId: a.artistId || '', genre: a.genre || '', coverId: a.coverArt || '', tracks: [], dur: a.duration || 0, dev: a.artist || '' }); albums.set(a.id, g); out.push(g); });
    (m.songs || []).forEach(s => {
      const al = albums.get(s.albumId), tr = { id: s.id, t: s.title || T('Sin título'), artist: s.artist || '', artistId: s.artistId || '', album: s.album || '', albumId: s.albumId || '', year: s.year || (al && al.year) || null, n: s.track || null, disc: s.disc || 1, dur: s.duration || 0, suffix: s.suffix || '', real: true, g: al };
      TR.set(s.id, tr); if (al) al.tracks.push(tr); withSongs.add(tr.artistId);
      out.push(this.musicItem(old, 'so', s.id, 'song', tr.t, tr.year, { artist: tr.artist, album: tr.album, genre: s.genre || '', coverId: s.coverArt || (al && al.coverId) || '', track: tr, sort: tr.t + ' ' + tr.artist, dev: tr.artist }));
    });
    albums.forEach(g => { g.tracks.sort((a, b) => (a.disc - b.disc) || (a.n || 0) - (b.n || 0)); if (!g.dur) g.dur = sumDur(g.tracks); });
    (m.artists || []).forEach(a => { if (withSongs.has(a.id)) out.push(this.musicItem(old, 'ar', a.id, 'artist', a.name, null, { coverId: a.coverArt || '', dev: a.name })); });
    (m.playlists || []).forEach(p => { const tracks = (p.entries || []).map(id => TR.get(id)).filter(Boolean); if (tracks.length) out.push(this.musicItem(old, 'pl', p.id, 'playlist', p.name, null, { coverId: p.coverArt || '', tracks, dur: sumDur(tracks), dev: p.owner || '' })); });
    return out;
  },
  /* the record shop exists only when Navidrome is linked and has something in it */
  setMusic(m, quiet) {
    const old = new Map(GAMES.filter(g => g.music).map(g => [g.id, g])), keep = new Set([active && active.g, MUSIC.held && MUSIC.held.g].filter(g => g && g.music));
    for (let i = GAMES.length - 1; i >= 0; i--) if (GAMES[i].music && !keep.has(GAMES[i])) GAMES.splice(i, 1);
    this.musicItems(m || {}, old).forEach(g => { if (!keep.has(g)) GAMES.push(g); });
    if (!quiet) { renderSysbar(); if (mode === 'shelf' && !busy) relayout(); else pendingRelayout = true; }
  },
  openUrl(url) { if (/^https?:\/\//i.test(url || '')) this.send('openUrl', { url }); },
  update(g, fields) {
    const m = { id: g.id, fields: fields.slice() };
    if (fields.includes('status')) m.status = g.status || null;
    if (fields.includes('cats')) m.cats = g.cats.slice();
    if (fields.includes('rating')) m.score = g.rating ? g.rating * 20 : null;
    if (fields.includes('notes')) m.notes = g.notes || '';
    if (fields.includes('platform')) m.platform = g.platId || '';
    if (fields.includes('favorite')) m.favorite = !!g.favorite;
    this.send('update', m);
  },

  /* ---------- from the host ---------- */
  fromHost(r, old) {
    const now = Date.now(), days = iso => { if (!iso) return null; const t = Date.parse(iso); return isNaN(t) ? null : Math.max(0, Math.floor((now - t) / 864e5)); };
    const plats = r.plats || [], plat = shortPlat(plats[0]), year = r.year || null;
    const g = old || { id: r.id, real: true, ach: [0, 0], font: 'saira', tag: '', tpos: 'top', artOpt: {}, tear: 0 };
    /* ?mock&real: the pretend library is treated as a real one (covers, scans and the card's Playnite rows) */
    if (MOCK && /[?&]real\b/.test(location.search)) g.real = true;
    Object.assign(g, {
      t: r.name || T('Sin título'), sort: r.sort || r.name || '', status: r.status || '', cats: (r.cats || []).slice(), genres: r.genres || [], genre: (r.genres || []).slice(0, 2).join(' / '),
      dev: (r.devs || []).slice(0, 2).join(', '), pub: (r.pubs || []).slice(0, 2).join(', '), year, release: r.release || '', plat, platName: plats.join(', '), platFull: plats[0] || 'PC',
      hours: (r.playtime || 0) / 3600, sessions: r.playCount || 0, last: days(r.lastActivity), added: days(r.added), installed: !!r.installed, favorite: !!r.favorite, presets: r.presets || [],
      rating: r.score ? clamp(Math.round(r.score / 20), 0, 5) : 0, critic: r.critic || null, community: r.community || null, features: r.features || [], series: (r.series || []).join(', '),
      ageRating: (r.age || []).join(', '), age: (() => { const m = (r.age || []).join(' ').match(/\b(3|7|12|16|18)\b/); return m ? +m[1] : null; })(), src: r.src || '', lib: r.lib || '', sum: r.sum || '', hasCover: !!r.hasCover, hasBg: !!r.hasBg, hasLogo: !!r.hasLogo
    });
    if ('notes' in r) g.notes = r.notes || '';
    /* real pictures for the back, spine and disc: when they change, what was loaded goes */
    const ak = JSON.stringify(r.scans || {});
    if (ak !== g.scanKey) { g.scanNew = g.scanKey !== undefined || ak !== '{}'; g.scans = r.scans || {}; g.scanKey = ak; g.scanImg = {}; g.scanLoaded = {}; }
    /* how the player framed them (and the cover): a change repaints the case without loading anything again */
    const fk = JSON.stringify(r.scanFit || {});
    if (fk !== g.fitKey) { g.fitNew = g.fitKey !== undefined; g.scanFit = r.scanFit || {}; g.fitKey = fk; }
    g.coverVer = r.coverVer || '';
    /* the game's real manual (a PDF): a new one is read again, and its first page becomes the manual's cover */
    const mv = (r.manual && r.manual.v) || '';
    if (mv !== (g.manualVer || '')) { if (g.pdfDoc) g.pdfDoc.then(d => d.destroy()).catch(() => { }); g.pdfDoc = null; g.manualCover = null; g.manualNew = !!old; }
    g.manualVer = mv;
    g.manualOwn = !!(r.manual && r.manual.own);
    if (old && old.ver !== r.ver) { g.cover = g.coverSmall = g.bg = g.coverHi = g.coverMid = null; g.palFromCover = false; }
    g.ver = r.ver || '';
    if (!g.pal) g.pal = defaultPal(g.id);
    if (!old) {
      g.wrapped = !g.hours && !g.sessions && g.last === null;
      g.dust = g.wrapped ? 0 : dustFor(g.last !== null ? g.last : (g.added ?? 0));
      restoreUi(g); if (g.wrapped) g.dust = 0; g.dust0 = g.dust;
    } else if (g.wrapped && (g.hours || g.sessions)) { g.wrapped = false; }
    resolveFmt(g);
    return g;
  },
  setLists(m) {
    const st = (m.statuses || []).slice().sort((a, b) => KIND_ORDER.indexOf(statusKind(a.name)) - KIND_ORDER.indexOf(statusKind(b.name)));
    STATUSES = st.map(s => s.name); STATUS_SHELF = {}; STATUS_KIND = {}; STATUS_CLASS = {}; this.statusIds = {};
    st.forEach(s => { STATUS_SHELF[s.name] = s.name; STATUS_KIND[s.name] = statusKind(s.name); STATUS_CLASS[s.name] = KIND_CLASS[STATUS_KIND[s.name]]; this.statusIds[s.name] = s.id; });
    prefs.cats = (m.categories || []).map(c => c.name).sort((a, b) => a.localeCompare(b, 'es'));
    if (m.presets) { PRESETS = m.presets.map(p => ({ id: p.id, name: p.name || '' })); renderFilter(); }
    if (m.platforms) PLATFORMS = m.platforms.map(p => ({ id: p.id, name: p.name || '' })).filter(p => p.name).sort((a, b) => a.name.localeCompare(b.name, LANG));
  },
  load(m) {
    this.setLists(m); PN_STATE.mode = m.mode || 'desktop'; this.hostPad = !!m.hostPad; if ('front' in m) this.front = !!m.front; this.running = m.running || []; if (m.lang) setLang(m.lang);
    document.documentElement.classList.toggle('pn-fullscreen', PN_STATE.mode === 'fullscreen');
    /* in the sidebar the page covers Playnite's own window buttons: it draws its own */
    document.documentElement.classList.toggle('pn-desktop', PN_STATE.mode === 'desktop'); document.documentElement.classList.toggle('pn-max', !!m.maximized);
    const old = new Map(GAMES.map(g => [g.id, g]));
    GAMES.length = 0; (m.games || []).forEach(r => GAMES.push(this.fromHost(r, old.get(r.id))));
    /* the video room exists only when Jellyfin is linked and has something to show */
    if (m.video) (m.video.items || []).forEach(r => GAMES.push(this.fromVideo(r, old.get('jf:' + r.id))));
    this.player = m.video ? m.video.player || '' : '';
    if (m.music) this.setMusic(m.music, true);
    if (m.focusId) this.focusId = m.focusId;
    GAMES.forEach(g => { g.scanNew = false; if (g.fitNew) { g.fitNew = false; if (g.scanImg && g.scanImg.full) splitWrap(g, g.scanImg.full); } });
    checkFilter();
    if (this.bootRes) { this.bootRes(); this.bootRes = null; }
    else if (mode === 'shelf') relayout({ follow: null }); else pendingRelayout = true;
  },
  upsert(list) {
    let regroup = false;
    for (const r of list || []) {
      const g = GAMES.find(q => q.id === r.id);
      if (!g) { GAMES.push(this.fromHost(r)); regroup = true; continue; }
      const f0 = g.fmt, before = passes(g) + '|' + sysOf(g) + '|' + keysOf(g).join('|') + '|' + g.t + '|' + (prefs.sort === 'hours' ? Math.round(g.hours) : '') + '|' + (prefs.sort === 'recent' ? g.last : '');
      this.fromHost(r, g);
      /* new or changed real pictures: load them and repaint every copy of the case */
      if (g.scanNew && FIT.open && FIT.g === g) closeFit(false);
      if (g.scanNew) { g.scanNew = false; g.fitNew = false; for (const c of casesOf(g)) c.dirty = true; this.scansFor(g, SCAN_KINDS).then(() => this.refresh(g, true)); }
      else if (g.fitNew) { g.fitNew = false; if (g.scanImg && g.scanImg.full) splitWrap(g, g.scanImg.full); }
      if (g.manualNew) { g.manualNew = false; if (active && active.g === g) manualCoverFor(g).then(() => this.refresh(g, true)); }
      if (before !== passes(g) + '|' + sysOf(g) + '|' + keysOf(g).join('|') + '|' + g.t + '|' + (prefs.sort === 'hours' ? Math.round(g.hours) : '') + '|' + (prefs.sort === 'recent' ? g.last : '')) regroup = true;
      if (g.fmt !== f0) regroup = true;
      for (const c of casesOf(g)) { c.dirty = true; c.refreshSpine(); if (c === active || c.faceOut) c.ensureDetail(); }
    }
    if (active) renderInfo(true);
    if (checkFilter()) regroup = true;
    if (regroup) { if (mode === 'shelf' && !busy) relayout(); else pendingRelayout = true; }
  },
  remove(ids) {
    const set = new Set(ids || []); if (!set.size) return;
    for (let i = GAMES.length - 1; i >= 0; i--) if (set.has(GAMES[i].id) && !(active && active.g === GAMES[i])) GAMES.splice(i, 1);
    checkFilter();
    if (mode === 'shelf' && !busy) relayout(); else pendingRelayout = true;
  },
  /* the game has closed: wait until the shelf is on screen again (Playnite is usually still minimised)
     so the disc coming out of the console is actually seen */
  eject(o, onScreen) {
    const go = () => { if (mode === 'playing' && !busy) closeGame(o); else PN_STATE.pendingEject = o; };
    if (onScreen && !document.hidden) { setTimeout(go, 700); return; }
    let done = false;
    const shown = () => { if (done || document.hidden) return; done = true; document.removeEventListener('visibilitychange', shown); this.onShown = null; setTimeout(go, 900); };
    this.onShown = shown; document.addEventListener('visibilitychange', shown);
  },
  onMessage(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'library': this.load(m); break;
      /* Jellyfin answered after the games were already on the shelf (or the library changed there) */
      case 'video': this.setVideos(m); break;
      case 'music': this.setMusic(m.music); break;
      case 'games': this.upsert(m.games); break;
      case 'banners': setBanners(m); break;
      case 'voices': setVoices(m); break;
      case 'spoken': voiceAnswer(m); break;
      case 'removed': this.remove(m.ids); break;
      case 'lists': this.setLists(m); if (active) renderInfo(true); break;
      case 'detail': {
        const g = GAMES.find(q => q.id === m.id);
        if (g) {
          g.descText = htmlToText(m.desc || ''); g.links = (m.links || []).filter(l => /^https?:\/\//i.test(l.url || '')); if ('notes' in m) g.notes = m.notes || '';
          g.imageUrls = (m.images || []).filter(u => /^https?:\/\//i.test(u)); g.videoUrls = (m.videos || []).filter(u => /^https?:\/\//i.test(u));
          if (m.trailer) g.trailerUrl = m.trailer;
          g.detailLoaded = true;
        }
        const res = this.pending.get(m.id); if (res) { this.pending.delete(m.id); res(); } break;
      }
      case 'started': {
        if (PN_STATE.running === m.id) { PN_STATE.waiting = false; PN_STATE.selfTrack = false; if (active && active.g.id === m.id) { tvSet('play', active); playStart = performance.now(); sfx.boot(); renderPlayBanner(); } }
        else { const g = GAMES.find(q => q.id === m.id); if (g) toast(T('Jugando a {0}', g.t)); }
        break;
      }
      case 'stopped': {
        const g = GAMES.find(q => q.id === m.id), s = m.seconds || 0;
        if (active && active.g.id === m.id && (mode === 'playing' || PN_STATE.waiting)) this.eject({ auto: true, seconds: s }, m.active);
        else if (g) toast(s >= 60 ? T('+{0} min en {1}', Math.round(s / 60), g.t) : T('{0} se ha cerrado', g.t));
        if (PN_STATE.running === m.id) { PN_STATE.running = null; PN_STATE.selfTrack = false; }
        break;
      }
      /* Playnite has lost track of the game but a program from its folder is still open: the disc stays in */
      case 'tracking': if (PN_STATE.running === m.id) { PN_STATE.selfTrack = true; PN_STATE.waiting = false; if (mode === 'playing') renderPlayBanner(); } break;
      case 'cancelled': if (PN_STATE.running === m.id) this.eject({ auto: true, msg: T('Playnite ha cancelado el arranque.') }, true); break;
      case 'notInstalled': if (PN_STATE.running === m.id) this.eject({ auto: true, msg: T('No está instalado: Playnite se encarga de instalarlo.') }, true); break;
      case 'failed': if (PN_STATE.running === m.id) this.eject({ auto: true, msg: m.reason || T('No se ha podido arrancar.') }, true); break;
      case 'activated': this.front = true; if (this.onShown) this.onShown(); break;
      /* another window came to the front (a game, most likely): the controller is no longer for the shelf */
      case 'deactivated': this.front = false; break;
      case 'fetched': { const res = this.pendingFetch.get(m.url); if (res) { this.pendingFetch.delete(m.url); res(m.local || null); } break; }
      case 'jfSeasons': { const res = this.pending.get('S:' + m.id); if (res) res((m.seasons || []).map(x => ({ id: x.id, idx: x.idx ?? 1, name: x.name || T('Temporada {0}', x.idx ?? 1), year: x.year || null, count: x.count ?? null }))); break; }
      case 'jfEpisodes': { const res = this.pending.get('E:' + m.season); if (res) res((m.episodes || []).map(e => ({ id: e.id, n: e.n ?? null, season: e.season ?? null, t: e.name || '', runtime: e.runtime || 0, played: !!e.played, pos: e.pos || 0 }))); break; }
      /* the film is playing in the external player; and it has closed (with how far you got) */
      case 'videoStarted': if (active && active.g.video && PN_STATE.running === active.g.id) { PN_STATE.waiting = false; renderPlayBanner(); } break;
      case 'videoStopped': if (active && active.g.video && (mode === 'playing' || PN_STATE.waiting)) this.eject({ auto: true, video: { pos: m.pos ?? null, played: !!m.played } }, m.active); else videoLate(m); PN_STATE.running = null; break;
      case 'videoFailed': if (active && active.g.video && PN_STATE.running === active.g.id) this.eject({ auto: true, video: {}, msg: m.reason || T('No se ha podido abrir el reproductor.') }, true); break;
      case 'pad': this.pad(m.button, m.state); break;
      case 'focus': this.focusGame(m.id); break;
      case 'notice': if (m.text) toast(m.text, 2800); break;
      case 'lb': lbMessage(m); break;
      case 'winState': document.documentElement.classList.toggle('pn-max', !!m.max); break;
      case 'pause': this.paused = true; break;
      case 'resume': this.paused = false; lastT = performance.now(); break;
    }
  },
  /* Playnite may also turn the stick and the d-pad into arrow keys; the same press must not count twice */
  recent: { key: '', t: 0, from: '' },
  dupe(key, from) { const now = performance.now(), r = this.recent, d = r.key === key && r.from !== from && now - r.t < 160; this.recent = { key, t: now, from }; return d; },
  pad(button, state) {
    this.hostPad = true;
    /* a press counts as someone being there: it wakes the room behind a game and stops the showcase (and does nothing else) */
    if (state === 'Pressed') { gfxWake(); if (showPoke()) return; }
    if (state !== 'Pressed') return;
    const map = { A: 'Enter', B: 'Escape', X: 'm', Y: 'f', Start: 'Enter', Back: 'i', LeftShoulder: 'q', RightShoulder: 'e', TriggerLeft: 'z', TriggerRight: 'c', LeftStick: 'v', RightStick: 'x', DPadUp: 'ArrowUp', DPadDown: 'ArrowDown', DPadLeft: 'ArrowLeft', DPadRight: 'ArrowRight', LeftStickUp: 'ArrowUp', LeftStickDown: 'ArrowDown', LeftStickLeft: 'ArrowLeft', LeftStickRight: 'ArrowRight' };
    const k = map[button]; if (!k) return;
    if (this.dupe(k, 'pad')) return;
    sfx.init();
    if (k === 'Escape' && mode === 'shelf' && PN_STATE.mode === 'fullscreen') { this.send('close'); return; }
    handleKey(k);
  },
  async focusGame(id) {
    const g = GAMES.find(q => q.id === id); if (!g) return;
    if (mode !== 'shelf') { this.focusId = id; return; }
    /* a game the filter is hiding: the filter goes, so it can be shown */
    if (!passes(g)) { prefs.filter = 'all'; savePrefs(); renderFilter(); toast(T('Sin filtro, para enseñarte este juego')); if (!isRooms() || sysOf(g) === curSysKey()) { buildGroups(); await swapShelf(() => { curGroup = 0; curPage = 0; }, true); } renderSysbar(); }
    if (isRooms() && sysOf(g) !== curSysKey()) { prefs.sys = sysOf(g); prefs.shelf = '__all'; savePrefs(); buildGroups(); await swapShelf(() => { curGroup = 0; curPage = 0; setView('shelf'); }, true); }
    const gi = groups.findIndex(gr => gr.games.includes(g)), p = gi >= 0 ? pageOf(g, gi) : -1; if (p < 0) return;
    if (gi !== curGroup || p !== curPage) await swapShelf(() => { curGroup = gi; curPage = p; }, true);
    const c = navOrder.find(q => q.g === g); if (c) { focus = c; kbNav = true; setHovered(c); cam.browseX = c.home.x; setView('browse'); }
  }
};
if (HOST) HOST.addEventListener('message', e => LIB.onMessage(e.data));

/* ---------- a pretend Playnite for testing in a browser (?mock) ---------- */
const MOCKHOST = {
  lib: null,
  plats: ['PC (Windows)', 'Sony PlayStation', 'Sony PlayStation 2', 'Nintendo Switch', 'Sega Dreamcast', 'Nintendo GameCube', 'Microsoft Xbox 360'],
  post(m) { setTimeout(() => LIB.onMessage(JSON.parse(JSON.stringify(m))), 40); },
  /* LaunchBox's database, made up (46-lookup.js): the first search downloads it, most games have a sure match (one in
     five does not), and each picture is drawn on the spot with the game's colours */
  lbReady: false, lbFiles: new Map(), lbUrls: new Map(), lbN: 0,
  lbGame(id) { return GAMES.find(g => g.id === id); },
  lbPics(g, region) {
    const kinds = ['front', 'back', 'spine', 'full', ...(mediaOf(g) === 'disc' || mediaOf(g) === 'cart' ? ['disc'] : [])], out = [];
    for (const k of kinds) for (const reg of k === 'spine' || k === 'full' ? [region] : [region, 'North America']) {
      const file = 'mock' + (++this.lbN) + '-' + k + '.png'; this.lbFiles.set(file, { g, k, reg });
      out.push({ kind: k, type: k === 'disc' ? (mediaOf(g) === 'cart' ? 'Cart - Front' : 'Disc') : { front: 'Box - Front', back: 'Box - Back', spine: 'Box - Spine', full: 'Box - Full' }[k], region: reg, file });
    }
    return out;
  },
  lbSure(g) { return GAMES.indexOf(g) % 5 !== 0; },
  /* the other places (ArtSources.cs), made up too: Steam has the PC games, libretro the consoles', SteamGridDB both,
     with a key ('mal' stands for one it does not accept); their pictures are whole addresses, fronts only */
  lbFront(g, host, tag, alt) { const file = host + 'mock' + (++this.lbN) + '.png'; this.lbFiles.set(file, { g, k: 'front', reg: '', tag, alt }); return file; },
  lbElsewhere(m, g) {
    const pc = /PC|Windows/i.test(g.plat || 'PC'), name = m.name || g.t, i = GAMES.indexOf(g);
    if (m.kind === 'steam') {
      if (!pc) return { results: [] };
      const big = this.lbFront(g, 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/', 'STEAM', false);
      return { results: [{ id: String(200000 + i), name, sure: !m.name, pictures: [{ kind: 'front', type: '600x900 2x', file: big, thumb: big }, { kind: 'front', type: '600x900', file: this.lbFront(g, 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/', 'STEAM', false) }] }] };
    }
    if (m.kind === 'sgdb') {
      if (!m.notes || m.notes === 'mal') return { error: 'key' };
      const pics = Array.from({ length: 7 }, (_, j) => { const f = this.lbFront(g, 'https://cdn2.steamgriddb.com/grid/', ['SGDB', 'ALT', 'MIN', 'ARTE'][j % 4], j % 2 === 1); return { kind: 'front', type: ['alternate', 'material', 'blurred', 'no_logo'][j % 4], region: j % 3 ? 'en' : 'es', file: f, thumb: f, w: j % 3 === 2 ? 660 : 600, h: j % 3 === 2 ? 930 : 900 }; });
      return { results: [{ id: String(5000 + i), name, year: g.year || null, sure: !m.name, pictures: pics }, { id: String(9000 + i), name: name + ' (2)', year: (g.year || 2000) + 10, sure: false, pictures: [] }] };
    }
    if (pc) return { results: [] };
    const plat = 'Sony - PlayStation', reg = [['eu', 'Europe'], ['na', 'USA'], ['jp', 'Japan']];
    return { results: reg.map(([c, n], j) => ({ id: name + ' (' + n + ')', name: name + ' (' + n + ')', platform: plat, sure: j === 0 && !m.name, pictures: [{ kind: 'front', region: c, file: this.lbFront(g, 'https://thumbnails.libretro.com/', c.toUpperCase(), j === 2) }] })) };
  },
  lbArt(file, big) {
    const f = this.lbFiles.get(file); if (!f) return null;
    const { g, k, reg } = f, s = big ? 1 : .5, p = f.alt ? [g.pal[1], g.pal[0], g.pal[2]] : g.pal, tag = f.tag || (reg === 'North America' ? 'USA' : 'EUR');
    const W = Math.round((k === 'full' ? 1300 : k === 'spine' ? 90 : k === 'disc' ? 640 : 600) * s), H = Math.round((k === 'disc' ? 640 : 840) * s), c = mkCanvas(W, H), x = c.getContext('2d');
    x.scale(s, s); const w = W / s, h = H / s;
    const front = (ox, ow) => { x.fillStyle = lg(x, ox, 0, ox + ow, h, [[0, p[1]], [1, p[0]]]); x.fillRect(ox, 0, ow, h); x.fillStyle = p[2]; x.font = '900 64px Arial'; x.textAlign = 'center'; x.fillText(g.t.slice(0, 14).toUpperCase(), ox + ow / 2, 140, ow - 40); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(ox, h - 70, ow, 70); x.fillStyle = '#fff'; x.font = '700 28px Arial'; x.fillText(tag, ox + ow / 2, h - 25); };
    const back = (ox, ow) => { x.fillStyle = mix(p[0], '#000000', .35); x.fillRect(ox, 0, ow, h); x.fillStyle = '#fff'; x.font = '800 34px Arial'; x.textAlign = 'left'; x.fillText(g.t.slice(0, 22), ox + 30, 70, ow - 60); for (let i = 0; i < 3; i++) { x.fillStyle = [p[1], p[2], mix(p[1], p[2], .5)][i]; x.fillRect(ox + 30 + i * (ow - 60) / 3, 110, (ow - 80) / 3, 120); } x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 9; i++) x.fillRect(ox + 30, 270 + i * 34, (ow - 60) * (i % 3 === 2 ? .6 : 1), 12); x.fillStyle = '#fff'; x.fillRect(ox + ow - 190, h - 120, 160, 80); x.fillStyle = '#000'; for (let i = 0; i < 40; i++) x.fillRect(ox + ow - 182 + i * 3.6, h - 112, i % 3 ? 1.5 : 2.5, 56); x.fillStyle = '#fff'; x.font = '700 24px Arial'; x.fillText(tag + ' · ' + (g.year || ''), ox + 30, h - 50); };
    const spine = (ox, ow) => { x.fillStyle = p[1]; x.fillRect(ox, 0, ow, h); x.save(); x.translate(ox + ow / 2 + 10, 40); x.rotate(Math.PI / 2); x.fillStyle = p[2]; x.font = '800 30px Arial'; x.textAlign = 'left'; x.fillText(g.t.toUpperCase(), 0, 0, h - 80); x.restore(); };
    if (k === 'front') front(0, w);
    else if (k === 'back') back(0, w);
    else if (k === 'spine') spine(0, w);
    else if (k === 'full') { back(0, 600); spine(600, 100); front(700, 600); }
    else { const r = w / 2; x.fillStyle = mediaOf(g) === 'cart' ? p[1] : '#d9dde2'; x.beginPath(); x.arc(r, r, r - 2, 0, 7); x.fill(); x.fillStyle = lg(x, 0, 0, w, h, [[0, p[1]], [1, p[0]]]); x.beginPath(); x.arc(r, r, r * .86, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '800 44px Arial'; x.textAlign = 'center'; x.fillText(g.t.slice(0, 16).toUpperCase(), r, r * .55, w * .7); x.font = '700 22px Arial'; x.fillText(tag, r, r * 1.6); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(r, r, r * .12, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 6; x.beginPath(); x.arc(r, r, r * .2, 0, 7); x.stroke(); }
    return c;
  },
  lbArtUrl(file) { if (!this.lbUrls.has(file)) { const c = this.lbArt(file, false); this.lbUrls.set(file, c ? c.toDataURL('image/png') : ''); } return this.lbUrls.get(file); },
  lbStatus() { this.post({ type: 'lb', act: 'status', ready: this.lbReady, date: this.lbReady ? '2026-12-02' : null, games: this.lbReady ? 98765 : 0 }); },
  lbEnsure() {
    if (this.lbReady) return Promise.resolve();
    return this.lbLoading || (this.lbLoading = new Promise(res => {
      let k = 0; const step = () => { k += .2; if (k <= 1) { this.post({ type: 'lb', act: 'status', ready: false, busy: 'download', progress: k }); setTimeout(step, 300); } else if (k <= 1.6) { this.post({ type: 'lb', act: 'status', ready: false, busy: 'index', progress: (k - 1) / .6 }); setTimeout(step, 300); } else { this.lbReady = true; this.lbLoading = null; this.lbStatus(); res(); } };
      step();
    }));
  },
  async lb(m) {
    const reg = { es: 'Spain', eu: 'Europe', na: 'North America', jp: 'Japan' }[m.data] || 'Europe';
    if (m.act === 'status') { this.lbStatus(); return; }
    if (m.act === 'update') { this.lbReady = false; await this.lbEnsure(); return; }
    if (m.act === 'find' && m.kind) {
      const g = this.lbGame(m.id), r = g ? this.lbElsewhere(m, g) : { results: [] };
      setTimeout(() => this.post(Object.assign({ type: 'lb', act: 'found', id: m.id, source: m.kind, query: m.name || (g && g.t) }, r)), 350); return;
    }
    if (m.act === 'pics') {
      const g = this.lbGame(m.id); if (!m.notes || m.notes === 'mal') { this.post({ type: 'lb', act: 'pics', id: m.id, source: 'sgdb', hit: m.url, error: 'key' }); return; }
      const pictures = g ? Array.from({ length: 3 }, (_, j) => { const f = this.lbFront(g, 'https://cdn2.steamgriddb.com/grid/', 'OTRA', true); return { kind: 'front', type: 'alternate', region: 'en', file: f, thumb: f, w: 600, h: 900 }; }) : [];
      setTimeout(() => this.post({ type: 'lb', act: 'pics', id: m.id, source: 'sgdb', hit: m.url, pictures }), 300); return;
    }
    if (m.act === 'find') {
      await this.lbEnsure(); const g = this.lbGame(m.id); if (!g) { this.post({ type: 'lb', act: 'found', id: m.id, results: [] }); return; }
      const name = m.name || g.t, plat = (g.plat || 'Windows').replace('PlayStation', 'Playstation'), sure = this.lbSure(g) && !m.name;
      const results = [{ id: 1000 + GAMES.indexOf(g), name: sure ? g.t : name, platform: plat, year: g.year || null, score: sure ? 106 : 70, sure, pictures: this.lbPics(g, reg) },
        { id: 5000 + GAMES.indexOf(g), name: name + ': Edición especial', platform: 'Windows', year: (g.year || 2000) + 3, score: 40, sure: false, pictures: this.lbPics(g, reg).filter(p => p.kind === 'front' || p.kind === 'back') }];
      setTimeout(() => this.post({ type: 'lb', act: 'found', id: m.id, query: name, results }), 250); return;
    }
    if (m.act === 'save') {
      const c = this.lbArt(m.url, true); if (!c) { this.post({ type: 'lb', act: 'saved', id: m.id, kind: m.kind, file: m.url, ok: false, error: 'no' }); return; }
      setTimeout(() => { this.receive({ type: 'setArt', id: m.id, kind: m.kind, data: c.toDataURL(m.kind === 'disc' ? 'image/png' : 'image/jpeg', .9) }); this.post({ type: 'lb', act: 'saved', id: m.id, kind: m.kind, file: m.url, ok: true }); }, 300); return;
    }
    if (m.act === 'auto') {
      await this.lbEnsure(); const g = this.lbGame(m.id);
      if (!g || !this.lbSure(g)) { setTimeout(() => this.post({ type: 'lb', act: 'auto', id: m.id, result: g ? 'unsure' : 'none', saved: [] }), 120); return; }
      const pics = this.lbPics(g, reg), saved = [];
      for (const k of String(m.kind || '').split(',')) { const p = pics.find(q => q.kind === k); if (!p) continue; const c = this.lbArt(p.file, true); this.receive({ type: 'setArt', id: m.id, kind: k, data: c.toDataURL(k === 'disc' ? 'image/png' : 'image/jpeg', .9) }); saved.push(k); }
      setTimeout(() => this.post({ type: 'lb', act: 'auto', id: m.id, result: 'ok', match: g.t, saved }), 200);
    }
  },
  /* a hum as long as the sentence, standing for the voice Windows would give */
  hum(text) {
    const sr = 16000, n = Math.round(sr * clamp(text.length * .07, .5, 4)), b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer), str = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    str(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const t = i / sr; d.setInt16(44 + i * 2, 9000 * Math.sin(2 * Math.PI * 170 * t) * Math.pow(Math.abs(Math.sin(t * 11)), .7), true); }
    let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s);
  },
  iso(days) { return days === null || days === undefined ? null : new Date(Date.now() - days * 864e5).toISOString(); },
  /* a PDF chosen in the card stands for the one Playnite would copy into the game's folder */
  pickManual(id, file) { const r = this.lib.find(q => q.id === id); if (!r) return; r.manual = { v: URL.createObjectURL(file), own: true }; this.post({ type: 'games', games: [r] }); },
  /* ?mock&running=id: the shelf opens while that game is already running */
  runningAtStart() { const id = new URLSearchParams(location.search).get('running'); return id ? [{ id, seconds: 300 }] : []; },
  build() {
    const base = GAMES.concat(fillerGames(70));
    const plats = ['PC (Windows)', 'PC (Windows)', 'PC (Windows)', 'Sony PlayStation 2', 'Nintendo Switch', 'Sony PlayStation', 'Sega Dreamcast', 'Nintendo GameCube'];
    this.src = new Map(base.map(g => [g.id, g]));
    return base.map((g, i) => ({ id: g.id, name: g.t, sort: g.t, status: ST0[g.id] || g.status, cats: (CAT0[g.id] || []).slice(), plats: [plats[i % plats.length]], genres: [g.genre], devs: [g.dev], pubs: [g.pub], features: g.online ? ['Multijugador en línea', 'Mando'] : ['Un jugador'], series: [], age: [`PEGI ${g.age}`], src: i % 3 ? 'Steam' : 'GOG', year: g.year, release: String(g.year), playtime: Math.round(g.hours * 3600), playCount: g.sessions, lastActivity: this.iso(g.last), added: this.iso(g.added), installed: i % 5 !== 0, score: g.rating ? g.rating * 20 : null, critic: 70 + (i % 25), community: null, hasCover: true, hasBg: true, hasLogo: i % 4 === 1, ver: '1', sum: g.sum }));
  },
  /* the demo's video shop, as Jellyfin would describe it */
  videos() {
    const list = demoVideos(); this.vsrc = new Map(list.map(v => [v.id, v]));
    list.forEach(v => this.src.set(v.id, v));
    return { player: 'vlc', items: list.map(v => ({ id: v.id, type: v.kind === 'series' ? 'Series' : 'Movie', name: v.t, sort: v.t, year: v.year, lib: v.lib, libOrder: v.libOrder, genres: [v.genre], overview: v.sum, runtime: v.runtime, played: v.played, pos: v.pos, lastPlayed: this.iso(v.last), added: this.iso(v.added), studios: [v.dev], rating: v.age ? '+' + v.age : '', episodes: v.episodes, hasCover: true, hasBg: true, hasLogo: false, ver: '1' })) };
  },
  /* the demo's record shop, as Navidrome would describe it */
  music() {
    const list = demoMusic(), albums = list.filter(g => g.kind === 'album');
    list.forEach(g => this.src.set(g.nd, g));
    return {
      albums: albums.map(a => ({ id: a.nd, name: a.t, artist: a.artist, artistId: a.artistId, year: a.year, genre: a.genre, duration: a.dur, coverArt: a.nd })),
      artists: list.filter(g => g.kind === 'artist').map(a => ({ id: a.nd, name: a.t, coverArt: a.nd })),
      songs: albums.flatMap(a => a.tracks.map(t => ({ id: t.id, title: t.t, artist: t.artist, artistId: t.artistId, album: a.t, albumId: a.nd, year: t.year, track: t.n, duration: t.dur, suffix: 'mp3', coverArt: a.nd, genre: a.genre }))),
      playlists: list.filter(g => g.kind === 'playlist').map(p => ({ id: p.nd, name: p.t, duration: p.dur, coverArt: p.nd, entries: p.tracks.map(t => t.id) }))
    };
  },
  receive(m) {
    if (m.type === 'ndScrobble') console.log('[mock] scrobble', m.id);
    if (m.type === 'setFit') { const r = this.lib.find(q => q.id === m.id); if (!r) return; r.scanFit = Object.assign({}, r.scanFit); if (m.data) r.scanFit[m.kind] = JSON.parse(m.data); else delete r.scanFit[m.kind]; this.post({ type: 'games', games: [r] }); return; }
    if (m.type === 'lb') { this.lb(m); return; }
    if (m.type === 'voices') { const list = new URLSearchParams(location.search).get('voices'); if (list === 'none') this.post({ type: 'voices', list: [] }); else if (list !== 'mute') this.post({ type: 'voices', list: [{ name: 'Microsoft Helena Desktop', lang: 'es-ES', def: true }, { name: 'Microsoft Zira Desktop', lang: 'en-US' }].concat(list === 'loq' ? [{ name: 'Loquendo Prueba', lang: 'es-ES', loq: true }] : []).concat(list === 'applio' || this.gotApplio ? [{ id: 'applio:Prueba/Prueba.pth', name: 'Prueba', lang: 'es-ES' }, { id: 'applio:Otra/Otra.pth', name: 'Otra voz', lang: 'es-ES' }] : []), applio: list === 'applio' || !!this.gotApplio }); return; }
    if (m.type === 'applio') { this.gotApplio = true; this.receive({ type: 'voices' }); return; }
    if (m.type === 'speak') {
      this.said = (this.said || []).concat([[m.name, m.data, m.tone]]); const out = { type: 'spoken', id: m.id, wav: this.hum(m.data) };
      if (!/^applio:/.test(m.name)) { this.post(out); return; }
      /* Applio takes one at a time, and longer the first one; ?applio=slow: far longer; ?applio=bad: it cannot */
      const how = new URLSearchParams(location.search).get('applio'), ms = this.apT ? 700 : how === 'slow' ? 26000 : 2500; this.apT = Math.max(this.apT || 0, Date.now()) + ms;
      setTimeout(() => this.post(how === 'bad' ? { type: 'spoken', id: m.id, wav: null, failed: true } : out), this.apT - Date.now()); return;
    }
    if (m.type === 'banners') {
      const L = this.plats.filter(p => !/Dreamcast/.test(p)), pick = m.act === 'pick', B = this.ban = this.ban || { dir: '', store: { dir: '' } };
      if (m.kind === 'store') B.store = pick ? { dir: 'D:\\Banners\\Tiendas', map: { 'Steam|': 'mock:banner:Steam', 'GOG|': 'mock:banner:GOG' } } : { dir: '' };
      else Object.assign(B, pick ? { dir: 'D:\\Banners', have: L.length, missing: ['Sega Dreamcast'], map: Object.fromEntries(L.map(p => [p, 'mock:banner:' + p])) } : { dir: '', map: {} });
      this.post({ type: 'banners', ...B }); return;
    }
    if (m.type === 'setArt') { const r = this.lib.find(q => q.id === m.id); if (!r) return; r.scans = Object.assign({}, r.scans); if (m.data) r.scans[m.kind] = m.data; else delete r.scans[m.kind]; if (r.scanFit && r.scanFit[m.kind]) { r.scanFit = Object.assign({}, r.scanFit); delete r.scanFit[m.kind]; } this.post({ type: 'games', games: [r] }); return; }
    if (m.type === 'game') {
      const r = this.lib.find(q => q.id === m.id); if (!r) return;
      if (m.act === 'install' || m.act === 'markOn' || m.act === 'uninstall' || m.act === 'markOff') { r.installed = m.act === 'install' || m.act === 'markOn'; r.presets = [...(r.installed ? ['f-inst'] : []), ...(r.cats.includes('Retro') ? ['f-retro'] : [])]; setTimeout(() => this.post({ type: 'games', games: [r] }), m.act === 'install' ? 1500 : 200); }
      if (m.act === 'folder') this.post({ type: 'notice', text: '[mock] ' + (r.installed ? 'C:\\Games\\' + r.name : 'sin carpeta') });
      if (m.act === 'reveal') console.log('[mock] reveal', m.id);
    }
    if (m.type === 'jfSeasons') { const v = this.vsrc.get(m.id); this.post({ type: 'jfSeasons', id: m.id, seasons: v ? v.demoSeasons.map(s => ({ id: m.id + '-s' + s.idx, idx: s.idx, name: s.name, year: s.year, count: s.count })) : [] }); }
    if (m.type === 'jfEpisodes') { const v = this.vsrc.get(m.id), idx = +String(m.season).split('-s').pop(), s = v && v.demoSeasons.find(x => x.idx === idx); this.post({ type: 'jfEpisodes', id: m.id, season: m.season, episodes: s ? demoEpisodes(v, s).map(e => ({ id: e.id, n: e.n, season: e.season, name: e.t, runtime: e.runtime, played: e.played, pos: e.pos })) : [] }); }
    if (m.type === 'jfPlay') { console.log('[mock] jfPlay', m); setTimeout(() => this.post({ type: 'videoStarted', id: m.id }), 1500); this.vT = setTimeout(() => this.post({ type: 'videoStopped', id: m.id, pos: 42 * 60 * TICKS, played: false, active: !document.hidden }), 9000); }
    if (m.type === 'jfStop') { clearTimeout(this.vT); console.log('[mock] jfStop'); }
    if (m.type === 'ready') { this.lib = this.build(); this.lib.forEach(r => { r.presets = [...(r.installed ? ['f-inst'] : []), ...(r.cats.includes('Retro') ? ['f-retro'] : [])]; }); this.post({ type: 'library', mode: 'desktop', presets: [{ id: 'f-inst', name: 'Instalados' }, { id: 'f-retro', name: 'Retro' }, { id: 'f-empty', name: 'Vacío' }], statuses: ['Jugando', 'En espera', 'Planeado', 'No jugado', 'Jugado', 'Superado', 'Completado', 'Abandonado'].map((n, i) => ({ id: 's' + i, name: n })), categories: ['Favoritos', 'Con amigos', 'Partidas cortas', 'Retro', 'Pendientes'].map((n, i) => ({ id: 'c' + i, name: n })), platforms: this.plats.map((n, i) => ({ id: 'p' + i, name: n })), games: this.lib, running: this.runningAtStart(), video: this.videos(), music: this.music() }); }
    if (m.type === 'detail') { const s = this.src.get(m.id); this.post({ type: 'detail', id: m.id, desc: s ? `<p>${esc(s.desc)}</p><p>${esc(s.sum)}</p><script>alert(1)<\/script>` : '', links: [{ name: 'Web oficial', url: 'https://example.com' }, { name: 'Wiki', url: 'https://example.org/wiki' }] }); }
    if (m.type === 'start') { const r = this.lib.find(q => q.id === m.id); if (r && !r.installed) { this.post({ type: 'notInstalled', id: m.id }); return; } setTimeout(() => this.post({ type: 'started', id: m.id }), 1800);
      /* ?mock&leftover: Playnite gives up after a few seconds while the game keeps running */
      const left = /leftover/.test(location.search); if (left) setTimeout(() => this.post({ type: 'tracking', id: m.id }), 5000);
      this.stopT = setTimeout(() => { this.post({ type: 'stopped', id: m.id, seconds: 754, active: !document.hidden }); if (r) { r.playtime += 754; r.playCount++; r.lastActivity = new Date().toISOString(); this.post({ type: 'games', games: [r] }); } }, left ? 45000 : 14000); }
    if (m.type === 'manual') { const r = this.lib.find(q => q.id === m.id); if (r && m.act === 'remove') { r.manual = null; this.post({ type: 'games', games: [r] }); } return; }
    if (m.type === 'update') { const r = this.lib.find(q => q.id === m.id); if (r) { if (m.platform !== undefined) { const p = this.plats[+String(m.platform).slice(1)]; if (p) r.plats = [p]; } if ('status' in m) r.status = m.status; if (m.cats) r.cats = m.cats; if ('score' in m) r.score = m.score; if ('favorite' in m) r.favorite = m.favorite; if ('notes' in m) r.notes = m.notes; this.post({ type: 'games', games: [r] }); } console.log('[mock] update', m); }
    if (m.type === 'release') { clearTimeout(this.stopT); console.log('[mock] release', m.id); }
    if (m.type === 'openUrl' || m.type === 'close') console.log('[mock]', m.type, m.url || '');
  },
  remote() { return null; },
  image(url) {
    const [, kind, id] = url.split(':'), s = this.src.get(id);
    /* a made-up platform banner: its name on a strip */
    if (kind === 'banner') { const c = mkCanvas(600, 100), x = c.getContext('2d'), dark = hash(id) % 2; x.fillStyle = dark ? '#141619' : '#e9e6df'; x.fillRect(0, 0, 600, 100); x.fillStyle = dark ? '#f3f0ea' : '#1b1c20'; x.font = `800 46px ${F.saira}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(id.toUpperCase(), 300, 54, 540); return c; }
    if (!s) return null;
    if (s.music) return musicArt(s, 512);
    if (kind === 'logo') { const c = mkCanvas(640, 200), x = c.getContext('2d'); let fs = 120; x.font = `${fs}px ${F.bungee}`; while (x.measureText(s.t).width > 600 && fs > 20) { fs -= 4; x.font = `${fs}px ${F.bungee}`; } x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = fs * .12; x.strokeStyle = s.pal[0]; x.strokeText(s.t, 320, 104); x.fillStyle = s.pal[3]; x.fillText(s.t, 320, 104); return c; }
    /* (a cover comes at the width asked for, as from Playnite) */
    const W = kind === 'bg' ? 960 : clamp(+url.split(':')[3] || 400, 200, 1440), H = kind === 'bg' ? 540 : Math.round(W * 1.5), c = mkCanvas(W, H), x = c.getContext('2d');
    drawArt(x, W, H, s, kind === 'bg' ? 7 : 0); gradeArt(x, W, H, rng(1));
    if (kind === 'cover') drawTitle(x, s, W, H, 0);
    return c;
  }
};
