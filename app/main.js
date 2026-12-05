const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const fs = require('fs');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 880, minWidth: 1000, minHeight: 640,
    backgroundColor: '#17181f', title: 'Forja 2D', icon: path.join(__dirname, 'logo.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
}
require('./net_main').install(ipcMain);   // multijugador
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

ipcMain.handle('save', async (e, { content, defaultPath, filters, filePath }) => {
  let fp = filePath;
  if (!fp) {
    const r = await dialog.showSaveDialog({ defaultPath, filters });
    if (r.canceled || !r.filePath) return null;
    fp = r.filePath;
  }
  if (content instanceof Uint8Array) fs.writeFileSync(fp, Buffer.from(content)); else fs.writeFileSync(fp, content, 'utf8');
  return fp;
});
ipcMain.handle('open', async (e, { filters }) => {
  const r = await dialog.showOpenDialog({ filters, properties: ['openFile'] });
  if (r.canceled || !r.filePaths.length) return null;
  const fp = r.filePaths[0];
  return { filePath: fp, content: fs.readFileSync(fp, 'utf8') };
});


// ---------- carpetas de los proyectos (Documentos/Forja 2D/<nombre>) ----------
const CFG = () => path.join(app.getPath('userData'), 'forja_config.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(CFG(), 'utf8')); } catch (e) { return {}; } }
function projBase() { return readCfg().base || path.join(app.getPath('documents'), 'Forja 2D'); }
const PROJ_FILE = 'proyecto.forja';
const isProjDir = (d) => typeof d === 'string' && path.isAbsolute(d) && fs.existsSync(path.join(d, PROJ_FILE));
ipcMain.handle('proj-base', () => projBase());
ipcMain.handle('proj-set-base', async () => {
  const r = await dialog.showOpenDialog({ title: 'Carpeta para los proyectos de Forja 2D', defaultPath: projBase(), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  const c = readCfg(); c.base = r.filePaths[0]; fs.mkdirSync(path.dirname(CFG()), { recursive: true }); fs.writeFileSync(CFG(), JSON.stringify(c, null, 2));
  return c.base;
});
ipcMain.handle('proj-write', (e, { dir, name, json, image }) => {
  let d = dir;
  if (!d || !(fs.existsSync(d))) {
    // carpeta nueva con el nombre del juego (sin caracteres que Windows no acepta)
    const base = projBase(); fs.mkdirSync(base, { recursive: true });
    const safe = (String(name || 'Mi juego').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/[. ]+$/, '').trim() || 'Mi juego').slice(0, 60);
    d = path.join(base, safe); let n = 2;
    while (fs.existsSync(d) && !isProjDir(d)) d = path.join(base, safe + ' (' + (n++) + ')');
    if (isProjDir(d) && !dir) { while (fs.existsSync(d)) d = path.join(base, safe + ' (' + (n++) + ')'); }
    fs.mkdirSync(d, { recursive: true });
  }
  fs.writeFileSync(path.join(d, PROJ_FILE), json, 'utf8');
  const m = /^data:image\/(png|jpeg);base64,(.*)$/.exec(image || '');
  if (m) fs.writeFileSync(path.join(d, 'portada.' + (m[1] === 'png' ? 'png' : 'jpg')), Buffer.from(m[2], 'base64'));
  const leeme = path.join(d, 'LEEME.txt');
  if (!fs.existsSync(leeme)) fs.writeFileSync(leeme, 'Proyecto de Forja 2D\r\n\r\n' + PROJ_FILE + ': el juego completo (se puede abrir con Forja 2D > Agregar > Agregar desde una carpeta, o Importar archivo .forja).\r\nportada: la imagen que sale en la lista de proyectos.\r\n', 'utf8');
  return d;
});
ipcMain.handle('proj-open-folder', (e, dir) => { if (isProjDir(dir)) shell.openPath(dir); });
ipcMain.handle('proj-trash', async (e, dir) => { if (isProjDir(dir)) { try { await shell.trashItem(dir); } catch (err) { } } });
ipcMain.handle('proj-pick-folder', async () => {
  const r = await dialog.showOpenDialog({ title: 'Carpeta de un proyecto de Forja 2D', defaultPath: projBase(), properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  const d = r.filePaths[0];
  if (!isProjDir(d)) { dialog.showMessageBox({ type: 'warning', message: 'Esa carpeta no tiene un ' + PROJ_FILE }); return null; }
  return { dir: d, content: fs.readFileSync(path.join(d, PROJ_FILE), 'utf8') };
});

// ---------- Exportar juego a Windows (.exe) ----------
const GAME_MAIN = `const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
// menos procesos: la GPU, la red y el audio van dentro del proceso principal
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');   // usar la tarjeta gráfica aunque Chrome la tenga en su lista negra (shaders rápidos)
app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2,NetworkServiceInProcess');
app.commandLine.appendSwitch('disable-features', 'AudioServiceOutOfProcess,StorageServiceOutOfProcess,SpareRendererForSitePerProcess,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(() => {
  const pkg = require('./package.json');
  const ic = path.join(__dirname, 'icon.png');
  require('./net_main').install(ipcMain);   // multijugador
  const w = new BrowserWindow({ width: 1280, height: 720, backgroundColor: '#000000', title: pkg.productName || 'Juego', autoHideMenuBar: true, icon: require('fs').existsSync(ic) ? ic : undefined, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  Menu.setApplicationMenu(null);
  w.loadFile(path.join(__dirname, 'index.html'));
  // si alguien cierra un proceso desde el Administrador de tareas, el juego se cierra entero (nunca se queda sin imágenes)
  w.webContents.on('render-process-gone', () => app.exit(0));
  app.on('child-process-gone', (e, d) => { if (d && d.reason !== 'clean-exit') app.exit(0); });
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && (i.key === 'F11' || (i.alt && i.key === 'Enter'))) { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); }
  });
  if (pkg.fullscreen) w.setFullScreen(true);
});
app.on('window-all-closed', () => app.quit());
`;
// .exe nativo: el reproductor en C++ + el juego pegado al final del archivo (un solo .exe, un solo proceso)
ipcMain.handle('exportNative', async (e, { name, ico, pack }) => {
  const safe = (String(name || 'Juego').replace(/[\\/:*?"<>|]/g, '').trim() || 'Juego').slice(0, 60);
  const r = await dialog.showSaveDialog({ title: 'Guardar el juego', defaultPath: safe + '.exe', filters: [{ name: 'Programa de Windows', extensions: ['exe'] }] });
  if (r.canceled || !r.filePath) return null;
  const J = Buffer.from(fs.readFileSync(path.join(__dirname, 'jugador.exe')));
  if (ico) for (const sz of [16, 32, 48, 64, 128, 256]) { const px = ico[sz]; if (!px) continue; const hdr = Buffer.alloc(16); hdr.writeUInt32LE(40, 0); hdr.writeInt32LE(sz, 4); hdr.writeInt32LE(sz * 2, 8); hdr.writeUInt16LE(1, 12); hdr.writeUInt16LE(32, 14);
    const at = J.indexOf(hdr); if (at >= 0 && px.length === sz * sz * 4) Buffer.from(px).copy(J, at + 40); }
  const data = Buffer.from(pack), tail = Buffer.alloc(16); tail.writeBigUInt64LE(BigInt(data.length), 0); tail.write('FORJPAK1', 8, 'latin1');
  let out = r.filePath; if (!/\.exe$/i.test(out)) out += '.exe';
  fs.writeFileSync(out, Buffer.concat([J, data, tail]));
  shell.showItemInFolder(out);
  return out;
});

ipcMain.handle('exportExe', async (e, { name, html, fullscreen, ico, png }) => {
  const r = await dialog.showOpenDialog({ title: 'Elige la carpeta donde se creará el juego', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  const safe = (String(name || 'Juego').replace(/[\\/:*?"<>|]/g, '').trim() || 'Juego').slice(0, 60);
  const base = path.dirname(process.execPath);
  let outDir = path.join(r.filePaths[0], safe), i = 2;
  while (fs.existsSync(outDir)) outDir = path.join(r.filePaths[0], safe + ' (' + (i++) + ')');
  // carpeta como GameMaker:  Juego.exe  +  LEEME.txt  +  datos/
  const win = process.platform === 'win32', mac = process.platform === 'darwin';
  const dataDir = mac ? outDir : path.join(outDir, 'datos');
  const skip = [path.join(base, 'resources', 'app'), path.join(base, 'resources', 'app.asar'), path.join(base, 'resources', 'app.asar.unpacked'), path.join(base, 'resources', 'app-update.yml')];
  fs.cpSync(base, dataDir, {
    recursive: true,
    filter: (src) => !skip.some(s => src === s || src.startsWith(s + path.sep)) && !/LEEME|Uninstall/i.test(path.basename(src))
  });
  const exeName = path.basename(process.execPath);
  const ext = path.extname(exeName);
  fs.renameSync(path.join(dataDir, exeName), path.join(dataDir, safe + ext));
  const appDir = path.join(dataDir, 'resources', 'app');
  fs.mkdirSync(appDir, { recursive: true });
  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({ name: 'juego', productName: safe, version: '1.0.0', main: 'main.js', fullscreen: !!fullscreen }));
  fs.writeFileSync(path.join(appDir, 'main.js'), GAME_MAIN);
  fs.copyFileSync(path.join(__dirname, 'net_main.js'), path.join(appDir, 'net_main.js'));
  fs.writeFileSync(path.join(appDir, 'preload.js'), "const { contextBridge, ipcRenderer } = require('electron');\ncontextBridge.exposeInMainWorld('api', { net: { host: (a) => ipcRenderer.invoke('net-host', a), join: (a) => ipcRenderer.invoke('net-join', a), info: () => ipcRenderer.invoke('net-info'), send: (o) => ipcRenderer.send('net-send', o), close: () => ipcRenderer.send('net-close'), on: (cb) => { ipcRenderer.removeAllListeners('net-ev'); ipcRenderer.on('net-ev', (e, o) => cb(o)); } } });\n");
  fs.writeFileSync(path.join(appDir, 'index.html'), html, 'utf8');
  if (png) fs.writeFileSync(path.join(appDir, 'icon.png'), Buffer.from(png));
  let mainFile = path.join(dataDir, safe + ext);
  if (win) {
    // el icono del juego se escribe dentro del lanzador (sus iconos 16…256 px tienen tamaño fijo)
    const L = Buffer.from(fs.readFileSync(path.join(__dirname, 'lanzador.exe')));
    if (ico) for (const sz of [16, 32, 48, 64, 128, 256]) { const px = ico[sz]; if (!px) continue; const hdr = Buffer.alloc(16); hdr.writeUInt32LE(40, 0); hdr.writeInt32LE(sz, 4); hdr.writeInt32LE(sz * 2, 8); hdr.writeUInt16LE(1, 12); hdr.writeUInt16LE(32, 14);
      const at = L.indexOf(hdr); if (at >= 0 && px.length === sz * sz * 4) Buffer.from(px).copy(L, at + 40); }
    fs.writeFileSync(path.join(outDir, safe + '.exe'), L); mainFile = path.join(outDir, safe + '.exe');
  }
  else if (!mac) { const sh = path.join(outDir, safe); fs.writeFileSync(sh, '#!/bin/sh\ncd "$(dirname "$0")/datos" && exec "./' + safe + '" "$@"\n'); fs.chmodSync(sh, 0o755); mainFile = sh; }
  fs.writeFileSync(path.join(outDir, 'LEEME.txt'), safe + '\r\n' + '='.repeat(safe.length) + '\r\n\r\nPara jugar abre "' + path.basename(mainFile) + '".\r\n' + (mac ? '' : 'No borres ni muevas la carpeta "datos": ahí está el juego.\r\n') + '\r\nControles: flechas o WASD para moverte, Espacio para saltar, X para atacar/disparar, E para interactuar.\r\nF11 o Alt+Enter: pantalla completa. Esc: salir.\r\n\r\nHecho con Forja 2D.\r\n', 'utf8');
  shell.showItemInFolder(mainFile);
  return outDir;
});
