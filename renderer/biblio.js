// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Seba & King 1.5 — más espacio y una biblioteca más usable.
   · Agarradera entre el reproductor y las pestañas: cambia el alto del video (o de la carátula).
   · Controles en una fila cuando cabe (si la ventana es angosta, vuelven a dos filas).
   · Biblioteca: buscador que filtra mientras escribes y vista por carpetas, en música y en video. */
(() => {
  const body = document.body;

  /* ---------- alto del video / carátula ---------- */
  const split = $('#split');
  function applySplit() {
    const vid = body.classList.contains('kind-video');
    const H = S.stageH && vid ? Math.max(90, Math.min(S.stageH, window.innerHeight - 230)) : 0;
    body.classList.toggle('userStage', !!H);
    if (H) document.documentElement.style.setProperty('--stageH', H + 'px');
    if (S.coverS) document.documentElement.style.setProperty('--coverS', S.coverS + 'px');
    else document.documentElement.style.removeProperty('--coverS');
  }
  window.applySplit = applySplit;
  let drag = null;
  split.addEventListener('mousedown', e => {
    if (e.button !== 0) return; e.preventDefault();
    const vid = body.classList.contains('kind-video');
    const el = vid ? $('#stage') : $('#cover');
    drag = { y: e.clientY, h: el.getBoundingClientRect()[vid ? 'height' : 'width'], vid };
    split.classList.add('drag'); body.style.cursor = 'ns-resize';
  });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    const v = drag.h + (e.clientY - drag.y);
    if (drag.vid) { S.stageH = Math.round(Math.max(90, Math.min(v, window.innerHeight - 230))); }
    else { S.coverS = Math.round(Math.max(48, Math.min(v, 220))); }
    applySplit();
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    save(drag.vid ? { stageH: S.stageH } : { coverS: S.coverS });
    drag = null; split.classList.remove('drag'); body.style.cursor = '';
  });
  split.addEventListener('dblclick', () => {
    if (body.classList.contains('kind-video')) { S.stageH = 0; save({ stageH: 0 }); } else { S.coverS = 0; save({ coverS: 0 }); }
    applySplit(); toast('Alto como estaba');
  });

  /* ---------- controles en una fila si cabe ---------- */
  function checkNarrow() { const w = body.classList.contains('dos') ? $('#now').clientWidth + 40 : $('#panel').clientWidth; const n = w < 590; if (body.classList.contains('narrow') !== n) body.classList.toggle('narrow', n); }
  new ResizeObserver(() => { checkNarrow(); applySplit(); }).observe($('#panel'));
  new MutationObserver(() => { applySplit(); checkNarrow(); }).observe(body, { attributes: true, attributeFilter: ['class'] });
  // los ajustes llegan un instante después de abrir
  let tries = 0; const wait = setInterval(() => { if (S.lane || ++tries > 40) { clearInterval(wait); applySplit(); checkNarrow(); } }, 150);

  /* ---------- biblioteca: buscar ---------- */
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const parts = p => String(p).split(/[\\/]+/).filter(Boolean);
  const dirOf = p => { const a = parts(p); a.pop(); return a.join('/'); };
  const fmtD = s => s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '';
  const asQ = x => ({ path: x.path, kind: x.kind, title: x.title || stem(x.path), artist: x.artist, album: x.album, year: x.year, duration: x.duration, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel, tagged: x.kind === 'audio' });
  let lastRes = [];

  function sortItems(l) {
    return l.slice().sort((a, b) => a.series && b.series && a.series === b.series ? (a.season - b.season || a.episode - b.episode)
      : natural(a.albumArtist || a.artist || '', b.albumArtist || b.artist || '') || natural(a.album || '', b.album || '') || ((a.track || 0) - (b.track || 0)) || natural(a.path, b.path));
  }
  function row(x, kind) {
    const sub = kind === 'video'
      ? (x.series ? `${x.series} · ${epTag(x)}` : parts(x.path).slice(-2, -1)[0] || '')
      : [x.artist, x.album].filter(Boolean).join(' · ') || parts(x.path).slice(-2, -1)[0] || '';
    const seen = kind === 'video' && (S.watched || {})[x.path];
    return `<div class="ser lrow" data-lp="${esc(x.path)}" title="${esc(x.path)}"><span><b>${esc(x.title || stem(x.path))}</b><small>${esc(sub)}</small></span><small>${seen ? 'visto' : fmtD(x.duration)}</small><button class="ic sm ladd" data-la="${esc(x.path)}" title="Agregar a la lista" aria-label="Agregar a la lista"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>`;
  }
  window.libSearchHtml = (items, q, kind) => {
    const toks = norm(q).split(/\s+/).filter(Boolean);
    const res = [];
    for (const x of items) {
      const hay = norm([x.title, x.artist, x.albumArtist, x.album, x.series, x.genre, x.year, x.path].join(' '));
      if (toks.every(t => hay.includes(t))) res.push(x);
    }
    lastRes = sortItems(res);
    if (!res.length) return `<div class="muted" style="padding:10px 2px">Nada con «${esc(q)}». Prueba con otra palabra o busca por el nombre de la carpeta.</div>`;
    return `<div class="libbar"><span class="section">${res.length.toLocaleString('es')} RESULTADO${res.length === 1 ? '' : 'S'}</span><span class="sp"></span><button class="pill acc" data-lr="play">Reproducir</button><button class="pill" data-lr="add">A la lista</button></div>`
      + lastRes.slice(0, 300).map(x => row(x, kind)).join('')
      + (res.length > 300 ? `<div class="muted" style="padding:6px 2px">Se muestran 300 de ${res.length}. Escribe algo más para afinar; «Reproducir» usa todos.</div>` : '');
  };

  /* ---------- biblioteca: carpetas ---------- */
  window.libFoldersHtml = (items, roots, kind) => {
    const cur = P.libDir || '';
    let inside = [], here = [];
    const subs = new Map();
    if (!cur) {
      // raíz: las carpetas de la biblioteca
      for (const r of roots) { const key = parts(r).join('/'); const n = items.filter(x => parts(x.path).join('/').startsWith(key + '/')).length; subs.set(key, { name: r, n }); }
    } else {
      inside = items.filter(x => parts(x.path).join('/').startsWith(cur + '/'));
      for (const x of inside) {
        const rel = parts(x.path).join('/').slice(cur.length + 1).split('/');
        if (rel.length === 1) here.push(x);
        else { const k = cur + '/' + rel[0]; const s = subs.get(k) || { name: rel[0], n: 0 }; s.n++; subs.set(k, s); }
      }
    }
    const crumbs = [`<button class="link" data-ld="">Carpetas</button>`];
    if (cur) {
      const root = roots.map(r => parts(r).join('/')).filter(r => cur === r || cur.startsWith(r + '/')).sort((a, b) => b.length - a.length)[0] || '';
      const rootName = root ? parts(root).slice(-1)[0] : '';
      crumbs.push(`<button class="link" data-ld="${esc(root)}">${esc(rootName)}</button>`);
      const rest = cur.slice(root.length + 1).split('/').filter(Boolean); let acc = root;
      for (const r of rest) { acc += '/' + r; crumbs.push(`<button class="link" data-ld="${esc(acc)}">${esc(r)}</button>`); }
    }
    const fold = [...subs.entries()].sort((a, b) => natural(a[1].name, b[1].name));
    here = here.sort((a, b) => natural(parts(a.path).pop(), parts(b.path).pop()));
    let h = `<div class="crumbs">${crumbs.join('<i>›</i>')}${cur ? `<span class="sp"></span><button class="pill acc" data-lf="${esc(cur)}">Reproducir carpeta</button><button class="pill" data-lfa="${esc(cur)}">A la lista</button>` : ''}</div>`;
    if (!fold.length && !here.length) h += '<div class="muted" style="padding:8px 2px">Esta carpeta está vacía.</div>';
    h += fold.map(([k, s]) => `<div class="ser lfold" data-ld="${esc(k)}" title="${esc(k)}"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>${esc(s.name)}</span><small>${s.n}</small><button class="ic sm" data-lf="${esc(k)}" title="Reproducir toda la carpeta" aria-label="Reproducir carpeta"><svg viewBox="0 0 24 24" class="fill"><path d="M8 5v14l11-7z"/></svg></button></div>`).join('');
    h += here.map(x => row(x, kind)).join('');
    return h;
  };

  /* ---------- acciones ---------- */
  const box = $('#view-biblioteca');
  // los botones del resumen de carpetas no abren/cierran el desplegable
  box.addEventListener('click', e => { if (e.target.closest('summary button')) e.preventDefault(); }, true);
  box.addEventListener('input', e => { if (e.target.id === 'libQ') { P.libQ = e.target.value; libRenderBody(); } });
  box.addEventListener('keydown', e => {
    if (e.target.id !== 'libQ') return;
    if (e.key === 'Escape') { P.libQ = ''; P.libFind = false; renderLibrary(); }
    if (e.key === 'Enter' && lastRes.length) { setCH(null); addToQueue(lastRes.map(asQ), 'replace'); }
    e.stopPropagation(); // que espacio, flechas y letras no manejen el reproductor mientras escribes
  });
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-lt],[data-lm],[data-lp],[data-la],[data-lr],[data-ld],[data-lf],[data-lfa]'); if (!t) return;
    e.stopPropagation();
    const items = P.libItems || [];
    const inDir = d => sortItems(items.filter(x => parts(x.path).join('/').startsWith(d + '/')));
    if (t.dataset.lt === 'dirs') { P.libDirsOpen = !P.libDirsOpen; renderLibrary(); return; }
    if (t.dataset.lt === 'find') { P.libFind = !P.libFind; if (!P.libFind) P.libQ = ''; else P.libFocus = true; renderLibrary(); return; }
    if (t.dataset.lm) { P.libMode = t.dataset.lm; box.querySelectorAll('[data-lm]').forEach(b => b.classList.toggle('on', b === t)); if (P.libQ) { P.libQ = ''; if ($('#libQ')) $('#libQ').value = ''; } libRenderBody(); return; }
    if (t.dataset.la != null) { const x = items.find(y => y.path === t.dataset.la); if (x) { addToQueue([asQ(x)], 'add'); toast('Agregado a la lista'); } return; }
    if (t.dataset.lp != null) { const x = items.find(y => y.path === t.dataset.lp); if (x) addToQueue([asQ(x)], 'play'); return; }
    if (t.dataset.lr === 'play') { setCH(null); addToQueue(lastRes.map(asQ), 'replace'); return; }
    if (t.dataset.lr === 'add') { addToQueue(lastRes.map(asQ), 'add'); toast(`${lastRes.length} a la lista`); return; }
    if (t.dataset.lf != null) { const l = inDir(t.dataset.lf); if (!l.length) return toast('No hay nada para reproducir aquí'); setCH(null); addToQueue(l.map(asQ), 'replace'); toast(`${parts(t.dataset.lf).pop()}: ${l.length}`); return; }
    if (t.dataset.lfa != null) { const l = inDir(t.dataset.lfa); addToQueue(l.map(asQ), 'add'); toast(`${l.length} a la lista`); return; }
    if (t.dataset.ld != null) { P.libDir = t.dataset.ld; libRenderBody(); const sc = $('#view-biblioteca'); sc.scrollTop = 0; return; }
  });
  // al cambiar entre Música y Video, cada lado empieza en su propia raíz de carpetas
  let lane = '';
  new MutationObserver(() => { const l = body.classList.contains('lane-video') ? 'video' : 'audio'; if (l !== lane) { lane = l; P.libDir = ''; P.libQ = ''; P.libFind = false; } }).observe(body, { attributes: true, attributeFilter: ['class'] });
})();
