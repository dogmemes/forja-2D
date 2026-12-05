// Forja 2D — editor de imágenes a resolución completa (para PNG/JPG/GIF importados)
// y lector de GIF animados (cada cuadro del GIF se vuelve un cuadro de la animación).
'use strict';

// ---------- GIF animado → lista de cuadros (dataURL) y fps ----------
async function gifToFrames(dataUrl) {
  const bin = atob(dataUrl.split(',')[1]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  try { return decodeGif(bytes); }
  catch (e) {
    if (typeof ImageDecoder !== 'undefined') {
      const dec = new ImageDecoder({ data: bytes, type: 'image/gif' }); await dec.tracks.ready;
      const n = dec.tracks.selectedTrack.frameCount, out = []; let dur = 0;
      for (let i = 0; i < n; i++) { const { image } = await dec.decode({ frameIndex: i }); const c = document.createElement('canvas'); c.width = image.displayWidth; c.height = image.displayHeight; c.getContext('2d').drawImage(image, 0, 0); dur += (image.duration || 100000) / 1000; out.push(c.toDataURL('image/png')); image.close(); }
      return { frames: out, fps: Math.max(1, Math.round(n / Math.max(0.01, dur / 1000))) };
    }
    throw e;
  }
}
// lector de GIF propio (LZW), con transparencia y modos de borrado
function decodeGif(b) {
  let p = 0; const u8 = () => b[p++], u16 = () => { const v = b[p] | (b[p + 1] << 8); p += 2; return v; };
  const sig = String.fromCharCode(b[0], b[1], b[2]); if (sig !== 'GIF') throw new Error('No es un GIF');
  p = 6; const W = u16(), H = u16(), f = u8(); u8(); u8();
  let gct = null; if (f & 0x80) { const n = 1 << ((f & 7) + 1); gct = b.subarray(p, p + n * 3); p += n * 3; }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const g = canvas.getContext('2d');
  let frame = g.createImageData(W, H), gce = { delay: 10, trans: -1, disp: 0 }; const out = []; let totalDelay = 0;
  const readSub = () => { const parts = []; let n; while ((n = u8()) !== 0) { parts.push(b.subarray(p, p + n)); p += n; } let len = 0; parts.forEach(x => len += x.length); const r = new Uint8Array(len); let o = 0; parts.forEach(x => { r.set(x, o); o += x.length; }); return r; };
  while (p < b.length) {
    const t = u8();
    if (t === 0x3B) break;
    if (t === 0x21) { const l = u8(); if (l === 0xF9) { u8(); const pf = u8(); gce = { disp: (pf >> 2) & 7, delay: u16(), trans: (pf & 1) ? u8() : (u8(), -1) }; u8(); } else readSub(); continue; }
    if (t !== 0x2C) throw new Error('GIF dañado');
    const x0 = u16(), y0 = u16(), w = u16(), h = u16(), lf = u8(); let ct = gct;
    if (lf & 0x80) { const n = 1 << ((lf & 7) + 1); ct = b.subarray(p, p + n * 3); p += n * 3; }
    const inter = !!(lf & 0x40), minCode = u8(), data = readSub();
    // LZW
    const px = new Uint8Array(w * h); let clear = 1 << minCode, eoi = clear + 1, size = minCode + 1, mask = (1 << size) - 1, next = eoi + 1, old = -1;
    const pre = new Int32Array(4096), suf = new Uint8Array(4096), stack = new Uint8Array(4097); let bits = 0, acc = 0, di = 0, o = 0, first = 0;
    for (let i = 0; i < clear; i++) suf[i] = i;
    while (o < w * h) {
      while (bits < size) { if (di >= data.length) break; acc |= data[di++] << bits; bits += 8; }
      if (bits < size) break;
      const code = acc & mask; acc >>= size; bits -= size;
      if (code === clear) { size = minCode + 1; mask = (1 << size) - 1; next = eoi + 1; old = -1; continue; }
      if (code === eoi) break;
      if (old === -1) { px[o++] = suf[code]; old = first = code; continue; }
      let c = code, sp = 0;
      if (c >= next) { stack[sp++] = first; c = old; }
      while (c > clear) { stack[sp++] = suf[c]; c = pre[c]; }
      first = suf[c]; stack[sp++] = first;
      while (sp > 0 && o < w * h) px[o++] = stack[--sp];
      if (next < 4096) { pre[next] = old; suf[next] = first; next++; if (next > mask && size < 12) { size++; mask = (1 << size) - 1; } }
      old = code;
    }
    const prev = gce.disp === 3 ? new Uint8ClampedArray(frame.data) : null;
    const rows = []; if (inter) { for (let y = 0; y < h; y += 8) rows.push(y); for (let y = 4; y < h; y += 8) rows.push(y); for (let y = 2; y < h; y += 4) rows.push(y); for (let y = 1; y < h; y += 2) rows.push(y); } else for (let y = 0; y < h; y++) rows.push(y);
    for (let r = 0; r < h; r++) { const yy = rows[r] + y0; if (yy >= H) continue; for (let x = 0; x < w; x++) { const ci = px[r * w + x], xx = x + x0; if (ci === gce.trans || xx >= W || !ct) continue; const k = (yy * W + xx) * 4; frame.data[k] = ct[ci * 3]; frame.data[k + 1] = ct[ci * 3 + 1]; frame.data[k + 2] = ct[ci * 3 + 2]; frame.data[k + 3] = 255; } }
    g.putImageData(frame, 0, 0); out.push(canvas.toDataURL('image/png')); totalDelay += (gce.delay || 10);
    if (gce.disp === 2) { for (let yy = y0; yy < Math.min(H, y0 + h); yy++) for (let xx = x0; xx < Math.min(W, x0 + w); xx++) frame.data.fill(0, (yy * W + xx) * 4, (yy * W + xx) * 4 + 4); }
    else if (gce.disp === 3 && prev) frame.data.set(prev);
    gce = { delay: 10, trans: -1, disp: 0 };
  }
  if (!out.length) throw new Error('GIF sin cuadros');
  return { frames: out, fps: Math.max(1, Math.min(60, Math.round(out.length / Math.max(0.01, totalDelay / 100)))) };
}
function pickGif(cb) {
  pickFile('image/gif', async (src) => { try { toast('Leyendo GIF…'); const r = await gifToFrames(src); toast('✓ ' + r.frames.length + ' cuadros'); cb(r); } catch (e) { toast('No se pudo leer el GIF: ' + e.message); } }, true);
}

// ---------- editor de imagen ----------
const IE = { tool: 'lapiz', size: 2, color: '#000000', soft: false, tol: 24 };
function editImage(src, onSave, title) {
  const root = el('div', { class: 'imged' }); document.body.append(root);
  const im = new Image();
  im.onload = () => start(im);
  im.onerror = () => { root.remove(); toast('No se pudo abrir la imagen'); };
  im.src = Forja.resolveSrc(src);
  function start(img) {
    const W = img.naturalWidth || 32, H = img.naturalHeight || 32;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const hist = [g.getImageData(0, 0, W, H)]; let hi = 0;
    const snap = () => { hist.splice(hi + 1); hist.push(g.getImageData(0, 0, W, H)); if (hist.length > 40) hist.shift(); hi = hist.length - 1; };
    const view = el('canvas', { class: 'iecv' }); const vg = view.getContext('2d');
    let V = null; // { k, x, y }
    const fit = () => { const r = wrap.getBoundingClientRect(); const k = Math.max(0.05, Math.min(r.width / W, r.height / H) * 0.9); V = { k, x: (r.width - W * k) / 2, y: (r.height - H * k) / 2 }; };
    const draw = () => {
      const r = wrap.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, COARSE ? 2 : 3);
      if (view.width !== Math.round(r.width * dpr)) { view.width = Math.round(r.width * dpr); view.height = Math.round(r.height * dpr); }
      if (!V) fit();
      vg.setTransform(dpr, 0, 0, dpr, 0, 0); vg.clearRect(0, 0, r.width, r.height);
      vg.save(); vg.translate(V.x, V.y); vg.scale(V.k, V.k);
      vg.fillStyle = '#ffffff'; vg.fillRect(0, 0, W, H); vg.fillStyle = '#d8d8d8'; const cs = Math.max(4, Math.round(8 / V.k * 4)); for (let y = 0; y < H; y += cs) for (let x = (y / cs) % 2 ? cs : 0; x < W; x += cs * 2) vg.fillRect(x, y, Math.min(cs, W - x), Math.min(cs, H - y));
      vg.imageSmoothingEnabled = V.k < 1; vg.drawImage(cv, 0, 0);
      if (V.k >= 8) { vg.strokeStyle = 'rgba(0,0,0,.12)'; vg.lineWidth = 1 / V.k; vg.beginPath(); for (let x = 1; x < W; x++) { vg.moveTo(x, 0); vg.lineTo(x, H); } for (let y = 1; y < H; y++) { vg.moveTo(0, y); vg.lineTo(W, y); } vg.stroke(); }
      vg.restore(); vg.strokeStyle = '#00abff'; vg.lineWidth = 2; vg.strokeRect(V.x - 1, V.y - 1, W * V.k + 2, H * V.k + 2);
    };
    const toImg = (e) => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left - V.x) / V.k, y: (e.clientY - r.top - V.y) / V.k }; };
    const hex = (c) => { const v = parseInt(c.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
    const stamp = (x, y) => {
      const s = IE.size;
      if (IE.soft) { g.save(); if (IE.tool === 'goma') g.globalCompositeOperation = 'destination-out'; g.fillStyle = IE.color; g.beginPath(); g.arc(x, y, s / 2, 0, Math.PI * 2); g.fill(); g.restore(); return; }
      const x0 = Math.floor(x - (s - 1) / 2), y0 = Math.floor(y - (s - 1) / 2);
      if (IE.tool === 'goma') g.clearRect(x0, y0, s, s); else { g.fillStyle = IE.color; g.fillRect(x0, y0, s, s); }
    };
    const line = (a, b) => { const d = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)), n = Math.max(1, Math.ceil(d / Math.max(0.5, IE.size / 3))); for (let i = 0; i <= n; i++) stamp(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n); };
    const fill = (x, y) => {
      x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= W || y >= H) return;
      const id = g.getImageData(0, 0, W, H), d = id.data, i0 = (y * W + x) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], [r, gg, bb] = hex(IE.color), tol = IE.tol;
      const same = (k) => Math.abs(d[k] - t[0]) <= tol && Math.abs(d[k + 1] - t[1]) <= tol && Math.abs(d[k + 2] - t[2]) <= tol && Math.abs(d[k + 3] - t[3]) <= tol;
      if (t[0] === r && t[1] === gg && t[2] === bb && t[3] === 255) return;
      const seen = new Uint8Array(W * H), st = [y * W + x];
      while (st.length) { const j = st.pop(); if (seen[j]) continue; seen[j] = 1; const k = j * 4; if (!same(k)) continue; d[k] = r; d[k + 1] = gg; d[k + 2] = bb; d[k + 3] = 255; const jx = j % W;
        if (jx > 0) st.push(j - 1); if (jx < W - 1) st.push(j + 1); if (j >= W) st.push(j - W); if (j < W * (H - 1)) st.push(j + W); }
      g.putImageData(id, 0, 0);
    };
    // ---- interfaz ----
    const wrap = el('div', { class: 'iewrap' }, view);
    const tbtn = (k, ic, t) => el('button', { class: 'sq' + (IE.tool === k ? ' on' : ''), title: t, onclick: () => { IE.tool = k; renderTools(); } }, icon(ic));
    const tools = el('div', { class: 'ietools' });
    const renderTools = () => {
      tools.innerHTML = '';
      tools.append(tbtn('lapiz', 'pencil', 'Lápiz'), tbtn('goma', 'eraser', 'Goma'), tbtn('cubeta', 'bucket', 'Cubeta'), tbtn('gotero', 'dropper', 'Gotero'), tbtn('mano', 'hand', 'Mover la vista'),
        el('label', { class: 'ierow' }, 'Tamaño ', el('input', { type: 'range', min: 1, max: Math.max(8, Math.round(Math.max(W, H) / 4)), value: IE.size, oninput: (e) => { IE.size = +e.target.value; sz.textContent = IE.size + ' px'; } }), sz),
        el('label', { class: 'ierow' }, el('input', { type: 'checkbox', checked: IE.soft, onchange: (e) => IE.soft = e.target.checked }), ' Pincel suave (para imágenes HD)'),
        el('label', { class: 'ierow' }, 'Color ', el('input', { type: 'color', value: IE.color, oninput: (e) => IE.color = e.target.value })),
        el('div', { class: 'palette' }, ...PALETTE.map(c => el('div', { class: IE.color === c ? 'on' : '', style: 'background:' + c, onclick: () => { IE.color = c; if (IE.tool !== 'cubeta') IE.tool = 'lapiz'; renderTools(); } }))));
    };
    const sz = el('span', {}, IE.size + ' px');
    renderTools();
    const transform = (fn) => { const c2 = document.createElement('canvas'); fn(c2); cv.width = c2.width; cv.height = c2.height; g.drawImage(c2, 0, 0); snap(); V = null; draw(); };
    const side = el('div', { class: 'ieside' },
      el('b', {}, W + ' × ' + H + ' px'),
      el('button', { onclick: () => { if (hi > 0) { hi--; g.putImageData(hist[hi], 0, 0); draw(); } } }, '↶ Deshacer'),
      el('button', { onclick: () => { if (hi < hist.length - 1) { hi++; g.putImageData(hist[hi], 0, 0); draw(); } } }, '↷ Rehacer'),
      el('button', { onclick: () => transform((c) => { c.width = cv.width; c.height = cv.height; const q = c.getContext('2d'); q.translate(c.width, 0); q.scale(-1, 1); q.drawImage(cv, 0, 0); }) }, '⇋ Voltear'),
      el('button', { onclick: () => transform((c) => { c.width = cv.height; c.height = cv.width; const q = c.getContext('2d'); q.translate(c.width, 0); q.rotate(Math.PI / 2); q.drawImage(cv, 0, 0); }) }, '⟳ Girar 90°'),
      el('button', { onclick: () => askText('Nuevo tamaño (ancho × alto, en píxeles)', cv.width + 'x' + cv.height, (t) => { const m = String(t).match(/(\d+)\D+(\d+)/); if (!m) return; const nw = Math.max(1, Math.min(8192, +m[1])), nh = Math.max(1, Math.min(8192, +m[2])); transform((c) => { c.width = nw; c.height = nh; const q = c.getContext('2d'); q.imageSmoothingEnabled = nw < cv.width; q.drawImage(cv, 0, 0, nw, nh); }); }) }, '⤢ Cambiar tamaño'),
      el('button', { onclick: () => { const d = g.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1; for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } if (x1 < 0) return; transform((c) => { c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(cv, -x0, -y0); }); } }, '✂ Recortar lo transparente'),
      el('button', { onclick: () => { const k = prompt ? null : null; askText('Color a volver transparente (por ejemplo #ffffff)', '#ffffff', (c) => { const [r, gg, bb] = hex(c.trim().startsWith('#') ? c.trim() : '#' + c.trim()); const id = g.getImageData(0, 0, cv.width, cv.height), d = id.data; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) < 30 && Math.abs(d[i + 1] - gg) < 30 && Math.abs(d[i + 2] - bb) < 30) d[i + 3] = 0; g.putImageData(id, 0, 0); snap(); draw(); }); void k; } }, '◌ Quitar fondo de un color'),
      el('label', { class: 'ierow' }, 'Tolerancia cubeta ', el('input', { type: 'range', min: 0, max: 128, value: IE.tol, oninput: (e) => IE.tol = +e.target.value })),
      el('p', { class: 'note' }, 'Rueda o dos dedos: zoom. Clic derecho o la mano: mover la vista.'));
    root.append(el('div', { class: 'ptop' }, el('button', { class: 'pill', onclick: () => { onSave(cv.toDataURL('image/png')); close(); } }, 'Guardar'), el('div', { class: 'ttl' }, title || 'Editar imagen'),
      el('button', { class: 'pill', style: 'background:#3a3a3e;color:#fff', onclick: () => confirmDlg('¿Salir sin guardar los cambios?', close, 'Salir') }, 'Cancelar')),
      el('div', { class: 'iemain' }, tools, wrap, side));
    const close = () => { window.removeEventListener('resize', draw); root.remove(); };
    window.addEventListener('resize', draw);
    // ---- entrada ----
    const pts = new Map(); let op = null;
    view.addEventListener('pointerdown', (e) => {
      view.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b2] = [...pts.values()]; op = { pinch: true, d: Math.hypot(a.x - b2.x, a.y - b2.y), k: V.k, vx: V.x, vy: V.y, mx: (a.x + b2.x) / 2 - view.getBoundingClientRect().left, my: (a.y + b2.y) / 2 - view.getBoundingClientRect().top }; return; }
      if (e.button === 2 || e.button === 1 || IE.tool === 'mano') { op = { pan: true, sx: e.clientX, sy: e.clientY, vx: V.x, vy: V.y }; return; }
      const p = toImg(e);
      if (IE.tool === 'gotero') { const d = g.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data; if (d[3]) { IE.color = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); IE.tool = 'lapiz'; renderTools(); } return; }
      if (IE.tool === 'cubeta') { fill(p.x, p.y); snap(); draw(); return; }
      op = { paint: true, last: p }; stamp(p.x, p.y); draw();
    });
    view.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !op) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (op.pinch && pts.size >= 2) { const [a, b2] = [...pts.values()]; const k = Math.max(0.02, Math.min(80, op.k * Math.hypot(a.x - b2.x, a.y - b2.y) / op.d)); V.x = op.mx - (op.mx - op.vx) * k / op.k; V.y = op.my - (op.my - op.vy) * k / op.k; V.k = k; draw(); return; }
      if (op.pan) { V.x = op.vx + e.clientX - op.sx; V.y = op.vy + e.clientY - op.sy; draw(); return; }
      if (op.paint) { const p = toImg(e); line(op.last, p); op.last = p; draw(); }
    });
    const up = (e) => { pts.delete(e.pointerId); if (!pts.size) { if (op && op.paint) snap(); op = null; } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; const k = Math.max(0.02, Math.min(80, V.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); V.x = mx - (mx - V.x) * k / V.k; V.y = my - (my - V.y) * k / V.k; V.k = k; draw(); }, { passive: false });
    requestAnimationFrame(draw);
  }
}
