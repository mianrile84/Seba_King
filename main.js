// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Seba & King — reproductor de música y video. Un complemento de Corto Suite.
// Un producto de the empire · concepto: Miguel Rincón · desarrollo: the empire Labs.
const { app, BrowserWindow, ipcMain, dialog, screen, shell, net, nativeImage, Menu, session } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const media = require('./lib/media');
const online = require('./lib/online');
const library = require('./lib/library');
const tags = require('./lib/tags');
const radio = require('./lib/radio');
const tvLib = require('./lib/tv');
const vodLib = require('./lib/vod');
const art = require('./lib/art');
const cast = require('./lib/cast');

app.setAppUserModelId('theempire.SebaYKing');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
Menu.setApplicationMenu(null);

const OVF = 0;                // Seba y King van dentro de la ventana (sin desbordarse)
let MINI = { w: 176, h: 124 }; // forma flotante (sin ventana): la escena de Seba y King; su tamaño lo pide la pantalla según sea tele o radio
const isWin = process.platform === 'win32';
let win = null, pending = [], ready = false;
let mode = 'tercio', prevMode = 'tercio', floatBounds = null;

// ---------- un solo programa abierto ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }
else {
  // Windows abre un proceso por archivo cuando se eligen varios: se juntan en un solo lote
  let batch = null, batchT = null;
  app.on('second-instance', (e, argv) => {
    const a = parseArgs(argv.slice(1));
    if (a.files.length) {
      if (!batch) batch = { files: [], add: a.add };
      batch.files.push(...a.files); batch.add = batch.add && a.add;
      clearTimeout(batchT); batchT = setTimeout(() => { const b = batch; batch = null; b.files.sort((x, y) => x.localeCompare(y, 'es', { numeric: true })); deliver(b); }, 450);
    }
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
  });
}
function parseArgs(argv) {
  const files = [], out = { files, add: false };
  for (const x of argv) {
    if (!x || x === '.') continue;
    if (x === '--agregar' || x === '/agregar') { out.add = true; continue; }
    if (x.startsWith('-')) continue;
    if (/electron(\.exe)?$|main\.js$|app\.asar$/i.test(x) || x === process.execPath) continue;
    try { if (fs.existsSync(x)) files.push(path.resolve(x)); } catch (e) {}
  }
  return out;
}
function deliver(a) { if (ready && win) win.webContents.send('open-files', a); else pending.push(a); }

// ---------- ajustes ----------
const dataDir = () => app.getPath('userData');
let settings = {};
const DEFAULTS = { theme: 'sumi', volume: 0.85, muted: false, online: true, onTop: true, mode: 'tercio', view: 'letra', shuffle: false, repeat: 'off', subSize: 'm', queue: [], index: 0, positions: {}, history: {}, lyricOffset: {}, prefs: {}, firstRun: true, intro: true, channel: null,
  // 1.3
  crossfade: 0, gaplessAlbum: true, rgMode: 'track', rgPre: 0, rgClip: true, rgAuto: false, tv: true, tvExtra: true, tvs: [], tvSrc: 'co', tvSources: [], radio: true, radioPresets: true, presetUrls: {}, radioBrowser: true, cast: true, radios: [], smart: null, historyLog: [] };
function loadSettings() { try { settings = Object.assign({}, DEFAULTS, JSON.parse(fs.readFileSync(path.join(dataDir(), 'ajustes.json'), 'utf8'))); } catch (e) { settings = Object.assign({}, DEFAULTS); } }
let saveT = null;
function saveSettings() { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(path.join(dataDir(), 'ajustes.json'), JSON.stringify(settings)); } catch (e) {} }, 400); }

// ---------- ventana ----------
function display() { return win ? screen.getDisplayMatching(win.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); }
function boundsFor(m) {
  const d = display(), w = d.workArea;
  if (m === 'completa') return d.bounds;
  if (m === 'mini') {
    if (settings.miniSize && settings.miniSize.w) MINI = settings.miniSize;
    const mp = settings.miniPos;
    if (mp) {
      // se guarda la esquina de abajo a la derecha: cambie el tamaño (tele o radio) quedan en el mismo sitio
      const r = mp.x + (mp.w || MINI.w), b = mp.y + (mp.h || MINI.h);
      const dd = screen.getDisplayNearestPoint({ x: Math.round(r - 20), y: Math.round(b - 20) }).workArea;
      const x = Math.round(Math.min(Math.max(r - MINI.w, dd.x), dd.x + dd.width - MINI.w));
      const y = Math.round(Math.min(Math.max(b - MINI.h, dd.y), dd.y + dd.height - MINI.h));
      return { x, y, width: MINI.w, height: MINI.h };
    }
    return { x: w.x + w.width - MINI.w - 24, y: w.y + w.height - MINI.h - 16, width: MINI.w, height: MINI.h };
  }
  if (m === 'flotante') {
    const fb = floatBounds || settings.floatBounds;
    if (fb && screen.getAllDisplays().some(x => fb.x + 100 > x.bounds.x && fb.x < x.bounds.x + x.bounds.width && fb.y + 40 > x.bounds.y && fb.y < x.bounds.y + x.bounds.height)) return fb;
    const W = 560 + OVF, H = Math.min(820, w.height - 80);
    return { x: Math.round(w.x + w.width - W - 60), y: Math.round(w.y + (w.height - H) / 2), width: W, height: H };
  }
  if (m === 'max') return { x: w.x, y: w.y, width: w.width, height: w.height }; // 1.7.2: el programa ocupa toda la pantalla
  const frac = m === 'mitad' ? 1 / 2 : m === 'ancha' ? 2 / 3 : 1 / 3;
  const pw = Math.max(400, Math.round(w.width * frac));
  return { x: w.x + w.width - pw - OVF, y: w.y, width: pw + OVF, height: w.height };
}
// «Siempre encima» de verdad en Windows: además de Electron, se le pide directo a Windows
// (en ventanas transparentes sin marco, quitar el «encima» a veces no llega).
let setWindowPos = null, keyState = null;
if (isWin) { try { const koffi = require('koffi'); const u32 = koffi.load('user32.dll'); setWindowPos = u32.func('__stdcall', 'SetWindowPos', 'bool', ['intptr', 'intptr', 'int', 'int', 'int', 'int', 'uint']); keyState = u32.func('__stdcall', 'GetAsyncKeyState', 'short', ['int']); } catch (e) { setWindowPos = null; } }
function setTop(flag, level) {
  if (!win) return;
  win.setAlwaysOnTop(!!flag, level || 'floating');
  if (setWindowPos) {
    try {
      const h = win.getNativeWindowHandle(); const hwnd = h.length >= 8 ? h.readBigUInt64LE(0) : BigInt(h.readUInt32LE(0));
      // HWND_TOPMOST = -1, HWND_NOTOPMOST = -2; sin mover, sin cambiar tamaño, sin robar el foco
      setWindowPos(hwnd, flag ? -1 : -2, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
      // se repite un instante después, por si algo lo vuelve a subir
      if (!flag) setTimeout(() => { try { win && !win.isAlwaysOnTop() && setWindowPos(hwnd, -2, 0, 0, 0, 0, 0x0013); } catch (e) {} }, 120);
    } catch (e) {}
  }
}
const ANCLADOS = ['tercio', 'mitad', 'ancha', 'max'];
function applyMode(m) {
  if (!win) return;
  if ((m === 'completa' || m === 'mini') && mode !== 'completa' && mode !== 'mini') prevMode = mode;
  if (mode === 'flotante' && m !== 'flotante') floatBounds = win.getBounds();
  // 1.7.1: al pasar a flotante desde tercio / media / dos tercios, conserva el tamaño (y la vista de dos bloques)
  let nb = null;
  if (m === 'flotante' && ANCLADOS.includes(mode)) { const b = win.getBounds(); nb = { x: b.x + 24, y: b.y + 24, width: Math.max(360, b.width - 48), height: Math.max(260, b.height - 48) }; floatBounds = nb; settings.floatBounds = nb; }
  mode = m;
  if (m !== 'completa' && m !== 'mini') { settings.mode = m; saveSettings(); }
  win.setBounds(nb || boundsFor(m), false);
  if (m === 'completa') setTop(true, 'screen-saver');
  else if (m === 'mini') setTop(settings.miniOnTop !== false);
  else setTop(!!settings.onTop);
  win.webContents.send('mode', { mode: m, ovf: m === 'completa' ? 0 : OVF });
}

function createWindow() {
  mode = settings.mode === 'completa' ? 'tercio' : (settings.mode || 'tercio');
  win = new BrowserWindow({
    ...boundsFor(mode), frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, maximizable: false, fullscreenable: false, show: false, title: 'Seba & King',
    icon: path.join(__dirname, 'renderer', 'img', isWin ? 'sebaking.ico' : 'seba.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false, spellcheck: false },
  });
  setTop(!!settings.onTop);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { t: settings.theme === 'washi' ? 'washi' : 'sumi' } });
  win.once('ready-to-show', () => { win.show(); });
  win.webContents.on('did-finish-load', () => { win.webContents.send('mode', { mode, ovf: OVF }); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('closed', () => { win = null; });
  if (process.env.SK_AUTOTEST && fs.existsSync(path.join(__dirname, '..', 'test', 'hook.js'))) require(path.join(__dirname, '..', 'test', 'hook.js'))(win, app);
  screen.on('display-metrics-changed', () => { if (win && mode !== 'flotante' && mode !== 'mini') win.setBounds(boundsFor(mode)); });
  screen.on('display-removed', () => { if (win) win.setBounds(boundsFor(mode)); });
}

// ---------- archivos ----------
function naturalSort(a, b) { return a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }); }
async function expand(paths) {
  const out = [];
  for (const p of paths) {
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.isDirectory()) {
      const found = [];
      const walk = (d, depth) => {
        if (depth > 12) return;
        let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
        ents.sort((x, y) => naturalSort(x.name, y.name));
        for (const e of ents) {
          if (e.name.startsWith('.')) continue;
          const f = path.join(d, e.name);
          if (e.isDirectory()) walk(f, depth + 1);
          else { const k = media.kindByExt(f); if (k === 'audio' || k === 'video') found.push(f); }
        }
      };
      walk(p, 0); out.push(...found);
    } else {
      const k = media.kindByExt(p);
      if (k === 'list') out.push(...readPlaylist(p));
      else if (k) out.push(p);
      else if (['srt', 'ass', 'ssa', 'vtt', 'sub'].includes(media.ext(p))) out.push({ sub: p });
      else out.push(p); // FFmpeg decidirá
    }
  }
  return out;
}
function readPlaylist(f) {
  const dir = path.dirname(f), e = media.ext(f);
  let t = ''; try { t = media.readText(f); } catch (err) { return []; }
  let items = [];
  if (e === 'pls') items = t.split(/\r?\n/).map(l => /^File\d+=(.*)$/i.exec(l)).filter(Boolean).map(m => m[1].trim());
  else if (e === 'xspf') items = [...t.matchAll(/<location>(.*?)<\/location>/g)].map(m => decodeURIComponent(m[1].replace(/^file:\/\/\/?/, '')));
  else items = t.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  return items.map(x => x.replace(/^file:\/\/\/?/, '')).map(x => path.isAbsolute(x) ? x : path.join(dir, x)).filter(x => { try { return fs.statSync(x).isFile(); } catch (e) { return false; } });
}
function sidecarSubs(file) {
  if (/^https?:\/\//i.test(String(file))) return [];
  const dir = path.dirname(file), b = path.basename(file, path.extname(file)).toLowerCase();
  let ents = []; try { ents = fs.readdirSync(dir); } catch (e) {}
  const out = [];
  for (const n of ents) {
    const e = path.extname(n).slice(1).toLowerCase();
    if (!['srt', 'ass', 'ssa', 'vtt', 'sub', 'sbv', 'smi'].includes(e)) continue;
    const nb = n.toLowerCase();
    if (nb.startsWith(b)) { const extra = n.slice(b.length, n.length - e.length - 1).replace(/^[._ -]+/, ''); out.push({ path: path.join(dir, n), label: extra || 'externo', ext: e }); }
  }
  for (const sd of ['subs', 'subtitles', 'subtitulos', 'Subs']) {
    const d = path.join(dir, sd); let l = []; try { l = fs.readdirSync(d); } catch (e) { continue; }
    for (const n of l) { const e = path.extname(n).slice(1).toLowerCase(); if (['srt', 'ass', 'vtt'].includes(e) && n.toLowerCase().includes(b)) out.push({ path: path.join(d, n), label: n.slice(0, -e.length - 1), ext: e }); }
  }
  return out;
}
function cacheDir() { const d = path.join(dataDir(), 'cache'); fs.mkdirSync(d, { recursive: true }); return d; }
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 20);

// Portada local: incrustada, o cover.jpg/folder.jpg en la carpeta
async function localCover(p, kind) {
  const out = path.join(cacheDir(), 'portadas-locales');
  fs.mkdirSync(out, { recursive: true });
  const dir = path.dirname(p);
  if (kind === 'audio') {
    for (const n of ['cover.jpg', 'cover.png', 'folder.jpg', 'folder.png', 'front.jpg', 'album.jpg', 'Cover.jpg', 'Folder.jpg', 'AlbumArtSmall.jpg']) { const f = path.join(dir, n); if (fs.existsSync(f)) return f; }
  }
  let st; try { st = fs.statSync(p); } catch (e) { return null; }
  const f = path.join(out, hash(p + st.mtimeMs) + '.jpg');
  if (fs.existsSync(f)) return f;
  if (fs.existsSync(f + '.no')) return null;
  const info = await media.probe(p).catch(() => null);
  if (info && info.hasCover && await media.extractCover(p, f)) return f;
  if (kind === 'video' && info && info.kind === 'video' && await media.videoThumb(p, f, Math.min(90, (info.duration || 100) * 0.1))) return f;
  try { fs.writeFileSync(f + '.no', ''); } catch (e) {}
  return null;
}
function imgUrl(f) { return f ? `${mediaBase()}/img?p=${encodeURIComponent(f)}` : null; }
let mediaBaseStr = '';
function mediaBase() { return mediaBaseStr; }

// ---------- IPC ----------
function handlers() {
  const h = (n, f) => ipcMain.handle(n, async (e, ...a) => { try { return await f(...a); } catch (err) { return { error: err.message || String(err) }; } });
  h('settings:get', () => settings);
  h('settings:set', o => { Object.assign(settings, o); saveSettings(); if ('onTop' in o && win && mode !== 'completa' && mode !== 'mini') setTop(!!o.onTop); return true; });
  h('app:info', () => ({ version: app.getVersion(), platform: process.platform, engines: media.engines, dataDir: dataDir() }));
  h('ready', () => { ready = true; const p = pending.splice(0); return p; });

  h('win:mode', m => { applyMode(m); return m; });
  h('win:get', () => ({ mode, prevMode }));
  // 1.7.2: «Pantalla entera»: el programa toma toda la pantalla (la F sigue siendo solo para el video)
  h('win:toggleMax', () => { if (mode === 'max') applyMode(settings.preMax && settings.preMax !== 'max' ? settings.preMax : 'tercio'); else if (mode !== 'completa' && mode !== 'mini') { settings.preMax = mode; applyMode('max'); } return mode; });
  // 1.7.2: arte de una carpeta de la videoteca (poster.jpg, folder.jpg, cover.jpg…)
  h('lib:folderArt', dirs => {
    for (const d of [].concat(dirs || [])) {
      for (const n of ['poster', 'folder', 'cover', 'fanart', 'show', 'banner', 'Poster', 'Folder', 'Cover']) for (const e of ['.jpg', '.jpeg', '.png', '.webp']) { const f = path.join(d, n + e); try { if (fs.statSync(f).isFile()) return imgUrl(f); } catch (er) {} }
    }
    return null;
  });
  h('win:exitFull', () => { applyMode(prevMode || 'tercio'); return prevMode; });
  h('win:compact', sz => {
    // Modo compacto: ventana flotante pequeña con solo el reproductor
    if (mode !== 'flotante') applyMode('flotante');
    const w = display().workArea, W = Math.round(sz.w), H = Math.round(sz.h);
    floatBounds = { x: w.x + w.width - W - 24, y: w.y + w.height - H - 24, width: W, height: H };
    settings.floatBounds = floatBounds; saveSettings(); win.setBounds(floatBounds); return true;
  });
  h('win:restore', () => { applyMode(prevMode || settings.mode || 'tercio'); if (win) win.focus(); return prevMode; });
  h('win:min', () => { win && win.minimize(); });
  h('win:close', () => { cast.stop().catch(() => {}); media.stopAll(); online.save(); library.save(); try { fs.writeFileSync(path.join(dataDir(), 'ajustes.json'), JSON.stringify(settings)); } catch (e) {} app.quit(); });
  // Seba y King flotando: siempre encima o se pueden tapar con otras ventanas (se recuerda)
  h('win:miniTop', v => { settings.miniOnTop = !!v; saveSettings(); if (win && mode === 'mini') setTop(!!v); return settings.miniOnTop; });
  h('win:miniSize', s => {
    if (!s || !s.w || !s.h || (s.w === MINI.w && s.h === MINI.h)) return;
    MINI = { w: Math.round(s.w), h: Math.round(s.h) }; settings.miniSize = MINI;
    if (win && mode === 'mini') {
      const b = win.getBounds(), dd = screen.getDisplayMatching(b).workArea;
      const x = Math.round(Math.min(Math.max(b.x + b.width - MINI.w, dd.x), dd.x + dd.width - MINI.w));
      const y = Math.round(Math.min(Math.max(b.y + b.height - MINI.h, dd.y), dd.y + dd.height - MINI.h));
      win.setBounds({ x, y, width: MINI.w, height: MINI.h }); settings.miniPos = { x, y, w: MINI.w, h: MINI.h };
    }
    saveSettings();
  });
  ipcMain.on('win:ignore', (e, v) => { if (win) win.setIgnoreMouseEvents(!!v, { forward: true }); });
  ipcMain.on('win:moveBy', (e, dx, dy) => { if (!win || (mode !== 'flotante' && mode !== 'mini')) return; const b = win.getBounds(); win.setBounds({ ...b, x: b.x + dx, y: b.y + dy }); if (mode === 'mini') settings.miniPos = { x: b.x + dx, y: b.y + dy, w: b.width, h: b.height }; else { floatBounds = win.getBounds(); settings.floatBounds = floatBounds; } saveSettings(); });
  // 1.7.1: mover y cambiar el tamaño de verdad. El programa sigue al puntero (no depende de que lleguen
  // los movimientos del mouse a la ventana) hasta que se suelta el botón. Agarrar la ventana anclada la suelta.
  let grab = null;
  const endGrab = () => { if (!grab) return; clearInterval(grab.iv); grab = null; if (win && mode === 'flotante') { floatBounds = win.getBounds(); settings.floatBounds = floatBounds; saveSettings(); } };
  ipcMain.on('win:grab', (e, kind) => {
    if (!win || mode === 'mini' || mode === 'completa') return;
    endGrab();
    const c0 = screen.getCursorScreenPoint(), b0 = win.getBounds(), MINW = 360 + OVF, MINH = 260;
    let moved = false;
    const tick = () => {
      if (!win) return endGrab();
      if (keyState && !(keyState(0x01) & 0x8000)) return endGrab(); // botón izquierdo suelto (Windows)
      const c = screen.getCursorScreenPoint(), dx = c.x - c0.x, dy = c.y - c0.y;
      if (!moved) {
        if (Math.abs(dx) + Math.abs(dy) < 4) return; // un clic sin arrastrar no mueve ni suelta la ventana
        moved = true;
        if (ANCLADOS.includes(mode)) { mode = 'flotante'; settings.mode = 'flotante'; floatBounds = win.getBounds(); win.webContents.send('mode', { mode, ovf: OVF }); }
      }
      let { x, y, width, height } = b0;
      if (kind === 'move') { x += dx; y += dy; }
      else {
        if (kind.includes('e')) width = Math.max(MINW, b0.width + dx);
        if (kind.includes('s')) height = Math.max(MINH, b0.height + dy);
        if (kind.includes('w')) { width = Math.max(MINW, b0.width - dx); x = b0.x + b0.width - width; }
        if (kind.includes('n')) { height = Math.max(MINH, b0.height - dy); y = b0.y + b0.height - height; }
      }
      const cb = win.getBounds();
      if (cb.x !== x || cb.y !== y || cb.width !== width || cb.height !== height) win.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
    };
    grab = { iv: setInterval(tick, 8) };
  });
  ipcMain.on('win:release', () => endGrab());
  // Ensancha la ventana flotante para que quepan los dos bloques (sin salirse de la pantalla)
  h('win:ensureWidth', w => {
    if (!win || mode !== 'flotante') return false;
    const b = win.getBounds(), wa = screen.getDisplayMatching(b).workArea;
    if (b.width >= w) return true;
    const width = Math.min(w, wa.width), x = Math.max(wa.x, Math.min(b.x + b.width - width, wa.x + wa.width - width));
    const height = Math.max(b.height, Math.min(760, wa.height));
    win.setBounds({ x, y: Math.max(wa.y, Math.min(b.y, wa.y + wa.height - height)), width, height });
    floatBounds = win.getBounds(); settings.floatBounds = floatBounds; saveSettings(); return true;
  });
  ipcMain.on('win:resizeBy', (e, dx, dy) => { if (!win || mode !== 'flotante') return; const b = win.getBounds(); win.setBounds({ ...b, width: Math.max(300 + OVF, b.width + dx), height: Math.max(170, b.height + dy) }); floatBounds = win.getBounds(); settings.floatBounds = floatBounds; saveSettings(); });

  h('media:probe', p => media.probe(p));
  h('media:play', o => media.playUrl(o));
  h('media:sub', (p, n) => media.extractSub(p, n));
  h('media:subFile', p => media.convertSubFile(p));
  h('media:sidecar', p => sidecarSubs(p));
  h('media:lastError', () => media.lastError);
  h('files:expand', ps => expand(ps));
  h('files:open', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Abrir música o video', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Música, video y listas', extensions: [...media.AUDIO_EXT, ...media.VIDEO_EXT, ...media.LIST_EXT] }, { name: 'Todos los archivos', extensions: ['*'] }] });
    return r.canceled ? [] : expand(r.filePaths);
  });
  h('files:openSub', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Cargar subtítulos', properties: ['openFile'], filters: [{ name: 'Subtítulos', extensions: ['srt', 'ass', 'ssa', 'vtt', 'sub', 'sbv', 'smi'] }] });
    return r.canceled ? null : r.filePaths[0];
  });
  h('files:folder', async (title) => {
    const r = await dialog.showOpenDialog(win, { title: title || 'Elegir carpeta', properties: ['openDirectory', 'multiSelections'] });
    return r.canceled ? [] : r.filePaths;
  });
  h('list:save', async (items) => {
    const r = await dialog.showSaveDialog(win, { title: 'Guardar lista', defaultPath: 'Mi lista.m3u8', filters: [{ name: 'Lista M3U8', extensions: ['m3u8'] }] });
    if (r.canceled) return false;
    fs.writeFileSync(r.filePath, '#EXTM3U\n' + items.map(i => `#EXTINF:${Math.round(i.duration || -1)},${i.artist ? i.artist + ' - ' : ''}${i.title || path.basename(i.path)}\n${i.path}`).join('\n') + '\n', 'utf8');
    return r.filePath;
  });

  h('meta:tags', async p => {
    const t = await library.readTags(p);
    return t;
  });
  h('meta:cover', async (p, kind) => imgUrl(await localCover(p, kind)));
  h('meta:lrc', p => {
    const b = p.slice(0, -path.extname(p).length);
    for (const e of ['.lrc', '.LRC', '.txt']) { const f = b + e; if (fs.existsSync(f)) { const t = media.readText(f); if (e !== '.txt' || /\[\d+:\d+/.test(t)) return t; } }
    return null;
  });
  h('net:track', q => settings.online ? online.lookupTrack(q) : null);
  h('net:cover', async q => settings.online ? imgUrl(await online.lookupCover(q)) : null);
  h('net:lyrics', q => settings.online ? online.lookupLyrics(q) : null);
  h('net:test', () => online.test());

  h('lib:summary', () => library.summary());
  h('lib:items', k => library.items(k));
  h('lib:addFolders', async (fs_, kind) => { fs_.forEach(f => library.addFolder(f, kind)); library.scan(fs_.map(p => ({ path: p, kind }))); return library.summary(); });
  h('lib:removeFolder', (f, kind) => { library.removeFolder(f, kind); return library.summary(); });
  h('lib:rescan', () => { library.scan(); return library.summary(); });
  h('lib:duration', (p, d) => library.setDuration(p, d));
  library.onProgress(x => { if (win) win.webContents.send('lib:progress', x); if (x.phase === 'listo' && settings.rgAuto) startRg(false); });

  // ---- 1.3: etiquetas ----
  h('tags:read', p => tags.read(p));
  h('tags:write', async (items, cover) => { const r = tags.write(items, cover); r.tags = await library.refresh(r.done); return r; });
  h('tags:canWrite', ps => ps.map(p => tags.canWrite(p)));
  h('tags:pickCover', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Elegir portada', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
    if (r.canceled) return null;
    const f = r.filePaths[0], b = fs.readFileSync(f);
    return `data:${/\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : 'image/jpeg'};base64,${b.toString('base64')}`;
  });
  h('tags:netCover', async q => {
    if (!settings.online) return null;
    const f = await online.lookupCover(q); if (!f) return null;
    return `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
  });
  // ---- 1.3: ReplayGain ----
  h('rg:get', async p => { const r = library.rgFor(p); if (r) return r; const t = await library.readTags(p); return { rgTrack: t.rgTrack, rgPeak: t.rgPeak, rgAlbum: t.rgAlbum, rgAlbumPeak: t.rgAlbumPeak }; });
  h('rg:analyze', async p => { const r = await tags.analyze(p); if (r) library.setRgCalc(p, r); return r; });
  h('rg:computeLib', all => { startRg(!!all); return true; });
  // ---- 1.3: radio por internet ----
  // televisión en vivo
  h('tv:sources', () => tvLib.sources(settings.tvExtra !== false));
  h('tv:addSource', async o => {
    const url = String((o && o.url) || '').trim(); if (!/^https?:\/\//i.test(url)) return { error: 'La dirección debe empezar por http:// o https://' };
    const r = await tvLib.probeSource(url); if (r.error) return r;
    settings.tvSources = (settings.tvSources || []).filter(x => x.url !== url); settings.tvSources.push({ id: r.id, name: (o.name || '').trim() || url.replace(/^https?:\/\//, '').split('/')[0], url, tipo: String(o.tipo || '') });
    tvLib.setCustom(settings.tvSources); saveSettings(); return { ok: true, id: r.id, count: r.count };
  });
  // 1.7.2: editar una fuente propia (nombre y dirección), sin perder su lugar
  h('tv:editSource', async o => {
    const L = settings.tvSources || [], i = L.findIndex(x => x.id === (o && o.id)); if (i < 0) return { error: 'No encuentro esa fuente' };
    const url = String(o.url || '').trim(), name = String(o.name || '').trim();
    if (!/^https?:\/\//i.test(url)) return { error: 'La dirección debe empezar por http:// o https://' };
    let count = null, id = L[i].id;
    if (url !== L[i].url) { const r = await tvLib.probeSource(url); if (r.error) return r; count = r.count; id = r.id; }
    L[i] = { id, name: name || L[i].name, url, tipo: o.tipo != null ? String(o.tipo) : (L[i].tipo || '') }; settings.tvSources = L.filter((x, k) => k === i || x.url !== url);
    tvLib.setCustom(settings.tvSources); saveSettings(); return { ok: true, id, count };
  });
  // direcciones de los canales de una fuente (para limpiarlos del historial al quitarla)
  h('tv:sourceUrls', id => { try { const f = path.join(dataDir(), 'tv', id + '.m3u'); return tvLib.parseM3U(fs.readFileSync(f, 'utf8')).map(c => c.url); } catch (e) { return []; } });
  h('tv:removeSource', id => { settings.tvSources = (settings.tvSources || []).filter(x => x.id !== id); tvLib.setCustom(settings.tvSources); saveSettings(); return true; });
  // 1.7: catálogo con filtros, calidad y películas/series a la carta
  h('tv:query', f => settings.tv === false ? { error: 'La TV en vivo está apagada en Ajustes' } : tvLib.query(f || {}, { extra: settings.tvExtra !== false }));
  // 1.7.2: traer una lista M3U por su dirección para elegir qué canales guardar
  h('tv:fetchList', async url => {
    url = String(url || '').trim(); if (!/^https?:\/\//i.test(url)) return { error: 'La dirección debe empezar por http:// o https://' };
    try { const res = await require('./lib/radio').request(url, {}); const t = await require('./lib/radio').readText(res, 16 * 1024 * 1024); if (!/#EXT(M3U|INF)/i.test(t)) return { error: 'Esa dirección no tiene una lista de canales (M3U)' }; return tvLib.parseM3U(t, res.finalUrl || url); }
    catch (e) { return { error: 'No pude leer esa lista: ' + (e.message || 'sin conexión') }; }
  });
  h('tv:classify', async l => { const r = await tvLib.classifyList(l || []); return r.map(x => ({ ...x, countryNames: x.countries.map(tvLib.countryName), langNames: x.langs.map(tvLib.langName) })); });
  h('tv:cats', l => { settings.tvCats = (l || []).filter(x => x && x.id && x.name); tvLib.setCats(settings.tvCats); saveSettings(); return settings.tvCats; });
  // 1.7.3: carátulas de internet para la videoteca (series: TVmaze; películas: iTunes), elegibles a mano
  const artOut = r => r ? ({ key: r.key, url: r.file ? imgUrl(r.file) : null, rating: r.rating || null, title: r.title || '', year: r.year || '', src: r.src || '', manual: !!r.manual, genres: r.genres || [], none: !!r.none, error: r.error }) : null;
  h('art:get', async (kind, name, year, net) => artOut(await art.get(kind, name, year, net !== false && settings.online !== false)));
  h('art:candidates', (kind, name, year) => art.candidates(kind, name, year));
  h('art:set', async (key, o) => {
    if (o && o.frame) { const f = await localCover(o.frame, 'video'); if (!f) return { error: 'No pude tomar un cuadro de ese video' }; o = { file: f, src: 'cuadro del video' }; }
    return artOut(await art.set(key, o || {}));
  });
  h('art:clear', key => art.clear(key));
  h('art:pickFile', async () => { const r = await dialog.showOpenDialog(win, { title: 'Elegir una imagen para la carátula', filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }], properties: ['openFile'] }); return r.canceled ? null : r.filePaths[0]; });
  // 1.7.5: «Ir a la ubicación»: en el disco abre la carpeta con el archivo marcado; en línea, la página de origen
  h('sys:where', o => { try { if (o && o.path && !/^https?:/i.test(o.path)) { if (fs.existsSync(o.path)) { shell.showItemInFolder(o.path); return true; } return { error: 'Ya no encuentro ese archivo en el disco' }; } if (o && o.url && /^https?:\/\//i.test(o.url)) { shell.openExternal(o.url); return true; } } catch (e) { return { error: e.message }; } return { error: 'Sin ubicación' }; });
  h('tv:health', k => media.health(k));
  h('tv:adult', v => { settings.tvAdult = !!v; tvLib.setAdult(!!v); saveSettings(); return settings.tvAdult; });
  h('vod:search', f => settings.vod === false ? { error: 'Películas y series a la carta están apagadas en Ajustes' } : vodLib.search({ ...(f || {}), adult: !!settings.tvAdult }));
  h('vod:files', id => vodLib.files(id));
  h('vod:channel', o => vodLib.channelPool(o || {}));
  h('tv:searchAll', q => settings.tv === false ? { error: 'La TV en vivo está apagada en Ajustes' } : tvLib.searchAll(q, settings.tvExtra !== false));
  h('tv:list', (id, o) => settings.tv === false ? { error: 'La TV en vivo está apagada en Ajustes' } : tvLib.list(id, o || {}));
  h('tv:url', (u, o) => settings.tv === false ? { error: 'La TV en vivo está apagada en Ajustes' } : media.liveUrl(u, o || {}));
  h('tv:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Importar canales (lista M3U)', filters: [{ name: 'Listas de canales', extensions: ['m3u', 'm3u8'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    try { return tvLib.parseM3U(fs.readFileSync(r.filePaths[0], 'utf8'), 'file:///'); } catch (e) { return { error: e.message }; }
  });
  h('tv:export', async l => {
    const r = await dialog.showSaveDialog(win, { title: 'Exportar mis canales', defaultPath: 'Mis canales.m3u', filters: [{ name: 'Lista M3U', extensions: ['m3u'] }] });
    if (r.canceled || !r.filePath) return false;
    const t = '#EXTM3U\n' + (l || []).map(c => `#EXTINF:-1${c.logo ? ` tvg-logo="${c.logo}"` : ''}${c.group ? ` group-title="${c.group}"` : ''},${c.name}\n${c.ref ? `#EXTVLCOPT:http-referrer=${c.ref}\n` : ''}${c.ua ? `#EXTVLCOPT:http-user-agent=${c.ua}\n` : ''}${c.url}`).join('\n') + '\n';
    fs.writeFileSync(r.filePath, t); return true;
  });
  h('radio:url', (u, key) => settings.radio === false ? { error: 'La radio por internet está apagada en Ajustes' } : media.radioUrl(u, key));
  h('radio:search', q => settings.radio === false || settings.radioBrowser === false ? { error: 'El buscador de emisoras está apagado en Ajustes' } : radio.search(q, (u, o) => net.fetch(u, o)));
  h('radio:click', id => { if (settings.radio !== false && settings.radioBrowser !== false) radio.click(id, (u, o) => net.fetch(u, o)); });
  h('radio:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Importar emisoras', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Listas de emisoras', extensions: ['m3u', 'm3u8', 'pls', 'xspf'] }] });
    if (r.canceled) return [];
    return r.filePaths.flatMap(f => radio.parsePlaylist(media.readText(f)).map(x => ({ ...x, name: x.name || path.basename(f, path.extname(f)) })));
  });
  h('radio:export', async list => {
    const r = await dialog.showSaveDialog(win, { title: 'Exportar emisoras', defaultPath: 'Mis emisoras.m3u', filters: [{ name: 'Lista M3U', extensions: ['m3u'] }] });
    if (r.canceled) return false;
    fs.writeFileSync(r.filePath, '#EXTM3U\n' + list.map(x => `#EXTINF:-1,${x.name}\n${x.url}`).join('\n') + '\n', 'utf8'); return r.filePath;
  });
  media.onRadioTitle(x => { if (win) win.webContents.send('radio:title', x); });
  // ---- 1.3: transmitir a un televisor (red local) ----
  h('cast:discover', () => settings.cast === false ? { error: 'Transmitir a un televisor está apagado en Ajustes' } : cast.discover(3500));
  h('cast:start', async o => {
    if (settings.cast === false) return { error: 'Transmitir a un televisor está apagado en Ajustes' };
    const dev = cast._devices().get(o.deviceId); if (!dev) return { error: 'Ese televisor ya no aparece. Vuelve a buscar.' };
    const m = o.radioUrl ? { url: o.radioUrl, mime: 'audio/mpeg', seekable: false, offset: 0, duration: 0, kind: 'audio' } : await media.castUrl(o, dev.type, cast.ipFor(dev.host));
    const st = await cast.start(o.deviceId, { ...m, title: o.title, artist: o.artist, seekTo: m.seekable ? o.t : 0 });
    castLoop(); return { ...st, seekable: m.seekable };
  });
  h('cast:control', (a, v) => cast.control(a, v));
  h('cast:stop', async () => { await cast.stop(); media.stopLan(); clearInterval(castT); castT = null; return null; });
}

let castT = null;
function castLoop() {
  clearInterval(castT);
  castT = setInterval(async () => { const st = await cast.poll(); if (!st) { clearInterval(castT); castT = null; return; } if (win) win.webContents.send('cast:state', st); }, 1000);
}
let rgBusy = false;
async function startRg(all) {
  if (rgBusy) return; rgBusy = true;
  try { await library.computeRg(tags.analyze, x => { if (win) win.webContents.send('rg:progress', x); }, all); } finally { rgBusy = false; }
}

// ---------- arranque ----------
app.whenReady().then(async () => {
  if (!gotLock) return;
  loadSettings();
  // 1.7.1: el reproductor oficial de YouTube exige saber desde qué página se inserta (cabecera Referer);
  // una app de escritorio no la manda sola, así que se la ponemos solo a esas direcciones.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/embed/*'] }, (d, cb) => {
    const h = d.requestHeaders; if (!h.Referer && !h.referer) h.Referer = 'https://theempire.tech/'; cb({ requestHeaders: h });
  });
  const eng = app.isPackaged ? path.join(process.resourcesPath, 'engines') : path.join(__dirname, '..', 'engines');
  media.setEngines(eng);
  art.init(dataDir(), media.engines.ffmpeg);
  const port = await media.start(cacheDir());
  mediaBaseStr = media.fileUrl('').replace(/\/f\?p=$/, '');
  online.init(cacheDir(), (u, o) => net.fetch(u, o));
  library.init(dataDir()); tvLib.init(dataDir()); tvLib.setCustom(settings.tvSources); tvLib.setAdult(!!settings.tvAdult); tvLib.setCats(settings.tvCats);
  handlers();
  const a = parseArgs(process.argv.slice(1));
  if (a.files.length) pending.push(a);
  createWindow();
  if (library.summary().folders.length) setTimeout(() => library.scan().catch(() => {}), 6000);
});
app.on('window-all-closed', () => { media.stopAll(); online.save(); library.save(); app.quit(); });
app.on('before-quit', () => { media.stopAll(); });
