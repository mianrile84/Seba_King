// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
// 1.7.5: el tema elegido se aplica antes de pintar nada (sin parpadeo de un modo al otro al abrir)
(() => { try { const t = new URLSearchParams(location.search).get('t'); if (t === 'washi') { document.body.classList.remove('sumi'); document.body.classList.add('washi'); } } catch (e) {} })();
