// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Carátulas de internet para la videoteca (1.7.3), gratis y sin cuentas:
// · Series: TVmaze (api.tvmaze.com), con su calificación del público.
// · Películas: iTunes Search (itunes.apple.com).
// La imagen se baja una vez y se guarda reducida (300 px de ancho) para que cargue rápido.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { request, readText } = require('./radio');

const TVMAZE = process.env.SK_ART_TVMAZE || 'https://api.tvmaze.com'; // (las variables solo se usan en pruebas)
const ITUNES = process.env.SK_ART_ITUNES || 'https://itunes.apple.com';
let dir = null, ffmpeg = null, db = {}, dbFile = null, saveT = null;

function init(dataDir, ffmpegPath) {
  dir = path.join(dataDir, 'cache', 'caratulas-videoteca'); fs.mkdirSync(dir, { recursive: true });
  dbFile = path.join(dataDir, 'caratulas-videoteca.json'); ffmpeg = ffmpegPath;
  try { db = JSON.parse(fs.readFileSync(dbFile, 'utf8')) || {}; } catch (e) { db = {}; }
}
function setFfmpeg(p) { ffmpeg = p; }
const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(dbFile, JSON.stringify(db)); } catch (e) {} }, 300); };
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 20);

// Nombre limpio para buscar: sin puntos, calidad, códec, grupo, año entre paréntesis…
function cleanTitle(t) {
  let s = String(t || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  let year = ''; const y = /[\[(. _-]((?:19|20)\d{2})[\]). _-]?/.exec(s + ' '); if (y) year = y[1];
  s = s.replace(/[._]+/g, ' ')
    .replace(/[\[(][^\])]*[\])]/g, ' ')
    .replace(/\b(2160p|1080p|720p|480p|4k|uhd|hdr|x26[45]|h ?26[45]|hevc|web-?dl|webrip|bluray|brrip|bdrip|dvdrip|hdtv|aac|ac3|dts|5 1|latino|castellano|subtitulad[oa]|dual|multi|proper|repack|extended|remastered)\b.*$/i, ' ')
    .replace(/\b(19|20)\d{2}\b\s*$/, ' ')
    .replace(/\s+/g, ' ').trim();
  return { title: s, year };
}
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const keyFor = (kind, name, year) => (kind === 'serie' ? 'ser:' : 'mov:') + norm(name) + (year && kind !== 'serie' ? ':' + year : '');

async function getJson(url) { const r = await request(url, { Accept: 'application/json' }); return JSON.parse(await readText(r, 4 * 1024 * 1024)); }
async function candidates(kind, name, year) {
  const out = [];
  try {
    if (kind === 'serie') {
      const j = await getJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(name)}`);
      for (const x of j || []) { const s = x.show || {}; if (!s.image) continue; out.push({ title: s.name, year: (s.premiered || '').slice(0, 4), rating: s.rating && s.rating.average || null, img: s.image.original || s.image.medium, thumb: s.image.medium || s.image.original, src: 'TVmaze', genres: (s.genres || []).slice(0, 3) }); }
    } else {
      const j = await getJson(`${ITUNES}/search?${new URLSearchParams({ term: name, entity: 'movie', limit: '12', country: 'US' })}`);
      for (const x of (j && j.results) || []) { if (!x.artworkUrl100) continue; const y = (x.releaseDate || '').slice(0, 4); out.push({ title: x.trackName, year: y, rating: null, img: x.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x900bb.'), thumb: x.artworkUrl100.replace(/\/\d+x\d+bb\./, '/200x300bb.'), src: 'iTunes', genres: [x.primaryGenreName].filter(Boolean) }); }
      if (year) out.sort((a, b) => (b.year === year) - (a.year === year));
    }
  } catch (e) { return { error: 'No pude buscar carátulas: ' + (e.message || 'sin conexión'), list: [] }; }
  return { list: out };
}

// Baja la imagen y la deja de 300 px de ancho (JPG liviano)
async function store(key, from, isFile) {
  const out = path.join(dir, hash(key + Date.now()) + '.jpg'), tmp = out + '.src';
  try {
    if (isFile) fs.copyFileSync(from, tmp);
    else { const r = await request(from, {}); await new Promise((res, rej) => { const w = fs.createWriteStream(tmp); r.pipe(w); w.on('finish', res); w.on('error', rej); r.on('error', rej); }); }
    const ok = await new Promise(res => execFile(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-vf', 'scale=300:-2', '-q:v', '4', '-frames:v', '1', out], { windowsHide: true, timeout: 20000 }, e => res(!e && fs.existsSync(out))));
    if (!ok) fs.renameSync(tmp, out);
  } catch (e) { try { fs.unlinkSync(tmp); } catch (er) {} return null; }
  try { fs.unlinkSync(tmp); } catch (e) {}
  return out;
}
const alive = e => e && e.file && fs.existsSync(e.file);

// Carátula de una serie o película: la guardada; si no hay y se permite internet, la primera que encuentre
async function get(kind, name, year, allowNet) {
  const key = keyFor(kind, name, year), e = db[key];
  if (alive(e) || (e && e.none && Date.now() - e.at < 3 * 86400e3)) return { key, ...e };
  if (!allowNet) return { key };
  const c = await candidates(kind, name, year);
  if (c.error) return { key, error: c.error };
  const best = c.list[0];
  if (!best) { db[key] = { none: true, at: Date.now() }; persist(); return { key, none: true }; }
  const file = await store(key, best.img);
  if (!file) return { key };
  db[key] = { file, title: best.title, year: best.year, rating: best.rating, src: best.src, genres: best.genres, manual: false, at: Date.now() };
  persist(); return { key, ...db[key] };
}
// Elegida a mano: otra de internet, una imagen del equipo o un cuadro del video (ruta de archivo ya hecha)
async function set(key, o) {
  const prev = db[key];
  const file = o.file ? await store(key, o.file, true) : o.img ? await store(key, o.img) : null;
  if (!file) return { error: 'No pude guardar esa imagen' };
  if (alive(prev)) try { fs.unlinkSync(prev.file); } catch (e) {}
  db[key] = { file, title: o.title || (prev && prev.title) || '', year: o.year || '', rating: o.rating != null ? o.rating : (prev && prev.rating) || null, src: o.src || 'tuya', genres: o.genres || [], manual: true, at: Date.now() };
  persist(); return { key, ...db[key] };
}
function clear(key) { const e = db[key]; if (alive(e)) try { fs.unlinkSync(e.file); } catch (er) {} delete db[key]; persist(); return true; }
module.exports = { init, setFfmpeg, get, set, clear, candidates, cleanTitle, keyFor };
