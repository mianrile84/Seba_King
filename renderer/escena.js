// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
/* Seba & King 1.4 — forma compacta: Seba y King flotando sobre el escritorio, sin ventana.
   Video: los dos en el sofá viendo la tele, y el video se ve dentro del televisor.
   Música y radio: los dos escuchando el radio.
   Debajo, un marquito con los controles básicos. Arrastrar los mueve; un clic en ellos abre el reproductor. */
(() => {
  const IMG = {
    // 1.4.4: televisor un 50 % más grande y Seba y King con el sofá un 30 % más pequeños
    tv: { src: 'img/escena_tv.webp', w: 554, h: 730, win: 210, screen: [118 / 554, 197 / 730, 269 / 554, 198 / 730] },
    radio: { src: 'img/escena_radio.webp', w: 997, h: 636, win: 231 } // 30 % más pequeña
  };
  const BAR = 46; // alto del marquito de controles
  const pin = $('#mPin');
  const body = document.body, stage = $('#stage'), scene = $('#scene'), img = $('#sceneImg'), glass = $('#tvGlass');
  let cur = '';
  // Solo toca la clase si cambia (así el observador de clases no entra en bucle)
  const cls = (n, on) => { if (body.classList.contains(n) !== !!on) body.classList.toggle(n, !!on); };
  const kind = () => body.classList.contains('kind-video') ? 'tv' : 'radio';
  function clearVideoBox() { ['left', 'top', 'width', 'height'].forEach(k => { vidEl.style[k] = ''; glass.style[k] = ''; }); }

  function fit() {
    if (!body.classList.contains('mode-mini')) { if (body.classList.contains('scene')) { cls('scene', false); clearVideoBox(); cur = ''; } return; }
    const k = kind(), d = IMG[k];
    if (k !== cur) {
      cur = k; img.src = d.src;
      cls('scene-tv', k === 'tv'); cls('scene-radio', k === 'radio');
      sk.inv('win:miniSize', { w: d.win, h: Math.round(d.win * d.h / d.w) + BAR });
    }
    cls('scene', true); paintPin();
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const ar = d.w / d.h;
    let w = r.width, h = w / ar; if (h > r.height) { h = r.height; w = h * ar; }
    const x = (r.width - w) / 2, y = r.height - h; // pegada abajo, junto a los controles
    Object.assign(scene.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    if (k === 'tv') {
      const [sx, sy, sw, sh] = d.screen;
      const box = { left: x + sx * w + 'px', top: y + sy * h + 'px', width: sw * w + 'px', height: sh * h + 'px' };
      Object.assign(vidEl.style, box); Object.assign(glass.style, box);
    } else clearVideoBox();
  }
  window.sceneFit = fit;
  new ResizeObserver(() => requestAnimationFrame(fit)).observe(stage);
  window.addEventListener('resize', () => requestAnimationFrame(fit));
  new MutationObserver(() => requestAnimationFrame(fit)).observe(body, { attributes: true, attributeFilter: ['class'] });

  // Notas y luz del radio solo mientras suena
  onMedia('play', () => cls('sonando', true));
  onMedia('pause', () => cls('sonando', false));
  onMedia('emptied', () => cls('sonando', false));

  // Línea de avance dentro del marquito
  const prog = $('#miniProg i');
  setInterval(() => {
    if (!body.classList.contains('mode-mini')) return;
    prog.style.width = P.item && P.item.radio ? '100%' : ($('#fill').style.width || '0');
  }, 500);

  // Arrastrar a Seba y King los mueve; un clic sin arrastrar abre el reproductor
  let st = null, moved = false;
  scene.addEventListener('mousedown', e => { if (!body.classList.contains('mode-mini') || e.button !== 0) return; st = { x: e.screenX, y: e.screenY }; moved = false; e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (!st) return; const dx = e.screenX - st.x, dy = e.screenY - st.y; if (moved || Math.abs(dx) + Math.abs(dy) > 3) { moved = true; sk.moveBy(dx, dy); st = { x: e.screenX, y: e.screenY }; } });
  window.addEventListener('mouseup', () => { if (st && !moved) sk.inv('win:restore'); st = null; });
  // Clic en la pantalla de la tele: pausa / sigue
  vidEl.addEventListener('click', () => { if (body.classList.contains('scene')) togglePlay(); });
  // Chincheta: siempre encima de todo o se puede tapar con otras ventanas
  function paintPin() { const on = S.miniOnTop !== false; pin.classList.toggle('on', on); pin.title = on ? 'Siempre encima: clic para que otras ventanas puedan taparlos' : 'Otras ventanas pueden taparlos: clic para dejarlos siempre encima'; pin.setAttribute('aria-pressed', on); }
  pin.addEventListener('click', async e => { e.stopPropagation(); S.miniOnTop = await sk.inv('win:miniTop', S.miniOnTop === false); paintPin(); });
  paintPin();
  requestAnimationFrame(fit);
})();
