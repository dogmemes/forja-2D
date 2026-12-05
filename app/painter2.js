// Forja 2D — pantalla de dibujo.
// Una sola herramienta para todo: dibujar un recurso, sus animaciones y editar imágenes importadas.
// Arriba: cerrar, importar, deshacer/rehacer, ajustes y "Listo". En medio: el lienzo.
// Abajo: herramientas (lápiz normal/píxel, goma, cubeta, figuras, selección, color, gotero),
// la fila de colores y la tira de cuadros de la animación (con copiar / borrar / mover).
'use strict';

const PZ = { tool: 'pencil', pmode: 'pixel', size: 1, esize: 2, shape: 'line', mirror: false, color: '#000000', grid: true, aux: false, onion: 1 };
try { Object.assign(PZ, JSON.parse(localStorage.getItem('forja_paint') || '{}')); } catch (e) { }
const pzSave = () => { try { localStorage.setItem('forja_paint', JSON.stringify(PZ)); } catch (e) { } };
let PS = null; // estado de la sesión de dibujo

function pzPalette() { if (!P.palette || !P.palette.length) P.palette = PALETTE.slice(); return P.palette; }

// ---------- abrir / cerrar ----------
function openPainter(id, animId) {
  const a = A(id); if (!a) return;
  if (a.sheet && a.sheet.length && a.image) { pzSheetToImages(a, () => openPainter(id, animId)); return; }
  let T = animId ? (a.anims || []).find(x => x.id === animId) : a; if (!T) T = a;
  painterId = id;
  PS = { id, anim: T === a ? null : T.id, frames: [], cur: 0, W: 16, H: 16, undo: [], redo: [], dirty: false, V: null, playing: false, sel: null, float: null, fps: T.fps || a.fps || 6, loop: T === a ? true : T.loop !== false, name: T === a ? (a.mainAnim || 'quieto') : T.name, src: 'px' };
  pzBuildRoot();
  pzLoad(a, T, () => { pzRender(); });
}
function closePainter() {
  if (PS) PS.playing = false;
  const r = document.querySelector('.jpaint'); if (r) r.remove();
  const old = $('#painter'); if (old) old.hidden = true;
  painterId = null; PS = null;
  if (P) { commit(); renderSheet(); refreshDrawers(); }
}
function renderPainter() { if (PS) pzRender(); }
function editAssetImage(a) { openPainter(a.id); }
function openFramesDialog(a, an) { document.querySelectorAll('.dlgback').forEach(d => d.remove()); openPainter(a.id, an.id); }

// carga los cuadros del recurso/animación como lienzos
function pzLoad(a, T, done) {
  const main = T === a;
  if (T.frames && T.frames.length) {
    const size = (main ? a.pxSize : (T.pxSize || a.pxSize)) || Math.round(Math.sqrt(T.frames[0].length)) || 16;
    PS.W = PS.H = size; PS.src = 'px';
    PS.frames = T.frames.map(f => { const c = pzCanvas(size, size), sc = Forja.spriteCanvas(f, size); if (sc) c.getContext('2d').drawImage(sc, 0, 0); return c; });
    done(); return;
  }
  const list = main ? (a.images && a.images.length ? a.images : (a.image ? [a.image] : [])) : (T.images || []);
  if (!list.length) { const s = a.pxSize || 16; PS.W = PS.H = s; PS.src = 'px'; PS.frames = [pzCanvas(s, s)]; done(); return; }
  PS.src = 'img';
  Promise.all(list.map(src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = Forja.resolveSrc(src); }))).then(ims => {
    const f = ims.find(Boolean); PS.W = f ? f.naturalWidth : 32; PS.H = f ? f.naturalHeight : 32;
    PS.frames = ims.map(im => { const c = pzCanvas(PS.W, PS.H); if (im) c.getContext('2d').drawImage(im, 0, 0, PS.W, PS.H); return c; });
    done();
  });
}
// una hoja de sprites se corta en imágenes sueltas (para poder editar cada cuadro)
function pzSheetToImages(a, done) {
  const im = new Image();
  im.onload = () => {
    const cut = (i) => { const r = a.sheet[Math.max(0, Math.min(a.sheet.length - 1, i))]; const c = pzCanvas(r[2], r[3]); c.getContext('2d').drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); return c.toDataURL('image/png'); };
    const from = Math.max(1, a.animFrom || 1), to = Math.max(from, Math.min(a.sheet.length, a.animTo || a.sheet.length));
    const mainImgs = []; for (let i = from; i <= to; i++) mainImgs.push(cut(i - 1));
    (a.anims || []).forEach(an => { if (an.from && !(an.frames && an.frames.length) && !(an.images && an.images.length)) { an.images = []; for (let i = an.from; i <= (an.to || an.from); i++) an.images.push(cut(i - 1)); delete an.from; delete an.to; } });
    a.image = mainImgs[0]; a.images = mainImgs.length > 1 ? mainImgs : null; delete a.sheet; delete a.animFrom; delete a.animTo; a.frames = [];
    commit(); toast('La hoja de sprites se separó en cuadros para poder editarla'); done();
  };
  im.onerror = () => toast('No se pudo abrir la imagen');
  im.src = Forja.resolveSrc(a.image);
}
function pzCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
function pzClone(c) { const d = pzCanvas(c.width, c.height); d.getContext('2d').drawImage(c, 0, 0); return d; }

// ---------- guardar ----------
function pzSave2() {
  const a = A(PS.id); if (!a) return;
  pzDropFloat();
  const T = PS.anim ? (a.anims || []).find(x => x.id === PS.anim) : a; if (!T) return;
  // ¿se puede guardar como píxeles (cuadrado, sin semitransparencias)?
  let px = PS.W === PS.H && PS.W <= 256;
  const datas = PS.frames.map(c => c.getContext('2d').getImageData(0, 0, PS.W, PS.H).data);
  if (px) for (const d of datas) { for (let i = 3; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) { px = false; break; } if (!px) break; }
  if (px && PS.src === 'img' && PS.W > 64) px = false;
  const toHex = (d, i) => '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  if (px) {
    const fr = datas.map(d => { const o = new Array(PS.W * PS.H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] ? toHex(d, i * 4) : ''; return o; });
    T.frames = fr; if (T === a) { a.pxSize = PS.W; a.image = null; a.images = null; } else { T.pxSize = PS.W; delete T.images; }
  } else {
    const imgs = PS.frames.map(c => c.toDataURL('image/png'));
    if (T === a) { a.frames = []; a.image = imgs[0]; a.images = imgs.length > 1 ? imgs : null; } else { T.frames = []; T.images = imgs; }
  }
  T.fps = PS.fps; if (T !== a) { T.loop = PS.loop; if (PS.name && PS.name !== T.name) pzRenameAnim(a, T.name, PS.name, T); } else if (PS.name && PS.name !== (a.mainAnim || 'quieto')) pzRenameAnim(a, a.mainAnim || 'quieto', PS.name, null);
  PS.dirty = false; commit();
}
function pzRenameAnim(a, old, nn, T) {
  (a.comps || []).forEach(c => { if (c.type !== 'Animator' && c.type !== 'Mover') return; Object.keys(c).forEach(k => { if ((k.startsWith('anim') || k.endsWith('AnimId')) && c[k] === old) c[k] = nn; }); });
  if (T) T.name = nn; else a.mainAnim = nn;
}

// ---------- deshacer ----------
function pzPush(kind) {
  const snap = kind === 'frames' ? { k: 'frames', frames: PS.frames.map(pzClone), cur: PS.cur } : { k: 'px', i: PS.cur, c: pzClone(PS.frames[PS.cur]) };
  PS.undo.push(snap); if (PS.undo.length > 40) PS.undo.shift(); PS.redo = []; PS.dirty = true;
}
function pzUndoRedo(from, to) {
  pzDropFloat();
  const s = from.pop(); if (!s) return;
  if (s.k === 'frames') { to.push({ k: 'frames', frames: PS.frames.map(pzClone), cur: PS.cur }); PS.frames = s.frames; PS.cur = Math.min(s.cur, PS.frames.length - 1); }
  else { to.push({ k: 'px', i: s.i, c: pzClone(PS.frames[s.i]) }); PS.frames[s.i] = s.c; PS.cur = s.i; }
  PS.dirty = true; pzRender();
}

// ---------- interfaz ----------
function pzBuildRoot() {
  const old = document.querySelector('.jpaint'); if (old) old.remove();
  const root = el('div', { class: 'jpaint' }); document.body.append(root); PS.root = root;
}
function pzRender() {
  const a = A(PS.id); if (!a) { closePainter(); return; }
  const root = PS.root; root.innerHTML = '';
  const tb = (ic, title, fn, cls) => el('button', { class: 'pzt ' + (cls || ''), title, onclick: fn }, jic(ic, '#fff'));
  // barra superior
  root.append(el('div', { class: 'pztop' },
    el('div', { class: 'pzl' }, tb('p_close', 'Cerrar', () => pzClose()), tb('p_import', 'Importar imagen o GIF', (e) => pzImportMenu(e.currentTarget))),
    el('div', { class: 'pzc' }, tb('p_undo', 'Deshacer', () => pzUndoRedo(PS.undo, PS.redo), PS.undo.length ? '' : 'dis'), tb('p_undo', 'Rehacer', () => pzUndoRedo(PS.redo, PS.undo), 'flip ' + (PS.redo.length ? '' : 'dis'))),
    el('div', { class: 'pzr' }, tb('p_set', 'Ajustes de la animación', () => pzSettings()), el('button', { class: 'pzdone', onclick: () => { pzSave2(); closePainter(); toast('Guardado'); } }, 'Listo'))));
  // animaciones del recurso (para cambiar cuál se dibuja)
  const chips = el('div', { class: 'pzanims' });
  const mk = (label, on, fn) => chips.append(el('button', { class: 'pzchip' + (on ? ' on' : ''), onclick: fn }, label));
  mk((a.mainAnim || 'quieto') + ' (principal)', !PS.anim, () => pzSwitch(null));
  (a.anims || []).forEach(an => mk(an.name, PS.anim === an.id, () => pzSwitch(an.id)));
  mk('+ Nueva animación', false, () => { pzSave2(); newAnimDialog(a, (an) => openPainter(a.id, an.id), false); });
  root.append(chips);
  // lienzo
  const wrap = el('div', { class: 'pzwrap' }); const cv = el('canvas', { class: 'pzcv', id: 'paintCv' }); wrap.append(cv); root.append(wrap); PS.cv = cv; PS.wrap = wrap;
  // barra de reproducción
  const n = PS.frames.length;
  wrap.append(el('div', { class: 'pzplay' },
    el('button', { class: n > 1 && PS.cur > 0 ? '' : 'dis', title: 'Primer cuadro', onclick: () => { pzStop(); PS.cur = 0; pzRender(); } }, jic('p_first', '#fff', 'mirror')),
    el('button', { class: n > 1 ? '' : 'dis', title: PS.playing ? 'Pausa' : 'Reproducir', onclick: () => { PS.playing ? pzStop() : pzPlay(); pzRender(); } }, jic(PS.playing ? 'p_pause' : 'p_play', '#fff')),
    el('button', { class: n > 1 && PS.cur < n - 1 ? '' : 'dis', title: 'Último cuadro', onclick: () => { pzStop(); PS.cur = n - 1; pzRender(); } }, jic('p_first', '#fff'))));
  // panel de abajo
  const bottom = el('div', { class: 'pzbottom' });
  const tool = (k, ic, title, img) => el('button', { class: 'pztool' + (PZ.tool === k ? ' on' : ''), title, onclick: () => { PZ.tool = k; pzDropFloat(); pzSave(); pzRender(); } }, img ? jic(ic) : jic(ic, '#fff'));
  const colorBtn = el('button', { class: 'pztool' + (PZ.tool === 'color' ? ' on' : ''), title: 'Color', onclick: () => pzColorDlg() }, jic('p_palette'), el('i', { class: 'pzdot', style: 'background:' + PZ.color }));
  bottom.append(el('div', { class: 'pztools' },
    tool('pencil', PZ.pmode === 'pixel' ? 'p_pixel' : 'p_pencil', 'Lápiz', true), tool('eraser', 'p_eraser', 'Goma', true), tool('bucket', 'p_bucket', 'Cubeta', true),
    tool('shape', { line: 'p_line', rect: 'p_rectl', rectf: 'p_rectf', circ: 'p_circl', circf: 'p_circf' }[PZ.shape] || 'p_line', 'Figuras'),
    tool('select', 'p_select', 'Seleccionar'), colorBtn, tool('drop', 'p_drop', 'Gotero')));
  bottom.append(pzOptions());
  // fila de colores
  const pal = el('div', { class: 'pzpal' });
  pzPalette().forEach((c, i) => pal.append(el('button', { class: 'pzsw' + (PZ.color.toLowerCase() === c.toLowerCase() ? ' on' : ''), style: 'background:' + c, title: c,
    onclick: () => { PZ.color = c; if (PZ.tool === 'eraser' || PZ.tool === 'drop') PZ.tool = 'pencil'; pzSave(); pzRender(); },
    oncontextmenu: (e) => { e.preventDefault(); confirmDlg('¿Quitar este color de la paleta?', () => { pzPalette().splice(i, 1); commit(); pzRender(); }, 'Quitar'); } })));
  pal.append(el('button', { class: 'pzsw edit', title: 'Editar colores', onclick: () => pzColorDlg() }, jic('set', '#000')));
  bottom.append(pal);
  // tira de cuadros
  const strip = el('div', { class: 'pzframes' });
  PS.frames.forEach((c, i) => {
    const th = el('canvas', { width: 80, height: 80 }); const g = th.getContext('2d'); const k = Math.min(80 / PS.W, 80 / PS.H); g.imageSmoothingEnabled = k < 1; g.drawImage(c, (80 - PS.W * k) / 2, (80 - PS.H * k) / 2, PS.W * k, PS.H * k);
    strip.append(el('div', { class: 'pzcell' + (i === PS.cur ? ' on' : ''), onclick: (e) => { pzStop(); if (i === PS.cur) pzFrameMenu(e.currentTarget); else { pzDropFloat(); PS.cur = i; pzRender(); } } }, th, el('span', {}, String(i + 1))));
  });
  strip.append(el('div', { class: 'pzcell add', title: 'Cuadro nuevo', onclick: () => { pzStop(); pzDropFloat(); pzPush('frames'); PS.frames.splice(PS.cur + 1, 0, pzCanvas(PS.W, PS.H)); PS.cur++; pzRender(); } }, jic('p_plus', '#999')));
  bottom.append(strip);
  root.append(bottom);
  requestAnimationFrame(() => { const on = strip.querySelector('.pzcell.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  pzInput(); pzDraw();
}
function pzOptions() {
  const row = el('div', { class: 'pzopts' });
  const slider = (label, key, max) => el('label', { class: 'pzsl' }, label + ' ', el('input', { type: 'range', min: 1, max, value: PZ[key], oninput: (e) => { PZ[key] = +e.target.value; e.target.nextSibling.textContent = PZ[key] + ' px'; pzSave(); } }), el('b', {}, PZ[key] + ' px'));
  const seg = (opts, key) => el('div', { class: 'pzseg' }, ...opts.map(([v, ic, t]) => el('button', { class: PZ[key] === v ? 'on' : '', title: t, onclick: () => { PZ[key] = v; pzSave(); pzRender(); } }, ic.startsWith('p_pixel') || ic.startsWith('p_pencil') ? jic(ic) : jic(ic, '#fff'), t ? el('span', {}, t) : null)));
  const maxS = Math.max(8, Math.round(Math.max(PS.W, PS.H) / 2));
  if (PZ.tool === 'pencil') row.append(seg([['pixel', 'p_pixel', 'Píxel'], ['normal', 'p_pencil', 'Normal']], 'pmode'), slider('Tamaño', 'size', maxS),
    el('label', { class: 'pzsl' }, el('input', { type: 'checkbox', checked: PZ.mirror, onchange: (e) => { PZ.mirror = e.target.checked; pzSave(); } }), ' Espejo'));
  else if (PZ.tool === 'eraser') row.append(slider('Tamaño', 'esize', maxS));
  else if (PZ.tool === 'shape') row.append(seg([['line', 'p_line', ''], ['rect', 'p_rectl', ''], ['rectf', 'p_rectf', ''], ['circ', 'p_circl', ''], ['circf', 'p_circf', '']], 'shape'), slider('Grosor', 'size', maxS));
  else if (PZ.tool === 'bucket') row.append(el('span', { class: 'pzhint' }, 'Toca una zona para rellenarla con el color.'));
  else if (PZ.tool === 'drop') row.append(el('span', { class: 'pzhint' }, 'Toca el dibujo para tomar su color.'));
  else if (PZ.tool === 'select') {
    if (PS.float || PS.sel) row.append(...[['p_flip', 'Voltear X', () => pzSelOp('fx')], ['p_flip', 'Voltear Y', () => pzSelOp('fy')], ['p_trash', 'Borrar', () => pzSelOp('del')], ['p_copy', 'Copiar', () => pzSelOp('copy')], ['p_done', 'Listo', () => { pzDropFloat(); pzRender(); }]]
      .map(([ic, t, fn], i) => el('button', { class: 'pzbtn' + (i === 4 ? ' ok' : ''), onclick: fn }, jic(ic, i === 4 ? '#000' : '#fff', i === 1 ? 'rot90' : ''), ' ' + t)));
    else row.append(el('span', { class: 'pzhint' }, 'Arrastra para seleccionar una zona. Luego arrástrala para moverla.'));
  }
  return row;
}
function pzFrameMenu(anchor) {
  const n = PS.frames.length;
  showMenu(anchor, [
    ['Copiar cuadro', () => { pzPush('frames'); PS.frames.splice(PS.cur + 1, 0, pzClone(PS.frames[PS.cur])); PS.cur++; pzRender(); }, false, null, 'copy'],
    n > 1 ? ['Mover a la izquierda', () => { if (PS.cur > 0) { pzPush('frames'); const f = PS.frames; [f[PS.cur - 1], f[PS.cur]] = [f[PS.cur], f[PS.cur - 1]]; PS.cur--; pzRender(); } }, false, null, 'back'] : null,
    n > 1 ? ['Mover a la derecha', () => { if (PS.cur < n - 1) { pzPush('frames'); const f = PS.frames; [f[PS.cur + 1], f[PS.cur]] = [f[PS.cur], f[PS.cur + 1]]; PS.cur++; pzRender(); } }, false, null, 'play'] : null,
    ['Limpiar cuadro', () => { pzPush('px'); PS.frames[PS.cur].getContext('2d').clearRect(0, 0, PS.W, PS.H); pzRender(); }, false, null, 'eraser'],
    n > 1 ? ['Borrar cuadro', () => { pzPush('frames'); PS.frames.splice(PS.cur, 1); PS.cur = Math.max(0, PS.cur - 1); pzRender(); }, true, null, 'trash'] : null]);
}
function pzSwitch(animId) {
  if (PS.dirty) pzSave2();
  openPainter(PS.id, animId);
}
function pzClose() {
  if (!PS.dirty) { closePainter(); return; }
  const dlg = openDialog('¿Guardar los cambios?');
  dlg.body.append(el('p', { class: 'ptip' }, 'Dibujaste algo que aún no está guardado.'),
    el('div', { class: 'anbtns', style: 'flex-direction:row;gap:10px' },
      el('button', { class: 'pfb red', onclick: () => { closeDialog(dlg); closePainter(); } }, 'Descartar'),
      el('button', { class: 'pfb ok', onclick: () => { closeDialog(dlg); pzSave2(); closePainter(); toast('Guardado'); } }, 'Guardar y salir')));
}
function pzSettings() {
  const dlg = openDialog('Ajustes de la animación');
  const nameIn = el('input', { type: 'text', class: 'askin', value: PS.name });
  const intIn = el('input', { type: 'number', class: 'askin', min: 0.02, step: 0.01, value: +(1 / PS.fps).toFixed(3) });
  const onion = el('input', { type: 'range', min: 0, max: 5, value: PZ.onion }), onv = el('b', {}, String(PZ.onion)); onion.oninput = () => onv.textContent = onion.value;
  const chk = (k, label) => el('label', { class: 'marow' }, el('input', { type: 'checkbox', checked: !!PZ[k], onchange: (e) => { PZ[k] = e.target.checked; pzSave(); } }), ' ' + label);
  const loop = el('label', { class: 'marow' }, el('input', { type: 'checkbox', checked: PS.loop, onchange: (e) => { PS.loop = e.target.checked; PS.dirty = true; } }), ' Repetir (en bucle)');
  dlg.body.append(el('div', { class: 'note' }, 'Nombre de la animación'), nameIn,
    el('div', { class: 'note', style: 'margin-top:10px' }, 'Intervalo de reproducción (segundos entre cuadros)'), intIn,
    loop, chk('grid', 'Cuadrícula'), chk('aux', 'Líneas auxiliares (centro)'),
    el('label', { class: 'marow' }, 'Piel de cebolla (ver cuadros anteriores) ', onion, onv),
    el('div', { class: 'note', style: 'margin-top:10px' }, 'Tamaño del lienzo: ' + PS.W + ' × ' + PS.H + ' px'),
    el('div', { class: 'anbtns', style: 'flex-direction:row;flex-wrap:wrap;gap:8px' },
      el('button', { class: 'pfb', onclick: () => askText('Nuevo tamaño (ancho × alto, en píxeles)', PS.W + 'x' + PS.H, (t) => { const m = String(t).match(/(\d+)\D*(\d+)?/); if (!m) return; pzResize(+m[1], +(m[2] || m[1]), true); closeDialog(dlg); pzRender(); }) }, 'Escalar el dibujo'),
      el('button', { class: 'pfb', onclick: () => askText('Nuevo tamaño (ancho × alto, en píxeles)', PS.W + 'x' + PS.H, (t) => { const m = String(t).match(/(\d+)\D*(\d+)?/); if (!m) return; pzResize(+m[1], +(m[2] || m[1]), false); closeDialog(dlg); pzRender(); }) }, 'Cambiar el lienzo (sin escalar)')),
    el('div', { class: 'dlgfoot', style: 'background:none;padding:14px 0 4px' }, el('button', { class: 'okbtn', onclick: () => {
      const nm = nameIn.value.trim(); if (!nm) { toast('El nombre no puede estar vacío'); return; }
      const a = A(PS.id); if (nm !== PS.name && ((a.mainAnim || 'quieto') === nm || (a.anims || []).some(x => x.name === nm && x.id !== PS.anim))) { toast('Ya hay una animación con ese nombre'); return; }
      if (nm !== PS.name) { PS.name = nm; PS.dirty = true; }
      const iv = Math.max(0.02, parseFloat(intIn.value) || 0.16); const f = Math.round(1 / iv * 100) / 100; if (f !== PS.fps) { PS.fps = f; PS.dirty = true; }
      PZ.onion = +onion.value; pzSave(); closeDialog(dlg); pzRender(); } }, 'Confirmar')));
}
function pzResize(w, h, scale) {
  w = Math.max(1, Math.min(4096, w)); h = Math.max(1, Math.min(4096, h)); pzDropFloat(); pzPush('frames');
  PS.frames = PS.frames.map(c => { const d = pzCanvas(w, h), g = d.getContext('2d'); if (scale) { g.imageSmoothingEnabled = PZ.pmode !== 'pixel' && (w < c.width); g.drawImage(c, 0, 0, w, h); } else g.drawImage(c, Math.round((w - c.width) / 2), Math.round((h - c.height) / 2)); return d; });
  PS.W = w; PS.H = h; PS.V = null; if (PS.W !== PS.H || PS.W > 256) PS.src = 'img';
}
function pzImportMenu(anchor) {
  const intoCur = (src) => { const im = new Image(); im.onload = () => { pzPush('px'); const g = PS.frames[PS.cur].getContext('2d'); const k = Math.min(PS.W / im.naturalWidth, PS.H / im.naturalHeight, 1); g.imageSmoothingEnabled = k < 1; g.drawImage(im, (PS.W - im.naturalWidth * k) / 2, (PS.H - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); pzRender(); }; im.src = src; };
  const asFrames = (list, fps) => Promise.all(list.map(src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; }))).then(ims => {
    ims = ims.filter(Boolean); if (!ims.length) return; pzPush('frames');
    const blank = PS.frames.length === 1 && pzEmpty(PS.frames[0]);
    if (blank) { PS.W = ims[0].naturalWidth; PS.H = ims[0].naturalHeight; PS.V = null; PS.src = 'img'; PS.frames = []; }
    ims.forEach(im => { const c = pzCanvas(PS.W, PS.H), g = c.getContext('2d'); const k = Math.min(PS.W / im.naturalWidth, PS.H / im.naturalHeight); g.imageSmoothingEnabled = k < 1; g.drawImage(im, (PS.W - im.naturalWidth * k) / 2, (PS.H - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); PS.frames.splice(blank ? PS.frames.length : PS.cur + 1, 0, c); if (!blank) PS.cur++; });
    if (blank) PS.cur = 0; if (fps) PS.fps = fps; pzRender(); toast(ims.length + (ims.length === 1 ? ' cuadro importado' : ' cuadros importados'));
  });
  showMenu(anchor, [
    ['Imagen en este cuadro', () => pickImage(intoCur), false, null, 'image'],
    ['Imágenes como cuadros nuevos', () => pickImages((l) => asFrames(l)), false, null, 'image'],
    ['GIF animado (cuadros nuevos)', () => pickGif(({ frames, fps }) => asFrames(frames, fps)), false, null, 'image'],
    ['Usar imagen tal cual (tamaño original)', () => pickImage((src) => { const im = new Image(); im.onload = () => { pzPush('frames'); PS.W = im.naturalWidth; PS.H = im.naturalHeight; PS.src = 'img'; PS.V = null; PS.frames = [pzCanvas(PS.W, PS.H)]; PS.frames[0].getContext('2d').drawImage(im, 0, 0); PS.cur = 0; pzRender(); }; im.src = src; }), false, null, 'image']]);
}
function pzEmpty(c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; }
function pzColorDlg() {
  const dlg = openDialog('Color');
  const inp = el('input', { type: 'color', value: PZ.color, class: 'pzcolorin', oninput: (e) => { PZ.color = e.target.value; prev.style.background = PZ.color; hex.value = PZ.color; } });
  const prev = el('div', { class: 'pzcolprev', style: 'background:' + PZ.color });
  const hex = el('input', { type: 'text', class: 'askin', value: PZ.color, oninput: (e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { PZ.color = v; prev.style.background = v; inp.value = v; } } });
  dlg.body.append(el('div', { style: 'display:flex;gap:12px;align-items:center' }, prev, inp, hex),
    el('div', { class: 'anbtns', style: 'flex-direction:row;gap:8px;margin-top:12px' },
      el('button', { class: 'pfb', onclick: () => { const p = pzPalette(); if (!p.includes(PZ.color)) { p.push(PZ.color); commit(); } closeDialog(dlg); pzRender(); } }, '+ Añadir a la paleta'),
      el('button', { class: 'pfb ok', onclick: () => { if (PZ.tool === 'eraser' || PZ.tool === 'drop') PZ.tool = 'pencil'; pzSave(); closeDialog(dlg); pzRender(); } }, 'Usar este color')),
    el('p', { class: 'note' }, 'Clic derecho (o mantener) sobre un color de la paleta para quitarlo.'));
}

// ---------- reproducción ----------
function pzPlay() { if (PS.frames.length < 2) return; pzDropFloat(); PS.playing = true; PS.pt = performance.now(); PS.p0 = PS.cur; const tick = () => { if (!PS || !PS.playing) return; pzDraw(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
function pzStop() { if (PS && PS.playing) { PS.playing = false; } }

// ---------- dibujo del lienzo ----------
function pzFit() {
  const r = PS.wrap.getBoundingClientRect(); const k = Math.max(0.05, Math.min((r.width - 30) / PS.W, (r.height - 90) / PS.H));
  PS.V = { k, x: (r.width - PS.W * k) / 2, y: (r.height - 70 - PS.H * k) / 2 + 4 };
}
function pzDraw() {
  if (!PS || !PS.cv) return;
  const cv = PS.cv, r = PS.wrap.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, COARSE ? 2 : 3);
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  if (!PS.V) pzFit();
  const g = cv.getContext('2d'), V = PS.V; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
  // fondo a cuadros
  g.save(); g.beginPath(); g.rect(V.x, V.y, PS.W * V.k, PS.H * V.k); g.clip(); g.fillStyle = '#efefef'; g.fillRect(V.x, V.y, PS.W * V.k, PS.H * V.k);
  const cs = Math.max(8, V.k * Math.max(1, Math.round(Math.max(PS.W, PS.H) / 16))); g.fillStyle = '#dcdcdc';
  for (let y = 0, j = 0; y < PS.H * V.k; y += cs, j++) for (let x = (j % 2) * cs; x < PS.W * V.k; x += cs * 2) g.fillRect(V.x + x, V.y + y, cs, cs);
  g.restore();
  g.save(); g.translate(V.x, V.y); g.scale(V.k, V.k); g.imageSmoothingEnabled = V.k < 1;
  let idx = PS.cur;
  if (PS.playing) { const n = PS.frames.length, f = Math.floor((performance.now() - PS.pt) / 1000 * PS.fps); idx = PS.loop ? (PS.p0 + f) % n : Math.min(n - 1, PS.p0 + f); }
  else if (PZ.onion > 0) for (let o = PZ.onion; o >= 1; o--) { const j = PS.cur - o; if (j < 0) continue; g.globalAlpha = 0.28 / o; g.drawImage(PS.frames[j], 0, 0); }
  g.globalAlpha = 1; g.drawImage(PS.frames[idx], 0, 0);
  if (PS.float && !PS.playing) g.drawImage(PS.float.c, PS.float.x, PS.float.y);
  if (PS.preview && !PS.playing) g.drawImage(PS.preview, 0, 0);
  g.restore();
  if (PS.playing) return;
  // cuadrícula de píxeles
  if (PZ.grid && V.k >= 6) { g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 1; g.beginPath();
    for (let x = 1; x < PS.W; x++) { const X = Math.round(V.x + x * V.k) + .5; g.moveTo(X, V.y); g.lineTo(X, V.y + PS.H * V.k); }
    for (let y = 1; y < PS.H; y++) { const Y = Math.round(V.y + y * V.k) + .5; g.moveTo(V.x, Y); g.lineTo(V.x + PS.W * V.k, Y); } g.stroke(); }
  if (PZ.aux) { g.strokeStyle = '#66ffcc'; g.lineWidth = 1; g.beginPath(); const cx = Math.round(V.x + PS.W * V.k / 2) + .5, cy = Math.round(V.y + PS.H * V.k / 2) + .5; g.moveTo(cx, 0); g.lineTo(cx, r.height); g.moveTo(0, cy); g.lineTo(r.width, cy); g.stroke(); }
  g.strokeStyle = '#000'; g.lineWidth = 2; g.strokeRect(V.x - 1, V.y - 1, PS.W * V.k + 2, PS.H * V.k + 2);
  // selección
  const sb = PS.float ? { x: PS.float.x, y: PS.float.y, w: PS.float.c.width, h: PS.float.c.height } : PS.sel;
  if (sb) { g.save(); g.strokeStyle = '#00abff'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(V.x + sb.x * V.k, V.y + sb.y * V.k, sb.w * V.k, sb.h * V.k); g.restore(); }
}

// ---------- herramientas ----------
function pzHex(c) { const v = parseInt(c.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
function pzStamp(g, x, y, size, erase, mode) {
  if (mode === 'normal') { g.save(); if (erase) g.globalCompositeOperation = 'destination-out'; g.fillStyle = PZ.color; g.beginPath(); g.arc(x, y, Math.max(0.5, size / 2), 0, Math.PI * 2); g.fill(); g.restore(); return; }
  const x0 = Math.floor(x - (size - 1) / 2), y0 = Math.floor(y - (size - 1) / 2);
  if (erase) g.clearRect(x0, y0, size, size); else { g.fillStyle = PZ.color; g.fillRect(x0, y0, size, size); }
}
function pzLine(g, a, b, size, erase, mode) {
  const d = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)), n = Math.max(1, Math.ceil(d / (mode === 'normal' ? Math.max(0.5, size / 4) : 1)));
  for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n; pzStamp(g, x, y, size, erase, mode); if (PZ.mirror && !erase && PZ.tool === 'pencil') pzStamp(g, PS.W - 1 - x + (mode === 'normal' ? 1 : 0), y, size, erase, mode); }
}
function pzFill(c, x, y) {
  x = Math.floor(x); y = Math.floor(y); const W = c.width, H = c.height; if (x < 0 || y < 0 || x >= W || y >= H) return;
  const g = c.getContext('2d'), id = g.getImageData(0, 0, W, H), d = id.data, i0 = (y * W + x) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], [r, gg, bb] = pzHex(PZ.color), tol = PS.src === 'img' ? 24 : 0;
  if (t[3] === 255 && t[0] === r && t[1] === gg && t[2] === bb) return;
  const same = (k) => Math.abs(d[k] - t[0]) <= tol && Math.abs(d[k + 1] - t[1]) <= tol && Math.abs(d[k + 2] - t[2]) <= tol && Math.abs(d[k + 3] - t[3]) <= tol;
  const seen = new Uint8Array(W * H), st = [y * W + x];
  while (st.length) { const j = st.pop(); if (seen[j]) continue; seen[j] = 1; const k = j * 4; if (!same(k)) continue; d[k] = r; d[k + 1] = gg; d[k + 2] = bb; d[k + 3] = 255; const jx = j % W;
    if (jx > 0) st.push(j - 1); if (jx < W - 1) st.push(j + 1); if (j >= W) st.push(j - W); if (j < W * (H - 1)) st.push(j + W); }
  g.putImageData(id, 0, 0);
}
function pzShape(g, a, b) {
  const s = PZ.size, mode = PZ.pmode;
  g.save(); g.fillStyle = g.strokeStyle = PZ.color; g.lineWidth = s;
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  if (PZ.shape === 'line') pzLine(g, a, b, s, false, mode);
  else if (PZ.shape === 'rect' || PZ.shape === 'rectf') {
    const X0 = Math.floor(x0), Y0 = Math.floor(y0), X1 = Math.floor(x1), Y1 = Math.floor(y1);
    if (PZ.shape === 'rectf') g.fillRect(X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1);
    else { g.fillRect(X0, Y0, X1 - X0 + 1, s); g.fillRect(X0, Y1 - s + 1, X1 - X0 + 1, s); g.fillRect(X0, Y0, s, Y1 - Y0 + 1); g.fillRect(X1 - s + 1, Y0, s, Y1 - Y0 + 1); }
  } else {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(0.5, (x1 - x0) / 2), ry = Math.max(0.5, (y1 - y0) / 2);
    if (mode === 'pixel') { // elipse en píxeles, sin suavizado
      const X0 = Math.floor(x0), Y0 = Math.floor(y0), X1 = Math.floor(x1), Y1 = Math.floor(y1), ccx = (X0 + X1) / 2, ccy = (Y0 + Y1) / 2, RX = (X1 - X0) / 2 + 0.5, RY = (Y1 - Y0) / 2 + 0.5;
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const v = ((x - ccx) / RX) ** 2 + ((y - ccy) / RY) ** 2; const inner = ((x - ccx) / Math.max(0.1, RX - s)) ** 2 + ((y - ccy) / Math.max(0.1, RY - s)) ** 2; if (v <= 1 && (PZ.shape === 'circf' || inner > 1)) g.fillRect(x, y, 1, 1); }
    } else { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); PZ.shape === 'circf' ? g.fill() : g.stroke(); }
  }
  g.restore();
}
// selección: la zona se "levanta" (flota) y se puede mover, voltear, copiar o borrar
function pzLift() {
  if (PS.float || !PS.sel) return; const s = PS.sel; if (s.w < 1 || s.h < 1) return;
  pzPush('px'); const c = pzCanvas(s.w, s.h); c.getContext('2d').drawImage(PS.frames[PS.cur], -s.x, -s.y); PS.frames[PS.cur].getContext('2d').clearRect(s.x, s.y, s.w, s.h);
  PS.float = { c, x: s.x, y: s.y }; PS.sel = null;
}
function pzDropFloat() {
  if (!PS || !PS.float) { if (PS) PS.sel = null; return; }
  PS.frames[PS.cur].getContext('2d').drawImage(PS.float.c, PS.float.x, PS.float.y); PS.float = null; PS.sel = null; PS.dirty = true;
}
function pzSelOp(op) {
  if (!PS.float) pzLift(); const f = PS.float; if (!f) return;
  if (op === 'fx' || op === 'fy') { const c = pzCanvas(f.c.width, f.c.height), g = c.getContext('2d'); if (op === 'fx') { g.translate(c.width, 0); g.scale(-1, 1); } else { g.translate(0, c.height); g.scale(1, -1); } g.drawImage(f.c, 0, 0); f.c = c; }
  else if (op === 'del') { PS.float = null; PS.sel = null; }
  else if (op === 'copy') { PS.frames[PS.cur].getContext('2d').drawImage(f.c, f.x, f.y); f.x += 2; f.y += 2; toast('Copiado: arrastra la copia'); }
  PS.dirty = true; pzRender();
}
function pzInput() {
  const cv = PS.cv, pts = new Map();
  const loc = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const toImg = (p) => ({ x: (p.x - PS.V.x) / PS.V.k, y: (p.y - PS.V.y) / PS.V.k });
  let op = null;
  cv.onpointerdown = (e) => {
    if (PS.playing) { pzStop(); pzRender(); return; }
    cv.setPointerCapture(e.pointerId); const p = loc(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { if (op && op.undoOnPinch) { pzUndoRedo(PS.undo, []); } PS.preview = null; const [q1, q2] = [...pts.values()]; op = { pinch: true, d: Math.hypot(q1.x - q2.x, q1.y - q2.y) || 1, k: PS.V.k, vx: PS.V.x, vy: PS.V.y, mx: (q1.x + q2.x) / 2, my: (q1.y + q2.y) / 2 }; return; }
    if (e.button === 1 || e.button === 2) { op = { pan: true, sx: p.x, sy: p.y, vx: PS.V.x, vy: PS.V.y }; return; }
    const ip = toImg(p), c = PS.frames[PS.cur], g = c.getContext('2d');
    if (PZ.tool === 'drop') { const d = g.getImageData(Math.floor(ip.x), Math.floor(ip.y), 1, 1).data; if (d[3]) { PZ.color = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); PZ.tool = 'pencil'; pzSave(); pzRender(); } return; }
    if (PZ.tool === 'bucket') { pzPush('px'); pzFill(c, ip.x, ip.y); pzRender(); return; }
    if (PZ.tool === 'select') {
      const f = PS.float, s = PS.sel, inBox = (b) => b && ip.x >= b.x && ip.y >= b.y && ip.x <= b.x + b.w && ip.y <= b.y + b.h;
      if (f && inBox({ x: f.x, y: f.y, w: f.c.width, h: f.c.height })) { op = { moveSel: true, dx: ip.x - f.x, dy: ip.y - f.y }; return; }
      if (!f && inBox(s)) { pzLift(); op = { moveSel: true, dx: ip.x - PS.float.x, dy: ip.y - PS.float.y }; return; }
      pzDropFloat(); op = { selStart: { x: Math.max(0, Math.min(PS.W, Math.floor(ip.x))), y: Math.max(0, Math.min(PS.H, Math.floor(ip.y))) } }; PS.sel = null; return;
    }
    if (PZ.tool === 'shape') { op = { shape: true, a: ip, undoOnPinch: false }; return; }
    // lápiz / goma
    pzPush('px'); const erase = PZ.tool === 'eraser', size = erase ? PZ.esize : PZ.size;
    op = { paint: true, last: ip, erase, size, undoOnPinch: true }; pzLine(g, ip, ip, size, erase, PZ.pmode); pzDraw();
  };
  cv.onpointermove = (e) => {
    if (!pts.has(e.pointerId) || !op) return; const p = loc(e); pts.set(e.pointerId, p);
    if (op.pinch && pts.size >= 2) { const [q1, q2] = [...pts.values()], k = Math.max(0.05, Math.min(120, op.k * Math.hypot(q1.x - q2.x, q1.y - q2.y) / op.d)); const mx = (q1.x + q2.x) / 2, my = (q1.y + q2.y) / 2;
      PS.V.x = mx - (op.mx - op.vx) * k / op.k; PS.V.y = my - (op.my - op.vy) * k / op.k; PS.V.k = k; pzDraw(); return; }
    if (op.pan) { PS.V.x = op.vx + p.x - op.sx; PS.V.y = op.vy + p.y - op.sy; pzDraw(); return; }
    const ip = toImg(p);
    if (op.paint) { const g = PS.frames[PS.cur].getContext('2d'); pzLine(g, op.last, ip, op.size, op.erase, PZ.pmode); op.last = ip; pzDraw(); return; }
    if (op.shape) { const pv = pzCanvas(PS.W, PS.H); pzShape(pv.getContext('2d'), op.a, ip); PS.preview = pv; op.b = ip; pzDraw(); return; }
    if (op.selStart) { const a = op.selStart, bx = Math.max(0, Math.min(PS.W, Math.ceil(ip.x))), by = Math.max(0, Math.min(PS.H, Math.ceil(ip.y)));
      PS.sel = { x: Math.min(a.x, bx), y: Math.min(a.y, by), w: Math.abs(bx - a.x), h: Math.abs(by - a.y) }; pzDraw(); return; }
    if (op.moveSel && PS.float) { PS.float.x = Math.round(ip.x - op.dx); PS.float.y = Math.round(ip.y - op.dy); pzDraw(); }
  };
  const up = (e) => {
    pts.delete(e.pointerId); if (pts.size) return;
    if (op && op.shape && op.b) { pzPush('px'); pzShape(PS.frames[PS.cur].getContext('2d'), op.a, op.b); PS.preview = null; pzRender(); }
    else if (op && op.shape) { PS.preview = null; }
    else if (op && op.paint) pzRender();
    else if (op && op.selStart) { if (PS.sel && (PS.sel.w < 1 || PS.sel.h < 1)) PS.sel = null; pzRender(); }
    else if (op && op.moveSel) PS.dirty = true;
    op = null;
  };
  cv.onpointerup = up; cv.onpointercancel = up;
  cv.oncontextmenu = (e) => e.preventDefault();
  cv.onwheel = (e) => { e.preventDefault(); const p = loc(e), k = Math.max(0.05, Math.min(120, PS.V.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); PS.V.x = p.x - (p.x - PS.V.x) * k / PS.V.k; PS.V.y = p.y - (p.y - PS.V.y) * k / PS.V.k; PS.V.k = k; pzDraw(); };
}
// atajos de teclado en PC
document.addEventListener('keydown', (e) => {
  if (!PS || !document.querySelector('.jpaint') || document.querySelector('.dlgback') || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? pzUndoRedo(PS.redo, PS.undo) : pzUndoRedo(PS.undo, PS.redo); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); pzUndoRedo(PS.redo, PS.undo); return; }
  const map = { b: 'pencil', p: 'pencil', e: 'eraser', g: 'bucket', u: 'shape', m: 'select', i: 'drop' };
  if (map[k] && !e.ctrlKey) { PZ.tool = map[k]; pzDropFloat(); pzSave(); pzRender(); }
  else if (k === 'enter' && (PS.float || PS.sel)) { pzDropFloat(); pzRender(); }
  else if ((k === 'delete' || k === 'backspace') && (PS.float || PS.sel)) pzSelOp('del');
  else if (k === ' ') { e.preventDefault(); PS.playing ? pzStop() : pzPlay(); pzRender(); }
  else if (k === 'arrowleft' && PS.cur > 0) { pzDropFloat(); PS.cur--; pzRender(); }
  else if (k === 'arrowright' && PS.cur < PS.frames.length - 1) { pzDropFloat(); PS.cur++; pzRender(); }
});
window.addEventListener('resize', () => { if (PS && PS.cv) { PS.V = null; pzDraw(); } });
