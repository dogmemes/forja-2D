// Forja 2D — editor de scripts
'use strict';

let SE = null; // { assetId, ref, list, sel:{list, idx}, root }
const SX = {
  self: () => ({ e: 'self' }), num: (v) => ({ e: 'num', v }), str: (v) => ({ e: 'str', v }), bool: (v) => ({ e: 'bool', v }), color: (v) => ({ e: 'color', v }),
  sys: () => ({ e: 'sys' })
};
function scriptListOf(a, ref) {
  if (ref.sub) { const base = scriptListOf(a, Object.assign({}, ref, { sub: null })), sb = base && base.find(x => x.t === 'sub' && x.id === ref.sub); if (!sb) return null; if (!Array.isArray(sb.body)) sb.body = []; return sb.body; }
  if (ref.kind === 'logic') { const lg = (a.logics || []).find(l => l.id === ref.id); return lg ? lg.body : null; }
  if (ref.comp === 'GameObject') { if (!Array.isArray(a[ref.prop])) a[ref.prop] = []; return a[ref.prop]; }
  const c = getComp(a, ref.comp); if (!c) return null; if (!Array.isArray(c[ref.prop])) c[ref.prop] = []; return c[ref.prop];
}
function scriptTitle(a, ref) {
  if (ref.sub) { const base = scriptListOf(a, Object.assign({}, ref, { sub: null })), sb = base && base.find(x => x.t === 'sub' && x.id === ref.sub); return scriptTitle(a, Object.assign({}, ref, { sub: null })) + ' · ' + (sb ? sb.name : ''); }
  if (ref.kind === 'logic') { const lg = a.logics.find(l => l.id === ref.id); return lg ? ((lg.name ? lg.name + ' · ' : '') + trigTitle(lg)) : ''; }
  if (ref.comp === 'GameObject') { const p = basicDefs(a).find(x => x[0] === ref.prop); return p ? p[1] : ref.prop; }
  const d = COMP_DEFS[ref.comp], p = d && d.props.find(x => x[0] === ref.prop); return (d ? d.title + ': ' : '') + (p ? p[1] : ref.prop);
}
function scriptParams(a, ref) {
  if (ref.kind === 'logic') { const lg = a.logics.find(l => l.id === ref.id); return lg ? (trigDef(lg.trig).params || []) : []; }
  if (ref.comp === 'GameObject') return ref.prop === 'broadcastEvents' ? ['Mensaje', 'Emisor'] : [];
  if (ref.comp === 'Hper') return ['Dañador'];
  if (['Gun', 'Sword', 'Bomb'].includes(ref.comp)) return ref.prop === 'bulletFireEvents' ? ['Bala'] : (ref.prop === 'whenBulletEmptyEvents' ? [] : ['Objetivo']);
  if (ref.comp === 'MonsterPortal') return ['Monstruo'];
  if (['Collider', 'Switch', 'Interactive', 'Portal'].includes(ref.comp)) return ['Colisionador'];
  if (ref.comp === 'Damager') return ['Objetivo'];
  if (ref.comp === 'Spring' || ref.comp === 'PickProp') return ['Colisionador'];
  return [];
}
function collectLocals(list, out) { (list || []).forEach(s => { if ((s.t === 'let' || s.t === 'forVar' || s.t === 'forList') && s.name) out.add(s.name); if (s.t === 'forList' && s.iname) out.add(s.iname); ['body'].forEach(k => s[k] && collectLocals(s[k], out)); (s.branches || []).forEach(b => collectLocals(Array.isArray(b) ? b : b.body, out)); }); return out; }

function openScript(assetId, ref) {
  const a = A(assetId); if (!a) return;
  const list = scriptListOf(a, ref); if (!list) return;
  closeScript(true);
  const root = el('div', { class: 'sed' });
  document.body.append(root);
  SE = { assetId, ref, list, sel: null, multi: new Set(), selMode: false, root, view: { x: 24, y: 24, k: innerWidth >= 900 ? 1 : 0.85 }, page: 'flow', sbbH: null };
  buildScriptUI();
  renderScript();
  animIn(root, 'up');
}
function closeScript(now) {
  if (!SE) return;
  const r = SE.root; SE = null;
  hideStmtMenu(); hideWant();
  commit();
  if (now) r.remove(); else animOut(r, 'up', () => r.remove());
  if (openDrawer === 'inspector') renderInspector();
}
// estructura fija de EditScriptBox: barra negra, lienzo azul, columna de botones, SelectBlockBox abajo
function buildScriptUI() {
  const root = SE.root; root.innerHTML = '';
  const a = A(SE.assetId);
  root.append(el('div', { class: 'sedtop' },
    jback(() => closeScript(), 'Volver'),
    el('div', { class: 'sedttl' }, el('b', {}, a.name), ' · ', scriptTitle(a, SE.ref)),
    el('div', { class: 'sedhist' },
      el('button', { class: 'jhist', title: 'Deshacer (Ctrl+Z)', onclick: () => { undo(); SE.multi.clear(); renderScript(); } }, jic('backward', '#00aaff')),
      el('button', { class: 'jhist redo', title: 'Rehacer (Ctrl+Y)', onclick: () => { redo(); SE.multi.clear(); renderScript(); } }, jic('backward', '#00aaff')))));
  const view = el('div', { class: 'sedview' });
  const world = el('div', { class: 'sedworld' });
  view.append(world);
  root.append(view);
  root.append(jcol(
    jbtn('set', 'Ajustes', (e) => showMenu(e.currentTarget, [
      ['Centrar vista', () => { SE.view = { x: 24, y: 24, k: SE.view.k }; applyView(); }, false, null, 'eye'],
      ['Acercar', () => zoomBy(1.15), false, null, 'plus'],
      ['Alejar', () => zoomBy(1 / 1.15), false, null, 'down'],
      ['Tamaño normal', () => { SE.view.k = 1; applyView(); }, false, null, 'box'],
      ['Colores de los bloques', () => blkThemeDialog(), false, null, 'p_palette'],
      ['Copiar para Unity (Forja Bloques)', () => copyForUnity(), false, null, 'copy']])),
    jbtn('pick', 'Seleccionar', (e) => { SE.selMode = !SE.selMode; e.currentTarget.classList.toggle('on', SE.selMode); toast(SE.selMode ? 'Modo selección: toca bloques o arrastra un recuadro para elegir varios' : 'Modo selección apagado'); }, 'selbtn'),
    jbtn('num', 'Datos', () => openVarsDialog()),
    (() => { const b = jbtn('code', 'Código', (e) => codeMenu(e.currentTarget)); const ic = b.querySelector('.jic'); if (ic) ic.replaceWith(el('span', { class: 'jcs' }, '</>')); b.title = 'Código: ver estos bloques en C#, o crear y abrir scripts en C#, Python, Java o C++'; return b; })(),
    jbtn('save', 'Guardar', () => { commit(); Store.save(P, makeThumb(P)); toast('Guardado'); }),
    jbtn('play', 'Probar', () => { commit(); play(P, typeof isUIScene === 'function' && isUIScene() ? startMapIdx() : sceneIdx); })));
  // papelera (TrashArea): aparece al arrastrar un bloque
  root.append(el('div', { class: 'trash' }, jic('trash', '#fff')));
  // SelectBlockBox
  const sbb = el('div', { class: 'sbb' });
  root.append(sbb);
  SE.ui = { view, world, sbb };
  // mover / hacer zoom en el lienzo
  const pts = new Map(); let pan = null;
  view.addEventListener('pointerdown', (e) => {
    if (e.target !== view && e.target !== world && !e.target.classList.contains('scrstack') && !e.target.classList.contains('loose')) return;
    hideStmtMenu(); hideWant(); view.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1 && (SE.selMode || e.shiftKey) && e.button !== 1) { const m = el('div', { class: 'marq' }); document.body.append(m); pan = { marq: m, sx: e.clientX, sy: e.clientY, add: e.shiftKey || e.ctrlKey }; marqMove(pan, e); return; }
    if (pts.size === 1) pan = { sx: e.clientX, sy: e.clientY, x: SE.view.x, y: SE.view.y, moved: false };
    else if (pts.size === 2) { const [p1, p2] = [...pts.values()]; pan = { pinch: true, d: Math.hypot(p1.x - p2.x, p1.y - p2.y), k: SE.view.k, mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2, x: SE.view.x, y: SE.view.y }; }
  });
  view.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !pan) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pan.marq) { marqMove(pan, e); return; }
    if (pan.pinch && pts.size >= 2) { const [p1, p2] = [...pts.values()]; const r = view.getBoundingClientRect(); const k = Math.max(0.35, Math.min(2.2, pan.k * Math.hypot(p1.x - p2.x, p1.y - p2.y) / pan.d)); const mx = pan.mx - r.left, my = pan.my - r.top; SE.view.x = mx - (mx - pan.x) * k / pan.k; SE.view.y = my - (my - pan.y) * k / pan.k; SE.view.k = k; }
    else if (!pan.pinch) { if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) > 4) pan.moved = true; SE.view.x = pan.x + e.clientX - pan.sx; SE.view.y = pan.y + e.clientY - pan.sy; }
    applyView();
  });
  const up = (e) => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    if (!pts.size) { if (pan && pan.marq) { marqEnd(pan, e); pan = null; return; } if (pan && !pan.pinch && !pan.moved && e.type === 'pointerup') emptyTap(e); pan = null; } };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey) { const r = view.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top); } else { SE.view.x -= e.deltaX; SE.view.y -= e.deltaY; applyView(); } }, { passive: false });
  renderSBB();
}
function applyView() { if (SE && SE.ui) SE.ui.world.style.transform = `translate(${SE.view.x}px,${SE.view.y}px) scale(${SE.view.k})`; }
function zoomBy(f, mx, my) { const v = SE.view, r = SE.ui.view.getBoundingClientRect(); if (mx == null) { mx = r.width / 2; my = r.height / 3; } const k = Math.max(0.35, Math.min(2.2, v.k * f)); v.x = mx - (mx - v.x) * k / v.k; v.y = my - (my - v.y) * k / v.k; v.k = k; applyView(); }
// tocar el lienzo vacío: quitar selección; si hay algo copiado, ofrecer "Pegar" (SelectEmptyFrame)
function emptyTap(e) {
  SE.sel = null; SE.multi.clear(); renderScript();
  if (!SCLIP) return;
  const w = seWorld(e.clientX, e.clientY);
  if (SCLIP.kind === 'expr') { showYellowMenu(e.clientX, e.clientY, [['paste', 'Pegar aquí (suelto)', () => { addLoose(null, clone(SCLIP.data), w.x, w.y); commit(); renderScript(); }]]); return; }
  showYellowMenu(e.clientX, e.clientY, [['paste', 'Pegar aquí (suelto)', () => { const add = SCLIP.data.map(x => clone(x)); addLoose(add, null, w.x, w.y); SE.multi = new Set(add); commit(); renderScript(); }],
    ['paste', 'Pegar al final', () => pasteStmts(SE.list, SE.list.length)]]);
}
function renderScript() {
  if (!SE) return;
  const a = A(SE.assetId); if (!a) { closeScript(true); return; }
  const list = scriptListOf(a, SE.ref); if (!list) { closeScript(true); return; }
  SE.list = list;
  const scope = { params: scriptParams(a, SE.ref), locals: [...collectLocals(list, new Set())], asset: a };
  SE.scope = scope;
  const world = SE.ui.world; world.innerHTML = '';
  const stack = el('div', { class: 'scrstack' });
  // cabecera verde (StmtData_LetFunc)
  const head = el('div', { class: 'sb funchead', style: blkStyle('green') });
  head.append(el('span', { class: 'w' }, scriptTitle(a, SE.ref)));
  if (SE.ref.kind === 'logic') {
    const lg = a.logics.find(l => l.id === SE.ref.id);
    if (lg.trig === 'every') head.append(el('span', { class: 'w' }, 'cada'), litNum(lg, 'sec'), el('span', { class: 'w' }, 'seg'));
    if (lg.trig === 'touch') head.append(el('span', { class: 'w' }, 'con'), el('select', { class: 'pillsel', onchange: (e) => { lg.filter = e.target.value; commit(); } },
      ...[['*', 'cualquiera']].concat(teamList().map(t => [t[0], t[1]])).map(([v, l]) => el('option', { value: v, selected: (lg.filter || '*') === v }, l))));
    if (lg.trig === 'broadcast') head.append(el('span', { class: 'w' }, 'mensaje'), litStr(lg, 'msg', '(cualquiera)'));
    if (lg.trig === 'func') head.append(el('span', { class: 'w' }, 'nombre'), litStr(lg, 'fname', 'funcion'));
    if (lg.trig === 'keydown' || lg.trig === 'keyhold' || lg.trig === 'keynothold' || lg.trig === 'keyup') head.append(el('span', { class: 'w' }, 'tecla'), keySel(lg, 'key', () => { renderScript(); if (openDrawer === 'inspector') renderInspector(); }));
    if (lg.trig === 'propChange') head.append(pathPill({ target: SX.self(), prop: lg.prop }, 'prop', scope, (p) => { lg.prop = p.prop; commit(); renderScript(); }, true));
  }
  if (scope.params.length) head.append(el('span', { class: 'w' }, '('), ...scope.params.map(p => el('span', { class: 'parchip' }, p)), el('span', { class: 'w' }, ')'));
  stack.append(head);
  stack.append(listEl(list, scope, 0));
  world.append(stack);
  // bloques y valores sueltos (fuera del script: no hacen nada, sirven para tener orden)
  looseList().forEach(it => {
    const box = el('div', { class: 'loose' + (it.expr ? ' lx' : ''), style: `left:${it.x}px;top:${it.y}px` });
    const grip = el('div', { class: 'lgrip', title: 'Suelto: no hace nada. Arrastra para moverlo; clic derecho para copiar o borrar' }, '⠿ suelto');
    attachLooseMove(grip, it, box); box.append(grip);
    if (it.list) box.append(listEl(it.list, scope, 1));
    else { const x = exprEl(it.expr, 'any', scope, (ne) => { it.expr = ne; commit(); renderScript(); }); x._loose = it; box.append(x); }
    world.append(box);
  });
  applyView();
  if (SE.page === 'ops') renderSBB();
}
// ===== colores de bloques: cada bloque puede tener su color, y cada tipo de bloque un color propio (se guarda en este equipo) =====
const BLK_KINDS = [['blue', 'Normales'], ['orange', 'Esperas y ciclos'], ['red', 'Salida (regresar)'], ['tool', 'Herramientas'], ['green', 'Scripts y eventos']];
const BLK_PRESETS = ['#66cdff', '#ffcc66', '#ff546c', '#749dff', '#65ef99', '#6fe8dd', '#ff7fd1', '#b388ff', '#ffe14d', '#ff8a3d', '#a3e635', '#cccccc', '#8d6e63', '#37474f'];
let BLK_THEME = {}; try { BLK_THEME = JSON.parse(localStorage.getItem('forja_blk_colors') || '{}') || {}; } catch (e) { BLK_THEME = {}; }
function saveBlkTheme() { try { localStorage.setItem('forja_blk_colors', JSON.stringify(BLK_THEME)); } catch (e) {} }
function hexRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbHex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mixHex(h, t, k) { const a = hexRgb(h), b = hexRgb(t); return rgbHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); }
function hexLum(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
// a partir de un solo color saca los tres tonos del bloque (claro, cuerpo y bordes de los huecos)
function blkFromHex(h) { return { light: mixHex(h, '#ffffff', 0.45), dark: h, slot: mixHex(h, '#000000', 0.35), ink: hexLum(h) < 0.5 ? '#fff' : '#000' }; }
function blkStyle(col) {
  let c;
  if (col && col[0] === '#') c = blkFromHex(col);
  else if (BLK_THEME[col]) c = blkFromHex(BLK_THEME[col]);
  else c = SC[col] || SC.blue;
  return `--l:${c.light};--d:${c.dark};--s:${c.slot}` + (c.ink === '#fff' ? ';color:#fff' : '');
}
// elegir color para uno o varios bloques
function blkColorDialog(stmts) {
  const dlg = openDialog(stmts.length > 1 ? 'Color de ' + stmts.length + ' bloques' : 'Color del bloque');
  const cur = stmts[0] && stmts[0].col;
  const apply = (c) => { stmts.forEach(x => { if (c) x.col = c; else delete x.col; }); closeDialog(dlg); commit(); renderScript(); };
  dlg.body.append(el('p', { class: 'note', style: 'margin:2px 2px 10px' }, 'El color es solo para que te ordenes: no cambia lo que hace el bloque.'),
    el('div', { class: 'blkpal' }, ...BLK_PRESETS.map(c => el('button', { class: 'blkdot' + (cur === c ? ' on' : ''), style: 'background:' + c, title: c, onclick: () => apply(c) }))),
    el('div', { class: 'blkrow' },
      el('label', { class: 'blkcustom' }, 'Otro color: ', el('input', { type: 'color', value: cur || '#66cdff', onchange: (e) => apply(e.target.value) })),
      el('button', { class: 'addbtn', onclick: () => apply(null) }, 'Quitar color')));
}
// colores por tipo de bloque (para todo el editor)
function blkThemeDialog() {
  const dlg = openDialog('Colores de los bloques');
  const draw = () => { dlg.body.innerHTML = '';
    dlg.body.append(el('p', { class: 'note', style: 'margin:2px 2px 10px' }, 'Cambia el color de cada tipo de bloque en todos tus scripts. Para pintar un solo bloque, mantenlo apretado (o clic derecho) y toca "Color".'),
      ...BLK_KINDS.map(([k, name]) => { const base = BLK_THEME[k] || SC[k].dark;
        return el('div', { class: 'blkkind' },
          el('div', { class: 'sb', style: blkStyle(k) + ';min-width:0;margin:0' }, el('div', { class: 'sbl' }, el('span', { class: 'w' }, name))),
          el('input', { type: 'color', value: base, oninput: (e) => { BLK_THEME[k] = e.target.value; saveBlkTheme(); renderScript(); }, onchange: () => draw() }),
          BLK_THEME[k] ? el('button', { class: 'csebtn', onclick: () => { delete BLK_THEME[k]; saveBlkTheme(); renderScript(); draw(); } }, '↺') : null); }),
      el('button', { class: 'addbtn', style: 'margin-top:10px', onclick: () => { BLK_THEME = {}; saveBlkTheme(); renderScript(); draw(); } }, 'Volver a los colores de Forja'));
  }; draw();
}
// colores: azul = normal, naranja = espera o ciclo que se repite solo, rojo = salida, morado = herramientas, verde = scripts
const STMT_COL = { lop: 'blue', forList: 'blue', while: 'orange', continue: 'blue', forEach: 'blue', log: 'tool', region: 'tool', callFunc: 'orange', onKey: 'green', sub: 'green', let: 'blue', set: 'blue', call: 'blue', tween: 'blue', if: 'blue', forever: 'orange', repeat: 'blue', forVar: 'blue', until: 'orange', break: 'blue', wait: 'orange', waitUntil: 'orange', random: 'blue', return: 'red' };
function stmtColor(s) { if (s.col) return s.col; if (s.t === 'tween') return s.wait ? 'orange' : 'blue'; return STMT_COL[s.t] || 'blue'; }
const SUB_MODES = [['paralelo', 'al mismo tiempo'], ['cada', 'cada'], ['mensaje', 'al recibir el mensaje'], ['tocar', 'al tocar a']];

function listEl(list, scope, depth) {
  const wrap = el('div', { class: 'slist2' }); wrap._list = list;
  const hideNamed = !depth && SE && SE.list === list && SE.ref && SE.ref.kind !== 'logic' && !SE.ref.sub;   // los scripts con nombre del evento se editan aparte
  list.forEach((s, i) => { if (hideNamed && s.t === 'sub' && s.named) return; wrap.append(stmtEl(s, list, i, scope, depth)); });
  const isSel = SE.sel && SE.sel.list === list && SE.sel.idx === list.length;
  const ins = el('div', { class: 'ins' + (isSel ? ' on' : '') + (list.length ? '' : ' empty'), onclick: (e) => { e.stopPropagation(); hideStmtMenu(); SE.sel = { list, idx: list.length }; renderScript(); } });
  if (isSel) ins.append(jic('cursor', '', 'cur'));
  if (!list.length && !depth) ins.append('Toca un bloque de abajo o arrástralo aquí');
  wrap.append(ins);
  return wrap;
}
function stmtEl(s, list, idx, scope, depth) {
  const col = stmtColor(s);
  const blk = el('div', { class: 'sb' + (SE.sel && SE.sel.list === list && SE.sel.idx === idx + 1 ? ' sel' : '') + (SE.multi && SE.multi.has(s) ? ' msel' : ''), style: blkStyle(col) });
  blk._list = list; blk._idx = idx;
  const line = el('div', { class: 'sbl' });
  const W = (t) => el('span', { class: 'w' }, t);
  attachBlockDrag(blk, list, idx);
  const body = (key, label) => { if (!Array.isArray(s[key])) s[key] = []; return el('div', { class: 'cbody' }, listEl(s[key], scope, depth + 1)); };
  switch (s.t) {
    case 'let': line.append(W('Crear una'), litName(s, 'name'), W('='), slot(s, 'expr', 'any', scope)); break;
    case 'set': {
      line.append(W('Establecer'));
      if (s.target && ((s.target.e === 'gvar' && !s.prop) || s.target.e === 'var')) line.append(varPill(s, scope));
      else line.append(pathPill(s, 'prop', scope, null));
      line.append(el('select', { class: 'pillsel op', onchange: (e) => { s.op = e.target.value; commit(); } }, ...['=', '+=', '-='].map(o => el('option', { value: o, selected: (s.op || '=') === o }, o))));
      { const isProp = s.prop && s.target && s.target.e !== 'var' && !(s.target.e === 'gvar' && !s.prop); const sl = slot(s, 'expr', isProp ? propType(s.prop) : 'any', scope); if (isProp) sl._propHint = s.prop; line.append(sl); }
      break;
    }
    case 'call': {
      line.append(W('Ejecutar'), pathPill(s, 'fn', scope, null));
      const fd = funcDef(s.fn); if (fd) { s.args = s.args || []; fd.params.forEach((p, i) => { if (!s.args[i]) s.args[i] = defaultExpr(p[0], p[2]); line.append(el('span', { class: 'w small' }, p[1]), slotArr(s.args, i, p[0], scope)); }); }
      break;
    }
    case 'tween': { const isVar = s.target && !s.prop && (s.target.e === 'gvar' || s.target.e === 'var');
      line.append(slot(s, 'secs', 'num', scope), W(isVar ? 'seg subir/bajar' : 'seg cambiar'), isVar ? varPill(s, scope) : pathPill(s, 'prop', scope, null), enumSel(s, 'rel', [['', 'a'], ['1', 'sumando']], ''), slot(s, 'expr', !isVar && propType(s.prop) === 'color' ? 'color' : 'num', scope), W('curva'), enumSel(s, 'ease', EASES, 'smooth'),
      el('button', { class: 'tog' + (s.wait ? ' on' : ''), onclick: (e) => { e.stopPropagation(); s.wait = !s.wait; commit(); renderScript(); } }, 'Esperar hasta el final')); break; }
    case 'if': {
      blk.append(line);
      s.branches.forEach((br, bi) => {
        if (bi > 0) { const l2 = el('div', { class: 'sbl mid' }); l2.append(br.cond !== undefined ? W('si no, si') : W('si no')); if (br.cond !== undefined) l2.append(slot(br, 'cond', 'bool', scope), W('después')); l2.append(el('button', { class: 'mini x2', onclick: (e) => { e.stopPropagation(); s.branches.splice(bi, 1); commit(); renderScript(); } }, '✕')); blk.append(l2); }
        if (!Array.isArray(br.body)) br.body = [];
        blk.append(el('div', { class: 'cbody' }, listEl(br.body, scope, depth + 1)));
      });
      line.append(W('Si'), slot(s.branches[0], 'cond', 'bool', scope), W('después'));
      blk.append(el('div', { class: 'sbl end' }, el('button', { class: 'mini', onclick: (e) => { e.stopPropagation(); const hasElse = s.branches[s.branches.length - 1].cond === undefined; if (hasElse) s.branches.splice(s.branches.length - 1, 0, { cond: SX.bool(true), body: [] }); else s.branches.push({ body: [] }); commit(); renderScript(); } }, s.branches[s.branches.length - 1].cond === undefined ? '+ si no, si' : '+ si no')));
      return blk;
    }
    case 'forever': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Por siempre')); return blk;
    case 'repeat': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Repetir'), slot(s, 'n', 'num', scope), W('veces')); return blk;
    case 'forVar': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Crear una'), litName(s, 'name'), W('entonces de'), slot(s, 'from', 'num', scope), W('bucle a'), slot(s, 'to', 'num', scope)); return blk;
    case 'onKey': blk.append(line, body('body'), el('div', { class: 'sbl end' }));
      line.append(el('select', { class: 'pillsel', onchange: (e) => { s.mode = e.target.value; commit(); renderScript(); } },
        ...[['press', 'Al presionar'], ['hold', 'Mientras se mantiene'], ['nothold', 'Mientras NO se mantiene'], ['release', 'Al soltar']].map(([v, l]) => el('option', { value: v, selected: (s.mode || 'press') === v }, l))),
        W('la tecla'), keySel(s, 'key', () => renderScript()), W(s.mode === 'hold' || s.mode === 'nothold' ? '(se repite)' : '')); return blk;
    case 'simKey': line.append(W('Simular tecla'), el('select', { class: 'pillsel', onchange: (e) => { s.mode = e.target.value; commit(); renderScript(); } },
        ...[['tap', 'tocar (una vez)'], ['down', 'mantener presionada'], ['up', 'soltar']].map(([v, l]) => el('option', { value: v, selected: (s.mode || 'tap') === v }, l))),
        keySel(s, 'key', () => renderScript()), W(s.mode === 'down' ? '(hasta que se simule soltar)' : '')); break;
    case 'until': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Repetir hasta que'), slot(s, 'cond', 'bool', scope)); return blk;
    case 'break': line.append(W('Separar (salir del ciclo)')); break;
    case 'continue': line.append(W('Saltar a la siguiente vuelta del ciclo')); break;
    case 'while': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Mientras'), slot(s, 'cond', 'bool', scope), W('repetir')); return blk;
    case 'forEach': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Para cada'), litName(s, 'name'), W('en'), enumSel(s, 'filter', FILTERS, 'todos'),
        s.filter === 'equipo' ? enumSel(s, 'value', teamList().map(t => [t[0], t[1]]), 'enemigo') : (s.filter === 'nombre' || s.filter === 'recurso') ? litStr(s, 'value', 'nombre') : null); return blk;
    case 'log': line.append(W('Mostrar en consola'), slot(s, 'expr', 'any', scope)); break;
    case 'lop': { const op = LIST_OPS.find(o => o[0] === (s.op || 'add')) || LIST_OPS[0]; line.append(W('Lista:'), enumSel(s, 'op', LIST_OPS.map(o => [o[0], o[1]]), 'add'));
      op[2].forEach(part => { if (part === 'v') line.append(slot(s, 'v', 'any', scope)); else if (part === 'i') line.append(slot(s, 'i', 'num', scope)); else if (part === 'l') line.append(slot(s, 'l', 'any', scope)); else line.append(W(part)); }); break; }
    case 'forList': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('Para cada'), litName(s, 'name'), W('de la lista'), slot(s, 'l', 'any', scope), W('(posición en'), litName(s, 'iname'), W(')')); return blk;
    case 'sub': { const m = s.mode || 'paralelo'; if (!Array.isArray(s.body)) s.body = [];
      const extra = m === 'mensaje' ? ['Mensaje', 'Emisor', 'Valor'] : m === 'tocar' ? ['Colisionador'] : [];
      const sc2 = Object.assign({}, scope, { params: scope.params.concat(extra.filter(x => !scope.params.includes(x))) });
      blk.append(line, el('div', { class: 'cbody' }, listEl(s.body, sc2, depth + 1)), el('div', { class: 'sbl end' }));
      line.append(W('📜 Script'), enumSel(s, 'mode', SUB_MODES, 'paralelo'));
      if (m === 'cada') line.append(slot(s, 'sec', 'num', scope), W('seg'));
      if (m === 'mensaje') line.append(litStr(s, 'msg', '(cualquiera)'));
      if (m === 'tocar') line.append(enumSel(s, 'filter', [['*', 'cualquiera']].concat(teamList().map(t => [t[0], t[1]])), '*'));
      if (extra.length) line.append(W('('), ...extra.map(p => el('span', { class: 'parchip' }, p)), W(')'));
      return blk; }
    case 'region': blk.append(line, body('body'), el('div', { class: 'sbl end' })); line.append(W('💬'), litStr(s, 'text', 'comentario')); return blk;
    case 'callFunc': { line.append(W('Llamar función'));
      const tgt = s.target || SX.self(); const tName = tgt.e === 'self' ? 'Yo' : tgt.e === 'player' ? 'Jugador' : tgt.e === 'param' ? tgt.name : tgt.e === 'var' ? tgt.name : '«' + (tgt.name || '?') + '»';
      const tp = el('span', { class: 'xp path' }, el('span', { class: 'pw tg' }, tName)); tp.onclick = (e) => { e.stopPropagation(); pickTarget(tp, scope, false, (t) => { s.target = t; commit(); renderScript(); }); };
      const names = funcNamesFor(tgt, scope); line.append(tp, el('span', { class: 'w' }, '·'), names.length ? enumSel(s, 'name', names.map(n => [n, n]), names[0]) : litStr(s, 'name', 'nombre'), W('con valor'), slot(s, 'arg', 'any', scope));
      if (s.arg2) line.append(W(','), slot(s, 'arg2', 'any', scope)); if (s.arg3) line.append(W(','), slot(s, 'arg3', 'any', scope));
      if (!s.arg3) line.append(el('button', { class: 'mini', title: 'Otro valor (Valor 2, Valor 3)', onclick: (e) => { e.stopPropagation(); if (!s.arg2) s.arg2 = SX.num(0); else s.arg3 = SX.num(0); commit(); renderScript(); } }, '+'));
      if (s.arg2) line.append(el('button', { class: 'mini x2', onclick: (e) => { e.stopPropagation(); if (s.arg3) delete s.arg3; else delete s.arg2; commit(); renderScript(); } }, '−'));
      if (!s.name && names[0]) s.name = names[0]; break; }
    case 'wait': line.append(W('Espera'), slot(s, 'secs', 'num', scope), W('seg')); break;
    case 'waitUntil': line.append(W('Esperar hasta que'), slot(s, 'cond', 'bool', scope)); break;
    case 'return': line.append(W('Salida (terminar script)')); if (s.expr) line.append(W('devolviendo'), slot(s, 'expr', 'any', scope), el('button', { class: 'mini x2', onclick: (e) => { e.stopPropagation(); delete s.expr; commit(); renderScript(); } }, '✕')); else line.append(el('button', { class: 'mini', onclick: (e) => { e.stopPropagation(); s.expr = SX.num(0); commit(); renderScript(); } }, '+ valor')); break;
    case 'random': {
      blk.append(line); line.append(W('Evento aleatorio'));
      s.branches.forEach((br, bi) => { if (bi > 0) blk.append(el('div', { class: 'sbl mid' }, W('o'))); blk.append(el('div', { class: 'cbody' }, listEl(br, scope, depth + 1))); });
      blk.append(el('div', { class: 'sbl end' }, el('button', { class: 'mini', onclick: (e) => { e.stopPropagation(); s.branches.push([]); commit(); renderScript(); } }, '+ opción')));
      return blk;
    }
  }
  blk.append(line);
  return blk;
}
function stmtMenu(anchor, list, idx) {
  const r = anchor.getBoundingClientRect(), s = list[idx], items = opsTargets(list, idx), n = items.length, nn = n > 1 ? ' (' + n + ')' : '';
  const acts = [
    ['copy', 'Copiar' + nn, () => copyStmts(items)],
    ['x', 'Cortar' + nn, () => { copyStmts(items); dropStmts(items); }],
    ['fuzhi', 'Duplicar' + nn, () => dupStmts(items)]];
  if (SCLIP && SCLIP.kind === 'stmts') acts.push(['paste', 'Pegar debajo', () => pasteStmts(list, idx + 1)]);
  acts.push(['pick', SE.multi.has(s) ? 'Quitar de la selección' : 'Seleccionar', () => toggleMulti(s)]);
  acts.push(['p_palette', 'Color' + nn, () => blkColorDialog(items.map(x => x.s))]);
  acts.push(['grip', 'Sacar (suelto)', () => { const w = seWorld(r.right + 30, r.top); removeStmts(items); addLoose(items.map(x => x.s), null, w.x, w.y); SE.multi.clear(); pruneLoose(); commit(); renderScript(); }]);
  acts.push(['closes', 'Borrar' + nn, () => dropStmts(items), 'del']);
  showYellowMenu(r.left + 10, r.top, acts);
}
// botón Código: bloques en C# + scripts de código del objeto (C#, Python, Java, C++)
function codeMenu(anchor) {
  const a = A(SE.assetId); if (!a) return;
  const items = [['Ver estos bloques en C# (y volver a bloques)', () => { if (typeof openSimpleCs === 'function') openSimpleCs(); }, false, '#7b3fe4']];
  if (a.cat !== 'tile' && typeof addCsScript === 'function') {
    items.push({ cat: 'Scripts de código de ' + a.name });
    (a.cs || []).forEach(sc => {
      let src = { asset: a, sc }; if (sc.use) src = csAllScripts().find(o => o.sc.name === sc.name && !o.sc.use) || null;
      if (src) items.push(['Abrir ' + csFile(src.sc) + (src.asset !== a ? ' (de ' + src.asset.name + ')' : ''), () => openCsScript(src.asset.id, src.sc.id), false, csLang(src.sc).color]);
    });
    items.push(['Nuevo script: C#, Python, Java o C++', () => addCsScript(a), false, null, 'plus']);
  }
  showMenu(anchor, items);
}
// EditScriptMenu (amarillo #fbf236) con botones azules 80x80
function showYellowMenu(x, y, items) {
  hideStmtMenu();
  const m = el('div', { class: 'esmenu' });
  items.forEach(([ic, label, fn, cls]) => m.append(el('button', { class: 'esb' + (cls ? ' ' + cls : ''), onclick: (e) => { e.stopPropagation(); hideStmtMenu(); fn(); } }, jic(ic, '#000'), el('span', {}, label))));
  document.body.append(m);
  const mr = m.getBoundingClientRect();
  m.style.left = Math.max(6, Math.min(innerWidth - mr.width - 6, x)) + 'px';
  m.style.top = Math.max(6, y - mr.height - 8) + 'px';
  animIn(m, 'pop');
}
function hideStmtMenu() { document.querySelectorAll('.esmenu').forEach(m => m.remove()); }

// ===================== arrastrar bloques (ScriptingDragBoard) =====================
let DRAG = null;
function attachBlockDrag(blk, list, idx) {
  let st = null, lp = 0;
  blk.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.target.closest('input,select,.xp,button,.pillsel')) return;
    if (e.target.closest('.sb') !== blk) return;
    e.stopPropagation(); hideWant();
    st = { clientX: e.clientX, clientY: e.clientY, id: e.pointerId };
    lp = setTimeout(() => { if (st && !DRAG) { st = null; if (SE.selMode) { toggleMulti(list[idx]); return; } stmtMenu(blk, list, idx); } }, 600);
  });
  blk.addEventListener('pointermove', (e) => {
    if (!st || DRAG || e.pointerId !== st.id) return;
    if (Math.hypot(e.clientX - st.clientX, e.clientY - st.clientY) > 8) { clearTimeout(lp); const s0 = st; st = null; const s = list[idx];
      const group = SE.multi.has(s) && SE.multi.size > 1 ? selectedStmts() : null; startDrag(e, blk, { kind: 'stmt', list, idx, data: s, group }, s0); }
  });
  blk.addEventListener('pointerup', (e) => {
    clearTimeout(lp); if (!st) return; st = null;
    if (e.target.closest('.sb') !== blk) return;
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.shiftKey || SE.selMode) { toggleMulti(list[idx]); return; }
    SE.sel = { list, idx: idx + 1 }; renderScript();
    const nb = findBlockEl(list, idx); stmtMenu(nb || blk, list, idx);
  });
  blk.addEventListener('pointercancel', () => { clearTimeout(lp); st = null; });
  blk.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); stmtMenu(blk, list, idx); });
}
function findBlockEl(list, idx) { let f = null; SE.ui.world.querySelectorAll('.sb').forEach(b => { if (b._list === list && b._idx === idx) f = b; }); return f; }
// src = { kind:'stmt'|'new'|'expr', list, idx, data }
function startDrag(e, srcEl, src, s0) {
  hideStmtMenu();
  const r = srcEl.getBoundingClientRect();
  const k = src.kind === 'expr' ? 1 : SE.view.k;
  const ghost = srcEl.cloneNode(true); ghost.classList.add('ghost'); ghost.classList.remove('sel', 'preview');
  ghost.style.transform = `scale(${k / (src.kind === 'stmt' ? SE.view.k : 1)})`;
  if (src.kind === 'stmt') ghost.style.width = (r.width / SE.view.k) + 'px', ghost.style.transform = `scale(${SE.view.k})`;
  if (src.group) ghost.append(el('div', { class: 'gcount' }, '×' + src.group.length));
  SE.root.append(ghost);
  if (src.kind === 'stmt') { srcEl.classList.add('dragging'); if (src.group) src.group.forEach(g => { const b = findStmtEl(g.s); if (b) b.classList.add('dragging'); }); }
  if (src.srcXp) src.srcXp.classList.add('dragging');
  DRAG = { src, ghost, srcEl, ox: (s0 || e).clientX - r.left, oy: (s0 || e).clientY - r.top, target: null };
  SE.root.classList.add('isdrag', src.kind === 'stmt' ? 'dragworld' : 'dragnew');
  moveDrag(e);
  const mv = (ev) => moveDrag(ev);
  const up = (ev) => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); endDrag(ev); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
function dropPoints() {
  // puntos donde puede caer un bloque: antes de cada bloque y al final de cada lista
  const pts = [];
  SE.ui.world.querySelectorAll('.slist2').forEach(w => {
    if (DRAG.srcEl && DRAG.src.kind === 'stmt' && DRAG.srcEl.contains(w)) return;
    if (DRAG.src.group && DRAG.src.group.some(g => { const b = findStmtEl(g.s); return b && b.contains(w); })) return;
    for (const c of w.children) {
      const r = c.getBoundingClientRect();
      if (c.classList.contains('sb')) pts.push({ list: w._list, idx: c._idx, x: r.left, y: r.top });
      else if (c.classList.contains('ins')) pts.push({ list: w._list, idx: w._list.length, x: r.left, y: r.top });
    }
  });
  return pts;
}
function moveDrag(e) {
  const D = DRAG; if (!D) return;
  const gx = e.clientX - D.ox, gy = e.clientY - D.oy; D.gx = gx; D.gy = gy; D.ex = e.clientX; D.ey = e.clientY;
  D.ghost.style.left = gx + 'px'; D.ghost.style.top = gy + 'px'; D.ghost.classList.remove('free');
  const vr = SE.ui.view.getBoundingClientRect(); const inView = e.clientX >= vr.left && e.clientX <= vr.right && e.clientY >= vr.top && e.clientY <= vr.bottom;
  SE.root.querySelectorAll('.dropline').forEach(x => x.remove());
  SE.root.querySelectorAll('.xp.drop').forEach(x => x.classList.remove('drop'));
  const sbbTop = SE.ui.sbb.getBoundingClientRect().top;
  const tr = SE.root.querySelector('.trash').getBoundingClientRect();
  D.trash = D.src.kind === 'stmt' && e.clientX >= tr.left - 10 && e.clientY >= tr.top - 10 && e.clientX <= tr.right + 10 && e.clientY <= tr.bottom + 10;
  SE.root.querySelector('.trash').classList.toggle('hot', !!D.trash);
  D.target = null;
  if (D.trash || e.clientY > sbbTop) return;
  if (D.src.kind === 'expr') {
    D.ghost.style.visibility = 'hidden'; const under = document.elementFromPoint(e.clientX, e.clientY); D.ghost.style.visibility = '';
    const xp = under && under.closest && under.closest('.sedworld .xp');
    if (xp && xp._set && !(D.src.srcXp && D.src.srcXp.contains(xp)) && itemOk(xp._want, D.src.data)) { xp.classList.add('drop'); D.target = { xp }; return; }
    if (inView && !(xp && xp._set)) { D.target = { free: true }; D.ghost.classList.add('free'); }
    return;
  }
  let best = null, bd = 1e9;
  for (const p of dropPoints()) { const d = Math.hypot(p.x - gx, (p.y - gy) * 1.4); if (d < bd) { bd = d; best = p; } }
  if (!best || bd >= 70) { if (inView) { D.target = { free: true }; D.ghost.classList.add('free'); } return; }
  if (best) {
    D.target = best;
    const line = el('div', { class: 'dropline' }); line.style.left = best.x + 'px'; line.style.top = (best.y - 3) + 'px';
    line.append(jic('cursor', '', 'cur')); SE.root.append(line);
  }
}
function endDrag(e) {
  const D = DRAG; DRAG = null; if (!D) return;
  D.ghost.remove(); SE.root.querySelectorAll('.dropline').forEach(x => x.remove());
  SE.root.querySelectorAll('.xp.drop').forEach(x => x.classList.remove('drop'));
  SE.root.classList.remove('isdrag', 'dragworld', 'dragnew'); SE.root.querySelector('.trash').classList.remove('hot');
  if (D.srcEl) D.srcEl.classList.remove('dragging');
  SE.root.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging'));
  const wpos = () => seWorld(D.gx, D.gy);
  if (D.src.kind === 'stmt') {
    const items = D.src.group || [{ s: D.src.data, list: D.src.list }];
    if (D.trash) { removeStmts(items); SE.multi.clear(); pruneLoose(); commit(); renderScript(); toast(items.length > 1 ? items.length + ' bloques borrados' : 'Bloque borrado'); return; }
    const t = D.target; if (!t) { renderScript(); return; }
    if (t.free) { const w = wpos(); removeStmts(items); addLoose(items.map(x => x.s), null, w.x, w.y); pruneLoose(); commit(); renderScript(); return; }
    let k = t.idx; while (k < t.list.length && items.some(x => x.s === t.list[k])) k++;
    const anchor = t.list[k]; removeStmts(items);
    let at = anchor ? t.list.indexOf(anchor) : t.list.length; if (at < 0) at = t.list.length;
    t.list.splice(at, 0, ...items.map(x => x.s)); SE.sel = { list: t.list, idx: at + items.length }; pruneLoose(); commit(); renderScript(); return;
  }
  if (D.src.kind === 'new') { const t = D.target; if (!t) return; const st = freshLet(clone(D.src.data)); if (t.free) { const w = wpos(); addLoose([st], null, w.x, w.y); commit(); renderScript(); return; } t.list.splice(t.idx, 0, st); SE.sel = { list: t.list, idx: t.idx + 1 }; commit(); renderScript(); return; }
  if (D.src.kind === 'expr') { const t = D.target; if (!t) { renderScript(); return; }
    const take = () => { if (D.src.take && !D.src.copy) D.src.take(); };
    if (t.free) { const w = wpos(); const lo = D.src.srcXp && D.src.srcXp._loose;
      if (lo && !D.src.copy) { lo.x = Math.round(w.x); lo.y = Math.round(w.y); } else { addLoose(null, clone(D.src.data), w.x, w.y); take(); } pruneLoose(); commit(); renderScript(); return; }
    let ne = clone(D.src.data); const put = (x) => { t.xp._set(coerceExpr(x, t.xp._want, t.xp._propHint)); take(); pruneLoose(); commit(); renderScript(); }; if (ne.e === 'obj' && !D.src.take) { askText('Nombre del objeto', '', (n) => { ne.name = n; put(ne); }); return; } put(ne); }
}
function exprCat(ex) {
  if (ex.e === 'tfn') { const d = TEXT_FNS.find(x => x[0] === ex.fn); return d ? d[7] || 'str' : 'str'; }
  if (ex.e === 'lfn') return ['len', 'index', 'sum', 'min', 'max', 'avg', 'count'].includes(ex.fn) ? 'num' : ex.fn === 'has' ? 'bool' : 'any';
  if (['num', 'arith', 'rand', 'math', 'math2', 'clamp', 'mod', 'len', 'toNum'].includes(ex.e)) return ex.e === 'arith' && ex.a && ex.a.e === 'str' ? 'str' : 'num';
  if (['bool', 'cmp', 'and', 'or', 'not', 'exists', 'isTeam', 'isAsset', 'keyDown', 'chance'].includes(ex.e)) return 'bool';
  if (ex.e === 'str' || ex.e === 'toStr' || ex.e === 'typeOf') return 'str';
  if (ex.e === 'color') return 'color';
  if (['self', 'player', 'obj', 'none', 'param'].includes(ex.e)) return 'obj';
  return 'any';
}

// ---------- piezas editables ----------
function litNum(o, k) { return el('input', { class: 'lit num', type: 'number', step: 'any', value: o[k], onclick: (e) => e.stopPropagation(), oninput: (e) => { o[k] = parseFloat(e.target.value) || 0; commitSoon(); } }); }
function litStr(o, k, ph) { return el('input', { class: 'lit', type: 'text', placeholder: ph || '', value: o[k] || '', onclick: (e) => e.stopPropagation(), oninput: (e) => { o[k] = e.target.value; commitSoon(); } }); }
function litName(o, k) { if (!o[k]) o[k] = 'var1'; return el('input', { class: 'lit name', type: 'text', value: o[k], onclick: (e) => e.stopPropagation(), oninput: (e) => { o[k] = e.target.value.replace(/[^\wáéíóúñÁÉÍÓÚÑ]/g, '') || 'var1'; commitSoon(); }, onchange: () => renderScript() }); }
const EASES = [['smooth', 'Suave'], ['linear', 'Lineal (constante)'], ['fade', 'Fundido'], ['sineIn', 'Seno: entrada'], ['sineOut', 'Seno: salida'], ['sineInOut', 'Seno: entrada y salida'],
  ['quadIn', 'Cuadrática: entrada'], ['quadOut', 'Cuadrática: salida'], ['quadInOut', 'Cuadrática: entrada y salida'], ['cubicIn', 'Cúbica: entrada'], ['cubicOut', 'Cúbica: salida'], ['cubicInOut', 'Cúbica: entrada y salida'],
  ['quartIn', 'Cuártica: entrada'], ['quartOut', 'Cuártica: salida'], ['quartInOut', 'Cuártica: entrada y salida'], ['quintIn', 'Quíntica: entrada'], ['quintOut', 'Quíntica: salida'], ['quintInOut', 'Quíntica: entrada y salida'],
  ['expoIn', 'Exponencial: entrada'], ['expoOut', 'Exponencial: salida'], ['expoInOut', 'Exponencial: entrada y salida'], ['circIn', 'Circular: entrada'], ['circOut', 'Circular: salida'], ['circInOut', 'Circular: entrada y salida'],
  ['backIn', 'Retroceso: entrada'], ['backOut', 'Retroceso: salida'], ['backInOut', 'Retroceso: entrada y salida'], ['elasticIn', 'Elástica: entrada'], ['elasticOut', 'Elástica: salida'], ['elasticInOut', 'Elástica: entrada y salida'],
  ['bounceIn', 'Rebote: entrada'], ['bounceOut', 'Rebote: salida'], ['bounceInOut', 'Rebote: entrada y salida']];
const FX_KINDS = [['bounce', 'Rebotar (gelatina)'], ['squash', 'Aplastar'], ['rubber', 'Liga elástica'], ['punch', 'Golpe (crecer rápido)'], ['pulse', 'Latido'], ['heartbeat', 'Latido doble (corazón)'], ['breathe', 'Respirar (quieto)'],
  ['shake', 'Temblar'], ['wiggle', 'Sacudir (girar rápido)'], ['blink', 'Parpadear'], ['spin', 'Dar vueltas'], ['coin', 'Girar como moneda'], ['hop', 'Saltito'], ['float', 'Flotar (sube y baja)'],
  ['swing', 'Balancearse'], ['tada', '¡Tadá! (celebrar)'], ['orbit', 'Dar círculos'], ['recoil', 'Retroceso (empujón)'], ['popIn', 'Aparecer inflándose'], ['popOut', 'Desaparecer encogiéndose'],
  ['fadeIn', 'Aparecer (fundido)'], ['fadeOut', 'Desaparecer (fundido)'], ['dropIn', 'Caer y rebotar']];
const PLAY_MODES = [['loop', 'en bucle (repetir siempre)'], ['cont', 'en bucle sin reiniciar (sigue donde iba, nunca vuelve al cuadro 1)'], ['once', 'una vez y quedarse en el último cuadro'], ['back', 'una vez y volver a la automática']];
function allAnimNames() { const s = new Set(); P.assets.forEach(a => { if (a.cat === 'tile') return; if (a.anims && a.anims.length) s.add(a.mainAnim || 'quieto'); (a.anims || []).forEach(x => s.add(x.name)); }); if (!s.size) ['quieto', 'caminar'].forEach(n => s.add(n)); return [...s]; }
const SYS_GROUPS = [['Juego', ['time', 'scene', 'objCount']], ['Multijugador', ['netOn', 'netHost', 'netId', 'netPlayers', 'netPort']], ['Ratón y dedo', ['mouseX', 'mouseY', 'mouseDown']], ['Cámara', ['camZoom', 'camX', 'camY', 'camYaw', 'camPitch']],
  ['Pantalla y técnico', ['screenW', 'screenH', 'fps', 'resW', 'resH', 'timeScale', 'paused', 'fullscreen']], ['Fecha y hora', ['year', 'month', 'day', 'weekday', 'hour', 'minute', 'second', 'clock']]];
// operaciones de listas: [clave, texto, partes del bloque]  (v = valor, i = posición, l = la lista)
const LIST_OPS = [['add', 'añadir', ['v', 'al final de', 'l']], ['addFirst', 'añadir al inicio', ['v', 'de', 'l']], ['insert', 'insertar', ['v', 'en la posición', 'i', 'de', 'l']],
  ['set', 'cambiar el elemento #', ['i', 'de', 'l', 'a', 'v']], ['removeAt', 'quitar el elemento #', ['i', 'de', 'l']], ['remove', 'quitar el valor', ['v', 'de', 'l']], ['removeAll', 'quitar todos los', ['v', 'de', 'l']],
  ['clear', 'vaciar', ['l']], ['shuffle', 'revolver', ['l']], ['sort', 'ordenar', ['l']], ['reverse', 'voltear', ['l']]];
// valores de listas: [clave, texto, texto antes del 2º hueco]
const LIST_FNS = [['len', 'cantidad de elementos de'], ['has', '¿contiene?', 'el valor'], ['index', 'posición del valor', '→'], ['count', 'cuántas veces está', '→'], ['rand', 'elemento al azar de'], ['first', 'primero de'], ['last', 'último de'],
  ['sum', 'suma de'], ['avg', 'promedio de'], ['min', 'menor de'], ['max', 'mayor de'], ['join', 'unir como texto', 'separando con'], ['sorted', 'copia ordenada de'], ['reversed', 'copia al revés de'], ['copy', 'copia de'], ['alive', 'solo objetos que existen de']];
// valores de texto: [clave, texto, antes del 2º, antes del 3º, tipo 1º, tipo 2º, tipo 3º, tipo del resultado]
const TEXT_FNS = [['upper', 'en mayúsculas'], ['lower', 'en minúsculas'], ['trim', 'sin espacios a los lados'], ['len', 'cantidad de letras de', null, null, null, null, null, 'num'],
  ['letter', 'letra de', 'número', null, 'str', 'num'], ['sub', 'parte de', 'desde la letra', 'hasta la', 'str', 'num', 'num'], ['has', '¿contiene?', 'el texto', null, 'str', 'str', null, 'bool'],
  ['starts', '¿empieza con?', 'el texto', null, 'str', 'str', null, 'bool'], ['ends', '¿termina con?', 'el texto', null, 'str', 'str', null, 'bool'], ['index', 'posición de', 'el texto', null, 'str', 'str', null, 'num'],
  ['replace', 'reemplazar en', 'el texto', 'por', 'str', 'str', 'str'], ['split', 'separar en lista', 'cortando en', null, 'str', 'str', null, 'any'], ['repeat', 'repetir', 'veces', null, 'str', 'num'],
  ['decimals', 'número con decimales', 'cantidad', null, 'num', 'num'], ['pad', 'rellenar a la izquierda', 'hasta', 'con', 'str', 'num', 'str'], ['isNum', '¿es un número?', null, null, 'str', null, null, 'bool']];
const FILTERS = [['todos', 'todos los objetos'], ['equipo', 'del equipo'], ['nombre', 'con el nombre'], ['recurso', 'del recurso']];
function enumSel(obj, k, opts, def) { return el('select', { class: 'pillsel', onclick: (e) => e.stopPropagation(), onchange: (e) => { obj[k] = e.target.value; commit(); renderScript(); } }, ...opts.map(([v, l]) => el('option', { value: v, selected: (obj[k] || def) === v }, l))); }
function defaultExpr(type, v) {
  switch (type) { case 'num': return SX.num(v == null ? 1 : v); case 'str': return SX.str(v == null ? '' : v); case 'bool': return SX.bool(v == null ? true : v); case 'color': return SX.color(v || '#ff4444');
    case 'obj': return SX.self(); case 'sound': return SX.str(v || 'coin1'); case 'asset': { const w = P.assets.find(x => x.cat === 'weapon') || P.assets.find(x => x.cat !== 'tile'); return SX.str(w ? w.name : ''); }
    case 'scene': { const m = P.scenes.find(s => s.kind !== 'ui'); return SX.str(m ? m.name : P.scenes[0].name); }
    case 'ui': { const u = P.scenes.find(s => s.kind === 'ui'); return SX.str(u ? u.name : ''); }
    case 'shadername': { const m = (P.shaders || [])[0]; return SX.str(v || (m ? m.name : '')); }
    case 'music': { const m = (P.musics || [])[0]; return SX.str(v || (m ? m.name : '')); } case 'musicact': return SX.str(v || 'sonar');
    case 'ease': return SX.str(v || 'smooth'); case 'fxkind': return SX.str(v || 'bounce'); case 'animname': return SX.str(v || 'caminar'); case 'playmode': return SX.str(v || 'loop'); case 'team': return SX.str(v || 'enemigo'); case 'comp': return SX.str(v || 'Hper'); case 'particlepreset': return SX.str(v || 'explosion'); case 'scriptname': return SX.str(v || 'Script 1'); case 'bonename': return SX.str(v || (allBoneNames()[0] || '')); case 'lightkey': return SX.str(v || 'rtx'); }
  return SX.num(1);
}
function slot(holder, key, want, scope) { if (!holder[key]) holder[key] = defaultExpr(want); return exprEl(holder[key], want, scope, (ne) => { holder[key] = ne; commit(); renderScript(); }); }
function slotArr(arr, i, want, scope) { return exprEl(arr[i], want, scope, (ne) => { arr[i] = ne; commit(); renderScript(); }, want); }

// expresión dentro de un hueco (ExprCell)
function exprEl(e, want, scope, replace, hint) {
  const pick = (ev) => { ev.stopPropagation(); if (p._dragged) { p._dragged = false; return; } hideStmtMenu(); openWant(p, { want, scope, cur: e, set: replace, hint }); };
  const p = el('span', { class: 'xp', onclick: pick }); p._set = replace; p._want = want;
  { const k = exprType(e); p.dataset.k = k; if (e.e === 'var' || e.e === 'gvar') p.classList.add('vpill'); if (e.e === 'param') p.classList.add('ppill'); if (e.e === 'bool') p.classList.add(e.v ? 'bt' : 'bf'); }
  attachExprDrag(p, e, replace, want, hint);
  const arrow = el('span', { class: 'arr', onclick: pick }, '▾');
  const sub = (k, w) => { if (!e[k]) e[k] = defaultExpr(w); return exprEl(e[k], w, scope, (ne) => { e[k] = ne; commit(); renderScript(); }); };
  const T = (t) => el('span', { class: 'pw' }, t);
  const stop = (ev) => ev.stopPropagation();
  switch (e.e) {
    case 'num': p.classList.add('lit'); p.append(el('input', { type: 'number', step: 'any', value: e.v, onclick: stop, oninput: (ev) => { e.v = parseFloat(ev.target.value) || 0; commitSoon(); } }), arrow); break;
    case 'str':
      if (hint === 'sound') { p.append(T('♪ ' + soundLabel(e.v)), arrow); p.onclick = (ev) => { ev.stopPropagation(); openSoundPicker(e.v, (k) => { e.v = k; commit(); renderScript(); }); }; break; }
      if (hint === 'asset') { p.append(T('▣ ' + (e.v || 'recurso')), arrow); p.onclick = (ev) => { ev.stopPropagation(); pickAssetMenu(p, (n) => { e.v = n; commit(); renderScript(); }); }; break; }
      if (hint === 'ease') { p.append(enumSel(e, 'v', EASES, 'smooth'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'animname') { const names = allAnimNames(); if (e.v && !names.includes(e.v)) names.unshift(e.v); p.append(enumSel(e, 'v', names.map(n => [n, '🎞 ' + n]), names[0]), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'playmode') { p.append(enumSel(e, 'v', PLAY_MODES, 'loop'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'bonename') { const names = allBoneNames(); if (e.v && !names.includes(e.v)) names.unshift(e.v); if (!names.length) names.push(''); p.append(enumSel(e, 'v', names.map(n => [n, '🦴 ' + (n || '(sin huesos)')]), names[0]), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'lightkey') { p.append(enumSel(e, 'v', LIGHT_KEYS, 'rtx'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'shadername') { const ms = (P.shaders || []).map(m => [m.name, '✨ ' + m.name]); if (e.v && !ms.some(m => m[0] === e.v)) ms.unshift([e.v, '✨ ' + e.v]); if (!ms.length) ms.push(['', '(crea un shader en Ajustes del mapa)']); p.append(enumSel(e, 'v', ms, ms[0][0]), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'music') { const ms = (P.musics || []).map(m => [m.name, '🎵 ' + m.name]); if (e.v && !ms.some(m => m[0] === e.v)) ms.unshift([e.v, '🎵 ' + e.v]); if (!ms.length) ms.push(['', '(crea una música en Ajustes del mapa)']); p.append(enumSel(e, 'v', ms, ms[0][0]), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'musicact') { p.append(enumSel(e, 'v', [['sonar', '▶ sonar desde el inicio'], ['continuar', '⏯ continuar'], ['pausar', '⏸ pausar'], ['apagar', '⏹ apagar']], 'sonar'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'fxkind') { p.append(enumSel(e, 'v', FX_KINDS, 'bounce'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'particlepreset') { const opts = Object.entries(Forja.Particles.presets).map(([k, v]) => [k, v.label]); if (e.v && !opts.some(o => o[0] === e.v)) opts.unshift([e.v, e.v]); p.append(enumSel(e, 'v', opts, 'explosion'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'comp') { const opts = Object.entries(COMP_DEFS).filter(([k, d]) => d.cat !== 'ui').map(([k, d]) => [k, d.title]); if (e.v && !opts.some(o => o[0] === e.v)) opts.unshift([e.v, e.v]); p.append(enumSel(e, 'v', opts, 'Hper'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'scriptname') {
        const own = (scope && scope.asset && scope.asset.logics) || [], names = own.map((l, i) => l.name || ('Script ' + (i + 1)));
        P.assets.forEach(x => (x.logics || []).forEach((l, i) => { const n = l.name || ('Script ' + (i + 1)); if (!names.includes(n)) names.push(n); }));
        if (e.v && e.v !== '*' && !names.includes(e.v)) names.unshift(e.v);
        p.append(enumSel(e, 'v', [['*', '(todos los scripts)']].concat(names.map(n => [n, n])), names[0] || 'Script 1'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'team') { p.append(enumSel(e, 'v', [['*', 'cualquiera']].concat(teamList().map(t => [t[0], t[1]])), 'enemigo'), arrow); p.onclick = (ev) => ev.stopPropagation(); break; }
      if (hint === 'scene') { p.append(T('🗺 ' + e.v), arrow); p.onclick = (ev) => { ev.stopPropagation(); showMenu(p, P.scenes.filter(s => s.kind !== 'ui').map(s => [s.name, () => { e.v = s.name; commit(); renderScript(); }])); }; break; }
      if (hint === 'ui') { p.append(T('▭ ' + (e.v || 'interfaz')), arrow); p.onclick = (ev) => { ev.stopPropagation(); const l = P.scenes.filter(s => s.kind === 'ui'); if (!l.length) { toast('Primero crea una interfaz en el tablero de mapas (+ Mapa → Interfaz)'); return; } showMenu(p, l.map(s => [s.name, () => { e.v = s.name; commit(); renderScript(); }])); }; break; }
      p.classList.add('lit'); p.append(T('"'), el('input', { type: 'text', value: e.v, style: 'width:' + Math.max(3, Math.min(28, String(e.v).length + 1)) + 'ch', onclick: stop, oninput: (ev) => { e.v = ev.target.value; ev.target.style.width = Math.max(3, Math.min(28, ev.target.value.length + 1)) + 'ch'; commitSoon(); } }), T('"'), arrow); break;
    case 'bool': p.append(el('span', { class: 'pw b', onclick: (ev) => { ev.stopPropagation(); e.v = !e.v; commit(); renderScript(); } }, e.v ? 'Verdadero' : 'Falso'), arrow); break;
    case 'color': p.append(el('input', { type: 'color', value: e.v, onclick: stop, oninput: (ev) => { e.v = ev.target.value; commitSoon(); } }), arrow); break;
    case 'self': p.append(T('Yo'), arrow); break;
    case 'none': p.append(T('Ninguno'), arrow); break;
    case 'player': p.append(T('Jugador'), arrow); break;
    case 'param': p.append(T(e.name), arrow); break;
    case 'obj': p.append(T('Objeto'), el('input', { type: 'text', class: 'nm', value: e.name || '', placeholder: 'nombre', onclick: stop, oninput: (ev) => { e.name = ev.target.value; commitSoon(); } }), arrow); break;
    case 'var': p.append(T(e.name), arrow); break;
    case 'gvar': p.append(T('🌐 ' + e.name), arrow); break;
    case 'sysprop': p.append(T('Sistema · ' + ((SYS_PROPS.find(x => x[0] === e.prop) || [0, e.prop])[1])), arrow); break;
    case 'prop': p.append(pathPill(e, 'prop', scope, null, false, true), arrow); break;
    case 'call': { p.append(pathPill(e, 'fn', scope, null, false, true)); const fd = funcDef(e.fn); if (fd) { e.args = e.args || []; fd.params.forEach((pp, i) => { if (!e.args[i]) e.args[i] = defaultExpr(pp[0]); p.append(exprEl(e.args[i], pp[0], scope, (ne) => { e.args[i] = ne; commit(); renderScript(); }, pp[0])); }); } p.append(arrow); break; }
    case 'arith': p.append(sub('a', 'num'), el('select', { class: 'pillsel', onclick: stop, onchange: (ev) => { e.op = ev.target.value; commit(); } }, ...['+', '-', '×', '÷'].map(o => el('option', { value: o, selected: e.op === o }, o))), sub('b', 'num'), arrow); break;
    case 'math2': p.append(enumSel(e, 'fn', [['min', 'Mínimo de'], ['max', 'Máximo de'], ['pow', 'Potencia'], ['atan2', 'Ángulo (y, x)'], ['hypot', 'Distancia (x, y)']], 'max'), sub('a', 'num'), T(','), sub('b', 'num'), arrow); break;
    case 'clamp': p.append(T('Limitar'), sub('a', 'num'), T('entre'), sub('b', 'num'), T('y'), sub('c', 'num'), arrow); break;
    case 'pick': { e.items = e.items || [SX.num(1), SX.num(2)]; p.append(T('Al azar entre'));
      e.items.forEach((it, i) => { p.append(exprEl(it, 'any', scope, (ne) => { e.items[i] = ne; commit(); renderScript(); })); if (i < e.items.length - 1) p.append(T(',')); });
      p.append(el('button', { class: 'mini', onclick: (ev) => { ev.stopPropagation(); e.items.push(SX.num(e.items.length + 1)); commit(); renderScript(); } }, '+'), e.items.length > 2 ? el('button', { class: 'mini x2', onclick: (ev) => { ev.stopPropagation(); e.items.pop(); commit(); renderScript(); } }, '−') : null, arrow); break; }
    case 'chance': p.append(T('Probabilidad de'), sub('a', 'num'), T('%'), arrow); break;
    case 'cond': p.append(T('Si'), sub('c', 'bool'), T('entonces'), sub('a', 'any'), T('si no'), sub('b', 'any'), arrow); break;
    case 'mod': p.append(T('Resto de'), sub('a', 'num'), T('÷'), sub('b', 'num'), arrow); break;
    case 'cmp': p.append(sub('a', 'any'), el('select', { class: 'pillsel', onclick: stop, onchange: (ev) => { e.op = ev.target.value; commit(); } }, ...['=', '≠', '>', '<', '≥', '≤'].map(o => el('option', { value: o, selected: e.op === o }, o))), sub('b', 'any'), arrow); break;
    case 'and': p.append(sub('a', 'bool'), T('y'), sub('b', 'bool'), arrow); break;
    case 'or': p.append(sub('a', 'bool'), T('o'), sub('b', 'bool'), arrow); break;
    case 'not': p.append(T('no'), sub('a', 'bool'), arrow); break;
    case 'rand': p.append(T('Aleatorio'), sub('a', 'num'), T('a'), sub('b', 'num'), arrow); break;
    case 'math': p.append(el('select', { class: 'pillsel', onclick: stop, onchange: (ev) => { e.fn = ev.target.value; commit(); } }, ...[['round', 'Redondeo'], ['floor', 'Hacia abajo'], ['ceil', 'Hacia arriba'], ['abs', 'Valor absoluto'], ['neg', 'Negativo'], ['sign', 'Signo'], ['sqrt', 'Raíz'], ['sin', 'Seno'], ['cos', 'Coseno'], ['tan', 'Tangente'], ['asin', 'Arcoseno'], ['acos', 'Arcocoseno'], ['atan', 'Arcotangente'], ['log', 'Logaritmo'], ['ln', 'Logaritmo natural']].map(([o, l]) => el('option', { value: o, selected: e.fn === o }, l))), sub('a', 'num'), arrow); break;
    case 'exists': p.append(sub('a', 'obj'), T('existe'), arrow); break;
    case 'keyDown': p.append(T('tecla'), keySel(e, 'key', () => renderScript()), T('presionada'), arrow); break;
    case 'isTeam': p.append(sub('a', 'obj'), T('es del equipo'), el('select', { class: 'pillsel', onclick: stop, onchange: (ev) => { e.team = ev.target.value; commit(); } }, ...teamList().map(t => el('option', { value: t[0], selected: e.team === t[0] }, t[1]))), arrow); break;
    case 'isAsset': p.append(sub('a', 'obj'), T('es'), el('span', { class: 'pw b', onclick: (ev) => { ev.stopPropagation(); pickAssetMenu(ev.currentTarget, (n) => { e.asset = n; commit(); renderScript(); }); } }, e.asset || 'recurso'), arrow); break;
    case 'toStr': p.append(T('Texto de'), sub('a', 'any'), arrow); break;
    case 'toNum': p.append(T('Número de'), sub('a', 'any'), arrow); break;
    case 'len': p.append(T('Longitud de'), sub('a', 'any'), arrow); break;
    case 'list': { e.items = e.items || []; p.append(T('Lista ['));
      e.items.forEach((it, i) => { p.append(exprEl(it, 'any', scope, (ne) => { e.items[i] = ne; commit(); renderScript(); })); if (i < e.items.length - 1) p.append(T(',')); });
      p.append(el('button', { class: 'mini', onclick: (ev) => { ev.stopPropagation(); e.items.push(SX.num(e.items.length + 1)); commit(); renderScript(); } }, '+'), e.items.length ? el('button', { class: 'mini x2', onclick: (ev) => { ev.stopPropagation(); e.items.pop(); commit(); renderScript(); } }, '−') : null, T(']'), arrow); break; }
    case 'lget': p.append(T('Elemento #'), sub('i', 'num'), T('de'), sub('l', 'any'), arrow); break;
    case 'lfn': { const d = LIST_FNS.find(x => x[0] === e.fn) || LIST_FNS[0]; p.append(T('Lista:'), enumSel(e, 'fn', LIST_FNS.map(x => [x[0], x[1]]), 'len'), sub('l', 'any')); if (d[2]) p.append(T(d[2]), sub('a', 'any')); p.append(arrow); break; }
    case 'tfn': { const d = TEXT_FNS.find(x => x[0] === e.fn) || TEXT_FNS[0]; p.append(T('Texto:'), enumSel(e, 'fn', TEXT_FNS.map(x => [x[0], x[1]]), 'upper'), sub('a', d[4] || 'str'));
      if (d[2]) p.append(T(d[2]), sub('b', d[5] || 'str')); if (d[3]) p.append(T(d[3]), sub('c', d[6] || 'str')); p.append(arrow); break; }
    case 'objList': p.append(T('Lista de objetos:'), enumSel(e, 'filter', FILTERS, 'todos'), e.filter === 'equipo' ? enumSel(e, 'value', teamList().map(t => [t[0], t[1]]), 'enemigo') : (e.filter === 'nombre' || e.filter === 'recurso') ? litStr(e, 'value', 'nombre') : null, arrow); break;
    case 'typeOf': p.append(T('Tipo de'), sub('a', 'any'), arrow); break;
    case 'callf': { const tgt = e.target || SX.self(); const names = funcNamesFor(tgt, scope); if (!e.name && names[0]) e.name = names[0];
      const tp = el('span', { class: 'pw tg' }, tgt.e === 'self' ? 'Yo' : tgt.e === 'player' ? 'Jugador' : tgt.e === 'param' || tgt.e === 'var' ? tgt.name : '«' + (tgt.name || '?') + '»'); tp.onclick = (ev) => { ev.stopPropagation(); pickTarget(tp, scope, false, (t) => { e.target = t; commit(); renderScript(); }); };
      e.args = e.args || []; p.append(T('Resultado de'), tp, T('·'), names.length ? enumSel(e, 'name', names.map(n => [n, n]), names[0]) : litStr(e, 'name', 'función'));
      e.args.forEach((a, i) => { p.append(T(i ? ',' : 'con'), exprEl(a, 'any', scope, (ne) => { e.args[i] = ne; commit(); renderScript(); })); });
      if (e.args.length < 3) p.append(el('button', { class: 'mini', title: 'Agregar un valor', onclick: (ev) => { ev.stopPropagation(); e.args.push(SX.num(0)); commit(); renderScript(); } }, '+'));
      if (e.args.length) p.append(el('button', { class: 'mini x2', onclick: (ev) => { ev.stopPropagation(); e.args.pop(); commit(); renderScript(); } }, '−'));
      p.append(arrow); break; }
    default: p.append(T('?'), arrow);
  }
  return p;
}
// "objeto.atributo" / "objeto.comando"
function pathPill(holder, key, scope, onSet, selfOnly, inner) {
  const isFn = key === 'fn';
  if (!holder.target) holder.target = SX.self();
  const tgt = holder.target;
  const tName = tgt.e === 'self' ? 'Yo' : tgt.e === 'sys' ? 'Sistema' : tgt.e === 'player' ? 'Jugador' : tgt.e === 'param' ? tgt.name : tgt.e === 'var' ? tgt.name : tgt.e === 'obj' ? ('«' + (tgt.name || '?') + '»') : tgt.e === 'gvar' ? ('🌐 ' + tgt.name) : '?';
  const label = holder[key] ? (isFn ? (funcDef(holder[key]) || { title: holder[key] }).title : propLabel(holder[key])) : (isFn ? 'comando' : 'atributo');
  const pill = el('span', { class: 'xp path' + (inner ? ' inner' : '') });
  const tSpan = el('span', { class: 'pw tg' }, tName);
  const dot = el('span', { class: 'pw dot' }, '·');
  const pSpan = el('span', { class: 'pw b' }, label);
  pill.append(tSpan, dot, pSpan);
  tSpan.onclick = (e) => { e.stopPropagation(); if (selfOnly) return; pickTarget(tSpan, scope, isFn, (t) => { holder.target = t; if (t.e === 'sys') { if (isFn) holder[key] = 'System.sound'; } else if (isFn && String(holder[key]).startsWith('System.')) holder[key] = 'GameObject.destroy'; holder.args = []; commit(); renderScript(); }); };
  pSpan.onclick = (e) => { e.stopPropagation(); (isFn ? pickFunc : pickProp)(pSpan, holder.target, scope, (v) => { holder[key] = v; if (isFn) holder.args = []; if (onSet) onSet(holder); else { commit(); renderScript(); } }, holder[key]); };
  return pill;
}
function targetOptions(scope, isFn) {
  const o = [['Yo', SX.self()], ['Jugador', { e: 'player' }]];
  scope.params.forEach(p => o.push([p, { e: 'param', name: p }]));
  scope.locals.forEach(v => o.push([v + ' (variable local)', { e: 'var', name: v }]));
  P.vars.forEach(v => o.push(['🌐 ' + v.name + ' (si guarda un objeto)', { e: 'gvar', name: v.name }]));
  o.push(['Objeto por nombre…', { e: 'obj', name: '' }]);
  if (isFn) o.push(['Sistema', SX.sys()]);
  return o;
}
function pickTarget(anchor, scope, isFn, cb) { showMenu(anchor, targetOptions(scope, isFn).map(([l, t]) => [l, () => { if (t.e === 'obj') { askText('Nombre del objeto (el del campo Nombre)', '', (n) => { t.name = n; cb(t); }); return; } cb(t); }])); }
function compsForTarget(t, scope) {
  if (t && t.e === 'self' && scope.asset && scope.asset.comps) return scope.asset.comps.map(c => c.type);
  return Object.keys(COMP_DEFS);
}
// ---- grupos de atributos y comandos (Básico, Coordenadas, …) ----
const PROP_GROUPS = [['Básico', '⚙', ['name', 'team', 'active', 'hidden', 'collide', 'contacts', 'anchored', 'visible', 'ragdoll', 'ragForce', 'bone']], ['Coordenadas', '✥', ['x', 'y', 'z', 'cx', 'cy', 'angle', 'rotX', 'rotY', 'rotZ', 'face']],
  ['Tamaño', '⤢', ['width', 'height', 'sizeX', 'sizeY', 'sizeZ', 'scale']], ['Movimiento', '➜', ['vx', 'vy', 'vz', 'speed', 'jump', 'grounded']], ['Apariencia', '◐', ['opacity', 'color']]];
const FUNC_GROUPS = { GameObject: [['Básico', '⚙', ['destroy', 'setActive', 'setCollide', 'setContacts', 'setScript', 'setComp', 'say']], ['Movimiento', '➜', ['moveTo', 'moveByAngle', 'faceTo', 'faceByAngle', 'flip', 'slideTo', 'moveRelCam', 'jump', 'push', 'setVel', 'forward', 'turn', 'lookAt', 'lookAtPos', 'orbit']],
    ['Apariencia', '◐', ['playAnim', 'stopAnim', 'autoAnim', 'fx', 'stopFx', 'fadeTo', 'scaleTo', 'rotateTo', 'colorTo', 'particles']], ['Objetos', '▣', ['spawn', 'genChild', 'setChild', 'dropChild', 'clearChild', 'getChild', 'findChildByName', 'closest', 'attachBone']],
    ['Medir', '📏', ['angleTo', 'distanceTo', 'canSee']], ['Ragdoll', '🦴', ['ragdollOn', 'ragdollActive', 'ragdollOff', 'ragdollForce', 'ragdollPush']], ['Mensajes', '📣', ['broadcast']], ['Sonido', '♪', ['playSoundHere', 'soundSource']]],
  System: [['Juego', '🏁', ['win', 'lose', 'restart', 'scene', 'physics', 'gravity']], ['Sonido y mensajes', '♪', ['sound', 'music', 'musicVolume', 'toast', 'broadcast', 'vibrate', 'log']], ['Cámara', '🎥', ['zoom', 'camFollow', 'camLookAt', 'camFree', 'camSmooth', 'shake', 'setCamera', 'lockMouse', 'camDist']],
    ['Objetos', '▣', ['spawnAt', 'count', 'objAt', 'particles']], ['Interfaz', '▭', ['openUI', 'closeUI']], ['Multijugador', '🌐', ['netSend', 'netLobby', 'netLeave']], ['Datos guardados', '💾', ['save', 'load', 'hasSave', 'deleteSave']],
    ['Técnico', '🛠', ['shader', 'setFPS', 'resolution', 'fullscreen', 'timeScale', 'pause', 'showFPS', 'smoothing', 'cursor', 'lighting', 'openURL']]] };
function groupBy(list, groups, keyOf, other) {
  const out = groups.map(([name, ic]) => ({ name, icon: ic, items: [] })), rest = { name: other || 'Otros', icon: '…', items: [] };
  list.forEach(it => { const k = keyOf(it); const gi = groups.findIndex(g => g[2].includes(k)); (gi >= 0 ? out[gi] : rest).items.push(it); });
  return out.concat([rest]).filter(g => g.items.length);
}
// panel de elegir con grupos a la izquierda y opciones a la derecha (en el celular, grupos arriba)
function groupPicker(title, groups, cur) {
  closeGroupPicker();
  let gi = Math.max(0, groups.findIndex(g => g.items.some(it => it.cur))); if (cur != null) { const k = groups.findIndex(g => g.name === cur); if (k >= 0) gi = k; }
  const back = el('div', { class: 'gpback', onpointerdown: (e) => { if (e.target === back) closeGroupPicker(); } });
  const box = el('div', { class: 'gpick' }), tabs = el('div', { class: 'gptabs' }), list = el('div', { class: 'gplist' });
  const draw = () => {
    tabs.innerHTML = ''; list.innerHTML = '';
    groups.forEach((g, i) => tabs.append(el('button', { class: 'gptab' + (i === gi ? ' on' : ''), onclick: () => { gi = i; draw(); } }, el('span', { class: 'gpi' }, g.icon || '•'), el('span', {}, g.name), el('small', {}, String(g.items.length)))));
    const g = groups[gi]; list.append(el('div', { class: 'gphead' }, g.name));
    g.items.forEach(it => list.append(el('button', { class: 'gpitem' + (it.cur ? ' on' : '') + (it.add ? ' add' : ''), onclick: () => { closeGroupPicker(); it.fn(); } }, it.label, it.hint ? el('small', {}, it.hint) : null)));
  };
  box.append(el('div', { class: 'gptitle' }, el('span', {}, title), el('button', { class: 'gpx', onclick: closeGroupPicker }, '✕')), el('div', { class: 'gpbody' }, tabs, list));
  back.append(box); document.body.append(back); draw(); animIn(box, 'pop');
}
function closeGroupPicker() { document.querySelectorAll('.gpback').forEach(x => x.remove()); }
function objVarNames() { const s = new Set(); const walk = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(walk); return; } if (typeof x.prop === 'string' && x.prop.startsWith('Var.')) s.add(x.prop.slice(4)); Object.values(x).forEach(walk); }; walk(P.assets.map(a => a.logics)); return [...s]; }
function pickProp(anchor, t, scope, cb, cur) {
  const mk = (path, label) => ({ label, fn: () => cb(path), cur: path === cur });
  const groups = groupBy(GO_PROP_DEFS.map(([k, l]) => Object.assign(mk('GameObject.' + k, l), { k })), PROP_GROUPS, it => it.k, 'Más');
  groups.push({ name: 'Variables del objeto', icon: '📦', items: objVarNames().map(n => mk('Var.' + n, '📦 ' + n)).concat([{ label: '＋ Nueva variable del objeto…', add: true, hint: 'cada objeto guarda la suya', fn: () => askText('Nombre de la variable (cada objeto tiene la suya)', 'vida2', (n) => { const nm = String(n).replace(/[^\wáéíóúñÁÉÍÓÚÑ]/g, ''); if (nm) cb('Var.' + nm); }) }]) });
  compsForTarget(t, scope).forEach(ct => {
    const d = COMP_DEFS[ct]; if (!d) return;
    const props = d.props.filter(p => p[2] !== 'events' && p[2] !== 'sub' && p[0]), extra = ct === 'Hper' ? [['hp', 'Vida actual']] : [];
    if (!props.length && !extra.length) return;
    groups.push({ name: d.title, icon: '◆', items: extra.concat(props).map(p => mk(ct + '.' + p[0], p[1])) });
  });
  groupPicker('Elegir atributo', groups);
}
function pickFunc(anchor, t, scope, cb, cur) {
  const mk = (path, f) => ({ label: f[1], fn: () => cb(path), cur: path === cur, k: f[0] });
  if (t && t.e === 'sys') { groupPicker('Comandos del sistema', groupBy(COMP_FUNCS.System.map(f => mk('System.' + f[0], f)), FUNC_GROUPS.System, it => it.k)); return; }
  const groups = groupBy(COMP_FUNCS.GameObject.map(f => mk('GameObject.' + f[0], f)), FUNC_GROUPS.GameObject, it => it.k);
  compsForTarget(t, scope).forEach(ct => { const fs = COMP_FUNCS[ct]; if (!fs || ct === 'GameObject' || ct === 'System') return; groups.push({ name: COMP_DEFS[ct] ? COMP_DEFS[ct].title : ct, icon: '◆', items: fs.map(f => mk(ct + '.' + f[0], f)) }); });
  groupPicker('Elegir comando', groups);
}
function varPill(s, scope) {
  const t = s.target;
  return el('span', { class: 'xp path', onclick: (e) => { e.stopPropagation();
    const items = [{ cat: 'Variable global' }]; P.vars.forEach(v => items.push(['🌐 ' + v.name, () => { s.target = { e: 'gvar', name: v.name }; delete s.prop; commit(); renderScript(); }]));
    items.push(['＋ Nueva variable global…', () => { askText('Nueva variable global', 'var' + (P.vars.length + 1), (n) => { const nm = n.replace(/[^\wáéíóúñ]/gi, '') || 'var1'; if (!P.vars.some(v => v.name === nm)) P.vars.push({ name: nm, value: 0, show: true }); s.target = { e: 'gvar', name: nm }; delete s.prop; commit(); renderScript(); }); }]);
    if (scope.locals.length) { items.push({ cat: 'Variable local' }); scope.locals.forEach(v => items.push([v, () => { s.target = { e: 'var', name: v }; delete s.prop; commit(); renderScript(); }])); }
    items.push({ cat: 'Atributo de objeto' }); items.push(['Yo · atributo', () => { s.target = SX.self(); s.prop = 'GameObject.x'; commit(); renderScript(); }], ['Jugador · atributo', () => { s.target = { e: 'player' }; s.prop = 'GameObject.x'; commit(); renderScript(); }]);
    showMenu(e.currentTarget, items); } }, el('span', { class: 'pw b' }, (t.e === 'gvar' ? '🌐 ' : '') + t.name));
}

// ===================== paleta =====================
function stmtPalette() {
  const g = P.vars[0] ? P.vars[0].name : 'puntos';
  return [
    { title: 'Variable local', list: [{ t: 'let', name: 'var1', expr: SX.num(1) }, { t: 'set', target: { e: 'var', name: 'var1' }, op: '=', expr: SX.num(1) }] },
    { title: 'Atributo', list: [{ t: 'set', target: SX.self(), prop: 'GameObject.x', op: '=', expr: SX.num(1) }, { t: 'set', target: { e: 'gvar', name: g }, op: '+=', expr: SX.num(1) }] },
    { title: 'Comando', list: [{ t: 'call', target: SX.self(), fn: 'GameObject.say', args: [] }, { t: 'call', target: SX.sys(), fn: 'System.sound', args: [] }, { t: 'call', target: SX.sys(), fn: 'System.win', args: [] }, { t: 'call', target: SX.sys(), fn: 'System.openUI', args: [] }] },
    { title: 'Cambio gradual', list: [{ t: 'tween', secs: SX.num(2), target: { e: 'gvar', name: g }, expr: SX.num(10), wait: false, ease: 'linear' }, { t: 'tween', secs: SX.num(1), target: { e: 'gvar', name: g }, rel: '1', expr: SX.num(5), wait: true, ease: 'smooth' }, { t: 'tween', secs: SX.num(1), target: SX.self(), prop: 'GameObject.opacity', expr: SX.num(0), wait: true, ease: 'smooth' }, { t: 'tween', secs: SX.num(0.5), target: SX.self(), prop: 'GameObject.y', rel: '1', expr: SX.num(-2), wait: true, ease: 'quadOut' },
      { t: 'tween', secs: SX.num(0.6), target: SX.self(), prop: 'GameObject.scale', expr: SX.num(1.5), wait: false, ease: 'backOut' }, { t: 'tween', secs: SX.num(1), target: SX.self(), prop: 'GameObject.angle', rel: '1', expr: SX.num(360), wait: false, ease: 'linear' },
      { t: 'tween', secs: SX.num(1), target: SX.self(), prop: 'GameObject.color', expr: SX.color('#ff4444'), wait: false, ease: 'smooth' }] },
    { title: 'Animaciones (rebote y más)', list: [{ t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('rubber'), SX.num(0.7), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('punch'), SX.num(0.3), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('tada'), SX.num(1), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('popIn'), SX.num(0.5), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('popOut'), SX.num(0.4), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('dropIn'), SX.num(0.9), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('coin'), SX.num(1), SX.num(2)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('heartbeat'), SX.num(1), SX.num(1), SX.bool(true)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('float'), SX.num(2), SX.num(1), SX.bool(true)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('breathe'), SX.num(2), SX.num(1), SX.bool(true)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('wiggle'), SX.num(0.5), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('recoil'), SX.num(0.25), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.stopFx', args: [] }] },
    { title: 'Efectos', list: [{ t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('bounce'), SX.num(0.5), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('shake'), SX.num(0.4), SX.num(1)] },
      { t: 'call', target: SX.self(), fn: 'GameObject.fx', args: [SX.str('blink'), SX.num(1), SX.num(4)] }, { t: 'call', target: SX.self(), fn: 'GameObject.slideTo', args: [SX.num(5), SX.num(3), SX.num(1), SX.str('quadInOut')] },
      { t: 'call', target: SX.self(), fn: 'GameObject.fadeTo', args: [SX.num(0), SX.num(1)] }, { t: 'call', target: SX.self(), fn: 'GameObject.scaleTo', args: [SX.num(2), SX.num(0.5), SX.str('backOut')] },
      { t: 'call', target: SX.self(), fn: 'GameObject.rotateTo', args: [SX.num(90), SX.num(0.5), SX.str('smooth')] }, { t: 'call', target: SX.sys(), fn: 'System.shake', args: [SX.num(0.4), SX.num(6)] }] },
    { title: 'Cámara', list: [{ t: 'call', target: SX.sys(), fn: 'System.zoom', args: [SX.num(2), SX.num(0.5), SX.str('smooth')] }, { t: 'call', target: SX.sys(), fn: 'System.camFollow', args: [SX.self()] }, { t: 'call', target: SX.sys(), fn: 'System.camLookAt', args: [SX.num(10), SX.num(5)] }, { t: 'call', target: SX.sys(), fn: 'System.camFree', args: [] }] },
    { title: 'Condicional', list: [{ t: 'if', branches: [{ cond: { e: 'cmp', op: '>', a: { e: 'gvar', name: g }, b: SX.num(5) }, body: [] }] }, { t: 'if', branches: [{ cond: SX.bool(true), body: [] }, { body: [] }] }] },
    { title: 'Teclado', list: [{ t: 'onKey', mode: 'press', key: 'KeyX', body: [] }, { t: 'onKey', mode: 'hold', key: 'KeyX', body: [] }, { t: 'onKey', mode: 'nothold', key: 'KeyX', body: [] }, { t: 'onKey', mode: 'release', key: 'KeyX', body: [] },
      { t: 'simKey', mode: 'tap', key: 'Space' }, { t: 'simKey', mode: 'down', key: 'ArrowRight' }, { t: 'simKey', mode: 'up', key: 'ArrowRight' }] },
    { title: 'Ciclos', list: [{ t: 'forever', body: [] }, { t: 'repeat', n: SX.num(10), body: [] }, { t: 'forVar', name: 'i', from: SX.num(1), to: SX.num(10), body: [] }, { t: 'while', cond: SX.bool(true), body: [] }, { t: 'until', cond: SX.bool(false), body: [] }, { t: 'break' }, { t: 'continue' }] },
    { title: 'Objetos', list: [{ t: 'forEach', name: 'objeto', filter: 'equipo', value: 'enemigo', body: [] }, { t: 'forEach', name: 'objeto', filter: 'todos', body: [] }] },
    { title: 'Listas', list: [{ t: 'let', name: 'lista1', expr: { e: 'list', items: [SX.num(1), SX.num(2), SX.num(3)] } }, { t: 'lop', op: 'add', v: SX.num(1), l: { e: 'var', name: 'lista1' } }, { t: 'lop', op: 'removeAt', i: SX.num(1), l: { e: 'var', name: 'lista1' } },
      { t: 'lop', op: 'set', i: SX.num(1), v: SX.num(0), l: { e: 'var', name: 'lista1' } }, { t: 'lop', op: 'clear', l: { e: 'var', name: 'lista1' } }, { t: 'forList', name: 'elemento', iname: 'n', l: { e: 'var', name: 'lista1' }, body: [] }] },
    { title: 'Scripts dentro', list: [{ t: 'sub', mode: 'paralelo', body: [] }, { t: 'sub', mode: 'cada', sec: SX.num(1), body: [] }, { t: 'sub', mode: 'mensaje', msg: 'hola', body: [] }, { t: 'sub', mode: 'tocar', filter: '*', body: [] }] },
    { title: 'Funciones', list: [{ t: 'callFunc', target: SX.self(), name: '', arg: SX.num(0) }, { t: 'return', expr: SX.num(0) }] },
    { title: 'Guardar datos', list: [{ t: 'call', target: SX.sys(), fn: 'System.save', args: [SX.str('record'), { e: 'gvar', name: g }] }, { t: 'set', target: { e: 'gvar', name: g }, op: '=', expr: { e: 'call', target: SX.sys(), fn: 'System.load', args: [SX.str('record'), SX.num(0)] } }, { t: 'call', target: SX.sys(), fn: 'System.deleteSave', args: [SX.str('record')] }] },
    { title: 'Técnico', list: [{ t: 'call', target: SX.sys(), fn: 'System.setFPS', args: [SX.num(60)] }, { t: 'call', target: SX.sys(), fn: 'System.resolution', args: [SX.num(1280), SX.num(720)] }, { t: 'call', target: SX.sys(), fn: 'System.fullscreen', args: [SX.bool(true)] },
      { t: 'call', target: SX.sys(), fn: 'System.timeScale', args: [SX.num(0.5)] }, { t: 'call', target: SX.sys(), fn: 'System.pause', args: [SX.bool(true)] }, { t: 'call', target: SX.sys(), fn: 'System.showFPS', args: [SX.bool(true)] }, { t: 'call', target: SX.sys(), fn: 'System.smoothing', args: [SX.bool(false)] }] },
    { title: 'Espera', list: [{ t: 'wait', secs: SX.num(1) }, { t: 'waitUntil', cond: SX.bool(true) }] },
    { title: 'Otros', list: [{ t: 'random', branches: [[], []] }, { t: 'return' }, { t: 'log', expr: SX.str('hola') }, { t: 'region', text: 'Mi grupo de bloques', body: [] }] }
  ];
}
function exprPalette(scope) {
  const g = P.vars[0] ? P.vars[0].name : 'puntos';
  const loc = scope.locals.map(v => ({ e: 'var', name: v }));
  return [
    { title: 'Variable local', want: 'any', list: loc.length ? loc : [], note: loc.length ? null : 'Crea una con el bloque "Crear una" de Acciones.' },
    { title: 'Variables globales y Jugador', want: 'any', list: [{ e: 'player' }].concat(P.vars.map(v => ({ e: 'gvar', name: v.name }))) },
    ...SYS_GROUPS.map(([t, keys]) => ({ title: 'Sistema · ' + t, want: 'any', list: keys.filter(k => SYS_PROPS.some(p => p[0] === k)).map(k => ({ e: 'sysprop', prop: k })) })),
    { title: 'Atributo de un objeto (posición, vida, velocidad…)', want: 'any', list: [{ e: 'prop', target: { e: 'player' }, prop: 'GameObject.x' }, { e: 'prop', target: { e: 'player' }, prop: 'GameObject.y' }, { e: 'prop', target: SX.self(), prop: 'GameObject.x' }, { e: 'prop', target: SX.self(), prop: 'GameObject.y' }]
      .concat(scope.params.map(p => ({ e: 'prop', target: { e: 'param', name: p }, prop: 'GameObject.x' })), [{ e: 'prop', target: { e: 'obj', name: '' }, prop: 'GameObject.x' }, { e: 'prop', target: { e: 'player' }, prop: 'Hper.hp' }, { e: 'call', target: SX.self(), fn: 'GameObject.distanceTo', args: [{ e: 'player' }] }]) },
    { title: 'Objeto', want: 'obj', list: [SX.self()].concat(scope.params.map(p => ({ e: 'param', name: p })), [{ e: 'obj', name: '' }, { e: 'prop', target: SX.self(), prop: 'GameObject.x' }, { e: 'call', target: SX.self(), fn: 'GameObject.distanceTo', args: [{ e: 'player' }] }, { e: 'call', target: SX.self(), fn: 'GameObject.closest', args: [SX.str('enemigo')] }, { e: 'none' }]) },
    { title: 'Números', want: 'num', list: [SX.num(123), { e: 'arith', op: '+', a: SX.num(1), b: SX.num(1) }, { e: 'arith', op: '×', a: SX.num(2), b: SX.num(3) }, { e: 'mod', a: SX.num(10), b: SX.num(3) }, { e: 'rand', a: SX.num(1), b: SX.num(10) }, { e: 'math', fn: 'round', a: SX.num(2.5) }, { e: 'math2', fn: 'max', a: SX.num(1), b: SX.num(5) }, { e: 'clamp', a: SX.num(7), b: SX.num(0), c: SX.num(5) }, { e: 'pick', items: [SX.num(1), SX.num(2), SX.num(3)] },
      { e: 'cond', c: SX.bool(true), a: SX.num(1), b: SX.num(0) }, { e: 'call', target: SX.self(), fn: 'GameObject.angleTo', args: [{ e: 'player' }] }, { e: 'call', target: SX.sys(), fn: 'System.count', args: [SX.str('')] }, { e: 'toNum', a: SX.str('5') }, { e: 'len', a: SX.str('hola') }] },
    { title: 'V/F', want: 'bool', list: [SX.bool(true), SX.bool(false), { e: 'cmp', op: '=', a: { e: 'gvar', name: g }, b: SX.num(1) }, { e: 'and', a: SX.bool(true), b: SX.bool(true) }, { e: 'or', a: SX.bool(true), b: SX.bool(false) }, { e: 'not', a: SX.bool(true) }, { e: 'exists', a: { e: 'player' } }, { e: 'keyDown', key: 'KeyX' }, { e: 'chance', a: SX.num(50) }, { e: 'isTeam', a: { e: 'param', name: scope.params[0] || 'Colisionador' }, team: 'jugador' }, { e: 'isAsset', a: SX.self(), asset: '' }] },
    { title: 'Texto', want: 'str', list: [SX.str('texto'), { e: 'arith', op: '+', a: SX.str('Puntos: '), b: { e: 'gvar', name: g } }, { e: 'toStr', a: SX.num(5) }, { e: 'tfn', fn: 'upper', a: SX.str('hola') }, { e: 'tfn', fn: 'sub', a: SX.str('hola mundo'), b: SX.num(1), c: SX.num(4) },
      { e: 'tfn', fn: 'replace', a: SX.str('hola'), b: SX.str('o'), c: SX.str('0') }, { e: 'tfn', fn: 'has', a: SX.str('hola'), b: SX.str('ol') }, { e: 'tfn', fn: 'split', a: SX.str('a,b,c'), b: SX.str(',') }, { e: 'tfn', fn: 'decimals', a: SX.num(3.14159), b: SX.num(2) }, { e: 'typeOf', a: SX.num(5) }] },
    { title: 'Listas', want: 'any', list: [{ e: 'list', items: [SX.num(1), SX.num(2), SX.num(3)] }, { e: 'lget', i: SX.num(1), l: { e: 'var', name: 'lista1' } }, { e: 'lfn', fn: 'len', l: { e: 'var', name: 'lista1' } }, { e: 'lfn', fn: 'has', l: { e: 'var', name: 'lista1' }, a: SX.num(2) },
      { e: 'lfn', fn: 'rand', l: { e: 'var', name: 'lista1' } }, { e: 'lfn', fn: 'join', l: { e: 'var', name: 'lista1' }, a: SX.str(', ') }, { e: 'objList', filter: 'equipo', value: 'enemigo' }] },
    { title: 'Funciones (devuelven un valor)', want: 'any', list: [{ e: 'callf', target: SX.self(), name: '', args: [SX.num(0)] }, { e: 'var', name: 'resultado' }, { e: 'call', target: SX.sys(), fn: 'System.load', args: [SX.str('record'), SX.num(0)] }, { e: 'call', target: SX.sys(), fn: 'System.hasSave', args: [SX.str('record')] },
      { e: 'call', target: SX.self(), fn: 'GameObject.canSee', args: [{ e: 'player' }] }, { e: 'call', target: SX.sys(), fn: 'System.objAt', args: [{ e: 'sysprop', prop: 'mouseX' }, { e: 'sysprop', prop: 'mouseY' }] }] },
    { title: 'Color', want: 'color', list: [SX.color('#ff4444')] }
  ];
}
function wantOk(want, cat) { if (!want || want === 'any' || cat === 'any') return true; if (want === 'num' || want === 'str') return cat !== 'obj' && cat !== 'color' ? true : false; if (want === 'bool') return cat === 'bool' || cat === 'num' || cat === 'any'; if (want === 'obj') return cat === 'obj'; if (want === 'color') return cat === 'color'; return true; }

// ===================== SelectBlockBox (paleta acoplada abajo) =====================
function renderSBB() {
  const sbb = SE.ui.sbb; const old = sbb.querySelector('.sbbbody'); const keepScroll = old ? old.scrollTop : 0;
  sbb.innerHTML = '';
  if (SE.sbbH) sbb.style.height = SE.sbbH + 'px';
  const bar = el('div', { class: 'sbbbar' }, el('i'));
  // adjustBar: arrastrar para cambiar la altura, tocar para plegar/desplegar
  let st = null;
  bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); st = { y: e.clientY, h: sbb.offsetHeight, moved: false }; });
  bar.addEventListener('pointermove', (e) => { if (!st) return; if (Math.abs(e.clientY - st.y) > 4) st.moved = true; const h = Math.max(46, Math.min(innerHeight - 120, st.h - (e.clientY - st.y))); sbb.style.height = h + 'px'; SE.sbbH = h; });
  bar.addEventListener('pointerup', () => { if (st && !st.moved) { const h = sbb.offsetHeight > 80 ? 46 : Math.round(innerHeight * 0.42); sbb.style.height = h + 'px'; SE.sbbH = h; } st = null; });
  sbb.append(bar);
  sbb.append(el('nav', { class: 'sbbnav' },
    el('button', { class: SE.page === 'flow' ? 'on' : '', onclick: () => { SE.page = 'flow'; renderSBB(); } }, 'Control de flujo'),
    el('button', { class: SE.page === 'ops' ? 'on' : '', onclick: () => { SE.page = 'ops'; renderSBB(); } }, 'Valores y operaciones')));
  const body = el('div', { class: 'sbbbody' });
  const scope = SE.scope || { params: [], locals: [], asset: A(SE.assetId) };
  const cats = SE.page === 'flow' ? stmtPalette() : exprPalette(scope).filter(c => c.list.length || c.note);
  const key = SE.page === 'flow' ? 'palCatF' : 'palCatV', ALL = '★ Todo'; if (SE[key] !== ALL && !cats.some(c => c.title === SE[key])) SE[key] = ALL;
  const shown = (c) => SE[key] === ALL || c.title === SE[key];
  const ptabs = el('div', { class: 'ptabs' }, el('button', { class: 'ptab all' + (SE[key] === ALL ? ' on' : ''), title: 'Todos los bloques juntos, por categorías', onclick: () => { SE[key] = ALL; renderSBB(); } }, ALL), ...cats.map(c => el('button', { class: 'ptab' + (c.title === SE[key] ? ' on' : ''), onclick: () => { SE[key] = c.title; renderSBB(); } }, c.title.replace('Sistema · ', '⚙ '))));
  sbb.append(ptabs);
  // cada categoría va en su propia sección (el navegador no calcula ni pinta las que no se ven) y se construyen
  // por partes: la primera al momento y el resto en los siguientes cuadros, así abrir el editor no se traba en el celular
  const gen = (SE.palGen = (SE.palGen || 0) + 1), jobs = [];
  if (SE.page === 'flow') {
    stmtPalette().filter(shown).forEach(cat => jobs.push(() => {
      const sec = el('div', { class: 'pcat' }, el('div', { class: 'bcat' }, cat.title));
      cat.list.forEach(st => sec.append(paletteItem(stmtPreview(st, scope), { kind: 'new', data: st }, () => insertStmt(clone(st)))));
      return sec; }));
  } else {
    body.append(el('p', { class: 'note' }, 'Toca un hueco blanco de un bloque para elegir un valor, o arrastra uno de estos hasta el hueco.'));
    exprPalette(scope).filter(shown).forEach(cat => {
      if (!cat.list.length && !cat.note) return;
      jobs.push(() => {
        const sec = el('div', { class: 'pcat' }, el('div', { class: 'bcat' }, cat.title));
        if (cat.note) sec.append(el('p', { class: 'note' }, cat.note));
        const flow = el('div', { class: 'palflow' });
        cat.list.forEach(ex => flow.append(paletteItem(exprPreview(ex), { kind: 'expr', data: ex }, () => toast('Toca un hueco de un bloque o arrastra el valor hasta él'))));
        sec.append(flow); return sec; });
    });
  }
  sbb.append(body);
  const first = jobs.splice(0, 2); first.forEach(j => body.append(j()));
  const more = () => { if (!SE || gen !== SE.palGen || !body.isConnected) return; const t = performance.now(); while (jobs.length && performance.now() - t < 12) body.append(jobs.shift()()); if (jobs.length) requestAnimationFrame(more); else if (keepScroll) body.scrollTop = keepScroll; };
  if (jobs.length) requestAnimationFrame(more); else if (keepScroll) body.scrollTop = keepScroll;
}
// elemento de la paleta: tocar = insertar en el cursor · arrastrar = soltar donde quieras
// (en pantallas táctiles: deslizar = desplazar la lista; mantener un instante y mover = arrastrar)
function paletteItem(node, src, onTap) {
  let s0 = null, armT = 0;
  const body = () => node.closest('.sbbbody');
  node.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); e.preventDefault(); hideWant(); hideStmtMenu();
    s0 = { clientX: e.clientX, clientY: e.clientY, id: e.pointerId, armed: e.pointerType !== 'touch', moved: false, scroll: body() ? body().scrollTop : 0 };
    if (!s0.armed) armT = setTimeout(() => { if (s0) { s0.armed = true; node.classList.add('armed'); } }, 200);
    try { node.setPointerCapture(e.pointerId); } catch (er) { }
  }, true);
  node.addEventListener('pointermove', (e) => {
    if (!s0 || DRAG || e.pointerId !== s0.id) return;
    const dx = e.clientX - s0.clientX, dy = e.clientY - s0.clientY;
    if (!s0.armed) { if (Math.hypot(dx, dy) > 8) { clearTimeout(armT); s0.moved = true; if (body()) body().scrollTop = s0.scroll - dy; } return; }
    if (Math.hypot(dx, dy) > 8) { const a = s0; s0 = null; node.classList.remove('armed'); try { node.releasePointerCapture(e.pointerId); } catch (er) { } startDrag(e, node.firstChild, src, a); }
  }, true);
  const end = (e) => { clearTimeout(armT); node.classList.remove('armed'); if (!s0) return; const a = s0; s0 = null; if (e.type === 'pointerup' && !a.moved) onTap(); };
  node.addEventListener('pointerup', end, true); node.addEventListener('pointercancel', end, true);
  node.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, true);
  return node;
}
// si en un hueco de número / texto / color se pone un OBJETO (Jugador, Yo, Colisionador…),
// se convierte en "atributo de ese objeto" (p. ej. Jugador · Posición X). Se puede cambiar tocándolo.
function coerceExpr(ne, want, propHint) {
  if (!ne || !['num', 'str', 'bool', 'color'].includes(want)) return ne;
  if (!['self', 'player', 'param', 'obj'].includes(ne.e) || (ne.e === 'param' && !objParam(ne.name))) return ne;
  const prop = propHint || (want === 'color' ? 'GameObject.color' : want === 'str' ? 'GameObject.name' : want === 'bool' ? 'GameObject.active' : 'GameObject.x');
  toast('Puesto como atributo del objeto: toca el nombre del atributo para cambiarlo');
  return { e: 'prop', target: ne, prop };
}
// WantTypePanel: panel gris oscuro con flecha, junto al hueco, con los valores que caben
function hideWant() { document.querySelectorAll('.wantpanel').forEach(m => m.remove()); document.querySelectorAll('.xp.picking').forEach(x => x.classList.remove('picking')); }
function openWant(anchor, ctx) {
  hideWant();
  anchor.classList.add('picking');
  const pnl = el('div', { class: 'wantpanel' }, el('div', { class: 'wtri' }));
  const body = el('div', { class: 'wbody' }), cats = exprPalette(ctx.scope).map(cat => Object.assign({}, cat, { list: cat.list.filter(ex => itemOk(ctx.want, ex)) })).filter(cat => cat.list.length);
  let ci = Math.max(0, cats.findIndex(c => c.title === SE.wantCat)); if (ci >= cats.length) ci = 0;
  const wtabs = el('div', { class: 'wtabs' }); pnl.append(wtabs);
  const drawW = () => { wtabs.innerHTML = ''; cats.forEach((c, i) => wtabs.append(el('button', { class: 'wtab' + (i === ci ? ' on' : ''), onclick: (e) => { e.stopPropagation(); ci = i; SE.wantCat = c.title; drawW(); } }, c.title.replace('Sistema · ', '')))); body.innerHTML = ''; fill(cats[ci]); };
  const fill = (cat) => {
    body.append(el('div', { class: 'bcat' }, cat.title));
    const flow = el('div', { class: 'palflow' });
    cat.list.forEach(ex => {
      const v = exprPreview(ex);
      v.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); let ne = clone(ex); hideWant(); const put = (x) => ctx.set(coerceExpr(x, ctx.want, anchor._propHint)); if (ne.e === 'obj') { askText('Nombre del objeto', '', (n) => { ne.name = n; put(ne); }); return; } put(ne); }, true);
      flow.append(v);
    });
    body.append(flow);
  };
  drawW(); pnl.append(body);
  document.body.append(pnl);
  const r = anchor.getBoundingClientRect(), pr = pnl.getBoundingClientRect();
  let x = Math.max(6, Math.min(innerWidth - pr.width - 6, r.left + r.width / 2 - pr.width / 2)), y = r.bottom + 12;
  let below = true; if (y + pr.height > innerHeight - 6) { y = Math.max(6, r.top - pr.height - 12); below = false; }
  pnl.style.left = x + 'px'; pnl.style.top = y + 'px';
  const tri = pnl.querySelector('.wtri'); tri.style.left = Math.max(10, Math.min(pr.width - 30, r.left + r.width / 2 - x - 10)) + 'px'; tri.classList.toggle('up', below);
  animIn(pnl, 'pop');
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!e.target.closest('.wantpanel')) { hideWant(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
}
// compatibilidad con el resto del código
function openPalette(ctx) { if (ctx) return; SE.page = 'flow'; renderSBB(); }
function freshLet(st) { if (st && (st.t === 'let' || st.t === 'forVar') && SE) { const used = new Set(collectLocals(SE.list, new Set())); if (used.has(st.name)) { const base = st.t === 'forVar' ? 'i' : 'var'; let n = 1; while (used.has(base + n)) n++; st.name = base + n; } } return st; }
function insertStmt(st) {
  if (!SE) return;
  freshLet(st);
  let target = SE.sel && SE.sel.list ? SE.sel : { list: SE.list, idx: SE.list.length };
  const idx = Math.min(target.idx, target.list.length);
  target.list.splice(idx, 0, st);
  SE.sel = { list: target.list, idx: idx + 1 };
  commit(); renderScript();
}
// Datos: variables globales en un diálogo
function openVarsDialog() {
  const dlg = openDialog('Datos');
  const draw = () => {
    dlg.body.innerHTML = '';
    P.vars.forEach((v, i) => dlg.body.append(el('div', { class: 'vrow' },
      varNameIn(P, v, () => { commit(); if (SE) renderScript(); }),
      el('select', { title: 'Tipo', onchange: (e) => { v.type = e.target.value === 'número' ? undefined : e.target.value; v.value = v.type === 'texto' || v.type === 'lista' ? '' : 0; commit(); draw(); } }, ...['número', 'texto', 'lista'].map(t => el('option', { value: t, selected: (v.type || 'número') === t }, t))),
      el('input', { type: v.type ? 'text' : 'number', value: v.value == null ? '' : v.value, title: v.type === 'lista' ? 'Elementos separados por comas' : 'Valor inicial', placeholder: v.type === 'lista' ? 'a, b, c' : '', oninput: (e) => { v.value = v.type ? e.target.value : (parseFloat(e.target.value) || 0); commitSoon(); } }),
      el('button', { title: 'Mostrar en pantalla', onclick: () => { v.show = v.show === false; commit(); draw(); } }, icon(v.show === false ? 'eyeoff' : 'eye')),
      el('button', { onclick: () => { P.vars.splice(i, 1); commit(); draw(); } }, '✕'))));
    dlg.body.append(el('button', { class: 'addact', onclick: () => { let i = 1; while (P.vars.some(v => v.name === 'var' + i)) i++; P.vars.push({ name: 'var' + i, value: 0, show: true }); commit(); draw(); } }, '＋ variable global'));
  };
  draw();
}
function stmtPreview(st, scope) {
  const saved = SE.sel; SE.sel = null;
  const tmp = [clone(st)];
  const d = stmtEl(tmp[0], tmp, 0, scope, 0);
  SE.sel = saved;
  d.classList.add('preview');
  d.querySelectorAll('input,select,button').forEach(x => { x.disabled = true; x.tabIndex = -1; });
  d.querySelectorAll('.ins').forEach(x => x.remove());
  const w = el('div', { class: 'prevwrap' }); w.append(d); return w;
}
function exprPreview(ex) {
  const d = exprEl(clone(ex), 'any', { params: [], locals: [], asset: null }, () => { });
  d.classList.add('preview');
  d.querySelectorAll('input,select').forEach(x => { x.disabled = true; });
  d.querySelectorAll('.arr').forEach(x => x.remove());
  const w = el('span', { class: 'exwrap' }); w.append(d); return w;
}

function funcNamesFor(t, scope) { const a = t && t.e === 'self' ? scope.asset : null; const list = a ? (a.logics || []) : P.assets.flatMap(x => x.logics || []); return [...new Set(list.filter(l => l.trig === 'func' && l.fname).map(l => l.fname))]; }

// huesos (no se usan en 2D) y ajustes de luz que se pueden cambiar con bloques
function allBoneNames() { return []; }
const LIGHT_KEYS = [['rtx', 'Efectos RTX'], ['rt', 'Trazado de rayos real'], ['soft', 'Sombras suaves'], ['ao', 'Oclusión ambiental'], ['gi', 'Luz que rebota'], ['ssr', 'Reflejos'], ['bloom', 'Brillo (bloom)'], ['exposure', 'Exposición']];


// ===================== tipos de los valores (para no ofrecer lo que no cabe) =====================
function objParam(n) { return !/^(Valor|Mensaje|Nivel|resultado)/.test(String(n || '')); }
function exprType(ex) {
  if (!ex) return 'any';
  switch (ex.e) {
    case 'num': case 'rand': case 'math': case 'math2': case 'clamp': case 'mod': case 'len': case 'toNum': case 'chance_n': return 'num';
    case 'arith': return ex.a && ex.a.e === 'str' ? 'str' : 'num';
    case 'bool': case 'cmp': case 'and': case 'or': case 'not': case 'exists': case 'isTeam': case 'isAsset': case 'keyDown': case 'chance': return 'bool';
    case 'str': case 'toStr': case 'typeOf': return 'str';
    case 'color': return 'color';
    case 'self': case 'player': case 'obj': case 'none': return 'obj';
    case 'param': return objParam(ex.name) ? 'obj' : 'any';
    case 'list': case 'objList': return 'list';
    case 'cond': { const x = exprType(ex.a), y = exprType(ex.b); return x === y ? x : 'any'; }
    case 'pick': { const ts = [...new Set((ex.items || []).map(exprType))]; return ts.length === 1 ? ts[0] : 'any'; }
    case 'sysprop': { const d = SYS_PROPS.find(x => x[0] === ex.prop); return d ? d[2] : 'any'; }
    case 'prop': { const t = propType(ex.prop); return ['num', 'str', 'bool', 'color', 'obj'].includes(t) ? t : 'any'; }
    case 'call': { const r = FUNC_RET[ex.fn]; return r || 'any'; }
    case 'lfn': return ['len', 'index', 'sum', 'min', 'max', 'avg', 'count'].includes(ex.fn) ? 'num' : ex.fn === 'has' ? 'bool' : ex.fn === 'join' ? 'str' : ['rand', 'first', 'last'].includes(ex.fn) ? 'any' : 'list';
    case 'tfn': { if (ex.fn === 'split') return 'list'; const d = TEXT_FNS.find(x => x[0] === ex.fn); return d ? d[7] || 'str' : 'str'; }
  }
  return 'any';
}
// ¿se puede poner este valor en un hueco que pide "want"?
function itemOk(want, ex) {
  const t = exprType(ex);
  if (!want || want === 'any' || t === 'any') return true;
  if (want === 'bool') return t === 'bool';
  if (want === 'num') return t === 'num' || t === 'obj';
  if (want === 'obj') return t === 'obj';
  if (want === 'color') return t === 'color' || t === 'obj';
  if (want === 'list') return t === 'list';
  return t === 'str' || t === 'num' || t === 'obj';   // texto (y sonidos, recursos, escenas… que son texto)
}

// ===================== selección de varios bloques, portapapeles y bloques sueltos =====================
let SCLIP = null;   // { kind: 'stmts', data: [bloques] } | { kind: 'expr', data: valor }  (sirve entre scripts)
function seWorld(cx, cy) { const r = SE.ui.view.getBoundingClientRect(); return { x: (cx - r.left - SE.view.x) / SE.view.k, y: (cy - r.top - SE.view.y) / SE.view.k }; }
function refKey() { const r = SE.ref; return (r.kind === 'logic' ? 'L:' + r.id : 'C:' + r.comp + '.' + r.prop) + (r.sub ? '#' + r.sub : ''); }
function looseList(make) { const a = A(SE.assetId); if (!a) return []; if (!a.loose) { if (!make) return []; a.loose = {}; } const k = refKey(); if (!a.loose[k]) { if (!make) return []; a.loose[k] = []; } return a.loose[k]; }
function addLoose(stmts, expr, x, y) { const l = looseList(true); const it = { id: uid(), x: Math.round(x), y: Math.round(y) }; if (stmts) it.list = stmts; else it.expr = expr; l.push(it); return it; }
function pruneLoose() { const a = A(SE.assetId); if (!a || !a.loose) return; const k = refKey(), l = a.loose[k]; if (l) { for (let i = l.length - 1; i >= 0; i--) { const it = l[i]; if (it.list ? !it.list.length : !it.expr) l.splice(i, 1); } if (!l.length) delete a.loose[k]; } if (!Object.keys(a.loose).length) delete a.loose; }
function childLists(s) {
  const out = [];
  for (const k in s) { const v = s[k]; if (!Array.isArray(v)) continue;
    if (k === 'branches') v.forEach(b => { if (Array.isArray(b)) out.push(b); else if (b && Array.isArray(b.body)) out.push(b.body); });
    else if (k === 'body' || (v.length && v[0] && typeof v[0] === 'object' && typeof v[0].t === 'string')) out.push(v); }
  return out;
}
function walkStmts(fn) { const go = (list, under) => list.forEach(s => { const sel = SE.multi.has(s); fn(s, list, under); childLists(s).forEach(l => go(l, under || sel)); }); [SE.list].concat(looseList().filter(x => x.list).map(x => x.list)).forEach(l => go(l, false)); }
function selectedStmts() { const out = []; walkStmts((s, list, under) => { if (SE.multi.has(s) && !under) out.push({ s, list }); }); return out; }
function opsTargets(list, idx) { const s = list[idx]; return SE.multi.size && SE.multi.has(s) ? selectedStmts() : [{ s, list }]; }
function removeStmts(items) { items.forEach(({ s, list }) => { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); }); if (SE.sel && SE.sel.idx > SE.sel.list.length) SE.sel.idx = SE.sel.list.length; }
function toggleMulti(s) { if (SE.multi.has(s)) SE.multi.delete(s); else SE.multi.add(s); hideStmtMenu(); renderScript(); }
function findStmtEl(s) { let f = null; SE.ui.world.querySelectorAll('.sb').forEach(b => { if (b._list && b._list[b._idx] === s) f = b; }); return f; }
function copyStmts(items) { SCLIP = { kind: 'stmts', data: items.map(x => clone(x.s)) }; toast(items.length > 1 ? items.length + ' bloques copiados' : 'Copiado'); }
function dropStmts(items) { removeStmts(items); SE.multi.clear(); pruneLoose(); commit(); renderScript(); }
function dupStmts(items) { const last = items[items.length - 1], cl = items.map(x => clone(x.s)); last.list.splice(last.list.indexOf(last.s) + 1, 0, ...cl); SE.multi = new Set(cl); commit(); renderScript(); }
function pasteStmts(list, at) { if (!SCLIP || SCLIP.kind !== 'stmts') return; const add = SCLIP.data.map(x => clone(x)); at = Math.min(at, list.length); list.splice(at, 0, ...add); SE.multi = new Set(add); SE.sel = { list, idx: at + add.length }; commit(); renderScript(); }
// recuadro de selección (Mayús + arrastrar, o el botón "Seleccionar")
function marqMove(pan, e) { const x0 = Math.min(pan.sx, e.clientX), y0 = Math.min(pan.sy, e.clientY); Object.assign(pan.marq.style, { left: x0 + 'px', top: y0 + 'px', width: Math.abs(e.clientX - pan.sx) + 'px', height: Math.abs(e.clientY - pan.sy) + 'px' }); }
function marqEnd(pan, e) {
  const R = pan.marq.getBoundingClientRect(); pan.marq.remove();
  if (R.width < 6 && R.height < 6) { emptyTap(e); return; }
  if (!pan.add) SE.multi.clear();
  SE.ui.world.querySelectorAll('.sb').forEach(b => { if (!b._list) return; const r = b.querySelector('.sbl') ? b.querySelector('.sbl').getBoundingClientRect() : b.getBoundingClientRect();
    if (r.right > R.left && r.left < R.right && r.bottom > R.top && r.top < R.bottom) SE.multi.add(b._list[b._idx]); });
  // si se eligió un bloque y también los de adentro, basta con el de afuera
  renderScript(); if (SE.multi.size) toast(SE.multi.size + ' bloques seleccionados · clic derecho para copiar, cortar o borrar');
}
// mover un grupo suelto agarrándolo de su etiqueta
function attachLooseMove(grip, it, box) {
  let st = null;
  grip.addEventListener('pointerdown', (e) => { if (e.button === 2) return; e.stopPropagation(); hideStmtMenu(); hideWant(); grip.setPointerCapture(e.pointerId); st = { x: e.clientX, y: e.clientY, ox: it.x, oy: it.y }; });
  grip.addEventListener('pointermove', (e) => { if (!st) return; it.x = Math.round(st.ox + (e.clientX - st.x) / SE.view.k); it.y = Math.round(st.oy + (e.clientY - st.y) / SE.view.k); box.style.left = it.x + 'px'; box.style.top = it.y + 'px'; });
  const up = () => { if (!st) return; st = null; commit(); };
  grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  grip.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation();
    const del = () => { const l = looseList(); l.splice(l.indexOf(it), 1); pruneLoose(); commit(); renderScript(); };
    showYellowMenu(e.clientX, e.clientY, [
      ['copy', 'Copiar', () => { if (it.list) SCLIP = { kind: 'stmts', data: clone(it.list) }; else SCLIP = { kind: 'expr', data: clone(it.expr) }; toast('Copiado'); }],
      ['fuzhi', 'Duplicar', () => { const c = clone(it); c.id = uid(); c.x += 30; c.y += 30; looseList(true).push(c); commit(); renderScript(); }],
      ['closes', 'Borrar', del, 'del']]); });
}
// arrastrar un valor fuera de su hueco (queda suelto) o a otro hueco · clic derecho: copiar / cortar / pegar
function attachExprDrag(p, e, replace, want) {
  let lp = 0;
  p.addEventListener('pointerdown', (ev) => {
    if (ev.button === 2 || !SE || DRAG || !p.closest('.sedworld') || p.closest('.preview')) return;
    if (ev.target.closest('.xp') !== p || ev.target.closest('input,select,button,.mini')) return;
    ev.stopPropagation(); hideStmtMenu();
    const s0 = { clientX: ev.clientX, clientY: ev.clientY, id: ev.pointerId, copy: ev.ctrlKey || ev.metaKey };
    const take = () => { if (p._loose) { const l = looseList(); const i = l.indexOf(p._loose); if (i >= 0) l.splice(i, 1); } else replace(defaultExpr(want === 'any' ? 'num' : want)); };
    const mv = (m) => { if (m.pointerId !== s0.id) return; if (Math.hypot(m.clientX - s0.clientX, m.clientY - s0.clientY) > 8) { off(); p._dragged = true; startDrag(m, p, { kind: 'expr', data: e, srcXp: p, take, copy: s0.copy || m.ctrlKey }, s0); } };
    const off = () => { clearTimeout(lp); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
    if (ev.pointerType === 'touch') lp = setTimeout(() => { off(); p._dragged = true; exprMenu(p, e, replace, want, ev.clientX, ev.clientY); }, 600);
  });
  p.addEventListener('contextmenu', (ev) => { if (!SE || !p.closest('.sedworld')) return; ev.preventDefault(); ev.stopPropagation(); exprMenu(p, e, replace, want, ev.clientX, ev.clientY); });
}
function exprMenu(p, e, replace, want, cx, cy) {
  hideWant();
  const reset = () => { if (p._loose) { const l = looseList(); l.splice(l.indexOf(p._loose), 1); pruneLoose(); commit(); renderScript(); } else replace(defaultExpr(want === 'any' ? 'num' : want)); };
  const acts = [['copy', 'Copiar valor', () => { SCLIP = { kind: 'expr', data: clone(e) }; toast('Valor copiado'); }],
    ['x', 'Cortar valor', () => { SCLIP = { kind: 'expr', data: clone(e) }; reset(); }]];
  if (SCLIP && SCLIP.kind === 'expr' && itemOk(want, SCLIP.data)) acts.push(['paste', 'Pegar valor', () => replace(coerceExpr(clone(SCLIP.data), want, p._propHint))]);
  if (!p._loose) acts.push(['grip', 'Sacar (suelto)', () => { const r = p.getBoundingClientRect(), w = seWorld(r.right + 20, r.top - 10); addLoose(null, clone(e), w.x, w.y); replace(defaultExpr(want === 'any' ? 'num' : want)); }]);
  acts.push(['closes', p._loose ? 'Borrar' : 'Vaciar hueco', reset, 'del']);
  showYellowMenu(cx, cy, acts);
}
// teclado: Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D / Supr / Ctrl+A / Ctrl+Z
window.addEventListener('keydown', (e) => {
  if (!SE || document.querySelector('.dlgback') || /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
  const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
  const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === 'Escape' && (SE.multi.size || document.querySelector('.esmenu'))) { done(); hideStmtMenu(); SE.multi.clear(); renderScript(); return; }
  if (c && k === 'z') { done(); e.shiftKey ? redo() : undo(); SE.multi.clear(); renderScript(); return; }
  if (c && k === 'y') { done(); redo(); SE.multi.clear(); renderScript(); return; }
  if (c && k === 'a') { done(); SE.multi = new Set(SE.list); renderScript(); return; }
  if (c && k === 'v' && SCLIP && SCLIP.kind === 'stmts') { done(); const t = SE.sel && SE.sel.list ? SE.sel : { list: SE.list, idx: SE.list.length }; pasteStmts(t.list, t.idx); return; }
  if (!SE.multi.size) return;
  const items = selectedStmts(); if (!items.length) return;
  if (c && k === 'c') { done(); copyStmts(items); }
  else if (c && k === 'x') { done(); copyStmts(items); dropStmts(items); }
  else if (c && k === 'd') { done(); dupStmts(items); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { done(); dropStmts(items); }
}, true);
// el menú amarillo de bloques se cierra al tocar cualquier otra cosa (antes se quedaba pegado, incluso al jugar)
document.addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('.esmenu')) hideStmtMenu(); }, true);

// copia este script como JSON para pegarlo en Unity (paquete Forja Bloques: "Pegar desde Forja")
function copyForUnity() {
  if (!SE) return; const a = A(SE.assetId); let data;
  if (SE.ref.kind === 'logic') { const lg = (a.logics || []).find(l => l.id === SE.ref.id); if (!lg) return; data = Object.assign({}, lg); data.body = clone(lg.body); delete data.id; }
  else data = clone(SE.list);
  const txt = JSON.stringify(data);
  const done = () => toast('✓ Copiado. En Unity: ventana Bloques Forja → "Pegar desde Forja"');
  const fallback = () => { const t = document.createElement('textarea'); t.value = txt; document.body.append(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('No se pudo copiar'); } t.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
}
