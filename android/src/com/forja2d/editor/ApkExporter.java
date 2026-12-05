package com.forja2d.editor;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Crea un APK a partir de la plantilla "player.apk": cambia el paquete y el nombre, mete el juego,
 * cambia el icono y lo firma (APK Signature Scheme v2). Es Java puro: funciona igual en Android y en un PC.
 */
public final class ApkExporter {
  public interface Signer {
    X509Certificate cert() throws Exception;
    byte[] sign(byte[] data) throws Exception;   // SHA256withRSA (PKCS#1 v1.5)
  }

  static final String PLACE_PKG = "com.forja.player", PLACE_LABEL = "FORJA_GAME_LABEL";

  public static byte[] build(byte[] template, String pkg, String label, Map<String, byte[]> extra, byte[] iconPng, Signer signer) throws Exception {
    LinkedHashMap<String, byte[]> files = new LinkedHashMap<String, byte[]>();
    ZipInputStream zin = new ZipInputStream(new java.io.ByteArrayInputStream(template));
    ZipEntry e;
    byte[] buf = new byte[65536];
    while ((e = zin.getNextEntry()) != null) {
      if (e.isDirectory() || e.getName().startsWith("META-INF/")) continue;
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      int n; while ((n = zin.read(buf)) > 0) o.write(buf, 0, n);
      files.put(e.getName(), o.toByteArray());
    }
    byte[] man = files.get("AndroidManifest.xml");
    if (man == null) throw new IOException("La plantilla no tiene AndroidManifest.xml");
    Map<String, String> rep = new HashMap<String, String>();
    rep.put(PLACE_PKG, pkg); rep.put(PLACE_LABEL, label);
    files.put("AndroidManifest.xml", Axml.replaceStrings(man, rep));
    byte[] arsc = files.get("resources.arsc");
    if (arsc != null) files.put("resources.arsc", Axml.setArscPackage(arsc, pkg));
    if (iconPng != null) for (String k : new ArrayList<String>(files.keySet())) if (k.startsWith("res/drawable") && k.endsWith("/ic_launcher.png")) files.put(k, iconPng);
    if (extra != null) files.putAll(extra);

    ByteArrayOutputStream bos = new ByteArrayOutputStream();
    ZipOutputStream z = new ZipOutputStream(bos);
    z.setLevel(6);
    for (Map.Entry<String, byte[]> f : files.entrySet()) {
      String name = f.getKey(); byte[] d = f.getValue();
      boolean stored = name.equals("resources.arsc");
      ZipEntry ze = new ZipEntry(name);
      ze.setTime(1700000000000L);
      if (stored) {
        ze.setMethod(ZipEntry.STORED); ze.setSize(d.length); ze.setCompressedSize(d.length);
        CRC32 c = new CRC32(); c.update(d); ze.setCrc(c.getValue());
        int base = bos.size() + 30 + name.getBytes(Charset.forName("UTF-8")).length;   // dónde empezarían los datos sin relleno
        int len = 4 + ((4 - ((base + 4) % 4)) % 4);
        byte[] ex = new byte[len]; ex[0] = (byte) 0x35; ex[1] = (byte) 0xD9; ex[2] = (byte) (len - 4); ex[3] = 0;   // relleno tipo zipalign
        ze.setExtra(ex);
      } else ze.setMethod(ZipEntry.DEFLATED);
      z.putNextEntry(ze); z.write(d); z.closeEntry();
    }
    z.finish(); z.close();
    return sign(bos.toByteArray(), signer);
  }

  // ---------- firma v2 ----------
  static int le32(byte[] b, int o) { return (b[o] & 255) | (b[o + 1] & 255) << 8 | (b[o + 2] & 255) << 16 | (b[o + 3] & 255) << 24; }
  static byte[] i32(int v) { return new byte[] { (byte) v, (byte) (v >> 8), (byte) (v >> 16), (byte) (v >> 24) }; }
  static byte[] i64(long v) { byte[] r = new byte[8]; for (int i = 0; i < 8; i++) r[i] = (byte) (v >> (8 * i)); return r; }
  static byte[] cat(byte[]... p) { int n = 0; for (byte[] x : p) n += x.length; byte[] r = new byte[n]; int o = 0; for (byte[] x : p) { System.arraycopy(x, 0, r, o, x.length); o += x.length; } return r; }
  static byte[] lp(byte[] x) { return cat(i32(x.length), x); }

  static byte[] sign(byte[] zip, Signer s) throws Exception {
    int eocd = -1;
    for (int i = zip.length - 22; i >= 0; i--) if (le32(zip, i) == 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new IOException("zip sin EOCD");
    int cdOff = le32(zip, eocd + 16);
    X509Certificate cert = s.cert();
    byte[] certDer = cert.getEncoded(), pub = cert.getPublicKey().getEncoded();
    int sigLen = s.sign(new byte[] { 1 }).length;
    int blockLen = buildBlock(new byte[32], new byte[sigLen], certDer, pub, null).length;
    byte[] eocdBytes = new byte[zip.length - eocd];
    System.arraycopy(zip, eocd, eocdBytes, 0, eocdBytes.length);
    byte[] digest = topDigest(zip, cdOff, eocd, eocdBytes);   // el hash usa el EOCD original (offset del bloque = offset del directorio)
    byte[] oi = i32(cdOff + blockLen); System.arraycopy(oi, 0, eocdBytes, 16, 4);   // el APK final apunta al directorio ya desplazado
    byte[] block = buildBlock(digest, null, certDer, pub, s);
    if (block.length != blockLen) throw new IOException("bloque de firma de tamaño inesperado");
    return cat(slice(zip, 0, cdOff), block, slice(zip, cdOff, eocd), eocdBytes);
  }
  static byte[] slice(byte[] b, int from, int to) { byte[] r = new byte[to - from]; System.arraycopy(b, from, r, 0, r.length); return r; }

  static byte[] topDigest(byte[] zip, int cdOff, int eocd, byte[] eocdBytes) throws Exception {
    MessageDigest md = MessageDigest.getInstance("SHA-256");
    List<byte[]> ds = new ArrayList<byte[]>();
    byte[][] bufs = { zip, zip, eocdBytes };
    int[][] rng = { { 0, cdOff }, { cdOff, eocd }, { 0, eocdBytes.length } };
    for (int k = 0; k < 3; k++) {
      for (int pos = rng[k][0]; pos < rng[k][1]; pos += 1 << 20) {
        int n = Math.min(1 << 20, rng[k][1] - pos);
        md.reset(); md.update((byte) 0xa5); md.update(i32(n)); md.update(bufs[k], pos, n); ds.add(md.digest());
      }
    }
    md.reset(); md.update((byte) 0x5a); md.update(i32(ds.size())); for (byte[] d : ds) md.update(d);
    return md.digest();
  }

  // si s == null se rellena con la firma de relleno (solo sirve para medir el tamaño)
  static byte[] buildBlock(byte[] digest, byte[] fakeSig, byte[] certDer, byte[] pub, Signer s) throws Exception {
    byte[] algId = i32(0x0103);
    byte[] digests = lp(lp(cat(algId, lp(digest))));
    byte[] certs = lp(lp(certDer));
    byte[] signedData = cat(digests, certs, lp(new byte[0]));
    byte[] sig = s != null ? s.sign(signedData) : fakeSig;
    byte[] signatures = lp(lp(cat(algId, lp(sig))));
    byte[] signer = cat(lp(signedData), signatures, lp(pub));
    byte[] value = lp(lp(signer));
    byte[] pair = cat(i64(4 + value.length), i32(0x7109871a), value);
    long size = pair.length + 8 + 16;
    return cat(i64(size), pair, i64(size), "APK Sig Block 42".getBytes(Charset.forName("US-ASCII")));
  }
}
