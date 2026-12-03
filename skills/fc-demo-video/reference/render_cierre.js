const puppeteer = require('puppeteer-core'); const path = require('path'); const fs = require('fs');
const { spawn } = require('child_process'); const ffmpeg = require('ffmpeg-static');
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null; const out = process.argv[3] || 'cierre_nuevo.mp4';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await p.goto(require('url').pathToFileURL(path.join(__dirname, 'cierre.html')).href);
  await p.evaluate(s => window.setup(s), fs.readFileSync('logo_new.svg', 'utf8'));
  if (only) { fs.mkdirSync('prev', { recursive: true }); for (const t of only) { await p.evaluate(t => render(t), t); await p.screenshot({ path: `prev/ci_${String(t).replace('.', '_')}.png` }); } await b.close(); return; }
  const n = Math.round(3.7 * 60);
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) { await p.evaluate(t => render(t), i / 60); const buf = await p.screenshot({ type: 'jpeg', quality: 96 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('OK', out);
})();
