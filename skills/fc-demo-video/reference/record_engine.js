// Escenas del portal con cámara de demo (zoom que sigue al cursor), deterministas a 60 fps. Todo simulado.
// Uso: node record5.js dash | fid | srv
const puppeteer = require('puppeteer-core');
const ffmpeg = require('ffmpeg-static');
const { spawn } = require('child_process');
const { gate, installMocks, SESSION, BASE } = require('./mocks');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FPS = 60, W = 1920, H = 1080;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sm = k => k * k * (3 - 2 * k);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const which = process.argv[2];
const OUT = `seg5_${which}.mp4`;
const K = Number(process.env.TEMPO || 1);          // ritmo: 1 = normal, 1.8 = 80 % más rápido
const CLIP = !!process.env.CLIPCAM;                // cámara por recorte: no deforma menús flotantes
const marks = {}; let T_ref = () => 0;

(async () => {
  const browser = await puppeteer.launch({ executablePath: EDGE, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    const mk = () => {
      if (document.getElementById('fcCursor')) return;
      const d = document.createElement('div');
      d.id = 'fcCursor';
      d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
      d.innerHTML = '<svg width="34" height="50" viewBox="0 0 12.6 20" style="position:absolute;left:0;top:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))"><path d="M0 0 L0 17 L4.4 13.2 L7.4 20 L10 18.9 L7 12.2 L12.6 12.2 Z" fill="#111" stroke="#fff" stroke-width="1" stroke-linejoin="round"/></svg>';
      document.documentElement.appendChild(d);
      window.addEventListener('mousemove', e => { d.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    };
    document.addEventListener('DOMContentLoaded', mk);
    if (document.readyState !== 'loading') mk();
    window.__pend = [];
    const st = window.setTimeout;
    window.setTimeout = (f, d, ...a) => { if (d === 700) { window.__pend.push(f); return 0; } return st(f, d, ...a); };
    window.__fire = () => { window.__pend.splice(0).forEach(f => f()); };
    window.__anims = new Map();
    window.__step = (t, tf) => {
      for (const a of document.getAnimations()) {
        if (!window.__anims.has(a)) { window.__anims.set(a, t - (a.currentTime || 0) / 1000); a.pause(); }
        a.currentTime = (t - window.__anims.get(a)) * 1000;
      }
      if (document.body) { document.body.style.transformOrigin = '0 0'; document.body.style.transform = tf; }
    };
    window.showDirectoryPicker = undefined;
    Date.prototype.getHours = function () { return 9; };   // saludo de la mañana
  });
  try { const cdp = await browser.target().createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'deny' }); } catch (e) { /* sin bloqueo */ }
  await installMocks(page);

  const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14', '-preset', 'medium', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });

  // ---- cámara: centro (cx,cy) del mundo en el centro de la pantalla, escala s; zoom suave en espacio logarítmico ----
  let T = 0, frames = 0, pos = [458, 595];
  const mark = n => { marks[n] = +T.toFixed(2); };
  let cam = { s: 1, cx: W / 2, cy: H / 2 }, tw = null;
  const fit = c => { const s = Math.max(1, c.s); return { s, cx: clamp(c.cx, W / 2 / s, W - W / 2 / s), cy: clamp(c.cy, H / 2 / s, H - H / 2 / s) }; };
  function setCam(s, cx, cy, d) { tw = { from: { ...cam }, to: { s, cx, cy }, t0: T, d: d / K }; }
  function tickCam() {
    if (!tw) return;
    const k = sm(clamp((T - tw.t0) / tw.d, 0, 1));
    const a = fit(tw.from), b = fit(tw.to);
    cam = { s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * k), cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k };
    if (k >= 1) tw = null;
  }
  const project = w => { if (CLIP) return w.slice();   const c = fit(cam); return [(w[0] - c.cx) * c.s + W / 2, (w[1] - c.cy) * c.s + H / 2]; };
  const transformStr = () => { if (CLIP) return 'none';  const c = fit(cam); return `translate(${W / 2 - c.cx * c.s}px,${H / 2 - c.cy * c.s}px) scale(${c.s})`; };

  async function frame() {
    tickCam();
    const v = project(pos);
    await page.mouse.move(v[0], v[1]);
    await page.evaluate((t, tf) => window.__step(t, tf), T, transformStr());
    let buf;
    if (CLIP) {
      const c = fit(cam);
      const sy = await page.evaluate(sc => { const v = document.querySelector('#fcCursor svg'); if (v) { v.style.transformOrigin = '0 0'; v.style.transform = 'scale(' + (1 / sc) + ')'; } return window.scrollY; }, c.s);
      buf = await page.screenshot({ type: 'jpeg', quality: 95, captureBeyondViewport: false, clip: { x: c.cx - W / 2 / c.s, y: sy + c.cy - H / 2 / c.s, width: W / c.s, height: H / c.s, scale: c.s } });
    } else buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    frames++; T = frames / FPS;
  }
  async function wait(d) { const n = Math.max(1, Math.round(d / K * FPS)); for (let i = 0; i < n; i++) await frame(); }
  async function move(to, d) {
    const from = pos.slice(), n = Math.max(1, Math.round(d / K * FPS));
    const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i <= n; i++) {
      const k = sm(i / n), arc = Math.sin(Math.PI * k) * Math.min(40, len * 0.06);
      pos = [from[0] + dx * k - dy / len * arc, from[1] + dy * k + dx / len * arc];
      await frame();
    }
    pos = to.slice();
  }
  async function click() { await page.mouse.down(); await wait(0.1); await page.mouse.up(); }
  async function typeDigits(str, per) { for (const ch of str) { await page.keyboard.type(ch); await wait(per); } }
  async function worldCenter(sel, text) {
    return page.evaluate((sel, text) => {
      const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim() === text);
      if (!el) return null;
      const m = new DOMMatrix(getComputedStyle(document.body).transform).inverse();
      const r = el.getBoundingClientRect(); const p = m.transformPoint(new DOMPoint(r.x + r.width / 2, r.y + r.height / 2));
      return [p.x, p.y];
    }, sel, text);
  }

  if (which === 'help') {
    await page.goto(BASE + '/ayuda', { waitUntil: 'networkidle0' });
    await sleep(1500);
    pos = [960, 900];
    await frame();
    mark('open');
  } else {
  // ---- Home: cámara que se acerca a las opciones, sigue al cursor hasta el módulo y entra ----
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(s => localStorage.setItem('fc-session', JSON.stringify(s)), SESSION);
  await page.goto(BASE + '/home', { waitUntil: 'networkidle0' });
  await page.waitForSelector('button.mod', { timeout: 30000 });
  await sleep(3500);
  pos = [960, 900];   // donde termina el zoom del intro
  await frame();

  const RING = { fid: [1176, 485], srv: [768, 696], dash: [972, 696], supply: [960, 492] };
  const target = RING[which];
  setCam(1.45, 960, 585, 1.1);                       // zoom a la rejilla de módulos
  await wait(0.4);
  await move(target, 0.9);
  setCam(1.75, target[0] * 0.5 + 960 * 0.5, target[1] * 0.5 + 585 * 0.5, 0.9);   // se acerca al módulo elegido
  await wait(0.7);
  await click();                                      // anillo de apertura
  await wait(0.6);
  await page.evaluate(() => window.__fire());
  cam = { s: 1.3, cx: 960, cy: 540 }; tw = null;      // la página nueva aparece algo acercada...
  setCam(1.0, 960, 540, 0.9);                         // ...y se aleja a la vista completa
  mark('open');
  await wait(1.1);
  }

  // centro (coordenadas del mundo) de un elemento que devuelve la función `pick`
  async function worldBy(pick, scroll) {
    return page.evaluate((pick, scroll) => {
      const el = new Function('return (' + pick + ')')()();
      if (!el) return null;
      if (scroll) el.scrollIntoView({ block: 'center' });
      const m = new DOMMatrix(getComputedStyle(document.body).transform).inverse();
      const r = el.getBoundingClientRect(); const p = m.transformPoint(new DOMPoint(r.x + r.width / 2, r.y + r.height / 2));
      return [p.x, p.y];
    }, pick, !!scroll);
  }
  const byText = (sel, t) => `() => [...document.querySelectorAll('${sel}')].find(e => e.textContent.trim() === '${t}')`;
  const tapTo = async (c, d = 0.7) => { await move(c, d); await wait(0.15); await click(); await wait(0.3); };

  // desplaza la tabla (su contenedor con scroll) de forma suave hasta el borde indicado
  async function scrollTable(toRight, d) {
    const [from, max] = await page.evaluate(() => { let c = document.querySelector('table').parentElement; while (c && c.scrollWidth <= c.clientWidth + 2) c = c.parentElement; if (!c) c = [...document.querySelectorAll('div')].find(d => d.scrollWidth > d.clientWidth + 2 && getComputedStyle(d).overflowX !== 'visible') || document.scrollingElement; window.__sc = c; return [c.scrollLeft, c.scrollWidth - c.clientWidth]; });
    const to = toRight ? max : 0, n = Math.max(1, Math.round(d / K * FPS));
    for (let i = 1; i <= n; i++) { await page.evaluate(v => { window.__sc.scrollLeft = v; }, from + (to - from) * sm(i / n)); await frame(); }
  }
  // desplazamiento suave de la página hasta la coordenada de documento y
  async function scrollPage(y, d) {
    const from = await page.evaluate(() => window.scrollY), n = Math.max(1, Math.round(d / K * FPS));
    for (let i = 1; i <= n; i++) { await page.evaluate(v => window.scrollTo(0, v), from + (y - from) * sm(i / n)); await frame(); }
  }
  if (which === 'help') {
    await wait(5.4);                                        // aquí entra la pregunta: ¿necesitas saber qué hacer?
    mark('question');
    setCam(1.45, 1000, 470, 1.0);
    const wu = await worldBy("() => [...document.querySelectorAll('a')].find(a => a.textContent.includes('Wuolla') && a.textContent.includes('Tienda'))");
    await move(wu || [1219, 539], 1.1); await wait(0.3);
    await click();                                          // abre Wuolla
    await wait(0.9);
    mark('section');
    cam = { s: 1.25, cx: 960, cy: 330 }; tw = null; setCam(1.35, 800, 260, 0.9);
    await wait(1.3);
    const faqY = await page.evaluate(() => { const e = document.getElementById('preguntas-frecuentes'); return e ? e.getBoundingClientRect().top + window.scrollY : 1334; });
    mark('faq');
    setCam(1.0, 960, 540, 0.7);
    await scrollPage(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 1.6);
    const q1 = await worldBy("() => document.querySelector('summary')");
    setCam(1.5, 820, Math.min(900, (q1 ? q1[1] : 750) + 20), 0.9);
    await wait(0.5);
    await move(q1 || [816, 760], 0.9); await wait(0.2);
    await click(); await wait(1.5);                         // se abre la primera respuesta
    const q2 = await worldBy("() => document.querySelectorAll('summary')[1]");
    if (q2) { await move(q2, 0.7); await wait(0.2); await click(); await wait(1.6); }
    mark('final');
  } else if (which === 'supply') {
    mark('inicio');
    await wait(0.5);
    setCam(1.7, 1500, 190, 1.0);
    await tapTo([1550, 146], 1.0);                          // Área
    await tapTo(await worldBy("() => [...document.querySelectorAll('label')].find(e => e.textContent.includes('Cobertura'))") || [1536, 211], 0.6);
    await tapTo(await worldBy("() => [...document.querySelectorAll('label')].find(e => e.textContent.includes('Inventario'))") || [1536, 239], 0.4);
    await wait(0.3);
    await tapTo([1711, 300], 0.5);                          // Aplicar
    await wait(0.9);
    await wait(1.0);
    setCam(1.0, 960, 540, 0.8);                             // el tablero filtrado, completo
    await wait(1.1);
    mark('newreq');
    setCam(1.7, 1660, 230, 0.9);
    await tapTo([1819, 88], 1.0);
    await wait(1.6);
    await page.keyboard.press('Escape'); await wait(0.5);
    mark('menu');
    setCam(1.5, 420, 420, 0.9);
    await tapTo([120, 486], 1.0);
    await wait(1.0);
    setCam(1.0, 960, 540, 0.8);
    await wait(0.8);
    mark('analysis');
    setCam(1.7, 700, 190, 0.9);
    await tapTo([330, 158], 0.9);
    await tapTo([364, 257], 0.5);
    await tapTo([1045, 160], 0.7);                          // Consultar
    await wait(1.0);
    mark('n2');
    setCam(1.55, 1250, 380, 1.0);
    await move([1253, 278], 0.9); await wait(0.2);
    await click(); await wait(0.5);
    await click(); await wait(1.4);
    mark('ampliar');
    setCam(1.6, 1600, 260, 0.9);
    await tapTo(await worldBy("() => [...document.querySelectorAll('button')].find(e => e.textContent.trim() === 'Ampliar')") || [1700, 235], 0.9);
    await wait(1.0);
    setCam(1.0, 960, 540, 0.9);
    await wait(0.8);
    mark('cols');
    setCam(1.0, 960, 540, 0.6);
    await scrollTable(true, 1.4);
    const cp = await worldBy("() => [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Columnas de la tabla')");
    if (cp) {
      setCam(1.6, cp[0] - 120, cp[1] + 160, 0.9);
      await tapTo(cp, 0.9);
      await wait(0.5);
      for (const name of ['Laboratorio', 'Analista']) {
        const c = await worldBy("() => [...document.querySelectorAll('[role=dialog] label')].find(e => e.textContent.trim() === '" + name + "')", true);
        if (c) await tapTo(c, 0.6);
      }
      const ap2 = await worldCenter('button', 'Aplicar');
      if (ap2) await tapTo(ap2, 0.6);
    }
    setCam(1.0, 960, 540, 0.9);
    await scrollTable(false, 1.6);
    mark('final');
    await wait(2.0);
  } else if (which === 'dash') {
    await wait(0.4);
    mark('filters');
    setCam(1.5, 560, 560, 0.9);                       // filtros y tarjetas de resumen
    await move([420, 392], 0.9); await wait(0.5);
    await move([880, 392], 0.7); await wait(0.5);
    mark('charts');
    setCam(1.5, 1360, 640, 1.0);                      // gráficas
    await move([1215, 606], 1.0); await wait(0.9);
    await move([1790, 862], 0.8); await wait(0.5);
    mark('profile');
    setCam(1.6, 1500, 360, 1.0);                      // menú del perfil
    await move([1893, 25], 1.0); await wait(0.3);
    await click(); await wait(1.5);
  } else if (which === 'fid') {
    mark('table');
    setCam(1.4, 1080, 330, 0.9);                      // tabla de campañas
    await wait(0.9);
    await move([700, 247], 0.9); await wait(0.3);
    await move([700, 291], 0.45); await wait(0.15);
    await move([700, 247], 0.45); await wait(0.2);
    await click();
    cam = { s: 1.25, cx: 1080, cy: 330 }; tw = null; setCam(1.35, 1080, 330, 0.8);
    await wait(1.4);
    mark('rules');
    setCam(1.4, 1080, 560, 1.0);                      // reglas de puntos
    await move([760, 565], 0.9); await wait(0.9);
    mark('cond');
    setCam(1.4, 1080, 760, 1.0);                      // condiciones
    await move([760, 765], 0.9); await wait(1.4);
  } else {
    mark('dates');
    setCam(1.8, 540, 200, 0.9);                       // primer campo de fecha
    await wait(0.6);
    const fields = [[308, '23112026', 540], [846, '29112026', 1080], [1383, '30112026', 1640]];
    for (const [x, dig, cx] of fields) {
      setCam(1.8, cx, 200, 0.8);
      await move([x, 181], 0.7); await wait(0.2);
      await click(); await wait(0.25);
      await typeDigits(dig, 0.085); await wait(0.3);
    }
    setCam(1.6, 640, 220, 0.9);
    await move([490, 230], 0.8); await wait(0.35);
    gate.hold = true;
    mark('validate');
    await click();
    setCam(1.2, 960, 540, 0.9);                       // diálogo de descarga
    await wait(1.5);
    gate.release();
    await wait(1.7);
    mark('download');
    const dl = await worldCenter('button', 'Descargar');
    await move(dl || [1340, 850], 0.9); await wait(0.3);
    setCam(1.35, 1100, 700, 0.8);
    gate.hold = true;
    await click(); await wait(1.0);
    gate.release();
    mark('totals');
    setCam(1.3, 960, 330, 1.0);                       // totales
    await wait(2.8);
  }

  require('fs').writeFileSync(`seg5_${which}.marks.json`, JSON.stringify({ ...marks, dur: +(frames / FPS).toFixed(2) }));
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('OK', OUT, 'duración', (frames / FPS).toFixed(2), 's');
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
