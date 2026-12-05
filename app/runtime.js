// Forja 2D - motor de juego v2 (editor + juegos exportados)
function ForjaLib() {
  'use strict';
  const CELL = 32;
  const spriteCache = new WeakMap();
  const imgCache = new Map();
  const HITBOX = {
    completo: { x: 0, y: 0, w: 1, h: 1 },
    plataforma: { x: 0, y: 0, w: 1, h: 0.3, oneWay: true },
    pequeno: { x: 0.15, y: 0.15, w: 0.7, h: 0.7 }
  };

  function spriteCanvas(px, size) {
    if (!px || !px.length) return null;
    if (spriteCache.has(px)) return spriteCache.get(px);
    size = size || Math.round(Math.sqrt(px.length));
    let any = false;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    for (let i = 0; i < px.length; i++) if (px[i]) { any = true; g.fillStyle = px[i]; g.fillRect(i % size, Math.floor(i / size), 1, 1); }
    const res = any ? c : null;
    spriteCache.set(px, res);
    return res;
  }
  function resolveSrc(src) {
    if (src && src.startsWith('jl:')) return null;   // gráficos de un paquete externo que no viene con Forja
    return src;
  }
  function getImg(src) {
    src = resolveSrc(src);
    if (!src) return null;
    let im = imgCache.get(src);
    if (!im) { im = new Image(); im.src = src; imgCache.set(src, im); }
    return im.complete && im.naturalWidth ? im : null;
  }
  const KIT = ScriptKit();
  const interp = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars) ? KIT.str(vars[k]) : m);
  function frameOf(a, t) {
    if (!a.frames || !a.frames.length) return null;
    const idx = a.frames.length > 1 ? Math.floor((t || 0) * (a.fps || 6)) % a.frames.length : 0;
    return a.frames[idx];
  }

  // ---- curvas de cambio gradual ----
  const EASE = (() => {
    const P2 = Math.PI * 2, bo = (k) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75; if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375; return n * (k -= 2.625 / d) * k + 0.984375; };
    const io = (fin) => (k) => k < 0.5 ? fin(k * 2) / 2 : 1 - fin((1 - k) * 2) / 2, out = (fin) => (k) => 1 - fin(1 - k);
    const base = { quad: k => k * k, cubic: k => k * k * k, quart: k => k ** 4, quint: k => k ** 5, sine: k => 1 - Math.cos(k * Math.PI / 2), expo: k => k === 0 ? 0 : Math.pow(2, 10 * (k - 1)),
      circ: k => 1 - Math.sqrt(1 - k * k), back: k => k * k * (2.70158 * k - 1.70158), elastic: k => k === 0 || k === 1 ? k : -Math.pow(2, 10 * (k - 1)) * Math.sin((k - 1.075) * P2 / 0.3), bounce: k => 1 - bo(1 - k) };
    const E = { linear: k => k, smooth: k => k * k * (3 - 2 * k), fade: k => k * k * k * (k * (k * 6 - 15) + 10) };
    for (const n in base) { E[n + 'In'] = base[n]; E[n + 'Out'] = out(base[n]); E[n + 'InOut'] = io(base[n]); }
    E.bounceOut = bo; E.bounceIn = k => 1 - bo(1 - k);
    return E;
  })();
  function lerpColor(c1, c2, k) { const p = (c) => { c = String(c || '#ffffff').replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); const v = parseInt(c, 16) || 0; return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
    const a = p(c1), b = p(c2); return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * k).toString(16).padStart(2, '0')).join(''); }
  // ---- animaciones con nombre (quieto, caminar, saltar…) ----
  function findAnim(a, name) {
    if (!name) return null;
    if (name === (a.mainAnim || 'quieto')) return 'main';
    return (a.anims || []).find(x => x.name === name) || null;
  }
  function animCount(a, an) {
    if (an === 'main') return a.frames && a.frames.length ? a.frames.length : a.images && a.images.length > 1 ? a.images.length : (a.sheet && a.sheet.length ? Math.max(1, (a.animTo || a.sheet.length) - (a.animFrom || 1) + 1) : 1);
    if (an.frames && an.frames.length) return an.frames.length;
    if (an.images && an.images.length) return an.images.length;
    if (a.sheet && an.from) return Math.max(1, (an.to || an.from) - an.from + 1);
    return 1;
  }
  function animDur(a, an) { const fps = (an === 'main' ? a.fps : an.fps) || 6; return animCount(a, an) / fps; }
  // aspecto del objeto en un instante de una animación
  function animView(a, an, t) {
    if (!an || an === 'main') return a;
    const n = animCount(a, an), fps = an.fps || 6, raw = Math.floor((t || 0) * fps), idx = an.loop === false ? Math.min(n - 1, raw) : raw % n;
    if (an.frames && an.frames.length) return Object.assign({}, a, { frames: [an.frames[idx]], image: null, sheet: null, pxSize: an.pxSize || a.pxSize });
    if (an.images && an.images.length) return Object.assign({}, a, { frames: [], image: an.images[idx], images: null, sheet: null });
    if (a.sheet && an.from) { const f = an.from + idx; return Object.assign({}, a, { animFrom: f, animTo: f }); }
    return a;
  }
  const cmapCache = new WeakMap();
  const nn = (v, d) => { const k = parseFloat(v); return isNaN(k) ? d : k; };
  function compMap(a) {
    if (a.C) return a.C;
    if (!a.comps) return null;
    let m = cmapCache.get(a.comps); if (!m) { m = {}; a.comps.forEach(c => m[c.type] = c); cmapCache.set(a.comps, m); }
    return m;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function drawWidget(ctx, a, C, o) {
    const w = a.w, h = a.h, x = -w / 2, y = -h / 2, n = (v, d) => { const k = parseFloat(v); return isNaN(k) ? d : k; };
    const txt = (t, col, size) => { ctx.fillStyle = col; ctx.font = 'bold ' + size + 'px "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.editor ? String(t) : interp(t, o.vars), 0, 0, w - 8); };
    if (C.GameButton) {
      const b = C.GameButton, pr = a._pressed ? 3 : 0, r = Math.min(h / 2, n(b.radius, 14));
      const sc = spriteCanvas(frameOf(a, o.t), a.pxSize) || (a.image ? getImg(a.image) : null);
      if (sc) { ctx.imageSmoothingEnabled = false; ctx.drawImage(sc, x, y + pr, w, h); }
      else { ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, x, y + 4, w, h, r); ctx.fill(); ctx.fillStyle = b.color || '#1aa7ff'; rr(ctx, x, y + pr, w, h - 1, r); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke(); }
      ctx.save(); ctx.translate(0, pr); txt(b.text == null ? '' : b.text, b.textColor || '#000', n(b.size, 20)); ctx.restore();
      return true;
    }
    if (C.GameProgress) {
      const p = C.GameProgress, k = Math.max(0, Math.min(1, n(p.value, 0) / Math.max(0.0001, n(p.max, 100)))), r = Math.min(h / 2, 10);
      ctx.fillStyle = p.bg || '#333'; rr(ctx, x, y, w, h, r); ctx.fill();
      if (k > 0) { ctx.fillStyle = p.color || '#5ccf4a'; rr(ctx, x, y, Math.max(r * 2 * k, w * k), h, r); ctx.fill(); }
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; rr(ctx, x, y, w, h, r); ctx.stroke();
      if (p.showText) txt(Math.round(n(p.value, 0)) + ' / ' + n(p.max, 100), '#fff', Math.min(18, h - 6));
      return true;
    }
    if (C.GameSlider) {
      const s = C.GameSlider, mn = n(s.min, 0), mx = n(s.max, 100), k = Math.max(0, Math.min(1, (n(s.value, 0) - mn) / Math.max(0.0001, mx - mn)));
      const th = Math.max(6, h * 0.3);
      ctx.fillStyle = '#333'; rr(ctx, x, -th / 2, w, th, th / 2); ctx.fill(); ctx.fillStyle = s.color || '#1aa7ff'; rr(ctx, x, -th / 2, w * k, th, th / 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#000'; rr(ctx, x, -th / 2, w, th, th / 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + w * k, 0, h * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      return true;
    }
    if (C.GameToggle) {
      const t = C.GameToggle, r = h / 2;
      ctx.fillStyle = t.on ? (t.color || '#5ccf4a') : '#555'; rr(ctx, x, y, w, h, r); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(t.on ? x + w - r : x + r, 0, r - 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return true;
    }
    if (C.GameEditBox) {
      const e = C.GameEditBox;
      ctx.fillStyle = '#fff'; rr(ctx, x, y, w, h, 10); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke();
      const has = e.text != null && e.text !== '';
      txt(has ? e.text : (e.placeholder || 'Escribe aquí…'), has ? '#000' : '#999', n(e.size, 18));
      return true;
    }
    if (C.GameTouchPad) {
      const r = Math.min(w, h) / 2, kn = a._knob || { dx: 0, dy: 0 };
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(kn.dx, kn.dy, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return true;
    }
    if (C.GamePanel) { const p = C.GamePanel; ctx.fillStyle = p.color || '#262626'; rr(ctx, x, y, w, h, n(p.radius, 18)); ctx.fill(); if (p.border !== false) { ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke(); } return true; }
    return false;
  }

  // dibuja el sprite del objeto en un lienzo aparte (para teñir, siluetas y desplazamiento)
  const surfCache = new Map();
  function spriteSurface(a, t, color, mode) {
    const w = Math.max(1, Math.round(a.w)), h = Math.max(1, Math.round(a.h));
    const fr = frameOf(a, t), sc = spriteCanvas(fr, a.pxSize);
    let src = sc, sx = 0, sy = 0, sw = 0, sh = 0;
    if (!src && a.image) { const im = getImg(a.image); if (!im) return null; src = im;
      if (a.sheet && a.sheet.length) { const r = a.sheet[Math.max(0, (a.animFrom || 1) - 1)] || a.sheet[0]; [sx, sy, sw, sh] = r; } }
    if (!src) return null;
    const key = (sc ? 'f' + (a.frames || []).indexOf(fr) : a.image) + '|' + a.id + '|' + w + 'x' + h + '|' + color + '|' + mode;
    let c = surfCache.get(key); if (c) return c;
    if (surfCache.size > 400) surfCache.clear();
    c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = !sc;
    if (sw) g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); else g.drawImage(src, 0, 0, w, h);
    if (color && color.toLowerCase() !== '#ffffff') {
      if (mode === 'in') { g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); }
      else { g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; if (sw) g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); else g.drawImage(src, 0, 0, w, h); }
    }
    surfCache.set(key, c); return c;
  }
  function draw(ctx, a, o) {
    if (a._anim && a._anim !== 'main') a = animView(a, a._anim, a._animT);
    else if (a.images && a.images.length > 1 && !(a.frames && a.frames.length)) { const tt = a._anim === 'main' ? a._animT : (o && o.t); a = Object.assign({}, a, { image: a.images[Math.floor((tt || 0) * (a.fps || 6)) % a.images.length], images: null }); }
    if (a._spr) { const s = a._spr, fl = a.face === -1 && a.flip !== false && !a._noFlip; a = Object.assign({}, a, { x: a.x - (fl ? s.w - s.bx - a.w : s.bx), y: a.y - s.by, w: s.w, h: s.h, _spr: null }); }
    o = o || {};
    if (a.hidden && !o.editor) return;
    const WC = compMap(a);
    if (WC && (WC.GameButton || WC.GameProgress || WC.GameSlider || WC.GameToggle || WC.GameEditBox || WC.GameTouchPad || WC.GamePanel)) {
      ctx.save(); if (a.alpha != null && a.alpha < 1) ctx.globalAlpha *= a.alpha; if (a.hidden && o.editor) ctx.globalAlpha *= 0.35;
      ctx.translate(a.x + a.w / 2, a.y + a.h / 2); if (a.rot) ctx.rotate(a.rot * Math.PI / 180);
      drawWidget(ctx, a, WC, o); ctx.restore(); return;
    }
    ctx.save();
    if (a.hidden && o.editor) ctx.globalAlpha = 0.35;
    const alpha = a.alpha != null ? a.alpha : (a.opacity != null && a.opacity !== '' ? Math.max(0, Math.min(1, nn(a.opacity, 100) / 100)) : 1);
    if (alpha < 1) ctx.globalAlpha *= alpha;
    if (a.blend === 'aditivo') ctx.globalCompositeOperation = 'lighter'; else if (a.blend === 'multiplicar') ctx.globalCompositeOperation = 'multiply'; else if (a.blend === 'pantalla') ctx.globalCompositeOperation = 'screen';
    const pvx = a.anchorX == null ? 0.5 : +a.anchorX, pvy = a.anchorY == null ? 0.5 : +a.anchorY;
    ctx.translate(a.x + a.w * pvx, a.y + a.h * pvy);
    if (a._vox || a._voy) ctx.translate(a._vox || 0, a._voy || 0);
    if (a._valpha != null && a._valpha < 1) ctx.globalAlpha *= Math.max(0, a._valpha);
    const rot = (a.rot != null ? a.rot : nn(a.angle, 0)) + (a._vrot || 0);
    if (rot) ctx.rotate(rot * Math.PI / 180);
    const scl = a.scale != null ? +a.scale : 1, vsx = (a._vsx == null ? 1 : a._vsx) * scl, vsy = (a._vsy == null ? 1 : a._vsy) * scl;
    if (vsx !== 1 || vsy !== 1) ctx.scale(vsx, vsy);
    ctx.save();
    if (a.face === -1 && a.flip !== false && !a._noFlip) ctx.scale(-1, 1);
    if (a.flipX || a.flipY) ctx.scale(a.flipX ? -1 : 1, a.flipY ? -1 : 1);
    if (pvx !== 0.5 || pvy !== 0.5) ctx.translate(a.w * (0.5 - pvx), a.h * (0.5 - pvy));
    let drawn = false;
    const WCo = WC || {};
    const SK = WCo.Skeleton && a.skeleton && a.skeleton.bones && a.skeleton.bones.length ? a.skeleton : null;
    if (SK) { drawSkeleton(ctx, SK, a._pose || skelWorld(SK, skelEval(SK, null, 0)), o.t); if (WCo.Skeleton.hideSprite !== false) drawn = true; }
    // Contorno (OutLine): silueta de color detrás del sprite
    if (WCo.OutLine) { const ol = WCo.OutLine, sil = spriteSurface(a, o.t, ol.color || '#ffffff', 'in'); if (sil) { const k = Math.max(1, nn(ol.size, 2)); for (const [dx, dy] of [[-k, 0], [k, 0], [0, -k], [0, k], [-k, -k], [k, k], [-k, k], [k, -k]]) ctx.drawImage(sil, -a.w / 2 + dx, -a.h / 2 + dy, a.w, a.h); } }
    // Control de diapositivas (UVAnimation): la textura se desplaza dentro del objeto
    if (WCo.UVAnimation && !o.editor) { const surf = spriteSurface(a, o.t, a.tint, 'tint'); if (surf) { const t = o.t || 0, ox = ((t * nn(WCo.UVAnimation.xSpeed, 1) * a.w) % a.w + a.w) % a.w, oy = ((t * nn(WCo.UVAnimation.ySpeed, 0) * a.h) % a.h + a.h) % a.h;
      ctx.save(); ctx.beginPath(); ctx.rect(-a.w / 2, -a.h / 2, a.w, a.h); ctx.clip(); ctx.imageSmoothingEnabled = false;
      for (const dx of [-a.w, 0]) for (const dy of [-a.h, 0]) ctx.drawImage(surf, -a.w / 2 + ox + dx, -a.h / 2 + oy + dy, a.w, a.h); ctx.restore(); drawn = true; } }
    // color (tinte)
    if (!drawn && a.tint && a.tint.toLowerCase() !== '#ffffff') { const surf = spriteSurface(a, o.t, a.tint, 'tint'); if (surf) { ctx.imageSmoothingEnabled = false; ctx.drawImage(surf, -a.w / 2, -a.h / 2, a.w, a.h); drawn = true; } }
    const sc = drawn ? null : spriteCanvas(frameOf(a, o.t), a.pxSize);
    if (sc && WCo.Tiled) { const cn = Math.max(1, Math.round(nn(WCo.Tiled.col, 1))), rn = Math.max(1, Math.round(nn(WCo.Tiled.row, 1))), tw = a.w / cn, th = a.h / rn; ctx.imageSmoothingEnabled = false; for (let i = 0; i < cn; i++) for (let j = 0; j < rn; j++) ctx.drawImage(sc, -a.w / 2 + i * tw, -a.h / 2 + j * th, tw + 0.3, th + 0.3); drawn = true; }
    else if (sc) { ctx.imageSmoothingEnabled = false; ctx.drawImage(sc, -a.w / 2, -a.h / 2, a.w, a.h); drawn = true; }
    if (!drawn && a.image) {
      const im = getImg(a.image);
      if (im) {
        ctx.imageSmoothingEnabled = o.smooth != null ? o.smooth : a.smooth === 'si' || (a.smooth !== 'no' && (!!a.sheet || String(a.image).startsWith('data:image/png') === false || (im.naturalWidth || 0) > a.w * 1.5));
        if (a.sheet && a.sheet.length) {
          const n = a.sheet.length, from = Math.max(0, Math.min(n - 1, (a.animFrom || 1) - 1)), to = Math.max(from, Math.min(n - 1, (a.animTo || n) - 1));
          const len = to - from + 1, fps = a.fps == null ? 6 : a.fps;
          const r = a.sheet[from + (fps > 0 && len > 1 ? Math.floor((o.t || 0) * fps) % len : 0)];
          let mw = 0, mh = 0; for (const q of a.sheet) { if (q[2] > mw) mw = q[2]; if (q[3] > mh) mh = q[3]; }
          const kx = a.w / mw, ky = a.h / mh, dw = r[2] * kx, dh = r[3] * ky;
          ctx.drawImage(im, r[0], r[1], r[2], r[3], -dw / 2, a.h / 2 - dh, dw, dh);
        } else if (WCo.Tiled) { const cn = Math.max(1, Math.round(nn(WCo.Tiled.col, 1))), rn = Math.max(1, Math.round(nn(WCo.Tiled.row, 1))), tw = a.w / cn, th = a.h / rn; for (let i = 0; i < cn; i++) for (let j = 0; j < rn; j++) ctx.drawImage(im, -a.w / 2 + i * tw, -a.h / 2 + j * th, tw + 0.3, th + 0.3); }
        else ctx.drawImage(im, -a.w / 2, -a.h / 2, a.w, a.h);
        drawn = true;
      }
    }
    if (!drawn && a.shape !== 'ninguna') {
      ctx.fillStyle = a.color || '#888';
      if (a.shape === 'circulo') { ctx.beginPath(); ctx.ellipse(0, 0, a.w / 2, a.h / 2, 0, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-a.w / 2, -a.h / 2, a.w, a.h);
    }
    ctx.restore();
    const LC = WC && WC.GameLabel;
    if (LC && !a.C) { a = Object.assign({}, a, { text: LC.text, fontSize: LC.size, textColor: LC.color }); }
    if (a.text) {
      ctx.fillStyle = a.textColor || '#fff';
      ctx.font = 'bold ' + (a.fontSize || 22) + 'px "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      const tx = o.editor ? a.text : interp(a.text, o.vars);
      ctx.strokeText(tx, 0, 0); ctx.fillText(tx, 0, 0);
    }
    ctx.restore();
    if (a.say && !o.editor) {
      ctx.save();
      ctx.font = '15px "Segoe UI", Roboto, sans-serif';
      const tw = ctx.measureText(a.say.text).width + 16, bx = a.x + a.w / 2 - tw / 2, by = a.y - 32;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, tw, 24, 8); else ctx.rect(bx, by, tw, 24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a.say.text, a.x + a.w / 2, by + 12);
      ctx.restore();
    }
  }

  // dibuja las celdas de tiles visibles
  function drawTiles(ctx, scene, assetsById, x0, y0, x1, y1, t) {
    const tiles = scene.tiles || {};
    const c0 = Math.max(0, Math.floor(x0 / CELL)), c1 = Math.min(scene.cols - 1, Math.floor(x1 / CELL));
    const r0 = Math.max(0, Math.floor(y0 / CELL)), r1 = Math.min(scene.rows - 1, Math.floor(y1 / CELL));
    ctx.imageSmoothingEnabled = false;
    // bordes de cada tile pegados a un píxel de pantalla: sin rayitas entre tiles a cualquier zoom
    const m = ctx.getTransform ? ctx.getTransform() : null, kx = m ? Math.hypot(m.a, m.b) || 1 : 1, ky = m ? Math.hypot(m.c, m.d) || 1 : 1, ox = m ? m.e / kx : 0, oy = m ? m.f / ky : 0;
    const SX = (v) => Math.round((v + ox) * kx) / kx - ox, SY = (v) => Math.round((v + oy) * ky) / ky - oy;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const id = tiles[c + ',' + r]; if (!id) continue;
      const a = assetsById[id]; if (!a) continue;
      const x = SX(c * CELL), y = SY(r * CELL), w = SX((c + 1) * CELL) - x, h = SY((r + 1) * CELL) - y;
      const sc = spriteCanvas(frameOf(a, t), a.pxSize);
      if (sc) ctx.drawImage(sc, x, y, w, h);
      else if (a.image && getImg(a.image)) { const im = getImg(a.image), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; ctx.imageSmoothingEnabled = true;
        // medio píxel hacia dentro de la imagen: el suavizado no mezcla el borde con transparente
        if (iw > 2 && ih > 2) ctx.drawImage(im, 0.5, 0.5, iw - 1, ih - 1, x, y, w, h); else ctx.drawImage(im, x, y, w, h); ctx.imageSmoothingEnabled = false; }
      else { ctx.fillStyle = a.color || '#888'; ctx.fillRect(x, y, w, h); }
    }
  }

  // ---------- sonidos ----------
  let actx = null;
  function sound(type) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime;
      const tone = (f1, f2, dur, wave, vol, d) => {
        d = d || 0; const o = actx.createOscillator(), g = actx.createGain();
        o.type = wave; o.frequency.setValueAtTime(f1, t + d); o.frequency.exponentialRampToValueAtTime(Math.max(f2, 1), t + d + dur);
        g.gain.setValueAtTime(vol, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + dur);
        o.connect(g); g.connect(actx.destination); o.start(t + d); o.stop(t + d + dur + 0.02);
      };
      const noise = (dur, vol) => {
        const len = Math.floor(actx.sampleRate * dur), b = actx.createBuffer(1, len, actx.sampleRate), dd = b.getChannelData(0);
        for (let i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const s = actx.createBufferSource(), g = actx.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g); g.connect(actx.destination); s.start(t);
      };
      switch (type) {
        case 'salto': tone(260, 620, 0.16, 'square', 0.12); break;
        case 'moneda': tone(990, 990, 0.07, 'square', 0.1); tone(1320, 1320, 0.18, 'square', 0.1, 0.07); break;
        case 'golpe': noise(0.12, 0.35); tone(180, 60, 0.12, 'sine', 0.3); break;
        case 'explosion': noise(0.6, 0.5); break;
        case 'disparo': tone(900, 120, 0.15, 'sawtooth', 0.09); break;
        case 'poder': [0, 1, 2, 3, 4].forEach(i => tone(300 + i * 120, 400 + i * 120, 0.08, 'square', 0.08, i * 0.06)); break;
        case 'ganar': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.15, i * 0.13)); break;
        case 'perder': [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.22, 'triangle', 0.15, i * 0.16)); break;
        case 'clic': tone(700, 500, 0.04, 'square', 0.08); break;
      }
    } catch (e) { }
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const overlap = (a, b, tol) => a.x < b.x + b.w + tol && a.x + a.w > b.x - tol && a.y < b.y + b.h + tol && a.y + a.h > b.y - tol;
  const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const TILE_OTHER = { name: 'Tile', tag: 'suelo', team: 'suelo', isTile: true };

  // ---------- motor ----------
  // =====================================================================
  //  HUESOS (esqueletos 2D con piezas y animaciones por fotogramas clave)
  // =====================================================================
  let assetLookup = null; // (id) => recurso   (lo fijan el editor y el motor)
  function setAssetLookup(fn) { assetLookup = fn; }
  function skelEval(sk, animName, t) {
    const out = {}, an = animName && sk.anims ? sk.anims.find(x => x.name === animName) : null;
    let tt = t || 0; if (an) { const L = Math.max(0.05, +an.len || 1); tt = an.loop === false ? Math.min(tt, L) : ((tt % L) + L) % L; }
    for (const b of sk.bones) {
      const o = { x: +b.x || 0, y: +b.y || 0, rot: +b.rot || 0, sx: 1 };
      const ks = an && an.keys && an.keys[b.id];
      if (ks && ks.length) {
        let k0 = ks[0], k1 = ks[ks.length - 1];
        if (tt <= k0.t) k1 = k0; else if (tt >= k1.t) k0 = k1; else for (let i = 0; i < ks.length - 1; i++) if (tt >= ks[i].t && tt <= ks[i + 1].t) { k0 = ks[i]; k1 = ks[i + 1]; break; }
        const f = k1 === k0 ? 0 : (tt - k0.t) / (k1.t - k0.t), sm = f * f * (3 - 2 * f);
        const lerp = (p, q) => p + (q - p) * sm;
        if (k0.rot != null) { let d = ((k1.rot - k0.rot) % 360 + 540) % 360 - 180; o.rot = k0.rot + d * sm; }
        if (k0.x != null && k1.x != null) o.x = lerp(k0.x, k1.x); if (k0.y != null && k1.y != null) o.y = lerp(k0.y, k1.y);
      }
      out[b.id] = o;
    }
    return out;
  }
  function boneOrder(sk) {
    if (sk._ord && sk._ordN === sk.bones.length) return sk._ord;
    const by = {}, ord = [], seen = new Set(); sk.bones.forEach(b => by[b.id] = b);
    const visit = (b) => { if (seen.has(b.id)) return; seen.add(b.id); if (b.parent && by[b.parent]) visit(by[b.parent]); ord.push(b); };
    sk.bones.forEach(visit);
    Object.defineProperty(sk, '_ord', { value: ord, writable: true, configurable: true, enumerable: false }); Object.defineProperty(sk, '_ordN', { value: sk.bones.length, writable: true, configurable: true, enumerable: false });
    return ord;
  }
  // pose en coordenadas del objeto (origen = centro del objeto). hook(b, w) puede cambiar w.a (huesos con física)
  function skelWorld(sk, loc, hook) {
    const W = {};
    for (const b of boneOrder(sk)) {
      const l = loc[b.id] || { x: 0, y: 0, rot: 0 }, p = b.parent && W[b.parent];
      let w;
      if (!p) w = { x: l.x, y: l.y, a: l.rot * Math.PI / 180 };
      else { const c = Math.cos(p.a), s = Math.sin(p.a); w = { x: p.x + c * l.x - s * l.y, y: p.y + s * l.x + c * l.y, a: p.a + l.rot * Math.PI / 180 }; }
      if (hook) hook(b, w);
      W[b.id] = w;
    }
    return W;
  }
  // dibuja la pieza de un hueso con el origen en (0,0) apuntando hacia +x
  function drawBonePart(ctx, b, t) {
    const len = +b.len || 10, th = +b.th || 6;
    const as = b.img && assetLookup ? assetLookup(b.img) : null;
    const iw = +b.iw || len, ih = +b.ih || th, cx = len / 2 + (+b.ox || 0), cy = +b.oy || 0;
    if (as) {
      ctx.save(); ctx.translate(cx, cy); if (b.irot) ctx.rotate(b.irot * Math.PI / 180);
      const sc = spriteCanvas(frameOf(as, t), as.pxSize); ctx.imageSmoothingEnabled = !sc;
      if (sc) ctx.drawImage(sc, -iw / 2, -ih / 2, iw, ih);
      else if (as.image) { const im = getImg(as.image); if (im) { if (as.sheet && as.sheet.length) { const r = as.sheet[Math.max(0, (as.animFrom || 1) - 1)] || as.sheet[0]; ctx.drawImage(im, r[0], r[1], r[2], r[3], -iw / 2, -ih / 2, iw, ih); } else ctx.drawImage(im, -iw / 2, -ih / 2, iw, ih); } }
      ctx.restore(); return;
    }
    if (b.shape === 'none') return;
    ctx.fillStyle = b.color || '#f2c094'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = Math.max(0.6, th * 0.12);
    ctx.beginPath();
    if (b.shape === 'circle') ctx.ellipse(cx, cy, iw / 2, ih / 2, 0, 0, Math.PI * 2);
    else { const r = Math.min(ih / 2, iw / 2, th * 0.45); if (ctx.roundRect) ctx.roundRect(cx - iw / 2, cy - ih / 2, iw, ih, r); else ctx.rect(cx - iw / 2, cy - ih / 2, iw, ih); }
    ctx.fill(); ctx.stroke();
  }
  function drawSkeleton(ctx, sk, W, t, opt) {
    opt = opt || {};
    const list = sk.bones.slice().sort((p, q) => (+p.z || 0) - (+q.z || 0));
    for (const b of list) { const w = W[b.id]; if (!w) continue; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.a); drawBonePart(ctx, b, t); ctx.restore(); }
    if (opt.gizmo) for (const b of boneOrder(sk)) { const w = W[b.id]; if (!w) continue; const len = +b.len || 10, sel = opt.sel === b.id, k = opt.k || 1;
      ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.a);
      const hw = Math.max(2 / k, Math.min(len * 0.14, 9 / k));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.2, -hw); ctx.lineTo(len, 0); ctx.lineTo(len * 0.2, hw); ctx.closePath();
      ctx.fillStyle = sel ? 'rgba(255,212,59,.85)' : (b.phys ? 'rgba(255,128,149,.6)' : 'rgba(255,255,255,.55)'); ctx.fill(); ctx.lineWidth = 1.2 / k; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 4 / k, 0, Math.PI * 2); ctx.fillStyle = sel ? '#ffd43b' : '#00abff'; ctx.fill(); ctx.stroke();
      ctx.restore(); }
  }
  // esqueleto humanoide de ejemplo con animaciones (quieto, caminar, saltar, atacar)
  function humanoid(w, h, colors) {
    colors = colors || {};
    const skin = colors.skin || '#f2c094', shirt = colors.shirt || '#e84a5f', pants = colors.pants || '#3d5a99', u = h / 32;
    const B = (id, name, parent, x, y, rot, len, th, color, z, extra) => Object.assign({ id, name, parent, x, y, rot, len, th, color, z, shape: 'rect' }, extra || {});
    const bones = [
      B('cadera', 'Cadera', null, 0, h * 0.06, -90, 11 * u, 9 * u, shirt, 2),
      B('cabeza', 'Cabeza', 'cadera', 11 * u, 0, 0, 9 * u, 9 * u, skin, 4, { shape: 'circle' }),
      B('brazoD', 'Brazo der.', 'cadera', 10 * u, 0, 165, 6 * u, 3.4 * u, shirt, 5),
      B('manoD', 'Antebrazo der.', 'brazoD', 6 * u, 0, -10, 5 * u, 3 * u, skin, 5),
      B('brazoI', 'Brazo izq.', 'cadera', 10 * u, 0, 195, 6 * u, 3.4 * u, shirt, 0),
      B('manoI', 'Antebrazo izq.', 'brazoI', 6 * u, 0, 10, 5 * u, 3 * u, skin, 0),
      B('piernaD', 'Pierna der.', 'cadera', 0, 0, 175, 7 * u, 4 * u, pants, 3),
      B('pieD', 'Pie der.', 'piernaD', 7 * u, 0, 0, 6.5 * u, 3.6 * u, pants, 3),
      B('piernaI', 'Pierna izq.', 'cadera', 0, 0, 185, 7 * u, 4 * u, pants, 1),
      B('pieI', 'Pie izq.', 'piernaI', 7 * u, 0, 0, 6.5 * u, 3.6 * u, pants, 1)];
    const K = (t, rot) => ({ t, rot });
    const anims = [
      { id: 'a1', name: 'quieto', len: 1.2, loop: true, keys: { cabeza: [K(0, 0), K(0.6, 4), K(1.2, 0)], brazoD: [K(0, 165), K(0.6, 160), K(1.2, 165)], brazoI: [K(0, 195), K(0.6, 200), K(1.2, 195)] } },
      { id: 'a2', name: 'caminar', len: 0.6, loop: true, keys: {
        piernaD: [K(0, 145), K(0.3, 210), K(0.6, 145)], pieD: [K(0, 0), K(0.15, 35), K(0.3, 5), K(0.6, 0)],
        piernaI: [K(0, 210), K(0.3, 145), K(0.6, 210)], pieI: [K(0, 5), K(0.3, 0), K(0.45, 35), K(0.6, 5)],
        brazoD: [K(0, 210), K(0.3, 145), K(0.6, 210)], brazoI: [K(0, 145), K(0.3, 210), K(0.6, 145)], cadera: [K(0, -86), K(0.3, -86), K(0.6, -86)] } },
      { id: 'a3', name: 'saltar', len: 0.4, loop: false, keys: { piernaD: [K(0, 150)], pieD: [K(0, 40)], piernaI: [K(0, 200)], pieI: [K(0, 30)], brazoD: [K(0, 120)], brazoI: [K(0, 240)] } },
      { id: 'a4', name: 'atacar', len: 0.3, loop: false, keys: { brazoD: [K(0, 200), K(0.08, 260), K(0.2, 120), K(0.3, 165)], manoD: [K(0, -10), K(0.08, -40), K(0.2, 0), K(0.3, -10)] } }];
    return { bones, anims };
  }

  // =====================================================================
  //  FÍSICA REALISTA: motor de cuerpos rígidos propio (cajas y círculos que
  //  giran, ruedan, rebotan y se apilan) + articulaciones para los huesos.
  //  Unidades en píxeles, eje Y hacia abajo.
  // =====================================================================
  function Phys(opt) {
    opt = opt || {};
    let prevC = new Map();
    const W = { bodies: [], joints: [], gravity: opt.gravity == null ? 1800 : opt.gravity, statics: opt.statics || null, iterations: 25, warm: false };
    let nid = 1;
    const cross = (ax, ay, bx, by) => ax * by - ay * bx;
    function setShape(b, sh) {
      b.shape = sh;
      if (sh.type === 'circle') { const area = Math.PI * sh.r * sh.r; b.m = b.density * area / 1024; b.I = b.m * sh.r * sh.r / 2; b.bound = sh.r; }
      else { const hw = sh.hw, hh = sh.hh; sh.v = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]; sh.n = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        const area = 4 * hw * hh; b.m = b.density * area / 1024; b.I = b.m * (4 * hw * hw + 4 * hh * hh) / 12; b.bound = Math.hypot(hw, hh); }
      const st = b.type !== 'dynamic';
      b.invM = st || b.m <= 0 ? 0 : 1 / b.m; b.invI = st || b.fixedRot || b.I <= 0 ? 0 : 1 / b.I;
    }
    function body(o) {
      const b = { id: nid++, x: o.x || 0, y: o.y || 0, a: o.a || 0, vx: o.vx || 0, vy: o.vy || 0, w: o.w || 0, type: o.type || 'dynamic', density: o.density == null ? 1 : o.density,
        friction: o.friction == null ? 0.5 : o.friction, rest: o.rest == null ? 0.1 : o.rest, gScale: o.gScale == null ? 1 : o.gScale, fixedRot: !!o.fixedRot, group: o.group || 0,
        damp: o.damp == null ? 0.02 : o.damp, user: o.user || null, sleep: 0 };
      setShape(b, o.shape || { type: 'box', hw: 16, hh: 16 });
      W.bodies.push(b); return b;
    }
    function wake(b) { if (!b || b.type !== 'dynamic') return; b.asleep = false; b.sleepT = 0; b.im = b.invM; b.ii = b.invI; }
    function remove(b) { const i = W.bodies.indexOf(b); if (i >= 0) W.bodies.splice(i, 1); W.joints = W.joints.filter(j => j.a !== b && j.b !== b); }
    function joint(a, b, wx, wy, o) {
      o = o || {};
      const ca = Math.cos(-a.a), sa = Math.sin(-a.a), cb = Math.cos(-b.a), sb = Math.sin(-b.a);
      const dxa = wx - a.x, dya = wy - a.y, dxb = wx - b.x, dyb = wy - b.y;
      const j = { a, b, la: [dxa * ca - dya * sa, dxa * sa + dya * ca], lb: [dxb * cb - dyb * sb, dxb * sb + dyb * cb], ref: b.a - a.a, lo: o.lo, hi: o.hi };
      W.joints.push(j); return j;
    }
    // ---- forma en coordenadas del mundo ----
    function worldPoly(b) {
      const c = Math.cos(b.a), s = Math.sin(b.a), sh = b.shape;
      b.wv = sh.v.map(([x, y]) => [b.x + x * c - y * s, b.y + x * s + y * c]);
      b.wn = sh.n.map(([x, y]) => [x * c - y * s, x * s + y * c]);
    }
    // ---- colisiones (devuelven normal de A hacia B y puntos de contacto) ----
    const SPEC = 1.5; // distancia de contacto anticipado (para poder empujar)
    function cc(A, B) {
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), r = A.shape.r + B.shape.r;
      if (d > r + SPEC) return null;
      const nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : 1;
      return { nx, ny, pts: [[A.x + nx * A.shape.r, A.y + ny * A.shape.r, r - d]] };
    }
    function pc(A, B) { // A polígono, B círculo
      const r = B.shape.r; let best = -1e9, bi = 0;
      for (let i = 0; i < 4; i++) { const v = A.wv[i], n = A.wn[i]; const s = n[0] * (B.x - v[0]) + n[1] * (B.y - v[1]); if (s > best) { best = s; bi = i; } }
      if (best > r + SPEC) return null;
      const v1 = A.wv[bi], v2 = A.wv[(bi + 1) % 4];
      if (best < 1e-6) { const n = A.wn[bi]; return { nx: n[0], ny: n[1], pts: [[B.x - n[0] * r, B.y - n[1] * r, r - best]] }; }
      const d1 = (B.x - v1[0]) * (v2[0] - v1[0]) + (B.y - v1[1]) * (v2[1] - v1[1]);
      const d2 = (B.x - v2[0]) * (v1[0] - v2[0]) + (B.y - v2[1]) * (v1[1] - v2[1]);
      let v = null; if (d1 <= 0) v = v1; else if (d2 <= 0) v = v2;
      if (v) { const dx = B.x - v[0], dy = B.y - v[1], d = Math.hypot(dx, dy); if (d > r + SPEC) return null; const nx = dx / (d || 1), ny = dy / (d || 1); return { nx, ny, pts: [[v[0], v[1], r - d]] }; }
      const n = A.wn[bi]; return { nx: n[0], ny: n[1], pts: [[B.x - n[0] * r, B.y - n[1] * r, r - best]] };
    }
    function axis(A, B) {
      let best = -1e9, bi = 0;
      for (let i = 0; i < 4; i++) { const n = A.wn[i], v = A.wv[i]; let mn = 1e9;
        for (const p of B.wv) { const d = n[0] * (p[0] - v[0]) + n[1] * (p[1] - v[1]); if (d < mn) mn = d; }
        if (mn > best) { best = mn; bi = i; } }
      return [best, bi];
    }
    function clip(p1, p2, nx, ny, c) {
      const out = [], d1 = nx * p1[0] + ny * p1[1] - c, d2 = nx * p2[0] + ny * p2[1] - c;
      if (d1 <= 0) out.push(p1); if (d2 <= 0) out.push(p2);
      if (d1 * d2 < 0) { const k = d1 / (d1 - d2); out.push([p1[0] + (p2[0] - p1[0]) * k, p1[1] + (p2[1] - p1[1]) * k]); }
      return out;
    }
    function pp(A, B) {
      const [sa, ia] = axis(A, B); if (sa > SPEC) return null;
      const [sb, ib] = axis(B, A); if (sb > SPEC) return null;
      let R, I, ri, flip;
      if (sa >= sb * 0.95 + sa * 0.01) { R = A; I = B; ri = ia; flip = false; } else { R = B; I = A; ri = ib; flip = true; }
      const rn = R.wn[ri]; let mi = 0, md = 1e9;
      for (let i = 0; i < 4; i++) { const d = rn[0] * I.wn[i][0] + rn[1] * I.wn[i][1]; if (d < md) { md = d; mi = i; } }
      const i1 = I.wv[mi], i2 = I.wv[(mi + 1) % 4], r1 = R.wv[ri], r2 = R.wv[(ri + 1) % 4];
      let tx = r2[0] - r1[0], ty = r2[1] - r1[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      let cp = clip(i1, i2, -tx, -ty, -(tx * r1[0] + ty * r1[1])); if (cp.length < 2) return null;
      cp = clip(cp[0], cp[1], tx, ty, tx * r2[0] + ty * r2[1]); if (cp.length < 2) return null;
      const pts = [];
      for (const p of cp) { const sep = rn[0] * (p[0] - r1[0]) + rn[1] * (p[1] - r1[1]); if (sep <= SPEC) pts.push([p[0], p[1], -sep]); }
      if (!pts.length) return null;
      return { nx: flip ? -rn[0] : rn[0], ny: flip ? -rn[1] : rn[1], pts };
    }
    function collide(A, B) {
      const ta = A.shape.type, tb = B.shape.type;
      if (ta === 'circle' && tb === 'circle') return cc(A, B);
      if (ta === 'box' && tb === 'circle') return pc(A, B);
      if (ta === 'circle' && tb === 'box') { const m = pc(B, A); if (!m) return null; m.nx = -m.nx; m.ny = -m.ny; return m; }
      return pp(A, B);
    }
    // ---- paso de simulación ----
    const tilePool = [];
    function tileBody(r, k) {
      let b = tilePool[k];
      if (!b) { b = { id: -1 - k, a: 0, vx: 0, vy: 0, w: 0, type: 'static', invM: 0, invI: 0, friction: 0.7, rest: 0, group: 0, shape: { type: 'box', v: null, n: [[0, -1], [1, 0], [0, 1], [-1, 0]] } }; tilePool[k] = b; }
      const hw = r.w / 2, hh = r.h / 2; b.x = r.x + hw; b.y = r.y + hh; b.shape.hw = hw; b.shape.hh = hh; b.shape.v = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]; b.bound = Math.hypot(hw, hh);
      b.key = 't' + Math.round(r.x) + ',' + Math.round(r.y); b.oneWay = !!r.oneWay; b.friction = r.friction == null ? 0.7 : r.friction; b.user = r.user || null; b.kin = !!r.kin; b.vx = r.vx || 0; b.vy = r.vy || 0; b.im = 0; b.ii = 0;
      return b;
    }
    function step(dt) {
      const BS = W.bodies, dyn = BS.filter(b => b.type === 'dynamic');
      if (!dyn.length) return [];
      for (const b of BS) { b.im = b.asleep ? 0 : b.invM; b.ii = b.asleep ? 0 : b.invI; if (b.type === 'dynamic' && !b.asleep) { b.vy += W.gravity * b.gScale * dt; const k = Math.max(0, 1 - b.damp * dt * 4); b.vx *= k; b.vy *= k; b.w *= Math.max(0, 1 - b.damp * dt * 8); } if (b.shape.type === 'box') worldPoly(b); }
      // pares: dinámico contra todo (rejilla simple)
      const man = []; const G = 128, grid = new Map();
      for (const b of BS) { const r = b.bound; for (let gx = Math.floor((b.x - r) / G); gx <= Math.floor((b.x + r) / G); gx++) for (let gy = Math.floor((b.y - r) / G); gy <= Math.floor((b.y + r) / G); gy++) { const k = gx * 65536 + gy; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); } }
      const seen = new Set();
      for (const l of grid.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const A = l[i], B = l[j]; if (A.type !== 'dynamic' && B.type !== 'dynamic') continue; if (A.group && A.group === B.group) continue;
        const key = A.id < B.id ? A.id * 1e6 + B.id : B.id * 1e6 + A.id; if (seen.has(key)) continue; seen.add(key);
        if (Math.hypot(A.x - B.x, A.y - B.y) > A.bound + B.bound + SPEC) continue;
        const m = collide(A, B); if (m) { m.A = A; m.B = B; man.push(m); }
      }
      // tiles y objetos sólidos del juego (estáticos o cinemáticos)
      if (W.statics) { let k = 0; for (const b of dyn) { const r = b.bound + 4; const rs = W.statics(b.x - r, b.y - r, b.x + r, b.y + r, b);
        for (const rc of rs) { const T = tileBody(rc, k++); worldPoly(T); const m = collide(b, T); if (!m) continue;
          if (T.oneWay && !(m.ny > 0.5 && b.vy >= -1)) continue; m.A = b; m.B = T; man.push(m); } } }
      // despertar a los que tocan algo que se mueve
      for (const m of man) { const A = m.A, B = m.B, sp = (b) => !b.asleep && (Math.abs(b.vx) + Math.abs(b.vy) > 25 || Math.abs(b.w) > 0.3);
        if (A.asleep && (sp(B) || (B.kin && (B.vx || B.vy)))) wake(A); if (B.asleep && B.type === 'dynamic' && (sp(A))) wake(B); }
      for (const j of W.joints) { if (j.a.asleep && !j.b.asleep) wake(j.a); if (j.b.asleep && !j.a.asleep) wake(j.b); }
      // preparar contactos
      const inv = 1 / dt;
      for (const m of man) { const A = m.A, B = m.B; m.c = m.pts.map(([px, py, pen]) => {
        const rax = px - A.x, ray = py - A.y, rbx = px - B.x, rby = py - B.y;
        const rna = cross(rax, ray, m.nx, m.ny), rnb = cross(rbx, rby, m.nx, m.ny);
        const kn = A.im + B.im + A.ii * rna * rna + B.ii * rnb * rnb;
        const tx = -m.ny, ty = m.nx, rta = cross(rax, ray, tx, ty), rtb = cross(rbx, rby, tx, ty);
        const kt = A.im + B.im + A.ii * rta * rta + B.ii * rtb * rtb;
        const dvx = B.vx - B.w * rby - A.vx + A.w * ray, dvy = B.vy + B.w * rbx - A.vy - A.w * rax;
        const vn = dvx * m.nx + dvy * m.ny, e = Math.max(A.rest || 0, B.rest || 0);
        return { px, py, rax, ray, rbx, rby, mn: kn > 0 ? 1 / kn : 0, mt: kt > 0 ? 1 / kt : 0, bias: pen > 0 ? 0.1 * inv * Math.max(0, pen - 0.5) : pen * inv, bounce: vn < -80 ? -e * vn : 0, Pn: 0, Pt: 0 }; });
        m.mu = Math.sqrt((A.friction || 0) * (B.friction || 0));
        // arranque en caliente: reutiliza los impulsos del paso anterior (pilas estables)
        m.key = A.id + '|' + (B.key || B.id); const old = prevC.get(m.key);
        if (old) for (const c of m.c) { let best = null, bd = 9; for (const o of old) { const d = (o.px - c.px) ** 2 + (o.py - c.py) ** 2; if (d < bd) { bd = d; best = o; } }
          if (best && W.warm) { c.Pn = best.Pn; c.Pt = best.Pt; const tx = -m.ny, ty = m.nx; apply(A, B, c, m.nx * c.Pn + tx * c.Pt, m.ny * c.Pn + ty * c.Pt); } } }
      for (const j of W.joints) prepJoint(j, inv);
      // resolver (impulsos secuenciales)
      for (let it = 0; it < W.iterations; it++) {
        for (const j of W.joints) solveJoint(j, inv);
        for (const m of man) { const A = m.A, B = m.B, nx = m.nx, ny = m.ny, tx = -ny, ty = nx;
          for (const c of m.c) {
            let dvx = B.vx - B.w * c.rby - A.vx + A.w * c.ray, dvy = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
            const vn = dvx * nx + dvy * ny; let l = c.mn * (-vn + c.bias + c.bounce); const p0 = c.Pn; c.Pn = Math.max(p0 + l, 0); l = c.Pn - p0;
            apply(A, B, c, nx * l, ny * l);
            dvx = B.vx - B.w * c.rby - A.vx + A.w * c.ray; dvy = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
            const vt = dvx * tx + dvy * ty; let lt = c.mt * -vt; const mx = m.mu * c.Pn, t0 = c.Pt; c.Pt = Math.max(-mx, Math.min(mx, t0 + lt)); lt = c.Pt - t0;
            apply(A, B, c, tx * lt, ty * lt);
          } }
      }
      prevC = new Map(); for (const m of man) prevC.set(m.key, m.c);
      for (const b of dyn) {
        if (b.asleep) { b.vx = b.vy = b.w = 0; continue; }
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; if (b.vy > 3000) b.vy = 3000;
        if (b.vx * b.vx + b.vy * b.vy < 64 && Math.abs(b.w) < 0.08) { b.sleepT = (b.sleepT || 0) + dt; if (b.sleepT > 0.6 && !b.noSleep) b.asleep = true; } else b.sleepT = 0;
      }
      return man;
    }
    function apply(A, B, c, px, py) {
      A.vx -= px * A.im; A.vy -= py * A.im; A.w -= A.ii * cross(c.rax, c.ray, px, py);
      B.vx += px * B.im; B.vy += py * B.im; B.w += B.ii * cross(c.rbx, c.rby, px, py);
    }
    function prepJoint(j, inv) {
      const A = j.a, B = j.b, ca = Math.cos(A.a), sa = Math.sin(A.a), cb = Math.cos(B.a), sb = Math.sin(B.a);
      j.rax = j.la[0] * ca - j.la[1] * sa; j.ray = j.la[0] * sa + j.la[1] * ca; j.rbx = j.lb[0] * cb - j.lb[1] * sb; j.rby = j.lb[0] * sb + j.lb[1] * cb;
      const mA = A.im, mB = B.im, iA = A.ii, iB = B.ii;
      const k11 = mA + mB + iA * j.ray * j.ray + iB * j.rby * j.rby, k12 = -iA * j.rax * j.ray - iB * j.rbx * j.rby, k22 = mA + mB + iA * j.rax * j.rax + iB * j.rbx * j.rbx;
      const det = k11 * k22 - k12 * k12; j.det = det; j.k11 = k11; j.k12 = k12; j.k22 = k22;
      const cx = B.x + j.rbx - A.x - j.rax, cy = B.y + j.rby - A.y - j.ray; j.bx = -0.25 * inv * cx; j.by = -0.25 * inv * cy;
      j.ang = B.a - A.a - j.ref; j.im = iA + iB;
    }
    function solveJoint(j, inv) {
      const A = j.a, B = j.b;
      if (j.im > 0 && (j.lo != null || j.hi != null)) {
        const wr = B.w - A.w; let imp = 0;
        if (j.lo != null && j.ang <= j.lo) imp = Math.max(0, -(wr + 0.2 * inv * (j.ang - j.lo)) / j.im);
        else if (j.hi != null && j.ang >= j.hi) imp = Math.min(0, -(wr + 0.2 * inv * (j.ang - j.hi)) / j.im);
        A.w -= A.ii * imp; B.w += B.ii * imp;
      }
      if (Math.abs(j.det) < 1e-9) return;
      const dvx = B.vx - B.w * j.rby - A.vx + A.w * j.ray, dvy = B.vy + B.w * j.rbx - A.vy - A.w * j.rax;
      const rx = -dvx + j.bx, ry = -dvy + j.by;
      const px = (j.k22 * rx - j.k12 * ry) / j.det, py = (j.k11 * ry - j.k12 * rx) / j.det;
      A.vx -= px * A.im; A.vy -= py * A.im; A.w -= A.ii * cross(j.rax, j.ray, px, py);
      B.vx += px * B.im; B.vy += py * B.im; B.w += B.ii * cross(j.rbx, j.rby, px, py);
    }
    return { W, body, remove, joint, step, setShape, wake };
  }

  // ================= partículas =================
  // Todo en px / segundos / grados salvo velocidad y gravedad (casillas/seg y casillas/seg², como el resto del motor).
  const PFX_BASE = { launchNumPerSec: 30, launchAngle: 90, spread: 40, startSpeed: 2.5, speedVar: 30, duration: 1, lifeVar: 30, colorFrom: '#ffd43b', colorTo: '#ff4d6d', rainbow: false,
    scaleOnBegin: 6, scaleOnEnd: 1, sizeVar: 0, transparentOnBegin: 100, transparentOnEnd: 0, gravityDir: 0, windX: 0, drag: 0, rotSpeed: 0, mapping: 'circulo', image: '', additive: true,
    shape: 'caja', shapeSize: 0, space: 'mundo', burstOnStart: 0 };
  const PFX_PRESETS = {
    fuego: { label: 'Fuego', launchNumPerSec: 70, spread: 22, startSpeed: 1.8, speedVar: 40, duration: 0.8, lifeVar: 40, colorFrom: '#ffe680', colorTo: '#ff3b00', scaleOnBegin: 12, scaleOnEnd: 2, transparentOnBegin: 85, gravityDir: -1.2, drag: 0.6, mapping: 'suave', shape: 'circulo', shapeSize: 6 },
    humo: { label: 'Humo', launchNumPerSec: 18, spread: 20, startSpeed: 0.9, speedVar: 40, duration: 2.2, colorFrom: '#9a9a9a', colorTo: '#3a3a3a', scaleOnBegin: 10, scaleOnEnd: 34, transparentOnBegin: 55, gravityDir: -0.4, windX: 0.2, drag: 0.4, rotSpeed: 30, mapping: 'suave', additive: false, shape: 'circulo', shapeSize: 5 },
    chispas: { label: 'Chispas', launchNumPerSec: 40, spread: 120, startSpeed: 5, speedVar: 60, duration: 0.6, lifeVar: 50, colorFrom: '#fff2a8', colorTo: '#ff9d00', scaleOnBegin: 4, scaleOnEnd: 0.5, gravityDir: 9, drag: 0.3, mapping: 'chispa', shape: 'punto' },
    explosion: { label: 'Explosión', launchNumPerSec: 0, spread: 360, startSpeed: 6, speedVar: 60, duration: 0.7, lifeVar: 40, colorFrom: '#fff1a8', colorTo: '#ff3d00', scaleOnBegin: 14, scaleOnEnd: 2, gravityDir: 2, drag: 2.2, mapping: 'suave', shape: 'circulo', shapeSize: 4, playType: 'comando' },
    polvo: { label: 'Polvo', launchNumPerSec: 25, spread: 160, startSpeed: 1, speedVar: 50, duration: 0.6, lifeVar: 40, colorFrom: '#d9c6a0', colorTo: '#b59f78', scaleOnBegin: 6, scaleOnEnd: 14, transparentOnBegin: 70, gravityDir: -0.2, drag: 1.5, mapping: 'suave', additive: false, shape: 'linea', shapeSize: 10 },
    magia: { label: 'Magia', launchNumPerSec: 35, spread: 360, startSpeed: 1.2, speedVar: 60, duration: 1.2, lifeVar: 40, colorFrom: '#b48aff', colorTo: '#4dd9e8', scaleOnBegin: 8, scaleOnEnd: 0.5, gravityDir: -0.5, drag: 0.3, rotSpeed: 120, mapping: 'estrella', shape: 'circulo', shapeSize: 14 },
    lluvia: { label: 'Lluvia', launchNumPerSec: 120, launchAngle: 255, spread: 4, startSpeed: 14, speedVar: 20, duration: 0.7, lifeVar: 20, colorFrom: '#9fd3ff', colorTo: '#9fd3ff', scaleOnBegin: 3, scaleOnEnd: 3, transparentOnBegin: 70, transparentOnEnd: 60, mapping: 'chispa', additive: false, shape: 'linea', shapeSize: 300 },
    nieve: { label: 'Nieve', launchNumPerSec: 40, launchAngle: 270, spread: 40, startSpeed: 0.8, speedVar: 50, duration: 5, lifeVar: 30, colorFrom: '#ffffff', colorTo: '#ffffff', scaleOnBegin: 5, scaleOnEnd: 4, transparentOnBegin: 90, gravityDir: 0.3, windX: 0.3, additive: false, shape: 'linea', shapeSize: 300 },
    sangre: { label: 'Sangre', launchNumPerSec: 0, spread: 100, startSpeed: 4, speedVar: 60, duration: 0.6, lifeVar: 40, colorFrom: '#c1121f', colorTo: '#5a0a10', scaleOnBegin: 5, scaleOnEnd: 2, gravityDir: 14, drag: 0.2, additive: false, shape: 'punto', playType: 'comando' },
    confeti: { label: 'Confeti', launchNumPerSec: 0, spread: 80, startSpeed: 7, speedVar: 50, duration: 2.2, lifeVar: 30, rainbow: true, scaleOnBegin: 6, scaleOnEnd: 5, gravityDir: 8, drag: 0.8, rotSpeed: 360, mapping: 'cuadrado', additive: false, shape: 'punto', playType: 'comando' },
    burbujas: { label: 'Burbujas', launchNumPerSec: 8, spread: 30, startSpeed: 0.7, speedVar: 40, duration: 3, lifeVar: 30, colorFrom: '#bfefff', colorTo: '#ffffff', scaleOnBegin: 8, scaleOnEnd: 14, transparentOnBegin: 70, gravityDir: -0.6, mapping: 'anillo', additive: false, shape: 'linea', shapeSize: 14 },
    hojas: { label: 'Hojas', launchNumPerSec: 6, launchAngle: 270, spread: 60, startSpeed: 0.6, duration: 4, colorFrom: '#6bbf3a', colorTo: '#c98a2b', scaleOnBegin: 7, scaleOnEnd: 6, gravityDir: 0.8, windX: 0.5, rotSpeed: 120, mapping: 'cuadrado', additive: false, shape: 'linea', shapeSize: 200 },
    estrellas: { label: 'Estrellas', launchNumPerSec: 12, spread: 360, startSpeed: 0.5, duration: 1.5, colorFrom: '#fff6a8', colorTo: '#ffffff', scaleOnBegin: 10, scaleOnEnd: 0, rotSpeed: 90, mapping: 'estrella', shape: 'circulo', shapeSize: 20 }
  };
  const PFX_COLOR_CACHE = new Map(), PFX_SOFT = new Map();
  function pfxPreset(name) { return Object.assign({}, PFX_BASE, PFX_PRESETS[name] || {}); }
  function pfxColor(c1, c2, k) { const st = Math.round(Math.max(0, Math.min(1, k)) * 16), key = c1 + '|' + c2 + '|' + st; let v = PFX_COLOR_CACHE.get(key); if (!v) { v = lerpColor(c1, c2, st / 16); if (PFX_COLOR_CACHE.size > 3000) PFX_COLOR_CACHE.clear(); PFX_COLOR_CACHE.set(key, v); } return v; }
  function pfxSoft(col) {
    let c = PFX_SOFT.get(col);
    if (!c) { c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, col); gr.addColorStop(0.45, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
      if (PFX_SOFT.size > 200) PFX_SOFT.clear(); PFX_SOFT.set(col, c); }
    return c;
  }
  // suelta n partículas en la lista. (cx, cy) = centro del emisor, (w, h) = su tamaño; ex = { lid, em, face }
  function pfxEmit(list, p, cx, cy, w, h, n, ex) {
    ex = ex || {};
    const G = (k, d) => p[k] == null || p[k] === '' ? d : num(p[k]);
    const ang0 = G('launchAngle', 90), spread = G('spread', 40), sp0 = G('startSpeed', 2.5) * CELL, spv = G('speedVar', 30) / 100, life0 = Math.max(0.05, G('duration', 1)), lv = G('lifeVar', 30) / 100;
    const shape = p.shape || 'caja', ss = G('shapeSize', 0), sv = G('sizeVar', 0) / 100, rs = G('rotSpeed', 0) * Math.PI / 180, local = p.space === 'local' && ex.em, rb = !!p.rainbow;
    for (let i = 0; i < n && list.length < 4000; i++) {
      let ox = 0, oy = 0;
      if (shape === 'caja') { const bw = ss > 0 ? ss * 2 : w * 0.6, bh = ss > 0 ? ss * 2 : h * 0.6; ox = (Math.random() - 0.5) * bw; oy = (Math.random() - 0.5) * bh; }
      else if (shape === 'circulo') { const r = Math.sqrt(Math.random()) * ss, t = Math.random() * 6.2832; ox = Math.cos(t) * r; oy = Math.sin(t) * r; }
      else if (shape === 'linea') ox = (Math.random() - 0.5) * ss * 2;
      const ang = (ang0 + (Math.random() - 0.5) * spread) * Math.PI / 180, sp = sp0 * (1 - spv + Math.random() * spv * 2);
      list.push({ x: local ? ox : cx + ox, y: local ? oy : cy + oy, vx: Math.cos(ang) * sp, vy: -Math.sin(ang) * sp, t: 0, life: life0 * (1 - lv + Math.random() * lv * 2), p,
        rot: Math.random() * 6.2832, vr: rs * (Math.random() * 2 - 1), sz: 1 + (Math.random() * 2 - 1) * sv, rb, hue: Math.random() * 360, lid: ex.lid, em: local ? ex.em : null, local: !!local });
    }
  }
  function pfxStep(list, dt) {
    let j = 0;
    for (let i = 0; i < list.length; i++) {
      const q = list[i], p = q.p; q.t += dt; if (q.t >= q.life) continue;
      q.vy += num(p.gravityDir || 0) * CELL * dt; q.vx += num(p.windX || 0) * CELL * dt;
      const dr = num(p.drag || 0); if (dr > 0) { const f = Math.max(0, 1 - dr * dt); q.vx *= f; q.vy *= f; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      list[j++] = q;
    }
    list.length = j;
  }
  function pfxDraw(ctx, list, imgFor) {
    if (!list.length) return;
    ctx.save(); let comp = '';
    for (const q of list) {
      const p = q.p, k = q.t / q.life;
      const b = num(p.scaleOnBegin == null ? 6 : p.scaleOnBegin), e = num(p.scaleOnEnd == null ? 1 : p.scaleOnEnd), sz = Math.max(0.5, (b + (e - b) * k) * q.sz);
      const a0 = num(p.transparentOnBegin == null ? 100 : p.transparentOnBegin), a1 = num(p.transparentOnEnd || 0), al = Math.max(0, Math.min(1, (a0 + (a1 - a0) * k) / 100)); if (al < 0.004) continue;
      const cm = p.additive === false ? 'source-over' : 'lighter'; if (cm !== comp) { ctx.globalCompositeOperation = cm; comp = cm; }
      ctx.globalAlpha = al;
      let x = q.x, y = q.y; if (q.local && q.em) { x += q.em.x + q.em.w / 2; y += q.em.y + q.em.h / 2; }
      const col = q.rb ? 'hsl(' + (q.hue | 0) + ',90%,60%)' : pfxColor(p.colorFrom || '#ffd43b', p.colorTo || '#ff4d6d', k), m = p.mapping || 'circulo';
      if (m === 'suave') { ctx.drawImage(pfxSoft(q.rb ? 'hsl(' + ((q.hue / 20 | 0) * 20) + ',90%,60%)' : col), x - sz, y - sz, sz * 2, sz * 2); continue; }
      ctx.fillStyle = col; ctx.strokeStyle = col;
      if (m === 'cuadrado') { ctx.save(); ctx.translate(x, y); ctx.rotate(q.rot); ctx.fillRect(-sz / 2, -sz / 2, sz, sz * 0.7); ctx.restore(); }
      else if (m === 'estrella') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? sz * 0.25 : sz * 0.6, an = q.rot + i * Math.PI / 5; ctx.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); } ctx.closePath(); ctx.fill(); }
      else if (m === 'chispa') { const sp = Math.hypot(q.vx, q.vy) || 1, len = Math.min(sz * 3 + sp * 0.03, 60); ctx.lineWidth = Math.max(1, sz * 0.4); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - q.vx / sp * len, y - q.vy / sp * len); ctx.stroke(); }
      else if (m === 'anillo') { ctx.lineWidth = Math.max(1, sz * 0.12); ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, 6.2832); ctx.stroke(); }
      else if (m === 'imagen') { const im = imgFor && imgFor(p.image); if (im && (im.width || im.naturalWidth)) { const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight, r = iw / ih; ctx.save(); ctx.translate(x, y); ctx.rotate(q.rot); ctx.drawImage(im, -sz * r / 2, -sz / 2, sz * r, sz); ctx.restore(); } else { ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, 6.2832); ctx.fill(); } }
      else { ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, 6.2832); ctx.fill(); }
    }
    ctx.restore();
  }

  function Runtime(canvas, project, opts) {
    // capas de tiles extra: las que tienen colisión se funden con la capa principal
    project = Object.assign({}, project, { scenes: (project.scenes || []).map(sc => { const ls = sc.layers || []; if (!ls.some(l => l.solid)) return sc; const t = Object.assign({}, sc.tiles); ls.forEach(l => { if (l.solid) for (const k in l.tiles) if (!t[k]) t[k] = l.tiles[k]; }); return Object.assign({}, sc, { tiles: t, layers: ls.filter(l => !l.solid) }); }) });
    opts = opts || {};
    const ctx = canvas.getContext('2d');
    const assetsById = {}; (project.assets || []).forEach(a => assetsById[a.id] = a);
    const assetsByName = {}; (project.assets || []).forEach(a => { if (a.name && !assetsByName[a.name]) assetsByName[a.name] = a; });
    const pfxImg = (n) => { const as = assetsByName[n]; if (!as) return null; if (as.image) return getImg(as.image); return as.frames && as.frames[0] ? spriteCanvas(as.frames[0], as.pxSize) : null; };
    setAssetLookup((id) => assetsById[id] || (project.assets || []).find(x => x.name === id) || null);
    let phys = null, ragdolls = [], realOn = true;
    function physStatics(x0, y0, x1, y1, b) {
      const out = tileRects(x0, y0, x1, y1);
      for (const s of solidActors({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })) if (!s._rb && s.solid && !s.dead && !s.hidden) out.push({ x: s.x, y: s.y, w: s.w, h: s.h, oneWay: s.oneWay });
      for (const k of kinActors) if (k.x < x1 && k.x + k.w > x0 && k.y < y1 && k.y + k.h > y0) out.push({ x: k.x, y: k.y, w: k.w, h: k.h, kin: true, vx: k._ivx || 0, vy: k._ivy || 0, friction: 0.4 });
      return out;
    }
    let kinActors = [];
    function newPhys() { phys = Phys({ gravity: num(S().gravity), statics: physStatics }); if (!num(S().gravity)) phys.W.topDown = true; ragdolls = []; realOn = S().realPhysics !== false; }
    function addRB(a) {
      const r = a.C.RigidBody; if (!r || !phys || !realOn || a._rb) return;
      const circle = r.shape === 'circulo' || !!(a._shape && a._shape.type === 'circle');
      a._rb = phys.body({ x: a.x + a.w / 2, y: a.y + a.h / 2, a: (a.rot || 0) * Math.PI / 180, vx: a.vx, vy: a.vy, type: r.bodyType === 'estatico' ? 'static' : 'dynamic',
        shape: circle ? { type: 'circle', r: Math.min(a.w, a.h) / 2 } : { type: 'box', hw: a.w / 2, hh: a.h / 2 }, density: num(r.density == null ? 1 : r.density), friction: num(r.friction == null ? 0.5 : r.friction),
        rest: num(r.bounce == null ? 0.1 : r.bounce), gScale: num(r.gScale == null ? 1 : r.gScale), fixedRot: !!r.fixedRot, damp: phys.W.topDown ? 3 : num(r.damp == null ? 0.02 : r.damp), user: a });
      a.physics = 'rigido'; a.solid = r.solidForPlayer !== false; a._touchy = true; a._sx = a.x; a._sy = a.y; a._svx = a.vx; a._svy = a.vy;
    }
    function dropRB(a) { if (a._rb && phys) phys.remove(a._rb); a._rb = null; if (a.C && a.C.RigidBody) { a.physics = 'dinamico'; a.gravityScale = num(a.C.RigidBody.gScale == null ? 1 : a.C.RigidBody.gScale); a.rot = 0; } }
    function setRealPhysics(on) { realOn = !!on; for (const a of actors) if (a.C && a.C.RigidBody) { if (realOn) addRB(a); else dropRB(a); } }
    function physStep(dt) {
      if (!phys) return;
      kinActors = []; let any = ragdolls.length > 0;
      for (const a of actors) { if (a.dead) continue; if (a._rb) { any = true; const b = a._rb;
          if (a.x !== a._sx || a.y !== a._sy) { b.x = a.x + a.w / 2; b.y = a.y + a.h / 2; phys.wake(b); }
          if (a.vx !== a._svx || a.vy !== a._svy) { b.vx = a.vx; b.vy = a.vy; phys.wake(b); } }
        else if (a.physics === 'dinamico' && !a.hud && !a.hidden && a._act) kinActors.push(a); }
      if (!any) return;
      phys.W.gravity = num(S().gravity);
      phys.step(dt / 2); phys.step(dt / 2);
      for (const a of actors) if (a._rb && !a.dead) { const b = a._rb; a.x = b.x - a.w / 2; a.y = b.y - a.h / 2; a.rot = b.a * 180 / Math.PI; a.vx = b.vx; a.vy = b.vy; a._sx = a.x; a._sy = a.y; a._svx = a.vx; a._svy = a.vy;
        if (b.y > H() + 400) { killObj(a, null, true); } }
      for (const r of ragdolls) if (r.ttl > 0) { r.ttl -= dt; if (r.ttl <= 0) r.parts.forEach(p => phys.remove(p.b)); }
      ragdolls = ragdolls.filter(r => r.ttl > 0 || r.ttl === -1);
    }
    // ---- esqueletos ----
    function skelUpdate(a, dt) {
      const sk = a.skeleton, sc = a.C.Skeleton; if (!sk || !sk.bones || !sk.bones.length || !sc) return;
      const st = a._sk || (a._sk = { anim: null, t: 0, forced: null, jig: {} });
      let want = st.forced;
      if (!want && sc.auto !== false) {
        if (a._swT > 0 && a._swT > num(a.C.Sword && a.C.Sword.interval || 0.4) - 0.3) want = sc.animAttack || 'atacar';
        else if (a.physics === 'dinamico' && !a.grounded && !a._ladder && Math.abs(a.vy) > 40) want = sc.animJump || 'saltar';
        else if (Math.abs(a.vx) > 12 || (a.physics !== 'dinamico' && Math.abs(a.vy) > 12)) want = sc.animWalk || 'caminar';
        else want = sc.animIdle || 'quieto';
      } else if (!want) want = sc.animIdle || 'quieto';
      if (want !== st.anim) { st.anim = want; st.t = 0; }
      st.t += dt * num(sc.speed == null ? 1 : sc.speed);
      const loc = skelEval(sk, st.anim, st.t), f = a.face === -1 && a.flip !== false ? -1 : 1, cx = a.x + a.w / 2, cy = a.y + a.h / 2, g = num(S().gravity) || 600;
      a._pose = skelWorld(sk, loc, (b, w) => {
        if (!b.phys) return;
        const len = +b.len || 10, J = st.jig[b.id] || (st.jig[b.id] = null);
        const ox = cx + w.x * f, oy = cy + w.y, tx = ox + Math.cos(w.a) * len * f, ty = oy + Math.sin(w.a) * len;
        let p = J; if (!p) p = st.jig[b.id] = { x: tx, y: ty, px: tx, py: ty };
        const nx = p.x + (p.x - p.px) * 0.9, ny = p.y + (p.y - p.py) * 0.9 + g * 0.25 * dt * dt; p.px = p.x; p.py = p.y; p.x = nx; p.y = ny;
        const k = Math.max(0.02, Math.min(1, num(b.stiff == null ? 0.2 : b.stiff))); p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
        const dx = p.x - ox, dy = p.y - oy, d = Math.hypot(dx, dy) || 1; p.x = ox + dx / d * len; p.y = oy + dy / d * len;
        w.a = Math.atan2(dy, dx * f);
      });
    }
    let corpses = [], parts = [];
    function emit(a, n, cfg) {
      const p = cfg || a.C.ParticleEffect; if (!p) return;
      pfxEmit(parts, p, a.x + a.w / 2, a.y + a.h / 2, a.w, a.h, n, { lid: a.lid, em: a, face: a.face });
    }
    function levelGain(a, n) { const L = a.C.LevelComp; if (!L) return; L.lvl = num(L.lvl || 1); L.exp = num(L.exp || 0) + n; let up = false;
      while (L.exp >= num(L.expLimit || 5)) { L.exp -= num(L.expLimit || 5); L.lvl++; L.expLimit = num(L.expLimit || 5) + num(L.expGrow || 0); up = true; }
      if (up) { playSound('levelUp'); fx.push({ k: 'num', text: 'Nv. ' + L.lvl, x: a.x + a.w / 2, y: a.y - 8, t: 1.2, crit: true }); if (L.levelUpEvents && L.levelUpEvents.length) runScript(L.levelUpEvents, a, { 'Nivel': L.lvl }); } }
    function useItem(it, by) { const u = it.C && it.C.ItemUseProp; if (!u) return; if (u.useEvents && u.useEvents.length) runScript(u.useEvents, it, { 'Usuario': by || null }, true); if (u.disposable !== false) killObj(it, null, true); }
    // ¿el Movimiento tiene animaciones puestas? (Movimiento → Animación)
    function moverAnims(a) { const m = a.C.Mover; if (!m) return null; if (m._hasA == null) m._hasA = Object.keys(m).some(k => /AnimId$/.test(k) && m[k]); return m._hasA ? m : null; }
    function animUpdate(a, dt) {
      const M = moverAnims(a), c = a.C.Animator || {};
      if (!a.C.Animator && !M && !(a._as && a._as.forced)) return;
      const st = a._as || (a._as = { forced: null, cur: null, t: 0 });
      if (a._hurtT > 0) a._hurtT -= dt; if (a._shotT > 0) a._shotT -= dt;
      const has = (n) => n && findAnim(a, n);
      const topDown = !num(S().gravity) || a.physics !== 'dinamico' || (a.C.Mover && a.C.Mover.moveType === 'volar');
      const moving = Math.abs(a.vx) > 12 || (topDown && Math.abs(a.vy) > 12);
      // dirección para animaciones de 4 direcciones (RPG / Undertale)
      if (moving) a._dir = topDown && Math.abs(a.vy) > Math.abs(a.vx) ? (a.vy < 0 ? 'Up' : 'Down') : (a.vx < 0 ? 'Left' : 'Right');
      else if (!a._dir) a._dir = topDown ? 'Down' : (a.face === -1 ? 'Left' : 'Right');
      let want = st.forced, noFlip = false;
      if (!want && c.auto !== false) {
        const idle = (M && M.idleAnimId) || c.animIdle, run = (M && M.runAnimId) || c.animWalk;
        if (a._hurtT > 0 && has(c.animHurt)) want = c.animHurt;
        else if ((a._shotT > 0 || (a._swT > 0 && a._swT > num(a.C.Sword && a.C.Sword.interval || 0.4) - 0.3)) && has(c.animAttack)) want = c.animAttack;
        else if (a._ladder && has(M && (moving || Math.abs(a.vy) > 12 ? M.ladderMoveAnimId : M.ladderIdleAnimId))) want = moving || Math.abs(a.vy) > 12 ? M.ladderMoveAnimId : M.ladderIdleAnimId;
        else if (a._ladder && has(c.animClimb)) want = c.animClimb;
        else if (M && M.enabelClimbWall && a._wallT > 0 && !a.grounded && has(M.clambWallAnimId)) want = M.clambWallAnimId;
        else if (!topDown && !a.grounded && !a._ladder && Math.abs(a.vy) > 40) { const j = (M && M.jumpAnimId) || c.animJump, f = (M && M.fallAnimId) || c.animFall; want = a.vy > 0 && has(f) ? f : (has(j) ? j : (moving ? run : idle)); }
        else if (M && M.dirAnims) {
          const base = moving ? 'run' : 'idle', d = a._dir, k = M[base + d + 'AnimId'];
          if (has(k)) { want = k; noFlip = true; }
          else if (d === 'Left' && has(M[base + 'RightAnimId'])) { want = M[base + 'RightAnimId']; a.face = -1; }
          else want = moving ? run : idle;
          if (d === 'Up' || d === 'Down') noFlip = true;
        }
        else want = moving ? run : idle;
      }
      a._noFlip = noFlip;
      if (!want || !findAnim(a, want)) { const idle = (M && M.idleAnimId) || c.animIdle; want = has(idle) ? idle : (a.mainAnim || 'quieto'); }
      if (want !== st.cur) { st.cur = want; st.t = 0; st.paused = false; }
      if (!st.paused) { const sp = dt * num(c.speed == null ? 1 : c.speed); st.t += sp; st.free = (st.free || 0) + sp; }
      let an = findAnim(a, want);
      if (st.forced && an && an !== 'main') {
        if (st.mode === 'loop' || st.mode === 'cont') an = st._lv && st._lv.src === an ? st._lv.v : (st._lv = { src: an, v: Object.assign({}, an, { loop: true }) }).v;
        else if (st.mode === 'once' || st.mode === 'back') { an = st._lv && st._lv.src === an ? st._lv.v : (st._lv = { src: an, v: Object.assign({}, an, { loop: false }) }).v; if (st.mode === 'back' && st.t >= animDur(a, an) + 0.05) { st.forced = null; st.mode = null; } }
        else if (an.loop === false && st.t >= animDur(a, an) + 0.05) st.forced = null;
      }
      a._anim = an; a._animT = st.forced && st.mode === 'cont' ? (st.free || 0) : st.t;
    }
    function playAnim(t, name, mode) { const st = t._as || (t._as = { t: 0 }); name = String(name || ''); if (!findAnim(t, name)) return; if (mode === 'cont' && st.forced === name && st.mode === 'cont') { st.paused = false; return; } if (st.forced === name && st.mode === mode && !st.paused) return; st.forced = name; st.mode = mode || 'back'; st.cur = null; st.paused = false; }
    function makeRagdoll(a, kick) {
      const sk = a.skeleton; if (!sk || !sk.bones || !sk.bones.length || !phys) return false;
      if (!a._pose) skelUpdate(a, 0);
      const W0 = a._pose || skelWorld(sk, skelEval(sk, null, 0)), f = a.face === -1 && a.flip !== false ? -1 : 1, cx = a.x + a.w / 2, cy = a.y + a.h / 2, grp = 1000 + a._uid, parts = {}, list = [];
      for (const b of boneOrder(sk)) { const w = W0[b.id]; if (!w) continue; const len = Math.max(4, +b.len || 10), th = Math.max(3, +b.th || 6);
        const ox = cx + w.x * f, oy = cy + w.y, ang = f > 0 ? w.a : Math.PI - w.a;
        const bx = ox + Math.cos(ang) * len / 2, by = oy + Math.sin(ang) * len / 2;
        const body = phys.body({ x: bx, y: by, a: ang, vx: a.vx + (kick ? kick[0] : 0) + (Math.random() - 0.5) * 60, vy: a.vy + (kick ? kick[1] : -150), shape: { type: 'box', hw: len / 2, hh: th / 2 }, density: 0.6, friction: 0.7, rest: 0.05, group: grp, damp: 0.1 });
        body.noSleep = false; parts[b.id] = body; list.push({ b: body, bone: b, f });
        if (b.parent && parts[b.parent]) phys.joint(parts[b.parent], body, ox, oy, { lo: -1.3, hi: 1.3 }); }
      ragdolls.push({ parts: list, ttl: num(a.C.Skeleton && a.C.Skeleton.ragdollTime != null ? a.C.Skeleton.ragdollTime : 5) || -1, sk });
      return true;
    }
    let sceneIdx = opts.scene || 0;
    let actors = [], vars = {}, keys = new Set(), pressed = new Set(), released = new Set(), clicks = []; let simQ = [], simUp = [];
    let pairMap = new Map(), contacts = new Set(), overlay = null, time = 0, uid = 1, spawnQ = [], cam = { x: 0, y: 0 };
    let raf = 0, last = 0, acc = 0, running = true, pendingScene = null;
    const S = () => project.scenes[sceneIdx];
    const W = () => S().cols * CELL, H = () => S().rows * CELL;

    const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // en celular el lienzo se dibuja a 1.5x como máximo (mucho más fluido)
    let shaderLow = 0;   // con un shader encendido el juego se dibuja con un tope de píxeles (si no, en el celular iba a 5 fps)
    function resetVars() { vars = {}; (project.vars || []).forEach(v => vars[v.name] = KIT.initVar(v)); }
    const SAVE = KIT.store(project.id || project.name);
    const mouse = { sx: 0, sy: 0, down: false };
    // ajustes técnicos que se cambian con scripts (Sistema → Técnico)
    const tech = { fps: 0, timeScale: 1, paused: false, showFPS: false, smooth: null, lastDraw: 0, measured: 60, frames: 0, fpsT: 0 };
    function inst(asset, x, y, face) {
      const a = Object.assign({}, asset);
      a.assetId = asset.id; a.tag = asset.team; a.x = x; a.y = y; a.face = face || 1;
      a.rot = num(asset.angle || 0); if (asset.opacity != null && asset.opacity !== '') a.alpha = Math.max(0, Math.min(1, num(asset.opacity) / 100)); if (asset.active === false) a.hidden = true;
      a._uid = uid++; a.vx = 0; a.vy = 0; a.mx = 0; a.my = 0; a.grounded = false; a.dead = false; a.timers = {}; a.say = null;
      a.scripts = asset.scripts || [];
      let ev = evIndex.get(asset);
      if (!ev) { ev = new Set(a.scripts.map(sc => sc.ev)); evIndex.set(asset, ev); }
      a._ev = ev;
      if (asset.col && asset.col.type && asset.cat !== 'tile' && asset.cat !== 'deco' && asset.cat !== 'ui') applyBodyShape(a, asset.col);
      setupComps(a, asset);
      a._touchy = a._touchy || ev.has('choque') || (a.logics && a.logics.some(l => l.trig === 'touch' || l.trig === 'untouch')) || !!(a.C && (a.C.Damager || a.C.PickProp || a.C.Spring || a.C.Portal || a.C.TrapPlatform || a.C.Hper));
      return a;
    }
    const evIndex = new WeakMap();
    // forma del cuerpo (línea verde del editor): la caja física pasa a ser la de la forma y el dibujo se desplaza
    function shapeBox(c, sw, sh) {
      const cx = sw / 2 + (+c.ox || 0), cy = sh / 2 + (+c.oy || 0);
      if (c.type === 'circle') { const r = Math.max(1, +c.r || Math.min(sw, sh) / 2); return { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }; }
      if (c.type === 'poly' && c.pts && c.pts.length >= 3) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; c.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); return { x: cx + x0, y: cy + y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }; }
      const w = Math.max(1, +c.w || sw), h = Math.max(1, +c.h || sh); return { x: cx - w / 2, y: cy - h / 2, w, h };
    }
    function applyBodyShape(a, c) {
      const b = shapeBox(c, a.w, a.h);
      if (Math.abs(b.x) < 0.01 && Math.abs(b.y) < 0.01 && Math.abs(b.w - a.w) < 0.01 && Math.abs(b.h - a.h) < 0.01 && c.type === 'rect') return;
      a._spr = { bx: b.x, by: b.y, w: a.w, h: a.h }; a.x += b.x; a.y += b.y; a.w = b.w; a.h = b.h; a._shape = c;
    }
    // forma en el mundo: { k:'c', x, y, r } o { k:'p', pts:[[x,y]...] }
    function worldShape(a, c, box) {
      const fl = a.face === -1 && a.flip !== false && !a._noFlip ? -1 : 1;
      let cx, cy;
      if (box) { cx = a.x + a.w / 2 - (box.x + box.w / 2 - (a._spr ? a._spr.w : a.w) / 2) * fl; cy = a.y + a.h / 2 - (box.y + box.h / 2 - (a._spr ? a._spr.h : a.h) / 2); }
      else { cx = a.x + a.w / 2; cy = a.y + a.h / 2; }
      const ox = cx + (+c.ox || 0) * fl, oy = cy + (+c.oy || 0);
      if (c.type === 'circle') return { k: 'c', x: ox, y: oy, r: Math.max(1, +c.r || 1) };
      if (c.type === 'poly' && c.pts && c.pts.length >= 3) return { k: 'p', pts: c.pts.map(([x, y]) => [ox + x * fl, oy + y]), tris: trisOf(c.pts) };
      const w = (+c.w || a.w) / 2, h = (+c.h || a.h) / 2; return { k: 'p', pts: [[ox - w, oy - h], [ox + w, oy - h], [ox + w, oy + h], [ox - w, oy + h]] };
    }
    function bodyWS(a) { if (!a._shape || a._shape.type === 'rect') return { k: 'p', pts: [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.h], [a.x, a.y + a.h]] }; return worldShape(a, a._shape, shapeBox(a._shape, a._spr.w, a._spr.h)); }
    function sensorWS(a) { const c = a.C && a.C.Collider && a.C.Collider.shape; if (!c || !c.type) return null; return a._shape ? worldShape(a, c, shapeBox(a._shape, a._spr.w, a._spr.h)) : worldShape(a, c, null); }
    // ---- polígonos cóncavos (como una «C»): se parten en triángulos, que sí son convexos ----
    const _triCache = new WeakMap();
    function polyConcave(P) {
      let sg = 0; const n = P.length;
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n], cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(cr) < 1e-9) continue; const q = cr > 0 ? 1 : -1; if (sg && q !== sg) return true; sg = q; }
      return false;
    }
    function triangulate(P) {   // recorte de orejas; devuelve ternas de índices
      const n = P.length; let idx = []; for (let i = 0; i < n; i++) idx.push(i);
      let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      if (area < 0) idx.reverse();
      const cross = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
      const inside = (k, a, b, c) => { const e = 1e-7; return cross(a, b, k) > e && cross(b, c, k) > e && cross(c, a, k) > e; };
      const tris = [];
      while (idx.length > 3) {
        let cut = false;
        for (let i = 0; i < idx.length; i++) {
          const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
          if (cross(a, b, c) <= 1e-9) continue;
          let ok = true; for (const k of idx) { if (k === a || k === b || k === c) continue; if (inside(k, a, b, c)) { ok = false; break; } }
          if (ok) { tris.push([a, b, c]); idx.splice(i, 1); cut = true; break; }
        }
        if (!cut) { for (let k = 1; k < idx.length - 1; k++) tris.push([idx[0], idx[k], idx[k + 1]]); idx = []; break; }   // forma rara (se cruza): abanico
      }
      if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
      return tris;
    }
    function trisOf(pts) {   // null si la forma es convexa
      let sum = pts.length; for (let i = 0; i < pts.length; i++) sum = sum * 1.000003 + pts[i][0] * (i + 1.3) + pts[i][1] * (i + 2.7);
      const c = _triCache.get(pts); if (c && c.sum === sum) return c.t;
      const t = polyConcave(pts) ? triangulate(pts) : null; _triCache.set(pts, { sum, t }); return t;
    }
    const shapePieces = (S) => S.tris ? S.tris.map(t => ({ k: 'p', pts: [S.pts[t[0]], S.pts[t[1]], S.pts[t[2]]] })) : [S];
    function shapesHit(A, B, eps) {
      if (!A.tris && !B.tris) return convexHit(A, B, eps);
      const PA = shapePieces(A), PB = shapePieces(B);
      for (const a of PA) for (const b of PB) if (convexHit(a, b, eps)) return true;
      return false;
    }
    function convexHit(A, B, eps) {
      const e = eps || 0;
      if (A.k === 'c' && B.k === 'c') return Math.hypot(A.x - B.x, A.y - B.y) <= A.r + B.r - e;
      if (A.k === 'c') return convexHit(B, A, eps);
      const axes = [], add = (P) => { for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; const nx = y1 - y2, ny = x2 - x1, l = Math.hypot(nx, ny) || 1; axes.push([nx / l, ny / l]); } };
      add(A.pts); if (B.k === 'p') add(B.pts); else { let best = null, bd = 1e18; for (const [x, y] of A.pts) { const d = (x - B.x) ** 2 + (y - B.y) ** 2; if (d < bd) { bd = d; best = [x, y]; } } const l = Math.sqrt(bd) || 1; axes.push([(best[0] - B.x) / l, (best[1] - B.y) / l]); }
      for (const [nx, ny] of axes) {
        let a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18;
        for (const [x, y] of A.pts) { const d = x * nx + y * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
        if (B.k === 'p') for (const [x, y] of B.pts) { const d = x * nx + y * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); } else { const d = B.x * nx + B.y * ny; b0 = d - B.r; b1 = d + B.r; }
        if (a1 < b0 + e || b1 < a0 + e) return false;
      }
      return true;
    }
    function bodiesTouch(a, b) { if (!a._shape && !b._shape) return true; return shapesHit(bodyWS(a), bodyWS(b)); }
    function firstMap() { const k = project.scenes.findIndex(s => s.kind !== 'ui'); return k < 0 ? 0 : k; }
    function loadScene(i) {
      sceneIdx = Math.max(0, Math.min(project.scenes.length - 1, i));
      if (project.scenes[sceneIdx].kind === 'ui') sceneIdx = firstMap();
      uiLayers.slice().forEach(l => closeUI(l.idx)); uiPointers.clear(); uiKeys.forEach(k => keys.delete(k)); uiKeys.clear();
      camZoom = num(S().camZoom || 1) || 1; camZT = null; camTarget = null; camFixed = null; contacts = new Set(); pairMap = new Map(); spawnQ = []; overlay = null; time = 0; coroutines = []; tweens = []; toasts = []; fx = []; corpses = []; parts = []; vfx = []; camShake = null; logLines = [];
      actors = [];
      for (const o of S().objects || []) { const as = assetsById[o.asset]; if (!as || as.template) continue; const ia = inst(as, o.x, o.y, o.face); if (o.lid) ia.lid = o.lid; ia._oid = o.id; if (ia.C && ia.C.RedSync) ia._netSync = true; actors.push(ia); }
      newPhys(); actors.forEach(a => { if (a.C && a.C.RigidBody) addRB(a); });
      if (CS) { CS.sceneReset(); actors.forEach(a => CS.attach(a)); }
      actors.forEach(a => fire(a, 'inicio'));
      actors.forEach(a => startObj(a));
      if (typeof NET !== 'undefined' && NET.on && !NET.host) netSlaves();
      { const cur = S(), list = cur.uis || []; project.scenes.forEach((s, k) => { if (s.kind === 'ui' && (s.showOnStart || list.includes(s.id))) openUI(k); }); }
      updateCamera(true);
    }
    function fire(a, ev, test, other) {
      if (!a._ev.has(ev)) return;
      for (let i = 0; i < a.scripts.length; i++) {
        const sc = a.scripts[i];
        if (sc.ev !== ev || a.dead) continue;
        if (test && !test(sc.args || [], i)) continue;
        run(a, sc.actions || [], other);
      }
    }
    const matches = (p, o) => !p || p === '*' || o.name === p || (o.tag && o.tag === p) || (o.team && o.team === p);
    const assetByName = {}; (project.assets || []).forEach(x => { assetByName[x.id] = x; if (!(x.name in assetByName)) assetByName[x.name] = x; });
    const findAsset = (name) => assetByName[name];
    // =====================================================================
    //  COMPONENTES Y LÓGICA
    // =====================================================================
    const C = (a, k) => a.C && a.C[k];
    const cellSpeed = (v) => num(v) * CELL;          // casillas/seg -> px/seg
    const jumpV = (cells, g) => Math.sqrt(2 * Math.max(0.1, g) * Math.max(0.1, cells) * CELL);
    let coroutines = [];                               // scripts en ejecución
    let tweens = [];
    let toasts = [], fx = [], vfx = [], camShake = null, logLines = [];
    // ---------- scripts C# (estilo Unity) ----------
    let CS = null;
    { const csFiles = [], csAsset = {};
      const csUse = {};
      (project.assets || []).forEach(as => (as.cs || []).forEach(sc => { if (!sc || sc.off) return; if (sc.use) { (csUse[as.id] = csUse[as.id] || []).push(sc.name); return; } if (String(sc.code || '').trim()) { csAsset[csFiles.length] = as.id; csFiles.push({ name: (sc.name || 'Script') + '.' + ({ py: 'py', java: 'java', cpp: 'cpp' }[sc.lang] || 'cs'), lang: sc.lang || 'cs', code: String(sc.code) }); } }));
      (project.csLib || []).forEach(sc => { if (sc && !sc.off && String(sc.code || '').trim()) csFiles.push({ name: (sc.name || 'Codigo') + '.cs', code: String(sc.code) }); });
      if (csFiles.length && typeof ForjaCSLib === 'function') {
        const RTB = {
          CELL, get keys() { return keys; }, get pressed() { return pressed; }, get released() { return released; }, mouse,
          actors: () => actors, vars: () => vars, time: () => time, timeScale: () => tech.timeScale,
          getProp, setProp, callFn: (t, f, a) => callFn(t, f, a, {}), callFuncNow: (t, n, a) => callFuncNow(t, n, a, { self: t, params: {}, locals: {} }),
          kill: (a) => killObj(a, null, true), setCompOn, player: () => playerObj(), playSound: (k) => playSound(k),
          spawn: (name) => { const as = assetsById[name] || findAsset(name); if (!as || as.cat === 'tile') return null; const n = inst(as, 0, 0, 1); n._spawned = true; spawnQ.push(n); return n; },
          viewW: () => S().viewW || 640, viewH: () => S().viewH || 360,
          cam: () => ({ x: cam.x, y: cam.y, zoom: camZoom, cx: cam.x + (S().viewW || 640) / camZoom / 2, cy: cam.y + (S().viewH || 360) / camZoom / 2 }),
          loadScene: (sn) => { const i = typeof sn === 'number' ? sn : project.scenes.findIndex(x => x.name === sn); if (i >= 0 && i < project.scenes.length) pendingScene = i; else RTB.log('SceneManager.LoadScene: no existe la escena "' + sn + '"', 'error'); },
          sceneName: () => S().name, sceneIndex: () => sceneIdx, sceneCount: () => project.scenes.length, sys: (k) => sysProp(k), gravity: () => num(S().gravity || 900),
          touching: (a, b) => overlap(a, b, 1), wake: (a) => { if (a._rb && phys) phys.wake(a._rb); },
          raycast: (x0, y0, dx, dy, dist, self) => { const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const st = CELL / 8;
            for (let d = 0; d <= dist; d += st) { const x = x0 + dx * d, y = y0 + dy * d;
              for (const a of actors) { if (a.dead || a.hidden || a._noCol || a.hud || (self && a === self)) continue; if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) { if (d < 1 && Math.hypot(a.x + a.w / 2 - x0, a.y + a.h / 2 - y0) < Math.max(a.w, a.h) / 2) continue; return { a, x, y, d }; } }
              const t = tileAtPx(x, y); if (t) return { a: null, x, y, d, tile: true }; }
            return null; },
          overlap: (x, y, r) => actors.filter(a => !a.dead && !a.hidden && !a.hud && Math.max(a.x - x, 0, x - a.x - a.w) ** 2 + Math.max(a.y - y, 0, y - a.y - a.h) ** 2 <= r * r),
          log: (m, kind) => { const t = String(m); if (kind === 'error') console.error('[C#]', t); else console.log('[C#]', t); logLines.push({ text: t, t: kind === 'error' ? 10 : 6, col: kind === 'error' ? '#ff8a8a' : kind === 'warn' ? '#ffd166' : null }); if (logLines.length > 10) logLines.shift(); if (opts.onLog) opts.onLog(t, kind); },
          projectId: project.id, projectName: project.name, mobile: MOBILE
        };
        try { const lib = ForjaCSLib(); CS = lib.makeRuntime(RTB); const r = CS.load(csFiles, csAsset, csUse);
          if (r.errors) { CS = null; r.errors.slice(0, 6).forEach(e => logLines.push({ text: '❌ ' + (e.file ? e.file + ' línea ' + e.line + ': ' : '') + e.msg, t: 30, col: '#ff8a8a' })); console.error('[C#] errores', r.errors); if (opts.onLog) r.errors.forEach(e => opts.onLog((e.file ? e.file + ' línea ' + e.line + ': ' : '') + e.msg, 'error')); } }
        catch (e) { CS = null; console.error(e); logLines.push({ text: '❌ C#: ' + e.message, t: 30, col: '#ff8a8a' }); }
      }
    }
    function tileAtPx(x, y) { return tileRects(x, y, x + 1, y + 1).length > 0; }
    const tileComp = (t) => (t.comps && t.comps.find(c => c.type === 'Tile')) || null;
    function tileSolid(t) { const tc = tileComp(t); return tc ? tc.isBlock !== false : !!t.solid; }
    function tileShape(t) { const tc = tileComp(t); return tc ? (tc.tileShape || 'completo') : (t.hitbox || 'completo'); }

    function setupComps(a, asset) {
      a.C = {};
      (asset.comps || []).forEach(c => { a.C[c.type] = Object.assign({}, c); });
      a.logics = asset.logics || [];
      a._logicTimers = {};
      a._lgOff = {}; for (const lg of a.logics) if (lg.off) a._lgOff[lg.id] = true;
      if (asset.collide === false) a._noCol = true;
      if (asset.contacts === false) a._noTouch = true;
      if (asset.comps) {
        a.team = asset.team || 'neutral';
        if (a.C.Body) { a.physics = 'dinamico'; a.gravityScale = num(a.C.Body.gScale == null ? 1 : a.C.Body.gScale); }
        else if (a.C.Bloqueador) { a.physics = 'estatico'; a.solid = a.C.Bloqueador.isBlock !== false; a.oneWay = !!a.C.Bloqueador.oneWay; }
        else if (!a.C.Bullet) a.physics = 'ninguna';
        if (a.C.Mover && a.C.Mover.moveType === 'jugador') { a.cameraFollow = true; a.team = a.team === 'neutral' ? 'jugador' : a.team; }
        if (a.C.Hper) { a.C.Hper.hp = num(a.C.Hper.hpMax || 1); a._lock = 0; }
        if (a.C.Mover) { a._moving = a.C.Mover.moveType !== 'quieto'; a._jumps = 0; }
        if (a.C.Gun) a._gunT = 0;
        if (a.C.Bullet) a._life = num(a.C.Bullet.lifeTime || 3);
        if (a.C.GameLabel) { a.text = a.C.GameLabel.text; a.fontSize = num(a.C.GameLabel.size || 22); a.textColor = a.C.GameLabel.color || '#ffffff'; }
        if (a.C.RigidBody) { a.physics = a.C.RigidBody.bodyType === 'estatico' ? 'estatico' : 'dinamico'; a.solid = a.C.RigidBody.bodyType === 'estatico'; a.gravityScale = num(a.C.RigidBody.gScale == null ? 1 : a.C.RigidBody.gScale); }
        if (a.C.SingleSidePlatform && !a.C.Body) { const sp = a.C.SingleSidePlatform; const any = sp.top !== false || sp.bottom || sp.left || sp.right; a.physics = 'estatico'; a.solid = !!any; a.oneWay = sp.top !== false && !sp.bottom && !sp.left && !sp.right; }
        if (a.C.Switch) a._on = a.C.Switch.begStatus === 'on';
        if (a.C.Lurker) { a._lurkOn = a.C.Lurker.state !== 'oculto'; a._lurkT = num(a._lurkOn ? a.C.Lurker.showTime : a.C.Lurker.hideTime) || 1; }
        if (a.C.Bomb && a.C.Bomb.auto !== false) a._bombT = num(a.C.Bomb.detonateTime == null ? 1 : a.C.Bomb.detonateTime);
        if (a.C.Gun) { a._mag = num(a.C.Gun.magCapacity || 0); }
        if (a.C.Sword) a._swT = 0;
        if (a.C.Bullet) { a._bounce = num(a.C.Bullet.reflectCnt || 0); a._through = a.C.Bullet.pierce ? 9999 : num(a.C.Bullet.throughtCnt || 0); }
        a.tag = a.team;
      }
      a.C.GameObject = { startEvents: asset.startEvents, destroyEvents: asset.destroyEvents, broadcastEvents: asset.broadcastEvents };
      if (a.C.Collider || a.C.Switch || a.C.Lurker || a.C.Interactive || a.C.Bomb) a._touchy = true;
      a._ev = a._ev || new Set();
    }

    // ---------- valores de propiedades ----------
    const GO_PROPS = {
      name: { get: a => a.name, set: (a, v) => a.name = String(v) },
      team: { get: a => a.team, set: (a, v) => { v = String(v); const q = v.trim().toLowerCase(); const ct = (project.teams || []).find(t => t.id === v || String(t.name).toLowerCase() === q); a.team = ct ? ct.id : v; a.tag = a.team; } },
      x: { get: a => Math.round(a.x * 100 / CELL) / 100, set: (a, v) => a.x = num(v) * CELL },
      y: { get: a => Math.round(a.y * 100 / CELL) / 100, set: (a, v) => a.y = num(v) * CELL },
      angle: { get: a => a.rot || 0, set: (a, v) => a.rot = num(v) },
      opacity: { get: a => Math.round((a.alpha == null ? 1 : a.alpha) * 100), set: (a, v) => a.alpha = Math.max(0, Math.min(1, num(v) / 100)) },
      active: { get: a => !a.hidden, set: (a, v) => a.hidden = !v },
      color: { get: a => a.tint || '#ffffff', set: (a, v) => a.tint = v },
      width: { get: a => a.w / CELL, set: (a, v) => a.w = Math.max(1, num(v) * CELL) },
      height: { get: a => a.h / CELL, set: (a, v) => a.h = Math.max(1, num(v) * CELL) },
      vx: { get: a => a.vx / CELL, set: (a, v) => a.vx = num(v) * CELL },
      vy: { get: a => a.vy / CELL, set: (a, v) => a.vy = num(v) * CELL },
      face: { get: a => a.face || 1, set: (a, v) => a.face = num(v) < 0 ? -1 : 1 },
      scale: { get: a => a.scale == null ? 1 : a.scale, set: (a, v) => a.scale = Math.max(0, num(v)) },
      cx: { get: a => Math.round((a.x + a.w / 2) * 100 / CELL) / 100, set: (a, v) => a.x = num(v) * CELL - a.w / 2 },
      cy: { get: a => Math.round((a.y + a.h / 2) * 100 / CELL) / 100, set: (a, v) => a.y = num(v) * CELL - a.h / 2 },
      grounded: { get: a => !!a.grounded, set: () => { } },
      hidden: { get: a => !!a.hidden, set: (a, v) => a.hidden = !!v },
      collide: { get: a => !a._noCol, set: (a, v) => { a._noCol = !v; } },
      contacts: { get: a => !a._noTouch, set: (a, v) => { a._noTouch = !v; } }
    };
    function getProp(a, path) {
      if (!a) return 0;
      const [comp, prop] = String(path).split('.');
      if (comp === 'GameObject') { const d = GO_PROPS[prop]; return d ? d.get(a) : 0; }
      if (comp === 'Var') { const o = a._vars; return o && prop in o ? o[prop] : 0; }
      if (comp === 'Switch' && prop === 'status') return !!a._on;
      if (comp === 'Gun' && prop === 'bulletInMag') return a._mag || 0;
      const c = a.C && a.C[comp]; return c ? c[prop] : 0;
    }
    function setProp(a, path, v) {
      if (!a) return;
      const [comp, prop] = String(path).split('.');
      if (comp === 'GameObject') { const d = GO_PROPS[prop]; if (d) d.set(a, v); return; }
      if (comp === 'Var') { (a._vars = a._vars || {})[prop] = v; return; }
      const c = a.C && a.C[comp]; if (!c) return;
      c[prop] = v;
      if (comp === 'GameLabel') { if (prop === 'text') a.text = v; if (prop === 'size') a.fontSize = num(v); if (prop === 'color') a.textColor = v; }
      if (comp === 'Body' && prop === 'gScale') a.gravityScale = num(v);
      if (comp === 'Hper' && prop === 'hp' && num(v) <= 0) killObj(a, null);
    }

    // ---------- expresiones ----------
    function findObj(name) { return actors.find(o => !o.dead && o.name === name) || null; }
    function playerObj() { if (framePlayer && !framePlayer.dead) return framePlayer; return actors.find(o => !o.dead && o.C && o.C.Mover && o.C.Mover.moveType === 'jugador') || actors.find(o => !o.dead && o.cameraFollow) || null; }
    function ev(e, cx) {
      if (!e) return 0;
      switch (e.e) {
        case 'num': return num(e.v);
        case 'str': return String(e.v == null ? '' : e.v);
        case 'bool': return !!e.v;
        case 'color': return e.v;
        case 'var': return cx.locals[e.name] !== undefined ? cx.locals[e.name] : 0;
        case 'gvar': return vars[e.name] !== undefined ? vars[e.name] : 0;
        case 'self': return cx.self;
        case 'param': return cx.params[e.name] || null;
        case 'player': return playerObj();
        case 'obj': return findObj(e.name);
        case 'none': return null;
        case 'prop': { const t = ev(e.target, cx); return t && typeof t === 'object' ? getProp(t, e.prop) : 0; }
        case 'call': return callFn(ev(e.target, cx), e.fn, (e.args || []).map(x => ev(x, cx)), cx);
        case 'sysprop': return sysProp(e.prop);
        case 'arith': { const a = ev(e.a, cx), b = ev(e.b, cx); if (e.op === '+') return KIT.plus(a, b); if (e.op === '-') return num(a) - num(b); if (e.op === '×' || e.op === '*') return num(a) * num(b); if (e.op === '÷' || e.op === '/') return num(b) === 0 ? 0 : num(a) / num(b); return 0; }
        case 'mod': { const b = num(ev(e.b, cx)); return b ? ((num(ev(e.a, cx)) % b) + b) % b : 0; }
        case 'cmp': { const a = ev(e.a, cx), b = ev(e.b, cx); switch (e.op) { case '=': return KIT.eq(a, b); case '≠': return !KIT.eq(a, b); case '>': return num(a) > num(b); case '<': return num(a) < num(b); case '≥': return num(a) >= num(b); case '≤': return num(a) <= num(b); } return false; }
        case 'and': return !!ev(e.a, cx) && !!ev(e.b, cx);
        case 'or': return !!ev(e.a, cx) || !!ev(e.b, cx);
        case 'not': return !ev(e.a, cx);
        case 'rand': { const a = num(ev(e.a, cx)), b = num(ev(e.b, cx)); const lo = Math.min(a, b), hi = Math.max(a, b); return (Number.isInteger(lo) && Number.isInteger(hi)) ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo); }
        case 'math2': { const a = num(ev(e.a, cx)), b = num(ev(e.b, cx)); switch (e.fn) { case 'min': return Math.min(a, b); case 'max': return Math.max(a, b); case 'pow': return Math.pow(a, b); case 'atan2': return Math.atan2(a, b) * 180 / Math.PI; case 'hypot': return Math.hypot(a, b); } return 0; }
        case 'clamp': { const v = num(ev(e.a, cx)), lo = num(ev(e.b, cx)), hi = num(ev(e.c, cx)); return Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), v)); }
        case 'pick': { const l = (e.items || []).filter(Boolean); return l.length ? ev(l[Math.floor(Math.random() * l.length)], cx) : 0; }
        case 'chance': return Math.random() * 100 < num(ev(e.a, cx));
        case 'cond': return ev(e.c, cx) ? ev(e.a, cx) : ev(e.b, cx);
        case 'math': { const a = num(ev(e.a, cx)); switch (e.fn) { case 'round': return Math.round(a); case 'floor': return Math.floor(a); case 'ceil': return Math.ceil(a); case 'abs': return Math.abs(a); case 'sqrt': return Math.sqrt(Math.max(0, a)); case 'sin': return Math.sin(a * Math.PI / 180); case 'cos': return Math.cos(a * Math.PI / 180); case 'tan': return Math.tan(a * Math.PI / 180); case 'neg': return -a; case 'sign': return Math.sign(a); case 'log': return Math.log10(Math.max(1e-9, a)); case 'ln': return Math.log(Math.max(1e-9, a)); case 'asin': return Math.asin(Math.max(-1, Math.min(1, a))) * 180 / Math.PI; case 'acos': return Math.acos(Math.max(-1, Math.min(1, a))) * 180 / Math.PI; case 'atan': return Math.atan(a) * 180 / Math.PI; } return a; }
        case 'keyDown': return keyHit(keys, e.key || 'KeyX');
        case 'exists': { const t = ev(e.a, cx); return !!(t && typeof t === 'object' && !t.dead); }
        case 'isTeam': { const t = ev(e.a, cx); return !!(t && typeof t === 'object' && t.team === e.team); }
        case 'isAsset': { const t = ev(e.a, cx); return !!(t && typeof t === 'object' && (t.assetId === e.asset || t.name === e.asset)); }
        case 'toStr': return KIT.str(ev(e.a, cx));
        case 'toNum': return num(ev(e.a, cx));
        case 'len': { const v = ev(e.a, cx); return Array.isArray(v) ? v.length : Array.from(String(v)).length; }
        // listas, texto, funciones que devuelven un valor y tipos
        case 'list': return (e.items || []).map(x => ev(x, cx));
        case 'lget': return KIT.get(ev(e.l, cx), ev(e.i, cx));
        case 'lfn': return KIT.listFn(e.fn, ev(e.l, cx), e.a ? ev(e.a, cx) : null);
        case 'tfn': return KIT.textFn(e.fn, ev(e.a, cx), e.b ? ev(e.b, cx) : null, e.c ? ev(e.c, cx) : null);
        case 'objList': { const f = e.filter || 'todos', v = e.value || ''; return actors.filter(o => !o.dead && !o.hud && (f === 'todos' || (f === 'equipo' && o.team === v) || (f === 'nombre' && o.name === v) || (f === 'recurso' && (o.assetId === v || o.name === v)))); }
        case 'typeOf': return KIT.typeOf(ev(e.a, cx));
        case 'callf': return callFuncNow(ev(e.target || { e: 'self' }, cx), e.name, (e.args || []).map(x => ev(x, cx)), cx);
      }
      return 0;
    }
    // ejecuta una función y devuelve su valor (las esperas dentro de ella se saltan)
    function callFuncNow(t, name, args, cx) {
      if (!t || typeof t !== 'object' || !t.logics) return 0;
      const lg = t.logics.find(l => l.trig === 'func' && l.fname === name && !(t._lgOff && t._lgOff[l.id])); if (!lg) { if (CS && t._cs) { const r = CS.callMethod(t, name, args); if (r.ok) return r.v === undefined ? 0 : r.v; } return 0; }
      const sub = { self: t, params: funcParams(cx.self, args), locals: {}, global: cx.global };
      const g = execList(lg.body, sub); for (let i = 0; i < 100000; i++) if (g.next().done) break;
      return sub.ret === undefined ? 0 : sub.ret;
    }
    function funcParams(caller, args) { return { 'Quién llama': caller, 'Valor': args[0] === undefined ? 0 : args[0], 'Valor 2': args[1] === undefined ? 0 : args[1], 'Valor 3': args[2] === undefined ? 0 : args[2] }; }
    // ¿hay algo sólido (tiles o bloques) entre dos objetos?
    function lineFree(a, b) {
      const x0 = a.x + a.w / 2, y0 = a.y + a.h / 2, x1 = b.x + b.w / 2, y1 = b.y + b.h / 2, d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (CELL / 4)));
      for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        if (tileRects(x - 0.5, y - 0.5, x + 0.5, y + 0.5).some(r => !r.oneWay && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) return false;
        if (actors.some(o => o !== a && o !== b && !o.dead && o.solid && o.physics === 'estatico' && !o.oneWay && !o.hidden && x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)) return false; }
      return true;
    }
    function sysProp(p) {
      switch (p) {
        case 'time': return Math.round(time * 100) / 100;
        case 'scene': return S().name;
        case 'objCount': return actors.length;
        case 'camZoom': return Math.round(camZoom * 100) / 100;
        case 'camX': return cam.x / CELL;
        case 'camY': return cam.y / CELL;
        case 'mouseX': return Math.round((mouse.sx / camZoom + cam.x) / CELL * 100) / 100;
        case 'mouseY': return Math.round((mouse.sy / camZoom + cam.y) / CELL * 100) / 100;
        case 'mouseDown': return !!mouse.down;
        case 'screenW': return S().viewW / CELL; case 'screenH': return S().viewH / CELL;
        case 'year': return new Date().getFullYear(); case 'month': return new Date().getMonth() + 1; case 'day': return new Date().getDate();
        case 'weekday': return (new Date().getDay() + 6) % 7 + 1; case 'hour': return new Date().getHours(); case 'minute': return new Date().getMinutes(); case 'second': return new Date().getSeconds();
        case 'clock': return Math.floor(Date.now() / 1000);
        case 'fps': return tech.measured; case 'resW': return S().viewW || 640; case 'resH': return S().viewH || 360; case 'timeScale': return tech.timeScale; case 'paused': return tech.paused;
        case 'fullscreen': return !!document.fullscreenElement;
        case 'netOn': return NET.on; case 'netHost': return NET.on && NET.host; case 'netId': return NET.on ? NET.id : 0; case 'netPlayers': return NET.on ? NET.peers.size + 1 : 1; case 'netPort': return NET.on ? NET.port : 0;
      }
      return 0;
    }
    // ---------- comandos ----------
    function callFn(t, fn, args, cx) {
      const [comp, name] = String(fn).split('.');
      if (comp === 'System') return sysCall(name, args, cx);
      if (!t || typeof t !== 'object' || t.dead) return 0;
      switch (comp + '.' + name) {
        case 'GameObject.destroy': killObj(t, null, true); return 0;
        case 'GameObject.broadcast': broadcast(String(args[0] || ''), t, args[1]); return 0;
        case 'GameObject.playSoundHere': playAt(String(args[0] || ''), t, args[1] == null ? 10 : num(args[1]), args[2] == null ? 0.8 : num(args[2]) / 100, false); return 0;
        case 'GameObject.soundSource': { const on = args[0] !== false && args[0] !== 'false' && args[0] !== 0; t._sndInit = true; if (on) startSource(t); else { stopSnd(t._snd); t._snd = null; } return 0; }
        case 'GameObject.canSee': { const o = args[0]; return !!(o && typeof o === 'object' && !o.dead && lineFree(t, o)); }
        case 'GameObject.moveByAngle': { const r = num(args[0]) * Math.PI / 180, d = num(args[1]) * CELL; t.x += Math.cos(r) * d; t.y -= Math.sin(r) * d; return 0; }
        case 'GameObject.moveTo': t.x = num(args[0]) * CELL; t.y = num(args[1]) * CELL; t.vx = t.vy = 0; return 0;
        case 'GameObject.genChild': { const as = findAsset(args[0]); if (!as) return null; const n = inst(as, 0, 0, t.face); n._parent = t; n._ofs = { x: num(args[1] || 0) * CELL, y: num(args[2] == null ? -1 : args[2]) * CELL }; n.physics = 'ninguna'; n._spawned = true; n.x = t.x + t.w / 2 + n._ofs.x - n.w / 2; n.y = t.y + t.h / 2 + n._ofs.y - n.h / 2; spawnQ.push(n); return n; }
        case 'GameObject.setChild': { const c = args[0]; if (!c || typeof c !== 'object' || c === t) return 0; c._parent = t; c._ofs = { x: (c.x + c.w / 2) - (t.x + t.w / 2), y: (c.y + c.h / 2) - (t.y + t.h / 2) }; c._oldPhys = c.physics; c.physics = 'ninguna'; return 0; }
        case 'GameObject.dropChild': { const c = args[0]; if (c && c._parent === t) { c._parent = null; c.physics = c._oldPhys || c.physics; } return 0; }
        case 'GameObject.clearChild': for (const c of actors) if (c._parent === t) killObj(c, null, true); return 0;
        case 'GameObject.getChild': return actors.filter(c => c._parent === t && !c.dead).length;
        case 'GameObject.findChildByName': return actors.find(c => c._parent === t && !c.dead && c.name === String(args[0])) || null;
        case 'ParticleEffect.startLaunch': t._emitOn = true; t._emitOff = false; return 0;
        case 'ParticleEffect.stopLaunch': t._emitOn = false; t._emitOff = true; return 0;
        case 'ParticleEffect.burst': emit(t, Math.max(1, Math.floor(num(args[0] || 30)))); return 0;
        case 'GameObject.particles': emit(t, Math.max(1, Math.floor(num(args[1] == null ? 30 : args[1]))), pfxPreset(String(args[0] || ''))); return 0;
        case 'LevelComp.addExp': levelGain(t, num(args[0] || 1)); return 0;
        case 'LevelComp.levelUp': if (t.C.LevelComp) levelGain(t, Math.max(0, num(t.C.LevelComp.expLimit || 5) - num(t.C.LevelComp.exp || 0))); return 0;
        case 'ItemUseProp.use': useItem(t, cx && cx.self); return 0;
        case 'GameObject.angleTo': { const o = args[0]; if (!o || typeof o !== 'object') return 0; return Math.round(Math.atan2(-((o.y + o.h / 2) - (t.y + t.h / 2)), (o.x + o.w / 2) - (t.x + t.w / 2)) * 1800 / Math.PI) / 10; }
        case 'GameObject.closest': { const team = String(args[0] || '*'); let best = null, bd = 1e18; for (const o of actors) { if (o === t || o.dead || o.hud || (team !== '*' && o.team !== team)) continue; const d = (o.x - t.x) ** 2 + (o.y - t.y) ** 2; if (d < bd) { bd = d; best = o; } } return best; }
        case 'GameObject.fx': { const k = String(args[0] || 'bounce'), dur = Math.max(0.05, num(args[1] == null ? 0.5 : args[1])); vfx = vfx.filter(v => !(v.o === t && v.k === k)); vfx.push({ o: t, k, t: 0, dur, amp: num(args[2] == null ? 1 : args[2]) || 1, n: Math.max(1, Math.round(num(args[2] == null ? 1 : args[2]))), loop: !!args[3] && args[3] !== 'false' }); if (k === 'popIn' || k === 'fadeIn' || k === 'dropIn') t.hidden = false; return 0; }
        case 'GameObject.stopFx': { for (const v of vfx) if (v.o === t) { t._vox = t._voy = t._vrot = 0; t._vsx = t._vsy = 1; t._valpha = 1; } vfx = vfx.filter(v => v.o !== t); return 0; }
        case 'GameObject.slideTo': { const dur = Math.max(0.01, num(args[2] == null ? 1 : args[2])), e = EASE[args[3] || 'smooth'] || EASE.smooth; for (const [p, v] of [['GameObject.x', args[0]], ['GameObject.y', args[1]]]) { tweens = tweens.filter(w => !(w.obj === t && w.prop === p)); tweens.push({ obj: t, prop: p, from: num(getProp(t, p)), to: num(v), dur, t: 0, ease: e }); } return 0; }
        case 'GameObject.fadeTo': { const dur = Math.max(0.01, num(args[1] == null ? 1 : args[1])); tweens = tweens.filter(w => !(w.obj === t && w.prop === 'GameObject.opacity')); tweens.push({ obj: t, prop: 'GameObject.opacity', from: num(getProp(t, 'GameObject.opacity')), to: num(args[0]), dur, t: 0, ease: EASE.smooth }); return 0; }
        case 'GameObject.scaleTo': { const dur = Math.max(0.01, num(args[1] == null ? 1 : args[1])), e = EASE[args[2] || 'backOut'] || EASE.smooth; tweens = tweens.filter(w => !(w.obj === t && w.prop === 'GameObject.scale')); tweens.push({ obj: t, prop: 'GameObject.scale', from: num(getProp(t, 'GameObject.scale')), to: num(args[0]), dur, t: 0, ease: e }); return 0; }
        case 'GameObject.rotateTo': { const dur = Math.max(0.01, num(args[1] == null ? 1 : args[1])), e = EASE[args[2] || 'smooth'] || EASE.smooth; tweens = tweens.filter(w => !(w.obj === t && w.prop === 'GameObject.angle')); tweens.push({ obj: t, prop: 'GameObject.angle', from: num(getProp(t, 'GameObject.angle')), to: num(args[0]), dur, t: 0, ease: e }); return 0; }
        case 'GameObject.colorTo': { const dur = Math.max(0.01, num(args[1] == null ? 1 : args[1])); tweens = tweens.filter(w => !(w.obj === t && w.prop === 'GameObject.color')); tweens.push({ obj: t, prop: 'GameObject.color', from: getProp(t, 'GameObject.color'), to: args[0] || '#ffffff', dur, t: 0, ease: EASE.smooth, col: true }); return 0; }
        case 'GameObject.distanceTo': { const o = args[0]; if (!o || typeof o !== 'object') return 0; return Math.hypot((o.x + o.w / 2) - (t.x + t.w / 2), (o.y + o.h / 2) - (t.y + t.h / 2)) / CELL; }
        case 'GameObject.faceTo': { const o = args[0]; if (o && typeof o === 'object') t.face = (o.x + o.w / 2) < (t.x + t.w / 2) ? -1 : 1; return 0; }
        case 'GameObject.spawn': { const as = findAsset(args[0]); if (!as) return null; const n = inst(as, 0, 0, t.face); n.x = t.x + t.w / 2 - n.w / 2; n.y = t.y + t.h - n.h; n._spawned = true; spawnQ.push(n); return n; }
        case 'GameObject.say': t.say = { text: String(args[0] == null ? '' : args[0]), t: num(args[1]) || 2 }; return 0;
        case 'GameObject.flip': t.face = -(t.face || 1); return 0;
        case 'Mover.beginMove': t._moving = true; return 0;
        case 'Mover.endMove': t._moving = false; t.vx = 0; return 0;
        case 'Mover.jump': doJump(t, true); return 0;
        case 'Mover.beginFollow': t._follow = args[0] && typeof args[0] === 'object' ? args[0] : null; t._moving = true; return 0;
        case 'Mover.endFollow': t._follow = null; return 0;
        case 'Mover.moveTime': t._moving = true; t._moveUntil = time + num(args[0]); return 0;
        case 'Hper.die': if (t.C.Hper) { t.C.Hper.hp = 0; killObj(t, null); } return 0;
        case 'Hper.addHp': if (t.C.Hper) t.C.Hper.hp = Math.min(num(t.C.Hper.hpMax), num(t.C.Hper.hp) + num(args[0])); return 0;
        case 'Hper.subHp': hurt(t, num(args[0]), args[1] && typeof args[1] === 'object' ? args[1] : null, true); return 0;
        case 'Hper.lockHp': t._lock = num(args[0]); return 0;
        case 'Gun.fire': fireGun(t); return 0;
        case 'Gun.reload': if (t.C.Gun) { t._mag = num(t.C.Gun.magCapacity || 0); t._reload = 0; } return 0;
        case 'Sword.attack': if (t.C.Sword) { t._swT = 0; swordAttack(t); } return 0;
        case 'Bomb.detonate': if (t.C.Bomb) t._bombT = num(t.C.Bomb.detonateTime == null ? 1 : t.C.Bomb.detonateTime); return 0;
        case 'Bomb.stop': t._bombT = null; t._flash = 0; return 0;
        case 'Bomb.explode': explodeBomb(t); return 0;
        case 'Gun.beginFire': t._autoFire = true; return 0;
        case 'Gun.endFire': t._autoFire = false; return 0;
        case 'Gun.setAngle': t._aimAng = num(args[0]); t._aimFollow = null; return 0;
        case 'Gun.beginAim': t._aimFollow = args[0] && typeof args[0] === 'object' ? args[0] : null; return 0;
        case 'Gun.endAim': t._aimFollow = null; t._aimAng = null; return 0;
        case 'Mover.aiMoveTo': t._goal = { x: num(args[0]) * CELL, y: num(args[1]) * CELL }; return 0;
        case 'MonsterPortal.spawnGroup': { let n = 0; const c = Math.max(1, Math.floor(num(args[0] || 3))); for (let i = 0; i < c; i++) if (t.C.MonsterPortal && spawnMonster(t)) n++; return n; }
        case 'TrapPlatform.beginWarning': if (t.C.TrapPlatform && t._trap == null) t._trap = num(t.C.TrapPlatform.fadeTime == null ? 1 : t.C.TrapPlatform.fadeTime); return 0;
        case 'ConveyorPlatform.beginRunning': t._convOff = false; return 0;
        case 'ConveyorPlatform.stopRunning': t._convOff = true; return 0;
        case 'Billboard.show': t._bbForce = true; return 0;
        case 'Billboard.hide': t._bbForce = false; t.say = null; return 0;
        case 'Bullet.disappear': killObj(t, null, true); return 0;
        case 'GameObject.faceByAngle': { const r = num(args[0]) * Math.PI / 180; t.face = Math.cos(r) < 0 ? -1 : 1; return 0; }
        case 'Switch.turnOn': setSwitch(t, true); return 0;
        case 'Switch.turnOff': setSwitch(t, false); return 0;
        case 'Switch.toggle': setSwitch(t, !t._on); return 0;
        case 'Lurker.show': t._lurkOn = true; return 0;
        case 'Lurker.hide': t._lurkOn = false; return 0;
        case 'MonsterPortal.spawn': return t.C.MonsterPortal ? spawnMonster(t) : null;
        case 'GameObject.setActive': t.hidden = !args[0]; return 0;
        case 'GameObject.setCollide': t._noCol = !args[0]; return 0;
        case 'GameObject.setContacts': t._noTouch = !args[0]; return 0;
        case 'GameObject.setScript': setScriptOn(t, String(args[0] == null ? '' : args[0]), args[1] == null ? true : !!args[1]); return 0;
        case 'GameObject.setComp': setCompOn(t, String(args[0] == null ? '' : args[0]), args[1] == null ? true : !!args[1]); return 0;
        case 'RigidBody.impulse': if (t._rb && phys) { const b = t._rb; b.vx += num(args[0]) * CELL / Math.max(0.2, b.m); b.vy -= num(args[1]) * CELL / Math.max(0.2, b.m); phys.wake(b); } else { t.vx += num(args[0]) * CELL; t.vy -= num(args[1]) * CELL; } return 0;
        case 'RigidBody.spin': if (t._rb && phys) { t._rb.w = num(args[0]) * Math.PI / 180; phys.wake(t._rb); } return 0;
        case 'Skeleton.play': if (t.C.Skeleton) { t._sk = t._sk || { jig: {} }; t._sk.forced = String(args[0] || ''); t._sk.anim = null; } return 0;
        case 'Animator.play': case 'GameObject.playAnim': playAnim(t, args[0], args[1] == null ? (fn === 'Animator.play' ? 'back' : 'loop') : String(args[1])); return 0;
        case 'Animator.stop': case 'GameObject.stopAnim': { const st = t._as || (t._as = { t: 0 }); if (!st.forced) { st.forced = st.cur; st.mode = 'loop'; } st.paused = true; return 0; }
        case 'Animator.resume': if (t._as) t._as.paused = false; return 0;
        case 'Animator.auto': case 'GameObject.autoAnim': if (t._as) { t._as.forced = null; t._as.paused = false; } return 0;
        case 'Skeleton.auto': if (t._sk) t._sk.forced = null; return 0;
        case 'Skeleton.ragdoll': if (makeRagdoll(t, null)) killObj(t, null, true); return 0;
      }
      return 0;
    }
    function sysCall(name, args) {
      switch (name) {
        case 'win': overlay = { text: String(args[0] || '¡Victoria!'), win: true }; playSound('victory'); return 0;
        case 'lose': overlay = { text: String(args[0] || 'Juego terminado'), win: false }; playSound('gameOver'); return 0;
        case 'restart': resetVars(); pendingScene = sceneIdx; return 0;
        case 'scene': { const i = project.scenes.findIndex(s => s.name === args[0]); if (i >= 0) pendingScene = i; return 0; }
        case 'sound': playSound(args[0]); return 0;
        case 'netSend': netSend({ t: 'm', m: String(args[0] || ''), v: args[1] === undefined ? 0 : args[1] }); return 0;
        case 'netLobby': netLobby(); return 0;
        case 'netLeave': if (NET.on) netEnd('Saliste de la partida'); return 0;
        case 'shader': if (SFX) SFX.set(String(args[0] || ''), args[1] !== false && args[1] !== 'false' && args[1] !== 0); return 0;
        case 'music': musicFn(String(args[0] || ''), args[1]); return 0;
        case 'musicVolume': { const M = musics.find(x => x.m.name === String(args[0] || '')); if (M) M.vol = Math.max(0, Math.min(100, num(args[1]))); return 0; }
        case 'zoom': { const to = Math.max(0.05, Math.min(20, num(args[0] == null ? 1 : args[0]))), d = num(args[1] || 0); if (d > 0) camZT = { from: camZoom, to, t: 0, dur: d, ease: EASE[args[2] || 'smooth'] || EASE.smooth }; else { camZoom = to; camZT = null; } return 0; }
        case 'camFollow': camTarget = args[0] && typeof args[0] === 'object' ? args[0] : null; camFixed = null; return 0;
        case 'camLookAt': camFixed = { x: num(args[0]) * CELL, y: num(args[1]) * CELL }; camTarget = null; return 0;
        case 'camFree': camFixed = null; camTarget = null; return 0;
        case 'camSmooth': camSmooth = Math.max(0.01, Math.min(1, num(args[0]))); return 0;
        case 'particles': pfxEmit(parts, pfxPreset(String(args[0] || '')), num(args[1]) * CELL, num(args[2]) * CELL, 0, 0, Math.max(1, Math.floor(num(args[3] == null ? 30 : args[3]))), {}); return 0;
        case 'shake': camShake = { t: 0, dur: Math.max(0.05, num(args[0] == null ? 0.4 : args[0])), amp: num(args[1] == null ? 6 : args[1]) }; return 0;
        case 'count': { const v = String(args[0] || ''); return actors.filter(o => !o.dead && !o.hud && (!v || o.name === v || o.team === v)).length; }
        case 'log': { const v = args[0]; const txt = v && typeof v === 'object' ? '[' + (v.name || 'objeto') + ']' : String(v); logLines.push({ text: txt, t: 6 }); if (logLines.length > 8) logLines.shift(); return 0; }
        case 'toast': toasts.push({ text: String(args[0] == null ? '' : args[0]), t: 2 }); return 0;
        case 'broadcast': broadcast(String(args[0] || ''), null, args[1]); return 0;
        // datos guardados (quedan en el equipo aunque se cierre el juego)
        case 'save': SAVE.set(args[0], args[1]); return 0;
        case 'load': return SAVE.get(args[0], args[1]);
        case 'hasSave': return SAVE.has(args[0]);
        case 'deleteSave': SAVE.del(args[0]); return 0;
        case 'objAt': { const x = num(args[0]) * CELL, y = num(args[1]) * CELL; for (let i = actors.length - 1; i >= 0; i--) { const o = actors[i]; if (!o.dead && !o.hidden && !o.hud && x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return o; } return null; }
        // técnico: FPS, resolución, pantalla completa, velocidad del juego, pausa…
        case 'setFPS': tech.fps = Math.max(0, Math.min(1000, num(args[0]))); return 0;
        case 'resolution': { const w = Math.max(64, Math.min(7680, Math.round(num(args[0]) || 640))), h = Math.max(64, Math.min(4320, Math.round(num(args[1]) || 360))); project.scenes.forEach(sc => { if (sc.kind !== 'ui') { sc.viewW = w; sc.viewH = h; } }); return 0; }
        case 'fullscreen': try { const on = args[0] !== false && args[0] !== 'false' && args[0] !== 0; if (on && !document.fullscreenElement) (canvas.parentElement || canvas).requestFullscreen(); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) { } return 0;
        case 'timeScale': tech.timeScale = Math.max(0, Math.min(10, num(args[0]))); return 0;
        case 'pause': tech.paused = !!args[0] && args[0] !== 'false'; return 0;
        case 'showFPS': tech.showFPS = !!args[0] && args[0] !== 'false'; return 0;
        case 'smoothing': tech.smooth = !!args[0] && args[0] !== 'false'; return 0;
        case 'cursor': canvas.style.cursor = (args[0] === false || args[0] === 'false') ? 'none' : ''; return 0;
        case 'openURL': try { if (/^https?:\/\//i.test(String(args[0]))) window.open(String(args[0]), '_blank'); } catch (e) { } return 0;
        case 'spawnAt': { const as = findAsset(args[0]); if (!as) return null; const n = inst(as, num(args[1]) * CELL, num(args[2]) * CELL, 1); n._spawned = true; spawnQ.push(n); return n; }
        case 'openUI': openUI(String(args[0] || '')); return 0;
        case 'closeUI': closeUI(String(args[0] || '')); return 0;
        case 'physics': setRealPhysics(!!args[0]); return 0;
        case 'vibrate': try { navigator.vibrate && navigator.vibrate(Math.round(num(args[0] || 0.2) * 1000)); } catch (e) { } return 0;
      }
      return 0;
    }
    // ---------- sonido ----------
    const sndCache = {};
    // sonidos de Forja o importados por el usuario (CUSTOM_SOUNDS)
    function sndSrc(key) { const C = typeof CUSTOM_SOUNDS !== 'undefined' ? CUSTOM_SOUNDS : null, J = typeof FORJA_SOUNDS !== 'undefined' ? FORJA_SOUNDS : (window.FORJA_SOUNDS || null); return (C && C[key]) || (J && J[key]) || null; }
    function playSound(key) {
      if (!key) return;
      const lib = { [key]: sndSrc(key) };
      if (lib[key]) {
        try {
          let pool = sndCache[key]; if (!pool) pool = sndCache[key] = [];
          let au = pool.find(x => x.paused || x.ended);
          if (!au) { if (pool.length > 5) { au = pool[0]; au.currentTime = 0; } else { au = new Audio(lib[key]); pool.push(au); } }
          au.currentTime = 0; au.volume = 0.8; const pr = au.play(); if (pr && pr.catch) pr.catch(() => { });
        } catch (e) { }
        return;
      }
      sound(key);
    }

    // ---------- ejecución de scripts (corrutinas) ----------
    function* execList(list, cx) {
      for (const st of (list || [])) {
        if (cx.self && cx.self.dead && !cx.global) return;
        const r = yield* execStmt(st, cx);
        if (r === 'break' || r === 'return' || r === 'continue') return r;
      }
    }
    function* execStmt(s, cx) {
      switch (s.t) {
        case 'let': cx.locals[s.name] = ev(s.expr, cx); return;
        case 'set': {
          const v = ev(s.expr, cx);
          if (s.target && s.target.e === 'gvar' && !s.prop) { const cur = vars[s.target.name]; vars[s.target.name] = s.op === '+=' ? (typeof cur === 'string' ? KIT.plus(cur, v) : num(cur) + num(v)) : s.op === '-=' ? num(cur) - num(v) : v; return; }
          if (s.target && s.target.e === 'var') { const cur = cx.locals[s.target.name]; cx.locals[s.target.name] = s.op === '+=' ? num(cur) + num(v) : s.op === '-=' ? num(cur) - num(v) : v; return; }
          const t = ev(s.target, cx); if (!t || typeof t !== 'object') return;
          const cur = getProp(t, s.prop);
          if (v && typeof v === 'object' && v.C !== undefined && !/^GameObject\.(target|parent)$/.test(s.prop)) { const vv = getProp(v, s.prop); setProp(t, s.prop, s.op === '+=' ? num(cur) + num(vv) : s.op === '-=' ? num(cur) - num(vv) : vv); return; }
          setProp(t, s.prop, s.op === '+=' ? (typeof cur === 'string' ? KIT.plus(cur, v) : num(cur) + num(v)) : s.op === '-=' ? num(cur) - num(v) : v);
          return;
        }
        case 'call': callFn(ev(s.target, cx), s.fn, (s.args || []).map(x => ev(x, cx)), cx); return;
        case 'tween': {
          // variable (global o local) que cambia poco a poco
          if (s.target && !s.prop && (s.target.e === 'gvar' || s.target.e === 'var')) { const dur = Math.max(0.01, num(ev(s.secs, cx))), gv = s.target.e === 'gvar', store = gv ? null : cx.locals, key = s.target.name;
            const old = tweens.find(w => w.vkey === key && w.store === store); if (old && old.dur - old.t <= 1 / 30) { if (store) store[key] = old.to; else vars[key] = old.to; }
            const from = num(gv ? vars[key] : store[key]); let to = num(ev(s.expr, cx)); if (s.rel) to = from + to;
            tweens = tweens.filter(w => !(w.vkey === key && w.store === store)); tweens.push({ vkey: key, store, from, to, dur, t: 0, ease: EASE[s.ease || 'smooth'] || EASE.smooth });
            if (s.wait) yield dur; return; }
          const t = ev(s.target, cx), dur = Math.max(0.01, num(ev(s.secs, cx)));
          if (t && typeof t === 'object') { const isCol = /\.(color|tint)$/.test(s.prop) || String(getProp(t, s.prop)).startsWith('#'); const from = isCol ? getProp(t, s.prop) : num(getProp(t, s.prop)); let to = ev(s.expr, cx); if (!isCol) { to = num(to); if (s.rel) to = from + to; }
            tweens = tweens.filter(w => !(w.obj === t && w.prop === s.prop)); tweens.push({ obj: t, prop: s.prop, from, to, dur, t: 0, ease: EASE[s.ease || 'smooth'] || EASE.smooth, col: isCol }); }
          if (s.wait) yield dur;
          return;
        }
        case 'if': {
          for (const br of s.branches) { if (br.cond === undefined || ev(br.cond, cx)) return yield* execList(br.body, cx); }
          return;
        }
        case 'sub': {
          const a = cx.self, m = s.mode || 'paralelo', sub = { self: a, params: cx.params, locals: cx.locals, global: cx.global };
          if (m === 'paralelo') { spawnCo(execList(s.body, sub), sub); return; }
          if (m === 'cada') { const secs = Math.max(0.02, num(ev(s.sec, cx)) || 1); spawnCo((function* () { for (;;) { yield secs; const r = yield* execList(s.body, sub); if (r === 'break' || r === 'return') return; } })(), sub); return; }
          if (!a) return; a._subL = a._subL || []; if (!a._subL.some(L => L.s === s)) { a._subL.push({ s, cx: sub, trig: m === 'mensaje' ? 'broadcast' : 'touch' }); if (m === 'tocar') { a._touchy = true; a._subTouch = true; } } return;
        }
        case 'simKey': { simQ.push([s.mode || 'tap', s.key || 'Space']); return; }
        case 'onKey': { const a = cx.self; if (!a) return; a._keyL = a._keyL || []; if (!a._keyL.some(l => l.s === s)) a._keyL.push({ s, params: cx.params, co: null }); return; }
        case 'forever': { let n = 0; for (;;) { const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (r === 'continue') { } if (++n % 1 === 0) yield 0; } }
        case 'repeat': { const n = Math.min(100000, Math.floor(num(ev(s.n, cx)))); let k = 0; for (let i = 0; i < n; i++) { const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (r === 'continue') { } if (++k >= 2000) { k = 0; yield 0; } } return; }
        case 'forVar': { const a = num(ev(s.from, cx)), b = num(ev(s.to, cx)), st = a <= b ? 1 : -1; let k = 0; for (let i = a; st > 0 ? i <= b : i >= b; i += st) { cx.locals[s.name] = i; const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (r === 'continue') { } if (++k >= 2000) { k = 0; yield 0; } } return; }
        case 'continue': return 'continue';
        case 'while': { let k = 0; while (ev(s.cond, cx)) { const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (s.noWait) { if (++k > 100000) return; } else yield 0; } return; }
        case 'forEach': {
          const f = s.filter || 'todos', v = s.value || '';
          const list = actors.filter(o => !o.dead && !o.hud && (f === 'todos' || (f === 'equipo' && o.team === v) || (f === 'nombre' && o.name === v) || (f === 'recurso' && (o.id === v || o.name === v))));
          for (const o of list) { if (o.dead) continue; cx.locals[s.name || 'objeto'] = o; const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; }
          return;
        }
        case 'log': { const v = ev(s.expr, cx); const txt = (v && typeof v === 'object') ? ('[' + (v.name || 'objeto') + ']') : String(v); console.log('[Forja]', txt); logLines.push({ text: txt, t: 6 }); if (logLines.length > 8) logLines.shift(); return; }
        case 'region': { const r = yield* execList(s.body || [], cx); return r; }
        case 'lop': {
          let l = ev(s.l, cx);
          if (!Array.isArray(l)) { l = []; const t = s.l || {}; if (t.e === 'var') cx.locals[t.name] = l; else if (t.e === 'gvar') vars[t.name] = l; else if (t.e === 'prop') { const o = ev(t.target, cx); if (o && typeof o === 'object') setProp(o, t.prop, l); } else return; }
          KIT.listOp(s.op || 'add', l, s.v ? ev(s.v, cx) : 0, s.i ? ev(s.i, cx) : 1); return;
        }
        case 'forList': { const l = ev(s.l, cx); const items = Array.isArray(l) ? l.slice() : []; let k = 0;
          for (let i = 0; i < items.length; i++) { cx.locals[s.name || 'elemento'] = items[i]; if (s.iname) cx.locals[s.iname] = i + 1; const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (++k >= 2000) { k = 0; yield 0; } } return; }
        case 'callFunc': {
          const t = ev(s.target || { e: 'self' }, cx); if (!t || typeof t !== 'object' || !t.logics) return;
          const lg = t.logics.find(l => l.trig === 'func' && l.fname === s.name && !(t._lgOff && t._lgOff[l.id])); if (!lg) { if (CS && t._cs) { const r = CS.callMethod(t, s.name, [ev(s.arg || { e: 'num', v: 0 }, cx), s.arg2 ? ev(s.arg2, cx) : 0, s.arg3 ? ev(s.arg3, cx) : 0].slice(0, s.arg3 ? 3 : s.arg2 ? 2 : s.arg ? 1 : 0)); if (r.ok && r.v !== undefined) cx.locals['resultado'] = r.v; } return; }
          const sub = { self: t, params: funcParams(cx.self, [ev(s.arg || { e: 'num', v: 0 }, cx), s.arg2 ? ev(s.arg2, cx) : 0, s.arg3 ? ev(s.arg3, cx) : 0]), locals: {}, global: cx.global };
          const r = yield* execList(lg.body, sub); if (sub.ret !== undefined) cx.locals['resultado'] = sub.ret; return r === 'return' ? undefined : undefined;
        }
        case 'until': { while (!ev(s.cond, cx)) { const r = yield* execList(s.body, cx); if (r === 'break') return; if (r === 'return') return r; if (r === 'continue') { } yield 0; } return; }
        case 'break': return 'break';
        case 'return': if (s.expr) cx.ret = ev(s.expr, cx);
        // falls through
        case '__ret': return 'return';
        case 'wait': yield Math.max(0, num(ev(s.secs, cx))); return;
        case 'waitUntil': while (!ev(s.cond, cx)) yield 0; return;
        case 'random': { const brs = s.branches || []; if (brs.length) return yield* execList(brs[Math.floor(Math.random() * brs.length)], cx); return; }
      }
    }
    // tecla: código del teclado (KeyX, Space, ArrowUp, Digit1…) o 'any' = cualquiera
    function keyHit(set, k) { if (k === 'any') return set.size > 0; if (set.has(k)) return true; if (k === 'Space' && set.has('Enter')) return false; return false; }
    function runScript(list, self, params, global) {
      if (!list || !list.length) return;
      const cx = { self, params: params || {}, locals: {}, global: !!global };
      const co = { gen: execList(list, cx), wait: 0, self, global: !!global };
      coroutines.push(co);
      stepCo(co, 0);
      return co;
    }
    // un script dentro de otro: corre aparte, con las mismas variables locales
    function spawnCo(gen, cx) { const co = { gen, wait: 0, self: cx.self, global: !!cx.global }; coroutines.push(co); stepCo(co, 0); return co; }
    function stepCo(co, dt) {
      if (co.done) return;
      if (co.self && co.self.dead && !co.global) { co.done = true; return; }
      if (co.wait > 0) { co.wait -= dt; if (co.wait > 0) return; }
      let guard = 0;
      while (guard++ < 50) {
        let r;
        try { r = co.gen.next(); } catch (err) { co.done = true; console.warn('Error en script:', err); return; }
        if (r.done) { co.done = true; return; }
        co.wait = num(r.value);
        if (co.wait >= 0) return;
      }
    }
    function tickScripts(dt) {
      for (const co of coroutines.slice()) {
        if (co.self && !co.self._act && !co.global && !co.self.dead) continue;
        stepCo(co, dt);
      }
      if (coroutines.some(c => c.done)) coroutines = coroutines.filter(c => !c.done);
      for (const tw of tweens) {
        tw.t += dt; const k = Math.min(1, tw.t / tw.dur);
        const e = (tw.ease || EASE.smooth)(k);
        if (tw.vkey != null) { const v = k >= 1 ? tw.to : Math.round((tw.from + (tw.to - tw.from) * e) * 1e6) / 1e6; if (tw.store) tw.store[tw.vkey] = v; else vars[tw.vkey] = v; continue; }
        setProp(tw.obj, tw.prop, tw.col ? lerpColor(tw.from, tw.to, Math.max(0, Math.min(1, e))) : tw.from + (tw.to - tw.from) * e);
      }
      if (tweens.length) tweens = tweens.filter(tw => tw.t < tw.dur && !(tw.obj && tw.obj.dead));
      if (vfx.length) {
        for (const v of vfx) { v.o._vox = v.o._voy = v.o._vrot = 0; v.o._vsx = v.o._vsy = 1; v.o._valpha = 1; }
        for (const v of vfx) { v.t += dt; const o = v.o, k = Math.min(1, v.t / v.dur), A = v.amp;
          switch (v.k) {
            case 'bounce': { const d = Math.sin(k * Math.PI * 3) * (1 - k) * 0.3 * A; o._vsx *= 1 + d; o._vsy *= 1 - d; break; }
            case 'pulse': { const d = Math.sin(k * Math.PI * 2 * Math.max(1, v.n || 1)) * 0.15 * A; o._vsx *= 1 + Math.abs(d); o._vsy *= 1 + Math.abs(d); break; }
            case 'shake': { const m = (1 - k) * 4 * A; o._vox += (Math.random() * 2 - 1) * m; o._voy += (Math.random() * 2 - 1) * m; break; }
            case 'blink': o._valpha *= Math.floor(k * (v.n || 4) * 2) % 2 ? 0.15 : 1; break;
            case 'spin': o._vrot += 360 * (v.n || 1) * EASE.smooth(k) * (A < 0 ? -1 : 1); break;
            case 'hop': o._voy -= 4 * k * (1 - k) * CELL * Math.abs(A); break;
            case 'swing': o._vrot += Math.sin(k * Math.PI * 4) * (1 - k) * 25 * A; break;
            case 'squash': { const d = Math.sin(k * Math.PI) * 0.35 * A; o._vsx *= 1 + d; o._vsy *= 1 - d; break; }
            // --- nuevos ---
            case 'float': o._voy += Math.sin(k * Math.PI * 2 * (v.n || 1)) * CELL * 0.15 * A; break;
            case 'breathe': { const d = Math.sin(k * Math.PI * 2 * (v.n || 1)) * 0.04 * A; o._vsy *= 1 + d; o._vsx *= 1 - d * 0.5; break; }
            case 'heartbeat': { const p = (k * (v.n || 1)) % 1; const d = p < 0.15 ? Math.sin(p / 0.15 * Math.PI) : p > 0.25 && p < 0.4 ? Math.sin((p - 0.25) / 0.15 * Math.PI) * 0.7 : 0; o._vsx *= 1 + d * 0.2 * A; o._vsy *= 1 + d * 0.2 * A; break; }
            case 'tada': { const up = Math.sin(Math.min(1, k / 0.15) * Math.PI / 2) * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1); o._vsx *= 1 + 0.15 * A * up; o._vsy *= 1 + 0.15 * A * up; if (k > 0.15 && k < 0.85) o._vrot += Math.sin((k - 0.15) * Math.PI * 10) * 8 * A; break; }
            case 'rubber': { const d = Math.sin(k * Math.PI * 5) * (1 - k) * (1 - k) * 0.4 * A; o._vsx *= 1 + d; o._vsy *= 1 - d; break; }
            case 'popIn': { const e = EASE.backOut(k); o._vsx *= e; o._vsy *= e; break; }
            case 'popOut': { const e = Math.max(0, 1 - EASE.backIn(k)); o._vsx *= e; o._vsy *= e; break; }
            case 'fadeIn': o._valpha *= k; break;
            case 'fadeOut': o._valpha *= 1 - k; break;
            case 'dropIn': o._voy -= (1 - EASE.bounceOut(k)) * CELL * 3 * Math.abs(A); break;
            case 'wiggle': o._vrot += Math.sin(k * Math.PI * 2 * Math.max(3, (v.n || 1) * 3)) * (1 - k) * 12 * A; break;
            case 'punch': { const d = Math.sin(Math.min(1, k * 3) * Math.PI) * 0.25 * A; o._vsx *= 1 + d; o._vsy *= 1 + d; break; }
            case 'recoil': o._vox -= (o.face || 1) * Math.sin(k * Math.PI) * CELL * 0.25 * A; break;
            case 'orbit': { const r = CELL * 0.2 * A, an = k * Math.PI * 2 * (v.n || 1); o._vox += Math.sin(an) * r; o._voy += (1 - Math.cos(an)) * r * -1; break; }
            case 'coin': o._vsx *= Math.cos(k * Math.PI * 2 * (v.n || 1)); break;
          } }
        vfx = vfx.filter(v => { if (v.loop && v.t >= v.dur && !v.o.dead) { v.t -= v.dur; return true; }
          if (v.t >= v.dur || v.o.dead) { v.o._vox = v.o._voy = v.o._vrot = 0; v.o._vsx = v.o._vsy = 1; v.o._valpha = 1; if (v.k === 'popOut' || v.k === 'fadeOut') v.o.hidden = true; return false; } return true; });
      }
      if (camShake) { camShake.t += dt; if (camShake.t >= camShake.dur) camShake = null; }
      for (const t of toasts) t.t -= dt;
      if (fx.length) { for (const e of fx) { e.t -= dt; if (e.k === 'num') e.y -= 30 * dt; } fx = fx.filter(e => e.t > 0); }
      if (toasts.length) toasts = toasts.filter(t => t.t > 0);
    }
    // activar / desactivar un script (disparador) por su nombre: "Script 1", el que le pusiste, o * para todos
    function scriptLabel(lg, i) { return lg.name || ('Script ' + (i + 1)); }
    function setScriptOn(t, name, on) {
      if (!t || !t.logics) return; const q = name.trim().toLowerCase();
      t.logics.forEach((lg, i) => { if (q === '*' || scriptLabel(lg, i).toLowerCase() === q || lg.id === name) { if (on) { delete t._lgOff[lg.id]; t._logicTimers[lg.id] = 0; } else t._lgOff[lg.id] = true; } });
    }
    // activar / desactivar un componente (Vida, Daño, Movimiento…) por su tipo
    function setCompOn(t, type, on) {
      if (!t || !t.C) return; t._offC = t._offC || {};
      const k = Object.keys(t.C).concat(Object.keys(t._offC)).find(x => x === type || x.toLowerCase() === type.toLowerCase()); if (!k) return;
      if (!on && t.C[k]) { t._offC[k] = t.C[k]; delete t.C[k]; if (k === 'Mover') t._moving = false; }
      else if (on && t._offC[k]) { t.C[k] = t._offC[k]; delete t._offC[k]; if (k === 'Mover') t._moving = t.C.Mover.moveType !== 'quieto'; }
    }
    function fireLogic(a, trig, params, test) {
      if (CS && a._cs && a._cs.length) CS.event(a, trig, params);
      if (a._subL && !a.dead) for (const L of a._subL.slice()) { if (L.trig !== trig || (test && !test(L.s))) continue; const c = { self: a, params: Object.assign({}, L.cx.params, params), locals: Object.assign({}, L.cx.locals), global: false }; spawnCo(execList(L.s.body, c), c); }
      if (!a.logics || !a.logics.length || a.dead) return;
      for (const lg of a.logics) {
        if (lg.trig !== trig || a._lgOff[lg.id]) continue;
        if (test && !test(lg)) continue;
        runScript(lg.body, a, params);
      }
    }
    function broadcast(msg, from, val) {
      for (const o of actors.concat(allUIActors())) if (!o.dead) { fireLogic(o, 'broadcast', { 'Mensaje': msg, 'Emisor': from, 'Valor': val === undefined ? 0 : val }, lg => !lg.msg || lg.msg === msg); if (o.C && o.C.GameObject && o.C.GameObject.broadcastEvents && o.C.GameObject.broadcastEvents.length) runScript(o.C.GameObject.broadcastEvents, o, { 'Mensaje': msg, 'Emisor': from }); }
    }
    function startObj(a) {
      if (CS) { CS.attach(a); CS.start(a); }
      if (a.C && a.C.GameObject && a.C.GameObject.startEvents && a.C.GameObject.startEvents.length) runScript(a.C.GameObject.startEvents, a);
      fireLogic(a, 'start');
    }

    // ---------- vida / daño ----------
    function hurt(t, dmg, src, force) {
      if (t._net != null) return false;   // muñeco de otro jugador: se controla en su propio aparato
      if (t._netSlave) { if (NET.on && dmg > 0) netSend({ t: 'h', to: 0, sc: sceneIdx, k: t._oid, d: dmg }); return true; }   // lo decide el anfitrión
      const hp = t.C && t.C.Hper; if (!hp || t.dead || dmg <= 0) return false;
      if (!force && t._lock > 0) return false;
      hp.hp = Math.max(0, num(hp.hp) - dmg);
      if (hp.showToastOnbeaten) fx.push({ k: 'num', text: '-' + (Math.round(dmg * 10) / 10), x: t.x + t.w / 2, y: t.y, t: 0.8, crit: !!t._crit });
      t._lock = num(hp.beatenLockHpTime == null ? 1 : hp.beatenLockHpTime); t._hurtT = 0.35;
      t._flash = 0.35;
      if (src) {
        const atk = src.C && (src.C.Damager || src.C.Sword || src.C.Bomb);
        const kb = num(atk ? (atk.beatBackRange == null ? 1 : atk.beatBackRange) : 1) * (num(hp.beatenBackPercent == null ? 100 : hp.beatenBackPercent) / 100);
        if (kb > 0) { const dir = (t.x + t.w / 2) < (src.x + src.w / 2) ? -1 : 1; t.vx = dir * kb * CELL * 4; t.vy = -Math.min(500, kb * CELL * 4); t._kb = 0.25; }
      }
      playSound(t.cameraFollow ? 'hurt1' : 'hit');
      if (hp.beatenEvents && hp.beatenEvents.length) runScript(hp.beatenEvents, t, { 'Dañador': src });
      if (src && src.C && src.C.Damager && src.C.Damager.beatEvents) runScript(src.C.Damager.beatEvents, src, { 'Objetivo': t });
      if (hp.hp <= 0) { killObj(t, src); if (src && src.C && src.C.Damager && src.C.Damager.killEvents) runScript(src.C.Damager.killEvents, src, { 'Objetivo': t }); }
      return true;
    }
    function killObj(t, src, silent) {
      if (t.dead) return;
      if (t._net != null) return;
      if (t._netSlave && NET.on) { netSend({ t: 'k', to: 0, sc: sceneIdx, k: t._oid }); return; }
      if (!silent && t.C && t.C.Animator) { const da = findAnim(t, t.C.Animator.animDeath); if (da && da !== 'main') corpses.push({ a: Object.assign({}, t, { _anim: null, dead: false, _flash: 0 }), an: da, t: 0, dur: animDur(t, Object.assign({}, da, { loop: false })) + num(t.C.Animator.deathHold == null ? 0.6 : t.C.Animator.deathHold) }); }
      if (!silent && t.C && t.C.Skeleton && t.C.Skeleton.ragdoll !== false) { const k = src ? [((t.x + t.w / 2) < (src.x + src.w / 2) ? -1 : 1) * 220, -260] : null; makeRagdoll(t, k); }
      const hp = t.C && t.C.Hper;
      if (hp && hp.onDeadEvents && hp.onDeadEvents.length && !silent) runScript(hp.onDeadEvents, t, { 'Dañador': src }, true);
      fireLogic(t, 'destroy');
      if (t.C && t.C.GameObject && t.C.GameObject.destroyEvents && t.C.GameObject.destroyEvents.length) runScript(t.C.GameObject.destroyEvents, t, {}, true);
      t.dead = true;
      if (!silent && hp) { if (t.cameraFollow) { overlay = overlay || { text: 'Juego terminado', win: false }; playSound('gameOver'); } else playSound('explosion1'); }
    }
    function enemyOf(a, b) { return a.team !== b.team && b.team !== 'neutral' && a.team !== 'neutral'; }

    // ---------- movimiento ----------
    function doJump(a, force) {
      const m = a.C.Mover; if (!m) return;
      const steps = Math.max(1, Math.floor(num(m.jumpStep || 1)));
      if (a.grounded) a._jumps = 0;
      if (m.enabelClimbWall && a._wallT > 0 && !a.grounded) a._jumps = 0;
      if (a.grounded || a._ladder || a._jumps < steps || force) {
        a.vy = -jumpV(num(m.jumpHight || 3), num(S().gravity) * (a.gravityScale == null ? 1 : a.gravityScale));
        a.grounded = false; a._jumps = (a._jumps || 0) + 1;
        playSound(m.jumpSound || 'jump1');
      }
    }
    function fireGun(a) {
      const g = a.C.Gun; if (!g) return;
      const as = findAsset(g.bullet); if (!as) return;
      const n = inst(as, 0, 0, a.face);
      n.x = a.x + a.w / 2 - n.w / 2 + (a.face === -1 ? -1 : 1) * (a.w / 2); n.y = a.y + a.h * 0.45 - n.h / 2;
      if (num(g.magCapacity) > 0) { if (a._reload > 0) return; if (a._mag <= 0) { a._mag = num(g.magCapacity); } }
      const sp = cellSpeed(g.bulletSpeed == null ? 12 : g.bulletSpeed);
      let ang = (a.face || 1) < 0 ? Math.PI : 0;
      if (g.aimType === 'jugador' || g.aimType === 'cercano') {
        let tg = null;
        if (g.aimType === 'jugador') tg = playerObj(); else { let bd = 1e18; for (const o of actors) if (!o.dead && o !== a && o.C && o.C.Hper && enemyOf(a, o)) { const d = (o.x - a.x) ** 2 + (o.y - a.y) ** 2; if (d < bd) { bd = d; tg = o; } } }
        if (tg && tg !== a) ang = Math.atan2((tg.y + tg.h / 2) - (a.y + a.h * 0.45), (tg.x + tg.w / 2) - (a.x + a.w / 2));
      }
      if (a._aimFollow && !a._aimFollow.dead) { const tg = a._aimFollow; ang = Math.atan2((tg.y + tg.h / 2) - (a.y + a.h * 0.45), (tg.x + tg.w / 2) - (a.x + a.w / 2)); }
      else if (a._aimAng != null) ang = -a._aimAng * Math.PI / 180;
      const sc = num(g.scatter || 0) * Math.PI / 180; if (sc) ang += (Math.random() - 0.5) * sc;
      n.vx = Math.cos(ang) * sp; n.vy = Math.sin(ang) * sp; n.rot = Math.abs(ang) > Math.PI / 2 ? 0 : (ang * 180 / Math.PI); n.face = Math.cos(ang) < 0 ? -1 : 1; if (n.face < 0) n.rot = 0;
      n.team = a.team; n.tag = a.team; n._owner = a; n._spawned = true;
      if (n.C && n.C.Bullet) n._life = num(g.range) > 0 ? num(g.range) * CELL / Math.max(1, sp) : num(n.C.Bullet.lifeTime || 3);
      spawnQ.push(n);
      playSound(g.sound || 'laser1'); a._shotT = 0.25;
      if (g.bulletFireEvents && g.bulletFireEvents.length) runScript(g.bulletFireEvents, a, { 'Bala': n });
      if (num(g.magCapacity) > 0) { a._mag--; if (a._mag <= 0) { a._reload = num(g.reloadTime == null ? 1 : g.reloadTime); if (g.whenBulletEmptyEvents && g.whenBulletEmptyEvents.length) runScript(g.whenBulletEmptyEvents, a); } }
    }
    function spawnMonster(a) {
      const mp = a.C.MonsterPortal; const as = findAsset(mp.monster); if (!as) return null;
      const alive = actors.filter(o => o._from === a && !o.dead).length + spawnQ.filter(o => o._from === a).length;
      if (alive >= num(mp.max || 3)) return null;
      if (num(mp.maxCnt) > 0 && (a._mpTotal || 0) >= num(mp.maxCnt)) return null;
      a._mpTotal = (a._mpTotal || 0) + 1;
      const n = inst(as, 0, 0, a.face); n.x = a.x + a.w / 2 - n.w / 2; n.y = a.y + a.h - n.h; n._from = a; n._spawned = true; spawnQ.push(n);
      if (mp.spawnEvents && mp.spawnEvents.length) runScript(mp.spawnEvents, a, { 'Monstruo': n });
      return n;
    }
    function teleport(x, y) {
      const dst = findObj(x.C.Portal.target); if (!dst || (y._portalT && time < y._portalT)) return;
      y.x = dst.x + dst.w / 2 - y.w / 2; y.y = dst.y + dst.h - y.h; y.vx = y.vy = 0; y._portalT = time + 0.6; playSound('xiu');
      if (x.C.Portal.evts && x.C.Portal.evts.length) runScript(x.C.Portal.evts, x, { 'Colisionador': y });
    }
    function swordAttack(a) {
      const w = a.C.Sword; if (!w || a._swT > 0) return;
      a._swT = num(w.interval == null ? 0.4 : w.interval);
      const R = Math.max(0.3, num(w.range == null ? 1 : w.range)) * CELL, f = a.face || 1;
      const box = { x: f > 0 ? a.x + a.w * 0.5 : a.x + a.w * 0.5 - R, y: a.y - a.h * 0.15, w: R, h: a.h * 1.3 };
      fx.push({ k: 'slash', x: a.x + a.w / 2, y: a.y + a.h / 2, r: R, f, t: 0.18, d: 0.18 });
      playSound(w.sound || 'shift');
      for (const o of actors) if (!o.dead && o !== a && o.C && o.C.Hper && enemyOf(a, o) && overlap(box, o, 0)) {
        let dmg = num(w.dmg == null ? 1 : w.dmg); o._crit = Math.random() * 100 < num(w.critProbability || 0); if (o._crit) dmg *= num(w.critRate || 2);
        if (hurt(o, dmg, a)) { if (w.beatEvents && w.beatEvents.length) runScript(w.beatEvents, a, { 'Objetivo': o }); if (o.dead && w.killEvents && w.killEvents.length) runScript(w.killEvents, a, { 'Objetivo': o }); }
        o._crit = false;
      }
    }
    function explodeBomb(a) {
      const b = a.C.Bomb; if (!b || a.dead || a._boom) return; a._boom = true;
      const R = Math.max(0.2, num(b.range == null ? 1.5 : b.range)) * CELL, cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      fx.push({ k: 'boom', x: cx, y: cy, r: R, t: 0.35, d: 0.35 });
      playSound(b.sound || 'explosion1');
      for (const o of actors) if (!o.dead && o !== a && o.C && o.C.Hper) {
        if (Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) > R + Math.max(o.w, o.h) / 2) continue;
        if (a._owner && o === a._owner) continue;
        let dmg = num(b.dmg == null ? 1 : b.dmg); o._crit = Math.random() * 100 < num(b.critProbability || 0); if (o._crit) dmg *= num(b.critRate || 2);
        if (hurt(o, dmg, a, true) && b.beatEvents && b.beatEvents.length) runScript(b.beatEvents, a, { 'Objetivo': o });
        if (o.dead && b.killEvents && b.killEvents.length) runScript(b.killEvents, a, { 'Objetivo': o });
        o._crit = false;
      }
      killObj(a, null, true);
    }
    function setSwitch(a, on, by) {
      if (!a.C.Switch || a._on === on) return; a._on = on; a.face = on ? -1 : 1; playSound('pluck');
      const l = on ? a.C.Switch.onEvts : a.C.Switch.offEvts; if (l && l.length) runScript(l, a, { 'Colisionador': by || null });
    }
    function updateComps(a, dt) {
      if (!a.C) return;
      if (a._lock > 0) a._lock -= dt;
      if (a._flash > 0) a._flash -= dt;
      if (a._kb > 0) { a._kb -= dt; return; }
      const m = a.C.Mover;
      if (m && !a.hidden) {
        const sp = cellSpeed(m.moveSpeed == null ? 5 : m.moveSpeed);
        if (a._moveUntil && time > a._moveUntil) { a._moving = false; a._moveUntil = 0; }
        if (m.moveType === 'jugador') {
          let dir = 0;
          if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
          if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
          const acc = num(m.acc || 0) * CELL, brk = num(m.frictionAcc || 0) * CELL;
          if ((acc > 0 && dir) || (brk > 0 && !dir)) { const tv = dir * sp, k = (dir ? acc : brk) * dt; a.vx = a.vx < tv ? Math.min(tv, a.vx + k) : Math.max(tv, a.vx - k); } else a.vx = dir * sp;
          if (dir) a.face = dir;
          if (a._wall) a._wallT = 0.15; else if (a._wallT > 0) a._wallT -= dt;
          if (m.enabelClimbWall && a._wallT > 0 && !a.grounded && a.vy > 60) a.vy = 60;
          if (a.C.Sword && !a.C.Gun && (pressed.has('KeyX') || pressed.has('KeyJ'))) swordAttack(a);
          if (pressed.has('KeyE') || (pressed.has('KeyX') && !a.C.Gun && !a.C.Sword)) { for (const o of actors) if (!o.dead && o !== a && o.C && (o.C.Interactive || (o.C.Portal && o.C.Portal.portalType === 'interactuar') || o.C.Switch) && overlap(a, o, 2)) {
            if (o.C.Interactive && o.C.Interactive.interactEvts && o.C.Interactive.interactEvts.length) runScript(o.C.Interactive.interactEvts, o, { 'Colisionador': a });
            if (o.C.Switch && o.C.Switch.mode === 'interactuar') setSwitch(o, !o._on, a);
            if (o.C.Portal && o.C.Portal.portalType === 'interactuar') teleport(o, a); } }
          if (S().mode === 'rpg') { let dy = 0; if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1; if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1; a.vy = dy * sp; if (dir && dy) { a.vx *= 0.7071; a.vy *= 0.7071; } }
          else if (pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW') || pressed.has('KeyK')) { if (!a._ladder) doJump(a); }
          if (a._ladder) { let vy = 0; if (keys.has('ArrowUp') || keys.has('KeyW')) vy -= 1; if (keys.has('ArrowDown') || keys.has('KeyS')) vy += 1; if (vy) { a.vy = vy * sp * 0.7; } else if (a.vy > 0) a.vy = 0; }
          if (a.C.Gun && (pressed.has('KeyX') || pressed.has('KeyJ') || (a.C.Gun.auto && keys.has('KeyX')))) { if (a._gunT <= 0) { fireGun(a); a._gunT = num(a.C.Gun.interval == null ? 0.3 : a.C.Gun.interval); } }
        } else if (a._moving && m.moveType !== 'quieto') {
          if (a._follow || m.moveType === 'perseguir') {
            const t = a._follow && !a._follow.dead ? a._follow : playerObj();
            if (t) { const dx = (t.x + t.w / 2) - (a.x + a.w / 2); if (Math.abs(dx) > 4) { a.face = dx < 0 ? -1 : 1; a.vx = a.face * sp; } else a.vx = 0;
              if (a.physics !== 'dinamico' || m.moveType === 'volar') { const dy = (t.y + t.h / 2) - (a.y + a.h / 2); a.vy = Math.abs(dy) > 4 ? Math.sign(dy) * sp : 0; } }
          } else if (m.moveType === 'patrulla' || m.moveType === 'volar') {
            if (!a.face) a.face = -1;
            a.vx = a.face * sp;
            if (a.physics === 'dinamico' && a.grounded && m.turnAtEdge !== false) {
              const fx = a.face > 0 ? a.x + a.w + 2 : a.x - 2;
              const probe = { x: fx, y: a.y + a.h + 3, w: 1, h: 1 };
              const below = tileRects(fx, a.y + a.h + 2, fx + 1, a.y + a.h + 6).length || solidActors(probe).some(o => o !== a && fx >= o.x && fx <= o.x + o.w && a.y + a.h + 3 >= o.y && a.y + a.h + 3 <= o.y + o.h);
              if (!below) { a.face = -a.face; a.vx = a.face * sp; }
            }
          }
        } else if (m.moveType !== 'jugador' && a.physics === 'dinamico') a.vx = 0;
      }
      if (a.C.Gun && a._gunT > 0) a._gunT -= dt;
      if (a.C.Gun && a.C.Gun.auto && (!m || m.moveType !== 'jugador') && a._gunT <= 0) { fireGun(a); a._gunT = num(a.C.Gun.interval == null ? 1.5 : a.C.Gun.interval); }
      if (a.C.Bullet) { a._life -= dt; if (a._life <= 0) a.dead = true; }
      if (a.C.MonsterPortal) {
        const mp = a.C.MonsterPortal; a._mpT = (a._mpT || 0) - dt;
        if (a._mpT <= 0 && mp.type !== 'comando') { a._mpT = num(mp.interval || 3); spawnMonster(a); }
      }
      if (a.C.Gun && a._autoFire) { a._gunT = (a._gunT || 0) - dt; if (a._gunT <= 0) { fireGun(a); a._gunT = num(a.C.Gun.interval == null ? 0.3 : a.C.Gun.interval); } }
      if (a._goal) { const dx = a._goal.x - a.x; if (Math.abs(dx) < 6) { a.vx = 0; a._goal = null; } else { a.vx = Math.sign(dx) * cellSpeed(num(m && m.moveSpeed || 3)); a.face = dx < 0 ? -1 : 1; if (a._wall && a.grounded && m) doJump(a); if (a.physics !== 'dinamico' || !num(S().gravity)) { const dy = a._goal ? a._goal.y - a.y : 0; a.vy = Math.abs(dy) > 6 ? Math.sign(dy) * cellSpeed(num(m && m.moveSpeed || 3)) : 0; } } }
      if (a._reload > 0) { a._reload -= dt; if (a._reload <= 0 && a.C.Gun) a._mag = num(a.C.Gun.magCapacity || 0); }
      if (a.C.Sword) { if (a._swT > 0) a._swT -= dt; const p = framePlayer;
        if (m && m.moveType !== 'jugador' && a.C.Sword.auto !== false && p && !p.dead && enemyOf(a, p) && Math.abs((p.x + p.w / 2) - (a.x + a.w / 2)) < num(a.C.Sword.range || 1) * CELL + a.w / 2 && Math.abs((p.y + p.h / 2) - (a.y + a.h / 2)) < a.h) { a.face = p.x < a.x ? -1 : 1; swordAttack(a); } }
      if (a.C.Bomb && a._bombT != null) { a._bombT -= dt; a._flash = (Math.floor(a._bombT * 8) % 2) ? 0.05 : 0; if (a._bombT <= 0) explodeBomb(a); }
      if (a.C.Lurker && a.C.Lurker.auto !== false) { a._lurkT -= dt; if (a._lurkT <= 0) { a._lurkOn = !a._lurkOn; a._lurkT = Math.max(0.1, num(a._lurkOn ? a.C.Lurker.showTime : a.C.Lurker.hideTime) || 1); } }
      if (a.C.Lurker) a.alpha = a._lurkOn ? 1 : 0.25;
      if (a.C.Billboard && a._bbForce !== false) { const bb = a.C.Billboard, p = framePlayer; if (a._bbForce || bb.type === 'siempre' || (p && !p.dead && Math.hypot(p.x + p.w / 2 - a.x - a.w / 2, p.y + p.h / 2 - a.y - a.h / 2) < CELL * 1.8)) a.say = { text: interp(String(bb.text || ''), vars), t: 0.1 }; }
      if (a.C.Interactive || (a.C.Switch && a.C.Switch.mode === 'interactuar')) { const p = framePlayer; a._hint = !!(p && !p.dead && overlap(a, p, 2)); }
      if (a.C.Bullet) { const bl = a.C.Bullet; if (num(bl.gScale)) a.vy += num(S().gravity || 1800) * num(bl.gScale) * dt; if (num(bl.tangentAcc)) { const v = Math.hypot(a.vx, a.vy) || 1, k = 1 + num(bl.tangentAcc) * CELL * dt / v; a.vx *= k; a.vy *= k; } }
      if (a.C.Body && !a.C.Mover && a.physics === 'dinamico' && !a._kb) {
        // sin componente de movimiento el objeto se frena solo; en vista desde arriba (sin gravedad) frena en X **y** en Y (antes seguía moviéndose en diagonal)
        const td = S().mode === 'rpg' || !num(S().gravity), fr = num(a.grounded || td ? (a.C.Body.groudFrictionRatio == null ? 0.8 : a.C.Body.groudFrictionRatio) : (a.C.Body.airFrictionRatio || 0));
        if (fr > 0) { const k = Math.max(0, 1 - fr * dt * 6); a.vx *= k; if (td) a.vy *= k; }
      }
      if (a.C.TrapPlatform && a._trap != null) {
        a._trap -= dt;
        if (a._trap <= 0) { if (a.hidden) { a.hidden = false; a.alpha = 1; a._trap = null; } else { a.hidden = true; a._trap = num(a.C.TrapPlatform.recover || 3); } }
        else if (!a.hidden) a.alpha = 0.4 + 0.6 * Math.abs(Math.sin(a._trap * 12));
      }
      // monitor de atributos
      if (a.logics && a.logics.length) for (const lg of a.logics) {
        if (a._lgOff[lg.id]) continue;
        if (lg.trig === 'every') { a._logicTimers[lg.id] = (a._logicTimers[lg.id] || 0) + dt; if (a._logicTimers[lg.id] >= Math.max(0.02, num(lg.sec || 1))) { a._logicTimers[lg.id] = 0; runScript(lg.body, a); } }
        else if (lg.trig === 'propChange' && lg.prop) { const v = getProp(a, lg.prop); const k = '_pc_' + lg.id; if (a[k] !== undefined && a[k] !== v) runScript(lg.body, a, { 'Valor': v }); a[k] = v; }
      }
    }
    // efectos al tocar (inicio de contacto y contacto continuo)
    function contactEffects(a, b, begin) {
      if (a._parent === b || b._parent === a) return;
      for (const [x, y] of [[a, b], [b, a]]) {
        if (!x.C || x.dead || y.dead) continue;
        if (x.C.Damager && y.C && y.C.Hper && (x.C.Damager.dmgType === 'todos' ? y !== x : enemyOf(x, y)) && !(x._owner && x._owner === y)) {
          const D = x.C.Damager, iv = num(D.dmgInterval || 0);
          if (begin || (iv > 0 && (x._dmgT = (x._dmgT || 0) - 1 / 60) <= 0)) {
            let dmg = num(D.dmg == null ? 1 : D.dmg); y._crit = Math.random() * 100 < num(D.critProbability || 0); if (y._crit) dmg *= num(D.critRate || 2);
            if (hurt(y, dmg, x)) { x._dmgT = iv; const ow = x._owner; if (ow && ow.C && ow.C.Gun && ow.C.Gun.hitEvents && ow.C.Gun.hitEvents.length) runScript(ow.C.Gun.hitEvents, ow, { 'Objetivo': y }); if (y.dead && ow && ow.C && ow.C.Gun && ow.C.Gun.killEvents && ow.C.Gun.killEvents.length) runScript(ow.C.Gun.killEvents, ow, { 'Objetivo': y }); }
            y._crit = false;
            if (x.C.Bullet) { if (x._through > 0) x._through--; else x.dead = true; }
          }
        }
        if (begin && x.C.Bullet && y._rb && y._rb.type === 'dynamic' && phys) { const b = y._rb, k = 0.35 / Math.max(0.2, b.m); b.vx += x.vx * k; b.vy += x.vy * k - 40; b.w += (Math.random() - 0.5) * 2; phys.wake(b); }
        if (x.C.Lurker && x._lurkOn && y.C && y.C.Hper && y !== x && y.team !== x.team) hurt(y, num(x.C.Lurker.dmg == null ? 1 : x.C.Lurker.dmg), x);
        if (x.C.Bomb && x.C.Bomb.touch && y.C && y.C.Hper && enemyOf(x, y)) explodeBomb(x);
        if (!begin) continue;
        if (x.C.PickProp && y.cameraFollow) {
          const p = x.C.PickProp; const v = p.variable || 'monedas'; vars[v] = num(vars[v]) + num(p.amount == null ? 1 : p.amount);
          playSound(p.sound || 'coin1'); x.dead = true;
          if (p.pickEvents) runScript(p.pickEvents, x, { 'Colisionador': y }, true);
          if (x.C.ItemUseProp && x.C.ItemUseProp.useWhenPick) { x.dead = false; useItem(x, y); x.dead = true; }
        }
        if (x.C.Spring && y.physics === 'dinamico' && y.y + y.h <= x.y + x.h * 0.6) {
          y.vy = -jumpV(num(x.C.Spring.jumpH || 4), num(S().gravity)); y.grounded = false; playSound('bo');
          if (x.C.Spring.reboundEvents) runScript(x.C.Spring.reboundEvents, x, { 'Colisionador': y });
        }
        if (x.C.Portal && y.cameraFollow && x.C.Portal.portalType !== 'interactuar') teleport(x, y);
        if (x.C.Switch && x.C.Switch.mode !== 'interactuar' && (y.cameraFollow || y.physics === 'dinamico')) setSwitch(x, !x._on, y);
        if (x.C.Collider && !(x.C.Collider.shape && x.C.Collider.shape.type)) { const ct = x.C.Collider.checkTeam || '*'; if ((ct === '*' || y.team === ct) && x.C.Collider.enterEvents && x.C.Collider.enterEvents.length) runScript(x.C.Collider.enterEvents, x, { 'Colisionador': y }); }
        if (x.C.TrapPlatform && y.physics === 'dinamico' && x._trap == null && y.y + y.h <= x.y + 2) x._trap = num(x.C.TrapPlatform.fadeTime || 1);
      }
    }
    function bulletVsTiles(a) {
      if (!a.C || !a.C.Bullet || a.dead) return;
      if (tileRects(a.x, a.y, a.x + a.w, a.y + a.h).some(r => !r.oneWay)) {
        if (a._bounce > 0) { a._bounce--; a.x -= a.vx / 60; a.y -= a.vy / 60; const hx = tileRects(a.x + a.vx / 60, a.y, a.x + a.w + a.vx / 60, a.y + a.h).some(r => !r.oneWay); if (hx) a.vx = -a.vx; else a.vy = -a.vy; a.face = a.vx < 0 ? -1 : 1; playSound('bo'); }
        else { if (a.C.Bomb) explodeBomb(a); a.dead = true; } }
    }
    let frameLadders = [], frameConveyors = [], framePlayer = null;
    function ladderAt(a) { for (const o of frameLadders) if (o !== a && !o.dead && overlap(a, o, 0)) return true; return false; }


    // =====================================================================
    //  INTERFACES PERSONALIZADAS (Custom UI) — capas que se dibujan encima del mapa
    // =====================================================================
    let uiLayers = [];          // [{ scene, idx, actors }]
    let uiPointers = new Map(); // pointerId -> { a, kind }
    const uiKeys = new Set();   // teclas presionadas desde la UI (botones / joystick)
    function uiSceneIndex(ref) { return project.scenes.findIndex(s => s.kind === 'ui' && (s.name === ref || s.id === ref)); }
    function openUI(ref) {
      const i = typeof ref === 'number' ? ref : uiSceneIndex(ref);
      if (i < 0 || uiLayers.some(l => l.idx === i)) return;
      const sc = project.scenes[i];
      const acts = [];
      for (const o of sc.objects || []) { const as = assetsById[o.asset]; if (!as || as.template) continue; const a = inst(as, o.x, o.y, o.face); a._ui = true; a.hud = true; acts.push(a); }
      const layer = { scene: sc, idx: i, actors: acts };
      uiLayers.push(layer);
      acts.forEach(a => { a._act = true; startObj(a); });
    }
    function closeUI(ref) {
      const i = typeof ref === 'number' ? ref : uiSceneIndex(ref);
      const l = uiLayers.find(x => x.idx === i); if (!l) return;
      l.actors.forEach(a => { fireLogic(a, 'destroy'); a.dead = true; });
      uiLayers = uiLayers.filter(x => x !== l);
      for (const [id, p] of uiPointers) if (l.actors.includes(p.a)) { releaseUI(p); uiPointers.delete(id); }
    }
    function uiScale(layer) { const s = S(), sc = layer.scene; return { kx: (s.viewW || 640) / (sc.viewW || 640), ky: (s.viewH || 360) / (sc.viewH || 360) }; }
    function allUIActors() { const out = []; for (const l of uiLayers) for (const a of l.actors) if (!a.dead) out.push(a); return out; }
    function uiHit(sx, sy) {
      for (let li = uiLayers.length - 1; li >= 0; li--) {
        const l = uiLayers[li], k = uiScale(l), x = sx / k.kx, y = sy / k.ky;
        const list = l.actors.filter(a => !a.dead && !a.hidden).sort((a, b) => (b.layer || 0) - (a.layer || 0));
        for (const a of list) {
          if (!a.C || !(a.C.GameButton || a.C.GameSlider || a.C.GameToggle || a.C.GameTouchPad || a.C.GameEditBox || a.logics.some(lg => lg.trig === 'tap' && !a._lgOff[lg.id]))) continue;
          if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return { a, x, y, k };
        }
      }
      return null;
    }
    function pressUI(h, pid) {
      const a = h.a;
      if (a.C.GameButton) {
        const b = a.C.GameButton; a._pressed = true;
        if (b.key) { if (!keys.has(b.key)) pressed.add(b.key); keys.add(b.key); uiKeys.add(b.key); }
        playSound(b.sound || 'clickBtn');
        if (b.clickEvents && b.clickEvents.length) runScript(b.clickEvents, a);
        fireLogic(a, 'tap');
        uiPointers.set(pid, { a, kind: 'btn', key: b.key });
      } else if (a.C.GameTouchPad) { uiPointers.set(pid, { a, kind: 'pad' }); moveUI(pid, h.x, h.y); }
      else if (a.C.GameSlider) { uiPointers.set(pid, { a, kind: 'slider' }); moveUI(pid, h.x, h.y); }
      else if (a.C.GameToggle) {
        const t = a.C.GameToggle; t.on = !t.on; if (t.variable) vars[t.variable] = t.on ? 1 : 0; playSound('clickBtn');
        if (t.changeEvents && t.changeEvents.length) runScript(t.changeEvents, a, { 'Valor': t.on });
      } else if (a.C.GameEditBox) {
        const e = a.C.GameEditBox;
        const v = window.prompt ? (function () { try { return window.prompt(e.placeholder || 'Escribe:', e.text || ''); } catch (er) { return null; } })() : null;
        if (v != null) { e.text = v; if (e.variable) vars[e.variable] = isNaN(parseFloat(v)) ? v : parseFloat(v); if (e.submitEvents && e.submitEvents.length) runScript(e.submitEvents, a, { 'Texto': v }); }
      } else fireLogic(a, 'tap');
    }
    function moveUI(pid, x, y) {
      const p = uiPointers.get(pid); if (!p) return;
      const a = p.a;
      if (p.kind === 'pad') {
        const cx = a.x + a.w / 2, cy = a.y + a.h / 2, r = Math.min(a.w, a.h) / 2;
        let dx = x - cx, dy = y - cy; const d = Math.hypot(dx, dy); if (d > r) { dx *= r / d; dy *= r / d; }
        a._knob = { dx, dy };
        const dead = r * 0.3;
        const want = new Set(); if (dx < -dead) want.add('ArrowLeft'); if (dx > dead) want.add('ArrowRight'); if (dy < -dead) want.add('ArrowUp'); if (dy > dead) want.add('ArrowDown');
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
          if (want.has(k)) { if (!keys.has(k)) pressed.add(k); keys.add(k); uiKeys.add(k); } else if (uiKeys.has(k)) { keys.delete(k); uiKeys.delete(k); released.add(k); }
        }
      } else if (p.kind === 'slider') {
        const s = a.C.GameSlider, mn = num(s.min), mx = num(s.max == null ? 100 : s.max);
        const k = Math.max(0, Math.min(1, (x - a.x) / Math.max(1, a.w)));
        const v = Math.round((mn + (mx - mn) * k) * 100) / 100;
        if (v !== s.value) { s.value = v; if (s.variable) vars[s.variable] = v; if (s.changeEvents && s.changeEvents.length) runScript(s.changeEvents, a, { 'Valor': v }); }
      }
    }
    function releaseUI(p) {
      if (!p) return;
      if (p.kind === 'btn') { p.a._pressed = false; if (p.key) { keys.delete(p.key); uiKeys.delete(p.key); } }
      if (p.kind === 'pad') { p.a._knob = null; for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) if (uiKeys.has(k)) { keys.delete(k); uiKeys.delete(k); } }
    }
    function uiHasControls() { return uiLayers.some(l => l.actors.some(a => !a.dead && a.C && (a.C.GameTouchPad || (a.C.GameButton && a.C.GameButton.key)))); }
    function tickUI(dt) {
      for (const l of uiLayers) for (const a of l.actors) {
        if (a.dead || !a.C) continue;
        updateComps(a, dt);
        if (a.C.GameProgress && a.C.GameProgress.variable) a.C.GameProgress.value = num(vars[a.C.GameProgress.variable]);
        if (a.C.GameSlider && a.C.GameSlider.variable && !Array.from(uiPointers.values()).some(p => p.a === a)) a.C.GameSlider.value = num(vars[a.C.GameSlider.variable]);
      }
      for (const l of uiLayers) if (l.actors.some(a => a.dead)) l.actors = l.actors.filter(a => !a.dead);
    }
    function renderUI(vw, vh) {
      for (const l of uiLayers) {
        const k = uiScale(l);
        ctx.save(); ctx.scale(k.kx, k.ky);
        if (l.scene.dim) { ctx.fillStyle = 'rgba(0,0,0,' + num(l.scene.dim) / 100 + ')'; ctx.fillRect(0, 0, (l.scene.viewW || 640), (l.scene.viewH || 360)); }
        for (const a of l.actors.slice().sort((x, y) => (x.layer || 0) - (y.layer || 0))) if (!a.dead) draw(ctx, a, { t: time, vars, smooth: tech.smooth });
        ctx.restore();
      }
    }

    // ---- tiles ----
    function tileRects(x0, y0, x1, y1) {
      const out = [], tiles = S().tiles || {};
      const c0 = Math.floor(x0 / CELL), c1 = Math.floor((x1 - 0.001) / CELL), r0 = Math.floor(y0 / CELL), r1 = Math.floor((y1 - 0.001) / CELL);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const id = tiles[c + ',' + r]; if (!id) continue;
        const t = assetsById[id]; if (!t || !tileSolid(t)) continue;
        const hb = HITBOX[tileShape(t)] || HITBOX.completo;
        out.push({ x: c * CELL + hb.x * CELL, y: r * CELL + hb.y * CELL, w: hb.w * CELL, h: hb.h * CELL, oneWay: !!hb.oneWay });
      }
      return out;
    }
    function touchingTile(a, tol) { return tileRects(a.x - tol, a.y - tol, a.x + a.w + tol, a.y + a.h + tol).some(r => overlap(a, r, tol)); }

    function run(a, list, other) {
      for (const act of list) {
        const p = act.args || [];
        switch (act.a) {
          case 'mover': {
            const dx = num(p[0]) / 60, dy = num(p[1]) / 60;
            a.mx += dx; a.my += dy;
            if (dx < 0) a.face = -1; else if (dx > 0) a.face = 1;
            break;
          }
          case 'velocidad': a.vx = num(p[0]); a.vy = num(p[1]); if (a.vx < 0) a.face = -1; else if (a.vx > 0) a.face = 1; break;
          case 'dar_vuelta': a.vx = -a.vx; a.vy = -a.vy; a.face = -(a.face || 1); a._turn = true; break;
          case 'saltar': if (a.grounded || a.physics !== 'dinamico') { a.vy = -num(p[0]); a.grounded = false; } break;
          case 'ir_a': a.x = num(p[0]); a.y = num(p[1]); a.vx = a.vy = 0; break;
          case 'girar': a.rot = (a.rot || 0) + num(p[0]) / 60; break;
          case 'crear': {
            const t = findAsset(p[0]); if (!t) break;
            const n = inst(t, 0, 0, a.face);
            n.x = a.x + a.w / 2 - n.w / 2 + (a.face === -1 ? -1 : 1) * (a.w / 2 + n.w / 2 - 4);
            n.y = a.y + a.h / 2 - n.h / 2;
            n.vx = num(p[1]) * (a.face || 1); n.vy = num(p[2]);
            spawnQ.push(n); break;
          }
          case 'destruir': a.dead = true; return;
          case 'destruir_otro': if (other && !other.isTile) other.dead = true; break;
          case 'empujar_otro': if (other && !other.isTile) { other.vx = num(p[0]) || other.vx; other.vy = num(p[1]); other.grounded = false; } break;
          case 'var_sumar': vars[p[0]] = num(vars[p[0]]) + num(p[1]); break;
          case 'var_poner': vars[p[0]] = num(p[1]); break;
          case 'si_var': {
            const v = num(vars[p[0]]), n = num(p[2]);
            const ok = { '=': v === n, '!=': v !== n, '>': v > n, '<': v < n, '>=': v >= n, '<=': v <= n }[p[1]];
            if (!ok) return; break;
          }
          case 'si_tocando': {
            const ok = (matches(p[0], TILE_OTHER) && touchingTile(a, 1)) || actors.some(o => o !== a && !o.dead && matches(p[0], o) && overlap(a, o, 1));
            if (!ok) return; break;
          }
          case 'decir': a.say = { text: String(p[0] || ''), t: num(p[1]) || 2 }; break;
          case 'sonido': sound(p[0]); break;
          case 'color': a.color = p[0]; a.frames = []; a.image = null; break;
          case 'ocultar': a.hidden = true; break;
          case 'mostrar': a.hidden = false; break;
          case 'escena': { const i = project.scenes.findIndex(s => s.name === p[0]); if (i >= 0) pendingScene = i; return; }
          case 'reiniciar': resetVars(); pendingScene = sceneIdx; return;
          case 'ganar': overlay = { text: p[0] || '¡Ganaste!', win: true }; sound('ganar'); return;
          case 'perder': overlay = { text: p[0] || 'Perdiste', win: false }; sound('perder'); return;
        }
      }
    }

    // rejilla espacial para objetos sólidos estáticos
    let solidGrid = new Map();
    const GS = 128;
    function buildSolidGrid() {
      solidGrid = new Map();
      for (const s of actors) {
        if (s.dead || !s.solid || s._noCol || (s.physics !== 'estatico' && !s._rb) || s.hud || s.hidden) continue;
        for (let gx = Math.floor(s.x / GS); gx <= Math.floor((s.x + s.w) / GS); gx++) for (let gy = Math.floor(s.y / GS); gy <= Math.floor((s.y + s.h) / GS); gy++) {
          const k = gx * 65536 + gy; let b = solidGrid.get(k); if (!b) solidGrid.set(k, b = []); b.push(s);
        }
      }
    }
    function solidActors(a) {
      const out = [];
      for (let gx = Math.floor((a.x - 64) / GS); gx <= Math.floor((a.x + a.w + 64) / GS); gx++) for (let gy = Math.floor((a.y - 64) / GS); gy <= Math.floor((a.y + a.h + 64) / GS); gy++) {
        const b = solidGrid.get(gx * 65536 + gy); if (b) for (const s of b) if (s !== a && !out.includes(s)) out.push(s);
      }
      return out;
    }
    // ---- colisión con la forma REAL (polígono / círculo personalizado) ----
    const rectShape = (r) => ({ k: 'p', pts: [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] });
    function shapeHitsAny(a, obs, prevBottom, vertical, d) {
      const A = bodyWS(a);
      for (const s of obs) {
        if (s.x >= a.x + a.w || s.x + s.w <= a.x || s.y >= a.y + a.h || s.y + s.h <= a.y) continue;
        if (s.oneWay && !(vertical && d > 0 && prevBottom <= s.y + 0.5)) continue;
        if (shapesHit(A, s._shape ? bodyWS(s) : rectShape(s), 0.02)) return s;
      }
      return null;
    }
    // mueve en un eje paso a paso y se detiene justo donde la forma toca algo
    function moveShapedAxis(a, d, vertical, sa) {
      if (!d) return false;
      const key = vertical ? 'y' : 'x', reach = Math.abs(d) + 3, prevBottom = a.y + a.h;
      const obs = tileRects(a.x - reach, a.y - reach, a.x + a.w + reach, a.y + a.h + reach).concat(sa);
      if (shapeHitsAny(a, obs, prevBottom, vertical, d)) { a[key] += d; return false; }   // ya empezaba dentro: déjalo salir
      const n = Math.max(1, Math.ceil(Math.abs(d) / 2)), st = d / n;
      for (let i = 0; i < n; i++) {
        const before = a[key]; a[key] = before + st;
        if (shapeHitsAny(a, obs, prevBottom, vertical, d)) {
          let lo = before, hi = before + st;
          for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; a[key] = m; if (shapeHitsAny(a, obs, prevBottom, vertical, d)) hi = m; else lo = m; }
          a[key] = lo; return true;
        }
      }
      return false;
    }
    function moveShaped(a, dx, dy, saPre) {
      const sa = saPre || solidActors(a);
      if (moveShapedAxis(a, dx, false, sa)) { a.vx = 0; a._wall = true; }
      a.grounded = false;
      if (moveShapedAxis(a, dy, true, sa)) { if (dy > 0) { a.grounded = true; a.vy = 0; } else { a.vy = 0; a._ceil = true; } }
      if (!a.grounded && a.vy >= 0) {
        const y0 = a.y, prevBottom = a.y + a.h; a.y += 1;
        const obs = tileRects(a.x - 2, a.y - 2, a.x + a.w + 2, a.y + a.h + 2).concat(sa);
        const hit = shapeHitsAny(a, obs, prevBottom, true, 1); a.y = y0;
        if (hit) a.grounded = true;
      }
    }
    function moveResolve(a, dx, dy) {
      if (a._noCol) { a.x += dx; a.y += dy; a.grounded = false; return; }
      const sa = solidActors(a);
      if ((a._shape && a._shape.type !== 'rect') || sa.some(o => o._shape && o._shape.type !== 'rect')) return moveShaped(a, dx, dy, sa);
      a.x += dx;
      const hitsX = tileRects(a.x, a.y, a.x + a.w, a.y + a.h).concat(sa).filter(r => !r.oneWay);
      let blocked = false;
      // solo se empuja si entró en este paso (si ya estaba metido, no se le teletransporta al otro lado del bloque)
      for (const s of hitsX) if (overlap(a, s, -0.01)) { if (dx > 0 && a.x + a.w - s.x <= dx + 1) { a.x = s.x - a.w; blocked = true; } else if (dx < 0 && s.x + s.w - a.x <= -dx + 1) { a.x = s.x + s.w; blocked = true; } }
      if (blocked) { a.vx = 0; a._wall = true; }
      a.grounded = false;
      const prevBottom = a.y + a.h;
      a.y += dy;
      const hitsY = tileRects(a.x, a.y, a.x + a.w, a.y + a.h).concat(sa);
      for (const s of hitsY) if (overlap(a, s, -0.01)) {
        if (s.oneWay && !(dy > 0 && prevBottom <= s.y + 0.5)) continue;
        if (dy > 0 && a.y + a.h - s.y <= Math.max(dy + 1, a.h * 0.5)) { a.y = s.y - a.h; a.grounded = true; a.vy = 0; }
        else if (dy < 0 && !s.oneWay && s.y + s.h - a.y <= -dy + 1) { a.y = s.y + s.h; a.vy = 0; a._ceil = true; }
      }
      if (!a.grounded && a.vy >= 0) {
        const below = { x: a.x, y: a.y + 1, w: a.w, h: a.h };
        if (tileRects(below.x, below.y, below.x + below.w, below.y + below.h).concat(sa).some(s => overlap(below, s, -0.01) && (!s.oneWay || a.y + a.h <= s.y + 0.5))) a.grounded = true;
      }
    }

    function step(dt) {
      netTick(dt);
      // teclas simuladas por scripts (como si el jugador las tocara)
      if (simUp.length) { for (const k of simUp) { if (keys.has(k)) released.add(k); keys.delete(k); } simUp = []; }
      if (simQ.length) { const q = simQ; simQ = []; for (const [m, k] of q) { if (m === 'up') { if (keys.has(k)) released.add(k); keys.delete(k); } else { if (!keys.has(k)) pressed.add(k); keys.add(k); if (m === 'tap') simUp.push(k); } } }
      if (tech.paused && !overlay) { tickScripts(dt); tickUI(dt); pressed.clear(); released.clear(); clicks = []; return; }
      if (overlay) { if (pressed.has('KeyR') || pressed.has('Space') || pressed.has('Enter')) { resetVars(); loadScene(0); } pressed.clear(); clicks = []; return; }
      time += dt;
      for (const a of actors) { a._px = a.x; a._py = a.y; } camPrev.x = cam.x; camPrev.y = cam.y; camPrev.ok = true;
      // solo se actualiza lo que está cerca de la cámara (más los HUD, el jugador y lo marcado como "siempre activo")
      const s0 = S(), vw0 = (s0.viewW || 640) / camZoom, vh0 = (s0.viewH || 360) / camZoom, M = Math.max(vw0, vh0) * (s0.activeMargin || 1);
      const fol = actors.find(a => a.cameraFollow && !a.dead);
      let fx = cam.x, fy = cam.y; if (fol) { fx = fol.x + fol.w / 2 - vw0 / 2; fy = fol.y + fol.h / 2 - vh0 / 2; }
      const ax0 = Math.min(cam.x, fx) - M, ay0 = Math.min(cam.y, fy) - M, ax1 = Math.max(cam.x, fx) + vw0 + M, ay1 = Math.max(cam.y, fy) + vh0 + M, allActive = s0.updateAll === true;
      for (const a of actors) {
        a.mx = 0; a.my = 0;
        a._act = allActive || a.hud || a.cameraFollow || a.always || a._spawned || (a.x + a.w > ax0 && a.x < ax1 && a.y + a.h > ay0 && a.y < ay1);
      }
      buildSolidGrid();
      frameLadders = []; frameConveyors = []; framePlayer = null;
      for (const a of actors) { if (a.dead || !a.C) continue; if (a.C.Ladder) frameLadders.push(a); if (a.C.ConveyorPlatform) frameConveyors.push(a); if (!framePlayer && a.cameraFollow) framePlayer = a; }
      for (const a of actors) { if (a.dead || !a._act || !a.C) continue; if (a.C.Mover && frameLadders.length) a._ladder = ladderAt(a); updateComps(a, dt); }
      tickScripts(dt);
      if (CS) CS.frame(dt);
      tickUI(dt);
      for (const a of actors.slice()) {
        if (a.dead || !a._act) continue;
        fire(a, 'cada_frame');
        fire(a, 'tecla_mantener', (p) => keys.has(p[0]));
        fire(a, 'tecla_pulsar', (p) => pressed.has(p[0]));
        if (a.logics && a.logics.length) for (const lg of a.logics) {
          if (!lg.key || (lg.trig !== 'keydown' && lg.trig !== 'keyhold' && lg.trig !== 'keyup' && lg.trig !== 'keynothold') || a._lgOff[lg.id]) continue;
          const k = lg.key;
          if (lg.trig === 'keydown' && keyHit(pressed, k)) runScript(lg.body, a, {});
          else if (lg.trig === 'keyup' && keyHit(released, k)) runScript(lg.body, a, {});
          else if ((lg.trig === 'keyhold' ? keyHit(keys, k) : lg.trig === 'keynothold' && !keyHit(keys, k))) { a._holdCo = a._holdCo || {}; const c = a._holdCo[lg.id]; if (!c || c.done) a._holdCo[lg.id] = runScript(lg.body, a, {}); }
        }
        if (a._keyL) for (const l of a._keyL) { const k = l.s.key || 'KeyX', m = l.s.mode || 'press';
          if (m === 'press' && keyHit(pressed, k)) runScript(l.s.body, a, l.params);
          else if (m === 'release' && keyHit(released, k)) runScript(l.s.body, a, l.params);
          else if ((m === 'hold' ? keyHit(keys, k) : m === 'nothold' && !keyHit(keys, k)) && (!l.co || l.co.done)) l.co = runScript(l.s.body, a, l.params); }
        fire(a, 'cada_seg', (p, i) => {
          a.timers[i] = (a.timers[i] || 0) + dt;
          if (a.timers[i] >= (num(p[0]) || 1)) { a.timers[i] = 0; return true; }
          return false;
        });
        if (a.say) { a.say.t -= dt; if (a.say.t <= 0) a.say = null; }
      }
      pressed.clear(); released.clear();
      for (const c of clicks) {
        const list = actors.filter(a => !a.dead && !a.hidden && a._ev.has('clic'));
        for (let i = list.length - 1; i >= 0; i--) {
          const a = list[i], px = a.hud ? c.sx : c.wx, py = a.hud ? c.sy : c.wy;
          if (px >= a.x && px <= a.x + a.w && py >= a.y && py <= a.y + a.h) { fire(a, 'clic'); break; }
        }
      }
      clicks = [];
      const g = num(S().gravity);
      for (const a of actors) {
        if (a.dead || !a._act) continue;
        if (a.physics === 'dinamico') {
          if (!a._ladder || !(a.C && a.C.Mover)) a.vy += g * (a.gravityScale == null ? 1 : num(a.gravityScale)) * dt;
          if (a.vy > 2400) a.vy = 2400;
          const vxBefore = a.vx; a._ivx = a.vx; a._ivy = a.vy;
          a._wall = false;
          const wasGround = a.grounded;
          moveResolve(a, a.vx * dt + a.mx, a.vy * dt + a.my);
          if (a._ceil) { a._ceil = false; if (a.C && a.C.Body && a.C.Body.knockCeilEvents && a.C.Body.knockCeilEvents.length) runScript(a.C.Body.knockCeilEvents, a); }
          if (a.grounded && !wasGround && a.C && a.C.Body && a.C.Body.landFloorEvents && a.C.Body.landFloorEvents.length) runScript(a.C.Body.landFloorEvents, a);
          if (a.grounded && frameConveyors.length) { const cv = frameConveyors.find(o => !o.dead && !o._convOff && a.x + a.w > o.x && a.x < o.x + o.w && Math.abs(a.y + a.h - o.y) < 2); if (cv) a.x += cellSpeed(cv.C.ConveyorPlatform.speed == null ? 2 : cv.C.ConveyorPlatform.speed) * dt; }
          if (a._wall && vxBefore && a.team === 'enemigo') { a.vx = -vxBefore; a.face = a.vx < 0 ? -1 : 1; }
        } else if (!a._rb) { a.x += a.vx * dt + a.mx; a.y += a.vy * dt + a.my; bulletVsTiles(a); }
        if (!a.hud && (a.y > H() + 200 || a.y < -1500 || a.x < -1500 || a.x > W() + 1500)) {
          if (!a._out) { a._out = true; if (a._ev.has('salir_mundo')) fire(a, 'salir_mundo'); else if (a.C && a.cameraFollow) killObj(a, null); else a.dead = true; }
        } else a._out = false;
      }
      physStep(dt);
      for (const a of actors) if (!a.dead && a.C && a._act) {
        if (a.C.Skeleton) skelUpdate(a, dt); animUpdate(a, dt);
        if (a.C.ParticleEffect && !a._pfxInit) { a._pfxInit = true; const bs = Math.floor(num(a.C.ParticleEffect.burstOnStart || 0)); if (bs > 0) emit(a, bs); }
        if (a.C.ParticleEffect && (a.C.ParticleEffect.playType !== 'comando' ? a._emitOff !== true : a._emitOn)) { a._emAcc = (a._emAcc || 0) + num(a.C.ParticleEffect.launchNumPerSec == null ? 30 : a.C.ParticleEffect.launchNumPerSec) * dt; const k = Math.floor(a._emAcc); if (k > 0) { a._emAcc -= k; emit(a, k); } }
        if (a.C.MotionStreak) { const tr = a._trail || (a._trail = []); tr.push({ x: a.x + a.w / 2, y: a.y + a.h / 2, t: time }); const ft = num(a.C.MotionStreak.fadeTime == null ? 0.3 : a.C.MotionStreak.fadeTime); while (tr.length && time - tr[0].t > ft) tr.shift(); }
      }
      // hijos (herencia): siguen al padre
      for (const a of actors) if (a._parent) { if (a._parent.dead) { a._parent = null; continue; } const pr = a._parent; a.x = pr.x + pr.w / 2 + a._ofs.x * (pr.face || 1) - a.w / 2; a.y = pr.y + pr.h / 2 + a._ofs.y - a.h / 2; a.face = pr.face; a.vx = 0; a.vy = 0; }
      if (parts.length) pfxStep(parts, dt);
      if (corpses.length) { for (const c of corpses) c.t += dt; corpses = corpses.filter(c => c.t < c.dur); }
      // choques entre actores y con tiles
      // rejilla espacial: solo se comparan objetos cercanos y solo si alguno de los dos tiene "Al chocar"
      const now = new Set();
      const grid = new Map(), live = [];
      for (const a of actors) {
        if (a.dead || a.hud || a.hidden || !a._act) continue;
        live.push(a);
        for (let gx = Math.floor((a.x - 1) / GS); gx <= Math.floor((a.x + a.w + 1) / GS); gx++) for (let gy = Math.floor((a.y - 1) / GS); gy <= Math.floor((a.y + a.h + 1) / GS); gy++) {
          const k = gx * 65536 + gy; let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(a);
        }
      }
      for (const a of live) {
        if (a.dead || a._noTouch || !a._ev.has('choque')) continue;
        if (touchingTile(a, a.physics === 'dinamico' ? 0.5 : 0)) {
          const k = a._uid * 4194304; now.add(k);
          if (!contacts.has(k)) fire(a, 'choque', (p) => matches(p[0], TILE_OTHER), TILE_OTHER);
        }
      }
      const seen = new Set();
      for (const bucket of grid.values()) {
        if (bucket.length < 2) continue;
        for (let i = 0; i < bucket.length; i++) for (let j = i + 1; j < bucket.length; j++) {
          let a = bucket[i], b = bucket[j];
          if (a.dead || b.dead || a._noTouch || b._noTouch) continue;
          if (!a._touchy && !b._touchy) continue;
          if (a._uid > b._uid) { const t = a; a = b; b = t; }
          const k = a._uid * 4194304 + b._uid;
          if (seen.has(k)) continue; seen.add(k);
          if (!overlap(a, b, 1) || !bodiesTouch(a, b)) continue;
          now.add(k); pairMap.set(k, [a, b]);
          if (!contacts.has(k)) {
            fire(a, 'choque', (p) => matches(p[0], b), b);
            fire(b, 'choque', (p) => matches(p[0], a), a);
            contactEffects(a, b, true);
            fireLogic(a, 'touch', { 'Colisionador': b }, lg => !lg.filter || lg.filter === '*' || b.team === lg.filter || b.name === lg.filter);
            fireLogic(b, 'touch', { 'Colisionador': a }, lg => !lg.filter || lg.filter === '*' || a.team === lg.filter || a.name === lg.filter);
          } else contactEffects(a, b, false);
        }
      }
      for (const k of contacts) if (!now.has(k) && pairMap.has(k)) {
        const [a, b] = pairMap.get(k); pairMap.delete(k);
        if (!a.dead && !b.dead) { fireLogic(a, 'untouch', { 'Colisionador': b }); fireLogic(b, 'untouch', { 'Colisionador': a });
          for (const [x, y] of [[a, b], [b, a]]) if (x.C && x.C.Collider && !(x.C.Collider.shape && x.C.Collider.shape.type) && x.C.Collider.exitEvents && x.C.Collider.exitEvents.length) { const ct = x.C.Collider.checkTeam || '*'; if (ct === '*' || y.team === ct) runScript(x.C.Collider.exitEvents, x, { 'Colisionador': y }); } }
      }
      contacts = now;
      // detectores con forma propia (línea naranja)
      for (const x of live) { const C = x.C && x.C.Collider; if (!C || !C.shape || !C.shape.type || x.dead) continue;
        const S0 = sensorWS(x), ct = C.checkTeam || '*', was = x._sens || (x._sens = new Map()), cur = new Map();
        if (x._noTouch) { x._sens = cur; continue; }
        for (const y of live) { if (y === x || y.dead || y._noTouch) continue; if (shapesHit(S0, bodyWS(y))) cur.set(y._uid, y); }
        for (const [u, y] of cur) if (!was.has(u) && (ct === '*' || y.team === ct) && C.enterEvents && C.enterEvents.length) runScript(C.enterEvents, x, { 'Colisionador': y });
        for (const [u, y] of was) if (!cur.has(u) && !y.dead && (ct === '*' || y.team === ct) && C.exitEvents && C.exitEvents.length) runScript(C.exitEvents, x, { 'Colisionador': y });
        x._sens = cur; }
      if (spawnQ.length) { const q = spawnQ; spawnQ = []; q.forEach(n => { n._spawned = true; if (n.C && n.C.RigidBody) addRB(n); }); actors.push(...q); q.forEach(n => fire(n, 'inicio')); }
      if (actors.some(a => a.dead)) { for (const a of actors) if (a.dead && a._rb && phys) { phys.remove(a._rb); a._rb = null; } actors = actors.filter(a => !a.dead); }
      if (pendingScene != null) { const s = pendingScene; pendingScene = null; loadScene(s); }
      updateCamera(false);
    }

    function updateCamera(snap) {
      if (camZT) { camZT.t += 1 / 60; const k = Math.min(1, camZT.t / camZT.dur); camZoom = camZT.from + (camZT.to - camZT.from) * camZT.ease(k); if (k >= 1) camZT = null; }
      const s = S(), vw = (s.viewW || 640) / camZoom, vh = (s.viewH || 360) / camZoom;
      if (camTarget && camTarget.dead) camTarget = null;
      const f = camTarget || actors.find(a => a.cameraFollow && !a.dead);
      let tx = cam.x, ty = cam.y;
      if (camFixed) { tx = camFixed.x - vw / 2; ty = camFixed.y - vh / 2; }
      else if (f) { tx = f.x + f.w / 2 - vw / 2; ty = f.y + f.h / 2 - vh / 2; } else if (snap) { tx = 0; ty = Math.max(0, H() - vh); }
      tx = Math.max(0, Math.min(Math.max(0, W() - vw), tx));
      ty = Math.max(0, Math.min(Math.max(0, H() - vh), ty));
      if (snap) { cam.x = tx; cam.y = ty; } else { cam.x += (tx - cam.x) * camSmooth; cam.y += (ty - cam.y) * camSmooth; }
    }

    let view = { scale: 1, ox: 0, oy: 0 };
    let camZoom = 1, camZT = null, camTarget = null, camFixed = null, camSmooth = 0.15;
    // dibujo suave: entre dos pasos de la física se dibuja la posición intermedia (pantallas de 75/120/144 Hz)
    const camPrev = { x: 0, y: 0, ok: false }; let interpA = 1;
    function render() {
      const al = interpA, sw = [];
      if (al < 0.999) {
        for (const a of actors) { if (a._px == null) continue; const dx = a.x - a._px, dy = a.y - a._py; if ((!dx && !dy) || Math.abs(dx) > 64 || Math.abs(dy) > 64) continue; sw.push(a, a.x, a.y); a.x = a._px + dx * al; a.y = a._py + dy * al; }
        if (camPrev.ok && Math.abs(cam.x - camPrev.x) < 64 && Math.abs(cam.y - camPrev.y) < 64) { sw.push(cam, cam.x, cam.y); cam.x = camPrev.x + (cam.x - camPrev.x) * al; cam.y = camPrev.y + (cam.y - camPrev.y) * al; }
      }
      try { renderFrame(); } finally { for (let i = 0; i < sw.length; i += 3) { sw[i].x = sw[i + 1]; sw[i].y = sw[i + 2]; } }
    }
    function renderFrame() {
      const s = S(), vw = s.viewW || 640, vh = s.viewH || 360;
      const cw = canvas.clientWidth, ch = canvas.clientHeight, dpr = Math.max(shaderLow ? 0.5 : 1, Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 2, 2048 / Math.max(1, cw), 2048 / Math.max(1, ch), shaderLow ? Math.sqrt(shaderLow / Math.max(1, cw * ch)) : 9));   // con shaders: menos píxeles que copiar cada cuadro   // celulares: no más píxeles de los que se notan
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
      const sc = Math.min(cw / vw, ch / vh);
      view = { scale: sc, ox: (cw - vw * sc) / 2, oy: (ch - vh * sc) / 2 };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
      ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * view.ox, dpr * view.oy);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, vw, vh); ctx.clip();
      ctx.fillStyle = s.bg || '#4fd6f5'; ctx.fillRect(0, 0, vw, vh);
      if (s.bgImage) { const im = getImg(s.bgImage); if (im) ctx.drawImage(im, 0, 0, vw, vh); }
      let shx = 0, shy = 0; if (camShake) { const m = camShake.amp * (1 - camShake.t / camShake.dur); shx = (Math.random() * 2 - 1) * m; shy = (Math.random() * 2 - 1) * m; }
      ctx.save(); if (camZoom !== 1) ctx.scale(camZoom, camZoom); const pxs = 1 / Math.max(0.01, sc * dpr * camZoom); ctx.translate(-Math.round(cam.x / pxs) * pxs + shx, -Math.round(cam.y / pxs) * pxs + shy);
      const wvw = vw / camZoom, wvh = vh / camZoom;
      const cx0 = cam.x - 64, cy0 = cam.y - 64, cx1 = cam.x + wvw + 64, cy1 = cam.y + wvh + 64;
      const sorted = actors.filter(a => !a.hud && !a.hidden && a.x + a.w > cx0 && a.x < cx1 && a.y + a.h > cy0 && a.y < cy1).sort((a, b) => (a.layer || 0) - (b.layer || 0));
      const vis = (a) => !(a._lock > 0 && a.C && a.C.Hper && Math.floor(time * 14) % 2 === 0);
      const xl = s.layers || [], lay = (l) => drawTiles(ctx, { tiles: l.tiles, cols: s.cols, rows: s.rows }, assetsById, cam.x, cam.y, cam.x + wvw, cam.y + wvh, time);
      // cada capa dibuja sus tiles, sus objetos y sus partículas; sin capa = capa principal
      const lids = new Set(xl.map(l => l.id)), lidOf = (v) => v && lids.has(v) ? v : 'main', byL = new Map(), partL = new Map();
      for (const a of sorted) { const k = lidOf(a.lid); let l = byL.get(k); if (!l) byL.set(k, l = []); l.push(a); }
      for (const q of parts) { const k = lidOf(q.lid); let l = partL.get(k); if (!l) partL.set(k, l = []); l.push(q); }
      const drawA = (arr, f) => { if (arr) for (const a of arr) if ((!f || f(a)) && vis(a)) draw(ctx, a, { t: time, vars, smooth: tech.smooth }); };
      const drawP = (k) => { const l = partL.get(k); if (l) pfxDraw(ctx, l, pfxImg); };
      for (const l of xl) if (l.z === 'back') { lay(l); drawA(byL.get(l.id)); drawP(l.id); }
      drawA(byL.get('main'), a => (a.layer || 0) < 0);
      drawTiles(ctx, s, assetsById, cam.x, cam.y, cam.x + wvw, cam.y + wvh, time);
      drawA(byL.get('main'), a => (a.layer || 0) >= 0);
      drawP('main');
      for (const l of xl) if (l.z !== 'back') { lay(l); drawA(byL.get(l.id)); drawP(l.id); }
      for (const a of sorted) if (a._trail && a._trail.length > 1 && a.C && a.C.MotionStreak) { const tr = a._trail, ms = a.C.MotionStreak, ft = num(ms.fadeTime == null ? 0.3 : ms.fadeTime) || 0.3; ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = ms.color || '#fff';
        for (let i = 1; i < tr.length; i++) { const k = 1 - (time - tr[i].t) / ft; ctx.globalAlpha = Math.max(0, k) * 0.8; ctx.lineWidth = Math.max(1, num(ms.width || 10) * k); ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke(); } ctx.restore(); }
      for (const c of corpses) draw(ctx, Object.assign({}, c.a, { _anim: Object.assign({}, c.an, { loop: false }), _animT: c.t }), { t: time, vars });
      for (const r of ragdolls) for (const p of r.parts) { const b = p.b, len = Math.max(4, +p.bone.len || 10); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); if (p.f < 0) ctx.scale(1, -1); ctx.translate(-len / 2, 0); drawBonePart(ctx, p.bone, time); ctx.restore(); }
      // efectos: tajo de espada, explosión, números de daño, aviso de interacción
      for (const e of fx) {
        ctx.save(); const k = Math.max(0, e.t / (e.d || 0.8));
        if (e.k === 'slash') { ctx.globalAlpha = k; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); const a0 = e.f > 0 ? -1.1 : Math.PI - 1.1 * -1; ctx.arc(e.x, e.y, e.r * (1.1 - k * 0.3), e.f > 0 ? -1.2 : Math.PI - 1.2, e.f > 0 ? 1.2 : Math.PI + 1.2, e.f < 0 ? false : false); ctx.stroke(); void a0; }
        else if (e.k === 'boom') { ctx.globalAlpha = k; ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1.2 - k * 0.6), 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fb5607'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.8 - k * 0.4), 0, Math.PI * 2); ctx.fill(); }
        else if (e.k === 'num') { ctx.globalAlpha = Math.min(1, e.t * 2); ctx.font = 'bold ' + (e.crit ? 22 : 16) + 'px "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(e.text, e.x, e.y); ctx.fillStyle = e.crit ? '#ffd43b' : '#ff4d6d'; ctx.fillText(e.text, e.x, e.y); }
        ctx.restore();
      }
      for (const a of sorted) if (a._hint) { ctx.save(); ctx.font = 'bold 14px "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; const bx = a.x + a.w / 2, by = a.y - 14 - Math.sin(time * 6) * 3; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.fillText('E', bx, by + 1); ctx.restore(); }
      // barras de vida
      for (const a of sorted) { const hp = a.C && a.C.Hper; if (!hp || a.cameraFollow || hp.showBar === false || num(hp.hp) >= num(hp.hpMax)) continue;
        const bw = Math.max(20, a.w), k = Math.max(0, num(hp.hp) / Math.max(1, num(hp.hpMax)));
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(a.x + a.w / 2 - bw / 2 - 1, a.y - 9, bw + 2, 6); ctx.fillStyle = '#ff4d6d'; ctx.fillRect(a.x + a.w / 2 - bw / 2, a.y - 8, bw * k, 4); }
      ctx.restore();
      for (const a of actors) if (a.hud) draw(ctx, a, { t: time, vars, smooth: tech.smooth });
      renderUI(vw, vh);
      // HUD de variables
      const shown = (project.vars || []).filter(v => v.show !== false);
      if (shown.length && !actors.some(a => a.hud && a.text)) {
        ctx.font = 'bold 18px "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        shown.forEach((v, i) => { const t = v.name + ': ' + (vars[v.name] === undefined ? 'undefined' : KIT.str(vars[v.name])); ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(t, 12, 10 + i * 24); ctx.fillStyle = '#fff'; ctx.fillText(t, 12, 10 + i * 24); });
      }
      // vida del jugador (corazones)
      const pl = actors.find(a => a.cameraFollow && a.C && a.C.Hper && !a.dead);
      if (pl) {
        const n = Math.max(0, Math.ceil(num(pl.C.Hper.hp))), mx = Math.max(n, Math.ceil(num(pl.C.Hper.hpMax)));
        const y0 = 10 + (project.vars || []).filter(v => v.show !== false).length * 24 + 4;
        for (let i = 0; i < Math.min(mx, 20); i++) { ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.globalAlpha = i < n ? 1 : 0.3; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('♥', 12 + i * 24, y0); ctx.fillStyle = '#ff4d6d'; ctx.fillText('♥', 12 + i * 24, y0); }
        ctx.globalAlpha = 1;
      }
      // consola de "Mostrar en consola" (solo se ve al probar)
      if (tech.showFPS) { ctx.font = 'bold 14px Consolas, monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; const t = tech.measured + ' FPS'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(vw - ctx.measureText(t).width - 14, 6, ctx.measureText(t).width + 8, 20); ctx.fillStyle = '#7ff7c4'; ctx.fillText(t, vw - 10, 9); }
      if (logLines.length) { ctx.font = '13px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; logLines.forEach((l, i) => { l.t -= 1 / 60; const y = vh - 20 - (logLines.length - i) * 17; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(6, y - 2, ctx.measureText(l.text).width + 10, 17); ctx.fillStyle = l.col || '#7ff7c4'; ctx.fillText(l.text, 11, y); }); logLines = logLines.filter(l => l.t > 0); }
      // mensajes (toast)
      toasts.forEach((t, i) => { ctx.font = 'bold 20px "Segoe UI", Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(interp(t.text, vars)).width + 30;
        ctx.globalAlpha = Math.min(1, t.t * 3); ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(vw / 2 - w / 2, 50 + i * 40, w, 34, 17); else ctx.rect(vw / 2 - w / 2, 50 + i * 40, w, 34); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(interp(t.text, vars), vw / 2, 67 + i * 40); ctx.globalAlpha = 1; });
      if (overlay) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, vw, vh);
        ctx.fillStyle = overlay.win ? '#ffe066' : '#ff6b6b'; ctx.font = 'bold ' + Math.round(vw / 16) + 'px "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(interp(overlay.text, vars), vw / 2, vh / 2 - 16);
        ctx.fillStyle = '#fff'; ctx.font = Math.round(vw / 36) + 'px "Segoe UI", Roboto, sans-serif';
        ctx.fillText('Toca la pantalla o presiona R para jugar otra vez', vw / 2, vh / 2 + vh / 10);
      }
      ctx.restore();
    }

    // precarga de imágenes (solo las que usa el juego)
    const toLoad = [];
    (project.assets || []).forEach(a => { if (a.image) toLoad.push(a.image); });
    (project.scenes || []).forEach(sc => { if (sc.bgImage) toLoad.push(sc.bgImage); });
    toLoad.forEach(src => getImg(src));
    const loadStart = performance.now();
    let ready = false;
    function imagesReady() {
      if (ready) return true;
      ready = toLoad.every(src => { const r = resolveSrc(src); const im = imgCache.get(r); return !im || im.complete; }) || performance.now() - loadStart > 6000;
      return ready;
    }
    // ---------- sonido con distancia (se oye menos al alejarse) y músicas con variable ----------
    const posSnd = [], clamp01 = (v) => Math.max(0, Math.min(1, v));
    function earPos() { const h = actors.find(a => a.cameraFollow && !a.dead); if (h) return [h.x + h.w / 2, h.y + h.h / 2]; const s0 = S(); return [cam.x + (s0.viewW || 640) / camZoom / 2, cam.y + (s0.viewH || 360) / camZoom / 2]; }
    function distGain(a, dist) { if (!a || !(dist > 0)) return 1; const [ex, ey] = earPos(), d = Math.hypot(a.x + a.w / 2 - ex, a.y + a.h / 2 - ey) / CELL; return clamp01(1 - d / dist); }
    function playAt(key, a, dist, vol, loop) {
      const src = sndSrc(key); if (!src) { if (!loop) playSound(key); return null; }
      const e = { au: new Audio(src), a, dist: num(dist), vol: clamp01(vol), loop: !!loop };
      e.au.loop = e.loop; e.au.volume = clamp01(e.vol * distGain(a, e.dist)); const pr = e.au.play(); if (pr && pr.catch) pr.catch(() => { e.retry = true; });
      posSnd.push(e); return e;
    }
    function stopSnd(e) { if (!e) return; try { e.au.pause(); } catch (er) { } e.done = true; }
    function startSource(a) { const c = a.C && a.C.SoundSource; if (!c) return; stopSnd(a._snd); a._snd = playAt(c.sound, a, c.dist, num(c.volume == null ? 80 : c.volume) / 100, c.loop !== false); }
    const musics = (project.musics || []).map(m => ({ m, au: null, vol: null, tryT: 0 }));
    function musicWant(v) { const t = KIT.str(v).trim().toLowerCase(); if (/^(sonando|sonar|play|encendida|encender|continuar|on|si|sí|true|1)$/.test(t)) return 'sonando'; if (/^(pausa|pausada|pausar|pause)$/.test(t)) return 'pausa'; return 'apagada'; }
    function musicFn(name, act) { const M = musics.find(x => x.m.name === name); if (!M) return; act = String(act || 'sonar');
      if (act === 'sonar') { if (M.au) M.au.currentTime = 0; vars[name] = 'sonando'; } else if (act === 'continuar') vars[name] = 'sonando'; else if (act === 'pausar') vars[name] = 'pausa'; else vars[name] = 'apagada'; }
    function tickAudio() {
      const now = performance.now();
      for (const a of actors) if (a.C && a.C.SoundSource && !a._sndInit && !a.dead) { a._sndInit = true; if (a.C.SoundSource.autoplay !== false) startSource(a); }
      const live = new Set(actors);
      for (let i = posSnd.length - 1; i >= 0; i--) { const e = posSnd[i];
        if (e.done || (e.a && (e.a.dead || !live.has(e.a))) || (!e.loop && e.au.ended)) { stopSnd(e); posSnd.splice(i, 1); continue; }
        e.au.volume = clamp01(e.vol * distGain(e.a, e.dist)); if (e.retry && now - (e.t || 0) > 500) { e.t = now; e.au.play().then(() => { e.retry = false; }, () => { }); } }
      for (const M of musics) { const want = musicWant(vars[M.m.name]);
        if (want === 'sonando') { if (!M.au) { const src = sndSrc(M.m.sound); if (!src) continue; M.au = new Audio(src); M.au.loop = M.m.loop !== false; M.au.onended = () => { if (!M.au.loop) { vars[M.m.name] = 'apagada'; M.au.currentTime = 0; } }; }
          M.au.volume = clamp01(num(M.vol != null ? M.vol : (M.m.volume == null ? 80 : M.m.volume)) / 100);
          if (M.au.paused && !M.au.ended && now - M.tryT > 400) { M.tryT = now; const pr = M.au.play(); if (pr && pr.catch) pr.catch(() => { }); } }
        else if (want === 'pausa') { if (M.au && !M.au.paused) M.au.pause(); }
        else if (M.au && (!M.au.paused || M.au.currentTime > 0)) { M.au.pause(); M.au.currentTime = 0; } }
    }
    function stopAllAudio() { posSnd.forEach(stopSnd); posSnd.length = 0; musics.forEach(M => { if (M.au) { M.au.pause(); M.au = null; } }); }
    function loop(ts) {
      if (!running) return;
      if (!imagesReady()) {
        const cw = canvas.clientWidth, ch = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#fff'; ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Cargando…', cw / 2, ch / 2);
        raf = requestAnimationFrame(loop); return;
      }
      if (!last) last = ts;
      if (tech.fps > 0 && ts - tech.lastDraw < 1000 / tech.fps - 2) { raf = requestAnimationFrame(loop); return; }
      tech.frames++; if (ts - tech.fpsT >= 500) { tech.measured = Math.round(tech.frames * 1000 / Math.max(1, ts - tech.fpsT)); tech.frames = 0; tech.fpsT = ts; } tech.lastDraw = ts;
      acc += Math.min(0.1, (ts - last) / 1000) * tech.timeScale; last = ts;
      let n = 0; while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; n++; }
      interpA = Math.max(0, Math.min(1, acc * 60));
      render(); tickAudio();
      if (SFX) { const on = SFX.active(); shaderLow = on && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 1.0e6 : 0; }   // solo en celulares se baja la resolución (en PC se ve nítido)
      if (SFX) SFX.frame({ tiempo: (ts - sfxT0) / 1000, raton: [canvas.clientWidth ? (mouse.sx || 0) / canvas.clientWidth : 0.5, canvas.clientHeight ? 1 - (mouse.sy || 0) / canvas.clientHeight : 0.5], vars });
      if (pad) pad.style.display = uiHasControls() ? 'none' : '';
      raf = requestAnimationFrame(loop);
    }

    // ---- entrada ----
    const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
    const press = (code) => { if (!keys.has(code)) pressed.add(code); keys.add(code); };
    const kd = (e) => { if (e.code === 'Escape' && opts.onExit) { opts.onExit(); return; } press(e.code); if (GAME_KEYS.includes(e.code)) e.preventDefault(); };
    const ku = (e) => { if (keys.has(e.code)) released.add(e.code); keys.delete(e.code); };
    const blur = () => keys.clear();
    const toView = (e) => { const r = canvas.getBoundingClientRect(); return { sx: (e.clientX - r.left - view.ox) / view.scale, sy: (e.clientY - r.top - view.oy) / view.scale }; };
    const pm = (e) => { { const v = toView(e); mouse.sx = v.sx; mouse.sy = v.sy; } const p = uiPointers.get(e.pointerId); if (!p) return; const v = toView(e); const l = uiLayers.find(x => x.actors.includes(p.a)); if (!l) return; const k = uiScale(l); moveUI(e.pointerId, v.sx / k.kx, v.sy / k.ky); };
    const pu = (e) => { mouse.down = false; if (e.pointerType !== 'touch') { const k = 'Mouse' + e.button; if (keys.has(k)) released.add(k); keys.delete(k); } const p = uiPointers.get(e.pointerId); if (p) { releaseUI(p); uiPointers.delete(e.pointerId); } };
    const pd = (e) => {
      const { sx, sy } = toView(e); mouse.sx = sx; mouse.sy = sy; mouse.down = true; mouse.tapped = true; if (e.pointerType !== 'touch') press('Mouse' + e.button);
      if (!overlay) { const h = uiHit(sx, sy); if (h) { try { canvas.setPointerCapture(e.pointerId); } catch (er) { } pressUI(h, e.pointerId); sound(''); return; } }
      clicks.push({ sx, sy, wx: sx / camZoom + cam.x, wy: sy / camZoom + cam.y });
      if (overlay) pressed.add('KeyR');
      sound('');
    };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur); canvas.addEventListener('pointerdown', pd);
    canvas.addEventListener('pointermove', pm); canvas.addEventListener('pointerup', pu); canvas.addEventListener('pointercancel', pu);

    // controles táctiles (estilo joystick + botones)
    let pad = null;
    const mode = project.touch || 'auto';
    const wantPad = mode === 'siempre' || (mode === 'auto' && (('ontouchstart' in window) || navigator.maxTouchPoints > 0));
    if (wantPad && canvas.parentElement) {
      pad = document.createElement('div');
      pad.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;user-select:none;-webkit-user-select:none;touch-action:none';
      const btn = (label, code, css) => {
        const b = document.createElement('div');
        b.textContent = label;
        b.style.cssText = 'position:absolute;pointer-events:auto;display:flex;align-items:center;justify-content:center;border-radius:50%;' +
          'background:rgba(255,255,255,.22);border:2px solid rgba(255,255,255,.55);color:#fff;font:bold 22px sans-serif;touch-action:none;' + css;
        const on = (e) => { e.preventDefault(); press(code); b.style.background = 'rgba(255,255,255,.45)'; };
        const off = (e) => { e.preventDefault(); keys.delete(code); b.style.background = 'rgba(255,255,255,.22)'; };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
        pad.append(b);
      };
      const sz = 'width:64px;height:64px;';
      btn('◀', 'ArrowLeft', sz + 'left:18px;bottom:50px');
      btn('▶', 'ArrowRight', sz + 'left:150px;bottom:50px');
      btn('▲', 'ArrowUp', sz + 'left:84px;bottom:112px');
      btn('▼', 'ArrowDown', sz + 'left:84px;bottom:-8px;opacity:.8');
      btn('A', 'Space', 'width:78px;height:78px;right:24px;bottom:44px');
      btn('B', 'KeyX', 'width:62px;height:62px;right:118px;bottom:24px');
      const ps = getComputedStyle(canvas.parentElement).position;
      if (ps === 'static') canvas.parentElement.style.position = 'relative';
      canvas.parentElement.append(pad);
    }

    // =====================================================================
    //  MULTIJUGADOR (red local o internet por puerto) — ver net_main.js / NetBridge.java
    // =====================================================================
    const NET = { T: null, on: false, id: -1, host: false, port: 0, ips: [], peers: new Set(), pup: new Map(), q: [], sendT: 0, objT: 0, varT: 0, last: {}, lastP: '', ui: null, badge: null };
    const netCfg = project.net || {};
    const netShared = (project.vars || []).filter(v => v.net).map(v => v.name);
    function netTransport() {
      if (typeof window === 'undefined') return null;
      const A = window.api && window.api.net;
      if (A) return { host: (p, g, m) => A.host({ port: p, game: g, max: m }), join: (a) => A.join({ addr: a }), send: (o) => A.send(o), close: () => A.close(), on: (cb) => A.on(cb) };
      const J = window.ForjaNet;
      if (J) { let cb = null, rid = 0; const pend = {};
        window.__forjaNetEv = (o) => { if (o && o.t === '_res') { const f = pend[o.rid]; delete pend[o.rid]; if (f) f(o.r); return; } if (cb) cb(o); };
        return { host: async (p, g, m) => JSON.parse(J.host(p || 0, String(g || ''), m || 8)), join: (a) => new Promise(r => { const k = ++rid; pend[k] = r; J.join(k, String(a)); }), send: (o) => J.send(JSON.stringify(o)), close: () => J.close(), on: (f) => { cb = f; } }; }
      if (window.__forjaNetMock) return window.__forjaNetMock();
      return null;
    }
    function toast(t) { toasts.push({ text: String(t), t: 3 }); }
    function netSend(o) { if (NET.on && NET.T) try { NET.T.send(o); } catch (e) { } }
    function netSnap() { const o = {}; netShared.forEach(n => o[n] = vars[n]); return o; }
    function netBegin(T, r, asHost) {
      NET.T = T; NET.on = true; NET.host = asHost; NET.id = r.id; NET.port = r.port; NET.ips = r.ips || []; NET.peers = new Set((r.players || []).filter(x => x !== r.id));
      netShared.forEach(n => NET.last[n] = JSON.stringify(vars[n]));
      T.on((o) => NET.q.push(o));
      if (!asHost) netSlaves();
      netBadge();
    }
    function netEnd(msg) {
      if (NET.T) try { NET.T.close(); } catch (e) { }
      NET.on = false; NET.T = null; NET.peers.clear(); NET.pup.forEach(a => a.dead = true); NET.pup.clear(); netBadge();
      if (msg) toast(msg);
    }
    // objetos "Sincronizado en red": en los invitados los mueve el anfitrión (sus scripts no corren ahí)
    function netSlave(a) { if (a._netSlave) return; a._netSlave = true; a.C = {}; a.scripts = []; a._ev = new Set(); a.logics = []; a._subL = null; a._keyL = null; a.physics = 'ninguna'; a._touchy = false; a._tx = a.x; a._ty = a.y; }
    function netSlaves() { if (!NET.on || NET.host) return; for (const a of actors) if (a._netSync && !a.dead) netSlave(a); }
    function netMe() { const id = netCfg.player; if (id) { const a = actors.find(o => !o.dead && o.assetId === id && !o._net); if (a) return a; } return actors.find(o => !o.dead && o.cameraFollow && !o._net) || null; }
    const animName = (a) => !a._anim || a._anim === 'main' ? 'main' : (a._anim.name || 'main');
    function netPuppet(o) {
      const as = assetsById[o.a]; if (!as) return null;
      let p = NET.pup.get(o.from);
      if (p && (p.dead || p.assetId !== o.a || !actors.includes(p))) { p.dead = true; p = null; }
      if (!p) {
        p = inst(as, o.x, o.y, o.f); p._net = o.from; p.C = {}; p.scripts = []; p._ev = new Set(); p.logics = []; p._subL = null; p._keyL = null;
        p.physics = 'ninguna'; p.cameraFollow = false; p.hud = false; p.always = true; p.team = 'otro_jugador'; p.tag = 'otro_jugador'; p._tx = o.x; p._ty = o.y;
        actors.push(p); NET.pup.set(o.from, p);
      }
      return p;
    }
    function netApplyLook(a, o) { a._tx = o.x; a._ty = o.y; a.face = o.f || 1; a._noFlip = !!o.nf; a.hidden = !!o.h; if (o.al != null) a.alpha = o.al;
      const an = o.an === 'main' ? 'main' : findAnim(a, o.an); if (an) { if (an !== a._anim) a._animT = o.at || 0; a._anim = an; } }
    function netHandle(o) {
      switch (o.t) {
        case 'join': NET.peers.add(o.id); netBadge(); if (NET.host && netShared.length) netSend({ t: 'vs', to: o.id, v: netSnap() }); broadcast('jugador_entra', null, o.id); break;
        case 'leave': NET.peers.delete(o.id); { const p = NET.pup.get(o.id); if (p) p.dead = true; NET.pup.delete(o.id); } netBadge(); broadcast('jugador_sale', null, o.id); break;
        case 'closed': netEnd('El anfitrión cerró la partida'); break;
        case 'p': {
          if (o.from === NET.id) break;
          if (o.sc !== sceneIdx) { const p = NET.pup.get(o.from); if (p) { p.dead = true; NET.pup.delete(o.from); } break; }
          const p = netPuppet(o); if (p) netApplyLook(p, o); break; }
        case 'v': if (netShared.includes(o.n)) { vars[o.n] = o.v; NET.last[o.n] = JSON.stringify(o.v); } break;
        case 'vs': for (const n in o.v) if (netShared.includes(n)) { vars[n] = o.v[n]; NET.last[n] = JSON.stringify(o.v[n]); } break;
        case 'm': broadcast(String(o.m || ''), null, o.v); break;
        case 'h': if (NET.host && o.sc === sceneIdx) { const a = actors.find(x => x._oid === o.k && !x.dead); if (a) hurt(a, num(o.d)); } break;
        case 'k': if (NET.host && o.sc === sceneIdx) { const a = actors.find(x => x._oid === o.k && !x.dead); if (a) killObj(a); } break;
        case 'o': {
          if (NET.host || o.sc !== sceneIdx) break;
          const seen = new Set();
          for (const r of o.l) { seen.add(r[0]); const a = actors.find(x => x._oid === r[0] && !x.dead); if (!a) continue; netSlave(a); netApplyLook(a, { x: r[1], y: r[2], f: r[3], an: r[4], at: r[5], nf: r[6], h: r[7] }); }
          for (const a of actors) if (a._netSync && a._oid && !a.dead && !seen.has(a._oid)) a.dead = true;   // en el anfitrión ya no existe
          break; }
      }
    }
    function netTick(dt) {
      if (NET.q.length) { const q = NET.q; NET.q = []; q.forEach(netHandle); }
      if (!NET.on) return;
      // los muñecos de los otros jugadores se deslizan hacia su última posición
      for (const a of actors) if ((a._net != null || a._netSlave) && !a.dead && a._tx != null) {
        const k = Math.min(1, dt * 14), dx = a._tx - a.x, dy = a._ty - a.y;
        if (Math.abs(dx) + Math.abs(dy) > 160) { a.x = a._tx; a.y = a._ty; } else { a.x += dx * k; a.y += dy * k; }
        a.vx = dx * 14; a.vy = dy * 14; a._animT = (a._animT || 0) + dt;
      }
      NET.sendT -= dt; NET.objT -= dt; NET.varT -= dt;
      if (NET.sendT <= 0) { NET.sendT = 1 / 20; const me = netMe();
        if (me) { const o = { t: 'p', sc: sceneIdx, a: me.assetId, x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, f: me.face, nf: me._noFlip ? 1 : 0, an: animName(me), at: Math.round((me._animT || 0) * 100) / 100, h: me.hidden ? 1 : 0, al: me.alpha };
          const k = JSON.stringify([o.sc, o.a, o.x, o.y, o.f, o.an, o.h]); if (k !== NET.lastP || (NET.idle = (NET.idle || 0) + 1) > 20) { NET.lastP = k; NET.idle = 0; netSend(o); } } }
      if (NET.varT <= 0 && netShared.length) { NET.varT = 1 / 15;
        for (const n of netShared) { const s = JSON.stringify(vars[n]); if (s !== NET.last[n]) { NET.last[n] = s; netSend({ t: 'v', n, v: vars[n] }); } } }
      if (NET.host && NET.objT <= 0) { NET.objT = 1 / 15; const l = [];
        for (const a of actors) if (a._netSync && a._oid && !a.dead) l.push([a._oid, Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10, a.face, animName(a), Math.round((a._animT || 0) * 100) / 100, a._noFlip ? 1 : 0, a.hidden ? 1 : 0]);
        if (l.length || NET.hadObj) netSend({ t: 'o', sc: sceneIdx, l }); NET.hadObj = l.length > 0; }
    }
    // ---------- sala de espera (crear / unirse) ----------
    function netBadge() {
      if (!canvas.parentElement) return;
      if (!NET.on) { if (NET.badge) NET.badge.remove(); NET.badge = null; return; }
      if (!NET.badge) { NET.badge = document.createElement('div'); NET.badge.style.cssText = 'position:absolute;left:8px;top:8px;z-index:7;pointer-events:none;background:rgba(0,0,0,.55);color:#fff;font:600 12px sans-serif;padding:4px 8px;border-radius:8px'; canvas.parentElement.append(NET.badge); }
      const n = NET.peers.size + 1;
      NET.badge.textContent = (NET.host ? '🌐 Anfitrión · puerto ' + NET.port : '🌐 Conectado') + ' · ' + n + (n === 1 ? ' jugador' : ' jugadores');
    }
    function netLobby() {
      const host = canvas.parentElement; if (!host || NET.ui) return;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      const T = netTransport(), wasPaused = tech.paused; tech.paused = true;
      const ui = document.createElement('div'); NET.ui = ui;
      ui.style.cssText = 'position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(10,12,20,.72);font-family:sans-serif;color:#fff';
      ['keydown', 'keyup', 'pointerdown'].forEach(k => ui.addEventListener(k, (e) => e.stopPropagation()));
      const box = document.createElement('div'); box.style.cssText = 'background:#1d2030;border:2px solid #3a4060;border-radius:16px;padding:18px 20px;min-width:280px;max-width:90%;text-align:center;box-shadow:0 10px 40px #0008';
      ui.append(box);
      const close = () => { ui.remove(); NET.ui = null; tech.paused = wasPaused; keys.clear(); };
      const B = (t, cb, bg) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'display:block;width:100%;margin:8px 0;padding:11px;border:0;border-radius:10px;font:700 15px sans-serif;color:#fff;cursor:pointer;background:' + (bg || '#3b82f6'); b.onclick = cb; return b; };
      const H = (t, s) => { const h = document.createElement('div'); h.textContent = t; h.style.cssText = s || 'font:800 19px sans-serif;margin-bottom:8px'; return h; };
      const msg = H('', 'font:13px sans-serif;color:#ffb4b4;min-height:16px;margin-top:6px;white-space:pre-line');
      const menu = () => { box.innerHTML = ''; box.append(H('🌐 Multijugador'));
        if (!T) { box.append(H('El multijugador funciona en la app de PC, en el .exe y en Android (no en el navegador).', 'font:13px sans-serif;color:#cbd5e1;margin:6px 0 10px'), B('Jugar solo', close, '#64748b')); return; }
        box.append(B('Crear partida', hostIt, '#22c55e'), B('Unirse a una partida', joinMenu), B('Jugar solo', close, '#64748b'), msg); };
      const hostIt = async () => { msg.textContent = 'Abriendo el puerto…';
        let r; try { r = await T.host(num(netCfg.port) || 0, project.name || '', num(netCfg.max) || 8); } catch (e) { r = { error: String(e) }; }
        if (!r || r.error) { msg.textContent = (r && r.error) || 'No se pudo crear la partida'; return; }
        netBegin(T, r, true); box.innerHTML = '';
        const big = H(String(r.port), 'font:900 44px monospace;letter-spacing:4px;color:#fde047;margin:4px 0');
        box.append(H('¡Partida creada!'), H('Los demás tocan "Unirse" y escriben este puerto:', 'font:13px sans-serif;color:#cbd5e1'), big,
          H((r.ips && r.ips.length ? 'Tu IP: ' + r.ips.join(' · ') + '\n' : '') + 'En la misma Wi-Fi basta el puerto. Desde otra red: IP pública:' + r.port + ' (abre el puerto en tu router).', 'font:12px sans-serif;color:#94a3b8;white-space:pre-line;margin:6px 0 4px'),
          B('Empezar a jugar', close, '#22c55e'), B('Cancelar', () => { netEnd(); menu(); }, '#64748b')); };
      const joinMenu = () => { box.innerHTML = ''; box.append(H('Unirse'));
        const inp = document.createElement('input'); inp.placeholder = 'Puerto (o IP:puerto)'; inp.inputMode = 'text'; inp.value = NET.lastAddr || '';
        inp.style.cssText = 'width:100%;box-sizing:border-box;padding:11px;border-radius:10px;border:2px solid #3a4060;background:#0f1220;color:#fff;font:700 20px monospace;text-align:center';
        const go = async () => { msg.textContent = 'Buscando la partida…'; NET.lastAddr = inp.value;
          let r; try { r = await T.join(inp.value); } catch (e) { r = { error: String(e) }; }
          if (!r || r.error) { msg.textContent = (r && r.error) || 'No se pudo unir'; return; }
          netBegin(T, r, false); close(); toast('Conectado a la partida (' + (NET.peers.size + 1) + ' jugadores)'); };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        box.append(inp, B('Conectar', go), B('Atrás', menu, '#64748b'), msg); setTimeout(() => inp.focus(), 50); };
      menu(); host.append(ui);
    }
    // shaders de pantalla (efectos GLSL del juego)
    const SFX = (typeof ShaderFX !== 'undefined' && (project.shaders || []).length) ? ShaderFX().attach(canvas, project.shaders, (project.vars || []).map(v => v.name)) : null;
    const sfxT0 = performance.now();
    resetVars(); loadScene(sceneIdx);
    if (opts.openUI != null) openUI(opts.openUI);
    if (netCfg.on && !opts.noNet) netLobby();
    raf = requestAnimationFrame(loop);
    return {
      stop() {
        running = false; cancelAnimationFrame(raf); stopAllAudio(); if (SFX) SFX.destroy(); if (NET.on) netEnd(); if (NET.ui) NET.ui.remove();
        window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
        window.removeEventListener('blur', blur); canvas.removeEventListener('pointerdown', pd);
        if (pad) pad.remove();
        canvas.removeEventListener('pointermove', pm); canvas.removeEventListener('pointerup', pu); canvas.removeEventListener('pointercancel', pu);
      },
      _debug: () => ({ actors, vars, overlay, time, cam, sceneIdx, ragdolls, phys, musics, posSnd, NET }), _step: step, _hurt: (t, d, s) => hurt(t, d, s), _callFn: (t, f, a) => callFn(t, f, a, {}), _render: () => render(), _keys: keys, _pressed: pressed
    };
  }

  return { findAnim, animDur, animView, Particles: { base: PFX_BASE, presets: PFX_PRESETS, preset: pfxPreset, emit: pfxEmit, step: pfxStep, draw: pfxDraw }, Runtime, draw, drawTiles, sound, spriteCanvas, interp, CELL, HITBOX, resolveSrc, getImg, Phys, skelEval, skelWorld, drawSkeleton, drawBonePart, humanoid, setAssetLookup, boneOrder };
}
const Forja = ForjaLib();
