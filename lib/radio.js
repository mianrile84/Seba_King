// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Radio por internet: lee la emisora (con el nombre de la canción que suena, formato ICY de
// Shoutcast/Icecast), resuelve listas .pls/.m3u y busca emisoras en Radio Browser (servicio libre).
const http = require('http');
const https = require('https');
const { URL } = require('url');

const UA = 'SebaYKing/1.3 (complemento de Corto Suite; the empire)';

function decodeTitle(buf) {
  const s = buf.toString('utf8');
  return s.includes('\uFFFD') ? buf.toString('latin1') : s;
}

// Petición HTTP(S) siguiendo redirecciones
function request(url, headers, redirects = 6) {
  return new Promise((resolve, reject) => {
    let u; try { u = new URL(url); } catch (e) { return reject(new Error('Dirección no válida')); }
    const lib = u.protocol === 'https:' ? https : u.protocol === 'http:' ? http : null;
    if (!lib) return reject(new Error('Solo se aceptan direcciones http o https'));
    const req = lib.get(u, { headers: { 'User-Agent': UA, ...headers }, timeout: 15000 }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume(); return resolve(request(new URL(res.headers.location, u).toString(), headers, redirects - 1));
      }
      if (res.statusCode >= 400) { res.resume(); return reject(new Error('La emisora respondió ' + res.statusCode)); }
      res.finalUrl = u.toString(); resolve(res);
    });
    req.on('timeout', () => req.destroy(new Error('La emisora no responde')));
    req.on('error', reject);
  });
}

async function readText(res, max = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    res.on('data', d => { n += d.length; if (n > max) { res.destroy(); resolve(Buffer.concat(parts).toString('utf8')); } else parts.push(d); });
    res.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    res.on('error', reject);
  });
}

// Listas de emisoras (.m3u, .m3u8 sin HLS, .pls, .xspf) → [{ name, url }]
function parsePlaylist(text) {
  const out = [];
  if (/^\s*\[playlist\]/i.test(text)) {
    const files = {}, titles = {};
    for (const l of text.split(/\r?\n/)) {
      let m = /^File(\d+)\s*=\s*(.+)$/i.exec(l); if (m) files[m[1]] = m[2].trim();
      m = /^Title(\d+)\s*=\s*(.+)$/i.exec(l); if (m) titles[m[1]] = m[2].trim();
    }
    for (const k of Object.keys(files).sort((a, b) => a - b)) out.push({ name: titles[k] || '', url: files[k] });
    return out.filter(x => /^https?:\/\//i.test(x.url));
  }
  if (/<playlist[\s>]/i.test(text)) {
    for (const m of text.matchAll(/<track>([\s\S]*?)<\/track>/gi)) {
      const loc = /<location>(.*?)<\/location>/i.exec(m[1]), t = /<title>(.*?)<\/title>/i.exec(m[1]);
      if (loc) out.push({ name: t ? t[1] : '', url: loc[1].trim() });
    }
    return out.filter(x => /^https?:\/\//i.test(x.url));
  }
  let name = '';
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^#EXTINF:[^,]*,(.*)$/i.exec(l);
    if (m) { name = m[1].trim(); continue; }
    if (l.startsWith('#')) continue;
    if (/^https?:\/\//i.test(l)) { out.push({ name, url: l }); name = ''; }
  }
  return out;
}
const isHls = t => /#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(t);

// Abre la emisora. Devuelve { hls, url } o { audio: stream de audio limpio, name, genre, contentType }
async function open(url, onTitle, depth = 0) {
  if (depth > 3) throw new Error('La lista de la emisora da demasiadas vueltas');
  const res = await request(url, { 'Icy-MetaData': '1', 'Accept': '*/*' });
  const ct = String(res.headers['content-type'] || '').toLowerCase();
  const looksList = /mpegurl|x-scpls|pls|xspf|text\/plain|text\/html/.test(ct) || /\.(m3u8?|pls|xspf)(\?|$)/i.test(url);
  if (looksList && !/audio\/(mpeg|aac|aacp|ogg|flac)/.test(ct)) {
    const text = await readText(res);
    if (isHls(text)) return { hls: true, url: res.finalUrl };
    const list = parsePlaylist(text);
    if (!list.length) throw new Error('No encontré la dirección del audio en esa lista');
    return open(list[0].url, onTitle, depth + 1);
  }
  const metaint = parseInt(res.headers['icy-metaint'], 10) || 0;
  const name = decodeTitle(Buffer.from(String(res.headers['icy-name'] || ''), 'latin1'));
  const genre = String(res.headers['icy-genre'] || '');
  if (!metaint) return { audio: res, name, genre, contentType: ct };
  // Quitar los bloques de metadatos ICY y avisar cada vez que cambia la canción
  const { PassThrough } = require('stream');
  const out = new PassThrough();
  let left = metaint, metaLen = -1, meta = [], metaGot = 0, last = '';
  res.on('data', chunk => {
    let i = 0;
    while (i < chunk.length) {
      if (metaLen < 0 && left > 0) {
        const take = Math.min(left, chunk.length - i);
        out.write(chunk.subarray(i, i + take)); i += take; left -= take;
        if (left === 0) metaLen = -2; // sigue el byte de longitud
      } else if (metaLen === -2) {
        metaLen = chunk[i] * 16; i++; meta = []; metaGot = 0;
        if (metaLen === 0) { metaLen = -1; left = metaint; }
      } else {
        const take = Math.min(metaLen - metaGot, chunk.length - i);
        meta.push(chunk.subarray(i, i + take)); metaGot += take; i += take;
        if (metaGot === metaLen) {
          const txt = decodeTitle(Buffer.concat(meta)).replace(/\0+$/, '');
          const m = /StreamTitle='([\s\S]*?)';/.exec(txt);
          if (m && m[1].trim() && m[1] !== last) { last = m[1]; try { onTitle && onTitle(m[1].trim()); } catch (e) {} }
          metaLen = -1; left = metaint;
        }
      }
    }
  });
  res.on('end', () => out.end());
  res.on('error', e => out.destroy(e));
  out.on('close', () => res.destroy());
  return { audio: out, name, genre, contentType: ct };
}

// ---------- Radio Browser (radio-browser.info), solo si está encendido en Ajustes ----------
const RB_SERVERS = ['de1.api.radio-browser.info', 'de2.api.radio-browser.info', 'fi1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'at1.api.radio-browser.info'];
let rbGood = null;
async function rbGet(path, fetchFn) {
  const order = rbGood ? [rbGood, ...RB_SERVERS.filter(s => s !== rbGood)] : RB_SERVERS.slice().sort(() => Math.random() - 0.5);
  let lastErr = null;
  for (const host of order) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetchFn(`https://${host}/json/${path}`, { headers: { 'User-Agent': UA }, signal: ctl.signal });
      if (r.ok) { rbGood = host; return await r.json(); }
      lastErr = new Error('Radio Browser respondió ' + r.status);
    } catch (e) { lastErr = e; } finally { clearTimeout(t); }
  }
  throw lastErr || new Error('Radio Browser no responde');
}
async function search(q, fetchFn) {
  const p = new URLSearchParams({ limit: String(q.limit || 60), hidebroken: 'true', order: q.order || 'clickcount', reverse: 'true' });
  if (q.name) p.set('name', q.name);
  if (q.tag) p.set('tag', q.tag);
  if (q.countrycode) p.set('countrycode', q.countrycode);
  const list = await rbGet('stations/search?' + p, fetchFn);
  return (list || []).map(s => ({ id: s.stationuuid, name: (s.name || '').trim(), url: s.url_resolved || s.url, favicon: s.favicon || '', tags: s.tags || '', country: s.country || '', countrycode: s.countrycode || '', codec: s.codec || '', bitrate: s.bitrate || 0, homepage: s.homepage || '' })).filter(s => s.url);
}
// Radio Browser pide avisar cuando alguien escucha una emisora (así ordena las más oídas)
function click(id, fetchFn) { if (id) rbGet('url/' + encodeURIComponent(id), fetchFn).catch(() => {}); }

module.exports = { open, parsePlaylist, search, click, request, readText };
