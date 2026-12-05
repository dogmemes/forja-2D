// Forja 2D — exportar a Windows con el motor nativo (C++).
// Prepara el juego (dibujos ya cortados en texturas RGBA y sonidos en PCM) y lo mete dentro de un solo .exe.
'use strict';
async function buildNativePack(p0, opts) {
  const p = pruneProject(p0);
  // capas de tiles con colisión: se funden con la capa principal (igual que el motor del editor)
  p.scenes = (p.scenes || []).map(sc => { const ls = sc.layers || []; if (!ls.some(l => l.solid)) return sc; const t = Object.assign({}, sc.tiles); ls.forEach(l => { if (l.solid) for (const k in l.tiles) if (!t[k]) t[k] = l.tiles[k]; }); return Object.assign({}, sc, { tiles: t, layers: ls.filter(l => !l.solid) }); });
  const parts = [], textures = [], texKey = new Map(); let off = 0;
  const push = (u8) => { const o = off; parts.push(u8); off += u8.length; return o; };
  const imgs = new Map();
  const loadImg = (src) => { src = Forja.resolveSrc(src); if (!src) return Promise.resolve(null); if (imgs.has(src)) return imgs.get(src);
    const pr = new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; setTimeout(() => ok(im.complete && im.naturalWidth ? im : null), 8000); }); imgs.set(src, pr); return pr; };
  const MAXT = 2048;
  function addCanvas(key, cv, smooth) {
    if (texKey.has(key)) return texKey.get(key);
    let w = cv.width, h = cv.height;
    if (w > MAXT || h > MAXT) { const k = MAXT / Math.max(w, h), c2 = document.createElement('canvas'); c2.width = Math.max(1, Math.round(w * k)); c2.height = Math.max(1, Math.round(h * k)); const g = c2.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(cv, 0, 0, c2.width, c2.height); cv = c2; w = c2.width; h = c2.height; }
    const d = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const i = textures.length; textures.push({ w, h, o: push(new Uint8Array(d.buffer.slice(0))), smooth: !!smooth }); texKey.set(key, i); return i;
  }
  const pxTex = (px, size) => { if (!px || !px.length) return -1; const key = 'px:' + (size || 0) + ':' + px.join(','); if (texKey.has(key)) return texKey.get(key); const c = Forja.spriteCanvas(px, size); if (!c) return -1; return addCanvas(key, c, false); };
  const smoothFor = (a, src, im) => a.smooth === 'si' || (a.smooth !== 'no' && (!!a.sheet || !String(src).startsWith('data:image/png') || (im.naturalWidth || 0) > a.w * 1.5));
  async function imgTex(a, src, crop) {
    const im = await loadImg(src); if (!im || !im.naturalWidth) return -1;
    const key = 'im:' + src.length + ':' + src.slice(0, 64) + src.slice(-64) + (crop ? ':' + crop.join(',') : '');
    if (texKey.has(key)) return texKey.get(key);
    const c = document.createElement('canvas'), [sx, sy, sw, sh] = crop || [0, 0, im.naturalWidth, im.naturalHeight];
    c.width = Math.max(1, Math.round(sw)); c.height = Math.max(1, Math.round(sh)); c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return addCanvas(key, c, smoothFor(a, src, im));
  }
  // marco de una hoja de sprites: abajo y al centro, a escala del cuadro más grande (como en el editor)
  function sheetDest(a, r) { let mw = 0, mh = 0; for (const q of a.sheet) { if (q[2] > mw) mw = q[2]; if (q[3] > mh) mh = q[3]; } const dw = r[2] / mw, dh = r[3] / mh; return [0.5 - dw / 2, 1 - dh, 0.5 + dw / 2, 1]; }
  const vis = {};
  for (const a of p.assets) {
    const v = { main: { fps: a.fps == null ? 6 : a.fps, f: [] }, anims: [] };
    if (a.frames && a.frames.length) { v.main.fps = a.fps || 6; for (const fr of a.frames) { const t = pxTex(fr, a.pxSize); if (t >= 0) v.main.f.push([t, 0, 0, 1, 1]); } }
    else if (a.images && a.images.length > 1) { v.main.fps = a.fps || 6; v.main.images = true; for (const src of a.images) { const t = await imgTex(a, src); if (t >= 0) v.main.f.push([t, 0, 0, 1, 1]); } }
    else if (a.image && a.sheet && a.sheet.length) { const n = a.sheet.length, from = Math.max(0, Math.min(n - 1, (a.animFrom || 1) - 1)), to = Math.max(from, Math.min(n - 1, (a.animTo || n) - 1));
      for (let i = from; i <= to; i++) { const r = a.sheet[i], t = await imgTex(a, a.image, r); if (t >= 0) v.main.f.push([t].concat(sheetDest(a, r))); } }
    else if (a.image) { const t = await imgTex(a, a.image); if (t >= 0) v.main.f.push([t, 0, 0, 1, 1]); }
    for (const an of a.anims || []) {
      const o = { name: an.name, fps: an.fps || 6, loop: an.loop !== false, f: [] };
      if (an.frames && an.frames.length) { for (const fr of an.frames) { const t = pxTex(fr, an.pxSize || a.pxSize); if (t >= 0) o.f.push([t, 0, 0, 1, 1]); } }
      else if (an.images && an.images.length) { for (const src of an.images) { const t = await imgTex(a, src); if (t >= 0) o.f.push([t, 0, 0, 1, 1]); } }
      else if (a.sheet && a.image && an.from) { for (let i = an.from; i <= (an.to || an.from); i++) { const r = a.sheet[i - 1]; if (!r) continue; const t = await imgTex(a, a.image, r); if (t >= 0) o.f.push([t].concat(sheetDest(a, r))); } }
      else o.f = v.main.f.slice(0, 1);
      v.anims.push(o);
    }
    vis[a.id] = v;
  }
  const bg = {};
  for (const sc of p.scenes) if (sc.bgImage) { const t = await imgTex({ smooth: 'si', w: 1 }, sc.bgImage); if (t >= 0) bg[sc.id] = t; }
  // sonidos que usa el juego → PCM mono 44100 Hz
  const sounds = {};
  const SRC = Object.assign({}, typeof FORJA_SOUNDS !== 'undefined' ? FORJA_SOUNDS : {}); (p.sounds || []).forEach(sd => { if (typeof CUSTOM_SOUNDS !== 'undefined' && CUSTOM_SOUNDS[sd.id]) SRC[sd.id] = CUSTOM_SOUNDS[sd.id]; });
  if (Object.keys(SRC).length) {
    const js = JSON.stringify(p), always = ['jump1', 'coin1', 'laser1', 'hurt1', 'hit', 'explosion1', 'gameOver', 'victory', 'bo', 'xiu', 'pluck', 'shift', 'levelUp', 'clickBtn'];
    const keys = Object.keys(SRC).filter(k => always.includes(k) || js.includes('"' + k + '"'));
    const AC = window.AudioContext || window.webkitAudioContext; const ac = AC ? new AC() : null;
    for (const k of keys) {
      try {
        const b64 = SRC[k].split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const buf = await ac.decodeAudioData(u.buffer); const len = Math.ceil(buf.duration * 44100);
        const oc = new OfflineAudioContext(1, Math.max(1, len), 44100), s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start();
        const r = await oc.startRendering(), f = r.getChannelData(0), pcm = new Int16Array(f.length);
        for (let i = 0; i < f.length; i++) pcm[i] = Math.max(-32767, Math.min(32767, Math.round(f[i] * 32767)));
        sounds[k] = { o: push(new Uint8Array(pcm.buffer)), n: pcm.length };
      } catch (e) { console.warn('sonido', k, e); }
    }
    try { ac && ac.close(); } catch (e) { }
  }
  // el proyecto sin los dibujos (ya van como texturas)
  const lite = { id: p.id || '', name: p.name || 'Juego', vars: p.vars || [], musics: p.musics || [], shaders: p.shaders || [], net: p.net || {}, scenes: p.scenes.map(s => { const o = Object.assign({}, s); delete o.bgImage; delete o.thumb; return o; }),
    assets: p.assets.map(a => { const o = Object.assign({}, a); delete o.frames; delete o.image; delete o.images; delete o.sheet; delete o.thumb; delete o.skeleton;
      if (o.anims) o.anims = o.anims.map(x => ({ name: x.name, fps: x.fps, loop: x.loop })); return o; }) };
  const head = { name: p.name || 'Juego', fullscreen: !!(opts && opts.fullscreen), project: lite, vis, textures, sounds, bg };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const out = new Uint8Array(4 + json.length + off); new DataView(out.buffer).setUint32(0, json.length, true); out.set(json, 4);
  let q = 4 + json.length; for (const u of parts) { out.set(u, q); q += u.length; }
  return out;
}
// lo que el motor nativo todavía no hace (se avisa antes de exportar)
function nativeUnsupported(p) {
  const miss = new Set();
  for (const a of p.assets || []) for (const c of a.comps || []) {
    if (c.type === 'RigidBody') miss.add('física realista (Cuerpo rígido): se mueve como un cuerpo normal');
    if (c.type === 'Skeleton') miss.add('esqueletos y muñecos de trapo: se ve el dibujo normal');
    if (c.type === 'UVAnimation') miss.add('control de diapositivas (textura que se desplaza)');
    if (c.type === 'ParticleEffect' && c.space === 'local') miss.add('partículas que siguen al objeto (se quedan donde nacen)');
    if (c.type === 'ParticleEffect' && c.mapping === 'imagen') miss.add('partículas con la forma «Imagen» (salen como círculos)');
  }
  if (/"fn":"(GameObject|System)\.particles"/.test(JSON.stringify(p.assets || []))) miss.add('los comandos «Soltar partículas» y «Crear partículas» con plantilla');
  return [...miss];
}
async function exportExeNative(p) {
  if (!(window.api && window.api.exportNative)) { alert('Exportar a .exe solo funciona en la versión de PC (Windows) de Forja 2D.'); return; }
  commit();
  exportDialog(p, { fullscreen: true, note: nativeUnsupported(p) }, async ({ fullscreen }) => {
    toast('Creando el juego… puede tardar unos segundos');
    try {
      const ico = await exeIconData(p), pack = await buildNativePack(p, { fullscreen });
      const out = await window.api.exportNative({ name: p.name, ico, pack });
      if (out) toast('✓ Juego creado: ' + out);
    } catch (e) { console.error(e); toast('No se pudo crear el .exe: ' + e.message); }
  });
}
