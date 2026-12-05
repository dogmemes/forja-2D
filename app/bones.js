// Forja 2D — editor de huesos y animaciones
'use strict';

let BE = null; // { id, sel, anim, t, play, view, root, cv }
function beAsset() { return BE ? A(BE.id) : null; }
function beSk() { const a = beAsset(); return a ? a.skeleton : null; }
function openBoneEditor(id) {
  const a = A(id); if (!a) return;
  if (!a.skeleton || !a.skeleton.bones) a.skeleton = Forja.humanoid(a.w, a.h);
  if (!a.skeleton.anims) a.skeleton.anims = [];
  if (!getComp(a, 'Skeleton')) { a.comps = a.comps || []; a.comps.push(compDefaults('Skeleton')); }
  commit();
  closeBoneEditor(true);
  const root = el('div', { class: 'boned' });
  document.body.append(root);
  BE = { id, sel: a.skeleton.bones[0] ? a.skeleton.bones[0].id : null, anim: null, t: 0, play: false, view: null, root, last: 0 };
  beBuild(); beRender(); animIn(root, 'up');
  requestAnimationFrame(beLoop);
}
function closeBoneEditor(now) {
  if (!BE) return; const r = BE.root; BE = null; commit();
  if (now) r.remove(); else animOut(r, 'up', () => r.remove());
  if (openDrawer === 'inspector') renderInspector();
}
function beAnim() { const sk = beSk(); return sk && BE.anim ? sk.anims.find(x => x.id === BE.anim) : null; }
function beLoc() { const sk = beSk(), an = beAnim(); return Forja.skelEval(sk, an ? an.name : null, BE.t); }
function beBuild() {
  const root = BE.root; root.innerHTML = '';
  const a = beAsset();
  root.append(el('div', { class: 'bdtop' },
    jback(() => closeBoneEditor(), 'Volver'),
    el('div', { class: 'bdttl' }, el('b', {}, '🦴 ' + a.name), ' · huesos y animaciones'),
    el('button', { class: 'jhist', title: 'Deshacer', onclick: () => { undo(); beRender(); } }, jic('backward', '#00aaff')),
    el('button', { class: 'jhist redo', title: 'Rehacer', onclick: () => { redo(); beRender(); } }, jic('backward', '#00aaff')),
    el('div', { class: 'grow' }),
    el('button', { class: 'bdbtn', onclick: (e) => showMenu(e.currentTarget, [
      ['Humanoide (con animaciones)', () => confirmDlg('¿Reemplazar el esqueleto por un humanoide de ejemplo? Se perderán los huesos actuales.', () => { const x = beAsset(); x.skeleton = Forja.humanoid(x.w, x.h); BE.sel = 'cadera'; BE.anim = null; commit(); beRender(); }), false, null, 'star'],
      ['Esqueleto vacío (un hueso)', () => confirmDlg('¿Empezar con un solo hueso?', () => { const x = beAsset(); x.skeleton = { bones: [{ id: uid(), name: 'Raíz', parent: null, x: 0, y: 0, rot: -90, len: x.h * 0.4, th: x.w * 0.4, color: '#7ff7c4', z: 0, shape: 'rect' }], anims: [] }; BE.sel = x.skeleton.bones[0].id; BE.anim = null; commit(); beRender(); }), false, null, 'box']]) }, 'Plantillas'),
    el('button', { class: 'bdbtn play', onclick: () => { commit(); closeBoneEditor(true); play(P, typeof isUIScene === 'function' && isUIScene() ? startMapIdx() : sceneIdx); } }, jic('play', '#000'), 'Probar')));
  const main = el('div', { class: 'bdmain' });
  const left = el('div', { class: 'bnleft' }), right = el('div', { class: 'bnright' });
  const cv = el('canvas', { class: 'bdcv' });
  main.append(left, el('div', { class: 'bdcvwrap' }, cv, el('div', { class: 'bdhint' }, 'Arrastra la punta de un hueso para girarlo · arrastra el hueso para moverlo · rueda / dos dedos = zoom')), right);
  root.append(main);
  const anim = el('div', { class: 'bdanim' });
  root.append(anim);
  BE.cv = cv; BE.left = left; BE.right = right; BE.animEl = anim;
  beCanvasEvents(cv);
}
function beRender() {
  if (!BE) return; const a = beAsset(); if (!a || !a.skeleton) { closeBoneEditor(true); return; }
  const sk = a.skeleton; if (!sk.bones.some(b => b.id === BE.sel)) BE.sel = sk.bones[0] ? sk.bones[0].id : null;
  if (BE.anim && !sk.anims.some(x => x.id === BE.anim)) BE.anim = null;
  beLeft(); beRight(); beAnimBar();
}
// ---- lista de huesos (árbol) ----
function beLeft() {
  const sk = beSk(), L = BE.left; L.innerHTML = '';
  L.append(el('div', { class: 'bdh' }, 'Huesos'));
  const kids = (pid) => sk.bones.filter(b => (b.parent || null) === pid && (pid === null || sk.bones.some(p => p.id === pid)));
  const orphans = sk.bones.filter(b => b.parent && !sk.bones.some(p => p.id === b.parent));
  const list = el('div', { class: 'bdtree' });
  const add = (b, d) => { list.append(el('div', { class: 'bdrow' + (b.id === BE.sel ? ' on' : '') + (b.phys ? ' phys' : ''), style: 'padding-left:' + (8 + d * 14) + 'px', onclick: () => { BE.sel = b.id; beRender(); } },
    el('span', { class: 'bdsw', style: 'background:' + (b.color || '#ccc') }), b.name || 'Hueso')); kids(b.id).forEach(c => add(c, d + 1)); };
  kids(null).concat(orphans).forEach(b => add(b, 0));
  L.append(list);
  L.append(el('div', { class: 'bdlbtns' },
    el('button', { onclick: () => beAddBone(true) }, '+ Hijo'),
    el('button', { onclick: () => beAddBone(false) }, '+ Hermano'),
    el('button', { class: 'red', onclick: () => beDelBone() }, 'Borrar')));
}
function beAddBone(child) {
  const sk = beSk(), s = sk.bones.find(b => b.id === BE.sel);
  const n = { id: uid(), name: 'Hueso ' + (sk.bones.length + 1), parent: s ? (child ? s.id : s.parent) : null, x: s && child ? (+s.len || 10) : 0, y: 0, rot: child ? 0 : (s ? +s.rot + 30 : -90), len: s ? +s.len * 0.8 : 10, th: s ? +s.th : 5, color: s ? s.color : '#7ff7c4', z: s ? (+s.z || 0) + (child ? 0 : 1) : 0, shape: 'rect' };
  sk.bones.push(n); BE.sel = n.id; commit(); beRender();
}
function beDelBone() {
  const sk = beSk(); if (sk.bones.length <= 1) { toast('El esqueleto necesita al menos un hueso'); return; }
  const s = sk.bones.find(b => b.id === BE.sel); if (!s) return;
  confirmDlg('¿Borrar "' + s.name + '" y los huesos que cuelgan de él?', () => {
    const del = new Set([s.id]); let ch = true; while (ch) { ch = false; for (const b of sk.bones) if (b.parent && del.has(b.parent) && !del.has(b.id)) { del.add(b.id); ch = true; } }
    sk.bones = sk.bones.filter(b => !del.has(b.id)); sk.anims.forEach(an => del.forEach(id => { if (an.keys) delete an.keys[id]; }));
    BE.sel = sk.bones[0].id; commit(); beRender(); });
}
// ---- propiedades del hueso ----
function beSetPose(b, f) {
  // en una animación: crea / actualiza la clave del tiempo actual; en "Pose base": cambia el hueso
  const an = beAnim();
  if (!an) { Object.assign(b, f); return; }
  an.keys = an.keys || {}; const ks = an.keys[b.id] = an.keys[b.id] || [];
  const cur = beLoc()[b.id] || { rot: +b.rot || 0, x: +b.x || 0, y: +b.y || 0 };
  let k = ks.find(q => Math.abs(q.t - BE.t) < 0.005);
  if (!k) { k = { t: Math.round(BE.t * 100) / 100, rot: cur.rot, x: cur.x, y: cur.y }; ks.push(k); ks.sort((p, q) => p.t - q.t); }
  if (f.rot != null) k.rot = f.rot; if (f.x != null) k.x = f.x; if (f.y != null) k.y = f.y;
}
function beRight() {
  const R = BE.right; R.innerHTML = '';
  const sk = beSk(), b = sk.bones.find(x => x.id === BE.sel); if (!b) return;
  const an = beAnim(), cur = beLoc()[b.id] || { rot: 0, x: 0, y: 0 };
  const num = (label, get, set, step, unit) => frow(label, el('input', { type: 'number', step: step || 1, value: Math.round(get() * 100) / 100, onchange: (e) => { set(parseFloat(e.target.value) || 0); commit(); beRender(); } }), unit ? el('span', { class: 'unit' }, unit) : null);
  R.append(el('div', { class: 'bdh' }, an ? 'Hueso · clave en ' + BE.t.toFixed(2) + ' s' : 'Hueso (pose base)'));
  R.append(frow('Nombre', el('input', { type: 'text', value: b.name || '', onchange: (e) => { b.name = e.target.value; commit(); beRender(); } })));
  const parents = [['', '(ninguno: raíz)']].concat(sk.bones.filter(x => x.id !== b.id && !beIsDesc(sk, x.id, b.id)).map(x => [x.id, x.name]));
  R.append(frow('Padre', el('select', { onchange: (e) => { b.parent = e.target.value || null; commit(); beRender(); } }, ...parents.map(([v, l]) => el('option', { value: v, selected: (b.parent || '') === v }, l)))));
  R.append(num('Ángulo', () => cur.rot, (v) => beSetPose(b, { rot: v }), 1, '°'));
  R.append(num('Posición X', () => cur.x, (v) => beSetPose(b, { x: v }), 0.5));
  R.append(num('Posición Y', () => cur.y, (v) => beSetPose(b, { y: v }), 0.5));
  if (!an) {
    R.append(num('Longitud', () => +b.len || 10, (v) => b.len = Math.max(1, v), 0.5));
    R.append(num('Grosor', () => +b.th || 6, (v) => b.th = Math.max(0.5, v), 0.5));
    R.append(num('Capa (delante / detrás)', () => +b.z || 0, (v) => b.z = v, 1));
    R.append(el('div', { class: 'bdh' }, 'Pieza (lo que se dibuja)'));
    R.append(frow('Forma', sIn(b, 'shape', [['rect', 'Rectángulo'], ['circle', 'Círculo'], ['none', 'Nada (hueso invisible)']], () => { commit(); beRender(); })));
    R.append(frow('Color', el('input', { type: 'color', value: b.color || '#f2c094', oninput: (e) => { b.color = e.target.value; commitSoon(); } })));
    const img = b.img ? A(b.img) || P.assets.find(x => x.name === b.img) : null;
    R.append(frow('Imagen', el('button', { class: 'pickbtn', onclick: (e) => bePickImage(e.currentTarget, b) }, img ? img.name : 'Elegir…'), b.img ? el('button', { class: 'check', title: 'Quitar imagen', onclick: () => { b.img = null; commit(); beRender(); } }, '✕') : null));
    if (b.img || b.shape === 'circle' || b.shape === 'rect' || !b.shape) {
      R.append(num('Ancho de la pieza', () => +b.iw || +b.len || 10, (v) => b.iw = v, 0.5));
      R.append(num('Alto de la pieza', () => +b.ih || +b.th || 6, (v) => b.ih = v, 0.5));
      R.append(num('Desplazar pieza X', () => +b.ox || 0, (v) => b.ox = v, 0.5));
      R.append(num('Desplazar pieza Y', () => +b.oy || 0, (v) => b.oy = v, 0.5));
      if (b.img) R.append(num('Girar imagen', () => +b.irot || 0, (v) => b.irot = v, 5, '°'));
    }
    R.append(el('div', { class: 'bdh' }, 'Física del hueso'));
    R.append(frow('Cuelga y se balancea', el('button', { class: 'check', onclick: () => { b.phys = !b.phys; commit(); beRender(); } }, b.phys ? icon('check') : '')));
    if (b.phys) R.append(num('Rigidez', () => b.stiff == null ? 0.2 : +b.stiff, (v) => b.stiff = Math.max(0.02, Math.min(1, v)), 0.05, '0.02 a 1'));
    R.append(el('p', { class: 'note' }, 'Con "Cuelga y se balancea" el hueso se mueve solo con la gravedad y los movimientos (pelo, colas, capas, orejas). Al morir, si el componente tiene "Ragdoll al morir", todos los huesos caen con física.'));
  } else {
    R.append(el('button', { class: 'pickbtn', style: 'margin-top:8px', onclick: () => { beSetPose(b, {}); commit(); beRender(); } }, '◆ Guardar clave de este hueso aquí'));
    R.append(el('p', { class: 'note' }, 'En una animación, mover o girar un hueso crea una clave en el tiempo actual. Entre claves el movimiento se hace solo y suave.'));
  }
}
function beIsDesc(sk, id, anc) { let b = sk.bones.find(x => x.id === id), n = 0; while (b && b.parent && n++ < 99) { if (b.parent === anc) return true; b = sk.bones.find(x => x.id === b.parent); } return false; }
function bePickImage(anchor, b) {
  const items = [];
  CATS.forEach(([ck, cl]) => { const l = P.assets.filter(x => x.cat === ck && (x.image || (x.frames && x.frames.length))); if (!l.length) return; items.push({ cat: cl }); l.forEach(x => items.push([x.name, () => { b.img = x.id; b.iw = b.iw || +b.len; b.ih = b.ih || Math.max(+b.th, (+b.len) * x.h / Math.max(1, x.w)); commit(); beRender(); }])); });
  items.push({ cat: 'Nueva' }); items.push(['Dibujar una pieza nueva…', () => { const x = { id: uid(), cat: 'deco', name: 'Pieza ' + (P.assets.length + 1), team: 'neutral', frames: [new Array(256).fill('')], pxSize: 16, fps: 6, w: 32, h: 32, layer: 0, flip: true, shape: 'ninguna', color: '#ffffff', scripts: [], logics: [], comps: [] }; P.assets.push(x); b.img = x.id; commit(); openPainter(x.id); }]);
  showMenu(anchor, items);
}
// ---- barra de animaciones (línea de tiempo) ----
function beAnimBar() {
  const E = BE.animEl; E.innerHTML = '';
  const sk = beSk(), an = beAnim();
  const chips = el('div', { class: 'bdchips' });
  chips.append(el('button', { class: 'bdchip' + (!an ? ' on' : ''), onclick: () => { BE.anim = null; BE.play = false; BE.t = 0; beRender(); } }, 'Pose base'));
  sk.anims.forEach(x => chips.append(el('button', { class: 'bdchip' + (an === x ? ' on' : ''), onclick: () => { BE.anim = x.id; BE.t = 0; beRender(); } }, x.name)));
  chips.append(el('button', { class: 'bdchip add', onclick: () => askText('Nombre de la animación', 'animacion' + (sk.anims.length + 1), (n) => { const x = { id: uid(), name: n, len: 1, loop: true, keys: {} }; sk.anims.push(x); BE.anim = x.id; BE.t = 0; commit(); beRender(); }) }, '+ Nueva animación'));
  E.append(chips);
  if (!an) { E.append(el('p', { class: 'note', style: 'margin:6px 12px' }, 'Pose base: así queda el esqueleto cuando no hay animación. Elige o crea una animación para poner claves. Nombres que se usan solos: quieto, caminar, saltar, atacar.')); return; }
  const L = Math.max(0.05, +an.len || 1);
  const bar = el('div', { class: 'bdtl' });
  bar.append(el('button', { class: 'bdplay', title: 'Reproducir', onclick: () => { BE.play = !BE.play; BE.last = 0; beAnimBar(); } }, BE.play ? '⏸' : '▶'));
  const track = el('div', { class: 'bdtrack' });
  const range = el('input', { type: 'range', min: 0, max: L, step: 0.01, value: BE.t, oninput: (e) => { BE.t = parseFloat(e.target.value); BE.play = false; beRight(); tl.textContent = BE.t.toFixed(2) + ' s'; } });
  const marks = el('div', { class: 'bdmarks' });
  const ks = (an.keys || {})[BE.sel] || [];
  const allT = new Set(); Object.values(an.keys || {}).forEach(l => l.forEach(k => allT.add(k.t)));
  allT.forEach(t => marks.append(el('i', { class: 'all', style: 'left:' + (t / L * 100) + '%' })));
  ks.forEach(k => marks.append(el('i', { class: 'mine', title: k.t + ' s', style: 'left:' + (k.t / L * 100) + '%', onclick: () => { BE.t = k.t; BE.play = false; beRender(); } })));
  track.append(marks, range);
  const tl = el('span', { class: 'bdtime' }, BE.t.toFixed(2) + ' s');
  bar.append(track, tl);
  E.append(bar);
  const sel = sk.bones.find(b => b.id === BE.sel);
  E.append(el('div', { class: 'bdopts' },
    el('button', { onclick: () => { if (sel) { beSetPose(sel, {}); commit(); beRender(); } } }, '◆ Clave'),
    el('button', { onclick: () => { const l = (an.keys || {})[BE.sel]; if (!l) return; const i = l.findIndex(k => Math.abs(k.t - BE.t) < 0.005); if (i >= 0) { l.splice(i, 1); commit(); beRender(); } else toast('No hay clave de este hueso en este tiempo'); } }, '✕ Clave'),
    el('button', { onclick: () => { an.keys = an.keys || {}; sk.bones.forEach(b => beSetPose(b, {})); commit(); beRender(); } }, '◆ Clave a todos'),
    el('label', {}, 'Duración ', el('input', { type: 'number', step: 0.05, min: 0.05, value: L, onchange: (e) => { an.len = Math.max(0.05, parseFloat(e.target.value) || 1); commit(); beRender(); } }), ' s'),
    el('label', {}, el('input', { type: 'checkbox', checked: an.loop !== false, onchange: (e) => { an.loop = e.target.checked; commit(); } }), ' Repetir'),
    el('div', { class: 'grow' }),
    el('button', { onclick: () => askText('Renombrar animación', an.name, (n) => { renameAnimRefs(beAsset(), an.name, n); an.name = n; commit(); beRender(); }) }, 'Renombrar'),
    el('button', { onclick: () => { const c = clone(an); c.id = uid(); c.name = an.name + ' copia'; sk.anims.push(c); BE.anim = c.id; commit(); beRender(); } }, 'Duplicar'),
    el('button', { class: 'red', onclick: () => confirmDlg('¿Borrar la animación "' + an.name + '"?', () => { sk.anims.splice(sk.anims.indexOf(an), 1); BE.anim = null; commit(); beRender(); }) }, 'Borrar')));
}
function renameAnimRefs(a, old, n) { const c = getComp(a, 'Skeleton'); if (c) ['animIdle', 'animWalk', 'animJump', 'animAttack'].forEach(k => { if (c[k] === old) c[k] = n; }); }
// ---- lienzo ----
function beFit() {
  const a = beAsset(), cv = BE.cv, w = cv.clientWidth, h = cv.clientHeight;
  const k = Math.max(1, Math.min(w / (a.w * 2.6), h / (a.h * 2.2)));
  BE.view = { k, x: w / 2, y: h / 2 };
}
function beToWorld(px, py) { const v = BE.view; return { x: (px - v.x) / v.k, y: (py - v.y) / v.k }; }
function beLoop(ts) {
  if (!BE) return;
  const an = beAnim();
  if (BE.play && an) { if (!BE.last) BE.last = ts; const dt = Math.min(0.1, (ts - BE.last) / 1000); BE.last = ts; const L = Math.max(0.05, +an.len || 1); BE.t += dt; if (BE.t > L) BE.t = an.loop === false ? 0 : BE.t % L;
    const r = BE.animEl.querySelector('input[type=range]'); if (r) r.value = BE.t; const tl = BE.animEl.querySelector('.bdtime'); if (tl) tl.textContent = BE.t.toFixed(2) + ' s'; }
  beDraw();
  requestAnimationFrame(beLoop);
}
function beDraw() {
  const cv = BE.cv, a = beAsset(); if (!a || !cv.isConnected) return;
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  if (!BE.view || !BE.view.k) beFit();
  Forja.setAssetLookup((id) => A(id) || P.assets.find(x => x.name === id));
  const g = cv.getContext('2d'), v = BE.view;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#2b2b30'; g.fillRect(0, 0, w, h);
  // cuadrícula
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; const st = 8 * v.k;
  for (let x = ((v.x % st) + st) % st; x < w; x += st) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = ((v.y % st) + st) % st; y < h; y += st) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);
  // caja del objeto y suelo
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([3 / v.k, 3 / v.k]); g.lineWidth = 1 / v.k; g.strokeRect(-a.w / 2, -a.h / 2, a.w, a.h); g.setLineDash([]);
  g.strokeStyle = 'rgba(127,247,196,.5)'; g.beginPath(); g.moveTo(-a.w * 3, a.h / 2); g.lineTo(a.w * 3, a.h / 2); g.stroke();
  // imagen normal de fondo (referencia)
  if (a.image || (a.frames && a.frames.length)) { g.globalAlpha = 0.18; Forja.draw(g, Object.assign({}, a, { x: -a.w / 2, y: -a.h / 2, face: 1, comps: (a.comps || []).filter(c => c.type !== 'Skeleton'), angle: 0 }), { editor: true }); g.globalAlpha = 1; }
  const sk = a.skeleton, W = Forja.skelWorld(sk, beLoc());
  BE.W = W;
  Forja.drawSkeleton(g, sk, W, BE.t, { gizmo: true, sel: BE.sel, k: v.k });
}
function beHit(px, py) {
  const sk = beSk(), W = BE.W || {}, v = BE.view, p = beToWorld(px, py);
  let best = null, bd = 1e9;
  for (const b of Forja.boneOrder(sk).slice().reverse()) { const w = W[b.id]; if (!w) continue; const len = +b.len || 10;
    const tx = w.x + Math.cos(w.a) * len, ty = w.y + Math.sin(w.a) * len;
    const dt = Math.hypot(p.x - tx, p.y - ty) * v.k;
    if (dt < 12 && dt < bd) { bd = dt; best = { b, mode: 'rot' }; continue; }
    const ux = Math.cos(w.a), uy = Math.sin(w.a), rx = p.x - w.x, ry = p.y - w.y, along = rx * ux + ry * uy, perp = Math.abs(-rx * uy + ry * ux);
    if (along > -3 / v.k && along < len && perp * v.k < Math.max(8, (+b.th || 6) * v.k / 2)) { const d = perp * v.k + 5; if (d < bd) { bd = d; best = { b, mode: 'move' }; } }
  }
  return best;
}
function beCanvasEvents(cv) {
  const pts = new Map(); let op = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); hideMenu();
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; pts.set(e.pointerId, { x: px, y: py });
    if (pts.size === 2) { const [p1, p2] = [...pts.values()]; op = { mode: 'pinch', d: Math.hypot(p1.x - p2.x, p1.y - p2.y), k: BE.view.k, vx: BE.view.x, vy: BE.view.y, mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 }; return; }
    const h = e.button === 1 || e.button === 2 ? null : beHit(px, py);
    if (h) { BE.sel = h.b.id; BE.play = false; const W = BE.W, w = W[h.b.id], p = beToWorld(px, py); op = { mode: h.mode, b: h.b, gx: p.x - w.x, gy: p.y - w.y, changed: false }; beRender(); }
    else op = { mode: 'pan', sx: px, sy: py, vx: BE.view.x, vy: BE.view.y };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !op) return;
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; pts.set(e.pointerId, { x: px, y: py });
    if (op.mode === 'pinch' && pts.size >= 2) { const [p1, p2] = [...pts.values()]; const k = Math.max(0.5, Math.min(60, op.k * Math.hypot(p1.x - p2.x, p1.y - p2.y) / op.d)); BE.view.x = op.mx - (op.mx - op.vx) * k / op.k; BE.view.y = op.my - (op.my - op.vy) * k / op.k; BE.view.k = k; return; }
    if (op.mode === 'pan') { BE.view.x = op.vx + px - op.sx; BE.view.y = op.vy + py - op.sy; return; }
    const sk = beSk(), b = op.b, W = BE.W, w = W[b.id], par = b.parent ? W[b.parent] : null, pa = par ? par.a : 0, p = beToWorld(px, py);
    if (op.mode === 'rot') { let ang = Math.atan2(p.y - w.y, p.x - w.x) - pa; let deg = ang * 180 / Math.PI; if (!e.shiftKey) deg = Math.round(deg); else deg = Math.round(deg / 15) * 15; beSetPose(b, { rot: deg }); }
    else { const nx = p.x - op.gx, ny = p.y - op.gy; let lx = nx, ly = ny;
      if (par) { const c = Math.cos(-par.a), s = Math.sin(-par.a), dx = nx - par.x, dy = ny - par.y; lx = dx * c - dy * s; ly = dx * s + dy * c; }
      beSetPose(b, { x: Math.round(lx * 4) / 4, y: Math.round(ly * 4) / 4 }); }
    op.changed = true; void sk;
    BE.W = Forja.skelWorld(beSk(), beLoc());
  });
  const end = (e) => { pts.delete(e.pointerId); if (!pts.size) { if (op && op.changed) { commit(); beRight(); beAnimBar(); } op = null; } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, v = BE.view;
    const k = Math.max(0.5, Math.min(60, v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); v.x = mx - (mx - v.x) * k / v.k; v.y = my - (my - v.y) * k / v.k; v.k = k; }, { passive: false });
}
window.addEventListener('keydown', (e) => {
  if (!BE) return;
  if (e.key === 'Escape') { closeBoneEditor(); e.stopImmediatePropagation(); }
  else if (e.key === ' ' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && beAnim()) { e.preventDefault(); BE.play = !BE.play; BE.last = 0; beAnimBar(); }
}, true);
