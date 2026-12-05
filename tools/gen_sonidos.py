#!/usr/bin/env python3
# Forja 2D - sonidos propios, sintetizados desde cero (no usa grabaciones de nadie).
# Genera app/forja_sounds.js con FORJA_SOUNDS (mp3 en base64) y FORJA_SOUND_LIST.
# Necesita numpy y ffmpeg.   Uso: python tools/gen_sonidos.py
import base64, json, os, subprocess, sys, tempfile, wave
import numpy as np

SR = 22050
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(2026)

def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.005, r=None, curve=4.0):
    e = np.ones(n); na = max(1, int(SR * a)); e[:na] = np.linspace(0, 1, na)
    rest = n - na
    if rest > 0: e[na:] = np.exp(-curve * np.linspace(0, 1, rest)) if r is None else np.clip(1 - np.linspace(0, 1, rest) / r, 0, 1)
    return e
def osc(freq, d, kind='square'):
    tt = t(d); f = np.broadcast_to(freq, tt.shape) if np.ndim(freq) else np.full(tt.shape, freq)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == 'sine': return np.sin(ph)
    if kind == 'square': return np.sign(np.sin(ph)) * 0.6
    if kind == 'tri': return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == 'saw': return ((ph / (2 * np.pi)) % 1) * 2 - 1
    if kind == 'pulse': return np.where(((ph / (2 * np.pi)) % 1) < 0.25, 0.6, -0.6)
def sweep(f0, f1, d, kind='square', exp=True):
    n = int(SR * d); x = np.linspace(0, 1, n)
    f = f0 * (f1 / f0) ** x if exp else f0 + (f1 - f0) * x
    return osc(f, d, kind)
def noise(d): return rng.uniform(-1, 1, int(SR * d))
def lowpass(x, k):
    y = np.zeros_like(x); a = 0.0
    for i in range(len(x)): a += k * (x[i] - a); y[i] = a
    return y
def cat(*xs, gap=0.0):
    out = []
    for x in xs: out.append(x); out.append(np.zeros(int(SR * gap)))
    return np.concatenate(out)
def note(n): return 440 * 2 ** ((n - 69) / 12)

def coin(i):
    a, b = [(83, 88), (81, 88), (84, 91), (79, 86), (86, 93), (88, 95), (76, 83), (83, 90), (80, 87), (85, 92)][i - 1]
    k = ['square', 'pulse', 'square', 'tri', 'pulse', 'square', 'square', 'tri', 'pulse', 'square'][i - 1]
    d1 = 0.05 + 0.01 * (i % 3)
    return cat(osc(note(a), d1, k) * env(int(SR * d1), r=1.2), osc(note(b), 0.22, k) * env(int(SR * 0.22)))
def jump(i):
    f0 = [180, 220, 150, 260, 200, 300, 140, 240, 170, 320][i - 1]; f1 = f0 * [3.2, 2.5, 4, 2.2, 3, 2, 4.5, 2.8, 3.5, 1.8][i - 1]
    d = 0.14 + 0.02 * (i % 4); k = ['square', 'tri', 'square', 'pulse', 'tri', 'square', 'pulse', 'tri', 'square', 'sine'][i - 1]
    return sweep(f0, f1, d, k) * env(int(SR * d), a=0.002, curve=2.5)
def laser(i):
    f0 = [1800, 2200, 1400, 2600, 1600, 3000, 1200, 2000, 2400, 1000][i - 1]; d = 0.16 + 0.03 * (i % 3)
    k = ['saw', 'square', 'saw', 'pulse', 'square', 'saw', 'square', 'pulse', 'saw', 'square'][i - 1]
    return sweep(f0, f0 / (4 + i % 4), d, k) * env(int(SR * d), a=0.001, curve=3)
def hurt(i):
    d = 0.22 + 0.02 * (i % 3); f0 = [420, 360, 500, 300, 460, 380, 520, 340, 440, 400][i - 1]
    tone = sweep(f0, f0 / 3, d, 'square' if i % 2 else 'saw') * 0.7
    return (tone + lowpass(noise(d), 0.25) * 0.5 * (i % 3) / 2) * env(int(SR * d), a=0.002, curve=3.5)
def explosion(i):
    d = 0.5 + 0.08 * (i % 5); k = [0.08, 0.12, 0.05, 0.15, 0.07, 0.1, 0.04, 0.18, 0.06, 0.09][i - 1]
    x = lowpass(noise(d), k) * 3.0
    boom = sweep(120, 30, d, 'sine') * (0.6 if i % 2 else 0.3)
    return np.clip(x + boom, -1, 1) * env(int(SR * d), a=0.002, curve=4 + i % 3)
def powerup(i):
    base = [60, 62, 64, 57, 65, 67, 55, 59, 61, 63][i - 1]
    steps = [[0, 4, 7, 12], [0, 3, 7, 10, 12], [0, 5, 7, 12, 17], [0, 2, 4, 7, 9, 12], [0, 7, 12, 19], [0, 4, 7, 11, 12], [0, 4, 7, 12, 16, 19], [0, 3, 5, 7, 12], [0, 2, 7, 12], [0, 4, 9, 12, 16]][i - 1]
    k = ['square', 'tri', 'pulse', 'square', 'tri', 'pulse', 'square', 'tri', 'square', 'pulse'][i - 1]
    dn = 0.06 if len(steps) > 4 else 0.08
    return np.concatenate([osc(note(base + s), dn, k) * env(int(SR * dn), r=1.4) for s in steps] + [osc(note(base + steps[-1]), 0.18, k) * env(int(SR * 0.18))])
def piano(oct_, deg):
    n = 12 * (oct_ + 1) + [0, 2, 4, 5, 7, 9, 11][deg - 1]; f = note(n); d = 1.1; tt = t(d)
    x = sum((1 / h) * np.sin(2 * np.pi * f * h * tt) * np.exp(-tt * (2.5 + h * 1.2)) for h in range(1, 7))
    return x * env(len(tt), a=0.003, curve=1.5)

def pluck():
    f = note(57); n = int(SR * 0.6); p = int(SR / f); buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n): out[i] = buf[i % p]; buf[i % p] = 0.5 * (buf[i % p] + buf[(i + 1) % p]) * 0.996
    return out
OTROS = {
    'bet': lambda: cat(*[lowpass(noise(0.025), 0.6) * env(int(SR * 0.025)) for _ in range(3)], gap=0.04),
    'bo': lambda: osc(220 + 120 * np.sin(2 * np.pi * 9 * t(0.45)) * np.exp(-4 * t(0.45)), 0.45, 'sine') * env(int(SR * 0.45), curve=3),
    'clickBtn': lambda: osc(1300, 0.03, 'square') * env(int(SR * 0.03), a=0.001, curve=6),
    'closeBtn': lambda: cat(osc(900, 0.03, 'square') * env(int(SR * 0.03)), osc(600, 0.04, 'square') * env(int(SR * 0.04))),
    'dot': lambda: osc(note(96), 0.04, 'sine') * env(int(SR * 0.04), a=0.001),
    'drag': lambda: lowpass(noise(0.18), 0.15) * env(int(SR * 0.18), a=0.06, curve=3) * 1.5,
    'drop': lambda: sweep(260, 70, 0.14, 'sine') * env(int(SR * 0.14), a=0.001, curve=4),
    'gainCoin': lambda: cat(coin(1), osc(note(95), 0.2, 'tri') * env(int(SR * 0.2))),
    'gainDiamond1': lambda: np.concatenate([osc(note(n), 0.05, 'tri') * env(int(SR * 0.05), r=1.3) for n in (84, 88, 91, 96, 100)] + [osc(note(103), 0.3, 'sine') * env(int(SR * 0.3))]),
    'gainDiamond2': lambda: np.concatenate([osc(note(n), 0.05, 'pulse') * env(int(SR * 0.05), r=1.3) for n in (86, 90, 93, 98)] + [osc(note(102), 0.3, 'tri') * env(int(SR * 0.3))]),
    'gainEnergy': lambda: sweep(200, 1400, 0.4, 'tri') * env(int(SR * 0.4), a=0.05, curve=2),
    'gainKey': lambda: cat(*[osc(note(n), 0.07, 'tri') * env(int(SR * 0.07)) for n in (91, 88, 91, 96)]),
    'gameOver': lambda: np.concatenate([osc(note(n), 0.22, 'square') * env(int(SR * 0.22), curve=1.5) for n in (67, 63, 60)] + [sweep(note(55), note(48), 0.7, 'square') * env(int(SR * 0.7), curve=2)]),
    'hit': lambda: (lowpass(noise(0.12), 0.3) + sweep(180, 60, 0.12, 'sine')) * env(int(SR * 0.12), a=0.001, curve=5),
    'hitTallMouse': lambda: (sweep(600, 200, 0.12, 'sine') + lowpass(noise(0.12), 0.4) * 0.4) * env(int(SR * 0.12), a=0.001, curve=4),
    'holeIn': lambda: sweep(1200, 200, 0.5, 'sine') * env(int(SR * 0.5), a=0.01, curve=2),
    'knockHat': lambda: (osc(1700, 0.25, 'square') * 0.4 + osc(2550, 0.25, 'sine') * 0.5 + lowpass(noise(0.25), 0.5) * 0.3) * env(int(SR * 0.25), a=0.001, curve=6),
    'openGainPanel': lambda: np.concatenate([osc(note(n), d, 'square') * env(int(SR * d), r=1.3) for n, d in ((72, 0.08), (76, 0.08), (79, 0.08), (84, 0.3))]),
    'pluck': pluck,
    'readyGo': lambda: cat(osc(note(69), 0.15, 'square') * env(int(SR * 0.15), r=1.2), osc(note(69), 0.15, 'square') * env(int(SR * 0.15), r=1.2), osc(note(81), 0.45, 'square') * env(int(SR * 0.45), curve=2), gap=0.35),
    'shift': lambda: lowpass(noise(0.15), 0.35) * sweep(1, 1, 0.15, 'sine') ** 0 * env(int(SR * 0.15), a=0.03, curve=4),
    'victory': lambda: np.concatenate([osc(note(n), d, 'square') * env(int(SR * d), r=1.2) for n, d in ((72, 0.12), (72, 0.12), (72, 0.12), (76, 0.36), (74, 0.12), (77, 0.12), (79, 0.6))]),
    'xiu': lambda: sweep(500, 2400, 0.18, 'sine') * env(int(SR * 0.18), a=0.01, curve=3),
}
NOMBRES = {'bet': 'Fichas', 'bo': 'Boing', 'clickBtn': 'Clic', 'closeBtn': 'Cerrar', 'dot': 'Punto', 'drag': 'Arrastrar', 'drop': 'Soltar',
           'gainCoin': 'Ganar moneda', 'gainDiamond1': 'Ganar diamante 1', 'gainDiamond2': 'Ganar diamante 2', 'gainEnergy': 'Ganar energía',
           'gainKey': 'Ganar llave', 'gameOver': 'Fin del juego', 'hit': 'Golpe', 'hitTallMouse': 'Golpe topo', 'holeIn': 'Entrar al hoyo',
           'knockHat': 'Golpe metálico', 'openGainPanel': 'Premio', 'pluck': 'Cuerda', 'readyGo': '¿Listos? ¡Ya!', 'shift': 'Cambio', 'victory': 'Victoria', 'xiu': 'Fiu'}

def mp3(x):
    x = x / max(1e-6, np.max(np.abs(x))) * 0.85
    pcm = (x * 32767).astype('<i2').tobytes()
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'a.wav'); m = os.path.join(d, 'a.mp3')
        with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', w, '-codec:a', 'libmp3lame', '-b:a', '48k', m], check=True)
        return 'data:audio/mpeg;base64,' + base64.b64encode(open(m, 'rb').read()).decode()

def main():
    snd, lst = {}, []
    for k, f in OTROS.items(): snd[k] = f(); lst.append([k, NOMBRES[k], 'Otros'])
    for fam, fn, lab in (('coin', coin, 'Moneda'), ('jump', jump, 'Salto'), ('laser', laser, 'Láser'), ('hurt', hurt, 'Daño'), ('explosion', explosion, 'Explosión'), ('powerup', powerup, 'Mejora')):
        for i in range(1, 11): snd[fam + str(i)] = fn(i); lst.append([fam + str(i), lab + ' ' + str(i), lab])
    for o in (3, 4):
        for g in range(1, 8): snd['piano%d%d' % (o, g)] = piano(o, g); lst.append(['piano%d%d' % (o, g), 'Piano %d%d' % (o, g), 'Piano'])
    snd['piano51'] = piano(5, 1); lst.append(['piano51', 'Piano 51', 'Piano'])
    lst.sort(key=lambda r: (r[2] != 'Otros', r[2], len(r[0]), r[0]))
    out = {k: mp3(v) for k, v in snd.items()}
    path = os.path.join(RAIZ, 'app', 'forja_sounds.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('// Forja 2D - sonidos propios sintetizados con tools/gen_sonidos.py\n')
        f.write('const FORJA_SOUND_LIST=' + json.dumps(lst, ensure_ascii=False) + ';\n')
        f.write('const FORJA_SOUNDS=' + json.dumps(out) + ';\n')
    print(len(out), 'sonidos ->', path, os.path.getsize(path) // 1024, 'KB')

if __name__ == '__main__':
    main()
