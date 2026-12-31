// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Seba & King 1.7 — TV en vivo, más fácil.
   Arriba manda el buscador con los filtros adentro (país, idioma, tipo y servicio). Primero se filtra y
   después aparecen los canales, en cuadrícula y por páginas: nada de scroll sin fin.
   Tres modos: En vivo (canales), Películas y series (a la carta, libres y legales) y Mis canales.
   Contra los cortes: calidad según la conexión, colchón antes de arrancar y, si se traba, baja la calidad sola. */
(() => {
  const box = $('#view-tv');
  const tvs = () => (S.tvs = S.tvs || []);
  const favs = () => (S.tvFav = S.tvFav || []);   // 1.7.2: favoritos (canales y títulos a la carta)
  const favKey = c => c.vod ? 'vod:' + c.vod : c.url;
  const isFav = c => favs().some(f => favKey(f) === favKey(c));
  const F = { q: '', country: '', lang: '', tipo: '', svc: '' };          // filtros de En vivo
  const V = { q: '', cat: 'all', lang: '', sort: 'pop' };
  const M = { q: '', country: '', lang: '', tipo: '' };                    // 1.7.2: filtros de Mis canales
  const TIPO_ES = { news: 'Noticias', sports: 'Deportes', movies: 'Películas', series: 'Series', mono: 'Canales de una serie', anime: 'Anime', kids: 'Infantil y animación', music: 'Música', docs: 'Documentales', culture: 'Cultura y educación', ent: 'Entretenimiento', general: 'Generalistas', religion: 'Religión', shop: 'Compras', adult: 'Adultos +18' };
  // 1.7.3: categorías propias + selector de categoría
  const ucats = () => (S.tvCats = Array.isArray(S.tvCats) ? S.tvCats : []);
  const tipoName = k => TIPO_ES[k] || ((ucats().find(x => x.id === k) || {}).name) || String(k || '').replace(/^u:/, '');
  function catSelect(id, cur, auto) {
    const o = [...(auto ? [['', 'Automática (según la lista)']] : [['', 'Sin cambiar']]), ...Object.entries(TIPO_ES).filter(([k]) => k !== 'mono'), ...ucats().map(x => [x.id, x.name])];
    return `<label class="fld"><span>Categoría para estos canales</span><select id="${id}" class="catsel">${o.map(([k, l]) => `<option value="${esc(k)}" ${k === (cur || '') ? 'selected' : ''}>${esc(l)}${k === 'adult' ? ' · pide confirmar la edad' : ''}</option>`).join('')}<option value="__new">+ Crear una categoría nueva…</option></select></label><label class="fld catnew" hidden><span>Nombre de la categoría nueva</span><input id="${id}N" placeholder="Ej.: Clásicos de los 80"></label>`;
  }
  function wireCatSelect(id) { const sel = $('#' + id); if (!sel) return; sel.onchange = () => { const nw = sel.closest('.fld').nextElementSibling; nw.hidden = sel.value !== '__new'; if (!nw.hidden) $('#' + id + 'N').focus(); }; }
  // Devuelve la categoría elegida (creándola si es nueva); null si falta el nombre
  function readCat(id) {
    const sel = $('#' + id); if (!sel) return '';
    if (sel.value !== '__new') return sel.value;
    const name = ($('#' + id + 'N').value || '').trim(); if (!name) { toast('Escribe el nombre de la categoría nueva'); return null; }
    if (/^(adult[oa]s?|\+?18\+?|xxx)$/i.test(name)) return 'adult';
    const ex = ucats().find(x => x.name.toLowerCase() === name.toLowerCase()) || Object.entries(TIPO_ES).find(([, l]) => l.toLowerCase() === name.toLowerCase());
    if (ex) return ex.id || ex[0];
    const c = { id: 'u:' + name, name }; ucats().push(c); save({ tvCats: S.tvCats }); sk.inv('tv:cats', S.tvCats); return c.id;
  }
  const applyCat = (x, cat) => { if (!cat) return x; x.tipos = [cat]; x.forced = cat; if (cat === 'adult') x.adult = true; else delete x.adult; return x; };
  const isAdultC = c => !!(c && (c.adult || (c.tipos || []).includes('adult')));                  // filtros de Películas y series
  let mode = null, res = null, page = 0, busyQ = false, qTimer = 0, tvKey = 0, vres = null, vpage = 0, vbusy = false, reqN = 0;
  const icSearch = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const icX = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const icMore = '<svg viewBox="0 0 24 24" class="fill"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  const icStar = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  const QUICK = [['country', 'CO', 'Colombia'], ['lang', 'Spanish', 'En español'], ['tipo', 'movies', 'Películas'], ['tipo', 'series', 'Series'], ['tipo', 'mono', 'Canales de una serie'], ['tipo', 'anime', 'Anime'], ['tipo', 'news', 'Noticias'], ['tipo', 'sports', 'Deportes'], ['tipo', 'kids', 'Infantil'], ['tipo', 'music', 'Música'], ['tipo', 'docs', 'Documentales'], ['svc', 'Pluto TV', 'Pluto TV'], ['svc', 'Samsung TV Plus', 'Samsung TV Plus'], ['svc', 'YouTube en vivo', 'YouTube']];
  const VQUICK = [['local', '1', 'En tu equipo'], ['net', '1', 'Internet Archive'], ['cat', 'films', 'Películas'], ['cat', 'tv', 'Series de TV'], ['cat', 'noir', 'Cine negro'], ['cat', 'scifi', 'Ciencia ficción y terror'], ['cat', 'western', 'Western'], ['cat', 'anim', 'Animación'], ['cat', 'comedy', 'Comedia'], ['cat', 'silent', 'Cine mudo'], ['lang', 'spa', 'En español']];
  const LABEL = { country: 'País', lang: 'Idioma', tipo: 'Tipo', svc: 'Servicio' };
  const hasF = () => !!(F.q.trim() || F.country || F.lang || F.tipo || F.svc);
  const facetName = (k, val) => { const f = res && res.facets && res.facets[k]; const x = f && f.find(e => e[0] === val); return x ? x[1] : (k === 'country' && val === 'CO' ? 'Colombia' : k === 'lang' && val === 'Spanish' ? 'Español' : val); };

  /* ---------- cuadrícula ---------- */
  function tile(c, k, kind) {
    const on = P.item && P.item.tv && P.item.url === c.url;
    const saved = tvs().some(x => x.url === c.url);
    const meta = [c.svc && c.svc !== 'Canales abiertos' ? c.svc : '', c.country].filter(Boolean).join(' · ') || c.group || '';
    const tags = (c.geo ? '<i class="tg" title="Puede no verse desde tu país">región</i>' : '') + (c.not247 ? '<i class="tg" title="No transmite todo el día">horario</i>' : '');
    const fv = (isFav(c) && kind === 'm' ? '<i class="tfav" title="En favoritos">★</i>' : '') + (isAdultC(c) ? '<i class="t18" title="Contenido para adultos">+18</i>' : '');
    const act = kind === 'f' ? `<button class="tact on" data-fdel="${k}" title="Quitar de favoritos" aria-label="Quitar de favoritos">${icStar}</button>` : kind === 'm' ? `<button class="tact" data-tdel="${k}" title="Quitar de mis canales" aria-label="Quitar">${icX}</button>` : `<button class="tact ${isFav(c) ? 'on' : ''}" data-tsave="${k}" title="${isFav(c) ? 'Quitar de favoritos' : 'Agregar a favoritos'}" aria-label="Favorito">${icStar}</button>`;
    const sb = kind === 'm' && selMode ? `<i class="tsel ${SEL.has(c.url) ? 'on' : ''}">${SEL.has(c.url) ? '✓' : ''}</i>` : '';
    return `<div class="tile ${on ? 'on' : ''} ${isAdultC(c) && !S.tvAdult ? 'locked' : ''} ${sb ? 'selmode' : ''}" data-t${kind}="${k}" title="${esc(c.name)}"><div class="tlogo">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc((c.name || '?').slice(0, 2))}</span>${on ? '<em>● al aire</em>' : ''}${fv}${sb}${Rate.badge('ch:' + c.url)}</div><b>${esc(c.name)}</b><small>${esc(meta)}${tags}</small>${act}</div>`;
  }
  function vtile(x, k) {
    return `<div class="tile vod" data-tv="${k}" title="${esc(x.title)}"><div class="tlogo poster"><img src="${esc(x.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(x.title.slice(0, 2))}</span><i class="tloc net" title="En línea · Internet Archive">🌐</i>${isFav({ vod: x.id }) ? '<i class="tfav">★</i>' : ''}${Rate.badge('vod:' + x.id)}</div><b>${esc(x.title)}</b><small>${esc([x.year, x.runtime].filter(Boolean).join(' · '))}</small></div>`;
  }

  /* ---------- cabecera: modo, buscador y filtros ---------- */
  function head() {
    const nm = tvs().length;
    const seg = `<div class="seg tvmode"><button data-mode="live" class="${mode === 'live' ? 'on' : ''}">En vivo</button><button data-mode="vod" class="${mode === 'vod' ? 'on' : ''}">Películas y series</button><button data-mode="fav" class="${mode === 'fav' ? 'on' : ''}">★ Favoritos${favs().length ? ` <small>${favs().length}</small>` : ''}</button><button data-mode="mine" class="${mode === 'mine' ? 'on' : ''}">Mis canales${nm ? ` <small>${nm}</small>` : ''}</button></div>`;
    const more = `<button class="ic sm" id="tvMore" title="Más opciones" aria-label="Más opciones">${icMore}</button>`;
    if (mode === 'fav') return `<div class="tvtop"><div class="tvrow1">${seg}<span class="sp"></span>${more}</div><div class="muted" style="font-size:11.5px">Clic derecho sobre cualquier canal o película → «Agregar a favoritos».</div></div>`;
    if (mode === 'mine') {
      const mf = mineFacets(), fb = (k, l) => { const o = mf[k].find(x => x[0] === M[k]); return `<button class="fbtn ${M[k] ? 'on' : ''}" data-mf="${k}"><span>${l}</span><b>${M[k] ? esc(o ? o[1] : M[k]) : 'Todos'}</b>${M[k] ? `<i class="fx" data-mclr="${k}" title="Quitar">×</i>` : ''}</button>`; };
      const mclr = (M.q || M.country || M.lang || M.tipo) ? '<button class="fclear" id="mClr">Limpiar filtros</button>' : '';
      return `<div class="tvtop"><div class="tvrow1">${seg}<span class="sp"></span>${mclr}${more}</div>
      ${selMode ? `<div class="tvrow2 selbar"><b id="selN">${SEL.size} marcados</b><button class="link" id="selAll">Marcar los visibles</button><button class="link" id="selNone">Ninguno</button><span class="sp"></span><button class="pill danger" id="selDel">Quitar marcados</button><button class="pill" id="selDone">Listo</button></div>`
        : `<div class="tvrow2"><button class="pill acc" id="tvAdd">+ Canal</button><button class="pill" id="tvImp">Importar M3U</button>${nm ? '<button class="pill" id="selOn">Seleccionar</button><button class="link" id="tvExp">Exportar</button>' : ''}</div>`}
      ${nm ? `<div class="tvsearch">${icSearch}<input id="mineQ" type="search" autocomplete="off" spellcheck="false" placeholder="Busca en tus canales: nombre, grupo, país…" value="${esc(M.q)}"></div>
      <div class="tvfilters">${fb('country', 'País')}${fb('lang', 'Idioma')}${fb('tipo', 'Tipo')}</div>` : ''}</div>`;
    }
    const isV = mode === 'vod', st = isV ? V : F;
    const ph = isV ? 'Busca una película, serie, director…' : 'Busca un canal, una serie, un tema o un país…';
    let fl = '';
    if (isV) {
      const cats = (vres && vres.cats) || [['all', 'Todo']], langs = (vres && vres.langs) || [['', 'Todos los idiomas']];
      const cn = (cats.find(c => c[0] === V.cat) || cats[0])[1], ln = (langs.find(l => l[0] === V.lang) || langs[0])[1];
      fl = `<button class="fbtn ${V.cat !== 'all' ? 'on' : ''}" data-vf="cat"><span>Categoría</span><b>${esc(cn)}</b></button><button class="fbtn ${V.lang ? 'on' : ''}" data-vf="lang"><span>Idioma</span><b>${esc(ln)}</b></button><button class="fbtn" data-vf="sort"><span>Orden</span><b>${{ pop: 'Más vistas', new: 'Recientes', year: 'Más antiguas', title: 'Por nombre' }[V.sort]}</b></button>`;
    } else {
      fl = Object.keys(LABEL).map(k => `<button class="fbtn ${F[k] ? 'on' : ''}" data-ff="${k}"><span>${LABEL[k]}</span><b>${F[k] ? esc(facetName(k, F[k])) : 'Todos'}</b>${F[k] ? `<i class="fx" data-fclr="${k}" title="Quitar">×</i>` : ''}</button>`).join('');
    }
    const quick = (isV ? VQUICK : QUICK).map(([k, val, l]) => `<button class="chip ${st[k] === val ? 'on' : ''}" data-${isV ? 'vq' : 'fq'}="${k}" data-val="${esc(val)}">${esc(l)}</button>`).join('');
    const clear = (isV ? (V.q || V.cat !== 'all' || V.lang || V.local || V.net) : hasF()) ? '<button class="fclear" id="tvClr">Limpiar filtros</button>' : '';
    return `<div class="tvtop"><div class="tvrow1">${seg}<span class="sp"></span>${clear}${more}</div>
      <div class="tvsearch">${icSearch}<input id="tvQ" type="search" autocomplete="off" spellcheck="false" placeholder="${ph}" value="${esc(st.q)}"></div>
      <div class="tvfilters">${fl}</div>
      <div class="tvquickw"><span class="tql">Atajos</span><div class="tvquick ${S.tvQuickOpen ? 'open' : ''}">${quick}</div><button class="tqmore" id="tvQm" hidden>${S.tvQuickOpen ? 'Menos ▴' : 'Más ▾'}</button></div>
      </div>`;
  }
  /* ---------- cuerpo ---------- */
  function body() {
    if (mode === 'mine') return mineHtml();
    if (mode === 'fav') return favHtml();
    if (mode === 'vod') return vodHtml();
    if (busyQ && !res) return '<div class="muted libprog"><span class="spin"></span><span>Trayendo el catálogo de canales… (la primera vez tarda un poco)</span></div>';
    if (res && res.error) return `<div class="empty"><b>No pude traer los canales</b>${esc(res.error)}<br><button class="pill" data-retry="1" style="margin-top:10px">Reintentar</button></div>`;
    if (!hasF()) {
      const n = res ? res.total : 0;
      let h = `<div class="tvhint"><b>¿Qué quieres ver?</b><span>Elige un filtro de arriba o escribe en el buscador${n ? ` · ${n.toLocaleString('es')} canales gratis disponibles` : ''}.</span></div>`;
      if (favs().length) h += '<div class="section">★ FAVORITOS</div><div class="tgrid posters">' + favs().slice(0, 12).map(favTile).join('') + '</div><div style="height:12px"></div>';
      if (res && res.facets) {
        h += '<div class="section">POR TIPO</div><div class="tvcats">' + res.facets.tipo.map(([k, l, c]) => `<button class="tcat" data-fq="tipo" data-val="${k}"><b>${esc(l)}</b><small>${c.toLocaleString('es')}</small></button>`).join('') + '</div>';
        h += '<div class="section">SERVICIOS</div><div class="tvcats">' + res.facets.svc.slice(0, 12).map(([k, l, c]) => `<button class="tcat" data-fq="svc" data-val="${esc(k)}"><b>${esc(l)}</b><small>${c.toLocaleString('es')}</small></button>`).join('') + '</div>';
      }
      if (tvs().length) h += '<div class="section">MIS CANALES</div><div class="tgrid posters">' + tvs().slice(0, 12).map((c, k) => tile(c, k, 'm')).join('') + '</div>';
      return h;
    }
    if (!res) return '';
    const f = [F.country && facetName('country', F.country), F.lang && facetName('lang', F.lang), F.tipo && facetName('tipo', F.tipo), F.svc].filter(Boolean).join(' · ');
    let h = `<div class="libbar tvcount"><span class="section">${res.total.toLocaleString('es')} CANAL${res.total === 1 ? '' : 'ES'}</span><small class="muted">${esc(f)}${F.q ? ` · «${esc(F.q)}»` : ''}</small><span class="sp"></span>${busyQ ? '<span class="spin"></span>' : ''}</div>`;
    if (!res.items.length) return h + `<div class="empty">Nada con esos filtros. Prueba quitando alguno.</div>`;
    h += '<div class="tgrid posters">' + res.items.map((c, k) => tile(c, k, 'q')).join('') + '</div>';
    if ((page + 1) * res.size < res.total) h += `<div class="tvmore"><button class="pill" data-page="${page + 1}">Ver más (${Math.min(res.size, res.total - (page + 1) * res.size)})</button><small class="muted">página ${page + 1} de ${Math.ceil(res.total / res.size)}</small>${page ? '<button class="link" data-page="0">Volver al inicio</button>' : ''}</div>`;
    else if (page) h += '<div class="tvmore"><button class="link" data-page="0">Volver al inicio</button></div>';
    return h;
  }
  function favTile(c, k) { return c.vod ? `<div class="tile vod" data-tf="${k}" title="${esc(c.name)}"><div class="tlogo poster">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc((c.name || '?').slice(0, 2))}</span></div><b>${esc(c.name)}</b><small>${esc(c.year || 'a la carta')}</small><button class="tact on" data-fdel="${k}" title="Quitar de favoritos">${icStar}</button></div>` : tile(c, k, 'f'); }
  function favHtml() {
    const R = Rate.list(['ch', 'ser', 'mov', 'vod']);
    let h = '';
    if (R.length) h += '<div class="libbar tvcount"><span class="section">MIS RANKINGS</span><small class="muted">lo que más te gusta, de mayor a menor</small></div><div class="tgrid posters">' + R.slice(0, 60).map(([k, x]) => `<div class="tile vod" data-rk2="${esc(k)}" title="${esc(x.name || '')}"><div class="tlogo poster ${x.kind === 'ch' ? 'logo' : ''}" ${x.kind === 'ser' && x.first ? `data-cover="${esc(x.first)}"` : x.kind === 'mov' && x.path ? `data-cover="${esc(x.path)}"` : ''}>${x.logo ? `<img src="${esc(x.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span>${esc((x.name || '?').slice(0, 2))}</span><i class="tmy">★${x.r}</i></div><b>${esc(x.name || '')}</b><small>${{ ch: 'canal', ser: 'serie', mov: 'película', vod: 'a la carta' }[x.kind] || ''}</small></div>`).join('') + '</div><div style="height:12px"></div>';
    if (!favs().length) return h + '<div class="empty"><b>Aún no tienes favoritos</b>Haz clic derecho sobre un canal (en En vivo o en Mis canales) o sobre una película o serie y elige «Agregar a favoritos». Quedan aquí, a un clic. Con «Calificar…» armas tus rankings.</div>';
    return h + '<div class="libbar tvcount"><span class="section">★ FAVORITOS</span></div><div class="tgrid posters">' + favs().map(favTile).join('') + '</div>';
  }
  function mineFacets() {
    const f = { country: {}, lang: {}, tipo: {} }, nm = { country: {}, lang: {} };
    for (const c of tvs()) {
      (c.countries || []).forEach((x, i) => { f.country[x] = (f.country[x] || 0) + 1; nm.country[x] = (c.countryNames || [])[i] || x; });
      (c.langs || []).forEach((x, i) => { f.lang[x] = (f.lang[x] || 0) + 1; nm.lang[x] = (c.langNames || [])[i] || x; });
      (c.tipos || []).forEach(x => { f.tipo[x] = (f.tipo[x] || 0) + 1; });
    }
    const so = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, c]) => [k, n ? n[k] : tipoName(k), c]);
    return { country: so(f.country, nm.country), lang: so(f.lang, nm.lang), tipo: so(f.tipo) };
  }
  const mnorm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function mineVisible() {
    const toks = mnorm(M.q).split(/\s+/).filter(Boolean);
    return tvs().map((c, k) => [c, k]).filter(([c]) => (!M.country || (c.countries || []).includes(M.country)) && (!M.lang || (c.langs || []).includes(M.lang)) && (!M.tipo || (c.tipos || []).includes(M.tipo))
      && (!toks.length || toks.every(t => mnorm([c.name, c.group, c.svc, ...(c.countryNames || []), ...(c.langNames || []), ...(c.tipos || []).map(tipoName)].join(' ')).includes(t))));
  }
  // Clasifica (tipo, idioma, país) los canales guardados que aún no lo están: así se pueden filtrar
  let classifying = false;
  async function ensureClassified() {
    if (classifying) return; const need = tvs().filter(c => !c.tipos && !c.forced); if (!need.length) return;
    classifying = true;
    try {
      const r = await sk.inv('tv:classify', need.map(c => ({ name: c.name, url: c.url, group: c.group, country: c.countryCode || '', lang: c.lang || '', tvgId: c.tvgId || '', adult: c.adult })));
      const by = new Map((r || []).map(x => [x.url, x]));
      for (const c of tvs()) { const x = by.get(c.url); if (x && !c.tipos) Object.assign(c, { tipos: x.tipos, langs: x.langs, countries: x.countries, countryNames: x.countryNames, langNames: x.langNames, adult: x.adult }); }
      save({ tvs: S.tvs });
    } catch (e) {}
    classifying = false;
    if (mode === 'mine') { repaintHead(); paint(true); }
  }
  function mineHtml() {
    const vis = mineVisible();
    let h = tvs().length ? (vis.length ? `<div class="libbar tvcount"><span class="section">${vis.length} DE ${tvs().length} CANALES</span></div><div class="tgrid posters">` + vis.map(([c, k]) => tile(c, k, 'm')).join('') + '</div>' : '<div class="empty">Ninguno de tus canales coincide con esos filtros.</div>') : '<div class="empty"><b>Aún no tienes canales guardados</b>Agrégalos con «+ Canal», importa una lista .m3u, o en «En vivo» haz clic derecho sobre un canal → «Guardar en Mis canales».</div>';
    const own = (window.__tvSources || []).filter(s => s.custom);
    h += `<div class="section" style="margin-top:14px">MIS FUENTES <small style="letter-spacing:0;font-weight:400">· listas M3U que conectas tú, bajo tu decisión</small></div><div class="row-btns srcs">${own.map(s => `<span class="chip srcchip" data-srcedit="${s.id}" title="Editar esta fuente">${esc(s.name)} <i class="ce">✎</i><i class="cx" data-srcdel="${s.id}" title="Quitar esta fuente">×</i></span>`).join('')}<button class="chip add" data-srcadd="1">+ Fuente</button></div>`;
    if (own.length) h += '<div class="muted" style="font-size:11.5px;padding:4px 2px">Toca una fuente para editarla o ver sus canales. Sus canales aparecen en «En vivo», en el filtro Servicio, con el nombre que le pusiste.</div>';
    if (tvs().length) h += '<div class="muted" style="font-size:11.5px;padding:8px 2px 0">Clic derecho sobre un canal: favoritos, editar, copiar la dirección o quitarlo.</div>';
    return h;
  }
  /* ---------- 1.7.2 · tu videoteca dentro de Películas y series ---------- */
  // Las series de la biblioteca (por nombre de capítulo y carpeta) quedan como «canales» con sus temporadas;
  // lo demás se agrupa por la carpeta donde está (Películas, Documentales…). Arte: poster/folder.jpg de la
  // carpeta o, si no hay, un cuadro tomado del video.
  let loc = null, locBusy = false, locView = null;
  const icDisk = '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="16.5" cy="12" r="1.3" class="fill"/><path d="M6.5 12h5"/></svg>';
  const SEASON_DIR = /^(temporada|season|saison|staffel|t|s)\s*\d{1,2}$/i;
  const serDir = s => { const d = dirOf(s.eps[0].path); return SEASON_DIR.test(base(d).trim()) ? dirOf(d) : d; };
  const asItemL = x => ({ path: x.path, kind: 'video', title: x.title || stem(x.path), year: x.year, duration: x.duration, series: x.series, season: x.season, episode: x.episode, seasonLabel: x.seasonLabel });
  async function loadLocal(fresh) {
    if (locBusy) return; locBusy = true;
    try {
      const items = await libItems('video', fresh);
      const ser = seriesOf(items), inSer = new Set(ser.flatMap(x => x.eps.map(e => e.path)));
      const g = new Map(), dirs = new Map();
      for (const x of items) { if (inSer.has(x.path)) continue; const d = dirOf(x.path), k = base(d) || 'Videos'; if (!g.has(k)) { g.set(k, []); dirs.set(k, d); } g.get(k).push(x); }
      const yr = x => +(x.year || movClean(stem(x.path)).year) || 0;
      for (const l of g.values()) l.sort((a, b) => yr(a) - yr(b) || natural(a.title || stem(a.path), b.title || stem(b.path)));
      // 1.7.6: varias películas en su propia carpeta (que no sea la raíz ni «Películas», «Videos»…) = una saga
      let roots = new Set(); try { const sum = await sk.inv('lib:summary'); roots = new Set((sum.folders || []).map(f => f.path.replace(/[\\/]+$/, ''))); } catch (e) {}
      const GENERIC_DIR = /^(pel[ií]culas?|movies?|films?|videos?|v[ií]deos|cine|descargas|downloads|mis videos|my videos)$/i;
      const groups = [...g.entries()].sort((a, b) => natural(a[0], b[0])).map(([name, l]) => ({ name, l, dir: dirs.get(name), saga: l.length >= 2 && l.length <= 12 && !roots.has(dirs.get(name).replace(/[\\/]+$/, '')) && !GENERIC_DIR.test(name.trim()) }));
      loc = { ser, groups: groups.map(x => [x.name, x.l, x]), n: items.length };
    } catch (e) { loc = { ser: [], groups: [], n: 0 }; }
    locBusy = false;
  }
  const match = (t, q) => !q || norm(t).includes(q);
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // 1.7.3: nombre propio (si lo cambiaste) y búsqueda de carátula en internet
  const vnames = () => (S.vidNames = S.vidNames && typeof S.vidNames === 'object' ? S.vidNames : {});
  const serName = x => vnames()['ser:' + x.name] || x.name;
  function movClean(t) {
    let s = String(t || ''); let year = ''; const y = /[\[(. _-]((?:19|20)\d{2})[\]). _-]?/.exec(s + ' '); if (y) year = y[1];
    s = s.replace(/[._]+/g, ' ').replace(/[\[(][^\])]*[\])]/g, ' ').replace(/\b(2160p|1080p|720p|480p|4k|uhd|hdr|x26[45]|h ?26[45]|hevc|web-?dl|webrip|bluray|brrip|bdrip|dvdrip|hdtv|aac|ac3|dts|latino|castellano|subtitulad[oa]|dual|multi|proper|repack|extended|remastered)\b.*$/i, ' ').replace(/\b(19|20)\d{2}\b\s*$/, ' ').replace(/\s+/g, ' ').trim();
    return { title: s || String(t || ''), year };
  }
  const movName = x => vnames()[x.path] || movClean(x.title && x.title !== stem(x.path) ? x.title : stem(x.path)).title;
  const movYear = x => x.year || movClean(stem(x.path)).year;
  const akSer = x => esc(JSON.stringify({ k: 'serie', n: serName(x), y: '' }));
  const akMov = x => esc(JSON.stringify({ k: 'peli', n: movName(x), y: String(movYear(x) || '') }));
  // Elegir o cambiar la carátula: las que encuentra internet, una imagen del equipo o un cuadro del video
  async function coverDlg(kind, name, year, framePath, done) {
    const key = (await sk.inv('art:get', kind, name, year, false) || {}).key;
    const draw = async q => {
      $('#cvGrid').innerHTML = '<div class="muted libprog"><span class="spin"></span><span>Buscando carátulas…</span></div>';
      const r = await sk.inv('art:candidates', kind, q, year);
      const L = (r && r.list) || [];
      $('#cvGrid').innerHTML = L.length ? L.map((c, i) => `<button class="cvopt" data-cv="${i}" title="${esc(c.title)}"><img src="${esc(c.thumb)}" alt="" referrerpolicy="no-referrer"><b>${esc(c.title)}</b><small>${esc([c.year, c.rating ? '★ ' + c.rating : '', c.src].filter(Boolean).join(' · '))}</small></button>`).join('') : `<div class="muted" style="padding:10px">${esc(r && r.error || 'No encontré carátulas con ese nombre. Prueba con otro o usa una imagen tuya.')}</div>`;
      $('#cvGrid').onclick = async e => { const b = e.target.closest('[data-cv]'); if (!b) return; const c = L[+b.dataset.cv]; toast('Guardando carátula…'); const o = await sk.inv('art:set', key, { img: c.img, title: c.title, year: c.year, rating: c.rating, src: c.src, genres: c.genres }); $('#dlg').hidden = true; o && !o.error ? (toast('Carátula actualizada'), done && done()) : toast(o && o.error || 'No pude guardar la carátula'); };
    };
    dialog(kind === 'serie' ? 'Carátula de la serie' : 'Carátula de la película', `<div class="cvbar"><input id="cvQ" value="${esc(name)}" placeholder="Nombre para buscar"><button class="pill" id="cvGo">Buscar</button></div><div class="cvgrid" id="cvGrid"></div>`,
      [{ t: 'Imagen de mi equipo…', f: () => { (async () => { const f = await sk.inv('art:pickFile'); if (!f) return; const o = await sk.inv('art:set', key, { file: f }); o && !o.error ? (toast('Carátula actualizada'), done && done()) : toast('No pude usar esa imagen'); })(); } },
       ...(framePath ? [{ t: 'Cuadro del video', f: () => { (async () => { const o = await sk.inv('art:set', key, { frame: framePath }); o && !o.error ? (toast('Carátula actualizada'), done && done()) : toast(o && o.error || 'No pude tomar el cuadro'); })(); } }] : []),
       { t: 'Cerrar', pri: 1 }]);
    $('#dlg .box').classList.add('wide');
    $('#cvGo').onclick = () => draw($('#cvQ').value.trim() || name);
    $('#cvQ').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('#cvGo').click(); };
    draw(name);
  }
  function renameDlg(origKey, cur, kind, done) {
    dialog(kind === 'serie' ? 'Nombre de la serie' : 'Nombre de la película', `<label class="fld"><span>Nombre</span><input id="rnN" value="${esc(cur)}"></label><div class="muted" style="font-size:11.5px;margin-top:6px">Con el nombre nuevo se vuelve a buscar la carátula en internet (si no la elegiste a mano). El archivo no cambia.</div>`,
      [{ t: 'Volver al nombre original', f: () => { delete vnames()[origKey]; save({ vidNames: S.vidNames }); done && done(); } }, { t: 'Cancelar' }, { t: 'Guardar', pri: 1, f: () => { const n = $('#rnN').value.trim(); if (!n) { toast('Escribe un nombre'); return false; } vnames()[origKey] = n; save({ vidNames: S.vidNames }); toast('Nombre actualizado'); done && done(); } }]);
    setTimeout(() => { const i = $('#rnN'); if (i) { i.focus(); i.select(); } }, 50);
  }
  function locTileSer(x, i) {
    const W = S.watched || {}, seen = x.eps.filter(e => W[e.path]).length, seasons = new Set(x.eps.map(e => e.season)).size;
    return `<div class="tile vod loc" data-ls="${i}" title="${esc(serName(x))}"><div class="tlogo poster" data-ak="${akSer(x)}" data-art="${esc(JSON.stringify([serDir(x), dirOf(x.eps[0].path)]))}" data-cover="${esc(x.eps[0].path)}"><span>${esc(serName(x).slice(0, 2))}</span><i class="tloc" title="En tu equipo">${icDisk}</i>${Rate.badge('ser:' + x.name)}</div><b>${esc(serName(x))}</b><small>${seasons > 1 ? seasons + ' temporadas · ' : ''}${x.eps.length} cap.${seen ? ` · ${seen} vistos` : ''}</small></div>`;
  }
  function locTileVid(x, gi, i) {
    const W = S.watched || {};
    return `<div class="tile vod loc" data-lv="${gi}:${i}" title="${esc(movName(x))}"><div class="tlogo poster" data-ak="${akMov(x)}" data-cover="${esc(x.path)}"><span>${esc(movName(x).slice(0, 2))}</span><i class="tloc" title="En tu equipo">${icDisk}</i>${W[x.path] ? '<em class="seen">✓ vista</em>' : ''}${Rate.badge('mov:' + x.path)}</div><b>${esc(movName(x))}</b><small>${esc([movYear(x), x.duration ? fmt(x.duration) : ''].filter(Boolean).join(' · ') || 'en tu equipo')}</small></div>`;
  }
  function localHtml() {
    if (!loc) return locBusy ? '<div class="muted libprog"><span class="spin"></span><span>Leyendo tu videoteca…</span></div>' : '';
    if (!loc.n) return V.local ? '<div class="empty"><b>Tu videoteca está vacía</b>Agrega tus carpetas de videos en Biblioteca (lado Video) y aparecerán aquí, con sus series por temporadas.</div>' : '';
    const q = norm(V.q.trim());
    const ser = loc.ser.map((x, i) => [x, i]).filter(([x]) => match(x.name, q) || match(serName(x), q) || x.eps.some(e => match(e.title || stem(e.path), q)));
    let h = '';
    if (ser.length) h += `<div class="libbar tvcount"><span class="section">${icDisk} SERIES EN TU EQUIPO</span><small class="muted">${ser.length}</small></div><div class="tgrid posters">${ser.map(([x, i]) => locTileSer(x, i)).join('')}</div><div style="height:10px"></div>`;
    const sagas = loc.groups.map((g, gi) => [g, gi]).filter(([g]) => g[2] && g[2].saga && (match(g[0], q) || g[1].some(x => match(movName(x), q))));
    if (sagas.length) h += `<div class="libbar tvcount"><span class="section">${icDisk} SAGAS Y COLECCIONES</span><small class="muted">${sagas.length}</small></div><div class="tgrid posters">${sagas.map(([g, gi]) => `<div class="tile vod loc" data-lsg="${gi}" title="${esc(g[0])}"><div class="tlogo poster" data-ak="${esc(JSON.stringify({ k: 'peli', n: movClean(g[0]).title, y: '' }))}" data-art="${esc(JSON.stringify([g[2].dir]))}" data-cover="${esc(g[1][0].path)}"><span>${esc(g[0].slice(0, 2))}</span><i class="tloc" title="En tu equipo">${icDisk}</i></div><b>${esc(g[0])}</b><small>${g[1].length} películas</small></div>`).join('')}</div><div style="height:10px"></div>`;
    loc.groups.forEach(([name, l, meta], gi) => {
      if (meta && meta.saga) return;
      const vis = l.map((x, i) => [x, i]).filter(([x]) => match(name, q) || match(x.title || stem(x.path), q) || match(movName(x), q));
      if (vis.length) h += `<div class="libbar tvcount"><span class="section">${icDisk} ${esc(name.toUpperCase())}</span><small class="muted">${vis.length} · en tu equipo</small></div><div class="tgrid posters">${vis.map(([x, i]) => locTileVid(x, gi, i)).join('')}</div><div style="height:10px"></div>`;
    });
    if (!h && V.local) h = '<div class="empty">Nada de tu videoteca con esa búsqueda.</div>';
    return h;
  }
  function serieHtml() {
    const x = loc && loc.ser[locView.serie]; if (!x) { locView = null; return vodHtml(); }
    const W = S.watched || {}, seasons = [...new Set(x.eps.map(e => e.season))].sort((a, b) => a - b);
    const sea = locView.season != null && seasons.includes(locView.season) ? locView.season : seasons[0];
    const nxt = x.eps.findIndex(e => !W[e.path]);
    let h = `<div class="serhead"><button class="link" data-lback="1">← Películas y series</button>
      <div class="serinfo"><div class="tlogo poster serposter" data-ak="${akSer(x)}" data-art="${esc(JSON.stringify([serDir(x), dirOf(x.eps[0].path)]))}" data-cover="${esc(x.eps[0].path)}"><span>${esc(serName(x).slice(0, 2))}</span></div>
      <div><b class="sertitle">${esc(serName(x))}</b><small class="muted">${icDisk} en tu equipo · ${seasons.length} temporada${seasons.length === 1 ? '' : 's'} · ${x.eps.length} capítulos</small>
      <div class="serrate"><span class="sermeta" id="serNet"></span>${Rate.stars('ser:' + x.name, Rate.get('ser:' + x.name), true)}<small class="muted">tu calificación</small></div>
      <div class="row-btns serbtns"><button class="link" data-lcover="1">Cambiar carátula</button><button class="link" data-lname="1">Cambiar nombre</button></div>
      <div class="row-btns" style="margin-top:8px"><button class="pill acc" data-lplay="${nxt < 0 ? 0 : nxt}">▶ ${nxt > 0 ? `Seguir: ${epTag(x.eps[nxt])}` : 'Ver desde el inicio'}</button></div></div></div>
      ${seasons.length > 1 ? `<div class="tvquick open" style="margin-top:10px">${seasons.map(n => `<button class="chip ${n === sea ? 'on' : ''}" data-lsea="${n}">${esc((x.eps.find(e => e.season === n) || {}).seasonLabel || 'Temporada ' + n)}</button>`).join('')}</div>` : ''}</div>`;
    h += '<div class="eplist">' + x.eps.map((e, i) => [e, i]).filter(([e]) => e.season === sea).map(([e, i]) => `<div class="eprow ${P.item && P.item.path === e.path ? 'on' : ''}" data-lplay="${i}"><div class="epth" data-cover="${esc(e.path)}"></div><div class="epmeta"><b>E${e.episode} · ${esc(e.title && e.title !== stem(e.path) ? e.title : stem(e.path))}</b><small>${[e.duration ? fmt(e.duration) : '', W[e.path] ? '✓ visto' : ''].filter(Boolean).join(' · ')}</small></div></div>`).join('') + '</div>';
    return h;
  }
  // Arte bajo demanda: solo lo que se ve en pantalla, de a dos a la vez
  const artQ = []; let artRun = 0;
  // se observa dentro de la zona con scroll, y con 400 px de adelanto para que ya estén al bajar
  let artIO = null;
  const ioFor = () => { const r = $('#tvScroll'); if (!artIO || artIO.root !== r) { if (artIO) artIO.disconnect(); artIO = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) { artIO.unobserve(en.target); artQ.push(en.target); } pumpArt(); }, { root: r, rootMargin: '400px 0px' }); } return artIO; };
  async function pumpArt() {
    while (artRun < 2 && artQ.length) {
      const el = artQ.shift(); artRun++;
      (async () => {
        let u = null, info = null;
        try {
          const ak = el.dataset.ak ? JSON.parse(el.dataset.ak) : null;
          // orden: la que elegiste a mano · la imagen de la carpeta · la de internet · un cuadro del video
          if (ak) { info = await sk.inv('art:get', ak.k, ak.n, ak.y, false); if (info && info.manual && info.url) u = info.url; }
          if (!u && el.dataset.art) u = await sk.inv('lib:folderArt', JSON.parse(el.dataset.art));
          if (!u && ak) { if (!(info && info.url) && !(info && info.none)) info = await sk.inv('art:get', ak.k, ak.n, ak.y, true); if (info && info.url) u = info.url; }
          if (!u && el.dataset.cover) u = await sk.inv('meta:cover', el.dataset.cover, 'video');
        } catch (e) {}
        if (!el.isConnected) return;
        if (u) { el.querySelectorAll(':scope > img').forEach(i => i.remove()); const im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = u; el.prepend(im); }
        if (info && info.rating && !el.querySelector('.trate') && !el.classList.contains('serposter')) el.insertAdjacentHTML('beforeend', `<i class="trate" title="Calificación del público (${esc(info.src || '')})">★ ${info.rating}</i>`);
        if (el.classList.contains('serposter') && info) { const m = $('#serNet'); if (m) m.innerHTML = [info.rating ? `<b>★ ${info.rating}</b> público (${esc(info.src)})` : '', (info.genres || []).join(' · ')].filter(Boolean).join(' · '); }
      })().finally(() => { artRun--; pumpArt(); });
    }
  }
  function wireArt() { if (!$('#tvScroll')) return; const io = ioFor(); $$('#tvBody [data-cover], #tvBody [data-art], #tvBody [data-ak]').forEach(el => { if (!el.dataset.wired) { el.dataset.wired = 1; io.observe(el); } }); }
  function playLocal(eps, i, serie) {
    if (S.lane !== 'video') setLane('video');
    if (serie) { setCH({ mode: 'serie', serie }); S.shuffle = false; $('#bShuffle').classList.remove('on'); save({ shuffle: false }); }
    P.queue = eps.map(asItemL); P.idx = -1; renderQueue(); playIndex(i);
  }

  function sagaHtml() {
    const g = loc && loc.groups[locView.saga]; if (!g) { locView = null; return vodHtml(); }
    const W = S.watched || {};
    return `<div class="serhead"><button class="link" data-lback="1">← Películas y series</button>
      <div class="serinfo"><div class="tlogo poster serposter" data-art="${esc(JSON.stringify([g[2].dir]))}" data-cover="${esc(g[1][0].path)}"><span>${esc(g[0].slice(0, 2))}</span></div>
      <div><b class="sertitle">${esc(g[0])}</b><small class="muted">${icDisk} en tu equipo · saga de ${g[1].length} películas</small>
      <div class="row-btns" style="margin-top:8px"><button class="pill acc" data-sgplay="0">▶ Ver la saga en orden</button></div></div></div></div>
      <div class="eplist">${g[1].map((x, i) => `<div class="eprow ${P.item && P.item.path === x.path ? 'on' : ''}" data-sgplay="${i}"><div class="epth" data-cover="${esc(x.path)}"></div><div class="epmeta"><b>${i + 1} · ${esc(movName(x))}</b><small>${[movYear(x), x.duration ? fmt(x.duration) : '', W[x.path] ? '✓ vista' : ''].filter(Boolean).join(' · ')}</small></div></div>`).join('')}</div>`;
  }
  function vodHtml() {
    if (locView && locView.saga != null) return sagaHtml();
    if (locView) return serieHtml();
    const lh = (V.local || V.q.trim() ? '' : chTiles()) + (V.net ? '' : localHtml());
    if (V.local) return lh;
    if (vbusy && !vres) return lh + '<div class="muted libprog"><span class="spin"></span><span>Buscando en el Internet Archive…</span></div>';
    if (vres && vres.error) return lh + `<div class="empty"><b>No pude traer películas y series de internet</b>${esc(vres.error)}<br><button class="pill" data-vretry="1" style="margin-top:10px">Reintentar</button></div>`;
    if (!vres) return lh;
    let h = lh + `<div class="libbar tvcount"><span class="section">INTERNET ARCHIVE · ${(vres.total || 0).toLocaleString("es")} TÍTULOS</span><small class="muted">películas y series de dominio público, gratis y legales</small><span class="sp"></span>${vbusy ? '<span class="spin"></span>' : ''}</div>`;
    if (!vres.items.length) return h + '<div class="empty">Nada con esa búsqueda. Prueba con otra palabra o quita el idioma.</div>';
    h += '<div class="tgrid posters">' + vres.items.map(vtile).join('') + '</div>';
    if ((vpage + 1) * vres.size < vres.total) h += `<div class="tvmore"><button class="pill" data-vpage="${vpage + 1}">Ver más</button><small class="muted">página ${vpage + 1} de ${Math.ceil(vres.total / vres.size)}</small>${vpage ? '<button class="link" data-vpage="0">Volver al inicio</button>' : ''}</div>`;
    else if (vpage) h += '<div class="tvmore"><button class="link" data-vpage="0">Volver al inicio</button></div>';
    return h;
  }

  /* ---------- pintar ---------- */
  window.renderTv = async () => {
    if (S.tv === false) { box.innerHTML = '<div class="empty"><b>TV en vivo apagada</b>La televisión por internet está apagada en Ajustes.</div>'; return; }
    if (!mode) mode = ['live', 'vod', 'mine', 'fav'].includes(S.tvMode) ? S.tvMode : 'live';
    window.__tvSources = await sk.inv('tv:sources') || [];
    box.innerHTML = `<div id="tvHead">${head()}</div><div class="scroll" id="tvScroll" style="flex:1;min-height:0;padding-bottom:20px"><div id="tvBody">${body()}</div></div>`;
    bindHead();
    if (mode === 'live' && !res && !busyQ) runQuery();
    if (mode === 'vod' && !vres && !vbusy) runVod();
    if (mode === 'mine') ensureClassified();
    if (mode === 'vod') { if (!loc) loadLocal(true).then(() => { if (mode === 'vod') paint(true); }); wireArt(); }
  };
  function paint(keepScroll) { const b = $('#tvBody'); if (!b) return; const sc = keepScroll ? $('#tvScroll').scrollTop : 0; b.innerHTML = body(); $('#tvScroll').scrollTop = sc; wireArt(); }
  function repaintHead() { const h = $('#tvHead'); if (!h) return; const qi = $('#tvQ'), foc = document.activeElement === qi, pos = qi ? qi.selectionStart : 0; h.innerHTML = head(); bindHead(); if (foc && $('#tvQ')) { $('#tvQ').focus(); try { $('#tvQ').setSelectionRange(pos, pos); } catch (e) {} } }
  function bindHead() {
    const qi = $('#tvQ');
    if (qi) {
      qi.oninput = () => { const st = mode === 'vod' ? V : F; st.q = qi.value; clearTimeout(qTimer); qTimer = setTimeout(() => { if (mode === 'vod') { vpage = 0; runVod(); } else { page = 0; runQuery(); } }, mode === 'vod' ? 600 : 250); };
      qi.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { qi.value = ''; qi.oninput(); } if (e.key === 'Enter') { clearTimeout(qTimer); mode === 'vod' ? (vpage = 0, runVod()) : (page = 0, runQuery()); } };
    }
    if ($('#tvAdd')) $('#tvAdd').onclick = addDlg;
    const mq = $('#mineQ'); if (mq) { mq.oninput = () => { M.q = mq.value; paint(); }; mq.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { mq.value = ''; mq.oninput(); } }; }
    if ($('#selOn')) $('#selOn').onclick = () => setSelMode(true);
    if ($('#selDone')) $('#selDone').onclick = () => setSelMode(false);
    if ($('#selAll')) $('#selAll').onclick = () => { mineVisible().forEach(([c]) => SEL.add(c.url)); repaintHead(); paint(true); };
    if ($('#selNone')) $('#selNone').onclick = () => { SEL.clear(); repaintHead(); paint(true); };
    if ($('#selDel')) $('#selDel').onclick = () => { if (!SEL.size) return toast('Marca primero los canales que quieres quitar'); const n = SEL.size; confirmDlg('¿Quitar canales?', `Salen ${n} ${n === 1 ? 'canal' : 'canales'} de Mis canales, de tus favoritos y del historial. Las fuentes no cambian.`, 'Quitar', () => { const gone = [...SEL]; S.tvs = tvs().filter(c => !SEL.has(c.url)); save({ tvs: S.tvs }); purgeChannels(gone); setSelMode(false); toast(`${n} ${n === 1 ? 'canal quitado' : 'canales quitados'}`); }); };
    if ($('#mClr')) $('#mClr').onclick = () => { Object.assign(M, { q: '', country: '', lang: '', tipo: '' }); repaintHead(); paint(); };
    if ($('#tvImp')) $('#tvImp').onclick = importM3u;
    if ($('#tvExp')) $('#tvExp').onclick = () => sk.inv('tv:export', tvs()).then(r => r && toast('Canales exportados'));
    if ($('#tvMore')) $('#tvMore').onclick = e => moreMenu(e.currentTarget);
    // atajos: dos líneas a la vista; si hay más, «Más ▾» los despliega todos
    const qk = $('.tvquick'), qm = $('#tvQm');
    if (qk && qm) { requestAnimationFrame(() => { qm.hidden = !(S.tvQuickOpen || qk.scrollHeight > qk.clientHeight + 2); }); qm.onclick = () => { save({ tvQuickOpen: !S.tvQuickOpen }); repaintHead(); }; }
    if ($('#tvClr')) $('#tvClr').onclick = () => { if (mode === 'vod') { Object.assign(V, { q: '', cat: 'all', lang: '', local: '', net: '' }); locView = null; vpage = 0; runVod(); } else { Object.assign(F, { q: '', country: '', lang: '', tipo: '', svc: '' }); page = 0; runQuery(); } repaintHead(); };
  }

  /* ---------- consultas ---------- */
  async function runQuery(refresh) {
    const n = ++reqN; busyQ = true; paint(true);
    const r = await sk.inv('tv:query', { q: F.q, country: F.country, lang: F.lang, tipo: F.tipo, svc: F.svc, page, size: 60, refresh: !!refresh });
    if (n !== reqN) return;
    busyQ = false; res = r || { error: 'No pude traer los canales' };
    if (refresh && !res.error) toast(`Listas actualizadas: ${res.total.toLocaleString('es')} canales`);
    if (mode === 'live') { repaintHead(); paint(page > 0); }
  }
  async function runVod() {
    const n = ++reqN; vbusy = true; paint(true);
    const r = await sk.inv('vod:search', { q: V.q, cat: V.cat, lang: V.lang, sort: V.sort, page: vpage, size: 48 });
    if (n !== reqN) return;
    vbusy = false; vres = r || { error: 'No pude buscar' };
    if (mode === 'vod') { repaintHead(); paint(vpage > 0); }
  }
  function setF(k, val) { F[k] = F[k] === val ? '' : val; page = 0; repaintHead(); runQuery(); }
  function setV(k, val) { if (k === 'local' || k === 'net') { const on = !V[k]; V.local = ''; V.net = ''; if (on) V[k] = '1'; locView = null; repaintHead(); return paint(); } V[k] = (V[k] === val && k !== 'sort') ? (k === 'cat' ? 'all' : '') : val; vpage = 0; repaintHead(); runVod(); }
  function setMode(m) { if (m !== 'vod') locView = null; if (m !== 'mine') { selMode = false; SEL.clear(); } mode = m; save({ tvMode: m }); renderTv(); }

  function filterMenu(anchor, k) {
    const f = (res && res.facets && res.facets[k]) || [];
    if (!f.length) return toast(res ? 'No hay opciones con los filtros de ahora' : 'Espera un momento: se está cargando el catálogo');
    // primero lo cercano: Colombia y el español
    let opts = f.slice();
    const pin = k === 'country' ? ['CO', 'INT', 'MX', 'ES', 'AR', 'US'] : k === 'lang' ? ['Spanish', 'English', 'Portuguese'] : [];
    if (pin.length) opts = [...pin.map(p => opts.find(o => o[0] === p)).filter(Boolean), ...opts.filter(o => !pin.includes(o[0]))];
    menu(anchor, [{ head: LABEL[k] }, { t: 'Todos', on: !F[k], f: () => { F[k] = ''; page = 0; repaintHead(); runQuery(); } }, ...opts.slice(0, 120).map(([v, l, c]) => ({ t: l, k: c.toLocaleString('es'), on: F[k] === v, f: () => { F[k] = v; page = 0; repaintHead(); runQuery(); } }))]);
  }
  function vodMenu(anchor, k) {
    if (k === 'sort') return menu(anchor, [{ head: 'Orden' }, ...[['pop', 'Más vistas'], ['new', 'Recientes'], ['year', 'Más antiguas'], ['title', 'Por nombre']].map(([v, l]) => ({ t: l, on: V.sort === v, f: () => setV('sort', v) }))]);
    const l = (vres && vres[k === 'cat' ? 'cats' : 'langs']) || [];
    menu(anchor, [{ head: k === 'cat' ? 'Categoría' : 'Idioma' }, ...l.map(([v, n]) => ({ t: n, on: V[k] === v, f: () => { V[k] = v; vpage = 0; repaintHead(); runVod(); } }))]);
  }
  function moreMenu(anchor) {
    const qn = { auto: 'Automática', alta: 'Alta (1080p)', media: 'Media (720p)', baja: 'Baja (480p)' };
    menu(anchor, [
      { t: 'Agregar canal…', k: 'con su dirección', f: addDlg },
      { t: 'Importar lista M3U…', f: importM3u },
      { t: 'Agregar fuente…', k: 'una lista M3U tuya', f: addSrcDlg },
      { t: 'Actualizar listas de canales', f: () => { mode = 'live'; save({ tvMode: 'live' }); page = 0; renderTv().then(() => runQuery(true)); } },
      { sep: true }, { head: 'Calidad de la TV' },
      ...Object.entries(qn).map(([k, l]) => ({ t: l, k: k === 'auto' ? 'según tu conexión' : '', on: (S.tvQ || 'auto') === k, f: () => { save({ tvQ: k }); toast('Calidad: ' + l + (P.item && P.item.tv ? ' · se aplica al cambiar de canal' : '')); } }))
    ]);
  }
  async function importM3u() { const l = await sk.inv('tv:import'); if (!l) return; if (l.error || !l.length) return toast('No encontré canales en ese archivo'); pickChannels(l, 'archivo M3U'); }
  function addSrcDlg() {
    dialog('Agregar una fuente de canales', `<label class="fld"><span>Nombre</span><input id="tsN" placeholder="Ej.: Mi servidor"></label><label class="fld"><span>Dirección de la lista (M3U o M3U8)</span><input id="tsU" placeholder="https://…/lista.m3u"></label>
      ${catSelect('tsC', '', true)}
      <div class="tvwarn"><b>Tu fuente, tu decisión</b>Seba y King no aloja, revisa ni recomienda el contenido de las fuentes que conectes. Tú decides qué agregas y respondes por ello: usa listas con derecho a emitir lo que transmiten.</div>
      <label class="chk"><input type="checkbox" id="tsOk"><span>Entiendo y conecto esta fuente bajo mi propia decisión y riesgo</span></label>
      <div class="muted" style="font-size:11.5px;margin-top:8px">«Conectar toda la lista» la deja como fuente (se actualiza sola). «Elegir canales…» te deja marcar solo los que quieres y los guarda en Mis canales.</div>`,
      [{ t: 'Cancelar' }, { t: 'Elegir canales…', f: () => {
        if (!$('#tsOk').checked) { toast('Marca la casilla para continuar'); return false; }
        const cat = readCat('tsC'); if (cat === null) return false;
        const u = $('#tsU').value.trim(), n = $('#tsN').value.trim(); setTimeout(() => pickFromUrl(u, n, cat), 50);
      } }, { t: 'Conectar toda la lista', pri: 1, f: () => {
        if (!$('#tsOk').checked) { toast('Marca la casilla para agregar la fuente'); return false; }
        const cat = readCat('tsC'); if (cat === null) return false;
        addSrc($('#tsU').value.trim(), $('#tsN').value.trim(), cat);
      } }]);
    wireCatSelect('tsC');
    setTimeout(() => $('#tsN') && $('#tsN').focus(), 50);
  }
  async function addSrc(url, name, tipo) {
        toast('Revisando la lista…');
        const r = await sk.inv('tv:addSource', { url, name, tipo: tipo || '' });
        if (!r || r.error) return toast(r && r.error || 'No pude agregar esa fuente');
        res = null; toast(`Fuente agregada: ${r.count} canales${tipo ? ' · ' + tipoName(tipo) : ''}`); renderTv();
        if (tipo === 'adult' && !S.tvAdult) setTimeout(() => toast('Quedan en Adultos +18: para verlos, activa esa sección en Ajustes (confirmando tu edad)'), 2200);
  }
  function addDlg() {
    dialog('Agregar canal', `<label class="fld"><span>Nombre</span><input id="taN" placeholder="Ej.: Canal de la casa"></label><label class="fld"><span>Dirección del canal: una señal .m3u8, o un video en vivo o canal de YouTube</span><input id="taU" placeholder="https://"></label>`,
      [{ t: 'Cancelar' }, { t: 'Agregar', pri: 1, f: () => { let u = $('#taU').value.trim(); if (!/^https?:\/\//i.test(u)) return toast('La dirección debe empezar por http:// o https://');
        if (/youtube\.com|youtu\.be/i.test(u)) { const e = ytEmbedUrl(u); if (!e) { toast('De YouTube usa la dirección del video en vivo (watch?v=…) o la del canal (/channel/UC…)'); return false; } u = e; } tvs().push({ name: $('#taN').value.trim() || u.replace(/^https?:\/\//, '').split('/')[0], url: u }); save({ tvs: S.tvs }); renderTv(); } }]);
    setTimeout(() => $('#taN') && $('#taN').focus(), 50);
  }

  // logo que no carga: se quita y queda la inicial del canal
  box.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
  box.addEventListener('click', e => {
    const md = e.target.closest('[data-mode]'); if (md) return setMode(md.dataset.mode);
    const fc = e.target.closest('[data-fclr]'); if (fc) { e.stopPropagation(); F[fc.dataset.fclr] = ''; page = 0; repaintHead(); return runQuery(); }
    const ff = e.target.closest('[data-ff]'); if (ff) return filterMenu(ff, ff.dataset.ff);
    const mc = e.target.closest('[data-mclr]'); if (mc) { e.stopPropagation(); M[mc.dataset.mclr] = ''; repaintHead(); return paint(); }
    const mfb = e.target.closest('[data-mf]'); if (mfb) { const k = mfb.dataset.mf, f = mineFacets()[k]; if (!f.length) return toast(classifying ? 'Clasificando tus canales…' : 'Sin datos para este filtro'); return menu(mfb, [{ head: { country: 'País', lang: 'Idioma', tipo: 'Tipo' }[k] }, { t: 'Todos', on: !M[k], f: () => { M[k] = ''; repaintHead(); paint(); } }, ...f.map(([v, l, n]) => ({ t: l, k: String(n), on: M[k] === v, f: () => { M[k] = v; repaintHead(); paint(); } }))]); }
    const vf = e.target.closest('[data-vf]'); if (vf) return vodMenu(vf, vf.dataset.vf);
    const fq = e.target.closest('[data-fq]'); if (fq) return setF(fq.dataset.fq, fq.dataset.val);
    const vq = e.target.closest('[data-vq]'); if (vq) return setV(vq.dataset.vq, vq.dataset.val);
    const pg = e.target.closest('[data-page]'); if (pg) { page = +pg.dataset.page; $('#tvScroll').scrollTop = 0; return runQuery(); }
    const vp = e.target.closest('[data-vpage]'); if (vp) { vpage = +vp.dataset.vpage; $('#tvScroll').scrollTop = 0; return runVod(); }
    if (e.target.closest('[data-retry]')) return runQuery(true);
    if (e.target.closest('[data-vretry]')) return runVod();
    const sd = e.target.closest('[data-srcdel]'); if (sd) { e.stopPropagation(); const s0 = (window.__tvSources || []).find(x => x.id === sd.dataset.srcdel); return confirmDlg('¿Quitar la fuente?', `«${esc(s0 ? s0.name : '')}» sale de tus fuentes y sus canales salen del historial, de favoritos y de tus calificaciones. Los que guardaste en Mis canales se quedan.`, 'Quitar', async () => { const urls = await sk.inv('tv:sourceUrls', sd.dataset.srcdel) || []; const keep = new Set(tvs().map(c => c.url)); purgeChannels(urls.filter(u => !keep.has(u))); await sk.inv('tv:removeSource', sd.dataset.srcdel); res = null; renderTv(); }); }
    if (e.target.closest('[data-srcadd]')) return addSrcDlg();
    const fd = e.target.closest('[data-fdel]'); if (fd) { e.stopPropagation(); favs().splice(+fd.dataset.fdel, 1); save({ tvFav: S.tvFav }); toast('Quitado de favoritos'); repaintHead(); return paint(true); }
    const se = e.target.closest('[data-srcedit]'); if (se) return editSrcDlg(se.dataset.srcedit);
    const r2 = e.target.closest('[data-rk2]'); if (r2) { const k = r2.dataset.rk2, x = (S.myRate || {})[k]; if (!x) return;
      if (x.kind === 'ch') return playTv({ name: x.name, url: x.url, logo: x.logo }, 'f', -1);
      if (x.kind === 'vod') return playVod({ id: x.vod, title: x.name });
      if (x.kind === 'mov') return playLocal([{ path: x.path, title: x.name }], 0);
      if (x.kind === 'ser') { mode = 'vod'; save({ tvMode: 'vod' }); const go = () => { const i = loc ? loc.ser.findIndex(y => 'ser:' + y.name === k) : -1; locView = i >= 0 ? { serie: i } : null; renderTv(); }; return loc ? go() : loadLocal(true).then(go); }
    }
    const tf = e.target.closest('[data-tf]'); if (tf) { const c = favs()[+tf.dataset.tf]; return c.vod ? playVod({ id: c.vod, title: c.name }) : playTv(c, 'f', +tf.dataset.tf); }
    const del = e.target.closest('[data-tdel]'); if (del) { e.stopPropagation(); const k = +del.dataset.tdel, c = tvs()[k]; return confirmDlg('¿Quitar el canal?', `«${esc(c.name)}» sale de tus canales, de tus favoritos y del historial.`, 'Quitar', () => { tvs().splice(k, 1); save({ tvs: S.tvs }); purgeChannels([c.url]); renderTv(); }); }
    const sv = e.target.closest('[data-tsave]'); if (sv) { e.stopPropagation(); const c = res && res.items[+sv.dataset.tsave]; if (c) toggleFav(c); return; }
    const m = e.target.closest('[data-tm]'); if (m && selMode) { const c = tvs()[+m.dataset.tm]; SEL.has(c.url) ? SEL.delete(c.url) : SEL.add(c.url); const el = $('#selN'); if (el) el.textContent = SEL.size + ' marcados'; return paint(true); }
    if (m) return playTv(tvs()[+m.dataset.tm], 'm', +m.dataset.tm);
    const q = e.target.closest('[data-tq]'); if (q) return playTv(res.items[+q.dataset.tq], 'q', +q.dataset.tq);
    const vt = e.target.closest('[data-tv]'); if (vt) return playVod(vres.items[+vt.dataset.tv]);
    const ich = e.target.closest('[data-ich]'); if (ich) { const d = chDef(ich.dataset.ich); if (d) startIaChannel(d); return; }
    if (e.target.closest('[data-ichnew]')) return chDlg();
    const lsg = e.target.closest('[data-lsg]'); if (lsg) { locView = { saga: +lsg.dataset.lsg }; $('#tvScroll').scrollTop = 0; return paint(); }
    const sgp = e.target.closest('[data-sgplay]'); if (sgp && locView && locView.saga != null) { const g = loc.groups[locView.saga]; return playLocal(g[1], +sgp.dataset.sgplay); }
    const ls = e.target.closest('[data-ls]'); if (ls) { locView = { serie: +ls.dataset.ls }; $('#tvScroll').scrollTop = 0; return paint(); }
    const lv = e.target.closest('[data-lv]'); if (lv) { const [gi, i] = lv.dataset.lv.split(':').map(Number); const l = loc.groups[gi][1]; return playLocal(l, i); }
    if (e.target.closest('[data-lback]')) { locView = null; return paint(); }
    if (e.target.closest('[data-lcover]') && locView) { const x = loc.ser[locView.serie]; return coverDlg('serie', serName(x), '', x.eps[0].path, () => paint(true)); }
    if (e.target.closest('[data-lname]') && locView) { const x = loc.ser[locView.serie]; return renameDlg('ser:' + x.name, serName(x), 'serie', () => paint(true)); }
    const lsea = e.target.closest('[data-lsea]'); if (lsea) { locView.season = +lsea.dataset.lsea; return paint(true); }
    const lp = e.target.closest('[data-lplay]'); if (lp && locView) { const x = loc.ser[locView.serie]; return playLocal(x.eps, +lp.dataset.lplay, x.name); }
  });



  /* ---------- 1.7.4 · un canal quitado se limpia de todo: historial, favoritos y calificaciones ---------- */
  function purgeChannels(urls) {
    const U = new Set((urls || []).filter(Boolean)); if (!U.size) return;
    const isIt = h => h && (U.has(h.u) || (typeof h.p === 'string' && h.p.startsWith('tv:') && U.has(h.p.slice(3))));
    if (Array.isArray(S.historyLog)) S.historyLog = S.historyLog.filter(h => !isIt(h));
    if (S.history) for (const u of U) delete S.history['tv:' + u];
    S.tvFav = favs().filter(f => !U.has(f.url));
    if (S.myRate) for (const u of U) delete S.myRate['ch:' + u];
    save({ historyLog: S.historyLog, history: S.history, tvFav: S.tvFav, myRate: S.myRate });
  }

  /* ---------- 1.7.2 · elegir qué canales cargar de una lista ---------- */
  // Muestra todos los canales de la lista con casillas, buscador y filtros (tipo, país, idioma);
  // solo se guardan en Mis canales los que quedan marcados.
  async function pickChannels(list, from, preCat) {
    if (!list || !list.length) return toast('No encontré canales en esa lista');
    toast('Clasificando la lista…');
    const cl = await sk.inv('tv:classify', list.map(x => ({ name: x.name, url: x.url, group: x.group, country: x.country, lang: x.lang, tvgId: x.tvgId, adult: x.adult })));
    const have = new Set(tvs().map(x => x.url));
    const L = list.map((x, i) => ({ ...x, ...(cl[i] || {}), k: i, dup: have.has(x.url) })).filter((x, i, a) => a.findIndex(y => y.url === x.url) === i);
    const sel = new Set(L.filter(x => !x.dup && (!x.adult || S.tvAdult)).map(x => x.k));
    const P2 = { q: '', tipo: '', country: '', lang: '' };
    const opts = (key, names) => { const m = {}; L.forEach(x => (x[key] || []).forEach((v, i) => { m[v] = m[v] || [names ? (x[names] || [])[i] || v : tipoName(v), 0]; m[v][1]++; })); return Object.entries(m).sort((a, b) => b[1][1] - a[1][1]); };
    const sl = (id, label, o) => `<select id="${id}"><option value="">${label}: todos</option>${o.map(([v, [n, c]]) => `<option value="${esc(v)}">${esc(n)} (${c})</option>`).join('')}</select>`;
    dialog(`Elegir canales${from ? ' · ' + from : ''}`, `<div class="pick">
      <div class="pickbar"><input id="pkQ" type="search" placeholder="Buscar en la lista…" autocomplete="off">${sl('pkT', 'Tipo', opts('tipos'))}${sl('pkC', 'País', opts('countries', 'countryNames'))}${sl('pkL', 'Idioma', opts('langs', 'langNames'))}</div>
      <div class="pickcat">${catSelect('pkCat', preCat || '', true)}</div>
      <div class="pickbar2"><button class="link" id="pkAll">Marcar los visibles</button><button class="link" id="pkNone">Desmarcar los visibles</button><span class="sp"></span><small id="pkN" class="muted"></small></div>
      <div class="picklist" id="pkList"></div></div>`,
      [{ t: 'Cancelar' }, { t: 'Guardar los marcados', pri: 1, f: () => {
        const cat = readCat('pkCat'); if (cat === null) return false;
        const nu = L.filter(x => sel.has(x.k) && !x.dup).map(x => applyCat({ name: x.name, url: x.url, logo: x.logo, group: x.group, countryCode: x.country, lang: x.lang, tvgId: x.tvgId, ua: x.ua, ref: x.ref, adult: x.adult || undefined, tipos: x.tipos, langs: x.langs, countries: x.countries, countryNames: x.countryNames, langNames: x.langNames }, cat));
        if (!nu.length) { toast('No marcaste ningún canal nuevo'); return false; }
        if (cat === 'adult' && !S.tvAdult) setTimeout(() => toast('Quedaron en Adultos +18: para abrirlos hay que confirmar la mayoría de edad'), 2200);
        tvs().push(...nu); save({ tvs: S.tvs }); mode = 'mine'; save({ tvMode: 'mine' }); renderTv();
        toast(`${nu.length} ${nu.length === 1 ? 'canal guardado' : 'canales guardados'} en Mis canales`);
      } }]);
    $('#dlg .box').classList.add('wide'); wireCatSelect('pkCat');
    const vis = () => { const t = mnorm(P2.q).split(/\s+/).filter(Boolean); return L.filter(x => (!P2.tipo || (x.tipos || []).includes(P2.tipo)) && (!P2.country || (x.countries || []).includes(P2.country)) && (!P2.lang || (x.langs || []).includes(P2.lang)) && (!t.length || t.every(w => mnorm(x.name + ' ' + (x.group || '')).includes(w)))); };
    const draw = () => {
      const v = vis();
      $('#pkList').innerHTML = v.slice(0, 1500).map(x => `<label class="pkrow ${x.dup ? 'dup' : ''}"><input type="checkbox" data-pk="${x.k}" ${sel.has(x.k) ? 'checked' : ''} ${x.dup ? 'disabled' : ''}><b>${esc(x.name)}</b><small>${esc([(x.tipos || []).map(tipoName).join(', '), (x.countryNames || []).join(', '), x.dup ? 'ya está en tus canales' : ''].filter(Boolean).join(' · '))}</small>${x.adult ? '<i class="t18s">+18</i>' : ''}</label>`).join('') + (v.length > 1500 ? `<div class="muted" style="padding:8px">Se muestran 1.500 de ${v.length}: usa el buscador o los filtros.</div>` : '') + (v.length ? '' : '<div class="muted" style="padding:8px">Nada con esos filtros.</div>');
      $('#pkN').textContent = `${sel.size} de ${L.length} marcados`;
    };
    $('#pkQ').oninput = () => { P2.q = $('#pkQ').value; draw(); };
    $('#pkQ').onkeydown = e => e.stopPropagation();
    $('#pkT').onchange = () => { P2.tipo = $('#pkT').value; draw(); };
    $('#pkC').onchange = () => { P2.country = $('#pkC').value; draw(); };
    $('#pkL').onchange = () => { P2.lang = $('#pkL').value; draw(); };
    $('#pkAll').onclick = () => { vis().forEach(x => { if (!x.dup) sel.add(x.k); }); draw(); };
    $('#pkNone').onclick = () => { vis().forEach(x => sel.delete(x.k)); draw(); };
    $('#pkList').onchange = e => { const c = e.target.closest('[data-pk]'); if (!c) return; const k = +c.dataset.pk; c.checked ? sel.add(k) : sel.delete(k); $('#pkN').textContent = `${sel.size} de ${L.length} marcados`; };
    draw();
  }
  async function pickFromUrl(url, name, cat) {
    toast('Trayendo la lista…');
    const l = await sk.inv('tv:fetchList', url);
    if (!l || l.error) return toast(l && l.error || 'No pude leer esa lista');
    pickChannels(l, name || url.replace(/^https?:\/\//, '').split('/')[0], cat);
  }

  /* ---------- 1.7.2 · quitar canales en grupo ---------- */
  const SEL = new Set(); let selMode = false;
  function setSelMode(on) { selMode = on; SEL.clear(); repaintHead(); paint(true); }

  window.__rateMeta = k => {
    if (k.startsWith('ser:') && loc) { const x = loc.ser.find(y => 'ser:' + y.name === k); if (x) return { kind: 'ser', name: serName(x), first: x.eps[0].path }; }
    if (k.startsWith('mov:')) return { kind: 'mov', name: stem(k.slice(4)), path: k.slice(4) };
    return null;
  };
  document.addEventListener('sk-rate', () => { if (S.view === 'tv') { const b = $('#tvBody'); if (b && !b.querySelector('input:focus')) paint(true); } });

  /* ---------- clic derecho: favoritos, guardar, editar, copiar ---------- */
  const pick = c => ({ name: c.name, url: c.url, logo: c.logo, group: c.group, country: c.country, svc: c.svc, ua: c.ua, ref: c.ref, tipos: c.tipos, adult: isAdultC(c) || undefined });
  function toggleFav(c) {
    const i = favs().findIndex(f => favKey(f) === favKey(c));
    if (i >= 0) { favs().splice(i, 1); toast('Quitado de favoritos'); } else { favs().push(c.vod ? { vod: c.vod, name: c.name, logo: c.logo, year: c.year } : pick(c)); toast('★ Agregado a favoritos'); }
    save({ tvFav: S.tvFav }); repaintHead(); paint(true);
  }
  function toggleMine(c) {
    const i = tvs().findIndex(x => x.url === c.url);
    if (i >= 0) { tvs().splice(i, 1); toast('Quitado de tus canales'); } else { tvs().push(pick(c)); toast('Guardado en tus canales'); }
    save({ tvs: S.tvs }); repaintHead(); paint(true);
  }
  box.addEventListener('contextmenu', e => {
    const ep = e.target.closest('.eprow[data-lplay]'); if (ep && locView) { e.preventDefault(); const x = loc.ser[locView.serie], i = +ep.dataset.lplay; return menu(ep, [{ t: 'Reproducir desde aquí', f: () => playLocal(x.eps, i, x.name) }, { t: '📁 Ir a la ubicación en el disco', f: () => goWhere({ path: x.eps[i].path }) }]); }
    const ct = e.target.closest('[data-ich]'); if (ct) { e.preventDefault(); const d = chDef(ct.dataset.ich); return menu(ct, [{ t: 'Ver ahora', f: () => startIaChannel(d) }, { t: iach().some(x => x.id === d.id) ? 'Editar…' : 'Hacer mi versión…', f: () => chDlg(iach().some(x => x.id === d.id) ? d : { ...d, id: 'c' + Date.now(), name: d.name + ' (mío)' }) }]); }
    const t = e.target.closest('.tile'); if (!t) return;
    e.preventDefault();
    let c = null, kind = '', k = -1;
    if (t.dataset.tq != null) { kind = 'q'; k = +t.dataset.tq; c = res && res.items[k]; }
    else if (t.dataset.tm != null) { kind = 'm'; k = +t.dataset.tm; c = tvs()[k]; }
    else if (t.dataset.tf != null) { kind = 'f'; k = +t.dataset.tf; c = favs()[k]; }
    else if (t.dataset.tv != null) { kind = 'v'; k = +t.dataset.tv; const x = vres && vres.items[k]; if (x) c = { vod: x.id, name: x.title, logo: x.thumb, year: x.year }; }
    else if (t.dataset.rk2 != null) { const x = (S.myRate || {})[t.dataset.rk2]; if (x) return menu(t, Rate.menuItems(t.dataset.rk2, x)); }
    // tu videoteca: calificar, carátula y nombre
    if (t.dataset.ls != null && loc) { const x = loc.ser[+t.dataset.ls]; const rk = 'ser:' + x.name;
      return menu(t, [{ t: 'Abrir la serie', f: () => t.click() }, { t: '📁 Ir a la ubicación en el disco', f: () => goWhere({ path: x.eps[0].path }) }, { t: 'Calificar…', k: Rate.get(rk) ? '★' + Rate.get(rk) : '', f: () => setTimeout(() => menu(t, Rate.menuItems(rk, { kind: 'ser', name: serName(x), first: x.eps[0].path })), 0) },
        { t: 'Cambiar carátula…', f: () => coverDlg('serie', serName(x), '', x.eps[0].path, () => paint(true)) }, { t: 'Cambiar nombre…', f: () => renameDlg('ser:' + x.name, serName(x), 'serie', () => paint(true)) }]); }
    if (t.dataset.lv != null && loc) { const [gi, i] = t.dataset.lv.split(':').map(Number); const x = loc.groups[gi][1][i]; const rk = 'mov:' + x.path;
      return menu(t, [{ t: 'Reproducir', f: () => t.click() }, { t: '📁 Ir a la ubicación en el disco', f: () => goWhere({ path: x.path }) }, { t: 'Calificar…', k: Rate.get(rk) ? '★' + Rate.get(rk) : '', f: () => setTimeout(() => menu(t, Rate.menuItems(rk, { kind: 'mov', name: movName(x), path: x.path })), 0) },
        { t: 'Cambiar carátula…', f: () => coverDlg('peli', movName(x), String(movYear(x) || ''), x.path, () => paint(true)) }, { t: 'Cambiar nombre…', f: () => renameDlg(x.path, movName(x), 'peli', () => paint(true)) }]); }
    if (!c) return;
    const rk = c.vod ? 'vod:' + c.vod : 'ch:' + c.url, rmeta = c.vod ? { kind: 'vod', name: c.name, vod: c.vod, logo: c.logo } : { kind: 'ch', name: c.name, url: c.url, logo: c.logo };
    const wi = whereItem(c.vod ? { vod: c.vod } : { tv: 1, url: c.url, svc: c.svc });
    const items = [{ t: 'Reproducir', f: () => t.click() }, ...(wi ? [wi] : []), { t: isFav(c) ? 'Quitar de favoritos' : '★ Agregar a favoritos', f: () => toggleFav(c) }, { t: 'Calificar…', k: Rate.get(rk) ? '★' + Rate.get(rk) : '', f: () => setTimeout(() => menu(t, Rate.menuItems(rk, rmeta)), 0) }];
    if (!c.vod) {
      const mine = tvs().some(x => x.url === c.url);
      items.push({ t: mine ? 'Quitar de Mis canales' : 'Guardar en Mis canales', f: () => toggleMine(c) });
      if (mine || isFav(c)) items.push({ t: 'Editar…', k: 'nombre, dirección, logo', f: () => editChDlg(c) });
      items.push({ t: 'Copiar dirección', f: () => { navigator.clipboard.writeText(c.url).then(() => toast('Dirección copiada'), () => toast('No pude copiar')); } });
    }
    menu(t, items);
  });
  function editChDlg(c) {
    const url0 = c.url;
    dialog('Editar canal', `<label class="fld"><span>Nombre</span><input id="teN" value="${esc(c.name || '')}"></label>
      <label class="fld"><span>Dirección</span><input id="teU" value="${esc(c.url || '')}"></label>
      <label class="fld"><span>Logo (dirección de una imagen, opcional)</span><input id="teL" value="${esc(c.logo || '')}" placeholder="https://…/logo.png"></label>
      <label class="fld"><span>Grupo (opcional)</span><input id="teG" value="${esc(c.group || '')}" placeholder="Ej.: Noticias"></label>
      ${catSelect('teC', c.forced || '', true)}`,
      [{ t: 'Cancelar' }, { t: 'Guardar', pri: 1, f: () => {
        let u = $('#teU').value.trim();
        if (!/^https?:\/\//i.test(u)) { toast('La dirección debe empezar por http:// o https://'); return false; }
        if (/youtube\.com|youtu\.be/i.test(u) && !/\/embed\//.test(u)) { const e2 = ytEmbedUrl(u); if (!e2) { toast('De YouTube usa la dirección del video en vivo o del canal (/channel/UC…)'); return false; } u = e2; }
        const cat = readCat('teC'); if (cat === null) return false;
        const upd = x => { if (x.url !== url0) return; x.name = $('#teN').value.trim() || x.name; x.url = u; x.logo = $('#teL').value.trim(); x.group = $('#teG').value.trim(); delete x.tipos; delete x.forced; if (!cat) delete x.adult; applyCat(x, cat); };
        tvs().forEach(upd); favs().forEach(upd);
        save({ tvs: S.tvs, tvFav: S.tvFav }); toast('Canal actualizado'); renderTv();
      } }]);
    wireCatSelect('teC');
  }
  function editSrcDlg(id) {
    const s0 = (window.__tvSources || []).find(x => x.id === id); if (!s0) return;
    dialog('Editar fuente', `<label class="fld"><span>Nombre</span><input id="tsN" value="${esc(s0.name)}"></label><label class="fld"><span>Dirección de la lista (M3U o M3U8)</span><input id="tsU" value="${esc(s0.url || '')}"></label>
      ${catSelect('tsC', s0.tipo || '', true)}
      <div class="muted" style="font-size:11.5px;margin-top:8px">Si cambias la dirección, se revisa la lista nueva antes de guardarla.</div>`,
      [{ t: 'Ver sus canales', f: () => { mode = 'live'; save({ tvMode: 'live' }); Object.assign(F, { q: '', country: '', lang: '', tipo: '', svc: s0.name }); page = 0; renderTv().then(() => runQuery()); } },
       { t: 'Cancelar' },
       { t: 'Guardar', pri: 1, f: () => { const cat = readCat('tsC'); if (cat === null) return false; saveSrc(id, $('#tsN').value.trim(), $('#tsU').value.trim(), cat); } }]);
    wireCatSelect('tsC');
  }
  async function saveSrc(id, name, url, tipo) {
    toast('Guardando…');
    const r = await sk.inv('tv:editSource', { id, name, url, tipo: tipo || '' });
    if (!r || r.error) return toast(r && r.error || 'No pude guardar la fuente');
    res = null; toast(r.count != null ? `Fuente actualizada: ${r.count} canales` : 'Fuente actualizada'); renderTv();
  }

  /* ---------- películas y series: se abren como un video más (se adelanta y se retoma) ---------- */
  async function playVod(x) {
    if (!x) return;
    toast(`Abriendo «${x.title}»…`);
    const r = await sk.inv('vod:files', x.id);
    if (!r || r.error) return toast(r && r.error || 'No pude abrir ese título');
    const have = P.lanes.video.queue.concat(S.lane === 'video' ? P.queue : []).find(it => it.path === r.items[0].path);
    if (S.lane !== 'video') setLane('video');
    const i = P.queue.findIndex(it => it.path === r.items[0].path);
    if (have && i >= 0) return playIndex(i);
    addToQueue(r.items, 'play');
    if (r.serie) toast(`${r.items.length} capítulos de «${r.title}» quedaron en la Lista`);
  }

  /* ---------- reproducir un canal ---------- */
  /* ---------- YouTube en vivo: reproductor oficial insertado ---------- */
  const isYt = u => /youtube(-nocookie)?\.com\/embed\//i.test(String(u || ''));
  const YQ = 'autoplay=1&enablejsapi=1&playsinline=1&rel=0&modestbranding=1';
  function ytSrc(u) { const m = /live_stream\?channel=(UC[\w-]+)/.exec(u); return m ? `https://www.youtube.com/embed/live_stream?channel=${m[1]}&${YQ}` : `https://www.youtube-nocookie.com/embed/${u.split('/embed/')[1].split(/[?&#]/)[0]}?${YQ}`; }
  function ytWatch(u) { const m = /live_stream\?channel=(UC[\w-]+)/.exec(u); return m ? `https://www.youtube.com/channel/${m[1]}/live` : `https://www.youtube.com/watch?v=${u.split('/embed/')[1].split(/[?&#]/)[0]}`; }
  function ytCmd(func, args) { const f = $('#ytF'); if (f && f.contentWindow) try { f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); } catch (e) {} }
  function ytClose() { const b = $('#ytBox'); if (b && !b.hidden) { b.innerHTML = ''; b.hidden = true; } document.body.classList.remove('ytmode'); }
  function playYt(c, list, idx) {
    P.tvList = list || P.tvList || 'm'; P.tvIdx = idx;
    if (S.lane !== 'video') setLane('video');
    if (P.item && !P.item.radio) savePos();
    window.hookLoad && window.hookLoad(null);
    ++P.token; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
    P.item = { radio: true, tv: true, yt: true, kind: 'video', path: 'tv:' + c.url, url: c.url, key: 'y' + (++tvKey), title: c.name || 'YouTube', station: c.name || 'YouTube', artist: 'YouTube en vivo', cover: c.logo || undefined, logo: c.logo, svc: c.svc, country: c.country, group: c.group, started: true };
    P.info = null; P.native = false; P.offset = 0; P.lyr = null;
    useEl('video'); laneUI(); showItem(P.item);
    $('#artist').textContent = ['YouTube en vivo', c.country].filter(Boolean).join(' · ');
    $('#chips').innerHTML = '<span class="chip warn">● en vivo</span><span class="chip">YouTube</span>';
    const box = $('#ytBox');
    box.innerHTML = `<iframe id="ytF" src="${esc(ytSrc(c.url))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button class="ytopen" title="Abrir este canal en YouTube">Abrir en YouTube ↗</button>`;
    box.hidden = false; document.body.classList.add('ytmode');
    box.querySelector('.ytopen').onclick = () => window.open(ytWatch(c.url));
    $('#ytF').addEventListener('load', () => { ytCmd('setVolume', [Math.round((S.muted ? 0 : (S.volume == null ? 1 : S.volume)) * 100)]); });
    P.playing = true; P.ytPlaying = true; playIcon(); busy(false);
    setTimeout(() => { if (P.item && P.item.yt) { P.playing = P.ytPlaying; playIcon(); document.body.classList.add('sonando'); } }, 120);
    if (S.view === 'tv') paint(true);
  }
  // play/pausa y volumen del reproductor de la app mandan al de YouTube
  { const _ic = window.icToggle; window.icToggle = () => { if (P.item && P.item.yt) { ytCmd(P.ytPlaying ? 'pauseVideo' : 'playVideo'); P.ytPlaying = !P.ytPlaying; P.playing = P.ytPlaying; playIcon(); return true; } return _ic ? _ic() : false; }; }
  { const _sv = window.setVol; window.setVol = x => { _sv(x); if (P.item && P.item.yt) ytCmd('setVolume', [Math.round(Math.max(0, Math.min(1, x)) * 100)]); }; }
  // al pasar a otra cosa, el reproductor de YouTube se cierra
  { const _si = window.showItem; window.showItem = function (it) { if (!it || !it.yt) ytClose(); return _si.apply(this, arguments); }; }
  { const _st = window.stop; window.stop = function () { ytClose(); return _st.apply(this, arguments); }; }
  window.ytEmbedUrl = u => { u = String(u || '').trim(); let m = /youtube\.com\/channel\/(UC[\w-]{22})/i.exec(u); if (m) return 'https://www.youtube.com/embed/live_stream?channel=' + m[1]; m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(u); return m ? 'https://www.youtube.com/embed/' + m[1] : null; };

  // 1.7.2: antes de abrir contenido para adultos, aviso; y si la sección +18 está apagada, hay que activarla
  function adultGate(c, go) {
    if (!isAdultC(c) || P.adultOk) return true;
    if (!S.tvAdult) {
      confirmDlg('Contenido para adultos (+18)', `«${esc(c.name || 'Este canal')}» está marcado como contenido para adultos. Para abrirlo hay que activar la sección Adultos +18, confirmando que eres mayor de edad. Puedes apagarla cuando quieras en Ajustes.`, 'Soy mayor de edad: activar', async () => { await sk.inv('tv:adult', true); S.tvAdult = true; P.adultOk = true; res = null; go(); });
      return false;
    }
    confirmDlg('Contenido para adultos (+18)', `«${esc(c.name || 'Este canal')}» es contenido para adultos. Solo para mayores de edad.`, 'Abrir el canal', () => { P.adultOk = true; go(); });
    return false;
  }
  async function playTv(c, list, idx, retry, down) {
    if (!c || !c.url) return;
    if (!retry && !adultGate(c, () => playTv(c, list, idx))) return;
    if (isYt(c.url)) { if (S.tv === false) return toast('La TV en vivo está apagada en Ajustes'); return playYt(c, list, idx); }
    if (S.tv === false) return toast('La TV en vivo está apagada en Ajustes');
    P.tvList = list || P.tvList || 'm'; P.tvIdx = idx;
    if (S.lane !== 'video') setLane('video');
    if (P.item && !P.item.radio) savePos();
    window.hookLoad && window.hookLoad(null);
    const tok = ++P.token, key = 't' + (++tvKey);
    P.item = { radio: true, tv: true, kind: 'video', path: 'tv:' + c.url, url: c.url, key, title: c.name || 'Canal', station: c.name || 'Canal', artist: c.group || c.svc || '', cover: c.logo || undefined, ua: c.ua, ref: c.ref, retry: !!retry, down: down || 0, stalls: [], logo: c.logo, svc: c.svc, country: c.country, group: c.group };
    P.info = null; P.native = false; P.offset = 0; P.lyr = null;
    useEl('video'); laneUI(); showItem(P.item);
    $('#artist').textContent = [c.svc && c.svc !== 'Canales abiertos' ? c.svc : '', c.country || c.group].filter(Boolean).join(' · ') || 'TV en vivo';
    $('#chips').innerHTML = `<span class="chip warn">● en vivo</span><span class="chip">TV</span>${down ? '<span class="chip">calidad reducida</span>' : ''}<button class="chip resync" data-resync="1" title="Si el audio y el video se separan, vuelve a conectar al «en vivo»">⟲ Sincronizar</button>`;
    if (S.view === 'tv') paint(true);
    const u = await sk.inv('tv:url', c.url, { ua: c.ua, ref: c.ref, key, q: S.tvQ || 'auto', down: down || 0, buf: S.tvBuf == null ? 3 : +S.tvBuf });
    if (tok !== P.token) return;
    if (!u || u.error) return toast(u && u.error || 'No pude abrir el canal');
    if (window.isCasting && isCasting()) toast('Los canales en vivo se ven aquí; transmitirlos a la tele llegará después');
    busy(true, 'Cargando la señal…'); P.loading = true;
    // El colchón lo arma el motor: arranca unos segmentos antes del «en vivo» y los baja de una vez
    v.src = u;
    try { await v.play(); busy(false); }
    catch (er) { busy(false); P.loading = false; return; } // el aviso lo da el manejo de errores de abajo
    P.loading = false;
    stamp(P.item.path); mediaSession(P.item);
  }
  window.playTv = playTv;
  function resync(it, msg) {
    if (it.downing || it.resyncing) return; it.resyncing = true;
    if (msg) toast(msg);
    playTv({ name: it.station, url: it.url, ua: it.ua, ref: it.ref, logo: it.logo, svc: it.svc, country: it.country, group: it.group, tipos: it.tipos }, P.tvList, P.tvIdx, true, it.down || 0);
  }
  $('#chips').addEventListener('click', e => { if (e.target.closest('[data-resync]')) window.tvResync(); });
  window.tvResync = () => { const it = P.item; if (it && it.tv && !it.yt) resync(it, 'Resincronizando audio y video…'); };
  // al volver a la ventana después de 10 minutos o más escondida, se resincroniza
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const it = P.item; if (it && it.tv && !it.yt && it.started && hiddenAt && Date.now() - hiddenAt > 10 * 60e3 && !v.paused) resync(it, 'Resincronizando la transmisión…');
    hiddenAt = 0;
  });
  // también al despertar el equipo (si el reloj saltó más de un minuto entre dos revisiones)
  let lastTick = Date.now();
  setInterval(() => { const now = Date.now(), gap = now - lastTick; lastTick = now; const it = P.item; if (gap > 60e3 && it && it.tv && !it.yt && it.started) resync(it, 'Resincronizando la transmisión…'); }, 5000);
  const replayDown = (it, msg) => {
    if (it.downing) return; it.downing = true; toast(msg);
    playTv({ name: it.station, url: it.url, ua: it.ua, ref: it.ref, logo: it.logo, svc: it.svc, country: it.country, group: it.group }, P.tvList, P.tvIdx, true, (it.down || 0) + 1);
  };
  // Vigía de la señal: cada 3 s pregunta al motor a qué ritmo llega el video (1 = tiempo real).
  // Si llega más lento que el tiempo real, o el canal no arranca, se baja la calidad un nivel.
  setInterval(async () => {
    const it = P.item; if (!it || !it.tv || it.downing) return;
    const h = await sk.inv('tv:health', it.key); if (!h || P.item !== it) return;
    const lower = h.level < h.levels - 1; it.atLowest = !lower;
    if (h.height && !it.qShown) { it.qShown = h.height; $('#chips').innerHTML = `<span class="chip warn">● en vivo</span><span class="chip">${h.height}p</span>${it.down ? '<span class="chip">calidad reducida</span>' : ''}<button class="chip resync" data-resync="1" title="Si el audio y el video se separan, vuelve a conectar al «en vivo»">⟲ Sincronizar</button>`; }
    if (!it.started) {
      if (h.secs >= 12 && lower && !it.slowStart) { it.slowStart = true; replayDown(it, 'El canal tarda en cargar: pruebo con menor calidad'); }
      return;
    }
    // 1.7.6: audio y video juntos en transmisiones largas. Se resincroniza solo (vuelve a conectar al «en vivo»,
    // tarda un par de segundos) si la señal trae varios saltos de tiempo, cada 45 min de reproducción seguida,
    // o al volver después de un rato con la ventana escondida.
    if (it.discBase == null || h.secs <= 20) it.discBase = h.disc || 0; // los saltos del arranque no cuentan
    const jumps = (h.disc || 0) - it.discBase;
    if (jumps >= 2 && h.discAgo != null && h.discAgo < 10) return resync(it, 'La señal dio varios saltos: resincronizo audio y video');
    if (h.secs > 45 * 60 && !v.paused) return resync(it, null);
    if (h.secs < 15 || h.rate == null) return;
    it.slow = h.rate < 0.9 ? (it.slow || 0) + 1 : 0;
    if (it.slow >= 2) {
      if (lower) replayDown(it, 'La señal llega lenta: bajo la calidad para que no se corte');
      else if (!it.slowShown) { it.slowShown = true; toast('Este canal llega lento desde su servidor, incluso en la calidad más baja. Prueba otro canal.'); }
    }
  }, 3000);
  // Si la señal se traba seguido, se baja la calidad sola (un nivel cada vez)
  onMedia('waiting', () => {
    const it = P.item; if (!it || !it.tv || !it.started || P.loading) return;
    const now = Date.now(); it.stalls = (it.stalls || []).filter(t => now - t < 45000); it.stalls.push(now);
    if (it.stalls.length >= 3 && (it.down || 0) < 4 && !it.atLowest) replayDown(it, 'La señal está lenta: bajo la calidad para que no se corte');
  });
  // Un canal no es un archivo: si falla no se intenta «convertir el video»; si se cortó, se reconecta una vez
  const _fb = window.fallback;
  window.fallback = function (why) {
    const it = P.item;
    if (it && it.tv) {
      busy(false);
      if (it.started && !it.retry) { toast('Se cortó la señal; reconectando…'); return playTv({ name: it.station, url: it.url, ua: it.ua, ref: it.ref, logo: it.logo, svc: it.svc, country: it.country, group: it.group }, P.tvList, P.tvIdx, true, it.down); }
      if (!it.failShown) { it.failShown = true; toast(`${it.station} no responde ahora mismo. Prueba otro canal.`); }
      return;
    }
    return _fb.apply(this, arguments);
  };
  onMedia('playing', () => { const it = P.item; if (it && it.tv) { it.started = true; setTimeout(() => { if (P.item === it) it.retry = false; }, 30000); } });
  function curList() { return P.tvList === 'q' && res && res.items ? res.items : P.tvList === 'f' ? favs().filter(c => !c.vod) : tvs(); }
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
  window.playRadio = function (st) { const it = P.item; if (st && it && it.tv && (st.tv || st.url === it.url)) return playTv({ name: it.station, url: it.url, ua: it.ua, ref: it.ref, logo: it.logo, svc: it.svc, country: it.country, group: it.group, ...st }, P.tvList, P.tvIdx, true, it.down); return _play.apply(this, arguments); };
  /* ---------- 1.7.5 · canales temáticos de dominio público (como una transmisión) ---------- */
  // Eliges una década o un tema y qué mezclar (películas, series, dibujos, noticieros) con comerciales de época;
  // la app arma un canal sin fin con títulos al azar del Internet Archive y lo pasa como si fuera en vivo.
  const DECADAS = [['', 'Cualquier época'], ['1900', 'Antes de 1920'], ['1920', 'Años 20'], ['1930', 'Años 30'], ['1940', 'Años 40'], ['1950', 'Años 50'], ['1960', 'Años 60'], ['1970', 'Años 70'], ['1980', 'Años 80'], ['1990', 'Años 90']];
  const KINDS = [['films', 'Películas'], ['tv', 'Series de TV'], ['cartoons', 'Dibujos animados'], ['news', 'Noticieros']];
  const PRESETS = [
    { id: 'p30', name: 'Años 30', dec: '1930', kinds: ['films', 'cartoons', 'news'], ads: true },
    { id: 'p50', name: 'Años 50', dec: '1950', kinds: ['films', 'tv', 'cartoons'], ads: true },
    { id: 'p60', name: 'TV de los 60', dec: '1960', kinds: ['tv', 'cartoons'], ads: true },
    { id: 'pcar', name: 'Dibujos clásicos', dec: '', kinds: ['cartoons'], ads: true },
    { id: 'pnoir', name: 'Cine negro', dec: '1940', kinds: ['films'], ads: true, theme: 'noir' },
    { id: 'pterror', name: 'Terror clásico', dec: '', kinds: ['films'], ads: true, theme: 'horror' }
  ];
  const iach = () => (S.iaCh = Array.isArray(S.iaCh) ? S.iaCh : []);
  const chDef = id => iach().find(x => x.id === id) || PRESETS.find(x => x.id === id);
  function chTiles() {
    const L = [...iach(), ...PRESETS];
    return `<div class="libbar tvcount"><span class="section">📺 CANALES TEMÁTICOS</span><small class="muted">títulos al azar con comerciales de época, como en vivo</small></div>
      <div class="chtiles">${L.map(c => `<button class="chtile" data-ich="${esc(c.id)}" title="${esc(c.name)}"><b>${esc(c.name)}</b><small>${esc([(DECADAS.find(d => d[0] === (c.dec || '')) || [])[1], (c.kinds || []).map(k => (KINDS.find(x => x[0] === k) || [])[1]).join(', '), c.ads ? '+ comerciales' : ''].filter(Boolean).join(' · '))}</small></button>`).join('')}<button class="chtile add" data-ichnew="1"><b>+ Armar un canal</b><small>elige la época, el tema y qué mezclar</small></button></div><div style="height:10px"></div>`;
  }
  function chDlg(c) {
    c = c || { id: 'c' + Date.now(), name: '', dec: '1930', kinds: ['films', 'tv', 'cartoons'], ads: true, theme: '', lang: '' };
    const own = iach().some(x => x.id === c.id);
    dialog(own ? 'Editar canal temático' : 'Armar un canal temático', `<label class="fld"><span>Nombre</span><input id="ichN" value="${esc(c.name)}" placeholder="Ej.: Sábado de los 50"></label>
      <label class="fld"><span>Época</span><select id="ichD">${DECADAS.map(([k, l]) => `<option value="${k}" ${k === (c.dec || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="fld"><span>Qué mezclar</span><div class="ichk">${KINDS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-ik="${k}" ${(c.kinds || []).includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}<label class="chk"><input type="checkbox" id="ichA" ${c.ads !== false ? 'checked' : ''}><span>Comerciales de época entre programas</span></label></div></div>
      <label class="fld"><span>Tema (opcional)</span><input id="ichT" value="${esc(c.theme || '')}" placeholder="Ej.: western, ciencia ficción, detectives"></label>
      <label class="fld"><span>Idioma</span><select id="ichL"><option value="">Cualquiera</option><option value="spa" ${c.lang === 'spa' ? 'selected' : ''}>Español</option><option value="eng" ${c.lang === 'eng' ? 'selected' : ''}>Inglés</option></select></label>`,
      [...(own ? [{ t: 'Borrar', f: () => { S.iaCh = iach().filter(x => x.id !== c.id); save({ iaCh: S.iaCh }); paint(true); } }] : []), { t: 'Cancelar' }, { t: own ? 'Guardar y ver' : 'Guardar y ver', pri: 1, f: () => {
        const kinds = $$('[data-ik]').filter(i => i.checked).map(i => i.dataset.ik);
        if (!kinds.length) { toast('Marca al menos un tipo de programa'); return false; }
        const d = $('#ichD').value, nc = { id: c.id, name: $('#ichN').value.trim() || ((DECADAS.find(x => x[0] === d) || [])[1] || 'Mi canal'), dec: d, kinds, ads: $('#ichA').checked, theme: $('#ichT').value.trim(), lang: $('#ichL').value };
        const i = iach().findIndex(x => x.id === c.id); if (i >= 0) iach()[i] = nc; else iach().unshift(nc);
        save({ iaCh: S.iaCh }); paint(true); startIaChannel(nc);
      } }]);
  }
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  let chBusy = false;
  // Toma programas y comerciales al azar y los convierte en elementos de la Lista
  async function chFill(def, slots) {
    const pool = await sk.inv('vod:channel', { from: def.dec ? +def.dec : 0, to: def.dec ? (+def.dec === 1900 ? 1919 : +def.dec + 9) : 0, kinds: def.kinds, ads: def.ads, theme: def.theme, lang: def.lang });
    if (!pool || pool.error) { toast(pool && pool.error || 'No pude armar el canal'); return []; }
    if (!pool.programs.length) { toast('No encontré programas con esa época y tema: prueba con menos filtros'); return []; }
    const out = [];
    for (const p of pool.programs.slice(0, slots)) {
      const f = await sk.inv('vod:files', p.id); if (!f || f.error || !f.items.length) continue;
      const it = { ...(f.serie ? rnd(f.items) : f.items[0]), iach: def.id, chName: def.name, kindTag: p.kind };
      if (f.serie) it.title = `${f.title} · ${it.title}`;
      out.push(it);
      if (pool.ads.length) for (let k = 0; k < 1 + Math.floor(Math.random() * 2); k++) {
        const a = pool.ads.splice(Math.floor(Math.random() * pool.ads.length), 1)[0]; if (!a) break;
        const fa = await sk.inv('vod:files', a.id); if (fa && !fa.error && fa.items.length) out.push({ ...fa.items[0], title: 'Comercial · ' + fa.title, iach: def.id, chName: def.name, kindTag: 'ad', ad: true });
      }
    }
    return out;
  }
  async function startIaChannel(def) {
    if (chBusy) return; chBusy = true;
    toast(`Sintonizando «${def.name}»…`); busy(true, 'Sintonizando el canal…');
    try {
      const items = await chFill(def, 3);
      if (!items.length) return;
      if (S.lane !== 'video') setLane('video');
      setCH({ mode: 'iach', id: def.id });
      S.shuffle = false; $('#bShuffle').classList.remove('on');
      P.queue = items; P.idx = -1; renderQueue();
      // como al prender la tele: se entra con el programa ya empezado
      const d = items[0].duration; const at = d && d > 240 ? Math.round(d * (0.05 + Math.random() * 0.35)) : 0;
      await playIndex(0, at);
      toast(`📺 «${def.name}» al aire`);
    } finally { chBusy = false; busy(false); }
  }
  // cuando quedan pocos programas en la Lista, se agregan más al final (el canal no se acaba)
  onMedia('playing', async () => {
    const it = P.item; if (!it || !it.iach || chBusy) return;
    if (P.idx < P.queue.length - 3) return;
    const def = chDef(it.iach); if (!def) return;
    chBusy = true; try { const more = await chFill(def, 2); if (more.length && P.item && P.item.iach === def.id) { P.queue.push(...more); renderQueue(); persistQueue(); } } finally { chBusy = false; }
  });

  /* ---------- 1.7.3 · viendo un canal en vivo: sin controles que no aplican y con los canales que siguen ---------- */
  // En vivo no hay adelantar, repetir, aleatorio ni velocidad: queda play/pausa, anterior/siguiente canal
  // y, debajo, una tira con los canales de la misma categoría para cambiar de un clic.
  function stripList() {
    const it = P.item; if (!it || !it.tv) return [];
    let L = curList().filter(c => !c.vod);
    if (P.tvList !== 'q') { const me = L.find(c => c.url === it.url) || it; const tp = (me.tipos || [])[0]; if (tp) { const same = L.filter(c => (c.tipos || []).includes(tp)); if (same.length > 1) L = same; } }
    if (L.length < 2 && res && res.items) L = res.items;
    const i = L.findIndex(c => c.url === it.url);
    const out = []; for (let k = 1; k <= Math.min(14, L.length - 1); k++) out.push(L[(Math.max(i, 0) + k) % L.length]);
    return out;
  }
  function paintIaStrip(el) {
    const up = P.queue.slice(P.idx + 1, P.idx + 9);
    el.hidden = !up.length; document.body.classList.add('livetv');
    el.__ia = true;
    el.innerHTML = `<div class="csh"><b>A continuación</b><small>${esc(P.item.chName || 'canal temático')}</small></div><div class="csl">${up.map((x, k) => `<button class="cs wide" data-cq="${P.idx + 1 + k}" title="${esc(x.title)}"><span class="csi">${x.cover ? `<img src="${esc(x.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<em>${x.ad ? 'AD' : esc((x.title || '?').slice(0, 2))}</em></span><b>${esc(x.title)}</b></button>`).join('')}</div>`;
  }
  function paintStrip() {
    let el = $('#chStrip');
    if (!el) { el = document.createElement('div'); el.id = 'chStrip'; $('#transport').after(el); el.addEventListener('click', e => { const q = e.target.closest('[data-cq]'); if (q) return playIndex(+q.dataset.cq); const b = e.target.closest('[data-cs]'); if (!b) return; const c = el.__list[+b.dataset.cs]; const L = curList(); const j = L.findIndex(x => x.url === c.url); playTv(c, j >= 0 ? P.tvList : 'q', j); }); }
    const it = P.item, live = !!(it && it.tv);
    document.body.classList.toggle('livetv', live || !!(it && it.iach));
    if (it && it.iach) return paintIaStrip(el);
    if (!live) { el.innerHTML = ''; el.hidden = true; return; }
    const L = stripList(); el.__list = L; el.hidden = !L.length;
    const tp = (() => { const me = curList().find(c => c.url === it.url); const t = me && (me.tipos || [])[0]; return t ? tipoName(t) : (P.tvList === 'q' ? 'esta búsqueda' : P.tvList === 'f' ? 'tus favoritos' : 'tus canales'); })();
    el.innerHTML = `<div class="csh"><b>Siguen</b><small>${esc(tp)}</small></div><div class="csl">${L.map((c, k) => `<button class="cs" data-cs="${k}" title="${esc(c.name)}"><span class="csi">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<em>${esc((c.name || '?').slice(0, 2))}</em></span><b>${esc(c.name)}</b></button>`).join('')}</div>`;
    el.querySelectorAll('img').forEach(i => i.addEventListener('error', () => i.remove()));
  }
  { const _si2 = window.showItem; window.showItem = function () { const r = _si2.apply(this, arguments); setTimeout(paintStrip, 0); return r; }; }
  { const _st2 = window.stop; window.stop = function () { const r = _st2.apply(this, arguments); setTimeout(paintStrip, 0); return r; }; }

  /* ---------- 1.7.9 · viendo una serie de tu equipo: debajo del reproductor, sus capítulos por temporada ---------- */
  let serCache = { key: null, list: null }, serSea = null;
  async function serOfItem(it) {
    const all = await libItems('video');
    if (serCache.key !== all) serCache = { key: all, list: seriesOf(all) };
    const k = String(it.series).toLowerCase();
    return serCache.list.find(s => s.name.toLowerCase() === k && s.eps.some(e => e.path === it.path)) || serCache.list.find(s => s.name.toLowerCase() === k);
  }
  const seaName = (s, n) => (s.eps.find(e => e.season === n) || {}).seasonLabel || 'Temporada ' + n;
  async function paintSerStrip(keepSea) {
    let el = $('#serStrip');
    if (!el) {
      el = document.createElement('div'); el.id = 'serStrip'; el.hidden = true; ($('#chStrip') || $('#transport')).after(el);
      el.addEventListener('click', e => {
        const sb = e.target.closest('[data-ssea]'); if (sb) { serSea = +sb.dataset.ssea; return paintSerStrip(true); }
        const b = e.target.closest('[data-sep]'); if (!b || !el.__ser) return;
        const s = el.__ser, i = +b.dataset.sep, path = s.eps[i].path, j = P.queue.findIndex(q => q.path === path);
        if (j >= 0) return playIndex(j);
        playLocal(s.eps, i, s.name);
      });
    }
    const it = P.item;
    if (!it || it.tv || it.iach || !it.series || S.lane !== 'video' || /^https?:/i.test(String(it.path || ''))) { el.hidden = true; el.innerHTML = ''; el.__ser = null; return; }
    const s = await serOfItem(it); if (P.item !== it) return;
    if (!s || s.eps.length < 2) { el.hidden = true; el.__ser = null; return; }
    const seasons = [...new Set(s.eps.map(e => e.season))].sort((a, b) => a - b);
    const cur = s.eps.find(e => e.path === it.path);
    if (!keepSea || !seasons.includes(serSea)) serSea = cur ? cur.season : seasons[0];
    const W = S.watched || {}, seen = s.eps.filter(e => W[e.path]).length;
    el.__ser = s; el.hidden = false;
    el.innerHTML = `<div class="csh"><b>Capítulos</b><small>${esc(s.name)} · ${seen} de ${s.eps.length} vistos</small></div>`
      + (seasons.length > 1 ? `<div class="sstabs">${seasons.map(n => `<button class="chip ${n === serSea ? 'on' : ''}" data-ssea="${n}">${esc(seaName(s, n))}</button>`).join('')}</div>` : '')
      + `<div class="csl sseps">${s.eps.map((e, i) => [e, i]).filter(([e]) => e.season === serSea).map(([e, i]) => `<button class="sep ${e.path === it.path ? 'on' : ''} ${W[e.path] ? 'seen' : ''}" data-sep="${i}" title="${esc(e.title || stem(e.path))}"><span>${e.episode}</span><b>${esc((e.title || stem(e.path)).replace(/^\[[^\]]*\]\s*/, '').replace(/^(?:e(?:p(?:isodio)?)?\.?\s*)?0*\d{1,4}(?!\d)\s*[-–.:)]?\s+(?=\S)/i, ''))}</b>${W[e.path] ? '<i>✓ visto</i>' : e.path === it.path ? '<i>viendo</i>' : ''}</button>`).join('')}</div>`;
    const on = el.querySelector('.sep.on'); if (on) { const L = on.parentElement; L.scrollLeft = on.offsetLeft - L.offsetLeft - 40; }
  }
  { const _si3 = window.showItem; window.showItem = function () { const r = _si3.apply(this, arguments); setTimeout(() => paintSerStrip(false), 0); return r; }; }
  { const _st3 = window.stop; window.stop = function () { const r = _st3.apply(this, arguments); setTimeout(() => paintSerStrip(false), 0); return r; }; }
  { const _sl = window.setLane; if (_sl) window.setLane = function () { const r = _sl.apply(this, arguments); setTimeout(() => paintSerStrip(true), 0); setTimeout(() => paintSerStrip(true), 400); return r; }; }

  // 1.7.2: el historial de Video retoma el canal de TV en el reproductor de video (antes lo abría como radio, en Música)
  { const _ph = window.playHist; window.playHist = function (h) {
      if (h && h.r && (h.k === 'video' || h.tv)) { const c = { name: h.ti, url: h.u || String(h.p || '').replace(/^tv:/, ''), logo: h.lg, ua: h.ua, ref: h.rf, svc: h.sv }; return playTv(c, 'h', -1); }
      return _ph.apply(this, arguments);
    }; }
  { const _lh = window.logHistory; window.logHistory = function (it) {
      _lh.apply(this, arguments);
      const L = S.historyLog, last = L && L[L.length - 1];
      if (it && it.tv && last && last.p === it.path) Object.assign(last, { tv: 1, u: it.url, lg: it.logo, ua: it.ua, rf: it.ref, sv: it.svc });
    }; }
  { const _label = window.labelNow; window.labelNow = function () { _label(); if (P.item && P.item.tv) $('#label').textContent = 'tv en vivo'; }; }

  /* ---------- ajustes ---------- */
  const _sx = window.settingsExtra, _ss = window.settingsExtraSave;
  window.settingsExtra = () => (_sx ? _sx() : '') + `
    <div class="section" style="margin-top:14px">TV EN VIVO Y A LA CARTA</div>
    <label><input type="checkbox" id="oTv" ${S.tv !== false ? 'checked' : ''}><span>Televisión en vivo por internet<small>Canales gratuitos (catálogo iptv-org), con Pluto TV, Samsung TV Plus y otros servicios gratis con publicidad. Usa internet.</small></span></label>
    <label><input type="checkbox" id="oTvX" ${S.tvExtra !== false ? 'checked' : ''}><span>Servicios extra<small>Suma la lista Free-TV (más canales gratis de varios países).</small></span></label>
    <label><input type="checkbox" id="oVod" ${S.vod !== false ? 'checked' : ''}><span>Películas y series a la carta<small>Títulos de dominio público del Internet Archive: se pueden adelantar y retomar.</small></span></label>
    <label class="fld"><span>Calidad de la TV</span><select id="oTvQ">${[['auto', 'Automática (según tu conexión)'], ['alta', 'Alta (hasta 1080p)'], ['media', 'Media (hasta 720p)'], ['baja', 'Baja (hasta 480p)']].map(([k, l]) => `<option value="${k}" ${(S.tvQ || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld"><span>Colchón antes de arrancar un canal</span><select id="oTvB">${[['1', 'Corto: arranca más rápido'], ['3', 'Normal (recomendado)'], ['6', 'Largo: para conexiones inestables']].map(([k, l]) => `<option value="${k}" ${String(S.tvBuf == null ? 3 : S.tvBuf) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label><input type="checkbox" id="oTvA" ${S.tvAdult ? 'checked' : ''}><span>Sección Adultos +18<small>Muestra el contenido para adultos (canales de tus fuentes y cine erótico clásico de dominio público) en su propia sección. Solo para mayores de edad.</small></span></label>`;
  window.settingsExtraSave = () => {
    if (_ss) _ss();
    const a = $('#oTv'), b = $('#oTvX'); if (!a || !b) return;
    const ch = b.checked !== (S.tvExtra !== false);
    save({ tv: a.checked, tvExtra: b.checked, vod: $('#oVod').checked, tvQ: $('#oTvQ').value, tvBuf: +$('#oTvB').value });
    if (ch) res = null;
    const ad = $('#oTvA').checked;
    if (ad !== !!S.tvAdult) {
      if (ad) setTimeout(() => confirmDlg('Sección Adultos +18', 'Confirma que eres mayor de edad. El contenido para adultos aparecerá solo en su propia sección («Tipo: Adultos +18» en En vivo y «Cine erótico clásico +18» en Películas y series).', 'Soy mayor de edad', async () => { await sk.inv('tv:adult', true); S.tvAdult = true; res = null; vres = null; if (S.view === 'tv') renderTv(); }), 80);
      else { sk.inv('tv:adult', false); S.tvAdult = false; res = null; vres = null; if (F.tipo === 'adult') F.tipo = ''; if (V.cat === 'adult') V.cat = 'all'; }
    }
    if (S.view === 'tv') renderTv();
  };
})();
