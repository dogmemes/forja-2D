// Forja 2D — shaders de pantalla (efectos de post-proceso escritos en GLSL).
// El usuario escribe una función sencilla:
//     vec4 efecto(vec2 uv) { vec4 c = pantalla(uv); return c; }
// y puede usar: pantalla(uv), tiempo, resolucion, raton y var_<nombre> (las variables globales del juego).
// Se usa en el editor, en la página .html y en el APK (el .exe tiene su propia versión en C++).
function ShaderFX() {
  const safeName = (n) => String(n).replace(/[^A-Za-z0-9_]/g, '_');
  const prelude = (varNames) => 'precision mediump float;\n' +
    'uniform sampler2D _tex;\nuniform float _fy;\nuniform vec2 resolucion;\nuniform float tiempo;\nuniform vec2 raton;\nvarying vec2 _uv;\n' +
    'vec4 pantalla(vec2 uv) { vec2 q = clamp(uv, 0.0, 1.0); q.y = mix(q.y, 1.0 - q.y, _fy); return texture2D(_tex, q); }\n' +
    (varNames || []).map(n => 'uniform float var_' + safeName(n) + ';\n').join('');
  const VS = 'attribute vec2 p; varying vec2 _uv; void main() { _uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';

  const PRESETS = [
    ['Normal (sin cambios)', 'vec4 efecto(vec2 uv) {\n  return pantalla(uv);\n}'],
    ['Blanco y negro', 'vec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));\n  return vec4(g, g, g, c.a);\n}'],
    ['Sepia', 'vec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));\n  return vec4(g * vec3(1.07, 0.74, 0.43), c.a);\n}'],
    ['Invertir colores', 'vec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  return vec4(1.0 - c.rgb, c.a);\n}'],
    ['Viñeta (bordes oscuros)', 'vec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  float d = distance(uv, vec2(0.5));\n  float fuerza = 0.9;   // cambia este número\n  c.rgb *= 1.0 - smoothstep(0.35, 0.85, d) * fuerza;\n  return c;\n}'],
    ['Pixelado', 'vec4 efecto(vec2 uv) {\n  float tam = 6.0;   // tamaño del píxel\n  vec2 p = floor(uv * resolucion / tam) * tam / resolucion;\n  return pantalla(p + tam * 0.5 / resolucion);\n}'],
    ['Ondas (bajo el agua)', 'vec4 efecto(vec2 uv) {\n  uv.x += sin(uv.y * 25.0 + tiempo * 3.0) * 0.004;\n  uv.y += cos(uv.x * 20.0 + tiempo * 2.0) * 0.004;\n  vec4 c = pantalla(uv);\n  c.rgb *= vec3(0.8, 0.95, 1.15);\n  return c;\n}'],
    ['TV vieja (CRT)', 'vec4 efecto(vec2 uv) {\n  vec2 q = uv - 0.5;\n  uv = 0.5 + q * (1.0 + dot(q, q) * 0.15);   // pantalla curva\n  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0, 0.0, 0.0, 1.0);\n  vec4 c = pantalla(uv);\n  c.rgb *= 0.85 + 0.15 * sin(uv.y * resolucion.y * 3.14159);   // líneas\n  c.rgb *= 1.0 - dot(q, q) * 0.8;\n  return c;\n}'],
    ['Desenfoque', 'vec4 efecto(vec2 uv) {\n  vec2 d = 1.5 / resolucion;\n  vec4 c = vec4(0.0);\n  for (int x = -2; x <= 2; x++)\n    for (int y = -2; y <= 2; y++)\n      c += pantalla(uv + vec2(float(x), float(y)) * d);\n  return c / 25.0;\n}'],
    ['Glitch', 'float azar(float n) { return fract(sin(n) * 43758.5453); }\nvec4 efecto(vec2 uv) {\n  float t = floor(tiempo * 12.0);\n  float fila = floor(uv.y * 30.0);\n  if (azar(fila + t) > 0.93) uv.x += (azar(t + fila * 2.0) - 0.5) * 0.08;\n  float r = pantalla(uv + vec2(0.004, 0.0)).r;\n  vec4 c = pantalla(uv);\n  float b = pantalla(uv - vec2(0.004, 0.0)).b;\n  return vec4(r, c.g, b, c.a);\n}'],
    ['Noche', 'vec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  float g = dot(c.rgb, vec3(0.3, 0.59, 0.11));\n  c.rgb = mix(c.rgb, vec3(g), 0.5) * vec3(0.45, 0.55, 0.9);\n  // luz alrededor del ratón / dedo\n  float l = 1.0 - smoothstep(0.0, 0.35, distance(uv, raton));\n  c.rgb += pantalla(uv).rgb * l * 0.8;\n  return c;\n}'],
    ['Daño (pantalla roja con una variable)', '// Usa la variable global "vida": mientras más baja, más roja la pantalla.\n// (si tu variable se llama distinto, cambia var_vida por var_TUNOMBRE)\nvec4 efecto(vec2 uv) {\n  vec4 c = pantalla(uv);\n  float rojo = clamp(1.0 - var_vida / 3.0, 0.0, 1.0);\n  float borde = smoothstep(0.3, 0.8, distance(uv, vec2(0.5)));\n  c.rgb = mix(c.rgb, vec3(0.8, 0.0, 0.0), rojo * borde);\n  return c;\n}'],
    ['Calor (aire que tiembla)', 'vec4 efecto(vec2 uv) {\n  uv.x += sin(uv.y * 60.0 + tiempo * 8.0) * 0.0025 * uv.y;\n  return pantalla(uv);\n}'],
    ['Contorno (dibujo)', 'vec4 efecto(vec2 uv) {\n  vec2 d = 1.0 / resolucion;\n  vec3 c = pantalla(uv).rgb;\n  vec3 dx = pantalla(uv + vec2(d.x, 0.0)).rgb - pantalla(uv - vec2(d.x, 0.0)).rgb;\n  vec3 dy = pantalla(uv + vec2(0.0, d.y)).rgb - pantalla(uv - vec2(0.0, d.y)).rgb;\n  float e = length(dx) + length(dy);\n  return vec4(mix(c, vec3(0.0), smoothstep(0.2, 0.5, e)), 1.0);\n}']
  ];

  // crea el lienzo WebGL que dibuja los efectos encima de otro lienzo
  function create(opts) {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', { premultipliedAlpha: false, alpha: false, antialias: false, preserveDrawingBuffer: !!(opts && opts.keep) });
    if (!gl) return null;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const srcTex = mk(); const fbs = []; let srcW = 0, srcH = 0;
    const pre = (vn) => prelude(vn), preLines = (vn) => prelude(vn).split('\n').length - 1;
    function compile(code, varNames) {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(s) || 'error'; gl.deleteShader(s); throw e; } return s; };
      try {
        const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, pre(varNames) + code + '\nvoid main() { gl_FragColor = efecto(_uv); }\n');
        const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw (gl.getProgramInfoLog(p) || 'error al unir');
        const u = { fy: gl.getUniformLocation(p, '_fy'), tex: gl.getUniformLocation(p, '_tex'), res: gl.getUniformLocation(p, 'resolucion'), t: gl.getUniformLocation(p, 'tiempo'), m: gl.getUniformLocation(p, 'raton'), vars: {} };
        (varNames || []).forEach(n => { u.vars[n] = gl.getUniformLocation(p, 'var_' + safeName(n)); });
        return { prog: p, u };
      } catch (e) {
        // los números de línea del error se pasan a las líneas del código del usuario
        const off = preLines(varNames);
        const msg = String(e).replace(/ERROR:\s*\d+:(\d+):?/g, (m, l) => 'Línea ' + Math.max(1, l - off) + ':').trim();
        return { err: msg };
      }
    }
    function fb(i, w, h) {
      let f = fbs[i]; if (!f) { f = fbs[i] = { fb: gl.createFramebuffer(), tex: mk(), w: 0, h: 0 }; }
      if (f.w !== w || f.h !== h) { gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0); f.w = w; f.h = h; }
      return f;
    }
    // dibuja: src = lienzo del juego, passes = [{prog,u}], U = { tiempo, raton:[x,y], vars:{nombre:valor} }
    function run(src, passes, U) {
      const w = src.width, h = src.height; if (!w || !h || !passes.length) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      // subir el lienzo tal cual (sin voltear ni des-premultiplicar): así el navegador lo copia dentro de la tarjeta gráfica, sin pasar por el procesador
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, srcTex);
      try { if (srcW === w && srcH === h) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); srcW = w; srcH = h; } } catch (e) { return; }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      let input = srcTex;
      passes.forEach((P, i) => {
        const last = i === passes.length - 1, out = last ? null : fb(i % 2, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null); gl.viewport(0, 0, w, h);
        gl.useProgram(P.prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, input);
        gl.uniform1i(P.u.tex, 0); gl.uniform1f(P.u.fy, input === srcTex ? 1 : 0); gl.uniform2f(P.u.res, w, h); gl.uniform1f(P.u.t, U.tiempo || 0); gl.uniform2f(P.u.m, (U.raton || [0.5, 0.5])[0], (U.raton || [0.5, 0.5])[1]);
        for (const n in P.u.vars) if (P.u.vars[n]) { const v = U.vars ? U.vars[n] : 0; gl.uniform1f(P.u.vars[n], typeof v === 'number' ? v : v === true ? 1 : (parseFloat(v) || 0)); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (out) input = out.tex;
      });
    }
    const free = () => { try { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { } cv.width = cv.height = 1; };
    return { canvas: cv, gl, compile, run, free };
  }

  // efectos de un juego: lienzo encima del lienzo del juego; se enciende solo si hay algún shader activo
  function attach(gameCanvas, shaders, varNames) {
    const fx = create(); if (!fx) return null;
    const on = {}, progs = {}; let lastK = '';
    (shaders || []).forEach(s => { on[s.name] = s.on !== false; const c = fx.compile(s.code || '', varNames); if (c.err) console.warn('Shader "' + s.name + '": ' + c.err); else progs[s.name] = c; });
    const ov = fx.canvas; ov.style.cssText = 'position:absolute;pointer-events:none;display:none;image-rendering:auto';
    const host = gameCanvas.parentElement; if (host) { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; gameCanvas.insertAdjacentElement('afterend', ov); }
    return {
      set(name, v) { if (name in on) on[name] = !!v; },
      isOn(name) { return !!on[name]; },
      active() { return (shaders || []).some(s => on[s.name] && progs[s.name]); },
      frame(U) {
        const list = (shaders || []).filter(s => on[s.name] && progs[s.name]).map(s => progs[s.name]);
        if (!list.length) { if (lastK) { ov.style.display = 'none'; lastK = ''; } return; }
        const k = gameCanvas.offsetLeft + ',' + gameCanvas.offsetTop + ',' + gameCanvas.clientWidth + ',' + gameCanvas.clientHeight;
        if (k !== lastK) { lastK = k; const q = k.split(','); ov.style.display = 'block'; ov.style.left = q[0] + 'px'; ov.style.top = q[1] + 'px'; ov.style.width = q[2] + 'px'; ov.style.height = q[3] + 'px'; }
        fx.run(gameCanvas, list, U);
      },
      destroy() { ov.remove(); fx.free(); }
    };
  }
  return { create, attach, PRESETS, safeName, prelude };
}
