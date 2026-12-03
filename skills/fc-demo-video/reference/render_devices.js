// Cierre con dispositivos: logo sube, mensaje y laptop/tablet/celular con la app viva dentro (60 fps determinista)
const puppeteer = require('puppeteer-core'); const path = require('path'); const fs = require('fs');
const { spawn } = require('child_process'); const ffmpeg = require('ffmpeg-static');
const FPS = 60, EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
const out = process.argv[3] || 'ch_devices.mp4';
const sl = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  const { installMocks, SESSION, BASE } = require('./mocks');
  await page.evaluateOnNewDocument(() => { Date.prototype.getHours = function () { return 9; }; });
  await installMocks(page);
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.goto('file:///' + path.join(__dirname, 'devices.html').replace(/\\/g, '/'));
  await sl(2500);
  const frs = page.frames().filter(f => f.url().startsWith(BASE));
  if (frs.length < 3) throw new Error('iframes: ' + frs.length);
  for (const f of frs) await f.evaluate(s => { localStorage.setItem('fc-session', JSON.stringify(s)); location.href = '/home'; }, SESSION);
  const src = 'data:image/png;base64,' + fs.readFileSync('cierre_last.png').toString('base64');
  await page.evaluate((s, b) => window.initLogo(s, b), src, [337, 350, 1583, 727]);
  await sl(5000);
  if (only) { fs.mkdirSync('prev', { recursive: true });
    for (const t of only) { await page.evaluate(t => render(t), t); await page.screenshot({ path: `prev/dev_${String(t).replace('.', '_')}.png` }); }
    await browser.close(); return; }
  const dur = await page.evaluate(() => window.DURATION), n = Math.round(dur * FPS);
  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '15', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => render(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close(); console.log('OK', out);
})();
