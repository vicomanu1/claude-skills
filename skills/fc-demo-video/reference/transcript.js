const fs = require('fs'); const { spawnSync } = require('child_process'); const ff = require('ffmpeg-static');
const dur = f => { const r = spawnSync(ff, ['-hide_banner', '-i', f], { encoding: 'utf8' }); const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr); return +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]); };
const ids = ['dash', 'fid', 'supply', 'help'];
const clips = [{ id: 'intro', d: dur('part1_login.mp4') }, ...ids.map(i => ({ id: i, d: dur(`ch_${i}.mp4`) })), { id: 'cierre', d: dur('ch_end.mp4') }, { id: 'dispositivos', d: dur('ch_devices_t.mp4') }, { id: 'proximamente', d: dur('ch_soon.mp4') }];
const XF = 0.4; let start = 0; const fmt = t => { const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
const rows = [];
clips.forEach((c, i) => {
  if (i > 0) start = start - XF;
  rows.push(`${fmt(start)} – ${fmt(start + c.d)}  [${c.id}]`);
  if (ids.includes(c.id)) for (const b of JSON.parse(fs.readFileSync(`scene_${c.id}.json`, 'utf8')).beats) {
    const a = start + b.t0, z = Math.min(start + b.t1, start + c.d);
    rows.push(`   ${fmt(a)} – ${fmt(z)}  (${b.tag} ${b.tagText}) «${b.l1} ${b.l2}»${b.stat ? '  + número ' + b.stat.to + (b.stat.suffix || '') + ' ' + b.stat.label : ''}`);
  }
  start += c.d;
});
console.log(rows.join('\n')); console.log('TOTAL', fmt(start));
