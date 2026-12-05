// Forja Bloques para Unity — el componente que ejecuta los bloques de un objeto.
// Los bloques se guardan como JSON (el mismo formato que Forja 2D) y se editan en Ventana > Forja > Editor de bloques.
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Forja
{
    [AddComponentMenu("Forja/Script de bloques")]
    [DisallowMultipleComponent]
    public partial class ForjaScript : MonoBehaviour
    {
        [HideInInspector] public string json = "{\"triggers\":[]}";
        [Tooltip("Sonidos que los bloques pueden reproducir (por nombre o por número)")] public AudioClip[] sonidos = new AudioClip[0];
        [Tooltip("Objetos (prefabs) que los bloques pueden crear con \"Crear objeto\"")] public GameObject[] prefabs = new GameObject[0];
        [Tooltip("Muestra en la consola lo que hacen los bloques \"Mostrar en consola\"")] public bool mostrarConsola = true;

        public static readonly List<ForjaScript> All = new List<ForjaScript>();
        [NonSerialized] public List<Dictionary<string, object>> triggers = new List<Dictionary<string, object>>();
        readonly Dictionary<string, float> timers = new Dictionary<string, float>();
        bool loaded;

        // ---------- carga ----------
        public void Load()
        {
            loaded = true; triggers.Clear();
            try
            {
                var root = ForjaJson.Parse(json) as Dictionary<string, object>;
                var list = root != null && root.ContainsKey("triggers") ? root["triggers"] as List<object> : null;
                if (list != null) foreach (var t in list) if (t is Dictionary<string, object> d) { if (!d.ContainsKey("id")) d["id"] = Guid.NewGuid().ToString("N").Substring(0, 8); triggers.Add(d); }
                if (root != null && root.ContainsKey("vars") && root["vars"] is List<object> vs)
                    foreach (var v in vs) if (v is Dictionary<string, object> vd && vd.ContainsKey("name")) ForjaVM.ObjVars(gameObject)[ForjaVM.Str(vd["name"])] = vd.ContainsKey("value") ? vd["value"] : 0.0;
            }
            catch (Exception e) { Debug.LogError("[Forja] Los bloques de " + name + " están dañados: " + e.Message, this); }
        }
        public string Save()
        {
            var root = new Dictionary<string, object> { { "triggers", new List<object>(triggers) } };
            json = ForjaJson.Write(root); return json;
        }

        void Awake() { if (!loaded) Load(); All.Add(this); }
        void OnEnable() { if (!All.Contains(this)) All.Add(this); }
        void OnDisable() { All.Remove(this); }
        void Start() { Fire("start", null, null); }
        void OnDestroy()
        {
            All.Remove(this);
            foreach (var t in triggers) if (!Off(t) && ForjaVM.Str(Get(t, "trig")) == "destroy") { try { ForjaVM.CallNow(this, t, new object[0], gameObject); } catch (Exception e) { Debug.LogError("[Forja] " + e.Message); } }
        }

        void Update()
        {
            if (triggers.Count == 0) return;
            foreach (var t in triggers.ToArray())
            {
                if (Off(t)) continue;
                string trig = ForjaVM.Str(Get(t, "trig")), key = ForjaVM.Str(Get(t, "key"));
                switch (trig)
                {
                    case "update": RunOnce(t, null); break;
                    case "keydown": if (ForjaInput.Down(key)) Run(t, null); break;
                    case "keyup": if (ForjaInput.Up(key)) Run(t, null); break;
                    case "keyhold": if (ForjaInput.Held(key)) RunOnce(t, null); break;
                    case "keynothold": if (!ForjaInput.Held(key)) RunOnce(t, null); break;
                    case "every":
                        {
                            string id = ForjaVM.Str(Get(t, "id")); float s = Mathf.Max(0.02f, (float)ForjaVM.Num(Get(t, "sec") ?? 1.0));
                            float acc; timers.TryGetValue(id, out acc); acc += Time.deltaTime;
                            if (acc >= s) { acc -= s; Run(t, null); }
                            timers[id] = acc; break;
                        }
                }
            }
        }

        // ---------- choques (2D y 3D) ----------
        void OnCollisionEnter(Collision c) { Touch("touch", c.gameObject); }
        void OnCollisionExit(Collision c) { Touch("untouch", c.gameObject); }
        void OnTriggerEnter(Collider c) { Touch("touch", c.gameObject); }
        void OnTriggerExit(Collider c) { Touch("untouch", c.gameObject); }
        void OnCollisionEnter2D(Collision2D c) { Touch("touch", c.gameObject); }
        void OnCollisionExit2D(Collision2D c) { Touch("untouch", c.gameObject); }
        void OnTriggerEnter2D(Collider2D c) { Touch("touch", c.gameObject); }
        void OnTriggerExit2D(Collider2D c) { Touch("untouch", c.gameObject); }
        void OnMouseDown() { Fire("tap", null, null); }
        void Touch(string trig, GameObject other)
        {
            if (other == null) return;
            var p = new Dictionary<string, object> { { "Colisionador", other } };
            Fire(trig, p, t => { string f = ForjaVM.Str(Get(t, "filter")); return string.IsNullOrEmpty(f) || f == "*" || other.CompareTagSafe(f) || other.name == f; });
        }

        // ---------- ejecutar ----------
        static object Get(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) ? v : null; }
        static bool Off(Dictionary<string, object> t) { var o = Get(t, "off"); return o is bool b && b; }
        public void Fire(string trig, Dictionary<string, object> p, Func<Dictionary<string, object>, bool> test)
        {
            if (!isActiveAndEnabled && trig != "destroy") return;
            foreach (var t in triggers.ToArray())
            {
                if (Off(t) || ForjaVM.Str(Get(t, "trig")) != trig) continue;
                if (test != null && !test(t)) continue;
                Run(t, p);
            }
        }
        public void FireMessage(string msg, object val)
        {
            Fire("broadcast", new Dictionary<string, object> { { "Mensaje", msg }, { "Valor", val ?? 0.0 } }, t => { var m = ForjaVM.Str(Get(t, "msg")); return string.IsNullOrEmpty(m) || m == msg; });
        }
        Coroutine Run(Dictionary<string, object> t, Dictionary<string, object> p)
        {
            var body = Get(t, "body") as List<object>; if (body == null || body.Count == 0) return null;
            var f = new ForjaVM.Frame(this, p);
            return StartCoroutine(ForjaVM.Guarded(ForjaVM.Exec(body, f), this));
        }
        // los que se repiten cada cuadro no se amontonan: si el anterior sigue esperando, no empieza otro
        readonly HashSet<string> busy = new HashSet<string>();
        void RunOnce(Dictionary<string, object> t, Dictionary<string, object> p)
        {
            string id = ForjaVM.Str(Get(t, "id")); if (busy.Contains(id)) return;
            var body = Get(t, "body") as List<object>; if (body == null || body.Count == 0) return;
            busy.Add(id);
            StartCoroutine(Once(id, ForjaVM.Exec(body, new ForjaVM.Frame(this, p))));
        }
        IEnumerator Once(string id, IEnumerator e) { var g = ForjaVM.Guarded(e, this); while (g.MoveNext()) yield return g.Current; busy.Remove(id); }

        // función de bloques ("Función" con nombre) — la usan "Llamar función" y otros objetos
        public Dictionary<string, object> FindFunc(string name)
        {
            foreach (var t in triggers) if (ForjaVM.Str(Get(t, "trig")) == "func" && ForjaVM.Str(Get(t, "fname")) == name && !Off(t)) return t;
            return null;
        }
        public static void Broadcast(string msg, object val = null) { foreach (var s in All.ToArray()) if (s) s.FireMessage(msg, val); }
        // para usar desde tus propios scripts de C#:  GetComponent<ForjaScript>().Llamar("saltar", 3)
        public object Llamar(string funcion, params object[] args)
        {
            var t = FindFunc(funcion); if (t == null) { Debug.LogWarning("[Forja] " + name + " no tiene la función " + funcion, this); return null; }
            return ForjaVM.CallNow(this, t, args, gameObject);
        }
    }

    static class ForjaExt
    {
        public static bool CompareTagSafe(this GameObject g, string tag) { try { return g.CompareTag(tag); } catch { return false; } }
    }
}
