// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Vistas predefinidas (1.7): el reproductor en un bloque y las listas, fuentes y buscadores en otro.
   Clásica = una columna (como siempre). Reproductor a la izquierda / a la derecha = dos bloques lado a lado.
   Cada carril (Música / Video) recuerda su vista. La versión minimizada no cambia. */
(() => {
  const body = document.body;
  const NOMBRES = { clasica: 'Clásica', izq: 'Reproductor a la izquierda', der: 'Reproductor a la derecha' };
  const MIN_W = 760; // ancho mínimo del panel para que quepan los dos bloques
  let eqAuto = false; // el ecualizador se abrió solo al entrar en la vista de dos bloques

  function vista(lane) { const v = (S.vistas || {})[lane || S.lane]; return NOMBRES[v] ? v : 'clasica'; }

  function applyVista() {
    const v = vista();
    const libre = !body.classList.contains('mode-mini') && !body.classList.contains('full') && !body.classList.contains('compact');
    const ok = v !== 'clasica' && libre && $('#panel').clientWidth >= MIN_W;
    const antes = body.classList.contains('dos');
    body.classList.toggle('dos', ok);
    body.classList.toggle('dos-r', ok && v === 'der');
    // En música, el ecualizador queda a la vista dentro del bloque del reproductor
    if (ok && !antes && S.lane === 'audio' && S.eqDock !== false && $('#eqPanel').hidden) { eqAuto = true; toggleEq(true); }
    if (!ok && antes && eqAuto) { eqAuto = false; toggleEq(false); }
    if (ok && S.lane === 'video' && eqAuto) { eqAuto = false; toggleEq(false); }
  }
  window.applyVista = applyVista;

  async function setVista(v) {
    if (!NOMBRES[v]) return;
    save({ vistas: Object.assign({}, S.vistas || {}, { [S.lane]: v }) });
    const w = await sk.inv('win:get');
    // Si la ventana es angosta (tercio), se ensancha sola para que quepan los dos bloques
    if (v !== 'clasica' && $('#panel').clientWidth < MIN_W && w && (w.mode === 'tercio' || w.mode === 'mitad')) await sk.inv('win:mode', 'ancha');
    else if (v === 'clasica' && w && w.mode === 'ancha') await sk.inv('win:mode', 'tercio');
    setTimeout(() => { applyVista(); toast('Vista: ' + NOMBRES[v]); }, 60);
    // En ventana flotante se ensancha lo justo para que quepan los dos bloques
    if (v !== 'clasica' && $('#panel').clientWidth < MIN_W && w && w.mode === 'flotante') await sk.inv('win:ensureWidth', 1080);
  }
  window.setVista = setVista;

  // El botón «Acomodo» ahora reúne las vistas y el tamaño de la ventana
  $('#bLayout').onclick = e => {
    const v = vista(), lane = S.lane === 'video' ? 'video' : 'música';
    menu(e.currentTarget, [
      { head: 'Vista de ' + lane },
      { t: 'Clásica', k: 'todo en una columna', on: v === 'clasica', f: () => setVista('clasica') },
      { t: 'Reproductor a la izquierda', k: 'listas y fuentes a la derecha', on: v === 'izq', f: () => setVista('izq') },
      { t: 'Reproductor a la derecha', k: 'listas y fuentes a la izquierda', on: v === 'der', f: () => setVista('der') },
      { sep: true },
      { head: 'Ventana' },
      { t: 'Tercio derecho', k: 'anclado', on: body.classList.contains('mode-tercio'), f: () => sk.inv('win:mode', 'tercio') },
      { t: 'Media pantalla', k: 'anclada', on: body.classList.contains('mode-mitad'), f: () => sk.inv('win:mode', 'mitad') },
      { t: 'Dos tercios', k: 'ideal para dos bloques', on: body.classList.contains('mode-ancha'), f: () => sk.inv('win:mode', 'ancha') },
      { t: 'Pantalla entera', k: 'el programa completo · F11', on: body.classList.contains('mode-max'), f: () => sk.inv('win:toggleMax') },
      { t: 'Ventana flotante', k: 'muévela y cámbiale el tamaño', on: body.classList.contains('mode-flotante'), f: () => sk.inv('win:mode', 'flotante') },
      { t: 'Modo compacto', k: 'Seba y King flotando', f: () => sk.inv('win:mode', 'mini') },
      { t: 'Ventana pequeña', k: 'solo el reproductor', f: () => sk.inv('win:compact', S.lane === 'video' || (P.item && P.item.kind === 'video') ? { w: 440, h: 360 } : { w: 380, h: 250 }) },
      { t: 'Video a pantalla completa', k: 'F', f: () => goFull() },
    ]);
  };

  // Si cierras el ecualizador a mano en la vista de dos bloques, no vuelve a abrirse solo
  $('#eqX').addEventListener('click', () => { if (body.classList.contains('dos')) { eqAuto = false; save({ eqDock: false }); } });
  $('#bEq').addEventListener('click', () => { if (body.classList.contains('dos') && S.lane === 'audio') { eqAuto = false; save({ eqDock: !$('#eqPanel').hidden }); } });

  // Cambiar de carril aplica la vista de ese carril
  const _setLane = window.setLane;
  window.setLane = function (l) { const r = _setLane.apply(this, arguments); applyVista(); return r; };
  $$('#laneSel button').forEach(b => b.onclick = () => setLane(b.dataset.l));

  // Pantalla entera: F11 o doble clic en la barra de arriba (la F sigue siendo para el video)
  document.addEventListener('keydown', e => { if (e.key === 'F11') { e.preventDefault(); if (!body.classList.contains('full') && !body.classList.contains('mode-mini')) sk.inv('win:toggleMax'); } });
  $('#top').addEventListener('dblclick', e => { if (e.target.closest('button, input, select, #laneSel')) return; sk.inv('win:toggleMax'); });
  new ResizeObserver(() => applyVista()).observe($('#panel'));
  sk.on('mode', () => setTimeout(applyVista, 30));
  let tries = 0; const wait = setInterval(() => { if (S.lane || ++tries > 40) { clearInterval(wait); applyVista(); } }, 150);
})();
