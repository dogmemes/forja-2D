// Forja 2D nativo — estructuras del motor (port del runtime.js)
#pragma once
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include <memory>
#include <map>
#include <unordered_map>
#include <set>
#include <functional>
#include <array>
#include <cmath>
#include <algorithm>
#include "json.h"
#include "plat.h"

static const double CELL = 32;
struct Actor; typedef std::shared_ptr<Actor> AP;

// ---------- valor de los scripts (como en JS) ----------
std::string jsNum(double n);
struct Val;
typedef std::shared_ptr<std::vector<Val>> LP;   // lista (se comparte como en JS)
struct Val {
  enum T { NUL, NUM, STR, BOOL, OBJ, LIST } t = NUL;
  double n = 0; std::string s; AP o; LP l;
  Val() {}
  Val(double v) : t(NUM), n(v) {}
  Val(int v) : t(NUM), n(v) {}
  Val(const std::string &v) : t(STR), s(v) {}
  Val(const char *v) : t(STR), s(v) {}
  Val(AP p) { if (p) { t = OBJ; o = p; } }
  Val(LP p) { if (p) { t = LIST; l = p; } }
  static Val list() { return Val(std::make_shared<std::vector<Val>>()); }
  bool isList() const { return t == LIST && l; }
  static Val B(bool b) { Val v; v.t = BOOL; v.n = b; return v; }
  bool isObj() const { return t == OBJ && o; }
  double num() const;           // parseFloat de JS (NaN → 0)
  bool truthy() const;
  std::string str() const;      // String(v) de JS
};
bool looseEq(const Val &a, const Val &b);
bool strictEq(const Val &a, const Val &b);
Val jv(const Json &j);
Json vj(const Val &v);

// ---------- gráficos del juego (preparados al exportar) ----------
struct Frm { int tex; float x0, y0, x1, y1; };
struct Anim { std::string name; double fps = 6; bool loop = true; std::vector<Frm> f; };
struct Vis { Anim main; bool mainImages = false; std::vector<Anim> anims; };
struct Asset {
  const Json *j = nullptr; std::string id, name; int idx = 0; Vis vis;
  bool tileSolid = false; float hbx = 0, hby = 0, hbw = 1, hbh = 1; bool hbOneWay = false;
  std::map<std::string, const Json *> comps;
};

struct AnimSt { bool has = false; std::string forced, cur, mode; double t = 0, fr = 0; bool paused = false; };
struct KeyL { const Json *s; std::map<std::string, Val> params; std::weak_ptr<struct Co> co; };

struct Actor {
  Asset *as = nullptr; const Json *j = nullptr;
  std::string name, team, tag, assetId, lid;   // lid = capa a la que pertenece (vacío = principal)
  double x = 0, y = 0, w = 32, h = 32, rot = 0, alpha = 1, scale = 1; int face = 1;
  bool hasAlpha = false, hidden = false, hud = false, always = false, dead = false;
  int uid = 0, layer = 0;
  double vx = 0, vy = 0, mx = 0, my = 0; bool grounded = false;
  std::map<int, double> timers; bool hasSay = false; std::string sayText; double sayT = 0;
  std::set<std::string> ev; const Json *scripts = nullptr;
  std::map<std::string, Json> C; const Json *logics = nullptr; std::map<std::string, double> logicTimers;
  std::string physics = "ninguna"; double gravityScale = 1; bool solid = false, oneWay = false, cameraFollow = false;
  std::string color = "#888888", shape, tint, blend, text, textColor = "#ffffff", mainAnim; double fontSize = 22;
  bool flip = true, flipX = false, flipY = false; double anchorX = 0.5, anchorY = 0.5;
  // estado interno
  double lock = 0, gunT = 0, life = 0, lurkT = 0, swT = 0, reload = 0, mpT = 0, emAcc = 0, kb = 0, flash = 0, hurtT = 0, shotT = 0, wallT = 0, portalT = 0, dmgT = 0, moveUntil = 0;
  int jumps = 0, mag = 0, bounce = 0, through = 0, mpTotal = 0;
  bool moving = false, on = false, lurkOn = false, touchy = false, spawned = false, act = false, autoFire = false, convOff = false, hint = false;
  bool wall = false, ladder = false, ceil_ = false, out = false, boom = false, crit = false, noFlip = false, pressedUI = false;
  bool hasBomb = false; double bombT = 0; bool hasTrap = false; double trap = 0; int emit = 0; /* 0 sin decidir, 1 on, 2 off */ int bbForce = 0; /* 0 null 1 true 2 false */
  bool hasSpr = false; double sbx = 0, sby = 0, sw = 0, sh = 0; const Json *shapeJ = nullptr;
  std::weak_ptr<Actor> parent; double ofsX = 0, ofsY = 0; std::string oldPhys;
  AP follow, aimFollow, owner; Actor *from = nullptr; bool hasAim = false; double aimAng = 0; bool hasGoal = false; double goalX = 0, goalY = 0;
  double px = 0, py = 0, ivx = 0, ivy = 0; bool hasPrev = false;
  std::string dir; AnimSt as2; int anim = -2; int loopOv = -1; double animT = 0;
  std::vector<KeyL> keyL; std::map<std::string, std::weak_ptr<struct Co>> holdCo; std::map<int, Actor *> sens;
  double vox = 0, voy = 0, vrot = 0, vsx = 1, vsy = 1, valpha = 1;
  std::map<std::string, Val> pc; std::vector<std::array<double, 3>> trail;
  bool ui = false, plain = false; double knobX = 0, knobY = 0; bool knob = false;
  std::map<std::string, Val> ovars;   // variables del objeto (Var.nombre)
  bool sndInit = false; int sndVid = 0;   // Fuente de sonido
  struct SubL { const Json *s; std::shared_ptr<struct Ctx> cx; std::string trig; }; std::vector<SubL> subL;   // scripts dentro de scripts que esperan un evento
  int netId = -999; bool netSlave = false, netSync = false; std::string oid; double tx = 0, ty = 0;   // multijugador
  bool noCol = false, noTouch = false; std::set<std::string> lgOff; std::map<std::string, Json> offC;  // colisión / contactos / scripts / componentes desactivados
  Json *c(const char *k) { auto it = C.find(k); return it == C.end() ? nullptr : &it->second; }
  bool has(const char *k) const { return C.count(k) > 0; }
};

// ---------- corrutinas sin hilos (pila explícita) ----------
struct Ctx { AP self; std::map<std::string, Val> params, locals; bool global = false; bool hasRet = false; Val ret; };
typedef std::shared_ptr<Ctx> CxP;
struct Fr {
  enum T { LIST, FOREVER, REPEAT, FOR, WHILE, UNTIL, FOREACH, WAITUNTIL, CALL, FORLIST, EVERY } t = LIST;
  const Json *list = nullptr; const Json *s = nullptr; size_t pc = 0; CxP cx, sub; bool push = true;
  double i = 0, b = 0, st = 0; long n = 0, k = 0; std::vector<AP> objs; std::vector<Val> items;
};
struct Co { std::vector<Fr> stack; double wait = 0; AP self; bool global = false, done = false; };
typedef std::shared_ptr<Co> CoP;
