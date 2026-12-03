// Celular con el sitio público de la campaña (en vivo) sobre fondo transparente: node render_phone.js salida.mov duracion_total inicio
const puppeteer = require('puppeteer-core'); const ffmpeg = require('ffmpeg-static');
const { spawn } = require('child_process'); const path = require('path');
const FPS = 60, out = process.argv[2], dur = Number(process.argv[3]), start = Number(process.argv[4]);
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await p.goto(require('url').pathToFileURL(path.join(__dirname, 'phone.html')).href);
  await new Promise(r => setTimeout(r, 7000));        // el sitio carga dentro del iframe
  const shot = () => p.screenshot({ type: 'png', omitBackground: true });
  await p.evaluate(() => render(-1)); const blank = await shot();
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'png', '-pix_fmt', 'rgba', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(dur * FPS);
  for (let i = 0; i < n; i++) {
    const t = i / FPS - start; let buf = blank;
    if (t >= 0) { await p.evaluate(t => render(t), t); buf = await shot(); }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('OK', out);
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
