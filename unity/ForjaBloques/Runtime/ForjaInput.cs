// Teclado y ratón que funcionan con el sistema de entrada viejo (Input Manager) y con el nuevo (Input System).
// Las teclas se nombran como en Forja 2D: "KeyA", "Digit1", "Space", "ArrowLeft", "ShiftLeft", "Enter", "Mouse0"…
using System;
using System.Collections.Generic;
using UnityEngine;
#if FORJA_INPUTSYSTEM && ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace Forja
{
    public static class ForjaInput
    {
        public static readonly string[] KeyList = {
            "Space", "Enter", "Escape", "Tab", "Backspace", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "ShiftLeft", "ControlLeft", "AltLeft",
            "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ",
            "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Mouse0", "Mouse1", "any" };
        public static string Pretty(string k)
        {
            if (string.IsNullOrEmpty(k)) return "?";
            if (k.StartsWith("Key")) return k.Substring(3);
            if (k.StartsWith("Digit")) return k.Substring(5);
            switch (k) { case "Space": return "Espacio"; case "ArrowLeft": return "←"; case "ArrowRight": return "→"; case "ArrowUp": return "↑"; case "ArrowDown": return "↓"; case "ShiftLeft": return "Shift"; case "ControlLeft": return "Ctrl"; case "AltLeft": return "Alt"; case "Mouse0": return "Clic izq."; case "Mouse1": return "Clic der."; case "any": return "Cualquiera"; case "Escape": return "Esc"; case "Backspace": return "Borrar"; }
            return k;
        }
        // Forja (código del navegador) → KeyCode de Unity
        public static KeyCode ToKeyCode(string k)
        {
            if (string.IsNullOrEmpty(k)) return KeyCode.None;
            if (k.StartsWith("Key") && k.Length == 4) return (KeyCode)Enum.Parse(typeof(KeyCode), k.Substring(3));
            if (k.StartsWith("Digit") && k.Length == 6) return (KeyCode)Enum.Parse(typeof(KeyCode), "Alpha" + k.Substring(5));
            switch (k)
            {
                case "Space": return KeyCode.Space; case "Enter": return KeyCode.Return; case "Escape": return KeyCode.Escape; case "Tab": return KeyCode.Tab; case "Backspace": return KeyCode.Backspace;
                case "ArrowLeft": return KeyCode.LeftArrow; case "ArrowRight": return KeyCode.RightArrow; case "ArrowUp": return KeyCode.UpArrow; case "ArrowDown": return KeyCode.DownArrow;
                case "ShiftLeft": return KeyCode.LeftShift; case "ShiftRight": return KeyCode.RightShift; case "ControlLeft": return KeyCode.LeftControl; case "AltLeft": return KeyCode.LeftAlt;
                case "Mouse0": return KeyCode.Mouse0; case "Mouse1": return KeyCode.Mouse1; case "Mouse2": return KeyCode.Mouse2;
            }
            KeyCode r; return Enum.TryParse(k, true, out r) ? r : KeyCode.None;
        }
        public static bool Held(string k) { return Check(k, 0); }
        public static bool Down(string k) { return Check(k, 1); }
        public static bool Up(string k) { return Check(k, 2); }
        static bool Check(string k, int mode)
        {
            if (string.IsNullOrEmpty(k)) return false;
#if FORJA_INPUTSYSTEM && ENABLE_INPUT_SYSTEM
            if (k == "any") { var kb0 = Keyboard.current; if (kb0 == null) return false; return mode == 0 ? kb0.anyKey.isPressed : mode == 1 ? kb0.anyKey.wasPressedThisFrame : kb0.anyKey.wasReleasedThisFrame; }
            if (k.StartsWith("Mouse")) { var m = Mouse.current; if (m == null) return false; var b = k == "Mouse1" ? m.rightButton : k == "Mouse2" ? m.middleButton : m.leftButton; return mode == 0 ? b.isPressed : mode == 1 ? b.wasPressedThisFrame : b.wasReleasedThisFrame; }
            var kb = Keyboard.current; if (kb == null) return false;
            Key key; if (!TryKey(k, out key)) return false;
            var c = kb[key]; return mode == 0 ? c.isPressed : mode == 1 ? c.wasPressedThisFrame : c.wasReleasedThisFrame;
#elif ENABLE_LEGACY_INPUT_MANAGER || !ENABLE_INPUT_SYSTEM
            if (k == "any") return mode == 0 ? Input.anyKey : mode == 1 ? Input.anyKeyDown : false;
            var kc = ToKeyCode(k); if (kc == KeyCode.None) return false;
            return mode == 0 ? Input.GetKey(kc) : mode == 1 ? Input.GetKeyDown(kc) : Input.GetKeyUp(kc);
#else
            return false;
#endif
        }
#if FORJA_INPUTSYSTEM && ENABLE_INPUT_SYSTEM
        static readonly Dictionary<string, Key> cache = new Dictionary<string, Key>();
        static bool TryKey(string k, out Key key)
        {
            if (cache.TryGetValue(k, out key)) return true;
            string n = k;
            if (k.StartsWith("Key") && k.Length == 4) n = k.Substring(3);
            else switch (k) { case "ArrowLeft": n = "LeftArrow"; break; case "ArrowRight": n = "RightArrow"; break; case "ArrowUp": n = "UpArrow"; break; case "ArrowDown": n = "DownArrow"; break; case "ShiftLeft": n = "LeftShift"; break; case "ShiftRight": n = "RightShift"; break; case "ControlLeft": n = "LeftCtrl"; break; case "AltLeft": n = "LeftAlt"; break; }
            if (!Enum.TryParse(n, true, out key)) return false;
            cache[k] = key; return true;
        }
#endif
        // ejes como en Unity, pero leyendo las teclas directamente (funciona con los dos sistemas)
        public static float Axis(string name)
        {
            if (name == "Vertical") return (Held("KeyW") || Held("ArrowUp") ? 1f : 0f) - (Held("KeyS") || Held("ArrowDown") ? 1f : 0f);
            return (Held("KeyD") || Held("ArrowRight") ? 1f : 0f) - (Held("KeyA") || Held("ArrowLeft") ? 1f : 0f);
        }
        public static Vector2 MousePosition
        {
            get
            {
#if FORJA_INPUTSYSTEM && ENABLE_INPUT_SYSTEM
                var m = Mouse.current; return m == null ? Vector2.zero : m.position.ReadValue();
#elif ENABLE_LEGACY_INPUT_MANAGER || !ENABLE_INPUT_SYSTEM
                return Input.mousePosition;
#else
                return Vector2.zero;
#endif
            }
        }
    }
}
