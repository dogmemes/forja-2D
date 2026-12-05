// Forja Bloques para Unity — lector y escritor de JSON pequeño (los bloques se guardan igual que en Forja 2D).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Forja
{
    public static class ForjaJson
    {
        public static object Parse(string s)
        {
            if (string.IsNullOrEmpty(s)) return null;
            int i = 0; var v = Val(s, ref i); return v;
        }
        static void Ws(string s, ref int i) { while (i < s.Length && char.IsWhiteSpace(s[i])) i++; }
        static object Val(string s, ref int i)
        {
            Ws(s, ref i); if (i >= s.Length) throw new FormatException("JSON incompleto");
            char c = s[i];
            if (c == '{')
            {
                var d = new Dictionary<string, object>(); i++; Ws(s, ref i);
                if (s[i] == '}') { i++; return d; }
                for (;;) { Ws(s, ref i); string k = Str(s, ref i); Ws(s, ref i); if (s[i] != ':') throw new FormatException("Falta :"); i++; d[k] = Val(s, ref i); Ws(s, ref i); if (s[i] == ',') { i++; continue; } if (s[i] == '}') { i++; return d; } throw new FormatException("Falta , o }"); }
            }
            if (c == '[')
            {
                var l = new List<object>(); i++; Ws(s, ref i);
                if (s[i] == ']') { i++; return l; }
                for (;;) { l.Add(Val(s, ref i)); Ws(s, ref i); if (s[i] == ',') { i++; continue; } if (s[i] == ']') { i++; return l; } throw new FormatException("Falta , o ]"); }
            }
            if (c == '"') return Str(s, ref i);
            if (s.Length - i >= 4 && string.CompareOrdinal(s, i, "true", 0, 4) == 0) { i += 4; return true; }
            if (s.Length - i >= 5 && string.CompareOrdinal(s, i, "false", 0, 5) == 0) { i += 5; return false; }
            if (s.Length - i >= 4 && string.CompareOrdinal(s, i, "null", 0, 4) == 0) { i += 4; return null; }
            int st = i; while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            if (st == i) throw new FormatException("Valor raro en el JSON");
            return double.Parse(s.Substring(st, i - st), CultureInfo.InvariantCulture);
        }
        static string Str(string s, ref int i)
        {
            if (s[i] != '"') throw new FormatException("Se esperaba un texto");
            i++; var b = new StringBuilder();
            while (i < s.Length && s[i] != '"')
            {
                if (s[i] == '\\')
                {
                    i++; char e = s[i];
                    switch (e) { case 'n': b.Append('\n'); break; case 't': b.Append('\t'); break; case 'r': b.Append('\r'); break; case 'b': b.Append('\b'); break; case 'f': b.Append('\f'); break;
                        case 'u': b.Append((char)Convert.ToInt32(s.Substring(i + 1, 4), 16)); i += 4; break; default: b.Append(e); break; }
                    i++; continue;
                }
                b.Append(s[i]); i++;
            }
            i++; return b.ToString();
        }
        public static string Write(object v) { var b = new StringBuilder(); W(b, v); return b.ToString(); }
        static void W(StringBuilder b, object v)
        {
            switch (v)
            {
                case null: b.Append("null"); return;
                case string s: Q(b, s); return;
                case bool x: b.Append(x ? "true" : "false"); return;
                case double d: b.Append(Num(d)); return;
                case float f: b.Append(Num(f)); return;
                case int n: b.Append(n.ToString(CultureInfo.InvariantCulture)); return;
                case long n2: b.Append(n2.ToString(CultureInfo.InvariantCulture)); return;
                case Dictionary<string, object> d2:
                    b.Append('{'); bool first = true; foreach (var kv in d2) { if (!first) b.Append(','); first = false; Q(b, kv.Key); b.Append(':'); W(b, kv.Value); } b.Append('}'); return;
                case IList<object> l:
                    b.Append('['); for (int k = 0; k < l.Count; k++) { if (k > 0) b.Append(','); W(b, l[k]); } b.Append(']'); return;
                default: Q(b, v.ToString()); return;
            }
        }
        static string Num(double d) { if (double.IsNaN(d) || double.IsInfinity(d)) return "0"; if (Math.Abs(d - Math.Round(d)) < 1e-9 && Math.Abs(d) < 1e15) return ((long)Math.Round(d)).ToString(CultureInfo.InvariantCulture); return d.ToString("R", CultureInfo.InvariantCulture); }
        static void Q(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (char c in s)
            {
                switch (c) { case '"': b.Append("\\\""); break; case '\\': b.Append("\\\\"); break; case '\n': b.Append("\\n"); break; case '\r': b.Append("\\r"); break; case '\t': b.Append("\\t"); break;
                    default: if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); break; }
            }
            b.Append('"');
        }
        // copia profunda (para duplicar bloques)
        public static object Clone(object v)
        {
            if (v is Dictionary<string, object> d) { var n = new Dictionary<string, object>(); foreach (var kv in d) n[kv.Key] = Clone(kv.Value); return n; }
            if (v is List<object> l) { var n = new List<object>(l.Count); foreach (var x in l) n.Add(Clone(x)); return n; }
            return v;
        }
    }
}
