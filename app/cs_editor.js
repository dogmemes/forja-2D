// Forja 2D — editor de código C#: colores, números de línea, errores con su línea, autocompletado,
// barra de símbolos para el celular y una ayuda con tres niveles (Simple, Avanzado y Complejo).
const CSE_KW = new Set('abstract as base bool break byte case catch char class const continue decimal default delegate do double else enum event false finally float for foreach if in int interface internal is long namespace new null object out override params private protected public readonly ref return sealed short static string struct switch this throw true try typeof uint ulong using var virtual void while yield get set when nameof async await record'.split(' '));
const CSE_TYPES = new Set('MonoBehaviour GameObject Transform Vector2 Vector3 Vector2Int Quaternion Color Mathf Math Random Time Input KeyCode Debug Rigidbody2D Collider2D Collision2D SpriteRenderer Animator AudioSource Text IEnumerator IEnumerable WaitForSeconds WaitUntil WaitWhile List Dictionary HashSet Queue Stack Action Func PlayerPrefs SceneManager Camera Screen Physics2D RaycastHit2D Application Global Sistema Jugador Objetos Objeto Param Forja Sonido Bloques Exception StringBuilder Convert Enum ForceMode2D Resources Hper Mover Gun'.split(' '));
const CSE_MEMBERS = {
  Input: ['GetKey(KeyCode.Space)', 'GetKeyDown(KeyCode.Space)', 'GetKeyUp(KeyCode.Space)', 'GetAxis("Horizontal")', 'GetAxisRaw("Horizontal")', 'GetButton("Jump")', 'GetButtonDown("Jump")', 'GetMouseButton(0)', 'GetMouseButtonDown(0)', 'mousePosition', 'anyKey', 'anyKeyDown', 'touchCount'],
  Mathf: ['Abs()', 'Clamp(v, min, max)', 'Clamp01()', 'Lerp(a, b, t)', 'MoveTowards(a, b, d)', 'Sin()', 'Cos()', 'Sqrt()', 'Pow(a, b)', 'Min(a, b)', 'Max(a, b)', 'Round()', 'RoundToInt()', 'FloorToInt()', 'CeilToInt()', 'Sign()', 'Atan2(y, x)', 'PI', 'Deg2Rad', 'Rad2Deg', 'PingPong(t, l)', 'Repeat(t, l)', 'SmoothDamp()', 'PerlinNoise(x, y)', 'Approximately(a, b)'],
  Vector2: ['zero', 'one', 'up', 'down', 'left', 'right', 'Distance(a, b)', 'Lerp(a, b, t)', 'MoveTowards(a, b, d)', 'Dot(a, b)', 'Angle(a, b)', 'ClampMagnitude(v, m)'],
  Vector3: ['zero', 'one', 'up', 'down', 'left', 'right', 'forward', 'Distance(a, b)', 'Lerp(a, b, t)', 'MoveTowards(a, b, d)', 'Dot(a, b)', 'Cross(a, b)'],
  Debug: ['Log()', 'LogWarning()', 'LogError()'],
  Time: ['deltaTime', 'time', 'timeScale', 'frameCount', 'unscaledDeltaTime'],
  transform: ['position', 'eulerAngles', 'rotation', 'localScale', 'right', 'up', 'Translate(x, y, 0)', 'Rotate(0, 0, grados)', 'LookAt(objetivo)'],
  gameObject: ['name', 'tag', 'activeSelf', 'SetActive(false)', 'CompareTag("enemigo")', 'GetComponent<Rigidbody2D>()', 'transform'],
  Random: ['Range(min, max)', 'value', 'insideUnitCircle'],
  KeyCode: ['Space', 'Return', 'Escape', 'LeftArrow', 'RightArrow', 'UpArrow', 'DownArrow', 'A', 'D', 'W', 'S', 'E', 'LeftShift', 'Mouse0', 'Alpha1'],
  GameObject: ['Find("Nombre")', 'FindWithTag("jugador")', 'FindGameObjectsWithTag("enemigo")'],
  PlayerPrefs: ['SetInt("clave", 1)', 'GetInt("clave")', 'SetFloat()', 'GetFloat()', 'SetString()', 'GetString()', 'HasKey()', 'DeleteKey()'],
  SceneManager: ['LoadScene("Escena 2")', 'GetActiveScene().name'],
  Physics2D: ['Raycast(origen, direccion, distancia)', 'OverlapCircle(punto, radio)', 'OverlapCircleAll(punto, radio)'],
  Rigidbody2D: ['velocity', 'AddForce(Vector2.up * 5, ForceMode2D.Impulse)', 'gravityScale', 'MovePosition()', 'angularVelocity', 'isKinematic'],
  SpriteRenderer: ['color', 'flipX', 'enabled'],
  Animator: ['Play("correr")', 'SetTrigger("saltar")', 'SetBool("corriendo", true)', 'SetFloat("velocidad", 1)'],
  Sistema: ['win("¡Ganaste!")', 'lose("Perdiste")', 'restart()', 'sound("moneda")', 'toast("Hola")', 'shake(5, 0.3)', 'zoom(2)', 'time', 'scene', 'mouseX', 'mouseY'],
  Forja: ['Ganar("¡Ganaste!")', 'Perder("Perdiste")', 'Reiniciar()', 'Sonido("moneda")', 'Musica("tema")', 'Aviso("texto")', 'Broadcast("mensaje")', 'Temblor(5, 0.3)', 'Zoom(2)', 'Jugador'],
  this: ['x', 'y', 'angle', 'opacity', 'vx', 'vy', 'width', 'height', 'scale', 'say("Hola", 2)', 'destroy()', 'flip()', 'Mover.jump(300)', 'Hper.hp'],
  Sonido: ['Play("moneda")'],
  string: ['IsNullOrEmpty()', 'Join(", ", lista)', 'Format("{0}", x)'],
  list: ['Add()', 'Remove()', 'RemoveAt()', 'Contains()', 'Count', 'Clear()', 'IndexOf()', 'Insert(i, x)', 'Sort()', 'Where(x => )', 'Select(x => )', 'OrderBy(x => )', 'First()', 'Any()', 'ToList()'],
  dict: ['Add(k, v)', 'ContainsKey()', 'TryGetValue(k, out var v)', 'Remove()', 'Keys', 'Values', 'Count'],
  str: ['Length', 'ToUpper()', 'ToLower()', 'Contains()', 'Substring(i, n)', 'Replace(a, b)', 'Split(\',\')', 'Trim()', 'StartsWith()', 'IndexOf()']
};
// ayuda en tres niveles: { titulo, código para insertar }
const CSE_HELP = {
  simple: { t: 'Simple', d: 'Lo mismo que los bloques, escrito en C#. Se puede pasar de bloques a código y de código a bloques.', items: [
    ['Variable', 'var vida = 3;'], ['Variable global', 'Global.puntos += 1;'], ['Si…', 'if (Global.puntos >= 10) {\n    Sistema.win("¡Ganaste!");\n}'], ['Si… si no…', 'if (this.x > 5) {\n    this.say("lejos", 2);\n} else {\n    this.say("cerca", 2);\n}'],
    ['Repetir 5 veces', 'for (int _i = 0; _i < 5; _i++) {\n    \n}'], ['Contar de 1 a 10', 'for (var i = 1; i <= 10; i++) {\n    Debug.Log(i);\n}'], ['Para siempre', 'while (true) {\n    yield return new WaitForSeconds(1);\n}'], ['Mientras…', 'while (this.y < 10) {\n    this.y += 0.1;\n}'],
    ['Esperar', 'yield return new WaitForSeconds(0.5);'], ['Esperar hasta', 'yield return new WaitUntil(() => Global.puntos > 5);'], ['Mostrar en consola', 'Debug.Log("Hola");'], ['Mover el objeto', 'this.x += 1;'], ['Decir', 'this.say("¡Hola!", 2);'],
    ['Saltar (Movimiento)', 'this.Mover.jump(300);'], ['Quitar vida', 'Param("Colisionador").Hper.hp -= 1;'], ['Cada enemigo', 'foreach (var e in Objetos("equipo", "enemigo")) {\n    e.destroy();\n}'], ['Número al azar', 'var n = Random.Range(1, 6);'], ['Tecla apretada', 'if (Input.GetKey("Space")) {\n    \n}'], ['Ganar', 'Sistema.win("¡Ganaste!");'], ['Sonido', 'Sistema.sound("moneda");']] },
  avanzado: { t: 'Avanzado', d: 'Scripts como en Unity: una clase MonoBehaviour con Start, Update, colisiones, física, corrutinas…', items: [
    ['Script nuevo', 'using UnityEngine;\n\npublic class MiScript : MonoBehaviour\n{\n    void Start()\n    {\n        \n    }\n\n    void Update()\n    {\n        \n    }\n}'],
    ['Mover con flechas', 'float h = Input.GetAxis("Horizontal");\ntransform.Translate(h * 5 * Time.deltaTime, 0, 0);'], ['Física (Rigidbody2D)', 'Rigidbody2D rb;\n\nvoid Start() { rb = GetComponent<Rigidbody2D>(); }\n\nvoid Update()\n{\n    rb.velocity = new Vector2(Input.GetAxis("Horizontal") * 6, rb.velocity.y);\n    if (Input.GetKeyDown(KeyCode.Space)) rb.AddForce(Vector2.up * 8, ForceMode2D.Impulse);\n}'],
    ['Al chocar', 'void OnCollisionEnter2D(Collision2D col)\n{\n    if (col.gameObject.CompareTag("enemigo")) Debug.Log("¡Auch!");\n}'], ['Al tocar (trigger)', 'void OnTriggerEnter2D(Collider2D otro)\n{\n    if (otro.CompareTag("jugador")) Destroy(gameObject);\n}'],
    ['Crear un objeto', 'Instantiate("Bala", transform.position, Quaternion.identity);'], ['Destruir', 'Destroy(gameObject, 2f);'], ['Buscar objeto', 'GameObject jugador = GameObject.FindWithTag("jugador");'], ['Corrutina', 'IEnumerator Parpadear()\n{\n    for (int i = 0; i < 5; i++)\n    {\n        GetComponent<SpriteRenderer>().enabled = false;\n        yield return new WaitForSeconds(0.1f);\n        GetComponent<SpriteRenderer>().enabled = true;\n        yield return new WaitForSeconds(0.1f);\n    }\n}\n// StartCoroutine(Parpadear());'],
    ['Seguir al jugador', 'Transform objetivo;\n\nvoid Start() { objetivo = GameObject.FindWithTag("jugador").transform; }\n\nvoid Update()\n{\n    transform.position = Vector2.MoveTowards(transform.position, objetivo.position, 3 * Time.deltaTime);\n}'], ['Invocar más tarde', 'Invoke("Explotar", 2f);'], ['Guardar récord', 'PlayerPrefs.SetInt("record", 100);\nint r = PlayerPrefs.GetInt("record", 0);'], ['Cambiar de escena', 'SceneManager.LoadScene("Escena 2");'],
    ['Mirar al ratón', 'Vector3 m = Camera.main.ScreenToWorldPoint(Input.mousePosition);\nVector2 dir = m - transform.position;\ntransform.eulerAngles = new Vector3(0, 0, Mathf.Atan2(dir.y, dir.x) * Mathf.Rad2Deg);'], ['Rayo (Raycast)', 'RaycastHit2D hit = Physics2D.Raycast(transform.position, Vector2.down, 1.5f);\nif (hit) Debug.Log("Toco: " + hit.collider.name);'], ['Variables de Forja', 'Global.puntos += 1;\nDebug.Log(Global.puntos);'], ['Componentes de Forja', 'GetComponent<Hper>().hp -= 1;\nGetComponent<Mover>().jump(300);'], ['Singleton', 'public static GameManager Instancia;\n\nvoid Awake() { Instancia = this; }']] },
  complejo: { t: 'Complejo', d: 'El resto de C#: colecciones, LINQ, clases propias, herencia, interfaces, enums, structs, excepciones, lambdas y eventos.', items: [
    ['Lista', 'List<int> numeros = new List<int> { 3, 1, 2 };\nnumeros.Add(5);\nnumeros.Sort();\nforeach (int n in numeros) Debug.Log(n);'], ['Diccionario', 'var inventario = new Dictionary<string, int>();\ninventario["poción"] = 3;\nif (inventario.TryGetValue("poción", out int cant)) Debug.Log(cant);\nforeach (var (k, v) in inventario) Debug.Log($"{k}: {v}");'],
    ['LINQ', 'var fuertes = enemigos.Where(e => e.vida > 10).OrderBy(e => e.vida).Select(e => e.nombre).ToList();'], ['Clase propia', 'public class Arma\n{\n    public string Nombre { get; set; }\n    public int Daño { get; private set; }\n    public Arma(string nombre, int daño) { Nombre = nombre; Daño = daño; }\n    public override string ToString() => $"{Nombre} ({Daño})";\n}'],
    ['Herencia', 'public abstract class Enemigo\n{\n    public int vida = 10;\n    public abstract void Atacar();\n    public virtual void Morir() { Debug.Log("muere"); }\n}\npublic class Orco : Enemigo\n{\n    public override void Atacar() { Debug.Log("¡Garrotazo!"); }\n}'], ['Interfaz', 'public interface IDañable\n{\n    void RecibirDaño(int n);\n}'],
    ['Enum', 'enum Estado { Quieto, Corriendo, Saltando }\nEstado estado = Estado.Quieto;'], ['switch', 'switch (estado)\n{\n    case Estado.Quieto: break;\n    case Estado.Corriendo when velocidad > 5: Debug.Log("rápido"); break;\n    default: break;\n}'], ['switch con =>', 'string texto = vida switch\n{\n    0 => "muerto",\n    < 3 => "herido",\n    _ => "bien"\n};'],
    ['Struct', 'public struct Punto\n{\n    public int X, Y;\n    public Punto(int x, int y) { X = x; Y = y; }\n}'], ['try / catch', 'try\n{\n    int n = int.Parse(texto);\n}\ncatch (FormatException e)\n{\n    Debug.LogError(e.Message);\n}\nfinally\n{\n    Debug.Log("listo");\n}'],
    ['Lambda y Func', 'Func<int, int, int> sumar = (a, b) => a + b;\nAction<string> decir = s => Debug.Log(s);\ndecir("Total: " + sumar(2, 3));'], ['Evento', 'public event Action<int> AlCambiarVida;\n// AlCambiarVida += v => Debug.Log(v);\n// AlCambiarVida?.Invoke(vida);'], ['out y ref', 'bool Dividir(int a, int b, out int r)\n{\n    if (b == 0) { r = 0; return false; }\n    r = a / b; return true;\n}'],
    ['Tuplas', '(int min, int max) Rango(int[] xs) => (xs.Min(), xs.Max());\nvar (a, b) = Rango(new[] { 4, 1, 9 });'], ['Texto con formato', 'Debug.Log($"Vida: {vida} - Tiempo: {Time.time:F1}s");'], ['StringBuilder', 'var sb = new System.Text.StringBuilder();\nfor (int i = 0; i < 5; i++) sb.Append(i).Append(\',\');\nDebug.Log(sb.ToString());'], ['Matriz 2D', 'int[,] mapa = new int[10, 10];\nmapa[2, 3] = 1;']] }
};

// lenguajes: extensión, nombre, color, palabras clave, plantilla y cómo se reconoce la clase
const CS_LANGS = {
  cs: { ext: 'cs', name: 'C#', badge: 'C#', color: '#7b3fe4', classRe: /class\s+([A-Za-z_]\w*)\s*:\s*MonoBehaviour/ },
  py: { ext: 'py', name: 'Python', badge: 'PY', color: '#3776ab', classRe: /class\s+([A-Za-z_]\w*)\s*\(\s*MonoBehaviour\s*\)/,
    kw: 'def class if elif else for while in not and or is None True False return yield import from as try except finally raise pass break continue lambda with global self print len range str int float list dict set' },
  java: { ext: 'java', name: 'Java', badge: 'JV', color: '#e76f00', classRe: /class\s+([A-Za-z_]\w*)\s+extends\s+MonoBehaviour/,
    kw: 'public private protected class extends implements static final void int float double boolean char long String new return if else for while do switch case default break continue try catch finally throw this super null true false import package instanceof var' },
  cpp: { ext: 'cpp', name: 'C++', badge: 'C++', color: '#00599c', classRe: /class\s+([A-Za-z_]\w*)\s*:\s*public\s+MonoBehaviour/,
    kw: 'class struct public private protected virtual override const static void int float double bool char long auto new delete return if else for while do switch case default break continue try catch throw this nullptr true false include using namespace std vector map string cout endl' }
};
const csLang = (sc) => CS_LANGS[sc && sc.lang] || CS_LANGS.cs;
const csFile = (sc) => (sc.name || 'Script') + '.' + csLang(sc).ext;
let CSE = null;
function cseHighlight(code, lang) {
  const L = CS_LANGS[lang] || CS_LANGS.cs; const KW = L.kw ? (L.$kw || (L.$kw = new Set(L.kw.split(' ')))) : CSE_KW;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const re = lang === 'py' ? /(#[^\n]*)|((?:[fFrRbB]{0,2})(?:'''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$)|'(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?))|(\b\d+(?:\.\d+)?\b)|([A-Za-z_\u00C0-\uFFFF][\w\u00C0-\uFFFF]*)(\s*\()?|(\s+|[^\w\s"'#]+)/g : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|^\s*#[^\n]*)|(\$?@?"(?:[^"\\\n]|\\.|"")*"?|'(?:[^'\\\n]|\\.)*'?)|(\b\d+(?:\.\d+)?[fFdDmM]?\b)|([A-Za-z_À-￿][\wÀ-￿]*)(\s*\()?|(\s+|[^\w\s"'/]+|\/)/g;
  let out = '', m;
  while ((m = re.exec(code))) {
    if (m[1]) out += '<i class="c">' + esc(m[1]) + '</i>';
    else if (m[2]) out += '<i class="s">' + esc(m[2]) + '</i>';
    else if (m[3]) out += '<i class="n">' + esc(m[3]) + '</i>';
    else if (m[4]) { const w = m[4]; const cls = KW.has(w) ? 'k' : (CSE_TYPES.has(w) || /^[A-Z]/.test(w) && !m[5] ? 't' : (m[5] ? 'f' : '')); out += (cls ? '<i class="' + cls + '">' + esc(w) + '</i>' : esc(w)) + (m[5] ? esc(m[5]) : ''); }
    else out += esc(m[0]);
  }
  return out + '\n';
}
// opts: { title, code, mode: 'simple' | 'avanzado', onSave(code) → errores o null, check(code) → [{line,msg}], onPlay, onClose }
function openCodeEditor(opts) {
  closeCodeEditor(true);
  const root = el('div', { class: 'cse' + (innerWidth < 700 ? ' narrow' : '') });
  const ta = el('textarea', { class: 'cseta', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', wrap: 'off' });
  const hl = el('pre', { class: 'csehl' }); const gut = el('div', { class: 'csegut' });
  const errs = el('div', { class: 'cseerr' }); const ac = el('div', { class: 'cseac', hidden: true });
  const status = el('span', { class: 'csestat' }, '');
  ta.value = opts.code || '';
  let dirty = false, errLines = new Set(), checkT = 0;
  const save = (quiet) => { const r = opts.onSave(ta.value); if (r && r.length) { showErrs(r); if (!quiet) toast('Hay errores: revisa la lista de abajo'); return false; } dirty = false; status.textContent = '✓ Guardado'; if (!quiet) toast('✓ Guardado'); return true; };
  const top = el('div', { class: 'csetop' },
    jback(() => { if (opts.mode === 'simple') { if (!dirty || save(true)) closeCodeEditor(); } else { if (dirty) save(true); closeCodeEditor(); } }, 'Volver'),
    el('div', { class: 'csettl' }, el('b', {}, opts.title || 'C#'), el('span', { class: 'csemode ' + (opts.mode || '') }, opts.mode === 'simple' ? 'C# simple ⇄ bloques' : (CS_LANGS[opts.lang] || CS_LANGS.cs).name + ' (estilo Unity)'), status),
    el('div', { class: 'csebtns' },
      el('button', { class: 'csebtn', title: 'Deshacer', onclick: () => { ta.focus(); document.execCommand('undo'); } }, '↶'),
      el('button', { class: 'csebtn', title: 'Ayuda y ejemplos', onclick: () => cseHelp(opts.mode, insert, opts.lang) }, '📖 Ayuda'),
      el('button', { class: 'csebtn', title: 'Buscar errores', onclick: () => { const r = opts.check ? opts.check(ta.value) : []; showErrs(r); if (!r.length) toast('✓ Sin errores'); } }, '✔ Revisar'),
      el('button', { class: 'csebtn green', onclick: () => save() }, opts.mode === 'simple' ? '⇄ Pasar a bloques' : '💾 Guardar'),
      opts.onPlay ? el('button', { class: 'csebtn blue', onclick: () => { if (save(true)) opts.onPlay(); } }, '▶ Probar') : null));
  const wrap = el('div', { class: 'csewrap' }, gut, el('div', { class: 'csescroll' }, hl, ta), ac);
  const keys = el('div', { class: 'csekeys' }, ...['⇥', '{', '}', '(', ')', ';', '=', '.', '"', '<', '>', '[', ']', '+', '-', '*', '/', '!', '&', '|', ',', ':', '?', '_', '←', '→'].map(k => el('button', { onpointerdown: (e) => { e.preventDefault(); if (k === '⇥') insert('    '); else if (k === '←') moveCaret(-1); else if (k === '→') moveCaret(1); else if (k === '{') insert('{', '}'); else if (k === '(') insert('(', ')'); else if (k === '"') insert('"', '"'); else if (k === '[') insert('[', ']'); else insert(k); } }, k)));
  root.append(top, wrap, errs, keys);
  document.body.append(root);
  CSE = { root, ta, opts };
  function moveCaret(d) { const p = Math.max(0, Math.min(ta.value.length, ta.selectionStart + d)); ta.setSelectionRange(p, p); ta.focus(); }
  function insert(t, after) { ta.focus(); const a = ta.selectionStart, b = ta.selectionEnd; const sel = ta.value.slice(a, b); ta.setRangeText(t + (after ? sel + after : ''), a, b, 'end'); if (after) { const p = a + t.length + sel.length; ta.setSelectionRange(p, p); } changed(); }
  function render() {
    hl.innerHTML = cseHighlight(ta.value, opts.lang);
    const n = ta.value.split('\n').length; let g = ''; for (let i = 1; i <= n; i++) g += '<div' + (errLines.has(i) ? ' class="bad"' : '') + '>' + i + '</div>'; gut.innerHTML = g;
    syncScroll();
  }
  function syncScroll() { hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`; gut.style.transform = `translateY(${-ta.scrollTop}px)`; }
  function showErrs(list) {
    errLines = new Set(list.map(e => e.line).filter(Boolean)); errs.innerHTML = '';
    if (list.length) errs.append(...list.slice(0, 8).map(e => el('div', { class: 'cseeline', onclick: () => gotoLine(e.line) }, el('b', {}, e.line ? 'Línea ' + e.line : 'Error'), ' ' + (e.file && e.file !== opts.file ? '(' + e.file + ') ' : '') + e.msg)));
    errs.classList.toggle('on', list.length > 0); status.textContent = list.length ? '✗ ' + list.length + ' error(es)' : (dirty ? '' : status.textContent); render();
  }
  function gotoLine(l) { if (!l) return; const lines = ta.value.split('\n'); let p = 0; for (let i = 0; i < l - 1 && i < lines.length; i++) p += lines[i].length + 1; ta.focus(); ta.setSelectionRange(p, p + (lines[l - 1] || '').length); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20; ta.scrollTop = Math.max(0, (l - 4) * lh); syncScroll(); }
  function changed() { dirty = true; status.textContent = '● sin guardar'; render(); clearTimeout(checkT); checkT = setTimeout(() => { if (opts.check && CSE && CSE.ta === ta) showErrs(opts.check(ta.value)); }, 900); autocomplete(); }
  // ---- autocompletado ----
  let acList = [], acIdx = 0, acStart = 0;
  function wordsOfDoc() { const s = new Set(); (ta.value.match(/[A-Za-z_À-￿][\wÀ-￿]{2,}/g) || []).forEach(w => s.add(w)); return s; }
  function typeOfVar(name) { const m = new RegExp('\\b([A-Z]\\w*)(?:<[^>]*>)?\\s+' + name + '\\b').exec(ta.value); return m ? m[1] : null; }
  function autocomplete() {
    const p = ta.selectionStart, before = ta.value.slice(0, p);
    const m = /([A-Za-z_À-￿][\wÀ-￿]*)?\.([\wÀ-￿]*)$/.exec(before) || /(^|[^\w.])([A-Za-z_À-￿][\wÀ-￿]*)$/.exec(before);
    if (!m) { hideAc(); return; }
    let items = [], word;
    if (before.endsWith('.' + (m[2] || '')) && m[0].includes('.')) {
      const obj = m[1] || ''; word = m[2] || ''; let key = obj;
      if (!CSE_MEMBERS[key]) { const t = typeOfVar(obj); if (t && CSE_MEMBERS[t]) key = t; else if (/^List$|^HashSet$/.test(t || '')) key = 'list'; else if (t === 'Dictionary') key = 'dict'; else if (t === 'string') key = 'str'; else if (obj === 'Global' && typeof P !== 'undefined' && P) items = (P.vars || []).map(v => v.name); else if (/^(rb|cuerpo|body)$/i.test(obj)) key = 'Rigidbody2D'; else if (/^(sr|sprite)$/i.test(obj)) key = 'SpriteRenderer'; else if (/^(anim|animator)$/i.test(obj)) key = 'Animator'; else if (obj === 'this' && opts.mode !== 'simple') key = 'gameObject'; }
      if (!items.length) items = CSE_MEMBERS[key] || [];
    } else { word = m[2]; if (!word || word.length < 2) { hideAc(); return; } items = [...new Set([...CSE_TYPES, ...CSE_KW, ...wordsOfDoc(), 'Start', 'Update', 'OnCollisionEnter2D', 'OnTriggerEnter2D', 'StartCoroutine', 'GetComponent', 'Instantiate', 'Destroy', 'transform', 'gameObject'])]; }
    const lw = word.toLowerCase();
    acList = items.filter(x => x.toLowerCase().startsWith(lw) && x !== word).slice(0, 8);
    if (!acList.length) { hideAc(); return; }
    acStart = p - word.length; acIdx = 0; drawAc();
  }
  function drawAc() {
    ac.innerHTML = ''; ac.hidden = false;
    acList.forEach((x, i) => ac.append(el('div', { class: 'cseacit' + (i === acIdx ? ' on' : ''), onpointerdown: (e) => { e.preventDefault(); pickAc(i); } }, x)));
    // junto al cursor
    const lines = ta.value.slice(0, ta.selectionStart).split('\n'); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20, cw = 8.4;
    const top = (lines.length) * lh - ta.scrollTop + 8, left = Math.min(wrap.clientWidth - 240, 48 + lines[lines.length - 1].length * cw - ta.scrollLeft);
    ac.style.top = Math.min(top, wrap.clientHeight - 30) + 'px'; ac.style.left = Math.max(40, left) + 'px';
  }
  function hideAc() { ac.hidden = true; acList = []; }
  function pickAc(i) { const x = acList[i]; if (!x) return; const p = ta.selectionStart; let ins = x; let sel = null; const mm = /\(([^)]+)\)$/.exec(x); if (mm && !/^"|\d/.test(mm[1]) && !/^Key/.test(mm[1])) { ins = x.replace(/\(([^)]*)\)$/, '('); sel = ins.length; ins += ')'; } ta.setRangeText(ins, acStart, p, 'end'); if (sel != null) { ta.setSelectionRange(acStart + sel, acStart + sel); } hideAc(); changed(); hideAc(); ta.focus(); }
  ta.addEventListener('input', changed);
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('click', hideAc);
  ta.addEventListener('keydown', (e) => {
    if (!ac.hidden && acList.length) {
      if (e.key === 'ArrowDown') { acIdx = (acIdx + 1) % acList.length; drawAc(); e.preventDefault(); return; }
      if (e.key === 'ArrowUp') { acIdx = (acIdx - 1 + acList.length) % acList.length; drawAc(); e.preventDefault(); return; }
      if (e.key === 'Tab' || e.key === 'Enter') { pickAc(acIdx); e.preventDefault(); return; }
      if (e.key === 'Escape') { hideAc(); e.preventDefault(); return; }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
    if (e.key === 'Tab') { e.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd; if (a !== b && ta.value.slice(a, b).includes('\n')) { const s0 = ta.value.lastIndexOf('\n', a - 1) + 1; const blk = ta.value.slice(s0, b); const nb = e.shiftKey ? blk.replace(/^ {1,4}/gm, '') : blk.replace(/^/gm, '    '); ta.setRangeText(nb, s0, b, 'select'); } else insert('    '); changed(); return; }
    if (e.key === 'Enter') { e.preventDefault(); const a = ta.selectionStart; const ls = ta.value.lastIndexOf('\n', a - 1) + 1; const cur = ta.value.slice(ls, a); let indent = (/^\s*/.exec(cur) || [''])[0]; const prev = ta.value[a - 1]; const next = ta.value[a];
      if (prev === '{' && next === '}') { ta.setRangeText('\n' + indent + '    \n' + indent, a, ta.selectionEnd, 'end'); const pp = a + 1 + indent.length + 4; ta.setSelectionRange(pp, pp); }
      else { if (/[{]\s*$/.test(cur) || (opts.lang === 'py' && /:\s*(#.*)?$/.test(cur))) indent += '    '; ta.setRangeText('\n' + indent, a, ta.selectionEnd, 'end'); } changed(); return; }
    if (e.key === '}') { const a = ta.selectionStart; const ls = ta.value.lastIndexOf('\n', a - 1) + 1; if (/^\s+$/.test(ta.value.slice(ls, a))) { e.preventDefault(); ta.setRangeText(ta.value.slice(ls, a).replace(/ {1,4}$/, '') + '}', ls, a, 'end'); changed(); } }
  });
  render(); animIn(root, 'up');
  if (opts.check) setTimeout(() => { if (CSE && CSE.ta === ta) showErrs(opts.check(ta.value)); }, 50);
  if (opts.line) setTimeout(() => gotoLine(opts.line), 60); else setTimeout(() => ta.focus(), 80);
  return CSE;
}
function closeCodeEditor(now) { if (!CSE) return; const r = CSE.root, cb = CSE.opts.onClose; CSE = null; if (now) r.remove(); else animOut(r, 'up', () => r.remove()); if (cb && !now) cb(); }
// ayuda para Python, Java y C++: lo mismo de Unity escrito en cada lenguaje
const CSE_LANG_HELP = {
  py: { t: 'Python', d: 'Python al estilo Unity: la clase hereda de MonoBehaviour, los métodos llevan self y se usa self.transform, self.GetComponent(Rigidbody2D)… Listas, diccionarios, f-strings, range, for/in, try/except y list comprehensions funcionan.', items: [
    ['Moverse', 'h = Input.GetAxis("Horizontal")\nself.transform.Translate(h * 5 * Time.deltaTime, 0, 0)'],
    ['Saltar', 'if Input.GetKeyDown(KeyCode.Space):\n    self.rb.velocity = Vector2(self.rb.velocity.x, 8)'],
    ['Rigidbody', 'self.rb = self.GetComponent(Rigidbody2D)'],
    ['Choque', 'def OnCollisionEnter2D(self, choque):\n    if choque.gameObject.CompareTag("enemigo"):\n        print("¡Auch!")'],
    ['Crear objeto', 'Instantiate("Moneda", self.transform.position, Quaternion.identity)'],
    ['Esperar (corrutina)', 'def esperar(self):\n    yield WaitForSeconds(1)\n    print("pasó 1 segundo")\n\n# en Start: self.StartCoroutine(self.esperar())'],
    ['Lista y for', 'enemigos = ["slime", "orco"]\nfor e in enemigos:\n    print(e)'],
    ['Diccionario', 'stats = {"vida": 10, "fuerza": 2}\nstats["vida"] -= 1'],
    ['f-string', 'print(f"Puntos: {Global.puntos}")'],
    ['Variable global', 'Global.puntos += 1'],
    ['Destruir', 'Destroy(self.gameObject)'],
    ['Al azar', 'n = random.randint(1, 6)']] },
  java: { t: 'Java', d: 'Java al estilo Unity: la clase hace extends MonoBehaviour. Usa System.out.println, ArrayList, HashMap, Math y for-each. transform, Input, Time, GetComponent… igual que en C#.', items: [
    ['Moverse', 'float h = Input.GetAxis("Horizontal");\ntransform.Translate(h * 5 * Time.deltaTime, 0, 0);'],
    ['Saltar', 'if (Input.GetKeyDown(KeyCode.Space)) rb.velocity = new Vector2(rb.velocity.x, 8);'],
    ['Rigidbody', 'Rigidbody2D rb;\n// en Start:\nrb = GetComponent(Rigidbody2D.class);'],
    ['Choque', 'void OnCollisionEnter2D(Collision2D choque) {\n    if (choque.gameObject.CompareTag("enemigo")) System.out.println("¡Auch!");\n}'],
    ['Crear objeto', 'Instantiate("Moneda", transform.position, Quaternion.identity);'],
    ['Lista', 'ArrayList<String> enemigos = new ArrayList<>();\nenemigos.add("slime");\nfor (String e : enemigos) System.out.println(e);'],
    ['Mapa', 'HashMap<String, Integer> stats = new HashMap<>();\nstats.put("vida", 10);'],
    ['Variable global', 'Global.puntos += 1;'],
    ['Destruir', 'Destroy(gameObject);'],
    ['Al azar', 'int n = (int)(Math.random() * 6) + 1;']] },
  cpp: { t: 'C++', d: 'C++ al estilo Unity: class X : public MonoBehaviour, con public:. Usa cout, vector, map, auto y punteros (->) o puntos, como quieras. Los nombres de Unity son los mismos que en C#.', items: [
    ['Moverse', 'float h = Input::GetAxis("Horizontal");\ntransform->Translate(h * 5 * Time::deltaTime, 0, 0);'],
    ['Saltar', 'if (Input::GetKeyDown(KeyCode::Space)) rb->velocity = Vector2(rb->velocity.x, 8);'],
    ['Rigidbody', 'Rigidbody2D* rb;\n// en Start:\nrb = GetComponent<Rigidbody2D>();'],
    ['Choque', 'void OnCollisionEnter2D(Collision2D* choque) {\n    if (choque->gameObject->CompareTag("enemigo")) cout << "¡Auch!" << endl;\n}'],
    ['Crear objeto', 'Instantiate("Moneda", transform->position, Quaternion::identity);'],
    ['vector', 'vector<string> enemigos = {"slime", "orco"};\nfor (auto& e : enemigos) cout << e << endl;'],
    ['map', 'map<string, int> stats;\nstats["vida"] = 10;'],
    ['Variable global', 'Global::puntos += 1;'],
    ['Destruir', 'Destroy(gameObject);'],
    ['Al azar', 'int n = Random::Range(1, 7);']] }
};
function cseHelp(mode, insert, lang) {
  const LH = CSE_LANG_HELP[lang];
  const dlg = openDialog(LH ? 'Ayuda de ' + LH.t : 'Ayuda de C#'); let tab = mode === 'simple' ? 'simple' : 'avanzado';
  const draw = () => { dlg.body.innerHTML = '';
    if (LH) { dlg.body.append(el('p', { class: 'note', style: 'margin:8px 2px' }, LH.d),
      el('div', { class: 'csehelp' }, ...LH.items.map(([t, c]) => el('button', { class: 'csehit', onclick: () => { closeDialog(dlg); insert(c); } }, el('b', {}, t), el('pre', {}, c))))); return; }
    dlg.body.append(el('div', { class: 'ctabs' }, ...Object.entries(CSE_HELP).map(([k, v]) => el('button', { class: 'ctab' + (k === tab ? ' on' : ''), onclick: () => { tab = k; draw(); } }, el('span', {}, v.t)))),
      el('p', { class: 'note', style: 'margin:8px 2px' }, CSE_HELP[tab].d + (mode === 'simple' && tab !== 'simple' ? '  (Para usar esto crea un "Script C#" en el objeto: en el modo simple solo vale lo de la pestaña Simple.)' : '')),
      el('div', { class: 'csehelp' }, ...CSE_HELP[tab].items.map(([t, c]) => el('button', { class: 'csehit', onclick: () => { closeDialog(dlg); insert(c); } }, el('b', {}, t), el('pre', {}, c)))));
  }; draw();
}

// ---------- C# simple desde el editor de bloques ----------
function openSimpleCs() {
  if (!SE) return; const a = A(SE.assetId); const ref = SE.ref; const list = SE.list;
  const header = (a ? a.name : '') + ' · ' + (typeof scriptTitle === 'function' ? scriptTitle(a, ref) : '');
  openCodeEditor({ title: header, mode: 'simple', code: CSBlocks.toCs(list),
    check: (code) => { try { CSBlocks.fromCs(code); return []; } catch (e) { return [{ line: e.line || 0, msg: e.message }]; } },
    onSave: (code) => { let nb; try { nb = CSBlocks.fromCs(code); } catch (e) { return [{ line: e.line || 0, msg: e.message }]; } list.splice(0, list.length, ...nb); commit(); if (SE) renderScript(); return null; },
    onClose: () => { if (SE) renderScript(); } });
}

// ---------- scripts C# (avanzado) de un objeto ----------
function csClassName(name) { let s = String(name || 'MiScript').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_ ]/g, ' ').trim().split(/\s+/).map(w => w[0].toUpperCase() + w.slice(1)).join(''); if (!s || /^\d/.test(s)) s = 'Script' + s; return s; }
function csTemplate(cls, a, lang) {
  const jugador = a && (a.cameraFollow || (a.comps || []).some(c => c.type === 'Mover' && c.moveType === 'jugador'));
  if (lang === 'py') return jugador
    ? `# Script de ${a.name} en Python (estilo Unity)\nclass ${cls}(MonoBehaviour):\n    velocidad = 5\n\n    def Start(self):\n        print("Hola, soy", self.name)\n\n    def Update(self):\n        # mover con A/D o las flechas\n        h = Input.GetAxis("Horizontal")\n        self.transform.Translate(h * self.velocidad * Time.deltaTime, 0, 0)\n\n    def OnCollisionEnter2D(self, choque):\n        if choque.gameObject.CompareTag("enemigo"):\n            print("¡Auch!")\n`
    : `class ${cls}(MonoBehaviour):\n\n    def Start(self):\n        pass\n\n    def Update(self):\n        pass\n`;
  if (lang === 'java') return jugador
    ? `// Script de ${a.name} en Java (estilo Unity)\npublic class ${cls} extends MonoBehaviour {\n    float velocidad = 5f;\n\n    void Start() {\n        System.out.println("Hola, soy " + name);\n    }\n\n    void Update() {\n        // mover con A/D o las flechas\n        float h = Input.GetAxis("Horizontal");\n        transform.Translate(h * velocidad * Time.deltaTime, 0, 0);\n    }\n\n    void OnCollisionEnter2D(Collision2D choque) {\n        if (choque.gameObject.CompareTag("enemigo")) System.out.println("¡Auch!");\n    }\n}\n`
    : `public class ${cls} extends MonoBehaviour {\n\n    void Start() {\n        \n    }\n\n    void Update() {\n        \n    }\n}\n`;
  if (lang === 'cpp') return jugador
    ? `// Script de ${a.name} en C++ (estilo Unity)\n#include <iostream>\nusing namespace std;\n\nclass ${cls} : public MonoBehaviour {\npublic:\n    float velocidad = 5.0f;\n\n    void Start() override {\n        cout << "Hola, soy " << name << endl;\n    }\n\n    void Update() override {\n        // mover con A/D o las flechas\n        float h = Input::GetAxis("Horizontal");\n        transform->Translate(h * velocidad * Time::deltaTime, 0, 0);\n    }\n\n    void OnCollisionEnter2D(Collision2D* choque) {\n        if (choque->gameObject->CompareTag("enemigo")) cout << "¡Auch!" << endl;\n    }\n};\n`
    : `class ${cls} : public MonoBehaviour {\npublic:\n    void Start() override {\n        \n    }\n\n    void Update() override {\n        \n    }\n};\n`;
  if (jugador) return `using UnityEngine;\n\n// Script de ${a.name}: se ejecuta en cada copia de este objeto.\npublic class ${cls} : MonoBehaviour\n{\n    public float velocidad = 5f;\n\n    void Start()\n    {\n        Debug.Log("Hola, soy " + name);\n    }\n\n    void Update()\n    {\n        // Ejemplo: mover con A/D o las flechas\n        // float h = Input.GetAxis("Horizontal");\n        // transform.Translate(h * velocidad * Time.deltaTime, 0, 0);\n    }\n\n    void OnCollisionEnter2D(Collision2D col)\n    {\n        // if (col.gameObject.CompareTag("enemigo")) { ... }\n    }\n}\n`;
  return `using UnityEngine;\n\npublic class ${cls} : MonoBehaviour\n{\n    void Start()\n    {\n        \n    }\n\n    void Update()\n    {\n        \n    }\n}\n`;
}
// revisa todos los scripts C# del juego juntos (como Unity: un error en uno impide jugar)
function csCheckProject(p, overrideId, overrideCode) {
  const files = [];
  (p.assets || []).forEach(as => (as.cs || []).forEach(sc => { if (sc.off || sc.use) return; files.push({ name: csFile(sc), lang: sc.lang || 'cs', code: sc.id === overrideId ? overrideCode : String(sc.code || ''), id: sc.id }); }));
  (p.csLib || []).forEach(sc => { if (!sc.off) files.push({ name: (sc.name || 'Codigo') + '.cs', code: sc.id === overrideId ? overrideCode : String(sc.code || ''), id: sc.id }); });
  if (!files.length) return [];
  try { const r = ForjaCSLib().compile(files); if (r.errors) return r.errors.map(e => ({ line: e.line, msg: e.msg, file: e.file })); try { new Function('$', '$L', r.src); } catch (e) { return [{ line: 0, msg: 'Error interno: ' + e.message }]; } return []; }
  catch (e) { return [{ line: 0, msg: String(e.message || e) }]; }
}
function openCsScript(assetId, scId, line) {
  const a = A(assetId); if (!a) return; const sc = (a.cs || []).find(x => x.id === scId); if (!sc) return;
  const file = csFile(sc);
  openCodeEditor({ title: a.name + ' · ' + file, mode: 'avanzado', lang: sc.lang || 'cs', code: sc.code || '', file, line,
    check: (code) => csCheckProject(P, sc.id, code).filter(e => !e.file || e.file === file || true),
    onSave: (code) => { sc.code = code; const m = csLang(sc).classRe.exec(code); if (m && m[1] !== sc.name) { const old = sc.name; sc.name = m[1]; P.assets.forEach(x => (x.cs || []).forEach(r => { if (r.use && r.name === old) r.name = m[1]; })); } commit(); const errs = csCheckProject(P); return errs.length ? errs : null; },
    onPlay: () => { closeCodeEditor(true); if (typeof closeScript === 'function') closeScript(true); play(P, typeof isUIScene === 'function' && isUIScene() ? startMapIdx() : sceneIdx); },
    onClose: () => { if (typeof renderInspector === 'function' && openDrawer === 'inspector') renderInspector(); } });
}
function csAllScripts() { const out = []; (P.assets || []).forEach(x => (x.cs || []).forEach(s => { if (!s.use) out.push({ asset: x, sc: s }); })); return out; }
function addCsScript(a) {
  const others = csAllScripts().filter(o => /MonoBehaviour/.test(o.sc.code || '') && !(a.cs || []).some(s => s.name === o.sc.name));
  const dlg = openDialog('Script de código');
  dlg.body.append(el('p', { class: 'note', style: 'margin:2px 2px 8px' }, 'Elige el lenguaje. Todos usan las mismas cosas de Unity (Start, Update, transform, Input, GetComponent…) y se pueden mezclar en el mismo juego.'),
    el('div', { class: 'cslangs' }, ...Object.entries(CS_LANGS).map(([k, L]) => el('button', { class: 'cslang', style: '--c:' + L.color, onclick: () => { closeDialog(dlg); newCsScript(a, k); } }, el('b', {}, L.badge), el('span', {}, L.name)))),
    ...(others.length ? [el('p', { class: 'note', style: 'margin:14px 2px 8px' }, 'O pon un script que ya existe (como en Unity, el mismo script puede ir en varios objetos):')] : []),
    ...others.map(o => el('div', { class: 'lgrow csrow', onclick: () => { closeDialog(dlg); a.cs = a.cs || []; a.cs.push({ id: uid(), name: o.sc.name, use: true }); commit(); renderInspector(); toast('✓ ' + o.sc.name + ' añadido a ' + a.name); } },
      el('span', { class: 'csbadge', style: 'background:' + csLang(o.sc).color }, csLang(o.sc).badge), el('span', { class: 'lgt' }, el('b', {}, csFile(o.sc)), el('small', {}, 'escrito en ' + o.asset.name)))));
}
function newCsScript(a, lang) {
  lang = lang || 'cs';
  const base = csClassName(a.name); let cls = base, i = 2; const used = new Set(); (P.assets || []).forEach(x => (x.cs || []).forEach(s => used.add(s.name)));
  while (used.has(cls)) cls = base + (i++);
  const sc = { id: uid(), name: cls, lang, code: csTemplate(cls, a, lang) };
  a.cs = a.cs || []; a.cs.push(sc); commit();
  if (typeof renderInspector === 'function') renderInspector();
  openCsScript(a.id, sc.id);
}
function csSection(a) {
  const rows = (a.cs || []).map((sc, i) => {
    if (sc.use) { const src = csAllScripts().find(o => o.sc.name === sc.name);
      return el('div', { class: 'lgrow csrow' + (sc.off ? ' off' : ''), onclick: () => { if (src) openCsScript(src.asset.id, src.sc.id); else toast('Ese script ya no existe'); } },
        el('span', { class: 'csbadge', style: 'background:' + csLang(src && src.sc).color }, csLang(src && src.sc).badge), el('span', { class: 'lgt' }, el('b', {}, src ? csFile(src.sc) : sc.name), el('small', {}, src ? 'compartido · está escrito en ' + src.asset.name : '⚠ ya no existe')),
        el('button', { class: 'lgon', onclick: (e) => { e.stopPropagation(); sc.off = !sc.off; commit(); renderInspector(); } }, sc.off ? 'Apagado' : 'Activo'),
        el('button', { class: 'lgmore', onclick: (e) => { e.stopPropagation(); showMenu(e.currentTarget, [['Quitar de este objeto', () => { a.cs.splice(i, 1); commit(); renderInspector(); }, true, null, 'trash']]); } }, icon('more'))); }
    const lines = String(sc.code || '').split('\n').length;
    return el('div', { class: 'lgrow csrow' + (sc.off ? ' off' : ''), onclick: () => openCsScript(a.id, sc.id) },
      el('span', { class: 'csbadge', style: 'background:' + csLang(sc).color }, csLang(sc).badge), el('span', { class: 'lgt' }, el('b', {}, csFile(sc)), el('small', {}, csLang(sc).name + ' · ' + lines + ' líneas')),
      el('button', { class: 'lgon', title: sc.off ? 'Desactivado' : 'Activo', onclick: (e) => { e.stopPropagation(); sc.off = !sc.off; commit(); renderInspector(); } }, sc.off ? 'Apagado' : 'Activo'),
      el('button', { class: 'lgmore', onclick: (e) => { e.stopPropagation(); showMenu(e.currentTarget, [
        ['Editar código', () => openCsScript(a.id, sc.id), false, null, 'pencil'],
        ['Duplicar', () => { const d = clone(sc); d.id = uid(); let n = 2; const used = new Set(); P.assets.forEach(x => (x.cs || []).forEach(s => used.add(s.name))); while (used.has(sc.name + n)) n++; d.name = sc.name + n; d.code = String(sc.code).replace(new RegExp('class\\s+' + sc.name + '\\b'), 'class ' + d.name).replace(new RegExp('\\b' + sc.name + '\\s*\\(', 'g'), d.name + '('); a.cs.splice(i + 1, 0, d); commit(); renderInspector(); }, false, null, 'copy'],
        ['Borrar', () => confirmDlg('¿Borrar el script ' + csFile(sc) + '?', () => { a.cs.splice(i, 1); commit(); renderInspector(); }), true, null, 'trash']]); } }, icon('more')));
  });
  return rows;
}
