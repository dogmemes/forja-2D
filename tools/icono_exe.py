# Forja 2D: pone un icono (PNG cuadrado) dentro de un .exe de Windows, reemplazando los iconos
# que ya trae (sección de recursos RT_ICON). Solo reescribe bytes en su lugar: cada icono nuevo
# se ajusta al tamaño exacto del que reemplaza (BMP de 32 bits o PNG que quepa).
# Uso: python3 tools/icono_exe.py "Forja 2D.exe" logo.svg|logo.png
import io, struct, subprocess, sys, tempfile, os

def u16(b, o): return struct.unpack_from('<H', b, o)[0]
def u32(b, o): return struct.unpack_from('<I', b, o)[0]

def icons(pe):
    """[(offset, size)] de cada RT_ICON del exe."""
    pe_off = u32(pe, 0x3C)
    assert pe[pe_off:pe_off + 4] == b'PE\0\0'
    nsec = u16(pe, pe_off + 6); opt = pe_off + 24; optsize = u16(pe, pe_off + 20)
    magic = u16(pe, opt)
    ddir = opt + (96 if magic == 0x10B else 112)
    rsrc_rva = u32(pe, ddir + 2 * 8)
    secs = []
    for i in range(nsec):
        s = opt + optsize + 40 * i
        secs.append((u32(pe, s + 12), u32(pe, s + 8), u32(pe, s + 20)))  # rva, vsize, raw
    def off(rva):
        for va, vs, raw in secs:
            if va <= rva < va + max(vs, 1): return raw + rva - va
        raise ValueError(rva)
    base = off(rsrc_rva)
    def entries(d):
        n = u16(pe, base + d + 12) + u16(pe, base + d + 14)
        for i in range(n):
            e = base + d + 16 + 8 * i
            yield u32(pe, e), u32(pe, e + 4)
    out = []
    for name, sub in entries(0):
        if name != 3 or not sub & 0x80000000: continue
        for _, s2 in entries(sub & 0x7FFFFFFF):
            for _, s3 in entries(s2 & 0x7FFFFFFF):
                leaf = base + (s3 & 0x7FFFFFFF)
                out.append((off(u32(pe, leaf)), u32(pe, leaf + 4)))
    return out

def render(src, size):
    with tempfile.TemporaryDirectory() as t:
        png = os.path.join(t, 'i.png')
        if src.endswith('.svg'): subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), src, '-o', png], check=True)
        else: subprocess.run(['convert', src, '-resize', '%dx%d' % (size, size), png], check=True)
        rgba = subprocess.run(['convert', png, '-depth', '8', 'rgba:-'], check=True, capture_output=True).stdout
        return open(png, 'rb').read(), rgba

def main(exe, src):
    pe = bytearray(open(exe, 'rb').read())
    done = 0
    for o, size in icons(pe):
        if pe[o:o + 8] == b'\x89PNG\r\n\x1a\n':
            w = struct.unpack('>I', pe[o + 16:o + 20])[0]
            png, _ = render(src, w)
            if len(png) > size:
                subprocess.run(['true'])
                print('  %dpx PNG no cabe (%d > %d), se deja' % (w, len(png), size)); continue
            pe[o:o + size] = png + b'\0' * (size - len(png)); done += 1; print('  %dpx PNG' % w)
            continue
        if u32(pe, o) != 40: continue
        w = u32(pe, o + 4); bits = u16(pe, o + 14)
        if bits != 32: print('  %dpx de %d bits, se deja' % (w, bits)); continue
        _, rgba = render(src, w)
        px = bytearray()
        for y in range(w - 1, -1, -1):
            for x in range(w):
                r, g, b, a = rgba[(y * w + x) * 4:(y * w + x) * 4 + 4]
                px += bytes((b, g, r, a))
        mask_row = ((w + 31) // 32) * 4
        need = 40 + len(px) + mask_row * w
        if need > size: print('  %dpx no cabe, se deja' % w); continue
        pe[o + 40:o + 40 + len(px)] = px
        pe[o + 40 + len(px):o + 40 + len(px) + mask_row * w] = b'\0' * (mask_row * w)
        done += 1; print('  %dpx BMP' % w)
    open(exe, 'wb').write(pe)
    print('iconos cambiados:', done)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
