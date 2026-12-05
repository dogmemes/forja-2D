// Forja Bloques para Unity — convierte los bloques de un objeto en un script C# normal de Unity (para aprender o para seguir en código).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Forja.EditorTools
{
    public static class ForjaCSharpGen
    {
        class Ctx
        {
            public bool is2D, needRb, needAnim, needAudio, needPrefabs, usesForja; public HashSet<string> fields = new HashSet<string>(); public Dictionary<string, string> objFields = new Dictionary<string, string>();
            public Dictionary<string, string> locals; public bool coroutine; public int tmp, loops; public List<string> methods = new List<string>(); public HashSet<string> funcs = new HashSet<string>(), prms = new HashSet<string>();
        }
        static object G(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
        static Dictionary<string, object> E(Dictionary<string, object> d, string k) { return G(d, k) as Dictionary<string, object>; }
        static List<object> L(Dictionary<string, object> d, string k) { return G(d, k) as List<object> ?? new List<object>(); }
        static string S(object o) { return ForjaVM.Str(o); }
        public static string Ident(string s, string fallback = "x")
        {
            if (string.IsNullOrEmpty(s)) return fallback;
            var n = s.Normalize(NormalizationForm.FormD); var b = new StringBuilder();
            foreach (var c in n) { if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue; b.Append(char.IsLetterOrDigit(c) || c == '_' ? c : '_'); }
            var r = b.ToString().Trim('_'); if (r.Length == 0) return fallback; if (char.IsDigit(r[0])) r = "_" + r;
            if (Array.IndexOf(new[] { "int", "float", "string", "bool", "class", "public", "private", "void", "new", "return", "if", "else", "for", "while", "object", "base", "this", "var", "event", "params", "default" }, r) >= 0) r += "_";
            return r;
        }
        public static string Pascal(string s) { var id = Ident(s, "Funcion"); var parts = id.Split(new[] { '_' }, StringSplitOptions.RemoveEmptyEntries); var b = new StringBuilder(); foreach (var p in parts) b.Append(char.ToUpperInvariant(p[0])).Append(p.Substring(1)); var r = b.Length > 0 ? b.ToString() : "Funcion"; return char.IsDigit(r[0]) ? "_" + r : r; }
        static string F(double v) { var s = v.ToString("R", CultureInfo.InvariantCulture); if (s.Contains("E")) s = v.ToString("0.0#########", CultureInfo.InvariantCulture); return s + "f"; }
        static string Q(string s) { return "\"" + (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n") + "\""; }
        static string KeyCodeOf(string k) { var kc = ForjaInput.ToKeyCode(k); return kc == KeyCode.None ? "KeyCode.Space" : "KeyCode." + kc; }

        public static string Generate(ForjaScript s)
        {
            var c = new Ctx { is2D = s.GetComponent<Rigidbody2D>() || s.GetComponent<SpriteRenderer>() || s.GetComponent<Collider2D>() };
            string cls = Pascal(s.gameObject.name) + "Script";
            var start = new List<string>(); var update = new List<string>(); var extra = new List<string>(); var awake = new List<string>();
            int n = 0;
            foreach (var t in s.triggers) if (S(G(t, "trig")) == "func") c.funcs.Add(Pascal(S(G(t, "fname"))));
            foreach (var t in s.triggers)
            {
                if (G(t, "off") is bool off && off) continue; n++;
                string trig = S(G(t, "trig")); var body = L(t, "body");
                string mname;
                switch (trig)
                {
                    case "start": mname = Method(c, "AlEmpezar" + n, body, null); start.Add(CallM(c, mname)); break;
                    case "update": mname = Method(c, "CadaCuadro" + n, body, null); update.Add(Busy(c, mname)); break;
                    case "keydown": mname = Method(c, "AlPulsar" + Ident(ForjaInput.Pretty(S(G(t, "key"))), "Tecla") + n, body, null); update.Add("if (Input.GetKeyDown(" + KeyCodeOf(S(G(t, "key"))) + ")) " + CallM(c, mname)); break;
                    case "keyup": mname = Method(c, "AlSoltar" + Ident(ForjaInput.Pretty(S(G(t, "key"))), "Tecla") + n, body, null); update.Add("if (Input.GetKeyUp(" + KeyCodeOf(S(G(t, "key"))) + ")) " + CallM(c, mname)); break;
                    case "keyhold": mname = Method(c, "MientrasPulsa" + Ident(ForjaInput.Pretty(S(G(t, "key"))), "Tecla") + n, body, null); update.Add("if (Input.GetKey(" + KeyCodeOf(S(G(t, "key"))) + ")) " + Busy(c, mname)); break;
                    case "keynothold": mname = Method(c, "MientrasNoPulsa" + n, body, null); update.Add("if (!Input.GetKey(" + KeyCodeOf(S(G(t, "key"))) + ")) " + Busy(c, mname)); break;
                    case "every": { mname = Method(c, "Cada" + n, body, null); float sec = Mathf.Max(0.02f, (float)ForjaVM.Num(G(t, "sec") ?? 1.0)); start.Add(c.methods.Last().Contains("IEnumerator") ? "StartCoroutine(Repetir(" + F(sec) + ", () => StartCoroutine(" + mname + "())));" : "InvokeRepeating(nameof(" + mname + "), " + F(sec) + ", " + F(sec) + ");"); if (c.methods.Last().Contains("IEnumerator") && !c.fields.Contains("repetir")) { c.fields.Add("repetir"); extra.Add("    IEnumerator Repetir(float s, System.Action a)\n    {\n        while (true) { yield return new WaitForSeconds(s); a(); }\n    }"); } break; }
                    case "touch": case "untouch":
                        {
                            mname = Method(c, (trig == "touch" ? "AlTocar" : "AlDejarDeTocar") + n, body, "GameObject otro");
                            string filter = S(G(t, "filter")); string cond = string.IsNullOrEmpty(filter) || filter == "*" ? "" : "if (otro.tag == " + Q(filter) + " || otro.name == " + Q(filter) + ") ";
                            string call = cond + CallM(c, mname, "otro");
                            string sfx = c.is2D ? "2D" : "";
                            string ev = trig == "touch" ? "Enter" : "Exit";
                            extra.Add("    void OnCollision" + ev + sfx + "(Collision" + sfx + " choque)\n    {\n        GameObject otro = choque.gameObject;\n        " + call + "\n    }");
                            extra.Add("    void OnTrigger" + ev + sfx + "(Collider" + sfx + " col)\n    {\n        GameObject otro = col.gameObject;\n        " + call + "\n    }");
                            break;
                        }
                    case "tap": mname = Method(c, "AlHacerClic" + n, body, null); extra.Add("    void OnMouseDown()\n    {\n        " + CallM(c, mname) + "\n    }"); break;
                    case "broadcast": { string msg = S(G(t, "msg")); mname = Method(c, "AlRecibir_" + Ident(msg, "mensaje"), body, "object valor"); break; }
                    case "func": Method(c, Pascal(S(G(t, "fname"))), body, "float valor = 0, float valor2 = 0, float valor3 = 0", true); break;
                    case "destroy": mname = Method(c, "AlDestruirse" + n, body, null); extra.Add("    void OnDestroy()\n    {\n        " + mname + "();\n    }"); break;
                }
            }
            if (c.needRb) { c.fields.Add(c.is2D ? "    Rigidbody2D rb;" : "    Rigidbody rb;"); awake.Add(c.is2D ? "rb = GetComponent<Rigidbody2D>();" : "rb = GetComponent<Rigidbody>();"); }
            if (c.needAnim) { c.fields.Add("    Animator anim;"); awake.Add("anim = GetComponentInChildren<Animator>();"); }
            if (c.needAudio) { c.fields.Add("    public AudioClip[] sonidos;   // arrastra aquí tus sonidos"); }
            if (c.needPrefabs) { c.fields.Add("    public GameObject[] prefabs;  // arrastra aquí los objetos que se pueden crear"); }
            var o = new StringBuilder();
            o.AppendLine("// Script generado por Forja Bloques a partir de los bloques de \"" + s.gameObject.name + "\".");
            o.AppendLine("// Es C# normal de Unity: puedes ponerlo en el objeto en lugar del Script de bloques y seguir programando en código.");
            o.AppendLine("// Usa el sistema de entrada clásico (Input). Si tu proyecto solo usa el Input System nuevo, pon");
            o.AppendLine("// Edit > Project Settings > Player > Active Input Handling = Both.");
            o.AppendLine("using System.Collections;");
            o.AppendLine("using System.Collections.Generic;");
            o.AppendLine("using UnityEngine;");
            o.AppendLine("using UnityEngine.SceneManagement;");
            if (c.usesForja) o.AppendLine("using Forja;   // ForjaGlobals: las variables globales que comparten los objetos");
            o.AppendLine();
            o.AppendLine("public class " + cls + " : MonoBehaviour");
            o.AppendLine("{");
            foreach (var f in c.fields.Where(x => x.StartsWith("    "))) o.AppendLine(f);
            foreach (var kv in c.objFields) o.AppendLine("    public " + kv.Value + " " + kv.Key + ";");
            if (c.fields.Any(x => x.StartsWith("    ")) || c.objFields.Count > 0) o.AppendLine();
            var busyNames = c.fields.Where(x => x.StartsWith("busy:")).Select(x => x.Substring(5)).ToList();
            foreach (var b in busyNames) o.AppendLine("    bool " + b + "Ocupado;");
            if (busyNames.Count > 0) o.AppendLine();
            if (awake.Count > 0) { o.AppendLine("    void Awake()"); o.AppendLine("    {"); foreach (var a in awake) o.AppendLine("        " + a); o.AppendLine("    }"); o.AppendLine(); }
            if (start.Count > 0) { o.AppendLine("    void Start()"); o.AppendLine("    {"); foreach (var a in start) o.AppendLine("        " + a); o.AppendLine("    }"); o.AppendLine(); }
            if (update.Count > 0) { o.AppendLine("    void Update()"); o.AppendLine("    {"); foreach (var a in update) o.AppendLine("        " + a); o.AppendLine("    }"); o.AppendLine(); }
            foreach (var x in extra) { o.AppendLine(x); o.AppendLine(); }
            foreach (var m in c.methods) { o.AppendLine(m); o.AppendLine(); }
            foreach (var b in busyNames) { o.AppendLine("    IEnumerator " + b + "Una()"); o.AppendLine("    {"); o.AppendLine("        " + b + "Ocupado = true;"); o.AppendLine("        yield return " + b + "();"); o.AppendLine("        " + b + "Ocupado = false;"); o.AppendLine("    }"); o.AppendLine(); }
            o.AppendLine("}");
            return o.ToString().Replace("\r", "");
        }
        static string CallM(Ctx c, string m, string args = "") { var code = c.methods.FirstOrDefault(x => x.Contains(" " + m + "(")); bool co = code != null && code.Contains("IEnumerator " + m + "("); return co ? "StartCoroutine(" + m + "(" + args + "));" : m + "(" + args + ");"; }
        static string Busy(Ctx c, string m) { var code = c.methods.FirstOrDefault(x => x.Contains(" " + m + "(")); bool co = code != null && code.Contains("IEnumerator " + m + "("); if (!co) return m + "();"; c.fields.Add("busy:" + m); return "if (!" + m + "Ocupado) StartCoroutine(" + m + "Una());"; }

        static string Method(Ctx c, string name, List<object> body, string prms, bool isFunc = false)
        {
            c.locals = new Dictionary<string, string>(); c.coroutine = NeedsCo(body); c.tmp = 0; c.loops = 0; c.prms = new HashSet<string>(); if (prms != null) foreach (var p0 in prms.Split(',')) { var w = p0.Trim().Split(' '); if (w.Length >= 2) c.prms.Add(w[1]); }
            var lines = new List<string>(); Stmts(c, body, 2, lines);
            string ret = "void";
            if (c.coroutine) ret = "IEnumerator";
            else if (isFunc && HasReturnValue(body)) ret = "float";
            if (c.coroutine && lines.Count == 0) lines.Add("        yield break;");
            if (ret == "float" && !lines.LastOrDefault()?.TrimStart().StartsWith("return") == true) lines.Add("        return 0;");
            var sb = new StringBuilder();
            sb.Append("    " + (isFunc ? "public " : "") + ret + " " + name + "(" + (prms ?? "") + ")\n    {\n");
            foreach (var l in lines) sb.Append(l).Append('\n');
            sb.Append("    }");
            c.methods.Add(sb.ToString());
            return name;
        }
        static bool HasReturnValue(List<object> body) { foreach (var x in body) { var d = x as Dictionary<string, object>; if (d == null) continue; if (S(G(d, "t")) == "return" && d.ContainsKey("expr")) return true; foreach (var kv in d) if (kv.Value is List<object> l && HasReturnValue(l)) return true; if (S(G(d, "t")) == "if") foreach (var br in L(d, "branches")) if (HasReturnValue(L(br as Dictionary<string, object>, "body"))) return true; } return false; }
        static bool NeedsCo(List<object> body)
        {
            foreach (var x in body)
            {
                var d = x as Dictionary<string, object>; if (d == null) continue; string t = S(G(d, "t"));
                if (t == "wait" || t == "waitUntil" || t == "forever" || t == "until" || (t == "while" && !(G(d, "noWait") is bool b && b))) return true;
                if (t == "if") { foreach (var br in L(d, "branches")) if (NeedsCo(L(br as Dictionary<string, object>, "body"))) return true; }
                else if (G(d, "body") is List<object> l && NeedsCo(l)) return true;
            }
            return false;
        }
        static void Stmts(Ctx c, List<object> list, int ind, List<string> o) { foreach (var x in list) if (x is Dictionary<string, object> d && !(G(d, "off") is bool off && off)) Stmt(c, d, ind, o); }
        static void Block(Ctx c, List<object> list, int ind, List<string> o, string extraLast = null, bool loop = false) { string I = new string(' ', ind * 4); o.Add(I + "{"); if (loop) c.loops++; Stmts(c, list, ind + 1, o); if (loop) c.loops--; if (extraLast != null) o.Add(I + "    " + extraLast); o.Add(I + "}"); }
        static void Stmt(Ctx c, Dictionary<string, object> s, int ind, List<string> o)
        {
            string I = new string(' ', ind * 4); string t = S(G(s, "t"));
            switch (t)
            {
                case "let": { string n = LocalName(c, S(G(s, "name"))); var v = Ex(c, E(s, "expr")); if (c.locals.ContainsKey(n)) o.Add(I + n + " = " + Conv(v, c.locals[n]) + ";"); else { c.locals[n] = v.t; o.Add(I + v.t + " " + n + " = " + v.c + ";"); } return; }
                case "set": o.Add(I + SetCode(c, s)); return;
                case "call": { var cc = CallCode(c, s, false); o.Add(I + cc + (cc.StartsWith("{") || cc.StartsWith("//") || cc.Contains("   //") ? "" : ";")); return; }
                case "if":
                    {
                        var brs = L(s, "branches"); bool first = true;
                        foreach (var b0 in brs) { var b = b0 as Dictionary<string, object>; if (b == null) continue; if (b.ContainsKey("cond")) o.Add(I + (first ? "if (" : "else if (") + Ex(c, E(b, "cond")).c + ")"); else o.Add(I + "else"); first = false; Block(c, L(b, "body"), ind, o); }
                        return;
                    }
                case "repeat": { string v = "i" + (c.tmp++ == 0 ? "" : c.tmp.ToString()); o.Add(I + "for (int " + v + " = 0; " + v + " < " + Ex(c, E(s, "n")).c + "; " + v + "++)"); Block(c, L(s, "body"), ind, o, null, true); return; }
                case "forVar": { string n = LocalName(c, S(G(s, "name"))); c.locals[n] = "float"; o.Add(I + "for (float " + n + " = " + Ex(c, E(s, "from")).c + "; " + n + " <= " + Ex(c, E(s, "to")).c + "; " + n + "++)"); Block(c, L(s, "body"), ind, o, null, true); return; }
                case "forever": o.Add(I + "while (true)"); Block(c, L(s, "body"), ind, o, "yield return null;   // espera un cuadro", true); return;
                case "while": { bool nw = G(s, "noWait") is bool b && b; o.Add(I + "while (" + Ex(c, E(s, "cond")).c + ")"); Block(c, L(s, "body"), ind, o, nw ? null : "yield return null;", true); return; }
                case "until": o.Add(I + "while (!(" + Ex(c, E(s, "cond")).c + "))"); Block(c, L(s, "body"), ind, o, "yield return null;", true); return;
                case "forEach": { string n = Ident(S(G(s, "name")), "objeto"); c.locals[n] = "GameObject"; o.Add(I + "foreach (GameObject " + n + " in GameObject.FindGameObjectsWithTag(" + Q(S(G(s, "value"))) + "))"); Block(c, L(s, "body"), ind, o, null, true); return; }
                case "forList": { string n = Ident(S(G(s, "name")), "elemento"); c.locals[n] = "object"; o.Add(I + "foreach (object " + n + " in " + Ex(c, E(s, "l")).c + ")"); Block(c, L(s, "body"), ind, o, null, true); return; }
                case "wait": o.Add(I + "yield return new WaitForSeconds(" + Ex(c, E(s, "secs")).c + ");"); return;
                case "waitUntil": o.Add(I + "yield return new WaitUntil(() => " + Ex(c, E(s, "cond")).c + ");"); return;
                case "log": o.Add(I + "Debug.Log(" + Ex(c, E(s, "expr")).c + ");"); return;
                case "break": o.Add(I + (c.loops > 0 ? "break;" : "// (\"Salir del ciclo\" fuera de un ciclo no hace nada)")); return;
                case "continue": o.Add(I + (c.loops > 0 ? "continue;" : "// (\"Siguiente vuelta\" fuera de un ciclo no hace nada)")); return;
                case "return": o.Add(I + (c.coroutine ? "yield break;" : s.ContainsKey("expr") ? "return " + Ex(c, E(s, "expr")).c + ";" : "return;")); return;
                case "callFunc":
                    {
                        string fn = Pascal(S(G(s, "name"))); var tg = E(s, "target"); var a = new List<string>(); foreach (var k in new[] { "arg", "arg2", "arg3" }) if (s.ContainsKey(k)) a.Add(Ex(c, E(s, k)).c);
                        if ((tg == null || S(G(tg, "e")) == "self") && c.funcs.Contains(fn)) o.Add(I + fn + "(" + string.Join(", ", a.ToArray()) + ");");
                        else if (tg == null || S(G(tg, "e")) == "self") o.Add(I + "SendMessage(" + Q(fn) + (a.Count > 0 ? ", " + a[0] : "") + ", SendMessageOptions.DontRequireReceiver);");
                        else o.Add(I + Ex(c, tg).c + ".SendMessage(" + Q(fn) + (a.Count > 0 ? ", " + a[0] : "") + ");");
                        return;
                    }
                case "region": Stmts(c, L(s, "body"), ind, o); return;
            }
            o.Add(I + "// (el bloque \"" + t + "\" no tiene traducción a C#)");
        }
        static string LocalName(Ctx c, string name) { var id = Ident(name); if (c.prms.Contains(id) || id == "otro" || id == "rb" || id == "anim") id += "Local"; return id; }
        struct V { public string c, t; public V(string c, string t) { this.c = c; this.t = t; } }
        static string Conv(V v, string want) { if (want == v.t) return v.c; if (want == "string") return v.c + ".ToString()"; if (want == "float" && v.t == "bool") return "(" + v.c + " ? 1f : 0f)"; return v.c; }
        static string Obj(Ctx c, Dictionary<string, object> e) { if (e == null || S(G(e, "e")) == "self") return "gameObject"; return Ex(c, e).c; }
        static string Tr(Ctx c, Dictionary<string, object> e) { var ob = Obj(c, e); return ob == "gameObject" ? "transform" : ob + ".transform"; }
        static bool IsSelf(Dictionary<string, object> e) { return e == null || S(G(e, "e")) == "self"; }
        static string Rb(Ctx c, Dictionary<string, object> e) { if (IsSelf(e)) { c.needRb = true; return "rb"; } return Obj(c, e) + ".GetComponent<" + (c.is2D ? "Rigidbody2D" : "Rigidbody") + ">()"; }
        #if UNITY_6000_0_OR_NEWER
        static string VelName { get { return "linearVelocity"; } }
#else
        static string VelName { get { return "velocity"; } }
#endif
        static string SetCode(Ctx c, Dictionary<string, object> s)
        {
            var tg = E(s, "target"); string prop = S(G(s, "prop")), op = S(G(s, "op")); if (op == "") op = "="; var v = Ex(c, E(s, "expr")); string ek = S(G(tg, "e"));
            if (prop == "" && ek == "gvar") { c.usesForja = true; string n = S(G(tg, "name")); if (op == "=") return "ForjaGlobals.Set(" + Q(n) + ", " + v.c + ");"; if (op == "+=" && v.t == "float") return "ForjaGlobals.Add(" + Q(n) + ", " + v.c + ");"; if (op == "-=") return "ForjaGlobals.Add(" + Q(n) + ", -(" + v.c + "));"; return "ForjaGlobals.Set(" + Q(n) + ", ForjaGlobals.Num(" + Q(n) + ") " + op[0] + " " + v.c + ");"; }
            if (prop == "" && ek == "var") { string n = LocalName(c, S(G(tg, "name"))); if (!c.locals.ContainsKey(n)) { c.locals[n] = v.t; return v.t + " " + n + " = " + v.c + ";"; } return n + " " + op + " " + v.c + ";"; }
            string k = prop.Contains(".") ? (prop.StartsWith("Var.") ? prop : prop.Substring(prop.IndexOf('.') + 1)) : prop;
            if (k.StartsWith("Var."))
            {
                string fld = Ident(k.Substring(4)); if (IsSelf(tg)) { if (!c.objFields.ContainsKey(fld)) c.objFields[fld] = v.t == "string" ? "string" : "float"; return fld + " " + op + " " + v.c + ";"; }
                return "// cambiar la variable " + fld + " de otro objeto: " + Obj(c, tg) + ".SendMessage(...)";
            }
            string tr = Tr(c, tg);
            Func<string, string, string> vec = (field, comp) => { string tmp = "p" + (c.tmp++); return "{ Vector3 " + tmp + " = " + field + "; " + tmp + "." + comp + " " + op + " " + v.c + "; " + field + " = " + tmp + "; }"; };
            switch (k)
            {
                case "x": case "y": case "z": return vec(tr + ".position", k);
                case "rotX": return vec(tr + ".eulerAngles", "x"); case "rotY": return vec(tr + ".eulerAngles", "y"); case "rotZ": case "angle": return vec(tr + ".eulerAngles", "z");
                case "scale": return op == "=" ? tr + ".localScale = Vector3.one * " + v.c + ";" : tr + ".localScale " + op + " Vector3.one * " + v.c + ";";
                case "velX": case "vx": { var rb = Rb(c, tg); return c.is2D ? "{ Vector2 vel = " + rb + "." + VelName + "; vel.x " + op + " " + v.c + "; " + rb + "." + VelName + " = vel; }" : vec(rb + "." + VelName, "x"); }
                case "velY": case "vy": { var rb = Rb(c, tg); return c.is2D ? "{ Vector2 vel = " + rb + "." + VelName + "; vel.y " + op + " " + v.c + "; " + rb + "." + VelName + " = vel; }" : vec(rb + "." + VelName, "y"); }
                case "velZ": return vec(Rb(c, tg) + "." + VelName, "z");
                case "active": return Obj(c, tg) + ".SetActive(" + v.c + ");";
                case "name": return Obj(c, tg) + ".name = " + v.c + ";";
                case "tag": return Obj(c, tg) + ".tag = " + v.c + ";";
                case "visible": return Obj(c, tg) + ".GetComponent<Renderer>().enabled = " + v.c + ";";
            }
            return "// (cambiar \"" + k + "\" no tiene traducción a C#)";
        }
        static string CallCode(Ctx c, Dictionary<string, object> s, bool asExpr)
        {
            string fn = S(G(s, "fn")); var tg = E(s, "target"); var args = L(s, "args"); string name = fn.Contains(".") ? fn.Substring(fn.IndexOf('.') + 1) : fn;
            Func<int, string> A = i => i < args.Count ? Ex(c, args[i] as Dictionary<string, object>).c : "0f";
            Func<int, string> AS = i => i < args.Count ? Ex(c, args[i] as Dictionary<string, object>).c : "\"\"";
            string tr = Tr(c, tg), ob = Obj(c, tg);
            if (fn.StartsWith("System."))
            {
                switch (name)
                {
                    case "broadcast": return "foreach (var mb in FindObjectsOfType<MonoBehaviour>()) mb.SendMessage(\"AlRecibir_\" + " + AS(0) + ", null, SendMessageOptions.DontRequireReceiver)";
                    case "scene": return "SceneManager.LoadScene(" + AS(0) + ")";
                    case "restart": return "SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex)";
                    case "timeScale": return "Time.timeScale = " + A(0);
                    case "shake": return "// temblor de cámara: Camera.main.transform.position += Random.insideUnitSphere * " + A(0);
                }
                return "// (\"" + fn + "\" no tiene traducción a C#)";
            }
            switch (name)
            {
                case "move": return tr + ".position += new Vector3(" + A(0) + ", " + A(1) + ", " + A(2) + ")";
                case "rotate": return tr + ".Rotate(" + A(0) + ", " + A(1) + ", " + A(2) + ", Space.World)";
                case "moveTo": return tr + ".position = new Vector3(" + A(0) + ", " + A(1) + ", " + A(2) + ")";
                case "moveToward": return tr + ".position = Vector3.MoveTowards(" + tr + ".position, " + A(0) + ".transform.position, " + A(1) + " * Time.deltaTime)";
                case "lookAt": return c.is2D ? "{ Vector3 dir = " + A(0) + ".transform.position - " + tr + ".position; " + tr + ".rotation = Quaternion.Euler(0, 0, Mathf.Atan2(dir.y, dir.x) * Mathf.Rad2Deg); }" : tr + ".LookAt(" + A(0) + ".transform)";
                case "jump": { var rb = Rb(c, tg); return c.is2D ? rb + "." + VelName + " = new Vector2(" + rb + "." + VelName + ".x, " + A(0) + ")" : rb + ".AddForce(Vector3.up * " + A(0) + ", ForceMode.VelocityChange)"; }
                case "push": { var rb = Rb(c, tg); return c.is2D ? rb + ".AddForce(new Vector2(" + A(0) + ", " + A(1) + "), ForceMode2D.Impulse)" : rb + ".AddForce(new Vector3(" + A(0) + ", " + A(1) + ", " + A(2) + "), ForceMode.Impulse)"; }
                case "velocity": { var rb = Rb(c, tg); return rb + "." + VelName + " = new Vector" + (c.is2D ? "2(" + A(0) + ", " + A(1) : "3(" + A(0) + ", " + A(1) + ", " + A(2)) + ")"; }
                case "walk":
                    {
                        var rb = Rb(c, tg);
                        return c.is2D ? "{ float h = Input.GetAxisRaw(\"Horizontal\"); " + rb + "." + VelName + " = new Vector2(h * " + A(0) + ", " + rb + "." + VelName + ".y); }"
                                      : "{ Vector3 dir = new Vector3(Input.GetAxisRaw(\"Horizontal\"), 0, Input.GetAxisRaw(\"Vertical\")).normalized; " + rb + "." + VelName + " = new Vector3(dir.x * " + A(0) + ", " + rb + "." + VelName + ".y, dir.z * " + A(0) + "); if (dir != Vector3.zero) " + tr + ".rotation = Quaternion.LookRotation(dir); }";
                    }
                case "anim": if (IsSelf(tg)) { c.needAnim = true; return "anim.Play(" + AS(0) + ")"; } return ob + ".GetComponentInChildren<Animator>().Play(" + AS(0) + ")";
                case "animTrigger": c.needAnim = true; return (IsSelf(tg) ? "anim" : ob + ".GetComponentInChildren<Animator>()") + ".SetTrigger(" + AS(0) + ")";
                case "animBool": c.needAnim = true; return (IsSelf(tg) ? "anim" : ob + ".GetComponentInChildren<Animator>()") + ".SetBool(" + AS(0) + ", " + A(1) + ")";
                case "animFloat": c.needAnim = true; return (IsSelf(tg) ? "anim" : ob + ".GetComponentInChildren<Animator>()") + ".SetFloat(" + AS(0) + ", " + A(1) + ")";
                case "sound": c.needAudio = true; return "AudioSource.PlayClipAtPoint(BuscarSonido(" + AS(0) + "), transform.position, " + A(1) + ")" + AddHelper(c, "sound");
                case "spawn": c.needPrefabs = true; return "Instantiate(BuscarPrefab(" + AS(0) + "), " + tr + ".position + new Vector3(" + A(1) + ", " + A(2) + ", " + A(3) + "), " + tr + ".rotation)" + AddHelper(c, "prefab");
                case "destroy": return "Destroy(" + ob + ", " + A(0) + ")";
                case "setActive": return ob + ".SetActive(" + A(0) + ")";
                case "color": return (c.is2D ? ob + ".GetComponent<SpriteRenderer>().color" : ob + ".GetComponent<Renderer>().material.color") + " = " + A(0);
                case "scale": return tr + ".localScale = Vector3.one * " + A(0);
                case "say": return "Debug.Log(" + ob + ".name + \" dice: \" + " + AS(0) + ");   // (en C# puedes usar un TextMesh o UI para mostrarlo)";
                case "text": c.usesForja = true; return "ForjaVM.SetProp(" + ob + ", \"text\", ForjaVM.Interp(" + AS(0) + "));   // pone el texto en un Text, TextMeshPro o TextMesh";
                case "message": return ob + ".SendMessage(" + AS(0) + ", " + A(1) + ", SendMessageOptions.DontRequireReceiver)";
            }
            return "// (\"" + fn + "\" no tiene traducción a C#)";
        }
        static string AddHelper(Ctx c, string kind)
        {
            string key = "helper:" + kind; if (c.fields.Contains(key)) return ""; c.fields.Add(key);
            if (kind == "sound") c.methods.Add("    AudioClip BuscarSonido(string nombre)\n    {\n        foreach (var s in sonidos) if (s && s.name == nombre) return s;\n        return sonidos.Length > 0 ? sonidos[0] : null;\n    }");
            else if (kind == "ground") c.methods.Add(c.is2D
                ? "    // ¿hay suelo justo debajo?\n    bool TocaElSuelo(GameObject o)\n    {\n        var col = o.GetComponent<Collider2D>();\n        if (col == null) return false;\n        foreach (var hit in Physics2D.RaycastAll(col.bounds.center, Vector2.down, col.bounds.extents.y + 0.08f))\n            if (hit.collider != null && hit.collider.gameObject != o && !hit.collider.isTrigger) return true;\n        return false;\n    }"
                : "    // ¿hay suelo justo debajo?\n    bool TocaElSuelo(GameObject o)\n    {\n        var col = o.GetComponent<Collider>();\n        if (col == null) return false;\n        foreach (var hit in Physics.RaycastAll(col.bounds.center, Vector3.down, col.bounds.extents.y + 0.08f, ~0, QueryTriggerInteraction.Ignore))\n            if (hit.collider != null && hit.collider.gameObject != o) return true;\n        return false;\n    }");
            else c.methods.Add("    GameObject BuscarPrefab(string nombre)\n    {\n        foreach (var p in prefabs) if (p && p.name == nombre) return p;\n        return prefabs.Length > 0 ? prefabs[0] : null;\n    }");
            return "";
        }
        static readonly Dictionary<string, string> paramNames = new Dictionary<string, string> { { "Colisionador", "otro" }, { "Valor", "valor" }, { "Valor 2", "valor2" }, { "Valor 3", "valor3" }, { "Mensaje", "mensaje" }, { "Quién llama", "gameObject" } };
        static V Ex(Ctx c, Dictionary<string, object> e)
        {
            if (e == null) return new V("0f", "float");
            string k = S(G(e, "e"));
            Func<string, V> sub = key => Ex(c, E(e, key));
            switch (k)
            {
                case "num": return new V(F(ForjaVM.Num(G(e, "v"))), "float");
                case "str": return new V(Q(S(G(e, "v"))), "string");
                case "bool": return new V(ForjaVM.Truth(G(e, "v")) ? "true" : "false", "bool");
                case "color": { Color col; ColorUtility.TryParseHtmlString(S(G(e, "v")), out col); return new V("new Color(" + F(Math.Round(col.r, 3)) + ", " + F(Math.Round(col.g, 3)) + ", " + F(Math.Round(col.b, 3)) + ")", "Color"); }
                case "var": { string n = LocalName(c, S(G(e, "name"))); string t; if (c.locals.TryGetValue(n, out t)) return new V(n, t); return new V("0f /* la variable " + n + " todavía no existe aquí */", "float"); }
                case "gvar": c.usesForja = true; return new V("ForjaGlobals.Num(" + Q(S(G(e, "name"))) + ")", "float");
                case "self": return new V("gameObject", "GameObject");
                case "param": { string n; if (!paramNames.TryGetValue(S(G(e, "name")), out n)) n = "valor"; bool isObj = S(G(e, "name")) == "Colisionador" || S(G(e, "name")) == "Quién llama"; if (n != "gameObject" && !c.prms.Contains(n)) return isObj ? new V("((GameObject)null) /* \"El otro\" solo existe en Al chocar */", "GameObject") : new V("0f /* " + S(G(e, "name")) + " no existe aquí */", "float"); return new V(n, isObj ? "GameObject" : "float"); }
                case "player": return new V("GameObject.FindWithTag(\"Player\")", "GameObject");
                case "obj": return new V("GameObject.Find(" + Q(S(G(e, "name"))) + ")", "GameObject");
                case "findTag": return new V("GameObject.FindWithTag(" + Q(S(G(e, "tag"))) + ")", "GameObject");
                case "none": return new V("null", "GameObject");
                case "prop": return PropGet(c, E(e, "target"), S(G(e, "prop")));
                case "call": return new V(CallCode(c, e, true), "GameObject");
                case "sysprop":
                    switch (S(G(e, "prop"))) { case "time": return new V("Time.timeSinceLevelLoad", "float"); case "deltaTime": return new V("Time.deltaTime", "float"); case "frame": return new V("Time.frameCount", "float"); case "mouseX": return new V("Camera.main.ScreenToWorldPoint(Input.mousePosition).x", "float"); case "mouseY": return new V("Camera.main.ScreenToWorldPoint(Input.mousePosition).y", "float"); case "screenW": return new V("Screen.width", "float"); case "screenH": return new V("Screen.height", "float"); case "scene": return new V("SceneManager.GetActiveScene().name", "string"); case "timeScale": return new V("Time.timeScale", "float"); case "fps": return new V("(1f / Time.smoothDeltaTime)", "float"); }
                    return new V("0f", "float");
                case "arith":
                    {
                        var a = sub("a"); var b = sub("b"); string op = S(G(e, "op")); op = op == "×" ? "*" : op == "÷" ? "/" : op;
                        return new V("(" + a.c + " " + op + " " + b.c + ")", (a.t == "string" || b.t == "string") && op == "+" ? "string" : "float");
                    }
                case "mod": return new V("(" + sub("a").c + " % " + sub("b").c + ")", "float");
                case "cmp": { var a = sub("a"); var b = sub("b"); string op = S(G(e, "op")); op = op == "=" ? "==" : op == "≠" ? "!=" : op == "≥" ? ">=" : op == "≤" ? "<=" : op; return new V("(" + a.c + " " + op + " " + b.c + ")", "bool"); }
                case "and": return new V("(" + sub("a").c + " && " + sub("b").c + ")", "bool");
                case "or": return new V("(" + sub("a").c + " || " + sub("b").c + ")", "bool");
                case "not": return new V("!" + sub("a").c, "bool");
                case "rand": { var ea = E(e, "a"); var eb = E(e, "b"); bool ints = S(G(ea, "e")) == "num" && S(G(eb, "e")) == "num" && Math.Abs(ForjaVM.Num(G(ea, "v")) % 1) < 1e-9 && Math.Abs(ForjaVM.Num(G(eb, "v")) % 1) < 1e-9; return ints ? new V("Random.Range(" + (int)ForjaVM.Num(G(ea, "v")) + ", " + ((int)ForjaVM.Num(G(eb, "v")) + 1) + ")", "float") : new V("Random.Range(" + sub("a").c + ", " + sub("b").c + ")", "float"); }
                case "chance": return new V("(Random.value * 100f < " + sub("a").c + ")", "bool");
                case "cond": return new V("(" + sub("c").c + " ? " + sub("a").c + " : " + sub("b").c + ")", sub("a").t);
                case "clamp": return new V("Mathf.Clamp(" + sub("a").c + ", " + sub("b").c + ", " + sub("c").c + ")", "float");
                case "math":
                    {
                        string a = sub("a").c;
                        switch (S(G(e, "fn"))) { case "round": return new V("Mathf.Round(" + a + ")", "float"); case "floor": return new V("Mathf.Floor(" + a + ")", "float"); case "ceil": return new V("Mathf.Ceil(" + a + ")", "float"); case "abs": return new V("Mathf.Abs(" + a + ")", "float"); case "sqrt": return new V("Mathf.Sqrt(" + a + ")", "float"); case "sin": return new V("Mathf.Sin(" + a + " * Mathf.Deg2Rad)", "float"); case "cos": return new V("Mathf.Cos(" + a + " * Mathf.Deg2Rad)", "float"); case "tan": return new V("Mathf.Tan(" + a + " * Mathf.Deg2Rad)", "float"); case "sign": return new V("Mathf.Sign(" + a + ")", "float"); case "neg": return new V("-" + a, "float"); }
                        return new V(a, "float");
                    }
                case "math2": { string a = sub("a").c, b = sub("b").c; switch (S(G(e, "fn"))) { case "min": return new V("Mathf.Min(" + a + ", " + b + ")", "float"); case "max": return new V("Mathf.Max(" + a + ", " + b + ")", "float"); case "pow": return new V("Mathf.Pow(" + a + ", " + b + ")", "float"); case "atan2": return new V("Mathf.Atan2(" + a + ", " + b + ") * Mathf.Rad2Deg", "float"); } return new V("Mathf.Sqrt(" + a + " * " + a + " + " + b + " * " + b + ")", "float"); }
                case "keyDown": return new V("Input.GetKey(" + KeyCodeOf(S(G(e, "key"))) + ")", "bool");
                case "keyPressed": return new V("Input.GetKeyDown(" + KeyCodeOf(S(G(e, "key"))) + ")", "bool");
                case "axis": return new V("Input.GetAxisRaw(" + Q(S(G(e, "name"))) + ")", "float");
                case "dist": return new V("Vector3.Distance(" + Tr(c, E(e, "a")) + ".position, " + Tr(c, E(e, "b")) + ".position)", "float");
                case "exists": return new V("(" + sub("a").c + " != null)", "bool");
                case "isTeam": return new V("(" + sub("a").c + ".tag == " + Q(S(G(e, "team"))) + ")", "bool");
                case "toStr": return new V(sub("a").c + ".ToString()", "string");
                case "toNum": return new V("float.Parse(" + sub("a").c + ".ToString())", "float");
                case "len": return new V(sub("a").c + ".Length", "float");
                case "callf": { var fnm = Pascal(S(G(e, "name"))); return c.funcs.Contains(fnm) ? new V(fnm + "()", "float") : new V("0f /* la función " + fnm + " no existe en este objeto */", "float"); }
            }
            return new V("0f /* " + k + " */", "float");
        }
        static V PropGet(Ctx c, Dictionary<string, object> tg, string prop)
        {
            string k = prop.Contains(".") ? (prop.StartsWith("Var.") ? prop : prop.Substring(prop.IndexOf('.') + 1)) : prop; string tr = Tr(c, tg);
            if (k.StartsWith("Var.")) { string fld = Ident(k.Substring(4)); if (IsSelf(tg)) { if (!c.objFields.ContainsKey(fld)) c.objFields[fld] = "float"; return new V(fld, c.objFields[fld]); } return new V("0f /* variable " + fld + " de otro objeto */", "float"); }
            switch (k)
            {
                case "x": return new V(tr + ".position.x", "float"); case "y": return new V(tr + ".position.y", "float"); case "z": return new V(tr + ".position.z", "float");
                case "rotX": return new V(tr + ".eulerAngles.x", "float"); case "rotY": return new V(tr + ".eulerAngles.y", "float"); case "rotZ": case "angle": return new V(tr + ".eulerAngles.z", "float");
                case "scale": return new V(tr + ".localScale.x", "float");
                case "velX": case "vx": return new V(Rb(c, tg) + "." + VelName + ".x", "float"); case "velY": case "vy": return new V(Rb(c, tg) + "." + VelName + ".y", "float"); case "velZ": return new V(Rb(c, tg) + "." + VelName + ".z", "float");
                case "speed": return new V(Rb(c, tg) + "." + VelName + ".magnitude", "float");
                case "active": return new V(Obj(c, tg) + ".activeSelf", "bool"); case "name": return new V(Obj(c, tg) + ".name", "string"); case "tag": return new V(Obj(c, tg) + ".tag", "string");
                case "visible": return new V(Obj(c, tg) + ".GetComponent<Renderer>().enabled", "bool");
                case "grounded": AddHelper(c, "ground"); return new V("TocaElSuelo(" + Obj(c, tg) + ")", "bool");
                case "color": return new V("\"\"", "string");
                case "text": return new V("\"\"", "string");
            }
            return new V("0f /* " + k + " */", "float");
        }
    }

    public class ForjaCodeWindow : EditorWindow
    {
        string code; Vector2 sc; string objName;
        public static void Show(ForjaScript s)
        {
            if (!s) return; var w = GetWindow<ForjaCodeWindow>(true, "C# de " + s.gameObject.name); w.objName = s.gameObject.name;
            try { w.code = ForjaCSharpGen.Generate(s); } catch (Exception e) { w.code = "// No se pudo generar: " + e.Message; }
            w.minSize = new Vector2(520, 400); w.Show();
        }
        void OnGUI()
        {
            GUILayout.BeginHorizontal(EditorStyles.toolbar);
            GUILayout.Label("Tus bloques escritos en C# de Unity", EditorStyles.boldLabel);
            GUILayout.FlexibleSpace();
            if (GUILayout.Button("Copiar", EditorStyles.toolbarButton)) { EditorGUIUtility.systemCopyBuffer = code; ShowNotification(new GUIContent("Copiado")); }
            if (GUILayout.Button("Guardar como script .cs", EditorStyles.toolbarButton))
            {
                string cls = ForjaCSharpGen.Pascal(objName) + "Script";
                string path = EditorUtility.SaveFilePanelInProject("Guardar script C#", cls, "cs", "El nombre del archivo debe ser igual al de la clase: " + cls);
                if (!string.IsNullOrEmpty(path)) { System.IO.File.WriteAllText(path, code); AssetDatabase.Refresh(); ShowNotification(new GUIContent("Guardado: " + path)); }
            }
            GUILayout.EndHorizontal();
            sc = EditorGUILayout.BeginScrollView(sc);
            var st = new GUIStyle(EditorStyles.textArea) { font = EditorStyles.standardFont, wordWrap = false, richText = false, fontSize = 12 };
            EditorGUILayout.SelectableLabel(code ?? "", st, GUILayout.ExpandHeight(true), GUILayout.MinHeight(st.CalcHeight(new GUIContent(code ?? ""), 2000) + 20));
            EditorGUILayout.EndScrollView();
        }
    }
}
