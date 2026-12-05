# Genera app/forja_ui.js: iconos de interfaz propios de Forja 2D (SVG dibujados a mano en código).
# FORJA_UI_MASK: siluetas de un color (se tiñen con CSS). FORJA_UI_IMG: iconos a color.
import json, urllib.parse

def svg(body, vb='0 0 24 24'):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>'
    import base64
    return 'data:image/svg+xml;base64,' + base64.b64encode(s.encode()).decode()

ST = 'fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"'
def S(d, w=2.8): return f'<path d="{d}" {ST} stroke-width="{w}"/>'
def F(d): return f'<path d="{d}" fill="#000"/>'
def C(cx, cy, r, fill=True, w=2.6): return f'<circle cx="{cx}" cy="{cy}" r="{r}" ' + ('fill="#000"/>' if fill else f'{ST} stroke-width="{w}"/>')
def R(x, y, w, h, rx=2, fill=True, sw=2.6, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" ' + ('fill="#000"/>' if fill else f'{ST} stroke-width="{sw}"{d}/>')
# figura rellena con agujeros (las partes "hole" se recortan)
_n = [0]
def cut(shape, hole):
    _n[0] += 1; i = 'k' + str(_n[0])
    return f'<mask id="{i}"><rect width="24" height="24" fill="#fff"/><g fill="#000" stroke="#000">{hole}</g></mask><g mask="url(#{i})">{shape}</g>'
def H(d, w=2.6): return f'<path d="{d}" fill="none" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'

gear_teeth = ''.join(f'<rect x="10.2" y="1.6" width="3.6" height="5" rx="1" transform="rotate({a} 12 12)"/>' for a in range(0, 360, 45))
GEAR = f'<g fill="#000">{gear_teeth}<circle cx="12" cy="12" r="7.4"/></g>'
PENCIL = 'M4 20l1-4.6L15.6 4.8a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.6 19Z'
TRASH = S('M4 6.5h16M9.5 6.5V4h5v2.5') + F('M6 8.5h12l-1 11.5a1.6 1.6 0 0 1-1.6 1.4H8.6A1.6 1.6 0 0 1 7 20Z')
TRASH_H = cut(TRASH, H('M10.2 11.5v6M13.8 11.5v6', 1.8))
EYE = 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z'
UNDO = S('M9 5L4.5 9.5L9 14') + S('M4.8 9.5H14a5.2 5.2 0 0 1 0 10.4H9')
ARR4 = S('M12 3v18M3 12h18') + F('M12 1.2l3.4 3.8H8.6ZM12 22.8l3.4-3.8H8.6ZM1.2 12l3.8-3.4v6.8ZM22.8 12L19 8.6v6.8Z')
DIAG = S('M6 18L18 6') + F('M19.6 4.4v7l-7-7ZM4.4 19.6v-7l7 7Z')
DIAG1 = S('M5 19L17 7') + F('M19.6 4.4v7.2l-7.2-7.2Z')
HARR = S('M4 12h16') + F('M1.6 12l4.6-4.2v8.4ZM22.4 12l-4.6-4.2v8.4Z')
COPY = R(8, 8, 13, 13, 2.6, False) + S('M16 5.2V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h.2') + S('M14.5 11.5v6M11.5 14.5h6', 2.4)
ROT = S('M19.5 12a7.5 7.5 0 1 1-2.6-5.7') + F('M21 2.8v7h-7Z')

M = {
  'create': cut(C(12, 12, 11), H('M12 6.5v11M6.5 12h11', 3)),
  'exit': S('M20 12H5.5', 3.4) + S('M11 5.5L4.5 12L11 18.5', 3.4),
  'set': cut(GEAR, '<circle cx="12" cy="12" r="3.2"/>'),
  'play': F('M7 3.8a1.4 1.4 0 0 1 2.1-1.2l12 8.2a1.4 1.4 0 0 1 0 2.4l-12 8.2A1.4 1.4 0 0 1 7 20.2Z'),
  'save': cut(F('M3 5a2 2 0 0 1 2-2h11.2L21 7.8V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'), '<rect x="7" y="3" width="8" height="5.4" rx="1"/><circle cx="12" cy="15" r="3.2"/>'),
  'num': cut(R(1, 3, 22, 18, 5), '<text x="12" y="16.2" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9" text-anchor="middle">123</text>'),
  'x': S('M5.5 5.5l13 13M18.5 5.5l-13 13', 3.6),
  'plus': S('M12 4v16M4 12h16', 3.4),
  'minus': S('M4 12h16', 3.4),
  'pick': S('M4 12.5l5 5L20 6.5', 3.4),
  'closes': S('M6 6l12 12M18 6L6 18', 2.2),
  'edit': F(PENCIL) + S('M3 22.4h18', 2.2),
  'pencil': F(PENCIL) + S('M14 6.4l3.6 3.6', 1.6),
  'more': C(5, 12, 2.4) + C(12, 12, 2.4) + C(19, 12, 2.4),
  'tri': F('M4.5 8h15a1 1 0 0 1 .8 1.6l-7.5 8.6a1 1 0 0 1-1.6 0L3.7 9.6A1 1 0 0 1 4.5 8Z'),
  'backward': UNDO,
  'copy': COPY,
  'paste': cut(F('M5 5.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z'), H('M9 11h6M9 14.5h6M9 18h4', 2)) + R(8.5, 1.5, 7, 4, 1.5),
  'trash': TRASH_H,
  'fuzhi': R(3, 3, 11, 11, 2.4, False, 2.4) + cut(R(9, 9, 12.5, 12.5, 2.6), H('M15.25 12v6.5M12 15.25h6.5', 2.4)),
  'reorder': S('M7.5 20V4M3.5 8l4-4l4 4', 2.8) + S('M16.5 4v16M12.5 16l4 4l4-4', 2.8),
  'hand': F('M7 12.5V6.4a1.7 1.7 0 0 1 3.4 0V11V4.2a1.7 1.7 0 0 1 3.4 0V11V5.4a1.7 1.7 0 0 1 3.4 0V12V8.6a1.6 1.6 0 0 1 3.2 0v6c0 4.4-3 7.6-7.2 7.6c-3 0-4.6-1.3-6.4-3.6l-3-4a1.7 1.7 0 0 1 2.6-2.2Z'),
  'flip': HARR,
  'eye': cut(F(EYE), '<circle cx="12" cy="12" r="4.2"/>') + C(12, 12, 2),
  'eyeoff': cut(F(EYE), '<circle cx="12" cy="12" r="4.2"/>' + H('M3 3l18 18', 5)) + S('M4 4l16 16', 2.6),
  'lock': S('M7.5 11V8a4.5 4.5 0 0 1 9 0v3', 2.8) + cut(R(4, 10.5, 16, 11.5, 2.6), '<circle cx="12" cy="16.2" r="1.9"/>'),
  'unlock': S('M7.5 11V8a4.5 4.5 0 0 1 8.7-1.6', 2.8) + cut(R(4, 10.5, 16, 11.5, 2.6), '<circle cx="12" cy="16.2" r="1.9"/>'),
  'search': C(10.5, 10.5, 6.2, False, 2.8) + S('M15.2 15.2l5.6 5.6', 3.4),
  'resize': DIAG,
  'list': C(4.5, 6, 1.9) + C(4.5, 12, 1.9) + C(4.5, 18, 1.9) + S('M9 6h11.5M9 12h11.5M9 18h11.5', 2.8),
  'reset': S('M19.2 9A7.6 7.6 0 0 0 5.4 8.2', 2.8) + F('M3.4 3.6v6.6H10Z') + S('M4.8 15a7.6 7.6 0 0 0 13.8.8', 2.8) + F('M20.6 20.4v-6.6H14Z'),
  'help': S('M8.6 8.4a3.6 3.6 0 1 1 5.4 3.1c-1.3.8-2 1.6-2 3.2v.5', 3) + C(12, 19.8, 1.9),
  'layers': F('M12 2.6l9.4 5.2L12 13 2.6 7.8Z') + S('M3.4 12.2L12 17l8.6-4.8', 2.4) + S('M3.4 16.4L12 21.2l8.6-4.8', 2.4),
  'data': F('M4 5.6C4 3.8 7.6 2.6 12 2.6s8 1.2 8 3S16.4 8.6 12 8.6S4 7.4 4 5.6Z') + F('M4 8.4c1.6 1.4 4.6 2 8 2s6.4-.6 8-2V12c0 1.8-3.6 3-8 3s-8-1.2-8-3Z') + F('M4 14.6c1.6 1.4 4.6 2 8 2s6.4-.6 8-2v3.8c0 1.8-3.6 3-8 3s-8-1.2-8-3Z'),
  'grip': S('M3.5 12h17', 3.4),
  'addplayer': C(9.5, 7, 4.4) + F('M1.6 21a7.9 7.6 0 0 1 15.8 0Z') + S('M19 9.5v7M15.5 13h7', 2.8),
  'star': F('M12 1.8l3.1 6.4l7 .9l-5.1 4.8l1.3 7L12 17.5l-6.3 3.4l1.3-7L1.9 9.1l7-.9Z'),
  'down': cut(C(12, 12, 11), H('M7 10l5 5l5-5', 3)),
  'swap': S('M4 8.5h14', 2.4) + F('M21.5 8.5L16.5 4.6v7.8Z') + S('M20 15.5H6', 2.4) + F('M2.5 15.5l5 3.9v-7.8Z'),
  'undo2': S('M8.2 5H20a1.8 1.8 0 0 1 1.8 1.8v10.4A1.8 1.8 0 0 1 20 19H8.2L2.2 12Z', 2.4) + S('M11.5 9l6 6M17.5 9l-6 6', 2.6),
  'gzAnchor': cut(C(12, 12, 6.4), H('M12 8.6v6.8M8.6 12h6.8', 2.4)),
  'gzCircle': C(12, 12, 8.2, False, 2.2) + ''.join(R(x - 2.4, y - 2.4, 4.8, 4.8, 1) for x, y in [(12, 3.8), (12, 20.2), (3.8, 12), (20.2, 12)]),
  'gzRect': R(4.5, 4.5, 15, 15, 0, False, 1.8, '2.4 2') + ''.join(R(x - 2.6, y - 2.6, 5.2, 5.2, 1) for x, y in [(4.5, 4.5), (19.5, 4.5), (4.5, 19.5), (19.5, 19.5)]),
  'gzPoly': S('M12 4.5L19.5 17.5H5Z', 2) + ''.join(R(x - 2.4, y - 2.4, 4.8, 4.8, 1) for x, y in [(12, 4.5), (19.5, 17.5), (5, 17.5)]),
  'adjust': DIAG1,
  'flipx': HARR,
  'ok': S('M4.5 12.5l4.8 4.8L19.5 7', 3),
  'rotgz': ROT,
  'scalegz': DIAG1,
  'size': S('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 2.8),
  'center': C(12, 12, 9),
  'p_undo': UNDO,
  'p_import': cut(R(2.5, 3.5, 19, 17, 3), H('M2 17l5.5-5.5l4 4l2.6-2.6L22 20', 2.4) + '<circle cx="16" cy="8.5" r="2"/>'),
  'p_close': S('M5.5 5.5l13 13M18.5 5.5l-13 13', 3),
  'p_set': S('M3.5 7.5h17M3.5 16.5h17', 2.4) + C(9, 7.5, 2.6) + C(15, 16.5, 2.6),
  'p_layers': F('M12 3l9 5L12 13 3 8Z') + S('M3.6 12.6L12 17.4l8.4-4.8', 2.2) + S('M3.6 16.6L12 21.4l8.4-4.8', 2.2),
  'p_select': R(4, 4, 16, 16, 1.5, False, 2.2, '3 2.4'),
  'p_rectl': R(3.5, 5.5, 17, 13, 1.5, False, 2.6),
  'p_rectf': R(3.5, 5.5, 17, 13, 1.5),
  'p_circl': C(12, 12, 8, False, 2.6),
  'p_circf': C(12, 12, 8),
  'p_line': S('M5 19L19 5', 2.8),
  'p_copy': COPY,
  'p_trash': TRASH_H,
  'p_flip': S('M12 3v18', 1.8) + F('M9.6 6.2L3 12l6.6 5.8Z') + S('M14.4 6.2L21 12l-6.6 5.8Z', 1.8),
  'p_drop': F('M14.8 4.4a3 3 0 0 1 4.3 4.2l-1.6 1.6l-4.3-4.2Z') + S('M12 7.6l4.4 4.4L8.4 20H4v-4.4Z', 2.2),
  'p_done': cut(C(12, 12, 11), H('M6.8 12.4l3.6 3.6l7-7.2', 3)),
  'p_pause': R(5.5, 4, 4.4, 16, 1.4) + R(14.1, 4, 4.4, 16, 1.4),
  'p_play': F('M6.5 4.2a1.2 1.2 0 0 1 1.8-1l11.2 7.8a1.2 1.2 0 0 1 0 2L8.3 20.8a1.2 1.2 0 0 1-1.8-1Z'),
  'p_first': F('M2.5 5.5v13l8-6.5ZM11 5.5v13l8-6.5Z') + R(19, 5.5, 2.8, 13, 1),
  'p_plus': S('M12 4.5v15M4.5 12h15', 3.2),
  'p_move': ARR4,
}

# ---------- iconos a color (con borde negro) ----------
K = 'stroke="#000" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"'
W = 'fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"'
def pencil_col(): return f'<path d="M4 20l1.1-4.4L15.4 5.3l3.3 3.3L8.4 18.9Z" fill="#ffc83d" {K}/><path d="M15.4 5.3l1.4-1.4a1.6 1.6 0 0 1 2.3 0l1 1a1.6 1.6 0 0 1 0 2.3l-1.4 1.4Z" fill="#ff6f91" {K}/><path d="M4 20l1.1-4.4l3.3 3.3Z" fill="#ffe0b8" {K}/><path d="M4 20l.45-1.8l1.35 1.35Z" fill="#333"/>'
I = {
  'cursor': f'<path d="M5 2.8L19 13.2l-6.2.9l3.6 6.4l-2.8 1.5l-3.6-6.5L5 19.6Z" fill="#fff" {K}/>',
  'newmap': f'<rect x="3" y="3" width="18" height="18" rx="2" fill="#a0663c" {K}/><path d="M3 9h18V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z" fill="#59c94f" {K}/><path d="M7 13h2M14 16h2M10 18h1" stroke="#6e3f22" stroke-width="1.6" stroke-linecap="round"/>',
  'huabi': pencil_col(),
  'var': f'<text x="12" y="16.5" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="10" fill="#fff" text-anchor="middle">123</text>',
  'script': f'<path d="M8 6.5L2.8 12L8 17.5M16 6.5l5.2 5.5l-5.2 5.5M13.6 4.5l-3.2 15" {W} stroke-width="2.6"/>',
  'ui': f'<rect x="3" y="3" width="18" height="13" rx="3" {W} stroke-width="2.2"/><path d="M9.5 21.5v-7.2a1.4 1.4 0 0 1 2.8 0v4l1-.5a1.5 1.5 0 0 1 1.5.1l3.2 2.1" {W} stroke-width="2"/>',
  'map': f'<rect x="3" y="3" width="18" height="18" rx="3" {W} stroke-width="2.2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" {W} stroke-width="1.8"/>',
  'p_pencil': pencil_col(),
  'p_pixel': f'<rect x="4" y="4" width="7" height="7" fill="#4fc3ff" {K}/><rect x="13" y="13" width="7" height="7" fill="#4fc3ff" {K}/><rect x="13" y="4" width="7" height="7" fill="#fff" {K}/><rect x="4" y="13" width="7" height="7" fill="#fff" {K}/>',
  'p_eraser': f'<path d="M3 15l8-8l7.5 4.5l-8 8Z" fill="#ff9db0" {K}/><path d="M3 15l7.5 4.5v2L3 17Z" fill="#d45a75" {K}/><path d="M10.5 19.5l8-8v2l-8 8Z" fill="#b8455f" {K}/>',
  'p_bucket': f'<path d="M4.5 10.5L11 4l8 8l-6.5 6.5a2 2 0 0 1-2.8 0L4.5 13.3a2 2 0 0 1 0-2.8Z" fill="#d6dce6" {K}/><path d="M4.6 11h13.6" {K}/><path d="M20 13c1.4 2 2 3.3 2 4.4a2 2 0 0 1-4 0c0-1.1.6-2.4 2-4.4Z" fill="#3aa0ff" {K}/>',
  'p_palette': f'<path d="M12 2.5a9.5 9.5 0 0 0 0 19c1.6 0 2.2-1 2.2-2c0-1.3-1.2-1.6-1.2-2.8c0-1 .8-1.8 1.9-1.8h2.6a5 5 0 0 0 4-5c0-4.3-4.3-7.4-9.5-7.4Z" fill="#f7e3c2" {K}/><circle cx="7.4" cy="11" r="1.7" fill="#ff4d4d"/><circle cx="9.5" cy="6.8" r="1.7" fill="#ffd43b"/><circle cx="14.5" cy="6.6" r="1.7" fill="#4ade80"/><circle cx="18" cy="10" r="1.7" fill="#3aa0ff"/>',
  'p_shape': f'<rect x="3" y="7" width="11" height="11" rx="1" fill="none" stroke="#fff" stroke-width="2.2"/><circle cx="15.5" cy="9" r="5.5" fill="none" stroke="#fff" stroke-width="2.2"/>',
}

# iconos grandes del editor (tarjetas de tipo de mapa, UI)
BIG = {
  'map_platform': '<rect x="1" y="1" width="46" height="46" rx="6" fill="#7fd3ff" stroke="#000" stroke-width="2"/><circle cx="37" cy="11" r="5" fill="#ffe066"/><path d="M6 14c0-3 4-4 6-2c1-3 7-3 8 0c3-1 5 2 3 4H8c-2 0-2-2-2-2Z" fill="#fff"/><rect x="1" y="35" width="46" height="12" fill="#a0663c"/><rect x="1" y="33" width="46" height="4" fill="#59c94f"/><rect x="24" y="22" width="14" height="4" rx="1" fill="#c98a52" stroke="#000" stroke-width="1"/><rect x="11" y="25" width="6" height="8" rx="2" fill="#ff6b6b" stroke="#000" stroke-width="1"/><circle cx="31" cy="17" r="2.4" fill="#ffd43b" stroke="#000" stroke-width="1"/>',
  'map_rpg': '<rect x="1" y="1" width="46" height="46" rx="6" fill="#7bd26a" stroke="#000" stroke-width="2"/><path d="M1 30h46v8H1Z" fill="#e7c98e"/><path d="M20 1h8v46h-8Z" fill="#e7c98e"/><circle cx="10" cy="12" r="6" fill="#2f9e44" stroke="#000" stroke-width="1"/><rect x="9" y="17" width="2" height="4" fill="#7a4a24"/><rect x="32" y="8" width="12" height="10" fill="#d9d2c5" stroke="#000" stroke-width="1"/><path d="M30 9l8-6l8 6Z" fill="#e05a47" stroke="#000" stroke-width="1"/><rect x="21" y="31" width="6" height="7" rx="2" fill="#4dabf7" stroke="#000" stroke-width="1"/>',
  'uiworld': '<rect x="2" y="2" width="44" height="44" rx="9" fill="#fff" stroke="#000" stroke-width="2"/><rect x="9" y="9" width="30" height="20" rx="4" fill="none" stroke="#000" stroke-width="3"/><path d="M20 41V27a2.6 2.6 0 0 1 5.2 0v7l2-1a3 3 0 0 1 3 .2l5.6 3.6" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  'mapicon': '<rect x="2" y="2" width="44" height="44" rx="9" fill="#fff" stroke="#000" stroke-width="2"/><rect x="9" y="9" width="30" height="30" rx="3" fill="none" stroke="#000" stroke-width="3"/><path d="M19 9v30M29 9v30M9 19h30M9 29h30" stroke="#000" stroke-width="2.4"/>',
}

out = ['// Forja 2D - iconos de interfaz propios (SVG). Se generan con tools/gen_ui.py.']
out.append('const FORJA_UI_MASK=' + json.dumps({k: svg(v) for k, v in M.items()}, ensure_ascii=False) + ';')
out.append('const FORJA_UI_IMG=' + json.dumps({k: svg(v) for k, v in I.items()}, ensure_ascii=False) + ';')
out.append('const FORJA_BIG_ICONS=' + json.dumps({k: svg(v, '0 0 48 48') for k, v in BIG.items()}, ensure_ascii=False) + ';')
import sys
open(sys.argv[1] if len(sys.argv) > 1 else __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))), 'app', 'forja_ui.js'), 'w').write('\n'.join(out) + '\n')
print(len(M), len(I), len(BIG))
