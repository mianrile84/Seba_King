// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('sk', {
  inv,
  ignore: v => ipcRenderer.send('win:ignore', v),
  moveBy: (x, y) => ipcRenderer.send('win:moveBy', x, y),
  resizeBy: (x, y) => ipcRenderer.send('win:resizeBy', x, y),
  grab: k => ipcRenderer.send('win:grab', k),
  release: () => ipcRenderer.send('win:release'),
  on: (c, f) => ipcRenderer.on(c, (e, d) => f(d)),
  pathOf: file => { try { return webUtils.getPathForFile(file); } catch (e) { return file.path || ''; } },
});
