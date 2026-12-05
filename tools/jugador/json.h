// Forja 2D nativo — JSON mínimo (leer el proyecto exportado). Código propio.
#pragma once
#include <string>
#include <vector>
#include <map>
#include <memory>
#include <cmath>
#include <cstdlib>
#include <cstring>

struct Json {
  enum T { NUL, BOOL, NUM, STR, ARR, OBJ } t = NUL;
  bool b = false; double n = 0; std::string s;
  std::vector<Json> a; std::map<std::string, Json> o;
  Json() {}
  Json(double v) : t(NUM), n(v) {}
  Json(const std::string &v) : t(STR), s(v) {}
  static Json boolean(bool v) { Json j; j.t = BOOL; j.b = v; return j; }
  bool isNull() const { return t == NUL; }
  bool has(const char *k) const { if (t != OBJ) return false; auto it = o.find(k); return it != o.end() && it->second.t != NUL; }
  const Json &operator[](const char *k) const { static Json nul; if (t != OBJ) return nul; auto it = o.find(k); return it == o.end() ? nul : it->second; }
  const Json &operator[](const std::string &k) const { return (*this)[k.c_str()]; }
  Json &set(const std::string &k) { t = OBJ; return o[k]; }
  const Json &at(size_t i) const { static Json nul; return (t == ARR && i < a.size()) ? a[i] : nul; }
  size_t size() const { return t == ARR ? a.size() : (t == OBJ ? o.size() : 0); }
  // como en JS: verdadero si no es null/false/0/""
  bool truthy() const { switch (t) { case NUL: return false; case BOOL: return b; case NUM: return n != 0 && !std::isnan(n); case STR: return !s.empty(); default: return true; } }
  std::string str(const std::string &def = "") const {
    if (t == STR) return s; if (t == NUM) { char buf[64]; if (n == (long long)n && std::fabs(n) < 1e15) snprintf(buf, sizeof buf, "%lld", (long long)n); else snprintf(buf, sizeof buf, "%.10g", n); return buf; }
    if (t == BOOL) return b ? "true" : "false"; return def; }
  // parseFloat de JS (0 si no es número)
  double num(double def = 0) const {
    if (t == NUM) return n; if (t == BOOL) return def; if (t == STR) { const char *p = s.c_str(); while (*p == ' ' || *p == '\t' || *p == '\n') p++; char *e; double v = strtod(p, &e); return e == p ? def : v; } return def; }
};

struct JsonParser {
  const char *p, *end;
  JsonParser(const char *b, size_t n) : p(b), end(b + n) {}
  void ws() { while (p < end && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++; }
  static void utf8(std::string &o, unsigned c) {
    if (c < 0x80) o += (char)c; else if (c < 0x800) { o += (char)(0xC0 | (c >> 6)); o += (char)(0x80 | (c & 63)); }
    else if (c < 0x10000) { o += (char)(0xE0 | (c >> 12)); o += (char)(0x80 | ((c >> 6) & 63)); o += (char)(0x80 | (c & 63)); }
    else { o += (char)(0xF0 | (c >> 18)); o += (char)(0x80 | ((c >> 12) & 63)); o += (char)(0x80 | ((c >> 6) & 63)); o += (char)(0x80 | (c & 63)); } }
  unsigned hex4() { unsigned v = 0; for (int i = 0; i < 4 && p < end; i++, p++) { char c = *p; v <<= 4; if (c >= '0' && c <= '9') v |= c - '0'; else if (c >= 'a' && c <= 'f') v |= c - 'a' + 10; else if (c >= 'A' && c <= 'F') v |= c - 'A' + 10; } return v; }
  std::string str() {
    std::string o; p++;
    while (p < end && *p != '"') {
      if (*p == '\\') { p++; char c = *p++;
        switch (c) { case 'n': o += '\n'; break; case 't': o += '\t'; break; case 'r': o += '\r'; break; case 'b': o += '\b'; break; case 'f': o += '\f'; break;
          case 'u': { unsigned u = hex4(); if (u >= 0xD800 && u < 0xDC00 && p + 1 < end && p[0] == '\\' && p[1] == 'u') { p += 2; unsigned lo = hex4(); u = 0x10000 + ((u - 0xD800) << 10) + (lo - 0xDC00); } utf8(o, u); break; }
          default: o += c; } }
      else o += *p++;
    }
    p++; return o;
  }
  Json val() {
    ws(); Json j; if (p >= end) return j;
    char c = *p;
    if (c == '{') { p++; j.t = Json::OBJ; ws(); if (*p == '}') { p++; return j; }
      for (;;) { ws(); std::string k = str(); ws(); p++; j.o[k] = val(); ws(); if (*p == ',') { p++; continue; } if (*p == '}') { p++; break; } break; } return j; }
    if (c == '[') { p++; j.t = Json::ARR; ws(); if (*p == ']') { p++; return j; }
      for (;;) { j.a.push_back(val()); ws(); if (*p == ',') { p++; continue; } if (*p == ']') { p++; break; } break; } return j; }
    if (c == '"') { j.t = Json::STR; j.s = str(); return j; }
    if (c == 't') { p += 4; return Json::boolean(true); }
    if (c == 'f') { p += 5; return Json::boolean(false); }
    if (c == 'n') { p += 4; return j; }
    char *e; j.t = Json::NUM; j.n = strtod(p, &e); p = e; return j;
  }
};
inline Json parseJson(const char *b, size_t n) { JsonParser P(b, n); return P.val(); }
