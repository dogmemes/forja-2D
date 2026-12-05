// Forja Bloques para Unity — el intérprete: lee cada bloque y lo hace en Unity.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Forja
{
    // variables globales (las comparten todos los objetos, como en Forja 2D)
    public static class ForjaGlobals
    {
        public static readonly Dictionary<string, object> Vars = new Dictionary<string, object>();
        public static object Get(string n) { object v; return Vars.TryGetValue(n, out v) ? v : 0.0; }
        public static float Num(string n) { return (float)ForjaVM.Num(Get(n)); }
        public static string Text(string n) { return ForjaVM.Str(Get(n)); }
        public static void Set(string n, object v) { Vars[n] = v is float f ? (double)f : v is int i ? (double)i : v; }
        public static void Add(string n, float v) { Vars[n] = ForjaVM.Num(Get(n)) + v; }
    }

    public static class ForjaVM
    {
        public enum Sig { None, Break, Continue, Return }
        public class Frame
        {
            public ForjaScript self; public Dictionary<string, object> locals = new Dictionary<string, object>(), prms; public Sig sig; public object ret; public bool noWait;
            public Frame(ForjaScript s, Dictionary<string, object> p) { self = s; prms = p ?? new Dictionary<string, object>(); }
        }

        // ---------- conversiones ----------
        public static double Num(object v)
        {
            switch (v)
            {
                case null: return 0; case double d: return d; case float f: return f; case int i: return i; case long l: return l; case bool b: return b ? 1 : 0;
                case string s: { double r; return double.TryParse(s.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out r) ? r : 0; }
                case GameObject g: return g ? 1 : 0;
            }
            return 0;
        }
        public static string Str(object v)
        {
            switch (v)
            {
                case null: return ""; case string s: return s; case bool b: return b ? "true" : "false";
                case double d: return Math.Abs(d - Math.Round(d)) < 1e-9 ? ((long)Math.Round(d)).ToString(CultureInfo.InvariantCulture) : Math.Round(d, 4).ToString(CultureInfo.InvariantCulture);
                case float f: return Str((double)f); case int i: return i.ToString(CultureInfo.InvariantCulture);
                case GameObject g: return g ? g.name : "";
                case List<object> l: { var parts = new List<string>(); foreach (var x in l) parts.Add(Str(x)); return "[" + string.Join(", ", parts.ToArray()) + "]"; }
            }
            return v.ToString();
        }
        public static bool Truth(object v)
        {
            switch (v) { case null: return false; case bool b: return b; case double d: return d != 0; case string s: return s.Length > 0 && s != "0" && s != "false"; case GameObject g: return g; }
            return true;
        }
        static bool Eq(object a, object b)
        {
            if (a is string || b is string) { if ((a is double || a is bool) || (b is double || b is bool)) { double x, y; if (double.TryParse(Str(a), NumberStyles.Float, CultureInfo.InvariantCulture, out x) && double.TryParse(Str(b), NumberStyles.Float, CultureInfo.InvariantCulture, out y)) return Math.Abs(x - y) < 1e-9; } return Str(a) == Str(b); }
            if (a is GameObject || b is GameObject || a == null || b == null) { var ga = a as GameObject; var gb = b as GameObject; if (a == null || (ga != null && !ga)) return b == null || (gb != null && !gb); return ReferenceEquals(a, b); }
            return Math.Abs(Num(a) - Num(b)) < 1e-9;
        }
        static object G(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
        static Dictionary<string, object> E(Dictionary<string, object> d, string k) { return G(d, k) as Dictionary<string, object>; }
        static List<object> L(Dictionary<string, object> d, string k) { return G(d, k) as List<object>; }
        static readonly Dictionary<int, Dictionary<string, object>> objVars = new Dictionary<int, Dictionary<string, object>>();
        public static Dictionary<string, object> ObjVars(GameObject g) { int id = g.GetInstanceID(); Dictionary<string, object> d; if (!objVars.TryGetValue(id, out d)) objVars[id] = d = new Dictionary<string, object>(); return d; }
        static void Log(ForjaScript s, string m, bool err = false) { if (err) Debug.LogWarning("[Forja] " + (s ? s.name + ": " : "") + m, s); else if (!s || s.mostrarConsola) Debug.Log("[Forja] " + (s ? s.name + ": " : "") + m, s); }

        // un error en un script no rompe el juego: se avisa en la consola y ese script se detiene
        public static IEnumerator Guarded(IEnumerator e, ForjaScript s)
        {
            for (int guard = 0; ; guard++)
            {
                object cur;
                try { if (!e.MoveNext()) yield break; cur = e.Current; }
                catch (Exception ex) { Debug.LogError("[Forja] Error en los bloques de " + (s ? s.name : "?") + ": " + ex.Message, s); yield break; }
                yield return cur;
            }
        }

        // ---------- instrucciones ----------
        public static IEnumerator Exec(List<object> list, Frame f)
        {
            if (list == null) yield break;
            for (int i = 0; i < list.Count; i++)
            {
                var s = list[i] as Dictionary<string, object>; if (s == null) continue;
                if (G(s, "off") is bool off && off) continue;
                var it = Stmt(s, f);
                if (it != null) while (it.MoveNext()) { if (f.noWait) continue; yield return it.Current; }
                if (f.sig != Sig.None) yield break;
            }
        }
        static IEnumerator Loop(List<object> body, Frame f, Func<bool> more, bool waitEach, int max)
        {
            int n = 0;
            while (more())
            {
                var it = Exec(body, f); while (it.MoveNext()) { if (f.noWait) continue; yield return it.Current; }
                if (f.sig == Sig.Break) { f.sig = Sig.None; yield break; }
                if (f.sig == Sig.Continue) f.sig = Sig.None;
                if (f.sig == Sig.Return) yield break;
                if (waitEach && !f.noWait) yield return null;
                if (++n >= (f.noWait ? Math.Min(max, 100000) : max)) { Log(f.self, "un ciclo dio demasiadas vueltas y se detuvo", true); yield break; }
            }
        }
        static IEnumerator Stmt(Dictionary<string, object> s, Frame f)
        {
            string t = Str(G(s, "t"));
            switch (t)
            {
                case "let": f.locals[Str(G(s, "name"))] = Ev(E(s, "expr"), f); return null;
                case "set": DoSet(s, f); return null;
                case "call": { var tg = E(s, "target"); Call(tg == null ? null : Ev(tg, f), Str(G(s, "fn")), Args(L(s, "args"), f), f, IsSys(tg)); return null; }
                case "if":
                    {
                        var brs = L(s, "branches"); if (brs == null) return null;
                        foreach (var b0 in brs) { var b = b0 as Dictionary<string, object>; if (b == null) continue; if (!b.ContainsKey("cond") || Truth(Ev(E(b, "cond"), f))) return Exec(L(b, "body"), f); }
                        return null;
                    }
                case "repeat": { int n = (int)Math.Min(100000, Math.Floor(Num(Ev(E(s, "n"), f)))), k = 0; return Loop(L(s, "body"), f, () => k++ < n, false, 100001); }
                case "forVar":
                    {
                        string nm = Str(G(s, "name")); double a = Num(Ev(E(s, "from"), f)), b = Num(Ev(E(s, "to"), f)), st = a <= b ? 1 : -1, cur = a - st;
                        return Loop(L(s, "body"), f, () => { cur += st; if (st > 0 ? cur > b : cur < b) return false; f.locals[nm] = cur; return true; }, false, 100001);
                    }
                case "forever": return Loop(L(s, "body"), f, () => true, true, int.MaxValue);
                case "while": { bool nw = G(s, "noWait") is bool x && x; return Loop(L(s, "body"), f, () => Truth(Ev(E(s, "cond"), f)), !nw, nw ? 100000 : int.MaxValue); }
                case "until": return Loop(L(s, "body"), f, () => !Truth(Ev(E(s, "cond"), f)), true, int.MaxValue);
                case "forEach":
                    {
                        string nm = Str(G(s, "name")); if (nm == "") nm = "objeto";
                        var list = FindAll(Str(G(s, "filter")), Str(G(s, "value"))); int k = 0;
                        return Loop(L(s, "body"), f, () => { while (k < list.Count && !list[k]) k++; if (k >= list.Count) return false; f.locals[nm] = list[k++]; return true; }, false, 100001);
                    }
                case "forList":
                    {
                        string nm = Str(G(s, "name")); if (nm == "") nm = "elemento"; string inm = Str(G(s, "iname"));
                        var l0 = Ev(E(s, "l"), f) as List<object>; var items = l0 == null ? new List<object>() : new List<object>(l0); int k = 0;
                        return Loop(L(s, "body"), f, () => { if (k >= items.Count) return false; f.locals[nm] = items[k]; if (inm != "") f.locals[inm] = (double)(k + 1); k++; return true; }, false, 100001);
                    }
                case "wait": return Wait((float)Num(Ev(E(s, "secs"), f)));
                case "waitUntil": return WaitUntil(E(s, "cond"), f);
                case "log": { var v = Ev(E(s, "expr"), f); Log(f.self, Str(v)); return null; }
                case "break": f.sig = Sig.Break; return null;
                case "continue": f.sig = Sig.Continue; return null;
                case "return": if (s.ContainsKey("expr")) f.ret = Ev(E(s, "expr"), f); f.sig = Sig.Return; return null;
                case "callFunc":
                    {
                        var tg = E(s, "target"); var o = tg == null ? (f.self ? f.self.gameObject : null) : Ev(tg, f) as GameObject;
                        var sc = o ? o.GetComponent<ForjaScript>() : null; if (!sc) return null;
                        var fn = sc.FindFunc(Str(G(s, "name"))); if (fn == null) { Log(f.self, "no existe la función " + Str(G(s, "name")), true); return null; }
                        var a = new List<object>(); foreach (var k in new[] { "arg", "arg2", "arg3" }) if (s.ContainsKey(k)) a.Add(Ev(E(s, k), f));
                        var sub = new Frame(sc, FuncParams(f.self ? f.self.gameObject : null, a.ToArray()));
                        return CallInline(L(fn, "body"), sub, f);
                    }
                case "lop":
                    {
                        var lst = Ev(E(s, "l"), f) as List<object>;
                        if (lst == null) { lst = new List<object>(); AssignTo(E(s, "l"), lst, f); }
                        var v = s.ContainsKey("v") ? Ev(E(s, "v"), f) : null; int idx = (int)Num(s.ContainsKey("i") ? Ev(E(s, "i"), f) : 1.0) - 1;
                        switch (Str(G(s, "op")))
                        {
                            case "add": lst.Add(v); break; case "addFirst": lst.Insert(0, v); break; case "insert": lst.Insert(Mathf.Clamp(idx, 0, lst.Count), v); break;
                            case "set": if (idx >= 0 && idx < lst.Count) lst[idx] = v; break; case "removeAt": if (idx >= 0 && idx < lst.Count) lst.RemoveAt(idx); break;
                            case "remove": { int j = lst.FindIndex(x => Eq(x, v)); if (j >= 0) lst.RemoveAt(j); break; }
                            case "clear": lst.Clear(); break;
                        }
                        return null;
                    }
                case "region": return Exec(L(s, "body"), f);
                case "random": { var brs = L(s, "branches"); if (brs == null || brs.Count == 0) return null; return Exec(brs[UnityEngine.Random.Range(0, brs.Count)] as List<object>, f); }
                case "sub":
                    {
                        // "a la vez": corre aparte con las mismas variables
                        if (f.self) f.self.StartCoroutine(Guarded(Exec(L(s, "body"), new Frame(f.self, f.prms) { locals = f.locals }), f.self));
                        return null;
                    }
            }
            if (t != "" && t != "__ret") Log(f.self, "este bloque no funciona en Unity: " + t, true);
            return null;
        }
        static IEnumerator CallInline(List<object> body, Frame sub, Frame caller)
        {
            var it = Exec(body, sub); while (it.MoveNext()) yield return it.Current;
            if (sub.ret != null) caller.locals["resultado"] = sub.ret;
        }
        static IEnumerator Wait(float s) { if (s > 0) yield return new WaitForSeconds(s); else yield return null; }
        static IEnumerator WaitUntil(Dictionary<string, object> c, Frame f) { while (!Truth(Ev(c, f))) yield return null; }
        public static Dictionary<string, object> FuncParams(GameObject caller, object[] a)
        {
            return new Dictionary<string, object> { { "Quién llama", caller }, { "Valor", a.Length > 0 ? a[0] : 0.0 }, { "Valor 2", a.Length > 1 ? a[1] : 0.0 }, { "Valor 3", a.Length > 2 ? a[2] : 0.0 } };
        }
        // ejecuta una función ya (las esperas se saltan) y devuelve su valor
        public static object CallNow(ForjaScript sc, Dictionary<string, object> fn, object[] args, GameObject caller)
        {
            var sub = new Frame(sc, FuncParams(caller, args)) { noWait = true };
            var it = Exec(L(fn, "body"), sub); int n = 0; while (it.MoveNext() && n++ < 1000000) { }
            return sub.ret ?? 0.0;
        }

        // ---------- asignar ----------
        static void DoSet(Dictionary<string, object> s, Frame f)
        {
            var tg = E(s, "target"); string prop = Str(G(s, "prop")), op = Str(G(s, "op")); if (op == "") op = "=";
            var v = Ev(E(s, "expr"), f);
            Func<object, object> apply = cur => op == "+=" ? (cur is string || (v is string && !(cur is double)) ? (object)(Str(cur) + Str(v)) : Num(cur) + Num(v)) : op == "-=" ? Num(cur) - Num(v) : op == "*=" ? Num(cur) * Num(v) : op == "/=" ? (Num(v) == 0 ? 0.0 : Num(cur) / Num(v)) : v;
            string ek = Str(G(tg, "e"));
            if (prop == "" && ek == "gvar") { string n = Str(G(tg, "name")); ForjaGlobals.Vars[n] = apply(ForjaGlobals.Get(n)); return; }
            if (prop == "" && ek == "var") { string n = Str(G(tg, "name")); object cur; f.locals.TryGetValue(n, out cur); f.locals[n] = apply(cur); return; }
            var o = Ev(tg, f) as GameObject; if (!o) return;
            SetProp(o, prop, apply(GetProp(o, prop)));
        }
        static void AssignTo(Dictionary<string, object> tg, object v, Frame f)
        {
            string ek = Str(G(tg, "e"));
            if (ek == "gvar") ForjaGlobals.Vars[Str(G(tg, "name"))] = v; else if (ek == "var") f.locals[Str(G(tg, "name"))] = v;
            else if (ek == "prop") { var o = Ev(E(tg, "target"), f) as GameObject; if (o) SetProp(o, Str(G(tg, "prop")), v); }
        }

        // ---------- propiedades de un objeto de Unity ----------
        static string PropKey(string prop) { int i = prop.IndexOf('.'); return i < 0 ? prop : (prop.Substring(0, i) == "Var" ? prop : prop.Substring(i + 1)); }
        public static object GetProp(GameObject o, string prop)
        {
            if (!o) return 0.0; string k = PropKey(prop); var tr = o.transform;
            if (k.StartsWith("Var.")) { object v; return ObjVars(o).TryGetValue(k.Substring(4), out v) ? v : 0.0; }
            switch (k)
            {
                case "x": return (double)tr.position.x; case "y": return (double)tr.position.y; case "z": return (double)tr.position.z;
                case "rotX": return (double)tr.eulerAngles.x; case "rotY": return (double)tr.eulerAngles.y; case "rotZ": case "angle": return (double)tr.eulerAngles.z;
                case "scale": return (double)tr.localScale.x; case "scaleX": return (double)tr.localScale.x; case "scaleY": return (double)tr.localScale.y; case "scaleZ": return (double)tr.localScale.z;
                case "velX": case "vx": return (double)Vel(o).x; case "velY": case "vy": return (double)Vel(o).y; case "velZ": return (double)Vel(o).z;
                case "speed": return (double)Vel(o).magnitude;
                case "active": return o.activeSelf; case "name": return o.name; case "tag": return o.tag;
                case "visible": { var r = o.GetComponent<Renderer>(); return r ? r.enabled : false; }
                case "grounded": return Grounded(o);
                case "color": { var r = o.GetComponent<Renderer>(); var sr = o.GetComponent<SpriteRenderer>(); var c = sr ? sr.color : r ? r.material.color : Color.white; return "#" + ColorUtility.ToHtmlStringRGB(c); }
                case "text": return TextOf(o);
            }
            return 0.0;
        }
        public static void SetProp(GameObject o, string prop, object v)
        {
            if (!o) return; string k = PropKey(prop); var tr = o.transform; float n = (float)Num(v);
            if (k.StartsWith("Var.")) { ObjVars(o)[k.Substring(4)] = v; return; }
            switch (k)
            {
                case "x": { var p = tr.position; p.x = n; Move(o, p); return; }
                case "y": { var p = tr.position; p.y = n; Move(o, p); return; }
                case "z": { var p = tr.position; p.z = n; Move(o, p); return; }
                case "rotX": { var e = tr.eulerAngles; e.x = n; tr.eulerAngles = e; return; }
                case "rotY": { var e = tr.eulerAngles; e.y = n; tr.eulerAngles = e; return; }
                case "rotZ": case "angle": { var e = tr.eulerAngles; e.z = n; tr.eulerAngles = e; return; }
                case "scale": tr.localScale = new Vector3(n, n, n); return;
                case "scaleX": { var s = tr.localScale; s.x = n; tr.localScale = s; return; }
                case "scaleY": { var s = tr.localScale; s.y = n; tr.localScale = s; return; }
                case "scaleZ": { var s = tr.localScale; s.z = n; tr.localScale = s; return; }
                case "velX": case "vx": { var w = Vel(o); w.x = n; SetVel(o, w); return; }
                case "velY": case "vy": { var w = Vel(o); w.y = n; SetVel(o, w); return; }
                case "velZ": { var w = Vel(o); w.z = n; SetVel(o, w); return; }
                case "active": o.SetActive(Truth(v)); return;
                case "name": o.name = Str(v); return;
                case "tag": try { o.tag = Str(v); } catch (Exception) { Debug.LogWarning("[Forja] La etiqueta (tag) \"" + Str(v) + "\" no existe: créala en Tags and Layers"); } return;
                case "visible": foreach (var r in o.GetComponentsInChildren<Renderer>()) r.enabled = Truth(v); return;
                case "color": SetColor(o, Str(v)); return;
                case "text": SetText(o, Str(v)); return;
            }
        }
        static void Move(GameObject o, Vector3 p)
        {
            var rb = o.GetComponent<Rigidbody>(); var rb2 = o.GetComponent<Rigidbody2D>();
            o.transform.position = p; if (rb) rb.position = p; if (rb2) rb2.position = p;
        }
        public static Vector3 Vel(GameObject o)
        {
            var rb = o.GetComponent<Rigidbody>(); if (rb) return LinVel(rb);
            var rb2 = o.GetComponent<Rigidbody2D>(); if (rb2) return LinVel(rb2);
            return Vector3.zero;
        }
        public static void SetVel(GameObject o, Vector3 v)
        {
            var rb = o.GetComponent<Rigidbody>(); if (rb) { SetLinVel(rb, v); return; }
            var rb2 = o.GetComponent<Rigidbody2D>(); if (rb2) SetLinVel(rb2, v);
        }
#if UNITY_6000_0_OR_NEWER
        static Vector3 LinVel(Rigidbody r) { return r.linearVelocity; } static Vector3 LinVel(Rigidbody2D r) { return r.linearVelocity; }
        static void SetLinVel(Rigidbody r, Vector3 v) { r.linearVelocity = v; } static void SetLinVel(Rigidbody2D r, Vector3 v) { r.linearVelocity = v; }
#else
        static Vector3 LinVel(Rigidbody r) { return r.velocity; } static Vector3 LinVel(Rigidbody2D r) { return r.velocity; }
        static void SetLinVel(Rigidbody r, Vector3 v) { r.velocity = v; } static void SetLinVel(Rigidbody2D r, Vector3 v) { r.velocity = v; }
#endif
        static bool Grounded(GameObject o)
        {
            var c3 = o.GetComponent<Collider>();
            if (c3) { var b = c3.bounds; return Physics.Raycast(b.center, Vector3.down, b.extents.y + 0.08f, ~0, QueryTriggerInteraction.Ignore) && RayNotSelf(b.center, Vector3.down, b.extents.y + 0.08f, o); }
            var c2 = o.GetComponent<Collider2D>();
            if (c2) { var b = c2.bounds; foreach (var h in Physics2D.RaycastAll(b.center, Vector2.down, b.extents.y + 0.08f)) if (h.collider && h.collider.gameObject != o && !h.collider.isTrigger) return true; }
            return false;
        }
        static bool RayNotSelf(Vector3 p, Vector3 d, float dist, GameObject o) { foreach (var h in Physics.RaycastAll(p, d, dist, ~0, QueryTriggerInteraction.Ignore)) if (h.collider && h.collider.gameObject != o) return true; return false; }
        static void SetColor(GameObject o, string hex)
        {
            Color c; if (!ColorUtility.TryParseHtmlString(hex.StartsWith("#") ? hex : "#" + hex, out c)) return;
            var sr = o.GetComponent<SpriteRenderer>(); if (sr) { sr.color = c; return; }
            foreach (var r in o.GetComponentsInChildren<Renderer>()) if (r.material) r.material.color = c;
        }
        // texto de UI (Text, TextMeshPro…) o TextMesh: se busca cualquier componente con una propiedad "text"
        static string TextOf(GameObject o) { foreach (var c in o.GetComponents<Component>()) { if (!c) continue; var p = c.GetType().GetProperty("text", BindingFlags.Public | BindingFlags.Instance); if (p != null && p.PropertyType == typeof(string) && p.CanRead) return (string)p.GetValue(c, null); } return ""; }
        static void SetText(GameObject o, string s) { foreach (var c in o.GetComponents<Component>()) { if (!c) continue; var p = c.GetType().GetProperty("text", BindingFlags.Public | BindingFlags.Instance); if (p != null && p.PropertyType == typeof(string) && p.CanWrite) { p.SetValue(c, s, null); return; } } }
        public static string Interp(string s) { if (s == null || s.IndexOf('{') < 0) return s; foreach (var kv in ForjaGlobals.Vars) s = s.Replace("{" + kv.Key + "}", Str(kv.Value)); return s; }

        // ---------- acciones ----------
        static bool IsSys(Dictionary<string, object> tg) { return tg != null && Str(G(tg, "e")) == "sys"; }
        static object[] Args(List<object> l, Frame f) { if (l == null) return new object[0]; var a = new object[l.Count]; for (int i = 0; i < l.Count; i++) a[i] = Ev(l[i] as Dictionary<string, object>, f); return a; }
        static double A(object[] a, int i, double def = 0) { return i < a.Length ? Num(a[i]) : def; }
        static string S(object[] a, int i) { return i < a.Length ? Str(a[i]) : ""; }
        public static object Call(object target, string fn, object[] a, Frame f, bool sys)
        {
            string name = fn.Contains(".") ? fn.Substring(fn.IndexOf('.') + 1) : fn;
            if (sys || fn.StartsWith("System.")) return SysCall(name, a, f);
            var o = target as GameObject; if (!o) { if (target == null && f.self && !fn.StartsWith("System.")) o = null; return null; }
            var tr = o.transform;
            switch (name)
            {
                case "move": { var d = new Vector3((float)A(a, 0), (float)A(a, 1), (float)A(a, 2)); Move(o, tr.position + d); return null; }
                case "moveLocal": tr.Translate((float)A(a, 0), (float)A(a, 1), (float)A(a, 2), Space.Self); return null;
                case "rotate": tr.Rotate((float)A(a, 0), (float)A(a, 1), (float)A(a, 2), Space.World); return null;
                case "moveTo": Move(o, new Vector3((float)A(a, 0), (float)A(a, 1), (float)A(a, 2))); return null;
                case "moveToward": { var t = a.Length > 0 ? a[0] as GameObject : null; if (!t) return null; Move(o, Vector3.MoveTowards(tr.position, t.transform.position, (float)A(a, 1, 3) * Time.deltaTime)); return null; }
                case "lookAt": { var t = a.Length > 0 ? a[0] as GameObject : null; if (!t) return null; if (o.GetComponent<Rigidbody2D>() || o.GetComponent<SpriteRenderer>()) { var d = t.transform.position - tr.position; tr.rotation = Quaternion.Euler(0, 0, Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg); } else { var p = t.transform.position; p.y = tr.position.y; tr.LookAt(p); } return null; }
                case "jump": { var rb = o.GetComponent<Rigidbody>(); var rb2 = o.GetComponent<Rigidbody2D>(); float j = (float)A(a, 0, 5);
                        if (rb) { var v = LinVel(rb); v.y = 0; SetLinVel(rb, v); rb.AddForce(Vector3.up * j, ForceMode.VelocityChange); } else if (rb2) { var v = LinVel(rb2); SetLinVel(rb2, new Vector3(v.x, j, 0)); } else Log(f.self, "Saltar necesita un Rigidbody o Rigidbody2D en " + o.name, true); return null; }
                case "push": { var d = new Vector3((float)A(a, 0), (float)A(a, 1), (float)A(a, 2)); var rb = o.GetComponent<Rigidbody>(); var rb2 = o.GetComponent<Rigidbody2D>(); if (rb) rb.AddForce(d, ForceMode.Impulse); else if (rb2) rb2.AddForce(d, ForceMode2D.Impulse); else Move(o, tr.position + d * Time.deltaTime); return null; }
                case "velocity": SetVel(o, new Vector3((float)A(a, 0), (float)A(a, 1), (float)A(a, 2))); return null;
                case "walk": { // caminar con las flechas / WASD (como el "Movimiento" de Forja)
                        float sp = (float)A(a, 0, 5); float h = ForjaInput.Axis("Horizontal"), vv = ForjaInput.Axis("Vertical"); bool d2 = o.GetComponent<Rigidbody2D>() || o.GetComponent<SpriteRenderer>();
                        if (d2) { var rb2 = o.GetComponent<Rigidbody2D>(); if (rb2) { var cur = LinVel(rb2); SetLinVel(rb2, new Vector3(h * sp, rb2.gravityScale > 0 ? cur.y : vv * sp, 0)); } else Move(o, tr.position + new Vector3(h, vv, 0) * sp * Time.deltaTime); if (h != 0) { var sr = o.GetComponent<SpriteRenderer>(); if (sr) sr.flipX = h < 0; } }
                        else { var cam = Camera.main; Vector3 fw = Vector3.forward, rt = Vector3.right; if (cam) { fw = cam.transform.forward; fw.y = 0; fw.Normalize(); rt = cam.transform.right; rt.y = 0; rt.Normalize(); }
                            var dir = (fw * vv + rt * h); if (dir.sqrMagnitude > 1) dir.Normalize(); var rb = o.GetComponent<Rigidbody>();
                            if (rb) { var cur = LinVel(rb); SetLinVel(rb, new Vector3(dir.x * sp, cur.y, dir.z * sp)); } else Move(o, tr.position + dir * sp * Time.deltaTime);
                            if (dir.sqrMagnitude > 0.01f) tr.rotation = Quaternion.Slerp(tr.rotation, Quaternion.LookRotation(dir), 12 * Time.deltaTime); }
                        return null; }
                case "anim": { var an = o.GetComponentInChildren<Animator>(); if (an) an.Play(S(a, 0)); else Log(f.self, o.name + " no tiene Animator", true); return null; }
                case "animTrigger": { var an = o.GetComponentInChildren<Animator>(); if (an) an.SetTrigger(S(a, 0)); return null; }
                case "animBool": { var an = o.GetComponentInChildren<Animator>(); if (an) an.SetBool(S(a, 0), Truth(a.Length > 1 ? a[1] : null)); return null; }
                case "animFloat": { var an = o.GetComponentInChildren<Animator>(); if (an) an.SetFloat(S(a, 0), (float)A(a, 1)); return null; }
                case "sound": PlaySound(f.self, o, a.Length > 0 ? a[0] : null, (float)A(a, 1, 1)); return null;
                case "spawn": return Spawn(f.self, o, S(a, 0), new Vector3((float)A(a, 1), (float)A(a, 2), (float)A(a, 3)));
                case "destroy": UnityEngine.Object.Destroy(o, (float)A(a, 0)); return null;
                case "setActive": o.SetActive(Truth(a.Length > 0 ? a[0] : true)); return null;
                case "color": SetColor(o, S(a, 0)); return null;
                case "scale": { float s = (float)A(a, 0, 1); tr.localScale = new Vector3(s, s, s); return null; }
                case "say": Say(o, Interp(S(a, 0)), (float)A(a, 1, 2)); return null;
                case "text": SetText(o, Interp(S(a, 0))); return null;
                case "message": o.SendMessage(S(a, 0), a.Length > 1 ? a[1] : null, SendMessageOptions.DontRequireReceiver); return null;
                case "func": { var sc = o.GetComponent<ForjaScript>(); var fnn = sc ? sc.FindFunc(S(a, 0)) : null; if (fnn == null) return 0.0; var rest = new object[Math.Max(0, a.Length - 1)]; Array.Copy(a, 1, rest, 0, rest.Length); return CallNow(sc, fnn, rest, f.self ? f.self.gameObject : null); }
            }
            Log(f.self, "acción desconocida en Unity: " + fn, true); return null;
        }
        static object SysCall(string name, object[] a, Frame f)
        {
            switch (name)
            {
                case "broadcast": ForjaScript.Broadcast(S(a, 0), a.Length > 1 ? a[1] : null); return null;
                case "scene": { string sn = S(a, 0); if (sn != "") SceneManager.LoadScene(sn); return null; }
                case "restart": SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex); return null;
                case "timeScale": Time.timeScale = Mathf.Max(0, (float)A(a, 0, 1)); return null;
                case "quit": Application.Quit(); return null;
                case "shake": if (Camera.main && f.self) f.self.StartCoroutine(Shake(Camera.main.transform, (float)A(a, 0, 0.3), (float)A(a, 1, 0.3))); return null;
                case "sound": PlaySound(f.self, f.self ? f.self.gameObject : null, a.Length > 0 ? a[0] : null, 1); return null;
                case "win": case "lose": Debug.Log("[Forja] " + Interp(S(a, 0))); return null;
                case "log": Log(f.self, S(a, 0)); return null;
                case "spawnAt": return Spawn(f.self, null, S(a, 0), new Vector3((float)A(a, 1), (float)A(a, 2), (float)A(a, 3)));
            }
            Log(f.self, "acción de sistema desconocida en Unity: " + name, true); return null;
        }
        static IEnumerator Shake(Transform cam, float force, float secs)
        {
            var p0 = cam.localPosition; float t = 0;
            while (t < secs) { t += Time.deltaTime; cam.localPosition = p0 + UnityEngine.Random.insideUnitSphere * force * (1 - t / secs); yield return null; }
            cam.localPosition = p0;
        }
        static void PlaySound(ForjaScript s, GameObject at, object which, float vol)
        {
            AudioClip clip = null;
            if (s && s.sonidos != null && s.sonidos.Length > 0)
            {
                if (which is double d) { int i = (int)d - 1; if (i >= 0 && i < s.sonidos.Length) clip = s.sonidos[i]; }
                else { string n = Str(which); foreach (var c in s.sonidos) if (c && c.name == n) { clip = c; break; } if (!clip && n == "") clip = s.sonidos[0]; }
            }
            if (!clip) { var src0 = at ? at.GetComponent<AudioSource>() : null; if (src0) { src0.Play(); return; } Log(s, "no encontré el sonido \"" + Str(which) + "\" (agrégalo en la lista Sonidos del Script de bloques)", true); return; }
            var src = at ? at.GetComponent<AudioSource>() : null;
            if (src) src.PlayOneShot(clip, vol); else AudioSource.PlayClipAtPoint(clip, at ? at.transform.position : Vector3.zero, vol);
        }
        static GameObject Spawn(ForjaScript s, GameObject at, string name, Vector3 offset)
        {
            GameObject pf = null;
            if (s && s.prefabs != null) { double idx; if (double.TryParse(name, NumberStyles.Float, CultureInfo.InvariantCulture, out idx) && idx >= 1 && idx <= s.prefabs.Length) pf = s.prefabs[(int)idx - 1]; else foreach (var p in s.prefabs) if (p && p.name == name) { pf = p; break; } }
            if (!pf) pf = Resources.Load<GameObject>(name);
            if (!pf) { var scene = GameObject.Find(name); if (scene) pf = scene; }
            if (!pf) { Log(s, "no encontré el objeto \"" + name + "\" para crear (ponlo en la lista Prefabs del Script de bloques)", true); return null; }
            var pos = (at ? at.transform.position : Vector3.zero) + offset;
            var rot = at ? at.transform.rotation : Quaternion.identity;
            var g = UnityEngine.Object.Instantiate(pf, pos, rot); g.name = pf.name; if (!g.activeSelf) g.SetActive(true);
            return g;
        }
        static void Say(GameObject o, string text, float secs)
        {
            var old = o.transform.Find("ForjaDecir"); if (old) UnityEngine.Object.Destroy(old.gameObject);
            var g = new GameObject("ForjaDecir"); g.transform.SetParent(o.transform, false);
            float h = 1.2f; var r = o.GetComponentInChildren<Renderer>(); if (r) h = r.bounds.extents.y + 0.4f;
            g.transform.position = o.transform.position + Vector3.up * h;
            var tm = g.AddComponent<TextMesh>(); tm.text = text; tm.anchor = TextAnchor.LowerCenter; tm.alignment = TextAlignment.Center; tm.characterSize = 0.08f; tm.fontSize = 48; tm.color = Color.white;
            Font font = null;
#if UNITY_2022_2_OR_NEWER
            try { font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); } catch (Exception) { }
#else
            try { font = Resources.GetBuiltinResource<Font>("Arial.ttf"); } catch (Exception) { }
#endif
            if (font) { tm.font = font; g.GetComponent<MeshRenderer>().sharedMaterial = font.material; }
            g.AddComponent<ForjaFaceCamera>();
            UnityEngine.Object.Destroy(g, Mathf.Max(0.1f, secs));
        }
        static List<GameObject> FindAll(string filter, string value)
        {
            var res = new List<GameObject>();
            if (filter == "equipo" || filter == "tag") { try { res.AddRange(GameObject.FindGameObjectsWithTag(value)); } catch (Exception) { } return res; }
            foreach (var t in AllTransforms()) { var g = t.gameObject; if (filter == "nombre" || filter == "recurso") { if (g.name == value) res.Add(g); } else if (g.GetComponent<ForjaScript>()) res.Add(g); }
            return res;
        }
#if UNITY_2023_1_OR_NEWER
        static Transform[] AllTransforms() { return UnityEngine.Object.FindObjectsByType<Transform>(FindObjectsSortMode.None); }
#else
        static Transform[] AllTransforms() { return UnityEngine.Object.FindObjectsOfType<Transform>(); }
#endif
        static GameObject Player() { GameObject p = null; try { p = GameObject.FindGameObjectWithTag("Player"); } catch (Exception) { } return p; }

        // ---------- valores ----------
        public static object Ev(Dictionary<string, object> e, Frame f)
        {
            if (e == null) return 0.0;
            string k = Str(G(e, "e"));
            switch (k)
            {
                case "num": return Num(G(e, "v"));
                case "str": return Str(G(e, "v"));
                case "bool": return Truth(G(e, "v"));
                case "color": return Str(G(e, "v"));
                case "var": { object v; return f.locals.TryGetValue(Str(G(e, "name")), out v) ? v : 0.0; }
                case "gvar": return ForjaGlobals.Get(Str(G(e, "name")));
                case "self": return f.self ? f.self.gameObject : null;
                case "param": { object v; return f.prms.TryGetValue(Str(G(e, "name")), out v) ? v : null; }
                case "player": return Player();
                case "obj": return GameObject.Find(Str(G(e, "name")));
                case "findTag": { try { return GameObject.FindGameObjectWithTag(Str(G(e, "tag"))); } catch (Exception) { return null; } }
                case "none": return null;
                case "sys": return null;
                case "prop": return GetProp(Ev(E(e, "target"), f) as GameObject, Str(G(e, "prop")));
                case "call": { var tg = E(e, "target"); return Call(tg == null ? null : Ev(tg, f), Str(G(e, "fn")), Args(L(e, "args"), f), f, IsSys(tg)); }
                case "sysprop": return SysProp(Str(G(e, "prop")));
                case "arith":
                    {
                        var a = Ev(E(e, "a"), f); var b = Ev(E(e, "b"), f); string op = Str(G(e, "op"));
                        if (op == "+") return (a is string || b is string) ? (object)(Str(a) + Str(b)) : Num(a) + Num(b);
                        double x = Num(a), y = Num(b);
                        switch (op) { case "-": return x - y; case "×": case "*": return x * y; case "÷": case "/": return y == 0 ? 0.0 : x / y; case "^": return Math.Pow(x, y); }
                        return 0.0;
                    }
                case "mod": { double b = Num(Ev(E(e, "b"), f)); return b == 0 ? 0.0 : ((Num(Ev(E(e, "a"), f)) % b) + b) % b; }
                case "cmp":
                    {
                        var a = Ev(E(e, "a"), f); var b = Ev(E(e, "b"), f);
                        switch (Str(G(e, "op"))) { case "=": case "==": return Eq(a, b); case "≠": case "!=": return !Eq(a, b); case ">": return Num(a) > Num(b); case "<": return Num(a) < Num(b); case "≥": case ">=": return Num(a) >= Num(b); case "≤": case "<=": return Num(a) <= Num(b); }
                        return false;
                    }
                case "and": return Truth(Ev(E(e, "a"), f)) && Truth(Ev(E(e, "b"), f));
                case "or": return Truth(Ev(E(e, "a"), f)) || Truth(Ev(E(e, "b"), f));
                case "not": return !Truth(Ev(E(e, "a"), f));
                case "rand": { double a = Num(Ev(E(e, "a"), f)), b = Num(Ev(E(e, "b"), f)), lo = Math.Min(a, b), hi = Math.Max(a, b); if (Math.Abs(lo - Math.Round(lo)) < 1e-9 && Math.Abs(hi - Math.Round(hi)) < 1e-9) return (double)UnityEngine.Random.Range((int)lo, (int)hi + 1); return lo + UnityEngine.Random.value * (hi - lo); }
                case "chance": return UnityEngine.Random.value * 100 < Num(Ev(E(e, "a"), f));
                case "cond": return Truth(Ev(E(e, "c"), f)) ? Ev(E(e, "a"), f) : Ev(E(e, "b"), f);
                case "clamp": { double v = Num(Ev(E(e, "a"), f)), lo = Num(Ev(E(e, "b"), f)), hi = Num(Ev(E(e, "c"), f)); return Math.Max(Math.Min(lo, hi), Math.Min(Math.Max(lo, hi), v)); }
                case "math":
                    {
                        double a = Num(Ev(E(e, "a"), f));
                        switch (Str(G(e, "fn"))) { case "round": return Math.Round(a, MidpointRounding.AwayFromZero); case "floor": return Math.Floor(a); case "ceil": return Math.Ceiling(a); case "abs": return Math.Abs(a); case "sqrt": return Math.Sqrt(Math.Max(0, a)); case "sin": return Math.Sin(a * Math.PI / 180); case "cos": return Math.Cos(a * Math.PI / 180); case "tan": return Math.Tan(a * Math.PI / 180); case "neg": return -a; case "sign": return (double)Math.Sign(a); case "log": return Math.Log10(a); case "ln": return Math.Log(a); case "asin": return Math.Asin(a) * 180 / Math.PI; case "acos": return Math.Acos(a) * 180 / Math.PI; case "atan": return Math.Atan(a) * 180 / Math.PI; }
                        return a;
                    }
                case "math2":
                    {
                        double a = Num(Ev(E(e, "a"), f)), b = Num(Ev(E(e, "b"), f));
                        switch (Str(G(e, "fn"))) { case "min": return Math.Min(a, b); case "max": return Math.Max(a, b); case "pow": return Math.Pow(a, b); case "atan2": return Math.Atan2(a, b) * 180 / Math.PI; case "hypot": return Math.Sqrt(a * a + b * b); }
                        return 0.0;
                    }
                case "keyDown": return ForjaInput.Held(Str(G(e, "key")));
                case "keyPressed": return ForjaInput.Down(Str(G(e, "key")));
                case "axis": return (double)ForjaInput.Axis(Str(G(e, "name")));
                case "dist": { var a = Ev(E(e, "a"), f) as GameObject; var b = Ev(E(e, "b"), f) as GameObject; return a && b ? (double)Vector3.Distance(a.transform.position, b.transform.position) : 0.0; }
                case "exists": { var v = Ev(E(e, "a"), f); var g = v as GameObject; return v != null && (g == null || g); }
                case "isTeam": { var g = Ev(E(e, "a"), f) as GameObject; return g && g.CompareTagSafe(Str(G(e, "team"))); }
                case "toStr": return Str(Ev(E(e, "a"), f));
                case "toNum": return Num(Ev(E(e, "a"), f));
                case "len": { var v = Ev(E(e, "a"), f); return v is List<object> l ? (double)l.Count : (double)Str(v).Length; }
                case "list": { var r = new List<object>(); var it = L(e, "items"); if (it != null) foreach (var x in it) r.Add(Ev(x as Dictionary<string, object>, f)); return r; }
                case "lget": { var l = Ev(E(e, "l"), f) as List<object>; int i = (int)Num(Ev(E(e, "i"), f)) - 1; return l != null && i >= 0 && i < l.Count ? l[i] : 0.0; }
                case "callf":
                    {
                        var tg = E(e, "target"); var o = tg == null ? (f.self ? f.self.gameObject : null) : Ev(tg, f) as GameObject; var sc = o ? o.GetComponent<ForjaScript>() : null; if (!sc) return 0.0;
                        var fn = sc.FindFunc(Str(G(e, "name"))); if (fn == null) return 0.0; var a = Args(L(e, "args"), f);
                        return CallNow(sc, fn, a, f.self ? f.self.gameObject : null);
                    }
            }
            return 0.0;
        }
        static object SysProp(string p)
        {
            switch (p)
            {
                case "time": return (double)Time.timeSinceLevelLoad; case "deltaTime": return (double)Time.deltaTime; case "frame": return (double)Time.frameCount;
                case "timeScale": return (double)Time.timeScale; case "fps": return (double)Mathf.Round(1f / Mathf.Max(0.0001f, Time.smoothDeltaTime));
                case "scene": return SceneManager.GetActiveScene().name;
                case "mouseX": case "mouseY": { var m = ForjaInput.MousePosition; var cam = Camera.main; if (!cam) return 0.0; var w = cam.ScreenToWorldPoint(new Vector3(m.x, m.y, cam.orthographic ? 10 : Mathf.Abs(cam.transform.position.z))); return (double)(p == "mouseX" ? w.x : w.y); }
                case "screenW": return (double)Screen.width; case "screenH": return (double)Screen.height;
                case "objCount": return (double)ForjaScript.All.Count;
                case "year": return (double)DateTime.Now.Year; case "month": return (double)DateTime.Now.Month; case "day": return (double)DateTime.Now.Day; case "hour": return (double)DateTime.Now.Hour; case "minute": return (double)DateTime.Now.Minute; case "second": return (double)DateTime.Now.Second;
            }
            return 0.0;
        }
    }

    // el texto de "Decir" siempre mira a la cámara
    public class ForjaFaceCamera : MonoBehaviour { void LateUpdate() { var c = Camera.main; if (c) transform.rotation = c.transform.rotation; } }
}
