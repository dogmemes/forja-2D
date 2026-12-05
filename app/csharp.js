// Forja 2D — C# estilo Unity.
// Lee código C#, lo convierte a JavaScript y trae una biblioteca parecida a la de Unity (MonoBehaviour, Vector2, Mathf, List, Dictionary,
// corrutinas…) conectada al motor de Forja. Todo en una función para poder meterla dentro de los juegos exportados (.html / APK).
function ForjaCSLib() {
  'use strict';
  // ======================================================================
  //  1) LECTOR DE TOKENS
  // ======================================================================
  const KEYWORDS = new Set(('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var yield get set partial where async await nameof when record').split(' '));
  const PREDEF = new Set('bool byte char decimal double float int long object sbyte short string uint ulong ushort void var dynamic'.split(' '));
  const OPS = ['>>=', '<<=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '??', '?.', '::',
    '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '{', '}', '[', ']'];
  class CSError extends Error { constructor(msg, line, col, file) { super(msg); this.line = line; this.col = col; this.file = file; } }

  function lex(src, file) {
    const T = []; let i = 0, line = 1, col = 1; const n = src.length;
    const err = (m) => { throw new CSError(m, line, col, file); };
    const adv = (k) => { for (let j = 0; j < k; j++) { if (src[i] === '\n') { line++; col = 1; } else col++; i++; } };
    const readEsc = () => { // devuelve el carácter de un escape \x
      adv(1); const c = src[i]; adv(1);
      switch (c) { case 'n': return '\n'; case 't': return '\t'; case 'r': return '\r'; case '0': return '\0'; case '\\': return '\\'; case '"': return '"'; case "'": return "'"; case 'a': return '\x07'; case 'b': return '\b'; case 'f': return '\f'; case 'v': return '\v';
        case 'u': { const h = src.substr(i, 4); adv(4); return String.fromCharCode(parseInt(h, 16)); }
        case 'x': { let h = ''; while (h.length < 4 && /[0-9a-fA-F]/.test(src[i])) { h += src[i]; adv(1); } return String.fromCharCode(parseInt(h || '0', 16)); }
        default: return c; }
    };
    while (i < n) {
      const c = src[i];
      if (c === '\n' || c === ' ' || c === '\t' || c === '\r' || c === '﻿') { adv(1); continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(1); continue; }
      if (c === '/' && src[i + 1] === '*') { adv(2); while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(1); if (i >= n) err('Falta cerrar el comentario /* … */'); adv(2); continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') adv(1); continue; }   // #region, #if… se ignoran
      const L = line, C = col;
      // textos: "…", @"…", $"…", $@"…", @$"…"
      if (c === '"' || ((c === '@' || c === '$') && (src[i + 1] === '"' || ((src[i + 1] === '@' || src[i + 1] === '$') && src[i + 2] === '"')))) {
        let verb = false, interp = false;
        while (src[i] !== '"') { if (src[i] === '@') verb = true; if (src[i] === '$') interp = true; adv(1); }
        adv(1);
        const parts = []; let cur = '';
        for (;;) {
          if (i >= n || (!verb && src[i] === '\n')) err('Falta cerrar el texto con "');
          const ch = src[i];
          if (ch === '"') { if (verb && src[i + 1] === '"') { cur += '"'; adv(2); continue; } adv(1); break; }
          if (!verb && ch === '\\') { cur += readEsc(); continue; }
          if (interp && ch === '{') {
            if (src[i + 1] === '{') { cur += '{'; adv(2); continue; }
            parts.push(cur); cur = ''; adv(1);
            const hl = line, hc = col; let depth = 0, code = '', fmt = null, inStr = false;
            for (;;) {
              if (i >= n) err('Falta cerrar { en el texto con $');
              const h = src[i];
              if (inStr) { code += h; if (h === '\\') { adv(1); code += src[i]; } else if (h === '"') inStr = false; adv(1); continue; }
              if (h === '"') { inStr = true; code += h; adv(1); continue; }
              if (h === '(' || h === '[' || h === '{') depth++;
              if (h === ')' || h === ']') depth--;
              if (h === '}') { if (depth === 0) { adv(1); break; } depth--; }
              if (h === ':' && depth === 0 && !/\?[^:]*$/.test(code)) { adv(1); fmt = ''; while (i < n && src[i] !== '}') { fmt += src[i]; adv(1); } adv(1); break; }
              code += h; adv(1);
            }
            parts.push({ code, fmt, line: hl, col: hc });
            continue;
          }
          if (interp && ch === '}' && src[i + 1] === '}') { cur += '}'; adv(2); continue; }
          cur += ch; adv(1);
        }
        parts.push(cur);
        if (interp) T.push({ k: 'interp', v: parts, line: L, col: C }); else T.push({ k: 'str', v: parts.join(''), line: L, col: C });
        continue;
      }
      if (c === "'") { adv(1); let v; if (src[i] === '\\') v = readEsc(); else { v = src[i]; adv(1); } if (src[i] !== "'") err("Falta cerrar el carácter con '"); adv(1); T.push({ k: 'char', v, line: L, col: C }); continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let s = '', isF = false;
        if (c === '0' && /[xX]/.test(src[i + 1])) { adv(2); while (/[0-9a-fA-F_]/.test(src[i] || '')) { s += src[i]; adv(1); } while (/[uUlL]/.test(src[i] || '')) adv(1); T.push({ k: 'num', v: parseInt(s.replace(/_/g, ''), 16), int: true, line: L, col: C }); continue; }
        if (c === '0' && /[bB]/.test(src[i + 1])) { adv(2); while (/[01_]/.test(src[i] || '')) { s += src[i]; adv(1); } T.push({ k: 'num', v: parseInt(s.replace(/_/g, ''), 2), int: true, line: L, col: C }); continue; }
        while (/[0-9_]/.test(src[i] || '')) { s += src[i]; adv(1); }
        if (src[i] === '.' && /[0-9]/.test(src[i + 1] || '')) { isF = true; s += '.'; adv(1); while (/[0-9_]/.test(src[i] || '')) { s += src[i]; adv(1); } }
        if (/[eE]/.test(src[i] || '') && /[-+0-9]/.test(src[i + 1] || '')) { isF = true; s += 'e'; adv(1); if (/[-+]/.test(src[i])) { s += src[i]; adv(1); } while (/[0-9]/.test(src[i] || '')) { s += src[i]; adv(1); } }
        let suf = '';
        if (/[fFdDmM]/.test(src[i] || '')) { suf = src[i].toLowerCase(); isF = true; adv(1); }
        else while (/[uUlL]/.test(src[i] || '')) { suf = 'l'; adv(1); }
        T.push({ k: 'num', v: parseFloat(s.replace(/_/g, '')), int: !isF, ftype: suf === 'f' ? 'float' : suf === 'd' || suf === 'm' ? 'double' : (isF ? 'double' : 'int'), line: L, col: C });
        continue;
      }
      if (/[A-Za-z_@À-￿]/.test(c)) {
        let s = ''; if (c === '@') adv(1);
        while (i < n && /[A-Za-z0-9_À-￿]/.test(src[i])) { s += src[i]; adv(1); }
        if (!s) err('Símbolo raro: @');
        T.push({ k: c !== '@' && KEYWORDS.has(s) ? 'kw' : 'id', v: s, line: L, col: C });
        continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) err('Símbolo que C# no entiende: ' + c);
      T.push({ k: 'op', v: op, line: L, col: C, end: i + op.length }); adv(op.length); T[T.length - 1].pos = i - op.length;
    }
    T.push({ k: 'eof', v: '', line, col });
    return T;
  }

  // ======================================================================
  //  2) LECTOR DE C# (arma el árbol)
  // ======================================================================
  const MODS = new Set(['public', 'private', 'protected', 'internal', 'static', 'abstract', 'sealed', 'virtual', 'override', 'readonly', 'const', 'partial', 'async', 'new', 'extern', 'unsafe', 'volatile', 'event', 'fixed']);
  function parse(src, file) {
    const T = lex(src, file); let p = 0;
    const peek = (o) => T[p + (o || 0)];
    const err = (m, t) => { t = t || peek(); throw new CSError(m, t.line, t.col, file); };
    const is = (v, o) => { const t = peek(o); return t && (t.k === 'op' || t.k === 'kw') && t.v === v; };
    const isId = (o) => peek(o).k === 'id' || (peek(o).k === 'kw' && /^(get|set|var|where|when|nameof|record|partial|async|await|dynamic|yield)$/.test(peek(o).v) && !(peek(o).v === 'yield' && (is('return', (o || 0) + 1) || is('break', (o || 0) + 1))));
    const next = () => T[p++];
    const eat = (v) => { if (is(v)) return next(); if (v === ';' && p > 0) err('Falta un ; al final de la línea', T[p - 1]); err('Se esperaba ' + v + (peek().v ? ' y llegó ' + peek().v : '')); };
    const opt = (v) => { if (is(v)) { p++; return true; } return false; };
    const ident = () => { if (isId()) return next().v; err('Se esperaba un nombre' + (peek().v ? ' y llegó ' + peek().v : '')); };
    const node = (o, t) => { o.line = (t || peek()).line; return o; };
    const attempt = (f) => { const s = p; try { return f(); } catch (e) { if (!(e instanceof CSError)) throw e; p = s; return null; } };

    // ---- tipos ----
    function type() {
      const t0 = peek(); let t;
      if (is('(')) { // tupla (int, string)
        next(); const items = []; do { const it = type(); let nm = null; if (isId()) nm = next().v; items.push({ t: it, name: nm }); } while (opt(',')); eat(')'); t = { name: 'Tuple', args: items.map(x => x.t), tuple: items };
      } else {
        if (t0.k === 'kw' && PREDEF.has(t0.v)) { next(); t = { name: t0.v, args: [] }; }
        else if (isId()) { let nm = next().v; while (is('.') && (peek(1).k === 'id')) { next(); nm += '.' + next().v; } if (is('::')) { next(); nm = ident(); } t = { name: nm.split('.').pop(), full: nm, args: [] }; if (is('<')) { const ga = attempt(typeArgs); if (ga) t.args = ga; else return err('Tipo raro'); } while (is('.') && peek(1).k === 'id') { next(); t = { name: next().v, args: [], outer: t }; if (is('<')) { const ga = attempt(typeArgs); if (ga) t.args = ga; } } }
        else err('Se esperaba un tipo');
      }
      for (;;) {
        if (is('?') && !(peek(1).k === 'id' && peek(2) && (peek(2).v === ':' ))) { // int?  (y no el ? de una condición)
          const save = p; next(); if (isId() || is('[') || is('>') || is(',') || is(')') || is('=') || is(';') || is('{')) { t = Object.assign({}, t, { nullable: true }); continue; } p = save; break;
        }
        if (is('[') && (is(']', 1) || is(',', 1))) { next(); let rank = 1; while (opt(',')) rank++; eat(']'); t = { name: 'Array', args: [t], rank }; continue; }
        break;
      }
      return t;
    }
    function typeArgs() { eat('<'); const a = []; if (!is('>')) do { a.push(type()); } while (opt(',')); if (!is('>')) err('Se esperaba >'); next(); return a; }

    // ---- archivo ----
    function compUnit() {
      const types = [], usings = [];
      while (peek().k !== 'eof') {
        if (is('using') && !is('(', 1)) { next(); const u = []; while (!is(';')) u.push(next().v); next(); usings.push(u.join('')); continue; }
        if (is('namespace')) { next(); while (!is('{') && !is(';')) next(); if (opt(';')) continue; eat('{'); while (!is('}')) { if (is('using')) { next(); while (!is(';')) next(); next(); continue; } types.push(typeDecl()); } eat('}'); continue; }
        if (is('[')) { attrs(); continue; }
        types.push(typeDecl());
      }
      return { types, usings, file };
    }
    function attrs() { while (is('[')) { let d = 0; do { if (is('[')) d++; if (is(']')) d--; next(); } while (d > 0 && peek().k !== 'eof'); } }
    function mods() { const m = new Set(); for (;;) { if (is('[')) { attrs(); continue; } const t = peek(); if (t.k === 'kw' && MODS.has(t.v) && !(t.v === 'new' && (is('(', 1) || is('[', 1)))) { m.add(t.v); next(); continue; } if (t.k === 'id' && t.v === 'partial' ) { next(); continue; } break; } return m; }
    function typeDecl(m0) {
      const m = m0 || mods(); const t0 = peek();
      if (is('class') || is('struct') || is('interface') || (t0.k === 'id' && t0.v === 'record') || is('record')) {
        const kind = next().v === 'record' ? 'class' : t0.v; if (kind === 'record' && (is('class') || is('struct'))) next();
        const name = ident(); let tparams = []; if (is('<')) { next(); do { attrs(); if (is('in') || is('out')) next(); tparams.push(ident()); } while (opt(',')); eat('>'); }
        let pctor = null; if (is('(')) pctor = params();
        const bases = []; if (opt(':')) { do { const b = type(); if (is('(')) args(); bases.push(b); } while (opt(',')); }
        while (is('where')) { while (!is('{') && !is('where')) next(); if (is('where') && peek().k !== 'eof') continue; }
        const members = [];
        if (opt(';')) return node({ k: 'class', kind, name, tparams, bases, members, mods: m, pctor }, t0);
        eat('{'); while (!is('}')) { if (peek().k === 'eof') err('Falta cerrar la clase ' + name + ' con }'); member(members, name, kind); } eat('}'); opt(';');
        return node({ k: 'class', kind, name, tparams, bases, members, mods: m, pctor }, t0);
      }
      if (is('enum')) { next(); const name = ident(); if (opt(':')) type(); eat('{'); const items = []; let v = 0; while (!is('}')) { attrs(); const nm = ident(); if (opt('=')) { const e = expr(); v = constEval(e); } items.push([nm, v]); v++; if (!opt(',')) break; } eat('}'); opt(';'); return node({ k: 'enum', name, items, mods: m }, t0); }
      if (is('delegate')) { next(); type(); const name = ident(); if (is('<')) typeArgs(); params(); eat(';'); return node({ k: 'delegate', name }, t0); }
      err('Se esperaba class, struct, enum o interface');
    }
    function constEval(e) { if (e.k === 'num') return e.v; if (e.k === 'un' && e.op === '-') return -constEval(e.a); if (e.k === 'bin') { const a = constEval(e.a), b = constEval(e.b); switch (e.op) { case '|': return a | b; case '&': return a & b; case '<<': return a << b; case '+': return a + b; case '*': return a * b; case '-': return a - b; } } err('El valor de un enum debe ser un número'); }
    function params() {
      eat('('); const ps = [];
      if (!is(')')) do {
        attrs(); const pm = {}; if (is('ref') || is('out') || is('in') || is('params') || is('this')) { const m = next().v; if (m !== 'this') pm.mode = m; if (is('ref') || is('out') || is('in') || is('params')) pm.mode = next().v; }
        pm.type = type(); pm.name = ident(); if (opt('=')) pm.def = expr(); ps.push(pm);
      } while (opt(','));
      eat(')'); return ps;
    }
    function member(out, cname, ckind) {
      const t0 = peek(); const m = mods();
      if (is('class') || is('struct') || is('interface') || is('enum') || is('delegate') || (peek().k === 'id' && peek().v === 'record' && (peek(1).k === 'id' || is('class', 1) || is('struct', 1)))) { out.push(Object.assign(typeDecl(m), { nested: true })); return; }
      if (is('~')) { next(); ident(); params(); block(); return; } // destructor
      // constructor
      if (peek().k === 'id' && peek().v === cname && is('(', 1)) { next(); const ps = params(); let init = null; if (opt(':')) { const w = next().v; init = { kind: w, args: args() }; } const body = is('=>') ? (next(), node({ k: 'block', body: [node({ k: 'expr', e: expr() })] })) : block(); if (body.k === 'block' && T[p - 1].v !== '}') eat(';'); out.push(node({ k: 'ctor', params: ps, body, mods: m, init }, t0)); return; }
      if (is('static') && is('(', 1)) { next(); params(); out.push(node({ k: 'sctor', body: block() }, t0)); return; }
      const isEvent = m.has('event');
      const ty = type();
      if (is('operator') || (peek().k === 'kw' && (peek().v === 'implicit' || peek().v === 'explicit'))) { // operadores
        let opName; if (is('operator')) { next(); opName = next().v; } else { next(); eat('operator'); type(); opName = 'conv'; }
        const ps = params(); const body = methodBody(); out.push(node({ k: 'operator', op: opName, params: ps, body, ret: ty }, t0)); return;
      }
      if (is('this') && is('[', 1)) { next(); eat('['); const ps = []; do { const pt = type(); ps.push({ type: pt, name: ident() }); } while (opt(',')); eat(']'); out.push(node(Object.assign({ k: 'indexer', type: ty, params: ps, mods: m }, accessors()), t0)); return; }
      let name = ident(); if (is('.') && peek(1).k === 'id') { while (opt('.')) name = ident(); } // implementación explícita de interfaz
      let tparams = []; if (is('<')) { next(); do { tparams.push(ident()); } while (opt(',')); eat('>'); }
      if (is('(')) { // método
        const ps = params(); while (is('where')) { while (!is('{') && !is('=>') && !is(';')) next(); }
        const body = methodBody(); out.push(node({ k: 'method', name, type: ty, params: ps, body, mods: m, tparams, iface: ckind === 'interface' }, t0)); return;
      }
      if (is('{') && !isEvent) { // propiedad
        const acc = accessors(); let init = null; if (opt('=')) { init = expr(); eat(';'); }
        out.push(node(Object.assign({ k: 'prop', name, type: ty, mods: m, init }, acc), t0)); return;
      }
      if (is('=>')) { next(); const e = expr(); eat(';'); out.push(node({ k: 'prop', name, type: ty, mods: m, get: node({ k: 'block', body: [node({ k: 'return', e })] }), getOnly: true }, t0)); return; }
      // campo(s)
      const decls = [];
      for (;;) { let init = null; if (opt('=')) init = is('{') ? arrayInit() : expr(); decls.push({ name, init }); if (!opt(',')) break; name = ident(); }
      eat(';');
      for (const d of decls) out.push(node({ k: 'field', name: d.name, type: ty, init: d.init, mods: m, event: isEvent }, t0));
    }
    function accessors() {
      eat('{'); const r = { auto: true };
      while (!is('}')) {
        mods(); const w = next(); if (!(w.v === 'get' || w.v === 'set' || w.v === 'init' || w.v === 'add' || w.v === 'remove')) err('Se esperaba get o set', w);
        const key = w.v === 'init' ? 'set' : w.v;
        if (opt(';')) { r[key] = 'auto'; continue; }
        r.auto = false;
        if (is('=>')) { next(); const e = expr(); eat(';'); r[key] = node({ k: 'block', body: [key === 'get' ? node({ k: 'return', e }) : node({ k: 'expr', e })] }); }
        else r[key] = block();
      }
      eat('}'); if (r.get === 'auto' || r.set === 'auto') r.auto = true; return r;
    }
    function methodBody() { if (opt(';')) return null; if (is('=>')) { next(); const t = peek(); const e = expr(); eat(';'); return node({ k: 'block', body: [node({ k: 'exprRet', e }, t)] }, t); } return block(); }

    // ---- instrucciones ----
    function block() { const t = eat('{'); const body = []; while (!is('}')) { if (peek().k === 'eof') err('Falta cerrar con }', t); body.push(stmt()); } eat('}'); return node({ k: 'block', body }, t); }
    function embedded() { return is('{') ? block() : stmt(); }
    function localDecl(needSemi) {
      const s = p; const t0 = peek(); let isConst = false; if (is('const')) { next(); isConst = true; }
      if (is('(') ) { // var (a, b) = …
        const tup = attempt(() => { const ty = (is('var') ? (next(), null) : null); eat('('); const names = []; do { if (!is('var') && peek(1).k === 'id') type(); else if (is('var')) next(); names.push(ident()); } while (opt(',')); eat(')'); if (!is('=')) err('x'); next(); const init = expr(); if (needSemi) eat(';'); return node({ k: 'tupleDecl', names, init }, t0); });
        if (tup) return tup; p = s; return null;
      }
      if (is('var') && is('(', 1)) { next(); eat('('); const names = []; do { names.push(ident()); } while (opt(',')); eat(')'); eat('='); const init = expr(); if (needSemi) eat(';'); return node({ k: 'tupleDecl', names, init }, t0); }
      const ty = attempt(type); if (!ty || !isId() || !(is('=', 1) || is(';', 1) || is(',', 1) || is('in', 1) || is(')', 1))) { p = s; return null; }
      if (ty.name === 'await' || ty.name === 'yield') { p = s; return null; }
      const decls = [];
      do { const nm = ident(); let init = null; if (opt('=')) init = is('{') ? arrayInit() : expr(); decls.push({ name: nm, init }); } while (opt(','));
      if (needSemi) eat(';');
      return node({ k: 'local', type: ty, decls, isConst }, t0);
    }
    function arrayInit() { const t = eat('{'); const items = []; while (!is('}')) { items.push(is('{') ? arrayInit() : expr()); if (!opt(',')) break; } eat('}'); return node({ k: 'arrayLit', items }, t); }
    function stmt() {
      const t = peek();
      if (is('{')) return block();
      if (is(';')) { next(); return node({ k: 'empty' }, t); }
      if (t.k === 'id' && is(':', 1) && !is(':', 2)) { next(); next(); return node({ k: 'empty' }, t); } // etiquetas
      if (t.k === 'kw') switch (t.v) {
        case 'if': { next(); eat('('); const c = expr(); eat(')'); const a = embedded(); let b = null; if (opt('else')) b = embedded(); return node({ k: 'if', c, a, b }, t); }
        case 'while': { next(); eat('('); const c = expr(); eat(')'); return node({ k: 'while', c, body: embedded() }, t); }
        case 'do': { next(); const body = embedded(); eat('while'); eat('('); const c = expr(); eat(')'); eat(';'); return node({ k: 'do', c, body }, t); }
        case 'for': { next(); eat('('); let init = null; if (!is(';')) { init = localDecl(false); if (!init) { const es = [expr()]; while (opt(',')) es.push(expr()); init = node({ k: 'exprs', es }, t); } } eat(';'); const c = is(';') ? null : expr(); eat(';'); const upd = []; if (!is(')')) do { upd.push(expr()); } while (opt(',')); eat(')'); return node({ k: 'for', init, c, upd, body: embedded() }, t); }
        case 'foreach': { next(); eat('('); let names; if (is('var') && is('(', 1)) { next(); eat('('); names = []; do { names.push(ident()); } while (opt(',')); eat(')'); } else if (is('(')) { eat('('); names = []; do { if (peek(1).k === 'id') type(); names.push(ident()); } while (opt(',')); eat(')'); } else { const ty = type(); names = [ident()]; names.type = ty; } eat('in'); const e = expr(); eat(')'); return node({ k: 'foreach', names, e, body: embedded(), vtype: names.type }, t); }
        case 'switch': { next(); eat('('); const e = expr(); eat(')'); eat('{'); const sections = [];
          while (!is('}')) { const labels = []; while (is('case') || is('default')) { if (opt('default')) { eat(':'); labels.push(null); continue; } next(); const lab = pattern(); let when = null; if (is('when')) { next(); when = expr(); } eat(':'); labels.push({ pat: lab, when }); }
            if (!labels.length) err('Se esperaba case o default'); const body = []; while (!is('case') && !is('default') && !is('}')) body.push(stmt()); sections.push({ labels, body }); }
          eat('}'); return node({ k: 'switch', e, sections }, t); }
        case 'break': next(); eat(';'); return node({ k: 'break' }, t);
        case 'continue': next(); eat(';'); return node({ k: 'continue' }, t);
        case 'return': { next(); const e = is(';') ? null : expr(); eat(';'); return node({ k: 'return', e }, t); }
        case 'throw': { next(); const e = is(';') ? null : expr(); eat(';'); return node({ k: 'throw', e }, t); }
        case 'goto': err('goto no está permitido');
        case 'try': { next(); const body = block(); const catches = []; let fin = null;
          while (is('catch')) { next(); let ty = null, nm = null; if (opt('(')) { ty = type(); if (isId()) nm = next().v; eat(')'); } let when = null; if (is('when')) { next(); eat('('); when = expr(); eat(')'); } catches.push({ type: ty, name: nm, when, body: block() }); }
          if (opt('finally')) fin = block(); return node({ k: 'try', body, catches, fin }, t); }
        case 'lock': case 'checked': case 'unchecked': case 'unsafe': case 'fixed': { next(); if (opt('(')) { expr(); eat(')'); } return embedded(); }
        case 'using': { next(); if (opt('(')) { const d = localDecl(false) || node({ k: 'expr', e: expr() }); eat(')'); const body = embedded(); return node({ k: 'block', body: [d, body] }, t); } const d = localDecl(true); return d; }
      }
      if ((peek().k === 'kw' || peek().k === 'id') && peek().v === 'yield' && (is('return', 1) || is('break', 1))) { next(); if (opt('break')) { eat(';'); return node({ k: 'yieldBreak' }, t); } next(); const e = expr(); eat(';'); return node({ k: 'yield', e }, t); }
      // función local:  tipo Nombre(…) { … }
      { const s = p; const lf = attempt(() => { if (is('static') || is('async')) next(); const ty = type(); const nm = ident(); if (is('<')) { next(); do ident(); while (opt(',')); eat('>'); } if (!is('(')) err('x'); const ps = params(); if (!is('{') && !is('=>')) err('x'); return { ty, nm, ps }; });
        if (lf) { const body = methodBody(); return node({ k: 'localFn', name: lf.nm, type: lf.ty, params: lf.ps, body }, t); } p = s; }
      const d = localDecl(true); if (d) return d;
      const e = expr(); eat(';');
      return node({ k: 'expr', e }, t);
    }
    // patrones (case, is)
    function pattern() {
      const t = peek();
      if (is('null')) { next(); return node({ k: 'patConst', e: node({ k: 'null' }, t) }, t); }
      if (is('not')) { next(); return node({ k: 'patNot', p: pattern() }, t); }
      if (t.k === 'id' && t.v === '_' ) { next(); return node({ k: 'patAny' }, t); }
      if (is('<') || is('>') || is('<=') || is('>=')) { const op = next().v; return node({ k: 'patRel', op, e: shift() }, t); }
      if (is('var')) { next(); return node({ k: 'patVar', name: ident() }, t); }
      // ¿tipo con nombre?  (case Enemigo e:)
      const s = p; const ty = attempt(type);
      if (ty && (isId() || is(':') || is(')') || is('when') || is(',') || is('=>')) && (isId() || /^[A-Z]|^(int|float|double|string|bool|long|char|object)$/.test(ty.name)) && !(is(':') && ty.name && /^[a-z]/.test(ty.name) && !PREDEF.has(ty.name))) {
        if (isId() && !is('when')) { const nm = next().v; return node({ k: 'patType', type: ty, name: nm }, t); }
        if (PREDEF.has(ty.name)) return node({ k: 'patType', type: ty }, t);
        p = s;
      } else p = s;
      let e = ternary();
      let pat = node({ k: 'patConst', e }, t);
      while (is('or') || is('and') || (peek().k === 'id' && (peek().v === 'or' || peek().v === 'and'))) { const op = next().v; const r = pattern(); pat = node({ k: op === 'or' ? 'patOr' : 'patAnd', a: pat, b: r }, t); }
      return pat;
    }

    // ---- expresiones ----
    function args() { eat('('); const a = []; if (!is(')')) do { a.push(arg()); } while (opt(',')); eat(')'); return a; }
    function arg() {
      const t = peek(); let name = null;
      if (isId() && is(':', 1) && !is(':', 2)) { name = next().v; next(); }
      if (is('out') || is('ref') || is('in')) {
        const mode = next().v;
        // out var x  /  out int x  /  out x
        if (mode === 'out' && (is('var') || (peek().k === 'kw' && PREDEF.has(peek().v)) || (isId() && (isId(1) || is('<', 1) || is('[', 1))))) { const s = p; const ty = attempt(type); if (ty && isId()) return node({ k: 'outDecl', name: next().v, type: ty, argName: name }, t); p = s; }
        const e = unary(); return node({ k: 'refArg', mode, e, argName: name }, t);
      }
      const e = expr(); if (name) e.argName = name; return e;
    }
    function expr() { return assign(); }
    function lambdaAhead() {
      if (isId() && is('=>', 1)) return true;
      if (is('async')) return false;
      if (!is('(')) return false;
      let d = 0, k = 0; for (;;) { const t = peek(k); if (t.k === 'eof') return false; if (t.v === '(' && t.k === 'op') d++; else if (t.v === ')' && t.k === 'op') { d--; if (d === 0) return is('=>', k + 1); } k++; }
    }
    function lambda() {
      const t = peek(); let ps = [];
      if (isId()) ps = [{ name: next().v }];
      else { eat('('); if (!is(')')) do { if (is('ref') || is('out')) next(); if (isId() && (is(',', 1) || is(')', 1))) ps.push({ name: next().v }); else { const ty = type(); ps.push({ type: ty, name: ident() }); } } while (opt(',')); eat(')'); }
      eat('=>');
      const body = is('{') ? block() : expr();
      return node({ k: 'lambda', params: ps, body }, t);
    }
    const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '??=']);
    function assign() {
      if (is('async') && (isId(1) || is('(', 1))) next();
      if (lambdaAhead()) return lambda();
      const t = peek(); const left = ternary();
      if (peek().k === 'op' && ASSIGN.has(peek().v)) { const op = next().v; const right = is('{') && op === '=' ? arrayInit() : assign(); return node({ k: 'assign', op, a: left, b: right }, t); }
      if (is('>') && is('>=', 1) && peek().end === peek(1).pos) { next(); next(); return node({ k: 'assign', op: '>>=', a: left, b: assign() }, t); }
      return left;
    }
    function ternary() {
      const t = peek(); const c = coalesce();
      if (is('?')) { next(); const a = assign(); eat(':'); const b = assign(); return node({ k: 'cond', c, a, b }, t); }
      return c;
    }
    function coalesce() { const t = peek(); const a = binLevel(0); if (is('??')) { next(); return node({ k: 'coalesce', a, b: coalesce() }, t); } return a; }
    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'is', 'as'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    function binLevel(lv) {
      if (lv === 7) return shift();
      if (lv >= LEVELS.length) return switchExpr();
      const t = peek(); let a = binLevel(lv + 1);
      for (;;) {
        const tk = peek(); if (!(tk.k === 'op' || tk.k === 'kw') || !LEVELS[lv].includes(tk.v)) break;
        if (tk.v === '>' && is('>', 1) && peek(1).pos === tk.end && lv === 6) break; // >> es desplazamiento
        if (tk.v === '>' && is('>=', 1) && peek(1).pos === tk.end) break;
        next();
        if (tk.v === 'is') { const pat = isPattern(); a = node({ k: 'is', a, pat }, t); continue; }
        if (tk.v === 'as') { const ty = type(); a = node({ k: 'as', a, type: ty }, t); continue; }
        a = node({ k: 'bin', op: tk.v, a, b: binLevel(lv + 1) }, t);
      }
      return a;
    }
    function isPattern() {
      const t = peek();
      if (is('null')) { next(); return node({ k: 'patConst', e: node({ k: 'null' }, t) }, t); }
      if (is('not') || (peek().k === 'id' && peek().v === 'not')) { next(); return node({ k: 'patNot', p: isPattern() }, t); }
      if (is('<') || is('>') || is('<=') || is('>=')) { const op = next().v; return node({ k: 'patRel', op, e: shift() }, t); }
      if (peek().k === 'num' || peek().k === 'str' || is('true') || is('false') || is('-')) return node({ k: 'patConst', e: shift() }, t);
      const ty = type(); let name = null; if (isId() && !(peek().v === 'and' || peek().v === 'or')) name = next().v;
      let pat = node({ k: 'patType', type: ty, name }, t);
      while (peek().k === 'id' && (peek().v === 'or' || peek().v === 'and')) { const op = next().v; pat = node({ k: op === 'or' ? 'patOr' : 'patAnd', a: pat, b: isPattern() }, t); }
      return pat;
    }
    function shift() {
      const t = peek(); let a = binLevel(8);
      for (;;) {
        if (is('<<')) { next(); a = node({ k: 'bin', op: '<<', a, b: binLevel(8) }, t); continue; }
        if (is('>') && is('>', 1) && peek(1).pos === peek().end && !is('=', 2)) { next(); next(); a = node({ k: 'bin', op: '>>', a, b: binLevel(8) }, t); continue; }
        break;
      }
      return a;
    }
    function switchExpr() {
      const t = peek(); let a = unary();
      while (is('switch')) { next(); eat('{'); const arms = []; while (!is('}')) { const pat = pattern(); let when = null; if (is('when')) { next(); when = expr(); } eat('=>'); const e = expr(); arms.push({ pat, when, e }); if (!opt(',')) break; } eat('}'); a = node({ k: 'switchExpr', e: a, arms }, t); }
      return a;
    }
    function unary() {
      const t = peek();
      if (t.k === 'op' && ['-', '+', '!', '~'].includes(t.v)) { next(); return node({ k: 'un', op: t.v, a: unary() }, t); }
      if (is('++') || is('--')) { next(); return node({ k: 'preinc', op: t.v, a: unary() }, t); }
      if (is('await')) { next(); return unary(); }
      if (is('(')) { // ¿conversión? (int)x
        const s = p; const c = attempt(() => { next(); const ty = type(); eat(')'); const nt = peek();
          const predef = PREDEF.has(ty.name);
          const okNext = nt.k === 'id' || nt.k === 'num' || nt.k === 'str' || nt.k === 'interp' || nt.k === 'char' || (nt.k === 'kw' && ['this', 'new', 'true', 'false', 'null', 'base', 'typeof', 'default'].concat([...PREDEF]).includes(nt.v)) || (nt.k === 'op' && (nt.v === '(' || (predef && ['-', '!', '~', '+'].includes(nt.v))));
          if (!okNext) err('x'); if (!predef && /^[a-z]/.test(ty.name) && !ty.args.length && nt.k === 'op') err('x');
          return ty; });
        if (c) return node({ k: 'cast', type: c, a: unary() }, t); p = s;
      }
      return postfix(primary());
    }
    function postfix(a) {
      for (;;) {
        const t = peek();
        if (is('.') || is('?.')) { const nul = next().v === '?.'; const name = isId() ? next().v : (peek().k === 'kw' ? next().v : err('Se esperaba un nombre después del punto')); let targs = null; if (is('<')) { const s = p; targs = attempt(typeArgs); if (!targs || !(is('(') || is('.') || is(')') || is(';') || is(','))) { p = s; targs = null; } } a = node({ k: 'member', o: a, name, nul, targs }, t); continue; }
        if (is('?') && is('[', 1)) { next(); next(); const idx = []; do { idx.push(expr()); } while (opt(',')); eat(']'); a = node({ k: 'index', o: a, idx, nul: true }, t); continue; }
        if (is('(')) { a = node({ k: 'call', f: a, args: args() }, t); continue; }
        if (is('[')) { next(); const idx = []; do { idx.push(expr()); } while (opt(',')); eat(']'); a = node({ k: 'index', o: a, idx }, t); continue; }
        if (is('++') || is('--')) { next(); a = node({ k: 'postinc', op: t.v, a }, t); continue; }
        if (is('!') && !is('=', 1) && (is(')', 1) || is('.', 1) || is(';', 1) || is(',', 1))) { next(); continue; } // x! (no nulo)
        break;
      }
      return a;
    }
    function primary() {
      const t = peek();
      switch (t.k) {
        case 'num': next(); return node({ k: 'num', v: t.v, int: t.int, ftype: t.ftype }, t);
        case 'str': next(); return node({ k: 'str', v: t.v }, t);
        case 'char': next(); return node({ k: 'char', v: t.v }, t);
        case 'interp': { next(); const parts = t.v.map(x => { if (typeof x === 'string') return x; const sub = parse.expr(x.code, file, x.line); return { e: sub, fmt: x.fmt }; }); return node({ k: 'interp', parts }, t); }
        case 'id': {
          next(); let targs = null;
          if (is('<')) { const s = p; targs = attempt(typeArgs); if (!targs || !(is('(') || is('.') || is(')') || is(';') || is(','))) { p = s; targs = null; } }
          return node({ k: 'name', name: t.v, targs }, t);
        }
        case 'kw':
          switch (t.v) {
            case 'true': case 'false': next(); return node({ k: 'bool', v: t.v === 'true' }, t);
            case 'null': next(); return node({ k: 'null' }, t);
            case 'this': next(); return node({ k: 'this' }, t);
            case 'base': next(); return node({ k: 'base' }, t);
            case 'default': next(); if (opt('(')) { const ty = type(); eat(')'); return node({ k: 'default', type: ty }, t); } return node({ k: 'default' }, t);
            case 'typeof': { next(); eat('('); const ty = type(); eat(')'); return node({ k: 'typeof', type: ty }, t); }
            case 'nameof': { next(); eat('('); const e = expr(); eat(')'); const nm = e.k === 'member' ? e.name : e.name || ''; return node({ k: 'str', v: nm }, t); }
            case 'sizeof': { next(); eat('('); type(); eat(')'); return node({ k: 'num', v: 4, int: true }, t); }
            case 'new': return newExpr();
            case 'delegate': { next(); const ps = is('(') ? params() : []; const body = block(); return node({ k: 'lambda', params: ps, body }, t); }
            case 'stackalloc': err('stackalloc no está permitido');
          }
          if (PREDEF.has(t.v)) { next(); return node({ k: 'typeName', name: t.v }, t); }
          if (isId()) { next(); return node({ k: 'name', name: t.v }, t); }
          break;
        case 'op':
          if (t.v === '(') { next(); const e = expr(); if (is(',')) { const items = [e]; while (opt(',')) items.push(expr()); eat(')'); return node({ k: 'tuple', items }, t); } eat(')'); return node({ k: 'paren', e }, t); }
          if (t.v === '[') { const ai = (() => { next(); const items = []; while (!is(']')) { items.push(expr()); if (!opt(',')) break; } eat(']'); return items; })(); return node({ k: 'arrayLit', items: ai }, t); }
          break;
      }
      err(t.k === 'eof' ? 'El código terminó antes de tiempo (¿falta una } o un ; ?)' : 'No se esperaba "' + t.v + '" aquí');
    }
    function newExpr() {
      const t = next();
      if (is('[')) { next(); eat(']'); const init = arrayInit(); return node({ k: 'arrayLit', items: init.items }, t); }
      if (is('(')) { const a = args(); let init = null; if (is('{')) init = objInit(); return node({ k: 'new', type: null, args: a, init }, t); } // new() objetivo implícito
      if (is('{')) { const init = objInit(); return node({ k: 'anon', init }, t); }
      let ty; { if (peek().k === 'kw' && PREDEF.has(peek().v)) { ty = { name: next().v, args: [] }; } else { let nm = ident(); while (is('.') && peek(1).k === 'id') { next(); nm = next().v; } ty = { name: nm, args: [] }; if (is('<')) ty.args = typeArgs(); } }
      if (is('[')) { // arreglo
        next(); if (is(']') || is(',')) { let rank = 1; while (opt(',')) rank++; eat(']'); while (is('[') && is(']', 1)) { next(); next(); } const init = arrayInit(); return node({ k: 'arrayLit', items: init.items, etype: ty, rank }, t); }
        const dims = [expr()]; while (opt(',')) dims.push(expr()); eat(']'); while (is('[') && is(']', 1)) { next(); next(); }
        let init = null; if (is('{')) init = arrayInit();
        return node({ k: 'newArray', etype: ty, dims, init }, t);
      }
      while (is('?')) next();
      let a = []; if (is('(')) a = args();
      let init = null; if (is('{')) init = objInit();
      return node({ k: 'new', type: ty, args: a, init }, t);
    }
    function objInit() { // { X = 1, Y = 2 }  o  { 1, 2, 3 }  o  { {"a",1}, ["b"]=2 }
      const t = eat('{'); const items = []; let kind = null;
      while (!is('}')) {
        if (isId() && is('=', 1)) { kind = 'obj'; const name = next().v; next(); const v = is('{') ? objInit() : expr(); items.push({ name, v }); }
        else if (is('[')) { kind = 'dict'; next(); const k = expr(); eat(']'); eat('='); items.push({ key: k, v: expr() }); }
        else if (is('{')) { kind = kind || 'coll'; const sub = objInit(); items.push({ multi: sub.items.map(x => x.v) }); }
        else { kind = kind || 'coll'; items.push({ v: expr() }); }
        if (!opt(',')) break;
      }
      eat('}'); return node({ k: 'init', kind: kind || 'coll', items }, t);
    }
    return { compUnit, expr: () => { const e = expr(); if (peek().k !== 'eof') err('Sobra código: ' + peek().v); return e; }, stmts: () => { const out = []; while (peek().k !== 'eof') out.push(stmt()); return out; } };
  }
  function parseFile(src, file) { return parse(src, file).compUnit(); }
  parse.expr = (code, file, line) => { const P = parse(code, file); try { return P.expr(); } catch (e) { if (e instanceof CSError) e.line = line; throw e; } };
  function parseStmts(src, file) { return parse(src, file).stmts(); }

  // ======================================================================
  //  3) TRADUCTOR  C# → JavaScript
  // ======================================================================
  const JSRES = new Set('arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield undefined NaN Infinity constructor prototype __proto__ $ $L $ln $G'.split(' '));
  const jid = (n) => JSRES.has(n) ? n + '$' : n;
  const INT_T = new Set(['int', 'long', 'short', 'byte', 'uint', 'ulong', 'sbyte', 'ushort', 'Int32', 'Int64']);
  const NUM_T = new Set(['float', 'double', 'decimal', 'Single', 'Double', ...INT_T]);
  const STRUCT_LIB = new Set(['Vector2', 'Vector3', 'Vector2Int', 'Vector3Int', 'Color', 'Quaternion', 'Rect', 'Color32']);
  const LIB_BASE = new Set(['MonoBehaviour', 'Behaviour', 'Component', 'ScriptableObject', 'Object', 'Exception', 'ArgumentException', 'InvalidOperationException', 'System.Exception', 'EventArgs', 'StateMachineBehaviour']);
  // lo que un MonoBehaviour tiene "de fábrica" (se usa con this.)
  const MB_MEMBERS = new Set(['gameObject', 'transform', 'name', 'tag', 'enabled', 'isActiveAndEnabled', 'StartCoroutine', 'StopCoroutine', 'StopAllCoroutines', 'Invoke', 'InvokeRepeating', 'CancelInvoke', 'IsInvoking',
    'GetComponent', 'GetComponents', 'GetComponentInChildren', 'GetComponentInParent', 'GetComponentsInChildren', 'AddComponent', 'TryGetComponent', 'CompareTag', 'SendMessage', 'BroadcastMessage', 'Llamar', 'Decir', 'rigidbody2D', 'renderer', 'GetInstanceID']);
  const TYPEARG_FNS = new Set(['GetComponent', 'GetComponents', 'GetComponentInChildren', 'GetComponentInParent', 'GetComponentsInChildren', 'AddComponent', 'TryGetComponent', 'FindObjectOfType', 'FindObjectsOfType', 'FindFirstObjectByType', 'FindAnyObjectByType', 'FindObjectsByType', 'Load', 'LoadAll', 'OfType', 'Cast', 'FromJson']);
  const MESSAGES = ['Awake', 'OnEnable', 'Start', 'Update', 'LateUpdate', 'FixedUpdate', 'OnDisable', 'OnDestroy', 'OnCollisionEnter2D', 'OnCollisionExit2D', 'OnCollisionStay2D', 'OnTriggerEnter2D', 'OnTriggerExit2D', 'OnTriggerStay2D', 'OnMouseDown', 'OnMouseUp', 'OnMensaje', 'OnMessage', 'OnCollisionEnter', 'OnTriggerEnter', 'OnGUI'];

  // ======================================================================
  //  PYTHON → C# (interno). Cada sentencia queda en su misma línea para que los errores marquen la línea correcta.
  // ======================================================================
  const PY_BUILTINS = new Set(['len', 'str', 'int', 'float', 'bool', 'abs', 'min', 'max', 'round', 'sum', 'sorted', 'reversed', 'list', 'dict', 'set', 'tuple', 'range', 'enumerate', 'zip', 'print', 'isinstance', 'any', 'all', 'map', 'filter', 'chr', 'ord', 'hasattr', 'getattr', 'setattr', 'type', 'input', 'divmod', 'pow', 'repr', 'iter', 'next', 'hex', 'bin']);
  const PY_METHODS = new Set(['append', 'extend', 'pop', 'insert', 'remove', 'index', 'count', 'sort', 'reverse', 'keys', 'values', 'items', 'get', 'update', 'upper', 'lower', 'strip', 'lstrip', 'rstrip', 'split', 'join', 'replace', 'startswith', 'endswith', 'find', 'format', 'isdigit', 'isalpha', 'isalnum', 'isspace', 'isupper', 'islower', 'copy', 'clear', 'add', 'discard', 'setdefault', 'capitalize', 'title', 'zfill', 'center', 'ljust', 'rjust', 'splitlines', 'popitem', 'union', 'intersection', 'difference']);
  // nombres de Unity que en Python/Java a veces se escriben con minúscula (getComponent → GetComponent)
  const UNITY_CALLS = new Set(['GetComponent', 'GetComponents', 'AddComponent', 'StartCoroutine', 'StopCoroutine', 'StopAllCoroutines', 'Invoke', 'InvokeRepeating', 'CancelInvoke', 'CompareTag', 'SetActive', 'Translate', 'Rotate', 'LookAt', 'AddForce', 'MovePosition', 'Log', 'LogWarning', 'LogError', 'GetKey', 'GetKeyDown', 'GetKeyUp', 'GetAxis', 'GetAxisRaw', 'GetButton', 'GetButtonDown', 'GetMouseButton', 'GetMouseButtonDown', 'Range', 'Distance', 'Lerp', 'MoveTowards', 'Clamp', 'Clamp01', 'Instantiate', 'Destroy', 'Find', 'FindWithTag', 'FindGameObjectsWithTag', 'FindObjectOfType', 'LoadScene', 'SetInt', 'GetInt', 'SetFloat', 'GetFloat', 'SetString', 'GetString', 'HasKey', 'DeleteKey', 'Play', 'SetTrigger', 'SetBool', 'Raycast', 'OverlapCircle', 'ScreenToWorldPoint', 'Normalize', 'Dot', 'Angle', 'RoundToInt', 'FloorToInt', 'CeilToInt', 'Approximately', 'PingPong', 'Euler', 'Ganar', 'Perder', 'Sonido', 'Musica', 'Broadcast', 'Aviso', 'Reiniciar', 'Temblor', 'Zoom', 'Decir', 'Llamar', 'GetVar', 'SetVar', 'SmoothDamp', 'PerlinNoise', 'LerpAngle', 'DeltaAngle', 'MoveTowardsAngle', 'TryGetComponent', 'SendMessage', 'GetComponentInChildren']);
  const pascalIfUnity = (n) => { if (!n || !/^[a-z]/.test(n)) return n; const P = n[0].toUpperCase() + n.slice(1); return UNITY_CALLS.has(P) ? P : n; };
  const CTOR_TYPES = new Set(['Vector2', 'Vector3', 'Vector2Int', 'Vector3Int', 'Color', 'Color32', 'Rect', 'WaitForSeconds', 'WaitForSecondsRealtime', 'WaitUntil', 'WaitWhile', 'WaitForEndOfFrame', 'WaitForFixedUpdate', 'List', 'Dictionary', 'HashSet', 'Queue', 'Stack', 'StringBuilder', 'Exception', 'ArgumentException', 'InvalidOperationException', 'NullReferenceException', 'IndexOutOfRangeException', 'KeyNotFoundException', 'NotImplementedException', 'FormatException', 'KeyValuePair', 'Random']);

  function pyToCs(src, file, opts) {
    const err = (m, line) => { throw new CSError(m, line || 0, 0, file); };
    // ---------- tokens ----------
    const toks = []; const lines = src.replace(/\r/g, '').split('\n'); const indents = [0];
    let depth = 0, i = 0, line = 1, atStart = true; const s = src.replace(/\r/g, '');
    const push = (k, v, extra) => toks.push(Object.assign({ k, v, line }, extra || {}));
    while (i <= s.length) {
      if (atStart && depth === 0) {
        // sangría al principio de la línea
        let w = 0, j = i; while (j < s.length && (s[j] === ' ' || s[j] === '\t')) { w += s[j] === '\t' ? 4 : 1; j++; }
        if (j >= s.length) { i = j; break; }
        if (s[j] === '\n' || s[j] === '#') { while (j < s.length && s[j] !== '\n') j++; i = j + 1; line++; continue; }
        const top = indents[indents.length - 1];
        if (w > top) { indents.push(w); push('INDENT', w); }
        else { while (w < indents[indents.length - 1]) { indents.pop(); push('DEDENT', 0); } if (w !== indents[indents.length - 1]) err('La sangría (espacios al principio) no coincide con ninguna línea de arriba', line); }
        i = j; atStart = false;
      }
      if (i >= s.length) break;
      const c = s[i];
      if (c === '\n') { if (depth === 0) { push('NL', ''); atStart = true; } line++; i++; continue; }
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === '\\' && s[i + 1] === '\n') { i += 2; line++; continue; }
      // textos: '..', "..", '''..''', """..""", con prefijos f, r, b
      const sm = /^([rRbBfFuU]{0,2})('''|"""|'|")/.exec(s.slice(i, i + 5));
      if (sm && (sm[1] === '' || /^[a-zA-Z]/.test(c))) {
        const pre = sm[1].toLowerCase(), q = sm[2]; let j = i + sm[0].length, v = ''; const L0 = line;
        for (;;) {
          if (j >= s.length) err('Falta cerrar el texto con ' + q, L0);
          if (s.startsWith(q, j)) { j += q.length; break; }
          if (s[j] === '\n') { if (q.length === 1) err('Falta cerrar el texto con ' + q, L0); line++; }
          if (s[j] === '\\' && !pre.includes('r')) { const e = s[j + 1]; const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0', '\n': '' }; if (e in map) { v += map[e]; if (e === '\n') line++; j += 2; continue; } }
          v += s[j]; j++;
        }
        toks.push({ k: 'STR', v, f: pre.includes('f'), line: L0 }); i = j; continue;
      }
      const nm = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][-+]?\d+)?)/.exec(s.slice(i));
      if (nm && /[\d.]/.test(c) && !(c === '.' && !/\d/.test(s[i + 1] || ''))) { let v = nm[0].replace(/_/g, ''); const num = /^0[xX]/.test(v) ? parseInt(v, 16) : /^0[bB]/.test(v) ? parseInt(v.slice(2), 2) : parseFloat(v); push('NUM', num, { isFloat: /[.eE]/.test(v) }); i += nm[0].length; continue; }
      const id = /^[A-Za-z_\u00C0-\uFFFF][\w\u00C0-\uFFFF]*/.exec(s.slice(i));
      if (id) { push('NAME', id[0]); i += id[0].length; continue; }
      const ops = ['**=', '//=', '>>=', '<<=', '->', '**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', ':=', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '@', '&', '|', '^', '~'];
      const op = ops.find(o => s.startsWith(o, i)); if (!op) err('Símbolo que Python no entiende: ' + c, line);
      if ('([{'.includes(op)) depth++; if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
      push('OP', op); i += op.length;
    }
    if (!toks.length || toks[toks.length - 1].k !== 'NL') push('NL', ''); while (indents.length > 1) { indents.pop(); push('DEDENT', 0); } push('EOF', '');
    if (opts && opts.line) toks.forEach(t => { t.line = opts.line; });

    // ---------- lector ----------
    let p = 0; const pk = (o) => toks[p + (o || 0)]; const nx = () => toks[p++];
    const isOp = (v, o) => { const t = pk(o); return t.k === 'OP' && t.v === v; };
    const isKw = (v, o) => { const t = pk(o); return t.k === 'NAME' && t.v === v; };
    const eatOp = (v) => { if (isOp(v)) return nx(); err(v === ':' ? 'Falta ":" al final de la línea' : 'Se esperaba ' + v + (pk().v ? ' y llegó ' + pk().v : ''), pk().line); };
    const name = () => { if (pk().k === 'NAME') return nx().v; err('Se esperaba un nombre', pk().line); };
    const KW = new Set(['and', 'or', 'not', 'in', 'is', 'if', 'else', 'elif', 'for', 'while', 'def', 'class', 'return', 'lambda', 'None', 'True', 'False', 'pass', 'break', 'continue', 'yield', 'import', 'from', 'as', 'try', 'except', 'finally', 'raise', 'with', 'global', 'nonlocal', 'del', 'assert']);
    // expresiones → árbol
    function expr() { return ternary(); }
    function exprList() { const first = expr(); if (!isOp(',')) return first; const items = [first]; while (isOp(',')) { nx(); if (isOp('=') || isOp(')') || pk().k === 'NL' || isOp(':')) break; items.push(expr()); } return { k: 'tuple', items }; }
    function ternary() {
      if (isKw('lambda')) { nx(); const ps = []; while (!isOp(':')) { ps.push(name()); if (isOp('=')) { nx(); expr(); } if (isOp(',')) nx(); } eatOp(':'); return { k: 'lambda', ps, body: expr() }; }
      const a = orE(); if (isKw('if') ) { nx(); const c = orE(); if (!isKw('else')) err('Falta "else" en la expresión "a if condición else b"', pk().line); nx(); return { k: 'cond', c, a, b: ternary() }; } return a;
    }
    function orE() { let a = andE(); while (isKw('or')) { nx(); a = { k: 'or', a, b: andE() }; } return a; }
    function andE() { let a = notE(); while (isKw('and')) { nx(); a = { k: 'and', a, b: notE() }; } return a; }
    function notE() { if (isKw('not')) { nx(); return { k: 'not', a: notE() }; } return cmpE(); }
    function cmpE() {
      const a = bitor(); const parts = [];
      for (;;) {
        let op = null;
        if (pk().k === 'OP' && ['<', '>', '==', '!=', '<=', '>='].includes(pk().v)) op = nx().v;
        else if (isKw('in')) { nx(); op = 'in'; } else if (isKw('not') && isKw('in', 1)) { nx(); nx(); op = 'not in'; }
        else if (isKw('is')) { nx(); if (isKw('not')) { nx(); op = 'is not'; } else op = 'is'; }
        if (!op) break; parts.push([op, bitor()]);
      }
      return parts.length ? { k: 'cmp', a, parts } : a;
    }
    function bin(next, ops) { return function f() { let a = next(); while (pk().k === 'OP' && ops.includes(pk().v)) { const op = nx().v; a = { k: 'bin', op, a, b: next() }; } return a; }; }
    const power = () => { let a = unary2(); return a; };
    function unary() { if (pk().k === 'OP' && ['-', '+', '~'].includes(pk().v)) { const op = nx().v; return { k: 'un', op, a: unary() }; } return powE(); }
    function powE() { const a = postfix(atom()); if (isOp('**')) { nx(); return { k: 'bin', op: '**', a, b: unary() }; } return a; }
    const unary2 = unary;
    const term = bin(unary, ['*', '/', '//', '%', '@']), arith = bin(term, ['+', '-']), shift = bin(arith, ['<<', '>>']), band = bin(shift, ['&']), bxor = bin(band, ['^']), bitor = bin(bxor, ['|']);
    function args() { const a = []; while (!isOp(')')) { if (isOp('*') || isOp('**')) err('Los argumentos con * o ** no están permitidos', pk().line); if (pk().k === 'NAME' && isOp('=', 1)) { const n = nx().v; nx(); a.push({ kw: n, v: expr() }); } else { const v = expr(); if (isKw('for')) { a.push(comp(v, ')')); break; } a.push({ v }); } if (!isOp(',')) break; nx(); } eatOp(')'); return a; }
    function postfix(a) {
      for (;;) {
        if (isOp('(')) { nx(); a = { k: 'call', f: a, args: args() }; continue; }
        if (isOp('[')) { nx(); let lo = null, hi = null, st = null, sl = false;
          if (!isOp(':')) lo = expr(); if (isOp(':')) { sl = true; nx(); if (!isOp(']') && !isOp(':')) hi = expr(); if (isOp(':')) { nx(); if (!isOp(']')) st = expr(); } }
          eatOp(']'); a = sl ? { k: 'slice', o: a, lo, hi, st } : { k: 'index', o: a, i: lo }; continue; }
        if (isOp('.')) { nx(); a = { k: 'attr', o: a, n: name() }; continue; }
        return a;
      }
    }
    function comp(elt, close, key) { // [x for x in xs if c]
      const fors = []; while (isKw('for')) { nx(); const tgt = targetList(); if (!isKw('in')) err('Falta "in" en la comprensión', pk().line); nx(); const it = orE(); const ifs = []; while (isKw('if')) { nx(); ifs.push(orE()); } fors.push({ tgt, it, ifs }); }
      return { k: 'comp', elt, key, fors };
    }
    function targetList() { const t = [postfix(atom())]; while (isOp(',')) { nx(); t.push(postfix(atom())); } return t.length === 1 ? t[0] : { k: 'tuple', items: t }; }
    function atom() {
      const t = pk();
      if (t.k === 'NUM') { nx(); return { k: 'num', v: t.v }; }
      if (t.k === 'STR') { nx(); let parts = [t]; while (pk().k === 'STR') parts.push(nx()); if (parts.some(x => x.f)) return { k: 'fstr', parts }; return { k: 'str', v: parts.map(x => x.v).join('') }; }
      if (t.k === 'NAME') {
        if (t.v === 'True' || t.v === 'False') { nx(); return { k: 'bool', v: t.v === 'True' }; }
        if (t.v === 'None') { nx(); return { k: 'none' }; }
        if (KW.has(t.v) && t.v !== 'lambda') err('No se esperaba "' + t.v + '" aquí', t.line);
        nx(); return { k: 'name', n: t.v, line: t.line };
      }
      if (isOp('(')) { nx(); if (isOp(')')) { nx(); return { k: 'tuple', items: [] }; } const e = expr(); if (isKw('for')) { const c = comp(e, ')'); eatOp(')'); c.gen = true; return c; } if (isOp(',')) { const items = [e]; while (isOp(',')) { nx(); if (isOp(')')) break; items.push(expr()); } eatOp(')'); return { k: 'tuple', items }; } eatOp(')'); return { k: 'paren', e }; }
      if (isOp('[')) { nx(); const items = []; if (!isOp(']')) { const e = expr(); if (isKw('for')) { const c = comp(e, ']'); eatOp(']'); return c; } items.push(e); while (isOp(',')) { nx(); if (isOp(']')) break; items.push(expr()); } } eatOp(']'); return { k: 'list', items }; }
      if (isOp('{')) { nx(); if (isOp('}')) { nx(); return { k: 'dict', items: [] }; } const k0 = expr();
        if (isOp(':')) { nx(); const v0 = expr(); if (isKw('for')) { const c = comp(v0, '}', k0); eatOp('}'); c.dict = true; return c; } const items = [[k0, v0]]; while (isOp(',')) { nx(); if (isOp('}')) break; const k = expr(); eatOp(':'); items.push([k, expr()]); } eatOp('}'); return { k: 'dict', items }; }
        if (isKw('for')) { const c = comp(k0, '}'); eatOp('}'); c.set = true; return c; }
        const items = [k0]; while (isOp(',')) { nx(); if (isOp('}')) break; items.push(expr()); } eatOp('}'); return { k: 'set', items }; }
      err(t.k === 'NL' || t.k === 'EOF' ? 'La línea terminó antes de tiempo (¿falta cerrar un paréntesis o un valor?)' : 'No se esperaba "' + t.v + '" aquí', t.line);
    }

    // ---------- árbol → C# ----------
    let userClasses = (opts && opts.classes) || new Set(); let fnCtx = null; let classCtx = null;
    // primer repaso: nombres de clases
    for (let k = 0; k < toks.length - 1; k++) if (toks[k].k === 'NAME' && toks[k].v === 'class' && toks[k + 1].k === 'NAME') userClasses.add(toks[k + 1].v);
    const q = (v) => JSON.stringify(v);
    const num = (v) => Number.isInteger(v) ? v + '.0' : String(v);
    function E(e) {
      switch (e.k) {
        case 'num': return num(e.v);
        case 'str': return q(e.v);
        case 'fstr': return fstr(e.parts);
        case 'bool': return e.v ? 'true' : 'false';
        case 'none': return 'null';
        case 'name': if (e.n === 'self') return 'this'; if (e.n === 'print') return 'PY.print'; return pascalIfUnity(e.n) === e.n ? e.n : e.n;
        case 'paren': return '(' + E(e.e) + ')';
        case 'tuple': return '(' + e.items.map(E).join(', ') + (e.items.length === 1 ? ', null' : '') + ')';
        case 'list': return 'PY.list(new object[] { ' + e.items.map(E).join(', ') + ' })';
        case 'set': return 'PY.set(new object[] { ' + e.items.map(E).join(', ') + ' })';
        case 'dict': return 'PY.dict(new object[] { ' + e.items.map(([k, v]) => E(k) + ', ' + E(v)).join(', ') + ' })';
        case 'attr': { if (e.o.k === 'name' && e.o.n === 'super') return 'base.' + e.n; return E(e.o) + '.' + e.n; }
        case 'index': return 'PY.at(' + E(e.o) + ', ' + E(e.i) + ')';
        case 'slice': return 'PY.slice(' + E(e.o) + ', ' + (e.lo ? E(e.lo) : 'null') + ', ' + (e.hi ? E(e.hi) : 'null') + ', ' + (e.st ? E(e.st) : 'null') + ')';
        case 'un': return '(' + e.op + E(e.a) + ')';
        case 'not': return '!PY.truth(' + E(e.a) + ')';
        case 'and': return '(PY.truth(' + E(e.a) + ') && PY.truth(' + E(e.b) + '))';
        case 'or': return 'PY.or(' + E(e.a) + ', () => ' + E(e.b) + ')';
        case 'cond': return '(PY.truth(' + E(e.c) + ') ? ' + E(e.a) + ' : ' + E(e.b) + ')';
        case 'lambda': return '((' + e.ps.join(', ') + ') => ' + E(e.body) + ')';
        case 'bin': {
          const a = E(e.a), b = E(e.b);
          switch (e.op) { case '**': return 'PY.pow(' + a + ', ' + b + ')'; case '//': return 'PY.floordiv(' + a + ', ' + b + ')'; case '%': return (e.a.k === 'str' || e.a.k === 'fstr') ? 'PY.format(' + a + ', ' + b + ')' : 'PY.mod(' + a + ', ' + b + ')'; case '*': return 'PY.mul(' + a + ', ' + b + ')'; case '+': return 'PY.add(' + a + ', ' + b + ')'; }
          return '(' + a + ' ' + e.op + ' ' + b + ')';
        }
        case 'cmp': {
          const terms = []; let left = E(e.a);
          e.parts.forEach(([op, r], i) => { const R = E(r); let c;
            if (op === 'in') c = 'PY.contains(' + R + ', ' + left + ')'; else if (op === 'not in') c = '!PY.contains(' + R + ', ' + left + ')';
            else if (op === 'is') c = '(' + left + ' == ' + R + ')'; else if (op === 'is not') c = '(' + left + ' != ' + R + ')';
            else c = '(' + left + ' ' + op + ' ' + R + ')';
            terms.push(c); left = R; });
          return terms.length === 1 ? terms[0] : '(' + terms.join(' && ') + ')';
        }
        case 'call': {
          const KWSIG = Object.assign(Object.create(null), { sorted: ['_', 'key', 'reverse'], sort: ['key', 'reverse'], round: ['_', 'ndigits'], enumerate: ['_', 'start'], split: ['sep', 'maxsplit'], int: ['_', 'base'], min: [], max: [], print: [], get: ['_', 'default'], pop: ['_', 'default'], range: [], sum: ['_', 'start'] });
          const fname0 = e.f.k === 'name' ? e.f.n : e.f.k === 'attr' ? e.f.n : '';
          const builtinCall = (e.f.k === 'name' && PY_BUILTINS.has(fname0)) || (e.f.k === 'attr' && PY_METHODS.has(fname0));
          let argv = e.args;
          if (builtinCall && argv.some(a => a.kw)) { const sig0 = KWSIG[fname0] || []; const pos = argv.filter(a => !a.kw); const res = pos.slice(); argv.filter(a => a.kw).forEach(a => { const ix = sig0.indexOf(a.kw); if (ix >= 0) { while (res.length < ix) res.push({ v: { k: 'none' } }); res[ix] = a; } }); argv = res.map(a => ({ v: a.v, k: a.k })); }
          const A = argv.map(a => a.k === 'comp' ? E(a) : (a.kw ? a.kw + ': ' + E(a.v) : E(a.v))).join(', ');
          const f = e.f;
          if (f.k === 'name') {
            if (f.n === 'super') return 'base';
            if (f.n === 'isinstance' && e.args.length === 2) return '(' + E(e.args[0].v) + ' is ' + E(e.args[1].v) + ')';
            if (PY_BUILTINS.has(f.n)) return 'PY.' + (f.n === 'print' ? 'print' : f.n) + '(' + A + ')';
            if (CTOR_TYPES.has(f.n) && f.n !== 'Random' || userClasses.has(f.n)) return 'new ' + f.n + (/^(List|Dictionary|HashSet|Queue|Stack)$/.test(f.n) ? '<object>'.replace('<object>', f.n === 'Dictionary' ? '<object, object>' : '<object>') : '') + '(' + A + ')';
            return pascalIfUnity(f.n) + '(' + A + ')';
          }
          if (f.k === 'attr') {
            if (f.o.k === 'call' && f.o.f.k === 'name' && f.o.f.n === 'super') return f.n === '__init__' ? 'PY.noop()' : 'base.' + pascalIfUnity(f.n) + '(' + A + ')';
            if (PY_METHODS.has(f.n)) return E(f.o) + '.py_' + f.n + '(' + A + ')';
            return E(f.o) + '.' + pascalIfUnity(f.n) + '(' + A + ')';
          }
          return E(f) + '(' + A + ')';
        }
        case 'comp': {
          // [elt for x in it if c] → LINQ
          let code = null; const f0 = e.fors[0];
          const tgt = (t) => t.k === 'name' ? t.n : '(' + t.items.map(x => x.n).join(', ') + ')';
          const lam = (t, body) => t.k === 'name' ? '((' + t.n + ') => ' + body + ')' : '((__t) => { var ' + tgt(t) + ' = __t; return ' + body + '; })';
          code = 'PY.list(' + E(f0.it) + ')'; for (const c of f0.ifs) code += '.Where(' + lam(f0.tgt, 'PY.truth(' + E(c) + ')') + ')';
          if (e.fors.length > 1) err('Las comprensiones con varios "for" no están permitidas: usa ciclos normales', 0);
          if (e.dict) return 'PY.dict2(' + code + '.Select(' + lam(f0.tgt, '(' + E(e.key) + ', ' + E(e.elt) + ')') + '))';
          code += '.Select(' + lam(f0.tgt, E(e.elt)) + ')';
          return e.set ? 'PY.set(' + code + ')' : 'PY.list(' + code + ')';
        }
      }
      err('Esto todavía no se puede usar en Python: ' + e.k, 0);
    }
    function fstr(parts) {
      let out = '$"';
      for (const pt of parts) {
        if (!pt.f) { out += pt.v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\{/g, '{{').replace(/\}/g, '}}'); continue; }
        const v = pt.v; let k = 0;
        while (k < v.length) {
          const ch = v[k];
          if (ch === '{' && v[k + 1] === '{') { out += '{{'; k += 2; continue; }
          if (ch === '}' && v[k + 1] === '}') { out += '}}'; k += 2; continue; }
          if (ch === '{') {
            let d = 0, j = k + 1, inS = null; for (; j < v.length; j++) { const c2 = v[j]; if (inS) { if (c2 === inS) inS = null; continue; } if (c2 === '"' || c2 === "'") { inS = c2; continue; } if ('([{'.includes(c2)) d++; else if (')]'.includes(c2) || (c2 === '}' && d > 0)) d--; else if (c2 === '}' && d === 0) break; }
            let inner = v.slice(k + 1, j), spec = ''; const ci = (() => { let dd = 0, s2 = null; for (let x = 0; x < inner.length; x++) { const c3 = inner[x]; if (s2) { if (c3 === s2) s2 = null; continue; } if (c3 === '"' || c3 === "'") { s2 = c3; continue; } if ('([{'.includes(c3)) dd++; if (')]}'.includes(c3)) dd--; if (c3 === ':' && dd === 0) return x; } return -1; })();
            if (ci >= 0) { spec = inner.slice(ci + 1); inner = inner.slice(0, ci); }
            if (inner.endsWith('=')) { out += inner.replace(/"/g, '\\"'); inner = inner.slice(0, -1); }
            const sub = pyToCs(inner.trim(), file, { exprOnly: true, line: pt.line, classes: userClasses });
            const m = /^[<>^]?(\d*)(?:\.(\d+))?([fdeg%])?$/.exec(spec.replace(',', '')); let cs = '';
            if (spec) { if (m && m[3] === 'f') cs = ':F' + (m[2] || '6'); else if (m && m[3] === 'd') cs = m[1] ? ':D' + m[1] : ''; else if (m && m[3] === '%') cs = ':P' + (m[2] || '0'); else if (spec.includes(',')) cs = ':N0'; else if (m && m[2]) cs = ':F' + m[2]; }
            out += '{' + (cs ? sub : 'PY.str(' + sub + ')') + cs + '}'; k = j + 1; continue;
          }
          out += ch === '"' ? '\\"' : ch === '\\' ? '\\\\' : ch === '\n' ? '\\n' : ch; k++;
        }
      }
      return out + '"';
    }

    if (opts && opts.exprOnly) { const e0 = exprList(); if (pk().k !== 'NL' && pk().k !== 'EOF') err('Sobra algo en la expresión: ' + pk().v, pk().line); return E(e0); }
    // ---------- sentencias ----------
    const OUT = lines.map(() => ''); const put = (ln, txt) => { OUT[Math.max(0, ln - 1)] += txt; };
    function simpleEnd() { if (isOp(';')) { nx(); return; } if (pk().k === 'NL') { nx(); return; } if (pk().k === 'EOF' || pk().k === 'DEDENT') return; err('Sobra algo al final de la línea: ' + pk().v, pk().line); }
    function block() { // ':' + NL + INDENT … DEDENT   o   ':' sentencia en la misma línea
      eatOp(':'); let last = pk().line;
      if (pk().k !== 'NL') { last = simpleStmt(); return last; }
      nx(); if (pk().k !== 'INDENT') err('Después de ":" el bloque debe ir con sangría (espacios al principio)', pk().line);
      nx(); while (pk().k !== 'DEDENT' && pk().k !== 'EOF') { if (pk().k === 'NL') { nx(); continue; } last = stmt(); } if (pk().k === 'DEDENT') nx(); return last;
    }
    function declareLocal(n) { if (fnCtx && !fnCtx.params.has(n) && !fnCtx.locals.has(n)) { fnCtx.locals.add(n); } }
    function assignTarget(t, rhs) {
      if (t.k === 'name') { declareLocal(t.n); return t.n + ' = ' + rhs; }
      if (t.k === 'attr') { if (t.o.k === 'name' && t.o.n === 'self' && classCtx) classCtx.attrs.add(t.n); return E(t) + ' = ' + rhs; }
      if (t.k === 'index') return 'PY.setAt(' + E(t.o) + ', ' + E(t.i) + ', ' + rhs + ')';
      err('No se puede asignar a eso', 0);
    }
    function simpleStmt() {
      const t = pk(), L = t.line;
      if (t.k === 'NAME') switch (t.v) {
        case 'pass': nx(); simpleEnd(); return L;
        case 'break': case 'continue': nx(); put(L, t.v + '; '); simpleEnd(); return L;
        case 'return': nx(); if (pk().k === 'NL' || isOp(';')) { put(L, fnCtx && fnCtx.gen ? 'yield break; ' : 'return; '); } else { const e = exprList(); put(L, 'return ' + E(e) + '; '); } simpleEnd(); return L;
        case 'yield': nx(); if (pk().k === 'NL' || isOp(';')) put(L, 'yield return null; '); else { const e = expr(); put(L, 'yield return ' + E(e) + '; '); } simpleEnd(); return L;
        case 'raise': nx(); if (pk().k === 'NL') put(L, 'throw; '); else { const e = expr(); put(L, 'throw ' + (e.k === 'name' ? 'new ' + e.n + '()' : E(e)) + '; '); } simpleEnd(); return L;
        case 'import': case 'from': while (pk().k !== 'NL' && pk().k !== 'EOF') nx(); simpleEnd(); return L;
        case 'global': case 'nonlocal': nx(); while (pk().k === 'NAME' || isOp(',')) { const x = nx(); if (x.k === 'NAME' && fnCtx) fnCtx.globals.add(x.v); } simpleEnd(); return L;
        case 'del': { nx(); const tg = postfix(atom()); if (tg.k === 'index') put(L, 'PY.del(' + E(tg.o) + ', ' + E(tg.i) + '); '); simpleEnd(); return L; }
        case 'assert': { nx(); const c = expr(); let m = null; if (isOp(',')) { nx(); m = expr(); } put(L, 'if (!PY.truth(' + E(c) + ')) throw new Exception(' + (m ? 'PY.str(' + E(m) + ')' : '"assert falló"') + '); '); simpleEnd(); return L; }
      }
      // asignación o expresión
      const left = exprList();
      if (isOp(':') && left.k === 'name') { nx(); expr(); if (!isOp('=')) { declareLocal(left.n); simpleEnd(); return L; } } // x: int = 5
      if (isOp('=')) {
        const targets = [left]; let rhs; nx(); rhs = exprList(); while (isOp('=')) { nx(); targets.push(rhs); rhs = exprList(); }
        const R = E(rhs);
        for (const tg of targets) {
          if (tg.k === 'tuple') { const tmp = '__t' + (++tmpN); put(L, 'var ' + tmp + ' = PY.unpack(' + R + ', ' + tg.items.length + '); '); tg.items.forEach((x, k) => put(L, assignTarget(x, tmp + '[' + k + ']') + '; ')); }
          else put(L, assignTarget(tg, R) + '; ');
        }
        simpleEnd(); return L;
      }
      if (pk().k === 'OP' && /^(\+|-|\*|\/|\/\/|%|\*\*|&|\||\^|<<|>>)=$/.test(pk().v)) {
        const op = nx().v.slice(0, -1); const rhs = expr(); const node = { k: 'bin', op, a: left, b: rhs };
        put(L, assignTarget(left, E(node)) + '; '); simpleEnd(); return L;
      }
      if (left.k === 'str') { simpleEnd(); return L; } // texto suelto (docstring)
      put(L, E(left) + '; '); simpleEnd(); return L;
    }
    let tmpN = 0;
    function stmt() {
      const t = pk(), L = t.line;
      if (t.k === 'OP' && t.v === '@') { nx(); const d = name(); while (pk().k !== 'NL') nx(); nx(); const r = stmt(); if (d === 'staticmethod' && lastDef) lastDef.isStatic = true; return r; }
      if (t.k !== 'NAME') return simpleStmt();
      switch (t.v) {
        case 'if': { nx(); const c = expr(); put(L, 'if (PY.truth(' + E(c) + ')) { '); let last = block(); put(last, '} ');
          while (isKw('elif')) { const L2 = pk().line; nx(); const c2 = expr(); put(L2, 'else if (PY.truth(' + E(c2) + ')) { '); last = block(); put(last, '} '); }
          if (isKw('else')) { const L3 = pk().line; nx(); put(L3, 'else { '); last = block(); put(last, '} '); } return last; }
        case 'while': { nx(); const c = expr(); put(L, 'while (PY.truth(' + E(c) + ')) { '); const last = block(); put(last, '} '); if (isKw('else')) { nx(); const l2 = block(); return l2; } return last; }
        case 'for': {
          nx(); const tg = targetList(); if (!isKw('in')) err('Falta "in" en el for (for x in lista:)', L); nx(); const it = exprList();
          let head;
          if (it.k === 'call' && it.f.k === 'name' && it.f.n === 'range' && tg.k === 'name' && it.args.length >= 1 && it.args.length <= 3) {
            const a = it.args.map(x => E(x.v)); const [from, to, step] = a.length === 1 ? ['0.0', a[0], '1.0'] : [a[0], a[1], a[2] || '1.0'];
            const neg = it.args[2] && it.args[2].v.k === 'un' && it.args[2].v.op === '-';
            if (fnCtx) fnCtx.locals.delete(tg.n);
            head = 'for (var ' + tg.n + ' = ' + from + '; ' + tg.n + (neg ? ' > ' : ' < ') + to + '; ' + tg.n + ' += ' + step + ') { ';
          } else if (tg.k === 'name') { if (fnCtx) fnCtx.locals.delete(tg.n); head = 'foreach (var ' + tg.n + ' in PY.iter(' + E(it) + ')) { '; }
          else head = 'foreach (var (' + tg.items.map(x => x.n).join(', ') + ') in PY.iter(' + E(it) + ')) { ';
          put(L, head); const last = block(); put(last, '} '); if (isKw('else')) { nx(); return block(); } return last;
        }
        case 'try': {
          nx(); put(L, 'try { '); let last = block(); put(last, '} '); let any = false;
          while (isKw('except')) { any = true; const L2 = pk().line; nx(); let ty = 'Exception', nm = '__ex' + (++tmpN);
            if (!isOp(':')) { const te = expr(); ty = te.k === 'name' ? (te.n === 'ZeroDivisionError' ? 'DivideByZeroException' : te.n === 'KeyError' ? 'KeyNotFoundException' : te.n === 'IndexError' ? 'IndexOutOfRangeException' : te.n === 'ValueError' ? 'FormatException' : /^(TypeError|AttributeError)$/.test(te.n) ? 'NullReferenceException' : te.n === 'BaseException' ? 'Exception' : te.n) : 'Exception'; if (isKw('as')) { nx(); nm = name(); } }
            put(L2, 'catch (' + ty + ' ' + nm + ') { '); last = block(); put(last, '} '); }
          if (isKw('else')) { nx(); last = block(); }
          if (isKw('finally')) { const L3 = pk().line; nx(); put(L3, 'finally { '); last = block(); put(last, '} '); any = true; }
          if (!any) err('Al "try" le falta un "except" o un "finally"', L);
          return last;
        }
        case 'with': { nx(); while (!isOp(':')) nx(); const last = block(); return last; }
        case 'def': return defStmt();
        case 'class': return classStmt();
      }
      return simpleStmt();
    }
    let lastDef = null;
    function bodyHas(fromP, toP, pred) { for (let k = fromP; k < toP; k++) if (pred(toks[k], k)) return true; return false; }
    function defStmt() {
      const L = pk().line; nx(); const fname = name(); eatOp('(');
      const ps = []; while (!isOp(')')) { if (isOp('*') || isOp('**')) { nx(); } const pn = name(); let def = null; if (isOp(':')) { nx(); expr(); } if (isOp('=')) { nx(); def = expr(); } ps.push({ n: pn, def }); if (!isOp(',')) break; nx(); }
      eatOp(')'); if (isOp('->')) { nx(); expr(); }
      if (!classCtx) err('En Forja el código Python va dentro de una clase. Pon tus funciones dentro de "class MiScript(MonoBehaviour):"', L);
      // ¿tiene yield? ¿devuelve algo? (se mira hasta el final del bloque)
      let k = p + 1, d = 0, gen = false, ret = false;
      if (toks[k] && toks[k].k === 'NL') { k++; if (toks[k].k === 'INDENT') { d = 1; k++; for (; k < toks.length && d > 0; k++) { const tk = toks[k]; if (tk.k === 'INDENT') d++; else if (tk.k === 'DEDENT') d--; else if (tk.k === 'NAME' && tk.v === 'yield') gen = true; else if (tk.k === 'NAME' && tk.v === 'return' && toks[k + 1] && toks[k + 1].k !== 'NL') ret = true; else if (tk.k === 'NAME' && (tk.v === 'def' || tk.v === 'lambda')) { /* anidadas: se ignoran */ } } } }
      const isInit = fname === '__init__';
      const self = ps.length && ps[0].n === 'self'; const real = self ? ps.slice(1) : ps;
      const prev = fnCtx; fnCtx = { params: new Set(real.map(x => x.n)), locals: new Set(), globals: new Set(), gen, line: L };
      const head = (isInit ? 'public ' + classCtx.name : 'public ' + (self ? '' : 'static ') + (gen ? 'IEnumerator' : ret ? 'object' : 'void') + ' ' + fname) + '(' + real.map(x => 'object ' + x.n + (x.def ? ' = ' + E(x.def) : '')).join(', ') + ') { ';
      const mark = OUT[L - 1].length; put(L, head); const hoistAt = OUT[L - 1].length;
      lastDef = { isStatic: false };
      const last = block();
      // variables locales: se declaran al principio (en Python existen en toda la función)
      const locals = [...fnCtx.locals].filter(n => !fnCtx.globals.has(n));
      if (locals.length) OUT[L - 1] = OUT[L - 1].slice(0, hoistAt) + 'object ' + locals.map(n => n + ' = null').join(', ') + '; ' + OUT[L - 1].slice(hoistAt);
      if (gen && OUT.slice(L - 1, last).join('').indexOf('yield') < 0) put(last, 'yield break; ');
      put(last, '} ');
      fnCtx = prev; return last;
    }
    function classStmt() {
      const L = pk().line; nx(); const cname = name(); let bases = [];
      if (isOp('(')) { nx(); while (!isOp(')')) { const b = expr(); if (b.k === 'name' && b.n !== 'object') bases.push(b.n); else if (b.k === 'attr') bases.push(b.n); if (!isOp(',')) break; nx(); } eatOp(')'); }
      const prev = classCtx; classCtx = { name: cname, attrs: new Set(), fields: new Set() };
      put(L, 'public class ' + cname + (bases.length ? ' : ' + bases.join(', ') : '') + ' { ');
      const headIdx = L - 1, headLen = OUT[headIdx].length;
      // cuerpo de la clase: campos (x = 5) y métodos
      eatOp(':'); let last = L;
      if (pk().k === 'NL') { nx(); if (pk().k !== 'INDENT') err('El cuerpo de la clase debe ir con sangría', pk().line); nx();
        while (pk().k !== 'DEDENT' && pk().k !== 'EOF') {
          const t = pk();
          if (t.k === 'NL') { nx(); continue; }
          if (t.k === 'NAME' && (t.v === 'def' || t.v === 'class') || (t.k === 'OP' && t.v === '@')) { last = stmt(); continue; }
          if (t.k === 'NAME' && t.v === 'pass') { nx(); simpleEnd(); last = t.line; continue; }
          if (t.k === 'STR') { nx(); simpleEnd(); last = t.line; continue; }
          // campo: nombre = valor   o   nombre: tipo = valor
          const fl = t.line; const fn = name(); let ty = null; if (isOp(':')) { nx(); const te = expr(); ty = te.k === 'name' ? te.n : null; }
          let init = null; if (isOp('=')) { nx(); init = expr(); }
          const csT = ty === 'int' || ty === 'float' ? 'float' : ty === 'str' ? 'string' : ty === 'bool' ? 'bool' : init && init.k === 'num' ? 'float' : init && (init.k === 'str' || init.k === 'fstr') ? 'string' : init && init.k === 'bool' ? 'bool' : 'object';
          classCtx.fields.add(fn); put(fl, 'public ' + csT + ' ' + fn + (init ? ' = ' + E(init) : '') + '; '); simpleEnd(); last = fl;
        }
        if (pk().k === 'DEDENT') nx(); }
      else { simpleStmt(); }
      // atributos self.x que no se declararon como campos
      const extra = [...classCtx.attrs].filter(a => !classCtx.fields.has(a));
      if (extra.length) OUT[headIdx] = OUT[headIdx].slice(0, headLen) + extra.map(a => 'public object ' + a + '; ').join('') + OUT[headIdx].slice(headLen);
      put(last, '} '); classCtx = prev; return last;
    }
    while (pk().k !== 'EOF') {
      const t = pk();
      if (t.k === 'NL') { nx(); continue; }
      if (t.k === 'NAME' && (t.v === 'import' || t.v === 'from')) { simpleStmt(); continue; }
      if (t.k === 'NAME' && t.v === 'class') { stmt(); continue; }
      if (t.k === 'OP' && t.v === '@') { stmt(); continue; }
      if (t.k === 'STR') { nx(); continue; }
      if (t.k === 'INDENT') err('Esta línea tiene sangría de más (espacios al principio)', t.line);
      err('En Forja el código Python va dentro de una clase:\nclass MiScript(MonoBehaviour):\n    def Update(self):\n        ...', t.line);
    }
    return 'using UnityEngine; ' + OUT.join('\n');
  }
  // ======================================================================
  //  JAVA y C++ → C# (interno): se reescriben los tokens sin mover las líneas
  // ======================================================================
  function cTokens(src) {
    const T = []; let i = 0, line = 1; const n = src.length;
    while (i < n) {
      const c = src[i], st = i;
      if (c === '\n' || c === ' ' || c === '\t' || c === '\r') { while (i < n && /[ \t\r\n]/.test(src[i])) { if (src[i] === '\n') line++; i++; } T.push({ k: 'ws', v: src.slice(st, i) }); continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; T.push({ k: 'cm', v: src.slice(st, i) }); continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; T.push({ k: 'cm', v: src.slice(st, i) }); continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; T.push({ k: 'pp', v: src.slice(st, i), line }); continue; }
      if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') i++; i++; } i++; T.push({ k: c === '"' ? 'str' : 'chr', v: src.slice(st, i), line }); continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) { while (i < n && /[0-9a-zA-Z_.]/.test(src[i])) { if ((src[i] === 'e' || src[i] === 'E') && (src[i + 1] === '-' || src[i + 1] === '+')) i++; i++; } T.push({ k: 'num', v: src.slice(st, i), line }); continue; }
      if (/[A-Za-z_À-￿@$]/.test(c)) { i++; while (i < n && /[\wÀ-￿]/.test(src[i])) i++; T.push({ k: 'id', v: src.slice(st, i), line }); continue; }
      const ops = ['>>>=', '<<=', '>>=', '->', '::', '++', '--', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<'];
      const op = ops.find(o => src.startsWith(o, i)) || c; i += op.length; T.push({ k: 'op', v: op, line });
    }
    return T;
  }
  // ayudantes para recorrer solo los tokens que importan
  function sig(T) { const S = []; T.forEach((t, k) => { if (t.k !== 'ws' && t.k !== 'cm') S.push(k); }); return S; }
  const JAVA_TYPES = Object.assign(Object.create(null), { boolean: 'bool', String: 'string', Integer: 'int', Long: 'long', Short: 'int', Byte: 'int', Double: 'double', Float: 'float', Boolean: 'bool', Character: 'char', Object: 'object', ArrayList: 'List', LinkedList: 'List', Vector: 'List', HashMap: 'Dictionary', TreeMap: 'Dictionary', LinkedHashMap: 'Dictionary', Map: 'Dictionary', HashSet: 'HashSet', TreeSet: 'HashSet', LinkedHashSet: 'HashSet', Set: 'HashSet', ArrayDeque: 'Queue', Deque: 'Queue', Collection: 'List', Iterable: 'List' });
  const JAVA_METHODS = Object.assign(Object.create(null), { size: 'j_size', get: 'j_get', set: 'j_set', put: 'j_put', remove: 'j_remove', isEmpty: 'j_isEmpty', keySet: 'j_keySet', values: 'j_values', entrySet: 'j_entrySet', getKey: 'j_getKey', getValue: 'j_getValue', add: 'Add', addAll: 'AddRange', contains: 'Contains', containsKey: 'ContainsKey', containsValue: 'ContainsValue', clear: 'Clear', equals: 'Equals', equalsIgnoreCase: 'j_equalsIgnoreCase', compareTo: 'CompareTo', replace: 'Replace', replaceAll: 'j_replaceAll', push: 'Push', pop: 'j_pop', peek: 'j_peek', offer: 'Enqueue', poll: 'j_poll', getOrDefault: 'GetValueOrDefault', putIfAbsent: 'TryAdd', toString: 'ToString', hashCode: 'GetHashCode', forEach: 'ForEach', sort: 'j_sort', toArray: 'ToArray', stream: 'j_stream', join: 'j_join', isBlank: 'j_isBlank', repeat: 'j_repeat', lastIndexOf: 'LastIndexOf', strip: 'Trim', chars: 'ToCharArray', toCharArray: 'ToCharArray', first: 'j_first', last: 'j_last', getFirst: 'j_first', getLast: 'j_last', removeFirst: 'j_removeFirst', removeLast: 'j_removeLast', addFirst: 'j_addFirst', addLast: 'Add', append: 'Append' });
  const CPP_TYPES = Object.assign(Object.create(null), { vector: 'List', list: 'List', deque: 'List', map: 'Dictionary', unordered_map: 'Dictionary', set: 'HashSet', unordered_set: 'HashSet', queue: 'Queue', stack: 'Stack', string: 'string', auto: 'var', nullptr: 'null', NULL: 'null', size_t: 'int', unsigned: '', signed: '', 'int32_t': 'int', 'int64_t': 'long', 'uint32_t': 'int', 'uint8_t': 'int' });
  const CPP_METHODS = Object.assign(Object.create(null), { push_back: 'Add', emplace_back: 'Add', pop_back: 'j_popBack', size: 'j_size', length: 'j_size', empty: 'j_isEmpty', at: 'j_get', insert: 'j_insert', erase: 'j_remove', clear: 'Clear', count: 'j_count', find: 'j_find', front: 'j_first', back: 'j_last', push: 'j_push', pop: 'j_pop', top: 'j_peek', substr: 'Substring', c_str: 'ToString', append: 'j_append', begin: 'j_begin', end: 'j_end' });
  const CPP_FUNCS = Object.assign(Object.create(null), { max: 'Mathf.Max', min: 'Mathf.Min', abs: 'Mathf.Abs', fabs: 'Mathf.Abs', sqrt: 'Mathf.Sqrt', pow: 'Mathf.Pow', sin: 'Mathf.Sin', cos: 'Mathf.Cos', tan: 'Mathf.Tan', atan2: 'Mathf.Atan2', floor: 'Mathf.Floor', ceil: 'Mathf.Ceil', round: 'Mathf.Round', clamp: 'Mathf.Clamp', to_string: 'Convert.ToString', stoi: 'int.Parse', stof: 'float.Parse', stod: 'double.Parse', rand: 'CPP.rand', srand: 'CPP.srand', swap: 'CPP.swap', printf: 'CPP.printf', sort: 'CPP.sort', reverse: 'CPP.reverse', make_pair: 'CPP.pair', getline: 'CPP.noop' });

  function javaToCs(src, file) {
    const T = cTokens(src); const S = sig(T); const at = (k) => T[S[k]] || { k: 'eof', v: '' }; const setv = (k, v) => { T[S[k]].v = v; };
    const err = (m, k) => { throw new CSError(m, at(k).line || 0, 0, file); };
    for (let k = 0; k < S.length; k++) {
      const t = at(k);
      if (t.k === 'id' && (t.v === 'package' || t.v === 'import')) { for (; k < S.length && at(k).v !== ';'; k++) setv(k, ''); if (k < S.length) setv(k, ''); continue; }
      if (t.k === 'id' && t.v[0] === '@') { setv(k, ''); if (at(k + 1).v === '(') { let d = 0; for (k = k + 1; k < S.length; k++) { if (at(k).v === '(') d++; if (at(k).v === ')') d--; setv(k, ''); if (d === 0) break; } } continue; }
      if (t.k === 'id' && t.v === 'extends') { setv(k, ':'); continue; }
      if (t.k === 'id' && t.v === 'implements') { let back = k - 1, hasBase = false; while (back >= 0 && at(back).v !== 'class' && at(back).v !== '{' && at(back).v !== ';') { if (at(back).v === ':') hasBase = true; back--; } setv(k, hasBase ? ',' : ':'); continue; }
      if (t.k === 'id' && t.v === 'throws') { for (; k < S.length && at(k).v !== '{' && at(k).v !== ';'; k++) setv(k, ''); k--; continue; }
      if (t.k === 'id' && (t.v === 'final' || t.v === 'synchronized' || t.v === 'transient' || t.v === 'native' || t.v === 'strictfp' || t.v === 'default' && at(k + 1).k === 'id')) { setv(k, ''); continue; }
      if (t.k === 'id' && t.v === 'instanceof') { setv(k, 'is'); continue; }
      if (t.k === 'op' && t.v === '->') { setv(k, '=>'); continue; }
      if (t.k === 'op' && t.v === '::') { setv(k, '.'); continue; }
      if (t.k === 'op' && t.v === '>>>=') { setv(k, '>>='); continue; }
      if (t.k === 'op' && t.v === '<' && at(k + 1).v === '>') { setv(k, '<object'); continue; } // new ArrayList<>()
      if (t.k === 'id' && t.v === 'Map' && at(k + 1).v === '.' && at(k + 2).v === 'Entry') { setv(k, ''); setv(k + 1, ''); setv(k + 2, 'KeyValuePair'); k += 2; continue; }
      // for (Tipo x : lista)  →  foreach (Tipo x in lista)
      if (t.k === 'id' && t.v === 'for' && at(k + 1).v === '(') { let d = 0, colon = -1, semi = false; for (let j = k + 1; j < S.length; j++) { const v = at(j).v; if (v === '(') d++; else if (v === ')') { d--; if (d === 0) break; } else if (v === ';' && d === 1) semi = true; else if (v === ':' && d === 1 && colon < 0 && at(j - 1).v !== '?') colon = j; } if (colon > 0 && !semi) { setv(k, 'foreach'); setv(colon, 'in'); } continue; }
      // System.out.println(…)
      if (t.v === 'System' && at(k + 1).v === '.' && (at(k + 2).v === 'out' || at(k + 2).v === 'err') && at(k + 3).v === '.') { const err2 = at(k + 2).v === 'err'; const m = at(k + 4).v; setv(k, ''); setv(k + 1, ''); setv(k + 2, ''); setv(k + 3, ''); setv(k + 4, m === 'printf' || m === 'format' ? 'JAVA.printf' : err2 ? 'Debug.LogError' : 'Debug.Log'); k += 4; continue; }
      if (t.k === 'id' && at(k + 1).v === '.' && at(k + 2).v === 'class') { setv(k + 1, ''); setv(k + 2, ''); setv(k, 'typeof(' + t.v + ')'); k += 2; continue; }
      // métodos con nombre de Java
      if (t.k === 'id' && at(k - 1).v === '.' && at(k + 1).v === '(') {
        if (t.v === 'length' && at(k + 2).v === ')') { setv(k, 'Length'); setv(k + 1, ''); setv(k + 2, ''); k += 2; continue; }
        if (JAVA_METHODS[t.v] && !/^(Arrays|Collections|JMath|Math|Integer|int|string|String|Double|double|Float|float|Character|char|Objects|Thread|System|Long|long)$/.test(at(k - 2).v)) { setv(k, JAVA_METHODS[t.v]); continue; }
        const P = pascalIfUnity(t.v); if (P !== t.v) setv(k, P); continue;
      }
      if (t.k === 'id' && at(k - 1).v !== '.' && at(k + 1).v === '(' && at(k - 1).v !== 'new') { const P = pascalIfUnity(t.v); if (P !== t.v && !/^(void|int|float|double|bool|boolean|String|public|private|protected|static)$/.test(at(k - 1).v)) setv(k, P); }
      if (t.k === 'id' && JAVA_TYPES[t.v] !== undefined && at(k - 1).v !== '.') { if ((t.v === 'Set' || t.v === 'Map' || t.v === 'Vector') && at(k + 1).v !== '<') continue; setv(k, JAVA_TYPES[t.v]); continue; }
      if (t.k === 'id' && t.v === 'Math' && at(k + 1).v === '.') { setv(k, 'JMath'); continue; }
      if (t.k === 'id' && t.v === 'var' ) continue;
    }
    return 'using UnityEngine; ' + T.map(t => t.v).join('');
  }

  function cppToCs(src, file) {
    const T = cTokens(src); const S = sig(T); const at = (k) => T[S[k]] || { k: 'eof', v: '' }; const setv = (k, v) => { T[S[k]].v = v; };
    const err = (m, k) => { throw new CSError(m, at(k).line || 0, 0, file); };
    const TYPE_WORDS = new Set(['int', 'float', 'double', 'bool', 'char', 'void', 'long', 'short', 'string', 'auto', 'var', 'object']);
    let classDepth = []; const cppClasses = new Set(); for (let k = 0; k + 1 < S.length; k++) if ((at(k).v === 'class' || at(k).v === 'struct') && at(k + 1).k === 'id') cppClasses.add(at(k + 1).v);
    for (const k0 of T.keys()) if (T[k0].k === 'pp') T[k0].v = ''; // #include, #define…
    for (let k = 0; k < S.length; k++) {
      const t = at(k);
      if (t.k === 'pp') continue;
      if (t.k === 'id' && t.v === 'using' && (at(k + 1).v === 'namespace' || at(k + 1).v === 'std')) { for (; k < S.length && at(k).v !== ';'; k++) setv(k, ''); setv(k, ''); continue; }
      if (t.k === 'id' && t.v === 'std' && at(k + 1).v === '::') { setv(k, ''); setv(k + 1, ''); k++; continue; }
      if (t.k === 'id' && (t.v === 'public' || t.v === 'private' || t.v === 'protected') && at(k + 1).v === ':' ) { setv(k, ''); setv(k + 1, ''); k++; continue; }
      if (t.k === 'id' && (t.v === 'public' || t.v === 'private' || t.v === 'protected') && (at(k - 1).v === ':' || at(k - 1).v === ',') ) { setv(k, ''); continue; } // class X : public Base
      if (t.k === 'id' && (t.v === 'virtual' || t.v === 'override' || t.v === 'const' || t.v === 'constexpr' || t.v === 'inline' || t.v === 'explicit' || t.v === 'mutable' || t.v === 'noexcept' || t.v === 'final' || t.v === 'friend' || t.v === 'typename' || t.v === 'struct' && at(k + 2).v !== '{' && at(k + 2).v !== ':' && at(k + 1).k === 'id' && at(k - 1).v !== 'enum')) { if (t.v !== 'struct') setv(k, ''); else setv(k, ''); continue; }
      if (t.k === 'id' && t.v === 'delete') { for (; k < S.length && at(k).v !== ';'; k++) setv(k, ''); setv(k, ''); continue; }
      if (t.k === 'id' && t.v === 'template') { setv(k, ''); if (at(k + 1).v === '<') { let d = 0; for (k = k + 1; k < S.length; k++) { if (at(k).v === '<') d++; if (at(k).v === '>') d--; setv(k, ''); if (d === 0) break; } } continue; }
      if (t.k === 'op' && t.v === '->') { setv(k, '.'); continue; }
      if (t.k === 'op' && t.v === '::') { setv(k, '.'); continue; }
      if (t.k === 'id' && t.v === 'long' && at(k + 1).v === 'long') { setv(k, ''); continue; }
      if (t.k === 'id' && CPP_TYPES[t.v] !== undefined && at(k - 1).v !== '.') { if ((t.v === 'set' || t.v === 'map' || t.v === 'list' || t.v === 'queue' || t.v === 'stack') && at(k + 1).v !== '<') continue; setv(k, CPP_TYPES[t.v]); continue; }
      // cout << a << b << endl;   →   Debug.Log("" + a + b);
      if (t.k === 'id' && (t.v === 'cout' || t.v === 'cerr') && at(k + 1).v === '<<') {
        setv(k, t.v === 'cerr' ? 'Debug.LogError("" + (' : 'Debug.Log("" + ('); let j = k + 1, first = true, d = 0;
        for (; j < S.length && at(j).v !== ';'; j++) { const v = at(j).v; if (v === '(' || v === '[') d++; else if (v === ')' || v === ']') d--; else if (v === '<<' && d === 0) { setv(j, first ? '' : ') + ('); first = false; } else if (v === 'endl') setv(j, '""'); }
        if (j < S.length) setv(j, '));'); continue;
      }
      // for (auto& x : v)  →  foreach (var x in v)
      if (t.k === 'id' && t.v === 'for' && at(k + 1).v === '(') { let d = 0, colon = -1, semi = false; for (let j = k + 1; j < S.length; j++) { const v = at(j).v; if (v === '(') d++; else if (v === ')') { d--; if (d === 0) break; } else if (v === ';' && d === 1) semi = true; else if (v === ':' && d === 1 && colon < 0 && at(j - 1).v !== '?') colon = j; } if (colon > 0 && !semi) { setv(k, 'foreach'); setv(colon, 'in'); } continue; }
      // punteros y referencias en declaraciones:  Tipo* nombre   /   Tipo& nombre
      if (t.k === 'op' && (t.v === '*' || t.v === '&' || t.v === '&&') && at(k + 1).k === 'id') {
        const prev = at(k - 1), pp = at(k - 2);
        const typeLike = (prev.k === 'id' && (TYPE_WORDS.has(prev.v) || /^[A-Z]/.test(prev.v) || CPP_TYPES[prev.v] !== undefined)) || prev.v === '>' || prev.v === 'List' || prev.v === 'Dictionary';
        const declCtx = ['(', ',', ';', '{', '}', ')', '', 'static', 'public', 'private'].includes(pp.v) || pp.k === 'eof' || prev.v === '>' || TYPE_WORDS.has(prev.v);
        if (typeLike && declCtx) { setv(k, ''); continue; }
      }
      if (t.k === 'op' && t.v === '&' && (at(k + 1).v === ')' || at(k + 1).v === ',')) { setv(k, ''); continue; }
      // métodos de la biblioteca estándar
      if (t.k === 'id' && at(k - 1).v === '.' && at(k + 1).v === '(') { if (CPP_METHODS[t.v]) setv(k, CPP_METHODS[t.v]); continue; }
      if (t.k === 'id' && at(k - 1).v !== '.' && at(k + 1).v === '(' && CPP_FUNCS[t.v] && !TYPE_WORDS.has(at(k - 1).v)) { setv(k, CPP_FUNCS[t.v]); continue; }
      if (t.k === 'id' && t.v === 'M_PI') { setv(k, 'Mathf.PI'); continue; }
      // Vector2(1, 2) sin new (en C++ se crea por valor)
      if (t.k === 'id' && (CTOR_TYPES.has(t.v) || cppClasses.has(t.v)) && at(k + 1).v === '(' && at(k - 1).v !== 'new' && at(k - 1).v !== '.' && at(k - 1).k !== 'id' && at(k - 1).v !== '~') { setv(k, 'new ' + t.v); continue; }
      if (t.k === 'id' && t.v === 'pair' && at(k + 1).v === '<') { setv(k, 'KeyValuePair'); continue; }
      if (t.k === 'op' && t.v === ';' && at(k - 1).v === '}') { // };  al final de una clase
        let d = 0, j = k - 1; for (; j >= 0; j--) { if (at(j).v === '}') d++; else if (at(j).v === '{') { d--; if (d === 0) break; } }
        let h = j - 1; while (h >= 0 && at(h).v !== ';' && at(h).v !== '}' && at(h).v !== '{' && at(h).v !== 'class' && at(h).v !== 'struct' && at(h).v !== 'enum') h--;
        if (h >= 0 && (at(h).v === 'class' || at(h).v === 'struct' || at(h).v === 'enum')) setv(k, '');
        continue;
      }
      if (t.k === 'num' && /[uUlL]+$/.test(t.v) && !/^0[xX]/.test(t.v)) { setv(k, t.v.replace(/[uUlL]+$/, '')); continue; }
    }
    for (let k = 0; k < S.length; k++) {
      const t = at(k);
      // vector<int> lista;   →   List<int> lista = new List<int>();
      if (t.k === 'id' && /^(List|Dictionary|HashSet|Queue|Stack)$/.test(T[S[k]].v) && at(k + 1).v === '<' && (['{', '}', ';', ''].includes(at(k - 1).v.trim()) || at(k - 1).v.trim().endsWith(';'))) {
        let d = 0, j = k + 1; for (; j < S.length; j++) { if (at(j).v === '<') d++; else if (at(j).v === '>') { d--; if (d === 0) break; } else if (at(j).v === '>>') { d -= 2; if (d <= 0) break; } }
        if (at(j + 1).k === 'id' && at(j + 2).v === ';') { const ty = S.slice(k, j + 1).map(x => T[x].v).join(''); T[S[j + 2]].v = ' = new ' + ty + '();'; }
      }
    }
    // funciones de miembro escritas fuera de la clase:  void Jugador::Update() { }
    const out = T.map(t => t.v).join('');
    if (/\b[A-Z]\w*\s*\.\s*\w+\s*\([^;{]*\)\s*\{/.test(out) && /^[\t ]*(?:void|int|float|bool|double|string|var|[A-Z]\w*)\s+[A-Z]\w*\s*\.\s*\w+\s*\(/m.test(out)) {
      const m = /^[\t ]*(?:void|int|float|bool|double|string|var|[A-Z]\w*)\s+[A-Z]\w*\s*\.\s*\w+\s*\(/m.exec(out); const ln = out.slice(0, m.index).split('\n').length;
      throw new CSError('En Forja los métodos se escriben dentro de la clase (no como Clase::Metodo fuera de ella)', ln, 0, file);
    }
    return 'using UnityEngine; ' + out;
  }
  const LANGS = { cs: (s) => s, py: pyToCs, java: javaToCs, cpp: cppToCs };
  function translate(f) { const lang = f.lang || (/\.py$/.test(f.name) ? 'py' : /\.java$/.test(f.name) ? 'java' : /\.(cpp|cc|hpp|h)$/.test(f.name) ? 'cpp' : 'cs'); if (lang === 'cs') return f.code; return LANGS[lang](f.code, f.name); }
  function compile(files) {   // files: [{name, code}]
    const units = []; const errors = [];
    files.forEach((f, fi) => { try { const u = parseFile(translate(f), f.name); u.fi = fi; units.push(u); } catch (e) { if (e instanceof CSError) errors.push({ file: f.name, line: e.line, col: e.col, msg: e.message }); else errors.push({ file: f.name, line: 0, msg: String(e && e.message || e) }); } });
    if (errors.length) return { errors };
    // ---- tabla de clases ----
    const CL = Object.create(null), ENUMS = Object.create(null);
    const addType = (t, fi, outer) => {
      if (t.k === 'enum') { ENUMS[t.name] = t; t.fi = fi; t.outer = outer; return; }
      if (t.k === 'delegate') return;
      if (CL[t.name]) throw new CSError('La clase ' + t.name + ' está repetida', t.line, 0, files[fi].name);
      const info = { name: t.name, node: t, fi, kind: t.kind, outer, members: new Map(), base: null, ifaces: [], libBase: null };
      for (const b of t.bases) { info.ifaces.push(b.name); }
      CL[t.name] = info;
      for (const m of t.members) if (m.k === 'class' || m.k === 'enum' || m.k === 'delegate') addType(m, fi, t.name);
    };
    try { for (const u of units) for (const t of u.types) addType(t, u.fi, null); } catch (e) { return { errors: [{ file: e.file, line: e.line, msg: e.message }] }; }
    for (const k in CL) { const c = CL[k]; const bs = c.node.bases.map(b => b.name);
      const first = bs[0]; if (first && (CL[first] && CL[first].kind !== 'interface')) { c.base = first; c.ifaces = bs.slice(1); } else if (first && LIB_BASE.has(first)) { c.libBase = first; c.ifaces = bs.slice(1); }
      for (const m of c.node.members) {
        if (m.k === 'field' || m.k === 'prop') c.members.set(m.name, { kind: m.k, isStatic: m.mods.has('static') || m.mods.has('const'), type: m.type, node: m, event: m.event });
        if (m.k === 'method') { const ex = c.members.get(m.name); if (ex && ex.kind === 'method') ex.over.push(m); else c.members.set(m.name, { kind: 'method', isStatic: m.mods.has('static'), type: m.type, over: [m], node: m }); }
      }
    }
    const isMB = (n) => { for (let c = CL[n], g = 0; c && g < 50; c = CL[c.base], g++) { if (c.libBase && /MonoBehaviour|Behaviour|Component/.test(c.libBase)) return true; if (!c.base) return false; } return false; };
    const findMember = (cn, name) => { for (let c = CL[cn], g = 0; c && g < 50; c = CL[c.base], g++) { const m = c.members.get(name); if (m) return Object.assign({ owner: c.name }, m); } return null; };
    const isStructT = (t) => !!t && (STRUCT_LIB.has(t) || (CL[t] && CL[t].kind === 'struct'));
    const out = []; const statics = []; let tmpN = 0;
    const E = (msg, n, fi) => { throw new CSError(msg, n && n.line || 0, 0, files[fi] ? files[fi].name : ''); };
    let FI = 0;

    // ---------- tipos (lo justo para enteros, textos y estructuras) ----------
    function tName(t) { if (!t) return null; if (t.name === 'Array') return (tName(t.args[0]) || 'object') + '[]'; if (t.name === 'List' || t.name === 'Dictionary' || t.name === 'HashSet' || t.name === 'Queue' || t.name === 'Stack') return t.name + '<' + t.args.map(tName).join(',') + '>'; return t.name; }
    const isInt = (t) => !!t && INT_T.has(t);
    const isNum = (t) => !!t && (NUM_T.has(t) || !!ENUMS[t]);
    const elemOf = (t) => { if (!t) return null; if (t.endsWith('[]')) return t.slice(0, -2); const m = /^(List|HashSet|Queue|Stack)<(.*)>$/.exec(t); if (m) return m[2]; return null; };
    function tyOf(e, F) {
      if (!e) return null;
      switch (e.k) {
        case 'num': return e.int ? 'int' : (e.ftype === 'float' ? 'float' : 'double');
        case 'str': case 'interp': return 'string';
        case 'char': return 'char';
        case 'bool': return 'bool';
        case 'paren': return tyOf(e.e, F);
        case 'cast': return tName(e.type);
        case 'name': { const l = lookupLocal(F, e.name); if (l !== undefined) return l; if (F && F.cls) { const m = findMember(F.cls, e.name); if (m && m.kind !== 'method') return tName(m.type); } if (ENUMS[e.name] || CL[e.name]) return null; return null; }
        case 'this': return F && F.cls;
        case 'member': {
          if (e.name === 'Length' || e.name === 'Count') return 'int';
          if (e.o.k === 'name' && ENUMS[e.o.name]) return e.o.name;
          if (e.o.k === 'typeName' || (e.o.k === 'name' && /^(int|Int32)$/.test(e.o.name))) { if (/MaxValue|MinValue/.test(e.name)) return e.o.name; }
          const ot = tyOf(e.o, F); if (ot && CL[ot]) { const m = findMember(ot, e.name); if (m && m.kind !== 'method') return tName(m.type); }
          if (e.o.k === 'name' && CL[e.o.name]) { const m = findMember(e.o.name, e.name); if (m && m.kind !== 'method') return tName(m.type); }
          if (/^(x|y|z|magnitude|sqrMagnitude|r|g|b|a)$/.test(e.name) && ot && STRUCT_LIB.has(ot)) return /Int$/.test(ot) ? 'int' : 'float';
          if (/^(position|velocity|localScale|up|right|forward|normalized|zero|one|left|down)$/.test(e.name)) return /Vector2/.test(ot || '') ? 'Vector2' : (e.name === 'velocity' ? 'Vector2' : 'Vector3');
          if (e.name === 'deltaTime' || e.name === 'time') return 'float';
          return null;
        }
        case 'index': { const ot = tyOf(e.o, F); if (ot === 'string') return 'char'; const el = elemOf(ot); if (el) return el; const m = /^Dictionary<[^,]*,(.*)>$/.exec(ot || ''); if (m) return m[1]; return null; }
        case 'call': {
          const f = e.f;
          if (f.k === 'member') {
            if (f.o.k === 'name' && (f.o.name === 'Mathf' || f.o.name === 'Math') && /^(RoundToInt|FloorToInt|CeilToInt|Sign)$/.test(f.name)) return f.name === 'Sign' && f.o.name === 'Mathf' ? 'float' : 'int';
            if (f.o.k === 'name' && f.o.name === 'Mathf') return 'float';
            if (f.o.k === 'name' && f.o.name === 'Random' && f.name === 'Range') return isInt(tyOf(e.args[0], F)) && isInt(tyOf(e.args[1], F)) ? 'int' : 'float';
            if ((f.o.k === 'typeName' || f.o.k === 'name') && /^(int|Int32|long)$/.test(f.o.name) && f.name === 'Parse') return 'int';
            if ((f.o.k === 'typeName' || f.o.k === 'name') && /^(float|double|Single)$/.test(f.o.name) && f.name === 'Parse') return 'float';
            if (/^(ToString|ToUpper|ToLower|Trim|Substring|Replace|Join|Format|PadLeft|PadRight|ToUpperInvariant|ToLowerInvariant|Insert|Remove|Concat)$/.test(f.name) && (f.name !== 'Remove' || tyOf(f.o, F) === 'string')) return 'string';
            if (/^(IndexOf|LastIndexOf|Count|FindIndex|CompareTo|GetHashCode|RoundToInt|Next|GetLength|ToInt32|BinarySearch)$/.test(f.name)) return 'int';
            if (/^(Contains|StartsWith|EndsWith|Any|All|ContainsKey|Remove|Equals|IsNullOrEmpty|TryGetValue|Exists|CompareTag|HasKey|GetKey|GetKeyDown|GetKeyUp|GetButton|GetButtonDown|GetMouseButton|GetMouseButtonDown)$/.test(f.name)) return 'bool';
            const ot = f.o.k === 'name' && CL[f.o.name] ? f.o.name : tyOf(f.o, F);
            if (ot && CL[ot]) { const m = findMember(ot, f.name); if (m && m.kind === 'method') return tName(m.over[0].type); }
            if (/^(GetAxis|GetAxisRaw|Distance|Dot|Angle|Lerp|Clamp|Abs|Max|Min|Sqrt|Pow|Sin|Cos|PerlinNoise|NextDouble)$/.test(f.name)) return 'float';
            return null;
          }
          if (f.k === 'name') { const l = F && F.localFns && F.localFns.get(f.name); if (l) return l; if (F && F.cls) { const m = findMember(F.cls, f.name); if (m && m.kind === 'method') return tName(m.over[0].type); } }
          return null;
        }
        case 'bin': {
          if (['==', '!=', '<', '>', '<=', '>=', '&&', '||'].includes(e.op)) return 'bool';
          const a = tyOf(e.a, F), b = tyOf(e.b, F);
          if (e.op === '+' && (a === 'string' || b === 'string')) return 'string';
          if (['&', '|', '^'].includes(e.op) && a === 'bool') return 'bool';
          if (isInt(a) && isInt(b)) return (a === 'long' || b === 'long') ? 'long' : 'int';
          if (a === 'char' && isInt(b) || isInt(a) && b === 'char') return 'int';
          if (isNum(a) && isNum(b)) return (a === 'double' || b === 'double') ? 'double' : 'float';
          if (STRUCT_LIB.has(a)) return a; if (STRUCT_LIB.has(b)) return b;
          return null;
        }
        case 'un': { if (e.op === '!') return 'bool'; return tyOf(e.a, F); }
        case 'preinc': case 'postinc': return tyOf(e.a, F);
        case 'assign': return tyOf(e.a, F);
        case 'cond': return tyOf(e.a, F) || tyOf(e.b, F);
        case 'coalesce': return tyOf(e.a, F);
        case 'is': return 'bool';
        case 'as': return tName(e.type);
        case 'new': return e.type ? tName(e.type) : null;
        case 'newArray': return tName(e.etype) + '[]';
        case 'arrayLit': return e.etype ? tName(e.etype) + '[]' : null;
        case 'default': return e.type ? tName(e.type) : null;
      }
      return null;
    }
    function lookupLocal(F, n) { if (!F) return undefined; for (let i = F.scopes.length - 1; i >= 0; i--) if (F.scopes[i].has(n)) return F.scopes[i].get(n); return undefined; }
    function declare(F, n, t) { F.scopes[F.scopes.length - 1].set(n, t || null); }
    function defVal(t) { if (!t) return 'null'; if (t.nullable) return 'null'; const n = t.name; if (NUM_T.has(n) || ENUMS[n]) return '0'; if (n === 'bool' || n === 'Boolean') return 'false'; if (n === 'char') return "'\\0'"; if (STRUCT_LIB.has(n)) return 'new ' + n + '()'; if (CL[n] && CL[n].kind === 'struct') return 'new ' + jid(n) + '()'; return 'null'; }

    // ---------- expresiones ----------
    function lv(e, F) { // lado izquierdo: devuelve {get, set(v)}
      if (e.k === 'paren') return lv(e.e, F);
      if (e.k === 'name') {
        const l = lookupLocal(F, e.name);
        if (l !== undefined) { const r = F.refs.has(e.name) ? jid(e.name) + '.v' : jid(e.name); return { get: r, set: (v) => r + ' = ' + v }; }
        const m = F.cls && findMember(F.cls, e.name);
        if (m && m.kind !== 'method') { const r = (m.isStatic ? jid(m.owner) : 'this') + '.' + jid(e.name); return { get: r, set: (v) => r + ' = ' + v }; }
        if (F.cls && isMB(F.cls) && MB_MEMBERS.has(e.name)) { const r = 'this.' + e.name; return { get: r, set: (v) => r + ' = ' + v }; }
        const r = jid(e.name); return { get: r, set: (v) => r + ' = ' + v };
      }
      if (e.k === 'member') {
        if (e.o.k === 'member' && /^(position|velocity|localScale|eulerAngles|localPosition|color|rotation)$/.test(e.o.name) && /^(x|y|z|r|g|b|a)$/.test(e.name))
          E('No se puede cambiar solo .' + e.name + ' de ' + e.o.name + ' (igual que en Unity): guárdalo en una variable, cámbiala y vuelve a asignarla. Ej: var p = transform.position; p.' + e.name + ' = 5; transform.position = p;', e, FI);
        const o = ex(e.o, F); const r = o + '.' + jid(e.name); return { get: r, set: (v) => r + ' = ' + v, obj: o };
      }
      if (e.k === 'index') { const o = ex(e.o, F), i = e.idx.map(x => ex(x, F)); if (i.length > 1) { const base = '$.idx(' + o + ', ' + i.slice(0, -1).join(') , ') + ')'; return { get: '$.idx(' + base + ', ' + i[i.length - 1] + ')', set: (v) => '$.setIdx(' + base + ', ' + i[i.length - 1] + ', ' + v + ')' }; } return { get: '$.idx(' + o + ', ' + i[0] + ')', set: (v) => '$.setIdx(' + o + ', ' + i[0] + ', ' + v + ')' }; }
      E('Aquí no se puede asignar un valor', e, FI);
    }
    function opCall(op, a, b, ta, tb) {
      const bothNum = isNum(ta) && isNum(tb) || (ta === 'char' && isInt(tb)) || (isInt(ta) && tb === 'char');
      switch (op) {
        case '+': if (ta === 'string' || tb === 'string') return '$.cat(' + a + ', ' + b + ')'; if (bothNum && ta !== 'char' && tb !== 'char') return '(' + a + ' + ' + b + ')'; return '$.add(' + a + ', ' + b + ')';
        case '-': if (bothNum && ta !== 'char' && tb !== 'char') return '(' + a + ' - ' + b + ')'; return '$.sub(' + a + ', ' + b + ')';
        case '*': if (bothNum) return (isInt(ta) && isInt(tb)) ? '$.imul(' + a + ', ' + b + ')' : '(' + a + ' * ' + b + ')'; return '$.mul(' + a + ', ' + b + ')';
        case '/': if (isInt(ta) && isInt(tb)) return '$.idiv(' + a + ', ' + b + ')'; if (bothNum) return '(' + a + ' / ' + b + ')'; return '$.div(' + a + ', ' + b + ')';
        case '%': if (isInt(ta) && isInt(tb)) return '$.imod(' + a + ', ' + b + ')'; return '$.mod(' + a + ', ' + b + ')';
        case '&': case '|': case '^': return (ta === 'bool' || tb === 'bool') ? '!!(' + a + ' ' + op + ' ' + b + ')' : '(' + a + ' ' + op + ' ' + b + ')';
        case '<<': case '>>': return '(' + a + ' ' + op + ' ' + b + ')';
        case '??': return '(' + a + ' ?? ' + b + ')';
      }
    }
    function cp(code, e, F) { // estructuras se copian al asignar
      if (!e || !(e.k === 'name' || e.k === 'member' || e.k === 'index' || e.k === 'paren')) return code;
      const t = tyOf(e, F); if (t && (isNum(t) || t === 'string' || t === 'bool' || t === 'char')) return code;
      if (t && !isStructT(t) && (CL[t] || /\[\]$|^List|^Dictionary/.test(t))) return code;
      return '$.cp(' + code + ')';
    }
    function exArgs(list, F, params) {
      const outv = []; let named = null;
      list.forEach((a, i) => { if (a.argName) { named = named || {}; named[a.argName] = a; } else outv.push(a); });
      if (named) { if (!params) E('Los argumentos con nombre (' + Object.keys(named).join(', ') + ':) solo se pueden usar con tus propios métodos', list[0], FI); const res = []; params.forEach((p, i) => { if (i < outv.length) res.push(outv[i]); else if (named[p.name]) res.push(named[p.name]); else res.push(null); }); while (res.length && res[res.length - 1] === null) res.pop(); return res.map(a => a === null ? 'undefined' : exArg(a, F)).join(', '); }
      return outv.map(a => exArg(a, F)).join(', ');
    }
    function exArg(a, F) {
      if (a.k === 'outDecl') { const nm = a.name; if (nm !== '_') { F.pend.push('var ' + jid(nm) + ';'); declare(F, nm, a.type && a.type.name !== 'var' ? tName(a.type) : null); return '$.ref(() => ' + jid(nm) + ', ($v) => ' + jid(nm) + ' = $v)'; } return '$.ref(() => 0, () => 0)'; }
      if (a.k === 'refArg') { const L = lv(a.e, F); return '$.ref(() => ' + L.get + ', ($v) => ' + L.set('$v') + ')'; }
      return ex(a, F);
    }
    function callTarget(e, F) { // f(...) sin objeto
      const n = e.f.name;
      if (F.localFns && F.localFns.has(n) && lookupLocal(F, n) === undefined) return { code: jid(n) };
      const l = lookupLocal(F, n); if (l !== undefined) return { code: (F.refs.has(n) ? jid(n) + '.v' : jid(n)) };
      const m = F.cls && findMember(F.cls, n);
      if (m) { if (m.kind === 'method') { if (m.over.length > 1) { const k = pickStatic(m.over, e.args, F); if (k >= 0) return { code: (m.isStatic ? jid(m.owner) : 'this') + '.' + jid(n) + '$' + k, params: m.over[k].params }; } return { code: (m.isStatic ? jid(m.owner) : 'this') + '.' + jid(n), params: m.over.length === 1 ? m.over[0].params : null }; } return { code: (m.isStatic ? jid(m.owner) : 'this') + '.' + jid(n) }; }
      if (F.cls && isMB(F.cls) && MB_MEMBERS.has(n)) return { code: 'this.' + n };
      return { code: jid(n) };
    }
    // elige la sobrecarga por los tipos que se conocen al compilar (si no se puede, la elige el juego al correr)
    function pickStatic(over, args, F) {
      if (args.some(a => a.argName)) return -1;
      const ts = args.map(a => a.k === 'outDecl' || a.k === 'refArg' ? 'ref' : tyOf(a, F)); let best = -1, bs = -1, tie = false;
      over.forEach((m, i) => { const ps = m.params; const req = ps.filter(p => !p.def && p.mode !== 'params').length; if (ts.length < req || (ts.length > ps.length && !ps.some(p => p.mode === 'params'))) return;
        let sc = 1; for (let j = 0; j < ts.length && j < ps.length; j++) { const pt = ps[j].type && ps[j].type.name, at = ts[j]; if (!at) continue; if (at === 'ref') { sc += ps[j].mode ? 3 : -5; continue; } if (pt === at) sc += 4; else if (isInt(at) && isNum(pt)) sc += isInt(pt) ? 3 : 1; else if (isNum(at) && isNum(pt)) sc += isInt(pt) ? -4 : 2; else if ((isNum(at) || at === 'string' || at === 'bool') !== (isNum(pt) || pt === 'string' || pt === 'bool')) sc -= 2; else if (at !== pt && (isNum(at) || at === 'string' || at === 'bool')) sc -= 4; }
        if (sc > bs) { bs = sc; best = i; tie = false; } else if (sc === bs) tie = true; });
      return tie ? -1 : best;
    }
    function typeStr(t) { return JSON.stringify(t.name === 'Array' ? (t.args[0].name + '[]') : t.name); }
    function ex(e, F, want) {
      switch (e.k) {
        case 'num': return e.v < 0 ? '(' + String(e.v) + ')' : String(e.v);
        case 'str': case 'char': return JSON.stringify(e.v);
        case 'bool': return e.v ? 'true' : 'false';
        case 'null': return 'null';
        case 'this': return 'this';
        case 'base': return 'super';
        case 'paren': return '(' + ex(e.e, F) + ')';
        case 'interp': return '$.interp([' + e.parts.map(pt => typeof pt === 'string' ? JSON.stringify(pt) : (pt.fmt != null ? '$.fmt(' + ex(pt.e, F) + ', ' + JSON.stringify(pt.fmt.trim()) + ')' : ex(pt.e, F))).join(', ') + '])';
        case 'typeName': return 'CS_' + e.name;
        case 'name': {
          const l = lookupLocal(F, e.name);
          if (l !== undefined) return F.refs.has(e.name) ? jid(e.name) + '.v' : jid(e.name);
          if (F.localFns && F.localFns.has(e.name)) return jid(e.name);
          const m = F.cls && findMember(F.cls, e.name);
          if (m) { if (m.kind === 'method') return m.isStatic ? jid(m.owner) + '.' + jid(e.name) : '$.bind(this, ' + JSON.stringify(jid(e.name)) + ')'; return (m.isStatic ? jid(m.owner) : 'this') + '.' + jid(e.name); }
          if (F.cls && isMB(F.cls) && MB_MEMBERS.has(e.name)) return 'this.' + e.name;
          if (/^(int|float|double|string|bool|long|char|object|Int32|Single|Double|String|Boolean)$/.test(e.name)) return 'CS_' + e.name.toLowerCase().replace('int32', 'int').replace('single', 'float').replace('boolean', 'bool');
          return jid(e.name);
        }
        case 'member': {
          if (e.o.k === 'base') return 'super.' + jid(e.name);
          const o = ex(e.o, F);
          return o + (e.nul ? '?.' : '.') + jid(e.name);
        }
        case 'index': { const o = ex(e.o, F); let r = o; for (const i of e.idx) r = '$.idx(' + r + ', ' + ex(i, F) + (e.nul ? ', true' : '') + ')'; return r; }
        case 'call': {
          const f = e.f; let code, params = null, targ = '';
          if (f.k === 'name') { const ct = callTarget(e, F); code = ct.code; params = ct.params; if (f.targs && TYPEARG_FNS.has(f.name)) targ = typeStr(f.targs[0]); }
          else if (f.k === 'member') {
            if (f.o.k === 'base') code = 'super.' + jid(f.name);
            else { const o = ex(f.o, F); code = o + (f.nul ? '?.' : '.') + jid(f.name);
              const ot = f.o.k === 'this' ? F.cls : (f.o.k === 'name' && CL[f.o.name] && lookupLocal(F, f.o.name) === undefined ? f.o.name : tyOf(f.o, F));
              if (ot && CL[ot]) { const m = findMember(ot, f.name); if (m && m.kind === 'method' && m.over.length === 1) params = m.over[0].params; else if (m && m.kind === 'method') { const k = pickStatic(m.over, e.args, F); if (k >= 0) { code += '$' + k; params = m.over[k].params; } } } }
            if (f.targs && TYPEARG_FNS.has(f.name)) targ = typeStr(f.targs[0]);
            // Random.Range con enteros: el máximo no se incluye (igual que en Unity)
            if (f.o.k === 'name' && f.o.name === 'Random' && f.name === 'Range' && e.args.length === 2) { const ia = isInt(tyOf(e.args[0], F)) && isInt(tyOf(e.args[1], F)); return 'Random.Range(' + ex(e.args[0], F) + ', ' + ex(e.args[1], F) + ', ' + ia + ')'; }
          }
          else code = '(' + ex(f, F) + ')';
          const a = exArgs(e.args, F, params);
          return code + (f.nul ? '?.(' : '(') + (targ ? targ + (a ? ', ' : '') : '') + a + ')';
        }
        case 'un': { const a = ex(e.a, F); if (e.op === '-') { const t = tyOf(e.a, F); return isNum(t) ? '(-' + a + ')' : '$.neg(' + a + ')'; } if (e.op === '!') return '!' + (tyOf(e.a, F) === 'bool' ? a : '$.truth(' + a + ')'); if (e.op === '~') return '(~' + a + ')'; return '(+' + a + ')'; }
        case 'preinc': case 'postinc': {
          const L = lv(e.a, F); const d = e.op === '++' ? '+' : '-';
          if (e.a.k === 'index') return '$.incIdx(' + ex(e.a.o, F) + ', ' + ex(e.a.idx[0], F) + ', ' + d + '1, ' + (e.k === 'postinc') + ')';
          if (tyOf(e.a, F) === 'char') return '((' + (e.k === 'postinc' ? '$t' + (++tmpN) : '') + ') => ' + (e.k === 'postinc' ? '{ const $c = ' + L.get + '; ' + L.set('$.toChar($.toInt(' + L.get + ') ' + d + ' 1)') + '; return $c; }' : '(' + L.set('$.toChar($.toInt(' + L.get + ') ' + d + ' 1)') + ')') + ')()';
          return e.k === 'preinc' ? e.op + L.get : L.get + e.op;
        }
        case 'bin': {
          const ta = tyOf(e.a, F), tb = tyOf(e.b, F);
          if (e.op === '&&' || e.op === '||') return '(' + cnd(e.a, F) + ' ' + e.op + ' ' + cnd(e.b, F) + ')';
          const a = ex(e.a, F), b = ex(e.b, F);
          if (e.op === '==' || e.op === '!=') { const simple = (isNum(ta) && isNum(tb)) || (ta === 'string' && tb === 'string') || (ta === 'bool' && tb === 'bool'); const r = simple ? '(' + a + ' === ' + b + ')' : '$.eq(' + a + ', ' + b + ')'; return e.op === '==' ? r : '!' + r; }
          if (['<', '>', '<=', '>='].includes(e.op)) return (isNum(ta) && isNum(tb)) ? '(' + a + ' ' + e.op + ' ' + b + ')' : '$.cmp(' + a + ', ' + b + ', ' + JSON.stringify(e.op) + ')';
          return opCall(e.op, a, b, ta, tb);
        }
        case 'coalesce': return '$.nn(' + ex(e.a, F) + ', () => ' + ex(e.b, F) + ')';
        case 'cond': return '(' + cnd(e.c, F) + ' ? ' + ex(e.a, F) + ' : ' + ex(e.b, F) + ')';
        case 'assign': {
          const L = lv(e.a, F), ta = tyOf(e.a, F);
          if (e.op === '=') { let v = e.b.k === 'arrayLit' ? exArrayLit(e.b, F, ta) : ex(e.b, F, ta); v = cp(v, e.b, F); if (ta === 'int' && !isInt(tyOf(e.b, F)) && e.b.k !== 'null') { /* int x = algo raro */ } return '(' + L.set(v) + ')'; }
          const op = e.op.slice(0, -1);
          if (op === '??') return '(' + L.set('$.nn(' + L.get + ', () => ' + ex(e.b, F) + ')') + ')';
          const tb = tyOf(e.b, F);
          if ((op === '+' || op === '-') && isNum(ta) && isNum(tb) && !(isInt(ta) && !isInt(tb)) && e.a.k !== 'index') return '(' + L.get + ' ' + e.op + ' ' + ex(e.b, F) + ')';
          let v = opCall(op, L.get, ex(e.b, F), ta, tb);
          if (isInt(ta) && !isInt(tb)) v = '$.toInt(' + v + ')';
          return '(' + L.set(v) + ')';
        }
        case 'is': return pat(e.pat, ex(e.a, F), F);
        case 'as': return '$.as(' + ex(e.a, F) + ', ' + typeStr(e.type) + ')';
        case 'cast': { const a = ex(e.a, F), n = e.type.name; if (INT_T.has(n)) return '$.toInt(' + a + ')'; if (n === 'float' || n === 'double' || n === 'decimal') return '$.toNum(' + a + ')'; if (n === 'char') return '$.toChar(' + a + ')'; if (n === 'string' || n === 'object' || n === 'var' || ENUMS[n]) return a; if (n === 'bool') return a; return '$.cast(' + a + ', ' + typeStr(e.type) + ')'; }
        case 'lambda': {
          const G = sub(F, true); G.scopes.push(new Map()); e.params.forEach(p => declare(G, p.name, p.type ? tName(p.type) : null));
          const ps = e.params.map(p => jid(p.name)).join(', ');
          if (e.body.k === 'block') { const body = blockBody(e.body, G); const gen = hasYield(e.body); return gen ? '(function* (' + ps + ') {' + (G.pend.length ? G.pend.join(' ') : '') + body + '}).bind(this)' : '((' + ps + ') => {' + body + '})'; }
          const b = ex(e.body, G); return '((' + ps + ') => ' + (G.pend.length ? '{ ' + G.pend.join(' ') + ' return ' + b + '; }' : '(' + b + ')') + ')';
        }
        case 'new': {
          let tn = e.type ? e.type.name : (want ? want.replace(/<.*$/, '').replace(/\[\]$/, '') : null);
          if (!tn) E('new() sin tipo: escribe el tipo, por ejemplo new Vector2(1, 2)', e, FI);
          let code;
          if (tn === 'T' || (F.tparams && F.tparams.includes(tn))) code = 'null';
          else if (CL[tn] || STRUCT_LIB.has(tn) || /^[A-Z]/.test(tn)) code = 'new ' + jid(tn === 'Object' ? 'CSObject' : tn) + '(' + exArgs(e.args, F, CL[tn] ? ctorParams(tn, e.args.length) : null) + ')';
          else if (tn === 'object') code = 'new CSObject()';
          else if (tn === 'string') code = 'CS_string.New(' + exArgs(e.args, F) + ')';
          else code = 'new ' + jid(tn) + '(' + exArgs(e.args, F) + ')';
          if (e.init) code = initCode(code, e.init, F);
          return code;
        }
        case 'anon': return '({' + e.init.items.map(it => jid(it.name) + ': ' + ex(it.v, F)).join(', ') + '})';
        case 'init': return '[' + e.items.map(it => ex(it.v, F)).join(', ') + ']';
        case 'newArray': { const dims = e.dims.map(d => ex(d, F)); if (e.init) return exArrayLit(e.init, F, tName(e.etype) + '[]'); return '$.newArr([' + dims.join(', ') + '], () => ' + defVal(e.etype) + ')'; }
        case 'arrayLit': return exArrayLit(e, F, e.etype ? tName(e.etype) + '[]' : null);
        case 'tuple': return '$.tuple([' + e.items.map(x => ex(x, F)).join(', ') + '])';
        case 'default': return e.type ? defVal(e.type) : (want && (isNum(want)) ? '0' : want === 'bool' ? 'false' : 'null');
        case 'typeof': return '$.type(' + typeStr(e.type) + ')';
        case 'switchExpr': {
          const G = sub(F, false); const v = '$sx' + (++tmpN);
          const arms = e.arms.map(a => { const c = pat(a.pat, v, G) + (a.when ? ' && (' + ex(a.when, G) + ')' : ''); return 'if (' + c + ') return ' + ex(a.e, G) + ';'; }).join(' ');
          return '((' + v + ') => { ' + G.pend.join(' ') + ' ' + arms + ' throw new SwitchExpressionException(); })(' + ex(e.e, F) + ')';
        }
        case 'outDecl': case 'refArg': return exArg(e, F);
      }
      E('Esto todavía no se puede usar: ' + e.k, e, FI);
    }
    function ctorParams(tn, n) { const c = CL[tn]; if (!c) return null; const cs = c.node.members.filter(m => m.k === 'ctor'); const m = cs.find(x => x.params.length >= n) || cs[0]; return m ? m.params : null; }
    function exArrayLit(e, F, t) {
      const el = t ? elemOf(t) : null;
      const items = e.items.map(it => it.k === 'arrayLit' ? exArrayLit(it, F, el) : ex(it, F, el));
      return '$.arr([' + items.join(', ') + '])';
    }
    function initCode(code, init, F) {
      const t = '$o' + (++tmpN);
      const body = init.items.map(it => {
        if (it.name) return t + '.' + jid(it.name) + ' = ' + (it.v.k === 'init' ? '$.initInto(' + t + '.' + jid(it.name) + ', ' + JSON.stringify(it.v.kind) + ', ' + exInitItems(it.v, F) + ')' : ex(it.v, F)) + ';';
        if (it.key) return '$.setIdx(' + t + ', ' + ex(it.key, F) + ', ' + ex(it.v, F) + ');';
        if (it.multi) return t + '.Add(' + it.multi.map(x => ex(x, F)).join(', ') + ');';
        return t + '.Add(' + ex(it.v, F) + ');';
      }).join(' ');
      return '((' + t + ') => { ' + body + ' return ' + t + '; })(' + code + ')';
    }
    function exInitItems(init, F) { return '[' + init.items.map(it => it.multi ? '[' + it.multi.map(x => ex(x, F)).join(', ') + ']' : ex(it.v, F)).join(', ') + ']'; }
    function pat(p, v, F) {
      switch (p.k) {
        case 'patConst': { if (p.e.k === 'null') return '$.isNull(' + v + ')'; return '$.eq(' + v + ', ' + ex(p.e, F) + ')'; }
        case 'patAny': return 'true';
        case 'patVar': F.pend.push('var ' + jid(p.name) + ';'); declare(F, p.name, null); return '((' + jid(p.name) + ' = ' + v + '), true)';
        case 'patType': { const c = '$.is(' + v + ', ' + typeStr(p.type) + ')'; if (!p.name) return c; F.pend.push('var ' + jid(p.name) + ';'); declare(F, p.name, tName(p.type)); return '(' + c + ' && ((' + jid(p.name) + ' = ' + v + '), true))'; }
        case 'patRel': return '(' + v + ' ' + p.op + ' ' + ex(p.e, F) + ')';
        case 'patNot': return '!(' + pat(p.p, v, F) + ')';
        case 'patOr': return '(' + pat(p.a, v, F) + ' || ' + pat(p.b, v, F) + ')';
        case 'patAnd': return '(' + pat(p.a, v, F) + ' && ' + pat(p.b, v, F) + ')';
      }
      E('Patrón raro', p, FI);
    }
    function cnd(e, F) { const t = tyOf(e, F); const c = ex(e, F); return t === 'bool' ? c : '$.truth(' + c + ')'; }
    function hasYield(n) { let f = false; (function w(x) { if (!x || f || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(w); return; } if (x.k === 'yield' || x.k === 'yieldBreak') { f = true; return; } if (x.k === 'lambda' || x.k === 'localFn') return; for (const k in x) if (k !== 'line' && x[k] && typeof x[k] === 'object') w(x[k]); })(n); return f; }

    // ---------- instrucciones ----------
    function sub(F, keepThis) { return { cls: F.cls, isStatic: F.isStatic, scopes: F.scopes.slice(), refs: new Set(F.refs), pend: [], brk: [], localFns: new Map(F.localFns || []), tparams: F.tparams, catchVar: F.catchVar, gen: false }; }
    function blockBody(b, F) { F.scopes.push(new Map()); const s = stmts(b.body, F); F.scopes.pop(); return s; }
    const LN = (n) => '$ln=' + (FI * 100000 + (n.line || 0)) + ';';
    function stmts(list, F) {
      let o = '';
      // funciones locales primero (en C# se pueden usar antes de escribirlas)
      for (const s of list) if (s.k === 'localFn') { F.localFns.set(s.name, tName(s.type)); }
      for (const s of list) if (s.k === 'localFn') o += localFn(s, F);
      for (const s of list) if (s.k !== 'localFn') o += st(s, F);
      return o;
    }
    function localFn(s, F) {
      const G = sub(F, true); G.scopes.push(new Map()); const ps = paramList(s.params, G);
      const gen = hasYield(s.body); G.gen = gen;
      const body = s.body ? blockBody(s.body, G) : '';
      return gen ? 'const ' + jid(s.name) + ' = (function* (' + ps + ') {' + G.pend.join(' ') + body + '}).bind(this);' : 'const ' + jid(s.name) + ' = (' + ps + ') => {' + G.pend.join(' ') + body + '};';
    }
    function paramList(ps, G) {
      return ps.map(p => { declare(G, p.name, tName(p.type)); if (p.mode === 'ref' || p.mode === 'out') G.refs.add(p.name); else G.refs.delete(p.name);
        if (p.mode === 'params') return '...' + jid(p.name);
        return jid(p.name) + (p.def ? ' = ' + ex(p.def, G) : ''); }).join(', ');
    }
    function paramsFix(ps) { const pp = ps.find(p => p.mode === 'params'); return pp ? 'if (' + jid(pp.name) + '.length === 1 && Array.isArray(' + jid(pp.name) + '[0])) ' + jid(pp.name) + ' = ' + jid(pp.name) + '[0]; ' + jid(pp.name) + ' = $.arr(' + jid(pp.name) + ');' : ''; }
    function take(F) { if (!F.pend.length) return ''; const p = F.pend.join(' ') + ' '; F.pend = []; return p; }
    function withPend(F, code) { if (!F.pend.length) return code; const p = F.pend.join(' '); F.pend = []; return p + ' ' + code; }
    function st(s, F) {
      const L = LN(s);
      switch (s.k) {
        case 'block': return '{' + blockBody(s, F) + '}';
        case 'empty': return '';
        case 'expr': return withPend(F, L + ex(s.e, F) + ';');
        case 'exprRet': { const c = ex(s.e, F); return withPend(F, L + (F.isVoid ? c + ';' : 'return ' + c + ';')); }
        case 'local': {
          const parts = s.decls.map(d => { const t = s.type.name === 'var' ? tyOf(d.init, F) : tName(s.type); let v = d.init ? (d.init.k === 'arrayLit' ? exArrayLit(d.init, F, t) : ex(d.init, F, t)) : defVal(s.type); if (d.init) v = cp(v, d.init, F); declare(F, d.name, t); return jid(d.name) + ' = ' + v; });
          return withPend(F, L + (s.isConst ? 'const ' : 'let ') + parts.join(', ') + ';');
        }
        case 'tupleDecl': { const v = ex(s.init, F); s.names.forEach(n => declare(F, n, null)); return withPend(F, L + 'let [' + s.names.map(n => n === '_' ? '' : jid(n)).join(', ') + '] = $.decon(' + v + ');'); }
        case 'if': { const c = cnd(s.c, F); const pre = take(F); const a = inner(s.a, F); const b = s.b ? ' else ' + inner(s.b, F) : ''; return pre + L + 'if (' + c + ') ' + a + b; }
        case 'while': { const c = cnd(s.c, F); const pre = take(F); F.brk.push(null); const b = inner(s.body, F); F.brk.pop(); return pre + L + 'while (' + c + ') {$G();' + b + '}'; }
        case 'do': { F.brk.push(null); const b = inner(s.body, F); F.brk.pop(); const c = cnd(s.c, F); return withPend(F, L + 'do {$G();' + b + '} while (' + c + ');'); }
        case 'for': {
          F.scopes.push(new Map());
          let init = ''; if (s.init) { if (s.init.k === 'local') init = st(s.init, F).replace(/^\$ln=\d+;/, '').replace(/;$/, ''); else init = s.init.es.map(x => ex(x, F)).join(', '); }
          const c = s.c ? cnd(s.c, F) : ''; const u = s.upd.map(x => ex(x, F)).join(', '); const pre = take(F);
          F.brk.push(null); const b = inner(s.body, F); F.brk.pop(); F.scopes.pop();
          return pre + L + 'for (' + init + '; ' + c + '; ' + u + ') {$G();' + b + '}';
        }
        case 'foreach': {
          const coll = ex(s.e, F); F.scopes.push(new Map());
          const et = s.vtype && s.vtype.name !== 'var' ? tName(s.vtype) : elemOf(tyOf(s.e, F));
          let head; if (s.names.length === 1) { declare(F, s.names[0], et); head = 'const ' + jid(s.names[0]) + ' of $.iter(' + coll + ')'; }
          else { s.names.forEach(n => declare(F, n, null)); head = 'const [' + s.names.map(jid).join(', ') + '] of $.iterDecon(' + coll + ')'; }
          const pre = take(F); F.brk.push(null); const b = inner(s.body, F); F.brk.pop(); F.scopes.pop();
          return pre + L + 'for (' + head + ') {$G();' + b + '}';
        }
        case 'switch': {
          const v = '$sw' + (++tmpN), lab = 'L' + v; const ev0 = ex(s.e, F); const pre0 = take(F);
          F.brk.push(lab); F.scopes.push(new Map());
          const chain = []; let def = null;
          for (const sec of s.sections) {
            const conds = sec.labels.filter(Boolean).map(lb => pat(lb.pat, v, F) + (lb.when ? ' && (' + ex(lb.when, F) + ')' : ''));
            const body = stmts(sec.body, F);
            if (sec.labels.some(x => x === null)) def = { conds, body }; else chain.push('if (' + conds.join(' || ') + ') {' + body + '}');
          }
          if (def) { if (def.conds.length) chain.push('if (' + def.conds.join(' || ') + ') {' + def.body + '}'); chain.push('{' + def.body + '}'); }
          F.scopes.pop(); F.brk.pop(); const pre = take(F);
          return pre0 + L + lab + ': { const ' + v + ' = ' + ev0 + '; ' + pre + chain.join(' else ') + ' }';
        }
        case 'break': { const t = F.brk[F.brk.length - 1]; return L + (t ? 'break ' + t + ';' : 'break;'); }
        case 'continue': return L + 'continue;';
        case 'return': { if (F.gen) return L + (s.e ? 'return ' + ex(s.e, F) + ';' : 'return;'); return withPend(F, L + (s.e ? 'return ' + cp(ex(s.e, F), s.e, F) + ';' : 'return;')); }
        case 'yield': return withPend(F, L + 'yield ' + ex(s.e, F) + ';');
        case 'yieldBreak': return L + 'return;';
        case 'throw': return withPend(F, L + 'throw ' + (s.e ? ex(s.e, F) : (F.catchVar || 'new Exception()')) + ';');
        case 'try': {
          let o = L + 'try {' + blockBody(s.body, F) + '}';
          if (s.catches.length) {
            const cv = '$e' + (++tmpN); const old = F.catchVar; F.catchVar = cv;
            const parts = s.catches.map(c => { F.scopes.push(new Map()); let head = ''; if (c.name) { declare(F, c.name, c.type ? tName(c.type) : null); head = 'const ' + jid(c.name) + ' = ' + cv + ';'; }
              const cond = (c.type && !/^(Exception|System\.Exception)$/.test(c.type.name) ? '$.is(' + cv + ', ' + typeStr(c.type) + ')' : 'true') + (c.when ? ' && ((' + (c.name ? jid(c.name) : '$_') + ') => (' + ex(c.when, F) + '))(' + cv + ')' : '');
              const body = blockBody(c.body, F); F.scopes.pop(); return { cond, code: '{' + head + body + '}' }; });
            F.catchVar = old;
            o += ' catch (' + cv + '$) { const ' + cv + ' = $.ex(' + cv + '$); ' + parts.map(p => 'if (' + p.cond + ') ' + p.code).join(' else ') + ' else throw ' + cv + '; }';
          }
          if (s.fin) o += ' finally {' + blockBody(s.fin, F) + '}';
          return o;
        }
        case 'localFn': return localFn(s, F);
        case 'exprs': return L + s.es.map(x => ex(x, F)).join(', ') + ';';
      }
      E('Esto todavía no se puede usar: ' + s.k, s, FI);
    }
    function inner(s, F) { if (s.k === 'block') return '{' + blockBody(s, F) + '}'; F.scopes.push(new Map()); const r = '{' + st(s, F) + '}'; F.scopes.pop(); return r; }

    // ---------- clases ----------
    function emitMethod(cls, m, nameOverride) {
      const F = { cls: cls.name, isStatic: m.mods.has('static'), scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map(), tparams: m.tparams, gen: false, isVoid: m.type && m.type.name === 'void' };
      const ps = paramList(m.params, F);
      const gen = !!m.body && (hasYield(m.body) || (/^(IEnumerator|IEnumerable)$/.test(m.type && m.type.name) && false));
      F.gen = gen;
      if (!m.body) return (F.isStatic ? 'static ' : '') + jid(nameOverride || m.name) + '(' + ps + ') { }';
      const body = blockBody(m.body, F);
      return (F.isStatic ? 'static ' : '') + (gen ? '*' : '') + jid(nameOverride || m.name) + '(' + ps + ') {' + paramsFix(m.params) + F.pend.join(' ') + body + '}';
    }
    function overloadDispatch(name, list, isStatic) {
      // elige la versión por cantidad de argumentos y, si hay empate, por el tipo de cada uno
      const sigs = list.map((m, i) => ({ n: m.params.filter(p => !p.def && p.mode !== 'params').length, max: m.params.some(p => p.mode === 'params') ? 99 : m.params.length, types: m.params.map(p => p.type ? p.type.name : null), i }));
      return (isStatic ? 'static ' : '') + jid(name) + '(...a) { return this[$.pick(a, ' + JSON.stringify(sigs) + ', ' + JSON.stringify(jid(name)) + ')](...a); }';
    }
    function emitClass(c) {
      FI = c.fi; const n = c.node; const nm = jid(c.name);
      const ext = c.base ? jid(c.base) : (c.libBase ? (c.libBase === 'Object' ? 'CSObject' : c.libBase.replace('System.', '')) : (c.kind === 'struct' ? 'CSStruct' : 'CSObject'));
      const body = [];
      const F0 = { cls: c.name, isStatic: false, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() };
      // campos de instancia
      const fi = [];
      for (const m of n.members) {
        if ((m.k === 'field' || (m.k === 'prop' && m.auto)) && !m.mods.has('static') && !m.mods.has('const')) {
          const t = tName(m.type); let v = m.init ? (m.init.k === 'arrayLit' ? exArrayLit(m.init, F0, t) : ex(m.init, F0, t)) : defVal(m.type);
          fi.push('this.' + jid(m.name) + ' = ' + withPend(F0, v) + ';');
        }
      }
      const ctors = n.members.filter(m => m.k === 'ctor');
      const ctorName = '$ctor_' + c.name;
      body.push('constructor(...a) { super($NC); ' + fi.join(' ') + ' if (a[0] !== $NC) this.' + ctorName + '(...a); }');
      // constructores
      const baseCtor = c.base ? '$ctor_' + c.base : null;
      const ctorCode = (m, name) => {
        const F = { cls: c.name, isStatic: false, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() };
        const ps = paramList(m.params, F); let pre = '';
        if (m.init && m.init.kind === 'base') pre = baseCtor ? 'super.' + baseCtor + '(' + exArgs(m.init.args, F) + ');' : '$.baseInit(this, ' + JSON.stringify(c.libBase || '') + ', [' + exArgs(m.init.args, F) + ']);';
        else if (m.init && m.init.kind === 'this') pre = 'this.' + ctorName + '(' + exArgs(m.init.args, F) + ');';
        else if (baseCtor) pre = 'super.' + baseCtor + '();';
        const b = blockBody(m.body, F);
        return name + '(' + ps + ') {' + paramsFix(m.params) + pre + F.pend.join(' ') + b + '}';
      };
      if (!ctors.length) body.push(ctorName + '() {' + (baseCtor ? 'super.' + baseCtor + '();' : '') + '}');
      else if (ctors.length === 1) body.push(ctorCode(ctors[0], ctorName));
      else { ctors.forEach((m, i) => body.push(ctorCode(m, ctorName + '$' + i))); const sigs = ctors.map((m, i) => ({ n: m.params.filter(p => !p.def).length, max: m.params.length, types: m.params.map(p => p.type ? p.type.name : null), i })); body.push(ctorName + '(...a) { return this[$.pick(a, ' + JSON.stringify(sigs) + ', ' + JSON.stringify(ctorName) + ')](...a); }'); }
      // propiedades con código
      for (const m of n.members) if (m.k === 'prop' && !m.auto) {
        const st = m.mods.has('static') ? 'static ' : '';
        if (m.get) { const F = { cls: c.name, isStatic: !!st, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() }; const b = blockBody(m.get, F); body.push(st + 'get ' + jid(m.name) + '() {' + F.pend.join(' ') + b + '}'); }
        if (m.set && m.set !== 'auto') { const F = { cls: c.name, isStatic: !!st, scopes: [new Map([['value', tName(m.type)]])], refs: new Set(), pend: [], brk: [], localFns: new Map() }; const b = blockBody(m.set, F); body.push(st + 'set ' + jid(m.name) + '(value) {' + F.pend.join(' ') + b + '}'); }
        else if (m.get) body.push(st + 'set ' + jid(m.name) + '(v) { }');
      }
      if (n.members.some(m => m.k === 'indexer')) { const ix = n.members.find(m => m.k === 'indexer'); const F = { cls: c.name, isStatic: false, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() }; const ps = paramList(ix.params, F);
        if (ix.get) body.push('$get(' + ps + ') {' + blockBody(ix.get, F) + '}'); if (ix.set) { F.scopes[0].set('value', null); body.push('$set(' + ps + ', value) {' + blockBody(ix.set, F) + '}'); } }
      // métodos (con sobrecargas)
      const byName = new Map(); for (const m of n.members) if (m.k === 'method') { if (!byName.has(m.name)) byName.set(m.name, []); byName.get(m.name).push(m); }
      for (const [mn, list] of byName) {
        if (list.length === 1) body.push(emitMethod(c, list[0]));
        else { list.forEach((m, i) => body.push(emitMethod(c, m, mn + '$' + i))); body.push(overloadDispatch(mn, list, list[0].mods.has('static'))); }
      }
      // operadores
      const OPN = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '==': 'eq', '!=': 'ne', '<': 'lt', '>': 'gt', '<=': 'le', '>=': 'ge', '%': 'mod' };
      for (const m of n.members) if (m.k === 'operator' && OPN[m.op]) { const F = { cls: c.name, isStatic: true, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() }; const ps = paramList(m.params, F); const b = blockBody(m.body, F); body.push('static $op_' + OPN[m.op] + (m.params.length === 1 ? '1' : '') + '(' + ps + ') {' + b + '}'); }
      out.push('class ' + nm + ' extends ' + ext + ' {\n' + body.join('\n') + '\n}');
      out.push(nm + '.$name = ' + JSON.stringify(c.name) + '; ' + nm + '.$if = ' + JSON.stringify(c.ifaces) + '; ' + nm + '.$mb = ' + isMB(c.name) + ';' + (c.outer ? ' ' : ''));
      // estáticos al final (así pueden usar clases que se escriben después)
      for (const m of n.members) if ((m.k === 'field' || (m.k === 'prop' && m.auto)) && (m.mods.has('static') || m.mods.has('const'))) {
        const F = { cls: c.name, isStatic: true, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() }; FI = c.fi;
        const t = tName(m.type); const v = m.init ? (m.init.k === 'arrayLit' ? exArrayLit(m.init, F, t) : ex(m.init, F, t)) : defVal(m.type);
        statics.push(LN(m) + nm + '.' + jid(m.name) + ' = ' + withPend(F, v) + ';');
      }
      for (const m of n.members) if (m.k === 'sctor') { const F = { cls: c.name, isStatic: true, scopes: [new Map()], refs: new Set(), pend: [], brk: [], localFns: new Map() }; statics.push('(() => {' + blockBody(m.body, F) + '})();'); }
      if (c.outer) statics.push(jid(c.outer) + '.' + nm + ' = ' + nm + ';');
    }
    try {
      // enums
      for (const k in ENUMS) { const en = ENUMS[k]; out.push('const ' + jid(k) + ' = $.enumOf(' + JSON.stringify(k) + ', ' + JSON.stringify(Object.fromEntries(en.items)) + ');'); if (en.outer) statics.push(jid(en.outer) + '.' + jid(k) + ' = ' + jid(k) + ';'); }
      // clases ordenadas (la base antes que la hija)
      const done = new Set(); const order = [];
      const visit = (n, g) => { if (done.has(n) || !CL[n] || g > 60) return; const c = CL[n]; if (c.base) visit(c.base, g + 1); done.add(n); order.push(c); };
      for (const k in CL) visit(k, 0);
      for (const c of order) if (c.kind !== 'interface') emitClass(c); else out.push('class ' + jid(c.name) + ' extends CSObject {} ' + jid(c.name) + '.$name = ' + JSON.stringify(c.name) + '; ' + jid(c.name) + '.$iface = true;');
    } catch (e) { if (e instanceof CSError) return { errors: [{ file: e.file || files[FI].name, line: e.line, col: e.col, msg: e.message }] }; throw e; }
    const classes = Object.keys(CL).filter(k => CL[k].kind !== 'interface');
    const userNames = new Set([...Object.keys(CL), ...Object.keys(ENUMS)].map(jid));
    const src = '"use strict";\nlet $ln = 0; const $G = $.guard;\nconst {' + LIB_NAMES.filter(n => !userNames.has(n)).join(', ') + '} = $L;\nconst $NC = $.NC;\n' + out.join('\n') + '\n' + statics.join('\n') +
      '\nreturn { classes: {' + classes.map(k => JSON.stringify(k) + ': ' + jid(k)).join(', ') + '}, line: () => $ln, mb: {' + classes.filter(k => isMB(k)).map(k => JSON.stringify(k) + ': ' + JSON.stringify(CL[k].fi)).join(', ') + '} };';
    return { src, files: files.map(f => f.name), mbByFile: classes.filter(k => isMB(k)).map(k => ({ cls: k, fi: CL[k].fi })) };
  }
  // ======================================================================
  //  4) BIBLIOTECA ESTILO UNITY (conectada al motor de Forja)
  // ======================================================================
  const LIB_NAMES = ['CSObject', 'CSStruct', 'MonoBehaviour', 'Behaviour', 'Component', 'ScriptableObject', 'StateMachineBehaviour', 'Object', 'EventArgs',
    'Exception', 'ArgumentException', 'ArgumentNullException', 'ArgumentOutOfRangeException', 'InvalidOperationException', 'NullReferenceException', 'IndexOutOfRangeException', 'DivideByZeroException', 'KeyNotFoundException', 'NotImplementedException', 'NotSupportedException', 'FormatException', 'InvalidCastException', 'SwitchExpressionException', 'OverflowException',
    'Vector2', 'Vector3', 'Vector2Int', 'Vector3Int', 'Color', 'Color32', 'Quaternion', 'Rect', 'Mathf', 'Math', 'Random', 'Time', 'Input', 'KeyCode', 'Debug', 'GameObject', 'Transform', 'Rigidbody2D', 'Collider2D', 'BoxCollider2D', 'CircleCollider2D', 'Collision2D', 'ForceMode2D', 'RigidbodyType2D', 'SpriteRenderer', 'Animator', 'AudioSource', 'Text', 'TextMeshProUGUI', 'TMP_Text',
    'PlayerPrefs', 'SceneManager', 'Application', 'Camera', 'Screen', 'Cursor', 'WaitForSeconds', 'WaitForSecondsRealtime', 'WaitUntil', 'WaitWhile', 'WaitForEndOfFrame', 'WaitForFixedUpdate', 'Coroutine', 'Physics2D', 'RaycastHit2D', 'LayerMask', 'Resources', 'JsonUtility',
    'List', 'Dictionary', 'HashSet', 'Queue', 'Stack', 'KeyValuePair', 'LinkedList', 'SortedDictionary', 'Array', 'String', 'StringBuilder', 'Convert', 'Enum', 'Tuple', 'ValueTuple', 'TimeSpan', 'DateTime', 'Environment', 'Console', 'Guid', 'Char', 'BitConverter',
    'CS_int', 'CS_float', 'CS_double', 'CS_string', 'CS_bool', 'CS_char', 'CS_long', 'CS_object', 'CS_decimal', 'CS_byte', 'CS_short', 'CS_uint', 'CS_var',
    'Destroy', 'DestroyImmediate', 'Instantiate', 'DontDestroyOnLoad', 'FindObjectOfType', 'FindObjectsOfType', 'FindFirstObjectByType', 'FindAnyObjectByType', 'FindObjectsByType', 'print',
    'Global', 'Forja', 'Sonido', 'Bloques', 'Hper', 'Mover', 'Gun', 'Sword', 'Bomb', 'Damager', 'GameLabel', 'Billboard', 'ParticleEffect', 'Switch', 'Body', 'RigidBody', 'PY', 'math', 'random', 'time', 'JAVA', 'JMath', 'CPP', 'Arrays', 'Collections'];

  function makeRuntime(RT, compiled) {
    // ---------- utilidades internas ----------
    const NC = { nc: true };
    const isFn = (f) => typeof f === 'function';
    let guardN = 0;
    const $ = { NC };
    $.guard = () => { if (++guardN > 4000000) { guardN = 0; throw new Exception('Un ciclo (while / for) no termina nunca: el juego se habría congelado'); } };
    $.resetGuard = () => { guardN = 0; };
    // ¿"es null"? (en Unity un objeto destruido también cuenta como null)
    const dead = (v) => v == null || (v instanceof UObject && v.$isDead());
    $.isNull = (v) => dead(v);
    $.nn = (a, b) => dead(a) ? b() : a;
    function str(v) {
      if (v === null || v === undefined) return '';
      if (typeof v === 'string') return v;
      if (typeof v === 'boolean') return v ? 'True' : 'False';
      if (typeof v === 'number') { if (Number.isInteger(v)) return String(v); if (!isFinite(v)) return v > 0 ? '∞' : v < 0 ? '-∞' : 'NaN'; return String(Number(v.toPrecision(7))); }
      if (isFn(v.ToString)) return v.ToString();
      if (Array.isArray(v)) return 'System.Collections.Generic.List';
      return String(v);
    }
    $.str = str;
    $.cat = (a, b) => str(a) + str(b);
    const opOf = (a, b, n) => { const A = a && a.constructor && a.constructor['$op_' + n]; if (A) return A; const B = b && b.constructor && b.constructor['$op_' + n]; return B || null; };
    $.add = (a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return a + b;
      if (typeof a === 'string' || typeof b === 'string') return str(a) + str(b);
      if (isFn(a) || isFn(b)) return combine(a, b);
      if (a == null && b && b.$vec) return b;
      const o = opOf(a, b, 'add'); if (o) return o(a, b);
      if (a && a.$vec) return a.$add(b);
      if (a == null || b == null) return str(a) + str(b);
      return Number(a) + Number(b);
    };
    $.sub = (a, b) => { if (typeof a === 'number' && typeof b === 'number') return a - b; if (isFn(a)) return uncombine(a, b); const o = opOf(a, b, 'sub'); if (o) return o(a, b); if (a && a.$vec) return a.$sub(b); return Number(a) - Number(b); };
    $.mul = (a, b) => { if (typeof a === 'number' && typeof b === 'number') return a * b; const o = opOf(a, b, 'mul'); if (o) return o(a, b); if (a && a.$vec) return a.$mul(b); if (b && b.$vec) return b.$mul(a); return Number(a) * Number(b); };
    $.div = (a, b) => { if (typeof a === 'number' && typeof b === 'number') return a / b; const o = opOf(a, b, 'div'); if (o) return o(a, b); if (a && a.$vec) return a.$mul(1 / b); return Number(a) / Number(b); };
    $.idiv = (a, b) => { if (b === 0) throw new DivideByZeroException('Dividir un número entero por 0'); return Math.trunc(a / b); };
    $.imul = (a, b) => Math.trunc(a * b);
    $.imod = (a, b) => { if (b === 0) throw new DivideByZeroException('Dividir un número entero por 0'); return a % b; };
    $.mod = (a, b) => { const o = opOf(a, b, 'mod'); if (o) return o(a, b); return Number(a) % Number(b); };
    $.neg = (a) => { if (typeof a === 'number') return -a; const o = a && a.constructor && a.constructor.$op_sub1; if (o) return o(a); if (a && a.$vec) return a.$mul(-1); return -a; };
    $.eq = (a, b) => {
      if (a === b) return true;
      if (a == null || b == null) return dead(a) && dead(b);
      if (typeof a === 'number' || typeof a === 'string' || typeof a === 'boolean') return a === b;
      const o = opOf(a, b, 'eq'); if (o) return !!o(a, b);
      if (a.$vec && b.$vec) return a.Equals(b);
      if (a instanceof CSStruct && b instanceof CSStruct) return a.Equals(b);
      if (a instanceof UObject && b instanceof UObject) return a.$actor && a.$actor === b.$actor && a.constructor === b.constructor && (a.$beh === b.$beh);
      return false;
    };
    $.cmp = (a, b, op) => { const o = opOf(a, b, { '<': 'lt', '>': 'gt', '<=': 'le', '>=': 'ge' }[op]); if (o) return !!o(a, b); switch (op) { case '<': return a < b; case '>': return a > b; case '<=': return a <= b; default: return a >= b; } };
    $.cp = (v) => (v && (v.$vec || v instanceof CSStruct)) ? v.$clone() : v;
    $.toInt = (v) => { if (typeof v === 'string') return v.length === 1 ? v.charCodeAt(0) : Math.trunc(Number(v)); if (typeof v === 'boolean') return v ? 1 : 0; return Math.trunc(Number(v)) || 0; };
    $.toNum = (v) => { if (typeof v === 'string' && v.length === 1 && isNaN(Number(v))) return v.charCodeAt(0); return Number(v) || 0; };
    $.toChar = (v) => typeof v === 'number' ? String.fromCharCode(v) : String(v)[0] || '\0';
    $.interp = (parts) => parts.map(str).join('');
    $.fmt = (v, f) => fmtNum(v, f);
    function fmtNum(v, f) {
      if (f == null || f === '') return str(v);
      if (typeof v !== 'number') { if (v && isFn(v.ToString)) return v.ToString(f); return str(v); }
      const m = /^([FfNnDdPpXxCcEeGg])(\d*)$/.exec(f);
      if (m) { const k = m[1].toUpperCase(), d = m[2] === '' ? null : +m[2];
        if (k === 'F') return v.toFixed(d == null ? 2 : d);
        if (k === 'N') return v.toLocaleString('en-US', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
        if (k === 'D') { const s = String(Math.abs(Math.trunc(v))).padStart(d || 0, '0'); return (v < 0 ? '-' : '') + s; }
        if (k === 'P') return (v * 100).toFixed(d == null ? 2 : d) + ' %';
        if (k === 'X') return Math.trunc(v).toString(16).toUpperCase().padStart(d || 0, '0');
        if (k === 'C') return '$' + v.toFixed(d == null ? 2 : d);
        if (k === 'E') return v.toExponential(d == null ? 6 : d).toUpperCase();
        return str(v); }
      // formato con ceros: "0.00", "000", "#.##"
      const dot = f.indexOf('.'); const dec = dot < 0 ? 0 : f.length - dot - 1; const req = dot < 0 ? 0 : (f.slice(dot + 1).match(/0/g) || []).length;
      let s = v.toFixed(dec); if (dec > req) { s = s.replace(/0+$/, ''); const need = req; const parts = s.split('.'); if (parts[1] !== undefined && parts[1].length < need) parts[1] = parts[1].padEnd(need, '0'); s = parts[1] ? parts.join('.') : parts[0]; }
      const ip = dot < 0 ? f : f.slice(0, dot); const zeros = (ip.match(/0/g) || []).length; const [i0, d0] = s.split('.'); const neg = i0.startsWith('-'); let ii = neg ? i0.slice(1) : i0; ii = ii.padStart(zeros, '0'); if (zeros === 0 && ii === '0' && d0) ii = '';
      return (neg ? '-' : '') + ii + (d0 ? '.' + d0 : '');
    }
    // índices: listas, arreglos, textos, diccionarios y [ ] propios
    $.idx = (o, i, nul) => {
      if (o == null) { if (nul) return null; throw new NullReferenceException('Usaste [ ] en algo que es null'); }
      if (Array.isArray(o) || typeof o === 'string') { if (typeof i !== 'number' || i < 0 || i >= o.length || i !== Math.floor(i)) throw new (o instanceof List ? ArgumentOutOfRangeException : IndexOutOfRangeException)('La posición ' + i + ' está fuera de la lista (tiene ' + o.length + ' elementos, de 0 a ' + (o.length - 1) + ')'); return o[i]; }
      if (isFn(o.$get)) return o.$get(i);
      return o[i];
    };
    $.setIdx = (o, i, v) => {
      if (o == null) throw new NullReferenceException('Usaste [ ] en algo que es null');
      if (Array.isArray(o)) { if (typeof i !== 'number' || i < 0 || i >= o.length) throw new IndexOutOfRangeException('La posición ' + i + ' está fuera de la lista (tiene ' + o.length + ' elementos)'); o[i] = v; return v; }
      if (isFn(o.$set)) { o.$set(i, v); return v; }
      o[i] = v; return v;
    };
    $.incIdx = (o, i, d, post) => { const old = $.idx(o, i); $.setIdx(o, i, old + d); return post ? old : old + d; };
    $.iter = (o) => { if (o == null) throw new NullReferenceException('foreach sobre algo que es null'); if (typeof o === 'string' || o[Symbol.iterator]) return o; if (isFn(o.GetEnumerator)) return o.GetEnumerator(); throw new InvalidOperationException('No se puede recorrer con foreach'); };
    $.decon = (v) => { if (v == null) return []; if (Array.isArray(v)) return v; if (v instanceof KeyValuePair) return [v.Key, v.Value]; if (isFn(v.Deconstruct)) { const r = []; const refs = [0, 1, 2, 3].map(i => ({ get v() { return r[i]; }, set v(x) { r[i] = x; } })); v.Deconstruct(...refs); return r; } if (v.$vec) return [v.x, v.y, v.z]; return [v]; };
    $.iterDecon = function* (o) { for (const x of $.iter(o)) yield $.decon(x); };
    $.tuple = (items) => { const t = $.arr(items); t.$tuple = true; return t; };
    $.arr = (items) => { Object.setPrototypeOf(items, CSArray.prototype); return items; };
    $.newArr = (dims, def) => { const mk = (k) => { const n = Math.max(0, Math.trunc(dims[k])); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = k + 1 < dims.length ? mk(k + 1) : def(); return $.arr(a); }; return mk(0); };
    $.initInto = (target, kind, items) => { if (!target) return target; for (const it of items) { if (Array.isArray(it) && kind === 'coll' && target instanceof Dictionary) target.Add(it[0], it[1]); else target.Add(it); } return target; };
    $.ref = (get, set) => ({ get v() { return get(); }, set v(x) { set(x); } });
    const boundCache = new WeakMap();
    $.bind = (obj, name) => { let m = boundCache.get(obj); if (!m) { m = {}; boundCache.set(obj, m); } return m[name] || (m[name] = obj[name].bind(obj)); };
    $.pick = (a, sigs, base) => {
      const n = a.length; let best = null, bs = -1;
      for (const s of sigs) { if (n < s.n || n > s.max) continue; let sc = 1; s.types.forEach((t, i) => { if (i >= n) return; const v = a[i]; if (!t) return; if (typeMatch(v, t)) sc += 2; else if (v != null && (typeof v === 'number') !== NUM_NAMES.has(t)) sc -= 3; }); if (sc > bs) { bs = sc; best = s; } }
      if (!best) throw new ArgumentException('No hay una versión de ' + base.replace(/^\$ctor_/, '') + ' que reciba ' + n + ' valor(es)');
      return base + '$' + best.i;
    };
    const NUM_NAMES = new Set(['int', 'float', 'double', 'long', 'short', 'byte', 'decimal', 'uint']);
    function typeMatch(v, t) {
      if (NUM_NAMES.has(t)) return typeof v === 'number' && (t !== 'int' && t !== 'long' || Number.isInteger(v));
      if (t === 'string') return typeof v === 'string'; if (t === 'bool') return typeof v === 'boolean'; if (t === 'char') return typeof v === 'string' && v.length === 1;
      if (t === 'object') return true;
      return $.is(v, t);
    }
    $.is = (v, t) => {
      if (v == null || dead(v)) return false;
      if (t === 'object' || t === 'Object') return true;
      if (NUM_NAMES.has(t)) return typeof v === 'number' && (t === 'int' || t === 'long' || t === 'short' || t === 'byte' ? Number.isInteger(v) : true);
      if (t === 'string' || t === 'String') return typeof v === 'string'; if (t === 'bool' || t === 'Boolean') return typeof v === 'boolean';
      if (/\[\]$/.test(t)) return Array.isArray(v);
      if (t === 'GameObject') return v instanceof GameObject;
      for (let c = v.constructor; c && c !== Object; c = Object.getPrototypeOf(c)) { if (c.$name === t || c.name === t) return true; if (c.$if && c.$if.includes(t)) return true; }
      if (v.$comp === t) return true;
      return false;
    };
    $.as = (v, t) => $.is(v, t) ? v : null;
    $.cast = (v, t) => { if (v == null) return v; if (/^(Vector2|Vector3)$/.test(t) && v.$vec) return t === 'Vector2' ? new Vector2(v.x, v.y) : new Vector3(v.x, v.y, v.z); if (!$.is(v, t) && !(typeof v === 'number' && ENUM_T.has(t))) throw new InvalidCastException('No se puede convertir ' + typeName(v) + ' a ' + t); return v; };
    const ENUM_T = new Set();
    $.enumOf = (name, items) => { ENUM_T.add(name); const o = Object.assign(Object.create(null), items); const names = {}; for (const k in items) names[items[k]] = k; Object.defineProperty(o, '$names', { value: names }); Object.defineProperty(o, '$name', { value: name }); return Object.freeze(o); };
    const typeName = (v) => v == null ? 'null' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float') : typeof v === 'string' ? 'string' : typeof v === 'boolean' ? 'bool' : (v.constructor && (v.constructor.$name || v.constructor.name)) || 'object';
    $.type = (n) => new CSType(n);
    $.ex = (e) => {
      if (e instanceof Exception) return e;
      if (e instanceof TypeError) { const m = /reading '([^']+)'|of (?:null|undefined) \(reading '([^']+)'\)|setting '([^']+)'/.exec(e.message || ''); const p = m ? (m[1] || m[2] || m[3]) : null;
        if (/null|undefined/.test(e.message)) return new NullReferenceException(p ? 'Intentaste usar ".' + p + '" de algo que es null (no existe o ya se destruyó)' : 'Usaste algo que es null');
        if (/is not a function/.test(e.message)) { const f = /\.?([A-Za-z0-9_$]+) is not a function/.exec(e.message); return new MissingMethodException('No existe el método ' + (f ? f[1] : '') + ' (revisa el nombre y las mayúsculas)'); }
        return new Exception(e.message); }
      if (e instanceof ReferenceError) { const f = /(\S+) is not defined/.exec(e.message); return new Exception('No existe "' + (f ? f[1] : '?') + '" (revisa el nombre y las mayúsculas)'); }
      if (e instanceof RangeError) return new Exception(/call stack/.test(e.message) ? 'Un método se llama a sí mismo sin parar (recursión infinita)' : e.message);
      return new Exception(String(e && e.message || e));
    };
    $.baseInit = (self, lib, args) => { if (/Exception/.test(lib) && args.length) { self.Message = str(args[0]); self.message = self.Message; } };

    // ---------- delegados (+= y -= de eventos) ----------
    function combine(a, b) { if (!a) return b; if (!b) return a; const list = [...(a.$list || [a]), ...(b.$list || [b])]; const f = (...x) => { let r; for (const g of list) r = g(...x); return r; }; f.$list = list; return f; }
    function uncombine(a, b) { if (!a) return null; const list = (a.$list || [a]).slice(); const rm = b && (b.$list || [b]); if (rm) for (const g of rm) { const i = list.lastIndexOf(g); if (i >= 0) list.splice(i, 1); } if (!list.length) return null; if (list.length === 1) return list[0]; const f = (...x) => { let r; for (const g of list) r = g(...x); return r; }; f.$list = list; return f; }
    if (!Function.prototype.Invoke) Object.defineProperty(Function.prototype, 'Invoke', { value: function (...a) { return this(...a); }, configurable: true, writable: true });

    // ---------- objetos base ----------
    class CSObject {
      constructor() { }
      ToString() { return this.constructor.$name || this.constructor.name; }
      toString() { return this.ToString(); }
      Equals(o) { return $.eq(this, o); }
      GetHashCode() { return 0; }
      GetType() { return new CSType(this.constructor.$name || this.constructor.name); }
      $ctor_CSObject() { }
    }
    class CSStruct extends CSObject { $clone() { const c = Object.create(Object.getPrototypeOf(this)); for (const k of Object.keys(this)) c[k] = $.cp(this[k]); return c; } Equals(o) { if (!o || o.constructor !== this.constructor) return false; return Object.keys(this).every(k => $.eq(this[k], o[k])); } }
    class CSType extends CSObject { constructor(n) { super(); this.Name = n; this.FullName = n; } ToString() { return this.Name; } Equals(o) { return o instanceof CSType && o.Name === this.Name; } }
    class Exception extends Error {
      constructor(msg) { super(msg === NC || msg === undefined ? '' : str(msg)); if (msg === NC) return; this.Message = this.message; }
      get Message() { return this.message; } set Message(v) { this.message = v; }
      get StackTrace() { return ''; } ToString() { return (this.constructor.$name || this.constructor.name) + ': ' + this.message; } GetType() { return new CSType(this.constructor.$name || this.constructor.name); }
      $ctor_Exception(m) { if (m !== undefined) this.message = str(m); }
    }
    const exc = (n) => { const C = class extends Exception { }; Object.defineProperty(C, 'name', { value: n }); C.$name = n; return C; };
    const ArgumentException = exc('ArgumentException'), ArgumentNullException = exc('ArgumentNullException'), ArgumentOutOfRangeException = exc('ArgumentOutOfRangeException'), InvalidOperationException = exc('InvalidOperationException'), NullReferenceException = exc('NullReferenceException'), IndexOutOfRangeException = exc('IndexOutOfRangeException'), DivideByZeroException = exc('DivideByZeroException'), KeyNotFoundException = exc('KeyNotFoundException'), NotImplementedException = exc('NotImplementedException'), NotSupportedException = exc('NotSupportedException'), FormatException = exc('FormatException'), InvalidCastException = exc('InvalidCastException'), SwitchExpressionException = exc('SwitchExpressionException'), OverflowException = exc('OverflowException'), MissingMethodException = exc('MissingMethodException');
    Exception.$name = 'Exception';
    class EventArgs extends CSObject { } EventArgs.Empty = new EventArgs();

    // ---------- vectores y colores ----------
    const R2 = (v) => Math.round(v * 100) / 100;
    class Vector3 {
      constructor(x, y, z) { this.x = +x || 0; this.y = +y || 0; this.z = +z || 0; }
      get $vec() { return true; }
      $clone() { return new this.constructor(this.x, this.y, this.z); }
      $add(b) { if (typeof b === 'number') return new this.constructor(this.x + b, this.y + b, this.z + b); return new (this instanceof Vector2 && b instanceof Vector2 ? Vector2 : (this instanceof Vector2 ? Vector2 : Vector3))(this.x + b.x, this.y + b.y, this.z + (b.z || 0)); }
      $sub(b) { return new (this instanceof Vector2 ? Vector2 : Vector3)(this.x - b.x, this.y - b.y, this.z - (b.z || 0)); }
      $mul(k) { if (k && k.$vec) return new this.constructor(this.x * k.x, this.y * k.y, this.z * k.z); return new this.constructor(this.x * k, this.y * k, this.z * k); }
      get magnitude() { return Math.hypot(this.x, this.y, this.z); }
      get sqrMagnitude() { return this.x * this.x + this.y * this.y + this.z * this.z; }
      get normalized() { const m = this.magnitude; return m > 1e-5 ? this.$mul(1 / m) : new this.constructor(0, 0, 0); }
      Normalize() { const n = this.normalized; this.x = n.x; this.y = n.y; this.z = n.z; }
      Set(x, y, z) { this.x = +x || 0; this.y = +y || 0; this.z = +z || 0; }
      Equals(o) { return !!o && o.$vec && Math.abs(this.x - o.x) < 1e-5 && Math.abs(this.y - o.y) < 1e-5 && Math.abs(this.z - (o.z || 0)) < 1e-5; }
      ToString(f) { const p = (v) => f ? fmtNum(v, f) : v.toFixed(2); return '(' + p(this.x) + ', ' + p(this.y) + (this instanceof Vector2 ? '' : ', ' + p(this.z)) + ')'; }
      toString() { return this.ToString(); }
      GetHashCode() { return 0; }
      get Item() { return this; }
      $get(i) { return [this.x, this.y, this.z][i]; } $set(i, v) { this[['x', 'y', 'z'][i]] = v; }
      static Distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)); }
      static Dot(a, b) { return a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0); }
      static Cross(a, b) { return new Vector3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
      static Lerp(a, b, t) { t = Math.max(0, Math.min(1, t)); return new this(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, (a.z || 0) + ((b.z || 0) - (a.z || 0)) * t); }
      static LerpUnclamped(a, b, t) { return new this(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, (a.z || 0) + ((b.z || 0) - (a.z || 0)) * t); }
      static MoveTowards(a, b, d) { const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0), m = Math.hypot(dx, dy, dz); if (m <= d || m === 0) return new this(b.x, b.y, b.z); return new this(a.x + dx / m * d, a.y + dy / m * d, (a.z || 0) + dz / m * d); }
      static Angle(a, b) { const d = Math.sqrt(a.sqrMagnitude * b.sqrMagnitude); if (d < 1e-15) return 0; return Math.acos(Math.max(-1, Math.min(1, this.Dot(a, b) / d))) * 180 / Math.PI; }
      static SignedAngle(a, b) { const ang = Vector2.Angle(a, b); return a.x * b.y - a.y * b.x < 0 ? -ang : ang; }
      static ClampMagnitude(v, m) { return v.magnitude > m ? v.normalized.$mul(m) : v.$clone(); }
      static Scale(a, b) { return new this(a.x * b.x, a.y * b.y, (a.z || 0) * (b.z || 0)); }
      static Min(a, b) { return new this(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z || 0, b.z || 0)); }
      static Max(a, b) { return new this(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z || 0, b.z || 0)); }
      static Reflect(v, n) { const d = 2 * this.Dot(v, n); return new this(v.x - d * n.x, v.y - d * n.y, (v.z || 0) - d * (n.z || 0)); }
      static Perpendicular(v) { return new Vector2(-v.y, v.x); }
      static SmoothDamp(cur, target, vel, time, maxSpeed, dt) { const x = Mathf.SmoothDamp(cur.x, target.x, { get v() { return vel.v.x; }, set v(n) { const c = vel.v; c.x = n; vel.v = c; } }, time, maxSpeed, dt); const y = Mathf.SmoothDamp(cur.y, target.y, { get v() { return vel.v.y; }, set v(n) { const c = vel.v; c.y = n; vel.v = c; } }, time, maxSpeed, dt); return new this(x, y, cur.z); }
      static get zero() { return new this(0, 0, 0); } static get one() { return new this(1, 1, 1); } static get up() { return new this(0, 1, 0); } static get down() { return new this(0, -1, 0); }
      static get left() { return new this(-1, 0, 0); } static get right() { return new this(1, 0, 0); } static get forward() { return new this(0, 0, 1); } static get back() { return new this(0, 0, -1); }
      static get positiveInfinity() { return new this(Infinity, Infinity, Infinity); }
    }
    class Vector2 extends Vector3 { constructor(x, y) { super(x, y, 0); } $clone() { return new Vector2(this.x, this.y); } static get one() { return new Vector2(1, 1); } }
    class Vector2Int extends Vector2 { constructor(x, y) { super(Math.round(+x || 0), Math.round(+y || 0)); } $clone() { return new Vector2Int(this.x, this.y); } ToString() { return '(' + this.x + ', ' + this.y + ')'; } static RoundToInt(v) { return new Vector2Int(Math.round(v.x), Math.round(v.y)); } static FloorToInt(v) { return new Vector2Int(Math.floor(v.x), Math.floor(v.y)); } }
    class Vector3Int extends Vector3 { constructor(x, y, z) { super(Math.round(+x || 0), Math.round(+y || 0), Math.round(+z || 0)); } ToString() { return '(' + this.x + ', ' + this.y + ', ' + this.z + ')'; } }
    Vector3.$name = 'Vector3'; Vector2.$name = 'Vector2';
    class Quaternion { constructor(x, y, z, w) { this.z = 0; this.x = 0; this.y = 0; this.w = 1; if (w !== undefined) { this.x = x; this.y = y; this.z = z; this.w = w; } } get $vec() { return false; } $clone() { const q = new Quaternion(); q.ez = this.ez || 0; return q; }
      static get identity() { const q = new Quaternion(); q.ez = 0; return q; } static Euler(x, y, z) { if (x && x.$vec) { z = x.z; } const q = new Quaternion(); q.ez = +z || 0; return q; } static AngleAxis(a) { const q = new Quaternion(); q.ez = +a || 0; return q; }
      get eulerAngles() { return new Vector3(0, 0, ((this.ez || 0) % 360 + 360) % 360); } static Lerp(a, b, t) { const q = new Quaternion(); q.ez = Mathf.LerpAngle(a.ez || 0, b.ez || 0, t); return q; } static Slerp(a, b, t) { return Quaternion.Lerp(a, b, t); }
      static RotateTowards(a, b, d) { const q = new Quaternion(); q.ez = Mathf.MoveTowardsAngle(a.ez || 0, b.ez || 0, d); return q; } static LookRotation(f) { const q = new Quaternion(); q.ez = Math.atan2(f.y, f.x) * 180 / Math.PI - 90; return q; }
      static FromToRotation(a, b) { const q = new Quaternion(); q.ez = Vector2.SignedAngle(a, b); return q; } static Angle(a, b) { return Math.abs(Mathf.DeltaAngle(a.ez || 0, b.ez || 0)); } ToString() { return '(0, 0, ' + (this.ez || 0).toFixed(1) + '°)'; } Equals(o) { return o instanceof Quaternion && Math.abs((o.ez || 0) - (this.ez || 0)) < 1e-4; } }
    Quaternion.$op_mul = (a, b) => { if (b && b.$vec) { const r = (a.ez || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return new b.constructor(b.x * c - b.y * s, b.x * s + b.y * c, b.z); } const q = new Quaternion(); q.ez = (a.ez || 0) + (b.ez || 0); return q; };
    class Color { constructor(r, g, b, a) { this.r = +r || 0; this.g = +g || 0; this.b = +b || 0; this.a = a === undefined ? 1 : +a; } $clone() { return new Color(this.r, this.g, this.b, this.a); }
      Equals(o) { return o instanceof Color && ['r', 'g', 'b', 'a'].every(k => Math.abs(this[k] - o[k]) < 1e-3); } ToString() { return 'RGBA(' + [this.r, this.g, this.b, this.a].map(v => v.toFixed(3)).join(', ') + ')'; }
      get $hex() { const h = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0'); return '#' + h(this.r) + h(this.g) + h(this.b); }
      static $from(hex, a) { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || '#ffffff') || [0, 'ff', 'ff', 'ff']; return new Color(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255, a == null ? 1 : a); }
      static Lerp(a, b, t) { t = Math.max(0, Math.min(1, t)); return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t); }
      static HSVToRGB(h, s, v) { const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s); const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6]; return new Color(r, g, b, 1); }
      get $vec() { return false; } }
    Color.$op_mul = (a, b) => typeof b === 'number' ? new Color(a.r * b, a.g * b, a.b * b, a.a * b) : typeof a === 'number' ? new Color(b.r * a, b.g * a, b.b * a, b.a * a) : new Color(a.r * b.r, a.g * b.g, a.b * b.b, a.a * b.a);
    Color.$op_add = (a, b) => new Color(a.r + b.r, a.g + b.g, a.b + b.b, a.a + b.a);
    Color.$op_eq = (a, b) => a.Equals(b);
    Object.entries({ red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1], white: [1, 1, 1], black: [0, 0, 0], yellow: [1, 0.92, 0.016], cyan: [0, 1, 1], magenta: [1, 0, 1], gray: [0.5, 0.5, 0.5], grey: [0.5, 0.5, 0.5], clear: [0, 0, 0, 0] }).forEach(([k, v]) => Object.defineProperty(Color, k, { get: () => new Color(v[0], v[1], v[2], v[3] === undefined ? 1 : v[3]) }));
    class Color32 extends Color { constructor(r, g, b, a) { super(r / 255, g / 255, b / 255, (a === undefined ? 255 : a) / 255); } }
    class Rect extends CSStruct { constructor(x, y, w, h) { super(); this.x = +x || 0; this.y = +y || 0; this.width = +w || 0; this.height = +h || 0; } Contains(p) { return p.x >= this.x && p.x <= this.x + this.width && p.y >= this.y && p.y <= this.y + this.height; } Overlaps(o) { return this.x < o.x + o.width && o.x < this.x + this.width && this.y < o.y + o.height && o.y < this.y + this.height; } get center() { return new Vector2(this.x + this.width / 2, this.y + this.height / 2); } }

    // ---------- matemática ----------
    const Mathf = {
      PI: Math.PI, Deg2Rad: Math.PI / 180, Rad2Deg: 180 / Math.PI, Infinity: Infinity, NegativeInfinity: -Infinity, Epsilon: 1.4e-45,
      Abs: Math.abs, Sqrt: (v) => Math.sqrt(v), Sin: Math.sin, Cos: Math.cos, Tan: Math.tan, Asin: Math.asin, Acos: Math.acos, Atan: Math.atan, Atan2: Math.atan2, Pow: Math.pow, Exp: Math.exp, Log: (v, b) => b === undefined ? Math.log(v) : Math.log(v) / Math.log(b), Log10: Math.log10,
      Min: (...a) => Math.min(...(a.length === 1 && Array.isArray(a[0]) ? a[0] : a)), Max: (...a) => Math.max(...(a.length === 1 && Array.isArray(a[0]) ? a[0] : a)),
      Round: (v) => { const f = Math.floor(v), d = v - f; if (d === 0.5) return f % 2 === 0 ? f : f + 1; return Math.round(v); }, Floor: Math.floor, Ceil: Math.ceil,
      RoundToInt: (v) => Mathf.Round(v), FloorToInt: Math.floor, CeilToInt: Math.ceil, Sign: (v) => v >= 0 ? 1 : -1,
      Clamp: (v, a, b) => Math.max(a, Math.min(b, v)), Clamp01: (v) => Math.max(0, Math.min(1, v)),
      Lerp: (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t)), LerpUnclamped: (a, b, t) => a + (b - a) * t, InverseLerp: (a, b, v) => a === b ? 0 : Math.max(0, Math.min(1, (v - a) / (b - a))),
      MoveTowards: (a, b, d) => Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d,
      SmoothStep: (a, b, t) => { t = Math.max(0, Math.min(1, t)); t = -2 * t * t * t + 3 * t * t; return b * t + a * (1 - t); },
      Approximately: (a, b) => Math.abs(b - a) < Math.max(1e-6 * Math.max(Math.abs(a), Math.abs(b)), 1e-6),
      Repeat: (t, l) => Math.max(0, Math.min(l, t - Math.floor(t / l) * l)), PingPong: (t, l) => { t = Mathf.Repeat(t, l * 2); return l - Math.abs(t - l); },
      DeltaAngle: (a, b) => { let d = Mathf.Repeat(b - a, 360); if (d > 180) d -= 360; return d; }, LerpAngle: (a, b, t) => { let d = Mathf.Repeat(b - a, 360); if (d > 180) d -= 360; return a + d * Math.max(0, Math.min(1, t)); },
      MoveTowardsAngle: (a, b, m) => { const d = Mathf.DeltaAngle(a, b); if (-m < d && d < m) return b; return Mathf.MoveTowards(a, a + d, m); },
      SmoothDamp: (cur, target, vel, time, maxSpeed, dt) => { dt = dt === undefined ? Time.deltaTime : dt; time = Math.max(0.0001, time); const omega = 2 / time, x = omega * dt, exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x); let change = cur - target; const orig = target; const maxC = (maxSpeed === undefined ? Infinity : maxSpeed) * time; change = Math.max(-maxC, Math.min(maxC, change)); target = cur - change; const temp = (vel.v + omega * change) * dt; vel.v = (vel.v - omega * temp) * exp; let o = target + (change + temp) * exp; if ((orig - cur > 0) === (o > orig)) { o = orig; vel.v = (o - orig) / dt; } return o; },
      PerlinNoise: (x, y) => { const f = (t) => t * t * t * (t * (t * 6 - 15) + 10); const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }; const g = (i, j, dx, dy) => { const a = h(i, j) * Math.PI * 2; return Math.cos(a) * dx + Math.sin(a) * dy; }; const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = f(xf), v = f(yf); const n = (g(xi, yi, xf, yf) * (1 - u) + g(xi + 1, yi, xf - 1, yf) * u) * (1 - v) + (g(xi, yi + 1, xf, yf - 1) * (1 - u) + g(xi + 1, yi + 1, xf - 1, yf - 1) * u) * v; return Math.max(0, Math.min(1, n * 0.7071 + 0.5)); },
      IsPowerOfTwo: (v) => v > 0 && (v & (v - 1)) === 0, ClosestPowerOfTwo: (v) => Math.pow(2, Math.round(Math.log2(v))), GammaToLinearSpace: (v) => Math.pow(v, 2.2)
    };
    const MathCS = { PI: Math.PI, E: Math.E, Abs: Math.abs, Sqrt: Math.sqrt, Sin: Math.sin, Cos: Math.cos, Tan: Math.tan, Asin: Math.asin, Acos: Math.acos, Atan: Math.atan, Atan2: Math.atan2, Pow: Math.pow, Exp: Math.exp, Log: Mathf.Log, Log10: Math.log10, Log2: Math.log2,
      Min: Math.min, Max: Math.max, Floor: Math.floor, Ceiling: Math.ceil, Round: (v, d) => { if (d) { const k = Math.pow(10, d); return Mathf.Round(v * k) / k; } return Mathf.Round(v); }, Truncate: Math.trunc, Sign: Math.sign, Clamp: Mathf.Clamp, Cbrt: Math.cbrt, Hypot: Math.hypot, MaxMagnitude: (a, b) => Math.abs(a) >= Math.abs(b) ? a : b };
    class Random { constructor(seed) { this.s = seed === undefined ? (Math.random() * 2147483647) | 0 : seed | 0; }
      $r() { if (this.s === undefined) return Math.random(); this.s = (this.s * 1103515245 + 12345) & 0x7fffffff; return this.s / 0x80000000; }
      Next(a, b) { if (a === undefined) return Math.floor(this.$r() * 2147483647); if (b === undefined) { b = a; a = 0; } return a + Math.floor(this.$r() * (b - a)); }
      NextDouble() { return this.$r(); }
      static Range(a, b, ints) { if (ints) return b <= a ? a : a + Math.floor(Math.random() * (b - a)); return a + Math.random() * (b - a); }
      static get value() { return Math.random(); } static InitState() { }
      static get insideUnitCircle() { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()); return new Vector2(Math.cos(a) * r, Math.sin(a) * r); }
      static get onUnitSphere() { const a = Math.random() * Math.PI * 2; return new Vector3(Math.cos(a), Math.sin(a), 0); }
      static get insideUnitSphere() { return Random.insideUnitCircle; }
      static get rotation() { return Quaternion.Euler(0, 0, Math.random() * 360); }
      static ColorHSV() { return Color.HSVToRGB(Math.random(), 0.5 + Math.random() * 0.5, 0.5 + Math.random() * 0.5); }
    }

    // ---------- textos, números y listas (métodos de C# sobre los tipos de JavaScript) ----------
    const def = (proto, name, fn, getter) => { if (Object.prototype.hasOwnProperty.call(proto, name)) return; Object.defineProperty(proto, name, getter ? { get: fn, configurable: true } : { value: fn, configurable: true, writable: true }); };
    const SP = String.prototype;
    def(SP, 'Length', function () { return this.length; }, true);
    const strM = { ToUpper() { return this.toUpperCase(); }, ToLower() { return this.toLowerCase(); }, ToUpperInvariant() { return this.toUpperCase(); }, ToLowerInvariant() { return this.toLowerCase(); }, Trim(c) { return c ? this.replace(new RegExp('^[' + c.replace(/[\]\\^-]/g, '\\$&') + ']+|[' + c.replace(/[\]\\^-]/g, '\\$&') + ']+$', 'g'), '') : this.trim(); }, TrimStart(...c) { if (!c.length) return this.trimStart(); let x = String(this); while (x && c.flat().includes(x[0])) x = x.slice(1); return x; }, TrimEnd(...c) { if (!c.length) return this.trimEnd(); let x = String(this); while (x && c.flat().includes(x[x.length - 1])) x = x.slice(0, -1); return x; },
      Contains(s) { return this.includes(str(s)); }, StartsWith(s) { return this.startsWith(str(s)); }, EndsWith(s) { return this.endsWith(str(s)); }, IndexOf(s, from) { return this.indexOf(str(s), from || 0); }, LastIndexOf(s) { return this.lastIndexOf(str(s)); }, IndexOfAny(cs) { let b = -1; for (const c of cs) { const i = this.indexOf(c); if (i >= 0 && (b < 0 || i < b)) b = i; } return b; },
      Substring(a, n) { if (a < 0 || a > this.length || (n !== undefined && (n < 0 || a + n > this.length))) throw new ArgumentOutOfRangeException('Substring fuera del texto (largo ' + this.length + ')'); return n === undefined ? this.slice(a) : this.substr(a, n); },
      Replace(a, b) { return this.split(str(a)).join(str(b)); }, Split(...seps) { seps = seps.flat ? seps.flat() : seps; const opts = seps.filter(s => typeof s === 'number'); seps = seps.filter(s => typeof s === 'string'); if (!seps.length) seps = [' ']; let parts = [String(this)]; for (const s of seps) parts = parts.flatMap(p => p.split(s)); if (opts.includes(1)) parts = parts.filter(p => p !== ''); return $.arr(parts); },
      Insert(i, s) { return this.slice(0, i) + s + this.slice(i); }, Remove(i, n) { return n === undefined ? this.slice(0, i) : this.slice(0, i) + this.slice(i + n); }, PadLeft(n, c) { return this.padStart(n, c || ' '); }, PadRight(n, c) { return this.padEnd(n, c || ' '); },
      ToCharArray() { return $.arr(Array.from(this)); }, ToString() { return String(this); }, Equals(o) { return String(this) === o; }, CompareTo(o) { return String(this) < o ? -1 : String(this) > o ? 1 : 0; }, GetHashCode() { let h = 0; for (const c of this) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }, Clone() { return String(this); } };
    for (const k in strM) def(SP, k, strM[k]);
    const NP = Number.prototype;
    def(NP, 'ToString', function (f) { return f ? fmtNum(+this, f) : str(+this); }); def(NP, 'CompareTo', function (o) { return this < o ? -1 : this > o ? 1 : 0; }); def(NP, 'Equals', function (o) { return +this === o; }); def(NP, 'GetHashCode', function () { return +this | 0; });
    def(Boolean.prototype, 'ToString', function () { return this.valueOf() ? 'True' : 'False'; }); def(Boolean.prototype, 'Equals', function (o) { return this.valueOf() === o; });
    // LINQ y compañía para arreglos y listas
    class CSArray extends Array { static get [Symbol.species]() { return Array; } }
    const AP = Array.prototype;
    const fnOf = (f) => f || ((x) => x);
    const cmpK = (ka, kb) => ka < kb ? -1 : ka > kb ? 1 : 0;
    const linq = {
      Where(f) { return $.arr(this.filter((x, i) => f(x, i))); }, Select(f) { return $.arr(this.map((x, i) => f(x, i))); }, SelectMany(f) { return $.arr(this.flatMap(x => [...f(x)])); },
      Any(f) { return f ? this.some(x => f(x)) : this.length > 0; }, All(f) { return this.every(x => f(x)); }, Count(f) { return f ? this.filter(x => f(x)).length : this.length; },
      Sum(f) { return this.reduce((s, x) => s + (f ? f(x) : x), 0); }, Average(f) { if (!this.length) throw new InvalidOperationException('Average de una lista vacía'); return this.Sum(f) / this.length; },
      Min(f) { if (!this.length) throw new InvalidOperationException('Min de una lista vacía'); return Math.min(...this.map(fnOf(f))); }, Max(f) { if (!this.length) throw new InvalidOperationException('Max de una lista vacía'); return Math.max(...this.map(fnOf(f))); },
      MinBy(f) { return this.reduce((b, x) => b === undefined || f(x) < f(b) ? x : b, undefined); }, MaxBy(f) { return this.reduce((b, x) => b === undefined || f(x) > f(b) ? x : b, undefined); },
      First(f) { const r = f ? this.find(x => f(x)) : this[0]; if (r === undefined) throw new InvalidOperationException('First: no hay ningún elemento'); return r; }, FirstOrDefault(f, d) { const r = f && isFn(f) ? this.find(x => f(x)) : this[0]; return r === undefined ? (d !== undefined ? d : (isFn(f) || f === undefined ? null : f)) : r; },
      Last(f) { const a = f ? this.filter(x => f(x)) : this; if (!a.length) throw new InvalidOperationException('Last: no hay ningún elemento'); return a[a.length - 1]; }, LastOrDefault(f) { const a = f ? this.filter(x => f(x)) : this; return a.length ? a[a.length - 1] : null; },
      Single(f) { const a = f ? this.filter(x => f(x)) : this; if (a.length !== 1) throw new InvalidOperationException('Single: no hay exactamente un elemento'); return a[0]; }, SingleOrDefault(f) { const a = f ? this.filter(x => f(x)) : this; return a.length === 1 ? a[0] : null; },
      OrderBy(f) { const r = $.arr(this.slice()); r.$keys = [[f, 1]]; return r.$sort(); }, OrderByDescending(f) { const r = $.arr(this.slice()); r.$keys = [[f, -1]]; return r.$sort(); },
      ThenBy(f) { const r = $.arr(this.slice()); r.$keys = (this.$keys || []).concat([[f, 1]]); return r.$sort(); }, ThenByDescending(f) { const r = $.arr(this.slice()); r.$keys = (this.$keys || []).concat([[f, -1]]); return r.$sort(); },
      $sort() { const ks = this.$keys; this.sort((a, b) => { for (const [f, d] of ks) { const c = cmpK(f(a), f(b)); if (c) return c * d; } return 0; }); return this; },
      Distinct() { return $.arr([...new Set(this)]); }, DistinctBy(f) { const s = new Set(); return $.arr(this.filter(x => { const k = f(x); if (s.has(k)) return false; s.add(k); return true; })); },
      Take(n) { return $.arr(this.slice(0, n)); }, Skip(n) { return $.arr(this.slice(n)); }, TakeWhile(f) { const r = []; for (const x of this) { if (!f(x)) break; r.push(x); } return $.arr(r); }, SkipWhile(f) { let i = 0; while (i < this.length && f(this[i])) i++; return $.arr(this.slice(i)); },
      ToList() { return new List(this); }, ToArray() { return $.arr(this.slice()); }, ToDictionary(kf, vf) { const d = new Dictionary(); for (const x of this) d.Add(kf(x), vf ? vf(x) : x); return d; }, ToHashSet() { return new HashSet(this); },
      Contains(v) { return this.some(x => $.eq(x, v)); }, Concat(o) { return $.arr(this.concat([...o])); }, Union(o) { return $.arr([...new Set([...this, ...o])]); }, Intersect(o) { const s = [...o]; return $.arr(this.filter(x => s.includes(x))); }, Except(o) { const s = [...o]; return $.arr(this.filter(x => !s.includes(x))); },
      Aggregate(a, b) { if (b === undefined) return this.reduce((x, y) => a(x, y)); return this.reduce((x, y) => b(x, y), a); }, ElementAt(i) { return $.idx(this, i); }, ElementAtOrDefault(i) { return this[i] === undefined ? null : this[i]; },
      GroupBy(f) { const m = new Map(); for (const x of this) { const k = f(x); if (!m.has(k)) m.set(k, $.arr([])); m.get(k).push(x); } return $.arr([...m].map(([k, v]) => { v.Key = k; return v; })); },
      Zip(o, f) { const b = [...o]; return $.arr(this.slice(0, Math.min(this.length, b.length)).map((x, i) => f ? f(x, b[i]) : $.tuple([x, b[i]]))); }, Append(x) { return $.arr(this.concat([x])); }, Prepend(x) { return $.arr([x].concat(this)); },
      SequenceEqual(o) { const b = [...o]; return b.length === this.length && this.every((x, i) => $.eq(x, b[i])); }, OfType(t) { return $.arr(this.filter(x => $.is(x, t))); }, Cast() { return $.arr(this.slice()); }, AsEnumerable() { return this; },
      GetLength(d) { return d ? (this[0] ? this[0].length : 0) : this.length; }, Clone() { return $.arr(this.slice()); }, GetEnumerator() { return this[Symbol.iterator](); },
      ToString() { return 'System.Collections.Generic.List'; }, Equals(o) { return this === o; },
      Reverse() { return $.arr(this.slice().reverse()); }
    };
    for (const k in linq) def(AP, k, linq[k]);
    def(AP, 'Length', function () { return this.length; }, true);
    def(AP, 'Item1', function () { return this[0]; }, true); def(AP, 'Item2', function () { return this[1]; }, true); def(AP, 'Item3', function () { return this[2]; }, true); def(AP, 'Item4', function () { return this[3]; }, true);
    // para que los generadores (IEnumerable con yield) también tengan LINQ
    const GenProto = Object.getPrototypeOf(function* () { }).prototype;
    for (const k of Object.keys(linq)) if (k !== 'Reverse' && k !== '$sort' && k !== 'GetLength') def(Object.getPrototypeOf(GenProto), k, function (...a) { return $.arr([...this])[k](...a); });
    def(Object.getPrototypeOf(GenProto), 'MoveNext', function () { const r = this.next(); this.Current = r.value; return !r.done; });

    class List extends Array {
      constructor(src) { super(); if (src !== undefined && typeof src !== 'number' && src !== NC) for (const x of src) this.push(x); }
      static get [Symbol.species]() { return Array; }
      get Count() { return this.length; } get Capacity() { return this.length; } set Capacity(v) { }
      Add(x) { this.push(x); } AddRange(xs) { for (const x of xs) this.push(x); }
      Insert(i, x) { if (i < 0 || i > this.length) throw new ArgumentOutOfRangeException('Insert fuera de la lista'); this.splice(i, 0, x); } InsertRange(i, xs) { this.splice(i, 0, ...xs); }
      Remove(x) { const i = this.findIndex(y => $.eq(y, x)); if (i < 0) return false; this.splice(i, 1); return true; }
      RemoveAt(i) { if (i < 0 || i >= this.length) throw new ArgumentOutOfRangeException('RemoveAt(' + i + ') fuera de la lista (tiene ' + this.length + ')'); this.splice(i, 1); }
      RemoveAll(f) { let n = 0; for (let i = this.length - 1; i >= 0; i--) if (f(this[i])) { this.splice(i, 1); n++; } return n; } RemoveRange(i, n) { this.splice(i, n); }
      Clear() { this.length = 0; } IndexOf(x) { return this.findIndex(y => $.eq(y, x)); } LastIndexOf(x) { for (let i = this.length - 1; i >= 0; i--) if ($.eq(this[i], x)) return i; return -1; }
      Find(f) { const r = this.find(x => f(x)); return r === undefined ? null : r; } FindAll(f) { return new List(this.filter(x => f(x))); } FindIndex(f) { return this.findIndex(x => f(x)); } FindLast(f) { for (let i = this.length - 1; i >= 0; i--) if (f(this[i])) return this[i]; return null; } Exists(f) { return this.some(x => f(x)); } TrueForAll(f) { return this.every(x => f(x)); }
      ForEach(f) { for (const x of this.slice()) f(x); } GetRange(i, n) { return new List(this.slice(i, i + n)); } ConvertAll(f) { return new List(this.map(x => f(x))); }
      Sort(f) { if (f && isFn(f)) this.sort((a, b) => f(a, b)); else if (f && isFn(f.Compare)) this.sort((a, b) => f.Compare(a, b)); else this.sort((a, b) => (a && isFn(a.CompareTo)) && typeof a === 'object' ? a.CompareTo(b) : cmpK(a, b)); }
      Reverse() { AP.reverse.call(this); } ToArray() { return $.arr(this.slice()); } BinarySearch(x) { return this.indexOf(x); } TrimExcess() { }
    }
    List.$name = 'List';
    class KeyValuePair { constructor(k, v) { this.Key = k; this.Value = v; } ToString() { return '[' + str(this.Key) + ', ' + str(this.Value) + ']'; } Deconstruct(k, v) { k.v = this.Key; v.v = this.Value; } }
    class Dictionary {
      constructor(src) { this.$m = new Map(); if (src && src !== NC && typeof src !== 'number' && src.$m) for (const [k, v] of src.$m) this.$m.set(k, v); }
      $k(k) { return (k && typeof k === 'object' && k.$vec) ? 'v:' + k.x + ',' + k.y + ',' + k.z : k; }
      get Count() { return this.$m.size; }
      Add(k, v) { const kk = this.$k(k); if (this.$m.has(kk)) throw new ArgumentException('La llave "' + str(k) + '" ya está en el diccionario'); this.$m.set(kk, [k, v]); }
      TryAdd(k, v) { const kk = this.$k(k); if (this.$m.has(kk)) return false; this.$m.set(kk, [k, v]); return true; }
      $get(k) { const e = this.$m.get(this.$k(k)); if (!e) throw new KeyNotFoundException('La llave "' + str(k) + '" no está en el diccionario'); return e[1]; }
      $set(k, v) { this.$m.set(this.$k(k), [k, v]); }
      ContainsKey(k) { return this.$m.has(this.$k(k)); } ContainsValue(v) { for (const [, e] of this.$m) if ($.eq(e[1], v)) return true; return false; }
      Remove(k) { return this.$m.delete(this.$k(k)); } Clear() { this.$m.clear(); }
      TryGetValue(k, out) { const e = this.$m.get(this.$k(k)); if (out) out.v = e ? e[1] : null; return !!e; }
      GetValueOrDefault(k, d) { const e = this.$m.get(this.$k(k)); return e ? e[1] : (d === undefined ? null : d); }
      get Keys() { return $.arr([...this.$m.values()].map(e => e[0])); } get Values() { return $.arr([...this.$m.values()].map(e => e[1])); }
      *[Symbol.iterator]() { for (const e of [...this.$m.values()]) yield new KeyValuePair(e[0], e[1]); }
      ToString() { return 'System.Collections.Generic.Dictionary'; }
    }
    for (const k of Object.keys(linq)) if (!(k in Dictionary.prototype)) def(Dictionary.prototype, k, function (...a) { return $.arr([...this])[k](...a); });
    Dictionary.$name = 'Dictionary';
    class SortedDictionary extends Dictionary { *[Symbol.iterator]() { const es = [...this.$m.values()].sort((a, b) => cmpK(a[0], b[0])); for (const e of es) yield new KeyValuePair(e[0], e[1]); } get Keys() { return $.arr([...this].map(e => e.Key)); } get Values() { return $.arr([...this].map(e => e.Value)); } }
    class HashSet { constructor(src) { this.$s = new Set(); if (src && src !== NC && typeof src !== 'number') for (const x of src) this.$s.add(x); } get Count() { return this.$s.size; } Add(x) { if (this.$s.has(x)) return false; this.$s.add(x); return true; } Remove(x) { return this.$s.delete(x); } Contains(x) { return this.$s.has(x); } Clear() { this.$s.clear(); }
      UnionWith(o) { for (const x of o) this.$s.add(x); } IntersectWith(o) { const b = new Set(o); for (const x of [...this.$s]) if (!b.has(x)) this.$s.delete(x); } ExceptWith(o) { for (const x of o) this.$s.delete(x); } Overlaps(o) { for (const x of o) if (this.$s.has(x)) return true; return false; } IsSubsetOf(o) { const b = new Set(o); return [...this.$s].every(x => b.has(x)); } RemoveWhere(f) { let n = 0; for (const x of [...this.$s]) if (f(x)) { this.$s.delete(x); n++; } return n; }
      *[Symbol.iterator]() { yield* [...this.$s]; } }
    for (const k of Object.keys(linq)) if (!(k in HashSet.prototype)) def(HashSet.prototype, k, function (...a) { return $.arr([...this])[k](...a); });
    class Queue { constructor(src) { this.$a = src && src !== NC && typeof src !== 'number' ? [...src] : []; } get Count() { return this.$a.length; } Enqueue(x) { this.$a.push(x); } Dequeue() { if (!this.$a.length) throw new InvalidOperationException('La cola (Queue) está vacía'); return this.$a.shift(); } Peek() { if (!this.$a.length) throw new InvalidOperationException('La cola (Queue) está vacía'); return this.$a[0]; } TryDequeue(o) { const ok = this.$a.length > 0; o.v = ok ? this.$a.shift() : null; return ok; } Contains(x) { return this.$a.includes(x); } Clear() { this.$a = []; } ToArray() { return $.arr(this.$a.slice()); } *[Symbol.iterator]() { yield* this.$a.slice(); } }
    class Stack { constructor(src) { this.$a = src && src !== NC && typeof src !== 'number' ? [...src] : []; } get Count() { return this.$a.length; } Push(x) { this.$a.push(x); } Pop() { if (!this.$a.length) throw new InvalidOperationException('La pila (Stack) está vacía'); return this.$a.pop(); } Peek() { if (!this.$a.length) throw new InvalidOperationException('La pila (Stack) está vacía'); return this.$a[this.$a.length - 1]; } TryPop(o) { const ok = this.$a.length > 0; o.v = ok ? this.$a.pop() : null; return ok; } Contains(x) { return this.$a.includes(x); } Clear() { this.$a = []; } ToArray() { return $.arr(this.$a.slice().reverse()); } *[Symbol.iterator]() { yield* this.$a.slice().reverse(); } }
    for (const C of [Queue, Stack]) for (const k of Object.keys(linq)) if (!(k in C.prototype)) def(C.prototype, k, function (...a) { return $.arr([...this])[k](...a); });
    class LinkedList extends List { AddLast(x) { this.push(x); } AddFirst(x) { this.unshift(x); } RemoveFirst() { this.shift(); } RemoveLast() { this.pop(); } get First() { return this[0]; } get Last() { return this[this.length - 1]; } }
    const ArrayCS = { Sort(a, f) { if (f) a.sort((x, y) => f(x, y)); else a.sort((x, y) => cmpK(x, y)); }, Reverse(a) { AP.reverse.call(a); }, IndexOf(a, v) { return a.findIndex(x => $.eq(x, v)); }, Clear(a, i, n) { for (let k = i || 0; k < (n === undefined ? a.length : i + n); k++) a[k] = typeof a[k] === 'number' ? 0 : null; }, Copy(s, d, n) { for (let i = 0; i < n; i++) d[i] = s[i]; }, Resize(r, n) { const a = r.v || $.arr([]); a.length = n; for (let i = 0; i < n; i++) if (a[i] === undefined) a[i] = 0; r.v = a; }, Exists(a, f) { return a.some(x => f(x)); }, Find(a, f) { const r = a.find(x => f(x)); return r === undefined ? null : r; }, FindIndex(a, f) { return a.findIndex(x => f(x)); }, Fill(a, v) { a.fill(v); }, Empty() { return $.arr([]); }, ConvertAll(a, f) { return $.arr(a.map(x => f(x))); }, ForEach(a, f) { a.forEach(x => f(x)); }, TrueForAll(a, f) { return a.every(x => f(x)); }, BinarySearch(a, v) { return a.indexOf(v); } };
    const StringCS = { IsNullOrEmpty: (s) => s == null || s === '', IsNullOrWhiteSpace: (s) => s == null || String(s).trim() === '', Join: (sep, ...xs) => { if (xs.length === 1 && xs[0] && typeof xs[0] !== 'string' && xs[0][Symbol.iterator]) xs = [...xs[0]]; return xs.map(str).join(str(sep)); }, Concat: (...xs) => { if (xs.length === 1 && Array.isArray(xs[0])) xs = xs[0]; return xs.map(str).join(''); }, Format: (f, ...a) => { if (a.length === 1 && Array.isArray(a[0])) a = a[0]; return String(f).replace(/\{(\d+)(?::([^}]+))?\}/g, (m, i, fm) => fmtNum(a[+i], fm)); }, Empty: '', Compare: (a, b) => a < b ? -1 : a > b ? 1 : 0, Equals: (a, b) => a === b, New: (c, n) => typeof c === 'string' && n !== undefined ? c.repeat(n) : Array.isArray(c) ? c.join('') : '' };
    class StringBuilder { constructor(s) { this.$s = s && s !== NC ? str(s) : ''; } Append(x) { this.$s += str(x); return this; } AppendLine(x) { this.$s += (x === undefined ? '' : str(x)) + '\n'; return this; } AppendFormat(f, ...a) { this.$s += StringCS.Format(f, ...a); return this; } Insert(i, x) { this.$s = this.$s.slice(0, i) + str(x) + this.$s.slice(i); return this; } Clear() { this.$s = ''; return this; } get Length() { return this.$s.length; } set Length(n) { this.$s = this.$s.slice(0, n); } Remove(i, n) { this.$s = this.$s.slice(0, i) + this.$s.slice(i + n); return this; } Replace(a, b) { this.$s = this.$s.split(a).join(b); return this; } ToString() { return this.$s; } }
    const parseNum = (s, isInt) => { const t = String(s).trim(); const v = isInt ? (/^[-+]?\d+$/.test(t) ? parseInt(t, 10) : NaN) : (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? parseFloat(t) : NaN); if (isNaN(v)) throw new FormatException('"' + s + '" no es un número válido'); return v; };
    const numT = (isInt, max, min) => ({ Parse: (s) => parseNum(s, isInt), TryParse: (s, out) => { try { out.v = parseNum(s, isInt); return true; } catch (e) { out.v = 0; return false; } }, MaxValue: max, MinValue: min, IsNaN: (v) => isNaN(v), IsInfinity: (v) => !isFinite(v) && !isNaN(v), PositiveInfinity: Infinity, NegativeInfinity: -Infinity, NaN: NaN, Epsilon: 1.4e-45 });
    const CS_int = numT(true, 2147483647, -2147483648), CS_long = numT(true, 9007199254740991, -9007199254740991), CS_float = numT(false, 3.4028235e38, -3.4028235e38), CS_double = numT(false, Number.MAX_VALUE, -Number.MAX_VALUE), CS_decimal = CS_double, CS_byte = numT(true, 255, 0), CS_short = numT(true, 32767, -32768), CS_uint = numT(true, 4294967295, 0);
    const CS_bool = { Parse: (s) => { const t = String(s).trim().toLowerCase(); if (t === 'true') return true; if (t === 'false') return false; throw new FormatException('"' + s + '" no es True ni False'); }, TryParse: (s, o) => { const t = String(s).trim().toLowerCase(); o.v = t === 'true'; return t === 'true' || t === 'false'; }, TrueString: 'True', FalseString: 'False' };
    const CS_char = { IsDigit: (c) => /^[0-9]$/.test(c), IsLetter: (c) => /^\p{L}$/u.test(c), IsLetterOrDigit: (c) => /^[\p{L}0-9]$/u.test(c), IsWhiteSpace: (c) => /^\s$/.test(c), IsUpper: (c) => c !== c.toLowerCase(), IsLower: (c) => c !== c.toUpperCase(), ToUpper: (c) => c.toUpperCase(), ToLower: (c) => c.toLowerCase(), IsPunctuation: (c) => /^[.,;:!?¡¿'"()\-]$/.test(c), GetNumericValue: (c) => /^[0-9]$/.test(c) ? +c : -1, MaxValue: '￿', MinValue: '\0' };
    const CS_string = StringCS, CS_object = { Equals: (a, b) => $.eq(a, b), ReferenceEquals: (a, b) => a === b }, CS_var = {};
    const Convert = { ToInt32: (v) => typeof v === 'string' ? parseNum(v, true) : Math.round(Number(v)), ToInt64: (v) => typeof v === 'string' ? parseNum(v, true) : Math.round(Number(v)), ToSingle: (v) => typeof v === 'string' ? parseNum(v, false) : Number(v), ToDouble: (v) => typeof v === 'string' ? parseNum(v, false) : Number(v), ToString: (v, b) => b ? Math.trunc(v).toString(b) : str(v), ToBoolean: (v) => typeof v === 'string' ? CS_bool.Parse(v) : !!v, ToChar: (v) => String.fromCharCode(v), ToBase64String: (a) => btoa(String.fromCharCode(...a)) };
    const Enum = { GetNames: (e) => $.arr(Object.keys(e)), GetValues: (e) => $.arr(Object.values(e)), Parse: (e, s) => { if (s in e) return e[s]; throw new ArgumentException('"' + s + '" no está en el enum'); }, TryParse: (e, s, o) => { if (o === undefined) { o = s; s = e; return false; } const ok = s in e; o.v = ok ? e[s] : 0; return ok; }, GetName: (e, v) => e.$names[v] || null, IsDefined: (e, v) => typeof v === 'string' ? v in e : v in e.$names, ToString: (e, v) => e.$names[v] };
    const Tuple = { Create: (...a) => $.tuple(a) }, ValueTuple = Tuple;
    const TimeSpan = { FromSeconds: (s) => ({ TotalSeconds: s, TotalMilliseconds: s * 1000, Seconds: Math.floor(s) % 60, Minutes: Math.floor(s / 60) % 60, Hours: Math.floor(s / 3600) }) };
    const DateTime = { get Now() { const d = new Date(); return { Year: d.getFullYear(), Month: d.getMonth() + 1, Day: d.getDate(), Hour: d.getHours(), Minute: d.getMinutes(), Second: d.getSeconds(), Millisecond: d.getMilliseconds(), DayOfWeek: d.getDay(), Ticks: d.getTime() * 10000, ToString: (f) => d.toLocaleString() }; }, get Today() { return DateTime.Now; } };
    const Environment = { get TickCount() { return Math.floor(performance.now()); }, NewLine: '\n' };
    const Guid = { NewGuid: () => ({ ToString: () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }) }) };
    const Char = CS_char, BitConverter = {};
    const ObjectCS = { Destroy: (o, t) => Destroy(o, t), Instantiate: (...a) => Instantiate(...a), FindObjectOfType: (t) => FindObjectOfType(t), FindObjectsOfType: (t) => FindObjectsOfType(t), DontDestroyOnLoad: () => { }, ReferenceEquals: (a, b) => a === b, Equals: (a, b) => $.eq(a, b) };

    // ---------- objetos de Unity sobre los objetos de Forja ----------
    const CELL = RT.CELL;
    const alive = (a) => !!a && !a.dead && !a.$gone;
    class UObject { $isDead() { return !this.$actor || !alive(this.$actor); } get name() { return this.$actor ? this.$actor.name : ''; } set name(v) { if (this.$actor) this.$actor.name = str(v); } ToString() { return this.name + ' (' + (this.constructor.$name || this.constructor.name) + ')'; } toString() { return this.ToString(); } GetInstanceID() { return this.$actor ? this.$actor._uid : 0; } Equals(o) { return $.eq(this, o); } GetHashCode() { return this.GetInstanceID(); } GetType() { return new CSType(this.constructor.$name || this.constructor.name); } $ctor_Object() { } }
    const UObj = UObject;
    const wrap = (a) => { if (!a) return null; return a.$go || (a.$go = new GameObject(NC, a)); };
    const actorOf = (o) => { if (!o) return null; if (o.$actor) return o.$actor; if (o.$go) return o; return null; };
    const posOf = (a) => new Vector3((a.x + a.w / 2) / CELL, -(a.y + a.h / 2) / CELL, 0);
    const setPos = (a, x, y) => { const nx = x * CELL - a.w / 2, ny = -y * CELL - a.h / 2; if (a._rb) { a._rb.x += nx - a.x; a._rb.y += ny - a.y; } a.x = nx; a.y = ny; };
    class GameObject extends UObject {
      constructor(n, a) { super(); if (n === NC && a) { this.$actor = a; return; } throw new NotSupportedException('En Forja no se crean objetos vacíos con new GameObject(): usa Instantiate("NombreDelObjeto", posición)'); }
      get gameObject() { return this; } get transform() { return trOf(this.$actor); } get tag() { return this.$actor.team || 'Untagged'; } set tag(v) { RT.setProp(this.$actor, 'GameObject.team', v); }
      get activeSelf() { return !this.$actor.hidden; } get activeInHierarchy() { return !this.$actor.hidden && alive(this.$actor); } get layer() { return 0; } set layer(v) { } get isStatic() { return false; }
      SetActive(v) { const a = this.$actor; const was = !a.hidden; a.hidden = !v; if (was !== !!v) for (const b of (a._cs || [])) callMsg(b, v ? 'OnEnable' : 'OnDisable'); }
      CompareTag(t) { return (this.$actor.team || 'Untagged') === t || this.$actor.tag === t; }
      GetComponent(t) { return getComp(this.$actor, t); } TryGetComponent(t, out) { const c = getComp(this.$actor, t); if (out) out.v = c; return !$.isNull(c); } GetComponents(t) { return getComps(this.$actor, t); } GetComponentInChildren(t) { return getComp(this.$actor, t); } GetComponentInParent(t) { return getComp(this.$actor, t); } GetComponentsInChildren(t) { return getComps(this.$actor, t); }
      AddComponent(t) { return addBeh(this.$actor, tn(t)); }
      SendMessage(m, v) { for (const b of (this.$actor._cs || [])) if (isFn(b[m])) callUser(b, m, v === undefined ? [] : [v]); } BroadcastMessage(m, v) { this.SendMessage(m, v); }
      // propios de Forja
      Llamar(fn, ...args) { return RT.callFn(this.$actor, fn, args); } Decir(t, s) { RT.callFn(this.$actor, 'GameObject.say', [str(t), s || 2]); }
      GetVar(n) { const v = this.$actor._vars; return v && n in v ? v[n] : 0; } SetVar(n, x) { (this.$actor._vars = this.$actor._vars || {})[n] = x; }
      GetProp(p) { return RT.getProp(this.$actor, p); } SetProp(p, v) { RT.setProp(this.$actor, p, v); }
      static Find(n) { const a = RT.actors().find(o => alive(o) && o.name === n); return a ? wrap(a) : null; }
      static FindWithTag(t) { const a = RT.actors().find(o => alive(o) && (o.team === t || o.tag === t)); return a ? wrap(a) : null; }
      static FindGameObjectWithTag(t) { return GameObject.FindWithTag(t); }
      static FindGameObjectsWithTag(t) { return $.arr(RT.actors().filter(o => alive(o) && (o.team === t || o.tag === t)).map(wrap)); }
      static Destroy(o, t) { Destroy(o, t); } static Instantiate(...a) { return Instantiate(...a); }
      static get Jugador() { const a = RT.player(); return a ? wrap(a) : null; }
    }
    GameObject.$name = 'GameObject';
    class Component extends UObject { get gameObject() { return wrap(this.$actor); } get transform() { return trOf(this.$actor); } get tag() { return this.$actor.team || 'Untagged'; } CompareTag(t) { return wrap(this.$actor).CompareTag(t); } GetComponent(t) { return getComp(this.$actor, t); } GetComponents(t) { return getComps(this.$actor, t); } GetComponentInChildren(t) { return getComp(this.$actor, t); } GetComponentInParent(t) { return getComp(this.$actor, t); } TryGetComponent(t, o) { return wrap(this.$actor).TryGetComponent(t, o); } }
    const trOf = (a) => a.$tr || (a.$tr = mk(Transform, a));
    const mk = (C, a) => { const o = Object.create(C.prototype); o.$actor = a; return o; };
    class Transform extends Component {
      get position() { return posOf(this.$actor); } set position(v) { setPos(this.$actor, v.x, v.y); }
      get localPosition() { return this.position; } set localPosition(v) { this.position = v; }
      get eulerAngles() { return new Vector3(0, 0, ((-(this.$actor.rot || 0)) % 360 + 360) % 360); } set eulerAngles(v) { this.$actor.rot = -(v.z || 0); }
      get localEulerAngles() { return this.eulerAngles; } set localEulerAngles(v) { this.eulerAngles = v; }
      get rotation() { const q = new Quaternion(); q.ez = -(this.$actor.rot || 0); return q; } set rotation(q) { this.$actor.rot = -(q.ez || 0); }
      get localRotation() { return this.rotation; } set localRotation(q) { this.rotation = q; }
      get localScale() { const a = this.$actor, s = a.scale == null ? 1 : a.scale; return new Vector3(s * (a.face || 1), s, 1); } set localScale(v) { const a = this.$actor; a.face = v.x < 0 ? -1 : 1; a.scale = Math.abs(v.y || v.x); }
      get lossyScale() { return this.localScale; }
      get right() { const r = -(this.$actor.rot || 0) * Math.PI / 180; return new Vector3(Math.cos(r), Math.sin(r), 0); } set right(v) { this.$actor.rot = -Math.atan2(v.y, v.x) * 180 / Math.PI; }
      get up() { const r = -(this.$actor.rot || 0) * Math.PI / 180; return new Vector3(-Math.sin(r), Math.cos(r), 0); } set up(v) { this.$actor.rot = -(Math.atan2(v.y, v.x) * 180 / Math.PI - 90); }
      get forward() { return new Vector3(0, 0, 1); }
      get parent() { return null; } set parent(v) { } SetParent() { } get childCount() { return 0; } GetChild() { throw new IndexOutOfRangeException('Este objeto no tiene hijos'); } Find() { return null; } DetachChildren() { } get root() { return this; } SetAsLastSibling() { } SetAsFirstSibling() { }
      Translate(x, y, z) { if (x && x.$vec) { y = x.y; x = x.x; } const p = posOf(this.$actor); setPos(this.$actor, p.x + (+x || 0), p.y + (+y || 0)); }
      Rotate(x, y, z) { if (x && x.$vec) z = x.z; else if (y === undefined && z === undefined) z = x; this.$actor.rot = (this.$actor.rot || 0) - (+z || 0); }
      RotateAround(pt, axis, ang) { const p = posOf(this.$actor), r = ang * Math.PI / 180, dx = p.x - pt.x, dy = p.y - pt.y; setPos(this.$actor, pt.x + dx * Math.cos(r) - dy * Math.sin(r), pt.y + dx * Math.sin(r) + dy * Math.cos(r)); this.Rotate(0, 0, ang); }
      LookAt(t) { const p = posOf(this.$actor), q = t && t.$vec ? t : t.position || posOf(actorOf(t)); this.$actor.rot = -Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI; }
      TransformPoint(v) { const p = posOf(this.$actor); return new Vector3(p.x + v.x, p.y + v.y, 0); } InverseTransformPoint(v) { const p = posOf(this.$actor); return new Vector3(v.x - p.x, v.y - p.y, 0); } TransformDirection(v) { return v.$clone(); }
      SetPositionAndRotation(p, q) { this.position = p; this.rotation = q; }
    }
    Transform.$name = 'Transform';
    class Behaviour extends Component { get enabled() { return this.$on !== false; } set enabled(v) { const was = this.$on !== false; this.$on = !!v; if (was !== !!v) callMsg(this, v ? 'OnEnable' : 'OnDisable'); } get isActiveAndEnabled() { return this.$on !== false && !this.$actor.hidden; } }
    class MonoBehaviour extends Behaviour {
      constructor() { super(); }
      $ctor_MonoBehaviour() { }
      StartCoroutine(g, arg) { if (typeof g === 'string') { if (!isFn(this[g])) throw new MissingMethodException('No existe la corrutina ' + g); g = this[g](arg); } if (!g || !isFn(g.next)) throw new ArgumentException('StartCoroutine necesita un método IEnumerator (con yield return)'); return startCo(g, this); }
      StopCoroutine(h) { for (const c of cos) if (c.owner === this && (c === h || (h && c.gen === h) || (typeof h === 'string' && c.name === h))) c.done = true; }
      StopAllCoroutines() { for (const c of cos) if (c.owner === this) c.done = true; }
      Invoke(n, t) { invokes.push({ b: this, n, t: +t || 0, rep: 0 }); } InvokeRepeating(n, t, r) { invokes.push({ b: this, n, t: +t || 0, rep: Math.max(0.001, +r || 0.001) }); }
      CancelInvoke(n) { for (const i of invokes) if (i.b === this && (n === undefined || i.n === n)) i.dead = true; } IsInvoking(n) { return invokes.some(i => i.b === this && !i.dead && (n === undefined || i.n === n)); }
      SendMessage(m, v) { wrap(this.$actor).SendMessage(m, v); } BroadcastMessage(m, v) { wrap(this.$actor).SendMessage(m, v); }
      AddComponent(t) { return addBeh(this.$actor, tn(t)); }
      get name() { return this.$actor ? this.$actor.name : ''; } set name(v) { if (this.$actor) this.$actor.name = str(v); }
      Llamar(fn, ...args) { return RT.callFn(this.$actor, fn, args); } Decir(t, s) { RT.callFn(this.$actor, 'GameObject.say', [str(t), s || 2]); }
      static print(x) { Debug.Log(x); }
      get rigidbody2D() { return getComp(this.$actor, 'Rigidbody2D'); }
    }
    MonoBehaviour.$name = 'MonoBehaviour';
    const ScriptableObject = class extends CSObject { static CreateInstance(t) { return new (t)(); } }, StateMachineBehaviour = MonoBehaviour;
    // componentes que ya existen en todos los objetos de Forja
    class Rigidbody2D extends Component {
      get velocity() { const a = this.$actor; return new Vector2((a._rb ? a._rb.vx : a.vx) / CELL, -(a._rb ? a._rb.vy : a.vy) / CELL); }
      set velocity(v) { const a = this.$actor; a.vx = v.x * CELL; a.vy = -v.y * CELL; if (a._rb) { a._rb.vx = a.vx; a._rb.vy = a.vy; if (RT.wake) RT.wake(a); } }
      get linearVelocity() { return this.velocity; } set linearVelocity(v) { this.velocity = v; }
      get position() { const p = posOf(this.$actor); return new Vector2(p.x, p.y); } set position(v) { setPos(this.$actor, v.x, v.y); }
      get rotation() { return -(this.$actor.rot || 0); } set rotation(v) { this.$actor.rot = -v; }
      get gravityScale() { return this.$actor.gravityScale == null ? 1 : this.$actor.gravityScale; } set gravityScale(v) { this.$actor.gravityScale = +v; }
      get angularVelocity() { return this.$actor._rb ? -this.$actor._rb.av * 180 / Math.PI || 0 : 0; } set angularVelocity(v) { if (this.$actor._rb) this.$actor._rb.av = -v * Math.PI / 180; }
      get mass() { return this.$m || 1; } set mass(v) { this.$m = +v || 1; } get drag() { return 0; } set drag(v) { } get angularDrag() { return 0; } set angularDrag(v) { }
      get isKinematic() { return this.$actor.gravityScale === 0; } set isKinematic(v) { this.$actor.gravityScale = v ? 0 : 1; }
      get bodyType() { return this.isKinematic ? 1 : 0; } set bodyType(v) { this.isKinematic = v !== 0; } get constraints() { return 0; } set constraints(v) { } get freezeRotation() { return true; } set freezeRotation(v) { } get simulated() { return true; } set simulated(v) { }
      AddForce(f, mode) { const m = this.mass; const k = mode === 1 ? 1 / m : Time.deltaTime / m; const v = this.velocity; this.velocity = new Vector2(v.x + f.x * k, v.y + f.y * k); }
      AddRelativeForce(f, mode) { this.AddForce(f, mode); } AddTorque(t) { this.angularVelocity += t; } AddForceAtPosition(f, p, m) { this.AddForce(f, m); }
      MovePosition(p) { setPos(this.$actor, p.x, p.y); } MoveRotation(r) { this.$actor.rot = -(r && r.ez !== undefined ? r.ez : r); } Sleep() { } WakeUp() { } IsTouching(c) { const o = actorOf(c); return !!o && RT.touching(this.$actor, o); } IsTouchingLayers() { return !!this.$actor.grounded; }
    }
    Rigidbody2D.$name = 'Rigidbody2D';
    const ForceMode2D = Object.freeze({ Force: 0, Impulse: 1 }), RigidbodyType2D = Object.freeze({ Dynamic: 0, Kinematic: 1, Static: 2 });
    class Collider2D extends Component {
      get enabled() { return !this.$actor._noCol; } set enabled(v) { this.$actor._noCol = !v; } get isTrigger() { return !!this.$actor._noCol; } set isTrigger(v) { this.$actor._noCol = !!v; }
      get bounds() { const a = this.$actor, c = posOf(a), s = new Vector3(a.w / CELL, a.h / CELL, 0); return { center: c, size: s, extents: s.$mul(0.5), min: new Vector3(c.x - s.x / 2, c.y - s.y / 2, 0), max: new Vector3(c.x + s.x / 2, c.y + s.y / 2, 0) }; }
      get attachedRigidbody() { return getComp(this.$actor, 'Rigidbody2D'); } get size() { return new Vector2(this.$actor.w / CELL, this.$actor.h / CELL); } set size(v) { } get offset() { return Vector2.zero; } set offset(v) { } get radius() { return this.$actor.w / CELL / 2; } set radius(v) { }
      OverlapPoint(p) { const a = this.$actor, x = p.x * CELL, y = -p.y * CELL; return x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h; } IsTouching(c) { const o = actorOf(c); return !!o && RT.touching(this.$actor, o); } Distance(c) { return Vector2.Distance(posOf(this.$actor), posOf(actorOf(c))); }
    }
    Collider2D.$name = 'Collider2D';
    class BoxCollider2D extends Collider2D { } class CircleCollider2D extends Collider2D { }
    class Collision2D extends CSObject { constructor(a, me) { super(); this.$a = a; this.$me = me; } get gameObject() { return wrap(this.$a); } get collider() { return getComp(this.$a, 'Collider2D'); } get otherCollider() { return getComp(this.$me, 'Collider2D'); } get transform() { return trOf(this.$a); } get rigidbody() { return getComp(this.$a, 'Rigidbody2D'); }
      get relativeVelocity() { const a = this.$a, b = this.$me; return new Vector2((b.vx - a.vx) / CELL, -(b.vy - a.vy) / CELL); } get contacts() { const p = posOf(this.$a), q = posOf(this.$me); const n = q.$sub(p).normalized; return $.arr([{ point: p.$add(q).$mul(0.5), normal: n }]); } GetContact(i) { return this.contacts[0]; } get contactCount() { return 1; } get tag() { return this.$a.team || 'Untagged'; } CompareTag(t) { return wrap(this.$a).CompareTag(t); } }
    Collision2D.$name = 'Collision2D';
    class SpriteRenderer extends Component {
      get color() { return Color.$from(this.$actor.tint || '#ffffff', this.$actor.alpha == null ? 1 : this.$actor.alpha); } set color(c) { this.$actor.tint = c.$hex.toLowerCase() === '#ffffff' ? null : c.$hex; this.$actor.alpha = Math.max(0, Math.min(1, c.a)); }
      get flipX() { return (this.$actor.face || 1) < 0; } set flipX(v) { this.$actor.face = v ? -1 : 1; } get flipY() { return false; } set flipY(v) { }
      get enabled() { return !this.$actor.$srOff; } set enabled(v) { const a = this.$actor; if (!v && !a.$srOff) { a.$srOff = true; a.$srA = a.alpha == null ? 1 : a.alpha; a.alpha = 0; } else if (v && a.$srOff) { a.$srOff = false; a.alpha = a.$srA; } } get sortingOrder() { return 0; } set sortingOrder(v) { } get sprite() { return this.$actor.name; } set sprite(v) { }
      get bounds() { return getComp(this.$actor, 'Collider2D').bounds; } get isVisible() { return !this.$actor.hidden; }
    }
    SpriteRenderer.$name = 'SpriteRenderer';
    class Animator extends Component { get $p() { return this.$actor.$animP || (this.$actor.$animP = {}); } Play(n) { RT.callFn(this.$actor, 'GameObject.playAnim', [str(n)]); } SetTrigger(n) { this.Play(n); } ResetTrigger() { } SetBool(n, v) { this.$p[n] = !!v; if (v) this.Play(n); } GetBool(n) { return !!this.$p[n]; } SetFloat(n, v) { this.$p[n] = +v; } GetFloat(n) { return +this.$p[n] || 0; } SetInteger(n, v) { this.$p[n] = v | 0; } GetInteger(n) { return this.$p[n] | 0; } get speed() { return 1; } set speed(v) { } CrossFade(n) { this.Play(n); } Stop() { RT.callFn(this.$actor, 'GameObject.stopAnim', []); } }
    Animator.$name = 'Animator';
    class AudioSource extends Component { constructor() { super(); this.clip = ''; this.volume = 1; this.loop = false; } Play() { const c = this.clip || this.$actor.$clip; if (c) RT.playSound(str(c)); } PlayOneShot(c) { RT.playSound(str(c)); } Stop() { } Pause() { } get isPlaying() { return false; } }
    AudioSource.$name = 'AudioSource';
    class Text extends Component { get text() { const a = this.$actor; return a.C && a.C.GameLabel ? str(a.C.GameLabel.text) : str(a.text); } set text(v) { const a = this.$actor; if (a.C && a.C.GameLabel) RT.setProp(a, 'GameLabel.text', str(v)); else a.text = str(v); }
      get color() { return Color.$from(this.$actor.textColor || '#ffffff'); } set color(c) { this.$actor.textColor = c.$hex; if (this.$actor.C && this.$actor.C.GameLabel) this.$actor.C.GameLabel.color = c.$hex; } get fontSize() { return this.$actor.fontSize || 22; } set fontSize(v) { this.$actor.fontSize = +v; if (this.$actor.C && this.$actor.C.GameLabel) this.$actor.C.GameLabel.size = +v; } SetText(t) { this.text = t; } }
    Text.$name = 'Text'; const TextMeshProUGUI = Text, TMP_Text = Text;
    // componentes de Forja (Vida, Movimiento, Arma…) con sus propiedades y funciones de bloques
    function forjaComp(a, type) {
      const target = { $actor: a, $comp: type };
      return new Proxy(target, {
        get(t, k) {
          if (typeof k !== 'string' || k === 'then') return undefined;
          if (k === '$actor' || k === '$comp') return t[k];
          if (k === '$isDead') return () => !alive(a);
          if (k === 'enabled') return !!(a.C && a.C[type]);
          if (k === 'gameObject') return wrap(a); if (k === 'transform') return trOf(a);
          if (k === 'ToString') return () => type;
          const c = (a.C && a.C[type]) || (a._offC && a._offC[type]) || {};
          if (k in c && typeof c[k] !== 'function') return RT.getProp(a, type + '.' + k);
          return (...args) => RT.callFn(a, type + '.' + k, args);
        },
        set(t, k, v) { if (k === 'enabled') { RT.setCompOn(a, type, !!v); return true; } RT.setProp(a, type + '.' + k, v && v.$hex ? v.$hex : v); return true; }
      });
    }
    Object.setPrototypeOf(forjaComp, UObject.prototype);
    const FORJA_COMPS = ['Hper', 'Mover', 'Gun', 'Sword', 'Bomb', 'Damager', 'GameLabel', 'Billboard', 'ParticleEffect', 'Switch', 'Body', 'RigidBody', 'Ladder', 'Spring', 'Portal', 'PickProp', 'Bullet', 'Lurker', 'MonsterPortal', 'TrapPlatform', 'ConveyorPlatform', 'Skeleton', 'LevelComp', 'GameButton'];
    const tn = (t) => t == null ? '' : typeof t === 'string' ? t : t instanceof CSType ? t.Name : (t.$name || t.name || String(t));
    const BUILTIN = { Transform: (a) => trOf(a), GameObject: (a) => wrap(a), Rigidbody2D: (a) => a.$rbW || (a.$rbW = mk(Rigidbody2D, a)), Rigidbody: (a) => a.$rbW || (a.$rbW = mk(Rigidbody2D, a)), Collider2D: (a) => a.$colW || (a.$colW = mk(Collider2D, a)), BoxCollider2D: (a) => a.$colW || (a.$colW = mk(Collider2D, a)), CircleCollider2D: (a) => a.$colW || (a.$colW = mk(Collider2D, a)), PolygonCollider2D: (a) => a.$colW || (a.$colW = mk(Collider2D, a)), CapsuleCollider2D: (a) => a.$colW || (a.$colW = mk(Collider2D, a)), Collider: (a) => a.$colW || (a.$colW = mk(Collider2D, a)),
      SpriteRenderer: (a) => a.$srW || (a.$srW = mk(SpriteRenderer, a)), Renderer: (a) => a.$srW || (a.$srW = mk(SpriteRenderer, a)), Animator: (a) => a.$anW || (a.$anW = mk(Animator, a)), AudioSource: (a) => a.$auW || (a.$auW = Object.assign(mk(AudioSource, a), { clip: '', volume: 1, loop: false })), Text: (a) => a.$txW || (a.$txW = mk(Text, a)), TextMeshProUGUI: (a) => a.$txW || (a.$txW = mk(Text, a)), TMP_Text: (a) => a.$txW || (a.$txW = mk(Text, a)), TextMeshPro: (a) => a.$txW || (a.$txW = mk(Text, a)) };
    function getComp(a, t) {
      if (!a) return null; const n = tn(t);
      for (const b of (a._cs || [])) if ($.is(b, n)) return b;
      if (BUILTIN[n]) return BUILTIN[n](a);
      if ((a.C && a.C[n]) || (a._offC && a._offC[n])) return a.$fc && a.$fc[n] || ((a.$fc = a.$fc || {})[n] = forjaComp(a, n));
      if (n === 'MonoBehaviour' || n === 'Component' || n === 'Behaviour') return (a._cs || [])[0] || null;
      return null;
    }
    function getComps(a, t) { const n = tn(t); const r = (a._cs || []).filter(b => $.is(b, n)); if (!r.length) { const c = getComp(a, n); if (c) r.push(c); } return $.arr(r); }
    function addBeh(a, n) { const C = mod && mod.classes[n]; if (!C) { const c = getComp(a, n); if (c) return c; throw new ArgumentException('No existe el script ' + n); } const b = makeBeh(a, C); callMsg(b, 'Awake'); callMsg(b, 'OnEnable'); pendingStart.push(b); return b; }
    // ---------- funciones sueltas de Unity ----------
    const timers = [];
    function Destroy(o, t) {
      if (o == null) return;
      if (t > 0) { timers.push({ t: +t, f: () => Destroy(o) }); return; }
      if (o instanceof GameObject || o instanceof Transform) { const a = o.$actor; if (alive(a)) RT.kill(a); return; }
      if (o instanceof MonoBehaviour) { const a = o.$actor; if (a && a._cs) { const i = a._cs.indexOf(o); if (i >= 0) { a._cs.splice(i, 1); callMsg(o, 'OnDisable'); callMsg(o, 'OnDestroy'); o.$removed = true; } } return; }
      if (o.$comp) { RT.setCompOn(o.$actor, o.$comp, false); return; }
      if (o.$actor && !(o instanceof Component)) return;
    }
    const DestroyImmediate = Destroy;
    function Instantiate(orig, pos, rot) {
      let name, src = null, comp = null;
      if (typeof orig === 'string') name = orig;
      else if (orig instanceof GameObject || orig instanceof Transform) { src = orig.$actor; name = src.assetId || src.name; }
      else if (orig instanceof MonoBehaviour) { src = orig.$actor; name = src.assetId || src.name; comp = orig.constructor; }
      else if (orig && orig.$prefab) name = orig.$prefab;
      else throw new ArgumentException('Instantiate necesita el nombre de un objeto de Forja (por ejemplo "Bala") o un GameObject');
      const n = RT.spawn(name); if (!n) throw new ArgumentException('No existe ningún objeto llamado "' + name + '" en tu juego');
      if (pos && pos.$vec) setPos(n, pos.x, pos.y); else if (src) { const p = posOf(src); setPos(n, p.x, p.y); } else if (pos && pos.$actor) { const p = posOf(pos.$actor); setPos(n, p.x, p.y); }
      if (rot && rot.ez !== undefined) n.rot = -rot.ez; else if (src) n.rot = src.rot;
      if (src && src.face) n.face = src.face;
      attach(n);
      const go = wrap(n); if (comp) return getComp(n, comp.$name || comp.name); return go;
    }
    function DontDestroyOnLoad() { }
    function FindObjectOfType(t) { const n = tn(t); for (const a of RT.actors()) if (alive(a)) { for (const b of (a._cs || [])) if ($.is(b, n)) return b; } if (BUILTIN[n] === undefined && FORJA_COMPS.includes(n)) { const a = RT.actors().find(x => alive(x) && x.C && x.C[n]); return a ? getComp(a, n) : null; } return null; }
    function FindObjectsOfType(t) { const n = tn(t), r = []; for (const a of RT.actors()) if (alive(a)) { for (const b of (a._cs || [])) if ($.is(b, n)) r.push(b); if (!a._cs && FORJA_COMPS.includes(n) && a.C && a.C[n]) r.push(getComp(a, n)); } return $.arr(r); }
    const FindFirstObjectByType = FindObjectOfType, FindAnyObjectByType = FindObjectOfType, FindObjectsByType = FindObjectsOfType;
    const Debug = {
      Log: (m) => RT.log(str(m), 'log'), LogWarning: (m) => RT.log(str(m), 'warn'), LogError: (m) => RT.log(str(m), 'error'), LogException: (e) => RT.log(str(e && e.Message || e), 'error'),
      LogFormat: (f, ...a) => RT.log(StringCS.Format(f, ...a), 'log'), DrawLine() { }, DrawRay() { }, Break() { }, Assert: (c, m) => { if (!c) RT.log('Assert falló: ' + str(m || ''), 'error'); }, get isDebugBuild() { return true; }
    };
    const Console = { WriteLine: (m) => Debug.Log(m === undefined ? '' : m), Write: (m) => Debug.Log(m) };
    const print = (m) => Debug.Log(m);
    const ObjectStatic = ObjectCS;
    // ---------- tiempo ----------
    let frameCount = 0, tNow = 0, dtNow = 1 / 60, t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
    const Time = { get deltaTime() { return dtNow; }, get time() { return tNow; }, get timeSinceLevelLoad() { return RT.time(); }, get frameCount() { return frameCount; }, get unscaledDeltaTime() { return dtNow / Math.max(1e-6, RT.timeScale() || 1); }, get unscaledTime() { return (performance.now() - t0) / 1000; }, get realtimeSinceStartup() { return (performance.now() - t0) / 1000; }, get fixedDeltaTime() { return dtNow; }, set fixedDeltaTime(v) { }, get fixedTime() { return tNow; }, get timeScale() { return RT.timeScale(); }, set timeScale(v) { RT.callFn(null, 'System.timeScale', [v]); }, get smoothDeltaTime() { return dtNow; } };
    // ---------- teclado, ratón y dedo ----------
    const KC = {}; 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(c => KC[c] = 'Key' + c); for (let i = 0; i <= 9; i++) { KC['Alpha' + i] = 'Digit' + i; KC['Keypad' + i] = 'Numpad' + i; } for (let i = 1; i <= 12; i++) KC['F' + i] = 'F' + i;
    Object.assign(KC, { Space: 'Space', Return: 'Enter', KeypadEnter: 'NumpadEnter', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', LeftShift: 'ShiftLeft', RightShift: 'ShiftRight', LeftControl: 'ControlLeft', RightControl: 'ControlRight', LeftAlt: 'AltLeft', RightAlt: 'AltRight', UpArrow: 'ArrowUp', DownArrow: 'ArrowDown', LeftArrow: 'ArrowLeft', RightArrow: 'ArrowRight', Mouse0: 'Mouse0', Mouse1: 'Mouse2', Mouse2: 'Mouse1', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', CapsLock: 'CapsLock', Comma: 'Comma', Period: 'Period', Slash: 'Slash', Minus: 'Minus', Equals: 'Equal', Plus: 'NumpadAdd', KeypadPlus: 'NumpadAdd', KeypadMinus: 'NumpadSubtract', Semicolon: 'Semicolon', Quote: 'Quote', LeftBracket: 'BracketLeft', RightBracket: 'BracketRight', BackQuote: 'Backquote', Backslash: 'Backslash', None: '' });
    const KeyCode = Object.freeze(KC);
    const NAMEKEY = { space: 'Space', enter: 'Enter', return: 'Enter', escape: 'Escape', esc: 'Escape', tab: 'Tab', backspace: 'Backspace', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', 'left shift': 'ShiftLeft', 'right shift': 'ShiftRight', shift: 'ShiftLeft', 'left ctrl': 'ControlLeft', 'right ctrl': 'ControlRight', ctrl: 'ControlLeft', 'left alt': 'AltLeft', alt: 'AltLeft', delete: 'Delete' };
    const keyCode = (k) => { if (typeof k !== 'string') return ''; if (/^(Key[A-Z]|Digit\d|Numpad|Arrow|Shift|Control|Alt|Mouse\d|F\d|Space|Enter|Escape|Tab|Backspace|Delete)/.test(k)) return k; const l = k.toLowerCase(); if (NAMEKEY[l]) return NAMEKEY[l]; if (/^[a-z]$/.test(l)) return 'Key' + l.toUpperCase(); if (/^[0-9]$/.test(l)) return 'Digit' + l; if (/^f\d+$/.test(l)) return l.toUpperCase(); if (KC[k]) return KC[k]; return k; };
    const has = (set, k) => { k = keyCode(k); if (!k) return false; return set.has(k); };
    const AX = { Horizontal: [['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']], Vertical: [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']] };
    const axisSm = { Horizontal: 0, Vertical: 0 };
    const rawAxis = (n) => { const a = AX[n]; if (a) return (a[0].some(k => RT.keys.has(k)) ? 1 : 0) - (a[1].some(k => RT.keys.has(k)) ? 1 : 0); if (n === 'Mouse X') return mouseD.x; if (n === 'Mouse Y') return mouseD.y; if (n === 'Mouse ScrollWheel') return 0; if (n === 'Jump' || n === 'Fire1' || n === 'Fire2' || n === 'Submit') return Input.GetButton(n) ? 1 : 0; throw new ArgumentException('El eje "' + n + '" no existe (usa "Horizontal", "Vertical", "Mouse X" o "Mouse Y")'); };
    const BTN = { Jump: ['Space'], Fire1: ['Mouse0', 'ControlLeft'], Fire2: ['Mouse2', 'AltLeft'], Fire3: ['Mouse1', 'ShiftLeft'], Submit: ['Enter', 'Space'], Cancel: ['Escape'], Horizontal: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], Vertical: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'] };
    const btn = (set, n) => { const l = BTN[n]; if (!l) throw new ArgumentException('El botón "' + n + '" no existe (usa "Jump", "Fire1", "Fire2", "Submit" o "Cancel")'); return l.some(k => set.has(k)); };
    let mouseD = { x: 0, y: 0 }, lastMouse = null;
    const Input = {
      GetKey: (k) => has(RT.keys, k), GetKeyDown: (k) => has(RT.pressed, k), GetKeyUp: (k) => has(RT.released, k),
      GetAxis: (n) => AX[n] ? axisSm[n] : rawAxis(n), GetAxisRaw: (n) => rawAxis(n),
      GetButton: (n) => btn(RT.keys, n), GetButtonDown: (n) => btn(RT.pressed, n), GetButtonUp: (n) => btn(RT.released, n),
      GetMouseButton: (b) => RT.keys.has('Mouse' + [0, 2, 1][b | 0]) || (b === 0 && RT.mouse.down), GetMouseButtonDown: (b) => RT.pressed.has('Mouse' + [0, 2, 1][b | 0]) || (b === 0 && RT.mouse.tapped), GetMouseButtonUp: (b) => RT.released.has('Mouse' + [0, 2, 1][b | 0]),
      get mousePosition() { return new Vector3(RT.mouse.sx, RT.viewH() - RT.mouse.sy, 0); }, get anyKey() { return RT.keys.size > 0; }, get anyKeyDown() { return RT.pressed.size > 0; },
      get touchCount() { return RT.mouse.down ? 1 : 0; }, GetTouch: () => ({ position: new Vector2(RT.mouse.sx, RT.viewH() - RT.mouse.sy), phase: RT.mouse.tapped ? 0 : 1, fingerId: 0 }), get mouseScrollDelta() { return Vector2.zero; }, get inputString() { return ''; }, ResetInputAxes() { axisSm.Horizontal = axisSm.Vertical = 0; }, get touchSupported() { return true; }
    };
    // ---------- cámara y pantalla ----------
    const camObj = { get transform() { const T = Object.create(Transform.prototype); Object.defineProperty(T, 'position', { get: () => { const c = RT.cam(); return new Vector3(c.cx / CELL, -c.cy / CELL, -10); }, set: (v) => RT.callFn(null, 'System.camLookAt', [v.x, -v.y]) }); return T; },
      get orthographicSize() { const c = RT.cam(); return RT.viewH() / 2 / c.zoom / CELL; }, set orthographicSize(v) { RT.callFn(null, 'System.zoom', [Math.max(0.05, RT.viewH() / 2 / CELL / Math.max(0.01, v))]); }, get orthographic() { return true; },
      ScreenToWorldPoint(p) { const c = RT.cam(); return new Vector3((p.x / c.zoom + c.x) / CELL, -((RT.viewH() - p.y) / c.zoom + c.y) / CELL, 0); }, WorldToScreenPoint(p) { const c = RT.cam(); return new Vector3((p.x * CELL - c.x) * c.zoom, RT.viewH() - (-p.y * CELL - c.y) * c.zoom, 0); },
      ScreenToViewportPoint(p) { return new Vector3(p.x / RT.viewW(), p.y / RT.viewH(), 0); }, get pixelWidth() { return RT.viewW(); }, get pixelHeight() { return RT.viewH(); }, get aspect() { return RT.viewW() / RT.viewH(); }, get backgroundColor() { return Color.black; }, set backgroundColor(v) { }, get gameObject() { return null; } };
    const Camera = { get main() { return camObj; } };
    const Screen = { get width() { return RT.viewW(); }, get height() { return RT.viewH(); }, get fullScreen() { return !!RT.sys('fullscreen'); }, set fullScreen(v) { RT.callFn(null, 'System.fullscreen', [v]); }, get dpi() { return 96; }, SetResolution(w, h) { RT.callFn(null, 'System.resolution', [w, h]); } };
    const Cursor = { visible: true, lockState: 0 };
    // ---------- física ----------
    class RaycastHit2D extends CSObject { constructor(a, pt, d) { super(); this.$a = a; this.point = pt || Vector2.zero; this.distance = d || 0; this.normal = Vector2.up; } get collider() { return this.$a ? getComp(this.$a, 'Collider2D') : null; } get transform() { return this.$a ? trOf(this.$a) : null; } get rigidbody() { return this.$a ? getComp(this.$a, 'Rigidbody2D') : null; } get gameObject() { return this.$a ? wrap(this.$a) : null; } }
    const Physics2D = {
      Raycast(o, d, dist, mask) { dist = dist === undefined ? 1e4 : dist; const r = RT.raycast(o.x * CELL, -o.y * CELL, d.x, -d.y, dist * CELL, this.$self); return r ? new RaycastHit2D(r.a, new Vector2(r.x / CELL, -r.y / CELL), r.d / CELL) : new RaycastHit2D(null); },
      Linecast(a, b) { const d = b.$sub(a); return Physics2D.Raycast(a, d.normalized, d.magnitude); },
      OverlapCircle(p, r) { const l = RT.overlap(p.x * CELL, -p.y * CELL, r * CELL); return l.length ? getComp(l[0], 'Collider2D') : null; }, OverlapCircleAll(p, r) { return $.arr(RT.overlap(p.x * CELL, -p.y * CELL, r * CELL).map(a => getComp(a, 'Collider2D'))); },
      OverlapPoint(p) { return Physics2D.OverlapCircle(p, 0.01); }, OverlapBox(p, s) { return Physics2D.OverlapCircle(p, Math.max(s.x, s.y) / 2); }, OverlapBoxAll(p, s) { return Physics2D.OverlapCircleAll(p, Math.max(s.x, s.y) / 2); }, get gravity() { return new Vector2(0, -RT.gravity() / CELL); }, set gravity(v) { }
    };
    const LayerMask = { GetMask: () => -1, NameToLayer: () => 0, LayerToName: () => 'Default' };
    $.truth = (v) => v instanceof RaycastHit2D ? !!v.$a : (v instanceof UObject ? !v.$isDead() : !!v);
    // ---------- guardar, escenas, aplicación ----------
    const ppKey = (k) => 'forja_pp_' + (RT.projectId || '') + '_' + k;
    const ls = () => { try { return window.localStorage; } catch (e) { return null; } };
    const PlayerPrefs = { SetInt: (k, v) => { const s = ls(); if (s) s.setItem(ppKey(k), JSON.stringify(Math.trunc(v))); }, SetFloat: (k, v) => { const s = ls(); if (s) s.setItem(ppKey(k), JSON.stringify(+v)); }, SetString: (k, v) => { const s = ls(); if (s) s.setItem(ppKey(k), JSON.stringify(str(v))); },
      GetInt: (k, d) => { const s = ls(), v = s && s.getItem(ppKey(k)); return v == null ? (d || 0) : Math.trunc(JSON.parse(v)) || 0; }, GetFloat: (k, d) => { const s = ls(), v = s && s.getItem(ppKey(k)); return v == null ? (d || 0) : +JSON.parse(v) || 0; }, GetString: (k, d) => { const s = ls(), v = s && s.getItem(ppKey(k)); return v == null ? (d || '') : str(JSON.parse(v)); },
      HasKey: (k) => { const s = ls(); return !!s && s.getItem(ppKey(k)) != null; }, DeleteKey: (k) => { const s = ls(); if (s) s.removeItem(ppKey(k)); }, DeleteAll: () => { const s = ls(); if (!s) return; Object.keys(s).filter(x => x.startsWith(ppKey(''))).forEach(x => s.removeItem(x)); }, Save() { } };
    const SceneManager = { LoadScene: (s) => RT.loadScene(s), LoadSceneAsync: (s) => { RT.loadScene(s); return { isDone: true, progress: 1, allowSceneActivation: true }; }, GetActiveScene: () => ({ name: RT.sceneName(), buildIndex: RT.sceneIndex() }), get sceneCount() { return 1; }, get sceneCountInBuildSettings() { return RT.sceneCount(); } };
    const Application = { Quit() { RT.log('Application.Quit(): en el editor no se cierra nada', 'log'); }, set targetFrameRate(v) { RT.callFn(null, 'System.setFPS', [v]); }, get targetFrameRate() { return 60; }, OpenURL: (u) => RT.callFn(null, 'System.openURL', [u]), get isMobilePlatform() { return RT.mobile; }, get platform() { return RT.mobile ? 11 : 2; }, get isPlaying() { return true; }, get isEditor() { return false; }, get productName() { return RT.projectName || ''; }, get persistentDataPath() { return '/forja'; }, get version() { return '1.0'; } };
    const Resources = { Load: (t, n) => { const name = n === undefined ? t : n; return { $prefab: name, name, ToString: () => name }; }, LoadAll: () => $.arr([]), UnloadUnusedAssets() { } };
    const JsonUtility = { ToJson: (o, pretty) => JSON.stringify(o, (k, v) => (k && k[0] === '$') || (v && v.$actor) ? undefined : (v instanceof Dictionary ? undefined : v), pretty ? 2 : 0), FromJson: (t, j) => { if (j === undefined) { j = t; t = null; } const d = JSON.parse(j); const C = t && mod && mod.classes[tn(t)]; const o = C ? new C() : {}; Object.assign(o, d); return o; }, FromJsonOverwrite: (j, o) => Object.assign(o, JSON.parse(j)) };
    // ---------- corrutinas ----------
    class WaitForSeconds { constructor(s) { this.s = +s || 0; } } class WaitForSecondsRealtime extends WaitForSeconds { } class WaitUntil { constructor(f) { this.f = f; } } class WaitWhile { constructor(f) { this.f = f; } } class WaitForEndOfFrame { } class WaitForFixedUpdate { }
    class Coroutine { }
    let cos = [], invokes = [], pendingStart = [];
    function startCo(gen, owner) { const c = Object.assign(new Coroutine(), { stack: [gen], owner, wait: null, done: false, gen }); cos.push(c); stepCo(c, 0, true); return c; }
    function stepCo(c, dt, first) {
      if (c.done) return;
      if (c.owner && (c.owner.$removed || !alive(c.owner.$actor))) { c.done = true; return; }
      const w = c.wait;
      if (w) {
        if (w.k === 's') { w.t -= dt; if (w.t > 1e-6) return; }
        else if (w.k === 'u') { if (!callSafe(c.owner, w.f)) return; }
        else if (w.k === 'w') { if (callSafe(c.owner, w.f)) return; }
        else if (w.k === 'c') { if (!w.c.done) return; }
        c.wait = null;
      }
      for (let g = 0; g < 1000; g++) {
        const top = c.stack[c.stack.length - 1]; let r;
        try { r = top.next(); } catch (e) { c.done = true; report(e, c.owner); return; }
        if (r.done) { c.stack.pop(); if (!c.stack.length) { c.done = true; return; } continue; }
        const v = r.value;
        if (v instanceof WaitForSeconds) { c.wait = { k: 's', t: v.s }; if (v.s <= 0) continue; return; }
        if (v instanceof WaitUntil) { c.wait = { k: 'u', f: v.f }; if (callSafe(c.owner, v.f)) { c.wait = null; continue; } return; }
        if (v instanceof WaitWhile) { c.wait = { k: 'w', f: v.f }; if (!callSafe(c.owner, v.f)) { c.wait = null; continue; } return; }
        if (v instanceof Coroutine) { if (v.done) continue; c.wait = { k: 'c', c: v }; return; }
        if (v && isFn(v.next)) { c.stack.push(v); continue; }
        return; // null, 0 o cualquier otra cosa: esperar un cuadro
      }
    }
    function callSafe(owner, f) { try { return !!f(); } catch (e) { report(e, owner); return true; } }
    // ---------- scripts en los objetos ----------
    let mod = null, files = [], byAsset = {}, errShown = new Map();
    function report(e, b) {
      e = $.ex(e); const ln = mod ? mod.line() : 0; const fi = Math.floor(ln / 100000), line = ln % 100000;
      const where = (files[fi] || '') + (line ? ' línea ' + line : '');
      const msg = (e.constructor.$name || e.constructor.name || 'Error') + ': ' + e.message + (where ? '  (' + where + ')' : '') + (b && b.$actor ? ' [' + b.$actor.name + ']' : '');
      const last = errShown.get(msg); const now = performance.now(); if (last && now - last < 3000) return; errShown.set(msg, now);
      RT.log(msg, 'error');
    }
    function callUser(b, m, args) { try { return b[m](...(args || [])); } catch (e) { report(e, b); } }
    function callMsg(b, m, args) { if (!b || b.$removed || !isFn(b[m])) return; if (m !== 'Awake' && m !== 'OnDestroy' && m !== 'OnDisable' && b.$on === false) return; const r = callUser(b, m, args); if (r && isFn(r.next)) startCo(r, b); return r; }
    function makeBeh(a, C) { const b = new C(); b.$actor = a; for (const m of MESSAGES) { const lc = m[0].toLowerCase() + m.slice(1); if (!isFn(b[m]) && isFn(b[lc])) b[m] = b[lc]; } (a._cs = a._cs || []).push(b); a._touchy = true; if (isFn(b.OnMouseDown) || isFn(b.OnMouseUp)) a._csTap = true; return b; }
    function attach(a) {
      if (!mod || a.$csDone) return; a.$csDone = true;
      const list = byAsset[a.assetId]; if (!list || !list.length) return;
      const made = [];
      for (const cn of list) { const C = mod.classes[cn]; if (!C) continue; try { made.push(makeBeh(a, C)); } catch (e) { report(e); } }
      for (const b of made) callMsg(b, 'Awake');
      for (const b of made) if (!a.hidden) callMsg(b, 'OnEnable');
      for (const b of made) pendingStart.push(b);
    }
    function start(a) { if (!a._cs) return; for (const b of a._cs) if (!b.$started) { b.$started = true; const i = pendingStart.indexOf(b); if (i >= 0) pendingStart.splice(i, 1); if (!a.hidden) callMsg(b, 'Start'); } }
    function runStarts() { if (!pendingStart.length) return; const l = pendingStart; pendingStart = []; for (const b of l) if (!b.$started && alive(b.$actor)) { b.$started = true; callMsg(b, 'Start'); } }
    function frame(dt) {
      if (!mod) return;
      dtNow = dt; tNow += dt; frameCount++; $.resetGuard();
      // suavizado de los ejes (como Unity: sensibilidad 3)
      for (const n of ['Horizontal', 'Vertical']) { const r = rawAxis(n), cur = axisSm[n]; if (r === 0) axisSm[n] = Math.abs(cur) <= 3 * dt ? 0 : cur - Math.sign(cur) * 3 * dt; else { const v = (Math.sign(r) !== Math.sign(cur) && cur !== 0) ? 0 : cur; axisSm[n] = Math.max(-1, Math.min(1, v + r * 3 * dt)); } }
      { const m = RT.mouse; if (lastMouse) { mouseD = { x: (m.sx - lastMouse.x) * 0.1, y: -(m.sy - lastMouse.y) * 0.1 }; } lastMouse = { x: m.sx, y: m.sy }; }
      runStarts();
      const acts = RT.actors().filter(a => a._cs && a._cs.length && alive(a) && !a.hidden);
      if (RT.mouse.tapped) { const c = RT.cam(), wx = RT.mouse.sx / c.zoom + c.x, wy = RT.mouse.sy / c.zoom + c.y; const hit = acts.filter(a => a._csTap && wx >= a.x && wx <= a.x + a.w && wy >= a.y && wy <= a.y + a.h).pop(); if (hit) event(hit, 'tap'); }
      for (const a of acts) for (const b of a._cs.slice()) if (b.$started && isFn(b.FixedUpdate)) callMsg(b, 'FixedUpdate');
      for (const a of acts) for (const b of a._cs.slice()) if (b.$started && isFn(b.Update)) callMsg(b, 'Update');
      for (const c of cos.slice()) stepCo(c, dt);
      if (cos.some(c => c.done)) cos = cos.filter(c => !c.done);
      for (const t of timers.slice()) { t.t -= dt; if (t.t <= 0) { timers.splice(timers.indexOf(t), 1); try { t.f(); } catch (e) { report(e); } } }
      for (const iv of invokes.slice()) { if (iv.dead) continue; if (iv.b.$removed || !alive(iv.b.$actor)) { iv.dead = true; continue; } iv.t -= dt; if (iv.t <= 0) { if (iv.rep > 0) iv.t += iv.rep; else iv.dead = true; if (isFn(iv.b[iv.n])) callUser(iv.b, iv.n); else { report(new MissingMethodException('Invoke: no existe el método ' + iv.n), iv.b); iv.dead = true; } } }
      if (invokes.some(i => i.dead)) invokes = invokes.filter(i => !i.dead);
      for (const a of acts) for (const b of a._cs.slice()) if (b.$started && isFn(b.LateUpdate)) callMsg(b, 'LateUpdate');
      RT.mouse.tapped = false;
    }
    function event(a, trig, params) {
      if (!a._cs || !a._cs.length) return;
      const other = params && params['Colisionador'];
      for (const b of a._cs.slice()) {
        if (trig === 'touch' && other) { if (isFn(b.OnCollisionEnter2D)) callMsg(b, 'OnCollisionEnter2D', [new Collision2D(other, a)]); if (isFn(b.OnTriggerEnter2D)) callMsg(b, 'OnTriggerEnter2D', [getComp(other, 'Collider2D')]); }
        else if (trig === 'untouch' && other) { if (isFn(b.OnCollisionExit2D)) callMsg(b, 'OnCollisionExit2D', [new Collision2D(other, a)]); if (isFn(b.OnTriggerExit2D)) callMsg(b, 'OnTriggerExit2D', [getComp(other, 'Collider2D')]); }
        else if (trig === 'stay' && other) { if (isFn(b.OnCollisionStay2D)) callMsg(b, 'OnCollisionStay2D', [new Collision2D(other, a)]); if (isFn(b.OnTriggerStay2D)) callMsg(b, 'OnTriggerStay2D', [getComp(other, 'Collider2D')]); }
        else if (trig === 'destroy') { callMsg(b, 'OnDisable'); callMsg(b, 'OnDestroy'); }
        else if (trig === 'tap') callMsg(b, 'OnMouseDown');
        else if (trig === 'broadcast') { const msg = params['Mensaje'], val = params['Valor']; if (isFn(b.OnMensaje)) callMsg(b, 'OnMensaje', [msg, val]); if (isFn(b.OnMessage)) callMsg(b, 'OnMessage', [msg, val]); if (typeof msg === 'string' && /^[A-Za-z_]\w*$/.test(msg) && isFn(b[msg]) && !MESSAGES.includes(msg)) callUser(b, msg, val === undefined || val === 0 ? [] : [val]); }
      }
    }
    function callMethod(a, name, args) { for (const b of (a && a._cs) || []) if (isFn(b[name])) { const r = callUser(b, name, args); return { ok: true, v: r }; } return { ok: false }; }
    function sceneReset() { cos = []; invokes = []; timers.length = 0; pendingStart = []; }
    // ---------- Forja ----------
    const Global = new Proxy({}, { get: (t, k) => { if (k === 'Get') return (n) => RT.vars()[n] ?? 0; if (k === 'Set') return (n, v) => { RT.vars()[n] = v; }; if (k === 'Has') return (n) => n in RT.vars(); if (typeof k !== 'string') return undefined; const v = RT.vars()[k]; return v === undefined ? 0 : v; }, set: (t, k, v) => { RT.vars()[k] = v; return true; }, has: () => true });
    const Forja = { Broadcast: (m, v) => RT.callFn(null, 'System.broadcast', [str(m), v]), Ganar: (t) => RT.callFn(null, 'System.win', [t]), Win: (t) => RT.callFn(null, 'System.win', [t]), Perder: (t) => RT.callFn(null, 'System.lose', [t]), Lose: (t) => RT.callFn(null, 'System.lose', [t]), Reiniciar: () => RT.callFn(null, 'System.restart', []), Toast: (t) => RT.callFn(null, 'System.toast', [str(t)]), Aviso: (t) => RT.callFn(null, 'System.toast', [str(t)]),
      Sonido: (n) => RT.playSound(str(n)), Musica: (n) => RT.callFn(null, 'System.music', [str(n)]), Temblor: (f, s) => RT.callFn(null, 'System.shake', [f || 5, s || 0.3]), Zoom: (z, s) => RT.callFn(null, 'System.zoom', [z, s || 0]), Llamar: (fn, ...a) => RT.callFn(null, String(fn).includes('.') ? fn : 'System.' + fn, a), get Jugador() { const a = RT.player(); return a ? wrap(a) : null; }, Vibrar: (ms) => RT.callFn(null, 'System.vibrate', [ms || 50]),
      Funcion: (go, n, ...a) => RT.callFuncNow(actorOf(go), n, a), Variable: (n) => RT.vars()[n] ?? 0, PonerVariable: (n, v) => { RT.vars()[n] = v; } };
    const Sonido = { Play: (n) => RT.playSound(str(n)), Reproducir: (n) => RT.playSound(str(n)) };
    const Bloques = { Llamar: (go, fn, ...a) => RT.callFn(actorOf(go), fn, a), Funcion: (go, n, ...a) => RT.callFuncNow(actorOf(go), n, a) };
    const compMark = (n) => { const o = { $name: n, name: n, ToString: () => n }; return o; };
    const [Hper, Mover, Gun, Sword, Bomb, Damager, GameLabel, Billboard, ParticleEffect, Switch, Body, RigidBody] = ['Hper', 'Mover', 'Gun', 'Sword', 'Bomb', 'Damager', 'GameLabel', 'Billboard', 'ParticleEffect', 'Switch', 'Body', 'RigidBody'].map(compMark);

    // ---------- Python, Java y C++: funciones y métodos de cada lenguaje ----------
    const isDict = (o) => o instanceof Dictionary, isSet = (o) => o instanceof HashSet;
    const pyType = (v) => v == null ? 'NoneType' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float') : typeof v === 'string' ? 'str' : typeof v === 'boolean' ? 'bool' : Array.isArray(v) ? (v.$tuple ? 'tuple' : 'list') : isDict(v) ? 'dict' : isSet(v) ? 'set' : typeName(v);
    const pyStr = (v) => { if (v == null) return 'None'; if (typeof v === 'boolean') return v ? 'True' : 'False'; if (typeof v === 'string') return v; if (Array.isArray(v)) return (v.$tuple ? '(' : '[') + v.map(pyRepr).join(', ') + (v.$tuple ? (v.length === 1 ? ',)' : ')') : ']'); if (isDict(v)) return '{' + [...v].map(kv => pyRepr(kv.Key) + ': ' + pyRepr(kv.Value)).join(', ') + '}'; if (isSet(v)) return '{' + [...v].map(pyRepr).join(', ') + '}'; return str(v); };
    const pyRepr = (v) => typeof v === 'string' ? "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'" : pyStr(v);
    const pyIter = (o) => { if (o == null) throw new NullReferenceException("'NoneType' no se puede recorrer"); if (typeof o === 'string') return Array.from(o); if (isDict(o)) return o.Keys; if (Array.isArray(o)) return o; if (o[Symbol.iterator]) return [...o]; if (typeof o === 'number') throw new InvalidOperationException("un número no se puede recorrer (¿quisiste usar range(" + o + ")?)"); return [...$.iter(o)]; };
    const pyLen = (o) => { if (o == null) throw new NullReferenceException("len() de None"); if (typeof o === 'string' || Array.isArray(o)) return o.length; if (o.Count !== undefined) return o.Count; throw new InvalidOperationException('len() no sirve con ' + pyType(o)); };
    const pyIdx = (o, i) => { const n = pyLen(o); i = Math.trunc(i); if (i < 0) i += n; if (i < 0 || i >= n) throw new IndexOutOfRangeException('índice fuera de rango: ' + i + ' (largo ' + n + ')'); return i; };
    const PY = {
      print: (...a) => { let sep = ' '; RT.log(a.map(pyStr).join(sep), 'log'); }, str: (v) => pyStr(v), repr: pyRepr,
      int: (v, b) => { if (typeof v === 'string') { const t = v.trim(); const r = b ? parseInt(t, b) : (/^[-+]?\d+$/.test(t) ? parseInt(t, 10) : NaN); if (isNaN(r)) throw new FormatException("int() no entiende '" + v + "'"); return r; } return Math.trunc(Number(v) || 0); },
      float: (v) => { if (typeof v === 'string') { const r = parseFloat(v); if (isNaN(r) && !/nan/i.test(v)) throw new FormatException("float() no entiende '" + v + "'"); return r; } return Number(v) || 0; },
      bool: (v) => PY.truth(v), abs: Math.abs, len: pyLen, type: (v) => ({ __name__: pyType(v), ToString: () => "<class '" + pyType(v) + "'>" }),
      min: (...a) => { const l = a.length === 1 ? pyIter(a[0]) : a; return l.reduce((x, y) => y < x ? y : x); }, max: (...a) => { const l = a.length === 1 ? pyIter(a[0]) : a; return l.reduce((x, y) => y > x ? y : x); },
      round: (v, d) => { if (d) { const k = Math.pow(10, d); return Mathf.Round(v * k) / k; } return Mathf.Round(v); }, sum: (l, s) => pyIter(l).reduce((a, b) => a + b, s || 0), pow: Math.pow, divmod: (a, b) => $.tuple([Math.floor(a / b), PY.mod(a, b)]),
      sorted: (l, key, reverse) => { const r = $.arr(pyIter(l).slice()); r.sort((a, b) => { const x = key ? key(a) : a, y = key ? key(b) : b; return x < y ? -1 : x > y ? 1 : 0; }); if (reverse) r.reverse(); return r; },
      reversed: (l) => $.arr(pyIter(l).slice().reverse()), list: (l) => l === undefined ? $.arr([]) : $.arr(pyIter(l).slice()), tuple: (l) => $.tuple(l === undefined ? [] : pyIter(l).slice()),
      set: (l) => new HashSet(l === undefined ? [] : pyIter(l)), dict: (arr) => { const d = new Dictionary(); if (Array.isArray(arr) && arr.length && !Array.isArray(arr[0])) { for (let i = 0; i + 1 < arr.length; i += 2) d.$set(arr[i], arr[i + 1]); } else if (arr && isDict(arr)) { for (const kv of arr) d.$set(kv.Key, kv.Value); } else if (arr) for (const p of arr) d.$set(p[0], p[1]); return d; },
      dict2: (pairs) => { const d = new Dictionary(); for (const p of pairs) d.$set(p[0], p[1]); return d; },
      range: (a, b, s) => { if (b === undefined) { b = a; a = 0; } s = s || 1; const r = []; if (s > 0) for (let i = a; i < b; i += s) r.push(i); else for (let i = a; i > b; i += s) r.push(i); if (r.length > 1e7) throw new InvalidOperationException('range demasiado grande'); return $.arr(r); },
      enumerate: (l, st) => $.arr(pyIter(l).map((x, i) => $.tuple([i + (st || 0), x]))), zip: (...ls) => { const a = ls.map(pyIter); const n = Math.min(...a.map(x => x.length)); const r = []; for (let i = 0; i < n; i++) r.push($.tuple(a.map(x => x[i]))); return $.arr(r); },
      any: (l) => pyIter(l).some(PY.truth), all: (l) => pyIter(l).every(PY.truth), map: (f, l) => $.arr(pyIter(l).map(x => f(x))), filter: (f, l) => $.arr(pyIter(l).filter(x => f ? PY.truth(f(x)) : PY.truth(x))),
      chr: (n) => String.fromCharCode(n), ord: (c) => String(c).charCodeAt(0), hex: (n) => (n < 0 ? '-0x' : '0x') + Math.abs(n).toString(16), bin: (n) => (n < 0 ? '-0b' : '0b') + Math.abs(n).toString(2),
      hasattr: (o, n) => o != null && n in Object(o), getattr: (o, n, d) => o != null && n in Object(o) ? o[n] : d, setattr: (o, n, v) => { o[n] = v; }, input: () => '', iter: pyIter, next: (it, d) => { if (Array.isArray(it)) { if (!it.length) { if (d !== undefined) return d; throw new InvalidOperationException('StopIteration'); } return it.shift(); } const r = it.next(); if (r.done) return d; return r.value; },
      truth: (v) => { if (v == null) return false; if (typeof v === 'number') return v !== 0; if (typeof v === 'string' || Array.isArray(v)) return v.length > 0; if (typeof v === 'boolean') return v; if (v.Count !== undefined && typeof v.Count === 'number') return v.Count > 0; return $.truth(v); },
      or: (a, b) => PY.truth(a) ? a : b(), add: (a, b) => { if (Array.isArray(a) && Array.isArray(b)) return $.arr(a.concat(b)); if (typeof a === 'string' && typeof b === 'number') throw new InvalidOperationException('no se puede sumar texto con número: usa str(' + str(b) + ')'); if (typeof a === 'number' && typeof b === 'string') throw new InvalidOperationException('no se puede sumar número con texto: usa str(' + str(a) + ')'); return $.add(a, b); },
      mul: (a, b) => { if (typeof a === 'string' && typeof b === 'number') return a.repeat(Math.max(0, b)); if (typeof b === 'string' && typeof a === 'number') return b.repeat(Math.max(0, a)); if (Array.isArray(a) && typeof b === 'number') { const r = []; for (let i = 0; i < b; i++) r.push(...a); return $.arr(r); } return $.mul(a, b); },
      pow: (a, b) => Math.pow(a, b), floordiv: (a, b) => { if (b === 0) throw new DivideByZeroException('división entera por cero'); return Math.floor(a / b); }, mod: (a, b) => { if (typeof a === 'string') return PY.format(a, b); if (b === 0) throw new DivideByZeroException('módulo por cero'); return ((a % b) + b) % b; },
      format: (f, args) => { const a = Array.isArray(args) && args.$tuple ? args : [args]; let k = 0; return String(f).replace(/%([-0-9.]*)([sdifr%])/g, (m, w, t) => { if (t === '%') return '%'; const v = a[k++]; if (t === 'd' || t === 'i') return String(Math.trunc(v)); if (t === 'f') { const d = /\.(\d+)/.exec(w); return Number(v).toFixed(d ? +d[1] : 6); } return t === 'r' ? pyRepr(v) : pyStr(v); }); },
      contains: (c, x) => { if (typeof c === 'string') return c.includes(str(x)); if (isDict(c)) return c.ContainsKey(x); if (isSet(c)) return c.Contains(x); if (Array.isArray(c)) return c.some(y => $.eq(y, x)); if (c && c[Symbol.iterator]) return [...c].some(y => $.eq(y, x)); return false; },
      at: (o, i) => { if (o == null) throw new NullReferenceException("'NoneType' no tiene posiciones [ ]"); if (isDict(o)) return o.$get(i); if (typeof o === 'string' || Array.isArray(o)) return o[pyIdx(o, i)]; return $.idx(o, i); },
      setAt: (o, i, v) => { if (isDict(o)) { o.$set(i, v); return v; } if (Array.isArray(o)) { o[pyIdx(o, i)] = v; return v; } return $.setIdx(o, i, v); },
      del: (o, i) => { if (isDict(o)) o.Remove(i); else if (Array.isArray(o)) o.splice(pyIdx(o, i), 1); },
      slice: (o, a, b, s) => { const n = pyLen(o); s = s == null ? 1 : s; const norm = (x, d) => x == null ? d : (x < 0 ? Math.max(0, n + x) : Math.min(n, x)); const r = []; if (s > 0) for (let i = norm(a, 0); i < norm(b, n); i += s) r.push(o[i]); else for (let i = a == null ? n - 1 : norm(a, n - 1); i > (b == null ? -1 : norm(b, -1)); i += s) r.push(o[i]); return typeof o === 'string' ? r.join('') : $.arr(r); },
      unpack: (v, n) => { const a = isDict(v) ? v.Keys : Array.isArray(v) ? v : v && v.$vec ? [v.x, v.y, v.z] : [...$.iter(v)]; if (a.length !== n) throw new InvalidOperationException('se esperaban ' + n + ' valores para desempaquetar y hay ' + a.length); return a; },
      noop: () => 0
    };
    const math = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, inf: Infinity, nan: NaN, sqrt: Math.sqrt, floor: Math.floor, ceil: Math.ceil, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, pow: Math.pow, exp: Math.exp, log: (x, b) => b ? Math.log(x) / Math.log(b) : Math.log(x), log10: Math.log10, log2: Math.log2, fabs: Math.abs, hypot: Math.hypot, degrees: (r) => r * 180 / Math.PI, radians: (d) => d * Math.PI / 180, trunc: Math.trunc, isclose: (a, b) => Math.abs(a - b) < 1e-9, gcd: (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }, factorial: (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }, copysign: (a, b) => Math.sign(b) * Math.abs(a), dist: (p, q) => Math.hypot(...p.map((x, i) => x - q[i])) };
    const random = { random: Math.random, randint: (a, b) => a + Math.floor(Math.random() * (b - a + 1)), uniform: (a, b) => a + Math.random() * (b - a), choice: (l) => { const a = pyIter(l); if (!a.length) throw new IndexOutOfRangeException('choice de una lista vacía'); return a[Math.floor(Math.random() * a.length)]; }, shuffle: (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } }, randrange: (a, b, s) => { const r = PY.range(a, b, s); return r[Math.floor(Math.random() * r.length)]; }, sample: (l, k) => { const a = pyIter(l).slice(); random.shuffle(a); return $.arr(a.slice(0, k)); }, seed: () => { } };
    const time = { time: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000, sleep: () => { throw new InvalidOperationException('time.sleep no se puede usar en un juego: usa "yield WaitForSeconds(1)" dentro de una corrutina'); } };
    const pyM = {
      py_append(x) { this.push(x); }, py_extend(l) { for (const x of pyIter(l)) this.push(x); }, py_insert(i, x) { this.splice(i < 0 ? Math.max(0, this.length + i) : i, 0, x); },
      py_remove(x) { const i = this.findIndex(y => $.eq(y, x)); if (i < 0) throw new InvalidOperationException('remove(x): x no está en la lista'); this.splice(i, 1); }, py_index(x) { const i = typeof this === 'string' ? String(this).indexOf(x) : this.findIndex(y => $.eq(y, x)); if (i < 0) throw new InvalidOperationException('index(x): x no está'); return i; },
      py_count(x) { if (typeof this === 'string' || this instanceof String) return String(this).split(x).length - 1; return this.filter(y => $.eq(y, x)).length; }, py_sort(key, reverse) { if (key && typeof key === 'object') { reverse = key.reverse; key = key.key; } this.sort((a, b) => { const x = key ? key(a) : a, y = key ? key(b) : b; return x < y ? -1 : x > y ? 1 : 0; }); if (reverse) this.reverse(); }, py_reverse() { Array.prototype.reverse.call(this); }, py_copy() { return $.arr(this.slice()); }, py_clear() { this.length = 0; }
    };
    for (const k in pyM) def(AP, k, pyM[k]);
    def(AP, 'py_pop', function (i) { if (!this.length) throw new IndexOutOfRangeException('pop de una lista vacía'); if (i === undefined) return this.pop(); return this.splice(pyIdx(this, i), 1)[0]; });
    const pyS = {
      py_upper() { return this.toUpperCase(); }, py_lower() { return this.toLowerCase(); }, py_strip(c) { return c ? String(this).Trim(c) : this.trim(); }, py_lstrip(c) { return c ? String(this).TrimStart(c) : this.trimStart(); }, py_rstrip(c) { return c ? String(this).TrimEnd(c) : this.trimEnd(); },
      py_split(sep, max) { const s = String(this); const r = sep == null ? s.trim().split(/\s+/).filter(x => x !== '') : s.split(sep); if (max != null && max >= 0 && r.length > max + 1) { const head = r.slice(0, max); head.push(r.slice(max).join(sep == null ? ' ' : sep)); return $.arr(head); } return $.arr(r); },
      py_join(l) { return pyIter(l).map(x => { if (typeof x !== 'string') throw new InvalidOperationException('join() necesita textos y recibió ' + pyType(x)); return x; }).join(String(this)); }, py_replace(a, b, n) { let s = String(this); if (n == null) return s.split(a).join(b); for (let i = 0; i < n && s.includes(a); i++) s = s.replace(a, b); return s; },
      py_startswith(x) { return this.startsWith(x); }, py_endswith(x) { return this.endsWith(x); }, py_find(x) { return this.indexOf(x); }, py_index(x) { const i = this.indexOf(x); if (i < 0) throw new InvalidOperationException('substring no encontrado'); return i; }, py_count(x) { return String(this).split(x).length - 1; },
      py_format(...a) { let k = 0; return String(this).replace(/\{(\d*)(?::([^}]*))?\}/g, (m, i, f) => { const v = a[i === '' ? k++ : +i]; if (f && /\.(\d+)f/.test(f)) return Number(v).toFixed(+/\.(\d+)f/.exec(f)[1]); return pyStr(v); }); },
      py_isdigit() { return /^\d+$/.test(this); }, py_isalpha() { return /^\p{L}+$/u.test(this); }, py_isalnum() { return /^[\p{L}\d]+$/u.test(this); }, py_isspace() { return /^\s+$/.test(this); }, py_isupper() { return this.toUpperCase() === String(this) && /\p{L}/u.test(this); }, py_islower() { return this.toLowerCase() === String(this) && /\p{L}/u.test(this); },
      py_capitalize() { const s = String(this); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }, py_title() { return String(this).replace(/\p{L}+/gu, w => w[0].toUpperCase() + w.slice(1).toLowerCase()); }, py_zfill(n) { return this.padStart(n, '0'); }, py_center(n, c) { const s = String(this); const p = Math.max(0, n - s.length); return (c || ' ').repeat(Math.floor(p / 2)) + s + (c || ' ').repeat(Math.ceil(p / 2)); }, py_ljust(n, c) { return this.padEnd(n, c || ' '); }, py_rjust(n, c) { return this.padStart(n, c || ' '); }, py_splitlines() { return $.arr(String(this).split(/\r?\n/)); }
    };
    for (const k in pyS) def(SP, k, pyS[k]);
    const DP = Dictionary.prototype;
    Object.assign(DP, { py_keys() { return this.Keys; }, py_values() { return this.Values; }, py_items() { return $.arr([...this].map(kv => $.tuple([kv.Key, kv.Value]))); }, py_get(k, d) { return this.GetValueOrDefault(k, d === undefined ? null : d); }, py_update(o) { for (const kv of o) this.$set(kv.Key, kv.Value); }, py_pop(k, d) { if (!this.ContainsKey(k)) { if (d !== undefined) return d; throw new KeyNotFoundException(str(k)); } const v = this.$get(k); this.Remove(k); return v; }, py_setdefault(k, d) { if (!this.ContainsKey(k)) this.$set(k, d === undefined ? null : d); return this.$get(k); }, py_copy() { return new Dictionary(this); }, py_clear() { this.Clear(); }, py_popitem() { const l = [...this]; const kv = l[l.length - 1]; this.Remove(kv.Key); return $.tuple([kv.Key, kv.Value]); } });
    Object.assign(HashSet.prototype, { py_add(x) { this.Add(x); }, py_remove(x) { if (!this.Remove(x)) throw new KeyNotFoundException(str(x)); }, py_discard(x) { this.Remove(x); }, py_pop() { const x = [...this][0]; this.Remove(x); return x; }, py_clear() { this.Clear(); }, py_copy() { return new HashSet(this); }, py_union(o) { const r = new HashSet(this); r.UnionWith(pyIter(o)); return r; }, py_intersection(o) { const r = new HashSet(this); r.IntersectWith(pyIter(o)); return r; }, py_difference(o) { const r = new HashSet(this); r.ExceptWith(pyIter(o)); return r; } });
    // Java / C++
    const jM = {
      j_size() { return this.Count !== undefined && typeof this.Count === 'number' ? this.Count : this.length; }, j_isEmpty() { return (this.Count !== undefined && typeof this.Count === 'number' ? this.Count : this.length) === 0; },
      j_get(i) { if (this instanceof Dictionary) return this.GetValueOrDefault(i, null); return $.idx(this, i); }, j_set(i, v) { const old = $.idx(this, i); $.setIdx(this, i, v); return old; }, j_put(k, v) { const old = this.GetValueOrDefault(k, null); this.$set(k, v); return old; },
      j_remove(x) { if (this instanceof Dictionary) { const v = this.GetValueOrDefault(x, null); this.Remove(x); return v; } if (this instanceof HashSet) return this.Remove(x); if (typeof x === 'number' && Array.isArray(this)) return this.splice(pyIdx(this, x), 1)[0]; const i = this.findIndex(y => $.eq(y, x)); if (i >= 0) this.splice(i, 1); return i >= 0; },
      j_keySet() { return new HashSet(this.Keys); }, j_values() { return new List(this.Values); }, j_entrySet() { return $.arr([...this]); },
      j_pop() { if (this instanceof Stack) return this.Pop(); if (Array.isArray(this)) return this.pop(); return this.Dequeue(); }, j_peek() { if (this instanceof Stack) return this.Peek(); if (this instanceof Queue) return this.$a[0] === undefined ? null : this.$a[0]; return this[this.length - 1]; }, j_poll() { return this.Count ? this.Dequeue() : null; }, j_push(x) { if (this instanceof Stack) this.Push(x); else if (this instanceof Queue) this.Enqueue(x); else this.push(x); },
      j_sort(c) { if (c) this.sort((a, b) => c(a, b)); else this.sort((a, b) => a < b ? -1 : a > b ? 1 : 0); }, j_first() { return this[0]; }, j_last() { return this[this.length - 1]; }, j_removeFirst() { return this.shift(); }, j_removeLast() { return this.pop(); }, j_addFirst(x) { this.unshift(x); }, j_popBack() { this.pop(); },
      j_insert(i, x) { if (this instanceof HashSet) return this.Add(i); this.splice(i, 0, x); }, j_count(x) { if (this instanceof Dictionary) return this.ContainsKey(x) ? 1 : 0; if (this instanceof HashSet) return this.Contains(x) ? 1 : 0; return this.filter(y => $.eq(y, x)).length; }, j_find(x) { if (this instanceof Dictionary) return this.ContainsKey(x) ? x : null; return this.indexOf(x); }, j_begin() { return 0; }, j_end() { return this.length; },
      j_stream() { return $.arr([...this]); }
    };
    for (const k in jM) { def(AP, k, jM[k]); for (const C of [Dictionary, HashSet, Queue, Stack]) if (!(k in C.prototype)) def(C.prototype, k, jM[k]); }
    def(SP, 'j_size', function () { return this.length; }); def(SP, 'j_isEmpty', function () { return this.length === 0; }); def(SP, 'j_get', function (i) { return this[i]; }); def(SP, 'j_equalsIgnoreCase', function (o) { return String(o).toLowerCase() === this.toLowerCase(); }); def(SP, 'j_replaceAll', function (a, b) { return this.replace(new RegExp(a, 'g'), b); }); def(SP, 'j_isBlank', function () { return this.trim() === ''; }); def(SP, 'j_repeat', function (n) { return this.repeat(n); }); def(SP, 'j_append', function (x) { return this + str(x); }); def(SP, 'j_find', function (x) { return this.indexOf(x); });
    def(SP, 'Contains', strM.Contains);
    Object.assign(KeyValuePair.prototype, { j_getKey() { return this.Key; }, j_getValue() { return this.Value; } }); Object.defineProperty(KeyValuePair.prototype, 'first', { get() { return this.Key; } }); Object.defineProperty(KeyValuePair.prototype, 'second', { get() { return this.Value; } });
    const printf = (f, ...a) => { let k = 0; return String(f).replace(/%([-+0 #]*)(\d*)(?:\.(\d+))?([sdifcxXeEgGb%n])/g, (m, fl, w, p, t) => { if (t === '%') return '%'; if (t === 'n') return '\n'; const v = a[k++]; let s; if (t === 'd' || t === 'i') s = String(Math.trunc(v)); else if (t === 'f') s = Number(v).toFixed(p === undefined ? 6 : +p); else if (t === 'x' || t === 'X') { s = Math.trunc(v).toString(16); if (t === 'X') s = s.toUpperCase(); } else if (t === 'c') s = typeof v === 'number' ? String.fromCharCode(v) : str(v); else if (t === 'e' || t === 'E') s = Number(v).toExponential(p === undefined ? 6 : +p); else s = str(v); if (w) s = fl.includes('-') ? s.padEnd(+w) : s.padStart(+w, fl.includes('0') ? '0' : ' '); return s; }); };
    const cmpJ = (a, b) => a < b ? -1 : a > b ? 1 : 0;
    const Arrays = { sort: (a, c) => { a.sort(c ? (x, y) => c(x, y) : cmpJ); }, asList: (...a) => new List(a.length === 1 && Array.isArray(a[0]) ? a[0] : a), toString: (a) => '[' + a.map(str).join(', ') + ']', fill: (a, v) => { a.fill(v); }, copyOf: (a, n) => { const r = $.arr(a.slice(0, n)); while (r.length < n) r.push(0); return r; }, stream: (a) => $.arr(a.slice()), equals: (a, b) => a.length === b.length && a.every((x, i) => $.eq(x, b[i])) };
    const Collections = { sort: (a, c) => { a.sort(c ? (x, y) => c(x, y) : cmpJ); }, reverse: (a) => { a.reverse(); }, shuffle: (a) => random.shuffle(a), max: (a) => a.reduce((x, y) => y > x ? y : x), min: (a) => a.reduce((x, y) => y < x ? y : x), emptyList: () => new List(), swap: (a, i, j) => { [a[i], a[j]] = [a[j], a[i]]; } };
    for (const [k, f] of [['run', function () { return this(); }], ['apply', function (...a) { return this(...a); }], ['accept', function (...a) { return this(...a); }], ['test', function (...a) { return this(...a); }], ['j_get', function () { return this(); }], ['call', Function.prototype.call]]) if (k !== 'call' && k !== 'apply') def(Function.prototype, k, f);
    const JAVA = { printf: (f, ...a) => RT.log(printf(f, ...a).replace(/\n$/, ''), 'log') };
    const JMath = Object.assign({}, MathCS, { max: Math.max, min: Math.min, abs: Math.abs, sqrt: Math.sqrt, pow: Math.pow, floor: Math.floor, ceil: Math.ceil, round: (v) => Math.floor(v + 0.5), random: Math.random, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, atan2: Math.atan2, exp: Math.exp, log: Math.log, log10: Math.log10, signum: Math.sign, hypot: Math.hypot, toRadians: (d) => d * Math.PI / 180, toDegrees: (r) => r * 180 / Math.PI, cbrt: Math.cbrt, floorDiv: (a, b) => Math.floor(a / b), floorMod: (a, b) => ((a % b) + b) % b, clamp: Mathf.Clamp });
    let cppSeed = 1;
    const CPP = { rand: () => Math.floor(Math.random() * 32768), srand: () => { }, swap: (a, b) => { const t = a.v; a.v = b.v; b.v = t; }, printf: (f, ...a) => { RT.log(printf(f, ...a).replace(/\n$/, ''), 'log'); return 0; }, sort: (a, b) => { if (Array.isArray(a)) a.sort((x, y) => x < y ? -1 : x > y ? 1 : 0); }, reverse: (a) => { if (Array.isArray(a)) a.reverse(); }, pair: (a, b) => new KeyValuePair(a, b), noop: () => 0 };
    Object.assign(CS_int, { parseInt: (s) => CS_int.Parse(s), valueOf: (s) => typeof s === 'string' ? CS_int.Parse(s) : Math.trunc(s), MAX_VALUE: 2147483647, MIN_VALUE: -2147483648, toString: (n) => str(n) });
    Object.assign(CS_float, { parseFloat: (s) => CS_float.Parse(s), valueOf: (s) => typeof s === 'string' ? CS_float.Parse(s) : +s, MAX_VALUE: 3.4028235e38 });
    Object.assign(CS_double, { parseDouble: (s) => CS_double.Parse(s), valueOf: (s) => typeof s === 'string' ? CS_double.Parse(s) : +s, MAX_VALUE: Number.MAX_VALUE });
    Object.assign(CS_long, { parseLong: (s) => CS_long.Parse(s) }); Object.assign(CS_bool, { parseBoolean: (s) => String(s).toLowerCase() === 'true' });
    Object.assign(CS_string, { valueOf: (v) => str(v), format: (f, ...a) => printf(f, ...a), join: (sep, ...l) => StringCS.Join(sep, ...l) });
    Object.assign(CS_char, { isDigit: CS_char.IsDigit, isLetter: CS_char.IsLetter, isLetterOrDigit: CS_char.IsLetterOrDigit, isWhitespace: CS_char.IsWhiteSpace, isUpperCase: CS_char.IsUpper, isLowerCase: CS_char.IsLower, toUpperCase: CS_char.ToUpper, toLowerCase: CS_char.ToLower, isdigit: CS_char.IsDigit, isalpha: CS_char.IsLetter, toupper: CS_char.ToUpper, tolower: CS_char.ToLower });
    Object.assign(Convert, { ToString: (v, b) => b ? Math.trunc(v).toString(b) : str(v) });
    // ---------- compilar y arrancar ----------
    const L = { CSObject, CSStruct, MonoBehaviour, Behaviour, Component, ScriptableObject, StateMachineBehaviour, Object: Object.assign(Object.create(null), ObjectStatic, { $name: 'Object' }), EventArgs,
      Exception, ArgumentException, ArgumentNullException, ArgumentOutOfRangeException, InvalidOperationException, NullReferenceException, IndexOutOfRangeException, DivideByZeroException, KeyNotFoundException, NotImplementedException, NotSupportedException, FormatException, InvalidCastException, SwitchExpressionException, OverflowException,
      Vector2, Vector3, Vector2Int, Vector3Int, Color, Color32, Quaternion, Rect, Mathf, Math: MathCS, Random, Time, Input, KeyCode, Debug, GameObject, Transform, Rigidbody2D, Collider2D, BoxCollider2D, CircleCollider2D, Collision2D, ForceMode2D, RigidbodyType2D, SpriteRenderer, Animator, AudioSource, Text, TextMeshProUGUI, TMP_Text,
      PlayerPrefs, SceneManager, Application, Camera, Screen, Cursor, WaitForSeconds, WaitForSecondsRealtime, WaitUntil, WaitWhile, WaitForEndOfFrame, WaitForFixedUpdate, Coroutine, Physics2D, RaycastHit2D, LayerMask, Resources, JsonUtility,
      List, Dictionary, HashSet, Queue, Stack, KeyValuePair, LinkedList, SortedDictionary, Array: ArrayCS, String: StringCS, StringBuilder, Convert, Enum, Tuple, ValueTuple, TimeSpan, DateTime, Environment, Console, Guid, Char, BitConverter,
      CS_int, CS_float, CS_double, CS_string, CS_bool, CS_char, CS_long, CS_object, CS_decimal, CS_byte, CS_short, CS_uint, CS_var,
      Destroy, DestroyImmediate, Instantiate, DontDestroyOnLoad, FindObjectOfType, FindObjectsOfType, FindFirstObjectByType, FindAnyObjectByType, FindObjectsByType, print,
      Global, Forja, Sonido, Bloques, Hper, Mover, Gun, Sword, Bomb, Damager, GameLabel, Billboard, ParticleEffect, Switch, Body, RigidBody, PY, math, random, time, JAVA, JMath, CPP, Arrays, Collections };
    MonoBehaviour.prototype.Destroy = function (o, t) { Destroy(o, t); }; MonoBehaviour.prototype.Instantiate = function (...a) { return Instantiate(...a); }; MonoBehaviour.prototype.print = function (m) { Debug.Log(m); };
    function load(fileList, assetOfFile, uses) {
      const res = compile(fileList);
      if (res.errors) return { errors: res.errors };
      files = res.files;
      try { mod = new Function('$', '$L', res.src)($, L); } catch (e) { mod = null; return { errors: [{ file: '', line: 0, msg: 'Error al preparar los scripts: ' + (e && e.message) }] }; }
      byAsset = {};
      for (const m of res.mbByFile) { const aid = assetOfFile[m.fi]; if (aid == null) continue; (byAsset[aid] = byAsset[aid] || []).push(m.cls); }
      for (const aid in (uses || {})) for (const cn of uses[aid]) { if (!mod.classes[cn]) { RT.log('El script ' + cn + ' ya no existe (está puesto en otro objeto)', 'error'); continue; } const l = (byAsset[aid] = byAsset[aid] || []); if (!l.includes(cn)) l.push(cn); }
      // estáticos con errores al arrancar
      return { ok: true, classes: Object.keys(mod.classes) };
    }
    return { load, attach, start, frame, event, callMethod, sceneReset, report, get mod() { return mod; }, has: (a) => !!(a && a._cs && a._cs.length), $ };
  }
  return { translate, pyToCs, javaToCs, cppToCs, lex, parseFile, parseStmts, parseExpr: (s) => parse(s, '').expr(), CSError, compile, makeRuntime, version: 1 };
}
if (typeof module !== 'undefined') module.exports = ForjaCSLib;
