// Forja 2D: pantalla de proyectos (estilo Unity Hub), nuevo proyecto con plantillas, carpetas locales
// de cada proyecto (versión de PC) y apariencia de la interfaz (colores y tamaño, a gusto).
// Se carga antes que editor.js: aquí solo hay funciones; lo de arriba solo aplica la apariencia guardada.

// ================= apariencia =================
const UI_THEME_KEYS = [
  ['--blue', 'Azul (acciones, selección)'], ['--mint', 'Menta (botones principales)'], ['--sky', 'Cielo (barras)'],
  ['--sheet', 'Fondo de paneles'], ['--card', 'Tarjetas'], ['--card2', 'Tarjetas (resaltadas)'],
  ['--txt', 'Texto'], ['--dim', 'Texto suave'], ['--yellow', 'Amarillo (avisos, estrellas)'], ['--red', 'Rojo (borrar)'],
  ['--hub-bg', 'Fondo de la pantalla de proyectos'], ['--hub-side', 'Barra lateral de proyectos']
];
const UI_THEME_BASE = { '--blue': '#1aa7ff', '--mint': '#7ff7c4', '--sky': '#4fe0fa', '--sheet': '#1c1c1e', '--card': '#333336', '--card2': '#3d3d41',
  '--txt': '#f2f2f2', '--dim': '#9a9aa2', '--yellow': '#ffd43b', '--red': '#ff5c5c', '--hub-bg': '#141416', '--hub-side': '#1c1c1e' };
const UI_THEME_PRESETS = [
  ['Forja', {}],
  ['Noche', { '--blue': '#7c8cff', '--mint': '#b49cff', '--sky': '#3b3f8f', '--sheet': '#15151f', '--card': '#262636', '--card2': '#2f2f44', '--hub-bg': '#0e0e16', '--hub-side': '#15151f' }],
  ['Bosque', { '--blue': '#3fbf6f', '--mint': '#c8f27f', '--sky': '#5fae6b', '--sheet': '#18201a', '--card': '#2a352c', '--card2': '#334036', '--hub-bg': '#111712', '--hub-side': '#18201a' }],
  ['Lava', { '--blue': '#ff7a2f', '--mint': '#ffd43b', '--sky': '#e0563b', '--sheet': '#1f1614', '--card': '#3a2a26', '--card2': '#46322d', '--hub-bg': '#160f0e', '--hub-side': '#1f1614' }],
  ['Chicle', { '--blue': '#ff5fa2', '--mint': '#8ff0ff', '--sky': '#ff9ccf', '--sheet': '#221a22', '--card': '#3a2d3a', '--card2': '#463646', '--hub-bg': '#181218', '--hub-side': '#221a22' }]
];
function uiThemeLoad() { try { return JSON.parse(localStorage.getItem('forja_ui_theme') || '{}') || {}; } catch (e) { return {}; } }
function uiThemeSave(t) { try { localStorage.setItem('forja_ui_theme', JSON.stringify(t)); } catch (e) { } }
function uiThemeApply(t) {
  const r = document.documentElement.style;
  for (const k in UI_THEME_BASE) { if (t.colors && t.colors[k]) r.setProperty(k, t.colors[k]); else r.removeProperty(k); }
  uiZoomApply(t.zoom || 100);
}
// tamaño de la interfaz: en PC el zoom de la ventana (webFrame); en el celular / navegador, la escala
// del viewport. Antes se usaba CSS zoom, que descuadraba los clics en los lienzos y los menús.
function uiZoomApply(pct) {
  const f = (pct || 100) / 100;
  if (document.body) document.body.style.zoom = '';
  if (window.api && window.api.setZoom) { window.api.setZoom(f); return; }
  if (window.AndroidBridge && window.AndroidBridge.setUiZoom) { try { window.AndroidBridge.setUiZoom(Math.round(pct || 100)); } catch (e) { } return; }
  const m = document.querySelector('meta[name=viewport]');
  if (m) m.setAttribute('content', 'width=device-width, initial-scale=' + f + ', maximum-scale=' + f + ', minimum-scale=' + f + ', user-scalable=no, viewport-fit=cover');
  setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
}
uiThemeApply(uiThemeLoad());
document.addEventListener('DOMContentLoaded', () => uiThemeApply(uiThemeLoad()));

function appearanceDialog() {
  const t = uiThemeLoad(); t.colors = t.colors || {};
  const dlg = openDialog('Apariencia');
  const body = dlg.body; body.classList.add('apbody');
  const redraw = () => { uiThemeApply(t); uiThemeSave(t); };
  const presets = el('div', { class: 'appresets' });
  UI_THEME_PRESETS.forEach(([name, c]) => {
    const full = Object.assign({}, UI_THEME_BASE, c);
    presets.append(el('button', { class: 'appreset', title: 'Usar el tema ' + name, onclick: () => { t.colors = Object.assign({}, c); redraw(); fill(); } },
      el('span', { class: 'apsw' }, ['--hub-bg', '--card', '--blue', '--mint'].map(k => el('i', { style: 'background:' + full[k] }))), name));
  });
  const grid = el('div', { class: 'apgrid' });
  const fill = () => {
    grid.innerHTML = '';
    UI_THEME_KEYS.forEach(([k, label]) => {
      const inp = el('input', { type: 'color', value: t.colors[k] || UI_THEME_BASE[k] });
      inp.addEventListener('input', () => { t.colors[k] = inp.value; redraw(); });
      grid.append(el('label', { class: 'aprow' }, inp, el('span', {}, label)));
    });
  };
  fill();
  const zoom = el('input', { type: 'range', min: 75, max: 140, step: 5, value: t.zoom || 100 });
  const zl = el('b', {}, (t.zoom || 100) + '%');
  zoom.addEventListener('input', () => { zl.textContent = zoom.value + '%'; });
  zoom.addEventListener('change', () => { t.zoom = +zoom.value; redraw(); });
  body.append(
    el('div', { class: 'note', style: 'margin:0 2px 8px' }, 'Elige un tema o cambia cada color: se aplica al tiro en todo el editor.'),
    presets, grid,
    el('div', { class: 'apzoom' }, el('span', {}, 'Tamaño de la interfaz'), zoom, zl),
    el('div', { class: 'cfbtns', style: 'margin-top:14px' },
      el('button', { class: 'cfno', onclick: () => { t.colors = {}; t.zoom = 100; zoom.value = 100; zl.textContent = '100%'; redraw(); fill(); } }, 'Volver a lo normal'),
      el('button', { class: 'cfyes', onclick: () => closeDialog(dlg) }, 'Listo')));
}

// ================= carpetas locales (solo en PC) =================
const hasDisk = () => !!(window.api && window.api.proj);
const _diskTimers = {};
// guarda el proyecto en su carpeta (proyecto.forja + portada.jpg) un rato después del último cambio
function diskSaveSoon(id) {
  if (!hasDisk()) return;
  clearTimeout(_diskTimers[id]);
  _diskTimers[id] = setTimeout(() => diskSave(id), 1500);
}
async function diskSave(id) {
  const raw = Store.load(id); if (!raw) return null;
  const meta = Store.index().find(g => g.id === id) || {};
  try {
    const full = await projectWithSounds(raw);
    const dir = await window.api.proj.write({ dir: meta.dir || null, name: raw.name, json: JSON.stringify(full), image: meta.cover || meta.thumb || '' });
    if (dir && dir !== meta.dir) { const l = Store.index(), m = l.find(g => g.id === id); if (m) { m.dir = dir; Store.setIndex(l); if (!$('#home').hidden) renderHome(); } }
    return dir;
  } catch (e) { console.warn('No se pudo guardar en disco', e); return null; }
}
async function openProjectFolder(m) {
  if (!hasDisk()) { toast('En el celular los juegos se guardan dentro de la app'); return; }
  const dir = m.dir || await diskSave(m.id);
  if (dir) window.api.proj.openFolder(dir); else toast('No se pudo crear la carpeta del proyecto');
}
async function addProjectFromFolder() {
  const r = await window.api.proj.pickFolder(); if (!r) return;
  try {
    const raw = JSON.parse(r.content); await importSoundData(raw);
    const p = migrate(raw);
    if (!p.scenes || !p.scenes.length) throw new Error('No es un proyecto de Forja 2D');
    const known = Store.index().find(g => g.dir === r.dir);
    if (known) { toast('Ese proyecto ya está en la lista'); return; }
    if (Store.index().some(g => g.id === p.id)) p.id = uid();
    Store.save(p, '');
    const l = Store.index(), m = l.find(g => g.id === p.id); if (m) { m.dir = r.dir; Store.setIndex(l); }
    refreshThumb(p); renderHome(); toast('Agregado: ' + p.name);
  } catch (e) { alert('No se pudo abrir: ' + e.message); }
}

// ================= portadas =================
// cualquier imagen se recorta a 16:9 (480×270) para la lista
function pickCover(cb) {
  pickImage((url) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = 480; c.height = 270;
      const g = c.getContext('2d'), k = Math.max(480 / im.width, 270 / im.height), w = im.width * k, h = im.height * k;
      g.imageSmoothingEnabled = !(im.width <= 240);
      g.drawImage(im, (480 - w) / 2, (270 - h) / 2, w, h);
      cb(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => toast('No se pudo leer la imagen');
    im.src = url;
  });
}
function setCover(id, cover) {
  const l = Store.index(), m = l.find(g => g.id === id); if (!m) return;
  if (cover) m.cover = cover; else delete m.cover;
  Store.setIndex(l); diskSaveSoon(id); renderHome();
}

// ================= plantillas =================
function rpgSample(name, withSample) {
  const P = newProject(name, false);
  const s = P.scenes[0]; s.mode = 'rpg'; s.gravity = 0; s.cols = 40; s.rows = 24; s.bg = '#6cc24a';
  s.name = withSample ? 'Aldea' : 'Escena 1';
  if (withSample) {
    const T = (c, r, id) => s.tiles[c + ',' + r] = 'def_' + id;
    const O = (id, c, r, face) => { const a = P.assets.find(x => x.id === 'def_' + id); if (!a) return; s.objects.push({ id: uid(), asset: a.id, x: c * CELL + (CELL - a.w) / 2, y: (r + 1) * CELL - a.h, face: face || 1 }); };
    for (let c = 0; c < 40; c++) { T(c, 0, 'ladrillo'); T(c, 23, 'ladrillo'); }
    for (let r = 0; r < 24; r++) { T(0, r, 'ladrillo'); T(39, r, 'ladrillo'); }
    for (let c = 6; c <= 12; c++) { T(c, 5, 'ladrillo'); T(c, 10, 'ladrillo'); }
    for (let r = 5; r <= 10; r++) { T(6, r, 'ladrillo'); if (r !== 8) T(12, r, 'ladrillo'); }
    for (let c = 20; c <= 30; c++) T(c, 14, 'tierra');
    O('heroe', 9, 8); O('aldeano', 15, 8, -1); O('aldeano', 26, 18);
    O('slime', 30, 6); O('slime', 22, 19); O('murcielago', 34, 15);
    for (let c = 21; c <= 29; c += 2) O('moneda', c, 13);
    O('corazon', 35, 4); O('bandera', 36, 20);
    [[3, 3], [17, 3], [3, 19], [16, 20], [33, 10], [24, 4]].forEach(([c, r]) => O('arbusto', c, r));
  }
  return P;
}
const TEMPLATES = [
  { id: 'plataformas', name: 'Plataformas 2D', tag: 'Plataformas', desc: 'Salta, junta monedas y llega a la bandera. Con gravedad, enemigos y vida, como un Mario.',
    versions: [['ejemplo', 'Con nivel de ejemplo', (n) => newProject(n, true)], ['vacio', 'Vacío (solo el suelo)', (n) => newProject(n, false)]] },
  { id: 'rpg', name: 'Vista desde arriba', tag: 'RPG', desc: 'Sin gravedad: el personaje camina en 4 direcciones. Para RPG, aventuras tipo Zelda o juegos de laberinto.',
    versions: [['ejemplo', 'Con aldea de ejemplo', (n) => rpgSample(n, true)], ['vacio', 'Vacío', (n) => rpgSample(n, false)]] },
  { id: 'niveles', name: 'Varios niveles', tag: 'Plataformas', desc: 'Dos niveles de plataformas ya conectados: al tocar la bandera del Nivel 1 se pasa al Nivel 2.',
    versions: [['ejemplo', 'Nivel 1 + Nivel 2', (n) => { const p = newProject(n, true); const s2 = clone(p.scenes[0]); s2.id = uid(); s2.name = 'Nivel 2'; s2.bg = '#ffb36b'; s2.objects.forEach(o => o.id = uid()); p.scenes.push(s2); return p; }]] }
];
const _tplThumbs = {};
function templateThumb(t, img) {
  const key = t.id;
  if (_tplThumbs[key]) { img.style.backgroundImage = `url(${_tplThumbs[key]})`; return; }
  const p = t.versions[0][2]('x');
  preloadImages(p).then(() => setTimeout(() => { const u = makeThumb(p); _tplThumbs[key] = u; img.style.backgroundImage = `url(${u})`; }, 30));
}

// ================= pantalla de proyectos =================
let hubView = (() => { try { return localStorage.getItem('forja_hub_view') || 'lista'; } catch (e) { return 'lista'; } })();
let hubSort = 'fecha', hubQuery = '';
function renderHome() {
  const home = $('#home'); home.classList.add('hub');
  home.innerHTML = '';
  const side = el('aside', { class: 'hubside' },
    el('div', { class: 'hubbrand' }, el('img', { src: 'logo.png', alt: '' }), el('div', {}, el('b', {}, 'Forja 2D'), el('span', {}, 'editor de juegos 2D'))),
    el('button', { class: 'hubnav on' }, icon('folder'), el('span', {}, 'Proyectos')),
    el('button', { class: 'hubnav', onclick: appearanceDialog }, icon('brush'), el('span', {}, 'Apariencia')),
    el('button', { class: 'hubnav', id: 'creditsBtn', onclick: () => typeof showCredits === 'function' && showCredits() }, icon('star'), el('span', {}, 'Créditos')),
    el('div', { class: 'grow' }),
    el('div', { class: 'hubver' }, 'Forja 2D · v2.1'));
  const list = Store.index().filter(m => !hubQuery || m.name.toLowerCase().includes(hubQuery.toLowerCase()))
    .sort(hubSort === 'nombre' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => (b.updated || 0) - (a.updated || 0));
  const search = el('input', { type: 'search', class: 'hubsearch', placeholder: 'Buscar proyectos', value: hubQuery });
  search.addEventListener('input', () => { hubQuery = search.value; const pos = search.selectionStart; renderHome(); const s2 = $('#home .hubsearch'); s2.focus(); s2.setSelectionRange(pos, pos); });
  const sortSel = el('select', { class: 'hubsort', title: 'Ordenar' }, el('option', { value: 'fecha' }, 'Más recientes'), el('option', { value: 'nombre' }, 'Por nombre'));
  sortSel.value = hubSort; sortSel.addEventListener('change', () => { hubSort = sortSel.value; renderHome(); });
  const viewBtn = (v, label, ic) => el('button', { class: 'hubview' + (hubView === v ? ' on' : ''), title: label, onclick: () => { hubView = v; try { localStorage.setItem('forja_hub_view', v); } catch (e) { } renderHome(); } }, ic);
  const addBtn = el('button', { class: 'hubbtn', id: 'importBtn', onclick: (e) => showMenu(e.currentTarget, [
    ['Importar archivo .forja', importForja, false, null, 'save'],
    hasDisk() ? ['Agregar desde una carpeta…', addProjectFromFolder, false, null, 'folder'] : null,
    hasDisk() ? ['Cambiar dónde se guardan los proyectos…', async () => { const d = await window.api.proj.setBase(); if (d) toast('Los proyectos nuevos se guardan en ' + d); }, false, null, 'gear'] : null]) }, 'Agregar ▾');
  const main = el('main', { class: 'hubmain' },
    el('div', { class: 'hubhead' }, el('h1', {}, 'Proyectos'), el('div', { class: 'grow' }), addBtn,
      el('button', { class: 'hubbtn primary', onclick: newProjectScreen }, '+ Nuevo proyecto')),
    el('div', { class: 'hubtools' }, search, el('div', { class: 'grow' }), sortSel,
      viewBtn('lista', 'Ver en lista', el('span', { class: 'vlist' }, el('i'), el('i'), el('i'))),
      viewBtn('tarjetas', 'Ver en tarjetas', el('span', { class: 'vgrid' }, el('i'), el('i'), el('i'), el('i')))));
  const box = el('div', { id: 'gameGrid', class: hubView === 'lista' ? 'hublist' : 'hubcards' });
  if (!list.length) box.append(el('div', { class: 'emptyhome' }, hubQuery ? 'No hay proyectos con ese nombre' : 'Aún no tienes juegos: crea uno con "Nuevo proyecto"'));
  if (hubView === 'lista' && list.length) box.append(el('div', { class: 'hubrow head' }, el('span'), el('span', {}, 'Nombre'), el('span', { class: 'hidesm' }, 'Modificado'), el('span')));
  for (const m of list) {
    const pic = m.cover || m.thumb;
    const play1 = (e) => { e.stopPropagation(); const p = Store.load(m.id); if (p) play(migrate(p), 0, true); };
    const btns = el('div', { class: 'hubacts' },
      hasDisk() ? el('button', { class: 'hubic', title: 'Abrir la carpeta del proyecto', onclick: (e) => { e.stopPropagation(); openProjectFolder(m); } }, icon('folder')) : null,
      el('button', { class: 'hubic', title: 'Jugar', onclick: play1 }, icon('play')),
      el('button', { class: 'hubic', title: 'Más opciones', onclick: (e) => { e.stopPropagation(); gameMenu(e.currentTarget, m); } }, icon('more')));
    const cover = el('div', { class: 'hubcover', style: pic ? `background-image:url(${pic})` : '' });
    const where = m.dir ? m.dir : (hasDisk() ? 'Se guarda en su carpeta al abrirlo' : 'Guardado en la app');
    if (hubView === 'lista') {
      box.append(el('div', { class: 'hubrow', onclick: () => openGame(m.id), title: 'Abrir' }, cover,
        el('div', { class: 'hubname' }, el('b', {}, m.name), el('span', { title: where }, where)),
        el('span', { class: 'hubdate hidesm' }, fmtDate(m.updated)), btns));
    } else {
      box.append(el('div', { class: 'hubcard', onclick: () => openGame(m.id), title: 'Abrir' }, cover,
        el('div', { class: 'hubcardinfo' }, el('b', {}, m.name), el('span', {}, fmtDate(m.updated))), btns));
    }
  }
  main.append(box);
  home.append(side, main);
}
function importForja() {
  pickFile('.forja,.json', async (text) => {
    try {
      const raw = JSON.parse(text); if (raw && raw.kind === '3d') throw new Error('Es un juego 3D: el 3D ya no existe en Forja 2D');
      await importSoundData(raw);
      const p = migrate(raw);
      if (!p.scenes || !p.scenes.length) throw new Error('No es un proyecto de Forja 2D');
      if (!p.version || p.version < 2) throw new Error('Proyecto de la versión 1: no compatible');
      if (Store.index().some(g => g.id === p.id)) { p.id = uid(); p.name += ' (importado)'; }
      Store.save(p, ''); refreshThumb(p); renderHome(); toast('Importado: ' + p.name);
    } catch (e) { alert('No se pudo importar: ' + e.message); }
  });
}

// ================= nuevo proyecto =================
function newProjectScreen() {
  let cat = 'Todas', tpl = TEMPLATES[0], ver = tpl.versions[0][0], cover = '';
  const back = el('div', { class: 'npback' });
  const name = el('input', { type: 'text', class: 'npname', value: 'Mi juego ' + (Store.index().length + 1) });
  let where = '';
  const close = () => back.remove();
  const create = () => {
    const n = name.value.trim() || 'Mi juego';
    const v = tpl.versions.find(x => x[0] === ver) || tpl.versions[0];
    const p = v[2](n); p.name = n; p.template = tpl.id + '/' + v[0];
    Store.save(p, '');
    if (cover) setCover(p.id, cover);
    refreshThumb(p); diskSaveSoon(p.id); close(); openGame(p.id);
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); if (e.key === 'Escape') close(); });
  const draw = () => {
    back.innerHTML = '';
    const cats = ['Todas'].concat([...new Set(TEMPLATES.map(t => t.tag))]);
    const left = el('div', { class: 'npcats' }, el('div', { class: 'npcap' }, 'Plantillas'),
      cats.map(c => el('button', { class: 'hubnav' + (c === cat ? ' on' : ''), onclick: () => { cat = c; draw(); } }, el('span', {}, c))));
    const grid = el('div', { class: 'npgrid' });
    TEMPLATES.filter(t => cat === 'Todas' || t.tag === cat).forEach(t => {
      const img = el('div', { class: 'hubcover' }); templateThumb(t, img);
      grid.append(el('button', { class: 'nptpl' + (t === tpl ? ' on' : ''), onclick: () => { tpl = t; ver = t.versions[0][0]; draw(); } }, img,
        el('div', { class: 'nptplinfo' }, el('b', {}, t.name), el('span', { class: 'nptag' }, t.tag))));
    });
    const big = el('div', { class: 'hubcover big' }); if (cover) big.style.backgroundImage = `url(${cover})`; else templateThumb(tpl, big);
    const verSel = el('select', {}, tpl.versions.map(v => el('option', { value: v[0] }, v[1])));
    verSel.value = ver; verSel.addEventListener('change', () => { ver = verSel.value; });
    const right = el('div', { class: 'npside' }, big,
      el('h2', {}, tpl.name), el('p', { class: 'npdesc' }, tpl.desc),
      el('label', { class: 'npfield' }, el('span', {}, 'Versión'), verSel),
      el('label', { class: 'npfield' }, el('span', {}, 'Nombre del proyecto'), name),
      hasDisk() ? el('div', { class: 'npfield' }, el('span', {}, 'Ubicación'), el('div', { class: 'npwhere' }, el('code', { title: where }, where || '…'),
        el('button', { class: 'hubbtn small', onclick: async () => { const d = await window.api.proj.setBase(); if (d) { where = d; draw(); } } }, 'Cambiar'))) : null,
      el('div', { class: 'npfield' }, el('span', {}, 'Portada'), el('div', { class: 'npwhere' },
        el('button', { class: 'hubbtn small', onclick: () => pickCover((u) => { cover = u; draw(); }) }, cover ? 'Cambiar imagen' : 'Elegir imagen…'),
        cover ? el('button', { class: 'hubbtn small', onclick: () => { cover = ''; draw(); } }, 'Usar captura del nivel') : el('small', {}, 'si no eliges, se usa una captura del nivel'))),
      el('div', { class: 'grow' }),
      el('div', { class: 'npbtns' }, el('button', { class: 'hubbtn', onclick: close }, 'Cancelar'), el('button', { class: 'hubbtn primary', onclick: create }, 'Crear proyecto')));
    back.append(el('div', { class: 'npwin' },
      el('div', { class: 'nphead' }, el('h1', {}, 'Nuevo proyecto'), el('div', { class: 'grow' }), el('button', { class: 'hubic', title: 'Cerrar', onclick: close }, icon('close'))),
      el('div', { class: 'npcols' }, left, grid, right)));
  };
  if (hasDisk()) window.api.proj.base().then(d => { where = d || ''; draw(); });
  draw();
  $('#home').append(back);
  setTimeout(() => { name.focus(); name.select(); }, 60);
}
// el antiguo "Crear juego" ahora abre la pantalla nueva
function createGame() { newProjectScreen(); }
