// Forja 2D nativo — Windows: ventana, OpenGL, teclado, sonido (waveOut) y texto (GDI).
// Un solo proceso: el juego va dentro del mismo .exe (al final del archivo).
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <GL/gl.h>
#include <mmsystem.h>
#include <cstdio>
#include <cmath>
#include <map>
#include <list>
#include <mutex>
#include <thread>
#include <atomic>
#include <unordered_map>
#include <algorithm>
#include <shellapi.h>
#include "plat.h"
#include "json.h"

#ifndef GL_CLAMP_TO_EDGE
#define GL_CLAMP_TO_EDGE 0x812F
#endif

// ---- lo que pone el juego (runtime.cpp) ----
bool game_init(const Json &project, const uint8_t *blob, size_t blobLen, int scene);
void game_step(double dt);
void game_render(double alpha);
void game_key(const std::string &code, bool down);
void game_mouse(float sx, float sy, bool down);
void game_char(unsigned c);
int game_test_net(const std::string &m);
std::string game_dump();
void game_blur();
void game_mouse_move(float sx, float sy);
extern int g_viewW, g_viewH;
extern bool g_fullscreenReq;
extern double g_fpsCap, g_timeScale, g_measuredFps;

static HWND hwnd; static HDC hdc; static HGLRC hrc;
static int cw = 1280, ch = 720; static bool running = true, fullscreen = false, cursorOn = true; static WINDOWPLACEMENT prevPlace = { sizeof(prevPlace) };
static float vScale = 1, vOx = 0, vOy = 0; static int vW = 640, vH = 360;
static LARGE_INTEGER qpf;

double plat::now() { LARGE_INTEGER c; QueryPerformanceCounter(&c); return (double)c.QuadPart / (double)qpf.QuadPart; }
void plat::quit() { running = false; }
void plat::setTitle(const std::string &t) { int n = MultiByteToWideChar(CP_UTF8, 0, t.c_str(), -1, nullptr, 0); std::wstring w(n, 0); MultiByteToWideChar(CP_UTF8, 0, t.c_str(), -1, &w[0], n); SetWindowTextW(hwnd, w.c_str()); }

// ================= texturas =================
struct Tex { GLuint id = 0; int w = 0, h = 0; int mask = -1; std::vector<uint8_t> rgba; bool smooth = false; };
static std::vector<Tex> texs;
int plat::texCreate(int w, int h, const uint8_t *rgba, bool smooth) {
  Tex t; t.w = w; t.h = h; t.smooth = smooth; glGenTextures(1, &t.id); glBindTexture(GL_TEXTURE_2D, t.id);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, smooth ? GL_LINEAR : GL_NEAREST); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, smooth ? GL_LINEAR : GL_NEAREST);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
  glPixelStorei(GL_UNPACK_ALIGNMENT, 1); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, w, h, 0, GL_RGBA, GL_UNSIGNED_BYTE, rgba);
  t.rgba.assign(rgba, rgba + (size_t)w * h * 4);   // se guarda para poder hacer la silueta
  texs.push_back(std::move(t)); return (int)texs.size() - 1;
}
int plat::texW(int t) { return t >= 0 && t < (int)texs.size() ? texs[t].w : 1; }
bool plat::texSmooth(int t) { return t >= 0 && t < (int)texs.size() && texs[t].smooth; }
int plat::texH(int t) { return t >= 0 && t < (int)texs.size() ? texs[t].h : 1; }
int plat::texMask(int t) {
  if (t < 0 || t >= (int)texs.size()) return -1; if (texs[t].mask >= 0) return texs[t].mask;
  std::vector<uint8_t> m = texs[t].rgba; for (size_t i = 0; i < m.size(); i += 4) { m[i] = m[i + 1] = m[i + 2] = 255; }
  int k = texCreate(texs[t].w, texs[t].h, m.data(), texs[t].smooth); texs[t].mask = k; return k;
}
// ================= dibujo =================
static float cr = 1, cg = 1, cb = 1, ca = 1;
void plat::setColor(float r, float g, float b, float a) { cr = r; cg = g; cb = b; ca = a; glColor4f(r, g, b, a); }
void plat::setBlend(Blend b) {
  switch (b) { case ADD: glBlendFunc(GL_SRC_ALPHA, GL_ONE); break; case MULTIPLY: glBlendFunc(GL_DST_COLOR, GL_ONE_MINUS_SRC_ALPHA); break; case SCREEN: glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_COLOR); break; default: glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA); }
}
void plat::push() { glPushMatrix(); } void plat::pop() { glPopMatrix(); }
void plat::translate(float x, float y) { glTranslatef(x, y, 0); } void plat::rotate(float d) { glRotatef(d, 0, 0, 1); } void plat::scale(float x, float y) { glScalef(x, y, 1); }
void plat::drawTex(int t, float x0, float y0, float x1, float y1, float u0, float v0, float u1, float v1) {
  if (t < 0 || t >= (int)texs.size()) return; glEnable(GL_TEXTURE_2D); glBindTexture(GL_TEXTURE_2D, texs[t].id);
  glBegin(GL_QUADS); glTexCoord2f(u0, v0); glVertex2f(x0, y0); glTexCoord2f(u1, v0); glVertex2f(x1, y0); glTexCoord2f(u1, v1); glVertex2f(x1, y1); glTexCoord2f(u0, v1); glVertex2f(x0, y1); glEnd();
  glDisable(GL_TEXTURE_2D);
}
void plat::fillRect(float x, float y, float w, float h) { glBegin(GL_QUADS); glVertex2f(x, y); glVertex2f(x + w, y); glVertex2f(x + w, y + h); glVertex2f(x, y + h); glEnd(); }
void plat::strokeRect(float x, float y, float w, float h, float lw) { fillRect(x - lw / 2, y - lw / 2, w + lw, lw); fillRect(x - lw / 2, y + h - lw / 2, w + lw, lw); fillRect(x - lw / 2, y, lw, h); fillRect(x + w - lw / 2, y, lw, h); }
void plat::fillEllipse(float cx, float cy, float rx, float ry) { const int N = 40; glBegin(GL_TRIANGLE_FAN); glVertex2f(cx, cy); for (int i = 0; i <= N; i++) { float a = i * 6.2831853f / N; glVertex2f(cx + cosf(a) * rx, cy + sinf(a) * ry); } glEnd(); }
void plat::line(float x0, float y0, float x1, float y1, float lw) { float dx = x1 - x0, dy = y1 - y0, l = sqrtf(dx * dx + dy * dy); if (l < 1e-4f) return; float nx = -dy / l * lw / 2, ny = dx / l * lw / 2;
  glBegin(GL_QUADS); glVertex2f(x0 + nx, y0 + ny); glVertex2f(x1 + nx, y1 + ny); glVertex2f(x1 - nx, y1 - ny); glVertex2f(x0 - nx, y0 - ny); glEnd(); }
void plat::strokeArc(float cx, float cy, float r, float a0, float a1, float lw) { const int N = 32; glBegin(GL_QUAD_STRIP); for (int i = 0; i <= N; i++) { float a = a0 + (a1 - a0) * i / N; glVertex2f(cx + cosf(a) * (r - lw / 2), cy + sinf(a) * (r - lw / 2)); glVertex2f(cx + cosf(a) * (r + lw / 2), cy + sinf(a) * (r + lw / 2)); } glEnd(); }
void plat::fillRoundRect(float x, float y, float w, float h, float r) {
  r = std::min(r, std::min(w, h) / 2); fillRect(x + r, y, w - 2 * r, h); fillRect(x, y + r, r, h - 2 * r); fillRect(x + w - r, y + r, r, h - 2 * r);
  const float cs[4][2] = { { x + r, y + r }, { x + w - r, y + r }, { x + w - r, y + h - r }, { x + r, y + h - r } };
  for (int k = 0; k < 4; k++) { glBegin(GL_TRIANGLE_FAN); glVertex2f(cs[k][0], cs[k][1]); for (int i = 0; i <= 8; i++) { float a = (k + 2) * 1.5707963f + i * 1.5707963f / 8; glVertex2f(cs[k][0] + cosf(a) * r, cs[k][1] + sinf(a) * r); } glEnd(); }
}
void plat::fillPoly(const float *xy, int n) { glBegin(GL_POLYGON); for (int i = 0; i < n; i++) glVertex2f(xy[i * 2], xy[i * 2 + 1]); glEnd(); }
void plat::clip(float x, float y, float w, float h) { glEnable(GL_SCISSOR_TEST); int X = (int)floorf(vOx + x * vScale), Y = (int)floorf(vOy + y * vScale), W = (int)ceilf(w * vScale), H = (int)ceilf(h * vScale); glScissor(X, ch - (Y + H), W, H); }
void plat::unclip() { glDisable(GL_SCISSOR_TEST); }
void plat::getView(float &s, float &ox, float &oy, int &w, int &h) { s = vScale; ox = vOx; oy = vOy; w = cw; h = ch; }
void plat::viewport(int w, int h) { vW = w; vH = h; }
void plat::clearScreen() {
  glViewport(0, 0, cw, ch); glMatrixMode(GL_PROJECTION); glLoadIdentity(); glOrtho(0, cw, ch, 0, -1, 1); glMatrixMode(GL_MODELVIEW); glLoadIdentity();
  glDisable(GL_SCISSOR_TEST); glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT);
  vScale = std::min((float)cw / vW, (float)ch / vH); vOx = (cw - vW * vScale) / 2; vOy = (ch - vH * vScale) / 2;
  glTranslatef(vOx, vOy, 0); glScalef(vScale, vScale, 1);
  glEnable(GL_BLEND); glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA); glDisable(GL_DEPTH_TEST); glDisable(GL_CULL_FACE);
}

// ================= color =================
uint32_t parseColor(const std::string &c0, float alpha) {
  std::string c = c0; if (!c.empty() && c[0] == '#') c = c.substr(1);
  unsigned r = 136, g = 136, b = 136, a = 255;
  if (c.size() == 3) { r = strtoul(std::string(2, c[0]).c_str(), 0, 16); g = strtoul(std::string(2, c[1]).c_str(), 0, 16); b = strtoul(std::string(2, c[2]).c_str(), 0, 16); }
  else if (c.size() >= 6) { unsigned v = strtoul(c.substr(0, 6).c_str(), 0, 16); r = v >> 16 & 255; g = v >> 8 & 255; b = v & 255; if (c.size() == 8) a = strtoul(c.substr(6, 2).c_str(), 0, 16); }
  else if (c0.rfind("rgba", 0) == 0 || c0.rfind("rgb", 0) == 0) { float v[4] = { 0, 0, 0, 1 }; sscanf(c0.c_str() + c0.find('(') + 1, "%f,%f,%f,%f", &v[0], &v[1], &v[2], &v[3]); r = (unsigned)v[0]; g = (unsigned)v[1]; b = (unsigned)v[2]; a = (unsigned)(v[3] * 255); }
  a = (unsigned)(a * alpha); return r << 24 | g << 16 | b << 8 | a;
}
void colorOf(const std::string &c, float &r, float &g, float &b) { uint32_t v = parseColor(c); r = (v >> 24 & 255) / 255.f; g = (v >> 16 & 255) / 255.f; b = (v >> 8 & 255) / 255.f; }

// ================= texto (GDI → textura) =================
struct TextTex { int tex = -1; int w = 0, h = 0; float lw = 0; std::list<std::string>::iterator lru; };
static std::unordered_map<std::string, TextTex> textCache; static std::list<std::string> textLru;
static HDC textDC = nullptr;
static std::wstring w16(const std::string &s) { int n = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), nullptr, 0); std::wstring w(n, 0); if (n) MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), &w[0], n); return w; }
static HFONT fontFor(int px, bool bold) {
  static std::map<int, HFONT> fonts; int k = px * 2 + (bold ? 1 : 0); auto it = fonts.find(k); if (it != fonts.end()) return it->second;
  HFONT f = CreateFontW(-px, 0, 0, 0, bold ? FW_BOLD : FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_PRECIS, CLIP_DEFAULT_PRECIS, ANTIALIASED_QUALITY, DEFAULT_PITCH, L"Segoe UI");
  fonts[k] = f; return f;
}
static TextTex &textTex(const std::string &s, int px, bool bold) {
  std::string key = std::to_string(px) + (bold ? "b|" : "n|") + s;
  auto it = textCache.find(key);
  if (it != textCache.end()) { textLru.erase(it->second.lru); textLru.push_front(key); it->second.lru = textLru.begin(); return it->second; }
  if (!textDC) textDC = CreateCompatibleDC(nullptr);
  std::wstring w = w16(s); HFONT f = fontFor(px, bold); SelectObject(textDC, f);
  SIZE sz = { 1, px }; if (!w.empty()) GetTextExtentPoint32W(textDC, w.c_str(), (int)w.size(), &sz);
  int W = std::max(1, (int)sz.cx + 4), H = std::max(1, (int)sz.cy + 2);
  BITMAPINFO bi = {}; bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER); bi.bmiHeader.biWidth = W; bi.bmiHeader.biHeight = -H; bi.bmiHeader.biPlanes = 1; bi.bmiHeader.biBitCount = 32;
  void *bits = nullptr; HBITMAP bm = CreateDIBSection(textDC, &bi, DIB_RGB_COLORS, &bits, nullptr, 0); HGDIOBJ old = SelectObject(textDC, bm);
  memset(bits, 0, (size_t)W * H * 4); SetBkMode(textDC, TRANSPARENT); SetTextColor(textDC, RGB(255, 255, 255)); SelectObject(textDC, f);
  TextOutW(textDC, 2, 1, w.c_str(), (int)w.size()); GdiFlush();
  std::vector<uint8_t> rgba((size_t)W * H * 4); const uint8_t *src = (const uint8_t *)bits;
  for (int i = 0; i < W * H; i++) { uint8_t a = std::max(src[i * 4], std::max(src[i * 4 + 1], src[i * 4 + 2])); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 255; rgba[i * 4 + 3] = a; }
  SelectObject(textDC, old); DeleteObject(bm);
  if (textCache.size() > 600) { const std::string &k2 = textLru.back(); auto i2 = textCache.find(k2); if (i2 != textCache.end()) { glDeleteTextures(1, &texs[i2->second.tex].id); texs[i2->second.tex].rgba.clear(); textCache.erase(i2); } textLru.pop_back(); }
  TextTex T; T.tex = plat::texCreate(W, H, rgba.data(), true); texs[T.tex].rgba.clear(); T.w = W; T.h = H; T.lw = (float)sz.cx;
  textLru.push_front(key); T.lru = textLru.begin(); return textCache[key] = T;
}
float plat::textWidth(const std::string &s, float size, bool bold) { int px = std::max(4, (int)lroundf(size * vScale)); TextTex &t = textTex(s, px, bold); return t.lw / vScale; }
void plat::text(const std::string &s, float x, float y, float size, bool bold, uint32_t rgba, int align, int valign, float outline, uint32_t ol, float maxW) {
  if (s.empty()) return; int px = std::max(4, (int)lroundf(size * vScale)); TextTex &t = textTex(s, px, bold);
  float k = 1.f / vScale, w = t.w * k, h = t.h * k; if (maxW > 0 && t.lw * k > maxW) { float q = maxW / (t.lw * k); w *= q; h *= q; }
  float x0 = align == 1 ? x - w / 2 : align == 2 ? x - w : x, y0 = valign == 1 ? y - h / 2 : y;
  float pr = cr, pg = cg, pb = cb, pa = ca;
  if (outline > 0) { glColor4f((ol >> 24 & 255) / 255.f, (ol >> 16 & 255) / 255.f, (ol >> 8 & 255) / 255.f, (ol & 255) / 255.f * pa);
    float o = outline / 2; for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) if (dx || dy) drawTex(t.tex, x0 + dx * o, y0 + dy * o, x0 + w + dx * o, y0 + h + dy * o); }
  glColor4f((rgba >> 24 & 255) / 255.f, (rgba >> 16 & 255) / 255.f, (rgba >> 8 & 255) / 255.f, (rgba & 255) / 255.f * pa);
  drawTex(t.tex, x0, y0, x0 + w, y0 + h); glColor4f(pr, pg, pb, pa);
}

// ================= shaders de pantalla (OpenGL 2) =================
typedef char GLchr;
#define F_FRAG 0x8B30
#define F_VERT 0x8B31
#define F_COMPILE 0x8B81
#define F_LINK 0x8B82
typedef GLuint(APIENTRY *tCreateShader)(GLenum); typedef void(APIENTRY *tShaderSource)(GLuint, GLsizei, const GLchr *const *, const GLint *); typedef void(APIENTRY *tCompileShader)(GLuint);
typedef void(APIENTRY *tGetShaderiv)(GLuint, GLenum, GLint *); typedef void(APIENTRY *tGetInfoLog)(GLuint, GLsizei, GLsizei *, GLchr *); typedef GLuint(APIENTRY *tCreateProgram)();
typedef void(APIENTRY *tAttachShader)(GLuint, GLuint); typedef void(APIENTRY *tLinkProgram)(GLuint); typedef void(APIENTRY *tUseProgram)(GLuint); typedef GLint(APIENTRY *tGetUniformLocation)(GLuint, const GLchr *);
typedef void(APIENTRY *tUniform1f)(GLint, GLfloat); typedef void(APIENTRY *tUniform2f)(GLint, GLfloat, GLfloat); typedef void(APIENTRY *tUniform1i)(GLint, GLint);
static tCreateShader gCreateShader; static tShaderSource gShaderSource; static tCompileShader gCompileShader; static tGetShaderiv gGetShaderiv, gGetProgramiv; static tGetInfoLog gGetShaderInfoLog, gGetProgramInfoLog;
static tCreateProgram gCreateProgram; static tAttachShader gAttachShader; static tLinkProgram gLinkProgram; static tUseProgram gUseProgram; static tGetUniformLocation gGetUniformLocation; static tUniform1f gUniform1f; static tUniform2f gUniform2f; static tUniform1i gUniform1i;
static int shOK = -1;
static bool shLoad() {
  if (shOK >= 0) return shOK == 1;
  auto L = [](const char *n) { return (void *)wglGetProcAddress(n); };
  gCreateShader = (tCreateShader)L("glCreateShader"); gShaderSource = (tShaderSource)L("glShaderSource"); gCompileShader = (tCompileShader)L("glCompileShader"); gGetShaderiv = (tGetShaderiv)L("glGetShaderiv"); gGetProgramiv = (tGetShaderiv)L("glGetProgramiv");
  gGetShaderInfoLog = (tGetInfoLog)L("glGetShaderInfoLog"); gGetProgramInfoLog = (tGetInfoLog)L("glGetProgramInfoLog"); gCreateProgram = (tCreateProgram)L("glCreateProgram"); gAttachShader = (tAttachShader)L("glAttachShader");
  gLinkProgram = (tLinkProgram)L("glLinkProgram"); gUseProgram = (tUseProgram)L("glUseProgram"); gGetUniformLocation = (tGetUniformLocation)L("glGetUniformLocation"); gUniform1f = (tUniform1f)L("glUniform1f"); gUniform2f = (tUniform2f)L("glUniform2f"); gUniform1i = (tUniform1i)L("glUniform1i");
  shOK = (gCreateShader && gShaderSource && gCompileShader && gGetShaderiv && gGetProgramiv && gGetShaderInfoLog && gCreateProgram && gAttachShader && gLinkProgram && gUseProgram && gGetUniformLocation && gUniform1f && gUniform2f && gUniform1i) ? 1 : 0;
  return shOK == 1;
}
struct ShProg { GLuint p; GLint tex, res, t, m; std::vector<std::pair<std::string, GLint>> vars; };
static std::vector<ShProg> shProgs; static GLuint shTex = 0; static int shTW = 0, shTH = 0;
static std::string shSafe(const std::string &n) { std::string o; for (unsigned char c : n) o += (isalnum(c) || c == '_') ? (char)c : '_'; return o; }
int plat::shaderBuild(const std::string &code, const std::vector<std::string> &varNames, std::string &err) {
  if (!shLoad()) { err = "Este equipo no tiene OpenGL 2 (sin shaders)"; return 0; }
  std::string pre = "#version 120\n#define lowp\n#define mediump\n#define highp\nuniform sampler2D _tex;\nuniform vec2 resolucion;\nuniform float tiempo;\nuniform vec2 raton;\nvarying vec2 _uv;\n"
    "vec4 pantalla(vec2 uv) { return texture2D(_tex, clamp(uv, 0.0, 1.0)); }\n";
  for (auto &n : varNames) pre += "uniform float var_" + shSafe(n) + ";\n";
  // "precision mediump float;" de WebGL no existe aquí: se quita
  std::string c = code; size_t q; while ((q = c.find("precision ")) != std::string::npos) { size_t e = c.find(';', q); c.erase(q, e == std::string::npos ? std::string::npos : e - q + 1); }
  std::string fs = pre + c + "\nvoid main() { gl_FragColor = efecto(_uv); }\n", vs = "#version 120\nvarying vec2 _uv;\nvoid main() { _uv = gl_MultiTexCoord0.xy; gl_Position = gl_Vertex; }\n";
  auto comp = [&](GLenum ty, const std::string &src) -> GLuint { GLuint s = gCreateShader(ty); const GLchr *p = src.c_str(); gShaderSource(s, 1, &p, nullptr); gCompileShader(s); GLint ok = 0; gGetShaderiv(s, F_COMPILE, &ok);
    if (!ok) { char log[2048] = {}; gGetShaderInfoLog(s, sizeof log - 1, nullptr, log); err = log; return 0; } return s; };
  GLuint v = comp(F_VERT, vs); if (!v) return 0; GLuint f = comp(F_FRAG, fs); if (!f) return 0;
  GLuint p = gCreateProgram(); gAttachShader(p, v); gAttachShader(p, f); gLinkProgram(p); GLint ok = 0; gGetProgramiv(p, F_LINK, &ok);
  if (!ok) { char log[2048] = {}; gGetProgramInfoLog(p, sizeof log - 1, nullptr, log); err = log; return 0; }
  ShProg sp; sp.p = p; sp.tex = gGetUniformLocation(p, "_tex"); sp.res = gGetUniformLocation(p, "resolucion"); sp.t = gGetUniformLocation(p, "tiempo"); sp.m = gGetUniformLocation(p, "raton");
  for (auto &n : varNames) sp.vars.push_back({ n, gGetUniformLocation(p, ("var_" + shSafe(n)).c_str()) });
  shProgs.push_back(sp); return (int)shProgs.size();
}
void plat::shaderRun(const std::vector<int> &ids, float time, float mx, float my, const std::map<std::string, float> &vals) {
  if (ids.empty() || shOK != 1) return;
  if (!shTex) glGenTextures(1, &shTex);
  glBindTexture(GL_TEXTURE_2D, shTex); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, 0x812F); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, 0x812F);
  if (shTW != cw || shTH != ch) { glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, cw, ch, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr); shTW = cw; shTH = ch; }
  glViewport(0, 0, cw, ch); glDisable(GL_SCISSOR_TEST); glDisable(GL_BLEND); glEnable(GL_TEXTURE_2D); glColor4f(1, 1, 1, 1);
  for (int id : ids) { if (id < 1 || id > (int)shProgs.size()) continue; ShProg &sp = shProgs[id - 1];
    glBindTexture(GL_TEXTURE_2D, shTex); glCopyTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, 0, 0, cw, ch);
    gUseProgram(sp.p); gUniform1i(sp.tex, 0); gUniform2f(sp.res, (float)cw, (float)ch); gUniform1f(sp.t, time); gUniform2f(sp.m, mx, my);
    for (auto &v : sp.vars) if (v.second >= 0) { auto it = vals.find(v.first); gUniform1f(v.second, it == vals.end() ? 0.f : it->second); }
    glBegin(GL_QUADS); glTexCoord2f(0, 0); glVertex2f(-1, -1); glTexCoord2f(1, 0); glVertex2f(1, -1); glTexCoord2f(1, 1); glVertex2f(1, 1); glTexCoord2f(0, 1); glVertex2f(-1, 1); glEnd(); }
  gUseProgram(0); glDisable(GL_TEXTURE_2D); glEnable(GL_BLEND);
}

// ================= sonido (mezclador propio con waveOut) =================
struct Voice { const int16_t *d; int n, pos; float vol; int id; bool loop, paused, stop; };
static std::map<std::string, std::vector<int16_t>> sounds; static std::vector<Voice> voices; static std::mutex amx; static HWAVEOUT wout = nullptr; static int voiceIds = 0;
void plat::soundLoad(const std::string &k, const int16_t *pcm, int n) { sounds[k].assign(pcm, pcm + n); }
void plat::soundPlay(const std::string &k, float vol) { auto it = sounds.find(k); if (it == sounds.end() || it->second.empty()) return; std::lock_guard<std::mutex> l(amx); int same = 0; for (auto &v : voices) if (v.d == it->second.data()) same++; if (same >= 6 || voices.size() > 48) return; voices.push_back({ it->second.data(), (int)it->second.size(), 0, vol, 0, false, false, false }); }
int plat::soundStart(const std::string &k, float vol, bool loop) { auto it = sounds.find(k); if (it == sounds.end() || it->second.empty()) return 0; std::lock_guard<std::mutex> l(amx); if (voices.size() > 64) return 0; int id = ++voiceIds; voices.push_back({ it->second.data(), (int)it->second.size(), 0, vol, id, loop, false, false }); return id; }
void plat::voiceSet(int id, float vol, int paused) { std::lock_guard<std::mutex> l(amx); for (auto &v : voices) if (v.id == id) { v.vol = vol; if (paused >= 0) v.paused = paused != 0; } }
void plat::voiceStop(int id) { std::lock_guard<std::mutex> l(amx); for (auto &v : voices) if (v.id == id) v.stop = true; }
bool plat::voiceAlive(int id) { if (!id) return false; std::lock_guard<std::mutex> l(amx); for (auto &v : voices) if (v.id == id && !v.stop) return true; return false; }
static void audioThread() {
  const int N = 1024, NB = 4; HANDLE ev = CreateEventW(nullptr, FALSE, FALSE, nullptr);
  WAVEFORMATEX wf = {}; wf.wFormatTag = WAVE_FORMAT_PCM; wf.nChannels = 1; wf.nSamplesPerSec = 44100; wf.wBitsPerSample = 16; wf.nBlockAlign = 2; wf.nAvgBytesPerSec = 88200;
  if (waveOutOpen(&wout, WAVE_MAPPER, &wf, (DWORD_PTR)ev, 0, CALLBACK_EVENT) != MMSYSERR_NOERROR) return;
  static int16_t buf[NB][N]; WAVEHDR hd[NB] = {};
  for (int i = 0; i < NB; i++) { memset(buf[i], 0, sizeof buf[i]); hd[i].lpData = (LPSTR)buf[i]; hd[i].dwBufferLength = N * 2; waveOutPrepareHeader(wout, &hd[i], sizeof(WAVEHDR)); waveOutWrite(wout, &hd[i], sizeof(WAVEHDR)); }
  std::vector<float> mix(N);
  while (running) {
    WaitForSingleObject(ev, 50);
    for (int i = 0; i < NB; i++) if (hd[i].dwFlags & WHDR_DONE) {
      std::fill(mix.begin(), mix.end(), 0.f);
      { std::lock_guard<std::mutex> l(amx); for (auto &v : voices) { if (v.paused || v.stop) continue; int j = 0;
          while (j < N) { int k = std::min(N - j, v.n - v.pos); for (int q = 0; q < k; q++) mix[j + q] += v.d[v.pos + q] * v.vol; v.pos += k; j += k; if (v.pos >= v.n) { if (v.loop) v.pos = 0; else break; } } }
        voices.erase(std::remove_if(voices.begin(), voices.end(), [](const Voice &v) { return v.stop || (!v.loop && v.pos >= v.n); }), voices.end()); }
      for (int j = 0; j < N; j++) { float s = mix[j]; if (s > 32767) s = 32767; if (s < -32768) s = -32768; buf[i][j] = (int16_t)s; }
      hd[i].dwFlags &= ~WHDR_DONE; waveOutWrite(wout, &hd[i], sizeof(WAVEHDR));
    }
  }
  waveOutReset(wout); for (int i = 0; i < NB; i++) waveOutUnprepareHeader(wout, &hd[i], sizeof(WAVEHDR)); waveOutClose(wout);
}

// ================= teclado =================
static std::string keyCode(WPARAM vk, LPARAM lp) {
  if (vk >= 'A' && vk <= 'Z') return std::string("Key") + (char)vk;
  if (vk >= '0' && vk <= '9') return std::string("Digit") + (char)vk;
  if (vk >= VK_NUMPAD0 && vk <= VK_NUMPAD9) return "Numpad" + std::to_string(vk - VK_NUMPAD0);
  if (vk >= VK_F1 && vk <= VK_F12) return "F" + std::to_string(vk - VK_F1 + 1);
  bool ext = (lp >> 24) & 1; UINT sc = (lp >> 16) & 0xff;
  switch (vk) {
    case VK_LEFT: return "ArrowLeft"; case VK_RIGHT: return "ArrowRight"; case VK_UP: return "ArrowUp"; case VK_DOWN: return "ArrowDown";
    case VK_SPACE: return "Space"; case VK_RETURN: return ext ? "NumpadEnter" : "Enter"; case VK_ESCAPE: return "Escape"; case VK_TAB: return "Tab"; case VK_BACK: return "Backspace";
    case VK_SHIFT: return MapVirtualKeyW(sc, MAPVK_VSC_TO_VK_EX) == VK_RSHIFT ? "ShiftRight" : "ShiftLeft";
    case VK_CONTROL: return ext ? "ControlRight" : "ControlLeft"; case VK_MENU: return ext ? "AltRight" : "AltLeft";
    case VK_OEM_COMMA: return "Comma"; case VK_OEM_PERIOD: return "Period"; case VK_OEM_MINUS: return "Minus"; case VK_OEM_PLUS: return "Equal";
    case VK_DELETE: return "Delete"; case VK_INSERT: return "Insert"; case VK_HOME: return "Home"; case VK_END: return "End"; case VK_PRIOR: return "PageUp"; case VK_NEXT: return "PageDown";
  }
  return "";
}
static void setFullscreen(bool on) {
  if (on == fullscreen) return; fullscreen = on; DWORD st = GetWindowLong(hwnd, GWL_STYLE);
  if (on) { MONITORINFO mi = { sizeof(mi) }; GetWindowPlacement(hwnd, &prevPlace); GetMonitorInfo(MonitorFromWindow(hwnd, MONITOR_DEFAULTTOPRIMARY), &mi);
    SetWindowLong(hwnd, GWL_STYLE, st & ~WS_OVERLAPPEDWINDOW); SetWindowPos(hwnd, HWND_TOP, mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right - mi.rcMonitor.left, mi.rcMonitor.bottom - mi.rcMonitor.top, SWP_NOOWNERZORDER | SWP_FRAMECHANGED); }
  else { SetWindowLong(hwnd, GWL_STYLE, st | WS_OVERLAPPEDWINDOW); SetWindowPlacement(hwnd, &prevPlace); SetWindowPos(hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_FRAMECHANGED); }
}
void plat::setFullscreen(bool on) { setFullscreen(on ? true : false); }
bool plat::isFullscreen() { return fullscreen; }
void plat::showCursor(bool on) { cursorOn = on; POINT p; GetCursorPos(&p); SetCursorPos(p.x, p.y); }
void plat::openURL(const std::string &u) { int n = MultiByteToWideChar(CP_UTF8, 0, u.c_str(), -1, nullptr, 0); std::wstring w(n, 0); MultiByteToWideChar(CP_UTF8, 0, u.c_str(), -1, &w[0], n); ShellExecuteW(nullptr, L"open", w.c_str(), nullptr, nullptr, SW_SHOWNORMAL); }
void plat::setSmoothing(int mode) { for (auto &t : texs) { bool sm = mode < 0 ? t.smooth : mode > 0; glBindTexture(GL_TEXTURE_2D, t.id); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, sm ? GL_LINEAR : GL_NEAREST); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, sm ? GL_LINEAR : GL_NEAREST); } }
// datos guardados: %APPDATA%\Forja2D\guardados\<juego>.json
static std::wstring savePath(const std::string &key) {
  std::string k; for (unsigned char c : key) k += (isalnum(c) || c == '-' || c == '_') ? (char)c : '_'; if (k.empty()) k = "juego";
  const wchar_t *ad = _wgetenv(L"APPDATA"); std::wstring base = ad ? ad : L"."; base += L"\\Forja2D"; CreateDirectoryW(base.c_str(), nullptr); base += L"\\guardados"; CreateDirectoryW(base.c_str(), nullptr);
  return base + L"\\" + std::wstring(k.begin(), k.end()) + L".json"; }
std::string plat::saveRead(const std::string &key) { std::wstring p = savePath(key); FILE *f = _wfopen(p.c_str(), L"rb"); if (!f) return ""; std::string d; char b[4096]; size_t n; while ((n = fread(b, 1, sizeof b, f)) > 0) d.append(b, n); fclose(f); return d; }
void plat::saveWrite(const std::string &key, const std::string &data) { std::wstring p = savePath(key), tmp = p + L".tmp"; FILE *f = _wfopen(tmp.c_str(), L"wb"); if (!f) return; fwrite(data.data(), 1, data.size(), f); fclose(f); MoveFileExW(tmp.c_str(), p.c_str(), MOVEFILE_REPLACE_EXISTING); }
static LRESULT CALLBACK WndProc(HWND h, UINT m, WPARAM w, LPARAM l) {
  switch (m) {
    case WM_CLOSE: running = false; return 0;
    case WM_SIZE: cw = std::max(1, (int)LOWORD(l)); ch = std::max(1, (int)HIWORD(l)); return 0;
    case WM_KILLFOCUS: game_blur(); return 0;
    case WM_SYSKEYDOWN: if (w == VK_RETURN) { setFullscreen(!fullscreen); return 0; } if (w == VK_F4) { running = false; return 0; } break;
    case WM_KEYDOWN: { if (w == VK_F11) { setFullscreen(!fullscreen); return 0; } if (w == VK_ESCAPE && fullscreen) { setFullscreen(false); return 0; } std::string c = keyCode(w, l); if (!c.empty()) game_key(c, true); return 0; }
    case WM_CHAR: game_char((unsigned)w); return 0;
    case WM_KEYUP: case WM_SYSKEYUP: { std::string c = keyCode(w, l); if (!c.empty()) game_key(c, false); return 0; }
    case WM_MOUSEMOVE: { float x = (float)(short)LOWORD(l), y = (float)(short)HIWORD(l); game_mouse_move((x - vOx) / vScale, (y - vOy) / vScale); return 0; }
    case WM_RBUTTONDOWN: case WM_RBUTTONUP: game_key("Mouse2", m == WM_RBUTTONDOWN); return 0;
    case WM_MBUTTONDOWN: case WM_MBUTTONUP: game_key("Mouse1", m == WM_MBUTTONDOWN); return 0;
    case WM_SETCURSOR: if (!cursorOn && LOWORD(l) == HTCLIENT) { SetCursor(nullptr); return TRUE; } break;
    case WM_LBUTTONDOWN: case WM_LBUTTONUP: { float x = (float)(short)LOWORD(l), y = (float)(short)HIWORD(l); game_mouse((x - vOx) / vScale, (y - vOy) / vScale, m == WM_LBUTTONDOWN); if (m == WM_LBUTTONDOWN) SetCapture(h); else ReleaseCapture(); return 0; }
  }
  return DefWindowProcW(h, m, w, l);
}

// ================= paquete del juego (al final del .exe) =================
static std::vector<uint8_t> readFile(const wchar_t *p) { std::vector<uint8_t> d; FILE *f = _wfopen(p, L"rb"); if (!f) return d; fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET); d.resize(n); if (n > 0) fread(d.data(), 1, n, f); fclose(f); return d; }
static bool unpack(const std::vector<uint8_t> &file, size_t &off, size_t &len) {
  if (file.size() < 16) return false; const uint8_t *e = file.data() + file.size() - 8;
  if (memcmp(e, "FORJPAK1", 8) != 0) return false; uint64_t n; memcpy(&n, e - 8, 8); if (n > file.size() - 16) return false; off = file.size() - 16 - n; len = n; return true;
}
static void saveBMP(const wchar_t *path) {
  std::vector<uint8_t> px((size_t)cw * ch * 4); glReadPixels(0, 0, cw, ch, GL_BGRA_EXT, GL_UNSIGNED_BYTE, px.data());
  FILE *f = _wfopen(path, L"wb"); if (!f) return; BITMAPFILEHEADER fh = {}; BITMAPINFOHEADER ih = {}; ih.biSize = sizeof ih; ih.biWidth = cw; ih.biHeight = ch; ih.biPlanes = 1; ih.biBitCount = 32;
  fh.bfType = 0x4D42; fh.bfOffBits = sizeof fh + sizeof ih; fh.bfSize = fh.bfOffBits + (DWORD)px.size(); fwrite(&fh, sizeof fh, 1, f); fwrite(&ih, sizeof ih, 1, f); fwrite(px.data(), 1, px.size(), f); fclose(f);
}

int WINAPI wWinMain(HINSTANCE hi, HINSTANCE, LPWSTR, int show) {
  QueryPerformanceFrequency(&qpf);
  SetProcessDPIAware(); timeBeginPeriod(1);
  int argc = 0; LPWSTR *argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  // modo de prueba: --pack archivo --frames N --keys "KeyD:10:80,Space:30:32" --shot img.bmp --dump estado.json --size 800x450
  std::wstring packPath, shotPath, dumpPath, keysArg; int testFrames = 0; std::string netArg;
  for (int i = 1; i < argc; i++) { std::wstring a = argv[i]; auto nx = [&]() { return i + 1 < argc ? std::wstring(argv[++i]) : std::wstring(); };
    if (a == L"--net") { std::wstring v = nx(); netArg.assign(v.begin(), v.end()); } else if (a == L"--pack") packPath = nx(); else if (a == L"--frames") testFrames = _wtoi(nx().c_str()); else if (a == L"--shot") shotPath = nx(); else if (a == L"--dump") dumpPath = nx(); else if (a == L"--keys") keysArg = nx();
    else if (a == L"--size") { std::wstring s = nx(); swscanf(s.c_str(), L"%dx%d", &cw, &ch); } }
  wchar_t self[MAX_PATH]; GetModuleFileNameW(nullptr, self, MAX_PATH);
  std::vector<uint8_t> file = readFile(packPath.empty() ? self : packPath.c_str());
  size_t off = 0, len = file.size(); if (packPath.empty() && !unpack(file, off, len)) { MessageBoxW(nullptr, L"Este reproductor no tiene ningún juego dentro.\nExporta tu juego desde Forja 2D.", L"Forja 2D", MB_ICONERROR); return 1; }
  const uint8_t *pk = file.data() + off; uint32_t jl; memcpy(&jl, pk, 4);
  Json project = parseJson((const char *)pk + 4, jl); const uint8_t *blob = pk + 4 + jl; size_t blobLen = len - 4 - jl;

  WNDCLASSW wc = {}; wc.style = CS_OWNDC; wc.lpfnWndProc = WndProc; wc.hInstance = hi; wc.hCursor = LoadCursor(nullptr, IDC_ARROW); wc.hIcon = LoadIconW(hi, MAKEINTRESOURCEW(1)); wc.lpszClassName = L"Forja2DGame"; wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
  RegisterClassW(&wc);
  RECT r = { 0, 0, cw, ch }; AdjustWindowRect(&r, WS_OVERLAPPEDWINDOW, FALSE);
  hwnd = CreateWindowW(L"Forja2DGame", L"Forja 2D", WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, r.right - r.left, r.bottom - r.top, nullptr, nullptr, hi, nullptr);
  hdc = GetDC(hwnd);
  PIXELFORMATDESCRIPTOR pfd = { sizeof(pfd), 1, PFD_DRAW_TO_WINDOW | PFD_SUPPORT_OPENGL | PFD_DOUBLEBUFFER, PFD_TYPE_RGBA, 32 }; pfd.cAlphaBits = 8; pfd.iLayerType = PFD_MAIN_PLANE;
  SetPixelFormat(hdc, ChoosePixelFormat(hdc, &pfd), &pfd); hrc = wglCreateContext(hdc); wglMakeCurrent(hdc, hrc);
  typedef BOOL(WINAPI * SwapFn)(int); SwapFn swap = (SwapFn)wglGetProcAddress("wglSwapIntervalEXT"); if (swap) swap(testFrames ? 0 : 1);
  plat::setTitle(project["name"].str("Juego"));
  std::thread at(audioThread);
  if (!game_init(project, blob, blobLen, 0)) { MessageBoxW(nullptr, L"No se pudo abrir el juego.", L"Forja 2D", MB_ICONERROR); running = false; }
  if (g_fullscreenReq && !testFrames) setFullscreen(true);
  ShowWindow(hwnd, testFrames ? SW_SHOWNOACTIVATE : show); UpdateWindow(hwnd);
  { RECT cr2; GetClientRect(hwnd, &cr2); if (cr2.right > 0) { cw = cr2.right; ch = cr2.bottom; } }
  // teclas simuladas para las pruebas
  struct TK { std::string code; int a, b; }; std::vector<TK> tks;
  if (!keysArg.empty()) { std::string ka(keysArg.begin(), keysArg.end()); size_t p = 0; while (p < ka.size()) { size_t q = ka.find(',', p); if (q == std::string::npos) q = ka.size(); std::string it = ka.substr(p, q - p); char c[32]; int a, b; if (sscanf(it.c_str(), "%31[^:]:%d:%d", c, &a, &b) == 3) tks.push_back({ c, a, b }); p = q + 1; } }
  double last = plat::now(), acc = 0, lastDraw = 0, fpsT = plat::now(); int frame = 0, frames = 0;
  if (!netArg.empty()) { int p = game_test_net(netArg); if (p) { FILE *f = fopen("net_port.txt", "wb"); if (f) { fprintf(f, "%d", p); fclose(f); } } }
  while (running) {
    MSG msg; while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&msg); DispatchMessageW(&msg); }
    if (!running) break;
    if (testFrames) {
      for (auto &k : tks) { if (frame == k.a) game_key(k.code, true); if (frame == k.b) game_key(k.code, false); }
      game_step(1.0 / 60); plat::viewport(g_viewW, g_viewH); game_render(1.0); glFinish(); frame++;
      if (frame >= testFrames) { if (!shotPath.empty()) saveBMP(shotPath.c_str()); if (!dumpPath.empty()) { std::string d = game_dump(); FILE *f = _wfopen(dumpPath.c_str(), L"wb"); if (f) { fwrite(d.data(), 1, d.size(), f); fclose(f); } } running = false; }
      SwapBuffers(hdc); if (!netArg.empty()) Sleep(16); continue;
    }
    double t = plat::now();
    if (g_fpsCap > 0 && t - lastDraw < 1.0 / g_fpsCap - 0.001) { Sleep(1); continue; }   // límite de FPS elegido con un script
    lastDraw = t; frames++; if (t - fpsT >= 0.5) { g_measuredFps = std::round(frames / (t - fpsT)); frames = 0; fpsT = t; }
    acc += std::min(0.1, t - last) * g_timeScale; last = t;
    while (acc >= 1.0 / 60) { game_step(1.0 / 60); acc -= 1.0 / 60; }
    plat::viewport(g_viewW, g_viewH); game_render(std::max(0.0, std::min(1.0, acc * 60)));
    SwapBuffers(hdc);
    if (!swap) Sleep(1);
  }
  running = false; at.join();
  wglMakeCurrent(nullptr, nullptr); wglDeleteContext(hrc); ReleaseDC(hwnd, hdc); DestroyWindow(hwnd); timeEndPeriod(1);
  return 0;
}

// =====================================================================
//  MULTIJUGADOR (mismo protocolo que net_main.js y NetBridge.java):
//  TCP con un JSON por línea; el anfitrión reenvía todo a todos. Descubrimiento: UDP 47777.
// =====================================================================
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
namespace {
  const int DISC = 47777;
  std::mutex nmx; std::vector<std::string> nq;                 // eventos para el juego
  std::atomic<bool> nHost(false); std::atomic<int> nMyId(-1), nPort(0);
  SOCKET nSrv = INVALID_SOCKET, nUdp = INVALID_SOCKET, nConn = INVALID_SOCKET;
  std::mutex cmx; std::map<int, SOCKET> nCli; int nNext = 1, nMax = 8; std::string nGame;
  std::atomic<int> nGen(0);   // cambia en cada close() para que los hilos viejos no emitan
  bool wsaOk = false;
  void wsa() { if (!wsaOk) { WSADATA d; wsaOk = WSAStartup(MAKEWORD(2, 2), &d) == 0; } }
  void emit(const std::string &s) { std::lock_guard<std::mutex> g(nmx); nq.push_back(s); }
  void sendLine(SOCKET s, const std::string &l) { if (s == INVALID_SOCKET) return; std::string o = l + "\n"; size_t k = 0; while (k < o.size()) { int r = send(s, o.data() + k, (int)(o.size() - k), 0); if (r <= 0) return; k += r; } }
  std::mutex smx;
  void sendTo(SOCKET s, const std::string &l) { std::lock_guard<std::mutex> g(smx); sendLine(s, l); }
  void relay(const std::string &l, int except) { std::vector<std::pair<int, SOCKET>> v; { std::lock_guard<std::mutex> g(cmx); for (auto &kv : nCli) v.push_back(kv); } for (auto &kv : v) if (kv.first != except) sendTo(kv.second, l); }
  std::string withFrom(const std::string &l, int id) { size_t p = l.find('{'); if (p == std::string::npos) return l; std::string s = l; s.insert(p + 1, "\"from\":" + std::to_string(id) + (l.find('}', p + 1) == p + 1 ? "" : ",")); return s; }
  // lee líneas de un socket (bloqueante, en su propio hilo)
  bool readLine(SOCKET s, std::string &buf, std::string &line) {
    for (;;) { size_t k = buf.find('\n'); if (k != std::string::npos) { line = buf.substr(0, k); buf.erase(0, k + 1); if (!line.empty() && line.back() == '\r') line.pop_back(); return true; }
      char b[4096]; int r = recv(s, b, sizeof b, 0); if (r <= 0) return false; buf.append(b, r); if (buf.size() > 4000000) buf.clear(); }
  }
  std::vector<std::pair<std::string, std::string>> ifaces() {   // ip, broadcast
    std::vector<std::pair<std::string, std::string>> out; ULONG sz = 0; GetIpAddrTable(nullptr, &sz, FALSE); std::vector<char> b(sz + 16);
    PMIB_IPADDRTABLE t = (PMIB_IPADDRTABLE)b.data();
    if (GetIpAddrTable(t, &sz, FALSE) == NO_ERROR) for (DWORD i = 0; i < t->dwNumEntries; i++) { DWORD a = t->table[i].dwAddr, m = t->table[i].dwMask; if ((a & 0xff) == 127 || a == 0) continue;
      in_addr x; x.s_addr = a; std::string ip = inet_ntoa(x); x.s_addr = (a & m) | ~m; out.push_back({ ip, inet_ntoa(x) }); }
    return out;
  }
  std::string ipsJson() { std::string s = "["; bool f = true; for (auto &p : ifaces()) { if (!f) s += ","; f = false; s += "\"" + p.first + "\""; } return s + "]"; }
  void onClient(SOCKET c, int gen) {
    int id; { std::lock_guard<std::mutex> g(cmx); if ((int)nCli.size() + 1 >= nMax) { sendLine(c, "{\"t\":\"full\"}"); closesocket(c); return; } id = nNext++; }
    BOOL nd = TRUE; setsockopt(c, IPPROTO_TCP, TCP_NODELAY, (const char *)&nd, sizeof nd);
    std::string pl = "[0"; { std::lock_guard<std::mutex> g(cmx); for (auto &kv : nCli) pl += "," + std::to_string(kv.first); nCli[id] = c; } pl += "," + std::to_string(id) + "]";
    sendTo(c, "{\"t\":\"hello\",\"id\":" + std::to_string(id) + ",\"host\":0,\"players\":" + pl + "}");
    std::string j = "{\"t\":\"join\",\"id\":" + std::to_string(id) + "}"; relay(j, id); emit(j);
    std::thread([c, id, gen]() {
      std::string buf, l;
      while (readLine(c, buf, l)) { if (l.empty()) continue; std::string s = withFrom(l, id);
        Json o = parseJson(s.data(), s.size());
        if (o.has("to")) { int to = (int)o["to"].num(); if (to == 0) emit(s); else { SOCKET d = INVALID_SOCKET; { std::lock_guard<std::mutex> g(cmx); auto it = nCli.find(to); if (it != nCli.end()) d = it->second; } sendTo(d, s); } continue; }
        emit(s); relay(s, id); }
      bool was; { std::lock_guard<std::mutex> g(cmx); was = nCli.erase(id) > 0; } closesocket(c);
      if (was && gen == nGen) { std::string lv = "{\"t\":\"leave\",\"id\":" + std::to_string(id) + "}"; relay(lv, -1); emit(lv); }
    }).detach();
  }
  std::string findHost(int p) {
    SOCKET u = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP); if (u == INVALID_SOCKET) return "";
    BOOL bc = TRUE; setsockopt(u, SOL_SOCKET, SO_BROADCAST, (const char *)&bc, sizeof bc); DWORD to = 250; setsockopt(u, SOL_SOCKET, SO_RCVTIMEO, (const char *)&to, sizeof to);
    std::string q = "FORJA?" + std::to_string(p), want = "FORJA!" + std::to_string(p), found;
    std::vector<std::string> dst = { "255.255.255.255", "127.0.0.1" }; for (auto &f : ifaces()) dst.push_back(f.second);
    for (int n = 0; n < 8 && found.empty(); n++) {
      for (auto &d : dst) { sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(DISC); a.sin_addr.s_addr = inet_addr(d.c_str()); sendto(u, q.data(), (int)q.size(), 0, (sockaddr *)&a, sizeof a); }
      char b[300]; sockaddr_in from{}; int fl = sizeof from; int r = recvfrom(u, b, sizeof b - 1, 0, (sockaddr *)&from, &fl);
      if (r > 0) { std::string t(b, r); if (t == want || t.rfind(want + "|", 0) == 0) found = inet_ntoa(from.sin_addr); }
    }
    closesocket(u); return found;
  }
  SOCKET connectTo(const std::string &ip, int p) {
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP); if (s == INVALID_SOCKET) return s;
    u_long nb = 1; ioctlsocket(s, FIONBIO, &nb);
    sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons((u_short)p); a.sin_addr.s_addr = inet_addr(ip.c_str());
    connect(s, (sockaddr *)&a, sizeof a);
    fd_set w, e; FD_ZERO(&w); FD_ZERO(&e); FD_SET(s, &w); FD_SET(s, &e); timeval tv{ 3, 0 };
    if (select(0, nullptr, &w, &e, &tv) <= 0 || FD_ISSET(s, &e)) { closesocket(s); return INVALID_SOCKET; }
    nb = 0; ioctlsocket(s, FIONBIO, &nb); BOOL nd = TRUE; setsockopt(s, IPPROTO_TCP, TCP_NODELAY, (const char *)&nd, sizeof nd); return s;
  }
  std::string jq(const std::string &s) { std::string o = "\""; for (char c : s) { if (c == '"' || c == '\\') o += '\\'; o += c; } return o + "\""; }
}
namespace plat {
  void netClose() {
    nGen++;
    if (nSrv != INVALID_SOCKET) closesocket(nSrv); if (nUdp != INVALID_SOCKET) closesocket(nUdp); if (nConn != INVALID_SOCKET) closesocket(nConn);
    nSrv = nUdp = nConn = INVALID_SOCKET;
    { std::lock_guard<std::mutex> g(cmx); for (auto &kv : nCli) closesocket(kv.second); nCli.clear(); }
    nHost = false; nMyId = -1; nPort = 0;
  }
  std::string netHost(int want, const std::string &game, int max) {
    wsa(); netClose(); nGame = game; nMax = std::max(2, std::min(16, max > 0 ? max : 8)); nNext = 1;
    srand((unsigned)GetTickCount());
    for (int i = 0; i < 12 && nSrv == INVALID_SOCKET; i++) {
      int p = (want > 0 && i == 0) ? want : 20000 + (rand() * 32768 + rand()) % 40000;
      SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP); sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons((u_short)p); a.sin_addr.s_addr = INADDR_ANY;
      if (bind(s, (sockaddr *)&a, sizeof a) == 0 && listen(s, 16) == 0) { nSrv = s; nPort = p; } else closesocket(s);
    }
    if (nSrv == INVALID_SOCKET) return "{\"error\":\"No se pudo abrir ningún puerto\"}";
    nHost = true; nMyId = 0; int gen = nGen; SOCKET srv = nSrv;
    std::thread([srv, gen]() { for (;;) { SOCKET c = accept(srv, nullptr, nullptr); if (c == INVALID_SOCKET) break; if (gen != nGen) { closesocket(c); break; } onClient(c, gen); } }).detach();
    SOCKET u = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    if (u != INVALID_SOCKET) { BOOL r = TRUE; setsockopt(u, SOL_SOCKET, SO_REUSEADDR, (const char *)&r, sizeof r); setsockopt(u, SOL_SOCKET, SO_BROADCAST, (const char *)&r, sizeof r);
      sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(DISC); a.sin_addr.s_addr = INADDR_ANY;
      if (bind(u, (sockaddr *)&a, sizeof a) == 0) { nUdp = u; int port = nPort; std::string gm = nGame;
        std::thread([u, port, gm]() { char b[300]; for (;;) { sockaddr_in f{}; int fl = sizeof f; int n = recvfrom(u, b, sizeof b - 1, 0, (sockaddr *)&f, &fl); if (n == SOCKET_ERROR) { if (WSAGetLastError() == WSAEMSGSIZE) continue; break; }
          std::string t(b, n); if (t == "FORJA?" + std::to_string(port) || t == "FORJA?*") { std::string o = "FORJA!" + std::to_string(port) + "|" + gm; sendto(u, o.data(), (int)o.size(), 0, (sockaddr *)&f, fl); } } }).detach(); }
      else closesocket(u); }
    return "{\"ok\":true,\"port\":" + std::to_string((int)nPort) + ",\"id\":0,\"ips\":" + ipsJson() + "}";
  }
  void netJoin(const std::string &addr0) {
    wsa(); netClose(); int gen = nGen;
    std::thread([addr0, gen]() {
      auto res = [&](const std::string &r) { if (gen == nGen) emit("{\"t\":\"_res\",\"r\":" + r + "}"); };
      std::string addr = addr0, ip; int p = 0;
      while (!addr.empty() && addr.back() == ' ') addr.pop_back(); while (!addr.empty() && addr[0] == ' ') addr.erase(0, 1);
      size_t k = addr.rfind(':'); if (k != std::string::npos) { ip = addr.substr(0, k); p = atoi(addr.c_str() + k + 1); } else { std::string d; for (char c : addr) if (c >= '0' && c <= '9') d += c; p = atoi(d.c_str()); }
      if (p <= 0 || p > 65535) { res("{\"error\":\"Escribe el puerto (o IP:puerto)\"}"); return; }
      if (ip.empty()) ip = findHost(p); if (ip.empty()) ip = "127.0.0.1";
      SOCKET c = connectTo(ip, p);
      if (c == INVALID_SOCKET) { res("{\"error\":" + jq("No se encontró ninguna partida con el puerto " + std::to_string(p) + ". Si está en otra red, escribe IP:puerto.") + "}"); return; }
      DWORD to = 4000; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, (const char *)&to, sizeof to);
      std::string buf, l; if (!readLine(c, buf, l)) { closesocket(c); res("{\"error\":\"El anfitrión no respondió\"}"); return; }
      to = 0; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, (const char *)&to, sizeof to);
      Json h = parseJson(l.data(), l.size());
      if (h["t"].str() == "full") { closesocket(c); res("{\"error\":\"La partida está llena\"}"); return; }
      if (gen != nGen) { closesocket(c); return; }
      nConn = c; nMyId = (int)h["id"].num(); nPort = p;
      std::string pl = "[]"; { size_t a = l.find("\"players\":"); if (a != std::string::npos) { size_t b = l.find(']', a); if (b != std::string::npos) pl = l.substr(a + 10, b - a - 9); } }
      res("{\"ok\":true,\"id\":" + std::to_string((int)nMyId) + ",\"ip\":" + jq(ip) + ",\"port\":" + std::to_string(p) + ",\"players\":" + pl + "}");
      while (readLine(c, buf, l)) if (!l.empty()) emit(l);
      if (gen == nGen && nConn == c) { nConn = INVALID_SOCKET; emit("{\"t\":\"closed\"}"); }
    }).detach();
  }
  void netSend(const std::string &line) {
    if (nHost) { std::string s = withFrom(line, 0); Json o = parseJson(s.data(), s.size());
      if (o.has("to")) { SOCKET d = INVALID_SOCKET; { std::lock_guard<std::mutex> g(cmx); auto it = nCli.find((int)o["to"].num()); if (it != nCli.end()) d = it->second; } sendTo(d, s); }
      else relay(s, -1); }
    else if (nConn != INVALID_SOCKET) sendTo(nConn, line);
  }
  void netPoll(std::vector<std::string> &out) { std::lock_guard<std::mutex> g(nmx); out.swap(nq); nq.clear(); }
}
