// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Búsquedas en internet (gratis y sin cuentas): portadas y datos (iTunes Search, MusicBrainz +
// Cover Art Archive) y letras sincronizadas (LRCLIB). Todo queda en caché local.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UA = 'SebaYKing/1.0 (complemento de Corto Suite; https://theempire.tech)';
let fetchFn = global.fetch;
let dir = null, cache = {}, dirty = false, offline = false;
// Lo que no se encontró se vuelve a buscar a los 3 días; si falló la red, no se guarda nada.
const MISS = 3 * 864e5;
function cget(k) { const v = cache[k]; if (v === undefined || v === null) return undefined; if (v && v.miss) return Date.now() - v.miss < MISS ? null : undefined; return v; }
function cset(k, v) { if (v == null) { if (offline) return; cache[k] = { miss: Date.now() }; } else cache[k] = v; dirty = true; }

function init(cacheDir, f) {
  dir = cacheDir; if (f) fetchFn = f;
  fs.mkdirSync(path.join(dir, 'portadas'), { recursive: true });
  try { cache = JSON.parse(fs.readFileSync(path.join(dir, 'internet.json'), 'utf8')); } catch (e) { cache = {}; }
  setInterval(save, 15000).unref();
}
function save() { if (!dirty || !dir) return; dirty = false; try { fs.writeFileSync(path.join(dir, 'internet.json'), JSON.stringify(cache)); } catch (e) {} }
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/feat\..*$|ft\..*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const sim = (a, b) => { a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1; if (a.includes(b) || b.includes(a)) return 0.8; const A = new Set(a.split(' ')), B = b.split(' '); const hit = B.filter(x => A.has(x)).length; return hit / Math.max(A.size, B.length); };

async function getJson(url, timeout = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetchFn(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' }, signal: ctl.signal });
    if (!r.ok) { if (r.status >= 500 || r.status === 429) offline = true; return null; }
    return await r.json();
  } catch (e) { offline = true; return undefined; } finally { clearTimeout(t); }
}
async function download(url, file) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetchFn(url, { headers: { 'User-Agent': UA }, signal: ctl.signal });
    if (!r.ok) return false;
    const b = Buffer.from(await r.arrayBuffer()); if (b.length < 500) return false;
    fs.writeFileSync(file, b); return true;
  } catch (e) { return false; } finally { clearTimeout(t); }
}

// "01 - Artista - Título (Remaster).mp3" → { artist, title }
function fromFilename(file) {
  let b = path.basename(file, path.extname(file)).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  b = b.replace(/^\d{1,3}\s*[-.)]\s*/, '').replace(/\b(official|video|audio|lyrics?|hq|hd|4k|1080p|720p)\b/gi, '').replace(/\[\w{6,}\]/g, '').trim();
  const m = b.split(/\s+[-–—]\s+/);
  if (m.length >= 2) return { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() };
  return { artist: '', title: b };
}

async function lookupTrack(q) {
  const key = 't|' + norm(q.artist) + '|' + norm(q.title) + '|' + norm(q.album);
  const c = cget(key); if (c !== undefined) return c;
  offline = false;
  let artist = q.artist, title = q.title;
  if (!title) ({ artist, title } = fromFilename(q.path || ''));
  if (!title) return null;
  const term = encodeURIComponent([artist, title].filter(Boolean).join(' '));
  const j = await getJson(`https://itunes.apple.com/search?term=${term}&entity=song&limit=10`);
  let best = null, bestScore = 0;
  for (const r of (j && j.results) || []) {
    let s = sim(r.trackName, title) * 2 + (artist ? sim(r.artistName, artist) * 1.5 : 0.5) + (q.album ? sim(r.collectionName, q.album) * 0.5 : 0);
    if (q.duration && r.trackTimeMillis) { const d = Math.abs(r.trackTimeMillis / 1000 - q.duration); s += d < 4 ? 0.6 : d < 15 ? 0.2 : -0.4; }
    if (s > bestScore) { bestScore = s; best = r; }
  }
  let out = null;
  if (best && bestScore >= (artist ? 2.4 : 1.8)) {
    out = { title: best.trackName, artist: best.artistName, album: best.collectionName, year: (best.releaseDate || '').slice(0, 4), genre: best.primaryGenreName || '', track: best.trackNumber || 0,
      coverUrl: (best.artworkUrl100 || '').replace(/100x100bb/, '1000x1000bb'), source: 'iTunes' };
  }
  cset(key, out); return out;
}

async function lookupCover(q) {
  const artist = q.artist || '', album = q.album || '';
  if (!album && !q.title) return null;
  const key = 'c|' + norm(artist) + '|' + norm(album || q.title);
  const c = cget(key); if (c === null) return null; if (c && fs.existsSync(c)) return c;
  offline = false;
  let url = '';
  if (album) {
    const j = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent((artist + ' ' + album).trim())}&entity=album&limit=8`);
    let best = null, bs = 0;
    for (const r of (j && j.results) || []) { const s = sim(r.collectionName, album) * 2 + (artist ? sim(r.artistName, artist) : 0.4); if (s > bs) { bs = s; best = r; } }
    if (best && bs >= 1.8) url = best.artworkUrl100.replace(/100x100bb/, '1000x1000bb');
    if (!url) {
      const mb = await getJson(`https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=5&query=${encodeURIComponent(`releasegroup:"${album}"` + (artist ? ` AND artist:"${artist}"` : ''))}`);
      const rg = mb && mb['release-groups'] && mb['release-groups'].find(r => sim(r.title, album) > 0.7);
      if (rg) url = `https://coverartarchive.org/release-group/${rg.id}/front-500`;
    }
  }
  if (!url && q.title) { const t = await lookupTrack(q); if (t && t.coverUrl) url = t.coverUrl; }
  let file = null;
  if (url) {
    const f = path.join(dir, 'portadas', crypto.createHash('sha1').update(key).digest('hex') + '.jpg');
    if (fs.existsSync(f) || await download(url, f)) file = f;
  }
  cset(key, file); return file;
}

// Letras: LRCLIB (sincronizadas) con varios intentos, y lyrics.ovh como respaldo (sin tiempos).
const cleanTitle = t => String(t || '').replace(/\s*[\(\[][^)\]]*(remaster|live|en vivo|version|versión|mono|stereo|edit|radio|feat|ft\.|bonus|deluxe|explicit)[^)\]]*[\)\]]/gi, '').replace(/\s+-\s+(remaster|live|en vivo).*$/i, '').replace(/\s+(feat|ft)\..*$/i, '').trim();
async function lookupLyrics(q) {
  let title = q.title || '', artist = q.artist || '';
  if (q.path && (!artist || !title || title === path.basename(q.path, path.extname(q.path)))) { const f = fromFilename(q.path); if (!artist) artist = f.artist; if (!title || title === path.basename(q.path, path.extname(q.path))) title = f.title; }
  if (!title) return null;
  const key = 'l2|' + norm(artist) + '|' + norm(title);
  if (!q.force) { const c = cget(key); if (c !== undefined) return c; }
  offline = false;
  const base = 'https://lrclib.net/api';
  const titles = [...new Set([title, cleanTitle(title)])].filter(Boolean);
  let synced = null, plain = null, instrumental = false, fromOvh = false;
  const take = r => { if (!r) return; if (r.instrumental) instrumental = true; if (r.syncedLyrics && !synced) synced = r.syncedLyrics; if (r.plainLyrics && !plain) plain = r.plainLyrics; };
  // 1) coincidencia exacta (con y sin álbum y duración)
  if (artist) for (const t of titles) {
    if (synced) break;
    const p1 = new URLSearchParams({ artist_name: artist, track_name: t });
    if (q.album) p1.set('album_name', q.album);
    if (q.duration) p1.set('duration', String(Math.round(q.duration)));
    take(await getJson(`${base}/get?${p1}`));
    if (!synced) take(await getJson(`${base}/get?${new URLSearchParams({ artist_name: artist, track_name: t })}`));
  }
  // 2) búsqueda: se elige la más parecida, prefiriendo las sincronizadas
  if (!synced) {
    const tries = [];
    for (const t of titles) { if (artist) tries.push(new URLSearchParams({ track_name: t, artist_name: artist })); tries.push(new URLSearchParams({ q: [artist, t].filter(Boolean).join(' ') })); }
    for (const p of tries) {
      const list = await getJson(`${base}/search?${p}`);
      let best = null, bs = 0;
      for (const x of list || []) {
        let s = Math.max(sim(x.trackName, title), sim(x.trackName, cleanTitle(title))) * 2 + (artist ? sim(x.artistName, artist) * 1.5 : 0.4) + (x.syncedLyrics ? 0.5 : 0);
        if (q.duration && x.duration) s += Math.abs(x.duration - q.duration) < 4 ? 0.6 : Math.abs(x.duration - q.duration) < 15 ? 0 : -0.6;
        if (s > bs) { bs = s; best = x; }
      }
      if (best && bs >= (artist ? 2.6 : 2)) { take(best); if (synced) break; }
    }
  }
  // 3) respaldo sin tiempos
  if (!synced && !plain && !instrumental && artist) {
    for (const t of titles) { const r = await getJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(t)}`, 8000); if (r && r.lyrics) { fromOvh = true; plain = r.lyrics.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(); break; } }
  }
  const out = synced || plain || instrumental ? { synced: synced || '', plain: plain || '', instrumental: !synced && !plain && instrumental, source: fromOvh ? 'lyrics.ovh' : 'LRCLIB', artist, title } : null;
  cset(key, out);
  return out || (offline ? { offline: true } : null);
}

// Revisa si los servicios gratuitos responden desde este equipo
async function test() {
  const chk = async (name, url) => { const t0 = Date.now(); offline = false; const r = await getJson(url, 8000); return { name, ok: r !== undefined && r !== null, ms: Date.now() - t0 }; };
  return Promise.all([
    chk('Letras (LRCLIB)', 'https://lrclib.net/api/search?q=bohemian%20rhapsody'),
    chk('Datos y portadas (iTunes)', 'https://itunes.apple.com/search?term=queen&entity=album&limit=1'),
    chk('Portadas (MusicBrainz)', 'https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=1&query=releasegroup:%22a%20night%20at%20the%20opera%22'),
    chk('Letras de respaldo (lyrics.ovh)', 'https://api.lyrics.ovh/v1/queen/bohemian%20rhapsody'),
  ]);
}

module.exports = { init, save, lookupTrack, lookupCover, lookupLyrics, fromFilename, norm, test };
