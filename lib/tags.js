// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Leer y guardar etiquetas de música directamente en el archivo (MP3, FLAC, M4A, OGG, Opus, WMA, WAV, AIFF…)
// y medir el volumen (ReplayGain) con FFmpeg cuando el archivo no lo trae.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const media = require('./media');
let TL = null;
function tl() { if (!TL) TL = require('node-taglib-sharp'); return TL; }

const WRITABLE = ['mp3', 'flac', 'm4a', 'm4b', 'aac', 'mp4', 'ogg', 'oga', 'opus', 'wma', 'asf', 'wav', 'aif', 'aiff', 'ape', 'wv', 'mpc', 'spx', 'tta', 'dsf'];
const canWrite = p => WRITABLE.includes(media.ext(p));

function read(p) {
  const { File } = tl();
  const f = File.createFromPath(p);
  try {
    const t = f.tag;
    let cover = null;
    const pic = (t.pictures || [])[0];
    if (pic && pic.data && pic.data.length) cover = `data:${pic.mimeType || 'image/jpeg'};base64,${Buffer.from(pic.data.toByteArray()).toString('base64')}`;
    return { title: t.title || '', artist: (t.performers || []).join('; '), albumArtist: (t.albumArtists || []).join('; '), album: t.album || '', year: t.year || '', track: t.track || '', trackCount: t.trackCount || '', disc: t.disc || '', genre: (t.genres || []).join('; '), cover };
  } finally { f.dispose(); }
}

// items: [{ path, fields: { title?, artist?, albumArtist?, album?, year?, track?, genre? } }], cover: { file } | { data } | { remove: true } | null
function write(items, cover) {
  const { File, Picture, PictureType, ByteVector } = tl();
  let pic = null;
  if (cover && cover.file) { pic = Picture.fromPath(cover.file); pic.type = PictureType.FrontCover; }
  else if (cover && cover.data) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(cover.data);
    if (m) { pic = Picture.fromData(ByteVector.fromByteArray(Buffer.from(m[2], 'base64'))); pic.mimeType = m[1]; pic.type = PictureType.FrontCover; }
  }
  const done = [], failed = [];
  for (const it of items) {
    if (!canWrite(it.path)) { failed.push({ path: it.path, error: `Este formato (${media.ext(it.path).toUpperCase()}) no guarda etiquetas` }); continue; }
    let st; try { st = fs.statSync(it.path); } catch (e) { failed.push({ path: it.path, error: 'No encuentro el archivo' }); continue; }
    try { fs.accessSync(it.path, fs.constants.W_OK); } catch (e) { failed.push({ path: it.path, error: 'El archivo es de solo lectura' }); continue; }
    let f;
    try {
      f = File.createFromPath(it.path);
      const t = f.tag, x = it.fields || {};
      const list = s => String(s).split(/\s*;\s*/).filter(Boolean);
      if ('title' in x) t.title = x.title || undefined;
      if ('artist' in x) t.performers = list(x.artist);
      if ('albumArtist' in x) t.albumArtists = list(x.albumArtist);
      if ('album' in x) t.album = x.album || undefined;
      if ('year' in x) t.year = parseInt(x.year, 10) || 0;
      if ('track' in x) t.track = parseInt(x.track, 10) || 0;
      if ('trackCount' in x) t.trackCount = parseInt(x.trackCount, 10) || 0;
      if ('genre' in x) t.genres = list(x.genre);
      if (pic) t.pictures = [pic];
      else if (cover && cover.remove) t.pictures = [];
      f.save();
      done.push(it.path);
    } catch (e) { failed.push({ path: it.path, error: e.message || String(e) }); }
    finally { try { f && f.dispose(); } catch (e) {} }
  }
  return { done, failed };
}

// ReplayGain 2.0: referencia −18 LUFS (EBU R128). Devuelve { gain, peak, lufs }
function analyze(p) {
  return new Promise(resolve => {
    execFile(media.engines.ffmpeg, ['-hide_banner', '-nostats', '-nostdin', '-i', p, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60 * 1000 }, (err, out, errOut) => {
      const s = String(errOut || '');
      const i = s.lastIndexOf('Summary:'); if (i < 0) return resolve(null);
      const sum = s.slice(i);
      const I = parseFloat((/I:\s*(-?[\d.]+)\s*LUFS/.exec(sum) || [])[1]);
      const pk = parseFloat((/Peak:\s*(-?[\d.]+|-inf)\s*dBFS/.exec(sum) || [])[1]);
      if (isNaN(I) || I < -70) return resolve(null);
      resolve({ gain: Math.round((-18 - I) * 100) / 100, peak: isNaN(pk) ? 1 : Math.round(Math.pow(10, pk / 20) * 10000) / 10000, lufs: I });
    });
  });
}

module.exports = { read, write, analyze, canWrite, WRITABLE };
