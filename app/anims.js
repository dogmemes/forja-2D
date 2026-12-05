// Forja 2D — animaciones 2D por cuadros (quieto, caminar, saltar, caer, atacar, herido, morir…)
'use strict';

const ANIM_PRESETS = ['caminar', 'saltar', 'caer', 'atacar', 'herido', 'morir', 'escalar', 'correr', 'disparar'];
const ANIM_ONCE = ['atacar', 'herido', 'morir', 'disparar'];

function ensureAnimator(a) { if (!getComp(a, 'Animator')) { a.comps = a.comps || []; a.comps.push(compDefaults('Animator')); return true; } return false; }
function animKind(a, an) { if (an === 'main') return a.frames && a.frames.length ? 'px' : (a.sheet && a.sheet.length ? 'sheet' : (a.image ? 'img' : 'px')); if (an.frames && an.frames.length) return 'px'; if (an.images && an.images.length) return 'img'; if (an.from) return 'sheet'; return 'px'; }
function animCountOf(a, an) { const k = animKind(a, an); if (an === 'main') return k === 'px' ? a.frames.length : (k === 'sheet' ? Math.max(1, (a.animTo || a.sheet.length) - (a.animFrom || 1) + 1) : (a.images && a.images.length > 1 ? a.images.length : 1)); if (k === 'px') return an.frames.length; if (k === 'img') return an.images.length; if (k === 'sheet') return Math.max(1, (an.to || an.from) - an.from + 1); return 0; }

// varias imágenes a la vez (ordenadas por nombre: correr_1.png, correr_2.png…)
function pickImages(cb) {
  const f = $('#fileIn'); f.accept = 'image/*'; f.multiple = true; f.value = '';
  f.onchange = async () => {
    const files = [...f.files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })); f.multiple = false;
    const out = [];
    for (const file of files) out.push(await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(file); }));
    cb(out.filter(Boolean));
  };
  f.click();
}

function newAnimDialog(a, cb, pixelOnly) {
  const dlg = openDialog('Nueva animación');
  const used = new Set([(a.mainAnim || 'quieto')].concat((a.anims || []).map(x => x.name)));
  const free = ANIM_PRESETS.filter(n => !used.has(n));
  const inp = el('input', { type: 'text', class: 'askin', value: free[0] || 'animacion' + ((a.anims || []).length + 1) });
  dlg.body.append(el('div', { class: 'note', style: 'font-size:15px;margin:0 2px 6px' }, 'Nombre (los de abajo se usan solos según lo que hace el personaje)'), inp,
    el('div', { class: 'panims', style: 'margin:8px 0 12px' }, ...ANIM_PRESETS.map(n => el('button', { class: 'bdchip' + (used.has(n) ? ' dis' : ''), onclick: () => { inp.value = n; } }, n))));
  const make = (extra) => {
    let name = inp.value.trim() || 'animacion'; while (used.has(name)) name += '2';
    const an = Object.assign({ id: uid(), name, fps: a.fps || 8, loop: !ANIM_ONCE.includes(name) }, extra);
    a.anims = a.anims || []; a.anims.push(an);
    const added = ensureAnimator(a);
    commit(); closeDialog(dlg); if (added) toast('Se añadió el componente "Animación" al objeto');
    cb && cb(an);
  };
  const size = a.pxSize || 16;
  const types = el('div', { class: 'wtypes' });
  if (!a.image || (a.frames && a.frames.length)) types.append(el('button', { class: 'wtypebtn', onclick: () => make({ frames: [(a.frames && a.frames[0] ? a.frames[0].slice() : new Array(size * size).fill(''))] }) }, el('b', {}, '✏️ Dibujar cuadros'), el('span', {}, 'Empieza con una copia del primer cuadro')));
  if (!pixelOnly) {
    types.append(el('button', { class: 'wtypebtn', onclick: () => pickImages((list) => { if (!list.length) return; make({ images: list }); }) }, el('b', {}, '🖼 Desde imágenes'), el('span', {}, 'Elige varias PNG a la vez (una por cuadro), de cualquier tamaño')));
    types.append(el('button', { class: 'wtypebtn', onclick: () => pickGif(({ frames, fps }) => make({ images: frames, fps })) }, el('b', {}, '🎞 Desde un GIF'), el('span', {}, 'Cada cuadro del GIF animado se vuelve un cuadro (con su velocidad)')));
    if (a.sheet && a.sheet.length) types.append(el('button', { class: 'wtypebtn', onclick: () => make({ from: 1, to: Math.min(a.sheet.length, 4) }) }, el('b', {}, '🎞 De la hoja de sprites'), el('span', {}, 'Eliges qué cuadros de la hoja usa (de / a)')));
  }
  dlg.body.append(types);
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
}

function openAnimEditor(id) {
  const a = A(id); if (!a) return;
  const dlg = openDialog('Animaciones · ' + a.name);
  dlg.box.classList.add('animdlg');
  const draw = () => {
    const x = A(id); if (!x) { closeDialog(dlg); return; }
    dlg.body.innerHTML = '';
    dlg.body.append(el('p', { class: 'ptip' }, 'Cada animación es una tira de cuadros. Con el componente "Animación", el personaje usa solo: quieto, caminar, saltar, caer, atacar, herido y morir (puedes cambiar qué animación va en cada caso en su ficha).'));
    const list = el('div', { class: 'animlist' });
    list.append(animRow(x, 'main', draw));
    (x.anims || []).forEach(an => list.append(animRow(x, an, draw)));
    dlg.body.append(list);
    dlg.body.append(el('button', { class: 'addbtn blue', style: 'margin-top:10px', onclick: () => newAnimDialog(x, (an) => { draw(); if (animKind(x, an) === 'px') { closeDialog(dlg); openPainter(x.id, an.id); } }) }, '+ Nueva animación'));
  };
  draw();
  animPreviewLoop(dlg, id);
}

// dibuja todas las <canvas class="anprev"> del diálogo con su animación en bucle
function animPreviewLoop(dlg, id) {
  const t0 = performance.now();
  const loop = () => {
    if (!dlg.box.isConnected) return;
    const x = A(id); if (!x) return;
    dlg.box.querySelectorAll('canvas.anprev').forEach(cv => {
      const an = cv._an === 'main' ? 'main' : (cv._an ? (x.anims || []).find(q => q.id === cv._an) : null);
      const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (!an) return;
      const k = Math.min((cv.width - 8) / x.w, (cv.height - 8) / x.h), w = x.w * k, h = x.h * k, t = (performance.now() - t0) / 1000;
      const fake = Object.assign({}, x, { x: (cv.width - w) / 2, y: (cv.height - h) / 2, w, h, face: cv._flip ? -1 : 1, comps: (x.comps || []).filter(c => c.type !== 'Skeleton'), _anim: an === 'main' ? null : Object.assign({}, an, { loop: true }), _animT: t, angle: 0 });
      try { Forja.draw(g, fake, { t, editor: true }); } catch (e) { }
    });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function animByName(a, name) { if (!name) return null; if (name === (a.mainAnim || 'quieto')) return 'main'; return (a.anims || []).find(x => x.name === name) || null; }

// ---- editar las imágenes importadas ----
function editAssetImage(a) {
  editImage(a.image, (d) => { a.image = d; const im = new Image(); im.onload = () => { if (!a._keepSize && (a.w <= 0 || a.h <= 0)) { a.w = im.naturalWidth; a.h = im.naturalHeight; } commit(); if (typeof renderSheet === 'function') renderSheet(); if (typeof refreshDrawers === 'function') refreshDrawers(); }; im.src = d; commit(); toast('Imagen guardada'); }, 'Editar imagen · ' + a.name);
}
function openFramesDialog(a, an) {
  const dlg = openDialog('Cuadros · ' + an.name); dlg.box.classList.add('animdlg');
  let sel = 0;
  const draw = () => {
    dlg.body.innerHTML = ''; if (!an.images || !an.images.length) an.images = [];
    if (sel >= an.images.length) sel = Math.max(0, an.images.length - 1);
    const strip = el('div', { class: 'frstrip' }, ...an.images.map((src, i) => el('div', { class: 'frcell' + (i === sel ? ' on' : ''), onclick: () => { sel = i; draw(); }, ondblclick: () => edit(i) },
      el('img', { src: Forja.resolveSrc(src) }), el('span', {}, String(i + 1)))));
    const edit = (i) => editImage(an.images[i], (d) => { an.images[i] = d; commit(); draw(); }, an.name + ' · cuadro ' + (i + 1));
    const mv = (d) => { const j = sel + d; if (j < 0 || j >= an.images.length) return; const t = an.images[sel]; an.images[sel] = an.images[j]; an.images[j] = t; sel = j; commit(); draw(); };
    const cv = el('canvas', { class: 'anprev', width: 120, height: 120 }); cv._an = an.id;
    dlg.body.append(el('div', { class: 'frtop' }, cv, el('div', { class: 'aninfo' },
      el('div', { class: 'anmeta' }, an.images.length + ' cuadros · toca uno y "Editar" (o doble clic)'),
      el('div', { class: 'anctl' }, el('label', {}, 'fps ', el('input', { type: 'number', min: 1, value: an.fps || 6, oninput: (e) => { an.fps = parseFloat(e.target.value) || 6; commitSoon(); } })),
        el('label', {}, el('input', { type: 'checkbox', checked: an.loop !== false, onchange: (e) => { an.loop = e.target.checked; commit(); } }), ' Repetir')))), strip,
      el('div', { class: 'anbtns', style: 'flex-direction:row;flex-wrap:wrap' },
        an.images.length ? el('button', { class: 'pfb ok', onclick: () => edit(sel) }, '🖌 Editar') : null,
        an.images.length ? el('button', { class: 'pfb', onclick: () => mv(-1) }, '←') : null, an.images.length ? el('button', { class: 'pfb', onclick: () => mv(1) }, '→') : null,
        an.images.length ? el('button', { class: 'pfb', onclick: () => { an.images.splice(sel + 1, 0, an.images[sel]); sel++; commit(); draw(); } }, 'Duplicar') : null,
        el('button', { class: 'pfb', onclick: () => pickImages((l) => { if (!l.length) return; an.images.splice(sel + 1, 0, ...l); commit(); draw(); }) }, '+ Imágenes'),
        el('button', { class: 'pfb', onclick: () => pickGif(({ frames }) => { an.images.splice(sel + 1, 0, ...frames); commit(); draw(); }) }, '+ GIF'),
        an.images.length > 1 ? el('button', { class: 'pfb red', onclick: () => { an.images.splice(sel, 1); commit(); draw(); } }, 'Borrar cuadro') : null));
  };
  draw(); animPreviewLoop(dlg, a.id);
}

// ---- Movimiento → Animación ----
const MOVER_ANIM_SLOTS = [['idleAnimId', 'Quieto'], ['runAnimId', 'Correr / caminar'], ['jumpAnimId', 'Saltar'], ['fallAnimId', 'Caer'],
  ['ladderIdleAnimId', 'Quieto en la escalera'], ['ladderMoveAnimId', 'Subiendo la escalera'], ['clambWallAnimId', 'Trepando la pared']];
const MOVER_DIR_SLOTS = [['idleDownAnimId', 'Quieto ↓ abajo'], ['idleUpAnimId', 'Quieto ↑ arriba'], ['idleLeftAnimId', 'Quieto ← izquierda'], ['idleRightAnimId', 'Quieto → derecha'],
  ['runDownAnimId', 'Caminar ↓ abajo'], ['runUpAnimId', 'Caminar ↑ arriba'], ['runLeftAnimId', 'Caminar ← izquierda'], ['runRightAnimId', 'Caminar → derecha']];
function moverAnimSummary(c) { const n = MOVER_ANIM_SLOTS.concat(MOVER_DIR_SLOTS).filter(s => c[s[0]]).length; return n ? ' (' + n + ' puestas)' : ''; }
function openMoverAnimDialog(id, c) {
  const a = A(id); if (!a) return;
  const dlg = openDialog('Animación'); dlg.box.classList.add('animdlg');
  const draw = () => {
    dlg.body.innerHTML = '';
    dlg.body.append(el('p', { class: 'ptip' }, 'Elige qué animación usa el objeto en cada momento de su movimiento. Las animaciones se crean en "Editar animaciones". Si dejas una vacía usa la de "Quieto".'));
    const cell = (k, label) => {
      const an = animByName(a, c[k]); const cv = el('canvas', { class: 'anprev', width: 64, height: 64 }); cv._an = an === 'main' ? 'main' : (an ? an.id : null);
      if (/Left/.test(k) && !c[k]) { const r = animByName(a, c[k.replace('Left', 'Right')]); if (r) { cv._an = r === 'main' ? 'main' : r.id; cv._flip = true; } }
      return el('div', { class: 'macell' + (c[k] ? ' on' : ''), onclick: (e) => pickAnimFor(e.currentTarget, a, (name) => { if (name == null) delete c[k]; else c[k] = name; commit(); draw(); if (typeof renderInspector === 'function') renderInspector(); }) },
        cv, el('b', {}, label), el('span', {}, c[k] ? c[k] : (/Left/.test(k) && c[k.replace('Left', 'Right')] ? '(derecha volteada)' : '(ninguna)')));
    };
    dlg.body.append(el('div', { class: 'magrid' }, ...MOVER_ANIM_SLOTS.map(([k, l]) => cell(k, l))));
    dlg.body.append(el('label', { class: 'marow' }, el('input', { type: 'checkbox', checked: !!c.dirAnims, onchange: (e) => { c.dirAnims = e.target.checked; commit(); draw(); } }),
      ' Animaciones por dirección (arriba / abajo / izquierda / derecha) — estilo RPG o Undertale'));
    if (c.dirAnims) dlg.body.append(el('div', { class: 'magrid' }, ...MOVER_DIR_SLOTS.map(([k, l]) => cell(k, l))),
      el('p', { class: 'note' }, 'Si no pones "izquierda", se usa la de "derecha" volteada. Las de arriba/abajo nunca se voltean.'));
    dlg.body.append(el('div', { class: 'anbtns', style: 'flex-direction:row' }, el('button', { class: 'addbtn blue', onclick: () => { closeDialog(dlg); openAnimEditor(id); } }, '🎞 Editar animaciones')));
  };
  draw(); animPreviewLoop(dlg, id);
}
function pickAnimFor(anchor, a, cb) {
  const dlg = openDialog('Seleccionar animación'); dlg.box.classList.add('animdlg');
  const list = [[a.mainAnim || 'quieto', 'main']].concat((a.anims || []).map(x => [x.name, x]));
  dlg.body.append(el('div', { class: 'magrid' },
    el('div', { class: 'macell', onclick: () => { closeDialog(dlg); cb(null); } }, el('div', { class: 'manone' }, '∅'), el('b', {}, '(ninguna)')),
    ...list.map(([name, an]) => { const cv = el('canvas', { class: 'anprev', width: 64, height: 64 }); cv._an = an === 'main' ? 'main' : an.id; return el('div', { class: 'macell', onclick: () => { closeDialog(dlg); cb(name); } }, cv, el('b', {}, name)); }),
    el('div', { class: 'macell', onclick: () => { closeDialog(dlg); newAnimDialog(a, (an) => { cb(an.name); if (animKind(a, an) === 'px') openPainter(a.id, an.id); }); } }, el('div', { class: 'manone' }, '+'), el('b', {}, 'Nueva animación'))));
  animPreviewLoop(dlg, a.id);
}

function animRow(a, an, redraw) {
  const main = an === 'main', kind = animKind(a, an), n = animCountOf(a, an);
  const cv = el('canvas', { class: 'anprev', width: 72, height: 72 }); cv._an = main ? 'main' : an.id;
  const name = main ? (a.mainAnim || 'quieto') : an.name;
  const rename = () => askText('Nombre de la animación', name, (nn) => {
    if (!nn || nn === name) return;
    (a.comps || []).forEach(c => { if (c.type !== 'Animator' && c.type !== 'Mover') return; Object.keys(c).forEach(k => { if ((k.startsWith('anim') || k.endsWith('AnimId')) && c[k] === name) c[k] = nn; }); });
    if (main) a.mainAnim = nn; else an.name = nn; commit(); redraw(); });
  const holder = main ? a : an;
  const info = el('div', { class: 'aninfo' },
    el('div', { class: 'anname', onclick: rename, title: 'Renombrar' }, name, main ? el('span', { class: 'antag' }, 'principal') : null),
    el('div', { class: 'anmeta' }, n + (n === 1 ? ' cuadro' : ' cuadros') + ' · ' + ({ px: 'dibujo', img: 'imágenes', sheet: 'hoja de sprites' })[kind]),
    el('div', { class: 'anctl' },
      el('label', {}, 'fps ', el('input', { type: 'number', min: 0, step: 1, value: holder.fps == null ? 6 : holder.fps, oninput: (e) => { holder.fps = parseFloat(e.target.value) || 0; commitSoon(); } })),
      main ? null : el('label', {}, el('input', { type: 'checkbox', checked: an.loop !== false, onchange: (e) => { an.loop = e.target.checked; commit(); } }), ' Repetir'),
      kind === 'sheet' && !main ? el('label', {}, 'cuadros ', el('input', { type: 'number', min: 1, max: a.sheet.length, value: an.from, onchange: (e) => { an.from = Math.max(1, Math.min(a.sheet.length, parseInt(e.target.value) || 1)); if (an.to < an.from) an.to = an.from; commit(); redraw(); } }), ' a ',
        el('input', { type: 'number', min: 1, max: a.sheet.length, value: an.to, onchange: (e) => { an.to = Math.max(an.from, Math.min(a.sheet.length, parseInt(e.target.value) || an.from)); commit(); redraw(); } })) : null));
  const btns = el('div', { class: 'anbtns' });
  if (kind === 'px') btns.append(el('button', { class: 'pfb ok', onclick: () => { document.querySelectorAll('.dlgback').forEach(d => d.remove()); openPainter(a.id, main ? null : an.id); } }, '✏️ Dibujar'));
  if (kind === 'img' && !main) btns.append(el('button', { class: 'pfb ok', onclick: () => pickImages((l) => { if (!l.length) return; an.images = an.images.concat(l); commit(); redraw(); }) }, '+ Imágenes'),
    el('button', { class: 'pfb', onclick: () => confirmDlg('¿Reemplazar todos los cuadros por imágenes nuevas?', () => pickImages((l) => { if (!l.length) return; an.images = l; commit(); redraw(); })) }, 'Reemplazar'));
  if (kind === 'img' && main) btns.append(el('button', { class: 'pfb ok', onclick: () => editAssetImage(a) }, '🖌 Editar imagen'), el('button', { class: 'pfb', onclick: () => pickImage((src) => { a.image = src; commit(); redraw(); }) }, 'Cambiar imagen'));
  if (kind === 'img' && !main) btns.prepend(el('button', { class: 'pfb ok', onclick: () => openFramesDialog(a, an) }, '🖌 Editar cuadros'));
  if (!main) btns.append(el('button', { class: 'pfb', onclick: () => { const c = clone(an); c.id = uid(); c.name = an.name + '2'; a.anims.push(c); commit(); redraw(); } }, 'Duplicar'),
    el('button', { class: 'pfb red', onclick: () => confirmDlg('¿Borrar la animación "' + an.name + '"?', () => { a.anims.splice(a.anims.indexOf(an), 1); commit(); redraw(); }) }, 'Borrar'));
  return el('div', { class: 'anrow' }, cv, info, btns);
}
