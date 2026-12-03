// Montaje final (máx. 1 min): intro + escenas con formatos distintos + cierre.
// Formatos: right (ventana a la derecha), left (ventana a la izquierda), top (titular arriba), full (pantalla completa + fragmentos).
// Uso: node build_final.js [salida.mp4]      (REUSE=1 reutiliza capas de texto ya hechas)
const fs = require('fs'); const { spawn, spawnSync } = require('child_process'); const ffmpeg = require('ffmpeg-static');
const OUT = process.argv[2] || 'final.mp4';
const TRIMX = { supply: 3.9, fid: 1.5, help: 1.1, dash: 0.6 };
const SS = { fid: 0.5, supply: 0.5, help: 0.8 };   // recorte del arranque (el home se repite al entrar a cada módulo)
const XF = 0.4, TRIM = 0.62;   // TRIM: espera final recortada de cada escena
const run = (args, label) => new Promise((res, rej) => {
  const p = spawn(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  p.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg falló: ' + label)));
});
const node = (args, label) => new Promise((res, rej) => {
  const p = spawn(process.execPath, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  p.on('close', c => c === 0 ? res() : rej(new Error('node falló: ' + label)));
});
const marks = n => JSON.parse(fs.readFileSync(`seg5_${n}.marks.json`, 'utf8'));
const B = (a, b, o) => ({ t0: a, t1: b, ...o });
const WIN = { right: [680, 207, 1184, 666], left: [56, 207, 1184, 666], top: [320, 300, 1280, 720] };
const kpi = w => [{ src: 'frag/kpi_total.png', w }, { src: 'frag/kpi_proceso.png', w }, { src: 'frag/kpi_vencidas.png', w }];
function durOf(f) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-i', f], { encoding: 'utf8' });
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr);
  return (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
}

function scenes() {
  const d = marks('dash'), f = marks('fid'), u = marks('supply'), h = marks('help');
  return [
    { id: 'dash', layout: 'full', label: 'Planificación TI', dur: d.dur, beats: [
      B(d.filters + 0.05, d.charts - 0.1, { tag: '01', tagText: 'Planificación TI', l1: 'Tus tareas,', l2: 'siempre al día.', lift: kpi(500) }),
      B(d.charts + 0.2, d.dur - 0.1, { tag: '01', tagText: 'Planificación TI', l1: 'Avance real', l2: 'frente a lo esperado.', stat: { to: 92, suffix: '%', label: 'de avance real del plan' }, lift: [{ src: 'frag/avance_c.png', w: 980 }] }),
    ] },
    { id: 'fid', layout: 'top', phone: f.site + 0.25, label: 'Campañas', dur: f.dur, beats: [
      B(0.2, f.url - 1.1, { tag: '02', tagText: 'Campañas', l1: 'Campañas de puntos,', l2: 'sin salir del portal.' }),
      B(f.url - 0.9, f.dur - 0.1, { tag: '02', tagText: 'Campañas', l1: 'Un enlace público', l2: 'para cada campaña.' }),
    ] },
    { id: 'supply', layout: 'right', label: 'Supply+', dur: u.dur, beats: [
      B(0.2, u.inicio + 0.9, { tag: '03', tagText: 'Supply+', l1: 'Supply+,', l2: 'cada pedido bajo control.' }),
      B(u.inicio + 1.1, u.menu - 0.1, { tag: '03', tagText: 'Supply+', l1: 'Tu tablero,', l2: 'filtros y solicitudes.' }),
      B(u.analysis, u.ampliar - 0.1, { tag: '03', tagText: 'Análisis de pedidos', l1: 'Últimos 30 días,', l2: 'todo en verde.', stat: { to: 64, label: 'pedidos analizados' } }),
      B(u.ampliar, u.dur - 0.1, { tag: '03', tagText: 'Análisis de pedidos', l1: 'Amplía la tabla', l2: 'y arma tu vista.' }),
    ] },
    { id: 'help', layout: 'full', label: 'Centro de ayuda', dur: h.dur, beats: [
      B(0.95, h.question + 0.5, { tag: '04', tagText: 'Centro de ayuda', l1: '¿Necesitas saber qué hacer?', l2: '¿Tienes preguntas sobre los sistemas?', lift: [], scrimHold: (h.modal - 0.3) - (h.question + 0.5) }),
      B(h.section + 0.2, h.modal - 0.3, { tag: '04', tagText: 'Centro de ayuda', l1: 'Guías paso a paso,', l2: 'con capturas reales.', lift: [], noScrim: true }),
    ] },
  ];
}

(async () => {
  const sc = scenes();
  const CIERRE = process.env.CIERRE || 'cierre_usuario.mp4';
  const END = { dur: durOf(CIERRE) };
  await Promise.all(sc.map(async s => {
    fs.writeFileSync(`scene_${s.id}.json`, JSON.stringify({ label: s.label, layout: s.layout, win: WIN[s.layout], beats: s.beats, end: !!s.end }));
    if (process.env.REUSE && fs.existsSync(`tx_${s.id}.mov`)) return;
    await node(['render_text.js', `scene_${s.id}.json`, `tx_${s.id}.mov`, String(s.dur)], 'texto ' + s.id);
  }));
  await Promise.all(sc.map(s => {
    const common = ['-map', '[o]', '-r', '60', '-t', String(s.dur - (SS[s.id] || 0) - TRIM - (TRIMX[s.id] || 0)), '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', `ch_${s.id}.mp4`];
    if (s.layout === 'full') return run(['-ss', String(SS[s.id] || 0), '-i', `seg5_${s.id}.mp4`, '-ss', String(SS[s.id] || 0), '-i', `tx_${s.id}.mov`, '-filter_complex', '[0:v][1:v]overlay=0:0:shortest=1,format=yuv420p[o]', ...common], 'escena ' + s.id);
    const [x, y, w, h] = WIN[s.layout];
    if (s.phone) return node(['render_phone.js', 'ph_' + s.id + '.mov', String(s.dur), String(s.phone)], 'celular').then(() => run(['-loop', '1', '-framerate', '60', '-i', `bg_${s.layout}.png`, '-ss', String(SS[s.id] || 0), '-i', `seg5_${s.id}.mp4`, '-loop', '1', '-framerate', '60', '-i', `mask_${s.layout}.png`, '-ss', String(SS[s.id] || 0), '-i', `tx_${s.id}.mov`, '-ss', String(SS[s.id] || 0), '-i', 'ph_' + s.id + '.mov',
      '-filter_complex', `[1:v]scale=${w}:${h}:flags=lanczos,format=rgba[sv];[2:v]crop=${w}:${h}:${x}:${y},format=gray[m];[sv][m]alphamerge[rv];[0:v][rv]overlay=${x}:${y}:shortest=1[a];[a][3:v]overlay=0:0:shortest=1[t];[t][4:v]overlay=0:0:shortest=1,format=yuv420p[o]`, ...common], 'escena ' + s.id));
    return run(['-loop', '1', '-framerate', '60', '-i', `bg_${s.layout}.png`, '-ss', String(SS[s.id] || 0), '-i', `seg5_${s.id}.mp4`, '-loop', '1', '-framerate', '60', '-i', `mask_${s.layout}.png`, '-ss', String(SS[s.id] || 0), '-i', `tx_${s.id}.mov`,
      '-filter_complex', `[1:v]scale=${w}:${h}:flags=lanczos,format=rgba[sv];[2:v]crop=${w}:${h}:${x}:${y},format=gray[m];[sv][m]alphamerge[rv];[0:v][rv]overlay=${x}:${y}:shortest=1[a];[a][3:v]overlay=0:0:shortest=1,format=yuv420p[o]`, ...common], 'escena ' + s.id);
  }));
  await run(['-i', 'ch_devices.mp4', '-t', '4.6', '-c', 'copy', 'ch_devices_t.mp4'], 'remate');
  await run(['-i', CIERRE, '-vf', 'scale=1920:1080:flags=lanczos,fps=60,format=yuv420p', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', 'ch_end.mp4'], 'cierre');
  const clips = [{ f: 'part1_login.mp4', dur: durOf('part1_login.mp4') }, ...sc.map(s => ({ f: `ch_${s.id}.mp4`, dur: s.dur - (SS[s.id] || 0) - TRIM - (TRIMX[s.id] || 0) })), { f: 'ch_end.mp4', dur: END.dur }, { f: 'ch_devices_t.mp4', dur: durOf('ch_devices_t.mp4') }, { f: 'ch_soon.mp4', dur: durOf('ch_soon.mp4') }];
  const inputs = clips.flatMap(c => ['-i', c.f]);
  let chain = '', acc = '[0:v]', total = clips[0].dur;
  for (let i = 1; i < clips.length; i++) {
    const off = total - XF;
    chain += `${acc}[${i}:v]xfade=transition=fade:duration=${XF}:offset=${off.toFixed(3)}[x${i}];`;
    acc = `[x${i}]`; total = off + clips[i].dur;
  }
  chain += `${acc}format=yuv420p[v]`;
  await run([...inputs, '-filter_complex', chain, '-map', '[v]', '-r', '60', '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', OUT], 'unión');
  console.log('OK', OUT, 'duración', total.toFixed(2));
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
