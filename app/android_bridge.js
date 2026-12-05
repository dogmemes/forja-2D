// Puente con la app de Android (solo actúa dentro del WebView de Forja 2D para Android)
(function () {
  if (!window.AndroidBridge) return;
  window.isAndroidApp = true;
  const b64 = (u8) => { let s = ''; const C = 0x8000; for (let i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); };
  const toBytes = (c) => typeof c === 'string' ? new TextEncoder().encode(c) : (c instanceof Uint8Array ? c : new Uint8Array(c));
  const mimes = { html: 'text/html', zip: 'application/zip', forja: 'application/json', json: 'application/json', apk: 'application/vnd.android.package-archive', png: 'image/png' };
  // saveFile() del editor usa window.api.save: aquí abre «Guardar como…» de Android
  window.api = {
    save: async ({ content, defaultPath }) => {
      const ext = String(defaultPath || '').split('.').pop().toLowerCase();
      AndroidBridge.saveFile(defaultPath || 'archivo', b64(toBytes(content)), mimes[ext] || 'application/octet-stream');
      return defaultPath;
    }
  };
})();
