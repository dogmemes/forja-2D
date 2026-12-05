// Forja 2D v2 - editor estilo "Mis juegos" + panel de recursos
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const clone = (o) => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 10);
const CELL = Forja.CELL;

// ================= bloques =================
const KEYS = [['ArrowLeft', '← Izquierda'], ['ArrowRight', '→ Derecha'], ['ArrowUp', '↑ Arriba'], ['ArrowDown', '↓ Abajo'], ['Space', 'Botón A / Espacio'], ['KeyX', 'Botón B / X'], ['Enter', 'Enter']]
  .concat('ABCDEFGHIJKLMNOPQRSTUVWYZ'.split('').map(c => ['Key' + c, c])).concat('0123456789'.split('').map(c => ['Digit' + c, c]));
const SOUNDS = [['salto', 'Salto'], ['moneda', 'Moneda'], ['golpe', 'Golpe'], ['explosion', 'Explosión'], ['disparo', 'Disparo'], ['poder', 'Poder'], ['ganar', 'Ganar'], ['perder', 'Perder'], ['clic', 'Clic']];
const OPS = ['=', '!=', '>', '<', '>=', '<='];
const EVENTS = {
  inicio: { label: 'Al empezar', p: [] },
  tecla_mantener: { label: 'Mientras mantengo', p: [['key', 'ArrowRight']] },
  tecla_pulsar: { label: 'Al pulsar', p: [['key', 'Space']] },
  cada_frame: { label: 'Siempre', p: [] },
  choque: { label: 'Al chocar con', p: [['target', 'jugador']] },
  clic: { label: 'Al tocarme', p: [] },
  cada_seg: { label: 'Cada', p: [['num', 1, 'seg']] },
  salir_mundo: { label: 'Al caer del mundo', p: [] }
};
const ACTIONS = {
  mover: { cat: 'Movimiento', label: 'Mover', p: [['num', 240, 'x/s'], ['num', 0, 'y/s']] },
  velocidad: { cat: 'Movimiento', label: 'Velocidad', p: [['num', 0, 'x'], ['num', 0, 'y']] },
  saltar: { cat: 'Movimiento', label: 'Saltar', p: [['num', 620, 'fuerza']] },
  dar_vuelta: { cat: 'Movimiento', label: 'Dar la vuelta', p: [] },
  ir_a: { cat: 'Movimiento', label: 'Ir a', p: [['num', 0, 'x'], ['num', 0, 'y']] },
  girar: { cat: 'Movimiento', label: 'Girar', p: [['num', 180, '°/s']] },
  crear: { cat: 'Actores', label: 'Crear', p: [['asset', ''], ['num', 500, 'vel x'], ['num', 0, 'vel y']] },
  destruir: { cat: 'Actores', label: 'Destruirme', p: [] },
  destruir_otro: { cat: 'Actores', label: 'Destruir al otro', p: [] },
  empujar_otro: { cat: 'Actores', label: 'Empujar al otro', p: [['num', 0, 'x'], ['num', -800, 'y']] },
  ocultar: { cat: 'Apariencia', label: 'Ocultarme', p: [] },
  mostrar: { cat: 'Apariencia', label: 'Mostrarme', p: [] },
  decir: { cat: 'Apariencia', label: 'Decir', p: [['str', '¡Hola!'], ['num', 2, 'seg']] },
  sonido: { cat: 'Apariencia', label: 'Sonido', p: [['sound', 'salto']] },
  var_sumar: { cat: 'Variables', label: 'Sumar a', p: [['var', ''], ['num', 1, '']] },
  var_poner: { cat: 'Variables', label: 'Poner', p: [['var', ''], ['num', 0, '']] },
  si_var: { cat: 'Condiciones', label: 'Seguir solo si', p: [['var', ''], ['op', '>='], ['num', 10, '']] },
  si_tocando: { cat: 'Condiciones', label: 'Seguir solo si toco', p: [['target', 'suelo']] },
  escena: { cat: 'Juego', label: 'Ir a escena', p: [['scene', '']] },
  reiniciar: { cat: 'Juego', label: 'Reiniciar', p: [] },
  ganar: { cat: 'Juego', label: 'Ganar', p: [['str', '¡Ganaste!']] },
  perder: { cat: 'Juego', label: 'Perder', p: [['str', 'Perdiste']] }
};
const CAT_COLORS = { Movimiento: '#3d8bfd', Actores: '#e8673c', Apariencia: '#16b98a', Variables: '#e84393', Condiciones: '#9b59e6', Juego: '#d63a3a' };
const CATS = [['tile', 'Tile'], ['deco', 'Deco'], ['actor', 'Actor'], ['prop', 'Prop'], ['item', 'Item'], ['weapon', 'Weapon'], ['ui', 'UI']];
// en una interfaz se usa todo igual que en el mapa (menos los tiles): botones/textos de UI y también decoración, personajes, objetos… fijos a la cámara
const sheetCats = () => (P && S() && S().kind === 'ui') ? [['ui', 'UI']].concat(CATS.filter(c => c[0] !== 'ui' && c[0] !== 'tile')) : CATS.filter(c => c[0] !== 'ui');
const isUIScene = () => !!(P && S() && S().kind === 'ui');
const TEAMS = [['neutral', 'Neutral', '#c8c8d0'], ['npc', 'NPC', '#66f7c9'], ['jugador', 'Jugador', '#6fb8ff'], ['enemigo', 'Enemigo', '#ff7a7a']];
const LAYER = { tile: 0, deco: -1, prop: 1, item: 2, actor: 3, weapon: 4 };

// ================= almacenamiento =================
const Store = {
  index() { try { return JSON.parse(localStorage.getItem('forja_index') || '[]'); } catch (e) { return []; } },
  setIndex(l) { try { localStorage.setItem('forja_index', JSON.stringify(l)); } catch (e) { toast('No hay espacio para guardar'); } },
  load(id) { try { return JSON.parse(localStorage.getItem('forja_game_' + id)); } catch (e) { return null; } },
  save(p, thumb) {
    p.updated = Date.now();
    try { localStorage.setItem('forja_game_' + p.id, JSON.stringify(p)); } catch (e) { toast('⚠ Sin espacio: exporta tu juego como .forja'); return; }
    const l = this.index(), i = l.findIndex(g => g.id === p.id);
    const meta = Object.assign({}, i >= 0 ? l[i] : {}, { id: p.id, name: p.name, updated: p.updated, thumb: thumb || (i >= 0 ? l[i].thumb : '') });
    if (i >= 0) l[i] = meta; else l.push(meta);
    this.setIndex(l);
    if (typeof diskSaveSoon === 'function') diskSaveSoon(p.id);   // su carpeta en el PC (hub.js)
  },
  remove(id) {
    const m = this.index().find(g => g.id === id);
    // la carpeta del proyecto va a la papelera (se puede recuperar)
    if (m && m.dir && window.api && window.api.proj) window.api.proj.trash(m.dir);
    localStorage.removeItem('forja_game_' + id); this.setIndex(this.index().filter(g => g.id !== id));
  }
};

// ================= sonidos y músicas propios =================
// Los archivos de audio pesan mucho para localStorage: se guardan en IndexedDB y en memoria (CUSTOM_SOUNDS).
var CUSTOM_SOUNDS = {};
const SoundDB = {
  db() { if (this._db) return this._db; this._db = new Promise((ok, no) => { const r = indexedDB.open('forja_snd', 1); r.onupgradeneeded = () => r.result.createObjectStore('snd'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); return this._db; },
  async put(id, data) { const d = await this.db(); return new Promise((ok, no) => { const t = d.transaction('snd', 'readwrite'); t.objectStore('snd').put(data, id); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async get(id) { const d = await this.db(); return new Promise((ok) => { const r = d.transaction('snd').objectStore('snd').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); }
};
// proyecto que se está editando y cómo guardarlo
function sndProj() { return P; }
function sndCommit() { commit(); }
async function soundsLoad(p) { for (const s of (p && p.sounds) || []) if (!CUSTOM_SOUNDS[s.id]) { try { const d = await SoundDB.get(s.id); if (d) CUSTOM_SOUNDS[s.id] = d; } catch (e) { } } }
// para exportar un .forja con sus sonidos adentro
async function projectWithSounds(p) { await soundsLoad(p); const o = Object.assign({}, p); if ((p.sounds || []).length) { o._soundData = {}; p.sounds.forEach(s => { if (CUSTOM_SOUNDS[s.id]) o._soundData[s.id] = CUSTOM_SOUNDS[s.id]; }); } return o; }
async function importSoundData(p) { const d = p._soundData; delete p._soundData; if (!d) return; for (const id in d) { CUSTOM_SOUNDS[id] = d[id]; try { await SoundDB.put(id, d[id]); } catch (e) { } } }
function customSoundsEmbed(p) { const out = {}; (p.sounds || []).forEach(s => { if (CUSTOM_SOUNDS[s.id]) out[s.id] = CUSTOM_SOUNDS[s.id]; }); return Object.keys(out).length ? 'var CUSTOM_SOUNDS=' + JSON.stringify(out) + ';\n' : ''; }
function importSoundFile(cb) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'audio/*,.mp3,.ogg,.wav,.m4a';
  f.onchange = () => { const file = f.files[0]; if (!file) return; if (file.size > 25e6) { toast('El archivo es muy grande (máximo 25 MB)'); return; }
    const r = new FileReader(); r.onload = async () => { const id = 'cs_' + uid(), name = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Sonido';
      CUSTOM_SOUNDS[id] = r.result; try { await SoundDB.put(id, r.result); } catch (e) { toast('No se pudo guardar el sonido'); return; }
      const pp = sndProj(); pp.sounds = pp.sounds || []; pp.sounds.push({ id, name }); sndCommit(); toast('✓ Sonido importado: ' + name); cb && cb(id); }; r.readAsDataURL(file); };
  f.click();
}

// ================= proyectos =================
function blankScene(name, mode) { return { id: uid(), kind: 'map', mode: mode || 'plataformas', name: name || 'Escena 1', bg: '#4fe0fa', cols: 60, rows: mode === 'rpg' ? 40 : 16, gravity: mode === 'rpg' ? 0 : 1800, viewW: 640, viewH: 360, tiles: {}, objects: [] }; }
function blankUIScene(name) { return { id: uid(), kind: 'ui', name: name || 'Interfaz 1', bg: 'transparent', cols: 20, rows: 12, gravity: 0, viewW: 640, viewH: 360, tiles: {}, objects: [], showOnStart: false, dim: 0 }; }
function startMapIdx(p) { const k = (p || P).scenes.findIndex(s => s.kind !== 'ui'); return k < 0 ? 0 : k; }
function newProject(name, withSample) {
  const P = { format: 'forja2d', version: 2, id: uid(), name: name || 'Mi juego', touch: 'auto',
    vars: [{ name: 'puntos', value: 0, show: true }, { name: 'llaves', value: 0, show: false }],
    assets: ForjaDefaultAssets(), scenes: [blankScene(withSample ? 'Nivel 1' : 'Escena 1')] };
  const s = P.scenes[0];
  if (withSample) {
    s.cols = 60;
    const T = (c, r, id) => s.tiles[c + ',' + r] = 'def_' + id;
    const O = (id, c, r, face) => { const a = P.assets.find(x => x.id === 'def_' + id); if (!a) return; s.objects.push({ id: uid(), asset: a.id, x: c * CELL + (CELL - a.w) / 2, y: (r + 1) * CELL - a.h, face: face || 1 }); };
    for (let c = 0; c < 60; c++) {
      if (c >= 24 && c <= 26) continue;
      T(c, 13, 'pasto'); T(c, 14, 'tierra'); T(c, 15, 'tierra');
    }
    for (let c = 10; c <= 14; c++) T(c, 9, 'ladrillo');
    for (let c = 30; c <= 33; c++) T(c, 8, 'ladrillo');
    for (let r = 11; r <= 12; r++) { T(42, r, 'ladrillo'); T(43, r, 'ladrillo'); }
    for (let c = 10; c <= 14; c++) O('moneda', c, 8);
    for (let c = 30; c <= 33; c++) O('moneda', c, 7);
    O('corazon', 43, 10);
    O('heroe', 3, 12); O('aldeano', 7, 12, -1);
    O('slime', 20, 12); O('slime', 48, 12); O('murcielago', 36, 6);
    O('bandera', 57, 12);
    [2, 17, 38, 52].forEach(c => O('arbusto', c, 12));
    [[4, 2], [16, 1], [28, 3], [44, 1], [54, 2]].forEach(([c, r]) => O('nube', c, r));
  }
  P.assets.forEach(a => upgradeAsset(a));
  ensureUILibrary(P);
  return P;
}
function migrate(p) {
  p.vars = p.vars || []; p.teams = p.teams || []; p.assets = p.assets || []; p.touch = p.touch || 'auto';
  p.scenes.forEach(s => { s.tiles = s.tiles || {}; s.objects = s.objects || []; s.cols = s.cols || 60; s.rows = s.rows || 16; });
  if (!p.id) p.id = uid();
  if (typeof upgradeAsset === 'function') { p.assets.forEach(a => upgradeAsset(a)); ensureUILibrary(p); }
  p.scenes.forEach(s => { if (!s.kind) s.kind = 'map'; if (!s.mode && s.kind === 'map') s.mode = 'plataformas'; });
  return p;
}

// ================= pantalla Mis juegos =================
function fmtDate(t) { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
// (la pantalla de proyectos, renderHome(), está en hub.js)
// diálogo de confirmación (reemplaza confirm(), que no funciona bien en Electron/Android)
function confirmDlg(msg, yes, okLabel) {
  const dlg = openDialog('Aviso');
  dlg.body.append(el('div', { class: 'cfmsg' }, msg), el('div', { class: 'cfbtns' },
    el('button', { class: 'cfno', onclick: () => closeDialog(dlg) }, 'Cancelar'),
    el('button', { class: 'cfyes', onclick: () => { closeDialog(dlg); yes(); } }, okLabel || 'Confirmar')));
  return dlg;
}
function askText(title, def, cb, okLabel) {
  const dlg = openDialog(title);
  const inp = el('input', { type: 'text', class: 'askin', value: def || '' });
  const ok = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } closeDialog(dlg); cb(v); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') closeDialog(dlg); });
  dlg.body.append(inp, el('div', { class: 'dlgfoot', style: 'background:none;padding:14px 0 4px' }, el('button', { class: 'okbtn', onclick: ok }, okLabel || 'Ok')));
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
  return dlg;
}
// (Nuevo proyecto: newProjectScreen() en hub.js)
function gameMenu(anchor, m) {
  showMenu(anchor, [
    ['Renombrar', () => { const p = Store.load(m.id); askText('Renombrar juego', p.name, (n) => { p.name = n; Store.save(p); renderHome(); }); }, false, null, 'pencil'],
    ['Duplicar', () => { const p = Store.load(m.id); p.id = uid(); p.name += ' (copia)'; Store.save(p, m.thumb); if (m.cover) setCover(p.id, m.cover); renderHome(); }, false, null, 'copy'],
    ['Cambiar portada…', () => pickCover((u) => setCover(m.id, u)), false, null, 'image'],
    m.cover ? ['Quitar portada (usar captura)', () => setCover(m.id, ''), false, null, 'image'] : null,
    (window.api && window.api.proj) ? ['Abrir carpeta del proyecto', () => openProjectFolder(m), false, null, 'folder'] : null,
    ['Exportar proyecto (.forja)', async () => { const p = await projectWithSounds(Store.load(m.id)); saveFile(p.name + '.forja', JSON.stringify(p), 'application/json', 'forja'); }, false, null, 'save'],
    ['Exportar a Windows (.exe)', () => { const p = Store.load(m.id); exportExe(migrate(p)); }, false, null, 'box'],
    ['Exportar como APK (Android)', () => { const p = Store.load(m.id); exportApk(migrate(p)); }, false, null, 'box'],
    ['Exportar para Android, Mac, Linux y Windows', () => { const p = Store.load(m.id); exportAndroid(migrate(p)); }, false, null, 'box'],
    ['Exportar como página (.html)', () => { const p = Store.load(m.id); exportGame(migrate(p)); }, false, null, 'box'],
    ['Borrar', () => confirmDlg('¿Borrar "' + m.name + '" para siempre?', () => { Store.remove(m.id); renderHome(); }), true, null, 'trash']
  ]);
}
// (Importar .forja: importForja() en hub.js)


function sceneCamStart(p, s) {
  const hero = s.objects.find(o => { const a = p.assets.find(x => x.id === o.asset); return a && a.cameraFollow; });
  const W = s.cols * CELL, H = s.rows * CELL;
  let x = 0, y = Math.max(0, H - s.viewH);
  if (hero) { x = hero.x - s.viewW / 2; y = hero.y - s.viewH / 2; }
  return { x: Math.max(0, Math.min(W - s.viewW, x)), y: Math.max(0, Math.min(H - s.viewH, y)) };
}
const _mapCache = new WeakMap();
let _ghostCv = null;
const nonEmpty = (T) => { for (const k in T) return true; return false; };
// opts.active = capa que se está editando: las demás se ven en blanco y negro (las de arriba, más transparentes)
function renderSceneTo(g, p, s, cx, cy, vw, vh, t, opts) {
  let mc = _mapCache.get(p.assets);
  if (!mc || mc.n !== p.assets.length) { const m = {}; p.assets.forEach(a => m[a.id] = a); mc = { m, n: p.assets.length }; _mapCache.set(p.assets, mc); }
  const map = mc.m;
  g.fillStyle = s.bg; g.fillRect(cx, cy, vw, vh);
  const x1 = cx + vw, y1 = cy + vh, objs = [];
  for (const o of s.objects) { const a = map[o.asset]; if (a && o.x + a.w > cx - 64 && o.x < x1 + 64 && o.y + a.h > cy - 64 && o.y < y1 + 64) objs.push({ o, a }); }
  objs.sort((a, b) => (a.a.layer || 0) - (b.a.layer || 0));
  const xl = s.layers || [], ids = new Set(xl.map(l => l.id)), byL = new Map();
  for (const x of objs) { const k = x.o.lid && ids.has(x.o.lid) ? x.o.lid : 'main'; let l = byL.get(k); if (!l) byL.set(k, l = []); l.push(x); }
  const drawO = (gc, { o, a }) => Forja.draw(gc, Object.assign({}, a, { x: o.x, y: o.y, face: o.face || 1, hidden: false }), { editor: true, t });
  // una capa completa: sus tiles y sus objetos (la principal: objetos de fondo, tiles, objetos)
  const group = (gc, id) => {
    const O = byL.get(id) || [];
    if (id === 'main') { if (s.mainHidden) return; O.filter(x => (x.a.layer || 0) < 0).forEach(x => drawO(gc, x)); Forja.drawTiles(gc, s, map, cx, cy, x1, y1, t); O.filter(x => (x.a.layer || 0) >= 0).forEach(x => drawO(gc, x)); return; }
    const L = xl.find(l => l.id === id); if (!L || L.hidden) return;
    Forja.drawTiles(gc, { tiles: L.tiles, cols: s.cols, rows: s.rows }, map, cx, cy, x1, y1, t); O.forEach(x => drawO(gc, x));
  };
  const order = xl.filter(l => l.z === 'back').map(l => l.id).concat(['main'], xl.filter(l => l.z !== 'back').map(l => l.id));
  const active = opts && opts.active, ai = active ? order.indexOf(active) : -1;
  order.forEach((id, i) => {
    if (ai < 0 || id === active) return group(g, id);
    const L = id === 'main' ? null : xl.find(l => l.id === id), has = (byL.get(id) || []).length || nonEmpty(id === 'main' ? s.tiles : L.tiles);
    if (!has || (id === 'main' ? s.mainHidden : L.hidden)) return;
    const cv = g.canvas; if (!_ghostCv) _ghostCv = document.createElement('canvas');
    if (_ghostCv.width !== cv.width || _ghostCv.height !== cv.height) { _ghostCv.width = cv.width; _ghostCv.height = cv.height; }
    const og = _ghostCv.getContext('2d'); og.setTransform(1, 0, 0, 1, 0, 0); og.clearRect(0, 0, _ghostCv.width, _ghostCv.height);
    og.setTransform(g.getTransform()); og.imageSmoothingEnabled = g.imageSmoothingEnabled;
    group(og, id);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = i < ai ? 0.75 : 0.35; g.filter = 'grayscale(100%)'; g.drawImage(_ghostCv, 0, 0); g.restore();
  });
}
function preloadImages(p) {
  const srcs = new Set();
  const s = p.scenes[0];
  const ids = new Set(Object.values(s.tiles).concat(s.objects.map(o => o.asset)));
  p.assets.forEach(a => { if (a.image && ids.has(a.id)) srcs.add(a.image); });
  return Promise.all([...srcs].map(src => new Promise(ok => { const im = Forja.getImg(src); if (im) return ok(); const r = new Image(); r.onload = r.onerror = () => setTimeout(ok, 0); r.src = Forja.resolveSrc(src); setTimeout(ok, 3000); })));
}
function refreshThumb(p) { preloadImages(p).then(() => setTimeout(() => { Store.save(p, makeThumb(p)); if (!$('#home').hidden) renderHome(); }, 50)); }
function makeThumb(p) {
  try {
    const s = p.scenes[startMapIdx(p)], c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const g = c.getContext('2d'), k = 320 / s.viewW, cs = sceneCamStart(p, s);
    g.setTransform(k, 0, 0, k, -cs.x * k, -cs.y * k);
    renderSceneTo(g, p, s, cs.x, cs.y, s.viewW, s.viewH, 0);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return ''; }
}

// ================= editor: estado =================
let P = null, sceneIdx = 0, selObj = null, brush = null, tool = 'pintar', curCat = 'tile';
let cam = { x: 0, y: 0, z: 1.5 };
let undoStack = [], redoStack = [], lastSnap = '';
const S = () => P.scenes[sceneIdx];
let _amap = null, _aref = null, _alen = -1;
const A = (id) => { if (_aref !== P.assets || _alen !== P.assets.length) { _amap = new Map(P.assets.map(a => [a.id, a])); _aref = P.assets; _alen = P.assets.length; } return _amap.get(id); };

function openGame(id) {
  const p = Store.load(id); if (!p) { toast('No se encontró el juego'); renderHome(); return; }
  if (p.kind === '3d') { toast('Los juegos 3D ya no se pueden abrir'); return; }
  P = migrate(p); sceneIdx = 0; selObj = null; brush = null; tool = 'pintar'; soundsLoad(P);
  undoStack = []; redoStack = []; lastSnap = JSON.stringify(P);
  $('#home').hidden = true; $('#editor').hidden = true;
  showBoard();
}
let uiReturn = null; // mapa desde el que se abrió el editor de interfaz (para volver a él)
function openMap(i, fromMap) {
  uiReturn = fromMap != null ? fromMap : (P.scenes[i] && P.scenes[i].kind === 'ui' ? uiReturn : null);
  sceneIdx = i; selObj = null; brush = null; tool = 'pintar'; curLayer = 'main'; hideLayerPanel();
  curCat = isUIScene() ? 'ui' : (curCat === 'ui' ? 'tile' : curCat);
  $('#board').hidden = true; $('#editor').hidden = false;
  fitView(); renderEditor();
}
function closeMap() {
  commit(); Store.save(P, makeThumb(P));
  if (isUIScene() && uiReturn != null && P.scenes[uiReturn]) { const r = uiReturn; uiReturn = null; closeDrawers(); openMap(r); setTimeout(() => openUIPanel(), 120); return; }
  closeDrawers(); $('#editor').hidden = true; showBoard();
}
// ===== Interfaces del mapa =====
function openUIPanel() {
  const map = S(); if (!map || map.kind === 'ui') return;
  const mi = sceneIdx;
  const dlg = openDialog('UI del mapa · ' + map.name);
  dlg.box.classList.add('animdlg');
  const draw = () => {
    dlg.body.innerHTML = '';
    dlg.body.append(el('p', { class: 'ptip' }, 'Las interfaces son pantallas encima del juego: botones, textos, barras de vida, joystick, menús… Marca cuáles se ven en este mapa, o ábrelas desde un script con "Abrir interfaz".'));
    const list = el('div', { class: 'animlist' });
    map.uis = map.uis || [];
    P.scenes.forEach((u, k) => {
      if (u.kind !== 'ui') return;
      const on = map.uis.includes(u.id) || u.showOnStart;
      const th = el('div', { class: 'uithumb', style: `background-image:url(${sceneThumb(P, u)})` });
      list.append(el('div', { class: 'anrow' }, th,
        el('div', { class: 'aninfo' }, el('div', { class: 'anname' }, u.name), el('div', { class: 'anmeta' }, u.objects.length + ' elementos' + (u.showOnStart ? ' · en todos los mapas' : '')),
          el('div', { class: 'anctl' }, el('label', {}, el('input', { type: 'checkbox', checked: map.uis.includes(u.id), onchange: (e) => { if (e.target.checked) map.uis.push(u.id); else map.uis = map.uis.filter(x => x !== u.id); commit(); draw(); } }), ' Se ve en este mapa'),
            el('label', {}, el('input', { type: 'checkbox', checked: !!u.showOnStart, onchange: (e) => { u.showOnStart = e.target.checked; commit(); draw(); } }), ' En todos los mapas'))),
        el('div', { class: 'anbtns' },
          el('button', { class: 'pfb ok', onclick: () => { closeDialog(dlg); openMap(k, mi); } }, '✏️ Editar'),
          el('button', { class: 'pfb', onclick: () => { const d = clone(u); d.id = uid(); d.name = u.name + ' copia'; d.objects.forEach(o => o.id = uid()); P.scenes.push(d); commit(); draw(); } }, 'Copiar'),
          el('button', { class: 'pfb red', onclick: () => confirmDlg('¿Borrar la interfaz "' + u.name + '"?', () => { P.scenes.splice(k, 1); P.scenes.forEach(x => { if (x.uis) x.uis = x.uis.filter(id => id !== u.id); }); commit(); draw(); }) }, 'Borrar'))));
    });
    if (!list.children.length) list.append(el('p', { class: 'note' }, 'Este juego aún no tiene interfaces.'));
    dlg.body.append(list);
    dlg.body.append(el('button', { class: 'addbtn blue', style: 'margin-top:10px', onclick: () => askText('Nombre de la interfaz', 'Interfaz ' + (P.scenes.filter(x => x.kind === 'ui').length + 1), (n) => {
      const u = blankUIScene(n); u.viewW = map.viewW; u.viewH = map.viewH; P.scenes.push(u); map.uis = map.uis || []; map.uis.push(u.id); commit(); closeDialog(dlg); openMap(P.scenes.length - 1, mi); }) }, '+ Nueva interfaz'));
  };
  draw();
}
function closeGame() {
  if (!P) return;
  commit(); Store.save(P, makeThumb(P));
  P = null; closeDrawers(); $('#editor').hidden = true; $('#board').hidden = true; $('#home').hidden = false; renderHome();
}
let saveT = 0;
function commit() {
  if (!P) return; if (typeof markDirty === 'function') markDirty();
  const snap = JSON.stringify(P);
  if (snap === lastSnap) return;
  undoStack.push(lastSnap); if (undoStack.length > 120) undoStack.shift();
  // no guardar más de ~40 MB de historial (en el celular la memoria se llenaba y todo iba lento)
  let tot = 0; for (let i = undoStack.length - 1; i >= 0; i--) { tot += (undoStack[i] || '').length; if (tot > 2e7 && i > 5) { undoStack.splice(0, i); break; } }
  redoStack = []; lastSnap = snap;
  clearTimeout(saveT); saveT = setTimeout(() => P && Store.save(P), 600);
}
let commitT = 0;
const commitSoon = () => { clearTimeout(commitT); commitT = setTimeout(commit, 400); };
function restore(snap) { P = JSON.parse(snap); lastSnap = snap; if (sceneIdx >= P.scenes.length) sceneIdx = 0; selObj = null; Store.save(P); renderEditor(); refreshDrawers(); }
function undo() { commit(); if (!undoStack.length) return; redoStack.push(lastSnap); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(lastSnap); restore(redoStack.pop()); }

// ================= editor: lienzo =================
const stage = $('#stage'), sctx = stage.getContext('2d');
let hover = null, edTime = 0;
const toWorld = (x, y) => ({ x: x / cam.z + cam.x, y: y / cam.z + cam.y });
function fitView() {
  const s = S(), sh = stage.clientHeight || window.innerHeight, sw = stage.clientWidth || window.innerWidth;
  if (s.kind === 'ui') { cam.z = Math.max(0.3, Math.min(sw / (s.viewW + 60), (sh * 0.52) / s.viewH)); cam.x = -(sw / cam.z - s.viewW) / 2; cam.y = -80 / cam.z; return; }
  const H = s.rows * CELL;
  const usable = sh * 0.56;
  cam.z = Math.max(0.4, Math.min(3, usable / H));
  cam.x = -8; cam.y = -70 / cam.z;
}
function objRect(o) { const a = A(o.asset); return a ? { x: o.x, y: o.y, w: a.w, h: a.h } : null; }
// capa a la que pertenece un objeto ('main' si no tiene o si su capa ya no existe)
function objLid(o) { return o.lid && (S().layers || []).some(l => l.id === o.lid) ? o.lid : 'main'; }
function curLid() { return curLayer !== 'main' && (S().layers || []).some(l => l.id === curLayer) ? curLayer : undefined; }
function layerHidden(id) { const s = S(); if (id === 'main') return !!s.mainHidden; const L = (s.layers || []).find(l => l.id === id); return !!(L && L.hidden); }
function hitObj(wx, wy) {
  let best = null, bl = -1e9;
  for (const o of S().objects) { const a = A(o.asset); if (!a) continue; const ol = objLid(o); if (ol !== (curLid() || 'main') || layerHidden(ol)) continue; if (wx >= o.x && wx <= o.x + a.w && wy >= o.y && wy <= o.y + a.h && (a.layer || 0) >= bl) { best = o; bl = a.layer || 0; } }
  return best;
}
function drawStage() {
  const dpr = Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 3), cw = stage.clientWidth, ch = stage.clientHeight;
  if (stage.width !== Math.round(cw * dpr) || stage.height !== Math.round(ch * dpr)) { stage.width = Math.round(cw * dpr); stage.height = Math.round(ch * dpr); }
  const g = sctx, s = S(), ui = s.kind === 'ui', W = ui ? s.viewW : s.cols * CELL, H = ui ? s.viewH : s.rows * CELL;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = ui ? '#1c1c1e' : '#2a6f80'; g.fillRect(0, 0, cw, ch);
  g.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
  const vx0 = cam.x, vy0 = cam.y, vx1 = cam.x + cw / cam.z, vy1 = cam.y + ch / cam.z;
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  if (ui) {
    const m = P.scenes[uiReturn != null && P.scenes[uiReturn] && P.scenes[uiReturn].kind !== 'ui' ? uiReturn : startMapIdx()];
    if (m && m !== s) { const cs0 = sceneCamStart(P, m); g.save(); g.scale(s.viewW / m.viewW, s.viewH / m.viewH); g.translate(-cs0.x, -cs0.y); renderSceneTo(g, P, m, cs0.x, cs0.y, m.viewW, m.viewH, edTime); g.restore(); }
    g.fillStyle = 'rgba(0,0,0,' + (0.25 + (num0(s.dim) / 100) * 0.75) + ')'; g.fillRect(0, 0, W, H);
  }
  renderSceneTo(g, P, s, Math.max(0, vx0), Math.max(0, vy0), Math.min(W, vx1) - Math.max(0, vx0), Math.min(H, vy1) - Math.max(0, vy0), edTime, ui ? null : { active: layerList().some(l => l.id === curLayer) ? curLayer : 'main' });
  // cuadrícula (también en la interfaz, para acomodar igual que en el mapa)
  {
  g.strokeStyle = ui ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.13)'; g.lineWidth = 1 / cam.z; g.beginPath();
  for (let x = Math.max(0, Math.floor(vx0 / CELL) * CELL); x <= Math.min(W, vx1); x += CELL) { g.moveTo(x, Math.max(0, vy0)); g.lineTo(x, Math.min(H, vy1)); }
  for (let y = Math.max(0, Math.floor(vy0 / CELL) * CELL); y <= Math.min(H, vy1); y += CELL) { g.moveTo(Math.max(0, vx0), y); g.lineTo(Math.min(W, vx1), y); }
  g.stroke();
  }
  // fantasma del pincel
  if (hover && tool === 'pintar' && brush && A(brush)) {
    const a = A(brush); g.globalAlpha = 0.5;
    if (a.cat === 'tile') { const sc = Forja.spriteCanvas(a.frames[0], a.pxSize); if (sc) { g.imageSmoothingEnabled = false; g.drawImage(sc, hover.c * CELL, hover.r * CELL, CELL, CELL); } }
    else if (ui && a.cat === 'ui') { if (hover.w) Forja.draw(g, Object.assign({}, a, uiPos(a, hover.w)), { editor: true }); }
    else Forja.draw(g, Object.assign({}, a, cellPos(a, hover.c, hover.r)), { editor: true });
    g.globalAlpha = 1;
  }
  if (hover && tool === 'borrar') { g.strokeStyle = '#ff5c5c'; g.lineWidth = 3 / cam.z; g.strokeRect(hover.c * CELL, hover.r * CELL, CELL, CELL); }
  g.restore();
  g.strokeStyle = '#000'; g.lineWidth = 3 / cam.z; g.strokeRect(0, 0, W, H);
  // cámara del jugador
  const cs = sceneCamStart(P, s);
  if (!ui) g.setLineDash([8 / cam.z, 6 / cam.z]); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2 / cam.z; if (!ui) { g.strokeRect(cs.x, cs.y, s.viewW, s.viewH); g.setLineDash([]); }
  // selección
  for (const o of selList()) if (o !== selObj) { const r = objRect(o); if (r) { g.strokeStyle = '#ffd43b'; g.setLineDash([6 / cam.z, 4 / cam.z]); g.lineWidth = 2.5 / cam.z; g.strokeRect(r.x - 2 / cam.z, r.y - 2 / cam.z, r.w + 4 / cam.z, r.h + 4 / cam.z); g.setLineDash([]); } }
  if (op && op.mode === 'box') { g.fillStyle = 'rgba(255,212,59,.12)'; g.strokeStyle = '#ffd43b'; g.lineWidth = 2 / cam.z; g.setLineDash([8 / cam.z, 5 / cam.z]); const bx = Math.min(op.sx, op.ex), by = Math.min(op.sy, op.ey), bw = Math.abs(op.ex - op.sx), bh = Math.abs(op.ey - op.sy); g.fillRect(bx, by, bw, bh); g.strokeRect(bx, by, bw, bh); g.setLineDash([]); }
  if (selObj && S().objects.includes(selObj) && objLid(selObj) === (curLid() || 'main')) {
    const r = objRect(selObj);
    if (r) { g.strokeStyle = '#ffd43b'; g.lineWidth = 3 / cam.z; g.strokeRect(r.x - 2 / cam.z, r.y - 2 / cam.z, r.w + 4 / cam.z, r.h + 4 / cam.z); }
  }
  placeSelBar();
}
function placeSelBar() {
  const bar = $('#selBar');
  if (!selObj || !S().objects.includes(selObj) || objLid(selObj) !== (curLid() || 'main')) { bar.hidden = true; return; }
  const r = selUnion(selList()); if (!r) { bar.hidden = true; return; }
  bar.hidden = false;
  const sx = (r.x + r.w / 2 - cam.x) * cam.z, sy = (r.y - cam.y) * cam.z;
  const bw = bar.offsetWidth || 230;
  bar.style.left = Math.max(6, Math.min(stage.clientWidth - bw - 6, sx - bw / 2)) + 'px';
  bar.style.top = Math.max(80, sy - 66) + 'px';
}
// el lienzo se dibuja solo cuando hace falta: mientras tocas/mueves algo a toda velocidad, y quieto más despacio
// (en el celular dibujar 60 veces por segundo sin parar gastaba batería y hacía lento todo)
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const REDRAW = { input: 0, dirty: true, last: 0 };
function markDirty() { REDRAW.dirty = true; REDRAW.input = performance.now(); }
['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'resize', 'touchmove'].forEach(t => window.addEventListener(t, markDirty, { capture: true, passive: true }));
function frameDue(ts, st) { const active = st.dirty || REDRAW.dirty || ts - REDRAW.input < 1500; const iv = active ? 0 : (COARSE ? 1000 / 10 : 1000 / 30); if (ts - st.last < iv) return false; st.last = ts; st.dirty = false; return true; }
function stageCovered() { return (typeof SE !== 'undefined' && SE) || !$('#painter').hidden; }
const ED2 = { dirty: true, last: 0 };
function edLoop(ts) { edTime = ts / 1000; if (P && !$('#editor').hidden && $('#playLayer').hidden && !stageCovered() && frameDue(ts, ED2)) { drawStage(); REDRAW.dirty = false; } requestAnimationFrame(edLoop); }

const num0 = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
function uiPos(a, w) { const sn = 8; return { x: Math.round((w.x - a.w / 2) / sn) * sn, y: Math.round((w.y - a.h / 2) / sn) * sn }; }
function placeObjAt(w) { const a = A(brush); if (!a || a.cat === 'tile') return null; const p = uiPos(a, w); const o = { id: uid(), asset: a.id, x: p.x, y: p.y, face: 1 }; if (curLid()) o.lid = curLid(); S().objects.push(o); return o; }
function cellPos(a, c, r) { return { x: c * CELL + (CELL - a.w) / 2, y: (r + 1) * CELL - a.h }; }
function inWorld(c, r) { const s = S(); if (s.kind === 'ui') return c >= 0 && r >= 0 && c < Math.ceil((s.viewW || 640) / CELL) && r < Math.ceil((s.viewH || 360) / CELL); return c >= 0 && r >= 0 && c < s.cols && r < s.rows; }
// capas de tiles: 'main' = capa con colisión; extras en S().layers
let curLayer = 'main';
function LT() { if (curLayer !== 'main') { const L = (S().layers || []).find(l => l.id === curLayer); if (L) return L.tiles; curLayer = 'main'; } return S().tiles; }
let warnedLayer = {};
function paintTile(c, r) { if (!inWorld(c, r)) return false; const k = c + ',' + r, T = LT(); if (T[k] === brush) return false; T[k] = brush; layerSolidHint(); return true; }
// los tiles de una capa extra sin colisión se atraviesan aunque el tile diga "Impedir el paso": avisarlo una vez por capa
function layerSolidHint() { if (curLayer === 'main' || warnedLayer[curLayer]) return; const L = (S().layers || []).find(l => l.id === curLayer), a = A(brush);
  if (!L || L.solid || !a) return; const tc = (a.comps || []).find(c => c.type === 'Tile'); if (tc ? tc.isBlock === false : a.solid === false) return;
  warnedLayer[curLayer] = true; toast('Ojo: la capa "' + L.name + '" no tiene colisión, sus tiles se atraviesan. Actívala en Capas → ⚙ → Activar colisión'); }
function placeObj(c, r) {
  const a = A(brush); if (!a || !inWorld(c, r)) return null;
  const pos = cellPos(a, c, r);
  if (S().objects.some(o => o.asset === a.id && Math.abs(o.x - pos.x) < 1 && Math.abs(o.y - pos.y) < 1 && objLid(o) === (curLid() || 'main'))) return null;
  const o = { id: uid(), asset: a.id, x: pos.x, y: pos.y, face: 1 };
  if (curLid()) o.lid = curLid();
  S().objects.push(o); return o;
}
function eraseAt(w) {
  const o = hitObj(w.x, w.y);
  if (o) { S().objects.splice(S().objects.indexOf(o), 1); if (selObj === o) selObj = null; return true; }
  const k = Math.floor(w.x / CELL) + ',' + Math.floor(w.y / CELL);
  if (LT()[k]) { delete LT()[k]; return true; }
  return false;
}

// ---- puntero: 1 dedo = herramienta, 2 dedos = mover/zoom ----
const ptrs = new Map();
let op = null;
stage.addEventListener('pointerdown', (e) => {
  stage.setPointerCapture(e.pointerId); hideMenu();
  const r = stage.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
  ptrs.set(e.pointerId, p);
  if (ptrs.size === 2) {
    if (op && op.changed) commit();
    const [a, b] = [...ptrs.values()];
    op = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, z: cam.z, cx: cam.x, cy: cam.y };
    return;
  }
  if (ptrs.size > 2) return;
  const w = toWorld(p.x, p.y), c = Math.floor(w.x / CELL), rr = Math.floor(w.y / CELL);
  if (e.button === 1 || e.button === 2) { op = { mode: 'pan', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, right: e.button === 2, w }; return; }
  // seleccionar varios: herramienta "recuadro", o Mayús/Ctrl con la mano
  if (tool === 'caja' || ((tool === 'mover' || tool === 'pintar' && !brush) && (e.shiftKey || e.ctrlKey || e.metaKey))) {
    const o = hitObj(w.x, w.y);
    if (o && (e.ctrlKey || e.metaKey || e.shiftKey)) { toggleSel(o); op = null; return; }
    if (o && selList().includes(o)) { op = groupMove(w); return; }
    if (o && tool === 'caja') { toggleSel(o); op = null; return; }
    op = { mode: 'box', sx: w.x, sy: w.y, ex: w.x, ey: w.y, add: e.shiftKey || e.ctrlKey || e.metaKey, cx: e.clientX, cy: e.clientY }; return;
  }
  if (tool === 'borrar') { op = { mode: 'erase', changed: eraseAt(w) }; return; }
  if (tool === 'pintar' && brush && A(brush) && isUIScene() && A(brush).cat === 'ui') { const o = placeObjAt(w); if (o) { selObj = o; renderSelBar(); } op = { mode: 'objs', single: true, changed: !!o }; return; }
  if (tool === 'pintar' && brush && A(brush)) {
    const a = A(brush);
    if (a.cat === 'tile') op = { mode: 'tiles', last: c + ',' + rr, changed: paintTile(c, rr) };
    else { const o = placeObj(c, rr); if (o) selObj = null; op = { mode: 'objs', last: c + ',' + rr, single: a.cat === 'actor', changed: !!o }; }
    return;
  }
  const o = hitObj(w.x, w.y);
  if (o && selList().length > 1 && selList().includes(o)) { op = groupMove(w); return; }
  if (o) { setSel([o]); op = { mode: 'move', o, ox: w.x - o.x, oy: w.y - o.y }; }
  else { setSel([]); op = { mode: 'pan', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y }; }
});
stage.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
  const w = toWorld(p.x, p.y);
  hover = e.pointerType === 'mouse' ? { c: Math.floor(w.x / CELL), r: Math.floor(w.y / CELL), w } : null;
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, p);
  if (!op) return;
  if (op.mode === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const wx = op.mx / op.z + op.cx, wy = op.my / op.z + op.cy;
    cam.z = Math.max(0.3, Math.min(5, op.z * d / op.d));
    cam.x = wx - mx / cam.z; cam.y = wy - my / cam.z;
    return;
  }
  const c = Math.floor(w.x / CELL), rr = Math.floor(w.y / CELL), key = c + ',' + rr;
  if (op.mode === 'pan') { if (Math.hypot(p.x - op.sx, p.y - op.sy) > 4) op.moved = true; cam.x = op.cx - (p.x - op.sx) / cam.z; cam.y = op.cy - (p.y - op.sy) / cam.z; }
  else if (op.mode === 'box') { op.ex = w.x; op.ey = w.y; }
  else if (op.mode === 'gmove') { const snap = e.shiftKey ? 1 : (isUIScene() ? 4 : CELL / 4), dx = Math.round((w.x - op.sx) / snap) * snap, dy = Math.round((w.y - op.sy) / snap) * snap;
    op.orig.forEach(([o, x, y]) => { o.x = x + dx; o.y = y + dy; }); if (dx || dy) op.changed = true; }
  else if (op.mode === 'tiles' && key !== op.last) { op.last = key; if (paintTile(c, rr)) op.changed = true; }
  else if (op.mode === 'objs' && !op.single && key !== op.last) { op.last = key; if (placeObj(c, rr)) op.changed = true; }
  else if (op.mode === 'erase') { if (eraseAt(w)) op.changed = true; }
  else if (op.mode === 'move') {
    const a = A(op.o.asset), snap = e.shiftKey ? 1 : (isUIScene() ? 4 : CELL / 4);
    op.o.x = Math.round((w.x - op.ox) / snap) * snap; op.o.y = Math.round((w.y - op.oy) / snap) * snap;
    if (!e.shiftKey && a && !isUIScene()) { const cc = Math.round((op.o.x - (CELL - a.w) / 2) / CELL); const nx = cc * CELL + (CELL - a.w) / 2; if (Math.abs(nx - op.o.x) < 5) op.o.x = nx; }
    op.changed = true;
  }
});
const endPtr = (e) => {
  ptrs.delete(e.pointerId);
  if (ptrs.size === 0 && op && op.mode === 'box') { boxSelect(op); op = null; return; }
  if (ptrs.size === 0 && op && op.mode === 'pan' && op.right && !op.moved && e.type === 'pointerup') { const w = op.w; op = null; mapMenu(e.clientX, e.clientY, w); return; }
  if (ptrs.size === 0) { if (op && op.changed) commit(); op = null; }
  else if (op && op.mode === 'pinch' && ptrs.size === 1) { const [p] = [...ptrs.values()]; op = { mode: 'pan', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y }; }
};
stage.addEventListener('pointerup', endPtr); stage.addEventListener('pointercancel', endPtr);
stage.addEventListener('pointerleave', () => { hover = null; });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, w = toWorld(mx, my);
  if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) > 0 && !e.deltaX) {
    cam.z = Math.max(0.3, Math.min(5, cam.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    cam.x = w.x - mx / cam.z; cam.y = w.y - my / cam.z;
  } else { cam.x += e.deltaX / cam.z; cam.y += e.deltaY / cam.z; }
}, { passive: false });

// ---- seleccionar varios objetos del mapa: copiar, cortar, pegar, duplicar, borrar ----
let selSet = new Set(), MCLIP = null;
function selList() { if (!P || !S()) return []; const objs = S().objects, lid = curLid() || 'main'; const l = [...selSet].filter(o => objs.includes(o) && objLid(o) === lid); if (selObj && objs.includes(selObj) && objLid(selObj) === lid && !l.includes(selObj)) l.push(selObj); return l; }
function setSel(list) { selSet = new Set(list); selObj = list.length ? list[list.length - 1] : null; if (selObj) renderSelBar(); markDirty && markDirty(); }
function toggleSel(o) { const l = selList(); const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); else l.push(o); setSel(l); }
function selUnion(l) { let r = null; l.forEach(o => { const q = objRect(o); if (!q) return; if (!r) r = { x: q.x, y: q.y, x2: q.x + q.w, y2: q.y + q.h }; else { r.x = Math.min(r.x, q.x); r.y = Math.min(r.y, q.y); r.x2 = Math.max(r.x2, q.x + q.w); r.y2 = Math.max(r.y2, q.y + q.h); } }); return r ? { x: r.x, y: r.y, w: r.x2 - r.x, h: r.y2 - r.y } : null; }
function groupMove(w) { return { mode: 'gmove', sx: w.x, sy: w.y, orig: selList().map(o => [o, o.x, o.y]) }; }
function boxSelect(b) { const x0 = Math.min(b.sx, b.ex), y0 = Math.min(b.sy, b.ey), x1 = Math.max(b.sx, b.ex), y1 = Math.max(b.sy, b.ey), lid = curLid() || 'main';
  if (x1 - x0 < 3 && y1 - y0 < 3) { if (!b.add) setSel([]); if (MCLIP && tool === 'caja') mapMenu(b.cx, b.cy, { x: b.sx, y: b.sy }); return; }
  const hit = S().objects.filter(o => { if (objLid(o) !== lid) return false; const r = objRect(o); return r && r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0; });
  setSel(b.add ? [...new Set(selList().concat(hit))] : hit); if (hit.length) toast(selList().length + ' objetos seleccionados · clic derecho: copiar, cortar, pegar'); }
function copySel(cut) { const l = selList(); if (!l.length) return; MCLIP = { x0: Math.min(...l.map(o => o.x)), y0: Math.min(...l.map(o => o.y)), items: l.map(o => clone(o)) };
  if (cut) { { const ob = S().objects; for (let i = ob.length - 1; i >= 0; i--) if (l.includes(ob[i])) ob.splice(i, 1); } setSel([]); commit(); toast(l.length > 1 ? l.length + ' objetos cortados' : 'Cortado'); } else toast(l.length > 1 ? l.length + ' objetos copiados' : 'Copiado'); }
function pasteAt(wx, wy) { if (!MCLIP) return; const dx = Math.round((wx - MCLIP.x0) / CELL) * CELL, dy = Math.round((wy - MCLIP.y0) / CELL) * CELL, lid = curLid();
  const news = MCLIP.items.map(o => { const n = clone(o); n.id = uid(); n.x += dx; n.y += dy; if (lid) n.lid = lid; else delete n.lid; return n; });
  S().objects.push(...news); setSel(news); commit(); toast(news.length > 1 ? news.length + ' objetos pegados' : 'Pegado'); }
function dupSel() { const l = selList(); if (!l.length) return; const news = l.map(o => { const n = clone(o); n.id = uid(); n.x += CELL; return n; }); S().objects.push(...news); setSel(news); commit(); }
function delSel() { const l = selList(); if (!l.length) return; { const ob = S().objects; for (let i = ob.length - 1; i >= 0; i--) if (l.includes(ob[i])) ob.splice(i, 1); } setSel([]); commit(); }
// clic derecho en el mapa
function mapMenu(cx, cy, w) {
  const o = hitObj(w.x, w.y); if (o && !selList().includes(o)) setSel([o]);
  const n = selList().length, nn = n > 1 ? ' (' + n + ')' : '', items = [];
  if (o) items.push(['Propiedades (sin salir del mapa)', () => openInspectorSide(o.asset), false, null, 'gear']);
  if (n) items.push(['Copiar' + nn, () => copySel(false), false, null, 'copy'], ['Cortar' + nn, () => copySel(true), false, null, 'copy'], ['Duplicar' + nn, () => dupSel(), false, null, 'copy'], ['Voltear' + nn, () => { selList().forEach(q => q.face = -(q.face || 1)); commit(); }, false, null, 'flip']);
  if (MCLIP) items.push(['Pegar aquí' + (MCLIP.items.length > 1 ? ' (' + MCLIP.items.length + ')' : ''), () => pasteAt(w.x, w.y), false, null, 'paste']);
  items.push(['Seleccionar todo', () => setSel(S().objects.filter(q => objLid(q) === (curLid() || 'main'))), false, null, 'star']);
  if (n) items.push(['Borrar' + nn, () => delSel(), true, null, 'trash']);
  const a = el('div', { style: `position:fixed;left:${cx}px;top:${cy}px;width:1px;height:1px` }); document.body.append(a); showMenu(a, items); setTimeout(() => a.remove(), 0);
}

// ---- barra del objeto seleccionado ----
function renderSelBar() {
  sideFollowSel();
  const b = $('#selBar'); b.innerHTML = '';
  b.append(
    el('button', { class: 'gear', title: 'Ajustes del recurso (clic derecho: al lado del mapa)', onclick: () => selObj && openInspector(selObj.asset), oncontextmenu: (e) => { e.preventDefault(); if (selObj) openInspectorSide(selObj.asset); } }, icon('gear')),
    el('button', { title: 'Propiedades al lado del mapa', onclick: () => selObj && openInspectorSide(selObj.asset), style: 'font-size:20px;font-weight:700' }, '☰'),
    el('button', { title: 'Voltear', onclick: () => { const l = selList(); l.forEach(o => o.face = -(o.face || 1)); if (l.length) commit(); } }, icon('flip')),
    el('button', { title: 'Mover a otra capa', onclick: (e) => { if (!selObj) return; const others = layerList().filter(l => l.id !== (curLid() || 'main')); if (!others.length) { toast('No hay otras capas: crea una con el botón de capas'); return; } showMenu(e.currentTarget, others.map(l => [l.name, () => { if (!selObj) return; if (l.main) delete selObj.lid; else selObj.lid = l.id; toast('Movido a «' + l.name + '»'); selObj = null; commit(); }, false, null, 'layers'])); } }, jic('layers', '#fff')),
    el('button', { title: 'Copiar (Ctrl+C)', onclick: () => copySel(false) }, icon('copy')),
    el('button', { title: 'Cortar (Ctrl+X)', class: 'txtb', onclick: () => copySel(true) }, '✂'),
    el('button', { title: 'Duplicar (Ctrl+D)', class: 'txtb', onclick: () => dupSel() }, '⧉'),
    el('button', { title: 'Usar como pincel', onclick: () => { if (selObj) { setBrush(selObj.asset); } } }, icon('brush')),
    el('button', { title: 'Borrar (Supr)', onclick: () => delSel() }, icon('trash')));
}

// ================= panel inferior =================
function setTool(t) { tool = (tool === t) ? 'pintar' : t; if (tool !== 'pintar') { } renderTools(); }
function renderTools() { document.querySelectorAll('#sheet .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool)); }
document.querySelectorAll('#sheet .tool').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
function setBrush(id) { const a = A(id); if (!a) return; brush = id; tool = 'pintar'; curCat = a.cat; selObj = null; renderTools(); renderSheet(); }

function renderSheet() {
  const tabs = $('#catTabs'); tabs.innerHTML = '';
  sheetCats().forEach(([k, l]) => tabs.append(el('button', { class: k === curCat ? 'on' : '', onclick: () => { curCat = k; renderSheet(); } }, l)));
  const grid = $('#assetGrid'); grid.innerHTML = '';
  grid.append(el('div', { class: 'acard add', title: 'Añadir / dibujar', onclick: (e) => addMenu(e.currentTarget) }, jic('huabi', '', 'ico'), 'Añadir'));
  const frag = document.createDocumentFragment();
  for (const a of P.assets.filter(x => x.cat === curCat)) {
    const cv = thumbImg(a, 48);
    let lp = 0;
    const card = el('div', { class: 'acard' + (a.id === brush ? ' on' : ''), title: a.name,
      onclick: () => { if (lp === -1) { lp = 0; return; } brush = brush === a.id ? null : a.id; tool = 'pintar'; renderTools();
        grid.querySelectorAll('.acard.on').forEach(c => c.classList.remove('on')); if (brush === a.id) card.classList.add('on'); },
      oncontextmenu: (e) => { e.preventDefault(); assetMenu(card, a); },
      onpointerdown: () => { clearTimeout(lp); lp = setTimeout(() => { lp = -1; assetMenu(card, a); }, 550); },
      onpointerup: () => { if (lp !== -1) clearTimeout(lp); }, onpointerleave: () => { if (lp !== -1) clearTimeout(lp); } },
      cv, el('button', { class: 'gear', onclick: (e) => { e.stopPropagation(); openInspector(a.id); } }, icon('gear')));
    frag.append(card);
  }
  grid.append(frag);
}
function paintThumb(cv, a, done) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false; const fin = () => { if (done) done(); };
  const sc = Forja.spriteCanvas(a.frames && a.frames[0], a.pxSize);
  if (sc) { g.drawImage(sc, 0, 0, cv.width, cv.height); fin(); }
  else if (a.image && a.sheet) { const k = Math.min(cv.width / a.w, cv.height / a.h); const im = Forja.getImg(a.image); const go = () => { g.clearRect(0, 0, cv.width, cv.height); g.save(); g.scale(k, k); Forja.draw(g, Object.assign({}, a, { x: (cv.width / k - a.w) / 2, y: (cv.height / k - a.h) / 2, face: 1 }), { editor: true, t: 0 }); g.restore(); fin(); }; if (im) go(); else setTimeout(go, 150); }
  else if (a.image) {
    const im = new Image();
    im.onload = () => { const k = Math.min(cv.width / im.naturalWidth, cv.height / im.naturalHeight); g.imageSmoothingEnabled = false; g.drawImage(im, (cv.width - im.naturalWidth * k) / 2, (cv.height - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); fin(); };
    im.onerror = fin; im.src = Forja.resolveSrc(a.image);
  } else { const k = Math.min(cv.width / a.w, cv.height / a.h) * 0.92; g.save(); g.scale(k, k); Forja.draw(g, Object.assign({}, a, { x: (cv.width / k - a.w) / 2, y: (cv.height / k - a.h) / 2, face: 1 }), { editor: true }); g.restore(); fin(); }
}
// miniaturas en caché: se dibujan una sola vez (antes cada toque en la paleta volvía a decodificar todas las imágenes y creaba un <canvas> por recurso: muy lento en el celular)
const THUMBS = new Map();
// se generan poco a poco (unos milisegundos por cuadro) para no congelar la pantalla al abrir una pestaña grande
const THUMBQ = []; let thumbBusy = false;
function thumbPump() { if (thumbBusy) return; thumbBusy = true; requestAnimationFrame(function go() { const t = performance.now(); while (THUMBQ.length && performance.now() - t < 10) THUMBQ.shift()(); if (THUMBQ.length) requestAnimationFrame(go); else thumbBusy = false; }); }
function thumbSig(a) { return [a.image, a.frames, a.sheet, a.w, a.h, a.color, a.shape, a.text, a.pxSize, a.anims]; }
function thumbImg(a, size) {
  size = size || 48;
  const img = el('img', { class: 'thumb', width: size, height: size, draggable: false, alt: '' });
  const sig = thumbSig(a); let c = THUMBS.get(a.id);
  if (!c || c.sig.some((v, i) => v !== sig[i])) {
    c = { sig, url: '', wait: [] }; THUMBS.set(a.id, c);
    const cc = c; THUMBQ.push(() => { const cv = document.createElement('canvas'); cv.width = cv.height = 96;
      paintThumb(cv, a, () => { try { cc.url = cv.toDataURL(); } catch (e) { cc.url = ''; } cv.width = cv.height = 0; cc.wait.forEach(f => f(cc.url)); cc.wait = []; }); });
    thumbPump();
  }
  if (c.url) img.src = c.url; else c.wait.push((u) => { if (u) img.src = u; });
  return img;
}
function assetMenu(anchor, a) {
  showMenu(anchor, [
    ['Ajustes', () => openInspector(a.id), false, null, 'gear'],
    ['Propiedades al lado del mapa', () => openInspectorSide(a.id), false, null, 'gear'],
    ['Dibujar', () => openPainter(a.id), false, null, 'pencil'],
    a.image && !a.sheet ? ['Editar imagen', () => editAssetImage(a), false, null, 'image'] : null,
    ['Animaciones', () => openAnimEditor(a.id), false, null, 'eye'],
    ['Duplicar', () => duplicateAsset(a.id), false, null, 'copy'],
    ['Borrar recurso', () => deleteAsset(a.id), true, null, 'trash']
  ]);
}
function addAsset() {
  const names = { tile: 'Tile', deco: 'Deco', actor: 'Actor', prop: 'Prop', item: 'Item', weapon: 'Arma', ui: 'UI' };
  if (curCat === 'ui') {
    let i2 = 1; while (P.assets.some(a => a.name === 'Botón ' + i2)) i2++;
    const a = { id: uid(), cat: 'ui', name: 'Botón ' + i2, team: 'neutral', frames: [], pxSize: 16, fps: 6, w: 160, h: 56, layer: 10, flip: false, shape: 'ninguna', color: '#ffffff', text: '', fontSize: 22, textColor: '#ffffff', scripts: [], logics: [], comps: [compDefaults('GameButton')] };
    P.assets.push(a); brush = a.id; tool = 'pintar'; commit(); renderSheet(); renderTools(); openInspector(a.id); return;
  }
  let n = names[curCat], i = 1; while (P.assets.some(a => a.name === n + ' ' + i)) i++;
  const base = P.assets.find(a => a.cat === curCat) || {};
  const a = { id: uid(), cat: curCat, name: n + ' ' + i, team: curCat === 'actor' ? 'npc' : 'neutral', frames: [new Array(256).fill('')], pxSize: 16, fps: 6,
    w: 32, h: 32, solid: curCat === 'tile', hitbox: 'completo', physics: curCat === 'actor' ? 'dinamico' : (curCat === 'prop' ? 'estatico' : 'ninguna'),
    gravityScale: 1, cameraFollow: false, hud: false, template: curCat === 'weapon', flip: true, color: '#8e9aaf', shape: 'rect', text: '', fontSize: 22, textColor: '#ffffff',
    scripts: [], layer: LAYER[curCat] };
  if (curCat === 'prop') a.solid = true;
  void base;
  P.assets.push(a); brush = a.id; tool = 'pintar'; commit(); renderSheet(); renderTools();
  openPainter(a.id);
}
function addMenu(anchor) {
  showMenu(anchor, [
    ['Dibujar nuevo', addAsset, false, null, 'pencil'],
    ['Importar imágenes (varias)', () => importImages(false), false, null, 'image'],
    ['Importar carpeta completa', () => importImages(true), false, null, 'folder'],
    ['Importar hoja de sprites (sprite sheet)', () => importSpriteSheet(), false, null, 'image']
  ]);
}
// ---- hoja de sprites: una imagen con muchos cuadros en cuadrícula → un recurso animado ----
function importSpriteSheet() {
  const f = $('#fileIn'); f.accept = 'image/*'; f.multiple = false; f.removeAttribute('webkitdirectory'); f.value = '';
  f.onchange = () => { const file = f.files[0]; if (!file) return; const r = new FileReader();
    r.onload = () => { const im = new Image(); im.onload = () => spriteSheetDialog(im, r.result, file.name.replace(/\.[^.]+$/, '').slice(0, 40)); im.onerror = () => toast('No se pudo abrir la imagen'); im.src = r.result; };
    r.readAsDataURL(file); };
  f.click();
}
function spriteSheetDialog(im, src, name) {
  const W = im.naturalWidth, H = im.naturalHeight;
  const sc = document.createElement('canvas'); sc.width = W; sc.height = H; const sg = sc.getContext('2d'); sg.drawImage(im, 0, 0);
  let px = null; try { px = sg.getImageData(0, 0, W, H).data; } catch (e) { }
  const alphaAt = (x, y) => px ? px[(y * W + x) * 4 + 3] : 255;
  const emptyRect = (x, y, w, h) => { if (!px) return false; for (let j = y; j < y + h; j += Math.max(1, h >> 5)) for (let i = x; i < x + w; i += Math.max(1, w >> 5)) if (alphaAt(i, j) > 8) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (alphaAt(i, j) > 8) return false; return true; };
  // adivinar la cuadrícula: columnas/filas totalmente transparentes separan los cuadros
  const guess = () => { if (!px) return { cols: 4, rows: 1 };
    const segs = (len, other, emptyLine) => { let n = 0, inS = false; for (let i = 0; i < len; i++) { const e = emptyLine(i); if (!e && !inS) { n++; inS = true; } else if (e) inS = false; } return n; };
    const colEmpty = (x) => { for (let y = 0; y < H; y++) if (alphaAt(x, y) > 8) return false; return true; }, rowEmpty = (y) => { for (let x = 0; x < W; x++) if (alphaAt(x, y) > 8) return false; return true; };
    let cols = segs(W, H, colEmpty), rows = segs(H, W, rowEmpty);
    if (cols < 1) cols = 1; if (rows < 1) rows = 1;
    if (cols === 1 && rows === 1) { if (W >= H * 2 && W % H === 0) cols = W / H; else if (H >= W * 2 && H % W === 0) rows = H / W; }
    return { cols: Math.min(64, cols), rows: Math.min(64, rows) }; };
  const g0 = guess();
  const st = { mode: 'grid', cols: g0.cols, rows: g0.rows, fw: Math.floor(W / g0.cols), fh: Math.floor(H / g0.rows), margin: 0, gap: 0, skip: true, perRow: g0.rows > 1, fps: 8, name };
  const dlg = openDialog('Hoja de sprites');
  const pv = el('canvas', { class: 'sspv' }), info = el('div', { class: 'note' });
  const rects = () => { const out = []; const fw = st.mode === 'grid' ? Math.floor((W - st.margin * 2 - st.gap * (st.cols - 1)) / st.cols) : st.fw, fh = st.mode === 'grid' ? Math.floor((H - st.margin * 2 - st.gap * (st.rows - 1)) / st.rows) : st.fh;
    if (fw < 1 || fh < 1) return { list: [], fw, fh, rowsN: 0 };
    const cols = st.mode === 'grid' ? st.cols : Math.max(1, Math.floor((W - st.margin * 2 + st.gap) / (fw + st.gap))), rows = st.mode === 'grid' ? st.rows : Math.max(1, Math.floor((H - st.margin * 2 + st.gap) / (fh + st.gap)));
    const list = []; for (let r = 0; r < rows; r++) { const row = []; for (let c = 0; c < cols; c++) { const x = st.margin + c * (fw + st.gap), y = st.margin + r * (fh + st.gap); if (x + fw > W || y + fh > H) continue; const e = st.skip && emptyRect(x, y, fw, fh); row.push({ x, y, e }); } list.push(row); }
    return { list, fw, fh, rowsN: rows }; };
  const draw = () => { const R = rects(), k = Math.min(1, 520 / W, 300 / H, 8), dk = Math.max(k, Math.min(8, 520 / W, 300 / H));
    pv.width = Math.round(W * dk); pv.height = Math.round(H * dk); const g = pv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, pv.width, pv.height); g.drawImage(im, 0, 0, pv.width, pv.height); g.lineWidth = 1;
    let n = 0, ri = 0; R.list.forEach(row => { ri++; row.forEach(c => { if (c.e) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(c.x * dk, c.y * dk, R.fw * dk, R.fh * dk); } else n++;
      g.strokeStyle = c.e ? 'rgba(255,255,255,.25)' : (st.perRow ? ['#ffd43b', '#4fe0fa', '#ff7cc8', '#7ff7c4', '#ffa94d'][(ri - 1) % 5] : '#ffd43b'); g.strokeRect(c.x * dk + .5, c.y * dk + .5, R.fw * dk - 1, R.fh * dk - 1); }); });
    info.textContent = n + ' cuadros de ' + R.fw + '×' + R.fh + ' px' + (st.perRow && R.list.filter(r => r.some(c => !c.e)).length > 1 ? ' · ' + R.list.filter(r => r.some(c => !c.e)).length + ' animaciones (una por fila)' : '') + ' · imagen de ' + W + '×' + H; };
  const num = (k, label, min) => frow(label, el('input', { type: 'number', min: min || 0, value: st[k], oninput: (e) => { st[k] = Math.max(min || 0, parseInt(e.target.value) || 0); draw(); } }));
  const box = el('div', {});
  const form = () => { box.innerHTML = '';
    box.append(frow('Nombre', el('input', { type: 'text', value: st.name, oninput: (e) => st.name = e.target.value })),
      frow('Cortar por', el('select', { onchange: (e) => { st.mode = e.target.value; form(); draw(); } }, el('option', { value: 'grid', selected: st.mode === 'grid' }, 'Columnas y filas'), el('option', { value: 'size', selected: st.mode === 'size' }, 'Tamaño del cuadro (px)'))),
      ...(st.mode === 'grid' ? [num('cols', 'Columnas', 1), num('rows', 'Filas', 1)] : [num('fw', 'Ancho del cuadro (px)', 1), num('fh', 'Alto del cuadro (px)', 1)]),
      num('margin', 'Margen del borde (px)'), num('gap', 'Espacio entre cuadros (px)'),
      frow('Saltar cuadros vacíos', el('button', { class: 'check', onclick: (e) => { st.skip = !st.skip; e.currentTarget.innerHTML = ''; if (st.skip) e.currentTarget.append(icon('check')); draw(); } }, st.skip ? icon('check') : '')),
      frow('Una animación por fila', el('button', { class: 'check', onclick: (e) => { st.perRow = !st.perRow; e.currentTarget.innerHTML = ''; if (st.perRow) e.currentTarget.append(icon('check')); draw(); } }, st.perRow ? icon('check') : '')),
      num('fps', 'Velocidad (cuadros por segundo)', 1),
      el('button', { class: 'pfb', onclick: () => { const g = guess(); Object.assign(st, { mode: 'grid', cols: g.cols, rows: g.rows, margin: 0, gap: 0 }); form(); draw(); } }, '✨ Detectar automático')); };
  form();
  const make = () => { const R = rects(); const rowsF = R.list.map(row => row.filter(c => !c.e)).filter(row => row.length); const all = [].concat(...rowsF);
    if (!all.length) { toast('No hay cuadros: revisa columnas y filas'); return; }
    const kw = Math.max(R.fw, R.fh) <= 32 ? 2 : Math.max(0.02, Math.min(1, 96 / Math.max(R.fw, R.fh))), tile = curCat === 'tile';
    const a = { id: uid(), cat: curCat, name: (st.name || 'Sprite').slice(0, 40), team: curCat === 'actor' ? 'npc' : 'neutral', frames: [], pxSize: 16, fps: st.fps || 8,
      image: src, sheet: all.map(c => [c.x, c.y, R.fw, R.fh]), smooth: Math.max(R.fw, R.fh) <= 64 ? 'no' : 'si', w: tile ? CELL : Math.round(R.fw * kw), h: tile ? CELL : Math.round(R.fh * kw),
      solid: tile || curCat === 'prop', hitbox: 'completo', physics: curCat === 'actor' ? 'dinamico' : (curCat === 'prop' ? 'estatico' : 'ninguna'),
      gravityScale: 1, cameraFollow: false, hud: false, template: curCat === 'weapon', flip: true, color: '#8e9aaf', shape: 'rect', text: '', fontSize: 22, textColor: '#ffffff', scripts: [], layer: LAYER[curCat], comps: [], logics: [] };
    if (st.perRow && rowsF.length > 1) { a.animFrom = 1; a.animTo = rowsF[0].length; let at = rowsF[0].length; a.anims = [];
      rowsF.slice(1).forEach((row, i) => { a.anims.push({ id: uid(), name: ANIM_PRESETS[i] || ('fila' + (i + 2)), fps: st.fps || 8, loop: true, from: at + 1, to: at + row.length }); at += row.length; });
      ensureAnimator(a); }
    else { a.animFrom = 1; a.animTo = all.length; }
    P.assets.push(a); brush = a.id; tool = 'pintar'; commit(); closeDialog(dlg); renderSheet(); renderTools();
    toast('✓ ' + a.name + ': ' + all.length + ' cuadros' + (a.anims && a.anims.length ? ', ' + (a.anims.length + 1) + ' animaciones (cámbiales el nombre en "Animaciones")' : '')); };
  dlg.body.append(el('div', { class: 'sswrap' }, pv), info, box, el('button', { class: 'addbtn green', style: 'margin-top:10px;width:100%', onclick: make }, icon('plus'), ' Crear recurso'));
  draw();
}
function importImages(folder) {
  const f = $('#fileIn');
  f.accept = 'image/*'; f.multiple = true; f.value = '';
  if (folder) f.setAttribute('webkitdirectory', ''); else f.removeAttribute('webkitdirectory');
  f.onchange = async () => {
    const files = [...f.files].filter(x => /^image\//.test(x.type) || /\.(png|jpe?g|gif|webp)$/i.test(x.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 400);
    f.multiple = false; f.removeAttribute('webkitdirectory');
    if (!files.length) { toast('No se encontraron imágenes'); return; }
    toast('Importando ' + files.length + ' imágenes…');
    let n = 0, first = null;
    for (const file of files) {
      try {
        const src = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(file); });
        const im = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
        const md = Math.max(im.naturalWidth, im.naturalHeight); if (!md) continue;
        // sin límite de píxeles: se guarda la imagen con su resolución original (máx. 8192, el límite de los navegadores)
        const ks = Math.min(1, 8192 / md), cw = Math.max(1, Math.round(im.naturalWidth * ks)), ch = Math.max(1, Math.round(im.naturalHeight * ks));
        const c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = ks < 1; g.drawImage(im, 0, 0, cw, ch);
        // tamaño en el mapa (se puede cambiar en "Tamaño"): las imágenes grandes se muestran a un tamaño cómodo
        const kw = Math.max(cw, ch) <= 32 ? 2 : Math.max(0.02, Math.min(1, 96 / Math.max(cw, ch)));
        const tile = curCat === 'tile';
        const a = { id: uid(), cat: curCat, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), team: curCat === 'actor' ? 'npc' : 'neutral', frames: [], pxSize: 16, fps: 6,
          image: ks === 1 && /^data:image\/(png|gif|webp)/.test(src) ? src : c.toDataURL('image/png'), w: tile ? CELL : Math.round(cw * kw), h: tile ? CELL : Math.round(ch * kw),
          solid: tile || curCat === 'prop', hitbox: 'completo', physics: curCat === 'actor' ? 'dinamico' : (curCat === 'prop' ? 'estatico' : 'ninguna'),
          gravityScale: 1, cameraFollow: false, hud: false, template: curCat === 'weapon', flip: true, color: '#8e9aaf', shape: 'rect', text: '', fontSize: 22, textColor: '#ffffff', scripts: [], layer: LAYER[curCat] };
        P.assets.push(a); n++; if (!first) first = a.id;
      } catch (e) { }
    }
    if (first) brush = first;
    commit(); renderSheet(); toast('✓ ' + n + ' recursos importados en ' + CATS.find(c => c[0] === curCat)[1]);
  };
  f.click();
}
function duplicateAsset(id) {
  const a = A(id); if (!a) return;
  const d = clone(a); d.id = uid(); d.name = a.name + ' 2'; d.scripts.forEach(s => s.id = uid());
  P.assets.splice(P.assets.indexOf(a) + 1, 0, d); commit(); renderSheet(); return d;
}
function deleteAsset(id) {
  const a = A(id); if (!a) return;
  const uses = P.scenes.reduce((n, s) => n + s.objects.filter(o => o.asset === id).length + Object.values(s.tiles).filter(t => t === id).length, 0);
  if (!confirm(`¿Borrar "${a.name}"?` + (uses ? `\nSe quitará de la escena (${uses} usos).` : ''))) return;
  P.assets = P.assets.filter(x => x.id !== id);
  P.scenes.forEach(s => { s.objects = s.objects.filter(o => o.asset !== id); [s.tiles].concat((s.layers || []).map(l => l.tiles)).forEach(T => { for (const k in T) if (T[k] === id) delete T[k]; }); });
  if (brush === id) brush = null; selObj = null;
  commit(); closeDrawers(); renderSheet();
}

// arrastrar el panel inferior
(() => {
  const sheet = $('#sheet'), grab = $('#grab');
  let st = null;
  grab.addEventListener('pointerdown', (e) => { grab.setPointerCapture(e.pointerId); st = { y: e.clientY, h: sheet.offsetHeight, moved: false }; sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', (e) => { if (!st) return; const dy = e.clientY - st.y; if (Math.abs(dy) > 4) st.moved = true; sheet.style.height = Math.max(70, Math.min(window.innerHeight * 0.9, st.h - dy)) + 'px'; });
  grab.addEventListener('pointerup', () => {
    if (!st) return;
    sheet.style.transition = ''; const h = sheet.offsetHeight, H = window.innerHeight; sheet.style.height = '';
    sheet.classList.remove('min', 'mid', 'max');
    if (!st.moved) { const order = ['mid', 'max', 'min']; const cur = st.h < H * 0.3 ? 'min' : st.h > H * 0.6 ? 'max' : 'mid'; sheet.classList.add(order[(order.indexOf(cur) + 1) % 3]); }
    else sheet.classList.add(h < H * 0.25 ? 'min' : h > H * 0.62 ? 'max' : 'mid');
    st = null;
  });
})();

// ================= cajones =================
let openDrawer = null, inspId = null, inspPainterFrom = false;
const closedSecs = new Set();
function showDrawer(id) { closeDrawers(); $('#' + id).hidden = false; $('#shade').hidden = false; $('#shade').classList.toggle('clear', id === 'inspector'); openDrawer = id; }
function closeDrawers() { $('#inspector').classList.remove('sidefree'); if (typeof closeObjEditor === 'function') closeObjEditor(); ['inspector', 'sceneDlg'].forEach(i => $('#' + i).hidden = true); $('#shade').hidden = true; openDrawer = null; hideMenu(); if (P) renderSheet(); }
// abrir las propiedades de un recurso al lado del mapa (sin el editor del objeto): el mapa se sigue viendo y se puede tocar,
// y al seleccionar otro objeto del mapa el panel cambia a ese objeto
function openInspectorSide(id) { if (!A(id)) return; inspId = id; showDrawer('inspector'); $('#shade').hidden = true; $('#inspector').classList.add('sidefree'); renderInspector(); }
function sideFollowSel() { if (openDrawer === 'inspector' && $('#inspector').classList.contains('sidefree') && selObj && selObj.asset !== inspId && A(selObj.asset)) { inspId = selObj.asset; renderInspector(); } }
function refreshDrawers() { if (openDrawer === 'inspector') { if (A(inspId)) renderInspector(); else closeDrawers(); } else if (openDrawer === 'sceneDlg') renderSceneDlg(); }
$('#shade').addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach(g => g.addEventListener('click', closeDrawers));

function sec(key, title, ...rows) {
  const closed = closedSecs.has(key);
  const head = el('div', { class: 'sec' + (closed ? ' closed' : ''), onclick: () => { closedSecs.has(key) ? closedSecs.delete(key) : closedSecs.add(key); refreshDrawers(); } },
    el('span', { class: 'tri' }, '▼'), el('span', { class: 'st' }, title), icon('gear', 'sg'));
  return closed ? [head] : [head, el('div', {}, ...rows)];
}
function frow(label, ...v) { return el('div', { class: 'frow' }, el('label', {}, label), el('div', { class: 'fv' }, ...v)); }
function tIn(obj, key, after) { return el('input', { type: 'text', value: obj[key] || '', oninput: (e) => { obj[key] = e.target.value; commitSoon(); if (after) after(); } }); }
function nIn(obj, key, cls, step) { return el('input', { type: 'number', class: cls || '', step: step || 1, value: obj[key], oninput: (e) => { obj[key] = parseFloat(e.target.value) || 0; commitSoon(); } }); }
function sIn(obj, key, opts, after) {
  const s = el('select', { onchange: (e) => { obj[key] = e.target.value; commit(); if (after) after(); } });
  opts.forEach(([v, l]) => s.append(el('option', { value: v, selected: String(obj[key]) === String(v) }, l))); return s;
}
function cIn(obj, key) { return el('input', { type: 'color', value: obj[key] || '#888888', oninput: (e) => { obj[key] = e.target.value; commitSoon(); } }); }
function chk(obj, key, after) { return el('button', { class: 'check', onclick: () => { obj[key] = !obj[key]; commit(); if (after) after(); refreshDrawers(); } }, obj[key] ? icon('check') : ''); }

function openInspector(id) { if (typeof openObjEditor === 'function' && P) return openObjEditor(id); inspId = id; showDrawer('inspector'); renderInspector(); }
function renderInspector() {
  const a = A(inspId), body = $('#inspBody'); body.innerHTML = '';
  if (!a) return;
  const cv = el('canvas', { width: 64, height: 64 }); paintThumb(cv, a);
  const team = TEAMS.find(t => t[0] === a.team) || TEAMS[0];
  body.append(el('div', { class: 'ihead' },
    el('div', { class: 'ithumb' }, cv, el('button', { class: 'pen', title: 'Dibujar', onclick: () => openPainter(a.id) }, icon('pencil'))),
    el('div', { class: 'ititle' }, el('button', { class: 'x', onclick: closeDrawers }, icon('close')),
      el('div', { class: 't1' }, CATS.find(c => c[0] === a.cat)[1]), el('div', { class: 't2' }, P.name))));
  body.append(...sec('basic', 'Atributos básicos',
    frow('Nombre', tIn(a, 'name')),
    frow('Equipo', el('button', { class: 'team', style: 'background:' + team[2], onclick: () => { const i = TEAMS.indexOf(team); a.team = TEAMS[(i + 1) % TEAMS.length][0]; commit(); renderInspector(); } }, team[1])),
    a.cat !== 'tile' ? frow('Tamaño', nIn(a, 'w', 'half'), nIn(a, 'h', 'half')) : null,
    el('p', { class: 'note' }, 'El equipo sirve para los choques: "Al chocar con #enemigo", "#jugador"...')));
  if (a.cat === 'tile') {
    body.append(...sec('tile', 'Tile',
      frow('Impedir paso', chk(a, 'solid')),
      frow('Hitbox', sIn(a, 'hitbox', [['completo', 'Completo'], ['plataforma', 'Plataforma (solo arriba)'], ['pequeno', 'Pequeño']])),
      frow('Animación fps', nIn(a, 'fps'))));
  } else {
    body.append(...sec('phys', 'Física',
      frow('Tipo', sIn(a, 'physics', [['ninguna', 'Ninguna'], ['estatico', 'Estático'], ['dinamico', 'Dinámico (gravedad)']], renderInspector)),
      a.physics === 'estatico' ? frow('Impedir paso', chk(a, 'solid')) : null,
      a.physics === 'dinamico' ? frow('Gravedad ×', nIn(a, 'gravityScale', '', 0.1)) : null,
      frow('Cámara me sigue', chk(a, 'cameraFollow')),
      frow('Siempre activo', chk(a, 'always')),
      frow('Solo se crea con bloque', chk(a, 'template')),
      el('p', { class: 'note' }, 'Las armas normalmente "solo se crean con bloque": el jugador las dispara con "Crear".')));
    body.append(...sec('look', 'Apariencia',
      frow('Animación fps', nIn(a, 'fps')),
      a.sheet ? frow('Cuadros (de / a)', nIn(a, 'animFrom', 'half'), nIn(a, 'animTo', 'half')) : null,
      a.sheet ? el('p', { class: 'note' }, 'Esta imagen tiene ' + a.sheet.length + ' cuadros. Elige cuáles se animan (ej: 1 a 3 = caminar).') : null,
      frow('Mirar al moverse', chk(a, 'flip')),
      frow('Fijo en pantalla', chk(a, 'hud')),
      frow('Capa', nIn(a, 'layer')),
      frow('Texto', tIn(a, 'text')),
      frow('Texto tamaño', nIn(a, 'fontSize', 'half'), cIn(a, 'textColor')),
      el('p', { class: 'note' }, 'En el texto usa {variable}, ej: Vidas: {vidas}')));
    body.append(...sec('logic', 'Lógica', ...logicBlocks(a)));
  }
  body.append(el('div', { class: 'btnrow' },
    el('button', { onclick: () => { brush = a.id; tool = 'pintar'; curCat = a.cat; renderTools(); closeDrawers(); } }, icon('brush'), ' Usar'),
    el('button', { onclick: () => { const d = duplicateAsset(a.id); if (d) openInspector(d.id); } }, icon('copy'), ' Duplicar'),
    el('button', { class: 'danger', onclick: () => deleteAsset(a.id) }, icon('trash'), ' Borrar')));
}

// ---- bloques de lógica ----
function paramInput(type, holder, idx, def, extra) {
  if (holder.args[idx] === undefined) holder.args[idx] = def;
  const val = holder.args[idx];
  const set = (v) => { holder.args[idx] = v; commitSoon(); };
  const mkSel = (opts) => {
    const s = el('select', { onchange: (e) => { holder.args[idx] = e.target.value; commit(); } });
    let found = false;
    opts.forEach(([v, l]) => { const o = el('option', { value: v }, l); if (String(v) === String(holder.args[idx])) { o.selected = true; found = true; } s.append(o); });
    if (!found && holder.args[idx] !== '') s.prepend(el('option', { value: holder.args[idx], selected: true }, holder.args[idx] + ' (?)'));
    return s;
  };
  switch (type) {
    case 'num': return el('span', { class: 'small' }, extra ? extra + ' ' : '', el('input', { type: 'number', value: val, step: 'any', oninput: (e) => set(parseFloat(e.target.value) || 0) }));
    case 'str': return el('input', { type: 'text', value: val, oninput: (e) => set(e.target.value) });
    case 'key': return mkSel(KEYS);
    case 'sound': return mkSel(SOUNDS);
    case 'op': return mkSel(OPS.map(o => [o, o]));
    case 'var': if (!val && P.vars[0]) holder.args[idx] = P.vars[0].name; return mkSel(P.vars.map(v => [v.name, v.name]));
    case 'scene': if (!val && P.scenes[0]) holder.args[idx] = P.scenes[0].name; return mkSel(P.scenes.map(s => [s.name, s.name]));
    case 'asset': {
      if (!val) { const w = P.assets.find(a => a.cat === 'weapon') || P.assets[0]; holder.args[idx] = w ? w.name : ''; }
      return mkSel(P.assets.filter(a => a.cat !== 'tile').map(a => [a.name, a.name]));
    }
    case 'target': {
      const names = [...new Set(P.assets.filter(a => a.cat !== 'tile').map(a => a.name))];
      return mkSel([['*', 'cualquiera'], ['jugador', '#jugador'], ['enemigo', '#enemigo'], ['npc', '#npc'], ['suelo', '#suelo (tiles)']].concat(names.map(n => [n, n])));
    }
  }
}
function logicBlocks(a) {
  const out = [];
  a.scripts.forEach((sc, si) => {
    const def = EVENTS[sc.ev] || EVENTS.inicio;
    const evSel = el('select', { onchange: (e) => { sc.ev = e.target.value; sc.args = []; commit(); renderInspector(); } });
    Object.entries(EVENTS).forEach(([k, d]) => evSel.append(el('option', { value: k, selected: k === sc.ev }, d.label)));
    const head = el('div', { class: 'head' }, 'CUANDO', evSel, ...def.p.map(([t, d, ex], i) => paramInput(t, sc, i, d, ex)),
      el('span', { class: 'ctl' },
        el('button', { onclick: () => { if (si > 0) { a.scripts.splice(si - 1, 0, a.scripts.splice(si, 1)[0]); commit(); renderInspector(); } } }, '▲'),
        el('button', { onclick: () => { const d = clone(sc); d.id = uid(); a.scripts.splice(si + 1, 0, d); commit(); renderInspector(); } }, '⧉'),
        el('button', { onclick: () => { a.scripts.splice(si, 1); commit(); renderInspector(); } }, '✕')));
    const body = el('div', { class: 'body' });
    sc.actions.forEach((act, ai) => {
      const d = ACTIONS[act.a]; if (!d) return;
      body.append(el('div', { class: 'blk', style: 'background:' + CAT_COLORS[d.cat] }, el('span', { class: 'lbl' }, d.label),
        ...d.p.map(([t, dd, ex], i) => paramInput(t, act, i, dd, ex)),
        el('span', { class: 'ctl' },
          el('button', { onclick: () => { if (ai > 0) { sc.actions.splice(ai - 1, 0, sc.actions.splice(ai, 1)[0]); commit(); renderInspector(); } } }, '▲'),
          el('button', { onclick: () => { if (ai < sc.actions.length - 1) { sc.actions.splice(ai + 1, 0, sc.actions.splice(ai, 1)[0]); commit(); renderInspector(); } } }, '▼'),
          el('button', { onclick: () => { sc.actions.splice(ai, 1); commit(); renderInspector(); } }, '✕'))));
    });
    body.append(el('button', { class: 'addact', onclick: (e) => actionMenu(e.currentTarget, (k) => { sc.actions.push({ a: k, args: [] }); commit(); renderInspector(); }) }, '＋ añadir bloque'));
    out.push(el('div', { class: 'script' }, head, body));
  });
  out.push(el('button', { class: 'addev', onclick: () => { a.scripts.push({ id: uid(), ev: 'inicio', args: [], actions: [] }); commit(); renderInspector(); } }, '＋ Nuevo evento'));
  return out;
}
function actionMenu(anchor, cb) {
  const items = []; let cat = null;
  Object.entries(ACTIONS).forEach(([k, d]) => { if (d.cat !== cat) { cat = d.cat; items.push({ cat }); } items.push([d.label, () => cb(k), false, CAT_COLORS[d.cat]]); });
  showMenu(anchor, items);
}

// ================= menús / avisos =================
function showMenu(anchor, items) {
  const m = $('#menu'); m.innerHTML = '';
  for (const it of items.filter(Boolean)) {
    if (it.cat) { m.append(el('div', { class: 'cat' }, it.cat)); continue; }
    const [label, fn, danger, color, ic] = it;
    m.append(el('div', { class: 'mi', style: danger ? 'color:#ff6b6b' : '', onclick: () => { hideMenu(); fn(); } }, color ? el('i', { style: 'background:' + color }) : null, ic ? icon(ic) : null, label));
  }
  m.hidden = false;
  const r = anchor.getBoundingClientRect(), h = Math.min(m.scrollHeight, window.innerHeight * 0.7), w = m.offsetWidth;
  m.style.left = Math.max(6, Math.min(r.left, window.innerWidth - w - 6)) + 'px';
  m.style.top = Math.max(6, Math.min(r.bottom + 4, window.innerHeight - h - 6)) + 'px';
}
function hideMenu() { $('#menu').hidden = true; }
document.addEventListener('pointerdown', (e) => { const m = $('#menu'); if (!m.hidden && !m.contains(e.target) && !e.target.closest('.addact,.more,.acard')) hideMenu(); });
let toastT = 0;
function toast(t) { const d = $('#toast'); d.textContent = t; d.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => d.hidden = true, 2200); }

// ================= escena / juego =================
$('#titleBtn').addEventListener('click', () => { settingsMode = 'scene'; showDrawer('sceneDlg'); renderSceneDlg(); });
function refreshSettings() { if (!$('#board').hidden) renderGameDlg(); else if (settingsMode === 'data') renderDataDlg(); else renderSceneDlg(); }
// renombrar una variable global: también cambia todos los scripts, la música ligada y los shaders (var_NOMBRE) que la usan
function renameGlobalVar(PP, v, oldName) {
  const n = v.name;
  if (!n || PP.vars.some(x => x !== v && x.name === n)) { toast(n ? 'Ya hay una variable con ese nombre' : 'El nombre no puede estar vacío'); v.name = oldName; return false; }
  if (n === oldName) return true;
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walk); return; }
    if (o.e === 'gvar' && o.name === oldName) o.name = n;
    if (o.variable === oldName) o.variable = n;
    if (/^(var_sumar|var_poner|si_var)$/.test(o.a) && Array.isArray(o.args) && o.args[0] === oldName) o.args[0] = n;
    for (const k in o) { const x = o[k]; if (x && typeof x === 'object') walk(x); else if (typeof x === 'string' && x.length < 5000 && x.includes(brace)) o[k] = x.split(brace).join('{' + n + '}'); } };
  const brace = '{' + oldName + '}';
  for (const k in PP) if (k !== 'vars') walk(PP[k]);
  if (v.music) { const m = (PP.musics || []).find(m => m.id === v.music); if (m) m.name = n; }
  const re = new RegExp('\\bvar_' + oldName.replace(/[^\w]/g, '_') + '\\b', 'g');
  (PP.shaders || []).forEach(sh => { if (sh.code) sh.code = sh.code.replace(re, 'var_' + n.replace(/[^\w]/g, '_')); });
  return true;
}
// casilla del nombre de una variable global
function varNameIn(PP, v, done) {
  let orig = v.name;
  return el('input', { type: 'text', value: v.name, onfocus: () => { orig = v.name; },
    oninput: (e) => { v.name = e.target.value.replace(/[^\wáéíóúñ]/gi, ''); },
    onchange: (e) => { if (!renameGlobalVar(PP, v, orig)) e.target.value = v.name; orig = v.name; done ? done() : commit(); } });
}
function varsSection() {
  const vl = el('div', {});
  P.vars.forEach((v, i) => vl.append(el('div', { class: 'vrow' },
    varNameIn(P, v),
    el('select', { title: 'Tipo', style: 'width:auto', onchange: (e) => { v.type = e.target.value === 'número' ? undefined : e.target.value; v.value = v.type ? '' : 0; commit(); refreshSettings(); } }, ...['número', 'texto', 'lista'].map(t => el('option', { value: t, selected: (v.type || 'número') === t }, t))),
    el('input', { type: v.type ? 'text' : 'number', value: v.value == null ? '' : v.value, title: v.type === 'lista' ? 'Elementos separados por comas' : 'Valor inicial', placeholder: v.type === 'lista' ? 'a, b, c' : '', oninput: (e) => { v.value = v.type ? e.target.value : (parseFloat(e.target.value) || 0); commitSoon(); } }),
    el('button', { title: 'Mostrar en pantalla', onclick: () => { v.show = v.show === false; commit(); refreshSettings(); } }, icon(v.show === false ? 'eyeoff' : 'eye')),
    el('button', { title: 'Compartida en red (multijugador)', class: v.net ? 'neton' : 'netoff', onclick: () => { v.net = !v.net; commit(); refreshSettings(); } }, '🌐'),
    el('button', { onclick: () => { P.vars.splice(i, 1); commit(); refreshSettings(); } }, '✕'))));
  vl.append(el('button', { class: 'addact', onclick: () => { let i = 1; while (P.vars.some(v => v.name === 'var' + i)) i++; P.vars.push({ name: 'var' + i, value: 0, show: true }); commit(); refreshSettings(); } }, '＋ variable'));
  return sec('vars', 'Variables globales', vl, el('p', { class: 'note' }, 'El ojo = se muestra arriba a la izquierda mientras juegas.'));
}
// multijugador: al empezar el juego sale la sala "Crear partida / Unirse"; el anfitrión ve un puerto y los demás lo escriben
function netSection() {
  P.net = P.net || {};
  const N = P.net, actorsList = P.assets.filter(a => a.cat === 'actor'); if (N.on && !N.max) N.max = 8;
  const rows = [frow('Activar multijugador', chk(N, 'on', () => refreshSettings()))];
  if (N.on) rows.push(
    frow('Máximo de jugadores', nIn(N, 'max')),
    frow('Puerto fijo (vacío = al azar)', el('input', { type: 'number', value: N.port || '', placeholder: 'al azar', oninput: (e) => { N.port = parseInt(e.target.value) || 0; commitSoon(); } })),
    frow('Personaje de cada jugador', el('select', { onchange: (e) => { N.player = e.target.value; commit(); } }, el('option', { value: '' }, 'El que sigue la cámara'), ...actorsList.map(a => el('option', { value: a.id, selected: N.player === a.id }, a.name)))));
  return sec('net', 'Multijugador', ...rows, el('p', { class: 'note', style: 'white-space:pre-line' }, 'Al jugar sale "Crear partida" o "Unirse". El que crea ve un puerto (por ejemplo 43125); los demás tocan Unirse y escriben ese número. En la misma Wi-Fi se encuentran solos; desde otra red se escribe IP:puerto y hay que abrir el puerto en el router.\n• Variables con 🌐: se comparten entre todos.\n• Componente "Sincronizado en red": el anfitrión lo controla y todos lo ven igual.\n• Sistema → Multijugador: enviar mensajes a los otros (llegan como "Al recibir mensaje"); al entrar o salir alguien llega el mensaje "jugador_entra" / "jugador_sale".'));
}
function exportSection() {
  const out = sec('export', 'Exportar',
    el('div', { class: 'btnrow' },
      el('button', { onclick: () => exportExe(P) }, icon('box'), ' Windows .exe'),
      el('button', { onclick: () => exportApk(P) }, icon('box'), ' Android .apk'),
      el('button', { onclick: () => exportAndroid(P) }, icon('box'), ' Android / Mac / Linux'),
      el('button', { onclick: () => exportGame(P) }, icon('box'), ' Página .html'),
      el('button', { onclick: async () => { commit(); const p = await projectWithSounds(P); saveFile(P.name + '.forja', JSON.stringify(p), 'application/json', 'forja'); } }, icon('save'), ' Proyecto .forja')),
    el('p', { class: 'note' }, 'Windows .exe: crea tu juego al instante en una carpeta. Android / Mac / Linux: crea un proyecto que GitHub compila para las 4 plataformas a la vez (instrucciones dentro).'));
  return out;
}
function renderSceneDlg() {
  const s = S(), b = $('#sceneBody'); b.innerHTML = '';
  const ui = s.kind === 'ui';
  b.append(el('div', { class: 'ihead' }, el('div', { class: 'ititle', style: 'text-align:left' }, el('div', { class: 't1' }, ui ? 'Interfaz' : 'Mapa'), el('div', { class: 't2' }, P.name)),
    el('button', { class: 'x', style: 'background:#333336;border:2px solid #000;border-radius:12px;width:44px;height:44px;color:#fff', onclick: closeDrawers }, icon('close'))));
  const upd = () => { $('#titleBtn').textContent = S().name; };
  if (ui) {
    b.append(...sec('scene', 'Interfaz',
      el('div', { class: 'frow' }, el('label', {}, 'Nombre'), el('div', { class: 'fv' }, el('input', { type: 'text', value: s.name, onchange: (e) => { renameScene(s, e.target.value || s.name); commit(); upd(); } }))),
      frow('Mostrar al empezar el juego', chk(s, 'showOnStart')),
      frow('Oscurecer el fondo', nIn(s, 'dim'), el('span', { class: 'unit' }, '%')),
      frow('Tamaño de pantalla (px)', nIn(s, 'viewW', 'half'), nIn(s, 'viewH', 'half')),
      el('p', { class: 'note' }, 'Ábrela o ciérrala desde cualquier script con Comando → Sistema → "Abrir interfaz" / "Cerrar interfaz". Si tiene un Joystick o botones que funcionan como tecla, reemplaza los controles táctiles normales.')));
  } else {
    b.append(...sec('scene', 'Mapa',
      el('div', { class: 'frow' }, el('label', {}, 'Nombre'), el('div', { class: 'fv' }, el('input', { type: 'text', value: s.name, onchange: (e) => { renameScene(s, e.target.value || s.name); commit(); upd(); } }))),
      frow('Tipo', sIn(s, 'mode', [['plataformas', 'Plataformas'], ['rpg', 'RPG (vista desde arriba)']], () => { if (s.mode === 'rpg') s.gravity = 0; else if (!s.gravity) s.gravity = 1800; commit(); renderSceneDlg(); })),
      frow('Color del cielo', cIn(s, 'bg'), el('button', { class: 'check', style: 'width:auto;padding:0 12px;font-size:15px', onclick: () => pickImage(src => { s.bgImage = src; commit(); renderSceneDlg(); }) }, 'Imagen'),
        s.bgImage ? el('button', { class: 'check', onclick: () => { s.bgImage = null; commit(); renderSceneDlg(); } }, '✕') : null),
      frow('Tamaño (celdas)', nIn(s, 'cols', 'half'), nIn(s, 'rows', 'half')),
      frow('Gravedad', nIn(s, 'gravity', '', 50)),
      frow('Física realista', el('button', { class: 'check', onclick: () => { s.realPhysics = s.realPhysics === false; commit(); renderSceneDlg(); } }, s.realPhysics !== false ? icon('check') : '')),
      el('p', { class: 'note' }, 'Encendida: los objetos con el componente "Física realista" giran, ruedan, rebotan y se apilan, y los esqueletos caen como ragdoll. Apagada: caen de forma simple, sin girar. También se cambia en el juego con Comando → Sistema → "Física realista".'),
      frow('Actualizar todo el mapa', chk(s, 'updateAll')),
      el('p', { class: 'note' }, 'Apagado (recomendado): solo se mueve lo que está cerca de la cámara, así los niveles enormes no dan lag. Lo que tiene "Siempre activo" se mueve igual.'),
      frow('Cámara (px)', nIn(s, 'viewW', 'half'), nIn(s, 'viewH', 'half')),
      frow('Zoom inicial de la cámara', nIn(s, 'camZoom', '', 0.1))));
  }
  if (!ui) b.append(...musicSection(P, commit, renderSceneDlg), ...shaderSection(P, commit, renderSceneDlg, () => stage));
  b.append(...varsSection());
}
// ---- shaders de pantalla: efectos escritos en GLSL (sirven para todo el juego) ----
function shaderSection(PP, commit, redraw, srcCanvas) {
  PP.shaders = PP.shaders || [];
  const rows = PP.shaders.map((sh, i) => el('div', { class: 'musrow shrow' },
    el('div', { class: 'musline' }, el('span', { class: 'music' }, '✨'),
      el('input', { type: 'text', value: sh.name, title: 'Nombre (para encenderlo o apagarlo con un script)', onchange: (e) => { const n = e.target.value.trim().slice(0, 30); if (!n || PP.shaders.some(x => x !== sh && x.name === n)) { toast('Ese nombre ya existe'); e.target.value = sh.name; return; } sh.name = n; commit(); } }),
      el('button', { class: 'check', style: 'width:auto;padding:0 12px', onclick: () => openShaderEditor(PP, sh, commit, srcCanvas) }, '✎ Código'),
      el('button', { class: 'check', title: 'Borrar', onclick: () => { PP.shaders.splice(i, 1); commit(); redraw(); } }, '✕')),
    el('div', { class: 'musline' }, el('label', {}, 'Encendido al empezar'), el('button', { class: 'check', onclick: () => { sh.on = sh.on === false; commit(); redraw(); } }, sh.on !== false ? icon('check') : ''),
      i > 0 ? el('button', { class: 'check', style: 'width:auto;padding:0 10px', title: 'Se aplica antes', onclick: () => { PP.shaders.splice(i, 1); PP.shaders.splice(i - 1, 0, sh); commit(); redraw(); } }, '▲ subir') : null)));
  const add = el('button', { class: 'addbtn green', onclick: (e) => showMenu(e.currentTarget, ShaderFX().PRESETS.map(([n, code]) => [n, () => {
    let k = PP.shaders.length + 1; while (PP.shaders.some(x => x.name === 'efecto' + k)) k++;
    const sh = { id: uid(), name: 'efecto' + k, code, on: true }; PP.shaders.push(sh); commit(); redraw(); openShaderEditor(PP, sh, commit, srcCanvas); }, false, null, 'star'])) }, icon('plus'), ' Shader');
  return sec('shaders', 'Shaders (efectos de pantalla)', ...rows, add, el('p', { class: 'note' }, 'Efectos para todo el juego: blanco y negro, TV vieja, agua, noche… o escribe el tuyo. Si hay varios, se aplican uno tras otro (de arriba a abajo). Desde un script: Sistema → Técnico → "Shader: encender / apagar".'));
}
function openShaderEditor(PP, sh, commit, srcCanvas) {
  const SF = ShaderFX(), fx = SF.create({ keep: true }); const varNames = (PP.vars || []).map(v => v.name);
  const dlg = openDialog('Shader: ' + sh.name, () => { closeDialog(dlg); });
  if (!fx) { dlg.body.append(el('p', { class: 'note' }, 'Este equipo no tiene WebGL: no se puede ver la vista previa.')); }
  const src = document.createElement('canvas');
  const snap = () => { const s0 = srcCanvas && srcCanvas(); if (s0 && s0.width) { src.width = Math.min(640, s0.width); src.height = Math.round(src.width * s0.height / s0.width); src.getContext('2d').drawImage(s0, 0, 0, src.width, src.height); }
    else { src.width = 320; src.height = 180; const g = src.getContext('2d'), gr = g.createLinearGradient(0, 0, 320, 180); gr.addColorStop(0, '#5ac8fa'); gr.addColorStop(1, '#ffcc00'); g.fillStyle = gr; g.fillRect(0, 0, 320, 180); } };
  snap();
  const err = el('pre', { class: 'sherr' }), ta = el('textarea', { class: 'shcode', spellcheck: false }); ta.value = sh.code || '';
  let cur = null, t0 = performance.now(), mouse = [0.5, 0.5], alive = true;
  const build = () => { if (!fx) return; const c = fx.compile(ta.value, varNames); if (c.err) { err.textContent = '⚠ ' + c.err; err.hidden = false; } else { cur = c; err.hidden = true; } };
  let tm = 0; ta.addEventListener('input', () => { sh.code = ta.value; clearTimeout(tm); tm = setTimeout(() => { build(); commit(); }, 300); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); const a = ta.selectionStart; ta.setRangeText('  ', a, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } e.stopPropagation(); });
  if (fx) { fx.canvas.className = 'shpv'; fx.canvas.addEventListener('pointermove', (e) => { const r = fx.canvas.getBoundingClientRect(); mouse = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }); }
  const vals = {}; (PP.vars || []).forEach(v => vals[v.name] = parseFloat(v.value) || 0);
  const loop = () => { if (!alive || !dlg.body.isConnected) { alive = false; if (fx) fx.free(); return; } if (fx && cur) fx.run(src, [cur], { tiempo: (performance.now() - t0) / 1000, raton: mouse, vars: vals }); requestAnimationFrame(loop); };
  const presets = el('div', { class: 'shpresets' }, ...SF.PRESETS.map(([n, code]) => el('button', { class: 'bdchip', onclick: () => { if (ta.value.trim() && ta.value !== code && !confirm('¿Cambiar tu código por "' + n + '"?')) return; ta.value = code; sh.code = code; build(); commit(); } }, n)));
  const help = el('details', { class: 'shhelp' }, el('summary', {}, '¿Cómo se escribe un shader?'), el('pre', {},
`Escribe la función "efecto": recibe uv (la posición en la pantalla, de 0 a 1;
0,0 es abajo a la izquierda) y devuelve el color (r, g, b, a de 0 a 1).

  vec4 efecto(vec2 uv) {
    vec4 c = pantalla(uv);     // el color del juego en ese punto
    c.rgb *= 0.5;              // más oscuro
    return c;
  }

Puedes usar:
  pantalla(uv)   color del juego en cualquier punto (para mover, distorsionar…)
  tiempo         segundos desde que empezó el juego (para animar)
  resolucion     tamaño de la pantalla en píxeles (vec2)
  raton          posición del ratón / dedo (vec2, de 0 a 1)
  var_NOMBRE     cualquier variable global del juego (número), por ejemplo var_vida
Y todo lo de GLSL: sin, cos, mix, smoothstep, distance, fract, floor, for, if…
Si hay un error aparece en rojo con su número de línea.`));
  dlg.body.append(fx ? el('div', { class: 'sswrap' }, fx.canvas) : null, el('div', { class: 'note' }, 'Vista previa con tu mapa (mueve el ratón encima para probar "raton").'), presets, ta, err, help);
  build(); requestAnimationFrame(loop);
}
// ---- músicas del juego: cada una crea una variable de texto que la controla (sonando / pausa / apagada) ----
function musicSection(P, commit, renderSceneDlg) {
  P.musics = P.musics || []; P.vars = P.vars || []; const musicVar = (m) => P.vars.find(v => v.music === m.id);
  const rows = P.musics.map((m, i) => { const v = musicVar(m);
    return el('div', { class: 'musrow' },
      el('div', { class: 'musline' }, el('span', { class: 'music' }, '🎵'),
        el('input', { type: 'text', value: m.name, title: 'Nombre (también es el nombre de su variable)', onchange: (e) => { const n = e.target.value.trim().replace(/\s+/g, '_').slice(0, 30); if (!n || P.vars.some(x => x.name === n && x !== v)) { toast('Ese nombre ya existe'); e.target.value = m.name; return; } m.name = n; if (v) v.name = n; commit(); renderSceneDlg(); } }),
        el('button', { class: 'check', style: 'width:auto;padding:0 10px', onclick: () => openSoundPicker(m.sound, (k) => { m.sound = k; commit(); renderSceneDlg(); }, true) }, '♪ ' + soundLabel(m.sound)),
        el('button', { class: 'check', title: 'Borrar', onclick: () => { P.musics.splice(i, 1); if (v) P.vars.splice(P.vars.indexOf(v), 1); commit(); renderSceneDlg(); } }, '✕')),
      el('div', { class: 'musline' },
        el('label', {}, 'Al empezar'), el('select', { onchange: (e) => { if (v) v.value = e.target.value; commit(); } }, ...[['sonando', '▶ sonando'], ['apagada', '⏹ apagada']].map(([k, l]) => el('option', { value: k, selected: (v ? v.value : 'sonando') === k }, l))),
        el('label', {}, 'Repetir'), chk(m, 'loop'), el('label', {}, 'Vol.'), nIn(m, 'volume', 'half'), el('span', { class: 'unit' }, '%'))); });
  const add = el('button', { class: 'addbtn green', onclick: () => openSoundPicker('', (k) => { if (!k) return; let n = 1; while (P.vars.some(x => x.name === 'musica' + n)) n++;
    const m = { id: uid(), name: 'musica' + n, sound: k, loop: true, volume: 80 }; P.musics.push(m); P.vars.push({ name: m.name, type: 'texto', value: 'sonando', music: m.id }); commit(); renderSceneDlg(); }, true) }, icon('plus'), ' Música');
  return sec('music', 'Músicas', ...rows, add, el('p', { class: 'note' }, 'Cada música crea una variable con su nombre. Desde cualquier script: Establecer 🌐musica1 = "pausa" / "sonando" / "apagada", o el comando Sistema → Música (sonar, pausar, continuar, apagar). Importa tus propias canciones con "＋ Importar" al elegir el sonido.'));
}

// ================= dibujo =================
const PALETTE = ['#000000', '#ffffff', '#5a5a6a', '#a8a8b8', '#ff004d', '#ff77a8', '#ffa300', '#ffec27', '#00e436', '#008751', '#29adff', '#1d2b53',
  '#7e2553', '#83769c', '#ab5236', '#ffccaa', '#5ccf4a', '#2f7a25', '#c98a4b', '#8a5a2e', '#58c4a8', '#4fe0fa', '#f2c48d', '#3a4f9a'];
let paint = { tool: 'lapiz', color: '#000000', frame: 0, down: false, last: null };
let painterId = null;
function openPainter(id, animId, forcePx) {
  const a0 = A(id);
  if (a0 && !forcePx) { // imágenes importadas "tal cual": se abren en el editor de imagen
    const an = animId ? (a0.anims || []).find(x => x.id === animId) : null;
    if (an && an.images && an.images.length && !(an.frames && an.frames.length)) { openFramesDialog(a0, an); return; }
    if (!an && a0.image && !a0.sheet && !(a0.frames && a0.frames.length)) { editAssetImage(a0); return; }
  }
  painterId = id; paint.frame = 0; paint.anim = animId || null; $('#painter').hidden = false; renderPainter(); }
function closePainter() { $('#painter').hidden = true; painterId = null; commit(); renderSheet(); refreshDrawers(); }
function renderPainter() {
  const a = A(painterId), root = $('#painter'); root.innerHTML = '';
  if (!a) { closePainter(); return; }
  const size = a.pxSize || 16;
  // T = la animación que se está dibujando (a = la principal, o una de a.anims)
  let T = paint.anim ? (a.anims || []).find(x => x.id === paint.anim) : a; if (!T) { paint.anim = null; T = a; }
  if (!T.frames || !T.frames.length) T.frames = [new Array(size * size).fill('')];
  if (paint.frame >= T.frames.length) paint.frame = 0;
  root.append(el('div', { class: 'ptop' }, el('button', { class: 'pill', onclick: closePainter }, 'Listo'), el('div', { class: 'ttl' }, 'Dibujar: ' + a.name + ' · ' + (T === a ? (a.mainAnim || 'quieto') : T.name)),
    el('button', { class: 'sq', title: 'Deshacer', onclick: () => { undo(); if (A(painterId)) renderPainter(); else closePainter(); } }, icon('undo'))));
  const avail = Math.min(window.innerWidth > 800 ? window.innerWidth - 560 : window.innerWidth - 40, window.innerHeight - 150);
  const disp = Math.max(size > avail ? avail / size : 1, Math.floor(avail / size));
  const PK = Math.max(1, Math.min(8, Math.floor(2048 / size)));
  const cv = el('canvas', { id: 'paintCv', width: size * PK, height: size * PK, style: `width:${Math.round(size * disp)}px;height:${Math.round(size * disp)}px` });
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  const redraw = () => {
    g.clearRect(0, 0, cv.width, cv.height);
    const k = PK;
    if (paint.frame > 0) { g.globalAlpha = 0.2; T.frames[paint.frame - 1].forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect((i % size) * k, ((i / size) | 0) * k, k, k); } }); g.globalAlpha = 1; }
    T.frames[paint.frame].forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect((i % size) * k, ((i / size) | 0) * k, k, k); } });
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; g.beginPath();
    if (size <= 128) for (let i = 1; i < size; i++) { g.moveTo(i * k + 0.5, 0); g.lineTo(i * k + 0.5, size * k); g.moveTo(0, i * k + 0.5); g.lineTo(size * k, i * k + 0.5); }
    g.stroke();
  };
  const pxAt = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * size), Math.floor((e.clientY - r.top) / r.height * size)]; };
  const plot = (f, x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const c = paint.tool === 'goma' ? '' : paint.color;
    f[y * size + x] = c;
    if (paint.tool === 'espejo') f[y * size + (size - 1 - x)] = c;
  };
  const apply = (e, first) => {
    const [x, y] = pxAt(e); if (x < 0 || y < 0 || x >= size || y >= size) return;
    const f = T.frames[paint.frame], i = y * size + x;
    if (paint.tool === 'gotero') { if (f[i]) { paint.color = f[i]; paint.tool = 'lapiz'; renderPainter(); } return; }
    if (paint.tool === 'cubeta') {
      if (!first) return;
      const target = f[i]; if (target === paint.color) return;
      const st = [i];
      while (st.length) { const j = st.pop(); if (f[j] !== target) continue; f[j] = paint.color; const jx = j % size, jy = (j / size) | 0;
        if (jx > 0) st.push(j - 1); if (jx < size - 1) st.push(j + 1); if (jy > 0) st.push(j - size); if (jy < size - 1) st.push(j + size); }
    } else {
      // línea desde el último punto para trazos continuos
      const [lx, ly] = paint.last || [x, y];
      const n = Math.max(Math.abs(x - lx), Math.abs(y - ly), 1);
      for (let s = 0; s <= n; s++) plot(f, Math.round(lx + (x - lx) * s / n), Math.round(ly + (y - ly) * s / n));
      paint.last = [x, y];
    }
    redraw();
  };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); paint.down = true; paint.last = null; apply(e, true); });
  cv.addEventListener('pointermove', (e) => { if (paint.down) apply(e, false); });
  const up = () => { if (!paint.down) return; paint.down = false; paint.last = null; T.frames[paint.frame] = T.frames[paint.frame].slice(); if (T === a) a.image = null; else T.images = null; commit(); renderFramesStrip(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  redraw();

  const tools = el('div', { class: 'ptools' });
  [['lapiz', 'pencil', 'Lápiz'], ['espejo', 'mirror', 'Espejo'], ['goma', 'eraser', 'Goma'], ['cubeta', 'bucket', 'Cubeta'], ['gotero', 'dropper', 'Gotero']].forEach(([k, ic, t]) =>
    tools.append(el('button', { class: 'sq' + (paint.tool === k ? ' on' : ''), title: t, onclick: () => { paint.tool = k; renderPainter(); } }, icon(ic))));
  const pal = el('div', { class: 'palette' });
  PALETTE.forEach(c => pal.append(el('div', { class: paint.color === c ? 'on' : '', style: 'background:' + c, onclick: () => { paint.color = c; if (paint.tool === 'goma' || paint.tool === 'gotero') paint.tool = 'lapiz'; renderPainter(); } })));
  const custom = el('div', { class: 'pbtns' }, el('input', { type: 'color', value: paint.color, oninput: (e) => { paint.color = e.target.value; } }), el('span', { style: 'color:#9a9aa2;align-self:center' }, 'Otro color'));

  const frames = el('div', { class: 'frames' });
  function renderFramesStrip() {
    frames.innerHTML = '';
    T.frames.forEach((f, i) => {
      const t = el('canvas', { width: size, height: size, class: i === paint.frame ? 'on' : '', onclick: () => { paint.frame = i; renderPainter(); } });
      const tg = t.getContext('2d'); f.forEach((c, j) => { if (c) { tg.fillStyle = c; tg.fillRect(j % size, (j / size) | 0, 1, 1); } });
      frames.append(t);
    });
  }
  renderFramesStrip();
  const shift = (dx, dy) => { const f = T.frames[paint.frame], n = new Array(size * size).fill(''); f.forEach((c, i) => { const x = (i % size + dx + size) % size, y = (((i / size) | 0) + dy + size) % size; n[y * size + x] = c; }); T.frames[paint.frame] = n; commit(); renderPainter(); };
  const right = el('div', { class: 'pcol', style: 'min-width:240px' },
    el('b', {}, 'Animaciones'),
    el('div', { class: 'panims' }, ...[{ id: null, name: (a.mainAnim || 'quieto') }].concat((a.anims || []).filter(x => !x.images || !x.images.length)).map(x => el('button', { class: 'bdchip' + ((paint.anim || null) === x.id ? ' on' : ''), onclick: () => { paint.anim = x.id; paint.frame = 0; renderPainter(); } }, x.name)),
      el('button', { class: 'bdchip add', onclick: () => newAnimDialog(a, (an) => { paint.anim = an.id; paint.frame = 0; renderPainter(); }, true) }, '+ Nueva'),
      el('button', { class: 'bdchip', title: 'Todas las animaciones', onclick: () => { closePainter(); openAnimEditor(a.id); } }, '⚙')),
    el('b', {}, 'Cuadros'), frames,
    el('div', { class: 'pbtns' },
      el('button', { onclick: () => { T.frames.splice(paint.frame + 1, 0, T.frames[paint.frame].slice()); paint.frame++; commit(); renderPainter(); } }, '⧉ Copiar cuadro'),
      el('button', { onclick: () => { T.frames.splice(paint.frame + 1, 0, new Array(size * size).fill('')); paint.frame++; commit(); renderPainter(); } }, '＋ Vacío'),
      T.frames.length > 1 ? el('button', { onclick: () => { T.frames.splice(paint.frame, 1); paint.frame = Math.max(0, paint.frame - 1); commit(); renderPainter(); } }, icon('trash'), ' Cuadro') : null),
    el('div', { class: 'pbtns' }, el('span', { style: 'align-self:center;color:#9a9aa2' }, 'Velocidad (fps)'), el('input', { type: 'number', value: T.fps, style: 'width:70px', oninput: (e) => { T.fps = parseFloat(e.target.value) || 6; commitSoon(); } })),
    el('b', { style: 'margin-top:8px' }, 'Herramientas'),
    el('div', { class: 'pbtns' },
      el('button', { onclick: () => { T.frames[paint.frame] = new Array(size * size).fill(''); commit(); renderPainter(); } }, 'Limpiar'),
      el('button', { onclick: () => { const f = T.frames[paint.frame], n = []; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) n.push(f[y * size + size - 1 - x]); T.frames[paint.frame] = n; commit(); renderPainter(); } }, '⇋ Voltear'),
      el('button', { onclick: () => shift(0, -1) }, '↑'), el('button', { onclick: () => shift(0, 1) }, '↓'), el('button', { onclick: () => shift(-1, 0) }, '←'), el('button', { onclick: () => shift(1, 0) }, '→')),
    el('div', { class: 'pbtns' },
      el('span', { style: 'align-self:center;color:#9a9aa2' }, 'Resolución'),
      el('select', { onchange: (e) => { const v = e.target.value; if (v === 'otra') { e.target.value = size; askText('Resolución (píxeles por lado, sin límite)', String(size), (t) => { const n = Math.max(1, Math.min(2048, Math.round(parseFloat(t) || size))); if (n >= 512) toast('Resoluciones muy grandes pueden ir más lentas al dibujar'); setPxSize(a, n); renderPainter(); }); return; } setPxSize(a, +v); renderPainter(); } },
        ...[...new Set([8, 16, 24, 32, 48, 64, 96, 128, 256, 512, size])].sort((x, y) => x - y).map(n => el('option', { value: n, selected: n === size }, n + '×' + n)), el('option', { value: 'otra' }, 'Otra…'))),
    el('b', { style: 'margin-top:8px' }, 'Imagen'),
    el('div', { class: 'pbtns' },
      el('button', { onclick: () => pickImage(src => imageToPixels(src, size, px => { T.frames[paint.frame] = px; if (T === a) a.image = null; commit(); renderPainter(); })) }, icon('image'), ' Importar a píxeles'),
      el('button', { onclick: () => pickImage(src => { if (T === a) { a.image = src; a.frames = []; } else { T.images = [src]; T.frames = []; } commit(); closePainter(); toast('Imagen importada — ya puedes editarla'); if (T === a) editAssetImage(a); else openFramesDialog(a, T); }) }, icon('image'), ' Usar imagen tal cual'),
      el('button', { onclick: () => pickGif(({ frames, fps }) => { if (T === a) { if (frames.length === 1) { a.image = frames[0]; a.frames = []; } else { const an = { id: uid(), name: a.mainAnim || 'quieto', fps, loop: true, images: frames }; a.frames = []; a.image = frames[0]; a.anims = (a.anims || []).filter(x => x.name !== an.name); an.name = 'gif'; a.anims.push(an); ensureAnimator(a); const c = getComp(a, 'Animator'); if (c) c.animIdle = 'gif'; } } else { T.images = frames; T.frames = []; T.fps = fps; } commit(); closePainter(); toast('GIF importado: ' + frames.length + ' cuadros'); }) }, icon('image'), ' Importar GIF')),
    el('p', { class: 'note' }, 'Puedes meter aquí tus texturas o sprites hechos en otro programa (PNG).'));
  root.append(el('div', { class: 'pmain' }, el('div', { class: 'pcol' }, tools, pal, custom), el('div', { class: 'pcanvaswrap' }, cv), right));
}
function imageToPixels(src, size, cb) {
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, size, size);
    const d = g.getImageData(0, 0, size, size).data, px = [];
    for (let i = 0; i < size * size; i++) px.push(d[i * 4 + 3] < 128 ? '' : '#' + [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].map(v => v.toString(16).padStart(2, '0')).join(''));
    cb(px);
  };
  im.src = src;
}

// ================= archivos =================
function pickFile(accept, cb, asDataURL) {
  const f = $('#fileIn'); f.accept = accept; f.value = '';
  f.onchange = () => { const file = f.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => cb(r.result); asDataURL ? r.readAsDataURL(file) : r.readAsText(file); };
  f.click();
}
const pickImage = (cb) => pickFile('image/*', cb, true);
async function saveFile(name, content, type, ext) {
  name = name.replace(/[\\/:*?"<>|]/g, '');
  if (window.api && window.api.save) {
    const fp = await window.api.save({ content, defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (fp) toast('✓ Guardado'); return;
  }
  try {
    const file = new File([content], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { }
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
function soundsEmbed(p) {
  if (typeof FORJA_SOUNDS === 'undefined') return customSoundsEmbed(p);
  const js = JSON.stringify(p), used = {};
  const always = ['jump1', 'coin1', 'laser1', 'hurt1', 'hit', 'explosion1', 'gameOver', 'victory', 'bo', 'xiu'];
  Object.keys(FORJA_SOUNDS).forEach(k => { if (always.includes(k) || js.includes('"' + k + '"')) used[k] = FORJA_SOUNDS[k]; });
  return 'const FORJA_SOUNDS=' + JSON.stringify(used) + ';\n' + customSoundsEmbed(p);
}
// ---------- ZIP sencillo (sin compresión) ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((n, x) => n + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((n, x) => n + x.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
function dataURLtoBytes(u) { const b = atob(u.split(',')[1]); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
function slugOf(name) { return (String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/^[0-9]+/, '') || 'juego').slice(0, 30); }
async function gameIconCanvas(p, size) {
  size = size || 1024;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  if (p.icon) {
    const im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = p.icon; });
    if (im) { const k = Math.min(size / im.naturalWidth, size / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.imageSmoothingEnabled = im.naturalWidth > size / 2; g.imageSmoothingQuality = 'high'; g.drawImage(im, (size - w) / 2, (size - h) / 2, w, h); return c; }
  }
  const big = await gameIconAuto(p); const im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = big; }); g.drawImage(im, 0, 0, size, size); return c;
}
async function gameIcon(p) { return dataURLtoBytes((await gameIconCanvas(p, 1024)).toDataURL('image/png')); }
// pixeles del icono para el .exe (formato de icono de Windows: BGRA de abajo arriba)
async function exeIconData(p) {
  const out = {};
  for (const s of [16, 32, 48, 64, 128, 256]) {
    const c = await gameIconCanvas(p, s), d = c.getContext('2d').getImageData(0, 0, s, s).data, b = new Uint8Array(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (y * s + x) * 4, j = ((s - 1 - y) * s + x) * 4; b[j] = d[i + 2]; b[j + 1] = d[i + 1]; b[j + 2] = d[i]; b[j + 3] = d[i + 3]; }
    out[s] = b;
  }
  return out;
}
// diálogo antes de exportar: icono del juego (+ pantalla completa para .exe)
function exportDialog(p, opts, go) {
  const dlg = openDialog('Exportar «' + p.name + '»');
  const prev = el('canvas', { width: 128, height: 128, class: 'iconprev' });
  const redraw = async () => { const c = await gameIconCanvas(p, 128); const g = prev.getContext('2d'); g.clearRect(0, 0, 128, 128); g.drawImage(c, 0, 0); };
  let full = false;
  dlg.body.append(el('div', { class: 'expicon' }, prev, el('div', {},
    el('b', {}, 'Icono del juego'), el('p', { class: 'note' }, 'Es el dibujo del archivo del juego, de la barra de tareas y del celular. Usa una imagen cuadrada (PNG), de preferencia 512×512 o más.'),
    el('div', { class: 'pbtns' },
      el('button', { class: 'pfb ok', onclick: () => pickImage((src) => { p.icon = src; if (P && P.id === p.id) { P.icon = src; commit(); } else { const q = Store.load(p.id); if (q) { q.icon = src; Store.save(q); } } redraw(); }) }, '🖼 Elegir imagen…'),
      el('button', { class: 'pfb', onclick: () => { p.icon = null; if (P && P.id === p.id) { P.icon = null; commit(); } redraw(); } }, 'Automático')))));
  if (opts.note && opts.note.length) dlg.body.append(el('div', { class: 'note expnote' }, el('b', {}, 'El .exe todavía no incluye:'), el('ul', {}, ...opts.note.map(t => el('li', {}, t)))));
  if (opts.fullscreen) dlg.body.append(el('div', { class: 'frow' }, el('label', {}, 'Abrir en pantalla completa'), el('div', { class: 'fv' }, el('button', { class: 'check', onclick: (e) => { full = !full; e.currentTarget.innerHTML = ''; if (full) e.currentTarget.append(icon('check')); } }, ''))));
  dlg.box.append(el('div', { class: 'propfoot' }, el('button', { class: 'pfb', onclick: () => closeDialog(dlg) }, 'Cancelar'), el('button', { class: 'pfb ok', onclick: () => { closeDialog(dlg); go({ fullscreen: full }); } }, 'Exportar')));
  redraw();
}
async function gameIconAuto(p) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = p.scenes[0].bg || '#4fe0fa'; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#5ccf4a'; g.fillRect(0, 780, 1024, 244);
  const hero = p.assets.find(a => a.cameraFollow) || p.assets.find(a => a.cat === 'actor');
  if (hero) {
    if (hero.image) await new Promise(ok => { const im = new Image(); im.onload = ok; im.onerror = ok; im.src = Forja.resolveSrc(hero.image); setTimeout(ok, 800); });
    const k = 600 / Math.max(hero.w, hero.h);
    g.save(); g.scale(k, k); Forja.draw(g, Object.assign({}, hero, { x: (1024 / k - hero.w) / 2, y: (790 / k - hero.h), face: 1 }), { editor: true, t: 0 }); g.restore();
  }
  return c.toDataURL('image/png');
}
function pruneProject(p) {
  p = clone(p);
  const used = new Set(), byName = {};
  p.assets.forEach(a => byName[a.name] = a);
  if (p.net && p.net.player) used.add(p.net.player);
  p.scenes.forEach(s => { Object.values(s.tiles).forEach(id => used.add(id)); (s.layers || []).forEach(l => Object.values(l.tiles).forEach(id => used.add(id))); s.objects.forEach(o => used.add(o.asset)); });
  let grew = true;
  while (grew) {
    grew = false;
    p.assets.filter(a => used.has(a.id)).forEach(a => {
      (a.scripts || []).forEach(sc => (sc.actions || []).forEach(ac => {
        if (ac.a === 'crear' && byName[ac.args[0]] && !used.has(byName[ac.args[0]].id)) { used.add(byName[ac.args[0]].id); grew = true; }
      }));
      // recursos nombrados en componentes (bala del arma, monstruo de la puerta) y en scripts (Generar recurso)
      const txt = JSON.stringify([a.comps || [], a.logics || [], (a.cs || []).map(c => c.code), (p.csLib || []).map(c => c.code)]);
      p.assets.forEach(o => { if (!used.has(o.id) && o.name && txt.includes('"' + o.name + '"')) { used.add(o.id); grew = true; } });
    });
  }
  p.assets = p.assets.filter(a => used.has(a.id));
  return p;
}
function gameHtml(p) {
  p = pruneProject(p);
  const title = (p.name || 'Juego').replace(/[<>&]/g, '');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}#w{position:fixed;inset:0}canvas{width:100%;height:100%;display:block}</style></head>
<body><div id="w"><canvas id="c" tabindex="0"></canvas></div>
<script>${soundsEmbed(p)}${ScriptKit.toString()}\n${projectHasCS(p) && typeof ForjaCSLib === 'function' ? ForjaCSLib.toString() + '\n' : ''}${(p.shaders || []).length ? ShaderFX.toString() + "\n" : ""}${ForjaLib.toString()}\nconst Forja=ForjaLib();
const PROJECT=${JSON.stringify(p).replace(/</g, '\\u003c')};
document.addEventListener('contextmenu',e=>e.preventDefault());
Forja.Runtime(document.getElementById('c'),PROJECT,{});document.getElementById('c').focus();<\/script></body></html>`;
}
// .exe: motor nativo en C++ (un solo archivo).
async function exportExe(p) { if (typeof exportExeNative === 'function' && !projectHasCS(p)) return exportExeNative(p); if (projectHasCS(p)) toast('Tu juego usa C#: el .exe se crea con la versión web del motor'); return exportExeWeb(p); }
function projectHasCS(p) { return !!p && ((p.assets || []).some(a => (a.cs || []).some(c => !c.off && String(c.code || '').trim())) || (p.csLib || []).some(c => !c.off && String(c.code || '').trim())); }
async function exportExeWeb(p) {
  if (!(window.api && window.api.exportExe)) { alert('Exportar a .exe solo funciona en la versión de PC (Windows) de Forja 2D.'); return; }
  commit();
  exportDialog(p, { fullscreen: true }, async ({ fullscreen }) => {
    toast('Creando el juego… puede tardar unos segundos');
    try { const ico = await exeIconData(p), png = await gameIcon(p);
      const out = await window.api.exportExe({ name: p.name, html: gameHtml(p), fullscreen, ico, png }); if (out) toast('✓ Juego creado: ' + out); }
    catch (e) { toast('No se pudo crear el .exe: ' + e.message); }
  });
}
// APK listo para instalar: solo dentro de la app de Forja 2D para Android (ella crea y firma el APK en el celular)
async function exportApk(p) {
  if (!window.AndroidBridge) { alert('Exportar como APK funciona dentro de la app de Forja 2D para Android: ábrela en tu celular y exporta desde ahí.\n\nDesde el PC usa «Android / Mac / Linux».'); return; }
  commit();
  exportDialog(p, {}, async () => {
    try {
      toast('Creando el APK… puede tardar unos segundos');
      const html = gameHtml(p), c = await gameIconCanvas(p, 192);
      AndroidBridge.exportApk(p.name || 'Juego', html, c.toDataURL('image/png').split(',')[1], p.orientation === 'vertical' ? 'vertical' : 'horizontal');
    } catch (e) { toast('No se pudo crear el APK: ' + e.message); }
  });
}
function exportAndroid(p) { commit(); exportDialog(p, {}, () => exportAndroid2(p)); }
async function exportAndroid2(p) {
  const slug = slugOf(p.name), name = (p.name || 'Juego').replace(/["\\`$]/g, '');
  const orient = p.orientation === 'vertical' ? 'sensorPortrait' : 'sensorLandscape';
  const icon = await gameIcon(p);
  const GA = '${{';
  const pkg = {
    name: slug, productName: name, version: '1.0.0', description: name + ' — hecho con Forja 2D', private: true,
    author: { name: 'Forja 2D', email: 'forja2d@example.com' }, main: 'main.js', fullscreen: false,
    scripts: { start: 'electron .' },
    build: {
      appId: 'com.forja2d.' + slug, productName: name, files: ['main.js', 'www/**/*', 'package.json'],
      directories: { output: 'dist', buildResources: 'build' }, publish: [],
      win: { target: ['portable', 'nsis'], icon: 'build/icon.png' },
      portable: { artifactName: '${productName}.exe' },
      nsis: { oneClick: false, allowToChangeInstallationDirectory: true },
      mac: { target: [{ target: 'dmg', arch: ['x64', 'arm64'] }], icon: 'build/icon.png', category: 'public.app-category.games', identity: null },
      linux: { target: ['AppImage', 'deb'], icon: 'build/icon.png', category: 'Game', maintainer: 'Forja 2D <forja2d@example.com>' }
    },
    devDependencies: { electron: '^33.2.0', 'electron-builder': '^25.1.8', '@capacitor/cli': '^6.2.0', '@capacitor/core': '^6.2.0', '@capacitor/android': '^6.2.0', '@capacitor/assets': '^3.0.5' }
  };
  const gameMain = `const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const pkg = require('./package.json');
// menos procesos: la GPU, la red y el audio van dentro del proceso principal
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');   // usar la tarjeta gráfica aunque Chrome la tenga en su lista negra (shaders rápidos)
app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2,NetworkServiceInProcess');
app.commandLine.appendSwitch('disable-features', 'AudioServiceOutOfProcess,StorageServiceOutOfProcess,SpareRendererForSitePerProcess,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(() => {
  const w = new BrowserWindow({ width: 1280, height: 720, backgroundColor: '#000000', title: pkg.productName, autoHideMenuBar: true });
  Menu.setApplicationMenu(null);
  w.loadFile(path.join(__dirname, 'www', 'index.html'));
  // si alguien cierra un proceso desde el Administrador de tareas, el juego se cierra entero (nunca se queda sin imágenes)
  w.webContents.on('render-process-gone', () => app.exit(0));
  app.on('child-process-gone', (e, d) => { if (d && d.reason !== 'clean-exit') app.exit(0); });
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F11' || (i.alt && i.key === 'Enter'))) { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  if (pkg.fullscreen) w.setFullScreen(true);
});
app.on('window-all-closed', () => app.quit());
`;
  const wf = `name: Compilar ${name}

on:
  push:
    branches: [main, master]
  workflow_dispatch:

jobs:
  escritorio:
    strategy:
      fail-fast: false
      matrix:
        os: [windows-latest, macos-latest, ubuntu-latest]
    runs-on: ${GA} matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm install
      - run: npx electron-builder --publish never
        env:
          CSC_IDENTITY_AUTO_DISCOVERY: false
      - uses: actions/upload-artifact@v4
        with:
          name: ${slug}-${GA} runner.os }}
          path: |
            dist/*.exe
            dist/*.dmg
            dist/*.AppImage
            dist/*.deb
          if-no-files-found: ignore

  android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - run: npm install
      - run: npx cap add android
      - name: Icono, orientacion y pantalla completa
        run: |
          npx @capacitor/assets generate --android --iconBackgroundColor '#4fe0fa' || true
          sed -i 's/<activity/<activity android:screenOrientation="${orient}"/' android/app/src/main/AndroidManifest.xml
          sed -i '/name="AppTheme.NoActionBar"/a <item name="android:windowFullscreen">true</item>' android/app/src/main/res/values/styles.xml || true
      - run: npx cap sync android
      - name: Compilar APK
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug
      - uses: actions/upload-artifact@v4
        with:
          name: ${slug}-Android
          path: android/app/build/outputs/apk/debug/*.apk
`;
  const files = [
    { name: 'package.json', data: JSON.stringify(pkg, null, 2) },
    { name: 'main.js', data: gameMain },
    { name: 'capacitor.config.json', data: JSON.stringify({ appId: 'com.forja2d.' + slug, appName: name, webDir: 'www', android: { backgroundColor: '#000000' } }, null, 2) },
    { name: 'www/index.html', data: gameHtml(p) },
    { name: 'build/icon.png', data: icon },
    { name: 'assets/icon.png', data: icon },
    { name: '.gitignore', data: 'node_modules/\nandroid/\ndist/\n' },
    { name: '.github/workflows/compilar.yml', data: wf },
    { name: 'LEEME.txt', data: `"${name}" para Windows, Mac, Linux y Android — hecho con Forja 2D

CÓMO SACAR LOS INSTALABLES (gratis, sin instalar nada):
1. Entra a github.com (crea una cuenta si no tienes) y pulsa "New repository".
2. Ponle un nombre (ej: ${slug}) y créalo.
3. Pulsa "uploading an existing file" y arrastra TODO el contenido de esta carpeta
   (también la carpeta .github). Pulsa "Commit changes".
4. Abre la pestaña "Actions": se compila solo (10-15 min).
5. Entra a la ejecución terminada. Abajo, en "Artifacts", descarga:
   - ${slug}-Windows  → .exe portable e instalador
   - ${slug}-macOS    → .dmg (Intel y Apple Silicon)
   - ${slug}-Linux    → .AppImage y .deb
   - ${slug}-Android  → .apk

NOTAS
- Mac: la primera vez, clic derecho sobre la app > Abrir. Si dice "dañada",
  abre Terminal y escribe:  xattr -cr "/Applications/${name}.app"
  (pasa porque la app no está firmada por Apple; es normal en juegos indie).
- Linux: al .AppImage dale permiso de ejecución (clic derecho > Propiedades >
  Permitir ejecutar) o en terminal: chmod +x *.AppImage
- Android: permite "instalar apps de origen desconocido".
` }
  ];
  saveFile((p.name || 'juego') + ' - Todas las plataformas.zip', makeZip(files), 'application/zip', 'zip');
  toast('Proyecto listo: mira el LEEME.txt dentro del .zip');
}
function exportGame(p) {
  saveFile((p.name || 'juego') + '.html', gameHtml(p), 'text/html', 'html');
}

// ================= jugar =================
let playing = null, playFromHome = false;
function play(p, scene, fromHome) {
  if (typeof hideStmtMenu === "function") hideStmtMenu();
  if (playing) stopPlay();
  playFromHome = !!fromHome;
  $('#playLayer').hidden = false;
  let sc = scene || 0, openUIx = null;
  if (p.scenes[sc] && p.scenes[sc].kind === 'ui') { openUIx = sc; sc = startMapIdx(p); }
  playing = Forja.Runtime($('#game'), pruneProject(p), { scene: sc, openUI: openUIx, onExit: stopPlay });
  $('#game').focus();
}
function stopPlay() { if (!playing) return; playing.stop(); playing = null; $('#playLayer').hidden = true; }
$('#stopBtn').addEventListener('click', stopPlay);
$('#backBtn').addEventListener('click', closeMap);
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
// columna derecha de EditWorldScene: Ajustes / Datos / Guardar / Probar
function saveNow() { commit(); Store.save(P, makeThumb(P)); toast('Guardado'); }
function playNow() { if (typeof hideStmtMenu === "function") hideStmtMenu(); commit(); play(P, isUIScene() ? (uiReturn != null ? uiReturn : startMapIdx()) : sceneIdx); }
$('#edCol').append(
  jbtn('set', 'Ajustes', () => { settingsMode = 'scene'; showDrawer('sceneDlg'); renderSceneDlg(); }),
  jbtn('num', 'Datos', () => openDataDlg()),
  jbtn('ui', 'UI', () => { if (isUIScene()) { toast('Ya estás editando una interfaz'); return; } openUIPanel(); }, 'uibtn'),
  jbtn('save', 'Guardar', saveNow),
  jbtn('play', 'Probar', playNow));
let settingsMode = 'scene';
function openDataDlg() { settingsMode = 'data'; showDrawer('sceneDlg'); renderDataDlg(); }
function renderDataDlg() {
  const b = $('#sceneBody'); b.innerHTML = '';
  b.append(el('div', { class: 'ihead' }, el('div', { class: 'ititle', style: 'text-align:left' }, el('div', { class: 't1' }, 'Datos'), el('div', { class: 't2' }, P.name)),
    el('button', { class: 'x', style: 'background:#333336;border:2px solid #000;border-radius:12px;width:44px;height:44px;color:#fff', onclick: closeDrawers }, icon('close'))));
  b.append(...varsSection());
}
function renderEditor() { $('#titleBtn').textContent = (isUIScene() ? 'UI · ' : '') + S().name; $('#editor').classList.toggle('uimode', isUIScene()); const ub = document.querySelector('.uibtn'); if (ub) ub.hidden = isUIScene(); renderTools(); renderSheet(); renderSelBar(); renderLayerBtn(); }

window.addEventListener('keydown', (e) => {
  if (playing) return;
  if (!P || $('#editor').hidden) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  const k = e.key.toLowerCase();
  if (e.key === 'F5') { e.preventDefault(); commit(); play(P, sceneIdx); return; }
  if (e.key === 'Escape') { const dl = document.querySelector('.dlgback'); const ps = document.querySelector('.palsheet');
    if (dl) { dl.remove(); return; } if (ps) { ps.remove(); return; } if (typeof SE !== 'undefined' && SE) { closeScript(); return; }
    if (!$('#painter').hidden) closePainter(); else if (openDrawer) closeDrawers(); else { selObj = null; brush = null; tool = 'pintar'; renderTools(); renderSheet(); } return; }
  if (typing || !$('#painter').hidden || (typeof SE !== 'undefined' && SE) || document.querySelector('.dlgback')) return;
  if (e.ctrlKey && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (e.ctrlKey && k === 'y') { e.preventDefault(); redo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'd' && selObj) { e.preventDefault(); dupSel(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'c' && selObj) { e.preventDefault(); copySel(false); }
  else if ((e.ctrlKey || e.metaKey) && k === 'x' && selObj) { e.preventDefault(); copySel(true); }
  else if ((e.ctrlKey || e.metaKey) && k === 'v' && MCLIP) { e.preventDefault(); const w = hover && hover.w ? hover.w : { x: cam.x + stage.clientWidth / cam.z / 2, y: cam.y + stage.clientHeight / cam.z / 2 }; pasteAt(w.x, w.y); }
  else if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); setSel(S().objects.filter(o => objLid(o) === (curLid() || 'main'))); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selObj) { delSel(); }
  else if (k === 's' && !e.ctrlKey) setTool('caja');
  else if (k === 'e') setTool('borrar');
  else if (k === 'm' || k === 'v') setTool('mover');
});
window.addEventListener('beforeunload', () => { if (P) { commit(); Store.save(P, makeThumb(P)); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && P) { commit(); Store.save(P); } });
// botón "atrás" de Android
window.addEventListener('popstate', () => { const dl = document.querySelector('.dlgback'), ps = document.querySelector('.palsheet');
  if (dl) dl.remove(); else if (ps) ps.remove(); else if (typeof SE !== 'undefined' && SE) closeScript(); else if (playing) stopPlay(); else if (!$('#painter').hidden) closePainter(); else if (openDrawer) closeDrawers(); else if (P) { if (!$('#editor').hidden) closeMap(); else closeGame(); } history.pushState(null, ''); });
history.pushState(null, '');

// ================= créditos =================
const DEFAULT_CREDITS = 'Hecho con Forja 2D.\n\nEscribe aquí los créditos de tu juego y de lo que uses de otras personas (música, dibujos, sonidos…).';
function showCredits() {
  showDrawer('sceneDlg');
  const b = $('#sceneBody'); b.innerHTML = '';
  let txt = DEFAULT_CREDITS; try { txt = localStorage.getItem('forja_credits') || DEFAULT_CREDITS; if (txt.indexOf('Forja 2D — editor de juegos 2D basado en') === 0) txt = DEFAULT_CREDITS; } catch (e) { }
  const ta = el('textarea', { style: 'width:100%;min-height:260px;font-size:16px;line-height:1.5;margin-top:6px' });
  ta.value = txt;
  ta.addEventListener('input', () => { try { localStorage.setItem('forja_credits', ta.value); } catch (e) { } });
  b.append(el('div', { class: 'ihead' }, el('div', { class: 'ititle', style: 'text-align:left' }, el('div', { class: 't1' }, 'Créditos')),
    el('button', { class: 'x', style: 'background:#333336;border:2px solid #000;border-radius:12px;width:44px;height:44px;color:#fff', onclick: closeDrawers }, icon('close'))), ta);
}

// ================= inicio =================
window.addEventListener('DOMContentLoaded', function init() {
  document.querySelectorAll('[data-ic]').forEach(b => b.append(icon(b.dataset.ic)));
  $('#inspMenu').append(jic('set', '#000'));
  $('#backBtn').append(jic('exit', '#000')); $('#undoBtn').append(jic('backward', '#00aaff')); $('#redoBtn').append(jic('backward', '#00aaff'));
  document.querySelector('#sheet [data-tool=mover]').append(jic('hand', '#fff')); { const cb = document.querySelector('#sheet [data-tool=caja]'); if (cb) cb.append(el('span', { class: 'cajaic' }, '⬚')); } document.querySelector('#sheet [data-tool=borrar]').append(icon('eraser'));
  renderSelBar();
  // el 3D se quitó del engine: los juegos 3D viejos dejan de salir en la lista
  { const l = Store.index(), keep = l.filter(m => { try { const raw = localStorage.getItem('forja_game_' + m.id); return !(raw && raw.includes('"kind":"3d"') && JSON.parse(raw).kind === '3d'); } catch (e) { return true; } }); if (keep.length !== l.length) Store.setIndex(keep); }
  if (!Store.index().length) { const p = newProject('Mi primer juego', true); Store.save(p, ''); refreshThumb(p); }
  else { let tv = ''; try { tv = localStorage.getItem('forja_thumbv'); } catch (e) { }
    if (tv !== '3') { Store.index().forEach(m => { const p = Store.load(m.id); if (p) refreshThumb(migrate(p)); }); try { localStorage.setItem('forja_thumbv', '3'); } catch (e) { } } }
  renderHome();
  requestAnimationFrame(edLoop);
});

// ================= capas de tiles (TileMapLayerSelecter) =================
function layerList() { const s = S(); s.layers = s.layers || []; return s.layers.filter(l => l.z === 'back').concat([{ id: 'main', name: s.mainName || 'Capa principal', main: true }], s.layers.filter(l => l.z !== 'back')).reverse(); }
function layerName(id) { const l = layerList().find(x => x.id === id); return l ? l.name : 'Capa'; }
function renderLayerBtn() { const b = $('#layerBtn'); if (!b) return; b.hidden = isUIScene(); b.innerHTML = ''; b.append(jic('layers', '#000'), el('span', {}, layerName(curLayer))); }
$('#layerBtn').addEventListener('click', () => { const p = $('#layerPanel'); if (!p.hidden) hideLayerPanel(); else { p.hidden = false; renderLayerPanel(); animIn(p, 'pop'); } });
function hideLayerPanel() { const p = $('#layerPanel'); if (p) p.hidden = true; }
function renderLayerPanel() {
  const p = $('#layerPanel'); p.innerHTML = ''; const s = S();
  p.append(el('div', { class: 'lptop' }, el('span', {}, 'Capas de tiles'), el('button', { class: 'lpx', onclick: hideLayerPanel }, jic('closes', '#fff'))));
  const list = el('div', { class: 'lplist' });
  layerList().forEach(l => {
    const L = l.main ? null : s.layers.find(x => x.id === l.id);
    const hidden = l.main ? s.mainHidden : L.hidden;
    list.append(el('div', { class: 'lprow' + (curLayer === l.id ? ' on' : ''), onclick: () => { curLayer = l.id; selObj = null; renderLayerPanel(); renderLayerBtn(); } },
      el('div', { class: 'lpn' }, el('b', {}, l.name), el('span', {}, (l.main ? 'Con colisión' : ((L.z === 'back' ? 'Detrás' : 'Delante') + (L.solid ? ' · con colisión' : ''))) + ' · ' + objCount(l.id) + ' objetos')),
      el('button', { class: 'lpb', title: 'Mostrar / ocultar en el editor', onclick: (e) => { e.stopPropagation(); if (l.main) s.mainHidden = !s.mainHidden; else L.hidden = !L.hidden; commit(); renderLayerPanel(); } }, jic(hidden ? 'eyeoff' : 'eye', '#fff')),
      el('button', { class: 'lpb', title: 'Opciones', onclick: (e) => { e.stopPropagation(); layerMenu(e.currentTarget, l, L); } }, jic('set', '#fff'))));
  });
  p.append(list);
  p.append(el('button', { class: 'lpadd', onclick: () => { s.layers = s.layers || []; const n = s.layers.length + 2; const L = { id: uid(), name: 'Capa ' + n, z: 'front', solid: false, tiles: {} }; s.layers.push(L); curLayer = L.id; selObj = null; commit(); renderLayerPanel(); renderLayerBtn(); } }, jic('plus', '#999'), 'Nueva capa'));
}
function objCount(id) { return S().objects.filter(o => objLid(o) === id).length; }
function layerMenu(anchor, l, L) {
  const s = S(); const items = [['Renombrar', () => askText('Nombre de la capa', l.name, (n) => { if (l.main) s.mainName = n; else L.name = n; commit(); renderLayerPanel(); renderLayerBtn(); }), false, null, 'pencil']];
  if (!l.main) {
    items.push([L.z === 'back' ? 'Poner delante de la capa principal' : 'Poner detrás de la capa principal', () => { L.z = L.z === 'back' ? 'front' : 'back'; commit(); renderLayerPanel(); }, false, null, 'up']);
    const same = s.layers.filter(x => x.z === L.z), si = same.indexOf(L);
    if (si < same.length - 1) items.push(['Subir (dibujar encima)', () => { const a = s.layers.indexOf(L), b = s.layers.indexOf(same[si + 1]); s.layers[a] = same[si + 1]; s.layers[b] = L; commit(); renderLayerPanel(); }, false, null, 'up']);
    if (si > 0) items.push(['Bajar (dibujar debajo)', () => { const a = s.layers.indexOf(L), b = s.layers.indexOf(same[si - 1]); s.layers[a] = same[si - 1]; s.layers[b] = L; commit(); renderLayerPanel(); }, false, null, 'up']);
    items.push([L.solid ? 'Quitar colisión' : 'Activar colisión (como suelo)', () => { L.solid = !L.solid; commit(); renderLayerPanel(); }, false, null, 'box']);
    items.push(['Eliminar capa', () => confirmDlg('¿Eliminar la capa "' + L.name + '" con sus tiles y sus ' + objCount(L.id) + ' objetos?', () => { for (let i = s.objects.length - 1; i >= 0; i--) if (s.objects[i].lid === L.id) s.objects.splice(i, 1); s.layers.splice(s.layers.indexOf(L), 1); if (curLayer === L.id) curLayer = 'main'; selObj = null; commit(); renderLayerPanel(); renderLayerBtn(); }), true, null, 'trash']);
  }
  showMenu(anchor, items);
}

// ReHeightBar del Inspector: arrastrar para cambiar la altura; hacia abajo del todo = cerrar
(() => {
  const d = $('#inspector'), g = $('#inspGrab'); let st = null;
  g.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; g.setPointerCapture(e.pointerId); st = { y: e.clientY, h: d.offsetHeight }; d.style.transition = 'none'; });
  g.addEventListener('pointermove', (e) => { if (!st || innerWidth >= 900) return; d.style.height = Math.max(80, Math.min(innerHeight - 40, st.h - (e.clientY - st.y))) + 'px'; });
  g.addEventListener('pointerup', (e) => { if (!st) return; const h = d.offsetHeight; st = null; if (innerWidth < 900 && h < innerHeight * 0.22) { d.style.height = ''; closeDrawers(); } });
})();

// cambiar la resolución de un dibujo sin borrarlo (se reescala cada cuadro)
function setPxSize(a, n) {
  const o = a.pxSize || 16; if (n === o) return;
  const rs = (f) => { const r = new Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) r[y * n + x] = f[Math.floor(y * o / n) * o + Math.floor(x * o / n)] || ''; return r; };
  a.frames = (a.frames || []).map(rs); (a.anims || []).forEach(an => { if (an.frames) an.frames = an.frames.map(rs); });
  if (!a.frames.length) a.frames = [new Array(n * n).fill('')];
  a.pxSize = n; paint.frame = 0; commit();
}
