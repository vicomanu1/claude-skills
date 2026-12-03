// Capa de texto lateral con transparencia, 60 fps.
// Uso: node render_text.js escena.json salida.mov duracion   |   node render_text.js escena.json prev t1,t2,...   |   node render_text.js assets
const puppeteer = require('puppeteer-core'); const ffmpeg = require('ffmpeg-static');
const { spawn } = require('child_process'); const path = require('path'); const fs = require('fs');
const FPS = 60, EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = f => 'file:///' + path.join(__dirname, f).split(path.sep).join('/');
(async () => {
  const b = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  if (process.argv[2] === 'assets') {
    const LAY = { right: [680, 207, 1184, 666], left: [56, 207, 1184, 666], top: [320, 300, 1280, 720] };
    for (const [n, [x, y, w, h]] of Object.entries(LAY)) for (const [m, out] of [['', 'bg_' + n + '.png'], ['&mask=1', 'mask_' + n + '.png']]) {
      await p.goto(url('bg.html') + '?x=' + x + '&y=' + y + '&w=' + w + '&h=' + h + m); await p.screenshot({ path: out });
    }
    await p.goto(url('bg.html') + '?end=1'); await p.screenshot({ path: 'bg_end.png' });
    await b.close(); return;
  }
  const scene = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  await p.evaluateOnNewDocument(s => { window.SCENE = s; }, scene);
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto(url('text.html')); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = r; i.onerror = r; }))));
  const shot = () => p.screenshot({ type: 'png', omitBackground: true });
  if (process.argv[3] === 'prev') {
    fs.mkdirSync('prev', { recursive: true });
    for (const t of process.argv[4].split(',').map(Number)) { await p.evaluate(t => render(t), t); fs.writeFileSync(`prev/tx_${t}.png`, await shot()); }
    await b.close(); return;
  }
  const out = process.argv[3], dur = Number(process.argv[4]);
  await p.evaluate(() => render(-1)); const blank = await shot();
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'png', '-pix_fmt', 'rgba', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(dur * FPS);
  for (let i = 0; i < n; i++) {
    await p.evaluate(t => render(t), i / FPS);
    const buf = (await p.evaluate(() => window.__active)) ? await shot() : blank;
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('OK', out);
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
