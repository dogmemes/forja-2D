package com.forja2d.editor;

import android.app.Activity;
import android.content.Context;
import android.net.wifi.WifiManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Multijugador (mismo protocolo que net_main.js de la versión de PC): TCP con un JSON por línea,
 * el anfitrión reenvía todo a todos; descubrimiento por UDP 47777 ("FORJA?puerto" / "FORJA!puerto").
 * Desde JavaScript: window.ForjaNet.host(...), join(...), send(...), close(); los eventos llegan a window.__forjaNetEv(obj).
 */
public class NetBridge {
  static final int DISC = 47777;
  final Activity act; final WebView web;
  ServerSocket server; DatagramSocket udp; Socket conn; OutputStream connOut;
  final Map<Integer, Socket> clients = Collections.synchronizedMap(new LinkedHashMap<Integer, Socket>());
  final Map<Integer, OutputStream> outs = Collections.synchronizedMap(new LinkedHashMap<Integer, OutputStream>());
  int nextId = 1, myId = -1, port = 0, maxP = 8; boolean isHost = false; String game = "";
  WifiManager.MulticastLock lock;

  NetBridge(Activity a, WebView w) { act = a; web = w; }

  void emit(final String json) {
    act.runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.__forjaNetEv&&window.__forjaNetEv(" + json + ")", null); } });
  }
  static void write(OutputStream o, String line) { if (o == null) return; try { synchronized (o) { o.write((line + "\n").getBytes("UTF-8")); o.flush(); } } catch (Throwable t) { } }
  void relay(String line, int except) {
    List<Map.Entry<Integer, OutputStream>> l; synchronized (outs) { l = new ArrayList<Map.Entry<Integer, OutputStream>>(outs.entrySet()); }
    for (Map.Entry<Integer, OutputStream> e : l) if (e.getKey() != except) write(e.getValue(), line);
  }
  static String ips() {
    JSONArray a = new JSONArray();
    try { Enumeration<NetworkInterface> en = NetworkInterface.getNetworkInterfaces(); while (en.hasMoreElements()) { NetworkInterface ni = en.nextElement(); if (ni.isLoopback() || !ni.isUp()) continue;
      for (InterfaceAddress ia : ni.getInterfaceAddresses()) if (ia.getAddress() instanceof Inet4Address) a.put(ia.getAddress().getHostAddress()); } } catch (Throwable t) { }
    return a.toString();
  }
  static List<InetAddress> bcasts() {
    List<InetAddress> l = new ArrayList<InetAddress>();
    try { l.add(InetAddress.getByName("255.255.255.255")); l.add(InetAddress.getByName("127.0.0.1")); Enumeration<NetworkInterface> en = NetworkInterface.getNetworkInterfaces(); while (en.hasMoreElements()) { NetworkInterface ni = en.nextElement(); if (ni.isLoopback() || !ni.isUp()) continue;
      for (InterfaceAddress ia : ni.getInterfaceAddresses()) if (ia.getBroadcast() != null) l.add(ia.getBroadcast()); } } catch (Throwable t) { }
    return l;
  }
  void multicast(boolean on) {
    try { if (on) { if (lock == null) { WifiManager wm = (WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE); lock = wm.createMulticastLock("forja"); lock.setReferenceCounted(false); } lock.acquire(); }
      else if (lock != null && lock.isHeld()) lock.release(); } catch (Throwable t) { }
  }

  @JavascriptInterface public synchronized void close() {
    try { if (server != null) server.close(); } catch (Throwable t) { } try { if (udp != null) udp.close(); } catch (Throwable t) { } try { if (conn != null) conn.close(); } catch (Throwable t) { }
    synchronized (clients) { for (Socket s : clients.values()) try { s.close(); } catch (Throwable t) { } clients.clear(); outs.clear(); }
    server = null; udp = null; conn = null; connOut = null; myId = -1; isHost = false; port = 0; multicast(false);
  }

  @JavascriptInterface public String host(int want, String gameName, int max) {
    close(); game = gameName == null ? "" : gameName; maxP = Math.max(2, Math.min(16, max <= 0 ? 8 : max));
    Random r = new Random();
    for (int i = 0; i < 12 && server == null; i++) {
      int p = (want > 0 && i == 0) ? want : 20000 + r.nextInt(40000);
      try { ServerSocket s = new ServerSocket(); s.setReuseAddress(true); s.bind(new InetSocketAddress(p)); server = s; port = p; } catch (Throwable t) { }
    }
    if (server == null) return "{\"error\":\"No se pudo abrir ningún puerto\"}";
    isHost = true; myId = 0; nextId = 1;
    final ServerSocket srv = server;
    new Thread(new Runnable() { public void run() {
      while (!srv.isClosed()) { try { final Socket c = srv.accept(); c.setTcpNoDelay(true); onClient(c); } catch (Throwable t) { } }
    } }).start();
    multicast(true);
    try { final DatagramSocket u = new DatagramSocket(null); u.setReuseAddress(true); u.setBroadcast(true); u.bind(new InetSocketAddress(DISC)); udp = u;
      new Thread(new Runnable() { public void run() { byte[] b = new byte[256];
        while (!u.isClosed()) { try { DatagramPacket pk = new DatagramPacket(b, b.length); u.receive(pk); String t = new String(pk.getData(), 0, pk.getLength(), "UTF-8");
          if (t.equals("FORJA?" + port) || t.equals("FORJA?*")) { byte[] o = ("FORJA!" + port + "|" + game).getBytes("UTF-8"); u.send(new DatagramPacket(o, o.length, pk.getAddress(), pk.getPort())); } } catch (Throwable t) { } }
      } }).start(); } catch (Throwable t) { }
    return "{\"ok\":true,\"port\":" + port + ",\"id\":0,\"ips\":" + ips() + "}";
  }

  void onClient(final Socket c) throws Exception {
    final OutputStream o = c.getOutputStream();
    if (clients.size() + 1 >= maxP) { write(o, "{\"t\":\"full\"}"); c.close(); return; }
    final int id; synchronized (this) { id = nextId++; }
    JSONArray pl = new JSONArray(); pl.put(0); synchronized (clients) { for (Integer k : clients.keySet()) pl.put(k); } pl.put(id);
    clients.put(id, c); outs.put(id, o);
    write(o, "{\"t\":\"hello\",\"id\":" + id + ",\"host\":0,\"players\":" + pl + "}");
    relay("{\"t\":\"join\",\"id\":" + id + "}", id); emit("{\"t\":\"join\",\"id\":" + id + "}");
    new Thread(new Runnable() { public void run() {
      try { BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8")); String l;
        while ((l = in.readLine()) != null) { if (l.length() == 0) continue;
          try { JSONObject j = new JSONObject(l); j.put("from", id); String s = j.toString();
            if (j.has("to")) { int to = j.getInt("to"); if (to == 0) emit(s); else write(outs.get(to), s); continue; }
            emit(s); relay(s, id); } catch (Throwable t) { } }
      } catch (Throwable t) { }
      if (clients.remove(id) != null) { outs.remove(id); relay("{\"t\":\"leave\",\"id\":" + id + "}", -1); emit("{\"t\":\"leave\",\"id\":" + id + "}"); }
    } }).start();
  }

  String find(int p) {
    DatagramSocket u = null;
    try { multicast(true); u = new DatagramSocket(); u.setBroadcast(true); u.setSoTimeout(300); byte[] q = ("FORJA?" + p).getBytes("UTF-8"); byte[] b = new byte[256];
      for (int n = 0; n < 7; n++) { for (InetAddress a : bcasts()) try { u.send(new DatagramPacket(q, q.length, a, DISC)); } catch (Throwable t) { }
        long end = System.currentTimeMillis() + 300;
        while (System.currentTimeMillis() < end) { try { DatagramPacket pk = new DatagramPacket(b, b.length); u.receive(pk); String t = new String(pk.getData(), 0, pk.getLength(), "UTF-8");
          if (t.startsWith("FORJA!" + p + "|") || t.equals("FORJA!" + p)) return pk.getAddress().getHostAddress(); } catch (Throwable t) { break; } } }
    } catch (Throwable t) { } finally { if (u != null) u.close(); if (!isHost) multicast(false); }
    return null;
  }

  @JavascriptInterface public void join(final int rid, final String addr0) {
    close();
    new Thread(new Runnable() { public void run() { emit("{\"t\":\"_res\",\"rid\":" + rid + ",\"r\":" + doJoin(addr0) + "}"); } }).start();
  }
  String doJoin(String addr) {
    addr = addr == null ? "" : addr.trim(); String ip = null; int p = 0;
    try { int k = addr.lastIndexOf(':'); if (k > 0) { ip = addr.substring(0, k).replace("[", "").replace("]", ""); p = Integer.parseInt(addr.substring(k + 1).trim()); } else p = Integer.parseInt(addr.replaceAll("\\D", "")); } catch (Throwable t) { }
    if (p <= 0 || p > 65535) return "{\"error\":\"Escribe el puerto (o IP:puerto)\"}";
    if (ip == null) ip = find(p);
    if (ip == null) ip = "127.0.0.1";
    Socket c = new Socket();
    try { c.connect(new InetSocketAddress(ip, p), 3000); c.setTcpNoDelay(true); }
    catch (Throwable t) { return "{\"error\":\"No se encontró ninguna partida con el puerto " + p + ". Si está en otra red, escribe IP:puerto.\"}"; }
    try {
      final BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
      c.setSoTimeout(4000); String first = in.readLine(); c.setSoTimeout(0);
      if (first == null) { c.close(); return "{\"error\":\"Se cerró la conexión\"}"; }
      JSONObject h = new JSONObject(first);
      if ("full".equals(h.optString("t"))) { c.close(); return "{\"error\":\"La partida está llena\"}"; }
      conn = c; connOut = c.getOutputStream(); myId = h.getInt("id"); port = p;
      final Socket cc = c;
      new Thread(new Runnable() { public void run() {
        try { String l; while ((l = in.readLine()) != null) if (l.length() > 0) emit(l); } catch (Throwable t) { }
        if (conn == cc) { conn = null; connOut = null; emit("{\"t\":\"closed\"}"); }
      } }).start();
      return "{\"ok\":true,\"id\":" + myId + ",\"ip\":\"" + ip + "\",\"port\":" + p + ",\"players\":" + h.optJSONArray("players") + "}";
    } catch (Throwable t) { try { c.close(); } catch (Throwable e) { } return "{\"error\":\"El anfitrión no respondió\"}"; }
  }

  @JavascriptInterface public void send(String json) {
    if (isHost) {
      try { JSONObject j = new JSONObject(json); j.put("from", 0); String s = j.toString();
        if (j.has("to")) write(outs.get(j.getInt("to")), s); else relay(s, -1); } catch (Throwable t) { }
    } else write(connOut, json);
  }
  @JavascriptInterface public String info() {
    JSONArray pl = new JSONArray(); if (isHost) { pl.put(0); synchronized (clients) { for (Integer k : clients.keySet()) pl.put(k); } }
    return "{\"isHost\":" + isHost + ",\"id\":" + myId + ",\"port\":" + port + ",\"ips\":" + ips() + ",\"players\":" + (isHost ? pl.toString() : "null") + "}";
  }
}
