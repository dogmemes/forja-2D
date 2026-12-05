// Forja 2D — tablero de mapas del juego
// Lienzo azul que se arrastra, con las celdas de mapa colocadas libremente (se pueden mover).
'use strict';

function sceneThumb(p, s) {
  try {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d');
    if (s.kind === 'ui') {
      g.fillStyle = '#1c1c1e'; g.fillRect(0, 0, 320, 180);
      const m = p.scenes[startMapIdx(p)];
      if (m && m !== s) { const k = 320 / m.viewW, cs = sceneCamStart(p, m); g.save(); g.globalAlpha = 0.35; g.setTransform(k, 0, 0, k, -cs.x * k, -cs.y * k); renderSceneTo(g, p, m, cs.x, cs.y, m.viewW, m.viewH, 0); g.restore(); }
      g.save(); g.scale(320 / s.viewW, 180 / s.viewH); renderSceneTo(g, p, s, 0, 0, s.viewW, s.viewH, 0); g.restore();
    } else {
      const k = 320 / s.viewW, cs = sceneCamStart(p, s);
      g.setTransform(k, 0, 0, k, -cs.x * k, -cs.y * k);
      renderSceneTo(g, p, s, cs.x, cs.y, s.viewW, s.viewH, 0);
    }
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return ''; }
}

function showBoard() {
  $('#board').hidden = false;
  renderBoard();
  preloadAllSceneImages().then(() => { if (!$('#board').hidden) renderBoard(); });
}
function preloadAllSceneImages() {
  const srcs = new Set();
  P.scenes.forEach(s => { const ids = new Set(Object.values(s.tiles || {}).concat((s.objects || []).map(o => o.asset))); P.assets.forEach(a => { if (a.image && ids.has(a.id)) srcs.add(a.image); }); });
  return Promise.all([...srcs].map(src => new Promise(ok => { if (Forja.getImg(src)) return ok(); const r = new Image(); r.onload = r.onerror = () => ok(); r.src = Forja.resolveSrc(src); setTimeout(ok, 2500); })));
}
// medidas del diseño (unidades de 750x1334)
const BD = { cw: 268, ch: 168, W: 2048, H: 1024 };
let bdView = null; // { x, y, k }  desplazamiento y zoom del tablero
function bdScale() { return window.innerWidth >= 900 ? 0.8 : 0.55; }
function cellXY(s, i) {
  if (s.bx == null) { const n = P.scenes.indexOf(s); s.bx = 60 + (n % 5) * 320; s.by = 60 + Math.floor(n / 5) * 220; }
  return { x: s.bx, y: s.by };
}
function renderBoard() {
  const b = $('#board');
  b.innerHTML = '';
  const start = startMapIdx();
  if (!bdView) bdView = { x: 16, y: 70, k: bdScale() };
  // contenido azul (content 2048x1024 #65cbef de EditGameScene)
  let W = BD.W, H = BD.H;
  P.scenes.forEach((s, i) => { const p = cellXY(s, i); W = Math.max(W, p.x + BD.cw + 80); H = Math.max(H, p.y + BD.ch + 80); });
  const world = el('div', { class: 'bdworld', style: `width:${W}px;height:${H}px` });
  const applyView = () => { world.style.transform = `translate(${bdView.x}px,${bdView.y}px) scale(${bdView.k})`; };
  applyView();
  P.scenes.forEach((s, i) => world.append(worldCell(s, i, i === start)));
  const vp = el('div', { class: 'bdview' }, world);
  // arrastrar el fondo = mover el tablero · rueda / pellizco = zoom
  const pts = new Map(); let pan = null;
  vp.addEventListener('pointerdown', (e) => { if (e.target.closest('.wcell,.wcmenu')) return; hideWorldMenu(); vp.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) pan = { sx: e.clientX, sy: e.clientY, x: bdView.x, y: bdView.y };
    else if (pts.size === 2) { const [a, c] = [...pts.values()]; pan = { pinch: true, d: Math.hypot(a.x - c.x, a.y - c.y), k: bdView.k, mx: (a.x + c.x) / 2, my: (a.y + c.y) / 2, x: bdView.x, y: bdView.y }; } });
  vp.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId) || !pan) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pan.pinch && pts.size >= 2) { const [a, c] = [...pts.values()]; const k = Math.max(0.25, Math.min(1.6, pan.k * Math.hypot(a.x - c.x, a.y - c.y) / pan.d)); bdView.x = pan.mx - (pan.mx - pan.x) * k / pan.k; bdView.y = pan.my - (pan.my - pan.y) * k / pan.k; bdView.k = k; }
    else if (!pan.pinch) { bdView.x = pan.x + e.clientX - pan.sx; bdView.y = pan.y + e.clientY - pan.sy; }
    applyView(); });
  const up = (e) => { pts.delete(e.pointerId); if (!pts.size) pan = null; };
  vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
  vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = vp.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (e.ctrlKey || (!e.shiftKey && !e.deltaX)) { const k = Math.max(0.25, Math.min(1.6, bdView.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); bdView.x = mx - (mx - bdView.x) * k / bdView.k; bdView.y = my - (my - bdView.y) * k / bdView.k; bdView.k = k; }
    else { bdView.x -= e.deltaX; bdView.y -= e.deltaY; } applyView(); }, { passive: false });
  b.append(vp);
  // UI fija: leftTop (volver + nombre), btns (Ajustes, Probar), leftLayout (Eliminar juego), rightLayout (Nuevo mapa)
  b.append(el('div', { class: 'jtopl' }, jback(closeGame, 'Volver a Mis juegos'),
    el('div', { class: 'jname', title: 'Renombrar juego', onclick: () => askText('Nombre del juego', P.name, (n) => { P.name = n; commit(); renderBoard(); }) }, P.name)));
  b.append(jcol(jbtn('set', 'Ajustes', () => { showDrawer('sceneDlg'); renderGameDlg(); }), jbtn('play', 'Probar', () => { commit(); play(P, start); })));
  b.append(el('div', { class: 'bdleft' }, el('button', { class: 'jwide pink', onclick: () => confirmDlg('¿Confirmas la eliminación de "' + P.name + '"? No se puede deshacer.', () => { const id = P.id; P = null; Store.remove(id); $('#board').hidden = true; $('#home').hidden = false; renderHome(); }) }, jic('x', '#000'), el('span', {}, 'Eliminar juego'))));
  b.append(el('div', { class: 'bdright' }, el('button', { class: 'jwide green', onclick: () => createWorldDialog() }, jic('newmap'), el('span', {}, 'Nuevo mapa'))));
}
const TYPE_LBL = (s) => s.kind === 'ui' ? 'Interfaz' : (s.mode === 'rpg' ? 'RPG' : 'Plataformas');
function worldCell(s, i, isStart) {
  const p = cellXY(s, i);
  const c = el('div', { class: 'wcell' + (s.kind === 'ui' ? ' ui' : ''), style: `left:${p.x}px;top:${p.y}px` },
    el('div', { class: 'wthumb', style: `background-image:url(${sceneThumb(P, s)})` }),
    el('div', { class: 'wtype' }, icon(s.kind === 'ui' ? 'uiworld' : (s.mode === 'rpg' ? 'map_rpg' : 'map_platform')), TYPE_LBL(s)),
    el('div', { class: 'wsize' }, s.kind === 'ui' ? (s.showOnStart ? 'Al empezar' : '') : s.cols + '×' + s.rows),
    el('div', { class: 'wname' }, s.name),
    isStart ? el('div', { class: 'wflag' }, 'Mapa inicial') : null,
    el('button', { class: 'wmenu', title: 'Opciones', onclick: (e) => { e.stopPropagation(); worldMenu(c, i); } }, jic('set', '#000')));
  // tocar = abrir · arrastrar = mover la celda por el tablero
  let d = null;
  c.addEventListener('pointerdown', (e) => { if (e.target.closest('.wmenu')) return; e.stopPropagation(); hideWorldMenu(); c.setPointerCapture(e.pointerId); d = { sx: e.clientX, sy: e.clientY, x: s.bx, y: s.by, moved: false }; c.classList.add('press'); });
  c.addEventListener('pointermove', (e) => { if (!d) return; const dx = (e.clientX - d.sx) / bdView.k, dy = (e.clientY - d.sy) / bdView.k;
    if (!d.moved && Math.hypot(dx, dy) * bdView.k > 8) { d.moved = true; c.classList.remove('press'); c.classList.add('drag'); }
    if (d.moved) { s.bx = Math.max(0, Math.round(d.x + dx)); s.by = Math.max(0, Math.round(d.y + dy)); c.style.left = s.bx + 'px'; c.style.top = s.by + 'px'; } });
  const up = (e) => { if (!d) return; c.classList.remove('press', 'drag'); const moved = d.moved; d = null; if (e.type === 'pointercancel') return; if (moved) { commit(); renderBoard(); } else { playClick(); openMap(i); } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('contextmenu', (e) => { e.preventDefault(); worldMenu(c, i); });
  return c;
}
function playClick() { try { if (typeof uiSound === 'function') uiSound(); } catch (e) { } }
function hideWorldMenu() { document.querySelectorAll('.wcmenu').forEach(m => m.remove()); }
// WorldCellMenu: columna de botones de colores junto a la celda
function worldMenu(anchor, i) {
  hideWorldMenu(); hideMenu();
  const s = P.scenes[i], isStart = i === startMapIdx();
  const B = (cls, label, fn) => el('button', { class: 'wcb ' + cls, onclick: (e) => { e.stopPropagation(); hideWorldMenu(); fn(); } }, label);
  const m = el('div', { class: 'wcmenu' });
  if (s.kind !== 'ui' && !isStart) m.append(B('green', 'Fijar como mapa inicial', () => { const [x] = P.scenes.splice(i, 1); P.scenes.unshift(x); commit(); renderBoard(); toast('✓ "' + x.name + '" es el mapa inicial'); }));
  if (s.kind === 'ui') m.append(B('green', s.showOnStart ? 'No mostrar al empezar' : 'Mostrar al empezar', () => { s.showOnStart = !s.showOnStart; commit(); renderBoard(); }));
  m.append(B('blue', 'Copiar mapa', () => { const d = clone(s); d.id = uid(); d.name = s.name + ' copia'; d.objects.forEach(o => o.id = uid()); d.bx = (s.bx || 0) + 40; d.by = (s.by || 0) + 40; P.scenes.splice(i + 1, 0, d); commit(); renderBoard(); }));
  m.append(B('blue', 'Renombrar', () => askText('Renombrar', s.name, (n) => { renameScene(s, n); commit(); renderBoard(); })));
  const nMaps = P.scenes.filter(x => x.kind !== 'ui').length;
  if (s.kind === 'ui' || nMaps > 1) m.append(B('pink', 'Eliminar mapa', () => confirmDlg('¿Confirmas la eliminación de este mapa?', () => { P.scenes.splice(i, 1); commit(); renderBoard(); })));
  document.body.append(m);
  const r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect();
  let x = r.right + 6, y = r.top;
  if (x + mr.width > innerWidth - 6) x = Math.max(6, r.left - mr.width - 6);
  if (y + mr.height > innerHeight - 6) y = Math.max(6, innerHeight - mr.height - 6);
  m.style.left = x + 'px'; m.style.top = y + 'px';
  animIn(m, 'pop');
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!e.target.closest('.wcmenu')) { hideWorldMenu(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
}
function renameScene(s, n) {
  const old = s.name; s.name = n;
  // actualizar referencias en scripts (Cambiar de mapa / Abrir interfaz)
  const fix = (o) => { if (Array.isArray(o)) o.forEach(fix); else if (o && typeof o === 'object') { if ((o.fn === 'System.scene' || o.fn === 'System.openUI' || o.fn === 'System.closeUI') && o.args && o.args[0] && o.args[0].v === old) o.args[0].v = n; Object.values(o).forEach(fix); } };
  fix(P.assets);
}
// CreateWorldTypePanel: Plataformas / RPG (+ Interfaz)
function createWorldDialog(uiOnly) {
  const dlg = openDialog('Nuevo mapa');
  const inp = el('input', { type: 'text', class: 'askin', value: 'Mapa ' + (P.scenes.length + 1) });
  const make = (kind) => {
    const name = inp.value.trim() || 'Mapa';
    closeDialog(dlg);
    const s = kind === 'ui' ? blankUIScene(name) : blankScene(name, kind);
    const m0 = P.scenes[startMapIdx()]; if (m0) { s.viewW = m0.viewW; s.viewH = m0.viewH; }
    // colocarla en un hueco visible del tablero
    if (bdView) { s.bx = Math.max(20, Math.round((innerWidth / 2 - bdView.x) / bdView.k - BD.cw / 2)); s.by = Math.max(20, Math.round((innerHeight / 2 - bdView.y) / bdView.k - BD.ch / 2)); }
    P.scenes.push(s); commit(); renderBoard();
    openMap(P.scenes.length - 1);
  };
  dlg.body.append(el('div', { class: 'note', style: 'font-size:15px;margin:0 2px 6px' }, 'Nombre'), inp);
  const types = el('div', { class: 'wtypes' });
  if (!uiOnly) {
    types.append(el('button', { class: 'wtypebtn', onclick: () => make('plataformas') }, icon('map_platform'), el('b', {}, 'Plataformas'), el('span', {}, 'Con gravedad y saltos')));
    types.append(el('button', { class: 'wtypebtn', onclick: () => make('rpg') }, icon('map_rpg'), el('b', {}, 'RPG'), el('span', {}, 'Vista desde arriba, 4 direcciones')));
  }
  types.append(el('button', { class: 'wtypebtn ui', onclick: () => make('ui') }, icon('uiworld'), el('b', {}, 'Interfaz'), el('span', {}, 'Botones, textos, barras, joystick…')));
  dlg.body.append(types);
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
}

// ajustes del juego (desde el tablero)
function renderGameDlg() {
  const b = $('#sceneBody'); b.innerHTML = '';
  b.append(el('div', { class: 'ihead' }, el('div', { class: 'ititle', style: 'text-align:left' }, el('div', { class: 't1' }, 'Juego'), el('div', { class: 't2' }, P.name)),
    el('button', { class: 'x', style: 'background:#333336;border:2px solid #000;border-radius:12px;width:44px;height:44px;color:#fff', onclick: closeDrawers }, icon('close'))));
  b.append(...sec('game', 'Juego',
    frow('Nombre del juego', tIn(P, 'name', () => { const n = document.querySelector('.jname'); if (n) n.textContent = P.name; })),
    frow('Controles táctiles', sIn(P, 'touch', [['auto', 'Automático'], ['siempre', 'Siempre'], ['nunca', 'Nunca']])),
    frow('Orientación (celular)', sIn(P, 'orientation', [['horizontal', 'Horizontal'], ['vertical', 'Vertical']]))));
  b.append(...varsSection());
  b.append(...netSection());
  b.append(...exportSection());
}
