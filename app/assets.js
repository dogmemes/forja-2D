// Forja 2D - biblioteca de recursos por defecto (pixel art original, 16x16)
function ForjaDefaultAssets() {
  'use strict';
  const N = 16;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const blank = () => new Array(N * N).fill('');
  const set = (p, x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) p[y * N + x] = c; };
  const get = (p, x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? p[y * N + x] : '';
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const id = (s) => 'def_' + s;

  function fromMap(rows, pal) {
    const p = blank();
    rows.forEach((r, y) => { for (let x = 0; x < N; x++) { const ch = r[x] || '.'; if (ch !== '.' && pal[ch]) set(p, x, y, pal[ch]); } });
    return p;
  }
  function outline(p, col) {
    const o = p.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (p[y * N + x]) continue;
      if (get(p, x + 1, y) || get(p, x - 1, y) || get(p, x, y + 1) || get(p, x, y - 1)) o[y * N + x] = col;
    }
    return o;
  }
  function disc(p, cx, cy, r, col) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(p, x, y, col); }
  function rect(p, x0, y0, w, h, col) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(p, x, y, col); }

  // ---------- tiles ----------
  function dirt(p, from, cols) {
    for (let y = from; y < N; y++) for (let x = 0; x < N; x++) set(p, x, y, rnd() < 0.82 ? cols[0] : pick(cols.slice(1)));
    for (let i = 0; i < 3; i++) { const x = Math.floor(rnd() * 13) + 1, y = from + 2 + Math.floor(rnd() * (N - from - 4)); set(p, x, y, cols[2]); set(p, x + 1, y, cols[2]); set(p, x, y + 1, cols[3] || cols[2]); }
  }
  function grassTop(cols, earth) {
    const p = blank(); dirt(p, 3, earth);
    for (let x = 0; x < N; x++) {
      const d = 3 + Math.floor(rnd() * 3);
      for (let y = 0; y < d; y++) set(p, x, y, y === 0 ? cols[2] : (rnd() < 0.7 ? cols[0] : cols[1]));
      set(p, x, d, cols[3]);
    }
    return p;
  }
  function bricks(cols, h) {
    const p = blank(); h = h || 4;
    for (let y = 0; y < N; y++) {
      const row = Math.floor(y / h), off = row % 2 ? 4 : 0;
      for (let x = 0; x < N; x++) {
        const mortar = y % h === h - 1 || (x + off) % 8 === 7;
        set(p, x, y, mortar ? cols[2] : (rnd() < 0.85 ? cols[0] : cols[1]));
      }
    }
    for (let y = 0; y < N; y += h) for (let x = 0; x < N; x++) if ((x + (Math.floor(y / h) % 2 ? 4 : 0)) % 8 !== 7) set(p, x, y, cols[3] || cols[0]);
    return p;
  }
  function stone(cols) {
    const p = blank();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const edge = y === 7 || y === 15 || (y < 8 ? x === 9 : x === 3);
      set(p, x, y, edge ? cols[2] : (rnd() < 0.8 ? cols[0] : cols[1]));
    }
    for (let x = 0; x < N; x++) { if (x !== 9 && x !== 10) set(p, x, 0, cols[3]); if (x !== 3 && x !== 4) set(p, x, 8, cols[3]); }
    return p;
  }
  function planks(cols) {
    const p = blank();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const seam = y % 4 === 3, nail = (y % 4 === 1) && (x === 1 || x === 14);
      set(p, x, y, seam ? cols[2] : nail ? cols[3] : (rnd() < 0.8 ? cols[0] : cols[1]));
    }
    return p;
  }
  function sand() { const p = blank(); dirt(p, 0, ['#e8c27a', '#d9ae62', '#f3d79a', '#c99a50']); return p; }
  function platform() {
    const p = blank();
    for (let x = 0; x < N; x++) { set(p, x, 0, '#5a3a1e'); set(p, x, 1, '#d79b58'); set(p, x, 2, '#b8783c'); set(p, x, 3, '#b8783c'); set(p, x, 4, '#5a3a1e'); }
    [2, 13].forEach(x => { set(p, x, 2, '#5a3a1e'); });
    for (let y = 5; y < 11; y++) { set(p, 3, y, '#8a5a2e'); set(p, 12, y, '#8a5a2e'); }
    return p;
  }
  function ice() {
    const p = blank();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) set(p, x, y, (x + y) % 9 === 0 ? '#ffffff' : (rnd() < 0.85 ? '#9fe0f5' : '#7ccbe8'));
    for (let x = 0; x < N; x++) set(p, x, 0, '#e9fbff');
    return p;
  }

  // ---------- sprites dibujados ----------
  const hero = (shirt, hair) => outline(fromMap([
    '................',
    '.....bbbbbb.....',
    '....bbbbbbbb....',
    '....bbssssbb....',
    '....bsksskss....',
    '....bsssssss....',
    '.....ssrrss.....',
    '......ssss......',
    '....RRRRRRRR....',
    '...sRRRRRRRRs...',
    '...sRRRRRRRRs...',
    '....YYYYYYYY....',
    '....BBBBBBBB....',
    '....BBB..BBB....',
    '....BBB..BBB....',
    '...kkkk..kkkk...'
  ], { b: hair, s: '#f2c48d', k: '#2b2b38', r: '#c0504d', R: shirt, Y: '#e0b030', B: '#3a4f9a' }), '#1b1b24');
  const slime = outline(fromMap([
    '................',
    '................',
    '................',
    '................',
    '................',
    '.......gg.......',
    '.....gggggl.....',
    '....ggggggll....',
    '...gggggggggg...',
    '...ggkgggkggg...',
    '..gggkgggkgggg..',
    '..gggggggggggg..',
    '..ggggmmmmgggg..',
    '..gggggggggggg..',
    '..dddddddddddd..',
    '................'
  ], { g: '#5ccf4a', l: '#b6f5a0', k: '#173d12', m: '#2f7a25', d: '#3a9a30' }), '#123b10');
  const bat = outline(fromMap([
    '................',
    '................',
    '................',
    '................',
    '.p............p.',
    '.pp...pppp...pp.',
    '.ppp.pppppp.ppp.',
    '.pppppwppwppppp.',
    '..ppppppppppppp.',
    '...pppprrppppp..',
    '....p.pppp.p....',
    '.......pp.......',
    '................',
    '................',
    '................',
    '................'
  ], { p: '#7a4fbf', w: '#ffe14d', r: '#ff8aa8' }), '#24113f');
  const flower = outline(fromMap([
    '................', '................', '................', '................',
    '......pp........', '.....pyyp.......', '......pp........', '.......g........',
    '..ww...g...ww...', '.wyyw..g..wyyw..', '..ww..gg...ww...', '...g..g...g.....',
    '...gg.g..gg.....', '....ggg.gg......', '.....gggg.......', '......gg........'
  ], { p: '#ff6fa8', y: '#ffe14d', w: '#ffffff', g: '#3f9a3a' }), '#1d4a1b');
  const sign = outline(fromMap([
    '................', '................', '..wwwwwwwwwwww..', '..wddddddddddw..', '..wdkkkd.kkkdw..', '..wddddddddddw..',
    '..wdkkdkkkd.dw..', '..wddddddddddw..', '..wwwwwwwwwwww..', '.......ww.......', '.......ww.......', '.......ww.......',
    '.......ww.......', '......wwww......', '................', '................'
  ], { w: '#7a4a22', d: '#c99055', k: '#5a3418' }), '#2e1a0b');
  const key = outline(fromMap([
    '................', '................', '................', '...yyyy.........', '..yy..yy........', '..y....y........',
    '..yy..yyyyyyyyy.', '...yyyy.....y.y.', '............y.y.', '................', '................', '................',
    '................', '................', '................', '................'
  ], { y: '#ffd43b' }), '#7a5a00');
  const arrow = fromMap([
    '................', '................', '................', '................', '................', '................',
    '.ff.........kk..', 'ffwwwwwwwwwwkkk.', '.ff.........kk..', '................', '................', '................',
    '................', '................', '................', '................'
  ], { f: '#e8e8e8', w: '#9a6a3a', k: '#5a5a6a' });
  const shuriken = outline(fromMap([
    '................', '................', '.......s........', '......sss.......', '......sss.......', '.......ss.....s.',
    '..sss..sss..sss.', '.sssss.k.sssss..', '..sss..sss..sss.', '.s.....ss.......', '.......sss......', '.......sss......',
    '........s.......', '................', '................', '................'
  ], { s: '#b8c0cc', k: '#2a2a33' }), '#2a2a33');

  // ---------- sprites procedurales ----------
  function coin() { const p = blank(); disc(p, 8, 8, 6, '#c98a10'); disc(p, 8, 8, 5, '#ffd43b'); rect(p, 7, 5, 2, 6, '#e0a820'); set(p, 6, 5, '#fff6c0'); set(p, 5, 6, '#fff6c0'); return p; }
  function gem() {
    const p = blank();
    for (let y = 3; y < 14; y++) { const w = y < 7 ? (y - 3) * 2 + 2 : (13 - y) * 1.2; for (let x = Math.round(8 - w / 2); x < Math.round(8 + w / 2); x++) set(p, x, y, y < 7 ? '#7fe3ff' : '#2aa8e0'); }
    set(p, 6, 5, '#ffffff'); set(p, 7, 4, '#ffffff');
    return outline(p, '#0b4a6a');
  }
  function heart() {
    const p = blank();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x + 0.5 - 8) / 6, Y = -(y + 0.5 - 8) / 6 + 0.25;
      if ((X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y < 0) set(p, x, y, '#ff4d6d');
    }
    set(p, 5, 5, '#ffc2cf'); set(p, 5, 6, '#ffc2cf');
    return outline(p, '#6a0f22');
  }
  function fireball() { const p = blank(); disc(p, 8, 8, 6, '#ff5a1f'); disc(p, 8, 8, 4.4, '#ff9f1c'); disc(p, 7.5, 7.5, 2.4, '#fff0a0'); return p; }
  function bush() {
    const p = blank();
    [[5, 11, 4], [10, 10, 4.5], [8, 8, 4], [13, 12, 3], [3, 12, 3]].forEach(([x, y, r]) => disc(p, x, y, r, '#3f9a3a'));
    [[7, 7, 1.6], [11, 8, 1.4], [4, 10, 1.2]].forEach(([x, y, r]) => disc(p, x, y, r, '#6fcf5a'));
    rect(p, 0, 15, 16, 1, '');
    return outline(p, '#17451a');
  }
  function cloud() {
    const p = blank();
    [[5, 10, 3.5], [9, 8, 4.5], [12, 10, 3.2], [8, 11, 3.5]].forEach(([x, y, r]) => disc(p, x, y, r, '#ffffff'));
    for (let x = 0; x < N; x++) for (let y = 11; y < N; y++) if (get(p, x, y)) set(p, x, y, '#dce8f5');
    return outline(p, '#9fb6cf');
  }
  function crate() {
    const p = blank();
    rect(p, 1, 1, 14, 14, '#c58a48'); rect(p, 1, 1, 14, 2, '#8a5a2e'); rect(p, 1, 13, 14, 2, '#8a5a2e'); rect(p, 1, 1, 2, 14, '#8a5a2e'); rect(p, 13, 1, 2, 14, '#8a5a2e');
    for (let i = 3; i < 13; i++) { set(p, i, i, '#8a5a2e'); set(p, i, 15 - i, '#8a5a2e'); }
    return outline(p, '#3a2210');
  }
  function barrel() {
    const p = blank();
    for (let y = 1; y < 15; y++) { const w = 10 + Math.round(Math.sin((y - 1) / 13 * Math.PI) * 3); const x0 = Math.floor(8 - w / 2); for (let x = x0; x < x0 + w; x++) set(p, x, y, x < x0 + 2 ? '#7a4a22' : '#a86a35'); }
    [3, 12].forEach(y => { for (let x = 0; x < N; x++) if (get(p, x, y)) set(p, x, y, '#5a5a6a'); });
    return outline(p, '#2e1a0b');
  }
  function chest() {
    const p = blank();
    rect(p, 1, 5, 14, 10, '#a86a35'); rect(p, 1, 5, 14, 4, '#7a4a22'); rect(p, 1, 9, 14, 1, '#e0b030');
    rect(p, 1, 5, 1, 10, '#e0b030'); rect(p, 14, 5, 1, 10, '#e0b030'); rect(p, 7, 8, 2, 3, '#ffe14d');
    return outline(p, '#2e1a0b');
  }
  function flag() {
    const p = blank();
    rect(p, 3, 1, 1, 15, '#d0d0d8'); set(p, 3, 0, '#ffd43b');
    for (let y = 1; y < 8; y++) for (let x = 4; x < 4 + (y < 5 ? y * 2 + 2 : (8 - y) * 3); x++) set(p, x, y, x % 4 < 2 ? '#ff4d4d' : '#ff7070');
    return outline(p, '#2a2a33');
  }
  function spring() {
    const p = blank();
    rect(p, 2, 6, 12, 2, '#ff4d4d'); rect(p, 2, 14, 12, 2, '#6a6a7a');
    for (let y = 8; y < 14; y++) { const x = y % 2 ? 4 : 10; rect(p, Math.min(x, 6), y, 6, 1, '#b8c0cc'); }
    return outline(p, '#2a2a33');
  }

  const L = { tile: 0, deco: -1, prop: 1, item: 2, actor: 3, weapon: 4 };
  const A = (o) => Object.assign({
    id: '', cat: 'tile', name: '', team: 'neutral', frames: [], pxSize: N, fps: 6, w: 32, h: 32,
    solid: false, hitbox: 'completo', physics: 'ninguna', gravityScale: 1, cameraFollow: false, hud: false,
    template: false, flip: true, color: '#8e9aaf', shape: 'rect', text: '', fontSize: 22, textColor: '#ffffff', scripts: [], layer: 0
  }, o, { layer: o.layer != null ? o.layer : L[o.cat] });
  const ev = (e, args, actions) => ({ id: Math.random().toString(36).slice(2, 9), ev: e, args: args || [], actions: actions || [] });
  const ac = (a, args) => ({ a, args: args || [] });

  const earth = ['#c98a4b', '#b8783c', '#8a5a2e', '#e0a868'];
  const list = [
    // Tile
    A({ id: id('pasto'), cat: 'tile', name: 'Pasto', solid: true, frames: [grassTop(['#5ccf4a', '#4ab83a', '#9cf07a', '#2f7a25'], earth)] }),
    A({ id: id('tierra'), cat: 'tile', name: 'Tierra', solid: true, frames: [(() => { const p = blank(); dirt(p, 0, earth); return p; })()] }),
    A({ id: id('arena'), cat: 'tile', name: 'Arena', solid: true, frames: [sand()] }),
    A({ id: id('pasto_azul'), cat: 'tile', name: 'Pasto templo', solid: true, frames: [grassTop(['#5ccf4a', '#4ab83a', '#9cf07a', '#2f7a25'], ['#58c4a8', '#4bb096', '#2f8a72', '#7ad8c0'])] }),
    A({ id: id('ladrillo'), cat: 'tile', name: 'Ladrillo', solid: true, frames: [bricks(['#9a6a4a', '#8a5a3e', '#4a3226', '#b88a68'])] }),
    A({ id: id('ladrillo_verde'), cat: 'tile', name: 'Ladrillo templo', solid: true, frames: [bricks(['#5cc4a0', '#4bb08e', '#2a7a62', '#86dcbc'])] }),
    A({ id: id('piedra'), cat: 'tile', name: 'Piedra', solid: true, frames: [stone(['#a8a8b8', '#9898a8', '#5a5a6a', '#d0d0dc'])] }),
    A({ id: id('madera'), cat: 'tile', name: 'Tablones', solid: true, frames: [planks(['#c58a48', '#b07a3c', '#6a4220', '#3a2210'])] }),
    A({ id: id('plataforma'), cat: 'tile', name: 'Plataforma', solid: true, hitbox: 'plataforma', frames: [platform()] }),
    A({ id: id('hielo'), cat: 'tile', name: 'Hielo', solid: true, frames: [ice()] }),
    // Deco
    A({ id: id('arbusto'), cat: 'deco', name: 'Arbusto', frames: [bush()] }),
    A({ id: id('flor'), cat: 'deco', name: 'Flores', frames: [flower] }),
    A({ id: id('nube'), cat: 'deco', name: 'Nube', w: 64, h: 64, frames: [cloud()] }),
    A({ id: id('cartel'), cat: 'deco', name: 'Cartel', frames: [sign] }),
    // Actor
    A({ id: id('heroe'), cat: 'actor', name: 'Héroe', team: 'jugador', physics: 'dinamico', cameraFollow: true, w: 28, h: 32,
      frames: [hero('#d94a4a', '#5a3418')],
      scripts: [
        ev('tecla_mantener', ['ArrowLeft'], [ac('mover', [-240, 0])]),
        ev('tecla_mantener', ['ArrowRight'], [ac('mover', [240, 0])]),
        ev('tecla_pulsar', ['Space'], [ac('saltar', [620]), ac('sonido', ['salto'])]),
        ev('tecla_pulsar', ['KeyX'], [ac('crear', ['Bola de fuego', 520, 0]), ac('sonido', ['disparo'])]),
        ev('choque', ['enemigo'], [ac('var_sumar', ['vidas', -1]), ac('sonido', ['golpe']), ac('velocidad', [0, -380]), ac('si_var', ['vidas', '<=', 0]), ac('perder', ['¡Sin vidas!'])]),
        ev('salir_mundo', [], [ac('reiniciar')])
      ] }),
    A({ id: id('slime'), cat: 'actor', name: 'Slime', team: 'enemigo', physics: 'dinamico', w: 32, h: 32, frames: [slime],
      scripts: [ev('inicio', [], [ac('velocidad', [-70, 0])]), ev('cada_seg', [2.5], [ac('dar_vuelta')])] }),
    A({ id: id('murcielago'), cat: 'actor', name: 'Murciélago', team: 'enemigo', w: 32, h: 32, frames: [bat],
      scripts: [ev('inicio', [], [ac('velocidad', [0, 60])]), ev('cada_seg', [1.2], [ac('dar_vuelta')])] }),
    A({ id: id('aldeano'), cat: 'actor', name: 'Aldeano', team: 'npc', physics: 'dinamico', w: 28, h: 32, frames: [hero('#4a9a5a', '#d8d0c0')],
      scripts: [ev('choque', ['jugador'], [ac('decir', ['¡Cuidado con los slimes!', 2.5])])] }),
    // Prop
    A({ id: id('caja'), cat: 'prop', name: 'Caja', physics: 'estatico', solid: true, frames: [crate()] }),
    A({ id: id('barril'), cat: 'prop', name: 'Barril', physics: 'estatico', solid: true, frames: [barrel()] }),
    A({ id: id('cofre'), cat: 'prop', name: 'Cofre', frames: [chest()],
      scripts: [ev('choque', ['jugador'], [ac('var_sumar', ['puntos', 10]), ac('sonido', ['poder']), ac('decir', ['+10', 1]), ac('destruir')])] }),
    A({ id: id('resorte'), cat: 'prop', name: 'Resorte', frames: [spring()],
      scripts: [ev('choque', ['jugador'], [ac('empujar_otro', [0, -900]), ac('sonido', ['salto'])])] }),
    A({ id: id('bandera'), cat: 'prop', name: 'Bandera meta', w: 32, h: 64, frames: [flag()],
      scripts: [ev('choque', ['jugador'], [ac('ganar', ['¡Ganaste! Puntos: {puntos}'])])] }),
    // Item
    A({ id: id('moneda'), cat: 'item', name: 'Moneda', w: 24, h: 24, frames: [coin()],
      scripts: [ev('choque', ['jugador'], [ac('var_sumar', ['puntos', 1]), ac('sonido', ['moneda']), ac('destruir')])] }),
    A({ id: id('gema'), cat: 'item', name: 'Gema', w: 28, h: 28, frames: [gem()],
      scripts: [ev('choque', ['jugador'], [ac('var_sumar', ['puntos', 5]), ac('sonido', ['poder']), ac('destruir')])] }),
    A({ id: id('corazon'), cat: 'item', name: 'Corazón', w: 28, h: 28, frames: [heart()],
      scripts: [ev('choque', ['jugador'], [ac('var_sumar', ['vidas', 1]), ac('sonido', ['moneda']), ac('destruir')])] }),
    A({ id: id('llave'), cat: 'item', name: 'Llave', w: 28, h: 28, frames: [key],
      scripts: [ev('choque', ['jugador'], [ac('var_sumar', ['llaves', 1]), ac('sonido', ['poder']), ac('destruir')])] }),
    // Weapon
    A({ id: id('bola_fuego'), cat: 'weapon', name: 'Bola de fuego', template: true, w: 20, h: 20, frames: [fireball()],
      scripts: [ev('choque', ['enemigo'], [ac('destruir_otro'), ac('sonido', ['explosion']), ac('var_sumar', ['puntos', 2]), ac('destruir')]), ev('choque', ['suelo'], [ac('destruir')]), ev('cada_seg', [2], [ac('destruir')])] }),
    A({ id: id('flecha'), cat: 'weapon', name: 'Flecha', template: true, w: 32, h: 16, frames: [arrow],
      scripts: [ev('choque', ['enemigo'], [ac('destruir_otro'), ac('sonido', ['golpe']), ac('destruir')]), ev('choque', ['suelo'], [ac('destruir')])] }),
    A({ id: id('shuriken'), cat: 'weapon', name: 'Shuriken', template: true, w: 22, h: 22, frames: [shuriken],
      scripts: [ev('cada_frame', [], [ac('girar', [720])]), ev('choque', ['enemigo'], [ac('destruir_otro'), ac('sonido', ['golpe']), ac('destruir')]), ev('choque', ['suelo'], [ac('destruir')])] })
  ];
  // paquete limpio: pocos recursos de fábrica (el resto se dibuja o importa en cada juego)
  const KEEP = new Set(['def_pasto', 'def_tierra', 'def_ladrillo', 'def_nube', 'def_arbusto', 'def_heroe', 'def_slime', 'def_murcielago', 'def_aldeano',
    'def_bandera', 'def_moneda', 'def_corazon', 'def_bola_fuego']);
  for (let i = list.length - 1; i >= 0; i--) if (!KEEP.has(list[i].id)) list.splice(i, 1);
  // dibujos propios de la carpeta arte/ (tools/empaquetar_arte.py): reemplazan los de fábrica y agregan recursos nuevos
  if (typeof FORJA_ARTE !== 'undefined') list.forEach(a => { const im = FORJA_ARTE[a.id]; if (im && im.length) { a.frames = []; a.image = im[0]; a.images = im.length > 1 ? im.slice() : null; } });
  if (typeof FORJA_ARTE_NUEVOS !== 'undefined') FORJA_ARTE_NUEVOS.forEach(n => list.push(A({ id: n.id, cat: n.cat, name: n.name, w: n.w, h: n.h, solid: n.solid, image: n.images[0], images: n.images.length > 1 ? n.images.slice() : null })));
  return list;
}
