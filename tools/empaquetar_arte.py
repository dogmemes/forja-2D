#!/usr/bin/env python3
# Forja 2D - empaqueta los dibujos de la carpeta arte/ dentro del motor (app/forja_arte.js).
#
#  - arte/<nombre>.png reemplaza el dibujo del recurso de fábrica con ese nombre (pasto.png, heroe.png, moneda.png...).
#  - Para animar: <nombre>_1.png, <nombre>_2.png, ... (un archivo por cuadro).
#  - Para agregar recursos NUEVOS, descríbelos en arte/nuevos.json:
#      { "espada.png": { "nombre": "Espada", "tipo": "item", "ancho": 32, "alto": 32, "solido": false } }
#    tipo puede ser: tile, deco, actor, prop, item, weapon.
#  - Los dibujos pueden tener el tamaño que quieras (16x16, 32x32, 64x64...): el recurso los muestra a su ancho y alto.
#
# Uso:  python tools/empaquetar_arte.py      (desde la carpeta del proyecto)
import base64, hashlib, json, os, re, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARTE = os.path.join(RAIZ, 'arte')
SALIDA = os.path.join(RAIZ, 'app', 'forja_arte.js')

def main():
    if not os.path.isdir(ARTE):
        print('No existe la carpeta arte/'); return 1
    nuevos = {}
    pj = os.path.join(ARTE, 'nuevos.json')
    if os.path.exists(pj):
        with open(pj, encoding='utf-8') as f: nuevos = json.load(f)
    # los dibujos que vienen con Forja y no cambiaste se saltan (el motor ya los trae)
    orig = {}
    po = os.path.join(ARTE, '.originales.json')
    if os.path.exists(po):
        with open(po, encoding='utf-8') as f: orig = json.load(f)
    def igual(fn):
        with open(os.path.join(ARTE, fn), 'rb') as f: return orig.get(fn) == hashlib.sha1(f.read()).hexdigest()
    grupos = {}
    for fn in sorted(os.listdir(ARTE)):
        if not fn.lower().endswith('.png'): continue
        m0 = re.match(r'^(.*?)(?:_\d+)?\.png$', fn, re.I)
        hermanos = [x for x in os.listdir(ARTE) if re.match(re.escape(m0.group(1)) + r'(_\d+)?\.png$', x, re.I)]
        if fn not in nuevos and all(igual(x) for x in hermanos): continue
        m = re.match(r'^(.*?)(?:_(\d+))?\.png$', fn, re.I)
        base, n = m.group(1), int(m.group(2) or 0)
        # "pasto_azul.png" es un nombre, no una animación: solo cuenta como cuadro si existe también el _1
        if n and not os.path.exists(os.path.join(ARTE, base + '_1.png')): base, n = fn[:-4], 0
        with open(os.path.join(ARTE, fn), 'rb') as f: data = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()
        grupos.setdefault(base, []).append((n, data, fn))
    arte, extra = {}, []
    for base, cuadros in grupos.items():
        cuadros.sort()
        imgs = [d for _, d, _ in cuadros]
        info = nuevos.get(cuadros[0][2]) or nuevos.get(base + '.png') or nuevos.get(base)
        if info:
            extra.append({ 'id': 'arte_' + base, 'name': info.get('nombre', base), 'cat': info.get('tipo', 'prop'),
                           'w': info.get('ancho', 32), 'h': info.get('alto', 32), 'solid': bool(info.get('solido', False)), 'images': imgs })
        else:
            arte['def_' + base] = imgs
    with open(SALIDA, 'w', encoding='utf-8') as f:
        f.write('// Forja 2D - dibujos de la carpeta arte/ (generado por tools/empaquetar_arte.py, no editar a mano)\n')
        f.write('const FORJA_ARTE=' + json.dumps(arte, ensure_ascii=False) + ';\n')
        f.write('const FORJA_ARTE_NUEVOS=' + json.dumps(extra, ensure_ascii=False) + ';\n')
    print(f'Listo: {len(arte)} recursos de fábrica y {len(extra)} nuevos -> app/forja_arte.js')
    return 0

if __name__ == '__main__':
    sys.exit(main())
