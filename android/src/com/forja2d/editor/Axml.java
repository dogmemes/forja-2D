package com.forja2d.editor;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.util.Map;

/** Edita textos de un AndroidManifest binario (AXML) y el nombre de paquete de resources.arsc. */
final class Axml {
  static byte[] replaceStrings(byte[] x, Map<String, String> map) throws IOException {
    ByteBuffer b = ByteBuffer.wrap(x).order(ByteOrder.LITTLE_ENDIAN);
    if (b.getShort(0) != 0x0003) throw new IOException("No es un AndroidManifest binario");
    int xmlHdr = b.getShort(2) & 0xffff, po = xmlHdr;
    if (b.getShort(po) != 0x0001) throw new IOException("Falta la tabla de textos");
    int hdr = b.getShort(po + 2) & 0xffff, size = b.getInt(po + 4), count = b.getInt(po + 8), styles = b.getInt(po + 12), flags = b.getInt(po + 16), strStart = b.getInt(po + 20);
    if (styles != 0) throw new IOException("Estilos no soportados en el manifest");
    boolean utf8 = (flags & 0x100) != 0;
    ByteArrayOutputStream data = new ByteArrayOutputStream();
    int[] offs = new int[count];
    for (int i = 0; i < count; i++) {
      int o = po + strStart + b.getInt(po + hdr + i * 4);
      String s = utf8 ? readUtf8(b, o) : readUtf16(b, o);
      String r = map.get(s); if (r != null) s = r;
      offs[i] = data.size();
      if (utf8) writeUtf8(data, s); else writeUtf16(data, s);
    }
    while (data.size() % 4 != 0) data.write(0);
    int newStrStart = hdr + count * 4, newSize = newStrStart + data.size();
    ByteBuffer pool = ByteBuffer.allocate(newSize).order(ByteOrder.LITTLE_ENDIAN);
    for (int i = 0; i < hdr; i++) pool.put(i, x[po + i]);
    pool.putInt(4, newSize); pool.putInt(20, newStrStart); pool.putInt(24, 0);
    for (int i = 0; i < count; i++) pool.putInt(hdr + i * 4, offs[i]);
    byte[] d = data.toByteArray(); for (int i = 0; i < d.length; i++) pool.put(newStrStart + i, d[i]);
    int restFrom = po + size, restLen = x.length - restFrom;
    ByteBuffer out = ByteBuffer.allocate(xmlHdr + newSize + restLen).order(ByteOrder.LITTLE_ENDIAN);
    for (int i = 0; i < xmlHdr; i++) out.put(i, x[i]);
    out.putInt(4, out.capacity());
    out.position(xmlHdr); out.put(pool.array()); out.put(x, restFrom, restLen);
    return out.array();
  }

  static String readUtf16(ByteBuffer b, int o) {
    int len = b.getShort(o) & 0xffff; o += 2;
    if ((len & 0x8000) != 0) { len = ((len & 0x7fff) << 16) | (b.getShort(o) & 0xffff); o += 2; }
    char[] c = new char[len]; for (int i = 0; i < len; i++) c[i] = (char) (b.getShort(o + i * 2) & 0xffff);
    return new String(c);
  }
  static String readUtf8(ByteBuffer b, int o) {
    int cl = b.get(o) & 0xff; o++; if ((cl & 0x80) != 0) { cl = ((cl & 0x7f) << 8) | (b.get(o) & 0xff); o++; }
    int bl = b.get(o) & 0xff; o++; if ((bl & 0x80) != 0) { bl = ((bl & 0x7f) << 8) | (b.get(o) & 0xff); o++; }
    byte[] r = new byte[bl]; for (int i = 0; i < bl; i++) r[i] = b.get(o + i);
    return new String(r, Charset.forName("UTF-8"));
  }
  static void writeUtf16(ByteArrayOutputStream o, String s) {
    int len = s.length();
    if (len > 0x7fff) { int v = 0x80000000 | len; o.write((v >> 16) & 255); o.write((v >> 24) & 255); o.write(v & 255); o.write((v >> 8) & 255); }
    else { o.write(len & 255); o.write(len >> 8); }
    for (int i = 0; i < len; i++) { char c = s.charAt(i); o.write(c & 255); o.write(c >> 8); }
    o.write(0); o.write(0);
  }
  static void writeUtf8(ByteArrayOutputStream o, String s) {
    byte[] u = s.getBytes(Charset.forName("UTF-8")); int cl = s.length();
    if (cl > 0x7f) { o.write(((cl >> 8) & 0x7f) | 0x80); o.write(cl & 255); } else o.write(cl);
    if (u.length > 0x7f) { o.write(((u.length >> 8) & 0x7f) | 0x80); o.write(u.length & 255); } else o.write(u.length);
    o.write(u, 0, u.length); o.write(0);
  }

  /** Cambia el nombre de paquete guardado en resources.arsc (campo de 128 caracteres UTF-16). */
  static byte[] setArscPackage(byte[] a, String pkg) throws IOException {
    byte[] r = a.clone(); ByteBuffer b = ByteBuffer.wrap(r).order(ByteOrder.LITTLE_ENDIAN);
    int o = b.getShort(2) & 0xffff;
    while (o + 8 <= r.length) {
      int type = b.getShort(o) & 0xffff, size = b.getInt(o + 4);
      if (type == 0x0200) {
        if (pkg.length() > 127) throw new IOException("Nombre de paquete demasiado largo");
        for (int i = 0; i < 128; i++) b.putShort(o + 12 + i * 2, (short) (i < pkg.length() ? pkg.charAt(i) : 0));
        return r;
      }
      if (size <= 0) break; o += size;
    }
    return r;
  }
}
