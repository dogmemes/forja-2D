// Forja Bloques para Unity — la ventana para programar con bloques (Window > Forja > Editor de bloques).
using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace Forja.EditorTools
{
    public class ForjaBlockWindow : EditorWindow
    {
        [MenuItem("Window/Forja/Editor de bloques %#k")]
        public static void Open() { var w = GetWindow<ForjaBlockWindow>(); w.titleContent = new GUIContent("Bloques Forja"); w.minSize = new Vector2(620, 360); w.Show(); }
        public static void Open(ForjaScript s) { Open(); Selection.activeGameObject = s.gameObject; }

        ForjaScript script;
        Vector2 scroll, palScroll;
        string cat = "Movimiento";
        List<object> selList; int selIndex = -1; Dictionary<string, object> selTrig;
        struct Zone { public Rect r; public List<object> list; public int index; }
        readonly List<Zone> zones = new List<Zone>(); readonly List<Zone> zonesNext = new List<Zone>();
        Zone hover; bool hasHover;
        class MoveData { public List<object> list; public int index; }
        object pendingDrag; Vector2 pendingPos; static List<object> clip;

        void OnEnable() { Undo.undoRedoPerformed += OnUndo; }
        void OnDisable() { Undo.undoRedoPerformed -= OnUndo; }
        void OnUndo() { if (script) script.Load(); selList = null; selIndex = -1; selTrig = null; Repaint(); }
        void OnSelectionChange() { Repaint(); }
        void OnInspectorUpdate() { if (Application.isPlaying) Repaint(); }

        // ---------- estilos ----------
        static readonly Dictionary<string, GUIStyle> styleCache = new Dictionary<string, GUIStyle>();
        static Texture2D Rounded(Color fill, Color border, int r = 6)
        {
            int n = 24; var t = new Texture2D(n, n, TextureFormat.RGBA32, false) { hideFlags = HideFlags.HideAndDontSave, filterMode = FilterMode.Bilinear };
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++)
                {
                    float dx = Mathf.Max(0, Mathf.Max(r - x - 0.5f, x + 0.5f - (n - r))), dy = Mathf.Max(0, Mathf.Max(r - y - 0.5f, y + 0.5f - (n - r)));
                    float d = Mathf.Sqrt(dx * dx + dy * dy); float a = Mathf.Clamp01(r - d + 0.5f);
                    bool edge = d > r - 1.5f || x == 0 || y == 0 || x == n - 1 || y == n - 1;
                    var c = edge ? border : fill; c.a *= a; t.SetPixel(x, y, c);
                }
            t.Apply(); return t;
        }
        static GUIStyle Box(Color c, bool sel = false, int padV = 4)
        {
            string key = "b" + ColorUtility.ToHtmlStringRGBA(c) + sel + padV;
            GUIStyle s; if (styleCache.TryGetValue(key, out s) && s.normal.background) return s;
            s = new GUIStyle { border = new RectOffset(7, 7, 7, 7), padding = new RectOffset(8, 6, padV, padV), margin = new RectOffset(0, 0, 1, 1) };
            s.normal.background = Rounded(c, sel ? new Color(1f, 0.92f, 0.2f) : c * 0.6f + new Color(0, 0, 0, 0.4f));
            styleCache[key] = s; return s;
        }
        static GUIStyle Pill(Color c) { return Box(c, false, 1); }
        static GUIStyle lbl, lblB, mini, phStyle;
        static void InitStyles()
        {
            if (lbl != null) return;
            lbl = new GUIStyle(EditorStyles.label) { normal = { textColor = Color.white }, fontSize = 12, padding = new RectOffset(2, 2, 3, 2), stretchWidth = false };
            lblB = new GUIStyle(lbl) { fontStyle = FontStyle.Bold };
            mini = new GUIStyle(EditorStyles.miniButton) { fixedWidth = 22, padding = new RectOffset(0, 0, 0, 0) };
            phStyle = new GUIStyle(EditorStyles.label) { normal = { textColor = new Color(1, 1, 1, 0.55f) }, fontStyle = FontStyle.Italic, fontSize = 11 };
        }
        static readonly GUILayoutOption noExpand = GUILayout.ExpandWidth(false);
        static float W(string s, float min = 28, float max = 260) { return Mathf.Clamp(EditorStyles.textField.CalcSize(new GUIContent(s ?? "")).x + 8, min, max); }

        // ---------- dibujar ----------
        void OnGUI()
        {
            InitStyles();
            var go = Selection.activeGameObject; var s = go ? go.GetComponent<ForjaScript>() : null;
            if (s != script) { script = s; selList = null; selIndex = -1; selTrig = null; if (script && (script.triggers == null || script.triggers.Count == 0)) script.Load(); }
            Toolbar(go);
            if (!go) { Center("Selecciona un objeto de la escena (o un prefab) para programarlo con bloques."); return; }
            if (!script)
            {
                GUILayout.Space(20);
                Center(go.name + " todavía no tiene un Script de bloques.");
                GUILayout.BeginHorizontal(); GUILayout.FlexibleSpace();
                if (GUILayout.Button("＋ Añadir Script de bloques", GUILayout.Height(32), GUILayout.Width(240))) { Undo.AddComponent<ForjaScript>(go); GUIUtility.ExitGUI(); }
                GUILayout.FlexibleSpace(); GUILayout.EndHorizontal();
                return;
            }
            if (Event.current.type == EventType.Layout && script.triggers.Count == 0 && !string.IsNullOrEmpty(script.json) && script.json.Length > 20) script.Load();
            GUILayout.BeginHorizontal();
            Palette();
            Canvas();
            GUILayout.EndHorizontal();
        }
        void Center(string m) { GUILayout.FlexibleSpace(); GUILayout.BeginHorizontal(); GUILayout.FlexibleSpace(); GUILayout.Label(m, EditorStyles.wordWrappedLabel, GUILayout.MaxWidth(420)); GUILayout.FlexibleSpace(); GUILayout.EndHorizontal(); GUILayout.FlexibleSpace(); }
        void Toolbar(GameObject go)
        {
            GUILayout.BeginHorizontal(EditorStyles.toolbar);
            GUILayout.Label(go ? "🧩 " + go.name : "Forja", EditorStyles.boldLabel, noExpand);
            GUILayout.FlexibleSpace();
            using (new EditorGUI.DisabledScope(!script))
            {
                if (GUILayout.Button("＋ Disparador", EditorStyles.toolbarDropDown, noExpand)) TriggerMenu();
                if (GUILayout.Button("Ver C#", EditorStyles.toolbarButton, noExpand)) ForjaCodeWindow.Show(script);
                if (GUILayout.Button("Copiar todo", EditorStyles.toolbarButton, noExpand)) { EditorGUIUtility.systemCopyBuffer = script.Save(); ShowNotification(new GUIContent("Bloques copiados")); }
                if (GUILayout.Button("Pegar desde Forja", EditorStyles.toolbarButton, noExpand)) PasteFromForja();
            }
            if (GUILayout.Button("?", EditorStyles.toolbarButton, noExpand)) EditorUtility.DisplayDialog("Forja Bloques", "1. Añade un disparador (por ejemplo \"Al empezar\" o \"Cada cuadro\").\n2. Arrastra bloques desde la izquierda (o haz clic en uno: se pone debajo del bloque elegido).\n3. Toca los huecos de colores para cambiar los valores; la flechita ▾ cambia el tipo de valor.\n4. Dale a Play en Unity.\n\nSaltar y Empujar necesitan un Rigidbody (3D) o Rigidbody2D (2D). Los sonidos y objetos a crear se ponen en las listas del componente.\n\"Ver C#\" te muestra el mismo programa escrito en C# de Unity.", "Entendido");
            GUILayout.EndHorizontal();
        }
        void Palette()
        {
            GUILayout.BeginVertical(GUILayout.Width(210));
            palScroll = GUILayout.BeginScrollView(palScroll);
            foreach (var c in ForjaCatalog.Cats)
            {
                var col = ForjaCatalog.CatColor[c];
                var prev = GUI.backgroundColor; GUI.backgroundColor = cat == c ? col : Color.Lerp(col, Color.gray, 0.6f);
                if (GUILayout.Button(c, GUILayout.Height(22))) cat = c;
                GUI.backgroundColor = prev;
                if (cat != c) continue;
                foreach (var b in ForjaCatalog.Blocks)
                {
                    if (b.cat != c) continue;
                    GUILayout.Label(new GUIContent("  " + b.label, b.tip ?? "Arrástralo al programa o haz clic para ponerlo debajo del bloque elegido"), new GUIStyle(lblB) { stretchWidth = true }, GUILayout.Height(24));
                    var r = GUILayoutUtility.GetLastRect();
                    if (Event.current.type == EventType.Repaint) { var rr = new Rect(r.x, r.y + 1, r.width, r.height - 2); GUI.Box(rr, GUIContent.none, Box(col)); GUI.Label(rr, new GUIContent("  " + b.label, b.tip), lblB); }
                    var e = Event.current;
                    if (e.type == EventType.MouseDown && r.Contains(e.mousePosition) && e.button == 0) { pendingDrag = b; pendingPos = e.mousePosition; e.Use(); }
                    else if (e.type == EventType.MouseDrag && pendingDrag == b && (e.mousePosition - pendingPos).magnitude > 5) { StartDrag("forjaNew", b.make(), b.label); e.Use(); }
                    else if (e.type == EventType.MouseUp && pendingDrag == b && r.Contains(e.mousePosition)) { pendingDrag = null; InsertNew(b.make()); e.Use(); GUIUtility.ExitGUI(); }
                }
                GUILayout.Space(6);
            }
            GUILayout.EndScrollView();
            GUILayout.EndVertical();
        }
        void StartDrag(string kind, object data, string title)
        {
            pendingDrag = null; DragAndDrop.PrepareStartDrag(); DragAndDrop.objectReferences = new UnityEngine.Object[0]; DragAndDrop.SetGenericData(kind, data); DragAndDrop.StartDrag(title);
        }
        void Canvas()
        {
            var e = Event.current;
            if (e.type == EventType.Repaint) zonesNext.Clear();
            GUILayout.BeginVertical();
            scroll = GUILayout.BeginScrollView(scroll, false, false, GUILayout.ExpandWidth(true), GUILayout.ExpandHeight(true));
            EditorGUI.BeginChangeCheck();
            if (script.triggers.Count == 0) { GUILayout.Space(30); GUILayout.Label("Este objeto aún no hace nada. Toca \"＋ Disparador\" arriba (por ejemplo \"Al empezar\").", EditorStyles.wordWrappedLabel); if (GUILayout.Button("＋ Al empezar", GUILayout.Width(160))) { AddTrigger("start"); GUIUtility.ExitGUI(); } }
            for (int i = 0; i < script.triggers.Count; i++) { DrawTrigger(i); GUILayout.Space(10); }
            GUILayout.Space(120);
            if (EditorGUI.EndChangeCheck()) Changed();
            // arrastrar y soltar
            if (e.type == EventType.DragUpdated || e.type == EventType.DragPerform)
            {
                var dNew = DragAndDrop.GetGenericData("forjaNew") as Dictionary<string, object>; var dMove = DragAndDrop.GetGenericData("forjaMove") as MoveData;
                if (dNew != null || dMove != null)
                {
                    hasHover = FindZone(e.mousePosition, out hover);
                    DragAndDrop.visualMode = hasHover ? (dMove != null ? DragAndDropVisualMode.Move : DragAndDropVisualMode.Copy) : DragAndDropVisualMode.Rejected;
                    if (e.type == EventType.DragPerform && hasHover)
                    {
                        DragAndDrop.AcceptDrag(); Undo.RecordObject(script, "Bloques");
                        if (dNew != null) { hover.list.Insert(hover.index, ForjaJson.Clone(dNew)); Select(hover.list, hover.index); }
                        else
                        {
                            var node = dMove.list[dMove.index];
                            if (!(node is Dictionary<string, object> nd && Contains(nd, hover.list)))
                            {
                                int to = hover.index; dMove.list.RemoveAt(dMove.index); if (dMove.list == hover.list && dMove.index < to) to--;
                                hover.list.Insert(to, node); Select(hover.list, to);
                            }
                        }
                        hasHover = false; Changed(); e.Use(); GUIUtility.ExitGUI();
                    }
                    e.Use(); Repaint();
                }
            }
            if (e.type == EventType.DragExited) { hasHover = false; Repaint(); }
            if (e.type == EventType.Repaint && hasHover && DragAndDrop.visualMode != DragAndDropVisualMode.Rejected && (DragAndDrop.GetGenericData("forjaNew") != null || DragAndDrop.GetGenericData("forjaMove") != null))
                EditorGUI.DrawRect(new Rect(hover.r.x, hover.r.center.y - 2, Mathf.Max(120, hover.r.width), 4), new Color(1f, 0.85f, 0.1f));
            if (e.type == EventType.MouseDown && e.button == 0) { selList = null; selIndex = -1; selTrig = null; GUI.FocusControl(null); Repaint(); }
            GUILayout.EndScrollView();
            GUILayout.EndVertical();
            if (e.type == EventType.Repaint) { zones.Clear(); zones.AddRange(zonesNext); }
            if (e.type == EventType.MouseUp) pendingDrag = null;
        }
        static bool Contains(Dictionary<string, object> node, List<object> list)
        {
            foreach (var v in node.Values)
            {
                if (ReferenceEquals(v, list)) return true;
                if (v is List<object> l) foreach (var x in l) { if (ReferenceEquals(x, list)) return true; if (x is Dictionary<string, object> d && Contains(d, list)) return true; }
                if (v is Dictionary<string, object> d2 && Contains(d2, list)) return true;
            }
            return false;
        }
        bool FindZone(Vector2 m, out Zone z)
        {
            z = default(Zone); float best = 1e9f; bool ok = false;
            foreach (var c in zones)
            {
                if (m.x < c.r.x - 20 || m.x > c.r.x + Mathf.Max(c.r.width, 200) + 40) continue;
                float d = Mathf.Abs(m.y - c.r.center.y); if (d < best && d < 40) { best = d; z = c; ok = true; }
            }
            return ok;
        }
        void AddZone(Rect r, List<object> list, int index) { if (Event.current.type == EventType.Repaint) zonesNext.Add(new Zone { r = r, list = list, index = index }); }

        void DrawTrigger(int i)
        {
            var t = script.triggers[i]; string trig = ForjaVM.Str(G(t, "trig")); bool off = G(t, "off") is bool b && b;
            var col = ForjaCatalog.CatColor["Eventos"]; if (off) col = Color.gray;
            GUILayout.BeginVertical(Box(col, selTrig == t), noExpand);
            GUILayout.BeginHorizontal();
            GUILayout.Label("⚡ " + ForjaCatalog.TrigTitle(trig), lblB, noExpand);
            switch (trig)
            {
                case "keydown": case "keyup": case "keyhold": case "keynothold": KeyPopup(t, "key"); break;
                case "touch": case "untouch": GUILayout.Label("con etiqueta o nombre", lbl, noExpand); t["filter"] = EditorGUILayout.TextField(ForjaVM.Str(G(t, "filter")), GUILayout.Width(W(ForjaVM.Str(G(t, "filter")), 60))); GUILayout.Label("(vacío = cualquiera) · el otro es  \"El otro\"", lbl, noExpand); break;
                case "every": t["sec"] = (double)EditorGUILayout.FloatField((float)ForjaVM.Num(G(t, "sec") ?? 1.0), GUILayout.Width(44)); GUILayout.Label("segundos", lbl, noExpand); break;
                case "broadcast": t["msg"] = EditorGUILayout.TextField(ForjaVM.Str(G(t, "msg")), GUILayout.Width(W(ForjaVM.Str(G(t, "msg")), 80))); break;
                case "func": GUILayout.Label("llamada", lbl, noExpand); t["fname"] = EditorGUILayout.TextField(ForjaVM.Str(G(t, "fname")), GUILayout.Width(W(ForjaVM.Str(G(t, "fname")), 80))); GUILayout.Label("(recibe Valor, Valor 2, Valor 3)", lbl, noExpand); break;
            }
            if (off) GUILayout.Label("(apagado)", lbl, noExpand);
            GUILayout.Space(8);
            if (GUILayout.Button("⋯", mini)) TrigMenu(i);
            GUILayout.EndHorizontal();
            var hr = GUILayoutUtility.GetLastRect();
            var e = Event.current;
            if (e.type == EventType.MouseDown && e.button == 0 && hr.Contains(e.mousePosition)) { selTrig = t; selList = null; selIndex = -1; e.Use(); Repaint(); }
            var body = G(t, "body") as List<object>; if (body == null) t["body"] = body = new List<object>();
            GUILayout.BeginHorizontal(); GUILayout.Space(14); GUILayout.BeginVertical(); DrawList(body); GUILayout.EndVertical(); GUILayout.EndHorizontal();
            GUILayout.EndVertical();
        }
        void DrawList(List<object> list)
        {
            if (list.Count == 0)
            {
                GUILayout.Label("  ⤷ arrastra bloques aquí", phStyle, GUILayout.Height(20), GUILayout.Width(200));
                var r = GUILayoutUtility.GetLastRect(); AddZone(r, list, 0);
                var e = Event.current; if (e.type == EventType.MouseDown && e.button == 0 && r.Contains(e.mousePosition)) { selList = list; selIndex = -1; selTrig = null; e.Use(); Repaint(); }
                return;
            }
            for (int i = 0; i < list.Count; i++)
            {
                DrawStmt(list, i);
                var r = GUILayoutUtility.GetLastRect();
                if (i == 0) AddZone(new Rect(r.x, r.y - 6, r.width, 8), list, 0);
                AddZone(new Rect(r.x, r.yMax - 3, r.width, 8), list, i + 1);
            }
        }
        void DrawStmt(List<object> list, int i)
        {
            var n = list[i] as Dictionary<string, object>;
            if (n == null) { GUILayout.Label("?", lbl); return; }
            bool off = G(n, "off") is bool b && b;
            var col = off ? Color.gray : ForjaCatalog.CatColor[ForjaCatalog.CatOf(n)];
            bool sel = selList == list && selIndex == i;
            GUILayout.BeginVertical(Box(col, sel), noExpand);
            string t = ForjaVM.Str(G(n, "t"));
            if (t == "if") DrawIf(list, i, n);
            else
            {
                GUILayout.BeginHorizontal();
                Grip(list, i);
                DrawTemplate(n, ForjaCatalog.TemplateOf(n));
                GUILayout.Space(6);
                if (GUILayout.Button("⋯", mini)) StmtMenu(list, i);
                GUILayout.EndHorizontal();
                HeaderEvents(list, i);
                if (ForjaCatalog.IsContainer(n))
                {
                    var body = G(n, "body") as List<object>; if (body == null) n["body"] = body = new List<object>();
                    GUILayout.BeginHorizontal(); GUILayout.Space(14); GUILayout.BeginVertical(); DrawList(body); GUILayout.EndVertical(); GUILayout.EndHorizontal();
                }
            }
            GUILayout.EndVertical();
        }
        void DrawIf(List<object> list, int i, Dictionary<string, object> n)
        {
            var brs = G(n, "branches") as List<object>; if (brs == null) n["branches"] = brs = new List<object> { ForjaCatalog.D("cond", ForjaCatalog.Bool(true), "body", new List<object>()) };
            for (int k = 0; k < brs.Count; k++)
            {
                var br = brs[k] as Dictionary<string, object>; if (br == null) continue;
                GUILayout.BeginHorizontal();
                if (k == 0) Grip(list, i);
                if (br.ContainsKey("cond")) { GUILayout.Label(k == 0 ? "Si" : "Si no, si", lblB, noExpand); Slot(() => G(br, "cond") as Dictionary<string, object>, v => br["cond"] = v); GUILayout.Label("entonces", lbl, noExpand); }
                else GUILayout.Label("Si no", lblB, noExpand);
                GUILayout.Space(6);
                if (k == 0)
                {
                    if (GUILayout.Button("⋯", mini)) StmtMenu(list, i);
                }
                else if (GUILayout.Button("✕", mini)) { int kk = k; Undo.RecordObject(script, "Bloques"); brs.RemoveAt(kk); Changed(); GUIUtility.ExitGUI(); }
                GUILayout.EndHorizontal();
                if (k == 0) HeaderEvents(list, i);
                var body = G(br, "body") as List<object>; if (body == null) br["body"] = body = new List<object>();
                GUILayout.BeginHorizontal(); GUILayout.Space(14); GUILayout.BeginVertical(); DrawList(body); GUILayout.EndVertical(); GUILayout.EndHorizontal();
            }
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("+ si no, si…", EditorStyles.miniButton, noExpand)) { Undo.RecordObject(script, "Bloques"); int at = brs.Count; if (at > 0 && !(brs[at - 1] as Dictionary<string, object>).ContainsKey("cond")) at--; brs.Insert(at, ForjaCatalog.D("cond", ForjaCatalog.Bool(true), "body", new List<object>())); Changed(); GUIUtility.ExitGUI(); }
            bool hasElse = brs.Count > 0 && !(brs[brs.Count - 1] as Dictionary<string, object>).ContainsKey("cond");
            if (!hasElse && GUILayout.Button("+ si no", EditorStyles.miniButton, noExpand)) { Undo.RecordObject(script, "Bloques"); brs.Add(ForjaCatalog.D("body", new List<object>())); Changed(); GUIUtility.ExitGUI(); }
            GUILayout.EndHorizontal();
        }
        void Grip(List<object> list, int i) { GUILayout.Label("⋮⋮", lbl, GUILayout.Width(14)); }
        void HeaderEvents(List<object> list, int i)
        {
            var r = GUILayoutUtility.GetLastRect(); var e = Event.current;
            if (e.type == EventType.MouseDown && e.button == 0 && r.Contains(e.mousePosition)) { Select(list, i); pendingDrag = new MoveData { list = list, index = i }; pendingPos = e.mousePosition; e.Use(); Repaint(); }
            else if (e.type == EventType.MouseDrag && pendingDrag is MoveData md && md.list == list && md.index == i && (e.mousePosition - pendingPos).magnitude > 6) { StartDrag("forjaMove", md, "mover bloque"); e.Use(); }
            else if (e.type == EventType.ContextClick && r.Contains(e.mousePosition)) { StmtMenu(list, i); e.Use(); }
        }
        void Select(List<object> list, int i) { selList = list; selIndex = i; selTrig = null; }

        // ---------- plantillas: texto + huecos ----------
        static readonly Dictionary<string, List<string>> tplCache = new Dictionary<string, List<string>>();
        static List<string> Tokens(string tpl)
        {
            List<string> r; if (tplCache.TryGetValue(tpl, out r)) return r;
            r = new List<string>(); int i = 0;
            while (i < tpl.Length) { int a = tpl.IndexOf('{', i); if (a < 0) { r.Add(tpl.Substring(i)); break; } if (a > i) r.Add(tpl.Substring(i, a - i)); int b = tpl.IndexOf('}', a); r.Add(tpl.Substring(a, b - a + 1)); i = b + 1; }
            tplCache[tpl] = r; return r;
        }
        void DrawTemplate(Dictionary<string, object> n, string tpl)
        {
            foreach (var tok in Tokens(tpl))
            {
                if (!tok.StartsWith("{")) { var tx = tok.Trim(); if (tx.Length > 0) GUILayout.Label(tx, lbl, noExpand); continue; }
                string inner = tok.Substring(1, tok.Length - 2); string kind = "", key = inner; int c = inner.IndexOf(':'); if (c >= 0) { kind = inner.Substring(0, c); key = inner.Substring(c + 1); }
                if (key.Length >= 2 && key[0] == 'a' && char.IsDigit(key[1]) && kind != "prefab" && kind != "sound") { int idx = int.Parse(key.Substring(1)); ArgSlot(n, idx); continue; }
                switch (kind)
                {
                    case "": if (key == "target") Slot(() => G(n, "target") as Dictionary<string, object>, v => n["target"] = v); break;
                    case "e": Slot(() => G(n, key) as Dictionary<string, object>, v => n[key] = v); break;
                    case "s":
                        if (key == "vprop") { string p = ForjaVM.Str(G(n, "prop")); string vn = p.StartsWith("Var.") ? p.Substring(4) : p; vn = EditorGUILayout.TextField(vn, GUILayout.Width(W(vn, 50))); n["prop"] = "Var." + vn; }
                        else { string v = ForjaVM.Str(G(n, key)); n[key] = EditorGUILayout.TextField(v, GUILayout.Width(W(v, 50))); }
                        break;
                    case "op": { int ix = Array.IndexOf(ForjaCatalog.Ops, ForjaVM.Str(G(n, key))); if (ix < 0) ix = 0; ix = EditorGUILayout.Popup(ix, ForjaCatalog.OpNames, GUILayout.Width(44)); n[key] = ForjaCatalog.Ops[ix]; break; }
                    case "prop": PropPopup(n, key); break;
                    case "var": case "gvar": { var tg = G(n, key) as Dictionary<string, object>; if (tg == null) n[key] = tg = ForjaCatalog.D("e", kind, "name", "valor"); string v = ForjaVM.Str(G(tg, "name")); if (kind == "gvar") GUILayout.Label("🌐", lbl, noExpand); tg["name"] = EditorGUILayout.TextField(v, GUILayout.Width(W(v, 60))); break; }
                    case "prefab": case "sound": NamedArg(n, int.Parse(key.Substring(1)), kind); break;
                }
            }
        }
        void ArgSlot(Dictionary<string, object> n, int idx)
        {
            var args = G(n, "args") as List<object>; if (args == null) n["args"] = args = new List<object>();
            while (args.Count <= idx) args.Add(ForjaCatalog.Num(0));
            Slot(() => args[idx] as Dictionary<string, object>, v => args[idx] = v);
        }
        void NamedArg(Dictionary<string, object> n, int idx, string kind)
        {
            var args = G(n, "args") as List<object>; if (args == null) n["args"] = args = new List<object>();
            while (args.Count <= idx) args.Add(ForjaCatalog.Str(""));
            var a = args[idx] as Dictionary<string, object>;
            var names = new List<string>();
            if (kind == "prefab") { foreach (var p in script.prefabs ?? new GameObject[0]) if (p) names.Add(p.name); }
            else foreach (var p in script.sonidos ?? new AudioClip[0]) if (p) names.Add(p.name);
            if (ForjaVM.Str(G(a, "e")) == "str" && names.Count > 0)
            {
                string cur = ForjaVM.Str(G(a, "v")); int ix = names.IndexOf(cur); if (ix < 0) { ix = 0; a["v"] = names[0]; }
                int nx = EditorGUILayout.Popup(ix, names.ToArray(), GUILayout.Width(W(names[ix], 80) + 16)); a["v"] = names[nx];
            }
            else
            {
                Slot(() => args[idx] as Dictionary<string, object>, v => args[idx] = v);
                if (names.Count == 0) GUILayout.Label(kind == "prefab" ? "(pon prefabs en el componente)" : "(pon sonidos en el componente)", phStyle, noExpand);
            }
        }
        void PropPopup(Dictionary<string, object> n, string key)
        {
            string p = ForjaVM.Str(G(n, key)); if (p.StartsWith("GameObject.")) p = "Unity." + p.Substring(11);
            int ix = Array.IndexOf(ForjaCatalog.Props, p); if (ix < 0) ix = 0;
            ix = EditorGUILayout.Popup(ix, ForjaCatalog.PropNames, GUILayout.Width(W(ForjaCatalog.PropNames[ix], 70) + 16)); n[key] = ForjaCatalog.Props[ix];
        }
        void KeyPopup(Dictionary<string, object> n, string key)
        {
            string k = ForjaVM.Str(G(n, key)); if (k == "") k = "Space";
            int ix = Array.IndexOf(ForjaInput.KeyList, k); var names = Array.ConvertAll(ForjaInput.KeyList, ForjaInput.Pretty);
            if (ix < 0) { GUILayout.Label(k, lbl, noExpand); ix = 0; return; }
            ix = EditorGUILayout.Popup(ix, names, GUILayout.Width(W(names[ix], 60) + 16)); n[key] = ForjaInput.KeyList[ix];
        }

        // ---------- huecos de valores ----------
        void Slot(Func<Dictionary<string, object>> get, Action<Dictionary<string, object>> set)
        {
            var v = get(); if (v == null) { v = ForjaCatalog.Num(0); set(v); }
            string k = ForjaVM.Str(G(v, "e"));
            Color pc = k == "num" || k == "str" || k == "bool" || k == "color" ? new Color(0.97f, 0.97f, 0.97f) : (k == "var" || k == "gvar") ? new Color(1f, 0.62f, 0.35f) : (k == "self" || k == "param" || k == "player" || k == "obj" || k == "findTag") ? new Color(0.75f, 0.6f, 1f) : (k == "cmp" || k == "and" || k == "or" || k == "not" || k == "keyDown" || k == "keyPressed" || k == "exists" || k == "chance" || k == "isTeam") ? new Color(0.45f, 0.85f, 0.5f) : new Color(0.45f, 0.75f, 1f);
            GUILayout.BeginHorizontal(Pill(pc), noExpand);
            var dark = new GUIStyle(lbl) { normal = { textColor = new Color(0.12f, 0.12f, 0.15f) } };
            switch (k)
            {
                case "num": v["v"] = EditorGUILayout.DoubleField(ForjaVM.Num(G(v, "v")), GUILayout.Width(W(ForjaVM.Str(G(v, "v")), 34, 90))); break;
                case "str": { string s = ForjaVM.Str(G(v, "v")); GUILayout.Label("\"", dark, noExpand); v["v"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 40))); GUILayout.Label("\"", dark, noExpand); break; }
                case "bool": { bool bv = ForjaVM.Truth(G(v, "v")); int ix = EditorGUILayout.Popup(bv ? 0 : 1, new[] { "verdadero", "falso" }, GUILayout.Width(78)); v["v"] = ix == 0; break; }
                case "color": { Color c; ColorUtility.TryParseHtmlString(ForjaVM.Str(G(v, "v")), out c); c = EditorGUILayout.ColorField(GUIContent.none, c, false, false, false, GUILayout.Width(44)); v["v"] = "#" + ColorUtility.ToHtmlStringRGB(c); break; }
                case "var": { string s = ForjaVM.Str(G(v, "name")); v["name"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); break; }
                case "gvar": { string s = ForjaVM.Str(G(v, "name")); GUILayout.Label("🌐", dark, noExpand); v["name"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); break; }
                case "self": GUILayout.Label("Yo", dark, noExpand); break;
                case "player": GUILayout.Label("Jugador", dark, noExpand); break;
                case "param": { string s = ForjaVM.Str(G(v, "name")); int ix = Array.IndexOf(ForjaCatalog.Params, s); if (ix < 0) ix = 0; var shown = new[] { "El otro (choque)", "Mensaje", "Valor", "Valor 2", "Valor 3", "Quién llama" }; ix = EditorGUILayout.Popup(ix, shown, GUILayout.Width(W(shown[ix], 60) + 16)); v["name"] = ForjaCatalog.Params[ix]; break; }
                case "obj": { string s = ForjaVM.Str(G(v, "name")); GUILayout.Label("Objeto", dark, noExpand); v["name"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); break; }
                case "findTag": { string s = ForjaVM.Str(G(v, "tag")); GUILayout.Label("con etiqueta", dark, noExpand); v["tag"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); break; }
                case "prop":
                    {
                        Slot(() => G(v, "target") as Dictionary<string, object>, x => v["target"] = x);
                        string p = ForjaVM.Str(G(v, "prop"));
                        if (p.StartsWith("Var.")) { GUILayout.Label("variable", dark, noExpand); string vn = p.Substring(4); vn = EditorGUILayout.TextField(vn, GUILayout.Width(W(vn, 50))); v["prop"] = "Var." + vn; }
                        else { GUILayout.Label("·", dark, noExpand); PropPopup(v, "prop"); }
                        break;
                    }
                case "arith": case "cmp":
                    {
                        Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x);
                        var ops = k == "arith" ? ForjaCatalog.ArithOps : ForjaCatalog.CmpOps; string op = ForjaVM.Str(G(v, "op")); if (op == "*") op = "×"; if (op == "/") op = "÷"; if (op == "==") op = "="; if (op == "!=") op = "≠"; if (op == ">=") op = "≥"; if (op == "<=") op = "≤";
                        int ix = Array.IndexOf(ops, op); if (ix < 0) ix = 0; ix = EditorGUILayout.Popup(ix, ops, GUILayout.Width(34)); v["op"] = ops[ix];
                        Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                    }
                case "mod": Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("resto de dividir por", dark, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                case "and": case "or": Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label(k == "and" ? "y" : "o", new GUIStyle(dark) { fontStyle = FontStyle.Bold }, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                case "not": GUILayout.Label("no", new GUIStyle(dark) { fontStyle = FontStyle.Bold }, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); break;
                case "rand": GUILayout.Label("al azar de", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("a", dark, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                case "math": { int ix = Array.IndexOf(ForjaCatalog.MathFns, ForjaVM.Str(G(v, "fn"))); if (ix < 0) ix = 0; var nm = new[] { "redondear", "hacia abajo", "hacia arriba", "valor absoluto", "raíz", "seno", "coseno", "tangente", "signo", "negativo" }; ix = EditorGUILayout.Popup(ix, nm, GUILayout.Width(W(nm[ix], 60) + 16)); v["fn"] = ForjaCatalog.MathFns[ix]; Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); break; }
                case "math2": { int ix = Array.IndexOf(ForjaCatalog.Math2Fns, ForjaVM.Str(G(v, "fn"))); if (ix < 0) ix = 0; var nm = new[] { "mínimo", "máximo", "potencia", "ángulo (atan2)", "hipotenusa" }; ix = EditorGUILayout.Popup(ix, nm, GUILayout.Width(W(nm[ix], 60) + 16)); v["fn"] = ForjaCatalog.Math2Fns[ix]; Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break; }
                case "clamp": GUILayout.Label("limitar", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("entre", dark, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); GUILayout.Label("y", dark, noExpand); Slot(() => G(v, "c") as Dictionary<string, object>, x => v["c"] = x); break;
                case "cond": GUILayout.Label("si", dark, noExpand); Slot(() => G(v, "c") as Dictionary<string, object>, x => v["c"] = x); GUILayout.Label("entonces", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("si no", dark, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                case "keyDown": case "keyPressed": GUILayout.Label(k == "keyDown" ? "¿tecla" : "¿recién pulsó", dark, noExpand); KeyPopup(v, "key"); GUILayout.Label("?", dark, noExpand); break;
                case "exists": GUILayout.Label("¿existe", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("?", dark, noExpand); break;
                case "isTeam": { Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("¿tiene etiqueta", dark, noExpand); string s = ForjaVM.Str(G(v, "team")); v["team"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); GUILayout.Label("?", dark, noExpand); break; }
                case "chance": Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("% de probabilidad", dark, noExpand); break;
                case "axis": { var ax = new[] { "Horizontal", "Vertical" }; int ix = Array.IndexOf(ax, ForjaVM.Str(G(v, "name"))); if (ix < 0) ix = 0; GUILayout.Label("eje", dark, noExpand); ix = EditorGUILayout.Popup(ix, ax, GUILayout.Width(84)); v["name"] = ax[ix]; break; }
                case "sysprop": { int ix = Array.IndexOf(ForjaCatalog.SysProps, ForjaVM.Str(G(v, "prop"))); if (ix < 0) ix = 0; ix = EditorGUILayout.Popup(ix, ForjaCatalog.SysPropNames, GUILayout.Width(W(ForjaCatalog.SysPropNames[ix], 60) + 16)); v["prop"] = ForjaCatalog.SysProps[ix]; break; }
                case "dist": GUILayout.Label("distancia de", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); GUILayout.Label("a", dark, noExpand); Slot(() => G(v, "b") as Dictionary<string, object>, x => v["b"] = x); break;
                case "callf": { string s = ForjaVM.Str(G(v, "name")); GUILayout.Label("función", dark, noExpand); v["name"] = EditorGUILayout.TextField(s, GUILayout.Width(W(s, 50))); GUILayout.Label("de", dark, noExpand); Slot(() => G(v, "target") as Dictionary<string, object>, x => v["target"] = x); break; }
                case "toStr": GUILayout.Label("texto de", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); break;
                case "toNum": GUILayout.Label("número de", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); break;
                case "len": GUILayout.Label("largo de", dark, noExpand); Slot(() => G(v, "a") as Dictionary<string, object>, x => v["a"] = x); break;
                default: GUILayout.Label("(" + k + ")", dark, noExpand); break;
            }
            if (GUILayout.Button("▾", new GUIStyle(EditorStyles.miniLabel) { normal = { textColor = new Color(0.1f, 0.1f, 0.2f) }, fontStyle = FontStyle.Bold }, GUILayout.Width(12))) ExprMenu(set, v);
            GUILayout.EndHorizontal();
        }
        void ExprMenu(Action<Dictionary<string, object>> set, Dictionary<string, object> cur)
        {
            var m = new GenericMenu(); var s = script;
            foreach (var kv in ForjaCatalog.ExprKinds)
            {
                string k = kv[0];
                m.AddItem(new GUIContent(kv[1]), false, () => { if (!s) return; Undo.RecordObject(s, "Bloques"); var nv = ForjaCatalog.NewExpr(k);
                    // si el nuevo valor tiene un hueco "a", se guarda ahí el valor de antes (así no se pierde)
                    if (nv.ContainsKey("a") && cur != null && k != "dist" && k != "exists") nv["a"] = cur;
                    set(nv); Changed(); Repaint(); });
            }
            m.AddSeparator(""); m.AddItem(new GUIContent("Copiar valor"), false, () => EditorGUIUtility.systemCopyBuffer = ForjaJson.Write(cur));
            m.AddItem(new GUIContent("Pegar valor"), false, () => { try { var d = ForjaJson.Parse(EditorGUIUtility.systemCopyBuffer) as Dictionary<string, object>; if (d != null && d.ContainsKey("e")) { Undo.RecordObject(s, "Bloques"); set(d); Changed(); } } catch (Exception) { } });
            m.ShowAsContext();
        }

        // ---------- menús ----------
        void StmtMenu(List<object> list, int i)
        {
            var m = new GenericMenu(); var n = list[i] as Dictionary<string, object>;
            m.AddItem(new GUIContent("Duplicar"), false, () => { Undo.RecordObject(script, "Bloques"); list.Insert(i + 1, ForjaJson.Clone(n)); Changed(); });
            m.AddItem(new GUIContent("Copiar"), false, () => { clip = new List<object> { ForjaJson.Clone(n) }; EditorGUIUtility.systemCopyBuffer = ForjaJson.Write(n); });
            if (clip != null) m.AddItem(new GUIContent("Pegar debajo"), false, () => { Undo.RecordObject(script, "Bloques"); foreach (var c in clip) list.Insert(i + 1, ForjaJson.Clone(c)); Changed(); });
            m.AddSeparator("");
            if (i > 0) m.AddItem(new GUIContent("Subir"), false, () => { Undo.RecordObject(script, "Bloques"); list.RemoveAt(i); list.Insert(i - 1, n); Select(list, i - 1); Changed(); });
            if (i < list.Count - 1) m.AddItem(new GUIContent("Bajar"), false, () => { Undo.RecordObject(script, "Bloques"); list.RemoveAt(i); list.Insert(i + 1, n); Select(list, i + 1); Changed(); });
            bool off = G(n, "off") is bool b && b;
            m.AddItem(new GUIContent(off ? "Activar bloque" : "Desactivar bloque (no se ejecuta)"), false, () => { Undo.RecordObject(script, "Bloques"); n["off"] = !off; Changed(); });
            if (ForjaVM.Str(G(n, "t")) == "while") { bool nw = G(n, "noWait") is bool x && x; m.AddItem(new GUIContent("Sin esperar entre vueltas"), nw, () => { Undo.RecordObject(script, "Bloques"); n["noWait"] = !nw; Changed(); }); }
            m.AddSeparator("");
            m.AddItem(new GUIContent("Borrar"), false, () => { Undo.RecordObject(script, "Bloques"); list.RemoveAt(i); selList = null; selIndex = -1; Changed(); });
            m.ShowAsContext();
        }
        void TrigMenu(int i)
        {
            var m = new GenericMenu(); var t = script.triggers[i]; bool off = G(t, "off") is bool b && b;
            m.AddItem(new GUIContent(off ? "Encender" : "Apagar"), false, () => { Undo.RecordObject(script, "Bloques"); t["off"] = !off; Changed(); });
            m.AddItem(new GUIContent("Duplicar"), false, () => { Undo.RecordObject(script, "Bloques"); var c = ForjaJson.Clone(t) as Dictionary<string, object>; c["id"] = Guid.NewGuid().ToString("N").Substring(0, 8); script.triggers.Insert(i + 1, c); Changed(); });
            m.AddItem(new GUIContent("Copiar"), false, () => EditorGUIUtility.systemCopyBuffer = ForjaJson.Write(t));
            if (i > 0) m.AddItem(new GUIContent("Subir"), false, () => { Undo.RecordObject(script, "Bloques"); script.triggers.RemoveAt(i); script.triggers.Insert(i - 1, t); Changed(); });
            if (i < script.triggers.Count - 1) m.AddItem(new GUIContent("Bajar"), false, () => { Undo.RecordObject(script, "Bloques"); script.triggers.RemoveAt(i); script.triggers.Insert(i + 1, t); Changed(); });
            m.AddSeparator("");
            m.AddItem(new GUIContent("Borrar disparador"), false, () => { if (!EditorUtility.DisplayDialog("Borrar", "¿Borrar \"" + ForjaCatalog.TrigTitle(ForjaVM.Str(G(t, "trig"))) + "\" con todos sus bloques?", "Borrar", "Cancelar")) return; Undo.RecordObject(script, "Bloques"); script.triggers.RemoveAt(i); selTrig = null; Changed(); });
            m.ShowAsContext();
        }
        void TriggerMenu()
        {
            var m = new GenericMenu();
            foreach (var t in ForjaCatalog.Triggers) { string k = t[0]; m.AddItem(new GUIContent(t[1]), false, () => AddTrigger(k)); }
            m.ShowAsContext();
        }
        void AddTrigger(string k)
        {
            if (!script) return; Undo.RecordObject(script, "Bloques");
            var t = ForjaCatalog.D("id", Guid.NewGuid().ToString("N").Substring(0, 8), "trig", k, "body", new List<object>());
            if (k.StartsWith("key")) t["key"] = "Space"; if (k == "every") t["sec"] = 1.0; if (k == "func") t["fname"] = "miFuncion"; if (k == "broadcast") t["msg"] = "empezar"; if (k == "touch" || k == "untouch") t["filter"] = "";
            script.triggers.Add(t); selTrig = t; selList = t["body"] as List<object>; selIndex = -1; Changed();
            scroll.y = 1e6f;
        }
        void InsertNew(Dictionary<string, object> node)
        {
            if (!script) return;
            Undo.RecordObject(script, "Bloques");
            if (selList != null) { int at = Mathf.Clamp(selIndex + 1, 0, selList.Count); selList.Insert(at, node); Select(selList, at); }
            else
            {
                var t = selTrig ?? (script.triggers.Count > 0 ? script.triggers[script.triggers.Count - 1] : null);
                if (t == null) { AddTrigger("start"); t = script.triggers[script.triggers.Count - 1]; }
                var body = G(t, "body") as List<object>; if (body == null) t["body"] = body = new List<object>();
                body.Add(node); Select(body, body.Count - 1);
            }
            Changed(); Repaint();
        }
        void PasteFromForja()
        {
            object data; try { data = ForjaJson.Parse(EditorGUIUtility.systemCopyBuffer); } catch (Exception e) { EditorUtility.DisplayDialog("Pegar desde Forja", "En el portapapeles no hay bloques de Forja.\n\nEn Forja 2D abre un script y usa Ajustes > \"Copiar para Unity\".\n\n(" + e.Message + ")", "Ok"); return; }
            Undo.RecordObject(script, "Bloques"); int n = 0;
            if (data is Dictionary<string, object> d)
            {
                if (d.ContainsKey("triggers") && d["triggers"] is List<object> ts) foreach (var t in ts) { if (t is Dictionary<string, object> td) { td["id"] = Guid.NewGuid().ToString("N").Substring(0, 8); script.triggers.Add(td); n++; } }
                else if (d.ContainsKey("trig")) { d["id"] = Guid.NewGuid().ToString("N").Substring(0, 8); script.triggers.Add(d); n++; }
                else if (d.ContainsKey("t")) { InsertNew(d); n++; }
            }
            else if (data is List<object> l) foreach (var x in l) if (x is Dictionary<string, object> xd && xd.ContainsKey("t")) { InsertNew(xd); n++; }
            if (n == 0) { EditorUtility.DisplayDialog("Pegar desde Forja", "No encontré bloques en el portapapeles.", "Ok"); return; }
            Changed(); ShowNotification(new GUIContent("Pegado: " + n + (n == 1 ? " parte" : " partes") + "\n(en Forja la Y crece hacia abajo; en Unity hacia arriba)"));
        }
        void Changed()
        {
            if (!script) return;
            Undo.RecordObject(script, "Bloques"); script.Save(); EditorUtility.SetDirty(script);
            if (!Application.isPlaying && script.gameObject.scene.IsValid()) UnityEditor.SceneManagement.EditorSceneManager.MarkSceneDirty(script.gameObject.scene);
        }
        static object G(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
    }
}
