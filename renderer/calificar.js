// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Seba & King 1.7.3 — Mis calificaciones (1 a 5 estrellas) para todo: canciones, emisoras, canales,
   series, películas y títulos a la carta. Se califica mientras suena (estrellas junto al título),
   con clic derecho o en la ficha de la serie. «Mis rankings» reúne lo mejor calificado. */
(() => {
  const store = () => (S.myRate = S.myRate && typeof S.myRate === 'object' ? S.myRate : {});
  // Clave de lo que suena ahora
  function keyOf(it) {
    if (!it) return null;
    if (it.yt || it.tv) return { key: 'ch:' + it.url, meta: { kind: 'ch', name: it.station || it.title, url: it.url, logo: it.logo || it.cover } };
    if (it.radio) return { key: 'rad:' + it.url, meta: { kind: 'rad', name: it.station || it.title, url: it.url, logo: it.cover } };
    if (it.vod && !it.series) return { key: 'vod:' + it.vod, meta: { kind: 'vod', name: it.title, vod: it.vod, logo: it.cover } };
    if (it.kind === 'video' && it.series) return { key: 'ser:' + it.series, meta: { kind: 'ser', name: it.series, vod: it.vod } };
    if (it.kind === 'video') return { key: 'mov:' + it.path, meta: { kind: 'mov', name: it.title, path: it.path } };
    return { key: 'song:' + it.path, meta: { kind: 'song', name: it.title, artist: it.artist, album: it.album, path: it.path } };
  }
  const get = k => { const x = store()[k]; return x ? x.r : 0; };
  function set(k, r, meta) {
    if (!k) return;
    if (!r) delete store()[k]; else store()[k] = { ...(store()[k] || {}), ...(meta || {}), r, at: Date.now() };
    save({ myRate: S.myRate });
    paintNow();
    document.dispatchEvent(new CustomEvent('sk-rate', { detail: { key: k, r } }));
  }
  const stars = (k, r, big) => `<span class="stars ${big ? 'big' : ''}" data-rk="${esc(k)}" title="Tu calificación">${[1, 2, 3, 4, 5].map(n => `<i data-rv="${n}" class="${n <= r ? 'on' : ''}">★</i>`).join('')}</span>`;
  // estrellas junto al título de lo que suena
  function paintNow() {
    let el = $('#myRate');
    if (!el) { el = document.createElement('div'); el.id = 'myRate'; $('#chips').after(el); }
    const k = keyOf(P.item); if (!k) { el.innerHTML = ''; return; }
    el.innerHTML = stars(k.key, get(k.key)) + `<small>${k.meta.kind === 'ser' ? 'califica la serie' : k.meta.kind === 'ch' ? 'califica el canal' : k.meta.kind === 'rad' ? 'califica la emisora' : ''}</small>`;
  }
  // clic en una estrella (en cualquier parte): otra vez la misma la quita
  document.addEventListener('click', e => {
    const i = e.target.closest('[data-rv]'); if (!i) return;
    const box = i.closest('[data-rk]'); if (!box) return;
    e.stopPropagation(); e.preventDefault();
    const k = box.dataset.rk, v = +i.dataset.rv, cur = get(k);
    let meta = null;
    const now = keyOf(P.item); if (now && now.key === k) meta = now.meta;
    if (!meta && window.__rateMeta) meta = window.__rateMeta(k);
    set(k, v === cur ? 0 : v, meta);
    toast(v === cur ? 'Calificación quitada' : `Calificado con ${v} ${v === 1 ? 'estrella' : 'estrellas'}`);
  }, true);
  // menú para calificar (clic derecho)
  function menuItems(k, meta) { const r = get(k); return [{ head: 'Calificar' }, ...[5, 4, 3, 2, 1].map(n => ({ t: '★'.repeat(n) + '☆'.repeat(5 - n), on: r === n, f: () => { set(k, n, meta); toast(`Calificado con ${n} ${n === 1 ? 'estrella' : 'estrellas'}`); } })), ...(r ? [{ t: 'Quitar calificación', f: () => set(k, 0) }] : [])]; }
  const badge = k => { const r = get(k); return r ? `<i class="tmy" title="Tu calificación">★${r}</i>` : ''; };
  const list = kinds => Object.entries(store()).filter(([, x]) => !kinds || kinds.includes(x.kind)).sort((a, b) => b[1].r - a[1].r || (b[1].at || 0) - (a[1].at || 0));
  /* ---------- 1.7.5 · de dónde viene cada cosa: tu disco o internet ---------- */
  const SRC_PAGE = { 'Canales abiertos': 'https://github.com/iptv-org/iptv', 'Free-TV': 'https://github.com/Free-TV/IPTV', 'Pluto TV': 'https://pluto.tv/', 'Samsung TV Plus': 'https://www.samsungtvplus.com/', 'Plex': 'https://watch.plex.tv/live-tv', 'Roku': 'https://therokuchannel.roku.com/', 'Rakuten TV': 'https://www.rakuten.tv/', 'Tubi': 'https://tubitv.com/live' };
  function whereOf(it) {
    if (!it) return null;
    if (it.vod) return { url: 'https://archive.org/details/' + encodeURIComponent(it.vod), label: 'Abrir su página en Internet Archive', online: true };
    const u = it.url || it.path || '';
    if (/youtube(-nocookie)?\.com\/embed\//.test(u)) { const m = /live_stream\?channel=(UC[\w-]+)/.exec(u); return { url: m ? `https://www.youtube.com/channel/${m[1]}/live` : 'https://www.youtube.com/watch?v=' + u.split('/embed/')[1].split(/[?&#]/)[0], label: 'Abrir en YouTube', online: true }; }
    if (it.tv || it.radio) { const src = (window.__tvSources || []).find(x => x.custom && x.name === it.svc); const page = src ? src.url : SRC_PAGE[it.svc]; return { url: page || u, label: page ? `Ver la fuente (${it.svc})` : 'Abrir la dirección de la señal', online: true }; }
    if (/^https?:\/\//i.test(u)) return { url: u, label: 'Abrir su dirección en internet', online: true };
    return u ? { path: u, label: 'Ir a la ubicación en el disco', online: false } : null;
  }
  async function goWhere(it) { const w = whereOf(it); if (!w) return toast('No tiene una ubicación'); const r = await sk.inv('sys:where', w.path ? { path: w.path } : { url: w.url }); if (r && r.error) toast(r.error); }
  const whereItem = it => { const w = whereOf(it); return w ? { t: w.online ? '🌐 ' + w.label : '📁 ' + w.label, f: () => goWhere(it) } : null; };
  window.whereOf = whereOf; window.goWhere = goWhere; window.whereItem = whereItem;

  window.Rate = { keyOf, get, set, stars, menuItems, badge, list, paintNow };

  { const _si = window.showItem; window.showItem = function () { const r = _si.apply(this, arguments); setTimeout(paintNow, 0); return r; }; }
  { const _st = window.stop; window.stop = function () { const r = _st.apply(this, arguments); setTimeout(paintNow, 0); return r; }; }
  // clic derecho sobre lo que suena: calificar
  $('#title').addEventListener('contextmenu', e => { const k = keyOf(P.item); if (!k) return; e.preventDefault(); const w = whereItem(P.item); menu(e.currentTarget, [...menuItems(k.key, k.meta), ...(w ? [{ sep: true }, w] : [])]); });

  /* ---------- Música: «Mis calificadas» en la biblioteca y en la radio ---------- */
  async function playRanked() {
    const L = list(['song']).filter(([, x]) => x.path);
    if (!L.length) return toast('Aún no has calificado canciones: usa las estrellas junto al título mientras suena');
    const items = L.map(([, x]) => ({ path: x.path, kind: 'audio', title: x.name, artist: x.artist, album: x.album }));
    addToQueue(items, 'replace'); toast(`Tus ${items.length} canciones calificadas, de la mejor a la menor`);
  }
  window.playRanked = playRanked;
  // botón en «Cómo reproducir» de la biblioteca de música
  const obs = new MutationObserver(() => {
    const modes = document.querySelector('#view-biblioteca .modes');
    if (!modes || modes.querySelector('[data-rank]') || S.lane !== 'audio') return;
    const n = list(['song']).length;
    modes.insertAdjacentHTML('beforeend', `<button class="mode" data-rank="1"><b>★ Mis calificadas</b><small>${n ? n + ' canciones, de la mejor a la menor' : 'califica con las estrellas mientras suena'}</small></button>`);
    modes.querySelector('[data-rank]').onclick = playRanked;
  });
  obs.observe($('#view-biblioteca'), { childList: true, subtree: true });
})();

/* 1.7.7 · clic derecho en la Biblioteca: ir a la ubicación (archivo, capítulo, serie o carpeta) */
(() => {
  const lib = $('#view-biblioteca');
  lib.addEventListener('contextmenu', e => {
    const t = e.target.closest('[data-lp],[data-vid],[data-la],[data-ld],[data-ser],[data-rm]'); if (!t) return;
    e.preventDefault();
    let path = t.dataset.lp || t.dataset.vid || t.dataset.la || t.dataset.ld || t.dataset.rm || '', label = '📁 Ir a la ubicación en el disco', extra = [];
    if (t.dataset.ser != null) {
      const s = seriesOf(P.libItems || [])[+t.dataset.ser];
      if (!s) return; path = s.eps[0].path; label = '📁 Abrir la carpeta de la serie';
      const k = 'ser:' + s.name; extra = [{ t: 'Calificar la serie…', k: Rate.get(k) ? '★' + Rate.get(k) : '', f: () => setTimeout(() => menu(t, Rate.menuItems(k, { kind: 'ser', name: s.name, first: s.eps[0].path })), 0) }];
    } else if (t.dataset.lp || t.dataset.vid || t.dataset.la) {
      const x = (P.libItems || []).find(i => i.path === path);
      if (x) { const k = Rate.keyOf(x); if (k) extra = [{ t: 'Calificar…', k: Rate.get(k.key) ? '★' + Rate.get(k.key) : '', f: () => setTimeout(() => menu(t, Rate.menuItems(k.key, k.meta)), 0) }]; }
    }
    if (!path) return;
    menu(t, [{ t: label, f: () => goWhere({ path }) }, { t: 'Copiar la ruta', f: () => navigator.clipboard.writeText(path).then(() => toast('Ruta copiada'), () => toast('No pude copiar')) }, ...extra]);
  });
})();
