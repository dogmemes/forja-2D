// Forja Bloques para Unity — la lista de bloques: cómo se ven, en qué categoría van y cómo se crean.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Forja.EditorTools
{
    public class BlockDef
    {
        public string cat, label, tpl, tip; public Func<Dictionary<string, object>> make;
        public BlockDef(string cat, string label, string tpl, Func<Dictionary<string, object>> make, string tip = null) { this.cat = cat; this.label = label; this.tpl = tpl; this.make = make; this.tip = tip; }
    }
    public static class ForjaCatalog
    {
        // ---- ayudantes para armar nodos ----
        public static Dictionary<string, object> D(params object[] kv) { var d = new Dictionary<string, object>(); for (int i = 0; i + 1 < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1]; return d; }
        public static List<object> Lst(params object[] xs) { return new List<object>(xs); }
        public static Dictionary<string, object> Num(double v) { return D("e", "num", "v", v); }
        public static Dictionary<string, object> Str(string v) { return D("e", "str", "v", v); }
        public static Dictionary<string, object> Bool(bool v) { return D("e", "bool", "v", v); }
        public static Dictionary<string, object> Self() { return D("e", "self"); }
        static Dictionary<string, object> Act(string fn, params object[] args) { return D("t", "call", "target", Self(), "fn", "Unity." + fn, "args", Lst(args)); }
        static Dictionary<string, object> Sys(string fn, params object[] args) { return D("t", "call", "target", D("e", "sys"), "fn", "System." + fn, "args", Lst(args)); }

        public static readonly string[] Cats = { "Movimiento", "Control", "Variables", "Objetos", "Sonido y animación", "Escena" };
        public static readonly Dictionary<string, Color> CatColor = new Dictionary<string, Color> {
            { "Eventos", new Color(0.30f, 0.80f, 0.45f) }, { "Movimiento", new Color(0.29f, 0.56f, 1f) }, { "Control", new Color(1f, 0.67f, 0.18f) }, { "Variables", new Color(1f, 0.45f, 0.20f) },
            { "Objetos", new Color(0.62f, 0.40f, 0.95f) }, { "Sonido y animación", new Color(0.90f, 0.38f, 0.72f) }, { "Escena", new Color(0.25f, 0.75f, 0.80f) } };

        public static readonly List<BlockDef> Blocks = new List<BlockDef> {
            // Movimiento
            new BlockDef("Movimiento", "Caminar con flechas/WASD", "{target} camina con flechas/WASD a velocidad {a0}", () => Act("walk", Num(5)), "Úsalo en \"Cada cuadro\": mueve en 2D o 3D (en 3D según la cámara)"),
            new BlockDef("Movimiento", "Mover", "Mover {target}  x {a0}  y {a1}  z {a2}", () => Act("move", Num(0.1), Num(0), Num(0))),
            new BlockDef("Movimiento", "Girar", "Girar {target}  x {a0}  y {a1}  z {a2} grados", () => Act("rotate", Num(0), Num(90), Num(0))),
            new BlockDef("Movimiento", "Ir a posición", "Llevar {target} a  x {a0}  y {a1}  z {a2}", () => Act("moveTo", Num(0), Num(0), Num(0))),
            new BlockDef("Movimiento", "Avanzar hacia", "{target} avanza hacia {a0} a velocidad {a1}", () => Act("moveToward", D("e", "player"), Num(3)), "En \"Cada cuadro\" persigue al objeto"),
            new BlockDef("Movimiento", "Mirar a", "{target} mira a {a0}", () => Act("lookAt", D("e", "player"))),
            new BlockDef("Movimiento", "Saltar", "{target} salta con fuerza {a0}", () => Act("jump", Num(6)), "Necesita Rigidbody o Rigidbody2D"),
            new BlockDef("Movimiento", "Empujar", "Empujar {target}  x {a0}  y {a1}  z {a2}", () => Act("push", Num(0), Num(5), Num(0))),
            new BlockDef("Movimiento", "Cambiar velocidad", "Velocidad de {target}  x {a0}  y {a1}  z {a2}", () => Act("velocity", Num(0), Num(0), Num(0))),
            new BlockDef("Movimiento", "Cambiar propiedad", "Poner {target} · {prop:prop} {op:op} {e:expr}", () => D("t", "set", "target", Self(), "prop", "Unity.x", "op", "+=", "expr", Num(1))),
            // Control
            new BlockDef("Control", "Esperar", "Esperar {e:secs} segundos", () => D("t", "wait", "secs", Num(1))),
            new BlockDef("Control", "Esperar hasta", "Esperar hasta que {e:cond}", () => D("t", "waitUntil", "cond", D("e", "keyDown", "key", "Space"))),
            new BlockDef("Control", "Si", "Si {cond0}", () => D("t", "if", "branches", Lst(D("cond", D("e", "cmp", "op", ">", "a", D("e", "gvar", "name", "puntos"), "b", Num(10)), "body", Lst())))),
            new BlockDef("Control", "Si / si no", "Si {cond0}", () => D("t", "if", "branches", Lst(D("cond", Bool(true), "body", Lst()), D("body", Lst())))),
            new BlockDef("Control", "Repetir", "Repetir {e:n} veces", () => D("t", "repeat", "n", Num(10), "body", Lst())),
            new BlockDef("Control", "Contar", "Contar {s:name} de {e:from} a {e:to}", () => D("t", "forVar", "name", "i", "from", Num(1), "to", Num(10), "body", Lst())),
            new BlockDef("Control", "Para siempre", "Para siempre", () => D("t", "forever", "body", Lst()), "Cada vuelta espera un cuadro"),
            new BlockDef("Control", "Mientras", "Mientras {e:cond}", () => D("t", "while", "cond", D("e", "keyDown", "key", "Space"), "body", Lst())),
            new BlockDef("Control", "Para cada objeto", "Para cada {s:name} con etiqueta {s:value}", () => D("t", "forEach", "name", "objeto", "filter", "tag", "value", "Enemy", "body", Lst())),
            new BlockDef("Control", "Salir del ciclo", "Salir del ciclo", () => D("t", "break")),
            new BlockDef("Control", "Siguiente vuelta", "Pasar a la siguiente vuelta", () => D("t", "continue")),
            new BlockDef("Control", "Llamar función", "Llamar función {s:name} con {e:arg}", () => D("t", "callFunc", "target", Self(), "name", "miFuncion", "arg", Num(0))),
            new BlockDef("Control", "Devolver valor", "Devolver {e:expr}", () => D("t", "return", "expr", Num(0)), "Para las funciones"),
            new BlockDef("Control", "Enviar mensaje", "Enviar mensaje {a0} a todos", () => Sys("broadcast", Str("empezar"))),
            // Variables
            new BlockDef("Variables", "Variable local", "Crear {s:name} = {e:expr}", () => D("t", "let", "name", "valor", "expr", Num(0))),
            new BlockDef("Variables", "Cambiar variable local", "Variable {var:target} {op:op} {e:expr}", () => D("t", "set", "target", D("e", "var", "name", "valor"), "op", "+=", "expr", Num(1))),
            new BlockDef("Variables", "Cambiar variable global", "Global {gvar:target} {op:op} {e:expr}", () => D("t", "set", "target", D("e", "gvar", "name", "puntos"), "op", "+=", "expr", Num(1)), "Las comparten todos los objetos"),
            new BlockDef("Variables", "Variable del objeto", "Variable {s:vprop} de {target} {op:op} {e:expr}", () => D("t", "set", "target", Self(), "prop", "Var.vida", "op", "-=", "expr", Num(1))),
            new BlockDef("Variables", "Mostrar en consola", "Mostrar en consola {e:expr}", () => D("t", "log", "expr", Str("Hola"))),
            // Objetos
            new BlockDef("Objetos", "Crear objeto", "Crear {prefab:a0} junto a {target}  x {a1}  y {a2}  z {a3}", () => Act("spawn", Str(""), Num(0), Num(1), Num(0)), "El objeto va en la lista Prefabs del Script de bloques"),
            new BlockDef("Objetos", "Destruir", "Destruir {target} después de {a0} s", () => Act("destroy", Num(0))),
            new BlockDef("Objetos", "Activar / desactivar", "Activar {target}: {a0}", () => Act("setActive", Bool(false))),
            new BlockDef("Objetos", "Color", "Color de {target} {a0}", () => Act("color", D("e", "color", "v", "#FF4040"))),
            new BlockDef("Objetos", "Tamaño", "Tamaño de {target} {a0}", () => Act("scale", Num(1.5))),
            new BlockDef("Objetos", "Decir", "{target} dice {a0} durante {a1} s", () => Act("say", Str("¡Hola!"), Num(2)), "Usa {puntos} para mostrar variables globales"),
            new BlockDef("Objetos", "Texto de UI", "Texto de {target} = {a0}", () => Act("text", Str("Puntos: {puntos}")), "Para Text, TextMeshPro o TextMesh"),
            new BlockDef("Objetos", "Llamar método C#", "Llamar {a0} de {target} con {a1}", () => Act("message", Str("MiMetodo"), Num(0)), "SendMessage a tus scripts de C#"),
            // Sonido y animación
            new BlockDef("Sonido y animación", "Sonido", "Sonido {sound:a0} volumen {a1}", () => Act("sound", Str(""), Num(1)), "El sonido va en la lista Sonidos del Script de bloques"),
            new BlockDef("Sonido y animación", "Animación", "Animación de {target} {a0}", () => Act("anim", Str("Correr")), "Nombre del estado del Animator"),
            new BlockDef("Sonido y animación", "Disparar trigger", "Animator de {target}: trigger {a0}", () => Act("animTrigger", Str("Saltar"))),
            new BlockDef("Sonido y animación", "Parámetro bool", "Animator de {target}: {a0} = {a1}", () => Act("animBool", Str("Corriendo"), Bool(true))),
            new BlockDef("Sonido y animación", "Parámetro número", "Animator de {target}: {a0} = {a1}", () => Act("animFloat", Str("Velocidad"), Num(1))),
            // Escena
            new BlockDef("Escena", "Cambiar de escena", "Ir a la escena {a0}", () => Sys("scene", Str("Nivel2")), "La escena debe estar en Build Settings"),
            new BlockDef("Escena", "Reiniciar escena", "Reiniciar la escena", () => Sys("restart")),
            new BlockDef("Escena", "Temblor de cámara", "Temblor de cámara fuerza {a0} durante {a1} s", () => Sys("shake", Num(0.3), Num(0.3))),
            new BlockDef("Escena", "Velocidad del tiempo", "Velocidad del tiempo {a0}", () => Sys("timeScale", Num(0.5))),
        };

        // plantilla de un bloque ya puesto
        public static string TemplateOf(Dictionary<string, object> n)
        {
            string t = ForjaVM.Str(G(n, "t"));
            switch (t)
            {
                case "call":
                    {
                        string fn = ForjaVM.Str(G(n, "fn"));
                        foreach (var b in Blocks) { var m = b.make(); if (ForjaVM.Str(G(m, "t")) == "call" && ForjaVM.Str(G(m, "fn")) == fn) return b.tpl; }
                        return "Acción " + fn + " " + ArgsTpl(n);
                    }
                case "set":
                    {
                        var tg = G(n, "target") as Dictionary<string, object>; string ek = ForjaVM.Str(G(tg, "e")); string prop = ForjaVM.Str(G(n, "prop"));
                        if (prop == "" && ek == "gvar") return "Global {gvar:target} {op:op} {e:expr}";
                        if (prop == "" && ek == "var") return "Variable {var:target} {op:op} {e:expr}";
                        if (prop.StartsWith("Var.")) return "Variable {s:vprop} de {target} {op:op} {e:expr}";
                        return "Poner {target} · {prop:prop} {op:op} {e:expr}";
                    }
                case "if": return "Si {cond0}";
                case "let": return "Crear {s:name} = {e:expr}";
                case "wait": return "Esperar {e:secs} segundos";
                case "waitUntil": return "Esperar hasta que {e:cond}";
                case "repeat": return "Repetir {e:n} veces";
                case "forVar": return "Contar {s:name} de {e:from} a {e:to}";
                case "forever": return "Para siempre";
                case "while": return "Mientras {e:cond}";
                case "until": return "Repetir hasta que {e:cond}";
                case "forEach": return "Para cada {s:name} con etiqueta {s:value}";
                case "forList": return "Para cada {s:name} de la lista {e:l}";
                case "break": return "Salir del ciclo";
                case "continue": return "Pasar a la siguiente vuelta";
                case "callFunc": return "Llamar función {s:name} con {e:arg}";
                case "return": return "Devolver {e:expr}";
                case "log": return "Mostrar en consola {e:expr}";
                case "region": return "Grupo {s:name}";
                case "sub": return "A la vez (corre aparte)";
            }
            return "Bloque de Forja \"" + t + "\" (no se usa en Unity)";
        }
        static string ArgsTpl(Dictionary<string, object> n) { var a = G(n, "args") as List<object>; var s = ""; if (a != null) for (int i = 0; i < a.Count; i++) s += " {a" + i + "}"; return s; }
        public static object G(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
        public static bool IsContainer(Dictionary<string, object> n) { string t = ForjaVM.Str(G(n, "t")); return t == "repeat" || t == "forVar" || t == "forever" || t == "while" || t == "until" || t == "forEach" || t == "forList" || t == "region" || t == "sub"; }
        public static string CatOf(Dictionary<string, object> n)
        {
            string t = ForjaVM.Str(G(n, "t"));
            if (t == "call") { string fn = ForjaVM.Str(G(n, "fn")); foreach (var b in Blocks) { var m = b.make(); if (ForjaVM.Str(G(m, "fn")) == fn) return b.cat; } return "Objetos"; }
            if (t == "set") { var tg = G(n, "target") as Dictionary<string, object>; string ek = ForjaVM.Str(G(tg, "e")); return (ek == "gvar" || ek == "var" || ForjaVM.Str(G(n, "prop")).StartsWith("Var.")) ? "Variables" : "Movimiento"; }
            if (t == "let" || t == "log") return "Variables";
            return "Control";
        }

        // ---- disparadores ----
        public static readonly string[][] Triggers = {
            new[] { "start", "Al empezar" }, new[] { "update", "Cada cuadro (Update)" }, new[] { "keydown", "Al pulsar una tecla" }, new[] { "keyhold", "Mientras se mantiene una tecla" }, new[] { "keyup", "Al soltar una tecla" }, new[] { "keynothold", "Mientras NO se pulsa una tecla" },
            new[] { "touch", "Al chocar / tocar" }, new[] { "untouch", "Al dejar de tocar" }, new[] { "tap", "Al hacer clic en el objeto" }, new[] { "every", "Cada X segundos" }, new[] { "broadcast", "Al recibir un mensaje" }, new[] { "func", "Función (se llama con bloques)" }, new[] { "destroy", "Al destruirse" } };
        public static string TrigTitle(string t) { foreach (var x in Triggers) if (x[0] == t) return x[1]; return t; }

        // ---- valores (lo que va dentro de los huecos) ----
        public static readonly string[][] ExprKinds = {
            new[] { "num", "Número" }, new[] { "str", "Texto" }, new[] { "bool", "Verdadero / falso" }, new[] { "var", "Variable local" }, new[] { "gvar", "Variable global" },
            new[] { "self", "Objetos/Yo (este objeto)" }, new[] { "param", "Objetos/El otro (el que chocó)" }, new[] { "player", "Objetos/Jugador (tag Player)" }, new[] { "obj", "Objetos/Objeto por nombre" }, new[] { "findTag", "Objetos/Objeto con etiqueta" },
            new[] { "prop", "Propiedad de un objeto (x, y, velocidad…)" }, new[] { "vprop", "Variable de un objeto" },
            new[] { "arith", "Operaciones/Suma, resta, multiplica, divide" }, new[] { "mod", "Operaciones/Resto (%)" }, new[] { "rand", "Operaciones/Al azar entre…" }, new[] { "math", "Operaciones/Redondear, raíz, seno…" }, new[] { "math2", "Operaciones/Mínimo, máximo, potencia…" }, new[] { "clamp", "Operaciones/Limitar entre…" },
            new[] { "cmp", "Condiciones/Comparar (=, >, <…)" }, new[] { "and", "Condiciones/… y …" }, new[] { "or", "Condiciones/… o …" }, new[] { "not", "Condiciones/No …" }, new[] { "keyDown", "Condiciones/¿Tecla apretada?" }, new[] { "keyPressed", "Condiciones/¿Tecla recién pulsada?" }, new[] { "exists", "Condiciones/¿Existe?" }, new[] { "isTeam", "Condiciones/¿Tiene la etiqueta…?" }, new[] { "chance", "Condiciones/Probabilidad %" }, new[] { "cond", "Condiciones/Si … entonces … si no …" },
            new[] { "axis", "Entrada/Eje Horizontal o Vertical" }, new[] { "sysprop", "Entrada/Tiempo, ratón, pantalla…" },
            new[] { "dist", "Distancia entre dos objetos" }, new[] { "callf", "Resultado de una función" }, new[] { "color", "Color" }, new[] { "toStr", "Convertir a texto" }, new[] { "len", "Largo de un texto o lista" } };
        public static Dictionary<string, object> NewExpr(string k)
        {
            switch (k)
            {
                case "num": return Num(0); case "str": return Str(""); case "bool": return Bool(true); case "var": return D("e", "var", "name", "valor"); case "gvar": return D("e", "gvar", "name", "puntos");
                case "self": return Self(); case "param": return D("e", "param", "name", "Colisionador"); case "player": return D("e", "player"); case "obj": return D("e", "obj", "name", "Cubo"); case "findTag": return D("e", "findTag", "tag", "Enemy");
                case "prop": return D("e", "prop", "target", Self(), "prop", "Unity.x"); case "vprop": return D("e", "prop", "target", Self(), "prop", "Var.vida");
                case "arith": return D("e", "arith", "op", "+", "a", Num(1), "b", Num(1)); case "mod": return D("e", "mod", "a", Num(10), "b", Num(3)); case "rand": return D("e", "rand", "a", Num(1), "b", Num(6));
                case "math": return D("e", "math", "fn", "round", "a", Num(1.5)); case "math2": return D("e", "math2", "fn", "max", "a", Num(1), "b", Num(2)); case "clamp": return D("e", "clamp", "a", Num(5), "b", Num(0), "c", Num(10));
                case "cmp": return D("e", "cmp", "op", "=", "a", Num(1), "b", Num(1)); case "and": return D("e", "and", "a", Bool(true), "b", Bool(true)); case "or": return D("e", "or", "a", Bool(true), "b", Bool(false)); case "not": return D("e", "not", "a", Bool(false));
                case "keyDown": return D("e", "keyDown", "key", "Space"); case "keyPressed": return D("e", "keyPressed", "key", "Space"); case "exists": return D("e", "exists", "a", D("e", "player")); case "isTeam": return D("e", "isTeam", "a", D("e", "param", "name", "Colisionador"), "team", "Enemy"); case "chance": return D("e", "chance", "a", Num(50));
                case "cond": return D("e", "cond", "c", Bool(true), "a", Num(1), "b", Num(0)); case "axis": return D("e", "axis", "name", "Horizontal"); case "sysprop": return D("e", "sysprop", "prop", "time");
                case "dist": return D("e", "dist", "a", Self(), "b", D("e", "player")); case "callf": return D("e", "callf", "target", Self(), "name", "miFuncion", "args", Lst()); case "color": return D("e", "color", "v", "#FFFFFF");
                case "toStr": return D("e", "toStr", "a", Num(1)); case "len": return D("e", "len", "a", Str("hola"));
            }
            return Num(0);
        }
        public static readonly string[] Props = { "Unity.x", "Unity.y", "Unity.z", "Unity.rotX", "Unity.rotY", "Unity.rotZ", "Unity.scale", "Unity.velX", "Unity.velY", "Unity.velZ", "Unity.speed", "Unity.active", "Unity.visible", "Unity.name", "Unity.tag", "Unity.color", "Unity.text", "Unity.grounded" };
        public static readonly string[] PropNames = { "posición x", "posición y", "posición z", "giro x", "giro y", "giro z", "tamaño", "velocidad x", "velocidad y", "velocidad z", "rapidez", "activo", "visible", "nombre", "etiqueta", "color", "texto", "¿toca el suelo?" };
        public static readonly string[] Ops = { "=", "+=", "-=", "*=", "/=" };
        public static readonly string[] OpNames = { "=", "+=", "-=", "×=", "÷=" };
        public static readonly string[] Params = { "Colisionador", "Mensaje", "Valor", "Valor 2", "Valor 3", "Quién llama" };
        public static readonly string[] SysProps = { "time", "deltaTime", "frame", "mouseX", "mouseY", "screenW", "screenH", "fps", "scene", "timeScale", "hour", "minute", "second" };
        public static readonly string[] SysPropNames = { "tiempo de juego", "deltaTime", "cuadro número", "ratón x (mundo)", "ratón y (mundo)", "ancho de pantalla", "alto de pantalla", "FPS", "nombre de la escena", "velocidad del tiempo", "hora", "minuto", "segundo" };
        public static readonly string[] MathFns = { "round", "floor", "ceil", "abs", "sqrt", "sin", "cos", "tan", "sign", "neg" };
        public static readonly string[] Math2Fns = { "min", "max", "pow", "atan2", "hypot" };
        public static readonly string[] ArithOps = { "+", "-", "×", "÷" };
        public static readonly string[] CmpOps = { "=", "≠", ">", "<", "≥", "≤" };
    }
}
