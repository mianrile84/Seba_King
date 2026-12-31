// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Televisión en vivo por internet: listas M3U de canales gratuitos y legales.
// · iptv-org (github.com/iptv-org/iptv): catálogo público de canales libres, por país, idioma y categoría.
// · Servicios extra (se pueden apagar): Free-TV (github.com/Free-TV/IPTV), que reúne canales gratuitos con
//   publicidad de Pluto TV, Plex, Samsung TV Plus, Roku y otros.
// Nada de listas de canales de pago: solo lo que se emite gratis.
const fs = require('fs');
const path = require('path');
const { request, readText } = require('./radio');

const IPTV = 'https://iptv-org.github.io/iptv/';
const SOURCES = [
  { id: 'co', name: 'Colombia', url: IPTV + 'countries/co.m3u' },
  { id: 'spa', name: 'En español', url: IPTV + 'languages/spa.m3u' },
  { id: 'news', name: 'Noticias', url: IPTV + 'categories/news.m3u' },
  { id: 'music', name: 'Música', url: IPTV + 'categories/music.m3u' },
  { id: 'movies', name: 'Películas', url: IPTV + 'categories/movies.m3u' },
  { id: 'series', name: 'Series', url: IPTV + 'categories/series.m3u' },
  { id: 'kids', name: 'Infantil', url: IPTV + 'categories/kids.m3u' },
  { id: 'documentary', name: 'Documentales', url: IPTV + 'categories/documentary.m3u' },
  { id: 'culture', name: 'Cultura', url: IPTV + 'categories/culture.m3u' },
  { id: 'sports', name: 'Deportes', url: IPTV + 'categories/sports.m3u' },
  { id: 'freetv', name: 'Pluto TV, Plex, Samsung TV Plus y más', extra: true, url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8' }
];
const ADULT = /\b(xxx|adult|adultos|porn|18\+)\b/i;

let cacheDir = null, custom = [];
// Fuentes propias: cualquier lista M3U de un servidor (la agregas tú en la app)
const hashId = u => 'u' + require('crypto').createHash('md5').update(u).digest('hex').slice(0, 10);
function setCustom(l) { custom = (l || []).filter(x => x && /^https?:\/\//i.test(x.url)).map(x => ({ id: x.id || hashId(x.url), name: x.name || x.url.replace(/^https?:\/\//, '').split('/')[0], url: x.url, custom: true })); return custom; }
function all(extra) { return [...SOURCES.filter(s => extra !== false || !s.extra), ...custom]; }
function init(dir) { cacheDir = path.join(dir, 'tv'); try { fs.mkdirSync(cacheDir, { recursive: true }); } catch (e) {} }

// Lee una lista M3U con atributos (#EXTINF tvg-logo, group-title…) y opciones de VLC (agente, referer)
function parseM3U(text, base) {
  const out = []; let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      const attrs = {}; l.replace(/([\w-]+)="([^"]*)"/g, (m, k, v) => { attrs[k.toLowerCase()] = v; return m; });
      const name = l.slice(l.lastIndexOf(',') + 1).trim();
      cur = { name, logo: attrs['tvg-logo'] || '', group: attrs['group-title'] || '', tvgId: attrs['tvg-id'] || '', country: attrs['tvg-country'] || '' };
      if (attrs['http-referrer']) cur.ref = attrs['http-referrer'];
      if (attrs['http-user-agent']) cur.ua = attrs['http-user-agent'];
    } else if (l.startsWith('#EXTVLCOPT:')) {
      if (!cur) cur = {};
      const m = /^#EXTVLCOPT:http-(referrer|user-agent)=(.*)$/i.exec(l);
      if (m) cur[m[1].toLowerCase() === 'referrer' ? 'ref' : 'ua'] = m[2].trim();
    } else if (!l.startsWith('#')) {
      // solo direcciones de verdad: o vienen después de un #EXTINF, o ya son http(s) completas
      if (!cur && !/^https?:\/\//i.test(l)) continue;
      let url = l; try { url = new URL(l, base).toString(); } catch (e) {}
      if (/^https?:\/\//i.test(url)) {
        const ch = { ...(cur || {}), url }; if (!ch.name) ch.name = url.replace(/^https?:\/\//, '').split('/')[0];
        // marcas de iptv-org en el nombre: [Geo-blocked], [Not 24/7]
        ch.geo = /\[geo-?blocked\]/i.test(ch.name); ch.not247 = /\[not 24\/7\]/i.test(ch.name);
        ch.name = ch.name.replace(/\s*\[(geo-?blocked|not 24\/7)\]/ig, '').trim();
        if (!ADULT.test(ch.group || '') && !ADULT.test(ch.name)) out.push(ch);
      }
      cur = null;
    }
  }
  return out;
}

async function fetchText(url, headers, max) { const res = await request(url, headers || {}); const t = await readText(res, max || 8 * 1024 * 1024); return { text: t, finalUrl: res.finalUrl || url }; }

// Canales de una fuente, con caché de 6 horas (y si no hay internet, la última copia guardada)
async function list(id, opts = {}) {
  const src = all(true).find(s => s.id === id); if (!src) return { error: 'Fuente desconocida' };
  const file = cacheDir ? path.join(cacheDir, id + '.m3u') : null;
  let st = null; try { st = file && fs.statSync(file); } catch (e) {}
  const fresh = st && Date.now() - st.mtimeMs < 6 * 3600e3;
  if (!fresh || opts.refresh) {
    try { const { text, finalUrl } = await fetchText(src.url); const ch = parseM3U(text, finalUrl); if (ch.length && file) fs.writeFileSync(file, text); return { channels: ch, source: src, at: Date.now() }; }
    catch (e) { if (!st) return { error: 'No pude traer los canales: ' + (e.message || 'sin conexión') }; }
  }
  try { return { channels: parseM3U(fs.readFileSync(file, 'utf8'), src.url), source: src, at: st.mtimeMs, cached: !fresh }; }
  catch (e) { return { error: 'No pude leer los canales guardados' }; }
}

// De una lista HLS maestra elige la mejor calidad hasta 1080p; devuelve también si el video es H.264
async function resolveStream(url, headers) {
  if (!/\.m3u8?(\?|$)/i.test(url) && !/m3u8|playlist|manifest|hls/i.test(url)) return { url, avc: null };
  let r; try { r = await fetchText(url, headers, 2 * 1024 * 1024); } catch (e) { return { url, avc: null, error: e.message }; }
  const t = r.text;
  if (!/#EXTM3U/.test(t)) return { url: r.finalUrl, avc: null };
  if (!/#EXT-X-STREAM-INF/i.test(t)) return { url: r.finalUrl, avc: null }; // ya es la lista de un solo nivel
  const lines = t.split(/\r?\n/), vars = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^#EXT-X-STREAM-INF/i.test(lines[i])) continue;
    const a = lines[i];
    const bw = +((/BANDWIDTH=(\d+)/i.exec(a) || [])[1] || 0);
    const h = +((/RESOLUTION=\d+x(\d+)/i.exec(a) || [])[1] || 0);
    const codecs = (/CODECS="([^"]*)"/i.exec(a) || [])[1] || '';
    let j = i + 1; while (j < lines.length && (!lines[j].trim() || lines[j].startsWith('#'))) j++;
    if (lines[j]) vars.push({ bw, h, codecs, url: new URL(lines[j].trim(), r.finalUrl).toString() });
  }
  if (!vars.length) return { url: r.finalUrl, avc: null };
  const ok = vars.filter(v => !v.h || v.h <= 1080);
  const pick = (ok.length ? ok : vars).sort((a, b) => (b.h - a.h) || (b.bw - a.bw))[0];
  const avc = pick.codecs ? /avc1|avc3/i.test(pick.codecs) : null;
  return { url: pick.url, avc, height: pick.h };
}

function sources(extra) { return all(extra).map(({ id, name, extra, custom, url }) => ({ id, name, extra: !!extra, custom: !!custom, url: custom ? url : undefined })); }

// Revisa una lista antes de agregarla como fuente: que se pueda leer y que traiga canales
async function probeSource(url) {
  try { const { text, finalUrl } = await fetchText(url); if (!/#EXT(M3U|INF)/i.test(text)) return { error: 'Esa dirección no tiene una lista de canales (M3U)' }; const ch = parseM3U(text, finalUrl); return ch.length ? { ok: true, count: ch.length, id: hashId(url) } : { error: 'Esa dirección no tiene una lista de canales (M3U)' }; }
  catch (e) { return { error: 'No pude leer esa lista: ' + (e.message || 'sin conexión') }; }
}

// Motor de búsqueda: busca un canal en todas las fuentes a la vez (usa lo guardado si está fresco)
async function searchAll(q, extra) {
  const toks = String(q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return { results: [] };
  const srcs = all(extra), out = [], seen = new Set(); let errors = 0, i = 0;
  const worker = async () => {
    while (i < srcs.length) {
      const s = srcs[i++]; const r = await list(s.id);
      if (!r || r.error) { errors++; continue; }
      for (const c of r.channels) {
        if (seen.has(c.url)) continue;
        const h = [c.name, c.group, c.country].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        if (toks.every(t => h.includes(t))) { seen.add(c.url); out.push({ ...c, src: s.name }); }
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return { results: out.slice(0, 500), total: out.length, errors, sources: srcs.length };
}
module.exports = { init, list, sources, parseM3U, resolveStream, setCustom, probeSource, searchAll };
