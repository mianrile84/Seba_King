// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Películas y series a la carta (1.7), libres y legales: colecciones de dominio público del Internet Archive
// (archive.org). Se busca con su API pública (advancedsearch) y se lee cada título con su API de metadatos.
// Se ven como un video más: se pueden adelantar, retroceder y retomar donde quedaron.
const { request, readText } = require('./radio');

const IA = process.env.SK_IA_BASE || 'https://archive.org'; // (la variable solo se usa en pruebas)
const BASE = '(feature_films OR classic_tv OR SciFi_Horror OR film_noir OR comedy_films OR classic_cartoons OR animationandcartoons OR silent_films OR Film_Noir OR moviesandfilms OR classic_tv_commercials OR television)';
const CATS = [
  ['all', 'Todo', ''],
  ['films', 'Películas', 'collection:(feature_films OR SciFi_Horror OR film_noir OR comedy_films OR silent_films)'],
  ['tv', 'Series de TV', 'collection:(classic_tv OR television)'],
  ['noir', 'Cine negro', 'collection:(film_noir OR Film_Noir) OR subject:("film noir")'],
  ['scifi', 'Ciencia ficción y terror', 'collection:(SciFi_Horror) OR subject:(horror OR terror OR "science fiction" OR "sci-fi")'],
  ['comedy', 'Comedia', 'collection:(comedy_films) OR subject:(comedy OR comedia)'],
  ['western', 'Western', 'subject:(western OR westerns)'],
  ['anim', 'Animación', 'collection:(classic_cartoons OR animationandcartoons) OR subject:(cartoon OR cartoons OR animation OR animación OR anime)'],
  ['silent', 'Cine mudo', 'collection:(silent_films) OR subject:(silent OR "silent film")'],
  ['docs', 'Documentales', 'subject:(documentary OR documental)'],
  ['crime', 'Crimen y suspenso', 'subject:(crime OR mystery OR thriller OR detective OR suspense)'],
  ['war', 'Bélicas', 'subject:(war OR guerra OR "world war")'],
  ['adult', 'Cine erótico clásico +18', 'subject:(erotic OR erotica OR erotismo OR erótico OR erotico OR sexploitation OR burlesque OR "adult film" OR "stag film" OR nudie)']
];
const ADULT_Q = 'subject:(erotic OR erotica OR erotismo OR erótico OR erotico OR sexploitation OR burlesque OR "adult film" OR "stag film" OR nudie OR porn OR pornography)';
const LANGS = [['', 'Todos los idiomas'], ['spa', 'Español', 'language:(spa OR spanish OR español OR espanol OR castellano)'], ['eng', 'Inglés', 'language:(eng OR english)'], ['fre', 'Francés', 'language:(fre OR fra OR french OR français)'], ['ita', 'Italiano', 'language:(ita OR italian)'], ['ger', 'Alemán', 'language:(ger OR deu OR german)']];
const SORTS = { pop: 'downloads desc', new: 'publicdate desc', year: 'year asc', title: 'titleSorter asc' };
const mem = new Map();
const esc = s => String(s).replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').trim();

async function getJson(url) {
  const r = mem.get(url); if (r && Date.now() - r.at < 3600e3) return r.data;
  const res = await request(url, { Accept: 'application/json' });
  const data = JSON.parse(await readText(res, 16 * 1024 * 1024));
  mem.set(url, { at: Date.now(), data }); if (mem.size > 300) mem.delete(mem.keys().next().value);
  return data;
}

async function search(f = {}) {
  // La sección +18 solo existe si se encendió en Ajustes (confirmando la mayoría de edad)
  const cats = CATS.filter(c => c[0] !== 'adult' || f.adult);
  const cat = cats.find(c => c[0] === f.cat) || cats[0];
  const lang = LANGS.find(l => l[0] === f.lang);
  const parts = ['mediatype:movies', 'collection:' + BASE];
  if (cat[2]) parts.push('(' + cat[2] + ')');
  if (lang && lang[2]) parts.push(lang[2]);
  if (cat[0] !== 'adult') parts.push('NOT ' + ADULT_Q);
  const q = esc(f.q || '');
  if (q) parts.push(`(title:(${q}) OR subject:(${q}) OR creator:(${q}))`);
  const rows = Math.min(100, f.size || 48), page = Math.max(1, (f.page || 0) + 1);
  const p = new URLSearchParams({ q: parts.join(' AND '), rows: String(rows), page: String(page), output: 'json' });
  for (const k of ['identifier', 'title', 'year', 'downloads', 'creator', 'language', 'runtime', 'subject']) p.append('fl[]', k);
  p.append('sort[]', SORTS[f.sort] || SORTS.pop);
  try {
    const j = await getJson(`${IA}/advancedsearch.php?${p}`);
    const docs = (j.response && j.response.docs) || [];
    return {
      total: (j.response && j.response.numFound) || 0, page: page - 1, size: rows,
      items: docs.map(d => ({ id: d.identifier, title: one(d.title) || d.identifier, year: one(d.year) || '', creator: one(d.creator) || '', runtime: one(d.runtime) || '', lang: one(d.language) || '', thumb: `${IA}/services/img/${encodeURIComponent(d.identifier)}` })),
      cats: cats.map(c => [c[0], c[1]]), langs: LANGS.map(l => [l[0], l[1]])
    };
  } catch (e) { return { error: 'No pude consultar el Internet Archive: ' + (e.message || 'sin conexión'), cats: cats.map(c => [c[0], c[1]]), langs: LANGS.map(l => [l[0], l[1]]) }; }
}
const one = x => Array.isArray(x) ? x[0] : x;

// Archivos de video de un título. Si es una serie (varios capítulos), devuelve todos en orden.
const RANK = ['h.264 hd', 'h.264', 'mpeg4', '512kb mpeg4', 'h.264 ia', 'ogg video', 'matroska', 'cinepack', 'mpeg2'];
async function files(id) {
  try {
    const j = await getJson(`${IA}/metadata/${encodeURIComponent(id)}`);
    const md = j.metadata || {}, fl = j.files || [];
    const vids = fl.filter(x => /\.(mp4|m4v|webm|ogv|mkv|avi|mpe?g)$/i.test(x.name) && !/sample|trailer/i.test(x.name) && RANK.includes(String(x.format || '').toLowerCase()) || /\.(mp4|m4v)$/i.test(x.name));
    // un capítulo puede venir en varios formatos: se queda el mejor de cada uno
    const groups = new Map();
    for (const x of vids) {
      const key = (x.original || x.name).replace(/\.[^.]+$/, '').replace(/(_512kb|\.ia|_hd|_h264)$/i, '').toLowerCase();
      const r = RANK.indexOf(String(x.format || '').toLowerCase()); const score = (r < 0 ? 50 : r) + (/\.(mp4|m4v)$/i.test(x.name) ? 0 : 20);
      const g = groups.get(key); if (!g || score < g.score) groups.set(key, { ...x, score });
    }
    const list = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
    if (!list.length) return { error: 'Este título no tiene un video que se pueda ver aquí' };
    const title = one(md.title) || id, serie = list.length > 1;
    return {
      id, title, year: one(md.year) || one(md.date) || '', serie,
      items: list.map((x, i) => ({
        path: `${IA}/download/${encodeURIComponent(id)}/${x.name.split('/').map(encodeURIComponent).join('/')}`,
        kind: 'video', title: serie ? `${(x.title || x.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ')).slice(0, 90)}` : title,
        series: serie ? title : undefined, season: serie ? 1 : undefined, episode: serie ? i + 1 : undefined, duration: Number(x.length) || undefined,
        cover: `${IA}/services/img/${encodeURIComponent(id)}`, artist: serie ? title : (one(md.creator) || 'Internet Archive · dominio público'),
        vod: id, thumbed: true, tagged: true
      }))
    };
  } catch (e) { return { error: 'No pude abrir ese título: ' + (e.message || 'sin conexión') }; }
}

// ---------- 1.7.5 · canales temáticos: una década o un tema, mezclado como una transmisión ----------
// Programas (películas, series, dibujos) y comerciales de época, elegidos al azar del Internet Archive.
const PROG = {
  films: 'collection:(feature_films OR SciFi_Horror OR film_noir OR comedy_films OR silent_films)',
  tv: 'collection:(classic_tv OR television)',
  cartoons: 'collection:(classic_cartoons OR animationandcartoons) OR subject:(cartoon OR cartoons)',
  ads: 'collection:(classic_tv_commercials OR prelinger) AND subject:(commercial OR commercials OR advertising OR advertisement OR anuncio OR comercial)',
  news: 'subject:(newsreel OR newsreels OR noticiero)'
};
const countCache = new Map();
async function sample(q, n) {
  const base = new URLSearchParams({ q, rows: '0', output: 'json' });
  let total = countCache.get(q);
  if (total == null) { const j = await getJson(`${IA}/advancedsearch.php?${base}`); total = (j.response && j.response.numFound) || 0; countCache.set(q, total); }
  if (!total) return [];
  const rows = 50, pages = Math.max(1, Math.ceil(Math.min(total, 10000) / rows));
  const page = 1 + Math.floor(Math.random() * pages);
  const p = new URLSearchParams({ q, rows: String(rows), page: String(page), output: 'json' });
  for (const k of ['identifier', 'title', 'year', 'runtime']) p.append('fl[]', k);
  const j = await getJson(`${IA}/advancedsearch.php?${p}`);
  const docs = ((j.response && j.response.docs) || []).sort(() => Math.random() - 0.5).slice(0, n);
  return docs.map(d => ({ id: d.identifier, title: one(d.title) || d.identifier, year: one(d.year) || '' }));
}
// o = { from: 1930, to: 1939, kinds: ['films','tv','cartoons','news'], ads: true, lang: 'spa', theme: 'texto' }
async function channelPool(o = {}) {
  const yr = o.from ? `year:[${+o.from} TO ${+o.to || +o.from + 9}]` : '';
  const lang = LANGS.find(l => l[0] === o.lang);
  const th = esc(o.theme || '');
  const extra = [yr, lang && lang[2], th ? `(title:(${th}) OR subject:(${th}))` : '', 'NOT ' + ADULT_Q].filter(Boolean);
  const kinds = (o.kinds && o.kinds.length ? o.kinds : ['films', 'tv', 'cartoons']).filter(k => PROG[k] && k !== 'ads');
  try {
    const progs = (await Promise.all(kinds.map(k => sample(['mediatype:movies', '(' + PROG[k] + ')', ...extra].join(' AND '), 8).then(l => l.map(x => ({ ...x, kind: k }))).catch(() => [])))).flat();
    let ads = [];
    if (o.ads !== false) {
      ads = await sample(['mediatype:movies', '(' + PROG.ads + ')', yr].filter(Boolean).join(' AND '), 12).catch(() => []);
      if (ads.length < 4) ads = ads.concat(await sample('mediatype:movies AND (' + PROG.ads + ')', 12).catch(() => []));
    }
    return { programs: progs.sort(() => Math.random() - 0.5), ads: ads.map(x => ({ ...x, kind: 'ad' })) };
  } catch (e) { return { error: 'No pude armar el canal: ' + (e.message || 'sin conexión'), programs: [], ads: [] }; }
}
module.exports = { search, files, channelPool, CATS, LANGS };
