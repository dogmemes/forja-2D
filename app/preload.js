const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('api', {
  // tamaño de la interfaz (Apariencia): zoom de Chromium, que mantiene bien los clics y el lienzo
  setZoom: (f) => webFrame.setZoomFactor(Math.max(0.5, Math.min(2, +f || 1))),
  save: (o) => ipcRenderer.invoke('save', o),
  open: (o) => ipcRenderer.invoke('open', o),
  exportExe: (o) => ipcRenderer.invoke('exportExe', o),
  exportNative: (o) => ipcRenderer.invoke('exportNative', o),
  // carpetas de los proyectos (hub.js)
  proj: { base: () => ipcRenderer.invoke('proj-base'), setBase: () => ipcRenderer.invoke('proj-set-base'), write: (o) => ipcRenderer.invoke('proj-write', o),
    openFolder: (d) => ipcRenderer.invoke('proj-open-folder', d), trash: (d) => ipcRenderer.invoke('proj-trash', d), pickFolder: () => ipcRenderer.invoke('proj-pick-folder') },
  // multijugador (net_main.js)
  net: { host: (a) => ipcRenderer.invoke('net-host', a), join: (a) => ipcRenderer.invoke('net-join', a), info: () => ipcRenderer.invoke('net-info'),
    send: (o) => ipcRenderer.send('net-send', o), close: () => ipcRenderer.send('net-close'), on: (cb) => { ipcRenderer.removeAllListeners('net-ev'); ipcRenderer.on('net-ev', (e, o) => cb(o)); } }
});
