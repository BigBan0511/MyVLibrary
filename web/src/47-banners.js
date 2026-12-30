/* =====================================================================
   PLATFORM BANNERS: the strip across the top of the front with the name of
   the console (and on cartridges and discs), from a folder of the player's own (Settings → Cases). The
   extension says which picture is for which platform (BannerFolder.cs); the
   drawing side (frontBanner, drawBanner) is in 01-print.js. A second folder
   has the ones of the shops: with it, a PC game goes with its shop's.
   ===================================================================== */
const BANNER = { dir: '', gone: false, have: 0, missing: [], turn: 0, loading: false, store: { dir: '' } };
async function setBanners(m) {
  const turn = ++BANNER.turn, had = BANNERS.size + STORES.size, S = m.store || { dir: '' };
  Object.assign(BANNER, { dir: m.dir || '', gone: !!m.gone, have: m.have || 0, missing: m.missing || [], loading: true, store: { dir: S.dir || '', gone: !!S.gone, libs: S.libs || {} } });
  const list = Object.entries(m.map || {}), shops = Object.entries(S.map || {}), asked = new Map();
  const pic = v => { if (!asked.has(v)) asked.set(v, LIB.img(/^mock:/.test(v) ? v : MEDIA + 'banner/' + v)); return asked.get(v); };
  /* one picture per platform: all of them at once, then every front is printed again a single time */
  const pics = await Promise.all(list.concat(shops).map(([, v]) => pic(v)));
  if (turn !== BANNER.turn) return;
  BANNER.loading = false; BANNERS.clear(); list.forEach(([name], i) => { if (pics[i] && imgW(pics[i])) BANNERS.set(name, pics[i]); });
  STORES.clear(); shops.forEach(([key], i) => { const im = pics[list.length + i]; if (im && imgW(im)) STORES.set(key, im); });
  bannerNote(); if (had || BANNERS.size || STORES.size) bannerPrint();
}
/* prints again what carries a banner, or did until now */
function bannerPrint() {
  for (const c of caseById.values()) {
    if (c.disposed || !c.g.real || c.g.video || c.g.music) continue;
    c.dirty = true; if (!c.coverTex) continue;
    if (c === active) c.ensureDetail(); else if (c.faceOut) c.ensureCover();
  }
}
/* the line under the setting: the folder, and which platforms it leaves without */
function bannerNote() {
  const el = $('#banNote'); if (!el) return;
  const some = M => M.length > 8 ? T('{0} y {1} más', M.slice(0, 7).join(', '), M.length - 7) : M.join(', '), M = BANNER.missing;
  const say = !BANNER.dir ? T('Sin carpeta: las portadas van sin franja.') : BANNER.gone ? T('No encuentro esa carpeta, o no se puede leer.') : !BANNER.have ? T('Ninguna imagen de esa carpeta se llama como tus plataformas.')
    : T('Con banner: {0} de tus {1} plataformas.', BANNER.have, BANNER.have + M.length) + (M.length ? ' ' + T('Sin banner: {0}.', some(M)) : '');
  el.innerHTML = (BANNER.dir ? `<b>${esc(BANNER.dir)}</b><br>` : '') + esc(say);
  $('#banMedia').hidden = !BANNER.dir && !BANNER.store.dir;
  $('#banPick').textContent = T(BANNER.dir ? 'Elegir otra carpeta' : 'Elegir carpeta'); $('#banClear').hidden = !BANNER.dir;
  /* the shops: where the PC games on the shelf come from, and which of those have none */
  const S = BANNER.store, shops = new Map();
  for (const g of GAMES) { if (!g.real || sysOf(g) !== 'PC') continue; const n = g.src || (S.libs || {})[g.lib]; if (n) shops.set(n, shops.get(n) || STORES.has(storeKey(g))); }
  const bare = [...shops].filter(([, ok]) => !ok).map(([n]) => n).sort((a, b) => a.localeCompare(b));
  const tell = !S.dir ? T('Sin carpeta: los juegos de PC van con el banner de la plataforma.') : S.gone ? T('No encuentro esa carpeta, o no se puede leer.') : !shops.size ? T('Ningún juego de PC dice de qué tienda es.') : bare.length === shops.size ? T('Ninguna imagen de esa carpeta se llama como tus tiendas.')
    : T('Con banner: {0} de tus {1} tiendas.', shops.size - bare.length, shops.size) + (bare.length ? ' ' + T('Sin banner: {0}.', some(bare)) : '');
  $('#storeNote').innerHTML = (S.dir ? `<b>${esc(S.dir)}</b><br>` : '') + esc(tell);
  $('#storePick').textContent = T(S.dir ? 'Elegir otra carpeta' : 'Elegir carpeta'); $('#storeClear').hidden = !S.dir;
}
$('#banPick').addEventListener('click', () => LIB.send('banners', { act: 'pick' }));
$('#banClear').addEventListener('click', () => { LIB.send('banners', { act: 'clear' }); $('#banPick').focus({ preventScroll: true }); });
$('#storePick').addEventListener('click', () => LIB.send('banners', { act: 'pick', kind: 'store' }));
$('#storeClear').addEventListener('click', () => { LIB.send('banners', { act: 'clear', kind: 'store' }); $('#storePick').focus({ preventScroll: true }); });
