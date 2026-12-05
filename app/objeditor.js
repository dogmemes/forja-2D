// Forja 2D — "Editar objeto":
// el objeto solo en un mundo gris, el inspector abajo, botón Ajustar (SimpleGizmo → AdvanceGizmo:
// centro/ancla, girar, escalar, voltear) y el editor de la forma de colisión (ColliderGizmo:
// rectángulo, círculo o personalizado; línea verde = cuerpo, naranja = detector de colisión).
'use strict';

const OE = { on: false, mode: 'normal', id: null, V: null, root: null, cv: null, ui: null, target: null, backup: null, drag: null, t0: 0 };
const OE_GREEN = '#65ef99', OE_ORANGE = '#ffa040';

function oeHasBody(a) { return a && !['tile', 'deco', 'ui'].includes(a.cat) && !(a.comps || []).some(c => c.type === 'GameLabel'); }
// forma de colisión en píxeles, relativa al centro del dibujo
function colDefault(a) { return { type: 'rect', ox: 0, oy: 0, w: a.w, h: a.h }; }
function colOf(a) { return a.col && a.col.type ? a.col : colDefault(a); }
function colFix(c, a) {
  if (!c.w) c.w = a.w; if (!c.h) c.h = a.h; if (c.r == null) c.r = Math.min(c.w, c.h) / 2;
  if (!c.pts || c.pts.length < 3) { const hw = c.w / 2, hh = c.h / 2; c.pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]; }
  c.ox = +c.ox || 0; c.oy = +c.oy || 0; return c;
}
function colLabel(t) { return ({ rect: 'Rectángulo', circle: 'Círculo', poly: 'Personalizado' })[t] || 'Rectángulo'; }

// ---------- abrir / cerrar ----------
function openObjEditor(id) {
  const a = A(id); if (!a) return;
  inspId = id;
  if (!OE.root) oeBuild();
  showDrawer('inspector');
  OE.on = true; OE.id = id; OE.mode = 'normal'; OE.V = null; OE.rect = null; OE.title = null; OE.root.hidden = false; document.body.classList.add('oeon'); OE.t0 = performance.now();
  $('#shade').hidden = true; renderInspector();
  oeUI(); oeLoop();
}
function closeObjEditor() { if (!OE.root || !OE.on) return; OE.on = false; OE.root.hidden = true; OE.mode = 'normal'; document.body.classList.remove('oeon'); }
function oeBuild() {
  OE.cv = el('canvas', { class: 'oecv' });
  OE.ui = el('div', { class: 'oeui' });
  OE.root = el('div', { class: 'objed', hidden: true },
    el('div', { class: 'oetop' },
      el('button', { class: 'oeback', title: 'Cerrar', onclick: () => { commit(); closeDrawers(); } }, jic('x', '#fff')),
      el('div', { class: 'oettl', id: 'oeTitle' }),
      el('button', { class: 'oeset', title: 'Opciones', onclick: (e) => { const a = A(OE.id); if (!a) return; showMenu(e.currentTarget, [
        ['Usar como pincel', () => { closeDrawers(); setBrush(a.id); }, false, null, 'brush'],
        ['Dibujar / editar imagen', () => openPainter(a.id), false, null, 'pencil'],
        ['Animaciones', () => openAnimEditor(a.id), false, null, 'eye'],
        ['Duplicar', () => { const d = duplicateAsset(a.id); if (d) openObjEditor(d.id); }, false, null, 'copy'],
        ['Borrar recurso', () => deleteAsset(a.id), true, null, 'trash']]); } }, jic('set', '#fff')),
      el('button', { class: 'oesave', onclick: () => { commit(); closeDrawers(); toast('Guardado'); } }, 'Listo')),
    el('div', { class: 'oewrap' }, OE.cv), OE.ui);
  document.body.append(OE.root);
  oeInput();
  window.addEventListener('resize', () => { if (OE.on) OE.V = null; });
}
// zona visible del mundo (lo que no tapa el inspector)
function oeArea() {
  const r = OE.cv.getBoundingClientRect(); let w = r.width, h = r.height;
  const ins = $('#inspector'); if (OE.mode === 'normal' && ins && !ins.hidden) { if (ins.offsetLeft > r.width * 0.4) w = ins.offsetLeft - r.left; else h = Math.max(120, ins.offsetTop - r.top); }
  if (OE.mode !== 'normal') h -= 120;
  return { w, h };
}
function oeFit() {
  const a = A(OE.id); if (!a) return; const ar = oeArea();
  const s = Math.max(a.w, a.h, 16), k = Math.max(0.2, Math.min(12, Math.min(ar.w, ar.h) * 0.55 / s));
  OE.V = { k, x: ar.w / 2, y: ar.h / 2 + 10 };
}
const oeW2S = (x, y) => ({ x: OE.V.x + x * OE.V.k, y: OE.V.y + y * OE.V.k });
const oeS2W = (x, y) => ({ x: (x - OE.V.x) / OE.V.k, y: (y - OE.V.y) / OE.V.k });

// transformación del dibujo (igual que en el juego): pivote, giro y volteo
function oeXf(a) {
  const px = a.anchorX == null ? 0.5 : +a.anchorX, py = a.anchorY == null ? 0.5 : +a.anchorY;
  const P = { x: -a.w / 2 + px * a.w, y: -a.h / 2 + py * a.h }, r = (+a.angle || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const fx = a.flipX ? -1 : 1, fy = a.flipY ? -1 : 1;
  return { px, py, P, toW: (lx, ly) => { const dx = (lx - px * a.w) * fx, dy = (ly - py * a.h) * fy; return { x: P.x + dx * c - dy * s, y: P.y + dx * s + dy * c }; },
    toL: (wx, wy) => { const dx = wx - P.x, dy = wy - P.y, ux = dx * c + dy * s, uy = -dx * s + dy * c; return { x: ux * fx + px * a.w, y: uy * fy + py * a.h }; } };
}

// ---------- dibujo ----------
function oeLoop(ts) {
  if (!OE.on) return;
  // en el celular se dibuja a ~24 fps (y a 60 mientras arrastras): antes redibujaba sin parar y todo el editor iba lento
  ts = ts || performance.now();
  if (!COARSE || OE.drag || ts - (OE.lastDraw || 0) >= 40) { OE.lastDraw = ts; oeDraw(); }
  requestAnimationFrame(oeLoop);
}
function oeDraw() {
  const a = A(OE.id); if (!a) { closeObjEditor(); return; }
  const cv = OE.cv, now = performance.now();
  if (!OE.rect || now - OE.rectT > 500) { OE.rect = cv.getBoundingClientRect(); OE.rectT = now; }   // medir el lienzo fuerza un recálculo de la página: solo 2 veces por segundo
  const r = OE.rect, dpr = Math.min(devicePixelRatio || 1, COARSE ? 2 : 3);
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); OE.V = null; }
  if (!OE.V) oeFit();
  if (OE.title !== a.name) { OE.title = a.name; $('#oeTitle').textContent = a.name; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = 'rgb(102,102,102)'; g.fillRect(0, 0, r.width, r.height);
  // cuadrícula de casillas
  const V = OE.V, cs = CELL * V.k;
  if (cs > 6) { g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.beginPath();
    for (let x = ((V.x - cs / 2) % cs + cs) % cs; x < r.width; x += cs) { g.moveTo(Math.round(x) + .5, 0); g.lineTo(Math.round(x) + .5, r.height); }
    for (let y = ((V.y - cs / 2) % cs + cs) % cs; y < r.height; y += cs) { g.moveTo(0, Math.round(y) + .5); g.lineTo(r.width, Math.round(y) + .5); } g.stroke(); }
  // el objeto
  g.save(); g.translate(V.x, V.y); g.scale(V.k, V.k);
  const t = (performance.now() - OE.t0) / 1000;
  try { Forja.draw(g, Object.assign({}, a, { x: -a.w / 2, y: -a.h / 2, face: 1, rot: null }), { editor: true, t }); } catch (e) { }
  g.restore();
  // formas de colisión (cuerpo en verde, detector en naranja)
  const showShape = (c, color, bold) => {
    c = colFix(Object.assign({}, c), a); g.save(); g.strokeStyle = color; g.lineWidth = bold ? 3 : 2; g.setLineDash(bold ? [] : [8, 5]); g.fillStyle = color + '22'; g.beginPath();
    const cx = c.ox, cy = c.oy;
    if (c.type === 'circle') { const p = oeW2S(cx, cy); g.arc(p.x, p.y, c.r * V.k, 0, Math.PI * 2); }
    else if (c.type === 'poly') c.pts.forEach(([x, y], i) => { const p = oeW2S(cx + x, cy + y); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); });
    else { const p = oeW2S(cx - c.w / 2, cy - c.h / 2); g.rect(p.x, p.y, c.w * V.k, c.h * V.k); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  };
  const colC = getComp(a, 'Collider');
  if (OE.mode === 'collider') showShape(OE.target.get(), OE.target.color, true);
  else {
    if (oeHasBody(a)) showShape(colOf(a), OE_GREEN, OE.mode === 'normal');
    if (colC && colC.shape && colC.shape.type) showShape(colC.shape, OE_ORANGE, false);
  }
  // modo Ajustar: caja, esquinas y ancla
  if (OE.mode === 'adjust') {
    const X = oeXf(a), cs4 = [X.toW(0, 0), X.toW(a.w, 0), X.toW(a.w, a.h), X.toW(0, a.h)].map(p => oeW2S(p.x, p.y));
    g.save(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); cs4.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.stroke(); g.restore();
    const ic = (p, kind) => { g.save(); g.fillStyle = kind === 'rot' ? '#00abff' : '#ffd43b'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 15, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = '#000'; g.lineWidth = 2.5; g.beginPath(); if (kind === 'rot') { g.arc(p.x, p.y, 7, -2.6, 1.6); } else { g.moveTo(p.x - 6, p.y - 6); g.lineTo(p.x + 6, p.y + 6); g.moveTo(p.x - 6, p.y - 6); g.lineTo(p.x - 6, p.y - 1); g.moveTo(p.x - 6, p.y - 6); g.lineTo(p.x - 1, p.y - 6); g.moveTo(p.x + 6, p.y + 6); g.lineTo(p.x + 6, p.y + 1); g.moveTo(p.x + 6, p.y + 6); g.lineTo(p.x + 1, p.y + 6); } g.stroke(); g.restore(); };
    ic(cs4[0], 'scale'); ic(cs4[2], 'scale'); ic(cs4[1], 'rot'); ic(cs4[3], 'rot');
    const pv = oeW2S(X.P.x, X.P.y); g.save(); g.fillStyle = OE_GREEN; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(pv.x, pv.y, 11, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(pv.x - 16, pv.y); g.lineTo(pv.x + 16, pv.y); g.moveTo(pv.x, pv.y - 16); g.lineTo(pv.x, pv.y + 16); g.lineWidth = 2; g.stroke(); g.restore();
  }
  // modo forma: asas
  if (OE.mode === 'collider') for (const h of oeHandles(a)) {
    const p = oeW2S(h.x, h.y); g.save(); g.strokeStyle = '#000'; g.lineWidth = 3;
    if (h.k === 'edge') { g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 8, 0, Math.PI * 2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(p.x - 4, p.y); g.lineTo(p.x + 4, p.y); g.moveTo(p.x, p.y - 4); g.lineTo(p.x, p.y + 4); g.lineWidth = 2; g.stroke(); }
    else { g.fillStyle = OE.target.color; g.fillRect(p.x - 9, p.y - 9, 18, 18); g.strokeRect(p.x - 9, p.y - 9, 18, 18); }
    g.restore();
  }
  // botón Ajustar junto al objeto (SimpleGizmo)
  const adj = OE.ui.querySelector('.oeadj');
  if (adj) { const p = oeW2S(0, a.h / 2); adj.style.left = Math.round(p.x - 26) + 'px'; adj.style.top = Math.round(Math.min(oeArea().h - 60, p.y + 12)) + 'px'; }
}

// asas del editor de forma (coordenadas del mundo, centro del dibujo = 0,0)
function oeHandles(a) {
  const c = OE.target.get(), out = [];
  if (c.type === 'circle') [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([x, y]) => out.push({ k: 'rad', x: c.ox + x * c.r, y: c.oy + y * c.r }));
  else if (c.type === 'poly') { c.pts.forEach(([x, y], i) => out.push({ k: 'v', i, x: c.ox + x, y: c.oy + y }));
    c.pts.forEach(([x, y], i) => { const [x2, y2] = c.pts[(i + 1) % c.pts.length]; out.push({ k: 'edge', i, x: c.ox + (x + x2) / 2, y: c.oy + (y + y2) / 2 }); }); }
  else [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => out.push({ k: 'corner', sx, sy, x: c.ox + sx * c.w / 2, y: c.oy + sy * c.h / 2 }));
  return out;
}
function oeInShape(c, x, y) {
  x -= c.ox; y -= c.oy;
  if (c.type === 'circle') return x * x + y * y <= c.r * c.r;
  if (c.type === 'poly') { let ins = false; for (let i = 0, j = c.pts.length - 1; i < c.pts.length; j = i++) { const [xi, yi] = c.pts[i], [xj, yj] = c.pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
  return Math.abs(x) <= c.w / 2 && Math.abs(y) <= c.h / 2;
}

// ---------- entrada (arrastrar vista, zoom, asas) ----------
function oeInput() {
  const cv = OE.cv, pts = new Map();
  const loc = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); const p = loc(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { const [q1, q2] = [...pts.values()]; OE.drag = { pinch: true, d: Math.hypot(q1.x - q2.x, q1.y - q2.y), k: OE.V.k, vx: OE.V.x, vy: OE.V.y, mx: (q1.x + q2.x) / 2, my: (q1.y + q2.y) / 2 }; return; }
    const a = A(OE.id); if (!a) return; const w = oeS2W(p.x, p.y), near = (q, rr) => Math.hypot(oeW2S(q.x, q.y).x - p.x, oeW2S(q.x, q.y).y - p.y) < (rr || 20);
    OE.drag = { pan: true, sx: p.x, sy: p.y, vx: OE.V.x, vy: OE.V.y, moved: false };
    if (e.button === 1 || e.button === 2) return;
    if (OE.mode === 'adjust') {
      const X = oeXf(a), cs4 = [X.toW(0, 0), X.toW(a.w, 0), X.toW(a.w, a.h), X.toW(0, a.h)];
      if (near(X.P, 22)) OE.drag = { anchor: true };
      else if (near(cs4[0]) || near(cs4[2])) OE.drag = { scale: true, base: near(cs4[0]) ? cs4[2] : cs4[0], w0: a.w, h0: a.h };
      else if (near(cs4[1]) || near(cs4[3])) OE.drag = { rot: true, ang: a.angle || 0, a0: Math.atan2(w.y - X.P.y, w.x - X.P.x) };
    } else if (OE.mode === 'collider') {
      const c = OE.target.get(), hs = oeHandles(a), h = hs.find(q => q.k !== 'edge' && near(q)) || hs.find(q => near(q, 16));
      if (h) OE.drag = { h, start: w, moved: false, snap: clone(c) };
      else if (oeInShape(c, w.x, w.y)) OE.drag = { off: true, dx: w.x - c.ox, dy: w.y - c.oy };
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !OE.drag) return; const p = loc(e); pts.set(e.pointerId, p);
    const d = OE.drag, a = A(OE.id); if (!a) return;
    if (d.pinch && pts.size >= 2) { const [q1, q2] = [...pts.values()], k = Math.max(0.1, Math.min(30, d.k * Math.hypot(q1.x - q2.x, q1.y - q2.y) / d.d)); OE.V.x = d.mx - (d.mx - d.vx) * k / d.k; OE.V.y = d.my - (d.my - d.vy) * k / d.k; OE.V.k = k; return; }
    if (d.pan) { if (Math.hypot(p.x - d.sx, p.y - d.sy) > 4) d.moved = true; OE.V.x = d.vx + p.x - d.sx; OE.V.y = d.vy + p.y - d.sy; return; }
    const w = oeS2W(p.x, p.y);
    if (d.anchor) { const X = oeXf(a), L = X.toL(w.x, w.y); let ax = Math.max(0, Math.min(1, L.x / a.w)), ay = Math.max(0, Math.min(1, L.y / a.h));
      for (const s of [0, 0.5, 1]) { if (Math.abs(ax - s) < 0.06) ax = s; if (Math.abs(ay - s) < 0.06) ay = s; }
      a.anchorX = +ax.toFixed(3); a.anchorY = +ay.toFixed(3); oePanel(); return; }
    if (d.rot) { const X = oeXf(a), ang = Math.atan2(w.y - X.P.y, w.x - X.P.x); let deg = d.ang + (ang - d.a0) * 180 / Math.PI; deg = Math.round(deg / 10) * 10; deg = ((deg % 360) + 360) % 360; if (deg > 180) deg -= 360; a.angle = deg; oePanel(); return; }
    if (d.scale) { const r = -(+a.angle || 0) * Math.PI / 180, un = (q) => ({ x: Math.abs((q.x - d.base.x) * Math.cos(r) - (q.y - d.base.y) * Math.sin(r)), y: Math.abs((q.x - d.base.x) * Math.sin(r) + (q.y - d.base.y) * Math.cos(r)) });
      if (!d.p0) { d.p0 = un(w); d.p0.x = d.p0.x || 1; d.p0.y = d.p0.y || 1; return; }
      const q = un(w); let sx = q.x / d.p0.x, sy = q.y / d.p0.y; if (a.scaleLock !== false) sx = sy = Math.max(sx, sy);
      oeSetSize(a, Math.max(1, Math.round(d.w0 * sx)), Math.max(1, Math.round(d.h0 * sy))); oePanel(); return; }
    if (d.off) { const c = OE.target.get(); let ox = w.x - d.dx, oy = w.y - d.dy; if (Math.hypot(ox, oy) < 3 / Math.max(.3, OE.V.k) + 1.5) ox = oy = 0; c.ox = Math.round(ox * 2) / 2; c.oy = Math.round(oy * 2) / 2; OE.target.set(c); oePanel(); return; }
    if (d.h) { const c = OE.target.get(), h = d.h; if (Math.hypot(w.x - d.start.x, w.y - d.start.y) > 1) d.moved = true; if (!d.moved) return;
      const R = (v) => Math.round(v * 2) / 2;
      if (h.k === 'corner') { const fx = d.snap.ox - h.sx * d.snap.w / 2, fy = d.snap.oy - h.sy * d.snap.h / 2; c.w = Math.max(1, R(Math.abs(w.x - fx))); c.h = Math.max(1, R(Math.abs(w.y - fy))); c.ox = R((w.x + fx) / 2); c.oy = R((w.y + fy) / 2); }
      else if (h.k === 'rad') c.r = Math.max(1, R(Math.hypot(w.x - c.ox, w.y - c.oy)));
      else if (h.k === 'v') c.pts[h.i] = [R(w.x - c.ox), R(w.y - c.oy)];
      else if (h.k === 'edge') { const dx = w.x - d.start.x, dy = w.y - d.start.y, j = (h.i + 1) % c.pts.length; c.pts[h.i] = [R(d.snap.pts[h.i][0] + dx), R(d.snap.pts[h.i][1] + dy)]; c.pts[j] = [R(d.snap.pts[j][0] + dx), R(d.snap.pts[j][1] + dy)]; }
      OE.target.set(c); oePanel(); }
  });
  const up = (e) => {
    const d = OE.drag; pts.delete(e.pointerId);
    if (d && d.h && !d.moved && OE.mode === 'collider') { const c = OE.target.get();
      if (d.h.k === 'v') { if (c.pts.length > 3) { c.pts.splice(d.h.i, 1); OE.target.set(c); } else toast('Necesita al menos 3 puntos'); }
      else if (d.h.k === 'edge') { if (c.pts.length >= 16) toast('Máximo 16 puntos'); else { c.pts.splice(d.h.i + 1, 0, [d.h.x - c.ox, d.h.y - c.oy]); OE.target.set(c); } }
      oePanel(); }
    if (!pts.size) { if (d && (d.anchor || d.rot || d.scale)) commitSoon(); OE.drag = null; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = loc(e), k = Math.max(0.1, Math.min(30, OE.V.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); OE.V.x = p.x - (p.x - OE.V.x) * k / OE.V.k; OE.V.y = p.y - (p.y - OE.V.y) * k / OE.V.k; OE.V.k = k; }, { passive: false });
}
// cambia el tamaño del dibujo y escala sus formas de colisión con él
function oeSetSize(a, w, h) {
  const fx = w / a.w, fy = h / a.h; if (!a.baseW) { a.baseW = a.w; a.baseH = a.h; }
  const sc = (c) => { if (!c || !c.type) return; c.ox *= fx; c.oy *= fy; if (c.w) c.w *= fx; if (c.h) c.h *= fy; if (c.r) c.r *= Math.sqrt(fx * fy); if (c.pts) c.pts = c.pts.map(([x, y]) => [x * fx, y * fy]); };
  sc(a.col); (a.comps || []).forEach(c => { if (c.type === 'Collider') sc(c.shape); });
  a.w = w; a.h = h;
}

// ---------- paneles de abajo ----------
function oeUI() {
  const a = A(OE.id); OE.ui.innerHTML = ''; if (!a) return;
  const ins = $('#inspector');
  if (OE.mode === 'normal') {
    if (ins) ins.hidden = false;
    OE.ui.append(el('button', { class: 'oeadj', title: 'Ajustar: centro, girar, escalar y voltear', onclick: () => oeAdjust() }, jic('adjust', '#000')));
    return;
  }
  if (ins) ins.hidden = true;
  OE.panel = el('div', { class: 'oepanel' }); OE.ui.append(OE.panel); oePanel();
}
function oeNum(label, val, cb, suf) {
  return el('button', { class: 'oenum', onclick: () => askText(label, String(val), (t) => { const v = parseFloat(String(t).replace(',', '.')); if (!isNaN(v)) cb(v); }) }, el('small', {}, label), el('b', {}, (Math.round(val * 100) / 100) + (suf || '')));
}
function oePanel() {
  const a = A(OE.id), P0 = OE.panel; if (!a || !P0) return; P0.innerHTML = '';
  if (OE.mode === 'adjust') {
    if (!a.baseW) { a.baseW = a.w; a.baseH = a.h; }
    const sx = a.w / a.baseW * (a.flipX ? -1 : 1), sy = a.h / a.baseH * (a.flipY ? -1 : 1);
    const setS = (vx, vy) => { a.flipX = vx < 0; a.flipY = vy < 0; oeSetSize(a, Math.max(1, Math.round(a.baseW * Math.abs(vx || 1))), Math.max(1, Math.round(a.baseH * Math.abs(vy || 1)))); commit(); oePanel(); };
    P0.append(el('div', { class: 'oerow' },
      oeNum('Escala X', sx, (v) => setS(v, a.scaleLock !== false ? Math.sign(sy) * Math.abs(v) : sy)),
      oeNum('Escala Y', sy, (v) => setS(a.scaleLock !== false ? Math.sign(sx) * Math.abs(v) : sx, v)),
      el('button', { class: 'oeic' + (a.scaleLock !== false ? ' on' : ''), title: 'Mantener proporción', onclick: () => { a.scaleLock = a.scaleLock === false; commit(); oePanel(); } }, jic(a.scaleLock !== false ? 'lock' : 'unlock', '#000')),
      oeNum('Rotación', +a.angle || 0, (v) => { a.angle = Math.max(-360, Math.min(360, v)); commit(); oePanel(); }, '°'),
      oeNum('Centro X', a.anchorX == null ? 0.5 : +a.anchorX, (v) => { a.anchorX = Math.max(0, Math.min(1, v)); commit(); oePanel(); }),
      oeNum('Centro Y', a.anchorY == null ? 0.5 : +a.anchorY, (v) => { a.anchorY = Math.max(0, Math.min(1, v)); commit(); oePanel(); })),
      el('div', { class: 'oerow' },
        el('button', { class: 'oebtn', onclick: () => { a.flipX = !a.flipX; commit(); oePanel(); } }, jic('flipx', '#000'), ' Voltear X'),
        el('button', { class: 'oebtn', onclick: () => { a.flipY = !a.flipY; commit(); oePanel(); } }, jic('flipx', '#000', 'rot90'), ' Voltear Y'),
        el('button', { class: 'oebtn', onclick: () => { a.anchorX = a.anchorY = 0.5; commit(); oePanel(); } }, jic('center', '#000'), ' Centrar'),
        el('button', { class: 'oebtn', onclick: () => { Object.assign(a, clone(OE.backup)); ['anchorX', 'anchorY', 'flipX', 'flipY', 'angle'].forEach(k => { if (OE.backup[k] === undefined) delete a[k]; }); commit(); oePanel(); } }, jic('reset', '#000'), ' Restablecer'),
        el('button', { class: 'oebtn ok', onclick: () => { commit(); OE.mode = 'normal'; OE.V = null; oeUI(); renderInspector(); } }, jic('ok', '#000'), ' Confirmar')),
      el('p', { class: 'oetip' }, 'Punto verde: el centro del objeto (gira y se voltea desde ahí). Esquinas amarillas: escalar. Esquinas azules: girar (de 10° en 10°).'));
    return;
  }
  if (OE.mode === 'collider') {
    const c = OE.target.get(), set = (k, v) => { c[k] = v; OE.target.set(c); commitSoon(); oePanel(); };
    const tb = (t, ic) => el('button', { class: 'oeic' + (c.type === t ? ' on' : ''), title: colLabel(t), onclick: () => { c.type = t; OE.target.set(c); oePanel(); } }, jic(ic, '#000'));
    const nums = [oeNum('Desplaz. X', c.ox, v => set('ox', v)), oeNum('Desplaz. Y', c.oy, v => set('oy', v))];
    if (c.type === 'rect') nums.push(oeNum('Ancho', c.w, v => set('w', Math.max(1, v))), oeNum('Alto', c.h, v => set('h', Math.max(1, v))));
    if (c.type === 'circle') nums.push(oeNum('Radio', c.r, v => set('r', Math.max(1, v))));
    P0.append(el('div', { class: 'oerow' }, el('b', { class: 'oettl2', style: 'color:' + OE.target.color }, OE.target.title), tb('rect', 'gzRect'), tb('circle', 'gzCircle'), tb('poly', 'gzPoly'), ...nums),
      el('div', { class: 'oerow' },
        el('button', { class: 'oebtn', onclick: () => { const d = colDefault(a); OE.target.set(colFix(Object.assign(d, { type: c.type }), a)); oePanel(); } }, jic('reset', '#000'), ' Ajustar al dibujo'),
        el('button', { class: 'oebtn', onclick: () => { OE.target.set(OE.backup); OE.target.done(); } }, jic('x', '#000'), ' Cancelar'),
        el('button', { class: 'oebtn ok', onclick: () => { commit(); OE.target.done(); } }, jic('ok', '#000'), ' Aceptar')),
      el('p', { class: 'oetip' }, c.type === 'poly' ? 'Arrastra los cuadros para mover los puntos. Toca un punto para quitarlo. Toca el + de un lado para añadir un punto (máximo 16). Arrastra el + para mover el lado.'
        : 'Arrastra las asas para cambiar el tamaño y arrastra dentro de la forma para moverla.'));
  }
}
function oeAdjust() {
  const a = A(OE.id); if (!a) return;
  OE.backup = { w: a.w, h: a.h, angle: a.angle, anchorX: a.anchorX, anchorY: a.anchorY, flipX: a.flipX, flipY: a.flipY, col: clone(a.col), comps: clone(a.comps) };
  OE.mode = 'adjust'; OE.V = null; oeUI();
}
// abre el editor de forma. holder = el recurso (cuerpo, verde) o el componente Collider (detector, naranja)
function editColShape(assetId, comp) {
  const a = A(assetId); if (!a) return;
  if (!OE.on || OE.id !== assetId) openObjEditor(assetId);
  const isComp = !!comp;
  const get = () => { if (isComp) { if (!comp.shape || !comp.shape.type) comp.shape = colFix(Object.assign({}, colOf(a)), a); return colFix(comp.shape, a); } if (!a.col || !a.col.type) a.col = colDefault(a); return colFix(a.col, a); };
  OE.backup = clone(get());
  OE.target = { get, set: (c) => { if (isComp) comp.shape = clone(c); else a.col = clone(c); }, color: isComp ? OE_ORANGE : OE_GREEN, title: isComp ? 'Detector (naranja)' : 'Cuerpo (verde)',
    done: () => { OE.mode = 'normal'; OE.V = null; commit(); oeUI(); renderInspector(); } };
  OE.mode = 'collider'; OE.V = null; oeUI();
}
// fila "Forma" del inspector: tipo + botón editar
function colShapeRow(a, holder, isComp, title) {
  const cur = isComp ? (holder.shape && holder.shape.type ? holder.shape.type : '') : colOf(a).type;
  const opts = (isComp ? [['', 'Igual que el cuerpo']] : []).concat([['rect', 'Rectángulo'], ['circle', 'Círculo'], ['poly', 'Personalizado']]);
  const sel = el('select', { onchange: (e) => { const v = e.target.value;
    if (isComp) { if (!v) delete holder.shape; else { holder.shape = colFix(Object.assign({}, holder.shape && holder.shape.type ? holder.shape : colOf(a)), a); holder.shape.type = v; } }
    else { a.col = colFix(Object.assign({}, colOf(a)), a); a.col.type = v; }
    commit(); renderInspector(); } }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === cur }, l)));
  const ic = { rect: 'gzRect', circle: 'gzCircle', poly: 'gzPoly' }[cur || 'rect'];
  return frow(title, sel, el('button', { class: 'shapebtn', title: 'Editar la forma', style: 'background:' + (isComp ? OE_ORANGE : OE_GREEN), onclick: () => editColShape(a.id, isComp ? holder : null) }, jic(ic, '#000')));
}
