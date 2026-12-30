// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Biblioteca: escanea carpetas completas de música y video y las guarda como índice local.
const fs = require('fs');
const path = require('path');
const media = require('./media');
let mm = null; try { mm = require('music-metadata'); } catch (e) {}

let file = null, db = { version: 1, folders: [], items: {} }, dirty = false;
let scanning = null, listeners = [], pending = null; // pending: carpetas pedidas mientras otro escaneo corría

function init(dataDir) {
  file = path.join(dataDir, 'biblioteca.json');
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); if (!db.items) db.items = {}; if (!db.folders) db.folders = []; } catch (e) {}
  // 1.0 guardaba carpetas sin tipo: pasan a ser de música y de video a la vez
  if (db.folders.some(f => typeof f === 'string')) { db.folders = db.folders.flatMap(f => typeof f === 'string' ? [{ path: f, kind: 'audio' }, { path: f, kind: 'video' }] : [f]); dirty = true; }
  setInterval(save, 10000).unref();
}
function save() { if (!dirty || !file) return; dirty = false; try { fs.writeFileSync(file + '.tmp', JSON.stringify(db)); fs.renameSync(file + '.tmp', file); } catch (e) {} }
function onProgress(f) { listeners.push(f); }
function emit(x) { listeners.forEach(f => { try { f(x); } catch (e) {} }); }

const SKIP_DIRS = new Set(['$recycle.bin', 'system volume information', 'node_modules', '.git', 'windows', 'program files', 'program files (x86)', 'appdata']);
async function walk(root, out, depth = 0, only, onFound) {
  if (depth > 24) return;
  let ents; try { ents = await fs.promises.readdir(root, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(root, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name.toLowerCase())) await walk(p, out, depth + 1, only, onFound); }
    else if (e.isFile()) { const k = media.kindByExt(p); if ((k === 'audio' || k === 'video') && (!only || k === only)) { out.push({ p, k }); if (onFound) onFound(); } }
  }
}

// Serie / temporada / capítulo a partir del nombre
function parseEpisode(p) {
  const name = path.basename(p, path.extname(p));
  const clean = s => s.replace(/[._]+/g, ' ').replace(/\s*[-–]\s*$/, '').replace(/\s+/g, ' ').trim();
  let m = /^(.*?)[\s._-]*[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})/.exec(name) || /^(.*?)[\s._-]+(\d{1,2})x(\d{2,3})\b/.exec(name)
    || /^(.*?)[\s._-]*(?:temporada|season)[\s._-]*(\d{1,2})[\s._-]*(?:cap(?:itulo|ítulo)?|ep(?:isodio|isode)?)[\s._-]*(\d{1,3})/i.exec(name);
  let series = '', season = 0, episode = 0;
  if (m) { series = clean(m[1]); season = +m[2]; episode = +m[3]; }
  else {
    const e = /^(?:(.*?)[\s._-]+)?(?:cap(?:itulo|ítulo)?|ep(?:isodio|isode)?|e)[\s._-]*(\d{1,3})\b/i.exec(name);
    if (e) { series = clean(e[1] || ''); episode = +e[2]; }
  }
  if ((m || episode) && !series) {
    let d = path.basename(path.dirname(p));
    const sm = /(?:temporada|season|t|s)\s*(\d{1,2})$/i.exec(d);
    if (sm) { if (!season) season = +sm[1]; d = path.basename(path.dirname(path.dirname(p))); }
    series = clean(d);
  }
  if (!m && !episode) return null;
  return { series, season: season || 1, episode };
}

const withTimeout = (pr, ms) => new Promise(res => { const t = setTimeout(() => res(null), ms); pr.then(v => { clearTimeout(t); res(v); }, () => { clearTimeout(t); res(null); }); });
async function readTags(p) {
  if (!mm) return {};
  try {
    const r = await withTimeout(mm.parseFile(p, { duration: false, skipCovers: true, skipPostHeaders: true }), 10000);
    if (!r) return {};
    const c = r.common || {}, f = r.format || {};
    return {
      title: c.title || '', artist: c.artist || (c.artists || [])[0] || '', albumArtist: c.albumartist || '', album: c.album || '',
      year: c.year || 0, track: (c.track && c.track.no) || 0, disc: (c.disk && c.disk.no) || 0, genre: (c.genre || [])[0] || '',
      duration: f.duration || 0, codec: f.codec || '', bits: f.bitsPerSample || 0, rate: f.sampleRate || 0, lossless: !!f.lossless,
      rgTrack: c.replaygain_track_gain ? c.replaygain_track_gain.dB : undefined, rgPeak: c.replaygain_track_peak ? c.replaygain_track_peak.ratio : undefined,
      rgAlbum: c.replaygain_album_gain ? c.replaygain_album_gain.dB : undefined, rgAlbumPeak: c.replaygain_album_peak ? c.replaygain_album_peak.ratio : undefined,
      hasPic: !!(r.common.picture && r.common.picture.length) || undefined,
    };
  } catch (e) { return {}; }
}

async function scan(folders) {
  // si ya hay un escaneo, lo pedido se hace apenas termine (antes se perdía)
  if (scanning) {
    if (!folders) pending = 'todo';
    else if (pending !== 'todo') { pending = pending || []; for (const f of folders) if (!pending.some(x => x.kind === f.kind && x.path === f.path)) pending.push(f); }
    return scanning;
  }
  scanning = (async () => {
    const list = folders || db.folders;
    const found = [], dup = new Set();
    let seen = 0, lastEmit = 0;
    for (const f of list) {
      emit({ phase: 'buscando', folder: f.path, kind: f.kind, found: found.length });
      const l = [];
      await walk(f.path, l, 0, f.kind, () => { seen++; const now = Date.now(); if (now - lastEmit > 400) { lastEmit = now; emit({ phase: 'buscando', folder: f.path, kind: f.kind, found: seen }); } });
      for (const x of l) if (!dup.has(x.p)) { dup.add(x.p); found.push(x); }
    }
    // quitar lo que ya no existe dentro de las carpetas escaneadas
    for (const k of Object.keys(db.items)) { const it = db.items[k]; if (list.some(f => f.kind === it.kind && under(k, f.path)) && !dup.has(k)) { delete db.items[k]; dirty = true; } }
    let done = 0;
    const queue = found.slice();

    const worker = async () => {
      while (queue.length) {
        const { p, k } = queue.shift();
        let st; try { st = await fs.promises.stat(p); } catch (e) { done++; continue; }
        const old = db.items[p];
        if (!old || old.mtime !== st.mtimeMs || old.size !== st.size) {
          const it = { path: p, kind: k, size: st.size, mtime: st.mtimeMs, added: old ? old.added : Date.now() };
          if (k === 'audio') Object.assign(it, await readTags(p));
          else { const ep = parseEpisode(p); if (ep) Object.assign(it, ep); it.title = path.basename(p, path.extname(p)).replace(/[._]+/g, ' '); }
          db.items[p] = it; dirty = true;
        }
        done++;
        const now = Date.now();
        if (now - lastEmit > 300 || done === found.length) { lastEmit = now; emit({ phase: 'leyendo', done, total: found.length }); }
        if (done % 400 === 0) { save(); } // lo leído queda guardado aunque se cierre a mitad
        if (done % 50 === 0) await new Promise(r => setImmediate(r)); // deja respirar al reproductor
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    save(); dirty = false;
    emit({ phase: 'listo', total: found.length });
    return summary();
  })();
  let r;
  try { r = await scanning; } finally { scanning = null; }
  if (pending) { const p = pending; pending = null; return scan(p === 'todo' ? null : p); }
  return r;
}

const under = (p, dir) => { const a = p.toLowerCase(), b = dir.toLowerCase().replace(/[\\/]+$/, ''); return a.startsWith(b + '\\') || a.startsWith(b + '/') || a === b; };
function addFolder(f, kind) { if (!db.folders.some(x => x.kind === kind && x.path.toLowerCase() === f.toLowerCase())) { db.folders.push({ path: f, kind }); dirty = true; } return db.folders; }
function removeFolder(f, kind) {
  db.folders = db.folders.filter(x => !(x.path === f && x.kind === kind));
  for (const k of Object.keys(db.items)) { const it = db.items[k]; if (it.kind === kind && under(k, f) && !db.folders.some(o => o.kind === kind && under(k, o.path))) delete db.items[k]; }
  dirty = true; save(); return db.folders;
}
// un archivo cuenta solo si está en una carpeta de su mismo tipo (música o video)
const counted = it => db.folders.some(f => f.kind === it.kind && under(it.path, f.path));
function summary() {
  const v = Object.values(db.items).filter(counted);
  return { folders: db.folders, music: v.filter(x => x.kind === 'audio').length, video: v.filter(x => x.kind === 'video').length, scanning: !!scanning };
}
function items(kind) { return Object.values(db.items).filter(x => (!kind || x.kind === kind) && counted(x)); }
function setDuration(p, d) { if (db.items[p] && d && !db.items[p].duration) { db.items[p].duration = d; dirty = true; } }

// Volver a leer etiquetas de unos archivos (después de editarlas)
async function refresh(paths) {
  const out = {};
  for (const p of paths) {
    const it = db.items[p]; const t = await readTags(p);
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (it) { for (const k of Object.keys(t)) if (t[k] !== undefined) it[k] = t[k]; it.mtime = st.mtimeMs; it.size = st.size; dirty = true; }
    out[p] = t;
  }
  save(); return out;
}
// ReplayGain calculado (para los archivos que no lo traen en sus etiquetas)
let rgRun = null;
async function computeRg(analyze, onProg, all) {
  if (rgRun) return rgRun;
  rgRun = (async () => {
    const list = items('audio').filter(x => all ? true : (x.rgTrack === undefined && !x.rgCalc));
    let done = 0;
    for (const it of list) {
      if (rgRun && rgRun.cancel) break;
      const r = await analyze(it.path);
      if (r) { it.rgCalc = r; dirty = true; }
      done++; if (done % 5 === 0 || done === list.length) { onProg && onProg({ done, total: list.length }); save(); }
    }
    // ganancia por álbum: promedio de energía de las canciones del mismo álbum
    const groups = new Map();
    for (const it of items('audio')) { if (!it.rgCalc || !it.album) continue; const k = (it.albumArtist || it.artist || '') + '|' + it.album; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    for (const g of groups.values()) {
      const lufs = 10 * Math.log10(g.reduce((s, x) => s + Math.pow(10, x.rgCalc.lufs / 10), 0) / g.length);
      const peak = Math.max(...g.map(x => x.rgCalc.peak));
      for (const x of g) { x.rgCalc.albumGain = Math.round((-18 - lufs) * 100) / 100; x.rgCalc.albumPeak = peak; }
    }
    dirty = true; save();
    onProg && onProg({ done: list.length, total: list.length, fin: true });
    return list.length;
  })();
  try { return await rgRun; } finally { rgRun = null; }
}
function rgFor(p) { const it = db.items[p]; if (!it) return null; return { rgTrack: it.rgTrack, rgPeak: it.rgPeak, rgAlbum: it.rgAlbum, rgAlbumPeak: it.rgAlbumPeak, rgCalc: it.rgCalc }; }
function setRgCalc(p, r) { if (db.items[p] && r) { db.items[p].rgCalc = r; dirty = true; } }

module.exports = { refresh, computeRg, rgFor, setRgCalc, init, save, scan, addFolder, removeFolder, summary, items, onProgress, parseEpisode, readTags, setDuration };
