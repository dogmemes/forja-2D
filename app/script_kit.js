// Forja 2D — herramientas de los scripts que comparten el motor 2D y los juegos exportados:
// listas, texto, guardar datos y tipos. (Se copia con toString() dentro de los juegos.)
// Las posiciones de las listas y del texto empiezan en 1 (como cuenta una persona).
function ScriptKit() {
  const isList = Array.isArray;
  const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  // texto de cualquier valor: listas como "a, b, c" y objetos como [nombre]
  const str = (v) => v == null ? '' : isList(v) ? v.map(str).join(', ') : (typeof v === 'object' ? '[' + (v.name || 'objeto') + ']' : (typeof v === 'number' ? String(Math.round(v * 1e9) / 1e9) : String(v)));
  const asList = (l) => isList(l) ? l : (l == null || l === '' || l === 0 ? [] : [l]);
  const idx = (l, i) => { i = Math.floor(num(i)); return i < 0 ? l.length + i : i - 1; };   // -1 = el último
  // eslint-disable-next-line eqeqeq
  const same = (a, b) => a === b || (typeof a !== 'object' && typeof b !== 'object' && a == b);
  const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number') || (!isNaN(parseFloat(a)) && !isNaN(parseFloat(b))) ? num(a) - num(b) : str(a).localeCompare(str(b));
  function listFn(fn, l0, a) {
    const l = asList(l0);
    switch (fn) {
      case 'len': return l.length;
      case 'has': return l.some(x => same(x, a));
      case 'index': { const i = l.findIndex(x => same(x, a)); return i + 1; }
      case 'rand': return l.length ? l[Math.floor(Math.random() * l.length)] : 0;
      case 'first': return l.length ? l[0] : 0;
      case 'last': return l.length ? l[l.length - 1] : 0;
      case 'join': return l.map(str).join(a == null || a === 0 ? ', ' : str(a));
      case 'sum': return l.reduce((s, x) => s + num(x), 0);
      case 'min': return l.length ? Math.min(...l.map(num)) : 0;
      case 'max': return l.length ? Math.max(...l.map(num)) : 0;
      case 'avg': return l.length ? l.reduce((s, x) => s + num(x), 0) / l.length : 0;
      case 'copy': return l.slice();
      case 'sorted': return l.slice().sort(cmp);
      case 'reversed': return l.slice().reverse();
      case 'count': return l.filter(x => same(x, a)).length;
      case 'alive': return l.filter(x => x && typeof x === 'object' && !x.dead && !x._dead);
    }
    return 0;
  }
  function get(l0, i) { const l = asList(l0), k = idx(l, i); return k >= 0 && k < l.length ? l[k] : 0; }
  function textFn(fn, a0, b, c) {
    const a = str(a0);
    switch (fn) {
      case 'upper': return a.toUpperCase();
      case 'lower': return a.toLowerCase();
      case 'trim': return a.trim();
      case 'letter': { const ch = Array.from(a), k = idx(ch, b); return k >= 0 && k < ch.length ? ch[k] : ''; }
      case 'sub': { const ch = Array.from(a), s = Math.max(1, Math.floor(num(b))), e = c == null || c === '' ? ch.length : Math.floor(num(c)); return ch.slice(s - 1, Math.max(s - 1, e)).join(''); }
      case 'has': return a.includes(str(b));
      case 'starts': return a.startsWith(str(b));
      case 'ends': return a.endsWith(str(b));
      case 'index': { const i = a.indexOf(str(b)); return i < 0 ? 0 : Array.from(a.slice(0, i)).length + 1; }
      case 'replace': return str(b) === '' ? a : a.split(str(b)).join(str(c));
      case 'split': return str(b) === '' ? Array.from(a) : a.split(str(b));
      case 'repeat': return a.repeat(Math.max(0, Math.min(10000, Math.floor(num(b)))));
      case 'decimals': return num(a0).toFixed(Math.max(0, Math.min(10, Math.floor(num(b)))));
      case 'pad': { const n = Math.max(0, Math.min(50, Math.floor(num(b)))), f = str(c) || '0'; let s = a; while (Array.from(s).length < n) s = f + s; return s; }
      case 'len': return Array.from(a).length;
      case 'isNum': return a.trim() !== '' && !isNaN(Number(a));
    }
    return a;
  }
  // cambiar una lista (las listas se comparten: si dos variables tienen la misma lista, cambia en las dos)
  function listOp(op, l, v, i) {
    if (!isList(l)) return;
    switch (op) {
      case 'add': l.push(v); break;
      case 'addFirst': l.unshift(v); break;
      case 'insert': { const k = Math.max(0, Math.min(l.length, idx(l, i))); l.splice(k, 0, v); break; }
      case 'set': { const k = idx(l, i); if (k >= 0 && k < 100000) { while (l.length < k) l.push(0); l[k] = v; } break; }
      case 'removeAt': { const k = idx(l, i); if (k >= 0 && k < l.length) l.splice(k, 1); break; }
      case 'remove': { const k = l.findIndex(x => same(x, v)); if (k >= 0) l.splice(k, 1); break; }
      case 'removeAll': for (let k = l.length - 1; k >= 0; k--) if (same(l[k], v)) l.splice(k, 1); break;
      case 'clear': l.length = 0; break;
      case 'shuffle': for (let k = l.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); const t = l[k]; l[k] = l[j]; l[j] = t; } break;
      case 'sort': l.sort(cmp); break;
      case 'reverse': l.reverse(); break;
    }
  }
  function typeOf(v) { if (v == null) return 'nada'; if (isList(v)) return 'lista'; if (typeof v === 'object') return 'objeto'; if (typeof v === 'boolean') return 'verdadero/falso'; if (typeof v === 'number') return 'número'; return 'texto'; }
  // datos guardados en el equipo (siguen ahí al cerrar el juego). Solo números, texto, V/F y listas de eso.
  function store(gameKey) {
    const K = 'forja_save_' + (gameKey || 'juego');
    let data = null;
    const load = () => { if (data) return data; try { data = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { data = {}; } return data; };
    const clean = (v) => isList(v) ? v.map(clean) : (v && typeof v === 'object' ? (v.name || 'objeto') : v);
    const save = () => { try { localStorage.setItem(K, JSON.stringify(data)); } catch (e) { } };
    return {
      set(name, v) { load()[str(name)] = clean(v); save(); },
      get(name, def) { const d = load(); return str(name) in d ? d[str(name)] : (def == null ? 0 : def); },
      has(name) { return str(name) in load(); },
      del(name) { const d = load(); if (str(name) === '*') { data = {}; } else delete d[str(name)]; save(); }
    };
  }
  // valor inicial de una variable global según su tipo
  function initVar(v) { if (v.type === 'lista') return String(v.value == null ? '' : v.value).split(',').map(s => s.trim()).filter(s => s !== '').map(s => isNaN(Number(s)) ? s : Number(s)); if (v.type === 'texto') return v.value == null ? '' : String(v.value); return num(v.value); }
  // sumar: si los dos parecen números (aunque sean texto como "5") se suman; si no, se juntan como texto
  const numLike = (v) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)));
  function plus(a, b) { if (typeof a !== 'string' && typeof b !== 'string') return num(a) + num(b); return numLike(a) && numLike(b) ? num(a) + num(b) : str(a) + str(b); }
  // igual: los números se comparan con un margen chiquito (0.1 + 0.2 = 0.3)
  // eslint-disable-next-line eqeqeq
  function eq(a, b) { if (numLike(a) && numLike(b)) return Math.abs(num(a) - num(b)) < 1e-9; return a == b; }
  return { listFn, get, textFn, listOp, typeOf, store, str, num, isList, initVar, plus, eq };
}
