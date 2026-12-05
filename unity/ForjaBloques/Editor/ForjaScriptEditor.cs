// Forja Bloques para Unity — cómo se ve el componente en el Inspector y los menús.
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace Forja.EditorTools
{
    [CustomEditor(typeof(ForjaScript))]
    public class ForjaScriptEditor : Editor
    {
        bool showJson;
        public override void OnInspectorGUI()
        {
            var s = (ForjaScript)target;
            if (s.triggers == null || (s.triggers.Count == 0 && s.json != null && s.json.Length > 20)) s.Load();
            var big = new GUIStyle(GUI.skin.button) { fontSize = 14, fontStyle = FontStyle.Bold, fixedHeight = 34 };
            var prev = GUI.backgroundColor; GUI.backgroundColor = new Color(0.45f, 0.9f, 0.6f);
            if (GUILayout.Button("🧩 Abrir el editor de bloques", big)) ForjaBlockWindow.Open(s);
            GUI.backgroundColor = prev;
            EditorGUILayout.Space();
            if (s.triggers.Count == 0) EditorGUILayout.HelpBox("Todavía no hay bloques. Abre el editor y añade un disparador (por ejemplo \"Al empezar\").", MessageType.Info);
            foreach (var t in s.triggers)
            {
                int n = Count(t.ContainsKey("body") ? t["body"] as List<object> : null);
                EditorGUILayout.LabelField("⚡ " + ForjaCatalog.TrigTitle(ForjaVM.Str(t.ContainsKey("trig") ? t["trig"] : "")), n + (n == 1 ? " bloque" : " bloques"));
            }
            EditorGUILayout.Space();
            serializedObject.Update();
            EditorGUILayout.PropertyField(serializedObject.FindProperty("sonidos"), new GUIContent("Sonidos"), true);
            EditorGUILayout.PropertyField(serializedObject.FindProperty("prefabs"), new GUIContent("Prefabs (para \"Crear objeto\")"), true);
            EditorGUILayout.PropertyField(serializedObject.FindProperty("mostrarConsola"), new GUIContent("Mostrar \"Mostrar en consola\""));
            serializedObject.ApplyModifiedProperties();
            EditorGUILayout.Space();
            using (new EditorGUILayout.HorizontalScope())
            {
                if (GUILayout.Button("Ver como C#")) ForjaCodeWindow.Show(s);
                if (GUILayout.Button("Copiar bloques")) EditorGUIUtility.systemCopyBuffer = s.Save();
            }
            showJson = EditorGUILayout.Foldout(showJson, "JSON (avanzado)");
            if (showJson)
            {
                EditorGUI.BeginChangeCheck();
                var j = EditorGUILayout.TextArea(s.json, GUILayout.MinHeight(80));
                if (EditorGUI.EndChangeCheck()) { Undo.RecordObject(s, "JSON"); s.json = j; s.Load(); EditorUtility.SetDirty(s); }
            }
        }
        static int Count(List<object> l)
        {
            if (l == null) return 0; int n = 0;
            foreach (var x in l) { n++; if (x is Dictionary<string, object> d) { if (d.ContainsKey("body")) n += Count(d["body"] as List<object>); if (d.ContainsKey("branches") && d["branches"] is List<object> bs) foreach (var b in bs) if (b is Dictionary<string, object> bd && bd.ContainsKey("body")) n += Count(bd["body"] as List<object>); } }
            return n;
        }
    }

    public static class ForjaMenus
    {
        // cuadrado blanco que viene con Unity (para el ejemplo 2D)
        static Sprite Cuadro()
        {
            var sp = AssetDatabase.GetBuiltinExtraResource<Sprite>("UI/Skin/UISprite.psd");
            return sp;
        }
        [MenuItem("GameObject/Forja/Añadir Script de bloques", false, 10)]
        static void AddToSelected()
        {
            var go = Selection.activeGameObject; if (!go) { EditorUtility.DisplayDialog("Forja", "Primero selecciona un objeto en la escena.", "Ok"); return; }
            var s = go.GetComponent<ForjaScript>() ?? Undo.AddComponent<ForjaScript>(go);
            ForjaBlockWindow.Open(s);
        }
        [MenuItem("GameObject/Forja/Ejemplo: jugador 3D que camina y salta", false, 11)]
        static void Example3D()
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Capsule); go.name = "Jugador"; go.tag = "Player"; go.transform.position = new Vector3(0, 1, 0);
            var rb = go.AddComponent<Rigidbody>(); rb.constraints = RigidbodyConstraints.FreezeRotation;
            var s = go.AddComponent<ForjaScript>();
            s.json = "{\"triggers\":[{\"id\":\"a1\",\"trig\":\"update\",\"body\":[{\"t\":\"call\",\"target\":{\"e\":\"self\"},\"fn\":\"Unity.walk\",\"args\":[{\"e\":\"num\",\"v\":5}]}]},"
                   + "{\"id\":\"a2\",\"trig\":\"keydown\",\"key\":\"Space\",\"body\":[{\"t\":\"if\",\"branches\":[{\"cond\":{\"e\":\"prop\",\"target\":{\"e\":\"self\"},\"prop\":\"Unity.grounded\"},\"body\":[{\"t\":\"call\",\"target\":{\"e\":\"self\"},\"fn\":\"Unity.jump\",\"args\":[{\"e\":\"num\",\"v\":6}]}]}]}]},"
                   + "{\"id\":\"a3\",\"trig\":\"start\",\"body\":[{\"t\":\"call\",\"target\":{\"e\":\"self\"},\"fn\":\"Unity.say\",\"args\":[{\"e\":\"str\",\"v\":\"¡Hola! Muévete con WASD y salta con Espacio\"},{\"e\":\"num\",\"v\":3}]}]}]}";
            s.Load();
            if (!GameObject.Find("Suelo")) { var floor = GameObject.CreatePrimitive(PrimitiveType.Plane); floor.name = "Suelo"; floor.transform.localScale = new Vector3(3, 1, 3); Undo.RegisterCreatedObjectUndo(floor, "Suelo"); }
            Undo.RegisterCreatedObjectUndo(go, "Jugador de ejemplo"); Selection.activeGameObject = go; ForjaBlockWindow.Open(s);
        }
        [MenuItem("GameObject/Forja/Ejemplo: jugador 2D de plataformas", false, 12)]
        static void Example2D()
        {
            var go = new GameObject("Jugador 2D"); go.tag = "Player";
            var sr = go.AddComponent<SpriteRenderer>(); sr.color = new Color(0.3f, 0.6f, 1f); sr.sprite = Cuadro(); go.transform.localScale = new Vector3(1, 1, 1);
            var rb = go.AddComponent<Rigidbody2D>(); rb.freezeRotation = true; go.AddComponent<BoxCollider2D>();
            var s = go.AddComponent<ForjaScript>();
            s.json = "{\"triggers\":[{\"id\":\"b1\",\"trig\":\"update\",\"body\":[{\"t\":\"call\",\"target\":{\"e\":\"self\"},\"fn\":\"Unity.walk\",\"args\":[{\"e\":\"num\",\"v\":6}]}]},"
                   + "{\"id\":\"b2\",\"trig\":\"keydown\",\"key\":\"Space\",\"body\":[{\"t\":\"if\",\"branches\":[{\"cond\":{\"e\":\"prop\",\"target\":{\"e\":\"self\"},\"prop\":\"Unity.grounded\"},\"body\":[{\"t\":\"call\",\"target\":{\"e\":\"self\"},\"fn\":\"Unity.jump\",\"args\":[{\"e\":\"num\",\"v\":9}]}]}]}]}]}";
            s.Load();
            if (!GameObject.Find("Suelo 2D")) { var fl = new GameObject("Suelo 2D"); var fsr = fl.AddComponent<SpriteRenderer>(); fsr.sprite = Cuadro(); fsr.color = new Color(0.35f, 0.7f, 0.3f); fl.transform.position = new Vector3(0, -3, 0); fl.transform.localScale = new Vector3(20, 1, 1); fl.AddComponent<BoxCollider2D>(); Undo.RegisterCreatedObjectUndo(fl, "Suelo"); }
            Undo.RegisterCreatedObjectUndo(go, "Jugador 2D de ejemplo"); Selection.activeGameObject = go; ForjaBlockWindow.Open(s);
        }
    }
}
