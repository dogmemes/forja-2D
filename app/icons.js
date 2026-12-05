// Forja 2D - iconos originales (SVG) con contorno negro grueso
const ICONS = (() => {
  const K = 'stroke="#000" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
  const svg = (body) => `<svg viewBox="0 0 24 24" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  return {
    back: svg(`<path d="M20 12H6M11 6l-6 6 6 6" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 12H6M11 6l-6 6 6 6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
    hand: svg(`<path d="M7 13V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V11.5V8.5a1.5 1.5 0 0 1 3 0V15c0 4-2.6 6.5-6.5 6.5c-3 0-4.4-1.4-6-3.6L4.3 14.6a1.5 1.5 0 0 1 2.4-1.7Z" fill="#ffd166" ${K}/>`),
    eraser: svg(`<path d="M3 15.5l8.5-8.5l7 4l-8.5 8.5Z" fill="#f6bb92" ${K}/><path d="M3 15.5l7 4v2.2l-7-4Z" fill="#c4683c" ${K}/><path d="M10 19.5l8.5-8.5v2.2L10 21.7Z" fill="#a8532d" ${K}/>`),
    undo: svg(`<path d="M9 7H15a5 5 0 0 1 0 10H8" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/><path d="M9 7H15a5 5 0 0 1 0 10H8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M10 2.5L4.5 7L10 11.5Z" fill="#fff" ${K}/>`),
    redo: svg(`<path d="M15 7H9a5 5 0 0 0 0 10h7" fill="none" stroke="#000" stroke-width="5.5" stroke-linecap="round"/><path d="M15 7H9a5 5 0 0 0 0 10h7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M14 2.5L19.5 7L14 11.5Z" fill="#fff" ${K}/>`),
    play: svg(`<path d="M7 4.5l13 7.5l-13 7.5Z" fill="#0b3d22" stroke="#0b3d22" stroke-width="2" stroke-linejoin="round"/>`),
    gear: svg(`<path d="M10.3 2.5h3.4l.5 2.6l1.9.8l2.2-1.5l2.4 2.4l-1.5 2.2l.8 1.9l2.5.5v3.4l-2.5.5l-.8 1.9l1.5 2.2l-2.4 2.4l-2.2-1.5l-1.9.8l-.5 2.6h-3.4l-.5-2.6l-1.9-.8l-2.2 1.5l-2.4-2.4l1.5-2.2l-.8-1.9l-2.5-.5v-3.4l2.5-.5l.8-1.9l-1.5-2.2l2.4-2.4l2.2 1.5l1.9-.8Z" fill="#000"/><circle cx="12" cy="12" r="3.3" fill="#1aa7ff"/>`),
    pencil: svg(`<path d="M4 20l1.2-4.8L16 4.4l3.6 3.6L8.8 18.8Z" fill="#ffd43b" ${K}/><path d="M16 4.4l1.6-1.6a1.5 1.5 0 0 1 2.1 0l1.5 1.5a1.5 1.5 0 0 1 0 2.1L19.6 8Z" fill="#ff7aa2" ${K}/><path d="M4 20l1.2-4.8l3.6 3.6Z" fill="#f6d3a8" ${K}/><path d="M4 20l.5-2l1.5 1.5Z" fill="#000"/><path d="M14.2 6.2l3.6 3.6" ${K}/>`),
    close: svg(`<path d="M6 6l12 12M18 6L6 18" stroke="#000" stroke-width="6" stroke-linecap="round"/><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`),
    plus: svg(`<path d="M12 4v16M4 12h16" stroke="#000" stroke-width="3.6" stroke-linecap="round"/>`),
    trash: svg(`<path d="M5.5 7h13l-1.2 13.5H6.7Z" fill="#ff6b6b" ${K}/><path d="M3.5 7h17M9 7V4h6v3" fill="none" ${K}/><path d="M10 10.5v7M14 10.5v7" ${K}/>`),
    copy: svg(`<rect x="8" y="8" width="12" height="12" rx="2.5" fill="#7ff7c4" ${K}/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" fill="none" ${K}/>`),
    flip: svg(`<path d="M11 4v16L3.5 18Z" fill="#fff" ${K}/><path d="M13 4v16l7.5-2Z" fill="#6fb8ff" ${K}/>`),
    brush: svg(`<path d="M14 3l7 7l-6.5 3.5l-4-4Z" fill="#6fb8ff" ${K}/><path d="M10.5 9.5l4 4l-1.5 1.5l-4-4Z" fill="#c8c8d0" ${K}/><path d="M9 11c-3 0-5 2-5 5c0 2-1 3.5-1.5 4.5c4 .5 9-1 10.5-5Z" fill="#ff9f43" ${K}/>`),
    mirror: svg(`<path d="M12 3v18" stroke="#000" stroke-width="2.2" stroke-dasharray="2 2"/><path d="M9.5 6L3.5 12l6 6Z" fill="#ffd43b" ${K}/><path d="M14.5 6l6 6l-6 6Z" fill="#ffd43b" ${K}/>`),
    bucket: svg(`<path d="M4 10l7-7l8 8l-7 7Z" fill="#c8c8d0" ${K}/><path d="M4 10h15" ${K}/><path d="M19 11c1.5 2.2 2.2 3.6 2.2 4.8a2.2 2.2 0 0 1-4.4 0c0-1.2.7-2.6 2.2-4.8Z" fill="#29adff" ${K}/>`),
    dropper: svg(`<path d="M15.5 3.5a2.8 2.8 0 0 1 4 4l-2.3 2.3l-4-4Z" fill="#555" ${K}/><path d="M13.2 5.8l4 4L8 19l-3.5 1l1-3.5Z" fill="#9fe0f5" ${K}/>`),
    check: svg(`<path d="M4.5 12.5l5 5l10-11" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 12.5l5 5l10-11" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
    more: svg(`<circle cx="12" cy="5" r="2.2" fill="#c8c8d0"/><circle cx="12" cy="12" r="2.2" fill="#c8c8d0"/><circle cx="12" cy="19" r="2.2" fill="#c8c8d0"/>`),
    image: svg(`<rect x="3" y="4.5" width="18" height="15" rx="2.5" fill="#4fe0fa" ${K}/><path d="M3.5 17l5-5.5l4 4l3-3l5 4.5V18a1.5 1.5 0 0 1-1.5 1.5h-14Z" fill="#5ccf4a" ${K}/><circle cx="16" cy="9" r="1.8" fill="#ffd43b" ${K}/>`),
    folder: svg(`<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z" fill="#ffd166" ${K}/>`),
    save: svg(`<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H16l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5Z" fill="#6fb8ff" ${K}/><rect x="7.5" y="4" width="8" height="5" fill="#fff" ${K}/><rect x="7" y="13" width="10" height="7" fill="#fff" ${K}/>`),
    box: svg(`<path d="M3.5 8L12 4l8.5 4v9L12 21l-8.5-4Z" fill="#d79b58" ${K}/><path d="M3.5 8L12 12l8.5-4M12 12v9" fill="none" ${K}/>`),
    star: svg(`<path d="M12 3l2.7 5.6l6.1.8l-4.5 4.2l1.1 6.1L12 16.8l-5.4 2.9l1.1-6.1L3.2 9.4l6.1-.8Z" fill="#ffd43b" ${K}/>`),
    eye: svg(`<path d="M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.5 12 2.5 12Z" fill="#fff" ${K}/><circle cx="12" cy="12" r="3" fill="#000"/>`),
    eyeoff: svg(`<path d="M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.5 12 2.5 12Z" fill="#777" ${K}/><path d="M4 20L20 4" stroke="#000" stroke-width="2.6" stroke-linecap="round"/>`),
    up: svg(`<path d="M12 5l7 9H5Z" fill="#fff" ${K}/>`),
    down: svg(`<path d="M12 19l7-9H5Z" fill="#fff" ${K}/>`)
  };
})();
function icon(name, cls) {
  const s = document.createElement('span');
  s.className = 'ic' + (cls ? ' ' + cls : '');
  const BIG = (typeof FORJA_BIG_ICONS !== 'undefined') ? FORJA_BIG_ICONS : null;
  if (BIG && BIG[name]) { const im = document.createElement('img'); im.src = BIG[name]; im.alt = ''; im.draggable = false; s.classList.add('jl', 'jl-' + name); s.append(im); }
  else s.innerHTML = ICONS[name === 'redo' && !ICONS.redo ? 'undo' : name] || '';
  return s;
}
// icono de interfaz teñido de un color: jic('set','#000'); los de FORJA_UI_IMG ya traen sus colores
function jic(name, color, cls) {
  const s = document.createElement('span'); s.className = 'jic' + (cls ? ' ' + cls : '');
  if (typeof FORJA_UI_IMG !== 'undefined' && FORJA_UI_IMG[name]) { const im = document.createElement('img'); im.src = FORJA_UI_IMG[name]; im.alt = ''; im.draggable = false; s.append(im); return s; }
  const m = (typeof FORJA_UI_MASK !== 'undefined' && FORJA_UI_MASK[name]) || '';
  s.style.webkitMaskImage = s.style.maskImage = `url("${m}")`; s.style.background = color || '#000';
  return s;
}

// ---------- piezas comunes de la interfaz ----------
function jbtn(ic, label, onclick, cls) { return _el('button', { class: 'jbtn' + (cls ? ' ' + cls : ''), title: label, onclick }, jic(ic, '#000'), _el('span', {}, label)); }
function jback(onclick, title) { return _el('button', { class: 'jback', title: title || 'Volver', onclick }, jic('exit', '#000')); }
function jcol(...b) { return _el('div', { class: 'jcol' }, ...b); }

function _el(tag, attrs, ...kids) { const n = document.createElement(tag); for (const k in attrs) { if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]); } kids.forEach(c => c != null && n.append(c)); return n; }
