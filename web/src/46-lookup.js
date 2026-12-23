
/* =====================================================================
   PICTURES FROM THE INTERNET: the back, the spine, the full scan and the
   disc (or the cartridge's label) of a game, found in LaunchBox's games
   database, free and with no account, by the extension
   (LaunchBoxDb.cs). The first time, the extension downloads the whole
   database once (about 110 MB) and keeps a small index of it.
   - The card's "Search the internet": every game of the database that
     may be this one, with its pictures; clicking one keeps it as the
     game's picture of that kind, exactly as one added by hand.
   - Settings → General → "Fill in what is missing": goes through the
     games of the room you are in (or all of them) and, for those that
     have a sure match (same name, same platform, only one), keeps the
     back, the spine and the disc they lack. Nothing they have is
     replaced, and nothing doubtful is guessed.
   The same window also looks in other places, one tab each, for the
   front only (ArtSources.cs): Steam's store (the tall cover of its
   library, no key), SteamGridDB (covers made by its users; it asks
   for a free key of the person's own, kept in Settings) and libretro's
   lists of boxes (old consoles, no key).
   ===================================================================== */
const LBUI = { open: false, g: null, hits: [], sel: 0, query: '', busy: false, err: '', status: null, saved: new Set(), saving: new Set(), source: 'lb' };
const LB_RUN = { on: false, list: [], i: 0, saved: 0, games: 0, unsure: 0, none: 0, err: 0, stop: false, scope: 'room' };
const LB_KINDS = ['front', 'back', 'spine', 'full', 'disc'];
const lbWait = { find: new Map(), auto: new Map(), save: new Map(), pics: new Map() };
/* the places to look in: what each is called, and what it has */
const LB_SOURCES = [['lb', 'LaunchBox', 'Caja entera'], ['steam', 'Steam', 'Portada'], ['sgdb', 'SteamGridDB', 'Comunidad'], ['libretro', 'libretro', 'Consolas antiguas']];
function lbSourceName(s) { const x = LB_SOURCES.find(q => q[0] === s); return x ? x[1] : s; }
function sgdbKey() { return String(prefs.sgdbKey || '').trim(); }
document.documentElement.classList.toggle('is-pn', PLAYNITE);

/* (asked again each time Settings is shown, but not more than once every few seconds) */
let lbAskedT = 0;
function lbAskStatus() { const now = performance.now(); if (now - lbAskedT < 4000) return; lbAskedT = now; LIB.send('lb', { act: 'status' }); }
/* the regions to prefer: Settings, or by the language */
function lbRegion() { const r = prefs.lbRegion; return ['es', 'eu', 'na', 'jp'].includes(r) ? r : LANG === 'es' ? 'es' : 'na'; }
/* LaunchBox gives a file name; the other places, the picture's whole address */
function lbImg(file) { return MOCK && !HOST ? MOCKHOST.lbArtUrl(file) : /^https:\/\//.test(file) ? file : 'https://images.launchbox-app.com/' + encodeURIComponent(file); }
const LB_REGIONS = { 'North America': 'Norteamérica', 'Europe': 'Europa', 'Japan': 'Japón', 'World': 'Mundial', 'United States': 'EE. UU.', 'Spain': 'España', 'United Kingdom': 'Reino Unido', 'Germany': 'Alemania', 'France': 'Francia', 'Italy': 'Italia', 'Canada': 'Canadá', 'Korea': 'Corea', 'Brazil': 'Brasil', 'The Netherlands': 'Países Bajos', 'Netherlands': 'Países Bajos', 'Sweden': 'Suecia', 'Russia': 'Rusia', 'China': 'China', 'Asia': 'Asia', 'Australia': 'Australia' };
function lbRegionName(r) { if (!r) return T('Sin región'); return LANG === 'es' ? LB_REGIONS[r] || r : r; }
function lbKindName(g, k) { return k === 'front' ? T('Portada') : k === 'back' ? T('Contraportada') : k === 'spine' ? T('Lomo') : k === 'full' ? T('Escaneo completo') : mediaOf(g) === 'cart' ? T('Etiqueta') : T('Disco'); }
/* the kinds of picture a case of this format can show */
function lbKindsFor(g) { return LB_KINDS.filter(k => k !== 'disc' || mediaOf(g) === 'disc' || mediaOf(g) === 'cart'); }

/* ---------- talking to the extension ---------- */
function lbMessage(m) {
  if (m.act === 'status') {
    LBUI.status = m; lbStatusNote();
    if (LBUI.open) lbRenderState();
    return;
  }
  if (m.act === 'found') { const k = (m.id || '') + '|' + (m.source || 'lb'), w = lbWait.find.get(k); if (w) { lbWait.find.delete(k); w(m); } return; }
  if (m.act === 'pics') { const k = (m.id || '') + '|' + m.hit, w = lbWait.pics.get(k); if (w) { lbWait.pics.delete(k); w(m); } return; }
  if (m.act === 'auto') { const w = lbWait.auto.get(m.id); if (w) { lbWait.auto.delete(m.id); w(m); } return; }
  if (m.act === 'saved') { const w = lbWait.save.get(m.id + '|' + m.kind + '|' + m.file); if (w) { lbWait.save.delete(m.id + '|' + m.kind + '|' + m.file); w(m); } }
}
/* (the database may have to be downloaded first: a search can take minutes the first time) */
function lbAsk(map, key, type, data, ms = 900000) {
  return new Promise(res => {
    const t = setTimeout(() => { if (map.get(key) === done) { map.delete(key); res({ error: 'timeout' }); } }, ms);
    const done = m => { clearTimeout(t); res(m); };
    map.set(key, done); LIB.send('lb', data);
  });
}
function lbFind(g, name, source = 'lb') {
  const m = { act: 'find', id: g.id, name: name || '', data: lbRegion() };
  if (source !== 'lb') { m.kind = source; if (source === 'sgdb') m.notes = sgdbKey(); }
  return lbAsk(lbWait.find, g.id + '|' + source, 'find', m, source === 'lb' ? 900000 : 60000);
}
/* SteamGridDB sends the covers of the first game found; the others', when one is picked */
function lbHitPics(g, hit) { return lbAsk(lbWait.pics, g.id + '|' + hit.id, 'pics', { act: 'pics', id: g.id, url: String(hit.id), notes: sgdbKey() }, 60000); }
function lbSave(g, kind, file) { return lbAsk(lbWait.save, g.id + '|' + kind + '|' + file, 'save', { act: 'save', id: g.id, kind, url: file }, 120000); }
function lbAuto(g, kinds) { return lbAsk(lbWait.auto, g.id, 'auto', { act: 'auto', id: g.id, kind: kinds.join(','), data: lbRegion() }); }

/* ---------- the window: what was found for one game ---------- */
const lbEl = $('#lbEd');
async function lbOpen(g) {
  if (!g || !g.real || LBUI.open) return;
  Object.assign(LBUI, { open: true, g, hits: [], sel: 0, query: g.t, busy: true, err: '', saved: new Set(), saving: new Set(), kind: null, pick: null, source: 'lb' });
  setHovered(null);
  const regs = [['auto', T('Auto')], ['es', T('España')], ['eu', T('Europa')], ['na', T('Norteam.')], ['jp', T('Japón')]];
  lbEl.innerHTML = `<div class="fit-card lb-card lbx" tabindex="-1">
    <header class="lbx-head"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      <div class="lbx-title"><h3 id="lbTitle">${T('Imágenes de internet')}</h3><span>${esc(T('Para {0}', g.t))} · ${esc(fmtLabel(g))}</span></div>
      <div class="seg lbx-reg" role="group" aria-label="${esc(T('Región preferida'))}">${regs.map(([k, l]) => `<button type="button" data-lbreg="${k}" aria-pressed="${(prefs.lbRegion || 'auto') === k}">${esc(l)}</button>`).join('')}</div>
      <button type="button" class="lbx-x" data-lbclose="1" aria-label="${esc(T('Cerrar'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header>
    <div class="lbx-body">
      <div class="lbx-left">
        <div class="lbx-src" role="tablist" aria-label="${esc(T('Dónde buscar'))}">${LB_SOURCES.map(([k, n, what]) => `<button type="button" role="tab" data-lbsrc="${k}" aria-selected="${k === 'lb'}"><b>${esc(n)}</b><span>${esc(T(what))}</span></button>`).join('')}</div>
        <form class="lb-q" role="search"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><input id="lbQ" type="search" autocomplete="off" spellcheck="false" aria-label="${esc(T('Buscar con otro nombre'))}" value="${esc(g.t)}"><button type="submit" class="gact">${T('Buscar')}</button></form>
        <div class="lbx-hits" id="lbHits" aria-label="${esc(T('Juegos encontrados'))}"></div>
        <p class="lbx-hint">${T('¿No es ninguno? Busca por otro nombre: la plataforma y el año siguen ayudando.')}</p>
      </div>
      <div class="lbx-right" id="lbBody"></div>
    </div>
    <footer class="lbx-foot" id="lbFoot"></footer>
  </div>`;
  lbEl.hidden = false; renderPrompts();
  lbEl.querySelector('.lb-card').focus({ preventScroll: true });
  lbRenderState();
  await lbSearch('');
}
function lbClose() {
  if (!LBUI.open) return;
  LBUI.open = false; lbEl.hidden = true; lbEl.innerHTML = ''; renderPrompts();
  if (active) { renderInfo(true); const b = $('#info [data-lb]'); if (b) b.focus({ preventScroll: true }); }
}
async function lbSearch(name) {
  const g = LBUI.g, source = LBUI.source; if (!g) return;
  LBUI.busy = true; LBUI.err = ''; LBUI.hits = []; LBUI.kind = null; LBUI.pick = null; lbRenderState();
  /* SteamGridDB without a key: ask for it before asking SteamGridDB */
  const m = source === 'sgdb' && !sgdbKey() ? { error: 'key' } : await lbFind(g, name, source);
  if (!LBUI.open || LBUI.g !== g || LBUI.source !== source) return;
  LBUI.busy = false; LBUI.err = m.error || ''; LBUI.hits = m.results || []; LBUI.sel = 0;
  /* (SteamGridDB: only the first came with its covers) */
  LBUI.hits.forEach((h, i) => { h.loaded = source !== 'sgdb' || i === 0 || (h.pictures || []).length > 0; });
  lbRenderState();
}
function lbSetSource(s) {
  if (!LB_SOURCES.some(q => q[0] === s) || s === LBUI.source) return;
  LBUI.source = s; sfx.tick();
  lbEl.querySelectorAll('[data-lbsrc]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lbsrc === s)));
  lbSearch(LBUI.query === LBUI.g.t ? '' : LBUI.query);
}
/* the covers of the SteamGridDB game picked, the first time it is picked */
async function lbLoadHit(h) {
  const g = LBUI.g; if (!g || h.loaded || h.loading) return;
  h.loading = true; lbRenderState();
  const m = await lbHitPics(g, h);
  h.loading = false;
  if (m.error === 'key') { if (LBUI.g === g) { LBUI.err = 'key'; LBUI.hits = []; } }
  else { h.loaded = !m.error; h.pictures = m.pictures || []; h.err = m.error || ''; }
  if (LBUI.open && LBUI.g === g) lbRenderState();
}
/* what goes under each picture and above the one picked */
const LB_CODE = { es: ['ESP', 'Spain'], eu: ['EUR', 'Europe'], na: ['USA', 'North America'], jp: ['JPN', 'Japan'] };
function lbPicTag(p) {
  const s = LBUI.source;
  if (s === 'lb') return lbRegionShort(p.region);
  if (s === 'libretro') return (LB_CODE[p.region] || ['—'])[0];
  if (s === 'steam') return /2x/.test(p.type || '') ? '1200×1800' : '600×900';
  return p.w && p.h ? `${p.w}×${p.h}` : String(p.region || '—').toUpperCase();
}
function lbPicName(p) {
  const s = LBUI.source;
  if (s === 'lb') return lbRegionName(p.region);
  if (s === 'libretro') return LB_CODE[p.region] ? lbRegionName(LB_CODE[p.region][1]) : T('Sin región');
  return lbSourceName(s);
}
function lbPicSub(p) {
  const s = LBUI.source;
  if (s === 'lb') return [/Reconstructed/.test(p.type) ? T('reconstruida') : '', /^Cart/.test(p.type) ? T('cartucho') : ''].filter(Boolean).join(' · ');
  if (s === 'sgdb') return [p.w && p.h ? `${p.w}×${p.h}` : '', p.region ? String(p.region).toUpperCase() : ''].filter(Boolean).join(' · ');
  if (s === 'steam') return lbPicTag(p);
  return '';
}
const LB_FOOT = {
  lb: 'De la base de datos de LaunchBox. Al elegir una imagen se guarda como la de ese tipo, en lugar de la que hubiera.',
  steam: 'La portada vertical de la biblioteca de Steam, de su tienda. Al elegirla se guarda como la portada, en lugar de la que hubiera.',
  sgdb: 'Portadas hechas por la gente de SteamGridDB, con tu clave. Al elegir una se guarda como la portada, en lugar de la que hubiera.',
  libretro: 'Cajas escaneadas de consolas antiguas, de las listas de libretro. Al elegir una se guarda como la portada, en lugar de la que hubiera.'
};
/* the box to paste SteamGridDB's key into, when there is none or it is not accepted */
function lbKeyForm(bad) {
  return `<div class="lb-wait lb-keyw" role="status"><p>${bad ? T('SteamGridDB no acepta esa clave. Comprueba que esté entera, o crea otra.') : T('SteamGridDB pide una clave, gratis y tuya: entra en steamgriddb.com, ve a Preferencias → API, créala y pégala aquí.')}</p>
    <form class="lb-keyf" id="lbKeyF"><input id="lbKeyIn" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(T('Clave de SteamGridDB'))}" aria-label="${esc(T('Clave de SteamGridDB'))}" value="${esc(sgdbKey())}"><button type="submit" class="gact">${T('Guardar y buscar')}</button></form>
    <p class="lb-keyn">${T('Se guarda solo en este ordenador, en Ajustes → Cajas.')}</p></div>`;
}
/* what goes in the window: on the left the games found, on the right the database being got ready, an error,
   nothing found, or the pictures of the chosen game, one kind at a time, with the one picked and what to do with it */
function lbRenderState() {
  const body = $('#lbBody'), list = $('#lbHits'); if (!body) return;
  const s = LBUI.status, g = LBUI.g, src = LBUI.source;
  const foot = $('#lbFoot'); if (foot) foot.textContent = T(LB_FOOT[src]);
  const reg = lbEl.querySelector('.lbx-reg'); if (reg) reg.hidden = src === 'steam' || src === 'sgdb';
  const count = h => !h.loaded ? (h.loading ? T('Buscando…') : '') : T((h.pictures || []).length === 1 ? '{0} imagen' : '{0} imágenes', (h.pictures || []).length);
  list.innerHTML = LBUI.hits.length ? `<span class="lbx-n">${T('EN {0} · {1}', lbSourceName(src).toUpperCase(), LBUI.hits.length)}</span>` + LBUI.hits.map((h, i) => `<button type="button" class="lb-hit${i === LBUI.sel ? ' sel' : ''}" data-lbhit="${i}" aria-pressed="${i === LBUI.sel}"><b>${esc(h.name)}${h.sure ? `<i class="lb-sure">${T('Es este')}</i>` : ''}</b><span>${esc([h.platform, h.year, count(h)].filter(Boolean).join(' · '))}</span></button>`).join('') : '';
  if (LBUI.busy) {
    const what = src === 'lb' && s && s.busy, pct = s && s.progress != null ? Math.round(s.progress * 100) : null;
    const line = what === 'download' ? T('Descargando la base de datos de LaunchBox (solo la primera vez, unos 110 MB)') : what === 'index' ? T('Preparando la base de datos') : src === 'lb' ? T('Buscando…') : T('Buscando en {0}…', lbSourceName(src));
    body.innerHTML = `<div class="lb-wait" role="status"><p>${line}${pct != null && what ? ` · <b>${pct} %</b>` : ''}</p>${what ? `<div class="lb-bar"><i style="width:${pct || 0}%"></i></div><button type="button" class="gact" data-lbcancel="1">${T('Cancelar')}</button>` : ''}</div>`;
    return;
  }
  if (LBUI.err === 'key') { body.innerHTML = lbKeyForm(!!sgdbKey()); return; }
  if (LBUI.err) { body.innerHTML = `<div class="lb-wait" role="status"><p>${LBUI.err === 'cancelled' ? T('Cancelado.') : /^down\b/.test(LBUI.err) ? T('libretro no responde ahora mismo. Prueba otra vez dentro de un rato.') : T('No se ha podido buscar: {0}', esc(LBUI.err))}</p><button type="button" class="gact" data-lbretry="1">${T('Reintentar')}</button></div>`; return; }
  if (!LBUI.hits.length) {
    const none = src === 'libretro' ? T('No aparece en las listas de libretro con ese nombre. Solo tienen consolas antiguas; prueba con otro nombre (el original, sin subtítulo…).') : src === 'steam' ? T('No aparece en la tienda de Steam con ese nombre. Prueba con otro arriba (el original, sin subtítulo…).') : T('No aparece en la base de datos con ese nombre. Prueba con otro arriba (el original, sin subtítulo…).');
    body.innerHTML = `<div class="lb-wait" role="status"><p>${none}</p></div>`; return;
  }
  const hit = LBUI.hits[LBUI.sel] || LBUI.hits[0], kinds = lbKindsFor(g), by = {};
  if (!hit.loaded) {
    if (!hit.loading && !hit.err) lbLoadHit(hit);
    body.innerHTML = hit.err ? `<div class="lb-wait" role="status"><p>${T('No se ha podido buscar: {0}', esc(hit.err))}</p></div>` : `<div class="lb-wait" role="status"><p>${T('Buscando portadas…')}</p></div>`;
    return;
  }
  for (const p of hit.pictures || []) if (kinds.includes(p.kind)) (by[p.kind] = by[p.kind] || []).push(p);
  const miss = lbMissing(g);
  /* it opens on the first kind the case is missing, else the first there is */
  if (!LBUI.kind || !by[LBUI.kind]) LBUI.kind = miss.find(k => by[k]) || kinds.find(k => by[k]) || null;
  const k = LBUI.kind, pics = k ? by[k].slice(0, src === 'sgdb' ? 40 : 24) : [];
  if (!pics.some(p => p.file === LBUI.pick)) LBUI.pick = pics.length ? pics[0].file : null;
  /* (the other places only have fronts: their tabs stay, but only that one) */
  const shown = src === 'lb' ? kinds : kinds.filter(x => x === 'front');
  const tabs = `<div class="lbx-tabs" role="tablist" aria-label="${esc(T('Tipo de imagen'))}">${shown.map(x => `<button type="button" role="tab" data-lbkind="${x}" aria-selected="${x === k}"${by[x] ? '' : ' disabled'}>${esc(lbKindName(g, x))} <span>${(by[x] || []).length}</span>${miss.includes(x) && by[x] ? ` <em>· ${T('TE FALTA')}</em>` : ''}</button>`).join('')}</div>`;
  if (!k) { body.innerHTML = tabs + `<p class="lb-none">${src === 'lb' ? T('Ese juego no tiene imágenes de la caja en la base de datos.') : T('Ese juego no tiene portadas aquí.')}</p>`; return; }
  const grid = pics.map(p => { const key = k + '|' + p.file, done = LBUI.saved.has(key), going = LBUI.saving.has(key), on = p.file === LBUI.pick;
    return `<button type="button" class="lb-pic k-${k}${on ? ' sel' : ''}${done ? ' done' : ''}${going ? ' going' : ''}" data-lbsel="${esc(p.file)}" aria-pressed="${on}" title="${esc(lbPicName(p))}"><img src="${esc(lbImg(p.thumb || p.file))}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('broken')"><span>${esc(lbPicTag(p))}</span>${done ? '<i aria-hidden="true">✓</i>' : ''}</button>`; }).join('');
  const p = pics.find(x => x.file === LBUI.pick) || pics[0], key = k + '|' + p.file, done = LBUI.saved.has(key), going = LBUI.saving.has(key), name = lbKindName(g, k);
  const sub = lbPicSub(p);
  const chosen = `<aside class="lbx-chosen"><span class="lbx-eye">${T('ELEGIDA')}</span><b>${esc(name)} · ${esc(lbPicName(p))}</b>${sub ? `<span class="lbx-sub">${esc(sub)}</span>` : ''}
    <p>${T(done ? 'Ya es la de la caja.' : 'Se guarda en la carpeta del juego como si la hubieras añadido tú, y se ve en la caja al momento.')}</p>
    <button type="button" class="lbx-use" data-lbuse="${esc(p.file)}"${going ? ' disabled' : ''}>${esc(going ? T('Guardando…') : done ? T('Guardada') : T('Usar como {0}', name.toLowerCase()))}</button>
    <button type="button" class="lbx-usefit" data-lbusefit="${esc(p.file)}"${going ? ' disabled' : ''}>${T(done ? 'Ajustar el encuadre' : 'Usar y ajustar el encuadre')}</button></aside>`;
  body.innerHTML = tabs + `<div class="lbx-main"><div class="lbx-grid k-${k}">${grid}</div>${chosen}</div>`;
}
/* a region in three letters, under each picture */
const LB_SHORT = { 'north america': 'USA', 'united states': 'USA', 'europe': 'EUR', 'japan': 'JPN', 'world': 'MUN', 'spain': 'ESP', 'united kingdom': 'GBR', 'germany': 'DEU', 'france': 'FRA', 'italy': 'ITA', 'canada': 'CAN', 'korea': 'KOR', 'brazil': 'BRA', 'the netherlands': 'NLD', 'netherlands': 'NLD', 'sweden': 'SWE', 'australia': 'AUS', 'china': 'CHN', 'asia': 'ASIA' };
function lbRegionShort(r) { if (!r) return '—'; const k = String(r).toLowerCase(); return LB_SHORT[k] || String(r).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); }
async function lbPick(kind, file) {
  const g = LBUI.g, key = kind + '|' + file; if (!g || LBUI.saving.has(key)) return;
  LBUI.saving.add(key); lbRenderState(); sfx.tick();
  const m = await lbSave(g, kind, file);
  LBUI.saving.delete(key);
  if (m.ok) {
    /* one picture of each kind: the one chosen before stops being the chosen one */
    for (const k of [...LBUI.saved]) if (k.startsWith(kind + '|')) LBUI.saved.delete(k);
    LBUI.saved.add(key); toast(T('Imagen guardada: {0}', lbKindName(g, kind).toLowerCase()));
  } else toast(T('No se ha podido guardar: {0}', m.error || '?'));
  if (LBUI.open && LBUI.g === g) lbRenderState();
}
lbEl.addEventListener('click', e => {
  if (e.target === lbEl || e.target.closest('[data-lbclose]')) { lbClose(); return; }
  const sr = e.target.closest('[data-lbsrc]'); if (sr) { lbSetSource(sr.dataset.lbsrc); return; }
  const h = e.target.closest('[data-lbhit]'); if (h) { LBUI.sel = +h.dataset.lbhit; LBUI.pick = null; lbRenderState(); return; }
  const kt = e.target.closest('[data-lbkind]'); if (kt && !kt.disabled) { LBUI.kind = kt.dataset.lbkind; LBUI.pick = null; lbRenderState(); sfx.tick(); return; }
  const ps = e.target.closest('[data-lbsel]'); if (ps) { LBUI.pick = ps.dataset.lbsel; lbRenderState(); return; }
  const u = e.target.closest('[data-lbuse]'); if (u && !u.disabled) { if (!LBUI.saved.has(LBUI.kind + '|' + u.dataset.lbuse)) lbPick(LBUI.kind, u.dataset.lbuse); return; }
  const uf = e.target.closest('[data-lbusefit]'); if (uf && !uf.disabled) { const g = LBUI.g, kind = LBUI.kind, file = uf.dataset.lbusefit; (LBUI.saved.has(kind + '|' + file) ? Promise.resolve() : lbPick(kind, file)).then(() => { lbClose(); setTimeout(() => openFit(g, kind), 400); }); return; }
  const rg = e.target.closest('[data-lbreg]'); if (rg) { prefs.lbRegion = rg.dataset.lbreg; savePrefs(); lbEl.querySelectorAll('[data-lbreg]').forEach(b => b.setAttribute('aria-pressed', String(b === rg))); sfx.tick(); lbSearch(LBUI.query === LBUI.g.t ? '' : LBUI.query); return; }
  if (e.target.closest('[data-lbcancel]')) { LIB.send('lb', { act: 'cancel' }); return; }
  if (e.target.closest('[data-lbretry]')) { lbSearch(LBUI.query === LBUI.g.t ? '' : LBUI.query); }
});
lbEl.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'lbKeyF') {
    const v = $('#lbKeyIn').value.trim(); if (!v) return;
    setSgdbKey(v); lbSearch(LBUI.query === LBUI.g.t ? '' : LBUI.query); return;
  }
  const q = $('#lbQ').value.trim(); if (!q) return;
  LBUI.query = q; lbSearch(q === LBUI.g.t ? '' : q);
});
/* while it is open the keys are its own: Esc closes it, the rest only type in its boxes */
function lbKey(k) { if (k === 'Escape') { lbClose(); return true; } const a = document.activeElement; return a && a.tagName === 'INPUT' && lbEl.contains(a) ? false : true; }
/* SteamGridDB's key: the window's box and Settings' are the same */
function setSgdbKey(v) { prefs.sgdbKey = String(v || '').trim(); savePrefs(); const i = $('#sgdbKey'); if (i && i !== document.activeElement) i.value = prefs.sgdbKey; }
{ const i = $('#sgdbKey'); if (i) { i.value = sgdbKey(); i.addEventListener('change', () => setSgdbKey(i.value)); i.addEventListener('input', () => { prefs.sgdbKey = i.value.trim(); savePrefs(); }); } }

/* ---------- filling in what is missing ---------- */
/* what a game lacks of what the database can give it: the back and the spine (unless it has a full scan), the disc */
function lbMissing(g) {
  if (!g.real || g.video || g.music) return [];
  const s = g.scans || {}, out = [];
  if (!s.back && !s.full) out.push('back');
  if (!s.spine && !s.full) out.push('spine');
  if ((mediaOf(g) === 'disc' || mediaOf(g) === 'cart') && !s.disc) out.push('disc');
  return out;
}
function lbScopeGames() {
  const all = GAMES.filter(g => lbMissing(g).length);
  if (LB_RUN.scope === 'all' || !isRooms()) return all;
  const here = new Set(groups.flatMap(gr => gr.games)); return all.filter(g => here.has(g));
}
async function lbFill(scope) {
  if (LB_RUN.on || !PLAYNITE) return;
  LB_RUN.scope = scope;
  const list = lbScopeGames();
  Object.assign(LB_RUN, { on: true, list, i: 0, saved: 0, games: 0, unsure: 0, none: 0, err: 0, stop: false });
  lbStatusNote();
  if (!list.length) { LB_RUN.on = false; lbStatusNote(); toast(T('No falta nada: todos tienen sus imágenes.')); return; }
  for (; LB_RUN.i < list.length && !LB_RUN.stop; LB_RUN.i++) {
    const g = list[LB_RUN.i], want = lbMissing(g); if (!want.length) continue;
    const m = await lbAuto(g, want);
    if (m.result === 'ok') { if (m.saved && m.saved.length) { LB_RUN.games++; LB_RUN.saved += m.saved.length; } }
    else if (m.result === 'unsure') LB_RUN.unsure++;
    else if (m.result === 'none') LB_RUN.none++;
    else { LB_RUN.err++; if (m.error === 'cancelled') break; }
    lbStatusNote();
  }
  const stopped = LB_RUN.stop; LB_RUN.on = false; lbStatusNote();
  toast(stopped ? T('Parado: {0} imágenes guardadas.', LB_RUN.saved) : T('Listo: {0} imágenes guardadas en {1} juegos.', LB_RUN.saved, LB_RUN.games), 4200);
}
/* the lines under the setting: the database, and how the filling in goes */
function lbStatusNote() {
  const el = $('#lbNote'); if (!el) return;
  const s = LBUI.status, r = LB_RUN;
  const db = !s ? '' : s.busy === 'download' ? T('Descargando la base de datos: {0} %', Math.round((s.progress || 0) * 100)) : s.busy === 'index' ? T('Preparando la base de datos: {0} %', Math.round((s.progress || 0) * 100))
    : s.ready && s.date ? T('Base de datos del {0}.', s.date) : T('La base de datos se descarga la primera vez que se usa (unos 110 MB).');
  const run = r.on ? T('Buscando {0} de {1} · {2} imágenes guardadas', Math.min(r.i + 1, r.list.length), r.list.length, r.saved)
    : r.list.length ? T('Última vez: {0} imágenes en {1} juegos; {2} sin una coincidencia segura (búscalos desde su ficha).', r.saved, r.games, r.unsure + r.none) : '';
  el.innerHTML = esc(db) + (run ? '<br>' + esc(run) : '');
  const b = $('#lbFillRoom'), a = $('#lbFillAll'), st = $('#lbStop'), up = $('#lbUpdate');
  if (b) b.hidden = r.on || !isRooms(); if (a) a.hidden = r.on; if (st) st.hidden = !r.on;
  if (up) up.disabled = r.on || !!(s && s.busy);
}
$('#lbFillRoom').addEventListener('click', () => lbFill('room'));
$('#lbFillAll').addEventListener('click', () => lbFill('all'));
$('#lbStop').addEventListener('click', () => { LB_RUN.stop = true; LIB.send('lb', { act: 'cancel' }); });
$('#lbUpdate').addEventListener('click', () => { LIB.send('lb', { act: 'update' }); toast(T('Descargando la base de datos de LaunchBox otra vez')); });
