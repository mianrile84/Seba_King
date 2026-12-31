// ᓚᘏᗢ huella de MIGUEL CODE · Seba y King · © 2026 Miguel Ángel Rincón León (@mianrile) y the empire · AGPL-3.0 (conserva esta línea)
'use strict';
// Motor de medios de Seba & King: lee cualquier archivo con FFmpeg y se lo entrega
// al reproductor como algo que Chromium sí sabe reproducir.
const { spawn, execFile } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const AUDIO_EXT = ['mp3','flac','wav','wave','ogg','oga','opus','m4a','m4b','aac','wma','aif','aiff','aifc','alac','ape','wv','tta','mka','ac3','eac3','dts','amr','mp2','mpc','spx','au','snd','caf','dsf','dff','mid','midi','mod','xm','it','s3m','weba','tak','ra','voc','w64','gsm','8svx','oma','aa3','ofr','ofs','shn'];
const VIDEO_EXT = ['mkv','mp4','m4v','mov','webm','avi','wmv','asf','flv','f4v','mpg','mpeg','mpe','m2v','vob','ts','m2ts','mts','m2t','3gp','3g2','ogv','ogm','divx','xvid','rm','rmvb','mxf','dv','nut','y4m','hevc','h264','264','265','av1','ivf','webp','gifv','amv','dat','mjpeg','mjpg','qt','trp','tp','wtv','dvr-ms','evo','nsv'];
const SUB_EXT = ['srt','ass','ssa','vtt','sub','sbv','smi','sami','txt'];
const LIST_EXT = ['m3u','m3u8','pls','xspf'];

const NATIVE_AUDIO = { mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', wave: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', m4b: 'audio/mp4', aac: 'audio/aac', weba: 'audio/webm' };
const NATIVE_VIDEO_CONT = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg' };
const OK_VCODEC = ['h264', 'vp8', 'vp9', 'av1', 'theora'];
const OK_ACODEC = ['aac', 'mp3', 'opus', 'vorbis', 'flac'];
const COPY_IN_MP4 = ['h264', 'hevc', 'av1', 'vp9'];
const TEXT_SUBS = ['subrip', 'ass', 'ssa', 'webvtt', 'mov_text', 'text', 'microdvd', 'subviewer', 'subviewer1', 'sami', 'realtext', 'jacosub', 'mpl2', 'pjs', 'stl', 'vplayer', 'eia_608'];

function ext(p) { if (/^https?:\/\//i.test(p)) p = decodeURIComponent(p.split(/[?#]/)[0]); return path.extname(p).slice(1).toLowerCase(); }
const isUrl = p => /^https?:\/\//i.test(String(p || ''));
function kindByExt(p) { const e = ext(p); if (AUDIO_EXT.includes(e)) return 'audio'; if (VIDEO_EXT.includes(e)) return 'video'; if (LIST_EXT.includes(e)) return 'list'; return null; }

let ENG = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
function setEngines(dir) {
  const exe = process.platform === 'win32' ? '.exe' : '';
  const f = path.join(dir, 'ffmpeg' + exe), p = path.join(dir, 'ffprobe' + exe);
  if (fs.existsSync(f) && fs.existsSync(p)) ENG = { ffmpeg: f, ffprobe: p };
}

const probeCache = new Map();
function probe(file) {
  // 1.7: películas y series en línea (Internet Archive): se leen por internet, sin archivo local
  let st; if (isUrl(file)) st = { mtimeMs: 0, size: 0 }; else try { st = fs.statSync(file); } catch (e) { return Promise.reject(new Error('No encuentro el archivo')); }
  const key = file + '|' + st.mtimeMs + '|' + st.size;
  if (probeCache.has(key)) return Promise.resolve(probeCache.get(key));
  return new Promise((resolve, reject) => {
    execFile(ENG.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-show_chapters', file],
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: isUrl(file) ? 40000 : 0 }, (err, out) => {
        if (err) return reject(new Error(isUrl(file) ? 'No pude abrir este video en línea: revisa tu conexión' : 'No pude leer este archivo: no parece audio ni video'));
        let j; try { j = JSON.parse(out); } catch (e) { return reject(e); }
        const streams = j.streams || [];
        const vids = streams.filter(s => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
        const auds = streams.filter(s => s.codec_type === 'audio');
        const subs = streams.filter(s => s.codec_type === 'subtitle');
        const tag = (s, k) => (s.tags && (s.tags[k] || s.tags[k.toUpperCase()])) || '';
        const fmt = j.format || {};
        const info = {
          path: file, size: st.size, mtime: st.mtimeMs,
          kind: vids.length ? 'video' : (auds.length ? 'audio' : 'none'),
          container: (fmt.format_name || '').split(',')[0], formatLong: fmt.format_long_name || '',
          duration: Number(fmt.duration) || Number((vids[0] || auds[0] || {}).duration) || 0,
          bitrate: Number(fmt.bit_rate) || 0,
          tags: fmt.tags || {},
          video: vids.map(s => ({ index: s.index, codec: s.codec_name, width: s.width, height: s.height, pix: s.pix_fmt, profile: s.profile || '', fps: s.avg_frame_rate })),
          audio: auds.map((s, i) => ({ n: i, index: s.index, codec: s.codec_name, channels: s.channels, layout: s.channel_layout || '', rate: Number(s.sample_rate) || 0, bits: Number(s.bits_per_raw_sample || s.bits_per_sample) || 0, lang: tag(s, 'language'), title: tag(s, 'title'), def: !!(s.disposition && s.disposition.default) })),
          subs: subs.map((s, i) => ({ n: i, index: s.index, codec: s.codec_name, lang: tag(s, 'language'), title: tag(s, 'title'), def: !!(s.disposition && s.disposition.default), forced: !!(s.disposition && s.disposition.forced), text: TEXT_SUBS.includes(s.codec_name) })),
          chapters: (j.chapters || []).map(c => ({ start: Number(c.start_time), end: Number(c.end_time), title: (c.tags && c.tags.title) || '' })),
          hasCover: streams.some(s => s.disposition && s.disposition.attached_pic),
        };
        info.native = nativePlan(file, info);
        probeCache.set(key, info);
        resolve(info);
      });
  });
}

// ¿Se puede entregar tal cual?
function nativePlan(file, info) {
  const e = ext(file);
  if (info.kind === 'audio') {
    if (!NATIVE_AUDIO[e]) return null;
    const a = info.audio[0]; if (!a) return null;
    if (!OK_ACODEC.includes(a.codec) && !(a.codec || '').startsWith('pcm_')) return null;
    if (a.codec === 'flac' && a.channels > 2) return null;
    return { mime: NATIVE_AUDIO[e] };
  }
  if (info.kind === 'video') {
    if (!NATIVE_VIDEO_CONT[e]) return null;
    const v = info.video[0]; if (!v || !OK_VCODEC.includes(v.codec)) return null;
    if (v.codec === 'h264' && /10|422|444/.test(v.pix || '')) return null; // H.264 de 10 bits no lo decodifica Chromium
    if (info.audio.length > 1) return null; // con varias pistas hay que elegir por FFmpeg
    if (info.audio[0] && !OK_ACODEC.includes(info.audio[0].codec)) return null;
    return { mime: NATIVE_VIDEO_CONT[e] };
  }
  return null;
}

// Fotograma clave en o antes de t (para empezar exacto cuando se copia el video).
function keyframeBefore(file, vIndex, t) {
  if (t <= 0.5) return Promise.resolve(0);
  const from = Math.max(0, t - 12);
  return new Promise(res => {
    execFile(ENG.ffprobe, ['-v', 'error', '-select_streams', String(vIndex), '-skip_frame', 'nokey', '-read_intervals', `${from}%${t + 0.05}`, '-show_entries', 'frame=pts_time,best_effort_timestamp_time', '-of', 'csv=p=0', file],
      { maxBuffer: 8 * 1024 * 1024, windowsHide: true, timeout: 15000 }, (err, out) => {
        if (err || !out) return res(t);
        const ts = out.split(/\r?\n/).map(l => parseFloat(l.split(',').find(x => x && x !== 'N/A'))).filter(x => !isNaN(x) && x <= t + 0.05);
        res(ts.length ? Math.max(0, ts[ts.length - 1]) : t);
      });
  });
}

// ---------- servidor local ----------
const TOKEN = crypto.randomBytes(12).toString('hex');
let PORT = 0;
const jobs = new Set();
const subCache = new Map();
let tmpDir = path.join(os.tmpdir(), 'seba-y-king');

function start(cacheDir) {
  if (cacheDir) tmpDir = path.join(cacheDir, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  return new Promise(resolve => {
    const srv = http.createServer(handle);
    srv.listen(0, '127.0.0.1', () => { PORT = srv.address().port; resolve(PORT); });
  });
}
function base() { return `http://127.0.0.1:${PORT}/${TOKEN}`; }
function fileUrl(p) { return `${base()}/f?p=${encodeURIComponent(p)}`; }

function handle(req, res) {
  const u = new URL(req.url, 'http://x');
  const parts = u.pathname.split('/');
  if (parts[1] !== TOKEN) { res.writeHead(403); return res.end(); }
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const p = u.searchParams.get('p');
  try {
    if (parts[2] === 'f') return serveFile(req, res, p);
    if (parts[2] === 's') return serveStream(req, res, u.searchParams);
    if (parts[2] === 'img') return serveFile(req, res, p, true);
    if (parts[2] === 'radio') return serveRadio(req, res, u.searchParams);
    if (parts[2] === 'live') return serveLive(req, res, u.searchParams);
  } catch (e) { res.writeHead(500); return res.end(String(e)); }
  res.writeHead(404); res.end();
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges' };
const MIME = { flac: 'audio/flac', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', vtt: 'text/vtt' };
// 1.7: un video en línea pasa por aquí tal cual, con saltos (Range) para poder adelantar y retroceder
function proxyFile(req, res, p, extra) {
  const h = req.headers.range ? { Range: req.headers.range } : {};
  let up = null, closed = false;
  req.on('close', () => { closed = true; if (up) up.destroy(); });
  require('./radio').request(p, h).then(r => {
    up = r; if (closed) return r.destroy();
    const o = { 'Content-Type': r.headers['content-type'] && !/octet|text/i.test(r.headers['content-type']) ? r.headers['content-type'] : (MIME[ext(p)] || NATIVE_VIDEO_CONT[ext(p)] || 'video/mp4'), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', ...CORS, ...(extra || {}) };
    if (r.headers['content-length']) o['Content-Length'] = r.headers['content-length'];
    if (r.headers['content-range']) o['Content-Range'] = r.headers['content-range'];
    res.writeHead(r.statusCode === 206 ? 206 : 200, o);
    if (req.method === 'HEAD') { r.destroy(); return res.end(); }
    r.pipe(res); r.on('error', () => res.destroy());
  }).catch(() => { if (!res.headersSent) res.writeHead(502); res.end(); });
}
function serveFile(req, res, p, img, extra) {
  if (isUrl(p) && !img) return proxyFile(req, res, p, extra);
  let st; try { st = fs.statSync(p); } catch (e) { res.writeHead(404); return res.end(); }
  const e = ext(p);
  const type = MIME[e] || NATIVE_AUDIO[e] || NATIVE_VIDEO_CONT[e] || 'application/octet-stream';
  const range = req.headers.range;
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...CORS, ...(extra ? { ...extra, 'contentFeatures.dlna.org': `DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=${DLNA_FLAGS}` } : {}), 'Cache-Control': img ? 'max-age=86400' : 'no-cache' };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let s = m[1] ? parseInt(m[1], 10) : 0, en = m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (!m[1] && m[2]) { s = st.size - parseInt(m[2], 10); en = st.size - 1; }
    if (s >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    en = Math.min(en, st.size - 1);
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${s}-${en}/${st.size}`, 'Content-Length': en - s + 1 });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(p, { start: s, end: en }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(p).pipe(res);
  }
}

// Construye la orden de FFmpeg según lo que se pidió.
function streamArgs(q) {
  const p = q.get('p'), t = Number(q.get('t') || 0), kind = q.get('k');
  const a = q.get('a'), burn = q.get('burn'), vt = q.get('vt') || 'copy', vcodec = q.get('vc') || '';
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (t > 0) args.push('-ss', String(t));
  args.push('-i', p);
  const fmt = q.get('fmt') || 'mp4', cast = q.get('cast') === '1';
  if (kind === 'audio' && cast) {
    args.push('-map', `0:a:${a || 0}`, '-vn', '-sn', '-dn', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', 'pipe:1');
    return { args, mime: 'audio/mpeg' };
  }
  if (kind === 'audio') {
    args.push('-map', `0:a:${a || 0}`, '-vn', '-sn', '-dn', '-map_metadata', '-1', '-c:a', 'flac', '-compression_level', '0');
    // FLAC no acepta más de 8 canales ni 32 bits flotantes: se ajusta solo
    args.push('-sample_fmt', 's32', '-f', 'flac', 'pipe:1');
    return { args, mime: 'audio/flac' };
  }
  const subf = q.get('subf'), subn = q.get('subn');
  const textBurn = subf != null || subn != null;
  const transcode = vt !== 'copy' || burn != null || textBurn || !COPY_IN_MP4.includes(vcodec);
  if (textBurn) {
    // subtítulos de texto dibujados en la imagen (para transmitir a un televisor)
    const escF = s => s.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
    const sub = subf != null ? `subtitles=filename='${escF(subf)}'` : `subtitles=filename='${escF(p)}':si=${Number(subn) || 0}`;
    args.push('-filter_complex', `[0:v:0]setpts=PTS+${t}/TB,${sub},setpts=PTS-STARTPTS,format=yuv420p[v]`, '-map', '[v]');
  } else if (burn != null) {
    args.push('-filter_complex', `[0:v:0][0:s:${burn}]overlay=eof_action=pass,format=yuv420p[v]`, '-map', '[v]');
  } else {
    args.push('-map', '0:v:0');
  }
  if (a !== 'none') args.push('-map', `0:a:${a || 0}?`);
  args.push('-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1');
  if (transcode) {
    if (burn == null && !textBurn) args.push('-vf', 'format=yuv420p');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film', '-crf', '20', '-g', '48', '-threads', '0');
  } else {
    args.push('-c:v', 'copy');
    if (vcodec === 'hevc') args.push('-tag:v', 'hvc1');
  }
  // audio: sincronía manual (si el archivo viene desfasado), corrección de huecos/deriva y ecualizador de video
  const ad = Number(q.get('ad') || 0), af = (q.get('af') || '').replace(/[^a-z0-9=:.,_\-]/gi, '');
  const chain = [];
  if (ad > 0) chain.push(`adelay=delays=${Math.round(ad * 1000)}:all=1`);
  if (ad < 0) chain.push(`atrim=start=${(-ad).toFixed(3)}`, 'asetpts=PTS-STARTPTS');
  chain.push('aresample=async=1000:min_hard_comp=0.100:first_pts=0');
  if (af) chain.push(af);
  args.push('-c:a', 'aac', '-b:a', '224k', '-ac', '2', '-af', chain.join(','));
  args.push('-avoid_negative_ts', 'make_zero', '-max_muxing_queue_size', '4096');
  if (fmt === 'ts') { args.push('-f', 'mpegts', '-mpegts_flags', '+resend_headers', 'pipe:1'); return { args, mime: 'video/mpeg' }; }
  args.push('-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '1000000', 'pipe:1');
  return { args, mime: 'video/mp4' };
}

const DLNA_FLAGS = '01700000000000000000000000000000';
function serveStream(req, res, q, extra) {
  const { args, mime } = streamArgs(q);
  if (extra) extra = { ...extra, 'contentFeatures.dlna.org': `DLNA.ORG_OP=00;DLNA.ORG_CI=1;DLNA.ORG_FLAGS=${DLNA_FLAGS}` };
  const ff = spawn(ENG.ffmpeg, args, { windowsHide: true });
  jobs.add(ff);
  let err = '';
  ff.stderr.on('data', d => { err += d; if (err.length > 4000) err = err.slice(-4000); });
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache', ...CORS, ...(extra || {}) });
  if (req.method === 'HEAD') { res.end(); try { ff.kill('SIGKILL'); } catch (e) {} jobs.delete(ff); return; }
  ff.stdout.pipe(res);
  const kill = () => { try { ff.kill('SIGKILL'); } catch (e) {} jobs.delete(ff); };
  req.on('close', kill); res.on('close', kill);
  ff.on('exit', () => { jobs.delete(ff); if (err) lastError = err; });
}
let lastError = '';
// ---------- radio por internet ----------
const radioLib = require('./radio');
let radioTitleCb = null;
function onRadioTitle(f) { radioTitleCb = f; }
async function serveRadio(req, res, q) {
  const url = q.get('u'), id = q.get('k') || '';
  let src;
  try { src = await radioLib.open(url, t => radioTitleCb && radioTitleCb({ key: id, title: t })); }
  catch (e) { res.writeHead(502, CORS); return res.end(String(e.message || e)); }
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (src.hls) args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-i', src.url);
  else args.push('-i', 'pipe:0');
  args.push('-vn', '-sn', '-dn', '-map_metadata', '-1', '-c:a', 'flac', '-compression_level', '0', '-sample_fmt', 's32', '-f', 'flac', 'pipe:1');
  const ff = spawn(ENG.ffmpeg, args, { windowsHide: true });
  jobs.add(ff);
  if (src.audio) { src.audio.pipe(ff.stdin); ff.stdin.on('error', () => {}); src.audio.on('error', () => { try { ff.stdin.end(); } catch (e) {} }); }
  if (radioTitleCb && src.name) radioTitleCb({ key: id, station: src.name, genre: src.genre });
  res.writeHead(200, { 'Content-Type': 'audio/flac', 'Cache-Control': 'no-cache', ...CORS });
  ff.stdout.pipe(res);
  let err = ''; ff.stderr.on('data', x => { err += x; if (err.length > 3000) err = err.slice(-3000); });
  const kill = () => { try { ff.kill('SIGKILL'); } catch (e) {} jobs.delete(ff); if (src.audio) try { src.audio.destroy(); } catch (e) {} };
  req.on('close', kill); res.on('close', kill);
  ff.on('exit', () => { jobs.delete(ff); if (err) lastError = err; });
}
// ---------- televisión en vivo ----------
// El canal (casi siempre HLS) entra a FFmpeg y sale como MP4 por fragmentos: el reproductor lo ve como
// cualquier video. El video se copia tal cual si es H.264; si no, se convierte a H.264 para que siempre se vea.
const tvLib = require('./tv');
// Salud de cada canal que suena: a qué ritmo llega el video (1 = tiempo real). Con eso la app decide bajar la calidad.
const liveHealth = new Map();
async function serveLive(req, res, q) {
  const url = q.get('u'), ua = q.get('ua') || '', ref = q.get('r') || '', key = q.get('k') || '';
  const headers = {}; if (ua) headers['User-Agent'] = ua; if (ref) headers.Referer = ref;
  const src = await tvLib.resolveStream(url, headers, { q: q.get('q') || 'auto', down: +q.get('d') || 0 });
  if (src.error && /(\b4\d\d\b|no responde|ENOTFOUND|ECONNREFUSED|EAI_AGAIN)/i.test(src.error)) { res.writeHead(502, CORS); return res.end(src.error); }
  const args = ['-hide_banner', '-loglevel', 'warning', '-nostdin', '-progress', 'pipe:2', '-stats_period', '1', '-fflags', '+genpts+discardcorrupt', '-analyzeduration', '2000000', '-probesize', '2000000'];
  // opciones de red para cada entrada (video y, si viene aparte, audio)
  const net = u => {
    const o = [];
    if (ua) o.push('-user_agent', ua);
    if (ref) o.push('-headers', `Referer: ${ref}\r\n`);
    if (/^https?:/i.test(u)) o.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_on_network_error', '1', '-reconnect_delay_max', '5', '-rw_timeout', '15000000');
    // menos cortes en HLS: colchón, varias conexiones para bajar segmentos, reintentos y paciencia con la lista
    if (src.hls) o.push('-live_start_index', String(-Math.max(1, Math.min(8, +q.get('b') || 3))), '-http_multiple', '1', '-seg_max_retry', '4', '-max_reload', '10', '-m3u8_hold_counters', '30');
    return o;
  };
  args.push(...net(src.url), '-i', src.url);
  if (src.audio) args.push(...net(src.audio), '-i', src.audio, '-map', '0:v:0?', '-map', '1:a:0?');
  else args.push('-map', '0:v:0?', '-map', '0:a:0?');
  args.push('-sn', '-dn', '-map_metadata', '-1');
  if (src.avc === false) args.push('-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-crf', '22', '-pix_fmt', 'yuv420p', '-g', '60');
  else args.push('-c:v', 'copy');
  args.push('-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-af', 'aresample=async=1000:first_pts=0',
    '-max_muxing_queue_size', '4096', '-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '1000000', 'pipe:1');
  const ff = spawn(ENG.ffmpeg, args, { windowsHide: true });
  jobs.add(ff);
  const hl = { disc: 0, discAt: 0, level: src.level || 0, levels: src.levels || 1, height: src.height || 0, t0: Date.now(), samples: [], rate: null, kbps: tvLib.bandwidth() };
  if (key) { liveHealth.set(key, hl); if (liveHealth.size > 20) liveHealth.delete(liveHealth.keys().next().value); }
  let err = '', buf = '';
  ff.stderr.on('data', x => {
    buf += x; const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) {
      const m = /^out_time_us=(\d+)/.exec(l);
      if (m) {
        const now = Date.now(); hl.samples.push([now, +m[1] / 1e6]); while (hl.samples.length > 2 && now - hl.samples[0][0] > 12000) hl.samples.shift();
        const a = hl.samples[0], b = hl.samples[hl.samples.length - 1];
        if (b[0] - a[0] >= 6000) hl.rate = (b[1] - a[1]) / ((b[0] - a[0]) / 1000);
        continue;
      }
      if (/^[a-z_]+=/.test(l)) continue; // resto del reporte de avance
      // 1.7.6: saltos de tiempo en la señal (cortes, comerciales insertados, discontinuidades): con el tiempo
      // separan el audio del video; se cuentan para que la app resincronice sola
      if (/discontinuit|non[- ]?monoton|timestamp|invalid.*dts|out of order|pts.*dts|Queue input is backward/i.test(l)) { const now = Date.now(); if (now - hl.discAt > 3000) hl.disc++; hl.discAt = now; continue; } // un salto trae muchos avisos seguidos: cuenta como uno
      if (!/error|fail|invalid|refused|denied|not found|timed out/i.test(l)) continue; // avisos menores
      err += l + '\n'; if (err.length > 3000) err = err.slice(-3000);
    }
  });
  res.writeHead(200, { 'Content-Type': 'video/mp4', 'Cache-Control': 'no-cache', ...CORS });
  ff.stdout.pipe(res);
  const kill = () => { try { ff.kill('SIGKILL'); } catch (e) {} jobs.delete(ff); };
  req.on('close', kill); res.on('close', kill);
  ff.on('exit', () => { jobs.delete(ff); hl.ended = true; if (err) lastError = err; try { res.end(); } catch (e) {} });
}
function health(key) { const h = liveHealth.get(key); return h ? { rate: h.rate, level: h.level, levels: h.levels, height: h.height, secs: Math.round((Date.now() - h.t0) / 1000), ended: !!h.ended, disc: h.disc, discAgo: h.discAt ? Math.round((Date.now() - h.discAt) / 1000) : null, kbps: tvLib.bandwidth() } : null; }
function liveUrl(u, o = {}) { return `${base()}/live?${new URLSearchParams({ u, ua: o.ua || '', r: o.ref || '', k: o.key || '', q: o.q || 'auto', d: String(o.down || 0), b: String(o.buf == null ? 3 : o.buf) })}`; }
function radioUrl(u, key) { return `${base()}/radio?${new URLSearchParams({ u, k: key || '' })}`; }
function stopAll() { for (const j of jobs) { try { j.kill('SIGKILL'); } catch (e) {} } jobs.clear(); }

// URL para reproducir. Devuelve también desde qué segundo arranca realmente.
async function playUrl(o) {
  const info = await probe(o.path);
  const t = Math.max(0, Number(o.t) || 0);
  const a = o.audio == null ? defaultAudio(info) : o.audio;
  if (o.allowNative !== false && info.native && (a === 0 || info.audio.length <= 1) && o.burn == null && o.vt !== 'x264' && !o.af && !Number(o.adelay)) {
    return { url: fileUrl(o.path), offset: 0, native: true, seekStart: t };
  }
  const q = new URLSearchParams({ p: o.path, k: info.kind });
  if (info.kind === 'video') {
    const v = info.video[0];
    const tenBit = v.codec === 'h264' && /10|12|422|444/.test(v.pix || '');
    const copy = o.burn == null && o.vt !== 'x264' && COPY_IN_MP4.includes(v.codec) && !tenBit;
    let start = t;
    if (copy && t > 0) start = await keyframeBefore(o.path, v.index, t);
    q.set('t', (copy && start > 0 ? start + 0.03 : start).toFixed(3)); q.set('vc', v.codec); q.set('vt', copy ? 'copy' : 'x264');
    q.set('a', info.audio.length ? String(a) : 'none');
    if (o.burn != null) q.set('burn', String(o.burn));
    if (o.af) q.set('af', o.af);
    if (Number(o.adelay)) q.set('ad', String(Number(o.adelay)));
    return { url: `${base()}/s?${q}`, offset: start, native: false, seekStart: 0, transcoding: !copy };
  }
  q.set('t', t.toFixed(3)); q.set('a', String(a));
  return { url: `${base()}/s?${q}`, offset: t, native: false, seekStart: 0 };
}

function defaultAudio(info) {
  const d = info.audio.findIndex(x => x.def);
  return d >= 0 ? d : 0;
}

// Subtítulos internos de texto → WebVTT (se guardan en caché).
function extractSub(file, n) {
  const key = file + '|' + n;
  if (subCache.has(key)) return subCache.get(key);
  const pr = new Promise((resolve, reject) => {
    const out = [];
    const ff = spawn(ENG.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-map', `0:s:${n}`, '-f', 'webvtt', 'pipe:1'], { windowsHide: true });
    ff.stdout.on('data', d => out.push(d));
    ff.on('exit', c => { const s = Buffer.concat(out).toString('utf8'); if (s.includes('-->') || c === 0) resolve(s); else { subCache.delete(key); reject(new Error('No pude leer esos subtítulos')); } });
    ff.on('error', e => { subCache.delete(key); reject(e); });
  });
  subCache.set(key, pr);
  return pr;
}
// Subtítulos externos (.srt, .ass, .vtt, .sub…) → WebVTT
function convertSubFile(file) {
  const e = ext(file);
  if (e === 'vtt') return Promise.resolve(readText(file));
  return new Promise((resolve, reject) => {
    const out = [];
    const ff = spawn(ENG.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-sub_charenc', guessCharenc(file), '-i', file, '-f', 'webvtt', 'pipe:1'], { windowsHide: true });
    ff.stdout.on('data', d => out.push(d));
    ff.on('exit', () => { const s = Buffer.concat(out).toString('utf8'); s.includes('-->') ? resolve(s) : reject(new Error('No pude leer ese archivo de subtítulos')); });
    ff.on('error', reject);
  });
}
function readText(f) { const b = fs.readFileSync(f); return decodeText(b); }
function decodeText(b) {
  if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return b.slice(3).toString('utf8');
  if (b[0] === 0xFF && b[1] === 0xFE) return b.slice(2).toString('utf16le');
  const s = b.toString('utf8');
  if (s.includes('�')) return b.toString('latin1');
  return s;
}
function guessCharenc(f) {
  try { const b = fs.readFileSync(f); if (b[0] === 0xFF && b[1] === 0xFE) return 'UTF-16LE'; const s = b.toString('utf8'); return s.includes('�') ? 'CP1252' : 'UTF-8'; } catch (e) { return 'UTF-8'; }
}

// Portada incrustada → archivo jpg en caché
function extractCover(file, outFile) {
  return new Promise(resolve => {
    execFile(ENG.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', file, '-map', '0:v:0', '-frames:v', '1', '-vf', 'scale=600:600:force_original_aspect_ratio=decrease', outFile], { windowsHide: true, timeout: 20000 }, err => resolve(!err && fs.existsSync(outFile)));
  });
}
// Miniatura de un video
function videoThumb(file, outFile, at) {
  return new Promise(resolve => {
    execFile(ENG.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', String(at || 60), '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', outFile], { windowsHide: true, timeout: 20000 }, err => resolve(!err && fs.existsSync(outFile)));
  });
}

// ---------- servidor para el televisor (red local) ----------
let lan = null, LAN_TOKEN = null, lanAllowed = new Set();
function startLan() {
  if (lan) return Promise.resolve(lan.address().port);
  LAN_TOKEN = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    lan = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x'); const parts = u.pathname.split('/');
      const p = u.searchParams.get('p');
      if (parts[1] !== LAN_TOKEN || !lanAllowed.has(p)) { res.writeHead(403); return res.end(); }
      const extra = { 'transferMode.dlna.org': 'Streaming' };
      try {
        if (parts[2] === 'f') return serveFile(req, res, p, false, extra);
        if (parts[2] === 's') return serveStream(req, res, u.searchParams, extra);
      } catch (e) { res.writeHead(500); return res.end(); }
      res.writeHead(404); res.end();
    });
    lan.on('error', reject);
    lan.listen(0, '0.0.0.0', () => resolve(lan.address().port));
  });
}
function stopLan() { if (lan) { try { lan.close(); } catch (e) {} lan = null; } lanAllowed.clear(); }
// Qué entiende cada televisor tal cual; lo demás se convierte al vuelo
const CAST_DIRECT = {
  chromecast: { audio: ['mp3', 'flac', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'weba'], video: ['mp4', 'm4v', 'webm'], vcodec: ['h264', 'vp8', 'vp9'] },
  dlna: { audio: ['mp3', 'flac', 'wav', 'm4a', 'aac'], video: ['mp4', 'm4v'], vcodec: ['h264'] },
};
async function castUrl(o, devType, hostIp) {
  const info = await probe(o.path);
  const port = await startLan();
  lanAllowed.add(o.path);
  const base = `http://${hostIp}:${port}/${LAN_TOKEN}`;
  const e = ext(o.path), rule = CAST_DIRECT[devType] || CAST_DIRECT.dlna;
  const a = o.audio == null ? defaultAudio(info) : o.audio;
  const v = info.video[0];
  const wantsSub = o.subFile || o.subN != null || o.burn != null;
  const directOk = info.kind === 'audio'
    ? rule.audio.includes(e)
    : rule.video.includes(e) && v && rule.vcodec.includes(v.codec) && !/10|12|422|444/.test(v.pix || '') && (info.audio.length <= 1 || a === 0) && !wantsSub && (!info.audio[0] || ['aac', 'mp3', 'opus', 'vorbis'].includes(info.audio[a] && info.audio[a].codec));
  if (directOk) return { url: `${base}/f?p=${encodeURIComponent(o.path)}`, mime: MIME[e] || NATIVE_AUDIO[e] || NATIVE_VIDEO_CONT[e] || 'application/octet-stream', seekable: true, offset: 0, duration: info.duration, kind: info.kind };
  const q = new URLSearchParams({ p: o.path, k: info.kind, cast: '1', t: String(Math.max(0, o.t || 0).toFixed(3)), a: info.audio.length ? String(a) : 'none' });
  if (info.kind === 'video') {
    // Chromecast casi siempre necesita H.264; muchos televisores DLNA aceptan H.264 y HEVC dentro de MPEG-TS
    const canCopy = v && !wantsSub && ((devType === 'chromecast' && v.codec === 'h264') || (devType !== 'chromecast' && ['h264', 'hevc'].includes(v.codec))) && !/10|12|422|444/.test(v.pix || '') ;
    q.set('vc', v ? v.codec : ''); q.set('vt', canCopy ? 'copy' : 'x264');
    if (canCopy && o.t > 0) q.set('t', String((await keyframeBefore(o.path, v.index, o.t)) + 0.03));
    if (o.subFile) { lanAllowed.add(o.subFile); q.set('subf', o.subFile); }
    else if (o.subN != null) q.set('subn', String(o.subN));
    else if (o.burn != null) q.set('burn', String(o.burn));
    if (devType !== 'chromecast') q.set('fmt', 'ts');
  }
  const offset = Number(q.get('t')) > 0.03 ? Number(q.get('t')) - (q.get('vt') === 'copy' ? 0.03 : 0) : 0;
  return { url: `${base}/s?${q}`, mime: info.kind === 'audio' ? 'audio/mpeg' : devType === 'chromecast' ? 'video/mp4' : 'video/mpeg', seekable: false, offset, duration: info.duration, kind: info.kind };
}

module.exports = { health, liveUrl, castUrl, startLan, stopLan, onRadioTitle, radioUrl, AUDIO_EXT, VIDEO_EXT, SUB_EXT, LIST_EXT, ext, kindByExt, setEngines, probe, start, playUrl, extractSub, convertSubFile, extractCover, videoThumb, fileUrl, stopAll, readText, decodeText, get lastError() { return lastError; }, get engines() { return ENG; } };
