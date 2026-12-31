// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
/* Seba & King 1.3 — funciones nuevas: imagen en imagen, sin huecos y fundido, bucle A-B, ReplayGain,
   editor de etiquetas, listas inteligentes, historial, radio por internet y transmitir a un televisor. */

/* ================= imagen en imagen ================= */
function togglePip() {
  if (document.pictureInPictureElement) { document.exitPictureInPicture().catch(() => {}); P.pipWant = false; return; }
  if (!P.item || P.item.kind !== 'video') return toast('Imagen en imagen es para video');
  P.pipWant = true;
  vidEl.requestPictureInPicture().then(() => toast('El video flota encima de las demás ventanas. Ciérralo para volver.')).catch(e => { P.pipWant = false; toast('No pude abrir imagen en imagen: ' + e.message); });
}
$('#bPip').onclick = togglePip;
vidEl.addEventListener('enterpictureinpicture', () => { document.body.classList.add('pip'); $('#bPip').classList.add('on'); });
vidEl.addEventListener('leavepictureinpicture', () => {
  document.body.classList.remove('pip'); $('#bPip').classList.remove('on');
  // si se salió porque el video se reabrió (saltar, cambiar pista), vuelve a flotar solo
  if (P.pipWant && P.item && P.item.kind === 'video') setTimeout(() => { if (P.pipWant && !document.pictureInPictureElement && vidEl.readyState >= 1) vidEl.requestPictureInPicture().catch(() => {}); }, 300);
});
vidEl.addEventListener('loadedmetadata', () => { if (P.pipWant && !document.pictureInPictureElement && P.item && P.item.kind === 'video') vidEl.requestPictureInPicture().catch(() => {}); });

/* ================= bucle A-B ================= */
function paintAB() {
  const z = $('#abZone'), b = $('#bAB'), d = duration();
  b.classList.toggle('on', !!P.ab); b.classList.toggle('half', !!(P.ab && P.ab.b == null));
  b.textContent = !P.ab ? 'A-B' : P.ab.b == null ? 'A–…' : 'A-B ✓';
  b.title = !P.ab ? 'Bucle A-B: marca el inicio (A)' : P.ab.b == null ? `A en ${fmt(P.ab.a)}: ahora marca el final (B)` : `Repitiendo ${fmt(P.ab.a)} – ${fmt(P.ab.b)}. Clic para quitar el bucle`;
  if (!P.ab || !d) { z.style.display = 'none'; return; }
  z.style.display = 'block'; z.style.left = (P.ab.a / d * 100) + '%'; z.style.width = (((P.ab.b == null ? time() : P.ab.b) - P.ab.a) / d * 100) + '%';
}
function abClick() {
  if (!P.item || P.item.radio) return toast('El bucle A-B necesita una canción o un video');
  if (!P.ab) { P.ab = { a: time(), b: null }; toast(`A marcado en ${fmt(P.ab.a)}. Ahora marca B`); }
  else if (P.ab.b == null) { const t = time(); if (t <= P.ab.a + 0.5) return toast('B tiene que ir después de A'); P.ab.b = t; toast(`Repitiendo de ${fmt(P.ab.a)} a ${fmt(P.ab.b)}`); seek(P.ab.a); }
  else { P.ab = null; toast('Bucle quitado'); }
  paintAB();
}
$('#bAB').onclick = abClick;

/* ================= sin huecos, fundido y ReplayGain ================= */
let prep = null, prepBusy = false, xfBusy = false, fastT = null;
function cancelPrep() {
  if (prep) { try { prep.el.pause(); prep.el.removeAttribute('src'); prep.el.load(); } catch (e) {} }
  prep = null; P.peekIdx = null;
}
window.hookLoad = it => {
  cancelPrep(); clearInterval(fastT); fastT = null;
  if (!it || !P.ab || (P.item && it.path !== P.item.path)) { P.ab = null; paintAB(); }
};
function sameAlbum(a, b) { return a && b && a.album && a.album === b.album && ((a.albumArtist && a.albumArtist === b.albumArtist) || a.artist === b.artist); }
function xfSeconds(cur, nxt) { if (!AC) return 0; let x = +S.crossfade || 0; if (x && S.gaplessAlbum !== false && sameAlbum(cur, nxt)) x = 0; return x; }
async function preparePrep() {
  if (prep || prepBusy || !P.item) return;
  const i = nextIndex(true, false); if (i < 0) return;
  const it = P.queue[i]; if (!it || it.kind !== 'audio' || it.radio) return;
  prepBusy = true; const forIdx = P.idx, forPath = P.item.path;
  try {
    if (!it.tagged) await enrichItem(it, false);   // álbum y artista, para saber si va con o sin fundido
    if (P.item && !P.item.tagged) await enrichItem(P.item, false);
    const info = await sk.inv('media:probe', it.path);
    if (!info || info.error || info.kind !== 'audio' || P.idx !== forIdx) return;
    const r = await sk.inv('media:play', { path: it.path, t: 0, audio: 0 });
    if (!r || r.error || P.idx !== forIdx) return;
    const el = audAlt; el.src = r.url; el.preload = 'auto'; el.volume = S.volume; el.muted = !!S.muted; el.load();
    if (!it.rg) it.rg = await sk.inv('rg:get', it.path);
    prep = { idx: i, item: it, info, r, el, forIdx, forPath };
  } catch (e) {} finally { prepBusy = false; }
}
window.transitionReady = () => !!(prep && P.item && prep.forIdx === P.idx && prep.forPath === P.item.path && P.queue[prep.idx] === prep.item && !P.ab && !isCasting());
window.startTransition = xf => {
  if (xfBusy || !transitionReady()) return false;
  xfBusy = true;
  const old = audEl, nx = prep; prep = null;
  const gN = elGain.get(nx.el), gO = elGain.get(old), now = AC ? AC.currentTime : 0;
  const target = rgLin(nx.item);
  if (AC && gN && gO) {
    gN.gain.cancelScheduledValues(now); gN.gain.setValueAtTime(xf > 0 ? 0.0001 : target, now); if (xf > 0) gN.gain.linearRampToValueAtTime(target, now + xf);
    gO.gain.cancelScheduledValues(now); gO.gain.setValueAtTime(Math.max(0.0001, gO.gain.value), now); gO.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.03, xf));
  }
  nx.el.playbackRate = P.speed;
  nx.el.play().catch(() => {});
  nextIndex(true, true);
  audEl = nx.el; audAlt = old; v = audEl;
  P.token++; P.idx = nx.idx; P.item = nx.item; P.info = nx.info; P.native = nx.r.native; P.offset = nx.r.offset; P.loading = false; P.lyrIdx = -1;
  setTimeout(() => { try { old.pause(); old.removeAttribute('src'); old.load(); } catch (e) {} xfBusy = false; }, Math.max(80, xf * 1000 + 150));
  renderQueueActive(); showItem(P.item); drawMarks();
  enrichCurrent(P.item, P.token); stamp(P.item.path); mediaSession(P.item); persistQueue();
  if (CH() && CH().mode === 'canal') channelFill();
  return true;
};
window.isFading = () => xfBusy;
window.hookTick = t => {
  // bucle A-B
  if (P.ab && P.ab.b != null && t >= P.ab.b) { if (!P.abSeeking) { P.abSeeking = true; Promise.resolve(seek(P.ab.a)).finally(() => { P.abSeeking = false; }); } return; }
  if (P.ab && P.ab.b == null) paintAB();
  if (P.item && P.item.radio) { $('#tLeft').textContent = 'EN VIVO'; $('#tCur').textContent = ''; return; }
  // preparar la siguiente y encadenar
  if (!P.item || P.item.kind !== 'audio' || S.lane !== 'audio' || P.ab || isCasting()) return;
  const d = duration(); if (!d) return;
  const rem = d - t;
  const nextIt = prep ? prep.item : null;
  const xf = xfSeconds(P.item, nextIt);
  if (rem < Math.max(xf, 0) + 25 && !prep) preparePrep();
  if (!prep || xfBusy) return;
  if (xf > 0 && rem <= xf) { startTransition(xf); return; }
  // sin fundido: se vigila de cerca el final para empezar la siguiente justo a tiempo
  if (xf === 0 && rem < 1.5 && !fastT) fastT = setInterval(() => {
    if (!prep || xfBusy || v.paused) { clearInterval(fastT); fastT = null; return; }
    const r2 = duration() - time();
    if (r2 <= 0.045) { clearInterval(fastT); fastT = null; startTransition(0); }
  }, 15);
};
// ReplayGain
function rgDb(it) {
  const r = it && it.rg; if (!r || S.rgMode === 'off') return 0;
  const c = r.rgCalc || {};
  let g, pk;
  if (S.rgMode === 'album') { g = r.rgAlbum ?? c.albumGain ?? r.rgTrack ?? c.gain; pk = r.rgAlbumPeak ?? c.albumPeak ?? r.rgPeak ?? c.peak; }
  else { g = r.rgTrack ?? c.gain; pk = r.rgPeak ?? c.peak; }
  if (g == null || isNaN(g)) return 0;
  g += (+S.rgPre || 0);
  if (S.rgClip !== false && pk) g = Math.min(g, -20 * Math.log10(pk));
  return Math.max(-24, Math.min(12, g));
}
const rgLin = it => Math.pow(10, rgDb(it) / 20);
window.applyRg = async (el, it) => {
  if (!it || it.kind !== 'audio' || it.radio) { const g0 = elGain.get(el); if (g0 && AC) g0.gain.setTargetAtTime(1, AC.currentTime, 0.05); return; }
  if (!it.rg) it.rg = await sk.inv('rg:get', it.path);
  const g = elGain.get(el);
  const set = () => { if (!g || !AC || xfBusy || el !== audEl) return; g.gain.cancelScheduledValues(AC.currentTime); g.gain.setTargetAtTime(rgLin(it), AC.currentTime, 0.08); rgChip(it); };
  set();
  // si el archivo no trae ReplayGain, se mide al vuelo (una sola vez; queda guardado)
  if (S.rgMode !== 'off' && it.rg && it.rg.rgTrack == null && !it.rg.rgCalc && !it.rgMeasuring) {
    it.rgMeasuring = true;
    const r = await sk.inv('rg:analyze', it.path); it.rgMeasuring = false;
    if (r && !r.error) { it.rg.rgCalc = r; if (P.item === it) set(); }
  }
};
function rgChip(it) {
  const c = $('#chips'); if (!c || P.item !== it) return;
  let x = c.querySelector('.rgc'); const db = rgDb(it);
  if (S.rgMode === 'off' || !it.rg || (it.rg.rgTrack == null && !it.rg.rgCalc)) { if (x) x.remove(); return; }
  if (!x) { x = document.createElement('span'); x.className = 'chip rgc'; c.appendChild(x); }
  x.textContent = 'volumen ' + (db > 0 ? '+' : '') + db.toFixed(1).replace('.', ',') + ' dB';
  x.title = 'ReplayGain ' + (S.rgMode === 'album' ? 'por álbum' : 'por canción') + (it.rg.rgTrack == null ? ' (medido por Seba & King)' : ' (de las etiquetas)');
}

/* ================= selección en la lista y editor de etiquetas ================= */
P.sel = new Set(); let selAnchor = null;
window.paintSel = () => { $$('#queue .qi').forEach(r => r.classList.toggle('sel', P.sel.has(+r.dataset.i))); };
$('#queue').addEventListener('click', e => {
  const r = e.target.closest('.qi'); if (!r || e.target.closest('.x')) return;
  const i = +r.dataset.i;
  if (e.ctrlKey || e.metaKey) { P.sel.has(i) ? P.sel.delete(i) : P.sel.add(i); selAnchor = i; }
  else if (e.shiftKey && selAnchor != null) { P.sel.clear(); for (let k = Math.min(selAnchor, i); k <= Math.max(selAnchor, i); k++) P.sel.add(k); }
  else { P.sel.clear(); P.sel.add(i); selAnchor = i; }
  paintSel();
}, true);
document.addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('input,select,textarea')) return;
  if (e.ctrlKey && e.key.toLowerCase() === 'a' && S.view === 'lista') { P.queue.forEach((x, k) => P.sel.add(k)); paintSel(); e.preventDefault(); }
  if (!e.ctrlKey && !e.metaKey && (e.key === 'i' || e.key === 'I')) togglePip();
  if (!e.ctrlKey && !e.metaKey && (e.key === 'l' || e.key === 'L')) abClick();
}, true);
window.queueMenuExtra = (e, i) => {
  if (!P.sel.has(i)) { P.sel.clear(); P.sel.add(i); paintSel(); }
  const idxs = [...P.sel].sort((a, b) => a - b), many = idxs.length > 1;
  const paths = idxs.map(k => P.queue[k]).filter(Boolean).filter(x => x.kind === 'audio' && !x.radio).map(x => x.path);
  menu({ x: e.clientX, y: e.clientY }, [
    ...(many ? [] : [{ t: 'Reproducir', f: () => playIndex(i, null) }]),
    { t: many ? `Reproducir a continuación (${idxs.length})` : 'Reproducir a continuación', f: () => { const items = idxs.map(k => P.queue[k]); const cur = P.queue[P.idx]; P.queue = P.queue.filter((x, k) => !P.sel.has(k)); let at = P.queue.indexOf(cur); P.queue.splice(at + 1, 0, ...items); P.idx = P.queue.indexOf(cur); P.sel.clear(); renderQueue(); persistQueue(); } },
    ...(paths.length ? [{ t: many ? `Editar etiquetas (${paths.length} canciones)…` : 'Editar etiquetas…', f: () => editTags(paths) }] : []),
    ...(!many && window.whereItem && whereItem(P.queue[i]) ? [whereItem(P.queue[i])] : []),
    { t: many ? `Quitar ${idxs.length} de la lista` : 'Quitar de la lista', f: () => { for (const k of idxs.slice().reverse()) removeAt(k); P.sel.clear(); paintSel(); } },
  ]);
  return true;
};
async function editTags(paths, onDone) {
  paths = [...new Set(paths)].slice(0, 500);
  if (!paths.length) return;
  const can = await sk.inv('tags:canWrite', paths);
  const ok = paths.filter((p, k) => can[k]), no = paths.filter((p, k) => !can[k]);
  if (!ok.length) return toast('Estos archivos no admiten etiquetas');
  toast(ok.length > 1 ? `Leyendo ${ok.length} canciones…` : 'Leyendo etiquetas…');
  const reads = [];
  for (const p of ok) { const r = await sk.inv('tags:read', p); reads.push(r && !r.error ? r : {}); }
  const F = ['title', 'artist', 'albumArtist', 'album', 'year', 'track', 'genre'];
  const common = {}; for (const f of F) { const vals = new Set(reads.map(r => String(r[f] ?? ''))); common[f] = vals.size === 1 ? [...vals][0] : null; }
  const many = ok.length > 1;
  let cover = { keep: true }; const curCover = reads.every(r => r.cover === reads[0].cover) ? reads[0].cover : null;
  const lab = { title: 'Título', artist: 'Artista', albumArtist: 'Artista del álbum', album: 'Álbum', year: 'Año', track: 'Número', genre: 'Género' };
  const field = f => (many && (f === 'title' || f === 'track')) ? '' : `<label class="fld ${f === 'year' || f === 'track' ? 'half' : ''}"><span>${lab[f]}</span><input data-f="${f}" value="${esc(common[f] ?? '')}" placeholder="${common[f] == null ? '(valores distintos: se dejan igual)' : ''}" ${f === 'year' || f === 'track' ? 'inputmode="numeric"' : ''}></label>`;
  dialog(many ? `Editar ${ok.length} canciones` : 'Editar etiquetas', `
    <div class="tagEd">
      <div class="tagCover"><div id="teCv">${curCover ? `<img src="${curCover}" alt="Portada">` : '<span>Sin portada</span>'}</div>
        <div class="row-btns"><button class="pill" id="teCvPick">Elegir imagen…</button>${S.online ? '<button class="pill" id="teCvNet">Buscar en internet</button>' : ''}<button class="link" id="teCvDel">Quitar</button></div></div>
      <div class="tagFields">${F.map(field).join('')}
        ${many ? `<label class="chk"><input type="checkbox" id="teNum"><span>Numerar en el orden de la lista (1, 2, 3…)</span></label>` : ''}</div>
    </div>
    ${no.length ? `<p class="muted">${no.length} ${no.length === 1 ? 'archivo no admite' : 'archivos no admiten'} etiquetas y se dejan igual.</p>` : ''}
    <p class="muted">Los cambios se guardan dentro de ${many ? 'los archivos' : 'el archivo'}: los verán también otros reproductores.</p>`,
    [{ t: 'Cancelar' }, { t: 'Guardar en ' + (many ? 'los archivos' : 'el archivo'), pri: 1, f: () => saveTags() }]);
  const setCv = data => { cover = data; $('#teCv').innerHTML = data && data.data ? `<img src="${data.data}" alt="Portada">` : '<span>Sin portada</span>'; };
  $('#teCvPick').onclick = async () => { const d = await sk.inv('tags:pickCover'); if (d && !d.error) setCv({ data: d }); };
  if ($('#teCvNet')) $('#teCvNet').onclick = async () => { $('#teCvNet').textContent = 'Buscando…'; const d = await sk.inv('tags:netCover', { artist: $('[data-f=albumArtist]').value || $('[data-f=artist]').value, album: $('[data-f=album]').value, title: many ? '' : ($('[data-f=title]') || {}).value }); $('#teCvNet').textContent = 'Buscar en internet'; if (d && !d.error) setCv({ data: d }); else toast('No encontré una portada para ese álbum'); };
  $('#teCvDel').onclick = () => setCv({ remove: true });
  async function saveTags() {
    const fields = {};
    $$('#dlgB input[data-f]').forEach(inp => { const f = inp.dataset.f, val = inp.value.trim(); if (common[f] == null ? val !== '' : val !== String(common[f])) fields[f] = val; });
    const num = $('#teNum') && $('#teNum').checked;
    const items = ok.map((p, k) => ({ path: p, fields: { ...fields, ...(num ? { track: k + 1, trackCount: ok.length } : {}) } }));
    const cv = cover.keep ? null : cover.remove ? { remove: true } : { data: cover.data };
    if (!Object.keys(fields).length && !num && !cv) return toast('No cambiaste nada');
    toast('Guardando…');
    const r = await sk.inv('tags:write', items, cv);
    if (!r || r.error) return toast('No pude guardar: ' + (r && r.error || ''));
    // actualizar lo que se ve
    for (const L of [P.queue, P.lanes.audio.queue, P.lanes.video.queue]) for (const x of L) { const t = r.tags && r.tags[x.path]; if (!t) continue; for (const k of ['title', 'artist', 'album', 'year', 'genre', 'track']) if (t[k] !== undefined) x[k] = t[k]; x.cover = undefined; x.tagged = true; }
    for (const p of r.done) for (const k of [...albumCovers.keys()]) albumCovers.delete(k);
    libCache = null; renderQueue();
    if (P.item && r.tags && r.tags[P.item.path]) { const c = await sk.inv('meta:cover', P.item.path, 'audio'); P.item.cover = c && !c.error ? c + '&v=' + Date.now() : undefined; showItem(P.item); }
    toast(r.failed.length ? `Guardé ${r.done.length}; ${r.failed.length} no se pudieron: ${r.failed[0].error}` : `Etiquetas guardadas en ${r.done.length} ${r.done.length === 1 ? 'archivo' : 'archivos'}`);
    if (onDone) onDone(r);
  }
}
window.editTags = editTags;

/* ================= listas inteligentes e historial ================= */
const SMART_DEFAULT = [
  { id: 'top', kind: 'audio', name: 'Las más escuchadas', match: 'all', rules: [{ f: 'plays', op: 'min', v: 1 }], order: 'plays', limit: 50 },
  { id: 'olvido', kind: 'audio', name: 'Para redescubrir (90 días sin sonar)', match: 'all', rules: [{ f: 'notPlayed', op: 'days', v: 90 }], order: 'random', limit: 100 },
  { id: 'nuevas', kind: 'audio', name: 'Recién agregadas (30 días)', match: 'all', rules: [{ f: 'added', op: 'days', v: 30 }], order: 'added', limit: 200 },
  { id: 'sinver', kind: 'video', name: 'Videos sin ver', match: 'all', rules: [{ f: 'notPlayed', op: 'days', v: 36500 }], order: 'name', limit: 0 },
];
const smartList = () => { if (!Array.isArray(S.smart)) S.smart = SMART_DEFAULT.map(x => ({ ...x, rules: x.rules.map(r => ({ ...r })) })); return S.smart; };
const RULE_FIELDS = {
  audio: [['artist', 'Artista'], ['album', 'Álbum'], ['genre', 'Género'], ['year', 'Año'], ['title', 'Título'], ['plays', 'Veces escuchada'], ['notPlayed', 'No escuchada en'], ['added', 'Agregada en los últimos']],
  video: [['title', 'Título'], ['series', 'Serie'], ['plays', 'Veces vista'], ['notPlayed', 'No vista en'], ['added', 'Agregada en los últimos']],
};
const RULE_OPS = { artist: [['has', 'contiene'], ['is', 'es'], ['not', 'no contiene']], album: [['has', 'contiene'], ['is', 'es']], genre: [['has', 'contiene'], ['is', 'es'], ['not', 'no contiene']], title: [['has', 'contiene'], ['not', 'no contiene']], series: [['has', 'contiene'], ['is', 'es']], year: [['from', 'desde'], ['to', 'hasta'], ['is', 'es']], plays: [['min', 'al menos'], ['max', 'como mucho']], notPlayed: [['days', 'días']], added: [['days', 'días']] };
function smartEval(sl, items) {
  const PL = S.plays || {}, H = S.history || {}, now = Date.now();
  const norm = x => String(x || '').toLowerCase();
  const test = (it, r) => {
    const val = r.f === 'plays' ? (PL[it.path] || 0) : it[r.f];
    switch (r.f) {
      case 'plays': return r.op === 'max' ? val <= +r.v : val >= +r.v;
      case 'notPlayed': return !H[it.path] || now - H[it.path] > (+r.v || 0) * 864e5;
      case 'added': return (it.added || 0) > now - (+r.v || 0) * 864e5;
      case 'year': { const y = +it.year || 0; if (!y) return false; return r.op === 'from' ? y >= +r.v : r.op === 'to' ? y <= +r.v : y === +r.v; }
      default: { const a = norm(val), b = norm(r.v); return r.op === 'is' ? a === b : r.op === 'not' ? !a.includes(b) : a.includes(b); }
    }
  };
  let out = items.filter(it => it.kind === sl.kind && (sl.match === 'any' ? sl.rules.some(r => test(it, r)) : sl.rules.every(r => test(it, r))));
  const o = sl.order;
  if (o === 'random') out = shuffleArr(out.slice());
  else if (o === 'plays') out.sort((a, b) => (PL[b.path] || 0) - (PL[a.path] || 0));
  else if (o === 'added') out.sort((a, b) => (b.added || 0) - (a.added || 0));
  else if (o === 'year') out.sort((a, b) => (+b.year || 0) - (+a.year || 0));
  else if (o === 'name') out.sort((a, b) => natural(a.title || a.path, b.title || b.path));
  else out.sort((a, b) => natural(a.albumArtist || a.artist || '', b.albumArtist || b.artist || '') || natural(a.album || '', b.album || '') || (a.disc || 0) - (b.disc || 0) || (a.track || 0) - (b.track || 0));
  return +sl.limit > 0 ? out.slice(0, +sl.limit) : out;
}
const asQ = x => ({ path: x.path, kind: x.kind, title: x.title || stem(x.path), artist: x.artist, album: x.album, year: x.year, duration: x.duration, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel, tagged: x.kind === 'audio' });
window.logHistory = it => {
  if (!it) return;
  const L = S.historyLog = Array.isArray(S.historyLog) ? S.historyLog : [];
  const last = L[L.length - 1];
  if (last && last.p === it.path && Date.now() - last.t < 60000) return;
  L.push({ p: it.path, k: it.kind, t: Date.now(), ti: it.title || stem(it.path), ar: it.artist || (it.series ? it.series : '') , r: it.radio ? 1 : 0, u: it.radio ? it.url : undefined });
  if (L.length > 3000) L.splice(0, L.length - 3000);
  clearTimeout(window.__hT); window.__hT = setTimeout(() => save({ historyLog: S.historyLog }), 1500);
};
window.libraryExtra = (box, kind, items) => {
  const sls = smartList().filter(x => x.kind === kind);
  const hist = (S.historyLog || []).filter(x => x.k === kind).slice(-6).reverse();
  const div = document.createElement('div');
  div.innerHTML = `<div class="section">LISTAS INTELIGENTES</div>
    ${sls.map(sl => `<div class="ser smart" data-sl="${esc(sl.id)}"><span>${esc(sl.name)}</span><small>${items.length ? smartEval(sl, items).length : ''}</small></div>`).join('') || '<div class="muted">Todavía no tienes listas inteligentes.</div>'}
    <button class="link" data-x="newsl" style="align-self:flex-start;color:var(--acc2)">+ Nueva lista inteligente</button>
    <div class="section">HISTORIAL</div>
    ${hist.length ? hist.map(h => `<div class="ser" data-h="${h.t}"><span>${esc(h.ti)}${h.ar ? ` <small style="color:var(--mut)">· ${esc(h.ar)}</small>` : ''}</span><small>${whenTxt(h.t)}</small></div>`).join('') : '<div class="muted">Aquí aparece lo que vas escuchando y viendo.</div>'}
    ${hist.length ? '<button class="link" data-x="hist" style="align-self:flex-start;color:var(--acc2)">Ver todo el historial</button>' : ''}`;
  div.style.cssText = 'display:flex;flex-direction:column;gap:2px';
  if (!items.length) { const lead = box.querySelector('.box2'); if (lead) lead.after(div); else box.appendChild(div); }
  else box.appendChild(div);
  div.addEventListener('click', async e => {
    e.stopPropagation();
    const t = e.target.closest('[data-sl],[data-x],[data-h]'); if (!t) return;
    if (t.dataset.x === 'newsl') return smartEditor(null, kind);
    if (t.dataset.x === 'hist') return historyDlg(kind);
    if (t.dataset.h) { const h = (S.historyLog || []).find(x => String(x.t) === t.dataset.h); if (h) playHist(h); return; }
    const sl = smartList().find(x => x.id === t.dataset.sl); if (!sl) return;
    const all = await libItems(kind); const res = smartEval(sl, all);
    menu(t, [
      { t: `Reproducir (${res.length})`, f: () => res.length ? (setCH(null), addToQueue(res.map(asQ), 'replace')) : toast('La lista está vacía por ahora') },
      { t: 'Aleatorio', f: () => res.length && (setCH(null), addToQueue(shuffleArr(res.map(asQ)), 'replace')) },
      { t: 'Agregar a la lista', f: () => res.length && addToQueue(res.map(asQ), 'add') },
      { sep: 1 }, { t: 'Editar reglas…', f: () => smartEditor(sl, kind) },
      { t: 'Borrar esta lista', f: () => confirmDlg('¿Borrar la lista inteligente?', `«${esc(sl.name)}» deja de existir. Tus archivos no se tocan.`, 'Borrar', () => { S.smart = smartList().filter(x => x !== sl); save({ smart: S.smart }); renderLibrary(); }) },
    ]);
  });
};
function whenTxt(t) {
  const d = new Date(t), now = new Date(), hh = d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 864e5);
  return diff === 0 ? 'hoy ' + hh : diff === 1 ? 'ayer ' + hh : d.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}
function playHist(h) { if (h.r) return playRadio({ name: h.ti, url: h.u }); addToQueue([{ path: h.p, kind: h.k, title: h.ti, artist: h.ar }], 'play'); }
function historyDlg(kind) {
  const L = (S.historyLog || []).filter(x => x.k === kind).slice().reverse();
  const groups = []; let cur = null;
  for (const h of L.slice(0, 500)) { const d = new Date(h.t).toDateString(); if (!cur || cur.d !== d) { cur = { d, t: h.t, list: [] }; groups.push(cur); } cur.list.push(h); }
  const dayName = t => { const w = whenTxt(t); return w.startsWith('hoy') ? 'Hoy' : w.startsWith('ayer') ? 'Ayer' : new Date(t).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }); };
  dialog('Historial', `<div class="hist">${groups.map(g => `<div class="section">${esc(dayName(g.t))}</div>${g.list.map(h => `<button class="histRow" data-h="${h.t}"><span>${new Date(h.t).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })}</span><b>${esc(h.ti)}</b><small>${esc(h.ar || '')}</small></button>`).join('')}`).join('') || '<p>Todavía no hay nada.</p>'}</div>`,
    [{ t: 'Borrar historial', f: () => confirmDlg('¿Borrar el historial?', `Se borra lo que has ${kind === 'video' ? 'visto' : 'escuchado'}. Las listas inteligentes que usan «más escuchadas» siguen contando las veces.`, 'Borrar', () => { S.historyLog = (S.historyLog || []).filter(x => x.k !== kind); save({ historyLog: S.historyLog }); renderLibrary(); }) }, { t: 'Cerrar', pri: 1 }]);
  $('#dlgB').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; const h = L.find(x => String(x.t) === b.dataset.h); if (h) { $('#dlg').hidden = true; playHist(h); } };
}
function smartEditor(sl, kind) {
  const isNew = !sl; sl = sl ? JSON.parse(JSON.stringify(sl)) : { id: 'sl' + Date.now(), kind, name: '', match: 'all', rules: [{ f: kind === 'video' ? 'title' : 'artist', op: 'has', v: '' }], order: kind === 'video' ? 'name' : 'random', limit: 0 };
  const fields = RULE_FIELDS[kind];
  const ruleRow = (r, k) => `<div class="rule" data-k="${k}"><select data-r="f">${fields.map(([f, l]) => `<option value="${f}" ${r.f === f ? 'selected' : ''}>${l}</option>`).join('')}</select><select data-r="op">${(RULE_OPS[r.f] || []).map(([o, l]) => `<option value="${o}" ${r.op === o ? 'selected' : ''}>${l}</option>`).join('')}</select><input data-r="v" value="${esc(r.v)}" ${['year', 'plays', 'notPlayed', 'added'].includes(r.f) ? 'inputmode="numeric"' : ''}><button class="ic sm" data-del="${k}" aria-label="Quitar regla"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  const draw = () => {
    $('#slRules').innerHTML = sl.rules.map(ruleRow).join('');
  };
  dialog(isNew ? 'Nueva lista inteligente' : 'Editar lista inteligente', `
    <label class="fld"><span>Nombre</span><input id="slName" value="${esc(sl.name)}" placeholder="Ej.: Salsa de los 90"></label>
    <label class="fld"><span>Incluir lo que cumpla</span><select id="slMatch"><option value="all" ${sl.match === 'all' ? 'selected' : ''}>todas las reglas</option><option value="any" ${sl.match === 'any' ? 'selected' : ''}>cualquiera de las reglas</option></select></label>
    <div id="slRules"></div><button class="link" id="slAdd" style="color:var(--acc2)">+ Otra regla</button>
    <div class="slRow"><label class="fld"><span>Orden</span><select id="slOrder">${[['random', 'Aleatorio'], ['plays', 'Más escuchadas primero'], ['added', 'Recién agregadas primero'], ['artist', 'Artista y álbum'], ['year', 'Año (nuevas primero)'], ['name', 'Nombre']].map(([o, l]) => `<option value="${o}" ${sl.order === o ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld"><span>Máximo (0 = sin límite)</span><input id="slLimit" inputmode="numeric" value="${+sl.limit || 0}"></label></div>
    <p class="muted" id="slCount"></p>`,
    [{ t: 'Cancelar' }, { t: 'Guardar', pri: 1, f: () => { read(); if (!sl.name) sl.name = 'Lista inteligente'; const L = smartList(); const i = L.findIndex(x => x.id === sl.id); if (i >= 0) L[i] = sl; else L.push(sl); save({ smart: L }); renderLibrary(); toast('Lista guardada'); } }]);
  const read = () => { sl.name = $('#slName').value.trim(); sl.match = $('#slMatch').value; sl.order = $('#slOrder').value; sl.limit = parseInt($('#slLimit').value, 10) || 0; sl.rules = $$('#slRules .rule').map(r => ({ f: r.querySelector('[data-r=f]').value, op: r.querySelector('[data-r=op]').value, v: r.querySelector('[data-r=v]').value.trim() })); };
  const count = async () => { read(); const n = smartEval(sl, await libItems(kind)).length; $('#slCount').textContent = `Hoy entran ${n} ${kind === 'video' ? 'videos' : 'canciones'} de tu biblioteca.`; };
  draw(); count();
  $('#slAdd').onclick = () => { read(); sl.rules.push({ f: fields[0][0], op: RULE_OPS[fields[0][0]][0][0], v: '' }); draw(); };
  $('#slRules').addEventListener('change', e => { read(); const sel = e.target.closest('[data-r=f]'); if (sel) { const k = +sel.closest('.rule').dataset.k; sl.rules[k].op = RULE_OPS[sl.rules[k].f][0][0]; draw(); } count(); });
  $('#slRules').addEventListener('input', () => { clearTimeout(window.__slT); window.__slT = setTimeout(count, 300); });
  $('#slRules').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (!d) return; read(); sl.rules.splice(+d.dataset.del, 1); if (!sl.rules.length) sl.rules.push({ f: fields[0][0], op: RULE_OPS[fields[0][0]][0][0], v: '' }); draw(); count(); });
}

/* ================= radio por internet ================= */
const radios = () => (S.radios = Array.isArray(S.radios) ? S.radios : []);
let radioResults = [], radioQ = '', radioFind = false;
const PRESETS = (window.SK_PRESETS || []).flatMap(g => g.list.map(x => ({ ...x, group: g.group })));
const presetOpen = { co: true, int: true };
function radioRow(st, k, mine, preset) {
  const fav = st.favicon ? `<img src="${esc(st.favicon)}" alt="" onerror="this.remove()">` : '';
  const on = P.item && P.item.radio && (st.pid ? P.item.pid === st.pid : P.item.url === st.url);
  const saved = preset && radios().some(x => (x.pid && x.pid === st.pid) || (st.url && x.url === st.url));
  const btn = mine ? `<button class="ic x" data-del="${k}" title="Quitar de mis emisoras" aria-label="Quitar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : preset ? (saved ? '<span class="muted" style="font-size:11px">guardada</span>' : `<button class="pill" data-psave="${k}">Guardar</button>`) : `<button class="pill" data-save="${k}">Guardar</button>`;
  return `<div class="qi radio ${on ? 'on' : ''}" data-${mine ? 'm' : preset ? 'p' : 'r'}="${k}"><div class="th">${fav}<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/></svg></div><div class="tx"><div class="t">${esc(st.name || st.url)}</div><div class="s">${esc([st.country, (st.tags || '').split(',').slice(0, 3).join(', '), st.codec && st.bitrate ? st.codec + ' ' + st.bitrate + ' kbps' : st.codec].filter(Boolean).join(' · ') || st.url)}</div></div>${btn}</div>`;
}
window.renderRadio = () => {
  const box = $('#view-radio');
  if (S.radio === false) { box.innerHTML = '<div class="empty"><b>Radio apagada</b>La radio por internet está apagada en Ajustes.</div>'; return; }
  const mine = radios();
  box.innerHTML = `<div class="vtools"><button class="pill acc" id="rdAdd">+ Emisora</button><button class="pill" id="rdImp">Importar M3U / PLS</button>${mine.length ? '<button class="link" id="rdExp">Exportar</button>' : ''}<span class="sp"></span>${S.radioBrowser !== false ? `<button class="ic sm ${radioFind ? 'on' : ''}" id="rdFind" title="Buscar emisoras (Radio Browser)" aria-label="Buscar emisoras"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button>` : ''}</div>
    ${S.radioBrowser !== false && radioFind ? `<div class="rdfind"><div class="libsearch inline"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="rdQ" type="search" placeholder="Nombre, ciudad o estilo · Enter para buscar" value="${esc(radioQ)}"></div>
      <div class="row-btns" style="margin:6px 0 2px">${['Colombia', 'Salsa', 'Jazz', 'Rock', 'Clásica', 'Noticias', 'Lo-fi'].map(t => `<button class="chip" data-tag="${t}">${t}</button>`).join('')}</div></div>` : ''}
    <div class="scroll" id="rdScroll" style="flex:1;min-height:0;padding-bottom:20px">
      ${S.radioBrowser !== false && radioFind ? `<div id="rdRes">${radioResults.map((st, k) => radioRow(st, k, false)).join('')}</div>` : ''}
      <div class="section">MIS EMISORAS</div>
      ${mine.length ? mine.map((st, k) => radioRow(st, k, true)).join('') : '<div class="muted" style="padding:4px 2px 8px">Guarda tus emisoras favoritas: agrégalas con su dirección, impórtalas de una lista .m3u o .pls, o búscalas abajo.</div>'}
      ${S.radioPresets !== false ? (window.SK_PRESETS || []).map(g => `<div class="section presec" data-pg="${g.group}" style="cursor:pointer">${presetOpen[g.group] ? '▾' : '▸'} PREDEFINIDAS · ${esc(g.title.toUpperCase())} <small style="letter-spacing:0;font-weight:400">· ${g.list.length}</small></div>${presetOpen[g.group] ? PRESETS.map((st, k) => st.group === g.group ? radioRow(st, k, false, true) : '').join('') : ''}`).join('') : ''}
    </div>`;
  if ($('#rdFind')) $('#rdFind').onclick = () => { radioFind = !radioFind; renderRadio(); if (radioFind && $('#rdQ')) $('#rdQ').focus(); };
  $('#rdAdd').onclick = addRadioDlg;
  $('#rdImp').onclick = async () => { const l = await sk.inv('radio:import'); if (!l || l.error || !l.length) return toast('No encontré emisoras en ese archivo'); const have = new Set(radios().map(x => x.url)); const nu = l.filter(x => !have.has(x.url)); radios().push(...nu); save({ radios: S.radios }); renderRadio(); toast(`${nu.length} ${nu.length === 1 ? 'emisora agregada' : 'emisoras agregadas'}`); };
  if ($('#rdExp')) $('#rdExp').onclick = () => sk.inv('radio:export', radios()).then(r => r && toast('Emisoras exportadas'));
  const q = $('#rdQ');
  if (q) q.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') radioSearch({ name: q.value.trim() }); if (e.key === 'Escape') { radioFind = false; renderRadio(); } };
  box.onclick = e => {
    const tag = e.target.closest('[data-tag]'); if (tag) { const t = tag.dataset.tag; return radioSearch(t === 'Colombia' ? { countrycode: 'CO' } : { tag: t.toLowerCase() }); }
    const del = e.target.closest('[data-del]'); if (del) { const k = +del.dataset.del; const st = radios()[k]; return confirmDlg('¿Quitar la emisora?', `«${esc(st.name)}» sale de tus emisoras.`, 'Quitar', () => { radios().splice(k, 1); save({ radios: S.radios }); renderRadio(); }); }
    const sv = e.target.closest('[data-save]'); if (sv) { const st = radioResults[+sv.dataset.save]; if (!radios().some(x => x.url === st.url)) { radios().push(st); save({ radios: S.radios }); } toast('Guardada en tus emisoras'); return renderRadio(); }
    const pg = e.target.closest('[data-pg]'); if (pg) { presetOpen[pg.dataset.pg] = !presetOpen[pg.dataset.pg]; const sc = $('#rdScroll').scrollTop; renderRadio(); $('#rdScroll').scrollTop = sc; return; }
    const ps = e.target.closest('[data-psave]'); if (ps) { const st = PRESETS[+ps.dataset.psave]; const url = (S.presetUrls || {})[st.pid] || st.url; radios().push({ pid: st.pid, name: st.name, url: url || '', rb: st.rb, country: st.country, tags: st.tags, codec: st.codec, bitrate: st.bitrate }); save({ radios: S.radios }); toast('Guardada en tus emisoras'); const sc = $('#rdScroll').scrollTop; renderRadio(); $('#rdScroll').scrollTop = sc; return; }
    const pp = e.target.closest('[data-p]'); if (pp) return playRadio(PRESETS[+pp.dataset.p], null, 'p');
    const m = e.target.closest('[data-m]'); if (m) return playRadio(radios()[+m.dataset.m], +m.dataset.m);
    const r = e.target.closest('[data-r]'); if (r) return playRadio(radioResults[+r.dataset.r]);
  };
};
async function radioSearch(q) {
  radioQ = q.name || ''; $('#rdRes').innerHTML = '<div class="muted">Buscando…</div>';
  const r = await sk.inv('radio:search', { ...q, limit: 60 });
  if (!r || r.error) { $('#rdRes').innerHTML = `<div class="muted">No pude buscar: ${esc(r && r.error || 'sin conexión')}</div>`; return; }
  radioResults = r; $('#rdRes').innerHTML = r.length ? r.map((st, k) => radioRow(st, k, false)).join('') : '<div class="muted">No encontré emisoras con eso.</div>';
}
function addRadioDlg() {
  dialog('Agregar emisora', `<label class="fld"><span>Nombre</span><input id="raN" placeholder="Ej.: Radio de la casa"></label><label class="fld"><span>Dirección (http… o https…, también .m3u o .pls)</span><input id="raU" placeholder="https://"></label>`,
    [{ t: 'Cancelar' }, { t: 'Agregar', pri: 1, f: () => { const u = $('#raU').value.trim(); if (!/^https?:\/\//i.test(u)) return toast('La dirección debe empezar por http:// o https://'); radios().push({ name: $('#raN').value.trim() || u.replace(/^https?:\/\//, '').split('/')[0], url: u }); save({ radios: S.radios }); renderRadio(); } }]);
  setTimeout(() => $('#raN') && $('#raN').focus(), 50);
}
let radioKey = 0;
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Busca la emisora en Radio Browser por nombre (y país) y devuelve la mejor dirección que no sea la que ya falló
async function resolveStation(st, bad) {
  if (!st.rb || S.radioBrowser === false) return null;
  const q = { name: st.rb.name, limit: 15, order: 'votes' }; if (st.rb.countrycode) q.countrycode = st.rb.countrycode;
  const r = await sk.inv('radio:search', q);
  if (!r || r.error || !r.length) return null;
  const want = norm(st.rb.name).split(' ');
  const ok = r.filter(x => x.url && x.url !== bad && want.every(w => norm(x.name).includes(w)));
  const pick = ok[0] || r.find(x => x.url && x.url !== bad);
  return pick || null;
}
function rememberUrl(st, url) {
  if (!st.pid || !url) return;
  S.presetUrls = S.presetUrls || {}; S.presetUrls[st.pid] = url;
  const mine = radios().find(x => x.pid === st.pid); if (mine) mine.url = url;
  save({ presetUrls: S.presetUrls, radios: S.radios });
}
// Si la señal falla antes de sonar, prueba una vez con la que encuentre Radio Browser
async function radioFallback(it) {
  if (!it || !it.radio || it.fbTried || it.started) return false;
  const pr = it.rb ? it : PRESETS.find(x => x.pid && x.pid === it.pid) || radios().find(x => x.url === it.url && x.rb);
  if (!pr || !pr.rb || S.radioBrowser === false) return false;
  it.fbTried = true; const tok = P.token;
  toast(`${it.station} no respondió; buscando otra señal…`);
  const f = await resolveStation({ ...pr, name: it.station }, it.url);
  if (!f || tok !== P.token) { if (tok === P.token) toast(`No encontré otra señal para ${it.station}`); return !!f; }
  rememberUrl(pr, f.url);
  playRadio({ ...pr, name: it.station, url: f.url, id: f.id }, P.radioList === 'p' ? null : P.radioIdx, P.radioList, true);
  return true;
}
onMedia('playing', () => { if (P.item && P.item.radio) P.item.started = true; });
async function playRadio(st, mineIdx, list, retry) {
  if (!st) return;
  if (S.radio === false) return toast('La radio por internet está apagada en Ajustes');
  if (st.pid && !retry) { const u0 = (S.presetUrls || {})[st.pid]; if (u0) st = { ...st, url: u0 }; }
  if (!st.url) {
    if (!st.rb) return;
    if (S.radioBrowser === false) return toast('Esta emisora se busca en Radio Browser, que está apagado en Ajustes');
    toast(`Buscando la señal de ${st.name}…`);
    const f = await resolveStation(st);
    if (!f) return toast(`No encontré la señal de ${st.name}`);
    rememberUrl(st, f.url); st = { ...st, url: f.url, id: f.id, codec: st.codec || f.codec, bitrate: st.bitrate || f.bitrate, favicon: st.favicon || f.favicon };
  }
  P.radioList = list || (mineIdx != null ? 'm' : P.radioList);
  if (list === 'p') P.presetIdx = PRESETS.findIndex(x => x.pid === st.pid);
  if (S.lane !== 'audio') setLane('audio');
  if (P.item && !P.item.radio) { savePos(); }
  window.hookLoad(null);
  const tok = ++P.token, key = 'r' + (++radioKey);
  P.item = { radio: true, kind: 'audio', path: 'radio:' + st.url, url: st.url, key, title: st.name || 'Radio', station: st.name || 'Radio', artist: '', cover: st.favicon || undefined, id: st.id, pid: st.pid, rb: st.rb, fbTried: !!retry };
  P.radioIdx = mineIdx != null ? mineIdx : radios().findIndex(x => x.url === st.url);
  const fallback = () => tok === P.token ? radioFallback(P.item) : Promise.resolve(false);
  P.info = null; P.native = false; P.offset = 0; P.lyr = null;
  useEl('audio'); laneUI(); showItem(P.item); $('#artist').textContent = st.name || 'Radio en vivo'; renderLyrics();
  $('#chips').innerHTML = `<span class="chip warn">● en vivo</span>${st.codec ? `<span class="chip">${esc(st.codec)}${st.bitrate ? ' ' + st.bitrate + ' kbps' : ''}</span>` : ''}`;
  const u = await sk.inv('radio:url', st.url, key);
  if (tok !== P.token) return;
  if (!u || u.error) { if (await fallback()) return; return toast(u && u.error || 'No pude abrir la emisora'); }
  if (isCasting()) { castItem(P.item); return; }
  v.src = u; P.loading = true;
  try { await v.play(); } catch (e) { P.loading = false; if (tok === P.token && e.name !== 'AbortError' && !(P.item && P.item.fbTried)) { if (await fallback()) return; toast('La emisora no responde'); } return; }
  P.loading = false;
  stamp(P.item.path); mediaSession(P.item);
  if (st.id) sk.inv('radio:click', st.id);
  if (S.view === 'radio') renderRadio();
}
sk.on('radio:title', x => {
  const it = P.item; if (!it || !it.radio || x.key !== it.key) return;
  if (x.station && !it.stationSet) { it.station = it.station || x.station; it.stationSet = true; }
  if (x.title) {
    const m = x.title.split(/\s+-\s+/);
    if (m.length >= 2) { it.artist = m[0].trim(); it.title = m.slice(1).join(' - ').trim(); } else { it.title = x.title; it.artist = ''; }
    showItem(it); $('#artist').textContent = [it.artist, it.station].filter(Boolean).join(' · ');
    $('#chips').querySelector('.warn') || ($('#chips').innerHTML = '<span class="chip warn">● en vivo</span>');
    mediaSession(it); renderLyrics(); logHistory({ ...it, path: 'radio:' + it.url + ':' + x.title });
  }
});
function radioStep(d) {
  if (P.radioList === 'p' && S.radioPresets !== false && PRESETS.length) { let i = (P.presetIdx == null || P.presetIdx < 0 ? -1 : P.presetIdx) + d; if (i < 0) i = PRESETS.length - 1; if (i >= PRESETS.length) i = 0; return playRadio(PRESETS[i], null, 'p'); }
  const L = radios(); if (!L.length) return; let i = (P.radioIdx == null || P.radioIdx < 0 ? -1 : P.radioIdx) + d; if (i < 0) i = L.length - 1; if (i >= L.length) i = 0; playRadio(L[i], i); }

/* ================= transmitir a un televisor ================= */
let castSt = null, castDev = null;
const isCasting = () => !!castDev;
window.castActive = isCasting;
async function castMenu(anchor) {
  if (S.cast === false) return toast('Transmitir está apagado en Ajustes');
  if (isCasting()) return menu(anchor, [{ t: `Transmitiendo a ${castDev.name}`, f: () => {} }, { t: 'Dejar de transmitir', f: castStop }]);
  menu(anchor, [{ t: 'Buscando televisores en tu red…', f: () => {} }]);
  const list = await sk.inv('cast:discover');
  if (!list || list.error) return menu(anchor, [{ t: list && list.error || 'No pude buscar', f: () => {} }]);
  if (!list.length) return menu(anchor, [{ t: 'No encontré televisores', k: 'deben estar encendidos y en la misma red', f: () => {} }, { t: 'Volver a buscar', f: () => castMenu(anchor) }]);
  menu(anchor, [{ head: 'TRANSMITIR A' }, ...list.map(d => ({ t: d.name, k: d.type === 'chromecast' ? 'Chromecast' : 'DLNA' + (d.model ? ' · ' + d.model : ''), f: () => castTo(d) })), { sep: 1 }, { t: 'Volver a buscar', f: () => castMenu(anchor) }]);
}
window.castMenu = castMenu;
$('#bCast').onclick = e => castMenu(e.currentTarget);
async function castTo(dev) {
  if (!P.item) return toast('Primero pon algo a sonar');
  castDev = dev; document.body.classList.add('casting');
  $('#castBar').hidden = false; $('#castTxt').textContent = `Transmitiendo a ${dev.name}…`;
  const t = P.item.radio ? 0 : time();
  try { v.pause(); } catch (e) {}
  await castItem(P.item, t);
}
async function castItem(it, t) {
  if (!castDev) return;
  $('#castTxt').textContent = `Preparando para ${castDev.name}…`;
  const o = { deviceId: castDev.id, path: it.path, t: t || 0, title: it.title || stem(it.path), artist: it.artist || it.series || '', kind: it.kind };
  if (it.radio) o.radioUrl = it.url;
  else if (it.kind === 'video' && P.item === it) { o.audio = P.audioSel; if (P.sub && P.sub.file) o.subFile = P.sub.file; else if (P.burn != null) o.burn = P.burn; else if (P.sub && P.sub.n != null) o.subN = P.sub.n; }
  const r = await sk.inv('cast:start', o);
  if (!r || r.error) { toast('No pude transmitir: ' + (r && r.error || 'el televisor no respondió')); return castStop(true); }
  castSt = r; P.castSeekable = r.seekable;
  $('#castTxt').textContent = `Transmitiendo a ${castDev.name}`;
  P.playing = true; playIcon();
}
async function castStop(silent) {
  const pos = castSt && castSt.position;
  castDev = null; castSt = null; document.body.classList.remove('casting'); $('#castBar').hidden = true;
  await sk.inv('cast:stop');
  P.playing = false; playIcon();
  if (!silent && P.item && !P.item.radio && pos) { toast(`Sigue aquí desde ${fmt(pos)}`); const it = P.item; P.idx = P.queue.indexOf(it) >= 0 ? P.queue.indexOf(it) : P.idx; load(it, pos); }
  else if (!silent && P.item && P.item.radio) playRadio({ name: P.item.station, url: P.item.url });
}
$('#castStop').onclick = () => castStop();
sk.on('cast:state', st => {
  if (!castDev || !st) return;
  castSt = st;
  const d = st.duration || duration();
  if (!(P.item && P.item.radio)) paintBar(st.position, d);
  P.playing = st.state === 'reproduciendo' || st.state === 'cargando'; playIcon();
  $('#castTxt').textContent = `${st.state === 'pausa' ? 'En pausa en' : st.state === 'cargando' ? 'Cargando en' : 'Transmitiendo a'} ${castDev.name}`;
  if (st.finished) { castSt.finished = false; if (!(P.item && P.item.radio)) { const i = nextIndex(true, true); if (i >= 0) icPlayIndex(i, 0, true); else { toast('Se acabó la lista'); } } }
});
window.castVolume = x => { if (castDev) sk.inv('cast:control', 'volume', x); };
// mientras se transmite, los controles mandan en el televisor
window.icToggle = () => { if (!castDev) return false; sk.inv('cast:control', castSt && castSt.state === 'reproduciendo' ? 'pause' : 'play'); return true; };
window.icSeek = t => {
  if (P.item && P.item.radio) return true;
  if (!castDev) return false;
  if (P.castSeekable) sk.inv('cast:control', 'seek', t); else castItem(P.item, t);
  return true;
};
window.icPlayIndex = (i, startAt, auto) => {
  if (!castDev) return false;
  P.idx = i; P.item = P.queue[i]; P.info = null; renderQueueActive(); showItem(P.item); stamp(P.item.path);
  sk.inv('media:probe', P.item.path).then(info => { if (info && !info.error) { P.info = info; P.audioSel = pickAudio(info); P.sub = null; P.burn = null; } castItem(P.item, startAt || 0); });
  return true;
};
window.icStep = (d, auto) => {
  if (P.item && P.item.radio && !castDev) { if (auto) { const it0 = P.item; if (!it0.started) { if (!it0.fbTried && it0.rb && S.radioBrowser !== false) radioFallback(it0); else toast(`${it0.station} no responde`); return true; } toast('La emisora se cortó; reintentando…'); setTimeout(() => { const it = P.item; if (!it || !it.radio) return; const pr = it.pid && PRESETS.find(x => x.pid === it.pid); playRadio({ ...(pr || {}), name: it.station, url: it.url, id: it.id }, P.radioList === 'p' ? null : P.radioIdx, P.radioList); }, 2000); } else radioStep(d); return true; }
  if (!castDev) return false;
  if (P.item && P.item.radio) { radioStep(d); return true; }
  const i = d > 0 ? nextIndex(!!auto, true) : Math.max(0, P.idx - 1);
  if (i >= 0) icPlayIndex(i, 0);
  return true;
};

/* ================= ajustes nuevos ================= */
window.settingsExtra = () => `
  <div class="section" style="margin-top:14px">REPRODUCCIÓN</div>
  <label class="fld"><span>Fundido entre canciones: <b id="xfV">${(+S.crossfade || 0) ? String(+S.crossfade).replace('.', ',') + ' s' : 'sin huecos (0 s)'}</b></span><input type="range" id="xfR" min="0" max="12" step="0.5" value="${+S.crossfade || 0}"></label>
  <label><input type="checkbox" id="xfAlb" ${S.gaplessAlbum !== false ? 'checked' : ''}><span>Sin fundido entre canciones del mismo álbum<small>Así los discos en vivo o conceptuales suenan seguidos, como fueron grabados.</small></span></label>
  <label class="fld"><span>Volumen parejo (ReplayGain)</span><select id="rgM"><option value="off" ${S.rgMode === 'off' ? 'selected' : ''}>Apagado</option><option value="track" ${(S.rgMode || 'track') === 'track' ? 'selected' : ''}>Por canción</option><option value="album" ${S.rgMode === 'album' ? 'selected' : ''}>Por álbum (respeta las diferencias dentro del disco)</option></select></label>
  <label class="fld"><span>Ajuste extra: <b id="rgPV">${(+S.rgPre || 0) > 0 ? '+' : ''}${String(+S.rgPre || 0).replace('.', ',')} dB</b></span><input type="range" id="rgP" min="-6" max="6" step="0.5" value="${+S.rgPre || 0}"></label>
  <label><input type="checkbox" id="rgC" ${S.rgClip !== false ? 'checked' : ''}><span>Evitar que suene saturado (usa el pico de la canción)</span></label>
  <label><input type="checkbox" id="rgA" ${S.rgAuto ? 'checked' : ''}><span>Medir el volumen de lo nuevo al escanear la biblioteca<small>Las canciones sin etiquetas de ReplayGain se miden con FFmpeg; tarda un poco y queda guardado.</small></span></label>
  <div class="row-btns" style="margin:4px 0"><button class="pill" id="rgNow">Medir ahora toda la biblioteca</button></div><div class="muted" id="rgProg"></div>
  <div class="section" style="margin-top:14px">INTERNET Y RED</div>
  <label><input type="checkbox" id="oR" ${S.radio !== false ? 'checked' : ''}><span>Radio por internet</span></label>
  <label><input type="checkbox" id="oRP" ${S.radioPresets !== false ? 'checked' : ''}><span>Mostrar emisoras predefinidas<small>Colombia e internacionales, listas para escuchar.</small></span></label>
  <label><input type="checkbox" id="oRB" ${S.radioBrowser !== false ? 'checked' : ''}><span>Buscador de emisoras (Radio Browser)<small>Servicio libre y sin cuentas. Si lo apagas, siguen tus emisoras guardadas.</small></span></label>
  <label><input type="checkbox" id="oC" ${S.cast !== false ? 'checked' : ''}><span>Transmitir a un televisor (DLNA y Chromecast)<small>Solo dentro de tu red de casa; nada sale a internet.</small></span></label>`;
window.settingsExtraWire = () => {
  $('#xfR').oninput = e => { const x = +e.target.value; $('#xfV').textContent = x ? String(x).replace('.', ',') + ' s' : 'sin huecos (0 s)'; };
  $('#rgP').oninput = e => { const x = +e.target.value; $('#rgPV').textContent = (x > 0 ? '+' : '') + String(x).replace('.', ',') + ' dB'; };
  $('#rgNow').onclick = () => { sk.inv('rg:computeLib', false); $('#rgProg').textContent = 'Midiendo…'; };
};
window.settingsExtraSave = () => {
  save({ crossfade: +$('#xfR').value, gaplessAlbum: $('#xfAlb').checked, rgMode: $('#rgM').value, rgPre: +$('#rgP').value, rgClip: $('#rgC').checked, rgAuto: $('#rgA').checked, radio: $('#oR').checked, radioPresets: $('#oRP').checked, radioBrowser: $('#oRB').checked, cast: $('#oC').checked });
  netUI(); if (P.item && P.item.kind === 'audio') applyRg(v, P.item);
  if (S.cast === false && castDev) castStop();
};
sk.on('rg:progress', x => { const el = $('#rgProg'); if (el) el.textContent = x.fin ? `Listo: ${x.total} canciones medidas` : `Midiendo ${x.done} de ${x.total}…`; if (x.fin && !el) toast(`Volumen medido en ${x.total} canciones`); });
function netUI() { document.body.classList.toggle('noradio', S.radio === false); document.body.classList.toggle('nocast', S.cast === false); if (S.radio === false && S.view === 'radio') setView('biblioteca'); }
// arranque de lo nuevo (los ajustes ya están cargados cuando el usuario interactúa)
(function waitS() { if (!S || S.volume === undefined) return setTimeout(waitS, 100); netUI(); paintAB(); })();
// la etiqueta de volumen se vuelve a poner cada vez que se redibujan los datos de la canción
{ const _chips = window.chips; window.chips = function (it) {
  _chips(it); if (it && it.rg) rgChip(it);
  // el historial toma el título y el artista en cuanto se leen las etiquetas
  const L = S.historyLog; const last = L && L[L.length - 1];
  if (it && !it.radio && last && last.p === it.path && (last.ti !== (it.title || last.ti) || last.ar !== (it.artist || last.ar))) { last.ti = it.title || last.ti; last.ar = it.artist || last.ar; clearTimeout(window.__hT); window.__hT = setTimeout(() => save({ historyLog: S.historyLog }), 1500); }
}; }
{ const _label = window.labelNow; window.labelNow = function () { _label(); if (P.item && P.item.radio) $('#label').textContent = 'radio en vivo'; }; }
