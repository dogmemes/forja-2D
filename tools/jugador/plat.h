// Forja 2D nativo — capa de plataforma (ventana, OpenGL, sonido, texto, teclado)
#pragma once
#include <string>
#include <vector>
#include <set>
#include <cstdint>

namespace plat {
  // ---- texturas y dibujo (OpenGL 1.1, coordenadas en píxeles del juego) ----
  int texCreate(int w, int h, const uint8_t *rgba, bool smooth);
  int texMask(int tex);                 // silueta blanca de una textura (para contornos)
  int texW(int t); int texH(int t);
  void setColor(float r, float g, float b, float a);
  enum Blend { NORMAL, ADD, MULTIPLY, SCREEN };
  void setBlend(Blend b);
  void push(); void pop();
  void translate(float x, float y); void rotate(float deg); void scale(float x, float y);
  bool texSmooth(int tex);
  void drawTex(int tex, float x0, float y0, float x1, float y1, float u0 = 0, float v0 = 0, float u1 = 1, float v1 = 1);
  void fillRect(float x, float y, float w, float h);
  void strokeRect(float x, float y, float w, float h, float lw);
  void fillEllipse(float cx, float cy, float rx, float ry);
  void strokeArc(float cx, float cy, float r, float a0, float a1, float lw);
  void fillRoundRect(float x, float y, float w, float h, float r);
  void line(float x0, float y0, float x1, float y1, float lw);
  void fillPoly(const float *xy, int n);
  void clip(float x, float y, float w, float h);   // en coordenadas del juego (vista)
  void unclip();
  // texto (UTF-8). align: 0 izquierda, 1 centro, 2 derecha. valign: 0 arriba, 1 medio
  float textWidth(const std::string &s, float size, bool bold);
  void text(const std::string &s, float x, float y, float size, bool bold, uint32_t rgba, int align, int valign, float outline = 0, uint32_t outlineRgba = 0x000000ff, float maxW = 0);
  // ---- sonido ----
  void soundLoad(const std::string &key, const int16_t *pcm, int n);   // mono 44100 Hz
  void soundPlay(const std::string &key, float vol = 0.8f);
  // voces que se pueden controlar (músicas, sonidos con distancia): devuelve un número (0 = no se pudo)
  int soundStart(const std::string &key, float vol, bool loop);
  void voiceSet(int id, float vol, int paused);   // paused: -1 no cambia, 0 sigue, 1 pausa
  void voiceStop(int id);
  bool voiceAlive(int id);
  // shaders de pantalla (GLSL): devuelve un número (0 = error, y err dice por qué)
  int shaderBuild(const std::string &code, const std::vector<std::string> &varNames, std::string &err);
  void shaderRun(const std::vector<int> &ids, float time, float mx, float my, const std::map<std::string, float> &vals);
  // ---- ventana ----
  void viewport(int vw, int vh);      // tamaño lógico del juego (se ajusta con bandas negras)
  void clearScreen();
  void getView(float &scale, float &ox, float &oy, int &cw, int &ch);
  void setTitle(const std::string &t);
  void quit();
  double now();
  // ---- técnico (bloques del apartado "Técnico") ----
  void setFullscreen(bool on); bool isFullscreen();
  void showCursor(bool on);
  void openURL(const std::string &url);
  void setSmoothing(int mode);         // -1 como venga cada imagen, 0 nítido, 1 suavizado
  // datos guardados del juego (un archivo por juego)
  std::string saveRead(const std::string &key);
  void saveWrite(const std::string &key, const std::string &data);
  // multijugador (TCP + descubrimiento UDP, mismo protocolo que la app)
  std::string netHost(int port, const std::string &game, int maxPlayers);   // JSON {ok,port,ips} o {error}
  void netJoin(const std::string &addr);   // asíncrono: llega un evento {"t":"_res","r":{...}}
  void netSend(const std::string &jsonLine);
  void netClose();
  void netPoll(std::vector<std::string> &events);
}
uint32_t parseColor(const std::string &c, float alpha = 1.f);
void colorOf(const std::string &c, float &r, float &g, float &b);
