// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Televisión en vivo por internet (1.7: catálogo único con filtros).
// · iptv-org (github.com/iptv-org/iptv): catálogo público de canales libres. Se leen sus tres índices
//   (por categoría, por idioma y por país) y se unen: así cada canal sabe de qué es, en qué idioma y de dónde.
//   Incluye los canales gratis de Pluto TV, Samsung TV Plus, Roku y otros servicios con publicidad.
// · Servicios extra (se pueden apagar): Free-TV (github.com/Free-TV/IPTV).
// · Mis fuentes: listas M3U que agrega la persona, bajo su propia decisión y responsabilidad.
// Nada de listas de canales de pago: solo lo que se emite gratis.
const fs = require('fs');
const path = require('path');
const { request, readText } = require('./radio');

const RAW = 'https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/';
const PAGES = 'https://iptv-org.github.io/iptv/';
const IDX = { cat: 'index.category.m3u', lang: 'index.language.m3u', country: 'index.country.m3u' };
const FREETV = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';
// Las fuentes de antes (1.6) se siguen entendiendo, por si quedaron guardadas
const SOURCES = [
  { id: 'iptv', name: 'Canales abiertos (iptv-org)' },
  { id: 'freetv', name: 'Free-TV', extra: true, url: FREETV }
];
// Contenido para adultos: se marca (no se borra) y solo se muestra con la sección +18 encendida.
// Ojo: «Adult Swim», «Adult Animation» o «Pop Adult» no son de adultos.
const ADULT_G = /^\s*(xxx|adult[oa]?s?|for adults|\+?18\+?|er[oó]tic\w*|porn\w*)\s*$/i;
const ADULT_N = /\b(xxx|porn\w*|er[oó]tic\w*|hentai|playboy|hustler|brazzers|dorcel|redlight|private tv|venus tv|\+18|18\+)(?=\W|$)/i;
const isAdult = (name, group) => ADULT_G.test(group || '') || ADULT_N.test(name || '');

// ---------- tipos: así se ve el catálogo ----------
const TIPOS = [
  ['news', 'Noticias'], ['sports', 'Deportes'], ['movies', 'Películas'], ['series', 'Series'],
  ['mono', 'Canales de una serie'], ['anime', 'Anime'], ['kids', 'Infantil y animación'], ['music', 'Música'],
  ['docs', 'Documentales'], ['culture', 'Cultura y educación'], ['ent', 'Entretenimiento'], ['general', 'Generalistas'],
  ['religion', 'Religión'], ['shop', 'Compras'], ['adult', 'Adultos +18']
];
const CAT2TIPO = {
  news: 'news', weather: 'news', business: 'news', sports: 'sports', movies: 'movies', series: 'series',
  kids: 'kids', animation: 'kids', family: 'kids', music: 'music', documentary: 'docs', science: 'docs', travel: 'docs', outdoor: 'docs',
  culture: 'culture', education: 'culture', legislative: 'culture', public: 'culture',
  entertainment: 'ent', comedy: 'ent', lifestyle: 'ent', cooking: 'ent', classic: 'ent', relax: 'ent', interactive: 'ent', auto: 'ent',
  religious: 'religion', shop: 'shop', general: 'general', undefined: 'general', xxx: 'adult'
};
// Grupos de listas traídas por la persona (en español o inglés): «Noticias», «Películas», «Kids»…
const GROUP_TIPO = [
  ['adult', /\b(xxx|adult[oa]?s?|\+?18\+?|er[oó]tic\w*|porn\w*)\b/i], ['news', /\b(noticias?|news|informativos?)\b/i], ['sports', /\b(deportes?|sports?|f[uú]tbol)\b/i],
  ['anime', /\banime\b/i], ['movies', /\b(pel[ií]culas?|cine|movies?|films?|vod)\b/i], ['series', /\b(series|novelas?|telenovelas?)\b/i],
  ['kids', /\b(infantil(es)?|niñ[oa]s|kids|animaci[oó]n|animation|cartoons?|family|familia)\b/i], ['music', /\b(m[uú]sica|music|radio)\b/i],
  ['docs', /\b(documentales?|documentary|ciencia|science|naturaleza|nature|history|historia)\b/i], ['culture', /\b(cultura|culture|educaci[oó]n|education|educativos?)\b/i],
  ['ent', /\b(entretenimiento|entertainment|variedades|comedia|comedy|lifestyle|cocina|cooking)\b/i], ['religion', /\b(religi[oó]n|religious|cristian\w*|cat[oó]lic\w*|iglesia)\b/i],
  ['shop', /\b(compras|shop\w*)\b/i], ['general', /\b(general|generalistas?|nacionales?|locales?|regionales?)\b/i]
];
const LANG_GUESS = { CO: 'Spanish', MX: 'Spanish', AR: 'Spanish', ES: 'Spanish', CL: 'Spanish', PE: 'Spanish', VE: 'Spanish', EC: 'Spanish', UY: 'Spanish', PY: 'Spanish', BO: 'Spanish', CR: 'Spanish', PA: 'Spanish', DO: 'Spanish', GT: 'Spanish', HN: 'Spanish', SV: 'Spanish', NI: 'Spanish', CU: 'Spanish', PR: 'Spanish', US: 'English', GB: 'English', UK: 'English', CA: 'English', AU: 'English', BR: 'Portuguese', PT: 'Portuguese', FR: 'French', IT: 'Italian', DE: 'German' };
const LANG_CODE = { spa: 'Spanish', es: 'Spanish', eng: 'English', en: 'English', por: 'Portuguese', pt: 'Portuguese', fra: 'French', fre: 'French', fr: 'French', ita: 'Italian', it: 'Italian', deu: 'German', ger: 'German', de: 'German' };
const ANIME = /\b(anime|anim[eé]s|crunchyroll|hidive|retrocrush|naruto|boruto|one piece|dragon ?ball|pok[eé]mon|yu-?gi-?oh|sailor moon|detective conan|caso cerrado conan|gundam|toei|otaku|bleach|digimon|captain tsubasa|super campeones|inuyasha|hunter x hunter|death note|beyblade|doraemon|shin ?chan|mazinger|saint seiya|caballeros del zodiaco)\b/i;
const GUESS = [
  ['news', /\b(news|noticias|noticia|24 ?h|24\/7 news|cnn|bbc world|euronews|telesur|al jazeera|weather|clima|informativo)\b/i],
  ['sports', /\b(sports?|deportes?|f[uú]tbol|soccer|espn|fox sports|nba|nfl|golf|tennis|racing|motor|fight|boxing|wwe|ufc)\b/i],
  ['movies', /\b(movies?|pel[ií]culas?|cine|cinema|film|films|filmrise|vod movies)\b/i],
  ['kids', /\b(kids|niñ[oa]s|infantil|cartoons?|toons?|junior|baby|pequeñ\w*|nick|disney)\b/i],
  ['music', /\b(music|m[uú]sica|hits|radio|mtv|vevo|concerts?|karaoke)\b/i],
  ['docs', /\b(docs?|document\w*|history|historia|nature|naturaleza|discovery|science|ciencia|travel|viajes|wild)\b/i],
  ['series', /\b(series|novelas?|telenovelas?|sitcom|drama|crime|crimen|true crime)\b/i],
  ['religion', /\b(church|iglesia|gospel|catholic|cat[oó]lic\w*|cristian\w*|christian|biblia|bible|ewtn|god|dios|islam|quran)\b/i],
  ['shop', /\b(shop|shopping|compras|qvc|hsn|teleshop)\b/i]
];
const FAST = new Set(['Pluto TV', 'Samsung TV Plus', 'Roku', 'Plex', 'Xumo', 'Rakuten TV', 'Tubi', 'Stirr', 'DistroTV']);
const GENERIC = /\b(pluto|tv|channel|canal|network|movies?|pel[ií]culas|cine|cinema|film|news|noticias|classics?|cl[aá]sic[oa]s|series|kids|niñ[oa]s|plus|now|hits|best|world|live|vivo|sports?|deportes|comedy|comedia|drama|crime|crimen|horror|terror|western|action|acci[oó]n|reality|music|m[uú]sica|toons?|cartoons?|retro|family|familia|food|cocina|travel|viajes|docs?|documentales?|history|historia|nature|naturaleza|investiga\w*|gaming|games|juegos|anime|stories|historias|favorites|favoritos|collection|colecci[oó]n|presents|originals?|vintage|weekly|daily|style|home|casa|outdoor|science|ciencia|lifestyle|thrillers?|mysteries|misterio|romance|love|amor|novelas?|telenovelas?|latino|en espa[nñ]ol|movie\w*|film\w*|nick\w*|motor\w*|rocks|runtime|viaplay|viafree|picks|club|universe|teen|cl[aá]ssico|good times|reino|natura|naturescape|haunt\w*)\b/i;

function service(url, fallback) {
  const u = String(url).toLowerCase();
  if (/youtube(-nocookie)?\.com\/embed\//.test(u)) return 'YouTube en vivo';
  if (u.includes('jmp2.uk/plu-') || u.includes('pluto.tv')) return 'Pluto TV';
  if (u.includes('jmp2.uk/stvp-') || u.includes('jmp2.uk/sam-') || /samsung/.test(u.split('/')[2] || '')) return 'Samsung TV Plus';
  if (u.includes('jmp2.uk/rok-') || /roku/.test(u.split('/')[2] || '')) return 'Roku';
  const h = u.split('/')[2] || '';
  if (/plex/.test(h)) return 'Plex';
  if (/xumo/.test(h)) return 'Xumo';
  if (/rakuten/.test(h)) return 'Rakuten TV';
  if (/tubi/.test(h)) return 'Tubi';
  if (/stirr/.test(h)) return 'Stirr';
  if (/distro/.test(h)) return 'DistroTV';
  return fallback;
}

// Nombres en español
let dnRegion = null; try { dnRegion = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (e) {}
const LANG_ES = { English: 'Inglés', Spanish: 'Español', Portuguese: 'Portugués', French: 'Francés', Italian: 'Italiano', German: 'Alemán', Arabic: 'Árabe', Russian: 'Ruso', Chinese: 'Chino', Hindi: 'Hindi', Japanese: 'Japonés', Korean: 'Coreano', Turkish: 'Turco', Dutch: 'Neerlandés', Romanian: 'Rumano', Persian: 'Persa', Indonesian: 'Indonesio', Hungarian: 'Húngaro', Ukrainian: 'Ucraniano', Tamil: 'Tamil', Danish: 'Danés', Vietnamese: 'Vietnamita', Czech: 'Checo', Polish: 'Polaco', Swedish: 'Sueco', Bulgarian: 'Búlgaro', Bengali: 'Bengalí', Greek: 'Griego', Serbian: 'Serbio', Croatian: 'Croata', Hebrew: 'Hebreo', Thai: 'Tailandés', Malay: 'Malayo', Catalan: 'Catalán', Basque: 'Euskera', Galician: 'Gallego', Norwegian: 'Noruego', Finnish: 'Finés', Albanian: 'Albanés', Urdu: 'Urdu', Tagalog: 'Tagalo', Filipino: 'Filipino', Slovak: 'Eslovaco', Slovenian: 'Esloveno', Lithuanian: 'Lituano', Latvian: 'Letón', Estonian: 'Estonio', Georgian: 'Georgiano', Armenian: 'Armenio', Kurdish: 'Kurdo', Azerbaijani: 'Azerí', Kazakh: 'Kazajo', Uzbek: 'Uzbeko', Swahili: 'Suajili', Telugu: 'Telugu', Malayalam: 'Malayalam', Kannada: 'Canarés', Marathi: 'Maratí', Punjabi: 'Panyabí', Gujarati: 'Guyaratí', Nepali: 'Nepalí', Sinhala: 'Cingalés', Pashto: 'Pastún', Macedonian: 'Macedonio', Bosnian: 'Bosnio', Icelandic: 'Islandés', Irish: 'Irlandés', Welsh: 'Galés', Quechua: 'Quechua', Guarani: 'Guaraní', Haitian: 'Criollo haitiano', Latin: 'Latín' };
function countryName(code) {
  if (code === 'INT') return 'Internacional';
  if (code === 'UK') code = 'GB';
  try { const n = dnRegion && dnRegion.of(code); if (n && n !== code) return n; } catch (e) {}
  return code;
}

// ---------- YouTube en vivo (1.7.1) ----------
// Se ven con el reproductor oficial de YouTube (insertado), como en cualquier página web.
// Solo se aceptan direcciones que se pueden insertar: un video (watch?v=, youtu.be, /live/) o un canal (/channel/UC…).
function ytEmbed(u) {
  u = String(u || '').trim();
  let m = /youtube(?:-nocookie)?\.com\/embed\/live_stream\?channel=(UC[\w-]{22})/i.exec(u) || /youtube\.com\/channel\/(UC[\w-]{22})/i.exec(u);
  if (m) return 'https://www.youtube.com/embed/live_stream?channel=' + m[1];
  m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(u);
  if (m) return 'https://www.youtube.com/embed/' + m[1];
  return null;
}
// Canales oficiales que transmiten en vivo todo el día en YouTube
const YT = [
  ['DW Español', 'UCT4Jg8h03dD0iN3Pb5L0PMA', 'news', 'Spanish', 'DE'],
  ['France 24 Español', 'UCUdOoVWuWmgo1wByzcsyKDQ', 'news', 'Spanish', 'FR'],
  ['France 24 English', 'UCQfwfsi5VrQ8yKZ-UWmAEFg', 'news', 'English', 'FR'],
  ['DW News', 'UCknLrEdhRCp1aegoMqRaCZg', 'news', 'English', 'DE'],
  ['Al Jazeera English', 'UCNye-wNBqNL5ZzHSJj3l8Bg', 'news', 'English', 'QA'],
  ['Sky News', 'UCoMdktPbSTixAyNGwb-UYkQ', 'news', 'English', 'GB'],
  ['Bloomberg Television', 'UCIALMKvObZNtJ6AmdCLP7Lg', 'news', 'English', 'US'],
  ['ABC News', 'UCBi2mrWuNuyYy4gbM6fU18Q', 'news', 'English', 'US'],
  ['NHK WORLD-JAPAN', 'UCSPEjw8F2nQDtmUKPFNF7_A', 'news', 'English', 'JP'],
  ['NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ', 'docs', 'English', 'US'],
  ['explore.org · cámaras de naturaleza', 'UC-2KSeUU5SMCX6XLRD-AEvw', 'docs', 'English', 'US'],
  ['Lofi Girl', 'UCSJ4gkVC6NrvII8umztf0Ow', 'music', 'English', 'FR'],
  ['Chillhop Music', 'UCOxqgCwgOqC2lMqC5PYz_Dg', 'music', 'English', 'NL']
];

let cacheDir = null, custom = [], cat = null, catAt = 0, catBusy = null, adultOn = false;
const hashId = u => 'u' + require('crypto').createHash('md5').update(u).digest('hex').slice(0, 10);
function setCustom(l) { custom = (l || []).filter(x => x && /^https?:\/\//i.test(x.url)).map(x => ({ id: x.id || hashId(x.url), name: x.name || x.url.replace(/^https?:\/\//, '').split('/')[0], url: x.url, tipo: x.tipo || '', custom: true })); cat = null; return custom; }
// 1.7.3: categorías creadas por la persona (p. ej. «Clásicos de los 80»); se guardan como 'u:<nombre>'
let userCats = [];
function setCats(l) { userCats = (l || []).filter(x => x && x.id && x.name); }
const catLabel = k => { const t = TIPOS.find(x => x[0] === k); if (t) return t[1]; const u = userCats.find(x => x.id === k); return u ? u.name : String(k).replace(/^u:/, ''); };
function setAdult(v) { adultOn = !!v; }
function all(extra) { return [...SOURCES.filter(s => extra !== false || !s.extra), ...custom]; }
function init(dir) { cacheDir = path.join(dir, 'tv'); try { fs.mkdirSync(cacheDir, { recursive: true }); } catch (e) {} }

// Lee una lista M3U con atributos (#EXTINF tvg-logo, group-title…) y opciones de VLC (agente, referer).
// Ya no descarta lo de adultos: lo marca, y solo se muestra si se encendió esa sección en Ajustes.
function parseM3U(text, base) {
  const out = []; let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      const attrs = {}; l.replace(/([\w-]+)="([^"]*)"/g, (m, k, v) => { attrs[k.toLowerCase()] = v; return m; });
      const name = l.slice(l.lastIndexOf(',') + 1).trim();
      cur = { name, logo: attrs['tvg-logo'] || '', group: attrs['group-title'] || '', tvgId: attrs['tvg-id'] || '', country: attrs['tvg-country'] || '', lang: attrs['tvg-language'] || '' };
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
        // marcas en el nombre: [Geo-blocked], [Not 24/7] (iptv-org) y Ⓖ Ⓢ Ⓨ (Free-TV)
        ch.geo = /geo-?blocked|Ⓖ/i.test(ch.name); ch.not247 = /not 24\/7/i.test(ch.name);
        ch.name = ch.name.replace(/\s*\[[^\]]*(geo-?blocked|24\/7)[^\]]*\]/ig, '').replace(/[\u24b6-\u24e9]/g, '').trim();
        ch.adult = isAdult(ch.name, ch.group);
        out.push(ch);
      }
      cur = null;
    }
  }
  return out;
}
const visible = l => adultOn ? l : l.filter(c => !c.adult);

async function fetchText(url, headers, max) { const res = await request(url, headers || {}); const t = await readText(res, max || 12 * 1024 * 1024); return { text: t, finalUrl: res.finalUrl || url }; }

// Trae una lista con caché en disco (horas) y, si no hay internet, la última copia guardada
async function cached(name, urls, hours, refresh) {
  const file = cacheDir ? path.join(cacheDir, name) : null;
  let st = null; try { st = file && fs.statSync(file); } catch (e) {}
  const fresh = st && Date.now() - st.mtimeMs < hours * 3600e3;
  if (!fresh || refresh) {
    let lastErr = null;
    for (const u of urls) {
      try { const { text } = await fetchText(u); if (/#EXTINF/.test(text)) { if (file) fs.writeFileSync(file, text); return { text, at: Date.now() }; } lastErr = new Error('lista vacía'); }
      catch (e) { lastErr = e; }
    }
    if (!st) throw lastErr || new Error('sin conexión');
  }
  return { text: fs.readFileSync(file, 'utf8'), at: st.mtimeMs, stale: !fresh };
}

// ---------- el catálogo: todo unido y clasificado ----------
const stripId = id => String(id || '').replace(/@.*$/, '').toLowerCase();
const idCountry = id => { const m = /\.([a-z]{2})(@|$)/i.exec(String(id || '')); return m ? m[1].toUpperCase() : ''; };
function classify(c) {
  const t = new Set();
  for (const k of c.cats) { const x = CAT2TIPO[k]; if (x) t.add(x); }
  const name = c.name + ' ' + (c.group || '');
  if (!t.size && c.group) for (const [k, re] of GROUP_TIPO) if (re.test(c.group)) t.add(k);
  if (ANIME.test(c.name)) t.add('anime');
  if (![...t].some(x => x !== 'general')) for (const [k, re] of GUESS) if (re.test(name)) t.add(k);
  if (/^vod\b/i.test(c.group || '')) t.add('movies');
  // Canal de una sola serie (como «MacGyver» o «One Piece» de Pluto TV): servicio gratuito con publicidad,
  // de series, animación o comedia, y cuyo nombre no es genérico (no dice «Pluto TV…», «Movies», «Kids»…)
  const bare = c.name.replace(/\([^)]*\)/g, '').replace(/\s*[–-]\s*(Pluto TV|Samsung TV Plus|Plex|Roku|Xumo|Rakuten TV)$/i, '').replace(/\s+(BR|CA|FR|DE|ES|IT|UK|GB|US|MX|AR|CL|CO|LATAM|LatAm|DK|NO|SE|AT|CH)$/i, '').trim();
  if (FAST.has(c.svc) && (t.has('series') || t.has('kids') || t.has('ent') || t.has('anime') || t.has('movies')) && !GENERIC.test(bare) && bare.length >= 3) t.add('mono');
  if (c.adult) { t.clear(); t.add('adult'); }
  if (!t.size) t.add('general');
  c.tipos = [...t];
}
async function catalog(o = {}) {
  if (cat && !o.refresh && Date.now() - catAt < 6 * 3600e3) return cat;
  if (catBusy) return catBusy;
  catBusy = (async () => {
    const byUrl = new Map(), errors = [];
    let at = 0, stale = false;
    const add = (ch, extra) => {
      let c = byUrl.get(ch.url);
      if (!c) { c = { name: ch.name, logo: ch.logo || '', url: ch.url, ua: ch.ua, ref: ch.ref, tvgId: ch.tvgId || '', geo: ch.geo, not247: ch.not247, adult: ch.adult, cats: new Set(), langs: new Set(), countries: new Set(), svc: '', src: extra.src }; byUrl.set(ch.url, c); }
      if (extra.cat) c.cats.add(extra.cat.toLowerCase());
      if (extra.lang) c.langs.add(extra.lang);
      if (extra.country) c.countries.add(extra.country);
      if (!c.logo && ch.logo) c.logo = ch.logo;
      if (ch.adult) c.adult = true;
      return c;
    };
    // iptv-org: los tres índices
    const txt = {};
    await Promise.all(Object.entries(IDX).map(async ([k, f]) => {
      try { const r = await cached('iptv-' + k + '.m3u', [RAW + f, PAGES + f], 12, o.refresh); txt[k] = r.text; at = Math.max(at, r.at); stale = stale || !!r.stale; }
      catch (e) { errors.push('iptv-org (' + k + '): ' + (e.message || 'sin conexión')); }
    }));
    if (txt.cat) for (const ch of parseM3U(txt.cat)) add(ch, { cat: ch.group, src: 'iptv' });
    if (txt.lang) for (const ch of parseM3U(txt.lang)) add(ch, { lang: ch.group, src: 'iptv' });
    if (txt.country) {
      const chs = parseM3U(txt.country), votes = {};
      for (const ch of chs) { const cc = idCountry(ch.tvgId); if (cc && ch.group) { const v = votes[ch.group] = votes[ch.group] || {}; v[cc] = (v[cc] || 0) + 1; } }
      const code = {}; for (const [g, v] of Object.entries(votes)) code[g] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0];
      code.International = 'INT';
      for (const ch of chs) add(ch, { country: code[ch.group] || idCountry(ch.tvgId) || '', src: 'iptv' });
    }
    // categorías e idiomas por identificador, para completar a los de Free-TV y a las fuentes propias
    const byId = new Map(); for (const c of byUrl.values()) if (c.tvgId) { const k = stripId(c.tvgId); if (!byId.has(k)) byId.set(k, c); }
    const inherit = c => { const m = c.tvgId && byId.get(stripId(c.tvgId)); if (m && m !== c) { if (!c.cats.size) m.cats.forEach(x => c.cats.add(x)); if (!c.langs.size) m.langs.forEach(x => c.langs.add(x)); if (!c.logo) c.logo = m.logo; } };
    if (o.extra !== false) {
      try {
        const r = await cached('freetv.m3u', [FREETV], 12, o.refresh); at = Math.max(at, r.at);
        for (const ch of parseM3U(r.text)) {
          if (/mjh\.nz/i.test(ch.url)) continue; // listas retiradas
          if (/youtube\.com|youtu\.be/i.test(ch.url)) { const e = ytEmbed(ch.url); if (!e) continue; ch.url = e; } // YouTube: solo lo que se puede insertar
          const c = add(ch, { country: (ch.country || '').toUpperCase().split(/[;,]/)[0], src: 'freetv' });
          if (/^vod\b/i.test(ch.group)) c.group = ch.group;
          inherit(c);
        }
      } catch (e) { errors.push('Free-TV: ' + (e.message || 'sin conexión')); }
    }
    for (const [name, id, cat, lang, cc] of YT) {
      const c = add({ name, url: 'https://www.youtube.com/embed/live_stream?channel=' + id, logo: '' }, { cat: cat === 'docs' ? 'documentary' : cat, lang, country: cc, src: 'yt' });
      c.yt = true;
    }
    for (const s of custom) {
      try {
        const r = await cached(s.id + '.m3u', [s.url], 6, o.refresh);
        for (const ch of parseM3U(r.text, s.url)) {
          if (/youtube\.com|youtu\.be/i.test(ch.url)) { const e = ytEmbed(ch.url); if (!e) continue; ch.url = e; }
          const c = add(ch, { cat: ch.group && CAT2TIPO[ch.group.toLowerCase()] ? ch.group : '', country: (ch.country || '').toUpperCase().split(/[;,]/)[0], src: s.id });
          c.group = c.group || ch.group; c.mine = s.name; inherit(c); if (s.tipo) c.forceTipo = s.tipo;
          if (!c.langs.size) { const l = String(ch.lang || '').split(/[;,]/)[0].trim(); const L = LANG_CODE[l.toLowerCase()] || (l ? l[0].toUpperCase() + l.slice(1).toLowerCase() : LANG_GUESS[[...c.countries][0]]); if (L) c.langs.add(L); }
        }
      } catch (e) { errors.push(s.name + ': ' + (e.message || 'sin conexión')); }
    }
    const list = [], seenName = new Map();
    for (const c of byUrl.values()) {
      c.svc = service(c.url, c.mine || (c.src === 'freetv' ? 'Free-TV' : 'Canales abiertos'));
      // el mismo canal en dos listas (p. ej. «X» y «X – Pluto TV»): queda uno solo, con lo de ambos
      c.name = c.name.replace(/\s*[–-]\s*(Pluto TV|Samsung TV Plus|Plex|Roku|Xumo|Rakuten TV)$/i, '') || c.name;
      if (c.svc !== 'Canales abiertos' && c.svc !== 'Free-TV' && !c.mine) {
        const k = norm(c.name.replace(/\([^)]*\)/g, '')).replace(/[^a-z0-9]+/g, '') + '|' + c.svc;
        const o = seenName.get(k);
        if (o) { c.cats.forEach(x => o.cats.add(x)); c.langs.forEach(x => o.langs.add(x)); c.countries.forEach(x => o.countries.add(x)); if (!o.logo) o.logo = c.logo; continue; }
        seenName.set(k, c);
      }
      list.push(c);
    }
    for (const c of list) {
      c.cats = [...c.cats]; c.langs = [...c.langs]; c.countries = [...c.countries].filter(Boolean);
      if (!c.countries.length) { const cc = idCountry(c.tvgId); if (cc) c.countries.push(cc); }
      classify(c);
      // la categoría que eligió la persona para su fuente manda sobre lo que traiga la lista
      if (c.forceTipo) { c.tipos = [c.forceTipo]; if (c.forceTipo === 'adult') c.adult = true; }
      c.h = norm([c.name, c.group, c.svc, ...c.countries.map(countryName), ...c.langs.map(l => LANG_ES[l] || l)].join(' '));
      c.near = c.langs.includes('Spanish') || c.countries.includes('CO') ? 0 : 1;
    }
    list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    list.forEach((c, i) => { c.id = i; });
    if (!list.length) throw new Error(errors[0] || 'No pude traer los canales');
    cat = { list, at, stale, errors }; catAt = Date.now();
    return cat;
  })();
  try { return await catBusy; } finally { catBusy = null; }
}
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// 1.7.2: clasifica una lista suelta (Mis canales, M3U importadas): tipo, idioma y país.
// Si el canal ya está en el catálogo, toma lo que ya se sabe de él; si no, lo deduce del grupo, del nombre y del país.
async function classifyList(list) {
  let byUrl = null; try { if (cat) byUrl = new Map(cat.list.map(c => [c.url, c])); } catch (e) {}
  return (list || []).map(ch => {
    const k = byUrl && byUrl.get(ch.url);
    if (k) return { url: ch.url, tipos: k.tipos, langs: k.langs, countries: k.countries, adult: !!k.adult || k.tipos.includes('adult') };
    const countries = String(ch.country || '').toUpperCase().split(/[;,\s]+/).filter(x => /^[A-Z]{2,3}$/.test(x));
    if (!countries.length) { const cc = idCountry(ch.tvgId); if (cc) countries.push(cc); }
    const langs = String(ch.lang || '').split(/[;,]+/).map(x => x.trim()).filter(Boolean).map(x => LANG_CODE[x.toLowerCase()] || (x[0].toUpperCase() + x.slice(1).toLowerCase()));
    if (!langs.length && countries[0] && LANG_GUESS[countries[0]]) langs.push(LANG_GUESS[countries[0]]);
    const c = { name: ch.name || '', group: ch.group || '', cats: [], svc: service(ch.url, ''), adult: !!ch.adult || isAdult(ch.name, ch.group) };
    classify(c);
    return { url: ch.url, tipos: c.tipos, langs, countries, adult: c.tipos.includes('adult') };
  });
}
function names(o) { return { country: (o.countries || []).map(x => [x, countryName(x)]), lang: (o.langs || []).map(x => [x, LANG_ES[x] || x]) }; }

// Buscar con filtros. Devuelve una página de resultados y, para cada filtro, cuántos hay de cada opción.
async function query(f = {}, o = {}) {
  let c; try { c = await catalog({ extra: o.extra, refresh: f.refresh }); } catch (e) { return { error: 'No pude traer los canales: ' + (e.message || 'sin conexión') }; }
  const toks = norm(f.q).split(/\s+/).filter(Boolean);
  const L = visible(c.list);
  const pass = (ch, skip) =>
    (skip === 'country' || !f.country || ch.countries.includes(f.country)) &&
    (skip === 'lang' || !f.lang || ch.langs.includes(f.lang)) &&
    (skip === 'tipo' || !f.tipo || ch.tipos.includes(f.tipo)) &&
    (skip === 'svc' || !f.svc || ch.svc === f.svc) &&
    (!toks.length || toks.every(t => ch.h.includes(t)));
  const facet = { country: {}, lang: {}, tipo: {}, svc: {} }, res = [];
  for (const ch of L) {
    const ok = pass(ch);
    if (ok) res.push(ch);
    if (ok || pass(ch, 'country')) for (const x of ch.countries) facet.country[x] = (facet.country[x] || 0) + 1;
    if (ok || pass(ch, 'lang')) for (const x of ch.langs) facet.lang[x] = (facet.lang[x] || 0) + 1;
    if (ok || pass(ch, 'tipo')) for (const x of ch.tipos) facet.tipo[x] = (facet.tipo[x] || 0) + 1;
    if (ok || pass(ch, 'svc')) facet.svc[ch.svc] = (facet.svc[ch.svc] || 0) + 1;
  }
  // primero lo que más se ve bien: sin bloqueo de región y que transmite todo el día
  if (toks.length || f.country || f.lang || f.tipo || f.svc) res.sort((a, b) => (a.geo - b.geo) || (a.not247 - b.not247) || (f.lang || f.country ? 0 : a.near - b.near) || (a.id - b.id));
  const size = Math.min(200, f.size || 60), page = Math.max(0, f.page || 0);
  const out = res.slice(page * size, page * size + size).map(slim);
  const sortF = o2 => Object.entries(o2).sort((a, b) => b[1] - a[1]);
  return {
    items: out, total: res.length, page, size, at: c.at, stale: c.stale, errors: c.errors.length,
    facets: {
      country: sortF(facet.country).map(([k, n]) => [k, countryName(k), n]),
      lang: sortF(facet.lang).map(([k, n]) => [k, LANG_ES[k] || k, n]),
      tipo: [...TIPOS.filter(([k]) => facet.tipo[k] && (k !== 'adult' || adultOn)).map(([k, l]) => [k, l, facet.tipo[k]]), ...Object.keys(facet.tipo).filter(k => k.startsWith('u:')).map(k => [k, catLabel(k), facet.tipo[k]])],
      svc: sortF(facet.svc).map(([k, n]) => [k, k, n])
    }
  };
}
function slim(c) { return { id: c.id, name: c.name, logo: c.logo, url: c.url, ua: c.ua, ref: c.ref, svc: c.svc, tipos: c.tipos, country: c.countries.slice(0, 2).map(countryName).join(', '), lang: c.langs.slice(0, 2).map(l => LANG_ES[l] || l).join(', '), geo: !!c.geo, not247: !!c.not247, group: c.group || '' }; }

// Compatibilidad: una fuente sola (las de antes y las propias)
async function list(id, opts = {}) {
  const src = all(true).find(s => s.id === id);
  if (!src) return { error: 'Fuente desconocida' };
  if (id === 'iptv') { const r = await query({ size: 200 }); return r.error ? r : { channels: r.items, source: src, at: r.at }; }
  try { const r = await cached((src.id === 'freetv' ? 'freetv' : src.id) + '.m3u', [src.url], 6, opts.refresh); return { channels: visible(parseM3U(r.text, src.url)), source: src, at: r.at, cached: !!r.stale }; }
  catch (e) { return { error: 'No pude traer los canales: ' + (e.message || 'sin conexión') }; }
}

// ---------- calidad según la conexión ----------
let bw = { kbps: 0, at: 0 };
function bandwidth() { return bw.kbps; }
function noteBandwidth(kbps) { if (kbps > 0) bw = { kbps: bw.kbps ? Math.round(bw.kbps * 0.5 + kbps * 0.5) : kbps, at: Date.now() }; }
// Mide la conexión bajando un pedazo de un segmento del canal (una sola vez cada 10 minutos)
async function measure(variantUrl, headers) {
  if (bw.kbps && Date.now() - bw.at < 10 * 60e3) return bw.kbps;
  try {
    const { text, finalUrl } = await fetchText(variantUrl, headers, 512 * 1024);
    const segs = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
    if (!segs.length) return bw.kbps;
    const seg = new URL(segs[Math.max(0, segs.length - 2)].trim(), finalUrl).toString();
    const t0 = Date.now(); const res = await request(seg, headers);
    const got = await new Promise(resolve => {
      let n = 0; const stop = () => { res.destroy(); resolve(n); };
      const timer = setTimeout(stop, 4000);
      res.on('data', d => { n += d.length; if (n > 3 * 1024 * 1024) { clearTimeout(timer); stop(); } });
      res.on('end', () => { clearTimeout(timer); resolve(n); }); res.on('error', () => { clearTimeout(timer); resolve(n); });
    });
    const secs = Math.max(0.15, (Date.now() - t0) / 1000);
    if (got > 64 * 1024) noteBandwidth(Math.round(got * 8 / 1000 / secs));
  } catch (e) {}
  return bw.kbps;
}
const QMAX = { alta: 1080, media: 720, baja: 480 };
// De una lista HLS maestra elige la calidad: según la conexión (automática) o la que se pidió; «down» baja niveles
async function resolveStream(url, headers, o = {}) {
  if (!/\.m3u8?(\?|$)/i.test(url) && !/m3u8|playlist|manifest|hls|jmp2\.uk/i.test(url)) return { url, avc: null };
  let r; try { r = await fetchText(url, headers, 2 * 1024 * 1024); } catch (e) { return { url, avc: null, error: e.message }; }
  const t = r.text;
  if (!/#EXTM3U/.test(t)) return { url: r.finalUrl, avc: null };
  if (!/#EXT-X-STREAM-INF/i.test(t)) return { url: r.finalUrl, avc: null, hls: true }; // ya es la lista de un solo nivel
  const lines = t.split(/\r?\n/), vars = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^#EXT-X-STREAM-INF/i.test(lines[i])) continue;
    const a = lines[i];
    const b = +((/[:,]BANDWIDTH=(\d+)/i.exec(a) || [])[1] || 0);
    const h = +((/RESOLUTION=\d+x(\d+)/i.exec(a) || [])[1] || 0);
    const codecs = (/CODECS="([^"]*)"/i.exec(a) || [])[1] || '';
    let j = i + 1; while (j < lines.length && (!lines[j].trim() || lines[j].startsWith('#'))) j++;
    const ag = (/AUDIO="([^"]*)"/i.exec(a) || [])[1] || '';
    if (lines[j]) vars.push({ bw: b, h, codecs, ag, url: new URL(lines[j].trim(), r.finalUrl).toString() });
  }
  // Audio aparte (EXT-X-MEDIA): muchos servicios mandan el sonido en otra lista; sin esto el canal se ve mudo
  const audios = [];
  for (const l of lines) {
    if (!/^#EXT-X-MEDIA:/i.test(l) || !/TYPE=AUDIO/i.test(l)) continue;
    const uri = (/URI="([^"]*)"/i.exec(l) || [])[1]; if (!uri) continue;
    audios.push({ g: (/GROUP-ID="([^"]*)"/i.exec(l) || [])[1] || '', lang: ((/LANGUAGE="([^"]*)"/i.exec(l) || [])[1] || '').toLowerCase(), def: /DEFAULT=YES/i.test(l), url: new URL(uri, r.finalUrl).toString() });
  }
  if (!vars.length) return { url: r.finalUrl, avc: null };
  // solo video (las variantes de solo audio no sirven para la tele)
  let cand = vars.filter(v => !v.codecs || /avc|hvc|hev|vp0?9|av01/i.test(v.codecs) || v.h);
  if (!cand.length) cand = vars;
  cand.sort((a, b) => (b.h - a.h) || (b.bw - a.bw));
  const max = QMAX[o.q] || 1080;
  let pool = cand.filter(v => !v.h || v.h <= max); if (!pool.length) pool = [cand[cand.length - 1]];
  let i = 0;
  if (!o.q || o.q === 'auto') {
    // Con una medida reciente de la conexión se elige al tiro; si no hay, se arranca en 720p como máximo
    // (para que abra rápido) y se mide en segundo plano para los próximos canales.
    const fresh = bw.kbps && Date.now() - bw.at < 10 * 60e3;
    if (!fresh) measure(pool[Math.floor(pool.length / 2)].url, headers).catch(() => {});
    if (fresh) { const k = pool.findIndex(v => !v.bw || v.bw / 1000 <= bw.kbps * 0.7); i = k < 0 ? pool.length - 1 : k; }
    else { const k = pool.findIndex(v => v.h ? v.h <= 720 : v.bw <= 3e6); i = k < 0 ? pool.length - 1 : k; }
  }
  i = Math.min(pool.length - 1, i + Math.max(0, +o.down || 0));
  const pick = pool[i];
  const avc = pick.codecs ? /avc1|avc3/i.test(pick.codecs) : null;
  let audio = null;
  if (pick.ag) {
    const g = audios.filter(x => x.g === pick.ag);
    const a = g.find(x => /^(es|spa)/.test(x.lang)) || g.find(x => x.def) || g[0];
    if (a && a.url !== pick.url) audio = a.url;
  }
  return { url: pick.url, audio, avc, height: pick.h, bw: pick.bw, hls: true, levels: pool.length, level: i };
}

function sources(extra) { return all(extra).map(({ id, name, extra, custom, url, tipo }) => ({ id, name, extra: !!extra, custom: !!custom, url: custom ? url : undefined, tipo: tipo || '' })); }

// Revisa una lista antes de agregarla como fuente: que se pueda leer y que traiga canales
async function probeSource(url) {
  try { const { text, finalUrl } = await fetchText(url); if (!/#EXT(M3U|INF)/i.test(text)) return { error: 'Esa dirección no tiene una lista de canales (M3U)' }; const ch = parseM3U(text, finalUrl); return ch.length ? { ok: true, count: ch.length, id: hashId(url) } : { error: 'Esa dirección no tiene una lista de canales (M3U)' }; }
  catch (e) { return { error: 'No pude leer esa lista: ' + (e.message || 'sin conexión') }; }
}

// Compatibilidad con 1.6: buscar en todo
async function searchAll(q, extra) {
  const r = await query({ q, size: 200 }, { extra });
  if (r.error) return { error: r.error };
  return { results: r.items.map(c => ({ ...c, src: c.svc })), total: r.total, errors: r.errors, sources: all(extra).length };
}
module.exports = { setCats, catLabel, classifyList, names, countryName, langName: l => LANG_ES[l] || l, ytEmbed, init, list, sources, parseM3U, resolveStream, setCustom, setAdult, probeSource, searchAll, query, catalog, noteBandwidth, bandwidth, TIPOS };
