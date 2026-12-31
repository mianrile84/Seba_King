// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Seba & King 1.6 — TV en vivo.
   En el lado Video, la pestaña «TV en vivo» hace lo mismo que «Radio» en Música: mis canales, canales gratis
   por país / idioma / categoría (iptv-org) y servicios extra (Pluto TV, Plex, Samsung TV Plus… vía Free-TV).
   Un canal suena como un video más (FFmpeg lo entrega como MP4), con «EN VIVO» en vez del tiempo. */
(() => {
  const box = $('#view-tv');
  const tvs = () => (S.tvs = S.tvs || []);
  let srcAt = 0, src = null, srcList = [], srcErr = '', srcLoading = false, group = '', findOpen = false, q = '', tvKey = 0;
  let sources = [], allRes = null, allBusy = false;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const icSearch = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const icX = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function row(c, k, kind) {
    const on = P.item && P.item.tv && P.item.url === c.url;
    const sub = [c.group, c.country].filter(Boolean).join(' · ');
    const saved = kind !== 'm' && tvs().some(x => x.url === c.url);
    const tags = (c.geo ? '<span class="chip tiny" title="Puede no verse desde Colombia">región</span>' : '') + (c.not247 ? '<span class="chip tiny" title="No transmite todo el día">horario</span>' : '');
    const btn = kind === 'm' ? `<button class="ic x" data-tdel="${k}" title="Quitar de mis canales" aria-label="Quitar">${icX}</button>` : (saved ? '<span class="muted" style="font-size:11px">guardado</span>' : `<button class="pill" data-tsave="${k}">Guardar</button>`);
    return `<div class="qi radio tvrow ${on ? 'on' : ''}" data-t${kind}="${k}"><div class="lg">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc((c.name || '?').slice(0, 1))}</span></div><div class="tx"><b>${esc(c.name)}</b><small>${esc(sub)} ${tags}</small></div>${btn}</div>`;
  }
  const match = c => { if (!q.trim()) return true; const h = norm([c.name, c.group, c.country].join(' ')); return norm(q).split(/\s+/).filter(Boolean).every(t => h.includes(t)); };

  function listHtml() {
    if (allBusy) return '<div class="muted libprog"><span class="spin"></span><span>Buscando en todas las fuentes…</span></div>';
    if (allRes) {
      const r = allRes;
      let h = `<div class="libbar"><span class="section">${r.error ? 'BÚSQUEDA' : `${(r.total || 0).toLocaleString('es')} EN ${r.sources} FUENTES`}</span><span class="sp"></span><button class="link" data-allx="1">Volver a las fuentes</button></div>`;
      if (r.error) return h + `<div class="muted">${esc(r.error)}</div>`;
      if (r.errors) h += `<div class="muted" style="padding:0 2px 6px">${r.errors} fuente${r.errors === 1 ? '' : 's'} no respondi${r.errors === 1 ? 'ó' : 'eron'}; se buscó en las demás.</div>`;
      return h + (r.results.length ? r.results.map((c, k) => row({ ...c, country: [c.country, c.src].filter(Boolean).join(' · ') }, k, 'a')).join('') : `<div class="muted">No encontré «${esc(q)}» en ninguna fuente.</div>`);
    }
    const mine = tvs().map((c, k) => [c, k]).filter(([c]) => match(c));
    let h = `<div class="section">MIS CANALES</div>`;
    h += mine.length ? mine.map(([c, k]) => row(c, k, 'm')).join('') : `<div class="muted" style="padding:4px 2px 8px">${q ? 'Ninguno de tus canales coincide.' : 'Guarda aquí tus canales favoritos: tócalos en las listas de abajo y dale «Guardar», agrégalos con su dirección o importa una lista .m3u.'}</div>`;
    const chip = s => `<button class="chip ${src === s.id ? 'on' : ''}" data-src="${s.id}" title="${esc(s.url || s.name)}">${esc(s.name)}${s.custom ? `<i class="cx" data-srcdel="${s.id}" title="Quitar esta fuente">×</i>` : ''}</button>`;
    h += `<div class="section">CANALES GRATIS EN VIVO</div><div class="row-btns srcs">${sources.filter(s => !s.extra && !s.custom).map(chip).join('')}</div>`;
    const ex = sources.filter(s => s.extra);
    if (ex.length) h += `<div class="section">SERVICIOS EXTRA <small style="letter-spacing:0;font-weight:400">· gratis con publicidad</small></div><div class="row-btns srcs">${ex.map(chip).join('')}</div>`;
    h += `<div class="section">MIS FUENTES <small style="letter-spacing:0;font-weight:400">· listas M3U de tus servidores</small></div><div class="row-btns srcs">${sources.filter(s => s.custom).map(chip).join('')}<button class="chip add" data-srcadd="1">+ Fuente</button></div>`;
    if (srcLoading) h += '<div class="muted libprog"><span class="spin"></span><span>Trayendo los canales…</span></div>';
    else if (srcErr) h += `<div class="muted" style="padding:8px 2px">${esc(srcErr)}</div>`;
    else if (src) {
      const groups = [...new Set(srcList.map(c => c.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
      const l = srcList.map((c, k) => [c, k]).filter(([c]) => (!group || c.group === group) && match(c));
      if (groups.length > 1 && groups.length < 200) h += `<div class="row-btns grp"><button class="chip ${!group ? 'on' : ''}" data-grp="">Todos</button>${groups.map(g => `<button class="chip ${group === g ? 'on' : ''}" data-grp="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
      h += `<div class="libbar" style="margin-top:6px"><span class="section">${l.length.toLocaleString('es')} CANAL${l.length === 1 ? '' : 'ES'}</span>${srcAt ? `<small class="muted">· lista de ${new Date(srcAt).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>` : ''}<span class="sp"></span><button class="link" data-srcref="1" title="Traer de nuevo la lista desde el servidor">Actualizar</button></div>`;
      h += l.slice(0, 400).map(([c, k]) => row(c, k, 's')).join('') || '<div class="muted">Nada con esa búsqueda.</div>';
      if (l.length > 400) h += `<div class="muted" style="padding:6px 2px">Se muestran 400 de ${l.length}. Usa la lupa para encontrar el que buscas.</div>`;
    }
    return h;
  }

  window.renderTv = async () => {
    if (S.tv === false) { box.innerHTML = '<div class="empty"><b>TV en vivo apagada</b>La televisión por internet está apagada en Ajustes.</div>'; return; }
    sources = await sk.inv('tv:sources') || [];
    if (src && !sources.some(s => s.id === src)) src = null;
    box.innerHTML = `<div class="vtools"><button class="pill acc" id="tvAdd">+ Canal</button><button class="pill" id="tvImp">Importar M3U</button>${tvs().length ? '<button class="link" id="tvExp">Exportar</button>' : ''}<span class="sp"></span><button class="ic sm ${findOpen ? 'on' : ''}" id="tvFind" title="Buscar canales" aria-label="Buscar canales">${icSearch}</button></div>
      ${findOpen ? `<div class="libsearch inline"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="tvQ" type="search" autocomplete="off" spellcheck="false" placeholder="Buscar canal, tema o país… · Enter: en todas las fuentes" value="${esc(q)}"><button class="pill" id="tvAll" title="Buscar en todas las fuentes a la vez">En todas</button></div>` : ''}
      <div class="scroll" id="tvScroll" style="flex:1;min-height:0;padding-bottom:20px"><div id="tvBody">${listHtml()}</div></div>`;
    $('#tvAdd').onclick = addDlg;
    $('#tvImp').onclick = async () => { const l = await sk.inv('tv:import'); if (!l || l.error || !l.length) return l && toast('No encontré canales en ese archivo'); const have = new Set(tvs().map(x => x.url)); const nu = l.filter(x => !have.has(x.url)); tvs().push(...nu); save({ tvs: S.tvs }); renderTv(); toast(`${nu.length} ${nu.length === 1 ? 'canal agregado' : 'canales agregados'}`); };
    if ($('#tvExp')) $('#tvExp').onclick = () => sk.inv('tv:export', tvs()).then(r => r && toast('Canales exportados'));
    $('#tvFind').onclick = () => { findOpen = !findOpen; if (!findOpen) { q = ''; allRes = null; } renderTv().then(() => $('#tvQ') && $('#tvQ').focus()); };
    const qi = $('#tvQ'); if (qi) { qi.oninput = () => { q = qi.value; paint(); }; qi.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') searchAll(); if (e.key === 'Escape') { findOpen = false; q = ''; allRes = null; renderTv(); } }; }
    if ($('#tvAll')) $('#tvAll').onclick = searchAll;
    if (src === null && !srcLoading && !srcErr) loadSrc(S.tvSrc || 'co');
  };
  function paint() { const b = $('#tvBody'); if (!b) return; const sc = $('#tvScroll').scrollTop; b.innerHTML = listHtml(); $('#tvScroll').scrollTop = sc; }
  async function searchAll() {
    const qq = ($('#tvQ') && $('#tvQ').value || q).trim(); if (!qq) return toast('Escribe qué canal buscas');
    q = qq; allBusy = true; allRes = null; paint();
    const r = await sk.inv('tv:searchAll', qq);
    allBusy = false; allRes = r || { error: 'No pude buscar' }; paint();
  }
  function addSrcDlg() {
    dialog('Agregar fuente de canales', `<label class="fld"><span>Nombre</span><input id="tsN" placeholder="Ej.: Mi servidor"></label><label class="fld"><span>Dirección de la lista (M3U o M3U8)</span><input id="tsU" placeholder="https://…/lista.m3u"></label><p class="muted" style="margin:4px 0 0">Usa listas de canales gratuitos o de servicios que tengas contratados. Se revisa que la lista se pueda leer antes de agregarla.</p>`,
      [{ t: 'Cancelar' }, { t: 'Agregar', pri: 1, f: async () => {
        const url = $('#tsU').value.trim(), name = $('#tsN').value.trim();
        toast('Revisando la lista…');
        const r = await sk.inv('tv:addSource', { url, name });
        if (!r || r.error) return toast(r && r.error || 'No pude agregar esa fuente');
        sources = await sk.inv('tv:sources'); toast(`Fuente agregada: ${r.count} canales`); loadSrc(r.id);
      } }]);
    setTimeout(() => $('#tsN') && $('#tsN').focus(), 50);
  }
  async function loadSrc(id, refresh) {
    src = id; group = ''; srcErr = ''; srcLoading = true; srcList = []; paint();
    if (S.tvSrc !== id) save({ tvSrc: id });
    const r = await sk.inv('tv:list', id, refresh ? { refresh: true } : {});
    if (src !== id) return;
    srcLoading = false;
    if (!r || r.error) { srcErr = (r && r.error) || 'No pude traer los canales'; srcList = []; }
    else { srcList = r.channels || []; srcAt = r.at || 0; if (r.cached) toast('No pude actualizar: muestro la última lista guardada'); else if (refresh) toast(`Lista actualizada: ${srcList.length} canales`); }
    paint();
  }
  function addDlg() {
    dialog('Agregar canal', `<label class="fld"><span>Nombre</span><input id="taN" placeholder="Ej.: Canal de la casa"></label><label class="fld"><span>Dirección del canal (http… o https…, normalmente termina en .m3u8)</span><input id="taU" placeholder="https://"></label>`,
      [{ t: 'Cancelar' }, { t: 'Agregar', pri: 1, f: () => { const u = $('#taU').value.trim(); if (!/^https?:\/\//i.test(u)) return toast('La dirección debe empezar por http:// o https://'); tvs().push({ name: $('#taN').value.trim() || u.replace(/^https?:\/\//, '').split('/')[0], url: u }); save({ tvs: S.tvs }); renderTv(); } }]);
    setTimeout(() => $('#taN') && $('#taN').focus(), 50);
  }
  // logo que no carga: se quita y queda la inicial del canal
  box.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
  box.addEventListener('click', e => {
    const sd = e.target.closest('[data-srcdel]'); if (sd) { e.stopPropagation(); const s0 = sources.find(x => x.id === sd.dataset.srcdel); return confirmDlg('¿Quitar la fuente?', `«${esc(s0 ? s0.name : '')}» sale de tus fuentes. Los canales que guardaste de ella se quedan.`, 'Quitar', async () => { await sk.inv('tv:removeSource', sd.dataset.srcdel); sources = await sk.inv('tv:sources'); if (src === sd.dataset.srcdel) { src = null; srcList = []; } renderTv(); }); }
    if (e.target.closest('[data-srcadd]')) return addSrcDlg();
    if (e.target.closest('[data-srcref]')) return loadSrc(src, true);
    if (e.target.closest('[data-allx]')) { allRes = null; return paint(); }
    const s = e.target.closest('[data-src]'); if (s) { allRes = null; return loadSrc(s.dataset.src); }
    const g = e.target.closest('[data-grp]'); if (g) { group = g.dataset.grp; return paint(); }
    const del = e.target.closest('[data-tdel]'); if (del) { e.stopPropagation(); const k = +del.dataset.tdel, c = tvs()[k]; return confirmDlg('¿Quitar el canal?', `«${esc(c.name)}» sale de tus canales.`, 'Quitar', () => { tvs().splice(k, 1); save({ tvs: S.tvs }); renderTv(); }); }
    const sv = e.target.closest('[data-tsave]'); if (sv) { e.stopPropagation(); const c = (allRes && sv.closest('[data-ta]') ? allRes.results : srcList)[+sv.dataset.tsave]; if (c && !tvs().some(x => x.url === c.url)) { tvs().push({ name: c.name, url: c.url, logo: c.logo, group: c.group, country: c.country, ua: c.ua, ref: c.ref }); save({ tvs: S.tvs }); } toast('Guardado en tus canales'); return renderTv(); }
    const m = e.target.closest('[data-tm]'); if (m) return playTv(tvs()[+m.dataset.tm], 'm', +m.dataset.tm);
    const r = e.target.closest('[data-ts]'); if (r) return playTv(srcList[+r.dataset.ts], 's', +r.dataset.ts);
    const a = e.target.closest('[data-ta]'); if (a) return playTv(allRes.results[+a.dataset.ta], 'a', +a.dataset.ta);
  });

  /* ---------- reproducir un canal ---------- */
  async function playTv(c, list, idx, retry) {
    if (!c || !c.url) return;
    if (S.tv === false) return toast('La TV en vivo está apagada en Ajustes');
    P.tvList = list || P.tvList || 'm'; P.tvIdx = idx;
    if (S.lane !== 'video') setLane('video');
    if (P.item && !P.item.radio) savePos();
    window.hookLoad && window.hookLoad(null);
    const tok = ++P.token, key = 't' + (++tvKey);
    P.item = { radio: true, tv: true, kind: 'video', path: 'tv:' + c.url, url: c.url, key, title: c.name || 'Canal', station: c.name || 'Canal', artist: c.group || '', cover: c.logo || undefined, ua: c.ua, ref: c.ref, retry: !!retry };
    P.info = null; P.native = false; P.offset = 0; P.lyr = null;
    useEl('video'); laneUI(); showItem(P.item);
    $('#artist').textContent = [c.group, c.country].filter(Boolean).join(' · ') || 'TV en vivo';
    $('#chips').innerHTML = `<span class="chip warn">● en vivo</span><span class="chip">TV</span>`;
    if (S.view === 'tv') paint();
    const u = await sk.inv('tv:url', c.url, { ua: c.ua, ref: c.ref, key });
    if (tok !== P.token) return;
    if (!u || u.error) return toast(u && u.error || 'No pude abrir el canal');
    if (window.isCasting && isCasting()) toast('Los canales en vivo se ven aquí; transmitirlos a la tele llegará después');
    v.src = u; P.loading = true;
    try { await v.play(); }
    catch (er) { P.loading = false; return; } // el aviso lo da el manejo de errores de abajo
    P.loading = false;
    stamp(P.item.path); mediaSession(P.item);
  }
  window.playTv = playTv;
  // Un canal no es un archivo: si falla no se intenta «convertir el video»; si se cortó, se reconecta una vez
  const _fb = window.fallback;
  window.fallback = function (why) {
    const it = P.item;
    if (it && it.tv) {
      busy(false);
      if (it.started && !it.retry) { toast('Se cortó la señal; reconectando…'); return playTv({ ...it, name: it.station }, P.tvList, P.tvIdx, true); }
      if (!it.failShown) { it.failShown = true; toast(`${it.station} no responde ahora mismo. Prueba otro canal.`); }
      return;
    }
    return _fb.apply(this, arguments);
  };
  onMedia('playing', () => { const it = P.item; if (it && it.tv) { it.started = true; setTimeout(() => { if (P.item === it) it.retry = false; }, 30000); } });
  function curList() { return P.tvList === 's' ? srcList : P.tvList === 'a' && allRes ? allRes.results : tvs(); }
  function tvStep(d) {
    const L = curList(); if (!L.length) return;
    let i = (P.tvIdx == null || P.tvIdx < 0 ? L.findIndex(x => P.item && x.url === P.item.url) : P.tvIdx) + d;
    if (i < 0) i = L.length - 1; if (i >= L.length) i = 0;
    playTv(L[i], P.tvList, i);
  }
  // anterior / siguiente y la reconexión de la radio sirven también para la TV
  const _step = window.radioStep;
  window.radioStep = function (d) { if (P.item && P.item.tv) return tvStep(d); return _step(d); };
  const _play = window.playRadio;
  window.playRadio = function (st) { if (st && P.item && P.item.tv && (st.tv || st.url === P.item.url)) return playTv({ ...P.item, ...st, name: P.item.station }, P.tvList, P.tvIdx, true); return _play.apply(this, arguments); };
  { const _label = window.labelNow; window.labelNow = function () { _label(); if (P.item && P.item.tv) $('#label').textContent = 'tv en vivo'; }; }

  /* ---------- ajustes ---------- */
  const _sx = window.settingsExtra, _ss = window.settingsExtraSave;
  window.settingsExtra = () => (_sx ? _sx() : '') + `
    <div class="section" style="margin-top:14px">TV EN VIVO</div>
    <label><input type="checkbox" id="oTv" ${S.tv !== false ? 'checked' : ''}><span>Televisión en vivo por internet<small>Canales gratuitos y legales (catálogo iptv-org). Usa internet.</small></span></label>
    <label><input type="checkbox" id="oTvX" ${S.tvExtra !== false ? 'checked' : ''}><span>Servicios extra<small>Canales gratis con publicidad de Pluto TV, Plex, Samsung TV Plus y otros (lista Free-TV).</small></span></label>`;
  window.settingsExtraSave = () => { if (_ss) _ss(); const a = $('#oTv'), b = $('#oTvX'); if (a && b) { const ch = b.checked !== (S.tvExtra !== false); save({ tv: a.checked, tvExtra: b.checked }); if (ch) sources = []; if (S.view === 'tv') renderTv(); } };
})();
