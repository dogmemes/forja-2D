package com.forja2d.editor;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/** Entrega los APK creados (guardados en cache/exports) al instalador de Android o al menú de compartir. */
public class ApkProvider extends ContentProvider {
  public static final String AUTH = "com.forja2d.editor.files";
  private File file(Uri u) throws FileNotFoundException {
    try {
      File dir = new File(getContext().getCacheDir(), "exports").getCanonicalFile();
      File f = new File(dir, u.getLastPathSegment()).getCanonicalFile();
      if (!f.getPath().startsWith(dir.getPath() + File.separator)) throw new FileNotFoundException();
      return f;
    } catch (java.io.IOException e) { throw new FileNotFoundException(); }
  }
  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return u.getLastPathSegment().endsWith(".apk") ? "application/vnd.android.package-archive" : "application/octet-stream"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY); }
  @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
    MatrixCursor c = new MatrixCursor(new String[] { "_display_name", "_size" });
    try { File f = file(u); c.addRow(new Object[] { f.getName(), f.length() }); } catch (FileNotFoundException e) { }
    return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
  @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
