// Multijugador por red local (o por internet abriendo el puerto): un jugador "crea partida" y abre un puerto,
// los demás se unen escribiendo ese puerto (en la misma red Wi-Fi se encuentra solo) o "IP:puerto".
// Protocolo propio: TCP con un mensaje JSON por línea. El anfitrión reenvía todo a todos (estrella).
// Descubrimiento: UDP 47777, "FORJA?puerto" -> el anfitrión con ese puerto contesta "FORJA!puerto".
const net = require('net'), dgram = require('dgram'), os = require('os');
const DISC = 47777;

function ips() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' || i.family === 4) if (!i.internal) out.push(i.address);
  return out;
}
function bcasts() {
  const out = ['255.255.255.255'];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if ((i.family === 'IPv4' || i.family === 4) && !i.internal && i.netmask) {
    const a = i.address.split('.').map(Number), m = i.netmask.split('.').map(Number); out.push(a.map((x, k) => (x & m[k]) | (~m[k] & 255)).join('.'));
  }
  return [...new Set(out)];
}
function lines(sock, cb) {
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); if (l) { try { cb(JSON.parse(l)); } catch (e) { } } } if (buf.length > 4e6) buf = ''; });
}
const wr = (s, o) => { try { s.write(JSON.stringify(o) + '\n'); } catch (e) { } };

function NetSession(emit) {
  let server = null, udp = null, conn = null, clients = new Map(), nextId = 1, myId = -1, port = 0, isHost = false;
  function close() {
    try { if (server) server.close(); } catch (e) { } try { if (udp) udp.close(); } catch (e) { } try { if (conn) conn.destroy(); } catch (e) { }
    for (const c of clients.values()) try { c.destroy(); } catch (e) { }
    server = udp = conn = null; clients = new Map(); myId = -1; isHost = false; port = 0;
  }
  function relay(o, except) { for (const [id, c] of clients) if (id !== except) wr(c, o); }
  function host(want, game, max) {
    close(); max = Math.max(2, Math.min(16, Number(max) || 8));
    return new Promise((res) => {
      let tries = 0;
      const tryListen = () => {
        const p = want && tries === 0 ? Number(want) : 20000 + Math.floor(Math.random() * 40000);
        const s = net.createServer((c) => {
          c.setNoDelay(true);
          if (clients.size + 1 >= max) { wr(c, { t: 'full' }); c.end(); return; }
          const id = nextId++; clients.set(id, c);
          wr(c, { t: 'hello', id, host: 0, players: [0, ...clients.keys()] });
          relay({ t: 'join', id }, id); emit({ t: 'join', id });
          lines(c, (o) => { o.from = id; if (o.to != null) { if (o.to === 0) emit(o); else { const d = clients.get(o.to); if (d) wr(d, o); } return; } emit(o); relay(o, id); });
          const bye = () => { if (!clients.has(id)) return; clients.delete(id); relay({ t: 'leave', id }); emit({ t: 'leave', id }); };
          c.on('close', bye); c.on('error', bye);
        });
        s.on('error', () => { if (++tries < 12) tryListen(); else res({ error: 'No se pudo abrir ningún puerto' }); });
        s.listen(p, '0.0.0.0', () => {
          server = s; port = p; isHost = true; myId = 0;
          try {
            udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
            udp.on('message', (m, r) => { const t = String(m); if (t === 'FORJA?' + port || t === 'FORJA?*') { const b = Buffer.from('FORJA!' + port + '|' + (game || '')); udp.send(b, 0, b.length, r.port, r.address); } });
            udp.on('error', () => { });
            udp.bind(DISC);
          } catch (e) { }
          res({ ok: true, port, ips: ips(), id: 0 });
        });
      };
      tryListen();
    });
  }
  function find(p, ms) {
    return new Promise((res) => {
      const u = dgram.createSocket({ type: 'udp4', reuseAddr: true }); let done = false;
      const end = (v) => { if (done) return; done = true; try { u.close(); } catch (e) { } res(v); };
      u.on('message', (m, r) => { const t = String(m); if (t.startsWith('FORJA!' + p + '|') || t === 'FORJA!' + p) end(r.address); });
      u.on('error', () => end(null));
      u.bind(0, () => { try { u.setBroadcast(true); } catch (e) { } const b = Buffer.from('FORJA?' + p); let n = 0;
        const send = () => { for (const a of bcasts()) try { u.send(b, 0, b.length, DISC, a); } catch (e) { } try { u.send(b, 0, b.length, DISC, '127.0.0.1'); } catch (e) { } if (++n < 6 && !done) setTimeout(send, 250); };
        send(); });
      setTimeout(() => end(null), ms || 2000);
    });
  }
  function connectTo(ip, p) {
    return new Promise((res) => {
      const c = net.connect({ host: ip, port: p }); let ok = false;
      const to = setTimeout(() => { if (!ok) { c.destroy(); res(null); } }, 3000);
      c.on('connect', () => { ok = true; clearTimeout(to); c.setNoDelay(true); res(c); });
      c.on('error', () => { clearTimeout(to); if (!ok) res(null); });
    });
  }
  async function join(addr) {
    close();
    addr = String(addr || '').trim();
    let ip = null, p = 0;
    const m = addr.match(/^\[?([^\]]+?)\]?:(\d+)$/);
    if (m) { ip = m[1]; p = Number(m[2]); } else p = Number(addr.replace(/\D/g, ''));
    if (!(p > 0 && p < 65536)) return { error: 'Escribe el puerto (o IP:puerto)' };
    if (!ip) ip = await find(p);
    if (!ip) { const c = await connectTo('127.0.0.1', p); if (c) return attach(c, '127.0.0.1', p); return { error: 'No se encontró ninguna partida con el puerto ' + p + ' en tu red. Si está en otra red, escribe IP:puerto.' }; }
    const c = await connectTo(ip, p);
    if (!c) return { error: 'No se pudo conectar a ' + ip + ':' + p };
    return attach(c, ip, p);
  }
  function attach(c, ip, p) {
    return new Promise((res) => {
      conn = c; port = p; let got = false;
      lines(c, (o) => {
        if (o.t === 'hello') { myId = o.id; got = true; res({ ok: true, id: o.id, ip, port: p, players: o.players }); return; }
        if (o.t === 'full') { got = true; res({ error: 'La partida está llena' }); return; }
        emit(o);
      });
      c.on('close', () => { if (!got) res({ error: 'Se cerró la conexión' }); if (conn === c) { conn = null; emit({ t: 'closed' }); } });
      c.on('error', () => { });
      setTimeout(() => { if (!got) res({ error: 'El anfitrión no respondió' }); }, 4000);
    });
  }
  function send(o) {
    if (isHost) { o.from = 0; if (o.to != null) { const d = clients.get(o.to); if (d) wr(d, o); } else relay(o); }
    else if (conn) wr(conn, o);
  }
  return { host, join, send, close, info: () => ({ isHost, id: myId, port, ips: ips(), players: isHost ? [0, ...clients.keys()] : null }) };
}

// conecta la sesión con una ventana (editor o juego exportado)
function install(ipcMain) {
  const sessions = new Map();
  const get = (wc) => { let s = sessions.get(wc.id); if (!s) { s = NetSession((o) => { try { if (!wc.isDestroyed()) wc.send('net-ev', o); } catch (e) { } }); sessions.set(wc.id, s); wc.once('destroyed', () => { s.close(); sessions.delete(wc.id); }); } return s; };
  ipcMain.handle('net-host', (e, a) => get(e.sender).host(a && a.port, a && a.game, a && a.max));
  ipcMain.handle('net-join', (e, a) => get(e.sender).join(a && a.addr));
  ipcMain.handle('net-info', (e) => get(e.sender).info());
  ipcMain.on('net-send', (e, o) => get(e.sender).send(o));
  ipcMain.on('net-close', (e) => get(e.sender).close());
}
module.exports = { install, NetSession };
