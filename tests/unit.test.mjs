import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
const home = mkdtempSync(join(tmpdir(), 'showcase-u-')); Object.assign(process.env, { SHOWCASE_HOME: join(home, 'docs'), SHOWCASE_STATE: join(home, 'state') });
const { parse, secretFile, guessRun, digest } = await import('../server/source.mjs'), { readJson, choose } = await import('../server/ai/llm.mjs'), { FILLER, cleanRun, beatsOf } = await import('../server/director.mjs'), { spoken } = await import('../server/voice/index.mjs'), { roomEnv } = await import('../server/workspace.mjs'), { seal, unseal } = await import('../server/store.mjs');
const { timeline, captions, lively, viewOf, srt, chapters, camAt } = await import('../shared/timeline.js'), { cleanBrief } = await import('../shared/options.js'), { readWav, writeWav, tidy, pauses, resample } = await import('../shared/wave.js'), { paint } = await import('../shared/compose.js');

test('addresses', () => {
  assert.deepEqual(parse('you/my-app'), { kind: 'repo', value: 'https://github.com/you/my-app', name: 'My App' });
  assert.deepEqual(parse('git@github.com:you/app.git').value, 'https://github.com/you/app');
  const t = parse('https://github.com/you/mono/tree/dev/apps/web'); assert.deepEqual([t.value, t.branch, t.sub], ['https://github.com/you/mono', 'dev', 'apps/web']);
  assert.equal(parse('localhost:3000').kind, 'url'); assert.equal(parse(home).kind, 'folder');
  for (const bad of ['', 'https://me:pw@github.com/a/b', 'file:///etc/passwd', 'https://github.com/you']) assert.throws(() => parse(bad));
});
test('keys stay behind', () => {
  for (const f of ['.env', '.env.local', 'server.pem', 'id_rsa', '.npmrc', 'credentials.json']) assert.ok(secretFile(f), f);
  for (const f of ['.env.example', 'keys.js', 'package.json']) assert.ok(!secretFile(f), f);
  process.env.MY_API_TOKEN = 'x'; const e = roomEnv(join(home, 'room')); assert.ok(!('MY_API_TOKEN' in e) && !Object.keys(e).some((k) => k.startsWith('SHOWCASE'))); assert.equal(e.USERNAME, 'demo');
  assert.equal(unseal(seal('secret')), 'secret'); assert.ok(!seal('secret').includes('secret'));
});
test('how an app starts', () => {
  const d = join(home, 'app'); mkdirSync(join(d, 'web'), { recursive: true }); writeFileSync(join(d, 'README.md'), '# App'); writeFileSync(join(d, 'web', 'package.json'), JSON.stringify({ scripts: { dev: 'vite --port 4100' }, devDependencies: { vite: '7' } }));
  const r = guessRun(d); assert.deepEqual([r.cwd, r.install, r.start, r.port], ['web', 'npm install', 'npm run dev', 4100]); assert.match(digest(d), /--- README\.md\n# App/);
  const c = cleanRun({ cwd: '/x', start: 'a\nb', port: '99999', env: { OK: 1, PATH: '/evil', 'BAD KEY': 1, NODE_OPTIONS: 'x' } }); assert.deepEqual(c, { cwd: 'x', install: '', build: '', start: 'a b', port: 65535, env: { OK: '1' } });
});
test('answers from an AI', () => {
  assert.deepEqual(readJson('Sure!\n```json\n{"a": "}{", "b": [1]}\n```\nDone {x}'), { a: '}{', b: [1] }); assert.throws(() => readJson('no'));
  assert.equal(choose([{ id: 'x/other' }, { id: 'openai/gpt-5.9-sol' }, { id: 'openai/gpt-6-sol' }], 'deep').id, 'openai/gpt-6-sol'); assert.equal(choose([{ id: 'x/only' }], 'deep').id, 'x/only');
  assert.match('A seamless way', FILLER); assert.doesNotMatch('Add a task and it lands on the calendar.', FILLER);
});
test('every step belongs to one line, in order', () => {
  const steps = [1, 2, 3, 4].map((n) => ({ n })), b = beatsOf([{ say: 'one', steps: [2] }, { say: '', steps: [9] }, { say: 'two', steps: [4, 3] }, { say: 'three', steps: [] }], steps, 0);
  assert.deepEqual(b.map((x) => x.say), ['one', 'two', 'three']); assert.deepEqual(b.flatMap((x) => x.steps), [1, 2, 3, 4]); assert.deepEqual(b[0].steps, [1, 2]); assert.throws(() => beatsOf([{ say: '' }], steps, 0));
});
test('choices are cleaned', () => { const b = cleanBrief({ style: 'nope', length: '120', size: 2160, fps: 59, captions: false, evil: 1, context: 'x'.repeat(9999) }); assert.deepEqual([b.style, b.length, b.size, b.fps, b.captions, b.context.length, b.evil], ['professional', 120, 2160, 60, false, 8000, undefined]); });
test('pronunciation', () => { assert.equal(spoken('SQLite and SQLiteX, sqlite.', 'SQLite = sequel light\n=\nA='), 'sequel light and SQLiteX, sequel light.'); });

const take = { id: 'aaaaaaaaaaaa', size: [1440, 810], frames: [0, 40, 80, 900, 940, 6000, 6040, 6900], cursor: [[0, 800, 500], [60, 700, 400], [880, 300, 200], [7000, 300, 200]], steps: [{ n: 1, do: 'click', keep: true, t0: 0, click: 900, t1: 960, t2: 1500, rect: [280, 180, 90, 40], result: [200, 160, 300, 200] }, { n: 2, do: 'wait', keep: false, t0: 1500, t1: 5900, t2: 6000 }, { n: 3, do: 'click', keep: true, t0: 6000, click: 6900, t1: 6950, t2: 7000, rect: [900, 600, 100, 40] }] };
const film = (style, durs = [3000, 2500]) => ({ brief: cleanBrief({ style }), source: { kind: 'url', value: 'http://x' }, scenes: [{ id: 's1', title: 'One', take }], script: { open: { title: 'Tidy', line: 'Lists', say: 'This is Tidy.', voice: { dur: 1200, file: 'a.wav', gaps: [] } }, scenes: [{ title: 'One', beats: [{ say: 'Press the button, and the list opens.', steps: [1], voice: { dur: durs[0], file: 'b.wav', gaps: [[1200, 1500]] } }, { say: 'Then pick one.', steps: [3], voice: { dur: durs[1], file: 'c.wav', gaps: [] } }] }], close: { line: 'Done', say: '' } } });
test('the timeline', () => {
  for (const style of ['professional', 'youtube', 'launch', 'tutorial']) for (const durs of [[400, 400], [3000, 2500], [14000, 9000]]) {
    const tl = timeline(film(style, durs)), g = tl.segs[1]; assert.deepEqual(tl.segs.map((s) => s.kind), ['open', 'scene', 'close']);
    let at = 0; for (const c of g.clips) { assert.equal(c.at, at); assert.ok(c.b >= c.a && c.dur > 0); at += c.dur; } assert.equal(at, g.dur); // no gap, no overlap
    for (let i = 1; i < tl.lines.length; i++) assert.ok(tl.lines[i].at >= tl.lines[i - 1].at + tl.lines[i - 1].dur, 'lines never talk over each other'); assert.ok(tl.lines.at(-1).at + tl.lines.at(-1).dur <= tl.dur);
    assert.ok(!g.clips.some((c) => c.a > 1600 && c.b < 5900 && c.b > c.a), 'housekeeping is cut'); assert.equal(g.clicks.length, 2);
    for (let i = 1; i < g.cam.length; i++) assert.ok(g.cam[i].from >= g.cam[i - 1].to && g.cam[i].to > g.cam[i].from);
    for (let t = 0; t < g.dur; t += 100) { const v = camAt(g, t); assert.ok(v.z >= 0.999 && v.x - 720 / v.z > -2 && v.x + 720 / v.z < 1442, `camera inside the picture at ${t}`); }
  }
  const off = film('professional'); off.scenes[0].off = true; assert.deepEqual(timeline(off).segs.map((s) => s.kind), ['open', 'close']); assert.equal(timeline({ ...off, script: null }).dur, 0);
  const a = film('professional'), l1 = timeline(a).dur; a.script.scenes[0].beats[0].voice.dur += 4000; assert.ok(timeline(a).dur > l1 + 3000, 'a longer line makes a longer film');
});
test('captions', () => {
  const tl = timeline(film('professional')); assert.ok(tl.cues.every((c, i) => c.end > c.at && (!i || c.at >= tl.cues[i - 1].at))); assert.equal(captions({ at: 0, dur: 1000, gaps: [], text: '' }).length, 0);
  assert.match(srt(tl), /^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\nThis is Tidy\.\n/); assert.match(chapters(tl), /^0:00 Intro\n0:0\d One$/);
  const w = captions({ at: 0, dur: 3000, gaps: [[1000, 2000]], text: 'one two three four' }).flatMap((c) => c.words); assert.ok(!w.some((x) => x.at > 1010 && x.at < 1990), 'no word starts inside a pause');
});
test('views', () => { assert.equal(viewOf(null, [1440, 810], 2).z, 1); const v = viewOf([1400, 780, 30, 20], [1440, 810], 2); assert.deepEqual(v, { x: 1080, y: 607.5, z: 2 }); assert.deepEqual(lively({ frames: [0, 50, 3000], cursor: [] }, 0, 3000).length, 2); });
test('sound', () => {
  const rate = 24000, d = new Float32Array(rate * 2); for (let i = rate * 0.5; i < rate * 1.5; i++) d[i] = (i > rate * 0.9 && i < rate * 1.1 ? 0 : 0.4) * Math.sin(i / 20);
  const s = tidy(readWav(Buffer.from(writeWav({ rate, channels: [d] })))); assert.ok(Math.abs(s.data.length / rate - 1.1) < 0.05); const p = pauses(s); assert.equal(p.length, 1); assert.ok(p[0][1] - p[0][0] > 0.17); assert.equal(resample(s, 48000).length, s.data.length * 2);
});
test('backdrops always carry readable type', () => {
  const lum = (h) => { const [, H, S, L] = h.match(/hsl\((\d+) (\d+)% (\d+)%\)/).map(Number), f = (n) => { const k = (n + H / 30) % 12, a = (S / 100) * Math.min(L / 100, 1 - L / 100), v = L / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4); };
  for (const c of [null, [255, 210, 63], [36, 86, 230], [0, 255, 0], [0, 255, 255], [255, 0, 0], [128, 128, 128], [255, 120, 0], [160, 200, 40]]) { const p = paint(c && { accent: c }); for (const k of ['base', 'shape', 'deep']) { const l = lum(p[k]), ink = p.ink === '#ffffff' ? 1 : 0.009, r = (Math.max(l, ink) + 0.05) / (Math.min(l, ink) + 0.05); assert.ok(r > 3, `${c} ${k} ${r.toFixed(1)}`); } }
});
test('the printed address beats a port that answers first', async () => {
  const { Room } = await import('../server/workspace.mjs'), root = join(home, 'late'); mkdirSync(join(root, 'code'), { recursive: true });
  writeFileSync(join(root, 'code', 'app.js'), "require('http').createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('x')}).listen(process.env.PORT,'127.0.0.1',()=>setTimeout(()=>console.log('http://localhost:'+process.env.PORT+'/?key=1'),900))");
  const { freePort } = await import('../server/workspace.mjs'), room = new Room(root), port = await freePort(); try { assert.equal(await room.start({ start: 'node app.js', cwd: '', env: {}, port }), `http://localhost:${port}/?key=1`); } finally { await room.stop(); }
});
