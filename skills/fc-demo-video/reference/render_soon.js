// Escena «Próximamente» (60 fps): node render_soon.js [salida.mp4]  |  con tiempos: node render_soon.js 1,3 prev
const puppeteer = require('puppeteer-core'); const path = require('path'); const fs = require('fs');
const { spawn } = require('child_process'); const ffmpeg = require('ffmpeg-static');
const FPS = 60, only = process.argv[3] === 'prev' ? process.argv[2].split(',').map(Number) : null, out = (!only && process.argv[2]) || 'ch_soon.mp4';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await p.goto(require('url').pathToFileURL(path.join(__dirname, 'soon.html')).href);
  await p.evaluate(s => window.initLogo(s), 'data:image/svg+xml;base64,' + fs.readFileSync('logo_new.svg').toString('base64'));
  if (only) { fs.mkdirSync('prev', { recursive: true }); for (const t of only) { await p.evaluate(t => render(t), t); await p.screenshot({ path: `prev/soon_${String(t).replace('.', '_')}.png` }); } await b.close(); return; }
  const n = Math.round((await p.evaluate(() => window.DURATION)) * FPS);
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '15', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) { await p.evaluate(t => render(t), i / FPS); const buf = await p.screenshot({ type: 'jpeg', quality: 95 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('OK', out);
})();
