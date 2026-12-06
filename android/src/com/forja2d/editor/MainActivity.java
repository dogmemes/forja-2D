package com.forja2d.editor;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Vibrator;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.cert.X509Certificate;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.security.auth.x500.X500Principal;

/**
 * Forja 2D para Android. Si el APK trae assets/game/index.html funciona como reproductor de ese juego;
 * si no, abre el editor (assets/editor). Los juegos exportados son copias de la plantilla player.apk.
 */
public class MainActivity extends Activity {
  static final String HOST = "appassets.forja";
  static final int REQ_FILE = 11, REQ_SAVE = 12;
  WebView web;
  NetBridge net;
  boolean player;
  ValueCallback<Uri[]> fileCb;
  byte[] pendingSave; String pendingSaveName, pendingSaveMime;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    player = hasAsset("game/index.html");
    web = new WebView(this);
    setContentView(web);
    if (player) {
      getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      String o = readAssetText("game/orient.txt").trim();
      setRequestedOrientation("vertical".equals(o) ? 7 : 6);   // SENSOR_PORTRAIT / SENSOR_LANDSCAPE
      try { WindowManager.LayoutParams lp = getWindow().getAttributes(); lp.getClass().getField("layoutInDisplayCutoutMode").setInt(lp, 1); getWindow().setAttributes(lp); } catch (Throwable t) { }
      immersive();
    }
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setSupportZoom(false); s.setBuiltInZoomControls(false);
    web.setBackgroundColor(0xff000000);
    // tamaño de la interfaz (Apariencia > Tamaño): escala de la página guardada, en porcentaje
    { int z = getSharedPreferences("forja", MODE_PRIVATE).getInt("uiZoom", 100); if (z != 100) web.setInitialScale((int) (z * getResources().getDisplayMetrics().density)); }
    try { s.setOffscreenPreRaster(true); } catch (Throwable t) { }   // más fluido al mover y animar
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.addJavascriptInterface(new Bridge(), "AndroidBridge");
    net = new NetBridge(this, web); web.addJavascriptInterface(net, "ForjaNet");   // multijugador
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String path = u.getPath(); if (path == null || path.equals("/")) path = "/index.html";
        try {
          InputStream in = getAssets().open((player ? "game" : "editor") + path);
          return new WebResourceResponse(mime(path), "utf-8", in);
        } catch (Exception e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        try { startActivityForResult(p.createIntent(), REQ_FILE); }
        catch (Exception e) { fileCb = null; return false; }
        return true;
      }
      @Override public boolean onJsAlert(WebView v, String url, String msg, final JsResult r) {
        new AlertDialog.Builder(MainActivity.this).setMessage(msg).setCancelable(false)
          .setPositiveButton("OK", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { r.confirm(); } }).show();
        return true;
      }
      @Override public boolean onJsConfirm(WebView v, String url, String msg, final JsResult r) {
        new AlertDialog.Builder(MainActivity.this).setMessage(msg).setCancelable(false)
          .setPositiveButton("OK", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { r.confirm(); } })
          .setNegativeButton("Cancelar", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { r.cancel(); } }).show();
        return true;
      }
      @Override public boolean onJsPrompt(WebView v, String url, String msg, String def, final JsPromptResult r) {
        final EditText et = new EditText(MainActivity.this); et.setText(def);
        new AlertDialog.Builder(MainActivity.this).setMessage(msg).setView(et).setCancelable(false)
          .setPositiveButton("OK", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { r.confirm(et.getText().toString()); } })
          .setNegativeButton("Cancelar", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { r.cancel(); } }).show();
        return true;
      }
    });
    web.loadUrl("https://" + HOST + "/index.html");
  }

  void immersive() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f && player) immersive(); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { try { if (net != null) net.close(); } catch (Throwable t) { } super.onDestroy(); web.destroy(); }

  @Override public boolean onKeyDown(int code, KeyEvent ev) {
    if (code != KeyEvent.KEYCODE_BACK) return super.onKeyDown(code, ev);
    if (player) { finish(); return true; }
    web.evaluateJavascript("(function(){var pl=document.getElementById('playLayer');if(pl&&!pl.hidden){document.getElementById('stopBtn').click();return 1}"
      + "var ed=document.getElementById('editor'),b=document.getElementById('backBtn');if(ed&&!ed.hidden&&b&&b.offsetParent){b.click();return 1}return 0})()",
      new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"1".equals(v)) finish(); } });
    return true;
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req == REQ_FILE && fileCb != null) { fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null; return; }
    if (req == REQ_SAVE) {
      if (res == RESULT_OK && data != null && data.getData() != null && pendingSave != null) {
        try { OutputStream o = getContentResolver().openOutputStream(data.getData()); o.write(pendingSave); o.close(); toast("✓ Guardado"); }
        catch (Exception e) { toast("No se pudo guardar: " + e.getMessage()); }
      }
      pendingSave = null; return;
    }
    super.onActivityResult(req, res, data);
  }

  // ---------- utilidades ----------
  boolean hasAsset(String n) { try { getAssets().open(n).close(); return true; } catch (Exception e) { return false; } }
  byte[] readAsset(String n) throws Exception {
    InputStream in = getAssets().open(n); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int k;
    while ((k = in.read(b)) > 0) o.write(b, 0, k); in.close(); return o.toByteArray();
  }
  String readAssetText(String n) { try { return new String(readAsset(n), "UTF-8"); } catch (Exception e) { return ""; } }
  void toast(final String t) { runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show(); } }); }
  static String mime(String p) {
    p = p.toLowerCase();
    if (p.endsWith(".html")) return "text/html"; if (p.endsWith(".js")) return "application/javascript"; if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json"; if (p.endsWith(".png")) return "image/png"; if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
    if (p.endsWith(".svg")) return "image/svg+xml"; if (p.endsWith(".wav")) return "audio/wav"; if (p.endsWith(".mp3")) return "audio/mpeg"; if (p.endsWith(".ogg")) return "audio/ogg";
    if (p.endsWith(".woff2")) return "font/woff2"; if (p.endsWith(".woff")) return "font/woff"; if (p.endsWith(".ico")) return "image/x-icon"; if (p.endsWith(".txt")) return "text/plain";
    return "application/octet-stream";
  }
  static String safeName(String n) { String s = n.replaceAll("[\\\\/:*?\"<>|\\s]+", "_"); return s.length() == 0 ? "juego" : (s.length() > 60 ? s.substring(0, 60) : s); }
  static String packageFor(String name) {
    String slug = java.text.Normalizer.normalize(name, java.text.Normalizer.Form.NFD).replaceAll("[^A-Za-z0-9]", "").toLowerCase().replaceAll("^[0-9]+", "");
    if (slug.length() == 0) slug = "juego"; if (slug.length() > 20) slug = slug.substring(0, 20);
    return "com.forja." + slug + Integer.toHexString(name.hashCode() & 0xffff);
  }

  void installApk(File f) {
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        boolean ok = (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(getPackageManager());
        if (!ok) {
          startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + getPackageName())));
          toast("Activa «Permitir de esta fuente» para Forja 2D y toca Instalar otra vez");
          return;
        }
      }
      Intent i = new Intent(Intent.ACTION_VIEW);
      i.setDataAndType(Uri.parse("content://" + ApkProvider.AUTH + "/" + f.getName()), "application/vnd.android.package-archive");
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
    } catch (Exception e) { toast("No se pudo abrir el instalador: " + e.getMessage()); }
  }
  void saveCopy(File f) {
    try {
      InputStream in = new java.io.FileInputStream(f); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int k;
      while ((k = in.read(b)) > 0) o.write(b, 0, k); in.close();
      startSave(f.getName(), o.toByteArray(), "application/vnd.android.package-archive");
    } catch (Exception e) { toast("No se pudo guardar: " + e.getMessage()); }
  }
  void startSave(String name, byte[] data, String mime) {
    pendingSave = data;
    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType(mime); i.putExtra(Intent.EXTRA_TITLE, name);
    try { startActivityForResult(i, REQ_SAVE); } catch (ActivityNotFoundException e) { toast("No hay una app para guardar archivos"); }
  }

  // ---------- firma con una llave guardada en el teléfono (AndroidKeyStore) ----------
  static class PhoneSigner implements ApkExporter.Signer {
    static final String ALIAS = "forja_apk_signing";
    KeyStore ks;
    PhoneSigner() throws Exception {
      ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
      if (!ks.containsAlias(ALIAS)) {
        java.security.KeyPairGenerator g = java.security.KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore");
        Calendar from = Calendar.getInstance(), to = Calendar.getInstance(); from.add(Calendar.DAY_OF_YEAR, -1); to.add(Calendar.YEAR, 30);
        g.initialize(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN).setKeySize(2048).setDigests(KeyProperties.DIGEST_SHA256)
          .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1).setCertificateSubject(new X500Principal("CN=Forja 2D")).setCertificateNotBefore(from.getTime()).setCertificateNotAfter(to.getTime()).build());
        g.generateKeyPair();
      }
    }
    public X509Certificate cert() throws Exception { return (X509Certificate) ks.getCertificate(ALIAS); }
    public byte[] sign(byte[] d) throws Exception { Signature s = Signature.getInstance("SHA256withRSA"); s.initSign((PrivateKey) ks.getKey(ALIAS, null)); s.update(d); return s.sign(); }
  }

  // ---------- lo que el editor (JavaScript) puede pedirle a Android ----------
  class Bridge {
    // Apariencia > Tamaño de la interfaz: se guarda y se recarga la página con la nueva escala
    @JavascriptInterface public void setUiZoom(int pct) {
      final int z = Math.max(50, Math.min(200, pct));
      if (getSharedPreferences("forja", MODE_PRIVATE).getInt("uiZoom", 100) == z) return;
      getSharedPreferences("forja", MODE_PRIVATE).edit().putInt("uiZoom", z).apply();
      runOnUiThread(new Runnable() { public void run() { web.setInitialScale(z == 100 ? 0 : (int) (z * getResources().getDisplayMetrics().density)); web.reload(); } });
    }
    @JavascriptInterface public void saveFile(String name, String b64, String mime) {
      final byte[] d = Base64.decode(b64, Base64.DEFAULT); final String n = name, m = mime;
      runOnUiThread(new Runnable() { public void run() { startSave(n, d, m); } });
    }
    @JavascriptInterface public void toast(String t) { MainActivity.this.toast(t); }
    @JavascriptInterface public void vibrate(int ms) { try { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(ms); } catch (Throwable t) { } }
    @JavascriptInterface public void exportApk(final String name, final String html, final String iconB64, final String orient) {
      new Thread(new Runnable() { public void run() {
        try {
          Map<String, byte[]> extra = new LinkedHashMap<String, byte[]>();
          extra.put("assets/game/index.html", html.getBytes("UTF-8"));
          extra.put("assets/game/orient.txt", orient.getBytes("UTF-8"));
          byte[] icon = iconB64 == null || iconB64.length() == 0 ? null : Base64.decode(iconB64, Base64.DEFAULT);
          byte[] apk = ApkExporter.build(readAsset("player.apk"), packageFor(name), name, extra, icon, new PhoneSigner());
          File dir = new File(getCacheDir(), "exports"); dir.mkdirs();
          final File f = new File(dir, safeName(name) + ".apk");
          FileOutputStream o = new FileOutputStream(f); o.write(apk); o.close();
          runOnUiThread(new Runnable() { public void run() {
            new AlertDialog.Builder(MainActivity.this).setTitle("APK listo").setMessage(f.getName() + " (" + (f.length() / 1024) + " KB)")
              .setPositiveButton("Instalar", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { installApk(f); } })
              .setNeutralButton("Guardar", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { saveCopy(f); } })
              .setNegativeButton("Cerrar", null).show();
          } });
        } catch (final Throwable t) {
          runOnUiThread(new Runnable() { public void run() { new AlertDialog.Builder(MainActivity.this).setTitle("No se pudo crear el APK").setMessage(String.valueOf(t)).setPositiveButton("OK", null).show(); } });
        }
      } }).start();
    }
  }
}
