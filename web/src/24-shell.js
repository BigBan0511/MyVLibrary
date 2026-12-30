/* =====================================================================
   THE TALKING SHELL: the other way to let chance choose, on a small table
   beside the roulette. A nautilus on a walnut and brass stand, with an old
   loudspeaker in its mouth: pull the cord and a computer voice says the
   name of a game. Which games it may name, the ones left out and the card
   that shows the game are the roulette's own (23-roulette.js).
   ===================================================================== */
const SHL = { x: 205, group: new THREE.Group(), hits: [], turn: 0, pull: 0, hand: false, tick: 0, swing: 0, swingV: 0, glow: 0, think: false, lampX: 0 };
const rlKind = () => prefs.rlKind === 'shell' ? 'shell' : 'wheel';
const rlHits = () => rlKind() === 'shell' ? SHL.hits : RL.hits;
SHL.group.position.set(SHL.x, 0, 0); RL.group.add(SHL.group);

/* ---------- the shell: a tube that grows as it winds, each turn three times the one before ---------- */
const NAU = { R: 33, end: -Math.PI / 3, turns: 2.7, b: Math.log(3) / (2 * Math.PI), c: .64, rho: .36, hz: .41, y: 0 };
/* a point of its skin: th along the winding, phi round the tube (0 = the keel), k swells or shrinks the tube */
function nauPoint(th, phi, k, out) {
  const R = NAU.R * Math.exp(NAU.b * (th - NAU.end)), r = R * (NAU.c + NAU.rho * k * Math.cos(phi));
  return out.set(Math.cos(th) * r, Math.sin(th) * r, R * NAU.hz * k * Math.sin(phi));
}
/* the last stretch opens out like a horn */
const nauFlare = u => 1 + .1 * Math.pow(clamp((u - .955) / .045, 0, 1), 2);
/* mother-of-pearl with russet flames that fade towards the mouth; across = along the winding, down = round the tube */
function makeNacreCanvas() {
  const W = 2048, H = 512, c = mkCanvas(W, H), x = c.getContext('2d'), r = rng(523);
  const base = x.createLinearGradient(0, 0, W, 0); [[0, '#b99f78'], [.5, '#cdb994'], [.85, '#d9cbb0'], [1, '#e6dcc8']].forEach(([o, col]) => base.addColorStop(o, col)); x.fillStyle = base; x.fillRect(0, 0, W, H);
  /* the sheen: faint bands of pink and sea green */
  for (let i = 0; i < 46; i++) { const px = r() * W, w = 30 + r() * 130, g = x.createLinearGradient(px, 0, px + w, 0), col = ['236,178,186', '160,206,198', '206,190,226'][i % 3]; g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(.5, `rgba(${col},.24)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px, 0, w, H); }
  /* the flames start at the keel (the top and bottom edges here) and reach down the sides, leaning back */
  for (let px = 0; px < W * .95; px += 30 + r() * 20) {
    const u = px / W, fade = clamp((.95 - u) / .2, 0, 1), w = 9 + r() * 12;
    for (const s of [0, 1]) {
      const reach = H * (.24 + r() * .18) * (.4 + .6 * fade), lean = 26 + r() * 40, y0 = s ? H : 0, d = s ? -1 : 1;
      x.fillStyle = `rgba(${138 + r() * 26 | 0},${58 + r() * 18 | 0},${28 + r() * 12 | 0},${.86 * Math.sqrt(fade)})`;
      x.beginPath(); x.moveTo(px - w, y0); x.quadraticCurveTo(px - w * .5 - lean * .3, y0 + d * reach * .6, px - lean, y0 + d * reach); x.quadraticCurveTo(px + w * .7 - lean * .2, y0 + d * reach * .5, px + w, y0); x.closePath(); x.fill();
    }
  }
  /* growth lines */
  for (let px = 0; px < W; px += 3 + r() * 7) { x.fillStyle = r() > .5 ? `rgba(96,66,38,${r() * .1})` : `rgba(255,255,255,${r() * .12})`; x.fillRect(px, 0, 1, H); }
  return c;
}
const shNacre = M(THREE.MeshPhysicalMaterial, { map: tex(makeNacreCanvas()), roughness: .34, clearcoat: .7, clearcoatRoughness: .16, side: THREE.DoubleSide }, .95);
function nauBody() {
  const N = 300, K = 44, pos = new Float32Array((N + 1) * (K + 1) * 3), uv = new Float32Array((N + 1) * (K + 1) * 2), idx = [], p = new V3();
  for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) {
    const u = i / N, o = i * (K + 1) + j; nauPoint(NAU.end - (1 - u) * NAU.turns * 2 * Math.PI, j / K * 2 * Math.PI, nauFlare(u), p);
    pos.set([p.x, p.y, p.z], o * 3); uv.set([u, j / K], o * 2);
    if (i < N && j < K) idx.push(o, o + 1, o + K + 1, o + 1, o + K + 2, o + K + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  /* the seam along the keel: both sides take the same normal */
  const n = g.attributes.normal; for (let i = 0; i <= N; i++) { const a = i * (K + 1), b = a + K; p.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, p.x, p.y, p.z); n.setXYZ(b, p.x, p.y, p.z); }
  return g;
}
/* a lid across the mouth, a little way in: the loudspeaker's grille and the light behind it */
function nauLid(back, k) {
  const K = 48, th = NAU.end - back, pos = [], uv = [], idx = [], p = new V3(), mid = new V3();
  nauPoint(th, Math.PI / 2, 0, mid); pos.push(mid.x, mid.y, mid.z); uv.push(.5, .5);
  for (let j = 0; j <= K; j++) { const a = j / K * 2 * Math.PI; nauPoint(th, a, k, p); pos.push(p.x, p.y, p.z); uv.push(.5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a)); if (j < K) idx.push(0, j + 1, j + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
class NauCurve extends THREE.Curve { constructor(f) { super(); this.f = f; } getPoint(t, out = new V3()) { return this.f(t, out); } }

const shBody = new THREE.Group();
{
  const g = SHL.group, T0 = RL.top, add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const lathe = (pts, n = 72) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
  /* the table: a round one, smaller than the wheel's, under a sea-blue cloth */
  const cloth = (() => { const c = mkCanvas(512, 512), x = c.getContext('2d'), r = rng(77); x.fillStyle = rg(x, 256, 256, 0, 256, [[0, '#1d5566'], [.75, '#164352'], [1, '#0d2c37']]); x.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { x.fillStyle = r() > .5 ? `rgba(255,255,255,${r() * .04})` : `rgba(0,0,0,${r() * .07})`; x.fillRect(r() * 512, r() * 512, 1.2, 1.2); } x.strokeStyle = 'rgba(222,186,104,.7)'; [[226, 3], [214, 1.4]].forEach(([q, w]) => { x.lineWidth = w; x.beginPath(); x.arc(256, 256, q, 0, 7); x.stroke(); }); return c; })();
  const top = add(new THREE.CircleGeometry(43, 72), M(THREE.MeshStandardMaterial, { map: tex(cloth), roughness: .95 }, .3), 0, T0 + .02, 0); top.rotation.x = -Math.PI / 2; top.castShadow = false;
  add(new THREE.CylinderGeometry(45, 43.6, 4, 72), rlWoodDark, 0, T0 - 2, 0);
  const rim = add(new THREE.TorusGeometry(44.4, 1.3, 14, 96), rlWood, 0, T0 + .3, 0); rim.rotation.x = Math.PI / 2;
  const band = add(new THREE.TorusGeometry(45, .3, 8, 96), rlGold, 0, T0 - 3.7, 0); band.rotation.x = Math.PI / 2;
  add(lathe([[.01, 0], [25, 0], [25.5, 2], [22, 4.5], [9, 8], [5.5, 16], [5, 34], [7.6, 40], [5, 46], [5, 62], [9, T0 - 7], [16, T0 - 4], [.01, T0 - 4]]), rlWoodDark, 0, 0, 0);
  /* the stand: a turned walnut foot, a brass collar and a cradle that follows the shell's belly */
  const low = NAU.R * Math.exp(NAU.b * (-Math.PI / 2 - NAU.end)); NAU.y = T0 + 11.4 + low;
  add(lathe([[.01, 0], [21, 0], [21.6, .8], [21.2, 2], [18.6, 2.9], [18, 4], [12, 5.2], [7, 5.8], [.01, 5.8]]), rlWood, 0, T0, 0).rotation.y = Math.PI; /* (the picture of the wood joins at the back) */
  add(lathe([[.01, 0], [6.6, 0], [6.8, .6], [4.2, 1.4], [2.5, 3], [2.2, 4.4], [3.6, 5.6], [.01, 5.7]], 48), rlGold, 0, T0 + 5.7, 0);
  /* a small engraved plate on the foot */
  const plate = (() => { const c = mkCanvas(512, 96), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 512, 96); gr.addColorStop(0, '#caa04a'); gr.addColorStop(.5, '#efd38c'); gr.addColorStop(1, '#b98d3b'); x.fillStyle = gr; x.fillRect(0, 0, 512, 96); x.strokeStyle = 'rgba(70,42,12,.7)'; x.lineWidth = 3; x.strokeRect(8, 8, 496, 80); x.fillStyle = '#3b230b'; x.font = `800 52px ${F.saira}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('M Y V L I B R A R Y', 256, 51); return tex(c); })();
  const pl = add(new THREE.CylinderGeometry(21.75, 21.75, 1.75, 40, 1, true, -.29, .58), M(THREE.MeshStandardMaterial, { map: plate, metalness: .55, roughness: .4 }, 1.1), 0, T0 + 1.05, 0); pl.castShadow = false;
  /* everything that turns with the shell */
  shBody.position.set(0, NAU.y, 0); shBody.rotation.y = -.56; g.add(shBody);
  const body = add(nauBody(), shNacre, 0, 0, 0, shBody); SHL.hits.push(body);
  const at = Math.PI * 2; /* (the lip's ring runs just outside the last edge of the tube) */
  add(new THREE.TubeGeometry(new NauCurve((t, o) => nauPoint(NAU.end + .004, t * at, 1.115, o)), 96, .62, 12, true), rlGold, 0, 0, 0, shBody);
  for (const z of [-5.2, 5.2]) add(new THREE.TubeGeometry(new NauCurve((t, o) => { const th = -Math.PI / 2 + lerp(-.82, .3, t), R = NAU.R * Math.exp(NAU.b * (th - NAU.end)), cs = Math.sqrt(Math.max(0, 1 - Math.pow(z / (R * NAU.hz), 2))), r = R * (NAU.c + NAU.rho * cs) + .5; return o.set(Math.cos(th) * r, Math.sin(th) * r, z); }), 40, .75, 10, false), rlGold, 0, 0, 0, shBody);
  const bar = add(new THREE.CylinderGeometry(.8, .8, 11.6, 14), rlGold, 0, -low - .35, 0, shBody); bar.rotation.x = Math.PI / 2;
  /* the loudspeaker: a dark cloth that lights up from behind, and a pierced brass plate in front */
  const lit = (() => { const c = mkCanvas(256, 256), x = c.getContext('2d'); x.fillStyle = rg(x, 128, 128, 4, 128, [[0, '#ffffff'], [.35, '#ffd9a0'], [.8, '#b4632a'], [1, '#3a1a0c']]); x.fillRect(0, 0, 256, 256); return tex(c); })();
  SHL.lit = new THREE.MeshBasicMaterial({ map: lit, color: '#000000', side: THREE.DoubleSide, toneMapped: false });
  const lid = new THREE.Mesh(nauLid(.1, .97), SHL.lit); shBody.add(lid);
  const holes = (() => { const c = mkCanvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#000'; for (let k = 1; k < 8; k++) { const q = k * 29, n = Math.round(k * 6.3); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI + k * .4; x.beginPath(); x.arc(256 + Math.cos(a) * q, 256 + Math.sin(a) * q, 9.5, 0, 7); x.fill(); } } x.beginPath(); x.arc(256, 256, 9.5, 0, 7); x.fill(); const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso; return t; })();
  const grille = add(nauLid(.055, 1), M(THREE.MeshStandardMaterial, { color: '#b98d3b', metalness: 1, roughness: .36, alphaMap: holes, alphaTest: .5, side: THREE.DoubleSide }, 1.3), 0, 0, 0, shBody); grille.castShadow = false; SHL.hits.push(grille);
  /* a little of its light falls outside */
  const halo = (() => { const c = mkCanvas(128, 128), x = c.getContext('2d'); x.fillStyle = rg(x, 64, 64, 0, 64, [[0, 'rgba(255,196,120,.75)'], [.4, 'rgba(255,160,80,.25)'], [1, 'rgba(255,150,70,0)']]); x.fillRect(0, 0, 128, 128); return tex(c); })();
  SHL.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); SHL.halo.scale.set(46, 46, 1); shBody.add(SHL.halo);
  nauPoint(NAU.end + .16, Math.PI / 2, 0, SHL.halo.position);
  /* the hub in the middle of the winding, where the cord comes out */
  const hub = add(lathe([[.01, -2], [3.6, -2], [3.6, 4.4], [4.5, 4.8], [4.5, 5.6], [3.2, 6.2], [2, 8.4], [1.5, 11.6], [2.2, 12.6], [2.2, 15.2], [1.3, 16.2], [.01, 16.2]], 48), rlGold, 0, 0, 0, shBody); hub.rotation.x = Math.PI / 2; SHL.hits.push(hub);
}

/* ---------- the cord and its knob ---------- */
const shCord = new THREE.Group(); SHL.group.add(shCord);
{
  shBody.updateMatrix(); shCord.position.set(0, 0, 16.4).applyMatrix4(shBody.matrix);
  const c = mkCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = '#1f7f86'; x.fillRect(0, 0, 64, 64); x.lineWidth = 9; [['#2fa6aa', 0], ['#125056', 16]].forEach(([col, o]) => { x.strokeStyle = col; for (let i = -2; i < 4; i++) { x.beginPath(); x.moveTo(-8, i * 32 + o); x.lineTo(72, i * 32 + 32 + o); x.stroke(); } });
  SHL.rope = tex(c, [2, 6]);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1, 12, 1, true).translate(0, -.5, 0), M(THREE.MeshStandardMaterial, { map: SHL.rope, roughness: .85 }, .4)); rope.castShadow = true; shCord.add(rope); SHL.ropeMesh = rope;
  const knob = SHL.knob = new THREE.Group(); shCord.add(knob);
  /* (from the bottom up, so the outside is the side that shows) */
  const pt = (L, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(L.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 32), mat); m.castShadow = true; knob.add(m); };
  pt([[.01, .5], [1.1, .4], [1.5, -.5], [1.3, -1.1], [.01, -1.1]], rlGold);
  pt(new THREE.SplineCurve([[.01, -1], [1.2, -1.1], [2.5, -2.4], [3, -4.1], [2.6, -5.9], [1.4, -7.2], [.7, -7.6], [.01, -7.7]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(36).map(q => [Math.max(.01, q.x), q.y]), rlWood);
  /* it is small: what can be clicked round it is not */
  const grab = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 24, 10).translate(0, 1.5, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); knob.add(grab); SHL.grab = grab; SHL.hits.unshift(grab);
}
/* from hanging to pulled: down and towards you */
const _shA = new V3(), _shB = new V3(-8, -22, 19), _shD = new V3(), _shDown = new V3(0, -1, 0);
function shSetCord() {
  const u = SHL.pull; _shA.set(Math.sin(SHL.swing) * 15, -Math.cos(SHL.swing) * 15, .4); _shD.copy(_shA).lerp(_shB, u);
  const L = _shD.length(); SHL.ropeMesh.scale.y = L; SHL.rope.repeat.y = L / 3.2; SHL.rope.offset.y = -L / 3.2;
  shCord.quaternion.identity(); SHL.ropeMesh.quaternion.setFromUnitVectors(_shDown, _shB.copy(_shD).normalize()); _shB.set(-8, -22, 19);
  SHL.knob.position.copy(_shD); SHL.knob.quaternion.copy(SHL.ropeMesh.quaternion);
}
shSetCord();

/* ---------- its lamp and the sign on the wall: a spiral of light ---------- */
{
  const g = SHL.group, LY = RL.top + 104;
  const shade = new THREE.Mesh(new THREE.LatheGeometry([[2.4, 8], [4.6, 6.4], [12, 1.6], [18, -3.2], [18.5, -3.7]].map(([r, y]) => new THREE.Vector2(r, y)), 48), M(THREE.MeshStandardMaterial, { color: '#164250', roughness: .35, metalness: .3, side: THREE.DoubleSide }, .8)); shade.position.y = LY; g.add(shade);
  const sr = new THREE.Mesh(new THREE.TorusGeometry(18.3, .4, 8, 64), rlGold); sr.rotation.x = Math.PI / 2; sr.position.y = LY - 3.6; g.add(sr);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 160, 8), rlGold); rod.position.y = LY + 88; g.add(rod);
  SHL.bulb = new THREE.Mesh(new THREE.SphereGeometry(2.8, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffe2b0', toneMapped: false })); SHL.bulb.position.y = LY - 1.2; g.add(SHL.bulb);
  const c = mkCanvas(768, 384), x = c.getContext('2d'), spiral = () => {
    x.beginPath(); for (let i = 0; i <= 220; i++) { const a = i / 220 * 5 * Math.PI, q = 10 * Math.exp(a * .165); x[i ? 'lineTo' : 'moveTo'](300 + Math.cos(a) * q, 195 + Math.sin(a) * q); } x.stroke();
    [[60, .55], [98, .62], [136, .68]].forEach(([q, w]) => { x.beginPath(); x.arc(452, 195, q, -w, w); x.stroke(); });
  };
  x.lineCap = 'round'; x.shadowColor = '#12d6d0'; x.shadowBlur = 38; x.strokeStyle = '#4fe6df'; x.lineWidth = 12; spiral(); x.shadowBlur = 12; x.strokeStyle = '#e6fffd'; x.lineWidth = 4; spiral();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(64, 32), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, toneMapped: false, depthWrite: false, fog: false })); sign.position.set(0, RL.top + 67, WALL_Z - RL.z + .8); g.add(sign);
  const h = mkCanvas(256, 128), hx = h.getContext('2d'); hx.scale(2, 1); hx.fillStyle = rg(hx, 64, 64, 0, 64, [[0, 'rgba(40,220,215,.32)'], [1, 'rgba(40,220,215,0)']]); hx.fillRect(0, 0, 256, 128);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(210, 104), new THREE.MeshBasicMaterial({ map: tex(h), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); glow.position.set(0, RL.top + 67, WALL_Z - RL.z + .5); g.add(glow);
}

/* ---------- the voice ----------
   Inside Playnite the extension speaks with the voices installed in Windows (Loquendo's too, if there are any) and hands
   over the sound, so it obeys the shelf's volume and the light in the mouth can follow it (Voice.cs). Without that, the
   browser's own voices are used. If the player has Applio, its voices can be chosen too (Applio.cs). */
const VOICE = { host: null, wait: new Map(), n: 0, src: null, an: null, buf: null, utter: null, level: 0, applio: null, busy: 0, warm: false, bad: false };
const webVoices = () => { try { return window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch (e) { return []; } };
/* { id, name, lang, loq: Loquendo's, def: the one chosen in Windows, web: only the page can use it, applio: made by Applio }
   Playnite is a 32-bit program and does not see every voice there is: the ones only the page finds go after its own */
function voiceList() {
  const all = VOICE.host || [], host = all.filter(v => !v.applio), had = new Set(host.map(voiceName));
  return host.concat(webVoices().filter(v => v.localService !== false).map(v => ({ id: v.name, name: v.name, lang: v.lang, loq: /loquendo/i.test(v.name), def: !host.length && v.default, web: true })).filter(v => !had.has(voiceName(v))), all.filter(v => v.applio));
}
/* the one to speak with: yours; if not, one of Loquendo's; if not, the one Windows uses. Applio's only if chosen, and never when "plain" */
function voicePick(plain) { const all = voiceList(), mine = all.find(v => v.id === prefs.shVoice); if (mine && !(plain && mine.applio)) return mine; const L = all.filter(v => !v.applio), lang = v => (v.lang || '').slice(0, 2).toLowerCase() === LANG; return L.find(v => v.loq && lang(v)) || L.find(v => v.loq) || L.find(v => v.def) || L.find(lang) || L[0] || null; }
function voiceName(v) { if (v.applio) return v.name; const l = (v.lang || '').slice(0, 2).toLowerCase(); let tongue = ''; try { tongue = new Intl.DisplayNames([LANG], { type: 'language' }).of(l); } catch (e) { tongue = l; } return v.name.replace(/^Microsoft\s+/, '').replace(/\s+Desktop$/, '').replace(/\s+-\s+.*$/, '') + (tongue ? ' · ' + tongue : ''); }
function setVoices(m) {
  VOICE.host = (m.list || []).map(v => ({ id: v.id || v.name, name: v.name, lang: v.lang, loq: !!v.loq, def: !!v.def, applio: !!v.id }));
  if (VOICE.applio === false && m.applio) toast(T(VOICE.host.some(v => v.applio) ? 'Applio encontrado: sus voces ya están en la lista' : 'Applio encontrado, pero todavía no tiene ninguna voz'));
  VOICE.applio = !!m.applio; if (mode === 'roulette' && rlKind() === 'shell') rlRenderPanel();
}
function voiceAnswer(m) { const f = VOICE.wait.get(m.id); if (f) { VOICE.wait.delete(m.id); f(m.wav || null, !!m.failed); } }
/* how a title is said: without marks, and with II, IV or XIII as numbers */
const ROMAN = { II: 2, III: 3, IV: 4, VI: 6, VII: 7, VIII: 8, IX: 9, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16 };
function sayable(t) { return String(t).replace(/[™®©]/g, '').replace(/[_|~*]+/g, ' ').replace(/(^|[\s:(-])(X?(?:VI{0,3}|IV|IX|I{2,3})|XI)(?=$|[\s:),.-])/g, (all, a, n) => a + (ROMAN[n] || n)).replace(/\s+/g, ' ').trim(); }
/* the sound of a WAV as it arrives, ready to play */
async function voiceBuf(wav, raw) {
  if (!wav || !sfx.ok()) return null;
  try { const bin = atob(wav), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const buf = await sfx.ctx.decodeAudioData(u.buffer); return buf.duration > .05 ? { buf, raw } : null; } catch (e) { console.warn('voice', e); return null; }
}
/* one of Applio's, which takes its time (a minute the very first time); answers with the WAV, or null */
const voiceTone = v => v && v.applio ? clamp(Math.round((prefs.shTone || {})[v.id] || 0), -12, 12) : 0;
function applioSay(text, v) {
  VOICE.busy++; shNote(); const id = 'v' + (++VOICE.n);
  return new Promise(res => {
    const late = setTimeout(() => voiceAnswer({ id }), 170000);
    VOICE.wait.set(id, (wav, failed) => { clearTimeout(late); VOICE.busy--; if (wav) VOICE.warm = true; VOICE.bad = failed; shNote(); res(wav); });
    LIB.send('speak', { id, name: v.id, data: text, tone: voiceTone(v) });
  });
}
/* gets a sentence ready; answers with something to play, or null when nobody can say it */
async function voiceMake(text) {
  if (!sfx.on || !text) return null;
  const v = voicePick(true);
  if (v && !v.web) {
    const id = 'v' + (++VOICE.n), wav = await new Promise(res => { VOICE.wait.set(id, res); setTimeout(() => voiceAnswer({ id }), 6000); LIB.send('speak', { id, name: v.id, data: text }); });
    const s = await voiceBuf(wav, v.loq); if (s) return s;
  }
  const L = webVoices(); if (!L.length) return null;
  const w = L.find(q => v && q.name === v.id) || L.find(q => q.lang.slice(0, 2).toLowerCase() === LANG) || L[0], ut = new SpeechSynthesisUtterance(text); ut.voice = w; ut.lang = w.lang; ut.rate = v && v.loq ? 1 : .92; ut.volume = clamp(prefs.vol / 100, 0, 1); return { ut };
}
/* says it; done when it has finished (or been stopped) */
function voicePlay(v) {
  voiceStop(); VOICE.raw = !!v.raw;
  return new Promise(res => {
    let over = false; const end = () => { if (over) return; over = true; clearTimeout(limit); VOICE.level = 0; VOICE.end = null; res(); };
    const limit = setTimeout(end, v.buf ? v.buf.duration * 1000 + 1500 : 15000); VOICE.end = end;
    if (v.buf) {
      /* as it would come out of a small loudspeaker in a shell; one of Loquendo's or Applio's, untouched: only the volume */
      const c = sfx.ctx, s = c.createBufferSource(), hp = c.createBiquadFilter(), pk = c.createBiquadFilter(), g = c.createGain(), wet = c.createGain(), an = c.createAnalyser();
      s.buffer = v.buf; hp.type = 'highpass'; hp.frequency.value = 190; pk.type = 'peaking'; pk.frequency.value = 1500; pk.Q.value = .8; pk.gain.value = 4; g.gain.value = 1.15; wet.gain.value = .16; an.fftSize = 512;
      if (v.raw) { g.gain.value = 1; s.connect(g); g.connect(sfx.out); } else { s.connect(hp); hp.connect(pk); pk.connect(g); g.connect(sfx.master); g.connect(wet); wet.connect(sfx.rev); }
      g.connect(an);
      VOICE.src = s; VOICE.an = an; VOICE.buf = new Float32Array(an.fftSize); s.onended = end; s.start();
    } else { VOICE.utter = v.ut; v.ut.onend = v.ut.onerror = end; try { speechSynthesis.speak(v.ut); } catch (e) { end(); } }
  });
}
function voiceStop() {
  if (VOICE.src) { VOICE.src.onended = null; try { VOICE.src.stop(); } catch (e) { } VOICE.src = VOICE.an = null; }
  if (VOICE.utter) { VOICE.utter = null; try { speechSynthesis.cancel(); } catch (e) { } }
  if (VOICE.end) VOICE.end();
}
/* how loud it is right now, 0 to 1 */
function voiceLevel(now) {
  if (VOICE.an && VOICE.end) { VOICE.an.getFloatTimeDomainData(VOICE.buf); let s = 0; for (const x of VOICE.buf) s += x * x; return clamp(Math.sqrt(s / VOICE.buf.length) * 6, 0, 1); }
  return VOICE.utter && VOICE.end ? .45 + .3 * Math.sin(now * .021) + .25 * Math.sin(now * .0437 + 1) : 0;
}

/* ---------- asking ---------- */
const shSea = {
  src: null,
  start() {
    if (!sfx.ok() || this.src) return; const c = sfx.ctx, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let v = 0;
    for (let i = 0; i < n; i++) { v = v * .94 + (Math.random() * 2 - 1) * .06; d[i] = v; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .6; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(sfx.master); s.start();
    f.frequency.linearRampToValueAtTime(1100, c.currentTime + 1.4); g.gain.setTargetAtTime(.9, c.currentTime, .4); this.src = s; this.gain = g;
  },
  stop() { if (!this.src) return; const s = this.src; this.src = null; this.gain.gain.setTargetAtTime(0, sfx.ctx.currentTime, .18); setTimeout(() => { try { s.stop(); } catch (e) { } }, 900); }
};
/* moves the cord from where it is to u; false if something else took over meanwhile */
async function shMove(u, sec, ease, turn) { const a = SHL.pull; await tween(sec, k => { if (SHL.turn === turn) SHL.pull = lerp(a, u, k); }, ease); return SHL.turn === turn; }
/* one of Applio's voices takes a few seconds, so the next game is picked beforehand and its title gets ready before you pull.
   If what there is to pick from changes and it is no longer there, another one is picked */
const shKey = v => v.id + '|' + voiceTone(v);
function shReady(ms = 500) {
  clearTimeout(SHL.readyT);
  SHL.readyT = setTimeout(() => {
    const v = voicePick(); if (mode !== 'roulette' || rlKind() !== 'shell' || RL.spinning || !sfx.on || !v || !v.applio) return;
    const pool = rlPool(), n = SHL.next; if (n && n.key === shKey(v) && pool.some(g => g.id === n.g.id)) return;
    const L = pool.length > 1 && RL.result ? pool.filter(g => g.id !== RL.result.id) : pool; if (!L.length) { SHL.next = null; return; }
    const g = L[Math.floor(Math.random() * L.length)]; const next = SHL.next = { g, key: shKey(v) };
    /* nothing came (a game has started, Applio failed): another one next time */
    next.wav = applioSay(sayable(g.t), v).then(w => { if (!w && SHL.next === next) SHL.next = null; return w; });
  }, ms);
}
/* the title in Applio's voice; if it is not ready in time, one of Windows says it */
async function shSay(text, v, wav) {
  if (!sfx.on) return null;
  const got = await Promise.race([wav || applioSay(text, v), waitReal(20).then(() => 'late')]), s = got === 'late' ? null : await voiceBuf(got, true); if (s) return s;
  if (got === 'late') toast(T('Applio aún está preparando la voz. Este título lo dice una de Windows.'), 4500);
  return voiceMake(text);
}
async function shAsk() {
  if (mode !== 'roulette' || RL.spinning) return;
  const turn = ++SHL.turn, pool = rlPool(), on = () => SHL.turn === turn && mode === 'roulette'; SHL.hand = false; sfx.init();
  if (!pool.length) { toast(T('No hay ningún juego entre los que elegir')); shMove(0, .5, easeIO, turn); return; }
  const who = voicePick(), ap = who && who.applio, n = ap && SHL.next && SHL.next.key === shKey(who) && pool.some(q => q.id === SHL.next.g.id) ? SHL.next : null; SHL.next = null;
  const g = n ? pool.find(q => q.id === n.g.id) : pool[Math.floor(Math.random() * pool.length)];
  rlClearResult(); RL.spinning = true; RL.won = g; rlRenderPanel(); renderPrompts();
  if (LIB.prefetch && g.real) LIB.prefetch(g);
  /* the voice gets ready while the cord goes out and back */
  const voice = (ap ? shSay(sayable(g.t), who, n && n.wav) : voiceMake(sayable(g.t))).catch(() => null);
  if (SHL.pull < .97) { rlAudio.hit(.16, 190, .12); if (!await shMove(1, .5 * (1 - SHL.pull * .6), easeOut, turn)) return; await waitReal(.12); if (!on()) return; }
  rlAudio.clack(.22); SHL.think = true; shSea.start();
  const back = shMove(0, 1.35, easeIO, turn).then(ok => { if (ok) { SHL.swingV = 2.4; rlAudio.hit(.12, 320, .07); } });
  const [v] = await Promise.all([voice, back, waitReal(1.5)]); if (!on()) return;
  SHL.think = false; shSea.stop();
  if (v) await voicePlay(v); else if (sfx.on && !SHL.told) { SHL.told = true; toast(T('No hay ninguna voz instalada en Windows')); }
  if (!on()) return;
  RL.spinning = false; RL.result = g; rlAudio.ding(.4); rlRenderPanel(); rlRenderResult(); renderPrompts();
}
function shStop() { clearTimeout(SHL.tryT); SHL.turn++; SHL.hand = SHL.think = false; SHL.pull = 0; shSea.stop(); voiceStop(); }
/* by hand: the knob follows the mouse; let go far enough and it asks, otherwise it slips back */
function shGrab() { if (mode !== 'roulette' || rlKind() !== 'shell' || RL.spinning) return false; const h = hit([SHL.grab]); if (!h) return false; SHL.turn++; SHL.hand = true; SHL.y0 = pointer.cy - SHL.pull * innerHeight * .2; return true; }
function shDrag() { if (!SHL.hand) return; SHL.pull = clamp((pointer.cy - SHL.y0) / (innerHeight * .2), 0, 1); }
function shLetGo(moved) { if (!SHL.hand) return; SHL.hand = false; if (moved > 10 && SHL.pull > .55) shAsk(); else { const turn = ++SHL.turn; shMove(0, .35, easeIO, turn).then(ok => { if (ok && moved > 10) SHL.swingV = 1.6; }); } }
async function shTry() {
  clearTimeout(SHL.tryT); if (RL.spinning) return; sfx.init(); const v = voicePick(), t = v && /^es/i.test(v.lang || '') ? 'Tira del cordón y te digo un juego.' : 'Pull the cord and I will name a game.', turn = ++SHL.turn, s = await (v && v.applio && sfx.on ? applioSay(t, v).then(w => voiceBuf(w, true)) : voiceMake(t));
  if (SHL.turn !== turn || mode !== 'roulette' || RL.spinning) return; if (s) voicePlay(s); else toast(T(!sfx.on ? 'El sonido está quitado en los ajustes' : v && v.applio ? 'Applio no ha podido preparar la voz' : 'No hay ninguna voz instalada en Windows'));
}
/* higher or lower, for one of Applio's; when you stop pressing, it lets you hear it */
function shTone(d) {
  const v = voicePick(); if (!v || !v.applio || RL.spinning) return; const n = clamp(voiceTone(v) + d, -12, 12); prefs.shTone = Object.assign({}, prefs.shTone, { [v.id]: n }); savePrefs();
  const el = $('#shToneN'); if (el) el.textContent = shToneText(n); clearTimeout(SHL.tryT); SHL.tryT = setTimeout(shTry, 800); shReady(1500);
}
const shToneText = n => n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';

function updateShell(dt, now) {
  const here = mode === 'roulette' && rlKind() === 'shell';
  /* the one lamp that gives light goes to whichever table you are at */
  SHL.lampX += ((rlKind() === 'shell' ? SHL.x : 0) - SHL.lampX) * (1 - Math.exp(-4 * dt)); RL.spot.position.x = RL.spot.target.position.x = SHL.lampX;
  SHL.bulb.material.color.setScalar(.25 + .75 * RL.lamp).multiply(_rlBulb);
  /* the ratchet clicks as the cord winds in or out */
  const step = Math.floor(SHL.pull * 17); if (step !== SHL.tick) { if (here) rlAudio.tick(step > SHL.tick ? .13 : .22); SHL.tick = step; }
  /* the knob swings a little when it is let go, and is never quite still */
  SHL.swingV += (-26 * SHL.swing - 1.5 * SHL.swingV) * Math.min(dt, .05); SHL.swing += SHL.swingV * Math.min(dt, .05) * .4; if (Math.abs(SHL.swing) > .5) SHL.swing = Math.sign(SHL.swing) * .5;
  shSetCord();
  /* the light in its mouth: breathing while it thinks, following the voice while it speaks */
  const want = VOICE.end ? .25 + .75 * voiceLevel(now) : SHL.think ? .28 + .16 * Math.sin(now * .007) : here ? .1 : 0;
  SHL.glow += (want - SHL.glow) * (1 - Math.exp(-(want > SHL.glow ? 30 : 11) * dt));
  SHL.lit.color.setScalar(SHL.glow * 1.25); SHL.halo.material.opacity = SHL.glow * .6;
  /* and it trembles very slightly with its own voice */
  shBody.rotation.z = RM ? 0 : VOICE.end ? Math.sin(now * .05) * .004 * SHL.glow : 0;
}

/* ---------- from one table to the other ---------- */
function rlSetKind(k) {
  if (RL.spinning || (k !== 'wheel' && k !== 'shell') || k === rlKind()) return;
  prefs.rlKind = k; savePrefs(); shStop(); rlClearResult(); sfx.whoosh(); if (k === 'shell') voiceAsk(); else if (!RL.filled || RL.poolKey !== rlPoolKeyOf(rlPool())) rlFill();
  setView('roulette'); rlRenderPanel(); renderPrompts();
}
/* which voices there are, asked once */
function voiceAsk() { if (!VOICE.asked) { VOICE.asked = true; LIB.send('voices'); try { if (window.speechSynthesis) speechSynthesis.addEventListener('voiceschanged', () => { if (mode === 'roulette' && rlKind() === 'shell' && !(VOICE.host && VOICE.host.length)) rlRenderPanel(); }); } catch (e) { } } }
/* the part of the panel that is only the shell's: which voice speaks */
function shPanel(off) {
  const L = voiceList(), v = voicePick(), own = L.some(q => q.id === prefs.shVoice), opt = q => `<option value="${esc(q.id)}"${own && q.id === v.id ? ' selected' : ''}>${esc(voiceName(q))}</option>`, ap = L.filter(q => q.applio);
  if (!L.length) return `<p class="rl-count">${T('No hay ninguna voz instalada en Windows')}</p>`;
  shReady();
  const auto = own ? null : v;
  return `<div class="rl-voice"><label for="shVoice">${T('Voz')}</label><select id="shVoice"${off}><option value="">${T('Automática')}${auto ? ' (' + esc(voiceName(auto).split(' · ')[0]) + ')' : ''}</option>${L.filter(q => !q.applio).map(opt).join('')}${ap.length ? `<optgroup label="Applio">${ap.map(opt).join('')}</optgroup>` : VOICE.applio === false ? `<option value="__applio">${T('Usar voces de Applio…')}</option>` : ''}</select><button type="button" data-rl="try"${off}>${T('Probar')}</button></div>
    ${v.applio ? `<div class="rl-tone"><span>${T('Tono')}</span><button type="button" data-rl="down" aria-label="${T('Más grave')}" title="${T('Más grave')}"${off}>−</button><b id="shToneN">${shToneText(voiceTone(v))}</b><button type="button" data-rl="up" aria-label="${T('Más agudo')}" title="${T('Más agudo')}"${off}>+</button></div>` : ''}
    <p class="rl-count" id="shNote">${shNoteText(v)}</p>`;
}
/* the line under the voice; with one of Applio's, how it is going */
function shNoteText(v) {
  if (!sfx.on) return T('Con el sonido quitado, el juego solo sale escrito.');
  if (!v || !v.applio) return T('Son las voces instaladas en Windows. Si tienes las de Loquendo, salen aquí.');
  if (VOICE.busy) return T(VOICE.warm ? 'Applio está preparando el siguiente título…' : 'Applio está preparando la voz. La primera vez puede tardar un minuto.');
  return T(VOICE.bad ? 'Applio no ha podido preparar la voz. Mientras tanto habla una de Windows.' : 'Esta voz la pone tu Applio, sin salir de este ordenador.');
}
function shNote() { const el = $('#shNote'); if (el) el.textContent = shNoteText(voicePick()); }
