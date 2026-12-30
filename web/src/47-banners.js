/* =====================================================================
   PLATFORM BANNERS: the strip across the top of the front with the name of
   the console (and on cartridges and discs), from a folder of the player's own (Settings → Cases). The
   extension says which picture is for which platform (BannerFolder.cs); the
   drawing side (frontBanner, drawBanner) is in 01-print.js.
   ===================================================================== */
const BANNER = { dir: '', gone: false, have: 0, missing: [], turn: 0, loading: false };
async function setBanners(m) {
  const turn = ++BANNER.turn, had = BANNERS.size;
  Object.assign(BANNER, { dir: m.dir || '', gone: !!m.gone, have: m.have || 0, missing: m.missing || [], loading: true });
  const list = Object.entries(m.map || {});
  /* one picture per platform: all of them at once, then every front is printed again a single time */
  const pics = await Promise.all(list.map(([name, v]) => LIB.img(/^mock:/.test(v) ? v : MEDIA + 'banner/' + v)));
  if (turn !== BANNER.turn) return;
  BANNER.loading = false; BANNERS.clear(); list.forEach(([name], i) => { if (pics[i] && imgW(pics[i])) BANNERS.set(name, pics[i]); });
  bannerNote(); if (had || BANNERS.size) bannerPrint();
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
  const M = BANNER.missing, few = M.length > 8 ? T('{0} y {1} más', M.slice(0, 7).join(', '), M.length - 7) : M.join(', ');
  const say = !BANNER.dir ? T('Sin carpeta: las portadas van sin franja.') : BANNER.gone ? T('No encuentro esa carpeta, o no se puede leer.') : !BANNER.have ? T('Ninguna imagen de esa carpeta se llama como tus plataformas.')
    : T('Con banner: {0} de tus {1} plataformas.', BANNER.have, BANNER.have + M.length) + (M.length ? ' ' + T('Sin banner: {0}.', few) : '');
  el.innerHTML = (BANNER.dir ? `<b>${esc(BANNER.dir)}</b><br>` : '') + esc(say);
  $('#banMedia').hidden = !BANNER.dir;
  $('#banPick').textContent = T(BANNER.dir ? 'Elegir otra carpeta' : 'Elegir carpeta'); $('#banClear').hidden = !BANNER.dir;
}
$('#banPick').addEventListener('click', () => LIB.send('banners', { act: 'pick' }));
$('#banClear').addEventListener('click', () => { LIB.send('banners', { act: 'clear' }); $('#banPick').focus({ preventScroll: true }); });
