// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
/* Seba & King — reproductor. Interfaz y lógica. */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const vidEl = $('#v'), AUD_A = $('#a'), AUD_B = $('#a2');
let audEl = AUD_A, audAlt = AUD_B;   // 1.3: dos bandejas de audio; mientras una suena, la otra prepara la siguiente canción
let v = audEl;   // elemento activo: la música suena por <audio> (con ecualizador); el video por <video> (sin desvíos, para no perder la sincronía)
function onMedia(ev, f, opt) { [vidEl, AUD_A, AUD_B].forEach(el => el.addEventListener(ev, e => { if (e.currentTarget === v) f(e); }, opt)); }
function useEl(kind) {
  const el = kind === 'video' ? vidEl : audEl;
  if (el === v) return;
  const old = v; try { old.pause(); old.removeAttribute('src'); old.load(); } catch (e) {}
  v = el; v.volume = S.volume == null ? 0.85 : S.volume; v.muted = !!S.muted;
}
function setVol(x) { x = Math.max(0, Math.min(1, x)); vidEl.volume = AUD_A.volume = AUD_B.volume = x; $('#vol').value = x; S.volume = x; if (window.castVolume) castVolume(x); }
function setMute(m) { vidEl.muted = AUD_A.muted = AUD_B.muted = !!m; S.muted = !!m; }
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const base = p => String(p).split(/[\\/]/).pop();
const stem = p => base(p).replace(/\.[^.]+$/, '');
const dirOf = p => String(p).replace(/[\\/][^\\/]*$/, '');
const extOf = p => (String(p).match(/\.([^.\\/]+)$/) || [, ''])[1].toLowerCase();
const AUDIO = new Set('mp3 flac wav wave ogg oga opus m4a m4b aac wma aif aiff aifc alac ape wv tta mka ac3 eac3 dts amr mp2 mpc spx au snd caf dsf dff mid midi mod xm it s3m weba tak ra voc w64 gsm oma aa3 ofr ofs shn'.split(' '));
const LANG = { spa: 'Español', es: 'Español', eng: 'Inglés', en: 'Inglés', jpn: 'Japonés', ja: 'Japonés', fre: 'Francés', fra: 'Francés', fr: 'Francés', ger: 'Alemán', deu: 'Alemán', de: 'Alemán', ita: 'Italiano', it: 'Italiano', por: 'Portugués', pt: 'Portugués', kor: 'Coreano', ko: 'Coreano', chi: 'Chino', zho: 'Chino', zh: 'Chino', rus: 'Ruso', ru: 'Ruso', cat: 'Catalán', ara: 'Árabe', hin: 'Hindi', und: '' };
const langName = l => (l && LANG[l.toLowerCase()] !== undefined ? LANG[l.toLowerCase()] : (l || '').toUpperCase());
const shuffleArr = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const natural = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });

let S = {};           // ajustes guardados
const P = {           // estado del reproductor
  queue: [], idx: -1, item: null, info: null, offset: 0, native: true, audioSel: 0, sub: null, burn: null,
  vt: {}, cues: [], lyr: null, lyrIdx: -1, playing: false, loading: false, token: 0, speed: 1, fsMode: false,
  lanes: { audio: { queue: [], idx: -1 }, video: { queue: [], idx: -1 } },   // Música y Video llevan listas separadas
};
AUD_A.crossOrigin = AUD_B.crossOrigin = 'anonymous';   // necesario para el ecualizador de música
let OVF = 84;

/* ---------------- arranque ---------------- */
(async function boot() {
  S = await sk.inv('settings:get');
  setTheme(S.theme);
  setVol(S.volume == null ? 0.85 : S.volume); setMute(S.muted); volIcon();
  if (S.channel && !S.channels) { S.channels = { [S.channel.kind || S.lane || 'audio']: S.channel }; S.channel = null; }
  $('#bPin').classList.toggle('on', !!S.onTop);
  $('#bShuffle').classList.toggle('on', !!S.shuffle);
  repIcon();
  $('#subline').className = 'sub-' + (S.subSize || 'm');
  intro();
  sizeDuo();
  // listas guardadas (la 1.0 guardaba una sola: se reparte entre Música y Video)
  if (S.lanes) { for (const k of ['audio', 'video']) { const L = S.lanes[k] || {}; P.lanes[k] = { queue: (L.queue || []).filter(x => x && x.path), idx: L.index == null ? -1 : L.index }; } }
  else if (Array.isArray(S.queue) && S.queue.length) {
    const q = S.queue.filter(x => x && x.path), cur = q[S.index || 0];
    for (const k of ['audio', 'video']) { const l = q.filter(x => (x.kind || 'audio') === k); P.lanes[k] = { queue: l, idx: cur && cur.kind === k ? l.indexOf(cur) : (l.length ? 0 : -1) }; }
    if (!S.lane && cur) S.lane = cur.kind;
  }
  S.lane = S.lane === 'video' ? 'video' : 'audio';
  P.queue = P.lanes[S.lane].queue; P.idx = Math.min(P.lanes[S.lane].idx, P.queue.length - 1);
  laneUI(); renderQueue();
  if (P.queue[P.idx]) showItem(P.queue[P.idx]); else showItem(null);
  showResumePoint();
  if (P.queue.length) setTimeout(() => enrichQueue(0), 2500);
  initEq();
  const pend = await sk.inv('ready');
  for (const a of pend || []) await openFiles(a);
  setView(S.view || 'letra', true);
})();

sk.on('mode', d => {
  OVF = d.ovf; document.documentElement.style.setProperty('--ovf', OVF + 'px');
  document.body.classList.remove('mode-tercio', 'mode-mitad', 'mode-ancha', 'mode-max', 'mode-flotante', 'mode-completa', 'mode-mini');
  document.body.classList.add('mode-' + d.mode);
  document.body.classList.toggle('full', d.mode === 'completa');
  // 1.7.1: en pantalla completa el ecualizador se esconde solo; al volver, reaparece si estaba abierto
  if (d.mode === 'completa' && !P.fsMode) { P.eqBeforeFull = !$('#eqPanel').hidden; if (P.eqBeforeFull) toggleEq(false); }
  else if (d.mode !== 'completa' && P.fsMode && P.eqBeforeFull) { P.eqBeforeFull = false; toggleEq(true); }
  P.fsMode = d.mode === 'completa';
  if (!P.fsMode) document.body.classList.remove('idle');
  sizeDuo(); checkCompact();
});
sk.on('open-files', a => openFiles(a));
window.addEventListener('resize', () => { sizeDuo(); checkCompact(); });
// Modo compacto: si la ventana queda pequeña, solo se ve el reproductor
function checkCompact() { const b = document.body; const c = !P.fsMode && !b.classList.contains('mode-mini') && (window.innerHeight < 600 || window.innerWidth < 380); b.classList.toggle('compact', c); b.classList.toggle('tiny', c && window.innerWidth < 340); }
function sizeDuo() {
  // 1.5: en el pie van pequeños, dentro de la barra, sin tapar nada
  const w = 50;
  document.documentElement.style.setProperty('--duoW', w + 'px');
}

/* ---------------- paso del mouse por la zona transparente ---------------- */
let ignoring = false;
document.addEventListener('mousemove', e => {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const ign = !P.fsMode && (!el || el === document.documentElement || el === document.body || el.id === 'hit');
  if (ign !== ignoring) { ignoring = ign; sk.ignore(ign); }
  if (P.fsMode) wake();
});
document.addEventListener('mouseleave', () => { if (ignoring) { ignoring = false; sk.ignore(false); } });

/* ---------------- intro ---------------- */
function intro() {
  const el = $('#intro');
  if (S.intro === false) { el.remove(); return; }
  const msgs = ['Afinando el shamisen…', 'Puliendo la flauta…', 'Despertando a FFmpeg…', 'Leyendo tu lista…', '¡Listo!'];
  let i = 0;
  const step = () => { if (!el.isConnected) return; $('#introBar').style.width = Math.min(100, (i + 1) * 22) + '%'; $('#introMsg').textContent = msgs[Math.min(i, msgs.length - 1)]; i++; if (i <= msgs.length) setTimeout(step, 380); else done(); };
  document.body.classList.add('intro');
  const done = () => { el.classList.add('out'); document.body.classList.remove('intro'); setTimeout(() => el.remove(), 500); };
  el.addEventListener('click', done); document.addEventListener('keydown', function k() { done(); document.removeEventListener('keydown', k); }, { once: true });
  step();
}

/* ---------------- tema, ventana ---------------- */
function setTheme(t) {
  S.theme = t; document.body.classList.toggle('sumi', t !== 'washi'); document.body.classList.toggle('washi', t === 'washi');
  // en oscuro se ve el sol (pasar a claro); en claro, la luna (pasar a oscuro)
  $('#themeIcon').innerHTML = t === 'washi' ? '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>' : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
  $('#bTheme').title = t === 'washi' ? 'Pasar a modo oscuro (Ctrl+Mayús+L)' : 'Pasar a modo claro (Ctrl+Mayús+L)';
}
$('#bTheme').onclick = () => { setTheme(S.theme === 'washi' ? 'sumi' : 'washi'); save({ theme: S.theme }); };
$('#bPin').onclick = () => { S.onTop = !S.onTop; $('#bPin').classList.toggle('on', S.onTop); save({ onTop: S.onTop }); toast(S.onTop ? 'Siempre encima de las demás ventanas' : 'Ya no se queda encima'); };
$('#bMin').onclick = () => sk.inv('win:mode', 'mini');
// En modo compacto, Seba y King quedan en la esquina y sirven de menú rápido
$('#duo').addEventListener('click', e => {
  if (!document.body.classList.contains('compact')) return;
  const vid = P.item && P.item.kind === 'video';
  menu(e.anchorEl || $('#duo'), [
    ...(vid ? [{ t: 'Pantalla completa', k: 'F', f: () => goFull() }, { t: 'Imagen en imagen', k: 'I', f: () => window.togglePip && togglePip() }] : []),
    ...(S.cast !== false ? [{ t: 'Transmitir a un televisor', f: () => window.castMenu && castMenu($('#duo')) }] : []),
    { t: 'Ver lista y biblioteca', k: 'ventana grande', f: () => sk.inv('win:compact', { w: 600, h: Math.min(860, screen.availHeight - 60) }) },
    { t: 'Volver al tercio derecho', f: () => sk.inv('win:mode', 'tercio') },
    { t: 'Dejar solo a Seba y King', k: 'minimizar', f: () => sk.inv('win:mode', 'mini') },
    { sep: 1 },
    { t: 'Ecualizador', on: eqState().on, f: () => toggleEq(true) },
    { t: S.lane === 'video' ? 'Pasar a Música' : 'Pasar a Video', f: () => setLane(S.lane === 'video' ? 'audio' : 'video') },
    { t: 'Siempre encima', on: !!S.onTop, f: () => $('#bPin').click() },
  ]);
});
// minimizado: arrastrar mueve a Seba y King; un clic los devuelve al reproductor
(() => {
  const d = $('#duo'); let st = null, moved = false;
  d.addEventListener('mousedown', e => { if (!document.body.classList.contains('mode-mini')) return; st = { x: e.screenX, y: e.screenY }; moved = false; e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (!st) return; const dx = e.screenX - st.x, dy = e.screenY - st.y; if (Math.abs(dx) + Math.abs(dy) > 3 || moved) { moved = true; sk.moveBy(dx, dy); st = { x: e.screenX, y: e.screenY }; } });
  window.addEventListener('mouseup', () => { if (st && !moved) sk.inv('win:restore'); st = null; });
  $('#mPlay').onclick = togglePlay; $('#mNext').onclick = () => next(false); $('#mPrev').onclick = () => prev(); $('#mOpen').onclick = () => sk.inv('win:restore');
})();
$('#bClose').onclick = () => { saveResume(); persistQueue(true); sk.inv('win:close'); };
$('#bLayout').onclick = e => menu(e.currentTarget, [
  { t: 'Tercio derecho', k: 'anclado', f: () => sk.inv('win:mode', 'tercio') },
  { t: 'Media pantalla', k: 'para video', f: () => sk.inv('win:mode', 'mitad') },
  { t: 'Ventana flotante', k: 'muévela y cámbiale el tamaño', f: () => sk.inv('win:mode', 'flotante') },
  { t: 'Modo compacto', k: 'Seba y King flotando', f: () => sk.inv('win:mode', 'mini') },
  { t: 'Ventana pequeña', k: 'solo el reproductor', f: () => sk.inv('win:compact', S.lane === 'video' || (P.item && P.item.kind === 'video') ? { w: 440, h: 360 } : { w: 380, h: 250 }) },
  { t: 'Pantalla completa', k: 'F', f: () => goFull() },
]);
$('#bFloat').onclick = () => sk.inv('win:mode', document.body.classList.contains('mode-flotante') ? 'tercio' : 'flotante');
$('#bHalf').onclick = () => sk.inv('win:mode', document.body.classList.contains('mode-mitad') ? 'tercio' : 'mitad');
$('#bFull').onclick = () => goFull();
$('#bExitFull').onclick = $('#bBack').onclick = () => exitFull();
function goFull() { if (P.item && P.item.kind === 'video') sk.inv('win:mode', 'completa'); else toast('La pantalla completa es para video'); }
function exitFull() { if (P.fsMode) sk.inv('win:exitFull'); }
vidEl.addEventListener('dblclick', () => P.fsMode ? exitFull() : goFull());
vidEl.addEventListener('click', () => { if (P.fsMode) togglePlay(); });
let idleT = null;
function wake() { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (P.fsMode && P.playing && $('#pop').hidden) document.body.classList.add('idle'); }, 2600); }

// 1.7.1: mover y cambiar tamaño libremente. Se arrastra desde la barra de arriba o el pie (donde no hay botones)
// y se cambia el tamaño desde cualquier borde o esquina. Si la ventana estaba anclada, se suelta y queda flotante.
(() => {
  const libre = () => !document.body.classList.contains('mode-mini') && !document.body.classList.contains('full');
  const start = (e, k) => { if (e.button !== 0 || !libre()) return; e.preventDefault(); sk.grab(k); };
  window.addEventListener('mouseup', () => sk.release());
  window.addEventListener('blur', () => sk.release());
  $('#grip').addEventListener('mousedown', e => start(e, 'se'));
  $$('.rz').forEach(r => r.addEventListener('mousedown', e => start(e, r.dataset.rz)));
  const zona = e => !e.target.closest('button, input, select, textarea, a, label, #laneSel, #duo, .seg, [data-lt], #mFrame');
  ['#top', '#foot'].forEach(sel => $(sel).addEventListener('mousedown', e => { if (zona(e)) start(e, 'move'); }));
})();

/* ---------------- ajustes ---------------- */
let saveT = null;
function save(o) { Object.assign(S, o); sk.inv('settings:set', o); }
function persistQueue(now) {
  clearTimeout(saveT);
  P.lanes[S.lane] = { queue: P.queue, idx: P.idx };
  const lanes = {}; for (const k of ['audio', 'video']) lanes[k] = { queue: P.lanes[k].queue.slice(0, 5000).map(slim), index: P.lanes[k].idx };
  const f = () => sk.inv('settings:set', { lanes, lane: S.lane, queue: null, positions: S.positions, history: S.history, plays: S.plays, channels: S.channels, channel: null, resume: S.resume, avDelay: S.avDelay });
  if (now) f(); else saveT = setTimeout(f, 1500);
}
const slim = x => ({ path: x.path, kind: x.kind, title: x.title, artist: x.artist, album: x.album, year: x.year, duration: x.duration, cover: x.cover && !String(x.cover).includes('127.0.0.1') ? x.cover : undefined, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel });

/* ---------------- abrir archivos ---------------- */
async function openFiles(a) {
  const list = await sk.inv('files:expand', a.files || []);
  const subs = list.filter(x => x && x.sub), media = list.filter(x => typeof x === 'string');
  if (subs.length && P.item && P.item.kind === 'video' && !media.length) { await useExternalSub(subs[0].sub); return; }
  if (!media.length) { toast('No encontré música ni videos ahí'); return; }
  const quick = Date.now() - (P.lastOpen || 0) < 2500; P.lastOpen = Date.now();
  addToQueue(media, a.add || quick ? 'add' : 'play');
}
function addToQueue(paths, how) {
  let items = paths.map(p => (typeof p === 'string' ? { path: p, kind: AUDIO.has(extOf(p)) ? 'audio' : 'video', title: stem(p) } : p));
  if (!items.length) return;
  // lo que se abre para sonar ya decide si estamos en Música o en Video
  if ((how === 'play' || how === 'replace' || (!P.queue.length && P.idx < 0)) && items[0].kind !== S.lane) setLane(items[0].kind);
  const other = items.filter(x => x.kind !== S.lane);
  items = items.filter(x => x.kind === S.lane);
  if (other.length) { const o = other[0].kind; P.lanes[o].queue.push(...other); if (P.lanes[o].idx < 0) P.lanes[o].idx = 0; setTimeout(() => toast(`${other.length} ${o === 'video' ? (other.length === 1 ? 'video quedó' : 'videos quedaron') : (other.length === 1 ? 'canción quedó' : 'canciones quedaron')} en la lista de ${o === 'video' ? 'Video' : 'Música'}`, 'Ir', () => setLane(o)), 400); persistQueue(); }
  if (!items.length) return;
  if (how === 'replace') { P.queue = items; P.idx = -1; renderQueue(); playIndex(0); return; }
  const start = P.queue.length;
  if (how === 'next' && P.idx >= 0) { P.queue.splice(P.idx + 1, 0, ...items); renderQueue(); persistQueue(); toast(items.length === 1 ? 'Se reproduce a continuación' : `${items.length} elementos se reproducen a continuación`); return; }
  P.queue.push(...items);
  renderQueue(); persistQueue();
  if (how === 'play' || P.idx < 0 || (!P.playing && !P.item)) playIndex(start);
  else toast(items.length === 1 ? 'Agregado a la lista' : `${items.length} elementos agregados a la lista`);
  enrichQueue(start);
}
$('#bLoad').onclick = e => menu(e.currentTarget, [
  { t: 'Abrir archivos…', k: 'Ctrl+O', f: pickFiles },
  { t: 'Abrir una carpeta como lista…', k: 'música o video', f: pickFolder },
  { t: 'Escanear carpetas a la biblioteca…', f: addLibFolders },
  { sep: 1 },
  { t: 'Guardar la lista…', f: saveList },
]);
async function pickFiles() { const l = await sk.inv('files:open'); const m = (l || []).filter(x => typeof x === 'string'); if (m.length) addToQueue(m, P.queue.length ? 'add' : 'play'); }
async function pickFolder() { const d = await sk.inv('files:folder', 'Elige la carpeta (se suma todo, también subcarpetas)'); if (!d.length) return; const l = (await sk.inv('files:expand', d)).filter(x => typeof x === 'string'); if (!l.length) return toast('Esa carpeta no tiene música ni videos'); addToQueue(l, P.queue.length ? 'add' : 'play'); }
async function saveList() { if (!P.queue.length) return toast('La lista está vacía'); const r = await sk.inv('list:save', P.queue.map(slim)); if (r) toast('Lista guardada'); }
$('#qFiles').onclick = pickFiles; $('#qFolder').onclick = pickFolder; $('#qSave').onclick = saveList;
$('#qClear').onclick = () => confirmDlg('¿Vaciar la lista?', 'Se quita todo lo que está en la lista. Tus archivos no se tocan.', 'Vaciar', () => { stop(); P.queue = []; P.idx = -1; renderQueue(); showItem(null); persistQueue(); });

// arrastrar y soltar
let dragDepth = 0;
window.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragDepth++; $('#drop').hidden = false; } });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop').hidden = true; } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault(); dragDepth = 0; $('#drop').hidden = true;
  const files = [...(e.dataTransfer.files || [])].map(f => sk.pathOf(f)).filter(Boolean);
  if (files.length) openFiles({ files, add: P.queue.length > 0 && P.playing });
});

/* ---------------- Música / Video ---------------- */
// Cada lado recuerda su forma de reproducir (todo en orden, aleatorio, serie, canal) aunque cambies o cierres
const CH = () => (S.channels || {})[S.lane] || null;
function setCH(x) { S.channels = S.channels || {}; S.channels[S.lane] = x; persistQueue(); }
function chLabel() { const c = CH(); if (!c) return ''; return { todo: ' · todo en orden', aleatorio: ' · aleatorio de la biblioteca', serie: ' · serie en orden', canal: ' · canal' }[c.mode] || ''; }
function laneUI() {
  const k = P.item ? P.item.kind : S.lane;
  document.body.classList.toggle('kind-video', k === 'video');
  document.body.classList.toggle('kind-audio', k !== 'video');
  document.body.classList.toggle('lane-video', S.lane === 'video');
  $$('#laneSel button').forEach(b => { b.classList.toggle('on', b.dataset.l === S.lane); b.setAttribute('aria-selected', b.dataset.l === S.lane); });
}
function showResumePoint() {
  const it = P.queue[P.idx], rs = (S.resume || {})[S.lane];
  if (it && rs && rs.path === it.path && it.duration) paintBar(rs.t, it.duration);
  else { $('#fill').style.width = '0%'; $('#tCur').textContent = '0:00'; $('#tLeft').textContent = it && it.duration ? '−' + fmt(it.duration) : '−0:00'; }
}
function setLane(l) {
  if (l !== 'audio' && l !== 'video') return;
  if (l === S.lane) { laneUI(); return; }
  if (P.item) { savePos(); stop(); }
  if (P.fsMode) exitFull();
  P.lanes[S.lane] = { queue: P.queue, idx: P.idx };
  S.lane = l; P.queue = P.lanes[l].queue; P.idx = Math.min(P.lanes[l].idx, P.queue.length - 1); P.info = null; P.lyr = null; P.chPool = null;
  laneUI(); renderQueue(); showItem(P.queue[P.idx] || null); renderLyrics(); renderTracks(); showResumePoint();
  let view = S.view;
  if (view === 'letra' || view === 'pistas') view = l === 'video' ? 'pistas' : 'letra';
  if (view === 'albumes' && l === 'video') view = 'biblioteca';
  if (view === 'radio' && l === 'video') view = 'tv';
  if (view === 'tv' && l === 'audio') view = 'radio';
  setView(view, true);
  if (view === 'biblioteca') renderLibrary();
  save({ lane: l }); persistQueue();
  checkCompact();
}
$$('#laneSel button').forEach(b => b.onclick = () => setLane(b.dataset.l));

/* ---------------- motor de reproducción ---------------- */
async function playIndex(i, startAt) {
  if (i < 0 || i >= P.queue.length) return;
  if (window.icPlayIndex && icPlayIndex(i, startAt)) return;
  P.idx = i; const it = P.queue[i];
  renderQueueActive();
  await load(it, startAt);
  persistQueue();
}
async function load(it, startAt, keepTracks) {
  const tok = ++P.token;
  if (window.hookLoad) hookLoad(it);
  P.item = it; P.loading = true; P.cues = []; $('#subline').innerHTML = '';
  showItem(it);
  busy(true, 'Abriendo…');
  let info = await sk.inv('media:probe', it.path);
  if (tok !== P.token) return;
  if (!info || info.error || info.kind === 'none') { busy(false); toast(`No pude abrir «${base(it.path)}»${info && info.error ? ': ' + info.error : ''}`); P.loading = false; return setTimeout(() => tok === P.token && next(true), 1200); }
  P.info = info;
  it.kind = info.kind; it.duration = info.duration || it.duration;
  useEl(it.kind);
  laneUI();
  if (it.kind === 'video' && S.view === 'letra') setView('pistas', true);
  if (it.kind !== 'video' && S.view === 'pistas') setView('letra', true);
  if (it.kind !== 'video' && P.fsMode) exitFull();
  if (!keepTracks) {
    P.audioSel = pickAudio(info); P.burn = null; P.sub = null;
    P.sidecar = it.kind === 'video' ? (await sk.inv('media:sidecar', it.path)) || [] : [];
    if (it.kind === 'video') autoSub(info);
  }
  // retomar donde quedó
  let t = startAt || 0;
  const rs = (S.resume || {})[S.lane];
  if (startAt == null && rs && rs.path === it.path && rs.t > 3 && rs.t < (info.duration || 1e9) - 5) { t = rs.t; toast(`Sigue donde quedaste: ${fmt(rs.t)}`, 'Desde el inicio', () => seek(0)); }
  else if (startAt == null && it.kind === 'video' && info.duration > 300) {
    const pos = (S.positions || {})[it.path];
    if (pos && pos > 30 && pos < info.duration - 90) { t = pos; toast(`Retomado en ${fmt(pos)}`, 'Desde el inicio', () => seek(0)); }
  }
  await openStream(t, tok);
  if (tok !== P.token) return;
  if (it.kind === 'audio') { enrichCurrent(it, tok); if (window.applyRg) applyRg(v, it); }
  else { showItem(it); renderTracks(); }
  if (P.sub) loadSub(P.sub, tok);
  stamp(it.path);
  mediaSession(it);
}
async function openStream(t, tok, force) {
  const it = P.item;
  P.loading = true;
  const o = { path: it.path, t, audio: P.audioSel, burn: P.burn, vt: P.vt[it.path] || undefined };
  if (it.kind === 'video') { o.af = videoAf(); o.adelay = (S.avDelay || {})[it.path] || 0; }
  if (force === 'noNative') o.allowNative = false;
  const r = await sk.inv('media:play', o);
  if (tok !== P.token) return;
  if (!r || r.error) { busy(false); toast('No pude reproducir esto: ' + (r && r.error || '')); return; }
  P.native = r.native; P.offset = r.offset; vidEl.style.opacity = ''; audEl.playbackRate = vidEl.playbackRate = P.speed; P.triedFallback = P.triedFallback && P.triedFallback.path === it.path ? P.triedFallback : { path: it.path, n: 0 };
  busy(true, r.transcoding ? 'Preparando el video para este equipo…' : 'Cargando…');
  v.src = r.url;
  v.playbackRate = P.speed;
  const seekStart = r.native ? t : (t - r.offset > 0.3 ? t - r.offset : 0);
  await new Promise(res => {
    const done = () => { v.removeEventListener('loadedmetadata', done); v.removeEventListener('error', done); res(); };
    v.addEventListener('loadedmetadata', done); v.addEventListener('error', done);
  });
  if (tok !== P.token) return;
  if (seekStart && r.native) { try { v.currentTime = seekStart; } catch (e) {} }
  else if (seekStart) {
    // el video copiado arranca en el fotograma clave anterior: se adelanta rápido y en silencio hasta el segundo pedido
    const want = seekStart; v.muted = true; v.style.opacity = '0'; v.playbackRate = 16;
    try { await v.play(); } catch (e) {}
    // se sigue cuadro a cuadro (no con temporizadores, que Windows puede frenar) hasta llegar al segundo pedido
    await new Promise(res => {
      let done = false;
      const fin = () => { if (done) return; done = true; v.removeEventListener('timeupdate', chk); v.removeEventListener('ended', fin); res(); };
      const chk = () => { if (tok !== P.token || v.currentTime >= want - 0.05) fin(); };
      v.addEventListener('timeupdate', chk); v.addEventListener('ended', fin);
      if (v.requestVideoFrameCallback) { const f = (now, m) => { if (done) return; if (tok !== P.token || m.mediaTime >= want - 0.05) fin(); else v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
      setTimeout(fin, 8000);
    });
    v.playbackRate = P.speed; v.muted = !!S.muted; v.style.opacity = '';
  }
  try { await v.play(); } catch (e) { if (e.name !== 'AbortError') console.warn(e); }
  P.loading = false;
  drawMarks();
}
function pickAudio(info) {
  if (!info.audio.length) return 0;
  const pref = (S.prefs && S.prefs.audioLang) || '';
  if (pref) { const i = info.audio.findIndex(a => a.lang === pref); if (i >= 0) return i; }
  const d = info.audio.findIndex(a => a.def); return d >= 0 ? d : 0;
}
function autoSub(info) {
  const pref = (S.prefs && S.prefs.subLang);
  if (pref === 'off') return;
  const textOk = s => s.text;
  let s = null;
  if (pref) s = info.subs.find(x => x.lang === pref && !x.forced) || null;
  if (!s) s = info.subs.find(x => x.forced && (!pref || x.lang === pref || x.lang === info.audio[P.audioSel]?.lang));
  if (!s) s = info.subs.find(x => x.def);
  if (s) { if (textOk(s)) P.sub = { n: s.n }; else { P.burn = s.n; P.sub = { n: s.n, burn: true }; } }
  else if (P.sidecar && P.sidecar.length && pref !== 'off') P.sub = { file: P.sidecar[0].path };
}
const time = () => P.offset + (v.currentTime || 0);
const duration = () => (P.info && P.info.duration) || (isFinite(v.duration) ? v.duration : 0) || (P.item && P.item.duration) || 0;
async function seek(t) {
  if (!P.item) return;
  if (window.icSeek && icSeek(t)) return;
  const d = duration(); t = Math.max(0, Math.min(d ? d - 0.5 : t, t));
  if (P.native) { v.currentTime = t; return; }
  const wasPlaying = !v.paused || P.playing;
  const tok = ++P.token;
  busy(true, 'Buscando…');
  await openStream(t, tok);
  if (!wasPlaying) v.pause();
}
function togglePlay() {
  if (window.icToggle && icToggle()) return;
  if (!P.item) { if (P.queue.length) playIndex(Math.max(0, P.idx)); else pickFiles(); return; }
  if (v.paused) v.play().catch(() => {}); else v.pause();
}
function stop() { P.token++; v.pause(); v.removeAttribute('src'); v.load(); if (window.hookLoad) hookLoad(null); P.item = null; P.playing = false; playIcon(); }
function nextIndex(auto, commit) {
  if (!P.queue.length) return -1;
  if (auto && S.repeat === 'one' && P.item) return P.idx;
  if (P.peekIdx != null && P.peekFor === P.idx) { const i = P.peekIdx; if (commit) { (P.shuffleSeen = P.shuffleSeen || new Set()).add(P.idx); P.peekIdx = null; } return i; }
  let i;
  if (S.shuffle && !CH()) {
    const notPlayed = P.queue.map((x, k) => k).filter(k => k !== P.idx && !(P.shuffleSeen || new Set()).has(k));
    if (!notPlayed.length) { if (S.repeat !== 'all' && auto) return -1; i = Math.floor(Math.random() * P.queue.length); if (commit) P.shuffleSeen = new Set(); }
    else i = notPlayed[Math.floor(Math.random() * notPlayed.length)];
    if (commit) (P.shuffleSeen = P.shuffleSeen || new Set()).add(P.idx); else { P.peekIdx = i; P.peekFor = P.idx; }
    return i;
  }
  i = P.idx + 1;
  if (i >= P.queue.length) { if (S.repeat === 'all') i = 0; else return -1; }
  return i;
}
function next(auto) {
  if (window.icStep && icStep(1, auto)) return;
  if (!P.queue.length) return;
  if (auto && window.transitionReady && transitionReady()) return startTransition(0);
  if (auto && S.repeat === 'one' && P.item) return playIndex(P.idx, 0);
  let i;
  if (P.peekIdx != null && P.peekFor === P.idx) { i = P.peekIdx; P.peekIdx = null; (P.shuffleSeen = P.shuffleSeen || new Set()).add(P.idx); if (CH() && CH().mode === 'canal') channelFill(); return playIndex(i, 0); }
  if (S.shuffle && !CH()) {
    const notPlayed = P.queue.map((x, k) => k).filter(k => k !== P.idx && !(P.shuffleSeen || new Set()).has(k));
    if (!notPlayed.length) { P.shuffleSeen = new Set(); if (S.repeat !== 'all' && auto) return endOfList(); i = Math.floor(Math.random() * P.queue.length); }
    else i = notPlayed[Math.floor(Math.random() * notPlayed.length)];
    (P.shuffleSeen = P.shuffleSeen || new Set()).add(P.idx);
  } else i = P.idx + 1;
  if (CH() && CH().mode === 'canal') channelFill();
  if (i >= P.queue.length) { if (S.repeat === 'all') i = 0; else if (auto) return endOfList(); else return; }
  playIndex(i, 0);
}
function prev() {
  if (window.icStep && icStep(-1)) return;
  if (time() > 4) return seek(0);
  if (P.idx > 0) playIndex(P.idx - 1, 0); else seek(0);
}
function endOfList() { P.playing = false; playIcon(); toast('Se acabó la lista'); }

onMedia('play', () => { P.playing = true; playIcon(); wake(); });
onMedia('pause', () => { if (!P.loading) { P.playing = false; playIcon(); savePos(); } });
onMedia('playing', () => busy(false));
onMedia('waiting', () => { if (!P.native) busy(true, 'Cargando…'); });
onMedia('canplay', () => busy(false));
onMedia('ended', () => { if (P.item) { (S.positions || {})[P.item.path] = 0; markWatched(P.item.path); } next(true); });
onMedia('loadeddata', () => {
  // Video copiado tal cual pero sin imagen: este equipo no lo decodifica → se convierte
  if (P.item && P.item.kind === 'video' && v.videoWidth === 0 && P.info && P.info.video.length) fallback('sinImagen');
});
onMedia('error', () => { if (P.item && v.getAttribute('src')) fallback('error'); });
async function fallback(why) {
  const it = P.item; if (!it) return;
  const f = P.triedFallback && P.triedFallback.path === it.path ? P.triedFallback : (P.triedFallback = { path: it.path, n: 0 });
  f.n++;
  const t = time(), tok = ++P.token;
  if (f.n === 1 && P.native) { await openStream(t, tok, 'noNative'); return; }
  if (f.n <= 2 && it.kind === 'video' && P.vt[it.path] !== 'x264') { P.vt[it.path] = 'x264'; toast('Este video necesita convertirse al vuelo; puede tardar un momento'); await openStream(t, tok); chips(it); return; }
  busy(false); toast(`No pude reproducir «${base(it.path)}»`); setTimeout(() => tok === P.token && next(true), 1500);
}
function busy(on, msg) { $('#busy').hidden = !on || !(P.item && P.item.kind === 'video'); if (msg) $('#busy span').textContent = msg; }
function playIcon() { const mi = $('#mIcon'); if (mi) mi.setAttribute('d', P.playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('#miniNote').hidden = !P.playing; $('#pIcon').setAttribute('d', P.playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('#bPlay').setAttribute('aria-label', P.playing ? 'Pausa' : 'Reproducir'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused'; }

// tiempo, barra
let lastPosSave = 0;
onMedia('timeupdate', () => {
  const t = time(), d = duration();
  if (!dragging) paintBar(t, d);
  syncSubs(t); syncLyrics(t);
  if (window.hookTick) hookTick(t);
  if (P.item && Date.now() - lastPosSave > 5000) { lastPosSave = Date.now(); savePos(); }
});
function paintBar(t, d) {
  const pct = d ? Math.min(100, t / d * 100) : 0;
  $('#fill').style.width = pct + '%'; $('#knob').style.left = pct + '%';
  $('#tCur').textContent = fmt(t); $('#tLeft').textContent = '−' + fmt(Math.max(0, d - t));
  try { if (v.buffered.length) $('#buf').style.width = Math.min(100, (P.offset + v.buffered.end(v.buffered.length - 1)) / d * 100) + '%'; } catch (e) {}
  if ('mediaSession' in navigator && d && navigator.mediaSession.setPositionState) { try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(t, d), playbackRate: v.playbackRate || 1 }); } catch (e) {} }
}
function saveResume() {
  if (!P.item) return;
  S.resume = S.resume || {}; S.resume[S.lane] = { path: P.item.path, t: Math.round(time() * 10) / 10 };
}
function savePos() {
  saveResume();
  if (!P.item || P.item.kind !== 'video') { persistQueue(); return; } lastPosSave = Date.now();
  S.positions = S.positions || {}; S.positions[P.item.path] = time();
  const d = duration(); if (d && time() > d * 0.92) markWatched(P.item.path);
  persistQueue();
}
function markWatched(p) { S.watched = S.watched || {}; S.watched[p] = Date.now(); sk.inv('settings:set', { watched: S.watched }); }
function stamp(p) { S.history = S.history || {}; S.history[p] = Date.now(); if (window.logHistory) logHistory(P.item); if (P.item && P.item.kind === 'audio') { S.plays = S.plays || {}; S.plays[p] = (S.plays[p] || 0) + 1; } }
let dragging = false;
(() => {
  const bar = $('#bar');
  const at = e => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration(); };
  bar.addEventListener('mousedown', e => { if (!P.item) return; dragging = true; bar.classList.add('drag'); paintBar(at(e), duration()); });
  window.addEventListener('mousemove', e => { if (dragging) paintBar(at(e), duration()); });
  window.addEventListener('mouseup', e => { if (!dragging) return; dragging = false; bar.classList.remove('drag'); seek(at(e)); });
  bar.addEventListener('mousemove', e => { const r = bar.getBoundingClientRect(), t = at(e); const tip = $('#tip'); tip.style.left = (e.clientX - r.left) + 'px'; const ch = P.info && P.info.chapters.find(c => t >= c.start && t < c.end); tip.textContent = fmt(t) + (ch && ch.title ? ' · ' + ch.title : ''); });
})();
function drawMarks() {
  const d = duration(), m = $('#marks'); m.innerHTML = '';
  if (!P.info || !d) return;
  for (const c of P.info.chapters.slice(1)) { const i = document.createElement('i'); i.style.left = (c.start / d * 100) + '%'; m.appendChild(i); }
}

// controles
$('#bPlay').onclick = togglePlay;
$('#bNext').onclick = () => next(false);
$('#bPrev').onclick = prev;
$('#bBackTen').onclick = () => seek(time() - 10);
$('#bFwdTen').onclick = () => seek(time() + 10);
$('#bShuffle').onclick = () => { S.shuffle = !S.shuffle; P.shuffleSeen = new Set(); $('#bShuffle').classList.toggle('on', S.shuffle); save({ shuffle: S.shuffle }); labelNow(); toast(S.shuffle ? 'Aleatorio encendido' : 'Aleatorio apagado'); };
$('#bRepeat').onclick = () => { S.repeat = S.repeat === 'off' ? 'all' : S.repeat === 'all' ? 'one' : 'off'; repIcon(); save({ repeat: S.repeat }); toast({ off: 'Sin repetir', all: 'Repetir la lista', one: 'Repetir esta' }[S.repeat]); };
function repIcon() { const b = $('#bRepeat'); b.classList.toggle('on', S.repeat !== 'off'); b.classList.toggle('one', S.repeat === 'one'); }
$('#vol').oninput = e => { setVol(+e.target.value); setMute(false); volIcon(); save({ volume: S.volume, muted: false }); };
$('#bMute').onclick = () => { setMute(!S.muted); volIcon(); save({ muted: S.muted }); };
function volIcon() { $('#volWaves').style.opacity = S.muted || !S.volume ? 0 : 1; $('#bMute').classList.toggle('on', !!S.muted); }
$('#bSpeed').onclick = e => menu(e.currentTarget, [0.5, 0.75, 1, 1.25, 1.5, 2].map(s => ({ t: s.toString().replace('.', ',') + '×', on: P.speed === s, f: () => { P.speed = s; v.playbackRate = s; $('#bSpeed').textContent = s.toString().replace('.', ',') + '×'; } })));
$('#bTracks').onclick = e => trackMenu(e.currentTarget);
vidEl.addEventListener('wheel', e => { if (!P.fsMode) return; setVol(S.volume - Math.sign(e.deltaY) * 0.05); toast('Volumen ' + Math.round(S.volume * 100) + '%'); }, { passive: true });

// teclado
document.addEventListener('keydown', e => {
  if (e.target && e.target.matches && e.target.matches('input[type=text],input:not([type]),select,textarea')) return;
  const k = e.key;
  if (e.ctrlKey && e.shiftKey && k.toLowerCase() === 'l') { $('#bTheme').click(); e.preventDefault(); return; }
  if (e.ctrlKey && k.toLowerCase() === 'o') { pickFiles(); e.preventDefault(); return; }
  if (k === ' ' || k === 'k') { togglePlay(); e.preventDefault(); }
  else if (k === 'ArrowRight') seek(time() + (e.shiftKey ? 60 : 10));
  else if (k === 'ArrowLeft') seek(time() - (e.shiftKey ? 60 : 10));
  else if (k === 'ArrowUp') { setVol(S.volume + 0.05); e.preventDefault(); }
  else if (k === 'ArrowDown') { setVol(S.volume - 0.05); e.preventDefault(); }
  else if (k === 'f' || k === 'F') P.fsMode ? exitFull() : goFull();
  else if (k === 'Escape') { if (!$('#pop').hidden) closeMenu(); else if (!$('#dlg').hidden) $('#dlg').hidden = true; else exitFull(); }
  else if (k === 'm' || k === 'M') $('#bMute').click();
  else if (k === 'n' || k === 'N') next(false);
  else if (k === 'p' || k === 'P') prev();
  else if (k === 's' || k === 'S') $('#bShuffle').click();
  else if (k === 'r' || k === 'R') $('#bRepeat').click();
  else if (k === 'MediaPlayPause') togglePlay();
});
function mediaSession(it) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: it.title || stem(it.path), artist: it.artist || '', album: it.album || '', artwork: it.cover ? [{ src: it.cover, sizes: '600x600', type: 'image/jpeg' }] : [] });
    navigator.mediaSession.setActionHandler('play', () => v.play());
    navigator.mediaSession.setActionHandler('pause', () => v.pause());
    navigator.mediaSession.setActionHandler('nexttrack', () => next(false));
    navigator.mediaSession.setActionHandler('previoustrack', prev);
    navigator.mediaSession.setActionHandler('seekto', d => seek(d.seekTime));
  } catch (e) {}
}

/* ---------------- encabezado: lo que suena ---------------- */
function showItem(it) {
  if (!it) { laneUI(); $('#title').textContent = S.lane === 'video' ? 'Suelta aquí tus videos' : 'Suelta aquí tu música'; $('#artist').textContent = S.lane === 'video' ? 'o una carpeta de capítulos · también desde la Biblioteca' : 'o una carpeta completa · también desde la Biblioteca'; $('#chips').innerHTML = ''; setCover(null); labelNow(); renderLyrics(); return; }
  laneUI();
  $('#title').textContent = it.title || stem(it.path);
  $('#fsTitle').textContent = it.title || stem(it.path);
  const sub = [];
  if (it.kind === 'video') {
    if (it.series) sub.push(`${it.series} · ${epTag(it)}`);
    const i = P.info && P.info.path === it.path ? P.info : null;
    if (i && i.chapters.length) { const ch = curChapter(); if (ch) sub.push(ch); }
  } else { if (it.artist) sub.push(it.artist); if (it.album) sub.push(it.album); if (it.year) sub.push(it.year); }
  $('#artist').textContent = sub.join(' · ') || (it.kind === 'video' ? 'Video' : 'Artista desconocido');
  setCover(it.cover);
  chips(it);
  labelNow();
}
function curChapter() { const t = time(); const c = P.info && P.info.chapters.find(c => t >= c.start && t < c.end); return c ? (c.title || 'Capítulo ' + (P.info.chapters.indexOf(c) + 1)) : ''; }
function chips(it) {
  const c = [], i = P.info && P.info.path === it.path ? P.info : null;
  if (i) {
    if (it.kind === 'audio') {
      const a = i.audio[0] || {};
      const cod = (a.codec || '').replace('pcm_', 'PCM ').toUpperCase().replace('PCM S16LE', 'WAV').replace('PCM S24LE', 'WAV');
      c.push(`<span class="chip">${esc(cod)}${a.bits ? ' ' + a.bits + '/' + Math.round(a.rate / 1000) : (a.rate ? ' · ' + (a.rate / 1000).toString().replace('.', ',') + ' kHz' : '')}</span>`);
      if (it.found) c.push(`<span class="chip ok">✓ ${esc(it.found)}</span>`);
      else if (it.searching) c.push(`<span class="chip">buscando en internet…</span>`);
    } else {
      const vv = i.video[0] || {};
      c.push(`<span class="chip">${esc(i.container.toUpperCase())}</span>`);
      if (vv.height) c.push(`<span class="chip">${vv.height >= 2000 ? '4K' : vv.height + 'p'} · ${esc((vv.codec || '').toUpperCase())}</span>`);
      if (i.audio.length > 1) c.push(`<span class="chip">${i.audio.length} audios</span>`);
      if (i.subs.length || (P.sidecar || []).length) c.push(`<span class="chip">${i.subs.length + (P.sidecar || []).length} subtítulos</span>`);
      if (!P.native && P.vt[it.path] === 'x264') c.push(`<span class="chip warn">convertido al vuelo</span>`);
    }
  }
  $('#chips').innerHTML = c.join('');
  $('#vbadges').innerHTML = i && it.kind === 'video' ? `<span>${esc(i.container.toUpperCase())}</span>${i.video[0] && i.video[0].height ? `<span>${i.video[0].height}p · ${esc(i.video[0].codec.toUpperCase())}</span>` : ''}${i.audio[P.audioSel] ? `<span>${i.audio[P.audioSel].channels > 2 ? (i.audio[P.audioSel].channels - 1) + '.1' : i.audio[P.audioSel].channels === 1 ? 'mono' : 'estéreo'}</span>` : ''}` : '';
}
function setCover(u) { const c = $('#cover'); if (u) { $('#coverImg').src = u; c.classList.add('has'); } else { c.classList.remove('has'); $('#coverImg').removeAttribute('src'); } }
function labelNow() {
  const it = P.item || P.queue[P.idx];
  let l;
  l = it ? `${P.idx + 1} de ${P.queue.length}${S.shuffle ? ' · aleatorio' : ''}${chLabel()}` : '';
  $('#label').textContent = l;
  $('#live').hidden = !(CH() && CH().mode === 'canal');
  $('#fsSub').textContent = $('#artist').textContent;
  $('#miniTitle').textContent = it ? (it.title || stem(it.path)) + (it.artist ? ' · ' + it.artist : '') : 'Seba & King';
}

/* ---------------- datos, portadas y letras ---------------- */
async function enrichCurrent(it, tok) {
  await enrichItem(it, true);
  if (tok !== P.token) return;
  showItem(it); renderQueueRow(P.idx); mediaSession(it);
  loadLyrics(it, tok);
}
async function enrichItem(it, online) {
  if (it.kind !== 'audio') { if (!it.cover) { const c = await sk.inv('meta:cover', it.path, 'video'); if (c && !c.error) it.cover = c; } return; }
  if (!it.tagged) {
    const t = await sk.inv('meta:tags', it.path);
    if (t && !t.error) { for (const k of ['title', 'artist', 'album', 'year', 'genre', 'track']) if (t[k]) it[k] = t[k]; if (t.duration) it.duration = t.duration; }
    it.tagged = true;
  }
  if (!it.cover) { const c = await sk.inv('meta:cover', it.path, 'audio'); if (c && !c.error) it.cover = c; }
  if (online && S.online) {
    if (!it.artist || !it.album) {
      it.searching = true; if (it === P.item) chips(it);
      const r = await sk.inv('net:track', { title: it.title && it.title !== stem(it.path) ? it.title : '', artist: it.artist, album: it.album, duration: it.duration, path: it.path });
      it.searching = false;
      if (r && !r.error) { it.title = r.title || it.title; it.artist = it.artist || r.artist; it.album = it.album || r.album; it.year = it.year || r.year; it.found = 'datos de internet'; }
    }
    if (!it.cover && (it.album || it.title)) {
      const c = await sk.inv('net:cover', { artist: it.artist, album: it.album, title: it.title, duration: it.duration, path: it.path });
      if (c && !c.error) { it.cover = c; it.found = it.found ? 'portada y datos de internet' : 'portada de internet'; }
    }
  }
}
let enrichRun = 0;
async function enrichQueue(from) {
  const run = ++enrichRun;
  for (let i = from || 0; i < P.queue.length && i < (from || 0) + 400; i++) {
    if (run !== enrichRun) return;
    const it = P.queue[i]; if (it === P.item || it.tagged || it.thumbed) continue;
    if (it.kind === 'video') { if (i - (from || 0) > 80) continue; it.thumbed = true; }
    await enrichItem(it, false); renderQueueRow(i);
  }
}
// Letras: primero internet (sincronizadas); si no hay, el .lrc junto a la canción; y por último la letra sin tiempos.
async function loadLyrics(it, tok, force) {
  P.lyr = null; P.lyrSrc = ''; P.lyrOffline = false; renderLyrics('buscando');
  let net = null;
  if (S.online && (it.title || it.path)) {
    net = await sk.inv('net:lyrics', { title: it.title && it.title !== stem(it.path) ? it.title : '', artist: it.artist, album: it.album, duration: it.duration, path: it.path, force: !!force });
    if (P.item !== it) return; // cada canción con su letra (un salto en la barra ya no la descarta)
    if (net && net.error) net = null;
    if (net && net.offline) { P.lyrOffline = true; net = null; }
  }
  let data = null, src = '';
  if (net && net.synced) { data = parseLrc(net.synced); src = net.source; }
  if (!data) {
    const raw = await sk.inv('meta:lrc', it.path);
    if (P.item !== it) return; // cada canción con su letra (un salto en la barra ya no la descarta)
    if (raw && !raw.error) { const d = parseLrc(raw); if (d && (d.lines || !(net && net.plain))) { data = d; src = 'archivo .lrc'; } }
  }
  if (!data && net) {
    if (net.instrumental) data = { instrumental: true };
    else if (net.plain) { data = { plain: net.plain.split(/\r?\n/) }; src = net.source; }
  }
  if (data && !data.instrumental && src !== 'archivo .lrc') { it.found = it.found ? it.found.replace(/ de internet$/, '') + ', letra de internet' : 'letra de internet'; chips(it); }
  if (P.item !== it) return;
  P.lyr = data; P.lyrSrc = data ? src : '';
  renderLyrics();
}
function lyricSearchDlg() {
  const it = P.item; if (!it) return;
  dialog('Buscar la letra', `<p>Escribe el artista y el nombre de la canción como los conoces; a veces el archivo trae el nombre distinto.</p>
    <label class="fld"><span>Artista</span><input id="lsA" value="${esc(it.artist || '')}"></label>
    <label class="fld"><span>Canción</span><input id="lsT" value="${esc(it.title || stem(it.path))}"></label>`,
    [{ t: 'Cancelar' }, { t: 'Buscar', pri: 1, f: () => { it.artist = $('#lsA').value.trim() || it.artist; it.title = $('#lsT').value.trim() || it.title; showItem(it); loadLyrics(it, P.token, true); } }]);
  setTimeout(() => { const i = $('#lsA'); if (i) i.focus(); }, 50);
}
function parseLrc(t) {
  const lines = [];
  let off = 0; const om = /\[offset:\s*([+-]?\d+)\]/i.exec(t); if (om) off = +om[1] / 1000;
  for (const l of t.split(/\r?\n/)) {
    const tags = [...l.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
    if (!tags.length) continue;
    const text = l.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const m of tags) lines.push({ t: +m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3].padStart(2, '0')) : 0) - off, text });
  }
  if (!lines.length) { const plain = t.split(/\r?\n/).filter(l => !/^\[\w+:.*\]$/.test(l)); return plain.length ? { plain } : null; }
  lines.sort((a, b) => a.t - b.t);
  return { lines };
}
function renderLyrics(state) {
  const box = $('#lyr'); box.classList.remove('plain'); P.lyrIdx = -1;
  const it = P.item;
  $('#lySrc').innerHTML = P.lyrSrc ? `letra: ${esc(P.lyrSrc)} · <button class="link" id="lyOther" style="padding:0;font-size:11px">¿no es esta?</button>` : '';
  const lo = $('#lyOther'); if (lo) lo.onclick = lyricSearchDlg;
  $('#lyMinus').hidden = $('#lyPlus').hidden = !(P.lyr && P.lyr.lines);
  if (it && it.radio) { box.innerHTML = `<div class="empty"><b>Radio en vivo</b>${it.artist ? esc(it.artist) + ' · ' : ''}${esc(it.title || '')}<br><small>En la radio la letra no se puede seguir al compás.</small></div>`; return; }
  if (!it || it.kind !== 'audio') { box.innerHTML = `<div class="empty"><b>La letra aparece aquí</b>Cuando suena una canción, Seba & King busca su letra y la sigue al compás.</div>`; return; }
  if (state === 'buscando') { box.innerHTML = `<div class="empty">Buscando la letra de «${esc(it.title)}»…</div>`; return; }
  const L = P.lyr;
  if (!L) { box.innerHTML = `<div class="empty"><b>Sin letra</b>${!S.online ? 'La búsqueda en internet está apagada (Ajustes).' : P.lyrOffline ? 'No pude conectarme a internet para buscarla. Revisa la conexión o prueba en Ajustes › Probar conexión.' : 'No encontré la letra en internet ni un archivo .lrc al lado de la canción.'}<div class="row-btns" style="margin-top:12px"><button class="pill acc" id="lyFind">Buscar con otro nombre</button>${P.lyrOffline ? '<button class="pill" id="lyRetry">Reintentar</button>' : ''}</div></div>`; const f = $('#lyFind'); if (f) f.onclick = lyricSearchDlg; const r = $('#lyRetry'); if (r) r.onclick = () => loadLyrics(P.item, P.token, true); return; }
  if (L.instrumental) { box.innerHTML = `<div class="empty"><b>Instrumental</b>Esta canción no tiene letra.</div>`; return; }
  if (L.plain) { box.classList.add('plain'); box.innerHTML = L.plain.map(l => `<p>${esc(l) || '&nbsp;'}</p>`).join('') + '<p class="muted">Letra sin tiempos: no se puede sincronizar.</p>'; box.scrollTop = 0; return; }
  box.innerHTML = L.lines.map((l, i) => `<p data-i="${i}">${esc(l.text) || '♪'}</p>`).join('');
  box.scrollTop = 0;
}
$('#lyr').addEventListener('click', e => { const p = e.target.closest('p[data-i]'); if (p && P.lyr && P.lyr.lines) seek(P.lyr.lines[+p.dataset.i].t - lyrOff() + 0.05); });
const lyrOff = () => (P.item && S.lyricOffset && S.lyricOffset[P.item.path]) || 0;
$('#lyMinus').onclick = () => adjLyr(-0.3); $('#lyPlus').onclick = () => adjLyr(0.3);
function adjLyr(d) { if (!P.item) return; S.lyricOffset = S.lyricOffset || {}; S.lyricOffset[P.item.path] = Math.round((lyrOff() + d) * 10) / 10; save({ lyricOffset: S.lyricOffset }); toast('Letra ' + (lyrOff() > 0 ? 'adelantada ' : lyrOff() < 0 ? 'atrasada ' : 'en su punto ') + (lyrOff() ? Math.abs(lyrOff()).toString().replace('.', ',') + ' s' : '')); P.lyrIdx = -2; syncLyrics(time()); }
function syncLyrics(t) {
  const L = P.lyr; if (!L || !L.lines || S.view !== 'letra') return;
  t += lyrOff();
  let i = -1; for (let k = 0; k < L.lines.length; k++) { if (L.lines[k].t <= t + 0.15) i = k; else break; }
  if (i === P.lyrIdx) return; P.lyrIdx = i;
  const ps = $('#lyr').children;
  for (let k = 0; k < ps.length; k++) { ps[k].classList.toggle('now', k === i); ps[k].classList.toggle('near', Math.abs(k - i) === 1); }
  if (ps[i]) { const box = $('#lyr'); box.scrollTop = ps[i].offsetTop - box.clientHeight * 0.38; }
}

/* ---------------- subtítulos ---------------- */
async function loadSub(sub, tok) {
  P.cues = []; $('#subline').innerHTML = '';
  if (!sub || sub.burn) return;
  // 1.7.4: cada video con sus subtítulos. Si mientras se leían se cambió de video, se descartan.
  const item = P.item; let vtt;
  if (sub.file) vtt = await sk.inv('media:subFile', sub.file);
  else vtt = await sk.inv('media:sub', item.path, sub.n);
  if ((tok !== P.token && tok != null) || P.item !== item || P.sub !== sub) return;
  if (!vtt || vtt.error) { toast('No pude leer esos subtítulos'); return; }
  P.cues = parseVtt(vtt);
  P.cueI = 0;
}
function parseVtt(t) {
  const out = [], toS = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  for (const block of t.replace(/\r/g, '').split(/\n\n+/)) {
    const lines = block.split('\n'); const ti = lines.findIndex(l => l.includes('-->')); if (ti < 0) continue;
    const [a, b] = lines[ti].split('-->'); const text = lines.slice(ti + 1).join('\n').replace(/<\/?(?:i|b|u|c[.\w]*|v[^>]*|font[^>]*)>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/\\N/g, '\n').trim();
    if (text) out.push({ s: toS(a), e: toS(b.trim().split(' ')[0]), text });
  }
  return out.sort((x, y) => x.s - y.s);
}
function syncSubs(t) {
  if (!P.cues.length) return;
  t -= (P.subDelay || 0);
  const on = P.cues.filter(c => t >= c.s && t <= c.e);
  const key = on.map(c => c.text).join('|');
  if (key === P.subKey) return; P.subKey = key;
  $('#subline').innerHTML = on.map(c => `<span>${esc(c.text)}</span>`).join('');
}
async function useExternalSub(file) {
  P.burn = null; P.sub = { file }; P.sidecar = P.sidecar || [];
  if (!P.sidecar.some(s => s.path === file)) P.sidecar.push({ path: file, label: base(file), ext: extOf(file) });
  const it0 = P.item; await loadSub(P.sub); if (P.item !== it0) return; renderTracks(); toast(P.cues.length ? 'Subtítulos cargados' : 'Esos subtítulos no tienen texto');
}
async function chooseSub(s) {
  const wasBurn = P.burn != null;
  if (!s) { P.sub = null; P.burn = null; P.cues = []; $('#subline').innerHTML = ''; save({ prefs: { ...(S.prefs || {}), subLang: 'off' } }); }
  else if (s.file) { P.burn = null; P.sub = { file: s.file }; await loadSub(P.sub); }
  else {
    const info = P.info.subs[s.n];
    if (info.text) { P.burn = null; P.sub = { n: s.n }; toast('Cargando subtítulos…'); await loadSub(P.sub); }
    else { P.sub = { n: s.n, burn: true }; P.burn = s.n; P.cues = []; $('#subline').innerHTML = ''; toast('Estos subtítulos son imágenes: se dibujan sobre el video'); }
    if (info.lang) save({ prefs: { ...(S.prefs || {}), subLang: info.lang } });
  }
  if (wasBurn !== (P.burn != null) || P.burn != null) { const tok = ++P.token; const t = time(); await openStream(t, tok); P.token = tok; }
  renderTracks();
}
async function chooseAudio(n) {
  if (n === P.audioSel) return;
  P.audioSel = n; const a = P.info.audio[n];
  if (a && a.lang) save({ prefs: { ...(S.prefs || {}), audioLang: a.lang } });
  const tok = ++P.token; const t = time(); const play = !v.paused;
  await openStream(t, tok); if (!play) v.pause();
  renderTracks(); chips(P.item);
}

/* ---------------- vista Pistas (video) ---------------- */
function audioLabel(a) {
  const ch = a.channels > 2 ? (a.channels - 1) + '.1' : a.channels === 1 ? 'mono' : '2.0';
  return { name: [langName(a.lang), a.title].filter(Boolean).join(' · ') || 'Pista ' + (a.n + 1), meta: `${(a.codec || '').toUpperCase()} · ${ch}` };
}
function subLabel(s) { return { name: [langName(s.lang), s.title].filter(Boolean).join(' · ') || 'Subtítulos ' + (s.n + 1), meta: (s.forced ? 'forzados · ' : '') + ({ subrip: 'SRT', ass: 'ASS', ssa: 'SSA', webvtt: 'VTT', mov_text: 'TX3G', hdmv_pgs_subtitle: 'PGS · imagen', dvd_subtitle: 'VobSub · imagen', dvb_subtitle: 'DVB · imagen' }[s.codec] || (s.codec || '').toUpperCase()) }; }
function renderTracks() {
  const box = $('#view-pistas'), i = P.info;
  if (!P.item || P.item.kind !== 'video' || !i) { box.innerHTML = `<div class="empty"><b>Pistas del video</b>Al abrir un video (MKV, MP4…) aquí eliges el audio, los subtítulos y los capítulos.</div>`; return; }
  const sid = P.sidecar || [];
  let h = '';
  h += `<div class="box2"><div class="head"><div class="section">AUDIO · ${i.audio.length} ${i.audio.length === 1 ? 'PISTA' : 'PISTAS'} EN EL ARCHIVO</div></div>`;
  h += i.audio.length ? i.audio.map(a => { const l = audioLabel(a); return `<div class="trk ${a.n === P.audioSel ? 'on' : ''}" data-a="${a.n}"><span class="dot"></span><span class="nm">${esc(l.name)}</span><span class="meta">${esc(l.meta)}</span></div>`; }).join('') : '<div class="muted" style="padding:4px 8px">Este video no tiene sonido</div>';
  const avd = (S.avDelay || {})[i.path] || 0;
  h += `<div class="opts av"><span>Sincronía del audio:</span><button data-av="-0.1" title="El sonido llega tarde: adelantarlo">− 0,1 s</button><b>${(avd > 0 ? '+' : '') + avd.toFixed(1).replace('.', ',')} s</b><button data-av="0.1" title="El sonido llega antes: retrasarlo">+ 0,1 s</button>${avd ? '<button data-av="0">Restablecer</button>' : ''}</div><div class="muted" style="padding:0 8px 2px;font-size:11px">Si el sonido llega tarde, baja; si llega antes que la imagen, sube. Se recuerda para este archivo.</div>`;
  h += `</div><div class="box2"><div class="head"><div class="section">SUBTÍTULOS · ${i.subs.length} EN EL ARCHIVO${sid.length ? ' + ' + sid.length + ' AL LADO' : ''}</div><button class="link" id="subLoad">Cargar archivo</button></div>`;
  h += `<div class="trk ${!P.sub ? 'on' : ''}" data-s="off"><span class="dot"></span><span class="nm">Sin subtítulos</span></div>`;
  h += i.subs.map(s => { const l = subLabel(s); return `<div class="trk ${P.sub && P.sub.n === s.n && !P.sub.file ? 'on' : ''}" data-s="${s.n}"><span class="dot"></span><span class="nm">${esc(l.name)}</span><span class="meta">${esc(l.meta)}</span></div>`; }).join('');
  h += sid.map((s, k) => `<div class="trk ${P.sub && P.sub.file === s.path ? 'on' : ''}" data-f="${k}"><span class="dot"></span><span class="nm">${esc(s.label)}<small>${esc(base(s.path))}</small></span><span class="meta">${esc(s.ext.toUpperCase())} · externo</span></div>`).join('');
  h += `<div class="opts"><span>Tamaño: <button id="subSize">${{ s: 'Pequeño', m: 'Mediano', l: 'Grande' }[S.subSize || 'm']}</button></span><span>Desfase: <button id="subDelay">${((P.subDelay || 0) >= 0 ? '+' : '') + (P.subDelay || 0).toFixed(1).replace('.', ',')} s</button></span></div></div>`;
  if (i.chapters.length > 1) h += `<div class="box2 chaps"><div class="head"><div class="section">CAPÍTULOS · ${i.chapters.length}</div></div>${i.chapters.map((c, k) => `<div class="trk" data-c="${k}"><span class="nm">${esc(c.title || 'Capítulo ' + (k + 1))}</span><span class="meta">${fmt(c.start)}</span></div>`).join('')}</div>`;
  const vv = i.video[0] || {};
  h += `<div class="muted" style="padding:0 6px 20px">${esc(base(i.path))} · ${esc(i.formatLong)} · ${vv.width || '?'}×${vv.height || '?'} ${esc((vv.codec || '').toUpperCase())} · ${fmt(i.duration)}${P.native ? ' · directo' : P.vt[i.path] === 'x264' ? ' · convertido al vuelo' : ' · por FFmpeg'}</div>`;
  box.innerHTML = h;
}
$('#view-pistas').addEventListener('click', async e => {
  const t = e.target.closest('[data-a],[data-s],[data-f],[data-c],[data-av],#subLoad,#subSize,#subDelay'); if (!t) return;
  if (t.dataset.av != null) { const p = P.item.path; S.avDelay = S.avDelay || {}; const nv = t.dataset.av === '0' ? 0 : Math.round(((S.avDelay[p] || 0) + +t.dataset.av) * 10) / 10; if (nv) S.avDelay[p] = nv; else delete S.avDelay[p]; save({ avDelay: S.avDelay }); renderTracks(); reopenHere(); return; }
  if (t.id === 'subLoad') { const f = await sk.inv('files:openSub'); if (f) useExternalSub(f); return; }
  if (t.id === 'subSize') { const o = ['s', 'm', 'l']; S.subSize = o[(o.indexOf(S.subSize || 'm') + 1) % 3]; $('#subline').className = 'sub-' + S.subSize; save({ subSize: S.subSize }); renderTracks(); return; }
  if (t.id === 'subDelay') { menu(t, [-2, -1, -0.5, 0, 0.5, 1, 2].map(d => ({ t: (d > 0 ? '+' : '') + String(d).replace('.', ',') + ' s', on: (P.subDelay || 0) === d, f: () => { P.subDelay = d; P.subKey = null; renderTracks(); } }))); return; }
  if (t.dataset.a != null) return chooseAudio(+t.dataset.a);
  if (t.dataset.s != null) return chooseSub(t.dataset.s === 'off' ? null : { n: +t.dataset.s });
  if (t.dataset.f != null) return chooseSub({ file: P.sidecar[+t.dataset.f].path });
  if (t.dataset.c != null) return seek(P.info.chapters[+t.dataset.c].start + 0.1);
});
function trackMenu(anchor) {
  const i = P.info; if (!i) return;
  const items = [{ head: 'AUDIO' }];
  i.audio.forEach(a => { const l = audioLabel(a); items.push({ t: l.name, k: l.meta, on: a.n === P.audioSel, f: () => chooseAudio(a.n) }); });
  items.push({ sep: 1 }, { head: 'SUBTÍTULOS' }, { t: 'Sin subtítulos', on: !P.sub, f: () => chooseSub(null) });
  i.subs.forEach(s => { const l = subLabel(s); items.push({ t: l.name, k: l.meta, on: P.sub && P.sub.n === s.n && !P.sub.file, f: () => chooseSub({ n: s.n }) }); });
  (P.sidecar || []).forEach(s => items.push({ t: s.label, k: 'externo', on: P.sub && P.sub.file === s.path, f: () => chooseSub({ file: s.path }) }));
  menu(anchor, items, true);
}

/* ---------------- vista Lista ---------------- */
function qRow(it, i) {
  const th = it.cover ? `<img src="${esc(it.cover)}" alt="" loading="lazy">` : it.kind === 'video' ? '<svg viewBox="0 0 24 24" class="fill"><path d="M8 5v14l11-7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
  const sub = it.kind === 'video' ? (it.series ? `${it.series} · ${epTag(it)}` : 'Video · ' + extOf(it.path).toUpperCase()) : [it.artist, it.album].filter(Boolean).join(' · ') || base(dirOf(it.path));
  // 1.7.5: se distingue lo que está en tu disco de lo que llega por internet
  const online = /^https?:\/\//i.test(it.path || '') || it.vod;
  const origin = online ? '<i class="qorig net" title="En línea">🌐</i>' : '';
  return `<div class="qi ${i === P.idx ? 'on' : ''} ${online ? 'online' : ''}" data-i="${i}" draggable="true"><div class="th">${th}</div><div class="tx"><div class="t">${origin}${esc(it.title || stem(it.path))}</div><div class="s">${esc(online ? (it.vod ? 'Internet Archive · ' : 'En línea · ') + (it.series || it.artist || '') : sub)}</div></div><span class="d">${it.duration ? fmt(it.duration) : ''}</span><button class="ic x" title="Quitar de la lista" aria-label="Quitar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
}
function renderQueue() {
  const q = $('#queue');
  if (!P.queue.length) { q.innerHTML = `<div class="empty"><b>La lista está vacía</b>Suelta aquí canciones, videos o carpetas completas, o usa los botones de arriba. Una carpeta de capítulos queda en orden, lista para verse seguida.</div>`; }
  else q.innerHTML = P.queue.map(qRow).join('');
  if (window.paintSel) paintSel();
  const tot = P.queue.reduce((s, x) => s + (x.duration || 0), 0), nv = P.queue.filter(x => x.kind === 'video').length;
  $('#qInfo').textContent = P.queue.length ? `${P.queue.length} · ${P.queue.length - nv} canciones y ${nv} videos${tot ? ' · ' + fmt(tot) : ''}` : '';
  labelNow();
}
function renderQueueRow(i) { const el = $(`#queue .qi[data-i="${i}"]`); if (el && P.queue[i]) el.outerHTML = qRow(P.queue[i], i); }
function renderQueueActive() { $$('#queue .qi.on').forEach(e => e.classList.remove('on')); const el = $(`#queue .qi[data-i="${P.idx}"]`); if (el) { el.classList.add('on'); if (S.view === 'lista') el.scrollIntoView({ block: 'nearest' }); } labelNow(); }
$('#queue').addEventListener('dblclick', e => { const r = e.target.closest('.qi'); if (r) playIndex(+r.dataset.i, null); });
$('#queue').addEventListener('click', e => {
  const r = e.target.closest('.qi'); if (!r) return; const i = +r.dataset.i;
  if (e.target.closest('.x')) { removeAt(i); return; }
});
$('#queue').addEventListener('contextmenu', e => {
  const r = e.target.closest('.qi'); if (!r) return; e.preventDefault(); const i = +r.dataset.i;
  if (window.queueMenuExtra && queueMenuExtra(e, i)) return;
  menu({ x: e.clientX, y: e.clientY }, [{ t: 'Reproducir', f: () => playIndex(i, null) }, { t: 'Reproducir a continuación', f: () => { const [x] = P.queue.splice(i, 1); const at = i < P.idx ? P.idx : P.idx + 1; P.queue.splice(at, 0, x); if (i < P.idx) P.idx--; renderQueue(); persistQueue(); } }, { t: 'Quitar de la lista', f: () => removeAt(i) }]);
});
function removeAt(i) { P.queue.splice(i, 1); if (i < P.idx) P.idx--; else if (i === P.idx) { if (P.queue.length) { P.idx = Math.min(i, P.queue.length - 1); playIndex(P.idx, 0); } else { stop(); P.idx = -1; showItem(null); } } renderQueue(); persistQueue(); }
let dragI = null;
$('#queue').addEventListener('dragstart', e => { const r = e.target.closest('.qi'); if (!r) return; dragI = +r.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-sk', String(dragI)); });
$('#queue').addEventListener('dragover', e => { if (dragI == null) return; e.preventDefault(); e.stopPropagation(); $$('.qi.dragover').forEach(x => x.classList.remove('dragover')); const r = e.target.closest('.qi'); if (r) r.classList.add('dragover'); });
$('#queue').addEventListener('drop', e => {
  if (dragI == null) return; e.preventDefault(); e.stopPropagation();
  const r = e.target.closest('.qi'); let to = r ? +r.dataset.i : P.queue.length - 1;
  const cur = P.queue[P.idx]; const [x] = P.queue.splice(dragI, 1); if (to > dragI) to--; P.queue.splice(to, 0, x);
  P.idx = P.queue.indexOf(cur); dragI = null; renderQueue(); persistQueue();
});
$('#queue').addEventListener('dragend', () => { dragI = null; $$('.qi.dragover').forEach(x => x.classList.remove('dragover')); });

/* ---------------- pestañas ---------------- */
function setView(name, auto) {
  if (name === 'letra' && document.body.classList.contains('kind-video')) name = 'pistas';
  if (name === 'pistas' && !document.body.classList.contains('kind-video')) name = 'letra';
  // Radio es de Música y TV en vivo de Video: al cambiar de lado, cada una pasa a la otra
  if (name === 'radio' && document.body.classList.contains('kind-video')) name = 'tv';
  if (name === 'tv' && !document.body.classList.contains('kind-video')) name = 'radio';
  S.view = name; if (!auto) save({ view: name });
  $$('#tabs button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === name));
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'view-' + name));
  if (name === 'albumes') renderAlbums();
  if (name === 'biblioteca') renderLibrary();
  if (name === 'radio' && window.renderRadio) renderRadio();
  if (name === 'tv' && window.renderTv) renderTv();
  if (name === 'pistas') renderTracks();
  if (name === 'lista') renderQueueActive();
  if (name === 'letra') { P.lyrIdx = -2; syncLyrics(time()); }
}
$$('#tabs button[data-v]').forEach(b => b.onclick = () => setView(b.dataset.v));

/* ---------------- vista Álbumes ---------------- */
let libCache = null;
async function libItems(kind, fresh) {
  if (!libCache || fresh) {
    const [all, sum] = await Promise.all([sk.inv('lib:items'), sk.inv('lib:summary')]);
    libCache = bySeriesFolder(all, (sum.folders || []).filter(f => f.kind === 'video').map(f => f.path));
    const extra = folderSeries(libCache); if (extra.size) libCache = libCache.map(x => extra.has(x.path) ? { ...x, ...extra.get(x.path), byFolder: true } : x);
  }
  return kind ? libCache.filter(x => x.kind === kind) : libCache;
}
function albumsFrom(items) {
  const m = new Map();
  for (const x of items) {
    if (x.kind !== 'audio') continue;
    const album = x.album || base(dirOf(x.path)); const artist = x.albumArtist || x.artist || '';
    const key = (x.albumArtist || (x.album ? '' : dirOf(x.path)) || artist).toLowerCase() + '|' + album.toLowerCase();
    if (!m.has(key)) m.set(key, { key, album, artist, year: x.year || 0, tracks: [], added: x.added || 0 });
    const a = m.get(key); a.tracks.push(x); if (!a.artist && artist) a.artist = artist; if (x.artist && a.artist && x.artist !== a.artist && !x.albumArtist) a.various = true; a.added = Math.max(a.added, x.added || 0);
  }
  for (const a of m.values()) { if (a.various) a.artist = 'Varios artistas'; a.tracks.sort((p, q) => (p.disc || 0) - (q.disc || 0) || (p.track || 0) - (q.track || 0) || natural(p.path, q.path)); }
  return [...m.values()];
}
const albumCovers = new Map();
// Funda de diseño para los discos que no tienen portada (en vez de un ícono)
const SLEEVES = [[155, 44, 69], [44, 58, 90], [107, 58, 42], [61, 90, 74], [90, 44, 74], [201, 162, 74], [58, 52, 45], [196, 90, 60], [70, 98, 120], [120, 96, 60]];
function hashStr(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function sleeve(a) {
  const h = hashStr(a.key), c = SLEEVES[h % SLEEVES.length], m = (h >> 4) % 4;
  return `<div class="sleeve m${m}" style="--sl:rgb(${c})"><i></i><b>${esc(a.album)}</b><small>${esc(a.artist || '')}</small></div>`;
}
function albumCard(a, i) {
  const c = albumCovers.get(a.key);
  return `<div class="al" data-i="${i}" title="${esc(a.album)} · ${esc(a.artist || 'Desconocido')}"><div class="rec"><span class="disc"></span><div class="cv">${c ? `<img src="${esc(c)}" alt="" loading="lazy">` : sleeve(a)}</div></div><span class="plank"></span><div class="n">${esc(a.album)}</div><div class="a">${esc(a.artist || 'Desconocido')}</div></div>`;
}
function dayShuffle(arr) { const seed = Math.floor(Date.now() / 864e5); return arr.map(x => [hashStr(x.key + seed), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]); }
async function renderAlbums() {
  const box = $('#albums');
  const lib = await libItems('audio');
  const qa = S.lane === 'audio' ? P.queue : P.lanes.audio.queue;
  let al = albumsFrom(lib.length ? lib : qa.filter(x => x.kind === 'audio'));
  const H = S.history || {}, PL = S.plays || {};
  for (const x of al) { x.plays = x.tracks.reduce((s, t) => s + (PL[t.path] || 0), 0); x.last = Math.max(0, ...x.tracks.map(t => H[t.path] || 0)); }
  const q = $('#albFind').value.trim().toLowerCase();
  if (q) al = al.filter(a => (a.album + ' ' + a.artist).toLowerCase().includes(q));
  const so = $('#albSort').value;
  al.sort(so === 'album' ? (a, b) => natural(a.album, b.album) : so === 'year' ? (a, b) => (b.year || 0) - (a.year || 0) : so === 'added' ? (a, b) => b.added - a.added : (a, b) => natural(a.artist || 'zzz', b.artist || 'zzz') || natural(a.album, b.album));
  P.albums = al;
  if (!al.length) { box.innerHTML = `<div class="empty"><b>${q ? 'Nada con ese nombre' : 'El estante está vacío'}</b>${q ? 'Prueba con otra palabra.' : 'Escanea tu carpeta de música en «Biblioteca» y aquí quedan tus discos, como en un estante.'}</div>`; return; }
  const idx = new Map(al.map((a, i) => [a, i]));
  const shelf = (title, list) => list.length ? `<section class="shelf"><h4>${title}</h4><div class="row scroll">${list.map(a => albumCard(a, idx.get(a))).join('')}</div></section>` : '';
  let h = '';
  if (!q && al.length >= 6) {
    const month = Date.now() - 60 * 864e5;
    h += shelf('Recién llegados', al.slice().sort((a, b) => b.added - a.added).slice(0, 14));
    h += shelf('Los que más suenan', al.filter(a => a.plays > 0).sort((a, b) => b.plays - a.plays).slice(0, 14));
    h += shelf('Para redescubrir', dayShuffle(al.filter(a => a.last < month)).slice(0, 14));
  }
  h += `<section class="shelf all"><h4>${q ? 'Lo que encontré' : 'Todo el estante'} · ${al.length}</h4><div class="wall">${al.map((a, i) => albumCard(a, i)).join('')}</div></section>`;
  box.innerHTML = h;
  coverAlbums(al);
}
let covRun = 0;
async function coverAlbums(al) {
  const run = ++covRun;
  const io = new IntersectionObserver(async ents => {
    for (const en of ents) {
      if (!en.isIntersecting) continue; io.unobserve(en.target);
      const i = +en.target.dataset.i, a = al[i]; if (!a || albumCovers.has(a.key)) continue;
      albumCovers.set(a.key, null);
      let c = await sk.inv('meta:cover', a.tracks[0].path, 'audio');
      if ((!c || c.error) && S.online && a.album && !a.various) c = await sk.inv('net:cover', { artist: a.artist, album: a.album });
      if (run !== covRun) return;
      if (c && !c.error) { albumCovers.set(a.key, c); $$(`#albums .al[data-i="${i}"] .cv`).forEach(cv => { cv.innerHTML = `<img src="${esc(c)}" alt="">`; }); }
      else albumCovers.delete(a.key);
    }
  }, { root: $('#albums'), rootMargin: '200px' });
  $$('#albums .al').forEach(el => io.observe(el));
}
$('#albSort').onchange = renderAlbums;
let findT = null; $('#albFind').oninput = () => { clearTimeout(findT); findT = setTimeout(renderAlbums, 200); };
$('#albums').addEventListener('click', e => { const el = e.target.closest('.al'); if (el) albumDetail(P.albums[+el.dataset.i]); });
function albumDetail(a) {
  const d = document.createElement('div'); d.className = 'alDetail';
  const dur = a.tracks.reduce((s, x) => s + (x.duration || 0), 0);
  d.innerHTML = `<div class="row-btns"><button class="link" data-x="back">← Álbumes</button></div>
    <div class="hd"><div class="cv">${albumCovers.get(a.key) ? `<img src="${esc(albumCovers.get(a.key))}" alt="">` : sleeve(a)}</div><div><h3>${esc(a.album)}</h3><div class="muted">${esc(a.artist || 'Desconocido')}${a.year ? ' · ' + a.year : ''} · ${a.tracks.length} ${a.tracks.length === 1 ? 'canción' : 'canciones'}${dur ? ' · ' + fmt(dur) : ''}</div>
    <div class="row-btns" style="margin-top:8px"><button class="pill acc" data-x="play">Reproducir</button><button class="pill" data-x="shuf">Aleatorio</button><button class="pill" data-x="add">A la lista</button><button class="pill" data-x="next">A continuación</button><button class="pill" data-x="tags">Editar etiquetas</button></div></div></div>
    <div class="scroll" style="flex:1;min-height:0">${a.tracks.map((x, i) => `<div class="qi" data-t="${i}"><div class="th" style="width:26px;background:none;font-size:12px">${x.track || i + 1}</div><div class="tx"><div class="t">${esc(x.title || stem(x.path))}</div>${a.various ? `<div class="s">${esc(x.artist || '')}</div>` : ''}</div><span class="d">${x.duration ? fmt(x.duration) : ''}</span></div>`).join('')}</div>`;
  const toItems = l => l.map(x => ({ path: x.path, kind: 'audio', title: x.title || stem(x.path), artist: x.artist, album: x.album, year: x.year, duration: x.duration, track: x.track, tagged: true, cover: albumCovers.get(a.key) || undefined }));
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); const r = e.target.closest('[data-t]');
    if (b) { const x = b.dataset.x; if (x === 'back') d.remove(); else if (x === 'play') addToQueue(toItems(a.tracks), 'replace'); else if (x === 'shuf') { addToQueue(shuffleArr(toItems(a.tracks)), 'replace'); } else if (x === 'add') addToQueue(toItems(a.tracks), 'add'); else if (x === 'next') addToQueue(toItems(a.tracks), 'next'); else if (x === 'tags' && window.editTags) editTags(a.tracks.map(t => t.path), () => { d.remove(); libCache = null; renderAlbums(); }); }
    else if (r && e.detail >= 2) { const l = toItems(a.tracks); P.queue = l; P.idx = -1; renderQueue(); playIndex(+r.dataset.t); }
  });
  $('#view-albumes').appendChild(d);
}

/* ---------------- vista Biblioteca ---------------- */
let libProg = null;
const libProgText = p => p.phase === 'buscando' ? `Buscando archivos…${p.found ? ` ${p.found.toLocaleString('es')} encontrados` : ''}` : `Leyendo ${p.done.toLocaleString('es')} de ${p.total.toLocaleString('es')}…`;
sk.on('lib:progress', x => {
  const wasIdle = !libProg;
  libProg = x;
  if (x.phase === 'listo') { libProg = null; libCache = null; toast(`Biblioteca al día: ${x.total.toLocaleString('es')} archivos`); }
  // mientras escanea solo cambia la línea de avance (redibujar toda la biblioteca cada vez la trababa)
  if (S.view === 'biblioteca') { const el = $('#libProg'); if (libProg && el && !wasIdle) el.textContent = libProgText(libProg); else renderLibrary(); }
  else if (x.phase === 'listo' && S.view === 'albumes') renderAlbums();
});
async function addLibFolders() {
  const k = S.lane;
  const d = await sk.inv('files:folder', k === 'video' ? 'Carpetas de videos para la biblioteca (se escanean completas)' : 'Carpetas de música para la biblioteca (se escanean completas)');
  if (!d.length) return;
  await sk.inv('lib:addFolders', d, k); libCache = null; setView('biblioteca'); toast(k === 'video' ? 'Escaneando tus videos… puedes seguir viendo' : 'Escaneando tu música… puedes seguir escuchando');
}
// 1.7.6: series por carpeta. Si una carpeta trae varios videos con el mismo nombre y un número que cambia
// («Ashita no Joe 01», «Ashita no Joe 02»… o «01 - El comienzo», «02 - …»), es una serie aunque el nombre
// no diga S01E01: la serie se llama como la carpeta (o la de arriba, si la carpeta es «Temporada 2»).
const SEASON_RE = /^(?:temporada|season|saison|staffel|t|s)\s*(\d{1,2})$/i;
// Todos los números de un nombre de archivo (sin años, resoluciones ni códecs), con el texto que va antes
function epTokens(name) {
  const n = name.replace(/\.[^.]+$/, '').replace(/[\[(][^\])]*[\])]/g, ' ').replace(/[._]+/g, ' ')
    .replace(/\b(2160p|1080p|720p|480p|360p|x26[45]|h ?26[45]|hevc|10 ?bit|web-?dl|webrip|bluray|bdrip|dvdrip|hdtv|aac|ac3|flac|5 1|latino|castellano|dual|subs?|sub esp)\b/gi, ' ');
  const out = [], re = /(^|[^\d])(\d{1,4})(?!\d)/g; let m;
  while ((m = re.exec(n))) { const v = +m[2]; if (v >= 1900 && v <= 2099) continue; if (m[2].length === 4) continue; out.push({ num: v, raw: n.slice(0, m.index + m[1].length).replace(/[\s\-–:#]+$/, '').replace(/\s+/g, ' ').trim(), prefix: n.slice(0, m.index + m[1].length).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(cap(itulo)?|ep(isodio|isode)?|e)\b/g, '').replace(/[^a-z0-9]+/g, '') }); }
  return out;
}
// En una carpeta, el número de capítulo es el que CAMBIA de un archivo a otro (en «Ashita no Joe 2 - 01» el 2
// es parte del nombre y el 01 es el capítulo; en «Galaxy Express 999 - 05» el 999 también es nombre).
function pickEpisodes(L) {
  const toks = L.map(x => ({ x, t: epTokens(base(x.path)) })).filter(o => o.t.length);
  if (toks.length < 2) return null;
  const maxK = Math.max(...toks.map(o => o.t.length));
  let best = null;
  for (let k = 0; k < maxK; k++) {
    const has = toks.filter(o => o.t[k]);
    if (has.length < Math.max(2, Math.ceil(L.length * 0.6))) continue;
    const cnt = {}; has.forEach(o => { cnt[o.t[k].prefix] = (cnt[o.t[k].prefix] || 0) + 1; });
    const [pre, n] = Object.entries(cnt).sort((p1, p2) => p2[1] - p1[1])[0];
    const same = has.filter(o => o.t[k].prefix === pre);
    const distinct = new Set(same.map(o => o.t[k].num)).size;
    if (n < Math.max(2, Math.ceil(L.length * 0.6)) || distinct < Math.max(2, same.length * 0.8)) continue;
    if (!best || distinct > best.distinct) best = { k, distinct, same };
  }
  return best && best.same.map(o => ({ x: o.x, num: o.t[best.k].num }));
}
function folderSeries(items) {
  const byDir = new Map();
  for (const x of items) if (x.kind === 'video' && !x.series) { const d = dirOf(x.path); if (!byDir.has(d)) byDir.set(d, []); byDir.get(d).push(x); }
  const out = new Map();
  for (const [d, L] of byDir) {
    if (L.length < 2) continue;
    let folder = base(d), season = 1;
    const sm = SEASON_RE.exec(folder.trim()); if (sm) { season = +sm[1]; folder = base(dirOf(d)); }
    const fname = folder.replace(/[._]+/g, ' ').replace(/[\[(][^\])]*[\])]/g, ' ').replace(/\s+/g, ' ').trim() || folder;
    // 1) por el último número del nombre: «Ashita no Joe - 05» y «Ashita no Joe 2 - 05» quedan como dos series
    const groups = new Map();
    for (const x of L) { const t = epTokens(base(x.path)); const last = t[t.length - 1]; if (!last) continue; if (!groups.has(last.prefix)) groups.set(last.prefix, []); groups.get(last.prefix).push({ x, num: last.num, raw: last.raw }); }
    const good = [...groups.values()].filter(g => g.length >= 2 && new Set(g.map(o => o.num)).size >= g.length * 0.8);
    const done = new Set();
    if (good.length) {
      const main = good.length === 1 && good[0].length >= L.length * 0.6;
      for (const g of good) {
        const name = main ? fname : (g[0].raw || fname);
        for (const o of g) { out.set(o.x.path, { series: name, season, episode: o.num }); done.add(o.x.path); }
      }
    }
    // 2) lo que quede: el número que cambia entre archivos
    const rest = L.filter(x => !done.has(x.path));
    if (rest.length >= 2) { const eps = pickEpisodes(rest); if (eps) for (const o of eps) out.set(o.x.path, { series: done.size ? fname + ' (otros)' : fname, season, episode: o.num }); }
  }
  return out;
}
// 1.7.8: la CARPETA manda. Cada carpeta que cuelga de una carpeta de la biblioteca es una sola serie (o
// colección): «Ashita no Joe 2 (01-47)», «Galaxy Express 999 (01-113)», «COWBOY_BEBOP»… Sus subcarpetas son
// temporadas («Temporada 01», «S02», «HIS T1», «Season 1») o apartados con su nombre («Extras», «Películas»,
// «Especiales», «OVAs»…). Una carpeta con un solo video, o una carpeta de películas sueltas (cada una en su
// subcarpeta), sigue siendo película.
const SEASON_IN = /(?:^|[\s._-])(?:temporada|season|saison|staffel|t|s)\s*0*(\d{1,2})(?=$|[\s._)(\[-])/i;
function cleanFolderName(n) {
  let t = String(n).replace(/_/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/^\s*(?:\d{1,3}[a-z]?|[a-z])\s*[.)-]\s+/i, '');
  const cut = t.search(/\s[-–]\s.*(\d{3,4}p|x26[45]|dual|complete|completa|pack|bluray|dvdrip)/i); if (cut > 0) t = t.slice(0, cut);
  t = t.replace(/\b(\d{3,4}p|\d{3,4}x\d{3,4}|x26[45]|hevc|dual[- ]?audio|english|no-movies|bluray|dvdrip|web-?dl)\b/gi, ' ');
  return t.replace(/\s+/g, ' ').replace(/[\s,.-]+$/, '').trim() || String(n);
}
function bySeriesFolder(all, roots) {
  const norm = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const R = roots.map(r => ({ n: norm(r) })).sort((a, b) => b.n.length - a.n.length);
  const groups = new Map();
  for (const x of all) {
    if (x.kind !== 'video') continue;
    const p = String(x.path).replace(/\\/g, '/'), pn = p.toLowerCase();
    const r = R.find(r => pn.startsWith(r.n + '/')); if (!r) continue;
    const rel = p.slice(r.n.length + 1).split('/'); if (rel.length < 2) continue;
    const key = r.n + '/' + rel[0].toLowerCase();
    if (!groups.has(key)) groups.set(key, { top: rel[0], L: [] });
    groups.get(key).L.push({ x, sub: rel.slice(1, -1).join('/') });
  }
  const out = new Map();
  for (const { top, L } of groups.values()) {
    if (L.length < 2 || /^(pel[ií]culas?|movies?|films?|cine|videos?|otros|varios|new folder|nueva carpeta)$/i.test(top.trim())) continue;
    const secs = new Map(); for (const o of L) { if (!secs.has(o.sub)) secs.set(o.sub, []); secs.get(o.sub).push(o.x); }
    // carpeta de películas: nada suelto arriba y una sola película por subcarpeta
    if (!secs.has('') && [...secs.values()].every(v => v.length === 1)) continue;
    const name = cleanFolderName(top);
    const info = [...secs.keys()].map(sub => { const last = sub.split('/').pop(); const m = sub ? SEASON_IN.exec(last) : null; return { sub, num: m ? +m[1] : null, label: sub && !m ? cleanFolderName(last) : '' }; });
    const numbered = info.filter(i => i.num != null);
    let next = numbered.length ? Math.max(...numbered.map(i => i.num)) + 1 : 1;
    const rest = info.filter(i => i.num == null).sort((a, b) => (a.sub === '' ? -1 : b.sub === '' ? 1 : natural(a.sub, b.sub)));
    for (const i of rest) { i.num = next++; if (i.sub === '' && info.length > 1) i.label = numbered.length ? 'Sueltos' : secs.get('').length === 1 ? 'Película' : 'Capítulos'; }
    for (const i of info) {
      const vids = secs.get(i.sub).slice().sort((a, b) => natural(base(a.path), base(b.path)));
      let eps = vids.every(v => v.episode) ? vids.map(v => ({ x: v, num: v.episode })) : (pickEpisodes(vids) || []);
      const got = new Set(eps.map(o => o.x.path)); let n = Math.max(0, ...eps.map(o => o.num));
      if (eps.length < vids.length * 0.6) { eps = []; got.clear(); n = 0; }
      for (const v of vids) if (!got.has(v.path)) eps.push({ x: v, num: ++n });
      for (const o of eps) out.set(o.x.path, { series: name, season: i.num, episode: o.num, seasonLabel: i.label || undefined, byFolder: true });
    }
  }
  return all.map(x => out.has(x.path) ? { ...x, ...out.get(x.path) } : x);
}
// «T2 E5», o el nombre del apartado («Extras · 3») cuando no es una temporada numerada
const epTag = x => x.seasonLabel ? `${x.seasonLabel} · ${x.episode}` : `T${x.season} E${x.episode}`;
function seriesOf(items) {
  const m = new Map();
  for (const x of items) { if (!x.series) continue; const k = x.series.toLowerCase(); if (!m.has(k)) m.set(k, { name: x.series, eps: [] }); m.get(k).eps.push(x); }
  for (const s of m.values()) s.eps.sort((a, b) => a.season - b.season || a.episode - b.episode || natural(a.path, b.path));
  return [...m.values()].sort((a, b) => natural(a.name, b.name));
}
async function renderLibrary() {
  const box = $('#view-biblioteca');
  const sum = await sk.inv('lib:summary');
  const libKind = S.lane;
  const mine = sum.folders.filter(f => f.kind === libKind);
  const items = mine.length ? await libItems(libKind, !libCache) : [];
  P.libItems = items; P.libRoots = mine.map(f => f.path);
  const n = libKind === 'video' ? sum.video : sum.music;
  const keepQ = document.activeElement && document.activeElement.id === 'libQ';
  // 1.6: sin título grande; una barra fija con Artistas/Series | Carpetas, el conteo, las carpetas y la lupa
  const icS = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const icF = '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  const dirsOpen = !mine.length || P.libDirsOpen;
  let h = `<div class="libtools"><div class="vtools">${items.length ? `<div class="seg" role="tablist"><button data-lm="lista" class="${P.libMode !== 'carpetas' ? 'on' : ''}">${libKind === 'video' ? 'Series' : 'Artistas'}</button><button data-lm="carpetas" class="${P.libMode === 'carpetas' ? 'on' : ''}">Carpetas</button></div>` : ''}
    <span class="cnt">${n.toLocaleString('es')} ${libKind === 'video' ? 'videos' : 'canciones'}</span><span class="sp"></span>
    <button class="ic sm ${dirsOpen ? 'on' : ''}" data-lt="dirs" title="Carpetas de la ${libKind === 'video' ? 'videoteca' : 'biblioteca'}" aria-label="Carpetas de la biblioteca">${icF}</button>
    ${items.length ? `<button class="ic sm ${P.libFind ? 'on' : ''}" data-lt="find" title="Buscar" aria-label="Buscar">${icS}</button>` : ''}</div>
    ${P.libFind && items.length ? `<div class="libsearch inline">${icS}<input id="libQ" type="search" autocomplete="off" spellcheck="false" placeholder="${libKind === 'video' ? 'Buscar serie, película, capítulo o carpeta…' : 'Buscar canción, artista, álbum o carpeta…'}" value="${esc(P.libQ || '')}"></div>` : ''}</div>
  ${dirsOpen ? `<div class="box2 libdirs"><div class="head"><span class="section">${mine.length} CARPETA${mine.length === 1 ? '' : 'S'} DE ${libKind === 'video' ? 'VIDEO' : 'MÚSICA'}</span><span class="sp"></span><button class="link" data-x="rescan">Actualizar</button><button class="link" data-x="add" style="color:var(--acc2)">+ Agregar carpeta</button></div>
  ${mine.length ? mine.map(f => `<div class="fold"><span title="${esc(f.path)}">${esc(f.path)}</span><button class="link" data-rm="${esc(f.path)}">Quitar</button></div>`).join('') : `<div class="muted" style="padding:2px 0 4px">${libKind === 'video' ? 'Agrega tus carpetas de series y películas' : 'Agrega tus carpetas de música'}: Seba & King las recorre completas, también las subcarpetas. Música y video quedan en bibliotecas separadas.</div>`}</div>` : ''}
  ${libProg || sum.scanning ? `<div class="muted libprog"><span class="spin"></span><span id="libProg">${libProg ? libProgText(libProg) : 'Actualizando la biblioteca…'}</span></div>` : ''}`;
  h += `<div id="libBody"></div>`;
  box.innerHTML = h;
  libRenderBody();
  if ((keepQ || P.libFocus) && $('#libQ')) { P.libFocus = false; const q = $('#libQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
// Lo que va debajo del buscador: resultados, carpetas o la vista de siempre
function libRenderBody() {
  const body = $('#libBody'); if (!body) return;
  const libKind = S.lane, items = P.libItems || [];
  if (items.length && (P.libQ || '').trim()) { body.innerHTML = window.libSearchHtml ? libSearchHtml(items, P.libQ, libKind) : ''; return; }
  if (items.length && P.libMode === 'carpetas') { body.innerHTML = window.libFoldersHtml ? libFoldersHtml(items, P.libRoots || [], libKind) : ''; return; }
  body.innerHTML = libDefaultHtml(libKind, items);
  if (window.libraryExtra) libraryExtra(body, libKind, items);
}
function libDefaultHtml(libKind, items) {
  const W = S.watched || {};
  let h = '';
  if (items.length) {
    h += `<div class="section">CÓMO REPRODUCIR</div><div class="modes">
      ${libKind === 'video' ? `<button class="mode" data-m="serie"><b>Serie en orden</b><small>del capítulo donde quedaste al final</small></button>` : `<button class="mode" data-m="todo"><b>Todo en orden</b><small>por artista y álbum</small></button>`}
      <button class="mode" data-m="aleatorio"><b>Aleatorio</b><small>de toda tu ${libKind === 'video' ? 'videoteca' : 'música'}</small></button>
      <button class="mode ${(CH() && CH().mode === 'canal') ? 'hot' : ''}" data-m="canal"><b>${libKind === 'video' ? 'Canal de TV' : 'Radio sin fin'}</b><small>${libKind === 'video' ? 'sin fin, sin repetir' : 'toda tu música, sin parar'}</small></button></div>`;
    if ((CH() && CH().mode === 'canal')) {
      const up = P.queue.slice(P.idx, P.idx + 3);
      h += `<div class="box2"><div class="head"><div class="section">AL AIRE</div><button class="link" data-x="offair">Apagar canal</button></div>${up.map((x, k) => `<div class="fold"><span><b style="color:${k ? 'var(--mut)' : 'var(--acc2)'};font-weight:600;margin-right:10px">${k ? 'luego' : 'ahora'}</b>${esc(x.series ? `${x.series} · ${epTag(x)}` : (x.title || stem(x.path)))}</span></div>`).join('')}</div>`;
    }
    if (libKind === 'video') {
      const ser = seriesOf(items);
      const loose = items.filter(x => !x.series);
      if (ser.length) h += `<div class="section">SERIES · ${ser.length}</div>` + ser.map((s, i) => { const seen = s.eps.filter(e => W[e.path]).length; return `<div class="ser" data-ser="${i}"><span>${esc(s.name)}</span><div class="prog"><i style="width:${Math.round(seen / s.eps.length * 100)}%"></i></div><small>${seen} de ${s.eps.length}</small></div>`; }).join('');
      if (loose.length) h += `<div class="section">PELÍCULAS Y OTROS VIDEOS · ${loose.length}</div>` + loose.sort((a, b) => natural(a.title, b.title)).slice(0, 300).map(x => `<div class="ser" data-vid="${esc(x.path)}"><span>${esc(x.title)}</span><small>${W[x.path] ? 'visto' : ''}</small></div>`).join('');
      P.libSeries = ser;
    } else {
      const arts = new Map(); for (const x of items) { const a = x.albumArtist || x.artist || 'Desconocido'; arts.set(a, (arts.get(a) || 0) + 1); }
      const top = [...arts.entries()].sort((a, b) => natural(a[0], b[0]));
      h += `<div class="section">ARTISTAS · ${top.length}</div>` + top.slice(0, 400).map(([a, n]) => `<div class="ser" data-art="${esc(a)}"><span>${esc(a)}</span><small>${n}</small></div>`).join('');
    }
  }
  return h;
}
$('#view-biblioteca').addEventListener('click', async e => {
  const t = e.target.closest('[data-x],[data-rm],[data-m],[data-ser],[data-vid],[data-art]'); if (!t) return;
  const libKind = S.lane;
  if (t.dataset.x === 'add') return addLibFolders();
  if (t.dataset.x === 'rescan') { await sk.inv('lib:rescan'); libProg = { phase: 'buscando' }; renderLibrary(); return; }
  if (t.dataset.x === 'offair') { setCH(null); persistQueue(); labelNow(); renderLibrary(); toast('Canal apagado'); return; }
  if (t.dataset.rm != null) { const f = t.dataset.rm; confirmDlg('¿Quitar esta carpeta?', `Deja de estar en la ${libKind === 'video' ? 'videoteca' : 'biblioteca de música'}: ${esc(f)}. Tus archivos no se tocan.`, 'Quitar', async () => { await sk.inv('lib:removeFolder', f, libKind); libCache = null; renderLibrary(); }); return; }
  const items = await libItems(libKind);
  const asItem = x => ({ path: x.path, kind: x.kind, title: x.title || stem(x.path), artist: x.artist, album: x.album, year: x.year, duration: x.duration, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel, tagged: x.kind === 'audio' });
  if (t.dataset.m === 'aleatorio') { setCH({ mode: 'aleatorio' }); S.shuffle = false; $('#bShuffle').classList.remove('on'); addToQueue(shuffleArr(items.map(asItem)).slice(0, 2000), 'replace'); toast('Aleatorio de toda tu ' + (libKind === 'video' ? 'videoteca' : 'música')); }
  if (t.dataset.m === 'todo') { setCH({ mode: 'todo' }); const al = albumsFrom(items).sort((a, b) => natural(a.artist, b.artist) || natural(a.album, b.album)); addToQueue(al.flatMap(a => a.tracks).map(asItem), 'replace'); }
  if (t.dataset.m === 'serie') { const ser = seriesOf(items); if (!ser.length) return toast('No encontré series (capítulos con nombres tipo S01E02 o 1x02)'); menu(t, ser.map(s => ({ t: s.name, k: `${s.eps.length} capítulos`, f: () => playSeries(s, asItem) }))); return; }
  if (t.dataset.m === 'canal') { startChannel(libKind, items.map(asItem)); }
  if (t.dataset.ser != null) { playSeries(P.libSeries[+t.dataset.ser], asItem); }
  if (t.dataset.vid) { const x = items.find(y => y.path === t.dataset.vid); if (x) addToQueue([asItem(x)], 'play'); }
  if (t.dataset.art) { const l = items.filter(x => (x.albumArtist || x.artist || 'Desconocido') === t.dataset.art); const al = albumsFrom(l); addToQueue(al.flatMap(a => a.tracks).map(asItem), 'replace'); }
  renderLibrary();
});
function playSeries(s, asItem) {
  const W = S.watched || {};
  let start = s.eps.findIndex(e => !W[e.path]); if (start < 0) start = 0;
  setCH({ mode: 'serie', serie: s.name });
  S.shuffle = false; $('#bShuffle').classList.remove('on'); save({ shuffle: false });
  P.queue = s.eps.map(asItem); P.idx = -1; renderQueue(); playIndex(start);
  toast(`${s.name}: ${start ? 'sigues en ' + epTag(s.eps[start]) : 'desde el primer capítulo'}`);
}
// Canal de TV: sin fin, mezcla aleatoria; las series avanzan en orden dentro del canal
function startChannel(kind, pool) {
  setCH({ mode: 'canal', kind });
  S.shuffle = false; $('#bShuffle').classList.remove('on'); save({ shuffle: false });
  P.chPool = pool;
  P.queue = []; P.idx = -1; channelFill(6); renderQueue(); playIndex(0);
  toast(kind === 'video' ? 'Canal al aire: series, películas y videos sin fin' : 'Radio al aire: tu música sin fin');
}
async function channelFill(n) {
  const ch = CH(); if (!ch || ch.mode !== 'canal') return;
  if (!P.chPool) { P.chPool = (await libItems(S.lane)).map(x => ({ path: x.path, kind: x.kind, title: x.title || stem(x.path), artist: x.artist, album: x.album, duration: x.duration, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel })); }
  const pool = P.chPool; if (!pool.length) return;
  const want = n || Math.max(0, P.idx + 4 - P.queue.length);
  const H = S.history || {}, week = Date.now() - 7 * 864e5;
  const inQ = new Set(P.queue.map(x => x.path));
  const ser = new Map(); for (const x of pool) if (x.series) { const k = x.series; if (!ser.has(k)) ser.set(k, []); ser.get(k).push(x); }
  for (const l of ser.values()) l.sort((a, b) => a.season - b.season || a.episode - b.episode);
  const loose = pool.filter(x => !x.series);
  const groups = [...ser.keys()].map(k => ({ ser: k })).concat(loose.length ? [{ loose: true, w: Math.max(1, Math.round(loose.length / 6)) }] : []);
  for (let k = 0; k < want; k++) {
    let pick = null;
    for (let tries = 0; tries < 30 && !pick; tries++) {
      const g = groups.flatMap(x => Array(x.w || 1).fill(x))[Math.floor(Math.random() * groups.reduce((s, x) => s + (x.w || 1), 0))];
      if (!g) break;
      if (g.ser) { const l = ser.get(g.ser); const last = Math.max(-1, ...l.map((e, i) => (H[e.path] || inQ.has(e.path)) ? i : -1)); const c = l[(last + 1) % l.length]; if (!inQ.has(c.path)) pick = c; }
      else { const c = loose[Math.floor(Math.random() * loose.length)]; if (!inQ.has(c.path) && !(H[c.path] > week)) pick = c; }
    }
    if (!pick) pick = pool[Math.floor(Math.random() * pool.length)];
    P.queue.push({ ...pick }); inQ.add(pick.path);
  }
  renderQueue();
}
onMedia('playing', () => { const c = CH(); if (c && c.mode === 'canal') channelFill(); });


/* ---------------- ecualizador ---------------- */
const EQF = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQP = {
  'Plano': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Más graves': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  'Más agudos': [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  'Rock': [4, 3, 2, 0, -1, -1, 1, 3, 4, 4],
  'Pop': [-1, 0, 2, 3, 4, 3, 1, 0, -1, -1],
  'Electrónica': [5, 4, 1, 0, -2, 1, 0, 1, 4, 5],
  'Hip hop': [5, 4, 2, 3, -1, -1, 1, 0, 2, 3],
  'Jazz': [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  'Clásica': [4, 3, 2, 1, 0, 0, 0, 1, 2, 3],
  'Acústica': [3, 2, 1, 1, 2, 2, 3, 2, 2, 1],
  'Salsa y tropical': [3, 2, 0, -1, 0, 2, 3, 3, 2, 1],
  'Voces y podcast': [-3, -2, -1, 1, 3, 4, 4, 3, 1, 0],
  'Cine': [4, 3, 1, 0, 0, 1, 2, 2, 1, 1],
};
const elGain = new Map();
let AC = null, eqIn = null, eqNodes = [], eqComp = null, eqMake = null, eqOut = null;
const dbToGain = d => Math.pow(10, d / 20);
function eqState() { S.eq = Object.assign({ on: false, preset: 'Plano', gains: EQP['Plano'].slice(), pre: 0, night: false }, S.eq || {}); return S.eq; }
function audioGraph() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new AudioContext();
    eqIn = AC.createGain();
    for (const el of [AUD_A, AUD_B]) { const g = AC.createGain(); AC.createMediaElementSource(el).connect(g); g.connect(eqIn); elGain.set(el, g); }
    eqNodes = EQF.map((f, i) => { const b = AC.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === EQF.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.05; return b; });
    eqComp = AC.createDynamicsCompressor(); eqComp.threshold.value = -30; eqComp.knee.value = 20; eqComp.ratio.value = 5; eqComp.attack.value = 0.006; eqComp.release.value = 0.3;
    eqMake = AC.createGain(); eqMake.gain.value = dbToGain(6);
    eqOut = AC.createGain();
    let n = eqIn; for (const b of eqNodes) { n.connect(b); n = b; }
    eqOut.connect(AC.destination);
    eqWire(); applyEqNodes();
  } catch (e) { console.warn('ecualizador', e); AC = null; }
}
function eqWire() {
  if (!AC) return;
  const tail = eqNodes[eqNodes.length - 1];
  try { tail.disconnect(); eqComp.disconnect(); eqMake.disconnect(); } catch (e) {}
  if (S.eq.on && S.eq.night) { tail.connect(eqComp); eqComp.connect(eqMake); eqMake.connect(eqOut); } else tail.connect(eqOut);
}
// Para video el ecualizador se aplica dentro del motor (FFmpeg), así el sonido no toma desvíos y no se desincroniza
function videoAf() {
  const q = eqState(); if (!q.on) return '';
  const parts = EQF.map((f, i) => q.gains[i] ? (i === 0 ? `bass=g=${q.gains[i]}:f=${f}` : i === EQF.length - 1 ? `treble=g=${q.gains[i]}:f=${f}` : `equalizer=f=${f}:t=o:w=1.4:g=${q.gains[i]}`) : '').filter(Boolean);
  const peak = Math.max(0, ...q.gains), pre = q.pre - peak * 0.6;
  if (pre) parts.push(`volume=${pre.toFixed(1)}dB`);
  if (q.night) parts.push('acompressor=threshold=-24dB:ratio=5:attack=6:release=300:makeup=2');
  return parts.join(',');
}
// Reabre el video en el mismo punto (para aplicar ecualizador o sincronía); si llegan varios cambios seguidos, se juntan
let reBusy = false, reAgain = false;
async function reopenHere(msg) {
  if (!P.item || P.item.kind !== 'video') return;
  if (reBusy) { reAgain = true; return; }
  reBusy = true;
  try { do { reAgain = false; const play = !v.paused; const tok = ++P.token; if (msg) toast(msg); await openStream(time(), tok); if (!play) v.pause(); } while (reAgain); }
  finally { reBusy = false; }
}
function eqVideoRefresh() { reopenHere('Aplicando el ecualizador al video…'); }
function applyEq() { eqVideoRefresh(); applyEqNodes(); }
function applyEqNodes() {
  const q = eqState();
  if (!AC) return;
  const t = AC.currentTime;
  eqNodes.forEach((b, i) => b.gain.setTargetAtTime(q.on ? q.gains[i] : 0, t, 0.03));
  // se baja un poco la entrada si hay bandas subidas, para que no sature
  const peak = Math.max(0, ...q.gains);
  eqIn.gain.setTargetAtTime(q.on ? dbToGain(q.pre - peak * 0.6) : 1, t, 0.03);
  eqWire();
}
onMedia('play', () => { if (v === AUD_A || v === AUD_B) { audioGraph(); if (window.applyRg) applyRg(v, P.item); } });
function initEq() {
  const q = eqState();
  $('#bEq').classList.toggle('on', q.on);
  $('#eqPresets').innerHTML = Object.keys(EQP).map(n => `<button class="chip" data-p="${esc(n)}">${esc(n)}</button>`).join('') + `<button class="chip" data-p="" disabled hidden>Personalizado</button>`;
  $('#eqBands').innerHTML = `<div class="band pre"><output id="eqPreV"></output><input type="range" min="-12" max="12" step="0.5" id="eqPre" aria-label="Volumen de entrada"><span>Pre</span></div>` +
    EQF.map((f, i) => `<div class="band"><output id="eqV${i}"></output><input type="range" min="-12" max="12" step="0.5" data-b="${i}" aria-label="Banda de ${f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz'}"><span>${f >= 1000 ? f / 1000 + 'k' : f}</span></div>`).join('');
  paintEq();
}
function paintEq() {
  const q = eqState();
  $('#eqOn').checked = q.on; $('#eqNight').checked = q.night; $('#bEq').classList.toggle('on', q.on);
  $('#eqPanel').classList.toggle('off', !q.on);
  $$('#eqPresets .chip').forEach(c => c.classList.toggle('on', c.dataset.p === q.preset));
  const cust = $('#eqPresets .chip[data-p=""]'); cust.hidden = q.preset !== ''; cust.classList.toggle('on', q.preset === '');
  $$('#eqBands input[data-b]').forEach(r => { const i = +r.dataset.b; r.value = q.gains[i]; $('#eqV' + i).textContent = (q.gains[i] > 0 ? '+' : '') + String(q.gains[i]).replace('.', ','); });
  $('#eqPre').value = q.pre; $('#eqPreV').textContent = (q.pre > 0 ? '+' : '') + String(q.pre).replace('.', ',');
}
function saveEq() { save({ eq: S.eq }); }
$('#bEq').onclick = () => toggleEq();
function toggleEq(open) { const p = $('#eqPanel'); p.hidden = open == null ? !p.hidden : !open; document.body.classList.toggle('eqopen', !p.hidden); if (!p.hidden) { if (v === AUD_A || v === AUD_B) audioGraph(); paintEq(); } }
$('#eqX').onclick = () => { $('#eqPanel').hidden = true; document.body.classList.remove('eqopen'); };
$('#eqOn').onchange = e => { eqState().on = e.target.checked; applyEq(); paintEq(); saveEq(); };
$('#eqNight').onchange = e => { const q = eqState(); q.night = e.target.checked; if (q.night) q.on = true; applyEq(); paintEq(); saveEq(); };
$('#eqPresets').addEventListener('click', e => { const c = e.target.closest('.chip[data-p]'); if (!c || !c.dataset.p) return; const q = eqState(); q.preset = c.dataset.p; q.gains = EQP[q.preset].slice(); q.on = true; applyEq(); paintEq(); saveEq(); });
$('#eqBands').addEventListener('input', e => {
  const r = e.target; const q = eqState();
  if (r.id === 'eqPre') q.pre = +r.value; else { q.gains[+r.dataset.b] = +r.value; q.preset = Object.keys(EQP).find(k => EQP[k].every((g, i) => g === q.gains[i])) || ''; }
  q.on = true; applyEqNodes(); paintEq();
});
$('#eqBands').addEventListener('change', () => { saveEq(); eqVideoRefresh(); });
$('#eqBands').addEventListener('dblclick', e => { const r = e.target.closest('input'); if (!r) return; r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); saveEq(); });

/* ---------------- ajustes ---------------- */
$('#bSettings').onclick = async () => {
  const info = await sk.inv('app:info');
  dialog('Ajustes', `
    <label><input type="checkbox" id="o1" ${S.online ? 'checked' : ''}><span>Buscar en internet portadas, datos y letras<small>Gratis y sin cuentas: iTunes Search, MusicBrainz, Cover Art Archive y LRCLIB. Lo encontrado queda guardado en el equipo.</small></span></label>
    <label><input type="checkbox" id="o2" ${S.intro !== false ? 'checked' : ''}><span>Mostrar la presentación al abrir</span></label>
    <label><input type="checkbox" id="o3" ${S.onTop ? 'checked' : ''}><span>Siempre encima de las demás ventanas</span></label>
    <div class="row-btns" style="margin:6px 0 4px"><button class="pill" id="netTest">Probar conexión con los servicios</button></div><div id="netRes" class="muted"></div>
    ${window.settingsExtra ? settingsExtra() : ''}
    <p style="margin:14px 0 4px"><b>Seba &amp; King ${esc(info.version)}</b> · reproductor de música y video<br>Un complemento de Corto Suite · Un producto de the empire · concepto: Miguel Rincón · desarrollo: the empire Labs · © 2026 the empire. Gratis.</p>
    <small>Motores y piezas libres incluidos: FFmpeg (GPL v3, lee y convierte prácticamente cualquier formato de audio, video y subtítulos), music-metadata (MIT), Electron/Chromium (MIT/BSD), fuentes Zen Kaku Gothic New, Shippori Mincho B1 e Inter (SIL OFL). Licencias en la carpeta del programa.</small>`,
    [{ t: 'Listo', pri: 1, f: () => { save({ online: $('#o1').checked, intro: $('#o2').checked, onTop: $('#o3').checked }); $('#bPin').classList.toggle('on', S.onTop); if (window.settingsExtraSave) settingsExtraSave(); } }]);
  if (window.settingsExtraWire) settingsExtraWire();
  $('#netTest').onclick = async () => {
    $('#netRes').textContent = 'Probando…';
    const r = await sk.inv('net:test');
    $('#netRes').innerHTML = Array.isArray(r) ? r.map(x => `${x.ok ? '<span style="color:var(--ok)">✓</span>' : '<span style="color:var(--ver)">✗</span>'} ${esc(x.name)}${x.ok ? ` · ${x.ms} ms` : ' · no responde'}`).join('<br>') : 'No pude probar la conexión';
  };
};

/* ---------------- menús, diálogos y avisos propios ---------------- */
function menu(anchor, items, up) {
  const pop = $('#pop');
  pop.innerHTML = items.map((x, i) => x.sep ? '<div class="sep"></div>' : x.head ? `<div class="section" style="padding:4px 10px">${esc(x.head)}</div>` : `<button class="it" data-i="${i}">${x.on ? '<span style="color:var(--acc2)">●</span>' : '<span style="width:9px"></span>'}${esc(x.t)}${x.k ? `<small>${esc(x.k)}</small>` : ''}</button>`).join('');
  pop.hidden = false;
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const pw = pop.offsetWidth, ph = pop.offsetHeight, minX = P.fsMode ? 8 : OVF + 8;
  let x = Math.min(window.innerWidth - pw - 8, Math.max(minX, r.right - pw));
  let y = (up || r.bottom + ph > window.innerHeight - 8) ? r.top - ph - 6 : r.bottom + 6;
  pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
  pop.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; closeMenu(); items[+b.dataset.i].f(); };
  setTimeout(() => document.addEventListener('mousedown', outside), 0);
}
function outside(e) { if (!e.target.closest('#pop')) closeMenu(); }
function closeMenu() { $('#pop').hidden = true; document.removeEventListener('mousedown', outside); }
let dlgGen = 0;
function dialog(title, html, btns) {
  const gen = ++dlgGen;
  const bx = document.querySelector('#dlg .box'); if (bx) bx.classList.remove('wide');
  $('#dlgT').textContent = title; $('#dlgB').innerHTML = html;
  $('#dlgBtns').innerHTML = btns.map((b, i) => `<button data-i="${i}" class="${b.pri ? 'pri' : ''}">${esc(b.t)}</button>`).join('');
  $('#dlg').hidden = false;
  $('#dlgBtns').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = btns[+b.dataset.i]; if (x.f && x.f() === false) return; if (dlgGen !== gen) return; /* el botón abrió otro diálogo (p. ej. una confirmación): ese se queda */ $('#dlg').hidden = true; };
  const pri = $('#dlgBtns .pri'); if (pri) pri.focus();
}
function confirmDlg(title, text, ok, f) { dialog(title, `<p>${text}</p>`, [{ t: 'Cancelar' }, { t: ok, pri: 1, f }]); }
$('#dlg').addEventListener('mousedown', e => { if (e.target.id === 'dlg') $('#dlg').hidden = true; });
let toastT = null;
function toast(msg, act, f) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`; t.hidden = false;
  if (act) t.querySelector('button').onclick = () => { t.hidden = true; f(); };
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, act ? 6000 : 2600);
}
window.addEventListener('beforeunload', () => { saveResume(); persistQueue(true); });
