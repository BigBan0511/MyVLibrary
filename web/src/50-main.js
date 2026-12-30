
/* =====================================================================
   INPUT: pointer (pick, tear the seal, rub off dust), keyboard, gamepad
   ===================================================================== */
function setPointer(e) {
  pointer.cx = e.clientX; pointer.cy = e.clientY; pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = -(e.clientY / innerHeight) * 2 + 1;
}
let drag = null;
const _plane = new THREE.Plane(), _hp = new V3(), _hit = new V3(), _nrm = new V3();
function onDrag(px, py) {
  if (drag.kind === 'cord') { drag.moved += Math.hypot(pointer.cx - px, pointer.cy - py); shDrag(); return; }
  const dist = Math.hypot(pointer.cx - px, pointer.cy - py), c = active; drag.moved += dist;
  if (!c) { drag = null; return; }
  if (drag.kind === 'tear') {
    if (!c.wrap) { drag = null; return; }
    c.inner.localToWorld(c.tearPoint(c.tear, _hp));
    camera.getWorldDirection(_nrm).negate(); _plane.setFromNormalAndCoplanarPoint(_nrm, _hp);
    ndc.set(pointer.x, pointer.y); ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(_plane, _hit)) c.hand.copy(c.inner.worldToLocal(_hit));
    const pxPerCm = innerHeight / viewH(camera.position.distanceTo(c.root.position));
    c.tear = Math.min(c.L, c.tear + dist / pxPerCm * .85);
    drag.acc += dist / pxPerCm; if (drag.acc > 1.1) { sfx.crinkle(.8); drag.acc = 0; }
    c.updateStrip(); const th = $('#tearHint'); if (th) th.textContent = tearHintText(c);
    if (c.tear >= c.L - .01) { drag = null; c.dragging = false; canvasEl.style.cursor = 'default'; guarded(async () => { setMode('busy'); await finishWrap(c); setMode('inspect'); }); }
  } else if (drag.kind === 'turn') {
    /* turning the case by hand; it springs back when you let go */
    const gb = c.grab; gb.y = clamp(gb.y + (pointer.cx - px) * .008, -.9, .9); gb.x = clamp(gb.x + (pointer.cy - py) * .006, -.45, .45); gb.vx = gb.vy = 0;
  } else if (drag.kind === 'wipe') {
    if (drag.moved < 8) return;
    const h = hit([c.shell, c.lid, c.spine]);
    if (h) {
      const v = Math.max(0, c.g.dust - dist * .0011); c.setDust(v);
      if (Math.random() < .7) emit(h.point, 2, .8, .8);
      drag.acc += dist; if (drag.acc > 60) { sfx.brush(); drag.acc = 0; }
      if (v <= .01 && !drag.done) { drag.done = true; toast(T('Limpio como el primer día')); }
      renderInfo();
    }
  }
}
function endDrag() {
  if (!drag) return;
  if (drag.kind === 'cord') { const n = drag.moved; drag = null; canvasEl.style.cursor = 'default'; shLetGo(n); return; }
  if (active && drag.kind === 'tear' && active.wrap) { active.dragging = false; active.g.tear = active.tear; saveGame(active.g); }
  if (active && drag.kind === 'wipe') saveGame(active.g);
  if (active) active.grab.held = false;
  drag = null; canvasEl.style.cursor = 'default';
}
canvasEl.addEventListener('pointermove', e => {
  pointer.type = e.pointerType || 'mouse'; pointer.out = false; pointer.live = true; const px = pointer.cx, py = pointer.cy; setPointer(e);
  if (drag) { onDrag(px, py); return; }
  if (pointer.type !== 'mouse' || busy) return;
  if (mode === 'shelf') {
    const moved = Math.hypot(pointer.cx - px, pointer.cy - py);
    const wasKb = kbNav;
    if (kbNav && moved > 3) { kbNav = false; if (cam.view === 'browse') setView('shelf'); }
    if (kbNav) return;
    /* the lens follows the mouse first, so the hit matches what is drawn under it (taking over from the pad, it glides there instead) */
    if (lensZoomNow() > 1.001 && !wasKb) { lensAim(); lensApply(); }
    const h = hit(); setHovered(h ? h.case : null); canvasEl.style.cursor = h ? 'pointer' : 'default';
  }
  else if (mode === 'inspect') { const h = hit(); canvasEl.style.cursor = h && h.case === active ? (h.part === 'tab' ? 'grab' : active.g.dust > .02 ? 'crosshair' : 'pointer') : 'default'; }
  else if (mode === 'hifi') canvasEl.style.cursor = hifiHit() ? 'pointer' : 'default';
  else if (mode === 'roulette') { const h = RL.spinning ? null : hit(rlHits()); canvasEl.style.cursor = h ? (h.obj === SHL.grab ? 'grab' : 'pointer') : 'default'; }
  else if (mode === 'open') { const h = hit(); hoverPart = h && h.case === active ? h.part : null; if (active.multi) setEpFocus(active, hoverPart === 'ep' ? slotOf(active, h.obj) : null, true); canvasEl.style.cursor = hoverPart === 'disc' || hoverPart === 'manual' || hoverPart === 'ep' ? 'pointer' : 'default'; }
});
canvasEl.addEventListener('pointerleave', () => { pointer.out = true; if (mode === 'shelf' && !kbNav) setHovered(null); });
canvasEl.addEventListener('pointerdown', e => {
  sfx.init(); pointer.type = e.pointerType || 'mouse'; setPointer(e); pointer.down = { x: e.clientX, y: e.clientY };
  if (mode === 'roulette' && shGrab()) { drag = { kind: 'cord', moved: 0 }; try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { } canvasEl.style.cursor = 'grabbing'; return; }
  if ((mode === 'inspect' || mode === 'open') && active && !busy) {
    const h = hit();
    if (h && h.case === active) {
      if (mode === 'inspect' && active.wrap && h.part === 'tab') { drag = { kind: 'tear', moved: 0, acc: 0 }; active.dragging = true; active.flipT = 0; try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { } canvasEl.style.cursor = 'grabbing'; return; }
      if (mode === 'inspect' && active.g.dust > .02) { drag = { kind: 'wipe', moved: 0, acc: 0 }; try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { } return; }
      drag = { kind: 'turn', moved: 0 }; active.grab.held = true; try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { }
    }
  }
});
canvasEl.addEventListener('pointerup', e => {
  const was = drag; endDrag();
  if (!pointer.down) return; const moved = Math.hypot(e.clientX - pointer.down.x, e.clientY - pointer.down.y), sx = e.clientX - pointer.down.x, sy = e.clientY - pointer.down.y; pointer.down = null;
  if (moved > 10 || (was && was.kind === 'tear')) return;
  setPointer(e); kbNav = false; const h = hit();
  if (mode === 'shelf') { if (h) { focus = h.case; pick(h.case); } }
  else if (mode === 'inspect') { if (h && h.case === active && h.part !== 'tab') flipCase(); }
  else if (mode === 'hifi') { const b = hifiHit(); if (b) musicAct(b); }
  else if (mode === 'roulette') { if (!RL.spinning && hit(rlHits())) rlSpin(); }
  else if (mode === 'open') { if (h && h.case === active) { if (h.part === 'ep') { const sl = slotOf(active, h.obj); if (sl) chooseVideo(active, sl); } else if (h.part === 'disc') insertDisc(); else if (h.part === 'manual') openManual(); } }
});
canvasEl.addEventListener('pointercancel', () => { endDrag(); pointer.down = null; });
canvasEl.addEventListener('wheel', e => {
  if (mode !== 'shelf' || busy) return;
  /* set to zoom: towards where the mouse points (the page turns with the buttons and the arrows instead) */
  if (prefs.wheel === 'zoom') { pointer.type = 'mouse'; pointer.live = true; pointer.out = false; setPointer(e); zoomBy(Math.exp(-clamp(e.deltaY, -240, 240) * .0016)); return; }
  if (Math.abs(e.deltaY) + Math.abs(e.deltaX) < 30) return;
  clearTimeout(canvasEl.wheelT); canvasEl.wheelT = setTimeout(() => setPage(curPage + ((e.deltaY || e.deltaX) > 0 ? 1 : -1)), 60);
}, { passive: true });
function handleKey(k) {
  if (FIT.open) return fitKey(k);
  if (LBUI.open) return lbKey(k);
  if (DECO.on) return decoKey(k);
  if (mode === 'manual') { if (k === 'ArrowRight' || k === 'PageDown' || k === 'e' || k === 'c') turn(1); else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'q' || k === 'z') turn(-1); else if (k === 'Escape' || k === 'm' || k === 'M') closeManual(); else return false; return true; }
  if (busy) return false;
  if (mode === 'roulette') return rlKey(k);
  if (mode === 'hifi') {
    /* the hi-fi's buttons from the keyboard */
    const a = { ' ': 'mToggle', Enter: 'mToggle', p: 'mToggle', P: 'mToggle', ArrowRight: 'mNext', ArrowLeft: 'mPrev', ArrowUp: 'mUp', ArrowDown: 'mDown', '+': 'mUp', '-': 'mDown', x: 'mEject', X: 'mEject', Escape: 'mBack', Backspace: 'mBack' }[k];
    if (!a) return false; musicAct(a); return true;
  }
  if ((k === 'p' || k === 'P') && MPLAY.state !== 'off' && mode === 'shelf') { musicAct('mToggle'); return true; }
  if (mode === 'shelf') {
    /* G (X on the pad): the spines or the fronts */
    if (k === 'g' || k === 'G' || k === 'm' || k === 'M') { setFace(prefs.face === 'front' ? 'spine' : 'front'); return true; }
    if (k.startsWith('Arrow')) { moveFocus(k.slice(5).toLowerCase()); return true; }
    if (k === 'Enter' || k === ' ') { if (focus && hovered === focus && navOrder.includes(focus)) pick(focus); else moveFocus('right'); return true; }
    if (k === 'q' || k === 'Q') { if (isRooms()) setSystem(-1); else setGroup(curGroup - 1); return true; }
    if (k === 'e' || k === 'E') { if (isRooms()) setSystem(1); else setGroup(curGroup + 1); return true; }
    if (k === 'z' || k === 'Z') { if (isRooms()) setGroup(curGroup - 1); else setPage(curPage - 1); return true; }
    if (k === 'c' || k === 'C') { if (isRooms()) setGroup(curGroup + 1); else setPage(curPage + 1); return true; }
    if (k === 'PageUp') { setPage(curPage - 1); return true; }
    if (k === 'PageDown') { setPage(curPage + 1); return true; }
    if (k === 'f' || k === 'F') return cycleFilter();
    /* / goes to the search box */
    if (k === '/') { $('#q').focus(); $('#q').select(); return true; }
    /* + and - zoom the shelf, 0 takes it back */
    if (k === '+' || k === '=') { zoomBy(1.25); return true; }
    if (k === '-') { zoomBy(1 / 1.25); return true; }
    if (k === '0') { lens.manual = 1; return true; }
    /* R, or Back / View on the pad: the roulette */
    if (k === 'r' || k === 'R' || k === 'i' || k === 'I') { openRoulette(); return true; }
    if (k === 'h' || k === 'H') { switchRoom(ROOM_ORDER[(ROOM_ORDER.indexOf(prefs.room) + 1) % ROOM_ORDER.length]); return true; }
    if (k === 'Escape') { if (cam.view === 'browse' || (kbNav && hovered)) { kbNav = false; setHovered(null); if (cam.view === 'browse') setView('shelf'); return true; } if (PLAYNITE && PN_STATE.mode === 'fullscreen') { LIB.send('close'); return true; } return false; }
  }
  if ((mode === 'inspect' || mode === 'open') && (k === 'i' || k === 'I')) { setCard(prefs.card === 'hide' ? 'show' : 'hide'); return true; }
  /* P: straight to playing (opens the case and puts the disc in) */
  if ((mode === 'inspect' || mode === 'open') && (k === 'p' || k === 'P') && active && !active.g.video && !active.g.music) { playNow(); return true; }
  if (mode === 'inspect') {
    if (k === 'f' || k === 'F') { flipCase(); return true; }
    /* the next or the previous game on the shelf, without putting this one back first (LB and RB on the pad too) */
    if (k === 'ArrowLeft' || k === 'q' || k === 'Q') { stepHeld(-1); return true; }
    if (k === 'ArrowRight' || k === 'e' || k === 'E') { stepHeld(1); return true; }
    if ((k === 'Enter' || k === 'o' || k === 'O') && active && active.g.music && !musicOpenable(active.g)) { musicEnter(); return true; }
    if (k === 'Enter' || k === 'o' || k === 'O') { if (active && active.wrap) { if (prefs.seal === 'manual') toast(T('Tira de la lengüeta roja para quitar el precinto')); else unwrapAction(); } else openCase(); return true; }
    if (k === 'Escape' || k === 'Backspace') { putBack(); return true; }
  } else if (mode === 'open' && active && active.multi) {
    /* a season: left and right bring the previous or next episodes, up and down choose one */
    const m = active.multi;
    if (k === 'ArrowLeft' || k === 'q' || k === 'z' || k === 'PageUp') { multiGo(active, m.page - 1); return true; }
    if (k === 'ArrowRight' || k === 'e' || k === 'c' || k === 'PageDown') { multiGo(active, m.page + 1); return true; }
    if (k === 'ArrowUp' || k === 'ArrowDown') { const vis = m.slots.filter(o => !o.userData.away), i = Math.max(0, vis.indexOf(m.slots[m.focus || 0])); setEpFocus(active, vis[clamp(i + (k === 'ArrowDown' ? 1 : -1), 0, vis.length - 1)]); return true; }
    if (k === 'Enter' || k === 'd' || k === 'D') { const sl = m.slots[m.focus || 0]; if (sl && !sl.userData.away) chooseVideo(active, sl); return true; }
    if (k === '/' || k === 'b' || k === 'B') { $('#epQ').focus(); return true; }
    if (k === 'Escape' || k === 'Backspace') { closeCase(false); return true; }
  } else if (mode === 'open') {
    if (k === 'm' || k === 'M') { if (!active.g.video) openManual(); return true; }
    if (k === 'Enter' || k === 'd' || k === 'D') { insertDisc(); return true; }
    if (k === 'Escape' || k === 'Backspace') { closeCase(false); return true; }
  } else if (mode === 'playing') { if (k === 'Escape' || (!PLAYNITE && k === 'Enter')) { doAct('quit'); return true; } }
  return false;
}
window.addEventListener('keydown', e => {
  const tg = e.target, tag = tg.tagName;
  if (tag === 'TEXTAREA') { if (e.key === 'Escape') { closeManual(); e.preventDefault(); } return; }
  if (tag === 'INPUT' || tag === 'SELECT') { if (e.key === 'Escape') tg.blur(); return; }
  if (tag === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  if (e.key === 'Escape' && !$('#lib').hidden) { libClose(); return; }
  /* (the button goes out with its panel: it used to stay lit after Esc) */
  if (e.key === 'Escape' && !setPop.hidden) { setPop.hidden = true; setBtn.setAttribute('aria-expanded', 'false'); return; }
  if (e.key === 'Escape' && !$('#filterPop').hidden) { closeFilterPop(); return; }
  if (LIB.hostPad && /^(Arrow|Page)/.test(e.key) && LIB.dupe(e.key, 'key')) { e.preventDefault(); return; }
  /* with Ctrl, Alt or the Windows key held, the key is for the system or the browser (Ctrl+R, Ctrl+Shift+I…), not a shortcut of the shelf */
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  sfx.init();
  if (handleKey(e.key)) e.preventDefault();
});
/* What is plugged in may not be a controller. A steering wheel, its pedals, a gear lever or a handbrake are in the
   browser's same list, and they rest with an axis at one end or a button held down, which read as a stick pushed
   without stopping. The browser calls "standard" the pads whose buttons it knows: only those count, unless Settings
   says any controller; and never one whose name says it is something else. Every controller there is counts, not just the
   first of the list (which may well be the wheel) */
const NOT_PAD = /wheel|volante|pedal|shifter|gear ?(stick|box|lever)|hand ?brake|throttle|rudder|yoke|flight|hotas|guitar|drum|dance|fanatec|moza|simucube|simagic|heusinkveld|cammus|asetek|driving force|\bg(25|27|29|920|923)\b/i;
const PAD_KEYS = { 0: 'Enter', 1: 'Escape', 2: 'm', 3: 'f', 4: 'q', 5: 'e', 6: 'z', 7: 'c', 8: 'i', 9: 'Enter', 10: 'v', 11: 'x', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const gp = { by: new Map(), stickT: 0 };
function padList() {
  if (prefs.pad === 'off') return [];
  let pads; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return []; }
  return Array.from(pads || []).filter(p => p && p.connected !== false && (p.mapping === 'standard' || prefs.pad === 'any') && !NOT_PAD.test(p.id || ''));
}
/* the shelf is the window in front: with a game (or anything else) before it, the controller is for that */
function inFront() { return document.hasFocus() || LIB.front === true; }
function pollGamepad(dt) {
  if (LIB.hostPad) return;
  const here = inFront(), pads = padList(); gp.stickT -= dt;
  for (const k of gp.by.keys()) if (!pads.some(p => p.index + '|' + p.id === k)) gp.by.delete(k);
  for (const p of pads) {
    const key = p.index + '|' + p.id, known = p.mapping === 'standard', on = k => !!(p.buttons[k] && p.buttons[k].pressed);
    let s = gp.by.get(key);
    /* (of a device that is not a known pad, what is held down when it appears is how it rests) */
    if (!s) { gp.by.set(key, s = { down: {}, free: [], far: 0 }); if (!known) for (const k in PAD_KEYS) s.down[k] = on(k); }
    /* an axis counts once it has been seen at rest in the middle */
    const ax = [0, 1, 2, 3].map(i => { const v = p.axes[i] || 0; if (Math.abs(v) < .35) s.free[i] = true; return s.free[i] ? v : 0; });
    s.far = Math.abs(ax[0]) > .6 || Math.abs(ax[1]) > .6 ? s.far + dt : 0;
    if (!known && s.far > 3) { s.free = []; ax.fill(0); }
    if (!here) { for (const k in PAD_KEYS) s.down[k] = on(k); continue; }
    /* the pad counts as someone being there: it wakes the room behind a game and stops the showcase (that press does nothing else) */
    if (p.buttons.some(b => b && b.pressed) || ax.some(v => Math.abs(v) > .5)) { gfxWake(); if (showPoke()) { for (const k in PAD_KEYS) s.down[k] = on(k); gp.stickT = .3; return; } }
    for (const k in PAD_KEYS) { const o = on(k); if (o && !s.down[k]) { sfx.init(); handleKey(PAD_KEYS[k]); } s.down[k] = o; }
    if (gp.stickT <= 0 && (Math.abs(ax[0]) > .6 || Math.abs(ax[1]) > .6)) { gp.stickT = .16; handleKey(Math.abs(ax[0]) > Math.abs(ax[1]) ? (ax[0] > 0 ? 'ArrowRight' : 'ArrowLeft') : (ax[1] > 0 ? 'ArrowDown' : 'ArrowUp')); }
  }
}
function onResize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  syncHudHeight(); viewPose(cam.view, cam.tPos, cam.tLook);
  if (mode === 'manual') { const was = book.single; sizeBook(); if (was !== book.single) { book.i = 0; renderSpread(); } }
}
window.addEventListener('resize', onResize);
$('#closeBtn').addEventListener('click', () => LIB.send('close'));
/* the sidebar's window buttons, and the top bar as the window's title bar: drag to move it, double-click to maximise */
$('#winctl').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) LIB.send('window', { act: b.dataset.win }); });
const winGrip = e => document.documentElement.classList.contains('pn-desktop') && (e.target.classList.contains('tools') || e.target.closest('.brand'));
document.querySelector('.hud-top').addEventListener('mousedown', e => { if (e.button === 0 && winGrip(e)) LIB.send('window', { act: 'drag' }); });
document.querySelector('.hud-top').addEventListener('dblclick', e => { if (winGrip(e)) LIB.send('window', { act: 'max' }); });
/* the shelves bar: the mouse wheel scrolls it sideways */
$('#pills').addEventListener('wheel', e => { const el = e.currentTarget; if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; el.scrollBy({ left: e.deltaY, behavior: 'auto' }); e.preventDefault(); }, { passive: false });

/* =====================================================================
   LOOP
   ===================================================================== */
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  /* the room waits behind the open manual (and leaves the page free to draw a real manual's pages) */
  if (LIB.paused || document.hidden || (mode === 'manual' && !book.anim && !$('#manual').hidden)) { lastT = now; return; }
  /* a game is running in front of the shelf: the room leaves it the graphics card (43-gfx.js) */
  if (gfxResting(now)) return;
  const dt = clamp((now - lastT) / 1000, 0, .05); lastT = now;
  runTweens(now); updateCamera(dt); updateLens(dt, now); if (RL.group.visible) updateRoulette(dt, now);
  /* while zoomed the view still drifts a little with the mouse parallax: keep the hover on what is under the mouse */
  if (lensZoomNow() > 1.001 && mode === 'shelf' && !busy && !DECO.on && !kbNav && !drag && !pointer.out && pointer.live && pointer.type === 'mouse' && now - lens.hitT > 120) { lens.hitT = now; const h = hit(); setHovered(h ? h.case : null); canvasEl.style.cursor = h ? 'pointer' : 'default'; } updateRoom(dt, now); pollGamepad(dt); updateStudio(dt, now);
  const inspecting = (mode === 'inspect' || mode === 'open') && !drag;
  tilt.tx = inspecting && pointer.type === 'mouse' && !RM ? -pointer.y * .1 : 0; tilt.ty = inspecting && pointer.type === 'mouse' && !RM ? pointer.x * .16 : 0;
  tilt.x += (tilt.tx - tilt.x) * (1 - Math.exp(-5 * dt)); tilt.y += (tilt.ty - tilt.y) * (1 - Math.exp(-5 * dt));
  const pulse = .55 + .3 * Math.sin(now * .005);
  for (const c of cases) { if (c.disposed) continue; c.glowT = mode === 'shelf' && c === hovered ? (kbNav ? 1 : .7) : c.match ? pulse : 0; c.update(dt); }
  if (heldTape && !heldTape.disposed) heldTape.update(dt);
  for (const c of looseCases) if (!c.disposed) c.update(dt);
  musicTick(dt, now); decoTick(now);
  if (active && active.disc) {
    const on = mode === 'open';
    active.discLabelMat.emissive.setScalar(on && hoverPart === 'disc' ? .16 : 0);
    active.manMat.emissive.setScalar(on && hoverPart === 'manual' ? .14 : 0);
    if (on && active.dim.media === 'disc') active.disc.rotation.z += dt * (hoverPart === 'disc' ? 1.2 : 0);
  }
  updateParticles(dt); updateMotes(dt, now); updateContacts();
  drawTV(now); updateTvLight(now); drawBoard(); updateBackTrailer(now);
  if (mode === 'playing') { const m = Math.max(0, Math.floor((now - playStart) / 1000)); $('#playTime').textContent = PLAYNITE ? `${String(Math.floor(m / 3600)).padStart(2, '0')}:${String(Math.floor(m / 60) % 60).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  drawStudio(); gfxTick(now); showTick(now);
  if (!tipEl.hidden) placeTip();
}

/* =====================================================================
   BOOT
   ===================================================================== */
async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const faces = ['800 40px "Saira Extra Condensed"', '600 40px "Saira Extra Condensed"', '400 20px Figtree', '600 20px Figtree', '700 20px Figtree', '800 20px Figtree', '40px Bungee', 'italic 700 40px Fraunces', '700 40px Fraunces', '500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"', '20px "Press Start 2P"', '40px "Permanent Marker"'];
  try { await Promise.race([Promise.all(faces.map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 3000))]); } catch (e) { }
}
/* a tip while the shelf is set up: one of the things that are easy to miss */
const LOAD_TIPS = [['Pulsa {0} para ver las cajas de frente, con la portada a la vista.', 'G'], ['Con un juego en la mano, {0} lo pone a jugar sin más pasos.', 'P'], ['Pulsa {0} para buscar un juego.', '/'], ['La {0} abre la ruleta, para cuando no sabes a qué jugar.', 'R'], ['Con un juego en la mano, {0} y {1} pasan al anterior y al siguiente sin dejarlo en la balda.', '←', '→'], ['Con la {0} cambias el filtro: todos, instalados o favoritos.', 'F']];
function loadTip() {
  const el = $('#loadTip'); if (!el) return; const t = LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)];
  el.innerHTML = `<b>${T('CONSEJO')}</b>` + esc(T(t[0], '\u0001', '\u0002')).replace('\u0001', `<kbd>${esc(t[1])}</kbd>`).replace('\u0002', `<kbd>${esc(t[2] || '')}</kbd>`);
  if (RM) document.querySelectorAll('#load animateTransform').forEach(a => a.remove());
}
async function boot() {
  loadTip();
  await loadFonts();
  if (PLAYNITE) {
    $('#loadMsg').textContent = T('Leyendo tu biblioteca de Playnite…');
    const ok = await Promise.race([LIB.boot().then(() => true), new Promise(r => setTimeout(() => r(false), 20000))]);
    if (!ok) { $('#loadMsg').textContent = T('Playnite no ha contestado. Cierra la estantería y vuelve a abrirla.'); return; }
  } else initDemoGames();
  /* printed parts (stickers, the tray, the pull tab) are drawn once the language is known */
  buildSharedMaterials(); applyLight(prefs.light);
  document.documentElement.classList.toggle('is-demo', !PLAYNITE);
  applyStage(curSysKey());
  buildGroups();
  curGroup = Math.max(0, groups.findIndex(g => g.key === prefs.shelf)); curPage = 0;
  applyRoom(ROOMS[prefs.room] ? prefs.room : 'salon');
  layoutPage();
  /* the EmuVR models this room uses are read in the background and swapped in when ready */
  UGCS.load(UGCS.keysFor(curSysKey())).then(() => { if (UGCS.keysFor(curSysKey()).some(k => UGCS.models.has(k))) refreshStage(); });
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); syncHudHeight();
  setView('shelf'); cam.pos.copy(cam.tPos).add(new V3(RM ? 0 : 6, RM ? 0 : 10, RM ? 0 : 60)); cam.look.copy(cam.tLook);
  setTray(0); tvSet('standby'); setLed(false); renderSettings(); renderPills(); renderBrand();
  if (sfx.on) setTimeout(() => sfx.init(), 400);
  setMode('shelf');
  requestAnimationFrame(t => { lastT = t; frame(t); const l = $('#load'); l.classList.add('gone'); setTimeout(() => { l.hidden = true; }, 600); });
  if (PLAYNITE && LIB.running && LIB.running.length) { const r = LIB.running[0]; setTimeout(() => restorePlaying(r.id, r.seconds), 600); }
  else if (LIB.focusId) { const id = LIB.focusId; LIB.focusId = null; setTimeout(() => LIB.focusGame(id), 900); }
}
window.__mvl = { spineSheet: async (n, style, logos) => {
  /* the first n games' spines side by side, all the same height, as a picture (to compare spine styles) */
  const list = GAMES.filter(g => g.real && !g.video && !g.music).slice(0, n), keep = prefs.spine; prefs.spine = style;
  await Promise.all(list.map(async (g, i) => { if (g.hasCover && !g.coverSmall) g.coverSmall = await LIB.img(LIB.coverUrl(g, 200)); if (g.hasBg && !g.bgSmall) g.bgSmall = await LIB.img(LIB.bgUrl(g, 480)); if (logos && !g.logo) g.logo = await LIB.img(LIB.logoUrl(g)); if (g.coverSmall && !g.palFromCover) { const p = paletteOf(g.coverSmall); if (p) { g.pal = p; g.palFromCover = true; } } }));
  const sp = list.map(g => drawSpine(g)), Hh = 900, gap = 6, ws = sp.map(c => Math.round(c.width * Hh / c.height)), out = mkCanvas(ws.reduce((a, b) => a + b + gap, gap), Hh + gap * 2), x = out.getContext('2d');
  x.fillStyle = '#1a1714'; x.fillRect(0, 0, out.width, out.height); let xx = gap; sp.forEach((c, i) => { x.drawImage(c, xx, gap, ws[i], Hh); xx += ws[i] + gap; });
  prefs.spine = keep; return out.toDataURL('image/png');
}, lbt: () => ({ run: { on: LB_RUN.on, n: LB_RUN.list.length, i: LB_RUN.i, saved: LB_RUN.saved, games: LB_RUN.games, unsure: LB_RUN.unsure, none: LB_RUN.none, err: LB_RUN.err }, missing: GAMES.filter(g => lbMissing(g).length).length, open: LBUI.open, scans: active ? Object.keys(active.g.scans || {}) : null, title: active ? active.g.t : null }), pad: (b, s) => LIB.pad(b, s), view: () => ({ hovered: hovered ? hovered.g.t : null, mode, view: cam.view, cam: cam.pos.toArray().map(v => +v.toFixed(1)), face: prefs.face, page: curPage, pages: groups[curGroup] ? groups[curGroup].pages.length : 0, shown: navOrder.map(c => c.g.t), faceOut: navOrder.filter(c => c.faceOut).length, active: active ? active.g.t : null }), ugcPut: async (key, url) => { const r = await fetch(url); await UGCS.put(key, new File([await r.blob()], 'test.ugc')); skinsChanged(); return Object.keys(UGCS.meta()); }, testCover: (i, cv) => { const g = navOrder[i] && navOrder[i].g; if (!g) return false; g.real = true; g.hasCover = true; g.cover = g.coverHi = g.coverSmall = cv; g.palFromCover = false; LIB.hiList.push(g); LIB.refresh(g, false); return g.t; }, renderInfo: () => renderer.info.render.frame, gfx: () => ({ mode: gfxMode(), i: GFX.i, fps: +GFX.fps.toFixed(1), scale: gfxScale(), pr: +renderer.getPixelRatio().toFixed(3), shadow: GFX.shadow, gaveUp: GFX.gaveUp }), show: () => ({ on: SHOW.on, n: SHOW.n, own: SHOW.own ? SHOW.own.g.t : null, hovered: hovered ? hovered.g.t : null, hush: !!sfx.hush }), showNow: () => { SHOW.idle = -1e9; }, discAt: () => { if (!active || !active.disc) return null; const p = active.disc.getWorldPosition(new V3()).project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight, active.g.fmt]; }, modelsRead, libOpen, uMeta: () => prefs.ugc, skinRoot: () => active && active.skin && active.skin.root, skinPlan: () => { const s = active && active.skin; if (!s) return null; const q = new EU().setFromQuaternion(s.view.q), g = v => +v.toFixed(2); return { time: g(skinTime(active)), pull: s.pull ? g(s.pull.len) : 0, way: s.pull ? s.pull.v.toArray().map(g) : null, man: !!s.manual, w: g(s.view.w), h: g(s.view.h), home: active.discHome.toArray().map(g), say: `yaw ${g(q.y)} pitch ${g(q.x)} pull ${s.pull ? g(s.pull.len) : 0} man ${!!s.manual}` }; }, skin: () => active && { dim: active.dim.skin, worn: !!active.skin, disc: !!(active.disc && active.disc.userData.skin), home: active.discHome.toArray() }, decoFake: async (id, name, w, h, d, col) => {
    const geo = new THREE.BoxGeometry(w, h, d), A = geo.attributes;
    const parsed = { roots: [{ name: id, go: 1, active: true, p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, s: { x: 1, y: 1, z: 1 }, mesh: { n: A.position.count, pos: { arr: new Float32Array(A.position.array), dim: 3 }, nrm: { arr: new Float32Array(A.normal.array), dim: 3 }, subs: [Array.from(geo.index.array)] }, mats: [{ name: 'm', col: { _Color: col }, fl: {}, tex: {}, shader: '', keywords: '' }], kids: [] }], anim: null, info: { name, type: '', system: '' } };
    await UGCS.tx('readwrite', st => st.put({ parsed }, 'emuvr:' + id)); prefs.emuvr = (prefs.emuvr || []).filter(b => b.id !== id).concat([{ id, name, sys: '' }]); savePrefs();
  }, deco: () => ({ on: DECO.on, sel: DECO.sel, room: decoRoom(), items: decoRoom() ? decoList(decoRoom()) : [], scr: [...DECO.objs].map(([id, o]) => { const bx = new THREE.Box3().setFromObject(o), c = bx.getCenter(new V3()).project(camera); return [id, (c.x + 1) / 2 * innerWidth, (1 - c.y) / 2 * innerHeight, o.visible, +bx.min.y.toFixed(2), +(bx.max.y - bx.min.y).toFixed(2)]; }), axis: DECO.axis }), fit: () => ({ open: FIT.open, tab: FIT.tab, sel: FIT.sel, st: JSON.parse(JSON.stringify(FIT.st)), saved: active && active.g.scanFit, view: FIT.view && { ox: FIT.view.ox, oy: FIT.view.oy, sc: FIT.view.sc, iw: FIT.view.iw, ih: FIT.view.ih } }), rlAt: t => { RL.debugT = t; }, shell: () => { const p = SHL.knob.getWorldPosition(new V3()).project(camera); return { kind: rlKind(), next: SHL.next ? SHL.next.g.t : null, busy: VOICE.busy, tone: voiceTone(voicePick()), said: MOCK ? MOCKHOST.said || [] : null, pull: +SHL.pull.toFixed(3), think: SHL.think, talking: !!VOICE.end, level: +SHL.glow.toFixed(3), spinning: RL.spinning, won: RL.won ? RL.won.t : null, result: RL.result ? RL.result.t : null, voice: (voicePick() || {}).id || null, voices: voiceList().length, web: !!(voicePick() || {}).web, raw: !!VOICE.raw, names: voiceList().map(voiceName), knob: [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight].map(Math.round), pool: rlPool().map(g => g.t) }; }, sayable, shellPull: u => { SHL.pull = u; }, camSnap: () => { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); cam.snap = true; }, rl: () => { const w = x => { x %= 2 * Math.PI; return x > Math.PI ? x - 2 * Math.PI : x < -Math.PI ? x + 2 * Math.PI : x; }; return { mode, spinning: RL.spinning, result: RL.result && RL.result.t, pool: RL.pool.length, onWheel: new Set(RL.pockets.filter(Boolean)).size, idx: RL.resultIdx, ballOff: RL.resultIdx >= 0 ? +w(RLB.a - (rlPocketA(RL.resultIdx) - rlRotor.rotation.y)).toFixed(4) : null, ballR: +RLB.r.toFixed(2), glow: +RL.glow.material.opacity.toFixed(2), gp: RL.glow.position.toArray().map(v => +v.toFixed(1)), gr: RL.glow.rotation.toArray().slice(0, 3).map(v => +v.toFixed(2)) }; }, lens: () => ({ k: +lens.k.toFixed(3), want: lens.want, base: +lens.base.toFixed(2), manual: +lens.manual.toFixed(2), z: +lensZoomNow().toFixed(2), hovered: hovered && hovered.g.t }), spinePx: i => { const c = navOrder[i]; if (!c) return null; camera.updateMatrixWorld(); const v = spineWorld(c, new V3()).project(camera); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]; }, mus: () => ({ state: MPLAY.state, i: MPLAY.i, n: MPLAY.q.length, t: +MPLAY.time().toFixed(1), held: MUSIC.held && MUSIC.held.g.id, heldMode: MUSIC.held && MUSIC.held.mode, bag: BAG.length, flipAt: MPLAY.flipAt, side: MPLAY.side, medium: MPLAY.medium() }), musicAct, bagAdd: id => bagAdd((GAMES.find(g => g.music && g.kind === 'song' && g.track.id === id) || {}).track), playBag, songs: () => GAMES.filter(g => g.music && g.kind === 'song').slice(0, 8).map(g => g.track.id), setSysKey: k => { prefs.sys = k; prefs.shelf = '__all'; applyStage(k); buildGroups(); curGroup = 0; curPage = 0; layoutPage(); setView('shelf'); renderPills(); renderBrand(); renderSysbar(); }, dbgActive: () => active && { fmt: active.g.fmt, dim: active.dim.name, multi: active.multi ? { kind: active.multi.kind, eps: active.multi.eps.length, page: active.multi.page } : null, interior: !!active.interior, seasons: active.g.seasons ? active.g.seasons.length : null, eps: seasonOf(active.g) && seasonOf(active.g).eps ? seasonOf(active.g).eps.length : null }, room: n => switchRoom(n), sfxState: () => ({ ctx: !!sfx.ctx, rec: Object.fromEntries(Object.entries(sfx.rec || {}).map(([k, v]) => [k, v.map(x => +x.hit.toFixed(3))])) }), pick: i => pick(navOrder[i]), pickId: id => pick(navOrder.find(c => c.g.id === id)), act: doAct, sys: setSystem, dbgCases: () => [...caseById.values()].filter(c => c.root.visible && (c.mode !== 'home' || c.root.position.distanceTo(c.home.pos) > 1)).map(c => [c.g.id, c.mode, c.root.position.toArray().map(v => +v.toFixed(1)), +c.root.scale.x.toFixed(2), c.openA]), cam: () => ({ pos: camera.position.toArray().map(v => +v.toFixed(1)), look: cam.look.toArray().map(v => +v.toFixed(1)), fov: camera.fov, room: tvRoom.visible, tv: tvGroup.visible, flat: flatTv.visible, con: conGroup.visible, pc: pcGroup.visible, tray: pcTray ? +pcTray.position.z.toFixed(2) : null, fmt: active && active.g.fmt, port: active && portOf(active).kind }), systems: () => systemsList().map(s => s.key), state: () => ({ mode, busy, view: cam.view, stage: STAGE.name, sys: STAGE.sys, device: DEV.cur && DEV.cur.name, screen: STAGE.screen, group: groups[curGroup] && groups[curGroup].label, page: curPage, pages: groups[curGroup] && groups[curGroup].pages.length, onShelf: navOrder.length, alive: caseById.size, games: GAMES.length }), turn, openManual, closeManual, setGroup, setPage, key: handleKey, lib: LIB, games: () => navOrder.map(c => ({ id: c.g.id, t: c.g.t, installed: c.g.installed, fmt: c.g.fmt })), ui: () => ({ studio: +studio.a.toFixed(3), toast: $('#toast').textContent, note: $('#playNote').textContent, eyebrow: $('#playEyebrow').textContent, pn: Object.assign({}, PN_STATE, { pendingEject: !!PN_STATE.pendingEject }), playnite: PLAYNITE }) };
boot();
