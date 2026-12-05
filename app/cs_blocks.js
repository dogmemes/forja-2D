// Forja 2D — C# simple: los bloques de un script se pueden ver y escribir como C#, y volver a bloques.
// Lo que no tiene una forma bonita en C# queda como  Bloque(@"…")  para no perder nada.
const CSBlocks = (() => {
  const OPS_IN = { '×': '*', '÷': '/', '=': '==', '≠': '!=', '≥': '>=', '≤': '<=' };
  const OPS_OUT = { '*': '×', '/': '÷', '==': '=', '!=': '≠', '>=': '≥', '<=': '≤', '+': '+', '-': '-', '<': '<', '>': '>' };
  const MATH1 = { round: 'Round', floor: 'Floor', ceil: 'Ceil', abs: 'Abs', sqrt: 'Sqrt', sin: 'Sin', cos: 'Cos', tan: 'Tan', sign: 'Sign', log: 'Log10', ln: 'Log', asin: 'Asin', acos: 'Acos', atan: 'Atan' };
  const MATH2 = { min: 'Min', max: 'Max', pow: 'Pow', atan2: 'Atan2', hypot: 'Hypot' };
  const rev = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
  const MATH1R = rev(MATH1), MATH2R = rev(MATH2);
  const isId = (s) => /^[A-Za-z_À-￿][A-Za-z0-9_À-￿]*$/.test(s) && !/^(if|else|for|while|do|var|int|float|string|bool|true|false|null|new|return|break|continue|this|yield|foreach|in|class|public|private|static|void|switch|case|default|base|object|double|char|long|const|out|ref|is|as|typeof)$/.test(s);
  const q = (s) => JSON.stringify(String(s == null ? '' : s));
  const verb = (o) => '@"' + JSON.stringify(o).replace(/"/g, '""') + '"';
  const compNames = () => new Set(['GameObject', 'Var'].concat(typeof COMP_DEFS !== 'undefined' ? Object.keys(COMP_DEFS) : []));

  // ---------------- bloques → C# ----------------
  function toCs(list, header) {
    const out = []; if (header) out.push('// ' + header);
    stmts(list || [], 0, out);
    return out.join('\n') + '\n';
  }
  function stmts(list, d, out) { for (const s of list) stmt(s, d, out); }
  const ind = (d) => '    '.repeat(d);
  function body(list, d, out) { out[out.length - 1] += ' {'; stmts(list || [], d + 1, out); out.push(ind(d) + '}'); }
  function target(t) { if (!t || t.e === 'self') return 'this'; return ex(t); }
  function propRef(t, prop) {
    const [c, k] = String(prop || '').split('.');
    const base = target(t);
    if (c === 'GameObject' && isId(k)) return base + '.' + k;
    if (isId(c) && isId(k)) return base + '.' + c + '.' + k;
    return null;
  }
  function callRef(t, fn) {
    const [c, k] = String(fn || '').split('.');
    if (c === 'System' && isId(k)) return 'Sistema.' + k;
    if (c === 'GameObject' && isId(k)) return target(t) + '.' + k;
    if (isId(c) && isId(k)) return target(t) + '.' + c + '.' + k;
    return null;
  }
  function stmt(s, d, out) {
    const I = ind(d); const raw = () => out.push(I + 'Bloque(' + verb(s) + ');');
    switch (s.t) {
      case 'let': if (!isId(s.name)) return raw(); out.push(I + 'var ' + s.name + ' = ' + ex(s.expr) + ';'); return;
      case 'set': {
        const op = s.op === '+=' || s.op === '-=' ? ' ' + s.op + ' ' : ' = ';
        let lhs = null;
        if (s.target && s.target.e === 'gvar' && !s.prop) lhs = isId(s.target.name) ? 'Global.' + s.target.name : 'Global[' + q(s.target.name) + ']';
        else if (s.target && s.target.e === 'var' && !s.prop) lhs = isId(s.target.name) ? s.target.name : null;
        else lhs = propRef(s.target, s.prop);
        if (!lhs || (s.op && !['=', '+=', '-='].includes(s.op))) return raw();
        out.push(I + lhs + op + ex(s.expr) + ';'); return;
      }
      case 'call': { const r = callRef(s.target, s.fn); if (!r) return raw(); out.push(I + r + '(' + (s.args || []).map(ex).join(', ') + ');'); return; }
      case 'if': {
        const brs = s.branches || []; if (!brs.length) return raw();
        brs.forEach((b, i) => {
          if (i === 0) out.push(I + 'if (' + ex(b.cond) + ')');
          else if (b.cond === undefined) out[out.length - 1] += ' else';
          else out[out.length - 1] += ' else if (' + ex(b.cond) + ')';
          body(b.body, d, out);
        });
        return;
      }
      case 'repeat': out.push(I + 'for (int _i = 0; _i < ' + ex(s.n) + '; _i++)'); body(s.body, d, out); return;
      case 'forVar': if (!isId(s.name)) return raw(); out.push(I + 'for (var ' + s.name + ' = ' + ex(s.from) + '; ' + s.name + ' <= ' + ex(s.to) + '; ' + s.name + '++)'); body(s.body, d, out); return;
      case 'forever': out.push(I + 'while (true)'); body(s.body, d, out); return;
      case 'while': if (s.noWait) return raw(); out.push(I + 'while (' + ex(s.cond) + ')'); body(s.body, d, out); return;
      case 'until': out.push(I + 'while (!(' + ex(s.cond) + '))'); body(s.body, d, out); return;
      case 'forEach': { const n = s.name || 'objeto'; if (!isId(n)) return raw(); const f = s.filter || 'todos'; out.push(I + 'foreach (var ' + n + ' in Objetos(' + q(f) + (f !== 'todos' ? ', ' + q(s.value || '') : '') + '))'); body(s.body, d, out); return; }
      case 'forList': { const n = s.name || 'elemento'; if (!isId(n) || s.iname) return raw(); out.push(I + 'foreach (var ' + n + ' in ' + ex(s.l) + ')'); body(s.body, d, out); return; }
      case 'wait': out.push(I + 'yield return new WaitForSeconds(' + ex(s.secs) + ');'); return;
      case 'waitUntil': out.push(I + 'yield return new WaitUntil(() => ' + ex(s.cond) + ');'); return;
      case 'log': out.push(I + 'Debug.Log(' + ex(s.expr) + ');'); return;
      case 'break': out.push(I + 'break;'); return;
      case 'continue': out.push(I + 'continue;'); return;
      case 'return': out.push(I + (s.expr ? 'return ' + ex(s.expr) + ';' : 'return;')); return;
      case 'callFunc': { if (!isId(s.name)) return raw(); const args = [s.arg, s.arg2, s.arg3].filter(Boolean).map(ex); while (args.length && args[args.length - 1] === '0' && !s.arg2) args.pop(); out.push(I + (!s.target || s.target.e === 'self' ? '' : target(s.target) + '.') + s.name + '(' + args.join(', ') + ');'); return; }
      case 'lop': { if (s.op === 'add' && s.l) { out.push(I + ex(s.l) + '.Add(' + ex(s.v) + ');'); return; } if (s.op === 'remove' && s.l) { out.push(I + ex(s.l) + '.Remove(' + ex(s.v) + ');'); return; } if (s.op === 'clear' && s.l) { out.push(I + ex(s.l) + '.Clear();'); return; } return raw(); }
    }
    raw();
  }
  function atomic(s) { let d = 0, inS = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (inS) { if (c === '\\') i++; else if (c === '"') inS = false; continue; } if (c === '"') { inS = true; continue; } if (c === '(' || c === '[' || c === '{') d++; else if (c === ')' || c === ']' || c === '}') d--; else if (d === 0 && /[\s?:]/.test(c)) return false; } return true; }
  function paren(e) { const s = ex(e); return atomic(s) && !/^!/.test(s) ? s : '(' + s + ')'; }
  function ex(e) {
    if (!e) return '0';
    const raw = () => 'Valor(' + verb(e) + ')';
    switch (e.e) {
      case 'num': return String(+e.v || 0);
      case 'str': return q(e.v);
      case 'bool': return e.v ? 'true' : 'false';
      case 'color': return 'Color(' + q(e.v) + ')';
      case 'var': return isId(e.name) ? e.name : raw();
      case 'gvar': return isId(e.name) ? 'Global.' + e.name : 'Global[' + q(e.name) + ']';
      case 'self': return 'this';
      case 'param': return 'Param(' + q(e.name) + ')';
      case 'player': return 'Jugador';
      case 'obj': return 'Objeto(' + q(e.name) + ')';
      case 'none': return 'null';
      case 'prop': { const r = propRef(e.target, e.prop); return r || raw(); }
      case 'call': { const r = callRef(e.target, e.fn); return r ? r + '(' + (e.args || []).map(ex).join(', ') + ')' : raw(); }
      case 'sysprop': return isId(e.prop) ? 'Sistema.' + e.prop : raw();
      case 'arith': { const o = OPS_IN[e.op] || e.op; return paren(e.a) + ' ' + o + ' ' + paren(e.b); }
      case 'mod': return paren(e.a) + ' % ' + paren(e.b);
      case 'cmp': { const o = OPS_IN[e.op] || e.op; return paren(e.a) + ' ' + o + ' ' + paren(e.b); }
      case 'and': return paren(e.a) + ' && ' + paren(e.b);
      case 'or': return paren(e.a) + ' || ' + paren(e.b);
      case 'not': return '!' + paren(e.a);
      case 'rand': return 'Random.Range(' + ex(e.a) + ', ' + ex(e.b) + ')';
      case 'math': return MATH1[e.fn] ? 'Mathf.' + MATH1[e.fn] + '(' + ex(e.a) + ')' : raw();
      case 'math2': return MATH2[e.fn] ? 'Mathf.' + MATH2[e.fn] + '(' + ex(e.a) + ', ' + ex(e.b) + ')' : raw();
      case 'clamp': return 'Mathf.Clamp(' + ex(e.a) + ', ' + ex(e.b) + ', ' + ex(e.c) + ')';
      case 'cond': return paren(e.c) + ' ? ' + paren(e.a) + ' : ' + paren(e.b);
      case 'chance': return 'Azar(' + ex(e.a) + ')';
      case 'keyDown': return 'Input.GetKey(' + q(e.key || 'KeyX') + ')';
      case 'exists': return 'Existe(' + ex(e.a) + ')';
      case 'toStr': return paren(e.a) + '.ToString()';
      case 'toNum': return 'Numero(' + ex(e.a) + ')';
      case 'len': return 'Largo(' + ex(e.a) + ')';
      case 'list': return 'new List { ' + (e.items || []).map(ex).join(', ') + ' }';
      case 'lget': return paren(e.l) + '[' + ex(e.i) + ']';
      case 'callf': return isId(e.name) ? ((!e.target || e.target.e === 'self') ? '' : target(e.target) + '.') + e.name + '(' + (e.args || []).map(ex).join(', ') + ')' : raw();
    }
    return raw();
  }

  // ---------------- C# → bloques ----------------
  class SimpleErr extends Error { constructor(m, line) { super(m); this.line = line; } }
  function fromCs(code) {
    const L = ForjaCSLib(); let ast;
    try { ast = L.parseStmts(code, 'script'); } catch (e) { throw new SimpleErr(e.message, e.line); }
    const locals = new Set(); const comps = compNames();
    const no = (n, what) => { throw new SimpleErr('En C# simple no se puede usar ' + what + '. Para eso crea un "Script C#" (avanzado) en el objeto.', n && n.line); };
    function rawOf(n, kind) { const a = n.args && n.args[0]; if (!a || a.k !== 'str') no(n, kind + ' sin texto'); try { return JSON.parse(a.v); } catch (e) { throw new SimpleErr('El texto de ' + kind + '(…) no es válido', n.line); } }
    function stList(list) { const out = []; for (const s of list) { const r = st(s); if (Array.isArray(r)) out.push(...r); else if (r) out.push(r); } return out; }
    function blk(s) { return s.k === 'block' ? stList(s.body) : stList([s]); }
    function st(s) {
      switch (s.k) {
        case 'empty': return null;
        case 'block': return stList(s.body);
        case 'local': return s.decls.map(d => { locals.add(d.name); return { t: 'let', name: d.name, expr: d.init ? ex2(d.init) : { e: 'num', v: 0 } }; });
        case 'expr': return exprStmt(s.e);
        case 'if': { const branches = []; let cur = s; for (;;) { branches.push({ cond: ex2(cur.c), body: blk(cur.a) }); if (cur.b && cur.b.k === 'if') { cur = cur.b; continue; } if (cur.b) branches.push({ body: blk(cur.b) }); break; } return { t: 'if', branches }; }
        case 'for': {
          const init = s.init && s.init.k === 'local' && s.init.decls.length === 1 ? s.init.decls[0] : null;
          if (init && s.c && s.c.k === 'bin' && s.c.a.k === 'name' && s.c.a.name === init.name && s.upd.length === 1 && s.upd[0].a && s.upd[0].a.k === 'name' && s.upd[0].a.name === init.name && s.upd[0].op === '++') {
            if (s.c.op === '<' && init.init && init.init.k === 'num' && init.init.v === 0 && /^_/.test(init.name)) return { t: 'repeat', n: ex2(s.c.b), body: blk(s.body) };
            if (s.c.op === '<=') { locals.add(init.name); return { t: 'forVar', name: init.name, from: ex2(init.init), to: ex2(s.c.b), body: blk(s.body) }; }
            if (s.c.op === '<') { locals.add(init.name); return { t: 'forVar', name: init.name, from: ex2(init.init), to: { e: 'arith', op: '-', a: ex2(s.c.b), b: { e: 'num', v: 1 } }, body: blk(s.body) }; }
          }
          no(s, 'este tipo de for (usa  for (var i = 1; i <= 10; i++)  o  for (int _i = 0; _i < 5; _i++) )');
        }
        case 'while': { if (s.c.k === 'bool' && s.c.v) return { t: 'forever', body: blk(s.body) }; return { t: 'while', cond: ex2(s.c), body: blk(s.body) }; }
        case 'foreach': {
          const n = s.names[0]; locals.add(n);
          const e = s.e; if (e.k === 'call' && e.f.k === 'name' && e.f.name === 'Objetos') { const a = e.args.map(x => x.k === 'str' ? x.v : null); return { t: 'forEach', name: n, filter: a[0] || 'todos', value: a[1] || '', body: blk(s.body) }; }
          return { t: 'forList', name: n, l: ex2(e), body: blk(s.body) };
        }
        case 'yield': { const e = s.e; if (e.k === 'new' && e.type && e.type.name === 'WaitForSeconds') return { t: 'wait', secs: ex2(e.args[0]) }; if (e.k === 'new' && e.type && e.type.name === 'WaitUntil' && e.args[0] && e.args[0].k === 'lambda' && e.args[0].body.k !== 'block') return { t: 'waitUntil', cond: ex2(e.args[0].body) }; if (e.k === 'null') return { t: 'wait', secs: { e: 'num', v: 0 } }; no(s, 'ese yield return'); }
        case 'break': return { t: 'break' };
        case 'continue': return { t: 'continue' };
        case 'return': return s.e ? { t: 'return', expr: ex2(s.e) } : { t: 'return' };
      }
      no(s, s.k === 'switch' ? 'switch' : s.k === 'try' ? 'try / catch' : s.k === 'localFn' ? 'métodos propios' : s.k === 'do' ? 'do … while' : 'eso');
    }
    function lhsOf(e) {
      if (e.k === 'name') { return { target: { e: 'var', name: e.name } }; }
      if (e.k === 'member' && e.o.k === 'name' && e.o.name === 'Global') return { target: { e: 'gvar', name: e.name } };
      if (e.k === 'index' && e.o.k === 'name' && e.o.name === 'Global' && e.idx[0].k === 'str') return { target: { e: 'gvar', name: e.idx[0].v } };
      if (e.k === 'member') { if (e.o.k === 'member' && comps.has(e.o.name)) return { target: ex2(e.o.o), prop: e.o.name + '.' + e.name }; return { target: ex2(e.o), prop: 'GameObject.' + e.name }; }
      no(e, 'esa asignación');
    }
    function exprStmt(e) {
      if (e.k === 'assign') { const L2 = lhsOf(e.a); if (!['=', '+=', '-='].includes(e.op)) no(e, 'el operador ' + e.op + ' (usa =, += o -=)'); return Object.assign({ t: 'set', op: e.op, expr: ex2(e.b) }, L2); }
      if (e.k === 'postinc' || e.k === 'preinc') { const L2 = lhsOf(e.a); return Object.assign({ t: 'set', op: e.op === '++' ? '+=' : '-=', expr: { e: 'num', v: 1 } }, L2); }
      if (e.k === 'call') {
        const f = e.f;
        if (f.k === 'name' && f.name === 'Bloque') return rawOf(e, 'Bloque');
        if (f.k === 'member' && f.o.k === 'name' && f.o.name === 'Debug' && /^Log/.test(f.name)) return { t: 'log', expr: ex2(e.args[0]) };
        if (f.k === 'member' && /^(Add|Remove|Clear)$/.test(f.name) && !(f.o.k === 'this' || (f.o.k === 'member' && comps.has(f.o.name)))) { const ob = f.o; if (ob.k === 'name' && !locals.has(ob.name) && ob.name !== 'Jugador') { /* puede ser lista local de antes */ }
          if (f.name === 'Add') return { t: 'lop', op: 'add', l: ex2(ob), v: ex2(e.args[0]) }; if (f.name === 'Remove') return { t: 'lop', op: 'remove', l: ex2(ob), v: ex2(e.args[0]) }; return { t: 'lop', op: 'clear', l: ex2(ob) }; }
        const c = callOf(e); if (c.kind === 'fn') return { t: 'call', target: c.target, fn: c.fn, args: e.args.map(ex2) };
        const a = e.args.map(ex2); return { t: 'callFunc', target: c.target, name: c.name, arg: a[0] || { e: 'num', v: 0 }, arg2: a[1], arg3: a[2] };
      }
      no(e, 'esa instrucción');
    }
    function callOf(e) {
      const f = e.f;
      if (f.k === 'name') return { kind: 'func', target: { e: 'self' }, name: f.name };
      if (f.k === 'member') {
        if (f.o.k === 'name' && f.o.name === 'Sistema') return { kind: 'fn', target: { e: 'sys' }, fn: 'System.' + f.name };
        if (f.o.k === 'member' && comps.has(f.o.name)) return { kind: 'fn', target: ex2(f.o.o), fn: f.o.name + '.' + f.name };
        const t = ex2(f.o);
        if (!GO_FN.has(f.name)) return { kind: 'func', target: t, name: f.name };
        return { kind: 'fn', target: t, fn: 'GameObject.' + f.name };
      }
      no(e, 'esa llamada');
    }
    const GO_FN = new Set(['destroy', 'say', 'flip', 'spawn', 'moveTo', 'slideTo', 'fadeTo', 'scaleTo', 'rotateTo', 'colorTo', 'faceTo', 'fx', 'stopFx', 'playAnim', 'stopAnim', 'setActive', 'setCollide', 'broadcast', 'particles', 'moveByAngle', 'playSoundHere']);
    function ex2(e) {
      switch (e.k) {
        case 'num': return { e: 'num', v: e.v };
        case 'str': case 'char': return { e: 'str', v: e.v };
        case 'interp': { let r = null; for (const p of e.parts) { const x = typeof p === 'string' ? (p === '' ? null : { e: 'str', v: p }) : ex2(p.e); if (!x) continue; r = r ? { e: 'arith', op: '+', a: r, b: x } : x; } return r || { e: 'str', v: '' }; }
        case 'bool': return { e: 'bool', v: e.v };
        case 'null': return { e: 'none' };
        case 'this': return { e: 'self' };
        case 'paren': return ex2(e.e);
        case 'name': if (e.name === 'Jugador') return { e: 'player' }; return { e: 'var', name: e.name };
        case 'member':
          if (e.o.k === 'name' && e.o.name === 'Global') return { e: 'gvar', name: e.name };
          if (e.o.k === 'name' && e.o.name === 'Sistema') return { e: 'sysprop', prop: e.name };
          if (e.o.k === 'member' && comps.has(e.o.name)) return { e: 'prop', target: ex2(e.o.o), prop: e.o.name + '.' + e.name };
          return { e: 'prop', target: ex2(e.o), prop: 'GameObject.' + e.name };
        case 'index': if (e.o.k === 'name' && e.o.name === 'Global' && e.idx[0].k === 'str') return { e: 'gvar', name: e.idx[0].v }; return { e: 'lget', l: ex2(e.o), i: ex2(e.idx[0]) };
        case 'bin': {
          if (e.op === '&&') return { e: 'and', a: ex2(e.a), b: ex2(e.b) };
          if (e.op === '||') return { e: 'or', a: ex2(e.a), b: ex2(e.b) };
          if (e.op === '%') return { e: 'mod', a: ex2(e.a), b: ex2(e.b) };
          if (['+', '-', '*', '/'].includes(e.op)) return { e: 'arith', op: OPS_OUT[e.op], a: ex2(e.a), b: ex2(e.b) };
          if (['==', '!=', '<', '>', '<=', '>='].includes(e.op)) return { e: 'cmp', op: OPS_OUT[e.op], a: ex2(e.a), b: ex2(e.b) };
          no(e, 'el operador ' + e.op);
        }
        case 'un': if (e.op === '!') return { e: 'not', a: ex2(e.a) }; if (e.op === '-') { if (e.a.k === 'num') return { e: 'num', v: -e.a.v }; return { e: 'arith', op: '-', a: { e: 'num', v: 0 }, b: ex2(e.a) }; } return ex2(e.a);
        case 'cond': return { e: 'cond', c: ex2(e.c), a: ex2(e.a), b: ex2(e.b) };
        case 'new': if (e.type && e.type.name === 'List') return { e: 'list', items: (e.init ? e.init.items : []).map(it => ex2(it.v)) }; no(e, 'new ' + (e.type ? e.type.name : ''));
        case 'call': {
          const f = e.f, A = e.args;
          if (f.k === 'name') {
            switch (f.name) {
              case 'Valor': return rawOf(e, 'Valor');
              case 'Param': return { e: 'param', name: A[0] && A[0].k === 'str' ? A[0].v : 'Valor' };
              case 'Objeto': return { e: 'obj', name: A[0] && A[0].k === 'str' ? A[0].v : '' };
              case 'Color': return { e: 'color', v: A[0] && A[0].k === 'str' ? A[0].v : '#ffffff' };
              case 'Azar': return { e: 'chance', a: ex2(A[0]) };
              case 'Existe': return { e: 'exists', a: ex2(A[0]) };
              case 'Numero': return { e: 'toNum', a: ex2(A[0]) };
              case 'Largo': return { e: 'len', a: ex2(A[0]) };
            }
            return { e: 'callf', target: { e: 'self' }, name: f.name, args: A.map(ex2) };
          }
          if (f.k === 'member' && f.o.k === 'name') {
            const o = f.o.name;
            if (o === 'Random' && f.name === 'Range') return { e: 'rand', a: ex2(A[0]), b: ex2(A[1]) };
            if (o === 'Mathf' || o === 'Math') { if (MATH1R[f.name]) return { e: 'math', fn: MATH1R[f.name], a: ex2(A[0]) }; if (MATH2R[f.name]) return { e: 'math2', fn: MATH2R[f.name], a: ex2(A[0]), b: ex2(A[1]) }; if (f.name === 'Clamp') return { e: 'clamp', a: ex2(A[0]), b: ex2(A[1]), c: ex2(A[2]) }; if (f.name === 'RoundToInt') return { e: 'math', fn: 'round', a: ex2(A[0]) }; if (f.name === 'FloorToInt') return { e: 'math', fn: 'floor', a: ex2(A[0]) }; }
            if (o === 'Input' && f.name === 'GetKey' && A[0] && A[0].k === 'str') return { e: 'keyDown', key: A[0].v };
          }
          if (f.k === 'member' && f.name === 'ToString' && !A.length) return { e: 'toStr', a: ex2(f.o) };
          const c = callOf(e); if (c.kind === 'fn') return { e: 'call', target: c.target, fn: c.fn, args: A.map(ex2) };
          return { e: 'callf', target: c.target, name: c.name, args: A.map(ex2) };
        }
      }
      no(e, e.k === 'lambda' ? 'funciones flecha (=>) fuera de WaitUntil' : 'eso');
    }
    return stList(ast);
  }
  return { toCs, fromCs, SimpleErr };
})();
