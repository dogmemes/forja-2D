// Forja 2D nativo — motor del juego (port de runtime.js a C++)
#include "rt.h"
#include <cstring>
#include <cstdio>
#include <random>
#include <ctime>

int g_viewW = 640, g_viewH = 360; bool g_fullscreenReq = false;
double g_fpsCap = 0, g_timeScale = 1, g_measuredFps = 0; bool g_paused = false, g_showFPS = false;
static double mouseSX = 0, mouseSY = 0; static bool mouseDown = false;
static void resetVars();

// =====================================================================
//  valores como en JS
// =====================================================================
std::string jsNum(double n) {
  if (std::isnan(n)) return "NaN"; if (std::isinf(n)) return n > 0 ? "Infinity" : "-Infinity";
  if (n == 0) return "0";
  if (n == std::floor(n) && std::fabs(n) < 1e21) { char b[40]; snprintf(b, sizeof b, "%.0f", n); return b; }
  char b[40]; for (int p = 1; p <= 17; p++) { snprintf(b, sizeof b, "%.*g", p, n); if (strtod(b, nullptr) == n) break; }
  std::string s = b; size_t e = s.find('e');
  if (e != std::string::npos) { // 1e-7 → como JS: 1e-7
    std::string m = s.substr(0, e), ex = s.substr(e + 1); int xi = atoi(ex.c_str());
    if (xi >= -6 && xi < 21) { char c[64]; snprintf(c, sizeof c, "%.*f", std::max(0, -xi + (int)(m.size() > 2 ? m.size() - 2 : 0)), n); s = c; if (s.find('.') != std::string::npos) { while (s.back() == '0') s.pop_back(); if (s.back() == '.') s.pop_back(); } }
    else s = m + "e" + (xi > 0 ? "+" : "") + std::to_string(xi);
  }
  return s;
}
static double pf(const std::string &s) { const char *p = s.c_str(); while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++; char *e; double v = strtod(p, &e); if (e == p) return NAN;
  if ((p[0] == '0' && (p[1] == 'x' || p[1] == 'X')) || ((p[0] == '-' || p[0] == '+') && p[1] == '0' && (p[2] == 'x' || p[2] == 'X'))) return 0; return v; }
double Val::num() const { switch (t) { case NUM: return std::isnan(n) ? 0 : n; case STR: { double v = pf(s); return std::isnan(v) ? 0 : v; } case LIST: { double v = pf(str()); return std::isnan(v) ? 0 : v; } default: return 0; } }
bool Val::truthy() const { switch (t) { case NUM: return n != 0 && !std::isnan(n); case STR: return !s.empty(); case BOOL: return n != 0; case OBJ: return (bool)o; case LIST: return true; default: return false; } }
std::string Val::str() const { switch (t) { case NUM: return jsNum(n); case STR: return s; case BOOL: return n ? "true" : "false"; case OBJ: return "[object Object]"; case LIST: { std::string r; for (size_t i = 0; i < l->size(); i++) { if (i) r += ","; const Val &x = (*l)[i]; if (x.t != NUL) r += x.str(); } return r; } default: return "null"; } }
static double toNumber(const Val &v) { // Number() de JS
  switch (v.t) { case Val::NUM: return v.n; case Val::BOOL: return v.n; case Val::NUL: return 0; case Val::STR: { const char *p = v.s.c_str(); while (*p == ' ' || *p == '\t' || *p == '\n') p++; if (!*p) return 0; char *e; double d = strtod(p, &e); while (*e == ' ' || *e == '\t' || *e == '\n') e++; return *e ? NAN : d; } default: return NAN; } }
bool looseEq(const Val &a, const Val &b) {
  if (a.t == Val::NUL || b.t == Val::NUL) return a.t == b.t;
  if (a.t == b.t) { switch (a.t) { case Val::NUM: case Val::BOOL: return a.n == b.n; case Val::STR: return a.s == b.s; case Val::OBJ: return a.o == b.o; default: return true; } }
  if (a.t == Val::OBJ || b.t == Val::OBJ) { const Val &p = a.t == Val::OBJ ? b : a; return p.t == Val::STR && p.s == "[object Object]"; }
  if (a.t == Val::LIST || b.t == Val::LIST) { const Val &p = a.t == Val::LIST ? b : a, &q = a.t == Val::LIST ? a : b; return p.t == Val::STR ? p.s == q.str() : toNumber(Val(q.str())) == toNumber(p); }
  return toNumber(a) == toNumber(b);
}
bool strictEq(const Val &a, const Val &b) { if (a.t != b.t) return false; switch (a.t) { case Val::NUM: case Val::BOOL: return a.n == b.n; case Val::STR: return a.s == b.s; case Val::OBJ: return a.o == b.o; case Val::LIST: return a.l == b.l; default: return true; } }
Val jv(const Json &j) { switch (j.t) { case Json::NUM: return Val(j.n); case Json::STR: return Val(j.s); case Json::BOOL: return Val::B(j.b); case Json::NUL: return Val(); case Json::ARR: { Val l = Val::list(); for (auto &x : j.a) l.l->push_back(jv(x)); return l; } default: return Val("[object Object]"); } }
Json vj(const Val &v) { switch (v.t) { case Val::NUM: return Json(v.n); case Val::STR: return Json(v.s); case Val::BOOL: return Json::boolean(v.n != 0); case Val::LIST: { Json j; j.t = Json::ARR; for (auto &x : *v.l) j.a.push_back(vj(x)); return j; } default: return Json(); } }

// =====================================================================
//  herramientas de los scripts (igual que script_kit.js): listas, texto, datos guardados
// =====================================================================
static double rnd();
static std::string kstr(const Val &v) {   // texto de un valor: listas "a, b, c", objetos [nombre]
  switch (v.t) { case Val::NUL: return ""; case Val::LIST: { std::string r; for (size_t i = 0; i < v.l->size(); i++) { if (i) r += ", "; r += kstr((*v.l)[i]); } return r; }
    case Val::OBJ: return "[" + (v.o->name.empty() ? std::string("objeto") : v.o->name) + "]"; case Val::NUM: return jsNum(std::round(v.n * 1e9) / 1e9); default: return v.str(); } }
static bool kObj(const Val &v) { return v.t == Val::OBJ || v.t == Val::LIST || v.t == Val::NUL; }   // typeof === 'object'
static bool kSame(const Val &a, const Val &b) { if (strictEq(a, b)) return true; if (kObj(a) || kObj(b)) return false; return looseEq(a, b); }
static bool kIsNum(const Val &v) { return v.t == Val::NUM ? true : !std::isnan(pf(v.str())) && v.t != Val::BOOL && v.t != Val::NUL && v.t != Val::OBJ; }
static int kCmp(const Val &a, const Val &b) {
  if ((a.t == Val::NUM && b.t == Val::NUM) || (kIsNum(a) && kIsNum(b))) { double d = a.num() - b.num(); return d < 0 ? -1 : d > 0 ? 1 : 0; }
  std::string x = kstr(a), y = kstr(b), lx = x, ly = y; for (auto &c : lx) c = (char)tolower((unsigned char)c); for (auto &c : ly) c = (char)tolower((unsigned char)c);
  if (lx != ly) return lx < ly ? -1 : 1; return x == y ? 0 : (x > y ? -1 : 1); }
static std::vector<std::string> cps(const std::string &s) { std::vector<std::string> o; for (size_t i = 0; i < s.size();) { unsigned char c = s[i]; size_t n = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4; o.push_back(s.substr(i, n)); i += n; } return o; }
static size_t cpLen(const std::string &s) { size_t n = 0; for (unsigned char c : s) if ((c & 0xC0) != 0x80) n++; return n; }
static std::string caseConv(const std::string &s, bool up) {   // ASCII y letras latinas (á é í ó ú ñ ü…)
  std::string o = s; for (size_t i = 0; i < o.size(); i++) { unsigned char c = o[i];
    if (c < 0x80) o[i] = (char)(up ? toupper(c) : tolower(c));
    else if (c == 0xC3 && i + 1 < o.size()) { unsigned char d = o[i + 1]; unsigned cp = 0xC0 + (d & 0x3F); if (up && cp >= 0xE0 && cp <= 0xFE && cp != 0xF7) o[i + 1] = (char)(d - 0x20); else if (!up && cp >= 0xC0 && cp <= 0xDE && cp != 0xD7) o[i + 1] = (char)(d + 0x20); i++; } }
  return o; }
static std::vector<Val> asList(const Val &v) { if (v.isList()) return *v.l; if (v.t == Val::NUL || (v.t == Val::STR && v.s.empty()) || (v.t == Val::NUM && v.n == 0)) return {}; return { v }; }
static long kIdx(size_t len, const Val &i) { long k = (long)std::floor(i.num()); return k < 0 ? (long)len + k : k - 1; }
static Val listGet(const Val &l0, const Val &i) { if (l0.isList()) { auto &l = *l0.l; long k = kIdx(l.size(), i); return k >= 0 && k < (long)l.size() ? l[k] : Val(0); } auto l = asList(l0); long k = kIdx(l.size(), i); return k >= 0 && k < (long)l.size() ? l[k] : Val(0); }
static Val mkList(std::vector<Val> v) { return Val(std::make_shared<std::vector<Val>>(std::move(v))); }
static Val listFn(const std::string &fn, const Val &l0, const Val &a) {
  std::vector<Val> l = asList(l0);
  if (fn == "len") return Val((double)l.size());
  if (fn == "has") { for (auto &x : l) if (kSame(x, a)) return Val::B(true); return Val::B(false); }
  if (fn == "index") { for (size_t i = 0; i < l.size(); i++) if (kSame(l[i], a)) return Val((double)i + 1); return Val(0); }
  if (fn == "rand") return l.empty() ? Val(0) : l[(size_t)std::floor(rnd() * l.size())];
  if (fn == "first") return l.empty() ? Val(0) : l[0]; if (fn == "last") return l.empty() ? Val(0) : l.back();
  if (fn == "join") { std::string sep = (a.t == Val::NUL || (a.t == Val::NUM && a.n == 0)) ? ", " : kstr(a), r; for (size_t i = 0; i < l.size(); i++) { if (i) r += sep; r += kstr(l[i]); } return Val(r); }
  if (fn == "sum" || fn == "avg") { double s = 0; for (auto &x : l) s += x.num(); return Val(fn == "sum" ? s : (l.empty() ? 0 : s / l.size())); }
  if (fn == "min" || fn == "max") { if (l.empty()) return Val(0); double m = l[0].num(); for (auto &x : l) m = fn == "min" ? std::min(m, x.num()) : std::max(m, x.num()); return Val(m); }
  if (fn == "copy") return mkList(l);
  if (fn == "sorted") { std::stable_sort(l.begin(), l.end(), [](const Val &x, const Val &y) { return kCmp(x, y) < 0; }); return mkList(l); }
  if (fn == "reversed") { std::reverse(l.begin(), l.end()); return mkList(l); }
  if (fn == "count") { int n = 0; for (auto &x : l) if (kSame(x, a)) n++; return Val(n); }
  if (fn == "alive") { std::vector<Val> o; for (auto &x : l) if (x.isObj() && !x.o->dead) o.push_back(x); return mkList(o); }
  return Val(0);
}
static Val textFn(const std::string &fn, const Val &a0, const Val &b, const Val &c) {
  std::string a = kstr(a0);
  if (fn == "upper") return Val(caseConv(a, true)); if (fn == "lower") return Val(caseConv(a, false));
  if (fn == "trim") { size_t s = a.find_first_not_of(" \t\n\r"); if (s == std::string::npos) return Val(std::string()); size_t e = a.find_last_not_of(" \t\n\r"); return Val(a.substr(s, e - s + 1)); }
  if (fn == "letter") { auto ch = cps(a); long k = kIdx(ch.size(), b); return Val(k >= 0 && k < (long)ch.size() ? ch[k] : std::string()); }
  if (fn == "sub") { auto ch = cps(a); long s = std::max(1L, (long)std::floor(b.num())), e = (c.t == Val::NUL || (c.t == Val::STR && c.s.empty())) ? (long)ch.size() : (long)std::floor(c.num()); std::string r; for (long i = s - 1; i < std::max(s - 1, e) && i < (long)ch.size(); i++) if (i >= 0) r += ch[i]; return Val(r); }
  if (fn == "has") return Val::B(a.find(kstr(b)) != std::string::npos);
  if (fn == "starts") { std::string q = kstr(b); return Val::B(a.compare(0, q.size(), q) == 0 && a.size() >= q.size()); }
  if (fn == "ends") { std::string q = kstr(b); return Val::B(a.size() >= q.size() && a.compare(a.size() - q.size(), q.size(), q) == 0); }
  if (fn == "index") { size_t i = a.find(kstr(b)); return Val(i == std::string::npos ? 0.0 : (double)cpLen(a.substr(0, i)) + 1); }
  if (fn == "replace") { std::string f = kstr(b), r = kstr(c); if (f.empty()) return Val(a); std::string o; size_t p = 0, q; while ((q = a.find(f, p)) != std::string::npos) { o += a.substr(p, q - p) + r; p = q + f.size(); } o += a.substr(p); return Val(o); }
  if (fn == "split") { std::string f = kstr(b); std::vector<Val> o; if (f.empty()) { for (auto &x : cps(a)) o.push_back(Val(x)); } else { size_t p = 0, q; while ((q = a.find(f, p)) != std::string::npos) { o.push_back(Val(a.substr(p, q - p))); p = q + f.size(); } o.push_back(Val(a.substr(p))); } return mkList(o); }
  if (fn == "repeat") { long n = std::max(0L, std::min(10000L, (long)std::floor(b.num()))); std::string o; for (long i = 0; i < n; i++) o += a; return Val(o); }
  if (fn == "decimals") { int d = (int)std::max(0.0, std::min(10.0, std::floor(b.num()))); char buf[512]; snprintf(buf, sizeof buf, "%.*f", d, a0.num()); return Val(std::string(buf)); }
  if (fn == "pad") { long n = std::max(0L, std::min(50L, (long)std::floor(b.num()))); std::string f = kstr(c); if (f.empty()) f = "0"; std::string s = a; while ((long)cpLen(s) < n) s = f + s; return Val(s); }
  if (fn == "len") return Val((double)cpLen(a));
  if (fn == "isNum") { std::string t = a; size_t s = t.find_first_not_of(" \t\n\r"); if (s == std::string::npos) return Val::B(false); return Val::B(!std::isnan(toNumber(Val(t)))); }
  return Val(a);
}
static void listOp(const std::string &op, std::vector<Val> &l, const Val &v, const Val &i) {
  if (op == "add") l.push_back(v); else if (op == "addFirst") l.insert(l.begin(), v);
  else if (op == "insert") { long k = std::max(0L, std::min((long)l.size(), kIdx(l.size(), i))); l.insert(l.begin() + k, v); }
  else if (op == "set") { long k = kIdx(l.size(), i); if (k >= 0 && k < 100000) { while ((long)l.size() < k) l.push_back(Val(0)); if ((long)l.size() == k) l.push_back(v); else l[k] = v; } }
  else if (op == "removeAt") { long k = kIdx(l.size(), i); if (k >= 0 && k < (long)l.size()) l.erase(l.begin() + k); }
  else if (op == "remove") { for (size_t k = 0; k < l.size(); k++) if (kSame(l[k], v)) { l.erase(l.begin() + k); break; } }
  else if (op == "removeAll") { for (long k = (long)l.size() - 1; k >= 0; k--) if (kSame(l[k], v)) l.erase(l.begin() + k); }
  else if (op == "clear") l.clear();
  else if (op == "shuffle") { for (long k = (long)l.size() - 1; k > 0; k--) { long j = (long)std::floor(rnd() * (k + 1)); std::swap(l[k], l[j]); } }
  else if (op == "sort") std::stable_sort(l.begin(), l.end(), [](const Val &x, const Val &y) { return kCmp(x, y) < 0; });
  else if (op == "reverse") std::reverse(l.begin(), l.end());
}
static bool kNumLike(const Val &v) { if (v.t == Val::NUM) return true; if (v.t != Val::STR) return false; size_t a = v.s.find_first_not_of(" \t\n\r"); return a != std::string::npos && !std::isnan(toNumber(v)); }
static Val kPlus(const Val &a, const Val &b) { if (a.t != Val::STR && b.t != Val::STR) return Val(a.num() + b.num()); if (kNumLike(a) && kNumLike(b)) return Val(a.num() + b.num()); return Val(kstr(a) + kstr(b)); }
static bool kEq(const Val &a, const Val &b) { if (kNumLike(a) && kNumLike(b)) return std::fabs(a.num() - b.num()) < 1e-9; return looseEq(a, b); }
static std::string typeOf(const Val &v) { switch (v.t) { case Val::NUL: return "nada"; case Val::LIST: return "lista"; case Val::OBJ: return "objeto"; case Val::BOOL: return "verdadero/falso"; case Val::NUM: return "número"; default: return "texto"; } }
static Val initVarC(const Json &v) {
  std::string ty = v["type"].str(); const Json &x = v["value"];
  if (ty == "lista") { std::string s = x.isNull() ? "" : x.str(); Val l = Val::list(); size_t p = 0; while (p <= s.size()) { size_t q = s.find(',', p); if (q == std::string::npos) q = s.size(); std::string it = s.substr(p, q - p); size_t a = it.find_first_not_of(" \t\n\r"), b = it.find_last_not_of(" \t\n\r"); it = a == std::string::npos ? "" : it.substr(a, b - a + 1);
      if (!it.empty()) { double n = toNumber(Val(it)); l.l->push_back(std::isnan(n) ? Val(it) : Val(n)); } p = q + 1; } return l; }
  if (ty == "texto") return Val(x.isNull() ? std::string() : x.str());
  return Val(x.num(0)); }
// ---- JSON para guardar ----
static std::string jsonEsc(const std::string &s) { std::string o = "\""; for (unsigned char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += (char)c; } else if (c == '\n') o += "\\n"; else if (c == '\r') o += "\\r"; else if (c == '\t') o += "\\t"; else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; } else o += (char)c; } return o + "\""; }
static std::string jsonOut(const Json &j) {
  switch (j.t) { case Json::NUL: return "null"; case Json::BOOL: return j.b ? "true" : "false"; case Json::NUM: return std::isfinite(j.n) ? jsNum(j.n) : "null"; case Json::STR: return jsonEsc(j.s);
    case Json::ARR: { std::string o = "["; for (size_t i = 0; i < j.a.size(); i++) { if (i) o += ","; o += jsonOut(j.a[i]); } return o + "]"; }
    default: { std::string o = "{"; bool f = true; for (auto &kv : j.o) { if (!f) o += ","; f = false; o += jsonEsc(kv.first) + ":" + jsonOut(kv.second); } return o + "}"; } } }
static Json saveClean(const Val &v) { if (v.isList()) { Json j; j.t = Json::ARR; for (auto &x : *v.l) j.a.push_back(saveClean(x)); return j; } if (v.isObj()) return Json(v.o->name.empty() ? std::string("objeto") : v.o->name); return vj(v); }
static std::string saveKey; static Json saveData; static bool saveLoaded = false;
static Json &saveD() { if (!saveLoaded) { saveLoaded = true; std::string s = plat::saveRead(saveKey); saveData = s.empty() ? Json() : parseJson(s.data(), s.size()); if (saveData.t != Json::OBJ) { saveData = Json(); saveData.t = Json::OBJ; } } return saveData; }
static void saveFlush() { plat::saveWrite(saveKey, jsonOut(saveD())); }

static std::mt19937 rng(12345);
static double rnd() { return std::uniform_real_distribution<double>(0, 1)(rng); }
// num(x == null ? d : x)   y   num(x || d)
static inline double N(const Json &j, const char *k, double d) { const Json &v = j[k]; return v.isNull() ? d : v.num(0); }
static inline double NO(const Json &j, const char *k, double d) { const Json &v = j[k]; return v.truthy() ? v.num(0) : d; }
static inline std::string SO(const Json &j, const char *k, const std::string &d = "") { const Json &v = j[k]; return v.truthy() ? v.str() : d; }
static inline bool T(const Json &j, const char *k) { return j[k].truthy(); }
static inline bool NF(const Json &j, const char *k) { const Json &v = j[k]; return !(v.t == Json::BOOL && !v.b); }
static inline bool hasList(const Json *l) { return l && l->t == Json::ARR && !l->a.empty(); }

// curvas de cambio gradual
typedef double (*EaseFn)(double);
static double bo(double k) { const double n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) { k -= 1.5 / d; return n * k * k + 0.75; } if (k < 2.5 / d) { k -= 2.25 / d; return n * k * k + 0.9375; } k -= 2.625 / d; return n * k * k + 0.984375; }
static std::map<std::string, std::function<double(double)>> EASE;
static void initEase() {
  typedef std::function<double(double)> F; const double P2 = M_PI * 2;
  std::map<std::string, F> base = { { "quad", [](double k) { return k * k; } }, { "cubic", [](double k) { return k * k * k; } }, { "quart", [](double k) { return pow(k, 4); } }, { "quint", [](double k) { return pow(k, 5); } },
    { "sine", [](double k) { return 1 - cos(k * M_PI / 2); } }, { "expo", [](double k) { return k == 0 ? 0 : pow(2, 10 * (k - 1)); } }, { "circ", [](double k) { return 1 - sqrt(std::max(0.0, 1 - k * k)); } },
    { "back", [](double k) { return k * k * (2.70158 * k - 1.70158); } }, { "elastic", [P2](double k) { return k == 0 || k == 1 ? k : -pow(2, 10 * (k - 1)) * sin((k - 1.075) * P2 / 0.3); } }, { "bounce", [](double k) { return 1 - bo(1 - k); } } };
  EASE["linear"] = [](double k) { return k; }; EASE["smooth"] = [](double k) { return k * k * (3 - 2 * k); }; EASE["fade"] = [](double k) { return k * k * k * (k * (k * 6 - 15) + 10); };
  for (auto &b : base) { F f = b.second; EASE[b.first + "In"] = f; EASE[b.first + "Out"] = [f](double k) { return 1 - f(1 - k); };
    EASE[b.first + "InOut"] = [f](double k) { return k < 0.5 ? f(k * 2) / 2 : 1 - f((1 - k) * 2) / 2; }; }
  EASE["bounceOut"] = bo; EASE["bounceIn"] = [](double k) { return 1 - bo(1 - k); };
}
static std::function<double(double)> easeOf(const std::string &n, const char *def = "smooth") { auto it = EASE.find(n); if (it != EASE.end()) return it->second; return EASE[def]; }
static std::string hex2(int v) { char b[4]; snprintf(b, 4, "%02x", std::max(0, std::min(255, v))); return b; }
static void rgbOf(const std::string &c0, int o[3]) { std::string c = c0.empty() ? "#ffffff" : c0; if (c[0] == '#') c = c.substr(1); if (c.size() == 3) { std::string d; for (char x : c) { d += x; d += x; } c = d; } unsigned v = strtoul(c.substr(0, 6).c_str(), nullptr, 16); o[0] = v >> 16 & 255; o[1] = v >> 8 & 255; o[2] = v & 255; }
static std::string lerpColor(const std::string &a, const std::string &b, double k) { int A[3], B[3]; rgbOf(a, A); rgbOf(b, B); std::string s = "#"; for (int i = 0; i < 3; i++) s += hex2((int)lround(A[i] + (B[i] - A[i]) * k)); return s; }

// =====================================================================
//  datos del juego
// =====================================================================
struct Layer { std::vector<int> t; bool back = false; std::string id; };
struct Scene {
  const Json *j; std::string id, name, kind, mode, bg; int cols = 20, rows = 12; double gravity = 0; int viewW = 640, viewH = 360; int bgTex = -1;
  std::vector<int> tiles; std::vector<Layer> layers; double camZoom = 1, activeMargin = 1; bool updateAll = false; double dim = 0;
};
static const Json *PJ; static std::vector<Asset> assets; static std::map<std::string, Asset *> assetById, assetByName; static std::vector<Scene> scenes;
static std::vector<std::pair<std::string, Json>> projVars; static std::vector<bool> varShow;
static std::set<std::string> soundKeys;

static int sceneIdx = 0; static std::vector<AP> actors; static std::map<std::string, Val> vars;
static std::set<std::string> keys, pressed, released; static std::vector<std::pair<std::string, std::string>> simQ; static std::vector<std::string> simUp; struct Click { double sx, sy, wx, wy; }; static std::vector<Click> clicks;
static std::map<long long, std::pair<AP, AP>> pairMap; static std::set<long long> contacts;
static bool hasOverlay = false; static std::string ovText; static bool ovWin = false;
static double gtime = 0; static int uidC = 1; static std::vector<AP> spawnQ; static double camX = 0, camY = 0, camPX = 0, camPY = 0; static bool camPOk = false;
static int pendingScene = -1;
static std::vector<CoP> coroutines;
struct Tween { AP obj; std::string prop; Val from, to; double dur, t = 0; std::function<double(double)> ease; bool col = false; bool isVar = false; std::string vkey; std::shared_ptr<struct Ctx> lcx; };   // isVar: variable global (lcx vacío) o local
static std::vector<Tween> tweens;
struct Toast { std::string text; double t; }; static std::vector<Toast> toasts, logLines;
// ---- multijugador (estado; la lógica está antes de loadScene) ----
struct NetSt { bool on = false, host = false; int id = -1, port = 0; std::string ips; std::set<int> peers; std::map<int, AP> pup; double sendT = 0, objT = 0, varT = 0; std::map<std::string, std::string> last; std::string lastP; int idle = 0; bool hadObj = false;
  int ui = 0; std::string input, msg, lastAddr; bool wasPaused = false; bool joining = false; struct Btn { float x, y, w, h; int k; }; std::vector<Btn> btns; } NETS;
static std::vector<std::string> netShared;
static void netSendJ(const Json &o) { if (NETS.on) plat::netSend(jsonOut(o)); }

struct Fx { int k; std::string text; double x, y, t, d = 0.8, r = 0; int f = 1; bool crit = false; }; static std::vector<Fx> fxs; // k: 0 slash 1 boom 2 num
struct Vfx { AP o; std::string k; double t = 0, dur, amp; int n; bool loop = false; }; static std::vector<Vfx> vfx;
static bool hasShake = false; static double shT = 0, shDur = 0, shAmp = 0;
static double camZoom = 1, camSmooth = 0.15; static bool camZT = false; static double czFrom, czTo, czT, czDur; static std::function<double(double)> czEase;
static AP camTarget; static bool camFixed = false; static double camFX = 0, camFY = 0;
struct Part { double x, y, vx, vy, t, life, rot, vr = 0, sz = 1, hue = 0; bool rb = false; const Json *p; std::string lid; }; static std::vector<Part> parts;
struct Corpse { Actor a; int an; double t, dur; }; static std::vector<Corpse> corpses;
static std::vector<AP> frameLadders, frameConveyors; static AP framePlayer;
struct UILayer { Scene *scene; int idx; std::vector<AP> actors; }; static std::vector<UILayer> uiLayers;
struct UIPtr { AP a; int kind; std::string key; }; static bool uiPtrOn = false; static UIPtr uiPtr; static std::set<std::string> uiKeys;

static Scene &S() { return scenes[sceneIdx]; }
static double W() { return S().cols * CELL; } static double H() { return S().rows * CELL; }
static bool overlap(const Actor &a, double bx, double by, double bw, double bh, double tol) { return a.x < bx + bw + tol && a.x + a.w > bx - tol && a.y < by + bh + tol && a.y + a.h > by - tol; }
static bool overlapA(const Actor &a, const Actor &b, double tol) { return overlap(a, b.x, b.y, b.w, b.h, tol); }
static double cellSpeed(double v) { return v * CELL; }
static double jumpV(double cells, double g) { return sqrt(2 * std::max(0.1, g) * std::max(0.1, cells) * CELL); }
static std::string interp(const std::string &t) {
  std::string o; size_t i = 0; while (i < t.size()) { if (t[i] == '{') { size_t e = i + 1; while (e < t.size() && (isalnum((unsigned char)t[e]) || t[e] == '_')) e++; if (e < t.size() && t[e] == '}' && e > i + 1) { std::string k = t.substr(i + 1, e - i - 1); auto it = vars.find(k); if (it != vars.end()) { o += kstr(it->second); i = e + 1; continue; } } } o += t[i++]; } return o; }

static void playSound(const std::string &k);
static void killObj(AP t, AP src, bool silent = false);
static bool hurt(AP t, double dmg, AP src, bool force = false);
static CoP runScript(const Json *list, AP self, std::map<std::string, Val> params = {}, bool global = false);
static void fireLogic(AP a, const std::string &trig, std::map<std::string, Val> params = {}, std::function<bool(const Json &)> test = nullptr);
static void openUI(int i); static void closeUI(int i); static int uiSceneIndex(const std::string &ref);
static void loadScene(int i); static void netSlaves(); static void netTick(double dt); static void netLobbyOpen(); static void netEnd(const std::string &msg); static void setRGBA(float r, float g, float b, float a);

// =====================================================================
//  animaciones
// =====================================================================
static int findAnim(const Actor &a, const std::string &name) { // -1 main, >=0 índice, -2 no existe
  if (name.empty()) return -2; if (name == (a.mainAnim.empty() ? std::string("quieto") : a.mainAnim)) return -1;
  for (size_t i = 0; i < a.as->vis.anims.size(); i++) if (a.as->vis.anims[i].name == name) return (int)i; return -2; }
static const Anim &animRef(const Actor &a, int i) { return i >= 0 ? a.as->vis.anims[i] : a.as->vis.main; }
static double animDur(const Actor &a, int i) { const Anim &an = animRef(a, i); double fps = an.fps > 0 ? an.fps : 6; return std::max<size_t>(1, an.f.size()) / fps; }

// =====================================================================
//  creación de objetos
// =====================================================================
static Json sval(const Json &j, const char *k) { return j[k]; }
static void shapeBox(const Json &c, double sw, double sh, double &x, double &y, double &w, double &h) {
  double cx = sw / 2 + c["ox"].num(0), cy = sh / 2 + c["oy"].num(0); std::string ty = c["type"].str();
  if (ty == "circle") { double r = std::max(1.0, c["r"].truthy() ? c["r"].num(0) : std::min(sw, sh) / 2); x = cx - r; y = cy - r; w = h = r * 2; return; }
  if (ty == "poly" && c["pts"].size() >= 3) { double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (auto &p : c["pts"].a) { double px = p.at(0).num(0), py = p.at(1).num(0); x0 = std::min(x0, px); y0 = std::min(y0, py); x1 = std::max(x1, px); y1 = std::max(y1, py); } x = cx + x0; y = cy + y0; w = std::max(1.0, x1 - x0); h = std::max(1.0, y1 - y0); return; }
  w = std::max(1.0, c["w"].truthy() ? c["w"].num(0) : sw); h = std::max(1.0, c["h"].truthy() ? c["h"].num(0) : sh); x = cx - w / 2; y = cy - h / 2;
}
static void applyBodyShape(Actor &a, const Json &c) {
  double bx, by, bw, bh; shapeBox(c, a.w, a.h, bx, by, bw, bh);
  if (fabs(bx) < 0.01 && fabs(by) < 0.01 && fabs(bw - a.w) < 0.01 && fabs(bh - a.h) < 0.01 && c["type"].str() == "rect") return;
  a.hasSpr = true; a.sbx = bx; a.sby = by; a.sw = a.w; a.sh = a.h; a.x += bx; a.y += by; a.w = bw; a.h = bh; a.shapeJ = &c;
}
static void setupComps(Actor &a) {
  const Json &as = *a.j; a.C.clear();
  for (auto &c : as["comps"].a) { std::string ty = c["type"].str(); if (!ty.empty()) a.C[ty] = c; }
  a.logics = &as["logics"];
  if (as.has("comps")) {
    a.team = as["team"].truthy() ? as["team"].str() : "neutral";
    if (a.has("Body")) { a.physics = "dinamico"; a.gravityScale = N(*a.c("Body"), "gScale", 1); }
    else if (a.has("Bloqueador")) { a.physics = "estatico"; a.solid = NF(*a.c("Bloqueador"), "isBlock"); a.oneWay = T(*a.c("Bloqueador"), "oneWay"); }
    else if (!a.has("Bullet")) a.physics = "ninguna";
    if (a.has("Mover") && (*a.c("Mover"))["moveType"].str() == "jugador") { a.cameraFollow = true; if (a.team == "neutral") a.team = "jugador"; }
    if (a.has("Hper")) { a.c("Hper")->set("hp") = Json(NO(*a.c("Hper"), "hpMax", 1)); a.lock = 0; }
    if (a.has("Mover")) { a.moving = (*a.c("Mover"))["moveType"].str() != "quieto"; a.jumps = 0; }
    if (a.has("Gun")) a.gunT = 0;
    if (a.has("Bullet")) a.life = NO(*a.c("Bullet"), "lifeTime", 3);
    if (a.has("GameLabel")) { Json &l = *a.c("GameLabel"); a.text = l["text"].str(); a.fontSize = NO(l, "size", 22); a.textColor = SO(l, "color", "#ffffff"); }
    if (a.has("RigidBody")) { Json &r = *a.c("RigidBody"); bool st = r["bodyType"].str() == "estatico"; a.physics = st ? "estatico" : "dinamico"; a.solid = st; a.gravityScale = N(r, "gScale", 1); }
    if (a.has("SingleSidePlatform") && !a.has("Body")) { Json &sp = *a.c("SingleSidePlatform"); bool top = NF(sp, "top"), any = top || T(sp, "bottom") || T(sp, "left") || T(sp, "right"); a.physics = "estatico"; a.solid = any; a.oneWay = top && !T(sp, "bottom") && !T(sp, "left") && !T(sp, "right"); }
    if (a.has("Switch")) a.on = (*a.c("Switch"))["begStatus"].str() == "on";
    if (a.has("Lurker")) { Json &l = *a.c("Lurker"); a.lurkOn = l["state"].str() != "oculto"; double v = (a.lurkOn ? l["showTime"] : l["hideTime"]).num(0); a.lurkT = v ? v : 1; }
    if (a.has("Bomb") && NF(*a.c("Bomb"), "auto")) { a.hasBomb = true; a.bombT = N(*a.c("Bomb"), "detonateTime", 1); }
    if (a.has("Gun")) a.mag = (int)NO(*a.c("Gun"), "magCapacity", 0);
    if (a.has("Sword")) a.swT = 0;
    if (a.has("Bullet")) { Json &b = *a.c("Bullet"); a.bounce = (int)NO(b, "reflectCnt", 0); a.through = T(b, "pierce") ? 9999 : (int)NO(b, "throughtCnt", 0); }
    a.tag = a.team;
  }
  if (a.has("Collider") || a.has("Switch") || a.has("Lurker") || a.has("Interactive") || a.has("Bomb")) a.touchy = true;
}
static AP inst(Asset *as, double x, double y, int face) {
  AP p = std::make_shared<Actor>(); Actor &a = *p; const Json &j = *as->j;
  a.as = as; a.j = as->j; a.name = j["name"].str(); a.team = j["team"].str(); a.tag = a.team; a.assetId = as->id;
  a.w = j["w"].num(32); a.h = j["h"].num(32); a.x = x; a.y = y; a.face = face ? face : 1;
  a.rot = j["angle"].num(0); if (!j["opacity"].isNull() && !(j["opacity"].t == Json::STR && j["opacity"].s.empty())) { a.hasAlpha = true; a.alpha = std::max(0.0, std::min(1.0, j["opacity"].num(0) / 100)); }
  if (j["active"].t == Json::BOOL && !j["active"].b) a.hidden = true; if (T(j, "hidden")) a.hidden = true;
  a.hud = T(j, "hud"); a.always = T(j, "always"); a.layer = (int)j["layer"].num(0);
  a.physics = j["physics"].truthy() ? j["physics"].str() : "ninguna"; a.gravityScale = j["gravityScale"].isNull() ? 1 : j["gravityScale"].num(0); a.solid = T(j, "solid"); a.oneWay = T(j, "oneWay"); a.cameraFollow = T(j, "cameraFollow");
  a.color = SO(j, "color", "#888888"); a.shape = j["shape"].str(); a.tint = j["tint"].str(); a.blend = j["blend"].str(); a.text = j["text"].str(); a.textColor = SO(j, "textColor", "#ffffff"); a.fontSize = NO(j, "fontSize", 22);
  a.mainAnim = j["mainAnim"].str(); a.flip = NF(j, "flip"); a.flipX = T(j, "flipX"); a.flipY = T(j, "flipY");
  a.anchorX = j["anchorX"].isNull() ? 0.5 : j["anchorX"].num(0.5); a.anchorY = j["anchorY"].isNull() ? 0.5 : j["anchorY"].num(0.5);
  if (!j["scale"].isNull()) a.scale = j["scale"].num(1);
  a.uid = uidC++; a.scripts = &j["scripts"];
  for (auto &sc : j["scripts"].a) a.ev.insert(sc["ev"].str());
  std::string cat = j["cat"].str();
  if (j["col"].has("type") && cat != "tile" && cat != "deco" && cat != "ui") applyBodyShape(a, j["col"]);
  setupComps(a);
  if (a.logics && a.logics->t == Json::ARR) for (auto &l : a.logics->a) if (l["off"].truthy()) a.lgOff.insert(l["id"].str());
  if (j["collide"].t == Json::BOOL && !j["collide"].b) a.noCol = true; if (j["contacts"].t == Json::BOOL && !j["contacts"].b) a.noTouch = true;
  bool lt = false; for (auto &l : (*a.logics).a) { std::string tr = l["trig"].str(); if (tr == "touch" || tr == "untouch") lt = true; }
  a.touchy = a.touchy || a.ev.count("choque") || lt || a.has("Damager") || a.has("PickProp") || a.has("Spring") || a.has("Portal") || a.has("TrapPlatform") || a.has("Hper");
  return p;
}
static const Json *EV(const Actor &a, const char *comp, const char *key) { auto it = a.as->comps.find(comp); if (it == a.as->comps.end()) return nullptr; const Json &l = (*it->second)[key]; return hasList(&l) ? &l : nullptr; }
static const Json *GEV(const Actor &a, const char *key) { const Json &l = (*a.j)[key]; return hasList(&l) ? &l : nullptr; }

// formas (SAT)
struct WS { bool circ; double x, y, r; std::vector<std::array<double, 2>> pts; std::vector<std::array<int, 3>> tris; };   // tris = triángulos si la forma es cóncava (una «C»)
// ---- polígonos cóncavos: se parten en triángulos (recorte de orejas); vacío = convexo ----
static std::vector<std::array<int, 3>> triangulateJ(const Json &ptsJ) {
  static std::map<const Json *, std::vector<std::array<int, 3>>> cache; auto it = cache.find(&ptsJ); if (it != cache.end()) return it->second;
  std::vector<std::array<double, 2>> P; for (auto &p : ptsJ.a) P.push_back({ p.at(0).num(0), p.at(1).num(0) });
  int n = (int)P.size(); std::vector<std::array<int, 3>> tris; bool concave = false; int sg = 0;
  for (int i = 0; i < n; i++) { auto &a = P[i], &b = P[(i + 1) % n], &c = P[(i + 2) % n]; double cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (fabs(cr) < 1e-9) continue; int q = cr > 0 ? 1 : -1; if (sg && q != sg) concave = true; sg = q; }
  if (concave) {
    std::vector<int> idx; for (int i = 0; i < n; i++) idx.push_back(i); double area = 0; for (int i = 0; i < n; i++) area += P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1]; if (area < 0) std::reverse(idx.begin(), idx.end());
    auto cross = [&](int a, int b, int c) { return (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); };
    auto inside = [&](int k, int a, int b, int c) { const double e = 1e-7; return cross(a, b, k) > e && cross(b, c, k) > e && cross(c, a, k) > e; };
    while (idx.size() > 3) {
      bool cut = false;
      for (size_t i = 0; i < idx.size(); i++) {
        int a = idx[(i + idx.size() - 1) % idx.size()], b = idx[i], c = idx[(i + 1) % idx.size()]; if (cross(a, b, c) <= 1e-9) continue;
        bool ok = true; for (int k : idx) { if (k == a || k == b || k == c) continue; if (inside(k, a, b, c)) { ok = false; break; } }
        if (ok) { tris.push_back({ a, b, c }); idx.erase(idx.begin() + i); cut = true; break; }
      }
      if (!cut) { for (size_t k = 1; k + 1 < idx.size(); k++) tris.push_back({ idx[0], idx[k], idx[k + 1] }); idx.clear(); break; }
    }
    if (idx.size() == 3) tris.push_back({ idx[0], idx[1], idx[2] });
  }
  cache[&ptsJ] = tris; return tris;
}
static WS worldShape(const Actor &a, const Json &c, bool box, double bx, double by, double bw, double bh) {
  int fl = a.face == -1 && a.flip && !a.noFlip ? -1 : 1; double cx, cy;
  if (box) { cx = a.x + a.w / 2 - (bx + bw / 2 - (a.hasSpr ? a.sw : a.w) / 2) * fl; cy = a.y + a.h / 2 - (by + bh / 2 - (a.hasSpr ? a.sh : a.h) / 2); } else { cx = a.x + a.w / 2; cy = a.y + a.h / 2; }
  double ox = cx + c["ox"].num(0) * fl, oy = cy + c["oy"].num(0); std::string ty = c["type"].str(); WS s; s.circ = false;
  if (ty == "circle") { s.circ = true; s.x = ox; s.y = oy; s.r = std::max(1.0, c["r"].truthy() ? c["r"].num(0) : 1); return s; }
  if (ty == "poly" && c["pts"].size() >= 3) { for (auto &p : c["pts"].a) s.pts.push_back({ ox + p.at(0).num(0) * fl, oy + p.at(1).num(0) }); s.tris = triangulateJ(c["pts"]); return s; }
  double w = (c["w"].truthy() ? c["w"].num(0) : a.w) / 2, h = (c["h"].truthy() ? c["h"].num(0) : a.h) / 2; s.pts = { { ox - w, oy - h }, { ox + w, oy - h }, { ox + w, oy + h }, { ox - w, oy + h } }; return s;
}
static WS bodyWS(const Actor &a) { if (!a.shapeJ || (*a.shapeJ)["type"].str() == "rect") { WS s; s.circ = false; s.pts = { { a.x, a.y }, { a.x + a.w, a.y }, { a.x + a.w, a.y + a.h }, { a.x, a.y + a.h } }; return s; }
  double bx, by, bw, bh; shapeBox(*a.shapeJ, a.sw, a.sh, bx, by, bw, bh); return worldShape(a, *a.shapeJ, true, bx, by, bw, bh); }
static bool sensorWS(Actor &a, WS &out) { Json *C = a.c("Collider"); if (!C) return false; const Json &c = (*C)["shape"]; if (!c.has("type")) return false;
  if (a.shapeJ) { double bx, by, bw, bh; shapeBox(*a.shapeJ, a.sw, a.sh, bx, by, bw, bh); out = worldShape(a, c, true, bx, by, bw, bh); } else out = worldShape(a, c, false, 0, 0, 0, 0); return true; }
static bool convexHit(const WS &A, const WS &B, double eps);
static std::vector<WS> shapePieces(const WS &S) { std::vector<WS> r; if (S.tris.empty()) { r.push_back(S); return r; } for (auto &t : S.tris) { WS p; p.circ = false; p.x = p.y = p.r = 0; p.pts = { S.pts[t[0]], S.pts[t[1]], S.pts[t[2]] }; r.push_back(p); } return r; }
static bool shapesHit(const WS &A, const WS &B, double eps = 0) {
  if (A.tris.empty() && B.tris.empty()) return convexHit(A, B, eps);
  for (auto &a : shapePieces(A)) for (auto &b : shapePieces(B)) if (convexHit(a, b, eps)) return true;
  return false;
}
static bool convexHit(const WS &A, const WS &B, double eps) {
  if (A.circ && B.circ) return hypot(A.x - B.x, A.y - B.y) <= A.r + B.r - eps; if (A.circ) return convexHit(B, A, eps);
  std::vector<std::array<double, 2>> axes; auto add = [&](const std::vector<std::array<double, 2>> &P) { for (size_t i = 0; i < P.size(); i++) { auto p1 = P[i], p2 = P[(i + 1) % P.size()]; double nx = p1[1] - p2[1], ny = p2[0] - p1[0], l = hypot(nx, ny); if (l == 0) l = 1; axes.push_back({ nx / l, ny / l }); } };
  add(A.pts); if (!B.circ) add(B.pts); else { double bd = 1e18; std::array<double, 2> best = { 0, 0 }; for (auto &p : A.pts) { double d = (p[0] - B.x) * (p[0] - B.x) + (p[1] - B.y) * (p[1] - B.y); if (d < bd) { bd = d; best = p; } } double l = sqrt(bd); if (l == 0) l = 1; axes.push_back({ (best[0] - B.x) / l, (best[1] - B.y) / l }); }
  for (auto &ax : axes) { double a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18;
    for (auto &p : A.pts) { double d = p[0] * ax[0] + p[1] * ax[1]; a0 = std::min(a0, d); a1 = std::max(a1, d); }
    if (!B.circ) for (auto &p : B.pts) { double d = p[0] * ax[0] + p[1] * ax[1]; b0 = std::min(b0, d); b1 = std::max(b1, d); } else { double d = B.x * ax[0] + B.y * ax[1]; b0 = d - B.r; b1 = d + B.r; }
    if (a1 < b0 + eps || b1 < a0 + eps) return false; }
  return true;
}
static bool bodiesTouch(const Actor &a, const Actor &b) { if (!a.shapeJ && !b.shapeJ) return true; return shapesHit(bodyWS(a), bodyWS(b)); }

// =====================================================================
//  propiedades
// =====================================================================
static double r2(double v) { return std::round(v * 100) / 100; }
static std::map<std::string, std::string> teamAlias;   // nombre (minúsculas) -> id de los equipos propios
static std::string lc(std::string s) { for (auto &c : s) c = (char)tolower((unsigned char)c); return s; }
static Val getProp(const AP &ap, const std::string &path) {
  if (!ap) return Val(0); Actor &a = *ap; size_t d = path.find('.'); std::string comp = path.substr(0, d), prop = d == std::string::npos ? "" : path.substr(d + 1);
  if (comp == "Var") { auto it = a.ovars.find(prop); return it == a.ovars.end() ? Val(0) : it->second; }
  if (comp == "GameObject") {
    if (prop == "name") return Val(a.name); if (prop == "team") return Val(a.team); if (prop == "x") return Val(r2(a.x / CELL)); if (prop == "y") return Val(r2(a.y / CELL));
    if (prop == "angle") return Val(a.rot); if (prop == "opacity") return Val(std::round(a.alpha * 100)); if (prop == "active") return Val::B(!a.hidden); if (prop == "color") return Val(a.tint.empty() ? std::string("#ffffff") : a.tint);
    if (prop == "width") return Val(a.w / CELL); if (prop == "height") return Val(a.h / CELL); if (prop == "vx") return Val(a.vx / CELL); if (prop == "vy") return Val(a.vy / CELL);
    if (prop == "face") return Val(a.face ? a.face : 1); if (prop == "scale") return Val(a.scale); if (prop == "cx") return Val(r2((a.x + a.w / 2) / CELL)); if (prop == "cy") return Val(r2((a.y + a.h / 2) / CELL));
    if (prop == "grounded") return Val::B(a.grounded); if (prop == "hidden") return Val::B(a.hidden);
    if (prop == "collide") return Val::B(!a.noCol); if (prop == "contacts") return Val::B(!a.noTouch); return Val(0);
  }
  if (comp == "Switch" && prop == "status") return Val::B(a.on);
  if (comp == "Gun" && prop == "bulletInMag") return Val(a.mag);
  Json *c = a.c(comp.c_str()); if (!c) return Val(0); const Json &v = (*c)[prop]; if (v.isNull() && !c->has(prop.c_str())) return Val(); return jv(v);
}
static void setProp(const AP &ap, const std::string &path, const Val &v) {
  if (!ap) return; Actor &a = *ap; size_t d = path.find('.'); std::string comp = path.substr(0, d), prop = d == std::string::npos ? "" : path.substr(d + 1);
  if (comp == "Var") { a.ovars[prop] = v; return; }
  if (comp == "GameObject") {
    if (prop == "name") a.name = v.str(); else if (prop == "team") { std::string q = v.str(), lq = lc(q); auto ta = teamAlias.find(lq); a.team = ta != teamAlias.end() ? ta->second : q; a.tag = a.team; } else if (prop == "x") a.x = v.num() * CELL; else if (prop == "y") a.y = v.num() * CELL;
    else if (prop == "angle") a.rot = v.num(); else if (prop == "opacity") { a.alpha = std::max(0.0, std::min(1.0, v.num() / 100)); a.hasAlpha = true; } else if (prop == "active") a.hidden = !v.truthy();
    else if (prop == "color") a.tint = v.str(); else if (prop == "width") a.w = std::max(1.0, v.num() * CELL); else if (prop == "height") a.h = std::max(1.0, v.num() * CELL);
    else if (prop == "vx") a.vx = v.num() * CELL; else if (prop == "vy") a.vy = v.num() * CELL; else if (prop == "face") a.face = v.num() < 0 ? -1 : 1; else if (prop == "scale") a.scale = std::max(0.0, v.num());
    else if (prop == "cx") a.x = v.num() * CELL - a.w / 2; else if (prop == "cy") a.y = v.num() * CELL - a.h / 2; else if (prop == "hidden") a.hidden = v.truthy();
    else if (prop == "collide") a.noCol = !v.truthy(); else if (prop == "contacts") a.noTouch = !v.truthy();
    return;
  }
  Json *c = a.c(comp.c_str()); if (!c) return; c->set(prop) = vj(v);
  if (comp == "GameLabel") { if (prop == "text") a.text = v.str(); if (prop == "size") a.fontSize = v.num(); if (prop == "color") a.textColor = v.str(); }
  if (comp == "Body" && prop == "gScale") a.gravityScale = v.num();
  if (comp == "Hper" && prop == "hp" && v.num() <= 0) killObj(ap, nullptr);
}

// =====================================================================
//  expresiones
// =====================================================================
static AP findObj(const std::string &n) { for (auto &o : actors) if (!o->dead && o->name == n) return o; return nullptr; }
static AP playerObj() { if (framePlayer && !framePlayer->dead) return framePlayer; for (auto &o : actors) if (!o->dead && o->has("Mover") && (*o->c("Mover"))["moveType"].str() == "jugador") return o; for (auto &o : actors) if (!o->dead && o->cameraFollow) return o; return nullptr; }
static Asset *findAsset(const std::string &n) { auto it = assetById.find(n); if (it != assetById.end()) return it->second; auto i2 = assetByName.find(n); return i2 == assetByName.end() ? nullptr : i2->second; }
static bool keyHit(const std::set<std::string> &s, const std::string &k) { if (k == "any") return !s.empty(); return s.count(k) > 0; }
static Val callFn(Val t, const std::string &fn, std::vector<Val> &args, Ctx *cx);
static Val sysProp(const std::string &p) {
  if (p == "netOn") return Val::B(NETS.on); if (p == "netHost") return Val::B(NETS.on && NETS.host); if (p == "netId") return Val(NETS.on ? (double)NETS.id : 0.0); if (p == "netPlayers") return Val(NETS.on ? (double)NETS.peers.size() + 1 : 1.0); if (p == "netPort") return Val(NETS.on ? (double)NETS.port : 0.0);
  if (p == "time") return Val(r2(gtime)); if (p == "scene") return Val(S().name); if (p == "objCount") return Val((double)actors.size()); if (p == "camZoom") return Val(r2(camZoom));
  if (p == "camX") return Val(camX / CELL); if (p == "camY") return Val(camY / CELL);
  if (p == "mouseX") return Val(std::round((mouseSX / camZoom + camX) / CELL * 100) / 100); if (p == "mouseY") return Val(std::round((mouseSY / camZoom + camY) / CELL * 100) / 100); if (p == "mouseDown") return Val::B(mouseDown);
  if (p == "screenW") return Val(S().viewW / CELL); if (p == "screenH") return Val(S().viewH / CELL);
  if (p == "clock") return Val((double)time(nullptr));
  if (p == "year" || p == "month" || p == "day" || p == "weekday" || p == "hour" || p == "minute" || p == "second") { time_t t = time(nullptr); struct tm L; struct tm *lp = localtime(&t); if (!lp) return Val(0); L = *lp;
    if (p == "year") return Val(L.tm_year + 1900); if (p == "month") return Val(L.tm_mon + 1); if (p == "day") return Val(L.tm_mday); if (p == "weekday") return Val((L.tm_wday + 6) % 7 + 1); if (p == "hour") return Val(L.tm_hour); if (p == "minute") return Val(L.tm_min); return Val(L.tm_sec); }
  if (p == "fps") return Val(g_measuredFps); if (p == "resW") return Val(S().viewW ? S().viewW : 640); if (p == "resH") return Val(S().viewH ? S().viewH : 360);
  if (p == "timeScale") return Val(g_timeScale); if (p == "paused") return Val::B(g_paused); if (p == "fullscreen") return Val::B(plat::isFullscreen());
  return Val(0); }
static Val callFuncNow(Val t, const std::string &name, const std::vector<Val> &args, Ctx &cx);
static std::map<std::string, Val> funcParams(AP caller, const std::vector<Val> &a) { auto A = [&](size_t i) { return i < a.size() ? a[i] : Val(0); }; return { { "Quién llama", Val(caller) }, { "Valor", A(0) }, { "Valor 2", A(1) }, { "Valor 3", A(2) } }; }
static std::vector<AP> objFilter(const std::string &f, const std::string &v) { std::vector<AP> r; for (auto &o : actors) if (!o->dead && !o->hud && (f == "todos" || (f == "equipo" && o->team == v) || (f == "nombre" && o->name == v) || (f == "recurso" && (o->assetId == v || o->name == v)))) r.push_back(o); return r; }
static Val ev(const Json &e, Ctx &cx) {
  if (e.t != Json::OBJ) return Val(0);
  const std::string &k = e["e"].s;
  auto A = [&]() { return ev(e["a"], cx); }; auto Bv = [&]() { return ev(e["b"], cx); };
  if (k == "num") return Val(e["v"].num(0)); if (k == "str") return Val(e["v"].isNull() ? std::string() : e["v"].str()); if (k == "bool") return Val::B(e["v"].truthy()); if (k == "color") return jv(e["v"]);
  if (k == "var") { auto it = cx.locals.find(e["name"].str()); return it != cx.locals.end() ? it->second : Val(0); }
  if (k == "gvar") { auto it = vars.find(e["name"].str()); return it != vars.end() ? it->second : Val(0); }
  if (k == "self") return Val(cx.self); if (k == "param") { auto it = cx.params.find(e["name"].str()); return it != cx.params.end() && it->second.truthy() ? it->second : Val(); }
  if (k == "player") return Val(playerObj()); if (k == "obj") return Val(findObj(e["name"].str())); if (k == "none") return Val();
  if (k == "prop") { Val t = ev(e["target"], cx); return t.isObj() ? getProp(t.o, e["prop"].str()) : Val(0); }
  if (k == "call") { Val t = ev(e["target"], cx); std::vector<Val> args; for (auto &x : e["args"].a) args.push_back(ev(x, cx)); return callFn(t, e["fn"].str(), args, &cx); }
  if (k == "sysprop") return sysProp(e["prop"].str());
  if (k == "arith") { Val a = A(), b = Bv(); std::string op = e["op"].str(); if (op == "+") return kPlus(a, b);
    if (op == "-") return Val(a.num() - b.num()); if (op == "×" || op == "*") return Val(a.num() * b.num()); if (op == "÷" || op == "/") return Val(b.num() == 0 ? 0 : a.num() / b.num()); return Val(0); }
  if (k == "mod") { double b = Bv().num(); if (!b) return Val(0); return Val(fmod(fmod(A().num(), b) + b, b)); }
  if (k == "cmp") { Val a = A(), b = Bv(); std::string op = e["op"].str(); if (op == "=") return Val::B(kEq(a, b)); if (op == "≠") return Val::B(!kEq(a, b));
    if (op == ">") return Val::B(a.num() > b.num()); if (op == "<") return Val::B(a.num() < b.num()); if (op == "≥") return Val::B(a.num() >= b.num()); if (op == "≤") return Val::B(a.num() <= b.num()); return Val::B(false); }
  if (k == "and") return Val::B(A().truthy() && Bv().truthy()); if (k == "or") return Val::B(A().truthy() || Bv().truthy()); if (k == "not") return Val::B(!A().truthy());
  if (k == "rand") { double a = A().num(), b = Bv().num(), lo = std::min(a, b), hi = std::max(a, b); if (lo == floor(lo) && hi == floor(hi)) return Val(lo + floor(rnd() * (hi - lo + 1))); return Val(lo + rnd() * (hi - lo)); }
  if (k == "math2") { double a = A().num(), b = Bv().num(); std::string f = e["fn"].str(); if (f == "min") return Val(std::min(a, b)); if (f == "max") return Val(std::max(a, b)); if (f == "pow") return Val(pow(a, b)); if (f == "atan2") return Val(atan2(a, b) * 180 / M_PI); if (f == "hypot") return Val(hypot(a, b)); return Val(0); }
  if (k == "clamp") { double v = A().num(), lo = Bv().num(), hi = ev(e["c"], cx).num(); return Val(std::max(std::min(lo, hi), std::min(std::max(lo, hi), v))); }
  if (k == "pick") { std::vector<const Json *> l; for (auto &x : e["items"].a) if (x.truthy()) l.push_back(&x); return l.empty() ? Val(0) : ev(*l[(size_t)floor(rnd() * l.size())], cx); }
  if (k == "chance") return Val::B(rnd() * 100 < A().num()); if (k == "cond") return ev(e["c"], cx).truthy() ? A() : Bv();
  if (k == "math") { double a = A().num(); std::string f = e["fn"].str();
    if (f == "round") return Val(floor(a + 0.5)); if (f == "floor") return Val(floor(a)); if (f == "ceil") return Val(ceil(a)); if (f == "abs") return Val(fabs(a)); if (f == "sqrt") return Val(sqrt(std::max(0.0, a)));
    if (f == "sin") return Val(sin(a * M_PI / 180)); if (f == "cos") return Val(cos(a * M_PI / 180)); if (f == "tan") return Val(tan(a * M_PI / 180)); if (f == "neg") return Val(-a); if (f == "sign") return Val((double)((a > 0) - (a < 0)));
    if (f == "log") return Val(log10(std::max(1e-9, a))); if (f == "ln") return Val(log(std::max(1e-9, a))); if (f == "asin") return Val(asin(std::max(-1.0, std::min(1.0, a))) * 180 / M_PI); if (f == "acos") return Val(acos(std::max(-1.0, std::min(1.0, a))) * 180 / M_PI); if (f == "atan") return Val(atan(a) * 180 / M_PI); return Val(a); }
  if (k == "keyDown") return Val::B(keyHit(keys, SO(e, "key", "KeyX")));
  if (k == "exists") { Val t = A(); return Val::B(t.isObj() && !t.o->dead); }
  if (k == "isTeam") { Val t = A(); return Val::B(t.isObj() && t.o->team == e["team"].str()); }
  if (k == "isAsset") { Val t = A(); return Val::B(t.isObj() && (t.o->assetId == e["asset"].str() || t.o->name == e["asset"].str())); }
  if (k == "toStr") return Val(kstr(A())); if (k == "toNum") return Val(A().num()); if (k == "len") { Val v = A(); if (v.isList()) return Val((double)v.l->size()); std::string s = kstr(v); size_t n = 0; for (unsigned char c : s) if ((c & 0xC0) != 0x80) n += (c >= 0xF0 ? 2 : 1); return Val((double)n); }
  if (k == "list") { Val l = Val::list(); for (auto &x : e["items"].a) l.l->push_back(ev(x, cx)); return l; }
  if (k == "lget") return listGet(ev(e["l"], cx), ev(e["i"], cx));
  if (k == "lfn") return listFn(e["fn"].str(), ev(e["l"], cx), e.has("a") ? A() : Val());
  if (k == "tfn") return textFn(e["fn"].str(), A(), e.has("b") ? Bv() : Val(), e.has("c") ? ev(e["c"], cx) : Val());
  if (k == "objList") { std::vector<Val> o; for (auto &a : objFilter(SO(e, "filter", "todos"), e["value"].str())) o.push_back(Val(a)); return mkList(o); }
  if (k == "typeOf") return Val(typeOf(A()));
  if (k == "callf") { Val t = e.has("target") ? ev(e["target"], cx) : Val(cx.self); std::vector<Val> args; for (auto &x : e["args"].a) args.push_back(ev(x, cx)); return callFuncNow(t, e["name"].str(), args, cx); }
  return Val(0);
}

// =====================================================================
//  sonido
// =====================================================================
// ---- sonido con distancia y músicas (cada música tiene una variable: sonando / pausa / apagada) ----
struct ShaderFx { std::string name, code; bool on = true; int id = 0; bool built = false; };
static std::vector<ShaderFx> shaders; static double shaderT0 = 0;
struct PosSnd { int vid; AP a; double dist, vol; };
static std::vector<PosSnd> posSnds;
struct Music { std::string name, sound; bool loop = true; double vol = 80, cvol = -1; int vid = 0; bool started = false; };
static std::vector<Music> musics;
static std::string sndKey(const std::string &k) { return soundKeys.count(k) ? k : (soundKeys.count("~" + k) ? "~" + k : std::string()); }
static void earPos(double &x, double &y) { for (auto &a : actors) if (a->cameraFollow && !a->dead) { x = a->x + a->w / 2; y = a->y + a->h / 2; return; } x = camX + S().viewW / camZoom / 2; y = camY + S().viewH / camZoom / 2; }
static double distGain(const AP &a, double dist) { if (!a || !(dist > 0)) return 1; double ex, ey; earPos(ex, ey); double d = hypot(a->x + a->w / 2 - ex, a->y + a->h / 2 - ey) / CELL; return std::max(0.0, std::min(1.0, 1 - d / dist)); }
static int playAt(const std::string &k, AP a, double dist, double vol, bool loop) { std::string key = sndKey(k); if (key.empty()) return 0; vol = std::max(0.0, std::min(1.0, vol)); int id = plat::soundStart(key, (float)(vol * distGain(a, dist)), loop); if (id) posSnds.push_back({ id, a, dist, vol }); return id; }
static std::string musicWant(const Val &v) { std::string t = caseConv(kstr(v), false); size_t a = t.find_first_not_of(" \t"), b = t.find_last_not_of(" \t"); t = a == std::string::npos ? "" : t.substr(a, b - a + 1);
  static const std::set<std::string> on = { "sonando", "sonar", "play", "encendida", "encender", "continuar", "on", "si", "sí", "true", "1" }, pa = { "pausa", "pausada", "pausar", "pause" };
  return on.count(t) ? "sonando" : pa.count(t) ? "pausa" : "apagada"; }
static void startSource(AP a) { Json *c = a->c("SoundSource"); if (!c) return; if (a->sndVid) plat::voiceStop(a->sndVid); a->sndVid = playAt(SO(*c, "sound", "coin1"), a, NO(*c, "dist", 10), NO(*c, "volume", 80) / 100, !(*c)["loop"].t == Json::BOOL || (*c)["loop"].b); }
static void musicFn(const std::string &name, const std::string &act) { for (auto &m : musics) if (m.name == name) {
    if (act == "sonar" || act.empty()) { if (m.vid) plat::voiceStop(m.vid); m.vid = 0; vars[name] = Val(std::string("sonando")); } else if (act == "continuar") vars[name] = Val(std::string("sonando")); else if (act == "pausar") vars[name] = Val(std::string("pausa")); else vars[name] = Val(std::string("apagada")); } }
static void tickAudio() {
  for (auto &a : actors) if (!a->sndInit && !a->dead) if (Json *c = a->c("SoundSource")) { a->sndInit = true; if (!(*c)["autoplay"].t == Json::BOOL || (*c)["autoplay"].b) startSource(a); }
  std::set<Actor *> live; for (auto &a : actors) live.insert(a.get());
  for (size_t i = posSnds.size(); i-- > 0;) { auto &e = posSnds[i]; bool gone = e.a && (e.a->dead || !live.count(e.a.get()));
    if (gone || !plat::voiceAlive(e.vid)) { if (gone) plat::voiceStop(e.vid); posSnds.erase(posSnds.begin() + i); continue; } plat::voiceSet(e.vid, (float)(e.vol * distGain(e.a, e.dist)), -1); }
  for (auto &m : musics) { std::string want = musicWant(vars[m.name]); float vol = (float)(std::max(0.0, std::min(100.0, m.cvol >= 0 ? m.cvol : m.vol)) / 100);
    if (want == "sonando") { if (m.vid && !plat::voiceAlive(m.vid)) { m.vid = 0; if (!m.loop && m.started) { m.started = false; vars[m.name] = Val(std::string("apagada")); continue; } }
      if (!m.vid) { std::string key = sndKey(m.sound); if (key.empty()) continue; m.vid = plat::soundStart(key, vol, m.loop); m.started = m.vid != 0; } else plat::voiceSet(m.vid, vol, 0); }
    else if (want == "pausa") { if (m.vid) plat::voiceSet(m.vid, vol, 1); }
    else if (m.vid) { plat::voiceStop(m.vid); m.vid = 0; m.started = false; } }
}
static void playSound(const std::string &k) { if (k.empty()) return; if (soundKeys.count(k)) { plat::soundPlay(k, 0.8f); return; } if (soundKeys.count("~" + k)) plat::soundPlay("~" + k, 1.f); }
static void synthSounds() {   // los mismos sonidos simples de runtime.js (osciladores)
  const int SR = 44100; auto make = [&](const std::string &key, double len, std::function<void(std::vector<float> &)> fill) { std::vector<float> b((size_t)(SR * len), 0.f); fill(b); std::vector<int16_t> o(b.size()); for (size_t i = 0; i < b.size(); i++) o[i] = (int16_t)std::max(-32767.f, std::min(32767.f, b[i] * 32767.f)); plat::soundLoad("~" + key, o.data(), (int)o.size()); soundKeys.insert("~" + key); };
  auto tone = [&](std::vector<float> &b, double f1, double f2, double dur, int wave, double vol, double d) {
    size_t s0 = (size_t)(d * SR), n = (size_t)(dur * SR); double ph = 0; for (size_t i = 0; i < n && s0 + i < b.size(); i++) { double k = (double)i / n, f = f1 * pow(std::max(f2, 1.0) / f1, k); ph += f / SR; double fr = ph - floor(ph), v;
      switch (wave) { case 0: v = fr < 0.5 ? 1 : -1; break; case 1: v = sin(ph * 2 * M_PI); break; case 2: v = fr * 2 - 1; break; default: v = 1 - 4 * fabs(fr - 0.5); }
      b[s0 + i] += (float)(v * vol * pow(0.001 / vol, k)); } };
  auto noise = [&](std::vector<float> &b, double dur, double vol) { size_t n = (size_t)(dur * SR); for (size_t i = 0; i < n && i < b.size(); i++) b[i] += (float)((rnd() * 2 - 1) * (1 - (double)i / n) * vol); };
  make("salto", 0.2, [&](std::vector<float> &b) { tone(b, 260, 620, 0.16, 0, 0.12, 0); });
  make("moneda", 0.3, [&](std::vector<float> &b) { tone(b, 990, 990, 0.07, 0, 0.1, 0); tone(b, 1320, 1320, 0.18, 0, 0.1, 0.07); });
  make("golpe", 0.15, [&](std::vector<float> &b) { noise(b, 0.12, 0.35); tone(b, 180, 60, 0.12, 1, 0.3, 0); });
  make("explosion", 0.6, [&](std::vector<float> &b) { noise(b, 0.6, 0.5); });
  make("disparo", 0.18, [&](std::vector<float> &b) { tone(b, 900, 120, 0.15, 2, 0.09, 0); });
  make("poder", 0.4, [&](std::vector<float> &b) { for (int i = 0; i < 5; i++) tone(b, 300 + i * 120, 400 + i * 120, 0.08, 0, 0.08, i * 0.06); });
  make("ganar", 0.65, [&](std::vector<float> &b) { double f[] = { 523, 659, 784, 1047 }; for (int i = 0; i < 4; i++) tone(b, f[i], f[i], 0.2, 3, 0.15, i * 0.13); });
  make("perder", 0.75, [&](std::vector<float> &b) { double f[] = { 392, 330, 262, 196 }; for (int i = 0; i < 4; i++) tone(b, f[i], f[i] * 0.98, 0.22, 3, 0.15, i * 0.16); });
  make("clic", 0.05, [&](std::vector<float> &b) { tone(b, 700, 500, 0.04, 0, 0.08, 0); });
}

// =====================================================================
//  corrutinas (scripts de bloques) — pila explícita, sin hilos
// =====================================================================
enum { R_NONE = 0, R_BREAK, R_CONT, R_RET, R_YIELD, R_PUSHED };
static void pushList(Co &co, const Json *list, CxP cx) { Fr f; f.t = Fr::LIST; f.list = list; f.cx = cx; co.stack.push_back(std::move(f)); }
static void pushLoop(Co &co, Fr::T t, const Json &s, CxP cx) { Fr f; f.t = t; f.s = &s; f.list = &s["body"]; f.cx = cx; co.stack.push_back(std::move(f)); }
static Val applyOp(const Val &cur, const Val &v, const std::string &op, bool strCat) {
  if (op == "+=") { if (strCat && cur.t == Val::STR) return kPlus(cur, v); return Val(cur.num() + v.num()); }
  if (op == "-=") return Val(cur.num() - v.num()); return v; }
static void stepCo(Co &co, double dt);
static int execStmt(Co &co, const Json &s, CxP cxp) {
  Ctx &cx = *cxp; const std::string &t = s["t"].s;
  if (t == "let") { cx.locals[s["name"].str()] = ev(s["expr"], cx); return R_NONE; }
  if (t == "set") {
    Val v = ev(s["expr"], cx); const Json &tg = s["target"]; std::string op = s["op"].str(), prop = s["prop"].str();
    if (tg["e"].str() == "gvar" && !s["prop"].truthy()) { std::string n = tg["name"].str(); Val cur = vars.count(n) ? vars[n] : Val(); vars[n] = applyOp(cur, v, op, true); return R_NONE; }
    if (tg["e"].str() == "var") { std::string n = tg["name"].str(); Val cur = cx.locals.count(n) ? cx.locals[n] : Val(); cx.locals[n] = applyOp(cur, v, op, false); return R_NONE; }
    Val tt = ev(tg, cx); if (!tt.isObj()) return R_NONE; Val cur = getProp(tt.o, prop);
    if (v.isObj() && prop != "GameObject.target" && prop != "GameObject.parent") { Val vv = getProp(v.o, prop); setProp(tt.o, prop, applyOp(cur, vv, op, false)); return R_NONE; }
    setProp(tt.o, prop, applyOp(cur, v, op, true)); return R_NONE;
  }
  if (t == "call") { Val tt = ev(s["target"], cx); std::vector<Val> args; for (auto &x : s["args"].a) args.push_back(ev(x, cx)); callFn(tt, s["fn"].str(), args, &cx); return R_NONE; }
  if (t == "tween") {
    { const Json &tg = s["target"]; std::string te = tg["e"].str();
      if (s["prop"].str().empty() && (te == "gvar" || te == "var")) { double dur = std::max(0.01, ev(s["secs"], cx).num()); std::string key = tg["name"].str(); CxP lc = te == "var" ? cxp : nullptr;
        for (auto &w : tweens) if (w.isVar && w.vkey == key && w.lcx == lc && w.dur - w.t <= 1.0 / 30) { if (lc) cx.locals[key] = w.to; else vars[key] = w.to; }
        double from = te == "gvar" ? (vars.count(key) ? vars[key].num() : 0) : (cx.locals.count(key) ? cx.locals[key].num() : 0); double to = ev(s["expr"], cx).num(); if (T(s, "rel")) to += from;
        tweens.erase(std::remove_if(tweens.begin(), tweens.end(), [&](const Tween &w) { return w.isVar && w.vkey == key && w.lcx == lc; }), tweens.end());
        Tween w; w.isVar = true; w.vkey = key; w.lcx = lc; w.from = Val(from); w.to = Val(to); w.dur = dur; w.ease = easeOf(SO(s, "ease", "smooth")); tweens.push_back(w);
        if (T(s, "wait")) { co.wait = dur; return R_YIELD; } return R_NONE; } }
    Val tt = ev(s["target"], cx); double dur = std::max(0.01, ev(s["secs"], cx).num()); std::string prop = s["prop"].str();
    if (tt.isObj()) { Val g = getProp(tt.o, prop); bool isCol = (prop.size() > 6 && (prop.substr(prop.size() - 6) == ".color" || prop.substr(prop.size() - 5) == ".tint")) || g.str().rfind("#", 0) == 0;
      Val from = isCol ? g : Val(g.num()); Val to = ev(s["expr"], cx); if (!isCol) { to = Val(to.num()); if (T(s, "rel")) to = Val(from.num() + to.num()); }
      tweens.erase(std::remove_if(tweens.begin(), tweens.end(), [&](const Tween &w) { return w.obj == tt.o && w.prop == prop; }), tweens.end());
      Tween w; w.obj = tt.o; w.prop = prop; w.from = from; w.to = to; w.dur = dur; w.ease = easeOf(SO(s, "ease", "smooth")); w.col = isCol; tweens.push_back(w); }
    if (T(s, "wait")) { co.wait = dur; return R_YIELD; } return R_NONE;
  }
  if (t == "if") { for (auto &br : s["branches"].a) { if (!br.has("cond") || ev(br["cond"], cx).truthy()) { pushList(co, &br["body"], cxp); return R_PUSHED; } } return R_NONE; }
  if (t == "simKey") { simQ.push_back({ SO(s, "mode", "tap"), SO(s, "key", "Space") }); return R_NONE; }
  if (t == "onKey") { AP a = cx.self; if (!a) return R_NONE; for (auto &l : a->keyL) if (l.s == &s) return R_NONE; KeyL l; l.s = &s; l.params = cx.params; a->keyL.push_back(l); return R_NONE; }
  if (t == "forever") { pushLoop(co, Fr::FOREVER, s, cxp); return R_PUSHED; }
  if (t == "repeat") { pushLoop(co, Fr::REPEAT, s, cxp); Fr &f = co.stack.back(); f.n = (long)std::min(100000.0, floor(ev(s["n"], cx).num())); return R_PUSHED; }
  if (t == "forVar") { double a = ev(s["from"], cx).num(), b = ev(s["to"], cx).num(); pushLoop(co, Fr::FOR, s, cxp); Fr &f = co.stack.back(); f.i = a; f.b = b; f.st = a <= b ? 1 : -1; return R_PUSHED; }
  if (t == "continue") return R_CONT; if (t == "break") return R_BREAK;
  if (t == "while") { pushLoop(co, Fr::WHILE, s, cxp); return R_PUSHED; }
  if (t == "until") { pushLoop(co, Fr::UNTIL, s, cxp); return R_PUSHED; }
  if (t == "forEach") {
    std::string f = SO(s, "filter", "todos"), v = s["value"].str(); pushLoop(co, Fr::FOREACH, s, cxp); Fr &fr = co.stack.back();
    for (auto &o : actors) if (!o->dead && !o->hud && (f == "todos" || (f == "equipo" && o->team == v) || (f == "nombre" && o->name == v) || (f == "recurso" && (o->assetId == v || o->name == v)))) fr.objs.push_back(o);
    return R_PUSHED; }
  if (t == "log") { Val v = ev(s["expr"], cx); std::string txt = v.isObj() ? "[" + (v.o->name.empty() ? std::string("objeto") : v.o->name) + "]" : v.str(); logLines.push_back({ txt, 6 }); if (logLines.size() > 8) logLines.erase(logLines.begin()); return R_NONE; }
  if (t == "region") { pushList(co, &s["body"], cxp); return R_PUSHED; }
  if (t == "lop") {
    Val l = ev(s["l"], cx); const Json &tg = s["l"];
    if (!l.isList()) { l = Val::list(); std::string te = tg["e"].str(); if (te == "var") cx.locals[tg["name"].str()] = l; else if (te == "gvar") vars[tg["name"].str()] = l; else if (te == "prop") { Val o = ev(tg["target"], cx); if (o.isObj()) setProp(o.o, tg["prop"].str(), l); } else return R_NONE; }
    listOp(SO(s, "op", "add"), *l.l, s.has("v") ? ev(s["v"], cx) : Val(0), s.has("i") ? ev(s["i"], cx) : Val(1)); return R_NONE; }
  if (t == "sub") {
    std::string m = SO(s, "mode", "paralelo");
    if (m == "paralelo" || m == "cada") { CoP c = std::make_shared<Co>(); c->self = cx.self; c->global = cx.global;
      if (m == "paralelo") pushList(*c, &s["body"], cxp); else { double sec = ev(s["sec"], cx).num(); pushLoop(*c, Fr::EVERY, s, cxp); c->stack.back().st = std::max(0.02, sec ? sec : 1.0); }
      coroutines.push_back(c); stepCo(*c, 0); return R_NONE; }
    AP a = cx.self; if (!a) return R_NONE; for (auto &L : a->subL) if (L.s == &s) return R_NONE;
    a->subL.push_back({ &s, cxp, m == "mensaje" ? "broadcast" : "touch" }); if (m == "tocar") a->touchy = true; return R_NONE; }
  if (t == "forList") { Val l = ev(s["l"], cx); pushLoop(co, Fr::FORLIST, s, cxp); Fr &fr = co.stack.back(); if (l.isList()) fr.items = *l.l; return R_PUSHED; }
  if (t == "callFunc") {
    Val tt = s.has("target") ? ev(s["target"], cx) : Val(cx.self); if (!tt.isObj() || !tt.o->logics) return R_NONE;
    const Json *lg = nullptr; for (auto &l : tt.o->logics->a) if (l["trig"].str() == "func" && l["fname"].str() == s["name"].str() && !tt.o->lgOff.count(l["id"].str())) { lg = &l; break; } if (!lg) return R_NONE;
    CxP sub = std::make_shared<Ctx>(); sub->self = tt.o; sub->params = funcParams(cx.self, { s.has("arg") ? ev(s["arg"], cx) : Val(0), s.has("arg2") ? ev(s["arg2"], cx) : Val(0), s.has("arg3") ? ev(s["arg3"], cx) : Val(0) }); sub->global = cx.global;
    Fr f; f.t = Fr::CALL; f.cx = cxp; f.sub = sub; f.list = &(*lg)["body"]; co.stack.push_back(std::move(f)); return R_PUSHED; }
  if (t == "return") { if (s.has("expr")) { cx.ret = ev(s["expr"], cx); cx.hasRet = true; } return R_RET; }
  if (t == "__ret") return R_RET;
  if (t == "wait") { co.wait = std::max(0.0, ev(s["secs"], cx).num()); return R_YIELD; }
  if (t == "waitUntil") { Fr f; f.t = Fr::WAITUNTIL; f.s = &s; f.cx = cxp; co.stack.push_back(std::move(f)); return R_PUSHED; }
  if (t == "random") { const Json &b = s["branches"]; if (b.size()) { pushList(co, &b.a[(size_t)floor(rnd() * b.size())], cxp); return R_PUSHED; } return R_NONE; }
  return R_NONE;
}
static void resume(Co &co) {
  bool hasD = false; int d = R_NONE; long budget = 400000;
  while (!co.stack.empty()) {
    if (--budget <= 0) { co.wait = 0; return; }
    Fr &f = co.stack.back();
    auto popD = [&](int s) { co.stack.pop_back(); hasD = true; d = s; };
    auto loopD = [&]() -> int { hasD = false; if (d == R_BREAK) { popD(R_NONE); return 1; } if (d == R_RET) { popD(R_RET); return 1; } return 0; };
    switch (f.t) {
      case Fr::LIST: {
        if (hasD) { hasD = false; if (d != R_NONE) { popD(d); continue; } }
        Ctx &cx = *f.cx; if (cx.self && cx.self->dead && !cx.global) { popD(R_NONE); continue; }
        if (!f.list || f.list->t != Json::ARR || f.pc >= f.list->a.size()) { popD(R_NONE); continue; }
        const Json &s = f.list->a[f.pc++]; CxP cxp = f.cx;
        int r = execStmt(co, s, cxp);
        if (r == R_YIELD) return; if (r == R_PUSHED || r == R_NONE) continue; popD(r); continue;
      }
      case Fr::FOREVER: if (hasD) { if (loopD()) continue; f.push = true; co.wait = 0; return; }
        if (f.push) { f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::REPEAT: if (hasD) { if (loopD()) continue; f.i++; f.push = true; if (++f.k >= 2000) { f.k = 0; co.wait = 0; return; } }
        if (f.push) { if (f.i >= f.n) { popD(R_NONE); continue; } f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::FOR: if (hasD) { if (loopD()) continue; f.i += f.st; f.push = true; if (++f.k >= 2000) { f.k = 0; co.wait = 0; return; } }
        if (f.push) { bool ok = f.st > 0 ? f.i <= f.b : f.i >= f.b; if (!ok) { popD(R_NONE); continue; } f.cx->locals[(*f.s)["name"].str()] = Val(f.i); f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::WHILE: if (hasD) { if (loopD()) continue; f.push = true; if (T(*f.s, "noWait")) { if (++f.k > 100000) { popD(R_NONE); continue; } } else { co.wait = 0; return; } }
        if (f.push) { if (!ev((*f.s)["cond"], *f.cx).truthy()) { popD(R_NONE); continue; } f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::UNTIL: if (hasD) { if (loopD()) continue; f.push = true; co.wait = 0; return; }
        if (f.push) { if (ev((*f.s)["cond"], *f.cx).truthy()) { popD(R_NONE); continue; } f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::FOREACH: if (hasD) { if (loopD()) continue; f.push = true; }
        if (f.push) { while ((size_t)f.n < f.objs.size() && f.objs[f.n]->dead) f.n++; if ((size_t)f.n >= f.objs.size()) { popD(R_NONE); continue; }
          f.cx->locals[SO(*f.s, "name", "objeto")] = Val(f.objs[f.n++]); f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::EVERY: if (hasD) { if (loopD()) continue; f.push = true; }
        if (f.push) { if (!f.k) { f.k = 1; co.wait = f.st; return; } f.k = 0; f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::FORLIST: if (hasD) { if (loopD()) continue; f.push = true; if (++f.k >= 2000) { f.k = 0; co.wait = 0; return; } }
        if (f.push) { if ((size_t)f.n >= f.items.size()) { popD(R_NONE); continue; } f.cx->locals[SO(*f.s, "name", "elemento")] = f.items[f.n]; if ((*f.s)["iname"].truthy()) f.cx->locals[(*f.s)["iname"].str()] = Val((double)f.n + 1); f.n++;
          f.push = false; CxP c = f.cx; const Json *l = f.list; pushList(co, l, c); } continue;
      case Fr::WAITUNTIL: if (ev((*f.s)["cond"], *f.cx).truthy()) { popD(R_NONE); continue; } co.wait = 0; return;
      case Fr::CALL: if (hasD) { hasD = false; if (f.sub->hasRet) f.cx->locals["resultado"] = f.sub->ret; popD(R_NONE); continue; }
        { CxP c = f.sub; const Json *l = f.list; f.push = false; pushList(co, l, c); } continue;
    }
  }
}
static void stepCo(Co &co, double dt) {
  if (co.done) return; if (co.self && co.self->dead && !co.global) { co.done = true; return; }
  if (co.wait > 0) { co.wait -= dt; if (co.wait > 0) return; }
  resume(co); if (co.stack.empty()) co.done = true;
}
static CoP runScript(const Json *list, AP self, std::map<std::string, Val> params, bool global) {
  if (!hasList(list)) return nullptr;
  CxP cx = std::make_shared<Ctx>(); cx->self = self; cx->params = std::move(params); cx->global = global;
  CoP co = std::make_shared<Co>(); co->self = self; co->global = global; pushList(*co, list, cx);
  coroutines.push_back(co); stepCo(*co, 0); return co;
}
static Val callFuncNow(Val t, const std::string &name, const std::vector<Val> &args, Ctx &cx) {
  if (!t.isObj() || !t.o->logics) return Val(0);
  const Json *lg = nullptr; for (auto &l : t.o->logics->a) if (l["trig"].str() == "func" && l["fname"].str() == name && !t.o->lgOff.count(l["id"].str())) { lg = &l; break; } if (!lg || !hasList(&(*lg)["body"])) return Val(0);
  CxP sub = std::make_shared<Ctx>(); sub->self = t.o; sub->params = funcParams(cx.self, args); sub->global = cx.global;
  Co co; co.self = t.o; co.global = cx.global; pushList(co, &(*lg)["body"], sub);
  for (int i = 0; i < 100000 && !co.stack.empty(); i++) { co.wait = 0; resume(co); }   // las esperas dentro de la función se saltan
  return sub->hasRet ? sub->ret : Val(0);
}
static std::vector<AP> allUIActors() { std::vector<AP> o; for (auto &l : uiLayers) for (auto &a : l.actors) if (!a->dead) o.push_back(a); return o; }
static void fireLogic(AP a, const std::string &trig, std::map<std::string, Val> params, std::function<bool(const Json &)> test) {
  if (!a->subL.empty() && !a->dead) { auto subs = a->subL; for (auto &L : subs) { if (L.trig != trig || (test && !test(*L.s))) continue;
      CxP c = std::make_shared<Ctx>(); c->self = a; c->params = L.cx->params; for (auto &kv : params) c->params[kv.first] = kv.second; c->locals = L.cx->locals;
      CoP co = std::make_shared<Co>(); co->self = a; pushList(*co, &(*L.s)["body"], c); coroutines.push_back(co); stepCo(*co, 0); } }
  if (!a->logics || a->logics->t != Json::ARR || a->dead) return;
  for (auto &lg : a->logics->a) { if (lg["trig"].str() != trig || a->lgOff.count(lg["id"].str())) continue; if (test && !test(lg)) continue; runScript(&lg["body"], a, params); }
}
static void broadcast(const std::string &msg, AP from, Val val = Val(0)) {
  std::vector<AP> all = actors; for (auto &u : allUIActors()) all.push_back(u);
  for (auto &o : all) if (!o->dead) { fireLogic(o, "broadcast", { { "Mensaje", Val(msg) }, { "Emisor", Val(from) }, { "Valor", val } }, [&](const Json &lg) { return !lg["msg"].truthy() || lg["msg"].str() == msg; });
    if (const Json *l = GEV(*o, "broadcastEvents")) runScript(l, o, { { "Mensaje", Val(msg) }, { "Emisor", Val(from) } }); }
}
static void startObj(AP a) { if (const Json *l = GEV(*a, "startEvents")) runScript(l, a); fireLogic(a, "start"); }
static void tickScripts(double dt) {
  std::vector<CoP> cs = coroutines;
  for (auto &co : cs) { if (co->self && !co->self->act && !co->global && !co->self->dead) continue; stepCo(*co, dt); }
  coroutines.erase(std::remove_if(coroutines.begin(), coroutines.end(), [](const CoP &c) { return c->done; }), coroutines.end());
  std::vector<Tween> tw = tweens;
  for (auto &w : tweens) { w.t += dt; double k = std::min(1.0, w.t / w.dur), e = w.ease(k);
    if (w.isVar) { double v = k >= 1 ? w.to.num() : std::round((w.from.num() + (w.to.num() - w.from.num()) * e) * 1e6) / 1e6; if (w.lcx) w.lcx->locals[w.vkey] = Val(v); else vars[w.vkey] = Val(v); continue; }
    if (w.col) setProp(w.obj, w.prop, Val(lerpColor(w.from.str(), w.to.str(), std::max(0.0, std::min(1.0, e))))); else setProp(w.obj, w.prop, Val(w.from.num() + (w.to.num() - w.from.num()) * e)); }
  tweens.erase(std::remove_if(tweens.begin(), tweens.end(), [](const Tween &w) { return w.t >= w.dur || (w.obj && w.obj->dead); }), tweens.end());
  if (!vfx.empty()) {
    for (auto &v : vfx) { Actor &o = *v.o; o.vox = o.voy = o.vrot = 0; o.vsx = o.vsy = 1; o.valpha = 1; }
    for (auto &v : vfx) { v.t += dt; Actor &o = *v.o; double k = std::min(1.0, v.t / v.dur), A = v.amp;
      if (v.k == "bounce") { double d = sin(k * M_PI * 3) * (1 - k) * 0.3 * A; o.vsx *= 1 + d; o.vsy *= 1 - d; }
      else if (v.k == "pulse") { double d = sin(k * M_PI * 2 * std::max(1, v.n)) * 0.15 * A; o.vsx *= 1 + fabs(d); o.vsy *= 1 + fabs(d); }
      else if (v.k == "shake") { double m = (1 - k) * 4 * A; o.vox += (rnd() * 2 - 1) * m; o.voy += (rnd() * 2 - 1) * m; }
      else if (v.k == "blink") o.valpha *= ((int)floor(k * (v.n ? v.n : 4) * 2) % 2) ? 0.15 : 1;
      else if (v.k == "spin") o.vrot += 360 * (v.n ? v.n : 1) * EASE["smooth"](k) * (A < 0 ? -1 : 1);
      else if (v.k == "hop") o.voy -= 4 * k * (1 - k) * CELL * fabs(A);
      else if (v.k == "swing") o.vrot += sin(k * M_PI * 4) * (1 - k) * 25 * A;
      else if (v.k == "squash") { double d = sin(k * M_PI) * 0.35 * A; o.vsx *= 1 + d; o.vsy *= 1 - d; }
      else if (v.k == "float") o.voy += sin(k * M_PI * 2 * v.n) * CELL * 0.15 * A;
      else if (v.k == "breathe") { double d = sin(k * M_PI * 2 * v.n) * 0.04 * A; o.vsy *= 1 + d; o.vsx *= 1 - d * 0.5; }
      else if (v.k == "heartbeat") { double p = fmod(k * v.n, 1.0); double d = p < 0.15 ? sin(p / 0.15 * M_PI) : (p > 0.25 && p < 0.4 ? sin((p - 0.25) / 0.15 * M_PI) * 0.7 : 0); o.vsx *= 1 + d * 0.2 * A; o.vsy *= 1 + d * 0.2 * A; }
      else if (v.k == "tada") { double up = sin(std::min(1.0, k / 0.15) * M_PI / 2) * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1); o.vsx *= 1 + 0.15 * A * up; o.vsy *= 1 + 0.15 * A * up; if (k > 0.15 && k < 0.85) o.vrot += sin((k - 0.15) * M_PI * 10) * 8 * A; }
      else if (v.k == "rubber") { double d = sin(k * M_PI * 5) * (1 - k) * (1 - k) * 0.4 * A; o.vsx *= 1 + d; o.vsy *= 1 - d; }
      else if (v.k == "popIn") { double e = EASE["backOut"](k); o.vsx *= e; o.vsy *= e; }
      else if (v.k == "popOut") { double e = std::max(0.0, 1 - EASE["backIn"](k)); o.vsx *= e; o.vsy *= e; }
      else if (v.k == "fadeIn") o.valpha *= k;
      else if (v.k == "fadeOut") o.valpha *= 1 - k;
      else if (v.k == "dropIn") o.voy -= (1 - EASE["bounceOut"](k)) * CELL * 3 * fabs(A);
      else if (v.k == "wiggle") o.vrot += sin(k * M_PI * 2 * std::max(3, v.n * 3)) * (1 - k) * 12 * A;
      else if (v.k == "punch") { double d = sin(std::min(1.0, k * 3) * M_PI) * 0.25 * A; o.vsx *= 1 + d; o.vsy *= 1 + d; }
      else if (v.k == "recoil") o.vox -= (o.face ? o.face : 1) * sin(k * M_PI) * CELL * 0.25 * A;
      else if (v.k == "orbit") { double r = CELL * 0.2 * A, an = k * M_PI * 2 * v.n; o.vox += sin(an) * r; o.voy -= (1 - cos(an)) * r; }
      else if (v.k == "coin") o.vsx *= cos(k * M_PI * 2 * v.n); }
    vfx.erase(std::remove_if(vfx.begin(), vfx.end(), [](Vfx &v) { if (v.loop && v.t >= v.dur && !v.o->dead) { v.t -= v.dur; return false; } if (v.t >= v.dur || v.o->dead) { Actor &o = *v.o; o.vox = o.voy = o.vrot = 0; o.vsx = o.vsy = 1; o.valpha = 1; if (v.k == "popOut" || v.k == "fadeOut") o.hidden = true; return true; } return false; }), vfx.end());
  }
  if (hasShake) { shT += dt; if (shT >= shDur) hasShake = false; }
  for (auto &t : toasts) t.t -= dt;
  for (auto &e : fxs) { e.t -= dt; if (e.k == 2) e.y -= 30 * dt; }
  fxs.erase(std::remove_if(fxs.begin(), fxs.end(), [](const Fx &e) { return e.t <= 0; }), fxs.end());
  toasts.erase(std::remove_if(toasts.begin(), toasts.end(), [](const Toast &t) { return t.t <= 0; }), toasts.end());
}

// =====================================================================
//  tiles y choques
// =====================================================================
struct Rc { double x, y, w, h; bool oneWay; };
static std::vector<Rc> tileRects(double x0, double y0, double x1, double y1) {
  std::vector<Rc> out; Scene &s = S();
  int c0 = (int)floor(x0 / CELL), c1 = (int)floor((x1 - 0.001) / CELL), r0 = (int)floor(y0 / CELL), r1 = (int)floor((y1 - 0.001) / CELL);
  for (int r = std::max(0, r0); r <= std::min(s.rows - 1, r1); r++) for (int c = std::max(0, c0); c <= std::min(s.cols - 1, c1); c++) {
    int id = s.tiles[r * s.cols + c]; if (!id) continue; Asset &t = assets[id - 1]; if (!t.tileSolid) continue;
    out.push_back({ c * CELL + t.hbx * CELL, r * CELL + t.hby * CELL, t.hbw * CELL, t.hbh * CELL, t.hbOneWay });
  }
  return out;
}
static bool touchingTile(const Actor &a, double tol) { for (auto &r : tileRects(a.x - tol, a.y - tol, a.x + a.w + tol, a.y + a.h + tol)) if (overlap(a, r.x, r.y, r.w, r.h, tol)) return true; return false; }
static std::unordered_map<long long, std::vector<Actor *>> solidGrid; static const double GS = 128;
static long long gk(int gx, int gy) { return (long long)gx * 65536 + gy; }
static void buildSolidGrid() {
  solidGrid.clear();
  for (auto &sp : actors) { Actor &s = *sp; if (s.dead || !s.solid || s.noCol || s.physics != "estatico" || s.hud || s.hidden) continue;
    for (int gx = (int)floor(s.x / GS); gx <= (int)floor((s.x + s.w) / GS); gx++) for (int gy = (int)floor(s.y / GS); gy <= (int)floor((s.y + s.h) / GS); gy++) solidGrid[gk(gx, gy)].push_back(&s); }
}
static std::vector<Actor *> solidActors(double ax, double ay, double aw, double ah, const Actor *self) {
  std::vector<Actor *> out;
  for (int gx = (int)floor((ax - 64) / GS); gx <= (int)floor((ax + aw + 64) / GS); gx++) for (int gy = (int)floor((ay - 64) / GS); gy <= (int)floor((ay + ah + 64) / GS); gy++) {
    auto it = solidGrid.find(gk(gx, gy)); if (it == solidGrid.end()) continue; for (Actor *s : it->second) if (s != self && std::find(out.begin(), out.end(), s) == out.end()) out.push_back(s); }
  return out;
}
// ---- colisión con la forma REAL (polígono / círculo personalizado) ----
static WS rectWS(double x, double y, double w, double h) { WS s; s.circ = false; s.pts = { { x, y }, { x + w, y }, { x + w, y + h }, { x, y + h } }; return s; }
struct Obs { double x, y, w, h; bool oneWay; Actor *act; };
static bool shapeHitsAny(const Actor &a, const std::vector<Obs> &obs, double prevBottom, bool vertical, double d) {
  WS A = bodyWS(a);
  for (auto &s : obs) {
    if (s.x >= a.x + a.w || s.x + s.w <= a.x || s.y >= a.y + a.h || s.y + s.h <= a.y) continue;
    if (s.oneWay && !(vertical && d > 0 && prevBottom <= s.y + 0.5)) continue;
    if (shapesHit(A, s.act ? bodyWS(*s.act) : rectWS(s.x, s.y, s.w, s.h), 0.02)) return true;
  }
  return false;
}
static bool moveShapedAxis(Actor &a, double d, bool vertical, const std::vector<Actor *> &sa) {
  if (d == 0) return false;
  double &k = vertical ? a.y : a.x; double reach = fabs(d) + 3, prevBottom = a.y + a.h;
  std::vector<Obs> obs; for (auto &r : tileRects(a.x - reach, a.y - reach, a.x + a.w + reach, a.y + a.h + reach)) obs.push_back({ r.x, r.y, r.w, r.h, r.oneWay, nullptr });
  for (Actor *s : sa) obs.push_back({ s->x, s->y, s->w, s->h, s->oneWay, s });
  if (shapeHitsAny(a, obs, prevBottom, vertical, d)) { k += d; return false; }   // ya empezaba dentro: déjalo salir
  int n = std::max(1, (int)ceil(fabs(d) / 2)); double st = d / n;
  for (int i = 0; i < n; i++) {
    double before = k; k = before + st;
    if (shapeHitsAny(a, obs, prevBottom, vertical, d)) {
      double lo = before, hi = before + st;
      for (int q = 0; q < 14; q++) { double m = (lo + hi) / 2; k = m; if (shapeHitsAny(a, obs, prevBottom, vertical, d)) hi = m; else lo = m; }
      k = lo; return true;
    }
  }
  return false;
}
static void moveShaped(Actor &a, double dx, double dy, const std::vector<Actor *> *pre = nullptr) {
  std::vector<Actor *> sa = pre ? *pre : solidActors(a.x, a.y, a.w, a.h, &a);
  if (moveShapedAxis(a, dx, false, sa)) { a.vx = 0; a.wall = true; }
  a.grounded = false;
  if (moveShapedAxis(a, dy, true, sa)) { if (dy > 0) { a.grounded = true; a.vy = 0; } else { a.vy = 0; a.ceil_ = true; } }
  if (!a.grounded && a.vy >= 0) {
    double y0 = a.y, prevBottom = a.y + a.h; a.y += 1;
    std::vector<Obs> obs; for (auto &r : tileRects(a.x - 2, a.y - 2, a.x + a.w + 2, a.y + a.h + 2)) obs.push_back({ r.x, r.y, r.w, r.h, r.oneWay, nullptr });
    for (Actor *s : sa) obs.push_back({ s->x, s->y, s->w, s->h, s->oneWay, s });
    bool hit = shapeHitsAny(a, obs, prevBottom, true, 1); a.y = y0; if (hit) a.grounded = true;
  }
}
static void moveResolve(Actor &a, double dx, double dy) {
  if (a.noCol) { a.x += dx; a.y += dy; a.grounded = false; return; }
  std::vector<Actor *> sa = solidActors(a.x, a.y, a.w, a.h, &a);
  bool shaped = a.shapeJ && (*a.shapeJ)["type"].str() != "rect"; for (Actor *o : sa) if (o->shapeJ && (*o->shapeJ)["type"].str() != "rect") shaped = true;
  if (shaped) { moveShaped(a, dx, dy, &sa); return; }   // choca con la forma real (tuya o de un sólido personalizado)
  a.x += dx; bool blocked = false;
  std::vector<Rc> hx; for (auto &r : tileRects(a.x, a.y, a.x + a.w, a.y + a.h)) if (!r.oneWay) hx.push_back(r); for (Actor *s : sa) if (!s->oneWay) hx.push_back({ s->x, s->y, s->w, s->h, s->oneWay });
  // solo se empuja si entró en este paso (si ya estaba metido, no se le teletransporta al otro lado del bloque)
  for (auto &s : hx) if (overlap(a, s.x, s.y, s.w, s.h, -0.01)) { if (dx > 0 && a.x + a.w - s.x <= dx + 1) { a.x = s.x - a.w; blocked = true; } else if (dx < 0 && s.x + s.w - a.x <= -dx + 1) { a.x = s.x + s.w; blocked = true; } }
  if (blocked) { a.vx = 0; a.wall = true; }
  a.grounded = false; double prevBottom = a.y + a.h; a.y += dy;
  std::vector<Rc> hy = tileRects(a.x, a.y, a.x + a.w, a.y + a.h); for (Actor *s : sa) hy.push_back({ s->x, s->y, s->w, s->h, s->oneWay });
  for (auto &s : hy) if (overlap(a, s.x, s.y, s.w, s.h, -0.01)) { if (s.oneWay && !(dy > 0 && prevBottom <= s.y + 0.5)) continue;
    if (dy > 0 && a.y + a.h - s.y <= std::max(dy + 1, a.h * 0.5)) { a.y = s.y - a.h; a.grounded = true; a.vy = 0; } else if (dy < 0 && !s.oneWay && s.y + s.h - a.y <= -dy + 1) { a.y = s.y + s.h; a.vy = 0; a.ceil_ = true; } }
  if (!a.grounded && a.vy >= 0) {
    double bx = a.x, by = a.y + 1; std::vector<Rc> bl = tileRects(bx, by, bx + a.w, by + a.h); for (Actor *s : sa) bl.push_back({ s->x, s->y, s->w, s->h, s->oneWay });
    for (auto &s : bl) if (bx < s.x + s.w - 0.01 && bx + a.w > s.x + 0.01 && by < s.y + s.h - 0.01 && by + a.h > s.y + 0.01 && (!s.oneWay || a.y + a.h <= s.y + 0.5)) { a.grounded = true; break; }
  }
}

// =====================================================================
//  vida, daño y comandos de componentes
// =====================================================================
static bool enemyOf(const Actor &a, const Actor &b) { return a.team != b.team && b.team != "neutral" && a.team != "neutral"; }
static bool hurt(AP tp, double dmg, AP src, bool force) {
  if (tp->netId != -999) return false;
  if (tp->netSlave) { if (NETS.on && dmg > 0) { Json o; o.set("t") = Json(std::string("h")); o.set("to") = Json(0.0); o.set("sc") = Json((double)sceneIdx); o.set("k") = Json(tp->oid); o.set("d") = Json(dmg); netSendJ(o); } return true; }
  Actor &t = *tp; Json *hp = t.c("Hper"); if (!hp || t.dead || dmg <= 0) return false;
  if (!force && t.lock > 0) return false;
  double nhp = std::max(0.0, (*hp)["hp"].num(0) - dmg); hp->set("hp") = Json(nhp);
  if (T(*hp, "showToastOnbeaten")) { Fx e; e.k = 2; e.text = "-" + jsNum(std::round(dmg * 10) / 10); e.x = t.x + t.w / 2; e.y = t.y; e.t = 0.8; e.crit = t.crit; fxs.push_back(e); }
  t.lock = N(*hp, "beatenLockHpTime", 1); t.hurtT = 0.35; t.flash = 0.35;
  if (src) { Json *atk = src->c("Damager"); if (!atk) atk = src->c("Sword"); if (!atk) atk = src->c("Bomb");
    double kb = (atk ? N(*atk, "beatBackRange", 1) : 1) * (N(*hp, "beatenBackPercent", 100) / 100);
    if (kb > 0) { int dir = (t.x + t.w / 2) < (src->x + src->w / 2) ? -1 : 1; t.vx = dir * kb * CELL * 4; t.vy = -std::min(500.0, kb * CELL * 4); t.kb = 0.25; } }
  playSound(t.cameraFollow ? "hurt1" : "hit");
  if (const Json *l = EV(t, "Hper", "beatenEvents")) runScript(l, tp, { { "Dañador", Val(src) } });
  if (src) if (const Json *l = EV(*src, "Damager", "beatEvents")) runScript(l, src, { { "Objetivo", Val(tp) } });
  if (nhp <= 0) { killObj(tp, src); if (src) if (const Json *l = EV(*src, "Damager", "killEvents")) runScript(l, src, { { "Objetivo", Val(tp) } }); }
  return true;
}
static void killObj(AP tp, AP src, bool silent) {
  Actor &t = *tp; if (t.dead) return;
  if (t.netId != -999) return;
  if (t.netSlave && NETS.on) { Json o; o.set("t") = Json(std::string("k")); o.set("to") = Json(0.0); o.set("sc") = Json((double)sceneIdx); o.set("k") = Json(t.oid); netSendJ(o); return; }
  if (!silent && t.has("Animator")) { int da = findAnim(t, (*t.c("Animator"))["animDeath"].str()); if (da >= 0) { Corpse c; c.a = t; c.a.anim = -2; c.a.dead = false; c.a.flash = 0; c.an = da; c.t = 0; c.dur = animDur(t, da) + N(*t.c("Animator"), "deathHold", 0.6); corpses.push_back(c); } }
  Json *hp = t.c("Hper");
  if (hp && !silent) if (const Json *l = EV(t, "Hper", "onDeadEvents")) runScript(l, tp, { { "Dañador", Val(src) } }, true);
  fireLogic(tp, "destroy");
  if (const Json *l = GEV(t, "destroyEvents")) runScript(l, tp, {}, true);
  t.dead = true;
  if (!silent && hp) { if (t.cameraFollow) { if (!hasOverlay) { hasOverlay = true; ovText = "Juego terminado"; ovWin = false; } playSound("gameOver"); } else playSound("explosion1"); }
}
static void doJump(Actor &a, bool force = false) {
  Json *m = a.c("Mover"); if (!m) return; int steps = std::max(1, (int)floor(NO(*m, "jumpStep", 1)));
  if (a.grounded) a.jumps = 0; if (T(*m, "enabelClimbWall") && a.wallT > 0 && !a.grounded) a.jumps = 0;
  if (a.grounded || a.ladder || a.jumps < steps || force) { a.vy = -jumpV(NO(*m, "jumpHight", 3), S().gravity * a.gravityScale); a.grounded = false; a.jumps++; playSound(SO(*m, "jumpSound", "jump1")); }
}
static void fireGun(AP ap) {
  Actor &a = *ap; Json *g = a.c("Gun"); if (!g) return; Asset *as = findAsset((*g)["bullet"].str()); if (!as) return;
  AP np = inst(as, 0, 0, a.face); Actor &n = *np;
  n.x = a.x + a.w / 2 - n.w / 2 + (a.face == -1 ? -1 : 1) * (a.w / 2); n.y = a.y + a.h * 0.45 - n.h / 2;
  double magC = (*g)["magCapacity"].num(0); if (magC > 0) { if (a.reload > 0) return; if (a.mag <= 0) a.mag = (int)magC; }
  double sp = cellSpeed(N(*g, "bulletSpeed", 12)); double ang = a.face < 0 ? M_PI : 0; std::string aim = (*g)["aimType"].str();
  if (aim == "jugador" || aim == "cercano") { AP tg; if (aim == "jugador") tg = playerObj(); else { double bd = 1e18; for (auto &o : actors) if (!o->dead && o != ap && o->has("Hper") && enemyOf(a, *o)) { double d = (o->x - a.x) * (o->x - a.x) + (o->y - a.y) * (o->y - a.y); if (d < bd) { bd = d; tg = o; } } }
    if (tg && tg != ap) ang = atan2((tg->y + tg->h / 2) - (a.y + a.h * 0.45), (tg->x + tg->w / 2) - (a.x + a.w / 2)); }
  if (a.aimFollow && !a.aimFollow->dead) { AP tg = a.aimFollow; ang = atan2((tg->y + tg->h / 2) - (a.y + a.h * 0.45), (tg->x + tg->w / 2) - (a.x + a.w / 2)); }
  else if (a.hasAim) ang = -a.aimAng * M_PI / 180;
  double sc = NO(*g, "scatter", 0) * M_PI / 180; if (sc) ang += (rnd() - 0.5) * sc;
  n.vx = cos(ang) * sp; n.vy = sin(ang) * sp; n.rot = fabs(ang) > M_PI / 2 ? 0 : ang * 180 / M_PI; n.face = cos(ang) < 0 ? -1 : 1; if (n.face < 0) n.rot = 0;
  n.team = a.team; n.tag = a.team; n.owner = ap; n.spawned = true;
  if (n.has("Bullet")) n.life = (*g)["range"].num(0) > 0 ? (*g)["range"].num(0) * CELL / std::max(1.0, sp) : NO(*n.c("Bullet"), "lifeTime", 3);
  spawnQ.push_back(np); playSound(SO(*g, "sound", "laser1")); a.shotT = 0.25;
  if (const Json *l = EV(a, "Gun", "bulletFireEvents")) runScript(l, ap, { { "Bala", Val(np) } });
  if (magC > 0) { a.mag--; if (a.mag <= 0) { a.reload = N(*g, "reloadTime", 1); if (const Json *l = EV(a, "Gun", "whenBulletEmptyEvents")) runScript(l, ap); } }
}
static AP spawnMonster(AP ap) {
  Actor &a = *ap; Json &mp = *a.c("MonsterPortal"); Asset *as = findAsset(mp["monster"].str()); if (!as) return nullptr;
  int alive = 0; for (auto &o : actors) if (o->from == &a && !o->dead) alive++; for (auto &o : spawnQ) if (o->from == &a) alive++;
  if (alive >= NO(mp, "max", 3)) return nullptr; if (mp["maxCnt"].num(0) > 0 && a.mpTotal >= mp["maxCnt"].num(0)) return nullptr; a.mpTotal++;
  AP np = inst(as, 0, 0, a.face); np->x = a.x + a.w / 2 - np->w / 2; np->y = a.y + a.h - np->h; np->from = &a; np->spawned = true; spawnQ.push_back(np);
  if (const Json *l = EV(a, "MonsterPortal", "spawnEvents")) runScript(l, ap, { { "Monstruo", Val(np) } });
  return np;
}
static void teleport(AP x, AP y) {
  AP dst = findObj((*x->c("Portal"))["target"].str()); if (!dst || (y->portalT && gtime < y->portalT)) return;
  y->x = dst->x + dst->w / 2 - y->w / 2; y->y = dst->y + dst->h - y->h; y->vx = y->vy = 0; y->portalT = gtime + 0.6; playSound("xiu");
  if (const Json *l = EV(*x, "Portal", "evts")) runScript(l, x, { { "Colisionador", Val(y) } });
}
static void swordAttack(AP ap) {
  Actor &a = *ap; Json *w = a.c("Sword"); if (!w || a.swT > 0) return;
  a.swT = N(*w, "interval", 0.4); double R = std::max(0.3, N(*w, "range", 1)) * CELL; int f = a.face ? a.face : 1;
  double bx = f > 0 ? a.x + a.w * 0.5 : a.x + a.w * 0.5 - R, by = a.y - a.h * 0.15, bw = R, bh = a.h * 1.3;
  Fx e; e.k = 0; e.x = a.x + a.w / 2; e.y = a.y + a.h / 2; e.r = R; e.f = f; e.t = 0.18; e.d = 0.18; fxs.push_back(e);
  playSound(SO(*w, "sound", "shift"));
  std::vector<AP> list = actors;
  for (auto &o : list) if (!o->dead && o != ap && o->has("Hper") && enemyOf(a, *o) && o->x < bx + bw && o->x + o->w > bx && o->y < by + bh && o->y + o->h > by) {
    double dmg = N(*w, "dmg", 1); o->crit = rnd() * 100 < NO(*w, "critProbability", 0); if (o->crit) dmg *= NO(*w, "critRate", 2);
    if (hurt(o, dmg, ap)) { if (const Json *l = EV(a, "Sword", "beatEvents")) runScript(l, ap, { { "Objetivo", Val(o) } }); if (o->dead) if (const Json *l = EV(a, "Sword", "killEvents")) runScript(l, ap, { { "Objetivo", Val(o) } }); }
    o->crit = false; }
}
static void explodeBomb(AP ap) {
  Actor &a = *ap; Json *b = a.c("Bomb"); if (!b || a.dead || a.boom) return; a.boom = true;
  double R = std::max(0.2, N(*b, "range", 1.5)) * CELL, cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  Fx e; e.k = 1; e.x = cx; e.y = cy; e.r = R; e.t = 0.35; e.d = 0.35; fxs.push_back(e); playSound(SO(*b, "sound", "explosion1"));
  std::vector<AP> list = actors;
  for (auto &o : list) if (!o->dead && o != ap && o->has("Hper")) {
    if (hypot(o->x + o->w / 2 - cx, o->y + o->h / 2 - cy) > R + std::max(o->w, o->h) / 2) continue; if (a.owner && o == a.owner) continue;
    double dmg = N(*b, "dmg", 1); o->crit = rnd() * 100 < NO(*b, "critProbability", 0); if (o->crit) dmg *= NO(*b, "critRate", 2);
    if (hurt(o, dmg, ap, true)) if (const Json *l = EV(a, "Bomb", "beatEvents")) runScript(l, ap, { { "Objetivo", Val(o) } });
    if (o->dead) if (const Json *l = EV(a, "Bomb", "killEvents")) runScript(l, ap, { { "Objetivo", Val(o) } });
    o->crit = false; }
  killObj(ap, nullptr, true);
}
static void setSwitch(AP ap, bool on, AP by = nullptr) {
  Actor &a = *ap; if (!a.has("Switch") || a.on == on) return; a.on = on; a.face = on ? -1 : 1; playSound("pluck");
  if (const Json *l = EV(a, "Switch", on ? "onEvts" : "offEvts")) runScript(l, ap, { { "Colisionador", Val(by) } });
}
static void playAnim(Actor &t, const std::string &name, const std::string &mode) {
  AnimSt &st = t.as2; st.has = true; if (findAnim(t, name) == -2) return;
  if (mode == "cont" && st.forced == name && st.mode == "cont") { st.paused = false; return; }
  if (st.forced == name && st.mode == mode && !st.paused) return;
  st.forced = name; st.mode = mode.empty() ? "back" : mode; st.cur.clear(); st.paused = false;
}
static void emitParts(Actor &a, int n) {
  Json *p = a.c("ParticleEffect"); if (!p) return;
  double ang0 = N(*p, "launchAngle", 90), spread = N(*p, "spread", 40), sp0 = cellSpeed(N(*p, "startSpeed", 2.5)), spv = N(*p, "speedVar", 30) / 100, life0 = std::max(0.05, N(*p, "duration", 1)), lv = N(*p, "lifeVar", 30) / 100;
  double ss = N(*p, "shapeSize", 0), sv = N(*p, "sizeVar", 0) / 100, rs = N(*p, "rotSpeed", 0) * M_PI / 180, cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  std::string shape = SO(*p, "shape", "caja"); bool rb = T(*p, "rainbow");
  for (int i = 0; i < n && parts.size() < 4000; i++) {
    double ox = 0, oy = 0;
    if (shape == "caja") { double bw = ss > 0 ? ss * 2 : a.w * 0.6, bh = ss > 0 ? ss * 2 : a.h * 0.6; ox = (rnd() - 0.5) * bw; oy = (rnd() - 0.5) * bh; }
    else if (shape == "circulo") { double r = sqrt(rnd()) * ss, t = rnd() * 6.2832; ox = cos(t) * r; oy = sin(t) * r; }
    else if (shape == "linea") ox = (rnd() - 0.5) * ss * 2;
    double ang = (ang0 + (rnd() - 0.5) * spread) * M_PI / 180, sp = sp0 * (1 - spv + rnd() * spv * 2);
    Part q; q.x = cx + ox; q.y = cy + oy; q.vx = cos(ang) * sp; q.vy = -sin(ang) * sp; q.t = 0; q.life = life0 * (1 - lv + rnd() * lv * 2); q.p = p; q.rot = rnd() * 6.2832;
    q.vr = rs * (rnd() * 2 - 1); q.sz = 1 + (rnd() * 2 - 1) * sv; q.rb = rb; q.hue = rnd() * 360; q.lid = a.lid; parts.push_back(q);
  }
}
static void levelGain(AP ap, double n) {
  Actor &a = *ap; Json *L = a.c("LevelComp"); if (!L) return; double lvl = NO(*L, "lvl", 1), exp = NO(*L, "exp", 0) + n, lim = NO(*L, "expLimit", 5); bool up = false;
  while (exp >= lim) { exp -= lim; lvl++; lim = lim + NO(*L, "expGrow", 0); up = true; }
  L->set("lvl") = Json(lvl); L->set("exp") = Json(exp); L->set("expLimit") = Json(lim);
  if (up) { playSound("levelUp"); Fx e; e.k = 2; e.text = "Nv. " + jsNum(lvl); e.x = a.x + a.w / 2; e.y = a.y - 8; e.t = 1.2; e.crit = true; fxs.push_back(e); if (const Json *l = EV(a, "LevelComp", "levelUpEvents")) runScript(l, ap, { { "Nivel", Val(lvl) } }); }
}
static void useItem(AP it, AP by) { Json *u = it->c("ItemUseProp"); if (!u) return; if (const Json *l = EV(*it, "ItemUseProp", "useEvents")) runScript(l, it, { { "Usuario", Val(by) } }, true); if (NF(*u, "disposable")) killObj(it, nullptr, true); }
static void addTween(AP t, const std::string &prop, Val from, Val to, double dur, std::function<double(double)> e, bool col = false) {
  tweens.erase(std::remove_if(tweens.begin(), tweens.end(), [&](const Tween &w) { return w.obj == t && w.prop == prop; }), tweens.end());
  Tween w; w.obj = t; w.prop = prop; w.from = from; w.to = to; w.dur = dur; w.ease = e; w.col = col; tweens.push_back(w);
}
// ¿hay algo sólido (tiles o bloques) entre dos objetos?
static bool lineFree(const Actor &a, const Actor &b) {
  double x0 = a.x + a.w / 2, y0 = a.y + a.h / 2, x1 = b.x + b.w / 2, y1 = b.y + b.h / 2, d = hypot(x1 - x0, y1 - y0); int n = std::max(1, (int)ceil(d / (CELL / 4)));
  for (int i = 1; i < n; i++) { double x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
    for (auto &r : tileRects(x - 0.5, y - 0.5, x + 0.5, y + 0.5)) if (!r.oneWay && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return false;
    for (auto &o : actors) if (o.get() != &a && o.get() != &b && !o->dead && o->solid && o->physics == "estatico" && !o->oneWay && !o->hidden && x >= o->x && x <= o->x + o->w && y >= o->y && y <= o->y + o->h) return false; }
  return true;
}
static Val sysCall(const std::string &name, std::vector<Val> &args) {
  auto A = [&](size_t i) { return i < args.size() ? args[i] : Val(); };
  if (name == "win") { hasOverlay = true; ovText = A(0).truthy() ? A(0).str() : "¡Victoria!"; ovWin = true; playSound("victory"); }
  else if (name == "lose") { hasOverlay = true; ovText = A(0).truthy() ? A(0).str() : "Juego terminado"; ovWin = false; playSound("gameOver"); }
  else if (name == "restart") { resetVars(); pendingScene = sceneIdx; }
  else if (name == "scene") { for (size_t i = 0; i < scenes.size(); i++) if (scenes[i].name == A(0).str() && A(0).t != Val::NUL) { pendingScene = (int)i; break; } }
  else if (name == "sound") playSound(A(0).str());
  else if (name == "netSend") { Json o; o.set("t") = Json(std::string("m")); o.set("m") = Json(A(0).t == Val::NUL ? std::string() : A(0).str()); o.set("v") = A(1).t == Val::NUL ? Json(0.0) : vj(A(1)); netSendJ(o); }
  else if (name == "netLobby") netLobbyOpen();
  else if (name == "netLeave") { if (NETS.on) netEnd("Saliste de la partida"); }
  else if (name == "shader") { bool on = !((A(1).t == Val::BOOL && !A(1).n) || (A(1).t == Val::STR && A(1).s == "false") || (A(1).t == Val::NUM && A(1).n == 0)); for (auto &s : shaders) if (s.name == A(0).str()) s.on = on; }
  else if (name == "music") musicFn(A(0).str(), args.size() > 1 ? A(1).str() : std::string("sonar"));
  else if (name == "musicVolume") { for (auto &m : musics) if (m.name == A(0).str()) m.cvol = std::max(0.0, std::min(100.0, A(1).num())); }
  else if (name == "zoom") { double to = std::max(0.05, std::min(20.0, A(0).t == Val::NUL ? 1 : A(0).num())), d = A(1).num(); if (d > 0) { camZT = true; czFrom = camZoom; czTo = to; czT = 0; czDur = d; czEase = easeOf(A(2).truthy() ? A(2).str() : "smooth"); } else { camZoom = to; camZT = false; } }
  else if (name == "camFollow") { camTarget = A(0).isObj() ? A(0).o : nullptr; camFixed = false; }
  else if (name == "camLookAt") { camFixed = true; camFX = A(0).num() * CELL; camFY = A(1).num() * CELL; camTarget = nullptr; }
  else if (name == "camFree") { camFixed = false; camTarget = nullptr; }
  else if (name == "camSmooth") camSmooth = std::max(0.01, std::min(1.0, A(0).num()));
  else if (name == "shake") { hasShake = true; shT = 0; shDur = std::max(0.05, A(0).t == Val::NUL ? 0.4 : A(0).num()); shAmp = A(1).t == Val::NUL ? 6 : A(1).num(); }
  else if (name == "count") { std::string v = A(0).truthy() ? A(0).str() : ""; int n = 0; for (auto &o : actors) if (!o->dead && !o->hud && (v.empty() || o->name == v || o->team == v)) n++; return Val(n); }
  else if (name == "log") { Val v = A(0); std::string txt = v.isObj() ? "[" + (v.o->name.empty() ? std::string("objeto") : v.o->name) + "]" : (v.t == Val::NUL && args.empty() ? "undefined" : v.str()); logLines.push_back({ txt, 6 }); if (logLines.size() > 8) logLines.erase(logLines.begin()); }
  else if (name == "toast") toasts.push_back({ A(0).t == Val::NUL ? std::string() : A(0).str(), 2 });
  else if (name == "broadcast") broadcast(A(0).truthy() ? A(0).str() : "", nullptr, args.size() > 1 ? A(1) : Val(0));
  // datos guardados (quedan en el equipo aunque se cierre el juego)
  else if (name == "save") { saveD().set(kstr(A(0))) = saveClean(A(1)); saveFlush(); }
  else if (name == "load") { Json &d = saveD(); std::string k = kstr(A(0)); auto it = d.o.find(k); if (it != d.o.end()) return jv(it->second); return A(1).t == Val::NUL ? Val(0) : A(1); }
  else if (name == "hasSave") { Json &d = saveD(); return Val::B(d.o.count(kstr(A(0))) > 0); }
  else if (name == "deleteSave") { Json &d = saveD(); std::string k = kstr(A(0)); if (k == "*") d.o.clear(); else d.o.erase(k); saveFlush(); }
  else if (name == "objAt") { double x = A(0).num() * CELL, y = A(1).num() * CELL; for (int i = (int)actors.size() - 1; i >= 0; i--) { Actor &o = *actors[i]; if (!o.dead && !o.hidden && !o.hud && x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return Val(actors[i]); } return Val(); }
  else if (name == "openURL") { std::string u = A(0).str(); if (u.rfind("http://", 0) == 0 || u.rfind("https://", 0) == 0) plat::openURL(u); }
  // técnico
  else if (name == "setFPS") g_fpsCap = std::max(0.0, std::min(1000.0, A(0).num()));
  else if (name == "resolution") { int w = (int)std::max(64.0, std::min(7680.0, std::round(A(0).num() ? A(0).num() : 640))), h = (int)std::max(64.0, std::min(4320.0, std::round(A(1).num() ? A(1).num() : 360))); for (auto &sc : scenes) if (sc.kind != "ui") { sc.viewW = w; sc.viewH = h; } g_viewW = S().viewW; g_viewH = S().viewH; }
  else if (name == "fullscreen") plat::setFullscreen(!(A(0).t == Val::BOOL && !A(0).n) && !(A(0).t == Val::STR && A(0).s == "false") && !(A(0).t == Val::NUM && A(0).n == 0));
  else if (name == "timeScale") g_timeScale = std::max(0.0, std::min(10.0, A(0).num()));
  else if (name == "pause") g_paused = A(0).truthy() && !(A(0).t == Val::STR && A(0).s == "false");
  else if (name == "showFPS") g_showFPS = A(0).truthy() && !(A(0).t == Val::STR && A(0).s == "false");
  else if (name == "smoothing") plat::setSmoothing(A(0).truthy() && !(A(0).t == Val::STR && A(0).s == "false") ? 1 : 0);
  else if (name == "cursor") plat::showCursor(!((A(0).t == Val::BOOL && !A(0).n) || (A(0).t == Val::STR && A(0).s == "false")));
  else if (name == "spawnAt") { Asset *as = findAsset(A(0).str()); if (!as) return Val(); AP n = inst(as, A(1).num() * CELL, A(2).num() * CELL, 1); n->spawned = true; spawnQ.push_back(n); return Val(n); }
  else if (name == "openUI") openUI(uiSceneIndex(A(0).truthy() ? A(0).str() : ""));
  else if (name == "closeUI") closeUI(uiSceneIndex(A(0).truthy() ? A(0).str() : ""));
  return Val(0);
}
static Val callFn(Val tv, const std::string &fn, std::vector<Val> &args, Ctx *cx) {
  size_t d = fn.find('.'); std::string comp = fn.substr(0, d), name = d == std::string::npos ? "" : fn.substr(d + 1);
  if (comp == "System") return sysCall(name, args);
  if (!tv.isObj() || tv.o->dead) return Val(0);
  AP tp = tv.o; Actor &t = *tp; auto A = [&](size_t i) { return i < args.size() ? args[i] : Val(); }; auto isNul = [&](size_t i) { return i >= args.size() || args[i].t == Val::NUL; };
  const std::string &f = fn;
  if (f == "GameObject.destroy") killObj(tp, nullptr, true);
  else if (f == "GameObject.broadcast") broadcast(A(0).truthy() ? A(0).str() : "", tp, args.size() > 1 ? A(1) : Val(0));
  else if (f == "GameObject.playSoundHere") playAt(A(0).str(), tp, args.size() > 1 ? A(1).num() : 10, args.size() > 2 ? A(2).num() / 100 : 0.8, false);
  else if (f == "GameObject.soundSource") { bool on = !((A(0).t == Val::BOOL && !A(0).n) || (A(0).t == Val::STR && A(0).s == "false") || (A(0).t == Val::NUM && A(0).n == 0)); t.sndInit = true; if (on) startSource(tp); else if (t.sndVid) { plat::voiceStop(t.sndVid); t.sndVid = 0; } }
  else if (f == "GameObject.canSee") return Val::B(A(0).isObj() && !A(0).o->dead && lineFree(t, *A(0).o));
  else if (f == "GameObject.moveByAngle") { double r = A(0).num() * M_PI / 180, dd = A(1).num() * CELL; t.x += cos(r) * dd; t.y -= sin(r) * dd; }
  else if (f == "GameObject.moveTo") { t.x = A(0).num() * CELL; t.y = A(1).num() * CELL; t.vx = t.vy = 0; }
  else if (f == "GameObject.genChild") { Asset *as = findAsset(A(0).str()); if (!as) return Val(); AP n = inst(as, 0, 0, t.face); n->parent = tp; n->ofsX = (A(1).truthy() ? A(1).num() : 0) * CELL; n->ofsY = (isNul(2) ? -1 : A(2).num()) * CELL; n->physics = "ninguna"; n->spawned = true; n->x = t.x + t.w / 2 + n->ofsX - n->w / 2; n->y = t.y + t.h / 2 + n->ofsY - n->h / 2; spawnQ.push_back(n); return Val(n); }
  else if (f == "GameObject.setChild") { if (!A(0).isObj() || A(0).o == tp) return Val(0); AP c = A(0).o; c->parent = tp; c->ofsX = (c->x + c->w / 2) - (t.x + t.w / 2); c->ofsY = (c->y + c->h / 2) - (t.y + t.h / 2); c->oldPhys = c->physics; c->physics = "ninguna"; }
  else if (f == "GameObject.dropChild") { if (A(0).isObj() && A(0).o->parent.lock() == tp) { AP c = A(0).o; c->parent.reset(); if (!c->oldPhys.empty()) c->physics = c->oldPhys; } }
  else if (f == "GameObject.clearChild") { std::vector<AP> l = actors; for (auto &c : l) if (c->parent.lock() == tp) killObj(c, nullptr, true); }
  else if (f == "GameObject.getChild") { int n = 0; for (auto &c : actors) if (c->parent.lock() == tp && !c->dead) n++; return Val(n); }
  else if (f == "GameObject.findChildByName") { for (auto &c : actors) if (c->parent.lock() == tp && !c->dead && c->name == A(0).str()) return Val(c); return Val(); }
  else if (f == "ParticleEffect.startLaunch") t.emit = 1; else if (f == "ParticleEffect.stopLaunch") t.emit = 2;
  else if (f == "ParticleEffect.burst") emitParts(t, std::max(1, (int)floor(A(0).truthy() ? A(0).num() : 30)));
  else if (f == "LevelComp.addExp") levelGain(tp, A(0).truthy() ? A(0).num() : 1);
  else if (f == "LevelComp.levelUp") { if (Json *L = t.c("LevelComp")) levelGain(tp, std::max(0.0, NO(*L, "expLimit", 5) - NO(*L, "exp", 0))); }
  else if (f == "ItemUseProp.use") useItem(tp, cx ? cx->self : nullptr);
  else if (f == "GameObject.angleTo") { if (!A(0).isObj()) return Val(0); AP o = A(0).o; return Val(std::round(atan2(-((o->y + o->h / 2) - (t.y + t.h / 2)), (o->x + o->w / 2) - (t.x + t.w / 2)) * 1800 / M_PI) / 10); }
  else if (f == "GameObject.closest") { std::string team = A(0).truthy() ? A(0).str() : "*"; AP best; double bd = 1e18; for (auto &o : actors) { if (o == tp || o->dead || o->hud || (team != "*" && o->team != team)) continue; double dd = (o->x - t.x) * (o->x - t.x) + (o->y - t.y) * (o->y - t.y); if (dd < bd) { bd = dd; best = o; } } return Val(best); }
  else if (f == "GameObject.fx") { std::string k = A(0).truthy() ? A(0).str() : "bounce"; double dur = std::max(0.05, isNul(1) ? 0.5 : A(1).num()); vfx.erase(std::remove_if(vfx.begin(), vfx.end(), [&](const Vfx &v) { return v.o == tp && v.k == k; }), vfx.end());
    Vfx v; v.o = tp; v.k = k; v.dur = dur; double a2 = isNul(2) ? 1 : A(2).num(); v.amp = a2 ? a2 : 1; v.n = std::max(1, (int)std::round(a2)); v.loop = A(3).truthy(); vfx.push_back(v); if (k == "popIn" || k == "fadeIn" || k == "dropIn") tp->hidden = false; }
  else if (f == "GameObject.stopFx") { for (auto &v : vfx) if (v.o == tp) { tp->vox = tp->voy = tp->vrot = 0; tp->vsx = tp->vsy = 1; tp->valpha = 1; } vfx.erase(std::remove_if(vfx.begin(), vfx.end(), [&](const Vfx &v) { return v.o == tp; }), vfx.end()); }
  else if (f == "GameObject.slideTo") { double dur = std::max(0.01, isNul(2) ? 1 : A(2).num()); auto e = easeOf(A(3).truthy() ? A(3).str() : "smooth"); addTween(tp, "GameObject.x", Val(getProp(tp, "GameObject.x").num()), Val(A(0).num()), dur, e); addTween(tp, "GameObject.y", Val(getProp(tp, "GameObject.y").num()), Val(A(1).num()), dur, e); }
  else if (f == "GameObject.fadeTo") addTween(tp, "GameObject.opacity", Val(getProp(tp, "GameObject.opacity").num()), Val(A(0).num()), std::max(0.01, isNul(1) ? 1 : A(1).num()), EASE["smooth"]);
  else if (f == "GameObject.scaleTo") addTween(tp, "GameObject.scale", Val(getProp(tp, "GameObject.scale").num()), Val(A(0).num()), std::max(0.01, isNul(1) ? 1 : A(1).num()), easeOf(A(2).truthy() ? A(2).str() : "backOut"));
  else if (f == "GameObject.rotateTo") addTween(tp, "GameObject.angle", Val(getProp(tp, "GameObject.angle").num()), Val(A(0).num()), std::max(0.01, isNul(1) ? 1 : A(1).num()), easeOf(A(2).truthy() ? A(2).str() : "smooth"));
  else if (f == "GameObject.colorTo") addTween(tp, "GameObject.color", getProp(tp, "GameObject.color"), A(0).truthy() ? A(0) : Val("#ffffff"), std::max(0.01, isNul(1) ? 1 : A(1).num()), EASE["smooth"], true);
  else if (f == "GameObject.distanceTo") { if (!A(0).isObj()) return Val(0); AP o = A(0).o; return Val(hypot((o->x + o->w / 2) - (t.x + t.w / 2), (o->y + o->h / 2) - (t.y + t.h / 2)) / CELL); }
  else if (f == "GameObject.faceTo") { if (A(0).isObj()) { AP o = A(0).o; t.face = (o->x + o->w / 2) < (t.x + t.w / 2) ? -1 : 1; } }
  else if (f == "GameObject.spawn") { Asset *as = findAsset(A(0).str()); if (!as) return Val(); AP n = inst(as, 0, 0, t.face); n->x = t.x + t.w / 2 - n->w / 2; n->y = t.y + t.h - n->h; n->spawned = true; spawnQ.push_back(n); return Val(n); }
  else if (f == "GameObject.say") { t.hasSay = true; t.sayText = isNul(0) ? "" : A(0).str(); t.sayT = A(1).num() ? A(1).num() : 2; }
  else if (f == "GameObject.flip") t.face = -(t.face ? t.face : 1);
  else if (f == "Mover.beginMove") t.moving = true; else if (f == "Mover.endMove") { t.moving = false; t.vx = 0; }
  else if (f == "Mover.jump") doJump(t, true);
  else if (f == "Mover.beginFollow") { t.follow = A(0).isObj() ? A(0).o : nullptr; t.moving = true; }
  else if (f == "Mover.endFollow") t.follow = nullptr;
  else if (f == "Mover.moveTime") { t.moving = true; t.moveUntil = gtime + A(0).num(); }
  else if (f == "Hper.die") { if (Json *h = t.c("Hper")) { h->set("hp") = Json(0.0); killObj(tp, nullptr); } }
  else if (f == "Hper.addHp") { if (Json *h = t.c("Hper")) h->set("hp") = Json(std::min((*h)["hpMax"].num(0), (*h)["hp"].num(0) + A(0).num())); }
  else if (f == "Hper.subHp") hurt(tp, A(0).num(), A(1).isObj() ? A(1).o : nullptr, true);
  else if (f == "Hper.lockHp") t.lock = A(0).num();
  else if (f == "Gun.fire") fireGun(tp);
  else if (f == "Gun.reload") { if (Json *g = t.c("Gun")) { t.mag = (int)NO(*g, "magCapacity", 0); t.reload = 0; } }
  else if (f == "Sword.attack") { if (t.has("Sword")) { t.swT = 0; swordAttack(tp); } }
  else if (f == "Bomb.detonate") { if (Json *b = t.c("Bomb")) { t.hasBomb = true; t.bombT = N(*b, "detonateTime", 1); } }
  else if (f == "Bomb.stop") { t.hasBomb = false; t.flash = 0; }
  else if (f == "Bomb.explode") explodeBomb(tp);
  else if (f == "Gun.beginFire") t.autoFire = true; else if (f == "Gun.endFire") t.autoFire = false;
  else if (f == "Gun.setAngle") { t.hasAim = true; t.aimAng = A(0).num(); t.aimFollow = nullptr; }
  else if (f == "Gun.beginAim") t.aimFollow = A(0).isObj() ? A(0).o : nullptr;
  else if (f == "Gun.endAim") { t.aimFollow = nullptr; t.hasAim = false; }
  else if (f == "Mover.aiMoveTo") { t.hasGoal = true; t.goalX = A(0).num() * CELL; t.goalY = A(1).num() * CELL; }
  else if (f == "MonsterPortal.spawnGroup") { int n = 0, c = std::max(1, (int)floor(A(0).truthy() ? A(0).num() : 3)); for (int i = 0; i < c; i++) if (t.has("MonsterPortal") && spawnMonster(tp)) n++; return Val(n); }
  else if (f == "TrapPlatform.beginWarning") { if (Json *tr = t.c("TrapPlatform")) if (!t.hasTrap) { t.hasTrap = true; t.trap = N(*tr, "fadeTime", 1); } }
  else if (f == "ConveyorPlatform.beginRunning") t.convOff = false; else if (f == "ConveyorPlatform.stopRunning") t.convOff = true;
  else if (f == "Billboard.show") t.bbForce = 1; else if (f == "Billboard.hide") { t.bbForce = 2; t.hasSay = false; }
  else if (f == "Bullet.disappear") killObj(tp, nullptr, true);
  else if (f == "GameObject.faceByAngle") t.face = cos(A(0).num() * M_PI / 180) < 0 ? -1 : 1;
  else if (f == "Switch.turnOn") setSwitch(tp, true); else if (f == "Switch.turnOff") setSwitch(tp, false); else if (f == "Switch.toggle") setSwitch(tp, !t.on);
  else if (f == "Lurker.show") t.lurkOn = true; else if (f == "Lurker.hide") t.lurkOn = false;
  else if (f == "MonsterPortal.spawn") return t.has("MonsterPortal") ? Val(spawnMonster(tp)) : Val();
  else if (f == "GameObject.setActive") t.hidden = !A(0).truthy();
  else if (f == "GameObject.setCollide") t.noCol = !A(0).truthy();
  else if (f == "GameObject.setContacts") t.noTouch = !A(0).truthy();
  else if (f == "GameObject.setScript") { bool on = isNul(1) ? true : A(1).truthy(); std::string q = lc(A(0).str());
    if (t.logics && t.logics->t == Json::ARR) { int i = 0; for (auto &lg : t.logics->a) { std::string nm = lg["name"].truthy() ? lg["name"].str() : "Script " + std::to_string(i + 1); i++;
      if (q == "*" || lc(nm) == q || lg["id"].str() == A(0).str()) { std::string id = lg["id"].str(); if (on) { t.lgOff.erase(id); t.logicTimers[id] = 0; } else t.lgOff.insert(id); } } } }
  else if (f == "GameObject.setComp") { bool on = isNul(1) ? true : A(1).truthy(); std::string q = lc(A(0).str()), key;
    for (auto &kv : t.C) if (lc(kv.first) == q) key = kv.first; for (auto &kv : t.offC) if (lc(kv.first) == q) key = kv.first;
    if (!key.empty()) { if (!on && t.C.count(key)) { t.offC[key] = t.C[key]; t.C.erase(key); if (key == "Mover") t.moving = false; }
      else if (on && t.offC.count(key)) { t.C[key] = t.offC[key]; t.offC.erase(key); if (key == "Mover") t.moving = (*t.c("Mover"))["moveType"].str() != "quieto"; } } }
  else if (f == "RigidBody.impulse") { t.vx += A(0).num() * CELL; t.vy -= A(1).num() * CELL; }
  else if (f == "Animator.play" || f == "GameObject.playAnim") playAnim(t, A(0).truthy() ? A(0).str() : "", isNul(1) ? (f == "Animator.play" ? "back" : "loop") : A(1).str());
  else if (f == "Animator.stop" || f == "GameObject.stopAnim") { AnimSt &st = t.as2; st.has = true; if (st.forced.empty()) { st.forced = st.cur; st.mode = "loop"; } st.paused = true; }
  else if (f == "Animator.resume") { if (t.as2.has) t.as2.paused = false; }
  else if (f == "Animator.auto" || f == "GameObject.autoAnim") { if (t.as2.has) { t.as2.forced.clear(); t.as2.paused = false; } }
  return Val(0);
}

// =====================================================================
//  animación automática (Movimiento / Animador)
// =====================================================================
static void animUpdate(Actor &a, double dt) {
  Json *Mj = a.c("Mover"); bool hasMA = false; if (Mj) for (auto &kv : Mj->o) if (kv.first.size() > 6 && kv.first.compare(kv.first.size() - 6, 6, "AnimId") == 0 && kv.second.truthy()) { hasMA = true; break; }
  Json *M = hasMA ? Mj : nullptr; Json *cj = a.c("Animator"); static Json empty; Json &c = cj ? *cj : empty;
  if (!cj && !M && !(a.as2.has && !a.as2.forced.empty())) return;
  AnimSt &st = a.as2; st.has = true;
  if (a.hurtT > 0) a.hurtT -= dt; if (a.shotT > 0) a.shotT -= dt;
  auto has = [&](const std::string &n) { return !n.empty() && findAnim(a, n) != -2; };
  auto ms = [&](const char *k) { return M ? (*M)[k].str() : std::string(); };
  bool topDown = !S().gravity || a.physics != "dinamico" || (Mj && (*Mj)["moveType"].str() == "volar");
  bool moving = fabs(a.vx) > 12 || (topDown && fabs(a.vy) > 12);
  if (moving) a.dir = topDown && fabs(a.vy) > fabs(a.vx) ? (a.vy < 0 ? "Up" : "Down") : (a.vx < 0 ? "Left" : "Right");
  else if (a.dir.empty()) a.dir = topDown ? "Down" : (a.face == -1 ? "Left" : "Right");
  std::string want = st.forced; bool noFlip = false;
  if (want.empty() && NF(c, "auto")) {
    std::string idle = !ms("idleAnimId").empty() ? ms("idleAnimId") : c["animIdle"].str(), run = !ms("runAnimId").empty() ? ms("runAnimId") : c["animWalk"].str();
    double swI = a.has("Sword") ? NO(*a.c("Sword"), "interval", 0.4) : 0.4;
    if (a.hurtT > 0 && has(c["animHurt"].str())) want = c["animHurt"].str();
    else if ((a.shotT > 0 || (a.swT > 0 && a.swT > swI - 0.3)) && has(c["animAttack"].str())) want = c["animAttack"].str();
    else if (a.ladder && M && has((moving || fabs(a.vy) > 12) ? ms("ladderMoveAnimId") : ms("ladderIdleAnimId"))) want = (moving || fabs(a.vy) > 12) ? ms("ladderMoveAnimId") : ms("ladderIdleAnimId");
    else if (a.ladder && has(c["animClimb"].str())) want = c["animClimb"].str();
    else if (M && T(*M, "enabelClimbWall") && a.wallT > 0 && !a.grounded && has(ms("clambWallAnimId"))) want = ms("clambWallAnimId");
    else if (!topDown && !a.grounded && !a.ladder && fabs(a.vy) > 40) { std::string j = !ms("jumpAnimId").empty() ? ms("jumpAnimId") : c["animJump"].str(), fl = !ms("fallAnimId").empty() ? ms("fallAnimId") : c["animFall"].str(); want = a.vy > 0 && has(fl) ? fl : (has(j) ? j : (moving ? run : idle)); }
    else if (M && T(*M, "dirAnims")) { std::string base = moving ? "run" : "idle", d = a.dir, k = ms((base + d + "AnimId").c_str());
      if (has(k)) { want = k; noFlip = true; } else if (d == "Left" && has(ms((base + "RightAnimId").c_str()))) { want = ms((base + "RightAnimId").c_str()); a.face = -1; } else want = moving ? run : idle;
      if (d == "Up" || d == "Down") noFlip = true; }
    else want = moving ? run : idle;
  }
  a.noFlip = noFlip;
  if (want.empty() || findAnim(a, want) == -2) { std::string idle = !ms("idleAnimId").empty() ? ms("idleAnimId") : c["animIdle"].str(); want = has(idle) ? idle : (a.mainAnim.empty() ? "quieto" : a.mainAnim); }
  if (want != st.cur) { st.cur = want; st.t = 0; st.paused = false; }
  if (!st.paused) { double sp = dt * N(c, "speed", 1); st.t += sp; st.fr += sp; }
  int an = findAnim(a, want); a.loopOv = -1;
  if (!st.forced.empty() && an >= 0) {
    if (st.mode == "loop" || st.mode == "cont") a.loopOv = 1;
    else if (st.mode == "once" || st.mode == "back") { a.loopOv = 0; if (st.mode == "back" && st.t >= animDur(a, an) + 0.05) { st.forced.clear(); st.mode.clear(); } }
    else if (!a.as->vis.anims[an].loop && st.t >= animDur(a, an) + 0.05) st.forced.clear();
  }
  a.anim = an == -2 ? -1 : an; a.animT = !st.forced.empty() && st.mode == "cont" ? st.fr : st.t;
}

// =====================================================================
//  componentes por frame
// =====================================================================
static bool ladderAt(const Actor &a) { for (auto &o : frameLadders) if (o.get() != &a && !o->dead && overlapA(a, *o, 0)) return true; return false; }
static void updateComps(AP ap, double dt) {
  Actor &a = *ap;
  if (a.lock > 0) a.lock -= dt; if (a.flash > 0) a.flash -= dt;
  if (a.kb > 0) { a.kb -= dt; return; }
  Json *m = a.c("Mover");
  if (m && !a.hidden) {
    double sp = cellSpeed(N(*m, "moveSpeed", 5)); std::string mt = (*m)["moveType"].str();
    if (a.moveUntil && gtime > a.moveUntil) { a.moving = false; a.moveUntil = 0; }
    if (mt == "jugador") {
      int dir = 0; if (keys.count("ArrowLeft") || keys.count("KeyA")) dir -= 1; if (keys.count("ArrowRight") || keys.count("KeyD")) dir += 1;
      double acc = NO(*m, "acc", 0) * CELL, brk = NO(*m, "frictionAcc", 0) * CELL;
      if ((acc > 0 && dir) || (brk > 0 && !dir)) { double tv = dir * sp, k = (dir ? acc : brk) * dt; a.vx = a.vx < tv ? std::min(tv, a.vx + k) : std::max(tv, a.vx - k); } else a.vx = dir * sp;
      if (dir) a.face = dir;
      if (a.wall) a.wallT = 0.15; else if (a.wallT > 0) a.wallT -= dt;
      if (T(*m, "enabelClimbWall") && a.wallT > 0 && !a.grounded && a.vy > 60) a.vy = 60;
      if (a.has("Sword") && !a.has("Gun") && (pressed.count("KeyX") || pressed.count("KeyJ"))) swordAttack(ap);
      if (pressed.count("KeyE") || (pressed.count("KeyX") && !a.has("Gun") && !a.has("Sword"))) { std::vector<AP> l = actors; for (auto &o : l) if (!o->dead && o != ap && (o->has("Interactive") || (o->has("Portal") && (*o->c("Portal"))["portalType"].str() == "interactuar") || o->has("Switch")) && overlapA(a, *o, 2)) {
        if (const Json *e = EV(*o, "Interactive", "interactEvts")) runScript(e, o, { { "Colisionador", Val(ap) } });
        if (o->has("Switch") && (*o->c("Switch"))["mode"].str() == "interactuar") setSwitch(o, !o->on, ap);
        if (o->has("Portal") && (*o->c("Portal"))["portalType"].str() == "interactuar") teleport(o, ap); } }
      if (S().mode == "rpg") { int dy = 0; if (keys.count("ArrowUp") || keys.count("KeyW")) dy -= 1; if (keys.count("ArrowDown") || keys.count("KeyS")) dy += 1; a.vy = dy * sp; if (dir && dy) { a.vx *= 0.7071; a.vy *= 0.7071; } }
      else if (pressed.count("Space") || pressed.count("ArrowUp") || pressed.count("KeyW") || pressed.count("KeyK")) { if (!a.ladder) doJump(a); }
      if (a.ladder) { int vy = 0; if (keys.count("ArrowUp") || keys.count("KeyW")) vy -= 1; if (keys.count("ArrowDown") || keys.count("KeyS")) vy += 1; if (vy) a.vy = vy * sp * 0.7; else if (a.vy > 0) a.vy = 0; }
      if (Json *g = a.c("Gun")) if (pressed.count("KeyX") || pressed.count("KeyJ") || (T(*g, "auto") && keys.count("KeyX"))) { if (a.gunT <= 0) { fireGun(ap); a.gunT = N(*g, "interval", 0.3); } }
    } else if (a.moving && mt != "quieto") {
      if (a.follow || mt == "perseguir") {
        AP t = a.follow && !a.follow->dead ? a.follow : playerObj();
        if (t) { double dx = (t->x + t->w / 2) - (a.x + a.w / 2); if (fabs(dx) > 4) { a.face = dx < 0 ? -1 : 1; a.vx = a.face * sp; } else a.vx = 0;
          if (a.physics != "dinamico" || mt == "volar") { double dy = (t->y + t->h / 2) - (a.y + a.h / 2); a.vy = fabs(dy) > 4 ? (dy > 0 ? 1 : -1) * sp : 0; } }
      } else if (mt == "patrulla" || mt == "volar") {
        if (!a.face) a.face = -1; a.vx = a.face * sp;
        if (a.physics == "dinamico" && a.grounded && NF(*m, "turnAtEdge")) {
          double fx = a.face > 0 ? a.x + a.w + 2 : a.x - 2; bool below = !tileRects(fx, a.y + a.h + 2, fx + 1, a.y + a.h + 6).empty();
          if (!below) for (Actor *o : solidActors(fx, a.y + a.h + 3, 1, 1, &a)) if (fx >= o->x && fx <= o->x + o->w && a.y + a.h + 3 >= o->y && a.y + a.h + 3 <= o->y + o->h) { below = true; break; }
          if (!below) { a.face = -a.face; a.vx = a.face * sp; }
        }
      }
    } else if (mt != "jugador" && a.physics == "dinamico") a.vx = 0;
  }
  Json *g = a.c("Gun");
  if (g && a.gunT > 0) a.gunT -= dt;
  if (g && T(*g, "auto") && (!m || (*m)["moveType"].str() != "jugador") && a.gunT <= 0) { fireGun(ap); a.gunT = N(*g, "interval", 1.5); }
  if (a.has("Bullet")) { a.life -= dt; if (a.life <= 0) a.dead = true; }
  if (Json *mp = a.c("MonsterPortal")) { a.mpT -= dt; if (a.mpT <= 0 && (*mp)["type"].str() != "comando") { a.mpT = NO(*mp, "interval", 3); spawnMonster(ap); } }
  if (g && a.autoFire) { a.gunT -= dt; if (a.gunT <= 0) { fireGun(ap); a.gunT = N(*g, "interval", 0.3); } }
  if (a.hasGoal) { double ms = cellSpeed(m && (*m)["moveSpeed"].truthy() ? (*m)["moveSpeed"].num(0) : 3); double dx = a.goalX - a.x; if (fabs(dx) < 6) { a.vx = 0; a.hasGoal = false; }
    else { a.vx = (dx > 0 ? 1 : -1) * ms; a.face = dx < 0 ? -1 : 1; if (a.wall && a.grounded && m) doJump(a); if (a.physics != "dinamico" || !S().gravity) { double dy = a.hasGoal ? a.goalY - a.y : 0; a.vy = fabs(dy) > 6 ? (dy > 0 ? 1 : -1) * ms : 0; } } }
  if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0 && g) a.mag = (int)NO(*g, "magCapacity", 0); }
  if (Json *sw = a.c("Sword")) { if (a.swT > 0) a.swT -= dt; AP p = framePlayer;
    if (m && (*m)["moveType"].str() != "jugador" && NF(*sw, "auto") && p && !p->dead && enemyOf(a, *p) && fabs((p->x + p->w / 2) - (a.x + a.w / 2)) < NO(*sw, "range", 1) * CELL + a.w / 2 && fabs((p->y + p->h / 2) - (a.y + a.h / 2)) < a.h) { a.face = p->x < a.x ? -1 : 1; swordAttack(ap); } }
  if (a.has("Bomb") && a.hasBomb) { a.bombT -= dt; a.flash = ((int)floor(a.bombT * 8) % 2) ? 0.05 : 0; if (a.bombT <= 0) explodeBomb(ap); }
  if (Json *lu = a.c("Lurker")) { if (NF(*lu, "auto")) { a.lurkT -= dt; if (a.lurkT <= 0) { a.lurkOn = !a.lurkOn; double v = (a.lurkOn ? (*lu)["showTime"] : (*lu)["hideTime"]).num(0); a.lurkT = std::max(0.1, v ? v : 1); } } a.alpha = a.lurkOn ? 1 : 0.25; a.hasAlpha = true; }
  if (Json *bb = a.c("Billboard")) if (a.bbForce != 2) { AP p = framePlayer; if (a.bbForce == 1 || (*bb)["type"].str() == "siempre" || (p && !p->dead && hypot(p->x + p->w / 2 - a.x - a.w / 2, p->y + p->h / 2 - a.y - a.h / 2) < CELL * 1.8)) { a.hasSay = true; a.sayText = interp((*bb)["text"].str()); a.sayT = 0.1; } }
  if (a.has("Interactive") || (a.has("Switch") && (*a.c("Switch"))["mode"].str() == "interactuar")) { AP p = framePlayer; a.hint = p && !p->dead && overlapA(a, *p, 2); }
  if (Json *bl = a.c("Bullet")) { if ((*bl)["gScale"].num(0)) a.vy += (S().gravity ? S().gravity : 1800) * (*bl)["gScale"].num(0) * dt; if ((*bl)["tangentAcc"].num(0)) { double v = hypot(a.vx, a.vy); if (v == 0) v = 1; double k = 1 + (*bl)["tangentAcc"].num(0) * CELL * dt / v; a.vx *= k; a.vy *= k; } }
  if (Json *b = a.c("Body")) if (!m && a.physics == "dinamico" && a.kb <= 0) {   // sin movimiento se frena solo; en vista desde arriba (sin gravedad) en X e Y
    bool td = S().mode == "rpg" || S().gravity == 0; double fr = (a.grounded || td) ? N(*b, "groudFrictionRatio", 0.8) : NO(*b, "airFrictionRatio", 0);
    if (fr > 0) { double k = std::max(0.0, 1 - fr * dt * 6); a.vx *= k; if (td) a.vy *= k; } }
  if (Json *tr = a.c("TrapPlatform")) if (a.hasTrap) { a.trap -= dt;
    if (a.trap <= 0) { if (a.hidden) { a.hidden = false; a.alpha = 1; a.hasTrap = false; } else { a.hidden = true; a.trap = NO(*tr, "recover", 3); } }
    else if (!a.hidden) { a.alpha = 0.4 + 0.6 * fabs(sin(a.trap * 12)); a.hasAlpha = true; } }
  if (a.logics && a.logics->t == Json::ARR) for (auto &lg : a.logics->a) {
    std::string tr = lg["trig"].str(), id = lg["id"].str();
    if (a.lgOff.count(id)) continue;
    if (tr == "every") { double &tm = a.logicTimers[id]; tm += dt; if (tm >= std::max(0.02, NO(lg, "sec", 1))) { tm = 0; runScript(&lg["body"], ap); } }
    else if (tr == "propChange" && lg["prop"].truthy()) { Val v = getProp(ap, lg["prop"].str()); auto it = a.pc.find(id); if (it != a.pc.end() && !strictEq(it->second, v)) runScript(&lg["body"], ap, { { "Valor", v } }); a.pc[id] = v; }
  }
}
static void contactEffects(AP a, AP b, bool begin) {
  if (a->parent.lock() == b || b->parent.lock() == a) return;
  AP pr[2][2] = { { a, b }, { b, a } };
  for (auto &pp : pr) { AP xp = pp[0], yp = pp[1]; Actor &x = *xp, &y = *yp; if (x.dead || y.dead) continue;
    if (Json *D = x.c("Damager")) if (y.has("Hper") && ((*D)["dmgType"].str() == "todos" ? yp != xp : enemyOf(x, y)) && !(x.owner && x.owner == yp)) {
      double iv = NO(*D, "dmgInterval", 0);
      if (begin || (iv > 0 && (x.dmgT -= 1.0 / 60) <= 0)) {
        double dmg = N(*D, "dmg", 1); y.crit = rnd() * 100 < NO(*D, "critProbability", 0); if (y.crit) dmg *= NO(*D, "critRate", 2);
        if (hurt(yp, dmg, xp)) { x.dmgT = iv; AP ow = x.owner; if (ow) { if (const Json *l = EV(*ow, "Gun", "hitEvents")) runScript(l, ow, { { "Objetivo", Val(yp) } }); if (y.dead) if (const Json *l = EV(*ow, "Gun", "killEvents")) runScript(l, ow, { { "Objetivo", Val(yp) } }); } }
        y.crit = false;
        if (x.has("Bullet")) { if (x.through > 0) x.through--; else x.dead = true; }
      } }
    if (Json *lu = x.c("Lurker")) if (x.lurkOn && y.has("Hper") && yp != xp && y.team != x.team) hurt(yp, N(*lu, "dmg", 1), xp);
    if (Json *bm = x.c("Bomb")) if (T(*bm, "touch") && y.has("Hper") && enemyOf(x, y)) explodeBomb(xp);
    if (!begin) continue;
    if (Json *p = x.c("PickProp")) if (y.cameraFollow) {
      std::string v = SO(*p, "variable", "monedas"); vars[v] = Val(vars[v].num() + N(*p, "amount", 1)); playSound(SO(*p, "sound", "coin1")); x.dead = true;
      if (const Json *l = EV(x, "PickProp", "pickEvents")) runScript(l, xp, { { "Colisionador", Val(yp) } }, true);
      if (Json *u = x.c("ItemUseProp")) if (T(*u, "useWhenPick")) { x.dead = false; useItem(xp, yp); x.dead = true; } }
    if (Json *s = x.c("Spring")) if (y.physics == "dinamico" && y.y + y.h <= x.y + x.h * 0.6) { y.vy = -jumpV(NO(*s, "jumpH", 4), S().gravity); y.grounded = false; playSound("bo"); if (const Json *l = EV(x, "Spring", "reboundEvents")) runScript(l, xp, { { "Colisionador", Val(yp) } }); }
    if (Json *p = x.c("Portal")) if (y.cameraFollow && (*p)["portalType"].str() != "interactuar") teleport(xp, yp);
    if (Json *s = x.c("Switch")) if ((*s)["mode"].str() != "interactuar" && (y.cameraFollow || y.physics == "dinamico")) setSwitch(xp, !x.on, yp);
    if (Json *c = x.c("Collider")) if (!(*c)["shape"].has("type")) { std::string ct = SO(*c, "checkTeam", "*"); if (ct == "*" || y.team == ct) if (const Json *l = EV(x, "Collider", "enterEvents")) runScript(l, xp, { { "Colisionador", Val(yp) } }); }
    if (Json *tr = x.c("TrapPlatform")) if (y.physics == "dinamico" && !x.hasTrap && y.y + y.h <= x.y + 2) { x.hasTrap = true; x.trap = NO(*tr, "fadeTime", 1); }
  }
}
static void bulletVsTiles(AP ap) {
  Actor &a = *ap; if (!a.has("Bullet") || a.dead) return;
  auto solidHit = [&](double x0, double y0, double x1, double y1) { for (auto &r : tileRects(x0, y0, x1, y1)) if (!r.oneWay) return true; return false; };
  if (solidHit(a.x, a.y, a.x + a.w, a.y + a.h)) {
    if (a.bounce > 0) { a.bounce--; a.x -= a.vx / 60; a.y -= a.vy / 60; bool hx = solidHit(a.x + a.vx / 60, a.y, a.x + a.w + a.vx / 60, a.y + a.h); if (hx) a.vx = -a.vx; else a.vy = -a.vy; a.face = a.vx < 0 ? -1 : 1; playSound("bo"); }
    else { if (a.has("Bomb")) explodeBomb(ap); a.dead = true; } }
}

// =====================================================================
//  eventos antiguos (pestaña "Eventos") y acciones simples
// =====================================================================
static bool matches(const std::string &p, const Actor *o, bool tile) { if (p.empty() || p == "*") return true; if (tile) return p == "Tile" || p == "suelo"; return o->name == p || (!o->tag.empty() && o->tag == p) || (!o->team.empty() && o->team == p); }
static void runActions(AP ap, const Json &list, AP other, bool otherTile) {
  Actor &a = *ap;
  for (auto &act : list.a) { const Json &p = act["args"]; std::string k = act["a"].str(); auto P = [&](int i) { return p.at(i); };
    if (k == "mover") { double dx = P(0).num(0) / 60, dy = P(1).num(0) / 60; a.mx += dx; a.my += dy; if (dx < 0) a.face = -1; else if (dx > 0) a.face = 1; }
    else if (k == "velocidad") { a.vx = P(0).num(0); a.vy = P(1).num(0); if (a.vx < 0) a.face = -1; else if (a.vx > 0) a.face = 1; }
    else if (k == "dar_vuelta") { a.vx = -a.vx; a.vy = -a.vy; a.face = -(a.face ? a.face : 1); }
    else if (k == "saltar") { if (a.grounded || a.physics != "dinamico") { a.vy = -P(0).num(0); a.grounded = false; } }
    else if (k == "ir_a") { a.x = P(0).num(0); a.y = P(1).num(0); a.vx = a.vy = 0; }
    else if (k == "girar") a.rot += P(0).num(0) / 60;
    else if (k == "crear") { Asset *t = findAsset(P(0).str()); if (!t) continue; AP n = inst(t, 0, 0, a.face); n->x = a.x + a.w / 2 - n->w / 2 + (a.face == -1 ? -1 : 1) * (a.w / 2 + n->w / 2 - 4); n->y = a.y + a.h / 2 - n->h / 2; n->vx = P(1).num(0) * (a.face ? a.face : 1); n->vy = P(2).num(0); spawnQ.push_back(n); }
    else if (k == "destruir") { a.dead = true; return; }
    else if (k == "destruir_otro") { if (other && !otherTile) other->dead = true; }
    else if (k == "empujar_otro") { if (other && !otherTile) { double v = P(0).num(0); if (v) other->vx = v; other->vy = P(1).num(0); other->grounded = false; } }
    else if (k == "var_sumar") vars[P(0).str()] = Val(vars[P(0).str()].num() + P(1).num(0));
    else if (k == "var_poner") vars[P(0).str()] = Val(P(1).num(0));
    else if (k == "si_var") { double v = vars[P(0).str()].num(), n = P(2).num(0); std::string op = P(1).str(); bool ok = op == "=" ? v == n : op == "!=" ? v != n : op == ">" ? v > n : op == "<" ? v < n : op == ">=" ? v >= n : op == "<=" ? v <= n : false; if (!ok) return; }
    else if (k == "si_tocando") { std::string q = P(0).str(); bool ok = matches(q, nullptr, true) && touchingTile(a, 1); if (!ok) for (auto &o : actors) if (o != ap && !o->dead && matches(q, o.get(), false) && overlapA(a, *o, 1)) { ok = true; break; } if (!ok) return; }
    else if (k == "decir") { a.hasSay = true; a.sayText = P(0).str(); a.sayT = P(1).num(0) ? P(1).num(0) : 2; }
    else if (k == "sonido") playSound(P(0).str());
    else if (k == "color") { a.color = P(0).str(); a.plain = true; }
    else if (k == "ocultar") a.hidden = true; else if (k == "mostrar") a.hidden = false;
    else if (k == "escena") { for (size_t i = 0; i < scenes.size(); i++) if (scenes[i].name == P(0).str()) { pendingScene = (int)i; break; } return; }
    else if (k == "reiniciar") { resetVars(); pendingScene = sceneIdx; return; }
    else if (k == "ganar") { hasOverlay = true; ovText = P(0).truthy() ? P(0).str() : "¡Ganaste!"; ovWin = true; playSound("ganar"); return; }
    else if (k == "perder") { hasOverlay = true; ovText = P(0).truthy() ? P(0).str() : "Perdiste"; ovWin = false; playSound("perder"); return; }
  }
}
static void fire(AP a, const std::string &evn, std::function<bool(const Json &, int)> test = nullptr, AP other = nullptr, bool otherTile = false) {
  if (!a->ev.count(evn) || !a->scripts) return;
  for (size_t i = 0; i < a->scripts->a.size(); i++) { const Json &sc = a->scripts->a[i]; if (sc["ev"].str() != evn || a->dead) continue; if (test && !test(sc["args"], (int)i)) continue; runActions(a, sc["actions"], other, otherTile); }
}

// =====================================================================
//  interfaces personalizadas (escenas de UI)
// =====================================================================
static int uiSceneIndex(const std::string &ref) { for (size_t i = 0; i < scenes.size(); i++) if (scenes[i].kind == "ui" && (scenes[i].name == ref || scenes[i].id == ref)) return (int)i; return -1; }
static void openUI(int i) {
  if (i < 0) return; for (auto &l : uiLayers) if (l.idx == i) return;
  Scene &sc = scenes[i]; UILayer L; L.scene = &sc; L.idx = i;
  for (auto &o : (*sc.j)["objects"].a) { Asset *as = findAsset(o["asset"].str()); if (!as || T(*as->j, "template")) continue; AP a = inst(as, o["x"].num(0), o["y"].num(0), (int)o["face"].num(1)); a->ui = true; a->hud = true; L.actors.push_back(a); }
  uiLayers.push_back(L); for (auto &a : uiLayers.back().actors) { a->act = true; startObj(a); }
}
static void releaseUI() { if (!uiPtrOn) return; uiPtrOn = false; if (uiPtr.kind == 0) { uiPtr.a->pressedUI = false; if (!uiPtr.key.empty()) { keys.erase(uiPtr.key); uiKeys.erase(uiPtr.key); } }
  if (uiPtr.kind == 1) { uiPtr.a->knob = false; for (const char *k : { "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown" }) if (uiKeys.count(k)) { keys.erase(k); uiKeys.erase(k); } } }
static void closeUI(int i) {
  for (size_t k = 0; k < uiLayers.size(); k++) if (uiLayers[k].idx == i) { for (auto &a : uiLayers[k].actors) { fireLogic(a, "destroy"); a->dead = true; }
    if (uiPtrOn && std::find(uiLayers[k].actors.begin(), uiLayers[k].actors.end(), uiPtr.a) != uiLayers[k].actors.end()) releaseUI(); uiLayers.erase(uiLayers.begin() + k); return; }
}
static void uiScale(const UILayer &l, double &kx, double &ky) { kx = (double)S().viewW / (l.scene->viewW ? l.scene->viewW : 640); ky = (double)S().viewH / (l.scene->viewH ? l.scene->viewH : 360); }
static void moveUI(double x, double y) {
  if (!uiPtrOn) return; Actor &a = *uiPtr.a;
  if (uiPtr.kind == 1) { double cx = a.x + a.w / 2, cy = a.y + a.h / 2, r = std::min(a.w, a.h) / 2, dx = x - cx, dy = y - cy, d = hypot(dx, dy); if (d > r) { dx *= r / d; dy *= r / d; }
    a.knob = true; a.knobX = dx; a.knobY = dy; double dead = r * 0.3; std::set<std::string> want; if (dx < -dead) want.insert("ArrowLeft"); if (dx > dead) want.insert("ArrowRight"); if (dy < -dead) want.insert("ArrowUp"); if (dy > dead) want.insert("ArrowDown");
    for (const char *k : { "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown" }) { if (want.count(k)) { if (!keys.count(k)) pressed.insert(k); keys.insert(k); uiKeys.insert(k); } else if (uiKeys.count(k)) { keys.erase(k); uiKeys.erase(k); released.insert(k); } } }
  else if (uiPtr.kind == 2) { Json &s = *a.c("GameSlider"); double mn = s["min"].num(0), mx = N(s, "max", 100), k = std::max(0.0, std::min(1.0, (x - a.x) / std::max(1.0, a.w))), v = std::round((mn + (mx - mn) * k) * 100) / 100;
    if (v != s["value"].num(NAN)) { s.set("value") = Json(v); if (s["variable"].truthy()) vars[s["variable"].str()] = Val(v); if (const Json *l = EV(a, "GameSlider", "changeEvents")) runScript(l, uiPtr.a, { { "Valor", Val(v) } }); } }
}
static bool uiPress(double sx, double sy) {
  for (int li = (int)uiLayers.size() - 1; li >= 0; li--) {
    UILayer &l = uiLayers[li]; double kx, ky; uiScale(l, kx, ky); double x = sx / kx, y = sy / ky;
    std::vector<AP> list; for (auto &a : l.actors) if (!a->dead && !a->hidden) list.push_back(a);
    std::stable_sort(list.begin(), list.end(), [](const AP &a, const AP &b) { return a->layer > b->layer; });
    for (auto &ap : list) { Actor &a = *ap; bool tap = false; if (a.logics) for (auto &lg : a.logics->a) if (lg["trig"].str() == "tap" && !a.lgOff.count(lg["id"].str())) tap = true;
      if (!(a.has("GameButton") || a.has("GameSlider") || a.has("GameToggle") || a.has("GameTouchPad") || a.has("GameEditBox") || tap)) continue;
      if (!(x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h)) continue;
      if (Json *b = a.c("GameButton")) { a.pressedUI = true; std::string key = (*b)["key"].str(); if (!key.empty()) { if (!keys.count(key)) pressed.insert(key); keys.insert(key); uiKeys.insert(key); }
        playSound(SO(*b, "sound", "clickBtn")); if (const Json *e = EV(a, "GameButton", "clickEvents")) runScript(e, ap); fireLogic(ap, "tap"); uiPtrOn = true; uiPtr = { ap, 0, key }; }
      else if (a.has("GameTouchPad")) { uiPtrOn = true; uiPtr = { ap, 1, "" }; moveUI(x, y); }
      else if (a.has("GameSlider")) { uiPtrOn = true; uiPtr = { ap, 2, "" }; moveUI(x, y); }
      else if (Json *t = a.c("GameToggle")) { bool on = !T(*t, "on"); t->set("on") = Json::boolean(on); if ((*t)["variable"].truthy()) vars[(*t)["variable"].str()] = Val(on ? 1 : 0); playSound("clickBtn"); if (const Json *e = EV(a, "GameToggle", "changeEvents")) runScript(e, ap, { { "Valor", Val::B(on) } }); }
      else if (!a.has("GameEditBox")) fireLogic(ap, "tap");
      return true; }
  }
  return false;
}
static void tickUI(double dt) {
  for (auto &l : uiLayers) { std::vector<AP> as = l.actors; for (auto &a : as) { if (a->dead) continue; updateComps(a, dt);
    if (Json *p = a->c("GameProgress")) if ((*p)["variable"].truthy()) p->set("value") = Json(vars[(*p)["variable"].str()].num());
    if (Json *s = a->c("GameSlider")) if ((*s)["variable"].truthy() && !(uiPtrOn && uiPtr.a == a)) s->set("value") = Json(vars[(*s)["variable"].str()].num()); } }
  for (auto &l : uiLayers) l.actors.erase(std::remove_if(l.actors.begin(), l.actors.end(), [](const AP &a) { return a->dead; }), l.actors.end());
}

// =====================================================================
//  escena y paso de simulación
// =====================================================================
static void resetVars() { vars.clear(); for (auto &v : projVars) vars[v.first] = initVarC(v.second); }
static int firstMap() { for (size_t i = 0; i < scenes.size(); i++) if (scenes[i].kind != "ui") return (int)i; return 0; }
static void updateCamera(bool snap);
// =====================================================================
//  MULTIJUGADOR (igual que runtime.js): muñecos de los otros jugadores, variables 🌐, objetos sincronizados, mensajes
// =====================================================================
static Json emptyArr = []() { Json j; j.t = Json::ARR; return j; }();
static std::string animNameOf(const Actor &a) { return a.anim >= 0 && a.anim < (int)a.as->vis.anims.size() ? a.as->vis.anims[a.anim].name : std::string("main"); }
static void netStrip(Actor &a) { a.C.clear(); a.scripts = &emptyArr; a.ev.clear(); a.logics = &emptyArr; a.subL.clear(); a.keyL.clear(); a.physics = "ninguna"; a.touchy = false; a.solid = false; a.tx = a.x; a.ty = a.y; }
static void netSlave(Actor &a) { if (a.netSlave) return; a.netSlave = true; netStrip(a); }
static void netSlaves() { if (!NETS.on || NETS.host) return; for (auto &a : actors) if (a->netSync && !a->dead) netSlave(*a); }
static AP netMe() { std::string id = (*PJ)["project"]["net"]["player"].str();
  if (!id.empty()) for (auto &a : actors) if (!a->dead && a->assetId == id && a->netId == -999) return a;
  for (auto &a : actors) if (!a->dead && a->cameraFollow && a->netId == -999) return a; return nullptr; }
static void netLook(Actor &a, double x, double y, int f, const std::string &an, double at, bool nf, bool h) {
  a.tx = x; a.ty = y; a.face = f ? f : 1; a.noFlip = nf; a.hidden = h;
  int k = an == "main" ? -1 : findAnim(a, an); if (k == -2) k = -1; if (k != a.anim) a.animT = at; a.anim = k; }
static void netBadge() {}
static void netEnd(const std::string &msg) {
  plat::netClose(); NETS.on = false; NETS.peers.clear(); for (auto &kv : NETS.pup) kv.second->dead = true; NETS.pup.clear();
  if (!msg.empty()) toasts.push_back({ msg, 3 });
}
static void netBegin(const Json &r, bool host) {
  NETS.on = true; NETS.host = host; NETS.id = (int)r["id"].num(); NETS.port = (int)r["port"].num(); NETS.peers.clear();
  for (auto &p : r["players"].a) if ((int)p.num() != NETS.id) NETS.peers.insert((int)p.num());
  NETS.ips.clear(); for (auto &i : r["ips"].a) NETS.ips += (NETS.ips.empty() ? "" : " · ") + i.str();
  for (auto &n : netShared) NETS.last[n] = jsonOut(vj(vars[n]));
  if (!host) netSlaves();
}
static void netHandle(const Json &o) {
  std::string t = o["t"].str(); int from = (int)o["from"].num(-1);
  if (t == "_res") { NETS.joining = false; const Json &r = o["r"]; if (r.has("error")) { NETS.msg = r["error"].str(); return; }
    netBegin(r, false); NETS.ui = 0; g_paused = NETS.wasPaused; keys.clear(); toasts.push_back({ "Conectado a la partida (" + std::to_string(NETS.peers.size() + 1) + " jugadores)", 3 }); return; }
  if (!NETS.on) return;
  if (t == "join") { int id = (int)o["id"].num(); NETS.peers.insert(id);
    if (NETS.host && !netShared.empty()) { Json m; m.set("t") = Json(std::string("vs")); m.set("to") = Json((double)id); Json &v = m.set("v"); v.t = Json::OBJ; for (auto &n : netShared) v.set(n) = vj(vars[n]); netSendJ(m); }
    broadcast("jugador_entra", nullptr, Val((double)id)); }
  else if (t == "leave") { int id = (int)o["id"].num(); NETS.peers.erase(id); auto it = NETS.pup.find(id); if (it != NETS.pup.end()) { it->second->dead = true; NETS.pup.erase(it); } broadcast("jugador_sale", nullptr, Val((double)id)); }
  else if (t == "closed") netEnd("El anfitrión cerró la partida");
  else if (t == "p") {
    if (from == NETS.id) return;
    auto it = NETS.pup.find(from);
    if ((int)o["sc"].num() != sceneIdx) { if (it != NETS.pup.end()) { it->second->dead = true; NETS.pup.erase(it); } return; }
    std::string aid = o["a"].str(); Asset *as = findAsset(aid); if (!as) return;
    AP p = it != NETS.pup.end() ? it->second : nullptr;
    if (p && (p->dead || p->assetId != aid || std::find(actors.begin(), actors.end(), p) == actors.end())) { p->dead = true; p = nullptr; }
    if (!p) { p = inst(as, o["x"].num(), o["y"].num(), (int)o["f"].num(1)); p->netId = from; netStrip(*p); p->cameraFollow = false; p->hud = false; p->always = true; p->team = p->tag = "otro_jugador"; actors.push_back(p); NETS.pup[from] = p; }
    netLook(*p, o["x"].num(), o["y"].num(), (int)o["f"].num(1), o["an"].str(), o["at"].num(), o["nf"].truthy(), o["h"].truthy());
    if (o.has("al")) { p->alpha = o["al"].num(1); p->hasAlpha = true; } }
  else if (t == "v") { std::string n = o["n"].str(); if (std::find(netShared.begin(), netShared.end(), n) != netShared.end()) { vars[n] = jv(o["v"]); NETS.last[n] = jsonOut(o["v"]); } }
  else if (t == "vs") { for (auto &kv : o["v"].o) if (std::find(netShared.begin(), netShared.end(), kv.first) != netShared.end()) { vars[kv.first] = jv(kv.second); NETS.last[kv.first] = jsonOut(kv.second); } }
  else if (t == "m") broadcast(o["m"].str(), nullptr, jv(o["v"]));
  else if ((t == "h" || t == "k") && NETS.host && (int)o["sc"].num() == sceneIdx) { std::string k = o["k"].str(); for (auto &a : actors) if (a->oid == k && !a->dead) { if (t == "h") hurt(a, o["d"].num(), nullptr); else killObj(a, nullptr); break; } }
  else if (t == "o" && !NETS.host && (int)o["sc"].num() == sceneIdx) {
    std::set<std::string> seen;
    for (auto &r : o["l"].a) { std::string k = r.at(0).str(); seen.insert(k); for (auto &a : actors) if (a->oid == k && !a->dead) { netSlave(*a); netLook(*a, r.at(1).num(), r.at(2).num(), (int)r.at(3).num(1), r.at(4).str(), r.at(5).num(), r.at(6).truthy(), r.at(7).truthy()); break; } }
    for (auto &a : actors) if (a->netSync && !a->oid.empty() && !a->dead && !seen.count(a->oid)) a->dead = true;
  }
}
static double r1(double v) { return std::round(v * 10) / 10; }
static void netTick(double dt) {
  { std::vector<std::string> ev; plat::netPoll(ev); for (auto &l : ev) { Json o = parseJson(l.data(), l.size()); netHandle(o); } }
  if (!NETS.on) return;
  for (auto &a : actors) if ((a->netId != -999 || a->netSlave) && !a->dead) {
    double k = std::min(1.0, dt * 14), dx = a->tx - a->x, dy = a->ty - a->y;
    if (fabs(dx) + fabs(dy) > 160) { a->x = a->tx; a->y = a->ty; } else { a->x += dx * k; a->y += dy * k; }
    a->vx = dx * 14; a->vy = dy * 14; a->animT += dt; }
  NETS.sendT -= dt; NETS.objT -= dt; NETS.varT -= dt;
  if (NETS.sendT <= 0) { NETS.sendT = 1.0 / 20; AP me = netMe();
    if (me) { Json o; o.set("t") = Json(std::string("p")); o.set("sc") = Json((double)sceneIdx); o.set("a") = Json(me->assetId); o.set("x") = Json(r1(me->x)); o.set("y") = Json(r1(me->y)); o.set("f") = Json((double)me->face);
      o.set("nf") = Json(me->noFlip ? 1.0 : 0.0); o.set("an") = Json(animNameOf(*me)); o.set("at") = Json(std::round(me->animT * 100) / 100); o.set("h") = Json(me->hidden ? 1.0 : 0.0); o.set("al") = Json(me->hasAlpha ? me->alpha : 1.0);
      std::string key = std::to_string(sceneIdx) + me->assetId + jsNum(r1(me->x)) + "," + jsNum(r1(me->y)) + "," + std::to_string(me->face) + animNameOf(*me) + (me->hidden ? "h" : "");
      if (key != NETS.lastP || ++NETS.idle > 20) { NETS.lastP = key; NETS.idle = 0; netSendJ(o); } } }
  if (NETS.varT <= 0 && !netShared.empty()) { NETS.varT = 1.0 / 15;
    for (auto &n : netShared) { Json v = vj(vars[n]); std::string sv = jsonOut(v); if (sv != NETS.last[n]) { NETS.last[n] = sv; Json o; o.set("t") = Json(std::string("v")); o.set("n") = Json(n); o.set("v") = v; netSendJ(o); } } }
  if (NETS.host && NETS.objT <= 0) { NETS.objT = 1.0 / 15; Json l; l.t = Json::ARR;
    for (auto &a : actors) if (a->netSync && !a->oid.empty() && !a->dead) { Json r; r.t = Json::ARR; r.a = { Json(a->oid), Json(r1(a->x)), Json(r1(a->y)), Json((double)a->face), Json(animNameOf(*a)), Json(std::round(a->animT * 100) / 100), Json(a->noFlip ? 1.0 : 0.0), Json(a->hidden ? 1.0 : 0.0) }; l.a.push_back(r); }
    if (!l.a.empty() || NETS.hadObj) { Json o; o.set("t") = Json(std::string("o")); o.set("sc") = Json((double)sceneIdx); o.set("l") = l; netSendJ(o); } NETS.hadObj = !l.a.empty(); }
}
// ---------- sala (crear / unirse), dibujada encima del juego ----------
static void netLobbyOpen() { if (NETS.ui) return; NETS.wasPaused = g_paused; g_paused = true; NETS.ui = 1; NETS.msg.clear(); }
static void netLobbyClose() { NETS.ui = 0; g_paused = NETS.wasPaused; keys.clear(); pressed.clear(); }
static void netDoHost() {
  const Json &N = (*PJ)["project"]["net"]; std::string r = plat::netHost((int)N["port"].num(0), (*PJ)["project"]["name"].str(), (int)N["max"].num(8));
  Json j = parseJson(r.data(), r.size()); if (j.has("error")) { NETS.msg = j["error"].str(); return; }
  netBegin(j, true); NETS.ui = 2; }
static void netDoJoin() { if (NETS.joining) return; NETS.joining = true; NETS.msg = "Buscando la partida…"; NETS.lastAddr = NETS.input; plat::netJoin(NETS.input); }
static void netBtn(int k) {
  if (k == 1) netDoHost(); else if (k == 2) { NETS.ui = 3; NETS.input = NETS.lastAddr; NETS.msg.clear(); } else if (k == 3) netLobbyClose();
  else if (k == 4) netLobbyClose(); else if (k == 5) { netEnd(""); NETS.ui = 1; } else if (k == 6) netDoJoin(); else if (k == 7) { NETS.ui = 1; NETS.msg.clear(); NETS.joining = false; } }
static bool netUIClick(float sx, float sy) { if (!NETS.ui) return false; for (auto &b : NETS.btns) if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) { netBtn(b.k); break; } return true; }
static bool netUIKey(const std::string &code) {
  if (!NETS.ui) return false;
  if (NETS.ui == 3) { if (code == "Enter" || code == "NumpadEnter") netDoJoin(); else if (code == "Backspace" && !NETS.input.empty()) NETS.input.pop_back(); else if (code == "Escape") netBtn(7); }
  else if (NETS.ui == 2 && (code == "Enter" || code == "Space")) netLobbyClose();
  return true; }
static bool netUIChar(unsigned c) { if (NETS.ui != 3) return NETS.ui != 0; if (((c >= '0' && c <= '9') || c == '.' || c == ':' || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '-') && NETS.input.size() < 60) NETS.input += (char)c; return true; }
static void netUIDraw(float vw, float vh) {
  if (NETS.on && !NETS.ui) { int n = (int)NETS.peers.size() + 1; std::string t = std::string(NETS.host ? "Anfitrión · puerto " + std::to_string(NETS.port) : "Conectado") + " · " + std::to_string(n) + (n == 1 ? " jugador" : " jugadores");
    float tw = plat::textWidth(t, 12, true); setRGBA(0, 0, 0, 0.55f); plat::fillRoundRect(6, 6, tw + 16, 20, 7); plat::text(t, 14, 9, 12, true, 0xffffffff, 0, 0); }
  if (!NETS.ui) return;
  NETS.btns.clear();
  setRGBA(0.04f, 0.05f, 0.08f, 0.72f); plat::fillRect(0, 0, vw, vh);
  float bw = std::min(340.f, vw - 40), x = (vw - bw) / 2; std::vector<std::pair<std::string, std::pair<int, uint32_t>>> bs; std::vector<std::pair<std::string, std::pair<float, uint32_t>>> lines;
  if (NETS.ui == 1) { lines = { { "Multijugador", { 20.f, 0xffffffff } } }; bs = { { "Crear partida", { 1, 0x22c55eff } }, { "Unirse a una partida", { 2, 0x3b82f6ff } }, { "Jugar solo", { 3, 0x64748bff } } }; }
  else if (NETS.ui == 2) { lines = { { "¡Partida creada!", { 20.f, 0xffffffff } }, { "Los demás tocan \"Unirse\" y escriben este puerto:", { 12.f, 0xcbd5e1ff } }, { std::to_string(NETS.port), { 40.f, 0xfde047ff } },
      { NETS.ips.empty() ? std::string() : "Tu IP: " + NETS.ips, { 11.f, 0x94a3b8ff } }, { "Misma Wi-Fi: basta el puerto. Otra red: IP pública:puerto (abre el puerto en el router).", { 11.f, 0x94a3b8ff } } };
    bs = { { "Empezar a jugar", { 4, 0x22c55eff } }, { "Cancelar", { 5, 0x64748bff } } }; }
  else { lines = { { "Unirse", { 20.f, 0xffffffff } }, { "Escribe el puerto (o IP:puerto) y Enter:", { 12.f, 0xcbd5e1ff } } }; bs = { { NETS.joining ? "Buscando…" : "Conectar", { 6, 0x3b82f6ff } }, { "Atrás", { 7, 0x64748bff } } }; }
  float h = 30; for (auto &l : lines) h += l.second.first + 12; if (NETS.ui == 3) h += 50; h += bs.size() * 46 + 30;
  float y = std::max(10.f, (vh - h) / 2);
  setRGBA(0.11f, 0.125f, 0.19f, 1); plat::fillRoundRect(x - 20, y, bw + 40, h, 16); setRGBA(0.23f, 0.25f, 0.38f, 1); plat::strokeRect(x - 20, y, bw + 40, h, 2);
  y += 18;
  for (auto &l : lines) { if (!l.first.empty()) { setRGBA(1, 1, 1, 1); plat::text(l.first, vw / 2, y, l.second.first, true, l.second.second, 1, 0, 0, 0, bw + 30); } y += l.second.first + 12; }
  if (NETS.ui == 3) { setRGBA(0.06f, 0.07f, 0.13f, 1); plat::fillRoundRect(x, y, bw, 40, 10); std::string s = NETS.input + (fmod(plat::now(), 1.0) < 0.5 ? "|" : " ");
    plat::text(s, vw / 2, y + 20, 20, true, 0xffffffff, 1, 1); y += 50; }
  for (auto &b : bs) { uint32_t c = b.second.second; setRGBA(((c >> 24) & 255) / 255.f, ((c >> 16) & 255) / 255.f, ((c >> 8) & 255) / 255.f, 1); plat::fillRoundRect(x, y, bw, 38, 10);
    plat::text(b.first, vw / 2, y + 19, 15, true, 0xffffffff, 1, 1); NETS.btns.push_back({ x, y, bw, 38, b.second.first }); y += 46; }
  if (!NETS.msg.empty()) plat::text(NETS.msg, vw / 2, y, 12, false, 0xffb4b4ff, 1, 0, 0, 0, bw + 30);
}
static void loadScene(int i) {
  sceneIdx = std::max(0, std::min((int)scenes.size() - 1, i)); if (scenes[sceneIdx].kind == "ui") sceneIdx = firstMap();
  while (!uiLayers.empty()) closeUI(uiLayers.back().idx); uiPtrOn = false; for (auto &k : uiKeys) keys.erase(k); uiKeys.clear();
  camZoom = S().camZoom ? S().camZoom : 1; camZT = false; camTarget = nullptr; camFixed = false; contacts.clear(); pairMap.clear(); spawnQ.clear(); hasOverlay = false; gtime = 0;
  coroutines.clear(); tweens.clear(); toasts.clear(); fxs.clear(); corpses.clear(); parts.clear(); vfx.clear(); hasShake = false; logLines.clear();
  actors.clear(); g_viewW = S().viewW; g_viewH = S().viewH;
  for (auto &o : (*S().j)["objects"].a) { Asset *as = findAsset(o["asset"].str()); if (!as || T(*as->j, "template")) continue; { AP na = inst(as, o["x"].num(0), o["y"].num(0), (int)o["face"].num(1)); na->lid = o["lid"].str(); na->oid = o["id"].str(); na->netSync = na->has("RedSync"); actors.push_back(na); } }
  { std::vector<AP> l = actors; for (auto &a : l) fire(a, "inicio"); for (auto &a : l) startObj(a); }
  netSlaves();
  { const Json &uis = (*S().j)["uis"]; for (size_t k = 0; k < scenes.size(); k++) if (scenes[k].kind == "ui") { bool on = T(*scenes[k].j, "showOnStart"); for (auto &u : uis.a) if (u.str() == scenes[k].id) on = true; if (on) openUI((int)k); } }
  updateCamera(true); camPOk = false;
}
static void updateCamera(bool snap) {
  if (camZT) { czT += 1.0 / 60; double k = std::min(1.0, czT / czDur); camZoom = czFrom + (czTo - czFrom) * czEase(k); if (k >= 1) camZT = false; }
  Scene &s = S(); double vw = s.viewW / camZoom, vh = s.viewH / camZoom;
  if (camTarget && camTarget->dead) camTarget = nullptr;
  AP f = camTarget; if (!f) for (auto &a : actors) if (a->cameraFollow && !a->dead) { f = a; break; }
  double tx = camX, ty = camY;
  if (camFixed) { tx = camFX - vw / 2; ty = camFY - vh / 2; } else if (f) { tx = f->x + f->w / 2 - vw / 2; ty = f->y + f->h / 2 - vh / 2; } else if (snap) { tx = 0; ty = std::max(0.0, H() - vh); }
  tx = std::max(0.0, std::min(std::max(0.0, W() - vw), tx)); ty = std::max(0.0, std::min(std::max(0.0, H() - vh), ty));
  if (snap) { camX = tx; camY = ty; } else { camX += (tx - camX) * camSmooth; camY += (ty - camY) * camSmooth; }
}
void game_step(double dt) {
  tickAudio();
  netTick(dt);
  if (!simUp.empty()) { for (auto &k : simUp) { if (keys.count(k)) released.insert(k); keys.erase(k); } simUp.clear(); }
  if (!simQ.empty()) { auto q = simQ; simQ.clear(); for (auto &e : q) { if (e.first == "up") { if (keys.count(e.second)) released.insert(e.second); keys.erase(e.second); } else { if (!keys.count(e.second)) pressed.insert(e.second); keys.insert(e.second); if (e.first == "tap") simUp.push_back(e.second); } } }
  if (hasOverlay) { if (pressed.count("KeyR") || pressed.count("Space") || pressed.count("Enter")) { resetVars(); loadScene(0); } pressed.clear(); clicks.clear(); return; }
  if (g_paused) { tickScripts(dt); tickUI(dt); pressed.clear(); released.clear(); clicks.clear(); return; }
  gtime += dt;
  for (auto &a : actors) { a->px = a->x; a->py = a->y; a->hasPrev = true; } camPX = camX; camPY = camY; camPOk = true;
  Scene &s0 = S(); double vw0 = s0.viewW / camZoom, vh0 = s0.viewH / camZoom, M = std::max(vw0, vh0) * s0.activeMargin;
  AP fol; for (auto &a : actors) if (a->cameraFollow && !a->dead) { fol = a; break; }
  double fx = camX, fy = camY; if (fol) { fx = fol->x + fol->w / 2 - vw0 / 2; fy = fol->y + fol->h / 2 - vh0 / 2; }
  double ax0 = std::min(camX, fx) - M, ay0 = std::min(camY, fy) - M, ax1 = std::max(camX, fx) + vw0 + M, ay1 = std::max(camY, fy) + vh0 + M;
  for (auto &a : actors) { a->mx = a->my = 0; a->act = s0.updateAll || a->hud || a->cameraFollow || a->always || a->spawned || (a->x + a->w > ax0 && a->x < ax1 && a->y + a->h > ay0 && a->y < ay1); }
  buildSolidGrid();
  frameLadders.clear(); frameConveyors.clear(); framePlayer = nullptr;
  for (auto &a : actors) { if (a->dead) continue; if (a->has("Ladder")) frameLadders.push_back(a); if (a->has("ConveyorPlatform")) frameConveyors.push_back(a); if (!framePlayer && a->cameraFollow) framePlayer = a; }
  { std::vector<AP> l = actors; for (auto &a : l) { if (a->dead || !a->act) continue; if (a->has("Mover") && !frameLadders.empty()) a->ladder = ladderAt(*a); updateComps(a, dt); } }
  tickScripts(dt); tickUI(dt);
  { std::vector<AP> l = actors; for (auto &a : l) {
    if (a->dead || !a->act) continue;
    fire(a, "cada_frame"); fire(a, "tecla_mantener", [](const Json &p, int) { return keys.count(p.at(0).str()) > 0; }); fire(a, "tecla_pulsar", [](const Json &p, int) { return pressed.count(p.at(0).str()) > 0; });
    if (a->logics && a->logics->t == Json::ARR) for (auto &lg : a->logics->a) { std::string tr = lg["trig"].str(), k = lg["key"].str(); if (k.empty() || (tr != "keydown" && tr != "keyhold" && tr != "keyup" && tr != "keynothold") || a->lgOff.count(lg["id"].str())) continue;
      if (tr == "keydown" && keyHit(pressed, k)) runScript(&lg["body"], a); else if (tr == "keyup" && keyHit(released, k)) runScript(&lg["body"], a);
      else if ((tr == "keyhold" && keyHit(keys, k)) || (tr == "keynothold" && !keyHit(keys, k))) { std::string id = lg["id"].str(); auto c = a->holdCo[id].lock(); if (!c || c->done) a->holdCo[id] = runScript(&lg["body"], a); } }
    for (size_t i = 0; i < a->keyL.size(); i++) { KeyL &l2 = a->keyL[i]; std::string k = SO(*l2.s, "key", "KeyX"), m = SO(*l2.s, "mode", "press"); const Json *body = &(*l2.s)["body"]; auto params = l2.params;
      if (m == "press" && keyHit(pressed, k)) runScript(body, a, params); else if (m == "release" && keyHit(released, k)) runScript(body, a, params);
      else if ((m == "hold" && keyHit(keys, k)) || (m == "nothold" && !keyHit(keys, k))) { auto c = a->keyL[i].co.lock(); if (!c || c->done) { CoP n = runScript(body, a, params); if (i < a->keyL.size()) a->keyL[i].co = n; } } }
    fire(a, "cada_seg", [&](const Json &p, int i) { double &t = a->timers[i]; t += dt; double lim = p.at(0).num(0); if (t >= (lim ? lim : 1)) { t = 0; return true; } return false; });
    if (a->hasSay) { a->sayT -= dt; if (a->sayT <= 0) a->hasSay = false; }
  } }
  pressed.clear(); released.clear();
  for (auto &c : clicks) { std::vector<AP> list; for (auto &a : actors) if (!a->dead && !a->hidden && a->ev.count("clic")) list.push_back(a);
    for (int i = (int)list.size() - 1; i >= 0; i--) { Actor &a = *list[i]; double px = a.hud ? c.sx : c.wx, py = a.hud ? c.sy : c.wy; if (px >= a.x && px <= a.x + a.w && py >= a.y && py <= a.y + a.h) { fire(list[i], "clic"); break; } } }
  clicks.clear();
  double g = S().gravity;
  { std::vector<AP> l = actors; for (auto &ap : l) { Actor &a = *ap; if (a.dead || !a.act) continue;
    if (a.physics == "dinamico") {
      if (!a.ladder || !a.has("Mover")) a.vy += g * a.gravityScale * dt; if (a.vy > 2400) a.vy = 2400;
      double vxBefore = a.vx; a.ivx = a.vx; a.ivy = a.vy; a.wall = false; bool wasGround = a.grounded;
      moveResolve(a, a.vx * dt + a.mx, a.vy * dt + a.my);
      if (a.ceil_) { a.ceil_ = false; if (const Json *e = EV(a, "Body", "knockCeilEvents")) runScript(e, ap); }
      if (a.grounded && !wasGround) if (const Json *e = EV(a, "Body", "landFloorEvents")) runScript(e, ap);
      if (a.grounded && !frameConveyors.empty()) for (auto &cv : frameConveyors) if (!cv->dead && !cv->convOff && a.x + a.w > cv->x && a.x < cv->x + cv->w && fabs(a.y + a.h - cv->y) < 2) { a.x += cellSpeed(N(*cv->c("ConveyorPlatform"), "speed", 2)) * dt; break; }
      if (a.wall && vxBefore && a.team == "enemigo") { a.vx = -vxBefore; a.face = a.vx < 0 ? -1 : 1; }
    } else { a.x += a.vx * dt + a.mx; a.y += a.vy * dt + a.my; bulletVsTiles(ap); }
    if (!a.hud && (a.y > H() + 200 || a.y < -1500 || a.x < -1500 || a.x > W() + 1500)) { if (!a.out) { a.out = true; if (a.ev.count("salir_mundo")) fire(ap, "salir_mundo"); else if (a.cameraFollow) killObj(ap, nullptr); else a.dead = true; } }
    else a.out = false; } }
  for (auto &ap : actors) { Actor &a = *ap; if (a.dead || !a.act) continue; animUpdate(a, dt);
    if (Json *p = a.c("ParticleEffect")) { bool on = (*p)["playType"].str() != "comando" ? a.emit != 2 : a.emit == 1; if (on) { a.emAcc += N(*p, "launchNumPerSec", 30) * dt; int k = (int)floor(a.emAcc); if (k > 0) { a.emAcc -= k; emitParts(a, k); } } }
    if (Json *ms = a.c("MotionStreak")) { a.trail.push_back({ a.x + a.w / 2, a.y + a.h / 2, gtime }); double ft = N(*ms, "fadeTime", 0.3); while (!a.trail.empty() && gtime - a.trail[0][2] > ft) a.trail.erase(a.trail.begin()); } }
  for (auto &ap : actors) { AP pr = ap->parent.lock(); if (!pr) continue; if (pr->dead) { ap->parent.reset(); continue; } ap->x = pr->x + pr->w / 2 + ap->ofsX * (pr->face ? pr->face : 1) - ap->w / 2; ap->y = pr->y + pr->h / 2 + ap->ofsY - ap->h / 2; ap->face = pr->face; ap->vx = ap->vy = 0; }
  { size_t jj = 0; for (auto &q : parts) { q.t += dt; if (q.t >= q.life) continue; const Json &p = *q.p;
      q.vy += cellSpeed(N(p, "gravityDir", 0)) * dt; q.vx += cellSpeed(N(p, "windX", 0)) * dt; double dr = N(p, "drag", 0); if (dr > 0) { double f = std::max(0.0, 1 - dr * dt); q.vx *= f; q.vy *= f; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (&parts[jj] != &q) parts[jj] = q; jj++; }
    parts.resize(jj); }
  parts.erase(std::remove_if(parts.begin(), parts.end(), [](const Part &q) { return q.t >= q.life; }), parts.end());
  for (auto &c : corpses) c.t += dt; corpses.erase(std::remove_if(corpses.begin(), corpses.end(), [](const Corpse &c) { return c.t >= c.dur; }), corpses.end());
  // choques
  std::set<long long> now; std::unordered_map<long long, std::vector<AP>> grid; std::vector<AP> live;
  for (auto &a : actors) { if (a->dead || a->hud || a->hidden || !a->act) continue; live.push_back(a);
    for (int gx = (int)floor((a->x - 1) / GS); gx <= (int)floor((a->x + a->w + 1) / GS); gx++) for (int gy = (int)floor((a->y - 1) / GS); gy <= (int)floor((a->y + a->h + 1) / GS); gy++) grid[gk(gx, gy)].push_back(a); }
  for (auto &a : live) { if (a->dead || a->noTouch || !a->ev.count("choque")) continue; if (touchingTile(*a, a->physics == "dinamico" ? 0.5 : 0)) { long long k = (long long)a->uid * 4194304; now.insert(k); if (!contacts.count(k)) fire(a, "choque", [](const Json &p, int) { return matches(p.at(0).str(), nullptr, true); }, nullptr, true); } }
  std::set<long long> seen;
  for (auto &bk : grid) { auto &b = bk.second; if (b.size() < 2) continue;
    for (size_t i = 0; i < b.size(); i++) for (size_t j = i + 1; j < b.size(); j++) { AP a = b[i], c = b[j]; if (a->dead || c->dead || a->noTouch || c->noTouch) continue; if (!a->touchy && !c->touchy) continue; if (a->uid > c->uid) std::swap(a, c);
      long long k = (long long)a->uid * 4194304 + c->uid; if (seen.count(k)) continue; seen.insert(k);
      if (!overlapA(*a, *c, 1) || !bodiesTouch(*a, *c)) continue; now.insert(k); pairMap[k] = { a, c };
      if (!contacts.count(k)) {
        fire(a, "choque", [&](const Json &p, int) { return matches(p.at(0).str(), c.get(), false); }, c); fire(c, "choque", [&](const Json &p, int) { return matches(p.at(0).str(), a.get(), false); }, a);
        contactEffects(a, c, true);
        fireLogic(a, "touch", { { "Colisionador", Val(c) } }, [&](const Json &lg) { std::string f = lg["filter"].str(); return f.empty() || f == "*" || c->team == f || c->name == f; });
        fireLogic(c, "touch", { { "Colisionador", Val(a) } }, [&](const Json &lg) { std::string f = lg["filter"].str(); return f.empty() || f == "*" || a->team == f || a->name == f; });
      } else contactEffects(a, c, false); } }
  for (auto k : contacts) if (!now.count(k) && pairMap.count(k)) { auto pr = pairMap[k]; pairMap.erase(k); AP a = pr.first, b = pr.second;
    if (!a->dead && !b->dead) { fireLogic(a, "untouch", { { "Colisionador", Val(b) } }); fireLogic(b, "untouch", { { "Colisionador", Val(a) } });
      AP xy[2][2] = { { a, b }, { b, a } }; for (auto &p : xy) { Json *C = p[0]->c("Collider"); if (C && !(*C)["shape"].has("type")) { std::string ct = SO(*C, "checkTeam", "*"); if (ct == "*" || p[1]->team == ct) if (const Json *l = EV(*p[0], "Collider", "exitEvents")) runScript(l, p[0], { { "Colisionador", Val(p[1]) } }); } } } }
  contacts = now;
  for (auto &xp : live) { Json *C = xp->c("Collider"); if (!C || xp->dead) continue; if (xp->noTouch) { xp->sens.clear(); continue; } WS S0; if (!sensorWS(*xp, S0)) continue; std::string ct = SO(*C, "checkTeam", "*"); std::map<int, Actor *> cur; std::map<int, AP> curP;
    for (auto &y : live) { if (y == xp || y->dead || y->noTouch) continue; if (shapesHit(S0, bodyWS(*y))) { cur[y->uid] = y.get(); curP[y->uid] = y; } }
    for (auto &kv : curP) if (!xp->sens.count(kv.first) && (ct == "*" || kv.second->team == ct)) if (const Json *l = EV(*xp, "Collider", "enterEvents")) runScript(l, xp, { { "Colisionador", Val(kv.second) } });
    for (auto &kv : xp->sens) if (!cur.count(kv.first)) { AP y; for (auto &q : actors) if (q.get() == kv.second) y = q; if (y && !y->dead && (ct == "*" || y->team == ct)) if (const Json *l = EV(*xp, "Collider", "exitEvents")) runScript(l, xp, { { "Colisionador", Val(y) } }); }
    xp->sens = cur; }
  if (!spawnQ.empty()) { std::vector<AP> q = spawnQ; spawnQ.clear(); for (auto &n : q) { n->spawned = true; actors.push_back(n); } for (auto &n : q) fire(n, "inicio"); }
  actors.erase(std::remove_if(actors.begin(), actors.end(), [](const AP &a) { return a->dead; }), actors.end());
  if (pendingScene >= 0) { int s = pendingScene; pendingScene = -1; loadScene(s); }
  updateCamera(false);
}

// =====================================================================
//  dibujo
// =====================================================================
static void col(const std::string &c, float a = 1) { uint32_t v = parseColor(c, a); plat::setColor((v >> 24 & 255) / 255.f, (v >> 16 & 255) / 255.f, (v >> 8 & 255) / 255.f, (v & 255) / 255.f); }
static float gAlpha = 1;
static void setCol(const std::string &c, float a = 1) { col(c, a * gAlpha); }
static void setRGBA(float r, float g, float b, float a) { plat::setColor(r, g, b, a * gAlpha); }
static const Frm *frameFor(const Actor &a, double gt) {
  if (!a.as || a.plain) return nullptr; const Vis &v = a.as->vis;
  if (a.anim >= 0 && a.anim < (int)v.anims.size()) { const Anim &an = v.anims[a.anim]; if (an.f.empty()) return nullptr; size_t n = an.f.size(); double fps = an.fps > 0 ? an.fps : 6; long raw = (long)floor(a.animT * fps); bool loop = a.loopOv >= 0 ? a.loopOv == 1 : an.loop;
    size_t idx = !loop ? (size_t)std::min<long>((long)n - 1, std::max(0L, raw)) : (size_t)(((raw % (long)n) + n) % n); return &an.f[idx]; }
  const Anim &m = v.main; if (m.f.empty()) return nullptr; size_t n = m.f.size(); double tt = (v.mainImages && a.anim == -1) ? a.animT : gt;
  size_t idx = n > 1 && m.fps > 0 ? (size_t)((long)floor(tt * m.fps) % (long)n) : 0; return &m.f[idx];
}
static uint32_t rgbaU(const std::string &c, float a = 1) { return parseColor(c, a); }
static void drawWidget(Actor &a) {
  double w = a.w, h = a.h, x = -w / 2, y = -h / 2;
  auto txt = [&](const std::string &t, const std::string &c, double size) { plat::text(interp(t), 0, 0, (float)size, true, rgbaU(c), 1, 1, 0, 0, (float)(w - 8)); };
  auto rr = [&](double X, double Y, double W2, double H2, double r, const std::string &c, float al = 1) { setCol(c, al); plat::fillRoundRect((float)X, (float)Y, (float)W2, (float)H2, (float)r); };
  auto border = [&](double X, double Y, double W2, double H2, double r, float lw) { setCol("#000000"); float R = (float)r; plat::fillRoundRect((float)X - lw / 2, (float)Y - lw / 2, (float)W2 + lw, (float)H2 + lw, R + lw / 2); };
  if (Json *b = a.c("GameButton")) { double pr = a.pressedUI ? 3 : 0, r = std::min(h / 2, N(*b, "radius", 14)); const Frm *f = frameFor(a, gtime);
    if (f) { setRGBA(1, 1, 1, 1); plat::drawTex(f->tex, (float)x, (float)(y + pr), (float)(x + w), (float)(y + pr + h)); }
    else { rr(x, y + 4, w, h, r, "#000000", 0.35f); border(x, y + pr, w, h - 1, r, 3); rr(x, y + pr, w, h - 1, r, SO(*b, "color", "#1aa7ff")); }
    plat::push(); plat::translate(0, (float)pr); txt((*b)["text"].isNull() ? "" : (*b)["text"].str(), SO(*b, "textColor", "#000000"), N(*b, "size", 20)); plat::pop(); return; }
  if (Json *p = a.c("GameProgress")) { double k = std::max(0.0, std::min(1.0, N(*p, "value", 0) / std::max(0.0001, N(*p, "max", 100)))), r = std::min(h / 2, 10.0);
    border(x, y, w, h, r, 3); rr(x, y, w, h, r, SO(*p, "bg", "#333333")); if (k > 0) rr(x, y, std::max(r * 2 * k, w * k), h, r, SO(*p, "color", "#5ccf4a"));
    if (T(*p, "showText")) txt(jsNum(std::round(N(*p, "value", 0))) + " / " + jsNum(N(*p, "max", 100)), "#ffffff", std::min(18.0, h - 6)); return; }
  if (Json *s = a.c("GameSlider")) { double mn = N(*s, "min", 0), mx = N(*s, "max", 100), k = std::max(0.0, std::min(1.0, (N(*s, "value", 0) - mn) / std::max(0.0001, mx - mn))), th = std::max(6.0, h * 0.3);
    border(x, -th / 2, w, th, th / 2, 2); rr(x, -th / 2, w, th, th / 2, "#333333"); rr(x, -th / 2, w * k, th, th / 2, SO(*s, "color", "#1aa7ff"));
    setCol("#000000"); plat::fillEllipse((float)(x + w * k), 0, (float)(h * 0.42 + 1.5), (float)(h * 0.42 + 1.5)); setCol("#ffffff"); plat::fillEllipse((float)(x + w * k), 0, (float)(h * 0.42 - 1.5), (float)(h * 0.42 - 1.5)); return; }
  if (Json *t = a.c("GameToggle")) { double r = h / 2; bool on = T(*t, "on"); border(x, y, w, h, r, 3); rr(x, y, w, h, r, on ? SO(*t, "color", "#5ccf4a") : "#555555"); setCol("#ffffff"); plat::fillEllipse((float)(on ? x + w - r : x + r), 0, (float)(r - 4), (float)(r - 4)); return; }
  if (Json *e = a.c("GameEditBox")) { border(x, y, w, h, 10, 3); rr(x, y, w, h, 10, "#ffffff"); bool has = !(*e)["text"].isNull() && (*e)["text"].str() != ""; txt(has ? (*e)["text"].str() : SO(*e, "placeholder", "Escribe aquí…"), has ? "#000000" : "#999999", N(*e, "size", 18)); return; }
  if (a.has("GameTouchPad")) { double r = std::min(w, h) / 2; setRGBA(1, 1, 1, 0.6f); plat::strokeArc(0, 0, (float)r, 0, 6.2832f, 3); setRGBA(1, 1, 1, 0.18f); plat::fillEllipse(0, 0, (float)r, (float)r);
    double kx = a.knob ? a.knobX : 0, ky = a.knob ? a.knobY : 0; setRGBA(1, 1, 1, 0.55f); plat::fillEllipse((float)kx, (float)ky, (float)(r * 0.42), (float)(r * 0.42)); return; }
  if (Json *p = a.c("GamePanel")) { double rad = N(*p, "radius", 18); if (NF(*p, "border")) border(x, y, w, h, rad, 3); rr(x, y, w, h, rad, SO(*p, "color", "#262626")); return; }
}
static bool isWidget(Actor &a) { return a.has("GameButton") || a.has("GameProgress") || a.has("GameSlider") || a.has("GameToggle") || a.has("GameEditBox") || a.has("GameTouchPad") || a.has("GamePanel"); }
static void drawActor(Actor &a, double gt) {
  if (a.hidden) return;
  double x = a.x, y = a.y, w = a.w, h = a.h;
  if (a.hasSpr) { bool fl = a.face == -1 && a.flip && !a.noFlip; x = a.x - (fl ? a.sw - a.sbx - a.w : a.sbx); y = a.y - a.sby; w = a.sw; h = a.sh; }
  float save = gAlpha;
  if (isWidget(a)) { gAlpha *= (float)a.alpha; plat::push(); plat::translate((float)(x + w / 2), (float)(y + h / 2)); if (a.rot) plat::rotate((float)a.rot); Actor tmp = a; tmp.w = w; tmp.h = h; drawWidget(tmp); plat::pop(); gAlpha = save; return; }
  plat::push(); gAlpha *= (float)a.alpha;
  if (a.blend == "aditivo") plat::setBlend(plat::ADD); else if (a.blend == "multiplicar") plat::setBlend(plat::MULTIPLY); else if (a.blend == "pantalla") plat::setBlend(plat::SCREEN);
  double pvx = a.anchorX, pvy = a.anchorY;
  plat::translate((float)(x + w * pvx + a.vox), (float)(y + h * pvy + a.voy)); gAlpha *= (float)std::max(0.0, a.valpha);
  double rot = a.rot + a.vrot; if (rot) plat::rotate((float)rot);
  double vsx = a.vsx * a.scale, vsy = a.vsy * a.scale; if (vsx != 1 || vsy != 1) plat::scale((float)vsx, (float)vsy);
  plat::push();
  if (a.face == -1 && a.flip && !a.noFlip) plat::scale(-1, 1);
  if (a.flipX || a.flipY) plat::scale(a.flipX ? -1.f : 1.f, a.flipY ? -1.f : 1.f);
  if (pvx != 0.5 || pvy != 0.5) plat::translate((float)(w * (0.5 - pvx)), (float)(h * (0.5 - pvy)));
  const Frm *f = frameFor(a, gt);
  auto dr = [&](int tex, double ox, double oy, double X0, double Y0, double W2, double H2) { plat::drawTex(tex, (float)(X0 + f->x0 * W2 + ox), (float)(Y0 + f->y0 * H2 + oy), (float)(X0 + f->x1 * W2 + ox), (float)(Y0 + f->y1 * H2 + oy)); };
  if (f) {
    if (Json *ol = a.c("OutLine")) { int m = plat::texMask(f->tex); double k = std::max(1.0, NO(*ol, "size", 2)); setCol(SO(*ol, "color", "#ffffff")); double off[8][2] = { { -k, 0 }, { k, 0 }, { 0, -k }, { 0, k }, { -k, -k }, { k, k }, { -k, k }, { k, -k } }; for (auto &o : off) dr(m, o[0], o[1], -w / 2, -h / 2, w, h); }
    if (!a.tint.empty() && a.tint != "#ffffff" && a.tint != "#FFFFFF") setCol(a.tint); else setRGBA(1, 1, 1, 1);
    if (Json *tl = a.c("Tiled")) { int cn = std::max(1, (int)std::round(N(*tl, "col", 1))), rn = std::max(1, (int)std::round(N(*tl, "row", 1))); double tw = w / cn, th = h / rn; for (int i = 0; i < cn; i++) for (int j = 0; j < rn; j++) dr(f->tex, 0, 0, -w / 2 + i * tw, -h / 2 + j * th, tw + 0.3, th + 0.3); }
    else dr(f->tex, 0, 0, -w / 2, -h / 2, w, h);
  } else if (a.shape != "ninguna") { setCol(a.color); if (a.shape == "circulo") plat::fillEllipse(0, 0, (float)(w / 2), (float)(h / 2)); else plat::fillRect((float)(-w / 2), (float)(-h / 2), (float)w, (float)h); }
  plat::pop();
  if (!a.text.empty()) { setRGBA(1, 1, 1, 1); plat::text(interp(a.text), 0, 0, (float)a.fontSize, true, rgbaU(a.textColor), 1, 1, 4, 0x0000008c); }
  plat::setBlend(plat::NORMAL); plat::pop(); gAlpha = save;
  if (a.hasSay) { float tw = plat::textWidth(a.sayText, 15, false) + 16; float bx = (float)(a.x + a.w / 2 - tw / 2), by = (float)(a.y - 32);
    setCol("#111111"); plat::fillRoundRect(bx - 1, by - 1, tw + 2, 26, 9); setCol("#ffffff"); plat::fillRoundRect(bx, by, tw, 24, 8); setRGBA(1, 1, 1, 1); plat::text(a.sayText, (float)(a.x + a.w / 2), by + 12, 15, false, 0x111111ff, 1, 1); }
}
static double g_tk = 1; // píxeles de pantalla por unidad del mundo (para alinear los tiles)
static std::string hslHex(double h) {   // color vivo al azar (confeti): s = 0.9, l = 0.6
  double s = 0.9, l = 0.6, c = (1 - fabs(2 * l - 1)) * s, hp = fmod(h, 360) / 60, x = c * (1 - fabs(fmod(hp, 2) - 1)), r = 0, g = 0, b = 0;
  if (hp < 1) { r = c; g = x; } else if (hp < 2) { r = x; g = c; } else if (hp < 3) { g = c; b = x; } else if (hp < 4) { g = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
  double m = l - c / 2; char buf[16]; snprintf(buf, sizeof buf, "#%02x%02x%02x", (int)((r + m) * 255), (int)((g + m) * 255), (int)((b + m) * 255)); return buf;
}
static void drawPart(const Part &q) {
  const Json &p = *q.p; double k = q.t / q.life, b0 = N(p, "scaleOnBegin", 6), sz = std::max(0.5, (b0 + (N(p, "scaleOnEnd", 1) - b0) * k) * q.sz);
  double t0 = N(p, "transparentOnBegin", 100), al = std::max(0.0, std::min(1.0, (t0 + (NO(p, "transparentOnEnd", 0) - t0) * k) / 100)); if (al < 0.004) return;
  plat::setBlend(NF(p, "additive") ? plat::ADD : plat::NORMAL);
  std::string col = q.rb ? hslHex(q.hue) : lerpColor(SO(p, "colorFrom", "#ffd43b"), SO(p, "colorTo", "#ff4d6d"), k), mp = p["mapping"].str();
  if (mp == "suave") { for (int i = 0; i < 4; i++) { double f = 1 - i * 0.22; setCol(col, (float)(al * 0.28)); plat::fillEllipse((float)q.x, (float)q.y, (float)(sz * f), (float)(sz * f)); } return; }
  setCol(col, (float)al);
  if (mp == "cuadrado") { float xy[8]; double hx = sz / 2, hy = sz * 0.35, cs = cos(q.rot), sn = sin(q.rot); const double cr[4][2] = { { -hx, -hy }, { hx, -hy }, { hx, hy }, { -hx, hy } };
    for (int i = 0; i < 4; i++) { xy[i * 2] = (float)(q.x + cr[i][0] * cs - cr[i][1] * sn); xy[i * 2 + 1] = (float)(q.y + cr[i][0] * sn + cr[i][1] * cs); } plat::fillPoly(xy, 4); }
  else if (mp == "estrella") { float xy[20]; for (int i = 0; i < 10; i++) { double r = i % 2 ? sz * 0.25 : sz * 0.6, an = q.rot + i * M_PI / 5; xy[i * 2] = (float)(q.x + cos(an) * r); xy[i * 2 + 1] = (float)(q.y + sin(an) * r); } plat::fillPoly(xy, 10); }
  else if (mp == "chispa") { double sp = hypot(q.vx, q.vy); if (sp < 1) sp = 1; double len = std::min(sz * 3 + sp * 0.03, 60.0); plat::line((float)q.x, (float)q.y, (float)(q.x - q.vx / sp * len), (float)(q.y - q.vy / sp * len), (float)std::max(1.0, sz * 0.4)); }
  else if (mp == "anillo") plat::strokeArc((float)q.x, (float)q.y, (float)(sz / 2), 0.0f, 6.2832f, (float)std::max(1.0, sz * 0.12));
  else plat::fillEllipse((float)q.x, (float)q.y, (float)(sz / 2), (float)(sz / 2));
}
static void drawTiles(const std::vector<int> &tiles, double x0, double y0, double x1, double y1, double t) {
  Scene &s = S(); int c0 = std::max(0, (int)floor(x0 / CELL)), c1 = std::min(s.cols - 1, (int)floor(x1 / CELL)), r0 = std::max(0, (int)floor(y0 / CELL)), r1 = std::min(s.rows - 1, (int)floor(y1 / CELL));
  double k = g_tk; auto sn = [k](double v) { return (float)(std::round(v * k) / k); };   // bordes pegados exactamente a un píxel
  for (int r = r0; r <= r1; r++) for (int c = c0; c <= c1; c++) { int id = tiles[r * s.cols + c]; if (!id) continue; Asset &a = assets[id - 1]; const Anim &m = a.vis.main;
    if (!m.f.empty()) { size_t n = m.f.size(); const Frm &f = m.f[n > 1 ? (size_t)((long)floor(t * (m.fps > 0 ? m.fps : 6)) % (long)n) : 0]; setRGBA(1, 1, 1, 1);
      int tw = plat::texW(f.tex), th = plat::texH(f.tex); bool sm = plat::texSmooth(f.tex); float iu = sm ? 0.5f / tw : 0, iv = sm ? 0.5f / th : 0;   // medio texel hacia dentro: nunca toma color de fuera
      plat::drawTex(f.tex, sn(c * CELL + f.x0 * CELL), sn(r * CELL + f.y0 * CELL), sn(c * CELL + f.x1 * CELL), sn(r * CELL + f.y1 * CELL), iu, iv, 1 - iu, 1 - iv); }
    else { setCol(SO(*a.j, "color", "#888888")); plat::fillRect(sn(c * CELL), sn(r * CELL), sn((c + 1) * CELL) - sn(c * CELL), sn((r + 1) * CELL) - sn(r * CELL)); } }
}
static void renderUI() {
  for (auto &l : uiLayers) { double kx, ky; uiScale(l, kx, ky); plat::push(); plat::scale((float)kx, (float)ky);
    if (l.scene->dim) { setRGBA(0, 0, 0, (float)(l.scene->dim / 100)); plat::fillRect(0, 0, (float)l.scene->viewW, (float)l.scene->viewH); }
    std::vector<AP> s = l.actors; std::stable_sort(s.begin(), s.end(), [](const AP &a, const AP &b) { return a->layer < b->layer; }); for (auto &a : s) if (!a->dead) drawActor(*a, gtime); plat::pop(); }
}
void game_render(double al) {
  // posición intermedia entre dos pasos (pantallas de más de 60 Hz)
  struct Sw { Actor *a; double x, y; }; std::vector<Sw> sw; double scx = camX, scy = camY;
  if (al < 0.999) { for (auto &a : actors) { if (!a->hasPrev) continue; double dx = a->x - a->px, dy = a->y - a->py; if ((!dx && !dy) || fabs(dx) > 64 || fabs(dy) > 64) continue; sw.push_back({ a.get(), a->x, a->y }); a->x = a->px + dx * al; a->y = a->py + dy * al; }
    if (camPOk && fabs(camX - camPX) < 64 && fabs(camY - camPY) < 64) { camX = camPX + (camX - camPX) * al; camY = camPY + (camY - camPY) * al; } }
  Scene &s = S(); float vw = (float)s.viewW, vh = (float)s.viewH; gAlpha = 1;
  plat::clearScreen(); plat::clip(0, 0, vw, vh);
  setCol(s.bg.empty() ? "#4fd6f5" : s.bg); plat::fillRect(0, 0, vw, vh);
  if (s.bgTex >= 0) { setRGBA(1, 1, 1, 1); plat::drawTex(s.bgTex, 0, 0, vw, vh); }
  double shx = 0, shy = 0; if (hasShake) { double m = shAmp * (1 - shT / shDur); shx = (rnd() * 2 - 1) * m; shy = (rnd() * 2 - 1) * m; }
  float vs, vox, voy; int cw, ch; plat::getView(vs, vox, voy, cw, ch);
  plat::push(); if (camZoom != 1) plat::scale((float)camZoom, (float)camZoom); double pxs = 1 / std::max(0.01, vs * camZoom); g_tk = vs * camZoom; plat::translate((float)(-std::round(camX / pxs) * pxs + shx), (float)(-std::round(camY / pxs) * pxs + shy));
  double wvw = vw / camZoom, wvh = vh / camZoom, cx0 = camX - 64, cy0 = camY - 64, cx1 = camX + wvw + 64, cy1 = camY + wvh + 64;
  std::vector<Actor *> sorted; for (auto &a : actors) if (!a->hud && !a->hidden && a->x + a->w > cx0 && a->x < cx1 && a->y + a->h > cy0 && a->y < cy1) sorted.push_back(a.get());
  std::stable_sort(sorted.begin(), sorted.end(), [](Actor *a, Actor *b) { return a->layer < b->layer; });
  auto vis = [](Actor *a) { return !(a->lock > 0 && a->has("Hper") && (long)floor(gtime * 14) % 2 == 0); };
  // cada capa dibuja sus tiles, sus objetos y sus partículas; sin capa = capa principal
  std::set<std::string> lids; for (auto &l : s.layers) lids.insert(l.id);
  auto lidOf = [&](const std::string &v) { return !v.empty() && lids.count(v) ? v : std::string("main"); };
  auto drawA = [&](const std::string &id, int mode) { for (Actor *a : sorted) if (lidOf(a->lid) == id && (mode == 0 || (mode == 1) == (a->layer < 0)) && vis(a)) drawActor(*a, gtime); };
  auto drawP = [&](const std::string &id) { for (auto &q : parts) if (lidOf(q.lid) == id) drawPart(q); plat::setBlend(plat::NORMAL); };
  for (auto &l : s.layers) if (l.back) { drawTiles(l.t, camX, camY, camX + wvw, camY + wvh, gtime); drawA(l.id, 0); drawP(l.id); }
  drawA("main", 1);
  drawTiles(s.tiles, camX, camY, camX + wvw, camY + wvh, gtime);
  drawA("main", 2); drawP("main");
  for (auto &l : s.layers) if (!l.back) { drawTiles(l.t, camX, camY, camX + wvw, camY + wvh, gtime); drawA(l.id, 0); drawP(l.id); }
  for (Actor *a : sorted) if (a->trail.size() > 1) if (Json *ms = a->c("MotionStreak")) { double ft = N(*ms, "fadeTime", 0.3); if (!ft) ft = 0.3;
    for (size_t i = 1; i < a->trail.size(); i++) { double k = 1 - (gtime - a->trail[i][2]) / ft; setCol(SO(*ms, "color", "#ffffff"), (float)(std::max(0.0, k) * 0.8)); float lw = (float)std::max(1.0, NO(*ms, "width", 10) * k);
      plat::line((float)a->trail[i - 1][0], (float)a->trail[i - 1][1], (float)a->trail[i][0], (float)a->trail[i][1], lw); plat::fillEllipse((float)a->trail[i][0], (float)a->trail[i][1], lw / 2, lw / 2); } }
  plat::setBlend(plat::NORMAL);
  for (auto &c : corpses) { Actor a = c.a; a.anim = c.an; a.loopOv = 0; a.animT = c.t; drawActor(a, gtime); }
  for (auto &e : fxs) { double k = std::max(0.0, e.t / (e.d ? e.d : 0.8));
    if (e.k == 0) { setRGBA(1, 1, 1, (float)k); double base = e.f > 0 ? 0 : M_PI; plat::strokeArc((float)e.x, (float)e.y, (float)(e.r * (1.1 - k * 0.3)), (float)(base - 1.2), (float)(base + 1.2), 5); }
    else if (e.k == 1) { setCol("#ffb703", (float)k); plat::fillEllipse((float)e.x, (float)e.y, (float)(e.r * (1.2 - k * 0.6)), (float)(e.r * (1.2 - k * 0.6))); setCol("#fb5607", (float)k); double r2 = std::max(0.0, e.r * (0.8 - k * 0.4)); plat::fillEllipse((float)e.x, (float)e.y, (float)r2, (float)r2); }
    else { setRGBA(1, 1, 1, (float)std::min(1.0, e.t * 2)); plat::text(e.text, (float)e.x, (float)e.y - (e.crit ? 16 : 12), e.crit ? 22.f : 16.f, true, e.crit ? 0xffd43bff : 0xff4d6dff, 1, 0, 4, 0x000000ff); } }
  for (Actor *a : sorted) if (a->hint) { float bx = (float)(a->x + a->w / 2), by = (float)(a->y - 14 - sin(gtime * 6) * 3); setRGBA(0, 0, 0, 1); plat::fillEllipse(bx, by, 11, 11); setRGBA(1, 1, 1, 1); plat::fillEllipse(bx, by, 9.5f, 9.5f); plat::text("E", bx, by + 1, 14, true, 0x000000ff, 1, 1); }
  for (Actor *a : sorted) { Json *hp = a->c("Hper"); if (!hp || a->cameraFollow || !NF(*hp, "showBar") || (*hp)["hp"].num(0) >= (*hp)["hpMax"].num(0)) continue;
    double bw = std::max(20.0, a->w), k = std::max(0.0, (*hp)["hp"].num(0) / std::max(1.0, (*hp)["hpMax"].num(0)));
    setRGBA(0, 0, 0, 0.6f); plat::fillRect((float)(a->x + a->w / 2 - bw / 2 - 1), (float)(a->y - 9), (float)(bw + 2), 6); setCol("#ff4d6d"); plat::fillRect((float)(a->x + a->w / 2 - bw / 2), (float)(a->y - 8), (float)(bw * k), 4); }
  plat::pop();
  for (auto &a : actors) if (a->hud) drawActor(*a, gtime);
  renderUI();
  int nShown = 0; for (size_t i = 0; i < projVars.size(); i++) if (varShow[i]) nShown++;
  bool hudText = false; for (auto &a : actors) if (a->hud && !a->text.empty()) hudText = true;
  if (nShown && !hudText) { int i = 0; for (size_t k = 0; k < projVars.size(); k++) if (varShow[k]) { std::string t = projVars[k].first + ": " + (vars.count(projVars[k].first) ? kstr(vars[projVars[k].first]) : "undefined"); setRGBA(1, 1, 1, 1); plat::text(t, 12, (float)(10 + i * 24), 18, true, 0xffffffff, 0, 0, 4, 0x00000099); i++; } }
  AP pl; for (auto &a : actors) if (a->cameraFollow && a->has("Hper") && !a->dead) { pl = a; break; }
  if (pl) { Json &hp = *pl->c("Hper"); int n = std::max(0, (int)ceil(hp["hp"].num(0))), mx = std::max(n, (int)ceil(hp["hpMax"].num(0))); float y0 = (float)(10 + nShown * 24 + 4);
    for (int i = 0; i < std::min(mx, 20); i++) { setRGBA(1, 1, 1, i < n ? 1.f : 0.3f); plat::text("♥", (float)(12 + i * 24), y0, 22, true, 0xff4d6dff, 0, 0, 3, 0x000000ff); } }
  if (g_showFPS) { std::string t = jsNum(std::round(g_measuredFps)) + " FPS"; float tw = plat::textWidth(t, 14, true); setRGBA(0, 0, 0, 0.55f); plat::fillRect(vw - tw - 14, 6, tw + 8, 20); setRGBA(1, 1, 1, 1); plat::text(t, vw - 10, 9, 14, true, 0x7ff7c4ff, 2, 0); }
  if (!logLines.empty()) { for (size_t i = 0; i < logLines.size(); i++) { auto &l = logLines[i]; l.t -= 1.0 / 60; float y = vh - 20 - (float)(logLines.size() - i) * 17; float tw = plat::textWidth(l.text, 13, false); setRGBA(0, 0, 0, 0.6f); plat::fillRect(6, y - 2, tw + 10, 17); setRGBA(1, 1, 1, 1); plat::text(l.text, 11, y, 13, false, 0x7ff7c4ff, 0, 0); }
    logLines.erase(std::remove_if(logLines.begin(), logLines.end(), [](const Toast &t) { return t.t <= 0; }), logLines.end()); }
  for (size_t i = 0; i < toasts.size(); i++) { std::string tx = interp(toasts[i].text); float w = plat::textWidth(tx, 20, true) + 30, al2 = (float)std::min(1.0, toasts[i].t * 3); setRGBA(0, 0, 0, 0.7f * al2); plat::fillRoundRect(vw / 2 - w / 2, 50 + i * 40.f, w, 34, 17); setRGBA(1, 1, 1, al2); plat::text(tx, vw / 2, 67 + i * 40.f, 20, true, 0xffffffff, 1, 1); }
  if (hasOverlay) { setRGBA(0, 0, 0, 0.55f); plat::fillRect(0, 0, vw, vh); setRGBA(1, 1, 1, 1);
    plat::text(interp(ovText), vw / 2, vh / 2 - 16, (float)std::round(vw / 16), true, ovWin ? 0xffe066ff : 0xff6b6bff, 1, 1);
    plat::text("Haz clic o presiona R para jugar otra vez", vw / 2, vh / 2 + vh / 10, (float)std::round(vw / 36), false, 0xffffffff, 1, 1); }
  plat::unclip();
  for (auto &q : sw) { q.a->x = q.x; q.a->y = q.y; } camX = scx; camY = scy;
  // shaders de pantalla
  if (!shaders.empty()) { std::vector<int> ids; std::vector<std::string> names; for (auto &v : projVars) names.push_back(v.first);
    for (auto &s : shaders) { if (!s.built) { s.built = true; std::string err; s.id = plat::shaderBuild(s.code, names, err); if (!s.id) logLines.push_back({ "Shader \"" + s.name + "\": " + err.substr(0, 200), 8.0 }); } if (s.on && s.id) ids.push_back(s.id); }
    if (!ids.empty()) { std::map<std::string, float> vals; for (auto &v : projVars) { auto it = vars.find(v.first); vals[v.first] = it == vars.end() ? 0.f : (float)(it->second.t == Val::BOOL ? it->second.n : it->second.num()); }
      plat::shaderRun(ids, (float)(plat::now() - shaderT0), (float)(mouseSX / std::max(1, S().viewW)), (float)(1 - mouseSY / std::max(1, S().viewH)), vals); } }
  netUIDraw((float)S().viewW, (float)S().viewH);
}

// =====================================================================
//  entrada y arranque
// =====================================================================
void game_char(unsigned c) { netUIChar(c); }
// pruebas automáticas: "host" (devuelve el puerto) o "join:PUERTO"
int game_test_net(const std::string &m) { netLobbyClose(); if (m == "host") { netDoHost(); netLobbyClose(); return NETS.port; } if (m.rfind("join:", 0) == 0) { NETS.input = m.substr(5); NETS.ui = 3; netDoJoin(); } return 0; }
void game_key(const std::string &code, bool down) { if (NETS.ui) { if (down) netUIKey(code); return; } if (down) { if (!keys.count(code)) pressed.insert(code); keys.insert(code); } else { if (keys.count(code)) released.insert(code); keys.erase(code); } }
void game_blur() { keys.clear(); }
void game_mouse(float sx, float sy, bool down) {
  if (NETS.ui) { mouseSX = sx; mouseSY = sy; if (down) netUIClick(sx, sy); return; }
  mouseSX = sx; mouseSY = sy; mouseDown = down; game_key("Mouse0", down);
  if (!down) { releaseUI(); return; }
  if (!hasOverlay && uiPress(sx, sy)) return;
  clicks.push_back({ sx, sy, sx / camZoom + camX, sy / camZoom + camY }); if (hasOverlay) pressed.insert("KeyR");
}
void game_mouse_move(float sx, float sy) { mouseSX = sx; mouseSY = sy; if (!uiPtrOn) return; for (auto &l : uiLayers) if (std::find(l.actors.begin(), l.actors.end(), uiPtr.a) != l.actors.end()) { double kx, ky; uiScale(l, kx, ky); moveUI(sx / kx, sy / ky); } }
static std::string jstr(const std::string &s) { std::string o = "\""; for (char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (c == '\n') o += "\\n"; else o += c; } return o + "\""; }
std::string game_dump() {
  std::string o = "{\"scene\":" + jstr(S().name) + ",\"time\":" + jsNum(r2(gtime)) + ",\"overlay\":" + (hasOverlay ? jstr(ovText) : "null") + ",\"cam\":[" + jsNum(r2(camX)) + "," + jsNum(r2(camY)) + "],\"vars\":{";
  bool first = true; for (auto &v : vars) { if (!first) o += ","; first = false; o += jstr(v.first) + ":" + jsonOut(saveClean(v.second)); }
  o += "},\"actors\":["; first = true;
  for (auto &a : actors) { if (!first) o += ","; first = false; Json *hp = a->c("Hper"); o += "{\"name\":" + jstr(a->name) + ",\"x\":" + jsNum(r2(a->x)) + ",\"y\":" + jsNum(r2(a->y)) + ",\"vx\":" + jsNum(r2(a->vx)) + ",\"vy\":" + jsNum(r2(a->vy)) + ",\"g\":" + (a->grounded ? "true" : "false") + ",\"face\":" + std::to_string(a->face) + ",\"hp\":" + (hp ? jsNum((*hp)["hp"].num(0)) : "null") + ",\"anim\":" + (a->anim == -1 ? std::string("\"main\"") : a->anim >= 0 ? jstr(a->as->vis.anims[a->anim].name) : std::string("null")) + ",\"at\":" + jsNum(r2(a->animT)) + ",\"text\":" + jstr(a->text) + ",\"say\":" + (a->hasSay ? jstr(a->sayText) : "null") + "}"; }
  o += "],\"ui\":" + std::to_string(uiLayers.size()) + ",\"cos\":" + std::to_string(coroutines.size()) + "}"; return o;
}
bool game_init(const Json &pk, const uint8_t *blob, size_t blobLen, int scene) {
  initEase(); synthSounds(); static Json keep; keep = pk; PJ = &keep; const Json &P = *PJ;
  g_fullscreenReq = T(P, "fullscreen");
  std::vector<int> tex;
  for (auto &t : P["textures"].a) { size_t o = (size_t)t["o"].num(0); int w = (int)t["w"].num(1), h = (int)t["h"].num(1); if (o + (size_t)w * h * 4 > blobLen) { tex.push_back(-1); continue; } tex.push_back(plat::texCreate(w, h, blob + o, T(t, "smooth"))); }
  for (auto &kv : P["sounds"].o) { size_t o = (size_t)kv.second["o"].num(0), n = (size_t)kv.second["n"].num(0); if (o + n * 2 > blobLen) continue; std::vector<int16_t> pcm(n); memcpy(pcm.data(), blob + o, n * 2); plat::soundLoad(kv.first, pcm.data(), (int)n); soundKeys.insert(kv.first); }
  const Json &proj = P["project"];
  teamAlias.clear(); for (auto &tj : proj["teams"].a) teamAlias[lc(tj["name"].str())] = tj["id"].str();
  auto anim = [&](const Json &j) { Anim a; a.name = j["name"].str(); a.fps = j["fps"].isNull() ? 6 : j["fps"].num(6); a.loop = NF(j, "loop"); for (auto &f : j["f"].a) { int ti = (int)f.at(0).num(0); a.f.push_back({ ti >= 0 && ti < (int)tex.size() ? tex[ti] : -1, (float)f.at(1).num(0), (float)f.at(2).num(0), (float)f.at(3).num(1), (float)f.at(4).num(1) }); }
    a.f.erase(std::remove_if(a.f.begin(), a.f.end(), [](const Frm &f) { return f.tex < 0; }), a.f.end()); return a; };
  assets.clear(); assets.reserve(proj["assets"].size());
  for (auto &aj : proj["assets"].a) { Asset A; A.j = &aj; A.id = aj["id"].str(); A.name = aj["name"].str(); A.idx = (int)assets.size();
    const Json &v = P["vis"][A.id]; A.vis.main = anim(v["main"]); A.vis.mainImages = T(v["main"], "images"); for (auto &an : v["anims"].a) A.vis.anims.push_back(anim(an));
    for (auto &c : aj["comps"].a) A.comps[c["type"].str()] = &c;
    auto tc = A.comps.find("Tile"); std::string shp;
    if (tc != A.comps.end()) { A.tileSolid = NF(*tc->second, "isBlock"); shp = SO(*tc->second, "tileShape", "completo"); } else { A.tileSolid = T(aj, "solid"); shp = SO(aj, "hitbox", "completo"); }
    if (shp == "plataforma") { A.hbh = 0.3f; A.hbOneWay = true; } else if (shp == "pequeno") { A.hbx = A.hby = 0.15f; A.hbw = A.hbh = 0.7f; }
    assets.push_back(A); }
  for (auto &a : assets) { assetById[a.id] = &a; if (!assetByName.count(a.name)) assetByName[a.name] = &a; }
  for (auto &v : proj["vars"].a) { projVars.push_back({ v["name"].str(), v }); varShow.push_back(NF(v, "show")); }
  shaders.clear(); for (auto &s : proj["shaders"].a) { ShaderFx x; x.name = s["name"].str(); x.code = s["code"].str(); x.on = !(s["on"].t == Json::BOOL && !s["on"].b); shaders.push_back(x); } shaderT0 = plat::now();
  musics.clear(); for (auto &m : proj["musics"].a) { Music x; x.name = m["name"].str(); x.sound = m["sound"].str(); x.loop = !m["loop"].t == Json::BOOL || m["loop"].b; x.vol = m["volume"].isNull() ? 80 : m["volume"].num(80); musics.push_back(x); }
  saveKey = proj["id"].truthy() ? proj["id"].str() : (proj["name"].truthy() ? proj["name"].str() : std::string("juego")); saveLoaded = false;
  auto grid = [&](const Json &tiles, int cols, int rows) { std::vector<int> g((size_t)cols * rows, 0); for (auto &kv : tiles.o) { int c, r; if (sscanf(kv.first.c_str(), "%d,%d", &c, &r) != 2 || c < 0 || r < 0 || c >= cols || r >= rows) continue; auto it = assetById.find(kv.second.str()); if (it != assetById.end()) g[(size_t)r * cols + c] = it->second->idx + 1; } return g; };
  for (auto &sj : proj["scenes"].a) { Scene s; s.j = &sj; s.id = sj["id"].str(); s.name = sj["name"].str(); s.kind = sj["kind"].str(); s.mode = sj["mode"].str(); s.bg = sj["bg"].str();
    s.cols = std::max(1, (int)sj["cols"].num(20)); s.rows = std::max(1, (int)sj["rows"].num(12)); s.gravity = sj["gravity"].num(0); s.viewW = (int)NO(sj, "viewW", 640); s.viewH = (int)NO(sj, "viewH", 360);
    s.camZoom = NO(sj, "camZoom", 1); s.activeMargin = NO(sj, "activeMargin", 1); s.updateAll = sj["updateAll"].t == Json::BOOL && sj["updateAll"].b; s.dim = sj["dim"].num(0);
    const Json &bt = P["bg"][s.id]; if (!bt.isNull()) { int ti = (int)bt.num(-1); s.bgTex = ti >= 0 && ti < (int)tex.size() ? tex[ti] : -1; }
    s.tiles = grid(sj["tiles"], s.cols, s.rows);
    for (auto &l : sj["layers"].a) { Layer L; L.id = l["id"].str(); L.back = l["z"].str() == "back"; L.t = grid(l["tiles"], s.cols, s.rows); s.layers.push_back(L); }
    scenes.push_back(s); }
  if (scenes.empty()) return false;
  netShared.clear(); for (auto &v : proj["vars"].a) if (v["net"].truthy()) netShared.push_back(v["name"].str());
  resetVars(); loadScene(scene);
  if (proj["net"]["on"].truthy()) netLobbyOpen();
  return true;
}
