// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Transmitir a un televisor en la red local: DLNA/UPnP (la mayoría de televisores Samsung, LG, Sony,
// decodificadores) y Chromecast / Google TV. Nada sale a internet: todo pasa dentro de la casa.
const dgram = require('dgram');
const http = require('http');
const os = require('os');
const { URL } = require('url');

const ST = 'urn:schemas-upnp-org:device:MediaRenderer:1';
let devices = new Map();   // id → dispositivo

// ---------- búsqueda ----------
function ssdpSearch(ms = 3000) {
  return new Promise(resolve => {
    const found = new Map();
    let sock;
    try { sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (e) { return resolve([]); }
    const msg = Buffer.from(['M-SEARCH * HTTP/1.1', 'HOST: 239.255.255.250:1900', 'MAN: "ssdp:discover"', 'MX: 2', 'ST: ' + ST, 'USER-AGENT: Windows/10 UPnP/1.0 SebaYKing/1.3', '', ''].join('\r\n'));
    sock.on('message', (buf, rinfo) => {
      const t = buf.toString();
      const loc = /^location:\s*(.+)$/im.exec(t);
      if (loc && !found.has(loc[1].trim())) found.set(loc[1].trim(), rinfo.address);
    });
    sock.on('error', () => {});
    sock.bind(0, () => {
      try { sock.setMulticastTTL(4); } catch (e) {}
      const send = () => { try { sock.send(msg, 1900, '239.255.255.250'); } catch (e) {} };
      send(); setTimeout(send, 400); setTimeout(send, 1200);
      // también se pregunta por cada tarjeta de red (en Windows a veces sale solo por una)
      for (const ip of localIPs()) { try { const s2 = dgram.createSocket('udp4'); s2.on('message', (b, r) => sock.emit('message', b, r)); s2.on('error', () => {}); s2.bind(0, ip, () => { try { s2.send(msg, 1900, '239.255.255.250'); } catch (e) {} setTimeout(() => { try { s2.close(); } catch (e) {} }, ms); }); } catch (e) {} }
    });
    setTimeout(() => { try { sock.close(); } catch (e) {} resolve([...found.keys()]); }, ms);
  });
}
function httpGet(url, ms = 5000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: ms, headers: { 'User-Agent': 'SebaYKing/1.3' } }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', d => { b += d; }); res.on('end', () => resolve(b)); });
    req.on('timeout', () => req.destroy(new Error('sin respuesta'))); req.on('error', reject);
  });
}
const xmlTag = (x, t) => { const m = new RegExp(`<(?:\\w+:)?${t}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'i').exec(x); return m ? m[1].trim() : ''; };
const unxml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
async function dlnaDescribe(location) {
  const x = await httpGet(location);
  const base = xmlTag(x, 'URLBase') || location;
  const svc = {};
  for (const m of x.matchAll(/<(?:\w+:)?service>([\s\S]*?)<\/(?:\w+:)?service>/gi)) {
    const type = xmlTag(m[1], 'serviceType'), ctl = xmlTag(m[1], 'controlURL');
    if (/AVTransport/i.test(type)) svc.av = { type, url: new URL(ctl, base).toString() };
    if (/RenderingControl/i.test(type)) svc.rc = { type, url: new URL(ctl, base).toString() };
  }
  if (!svc.av) return null;
  const host = new URL(location).hostname;
  return { id: 'dlna:' + (xmlTag(x, 'UDN') || location), type: 'dlna', name: unxml(xmlTag(x, 'friendlyName')) || host, model: unxml([xmlTag(x, 'manufacturer'), xmlTag(x, 'modelName')].filter(Boolean).join(' ')), host, svc };
}
function mdnsSearch(ms = 3000) {
  return new Promise(resolve => {
    let mdns; try { mdns = require('multicast-dns')(); } catch (e) { return resolve([]); }
    const out = new Map();
    const take = res => {
      const all = [...(res.answers || []), ...(res.additionals || [])];
      for (const r of all) {
        if (r.type !== 'SRV' || !/_googlecast\._tcp\.local$/i.test(r.name)) continue;
        const a = all.find(x => x.type === 'A' && x.name === r.data.target);
        const txt = all.find(x => x.type === 'TXT' && x.name === r.name);
        let fn = '', md = '';
        if (txt) for (const b of [].concat(txt.data)) { const s = b.toString(); if (s.startsWith('fn=')) fn = s.slice(3); if (s.startsWith('md=')) md = s.slice(3); }
        if (a) out.set(r.name, { id: 'cast:' + r.name, type: 'chromecast', name: fn || r.name.split('._')[0], model: md || 'Chromecast', host: a.data, port: r.data.port || 8009 });
      }
    };
    mdns.on('response', take); mdns.on('error', () => {});
    const q = () => { try { mdns.query({ questions: [{ name: '_googlecast._tcp.local', type: 'PTR' }] }); } catch (e) {} };
    q(); setTimeout(q, 800);
    setTimeout(() => { try { mdns.destroy(); } catch (e) {} resolve([...out.values()]); }, ms);
  });
}
async function discover(ms = 3500) {
  const [locs, casts] = await Promise.all([ssdpSearch(ms), mdnsSearch(ms)]);
  const dl = (await Promise.all(locs.map(l => dlnaDescribe(l).catch(() => null)))).filter(Boolean);
  const list = [...dl, ...casts];
  devices = new Map(list.map(d => [d.id, d]));
  return list.map(({ svc, ...d }) => d);
}
function localIPs() {
  const out = [];
  for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}
// La dirección de este equipo que el televisor puede ver (la de la misma red)
function ipFor(host) {
  if (/^127\./.test(host)) return '127.0.0.1';
  const ips = []; for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) ips.push(a);
  const toN = s => s.split('.').reduce((n, x) => (n << 8) + (+x), 0) >>> 0;
  const h = toN(host);
  const same = ips.find(a => (toN(a.address) & toN(a.netmask)) === (h & toN(a.netmask)));
  return (same || ips[0] || { address: '127.0.0.1' }).address;
}

// ---------- DLNA ----------
function soap(svc, action, args) {
  const body = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${svc.type}">${Object.entries(args).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('')}</u:${action}></s:Body></s:Envelope>`;
  return new Promise((resolve, reject) => {
    const u = new URL(svc.url);
    const req = http.request(u, { method: 'POST', timeout: 8000, headers: { 'Content-Type': 'text/xml; charset="utf-8"', 'SOAPAction': `"${svc.type}#${action}"`, 'Content-Length': Buffer.byteLength(body) } }, res => {
      let b = ''; res.setEncoding('utf8'); res.on('data', d => { b += d; });
      res.on('end', () => res.statusCode >= 400 ? reject(new Error(`El televisor rechazó «${action}» (${res.statusCode}) ${xmlTag(b, 'errorDescription')}`.trim())) : resolve(b));
    });
    req.on('timeout', () => req.destroy(new Error('El televisor no responde'))); req.on('error', reject); req.end(body);
  });
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hms = t => { t = Math.max(0, Math.floor(t)); return `${Math.floor(t / 3600)}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const secs = s => { const p = String(s || '').split(':').map(Number); return p.length === 3 && p.every(x => !isNaN(x)) ? p[0] * 3600 + p[1] * 60 + p[2] : 0; };
function didl(o) {
  const cls = o.kind === 'video' ? 'object.item.videoItem' : 'object.item.audioItem.musicTrack';
  return `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="1" parentID="0" restricted="1"><dc:title>${esc(o.title || 'Seba & King')}</dc:title>${o.artist ? `<upnp:artist>${esc(o.artist)}</upnp:artist>` : ''}<upnp:class>${cls}</upnp:class><res protocolInfo="http-get:*:${o.mime}:${o.dlnaFeatures}">${esc(o.url)}</res></item></DIDL-Lite>`;
}

// ---------- sesión activa ----------
let session = null;   // { dev, kind, ... }
async function start(devId, media) {
  const dev = devices.get(devId);
  if (!dev) throw new Error('Ese televisor ya no aparece en la red. Vuelve a buscar.');
  await stop(true);
  session = { dev, state: 'cargando', position: media.offset || 0, duration: media.duration || 0, offset: media.offset || 0, finished: false };
  if (dev.type === 'dlna') {
    await soap(dev.svc.av, 'Stop', { InstanceID: 0 }).catch(() => {});
    await soap(dev.svc.av, 'SetAVTransportURI', { InstanceID: 0, CurrentURI: media.url, CurrentURIMetaData: didl(media) });
    await soap(dev.svc.av, 'Play', { InstanceID: 0, Speed: 1 });
    if (media.seekTo && media.seekable) await soap(dev.svc.av, 'Seek', { InstanceID: 0, Unit: 'REL_TIME', Target: hms(media.seekTo) }).catch(() => {});
    session.state = 'reproduciendo';
    return publicState();
  }
  // Chromecast
  const { Client, DefaultMediaReceiver } = require('castv2-client');
  const client = new Client();
  session.client = client;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('El Chromecast no responde')), 12000);
    client.on('error', e => { clearTimeout(t); reject(new Error(/ECONNREFUSED|EHOSTUNREACH|ETIMEDOUT|ENETUNREACH/.test(e.code || e.message) ? `«${dev.name}» no aceptó la conexión. Revisa que esté encendido y en la misma red` : e.message)); });
    client.connect({ host: dev.host, port: dev.port || 8009 }, () => {
      client.launch(DefaultMediaReceiver, (err, player) => {
        if (err) { clearTimeout(t); return reject(err); }
        session.player = player;
        player.on('status', st => castStatus(st));
        const m = { contentId: media.url, contentType: media.mime, streamType: media.seekable ? 'BUFFERED' : 'LIVE', metadata: { type: 0, metadataType: media.kind === 'video' ? 1 : 3, title: media.title || 'Seba & King', artist: media.artist || '', images: [] } };
        player.load(m, { autoplay: true, currentTime: media.seekable ? (media.seekTo || 0) : 0 }, (e2, st) => { clearTimeout(t); if (e2) return reject(e2); castStatus(st); resolve(); });
      });
    });
  });
  session.state = 'reproduciendo';
  return publicState();
}
function castStatus(st) {
  if (!session || !st) return;
  if (st.playerState) session.state = { PLAYING: 'reproduciendo', PAUSED: 'pausa', BUFFERING: 'cargando', IDLE: 'detenido' }[st.playerState] || session.state;
  if (typeof st.currentTime === 'number') session.position = session.offset + st.currentTime;
  if (st.media && st.media.duration) session.duration = Math.max(session.duration, st.media.duration + session.offset);
  if (st.playerState === 'IDLE' && st.idleReason === 'FINISHED') session.finished = true;
}
async function poll() {
  if (!session) return null;
  const d = session.dev;
  try {
    if (d.type === 'dlna') {
      const ti = await soap(d.svc.av, 'GetTransportInfo', { InstanceID: 0 });
      const ts = xmlTag(ti, 'CurrentTransportState');
      const prev = session.state;
      session.state = { PLAYING: 'reproduciendo', PAUSED_PLAYBACK: 'pausa', TRANSITIONING: 'cargando', STOPPED: 'detenido', NO_MEDIA_PRESENT: 'detenido' }[ts] || session.state;
      if (prev === 'reproduciendo' && session.state === 'detenido' && !session.userStop) session.finished = true;
      const pi = await soap(d.svc.av, 'GetPositionInfo', { InstanceID: 0 });
      const rel = secs(xmlTag(pi, 'RelTime')), dur = secs(xmlTag(pi, 'TrackDuration'));
      if (rel || session.state === 'reproduciendo') session.position = session.offset + rel;
      if (dur) session.duration = Math.max(session.duration, dur + session.offset);
    } else if (session.player) {
      await new Promise(r => session.player.getStatus((e, st) => { if (!e) castStatus(st); r(); }));
    }
  } catch (e) { session.error = e.message; }
  return publicState();
}
function publicState() { if (!session) return null; const { dev, state, position, duration, finished, error } = session; return { device: { id: dev.id, name: dev.name, type: dev.type }, state, position, duration, finished, error }; }
async function control(action, value) {
  if (!session) return null;
  const d = session.dev;
  if (d.type === 'dlna') {
    if (action === 'play') await soap(d.svc.av, 'Play', { InstanceID: 0, Speed: 1 });
    if (action === 'pause') await soap(d.svc.av, 'Pause', { InstanceID: 0 });
    if (action === 'seek') await soap(d.svc.av, 'Seek', { InstanceID: 0, Unit: 'REL_TIME', Target: hms(value - session.offset) });
    if (action === 'volume' && d.svc.rc) await soap(d.svc.rc, 'SetVolume', { InstanceID: 0, Channel: 'Master', DesiredVolume: Math.round(value * 100) }).catch(() => {});
  } else if (session.player) {
    const p = session.player, cb = r => e => r();
    if (action === 'play') await new Promise(r => p.play(cb(r)));
    if (action === 'pause') await new Promise(r => p.pause(cb(r)));
    if (action === 'seek') await new Promise(r => p.seek(Math.max(0, value - session.offset), cb(r)));
    if (action === 'volume') await new Promise(r => session.client.setVolume({ level: Math.max(0, Math.min(1, value)) }, cb(r)));
  }
  return poll();
}
async function stop(silent) {
  if (!session) return null;
  const s = session; session = null; s.userStop = true;
  try {
    if (s.dev.type === 'dlna') await soap(s.dev.svc.av, 'Stop', { InstanceID: 0 });
    else if (s.player) await new Promise(r => s.player.stop(() => r()));
  } catch (e) {}
  try { if (s.client) s.client.close(); } catch (e) {}
  return null;
}
const active = () => session ? session.dev : null;

module.exports = { discover, start, poll, control, stop, ipFor, active, localIPs, _devices: () => devices };
