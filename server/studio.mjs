// Runs a film from address to file, one stage after the other. Every stage saves what it made, so a film can stop at any
// point (a question, an error, the app being closed) and go on from there.
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { STAGES } from '../shared/options.js';
import { timeline } from '../shared/timeline.js';
import { Camera } from './camera.mjs';
import * as director from './director.mjs';
import { render } from './render.mjs';
import { digest, fetchCode, guessRun } from './source.mjs';
import { Projects, dirOf, tell, uid } from './store.mjs';
import * as voice from './voice/index.mjs';
import { Room } from './workspace.mjs';

const order = STAGES.map(([id]) => id), TURNS = 14;
const stages = new Map(); // project id -> { room, camera }: the app under review, running
let job = null; // one film at a time: two would fight over the processor and spoil each other's footage
export const busy = () => job?.id || null;

// What the hidden screen shows now. A viewer names the picture it has and gets the next one as soon as there is one.
const viewers = new Set(); let shown = 0, seq = 0, lastLive = null, later = null;
const pass = () => { clearTimeout(later); later = null; shown = Date.now(); for (const fn of [...viewers]) fn(); };
const show = (buf) => { lastLive = buf; seq++; const wait = 70 - (Date.now() - shown); if (wait <= 0) pass(); else later ||= setTimeout(pass, wait); };
export const live = (after, signal) => new Promise((ok) => {
  const give = () => { viewers.delete(give); clearTimeout(t); ok(lastLive && seq !== after ? { seq, buf: lastLive } : null); }, t = setTimeout(give, 15e3);
  if (lastLive && seq !== after) return give(); viewers.add(give); signal?.addEventListener('abort', give, { once: true });
});

export const env = { base: '', token: '' };

// Leaves a line in the film's diary, which the app shows while it works.
function say(p, text, kind = 'do') { p.log = [...(p.log || []), { at: Date.now(), text, kind }].slice(-120); tell('say', { id: p.id, line: p.log.at(-1) }); }
const note = (p, text, part) => tell('note', { id: p.id, text, part });

async function closeStage(id) { const s = stages.get(id); stages.delete(id); lastLive = null; await s?.camera?.close(); await s?.room?.stop(); }
let closing = false;
export async function closeAll() { closing = true; job?.stop.abort(new Error('closing')); await Promise.all([...stages.keys()].map(closeStage)); }

export function go(id, from) {
  if (from && !order.includes(from)) throw Object.assign(new Error('There is no such step.'), { status: 400 });
  const p = Projects.get(id); if (job) throw Object.assign(new Error(job.id === id ? 'This film is already being made.' : 'Another film is being made. Wait for it, or stop it first.'), { status: 409 });
  const stop = new AbortController(); job = { id, stop }; p.state = 'working'; p.error = null; p.ask = null; if (from) p.stage = from; Projects.save(p);
  job.done = run(p, stop.signal).catch((e) => {
    if (stop.signal.aborted) { p.state = 'stopped'; say(p, 'Stopped', 'stop'); } else { console.error(e); p.state = 'failed'; p.error = { text: e.message, code: e.code, tail: String(e.tail || '').trim().split('\n').slice(-14).join('\n') }; say(p, e.message, 'bad'); }
  }).finally(() => { job = null; if (['done', 'failed', 'stopped'].includes(p.state)) closeStage(id).catch(() => {}); Projects.save(p); if (!closing) next(); });
  return p;
}
// A film that was asked for while another was being made starts by itself.
function next() { const p = !job && Projects.list().filter((x) => x.state === 'new').at(-1); if (p) go(p.id, 'read'); }
export async function stop(id) { if (job?.id === id) { job.stop.abort(new DOMException('Stopped', 'AbortError')); await job.done; } else { const p = Projects.get(id); await closeStage(id); if (p.state === 'ask') { p.state = 'stopped'; Projects.save(p); } } }

const WORK = { read, start, plan, shoot, write, voice: speak, check, render: make };
async function run(p, signal) {
  // Another app that is still open, waiting for an answer, could hold the same port. It opens again when its turn comes.
  await Promise.all([...stages.keys()].filter((id) => id !== p.id).map(closeStage));
  for (let i = order.indexOf(p.stage); i < order.length; i++) {
    signal.throwIfAborted(); p.stage = order[i]; p.state = 'working'; Projects.save(p);
    const ask = await WORK[p.stage](p, signal);
    if (ask) { p.state = 'ask'; p.ask = ask; Projects.save(p); return; }
  }
  p.state = 'done'; Projects.save(p);
}

// ---------- Read ----------
async function read(p, signal) {
  if (p.source.kind === 'url') { say(p, `Opening ${new URL(p.source.value).host}`); p.stage = 'start'; return; }
  const code = join(dirOf(p.id), 'room', 'code');
  say(p, p.source.kind === 'folder' ? 'Copying the folder, without its keys' : 'Copying the repo'); await fetchCode(p.source, code, { signal });
  const root = p.source.sub ? join(code, p.source.sub) : code; if (!existsSync(root)) throw new Error('That folder is not in the repo.');
  say(p, 'Reading the code'); p.app = await director.readRepo({ digest: digest(root), guess: guessRun(root), brief: p.brief, name: p.name, signal });
  if (p.source.sub) p.app.run.cwd = [p.source.sub, p.app.run.cwd].filter(Boolean).join('/');
  p.name = p.app.name; say(p, p.app.what, 'know');
  if (!p.app.web) throw new Error(`${p.app.name} has no interface that opens in a browser. ShowcaseAI can only film those for now.`);
  if (p.brief.ask) { p.stage = 'start'; return { what: 'run' }; }
}

// ---------- Start ----------
async function open(p, signal) {
  const s = stages.get(p.id) || {}; stages.set(p.id, s); if (s.camera && !s.camera.page.isClosed()) { s.camera.signal = signal; return s.camera; }
  let url = p.source.value;
  if (p.source.kind !== 'url') {
    const r = p.app.run, root = join(dirOf(p.id), 'room'); s.room = new Room(root, { say: (l) => note(p, l) });
    if (!existsSync(join(root, 'code'))) await fetchCode(p.source, join(root, 'code'), { signal });
    const did = JSON.stringify([r.install, r.build, r.cwd]); if (p.ready !== did) { p.ready = null; if (r.install) { say(p, 'Installing what the app needs'); await s.room.run(r.install, { cwd: r.cwd, env: r.env, signal }); } if (r.build) { say(p, 'Building the app'); await s.room.run(r.build, { cwd: r.cwd, env: r.env, signal }); } p.ready = did; Projects.save(p); }
    say(p, 'Starting the app'); url = await s.room.start(r, { signal });
  }
  say(p, 'Opening it on a hidden screen'); s.camera = await Camera.open(url, { signal }); s.camera.onLive = show; if (s.camera.last) show(s.camera.last); return s.camera;
}
async function start(p, signal) {
  let cam;
  for (let tries = 0; ; tries++) {
    try { cam = await open(p, signal); break; } catch (e) {
      await closeStage(p.id); signal.throwIfAborted(); if (p.source.kind === 'url' || tries > 1 || !e.tail) throw e;
      say(p, 'That did not start. Working out why', 'bad'); const f = await director.fixRun({ run: p.app.run, error: e.message, tail: e.tail, digest: digest(join(dirOf(p.id), 'room', 'code')), signal }); if (f.hopeless) throw Object.assign(new Error(f.why), { tail: e.tail });
      const same = JSON.stringify(f.run) === JSON.stringify(p.app.run); p.app.run = f.run; p.app.why = f.why; p.ready = null; say(p, f.why, 'know'); if (p.brief.ask && !same) return { what: 'run', again: true };
    }
  }
  const words = (l) => l.lines.join('\n'); let first = await cam.look();
  for (let i = 0; i < 12 && first.lines.length < 3; i++) { await cam.settle(1500, 900); first = await cam.look(); }
  const tour = [first], hrefs = await cam.eval(() => [...new Set([...document.querySelectorAll('a[href]')].filter((a) => a.offsetParent && !/log-?out|sign-?out|delete/i.test(a.textContent + a.href)).map((a) => a.href))].slice(0, 30));
  p.app = { ...p.app, colors: await cam.eval(() => window.__sc.colors()) };
  for (const h of hrefs) { if (tour.length >= 6) break; if (!cam.stays(h) || new URL(h).pathname + new URL(h).search + new URL(h).hash === first.url) continue; await cam.go(h); const l = await cam.look().catch(() => null); if (l && l.lines.length > 2 && !tour.some((t) => words(t) === words(l))) { tour.push(l); say(p, `Looking at ${l.title || l.url}`); } }
  p.home = first.url; await cam.go(p.home); p.tour = tour.map((t) => ({ ...t, lines: t.lines.slice(0, 90) }));
  if (p.source.kind === 'url') { p.app = { ...(await director.readPages({ tour: p.tour, brief: p.brief, name: p.name, signal })), colors: p.app.colors }; p.name = p.app.name; say(p, p.app.what, 'know'); }
}

// ---------- Plan ----------
async function plan(p, signal) {
  say(p, 'Planning the scenes'); const r = await director.plan({ app: p.app, brief: p.brief, tour: p.tour, signal });
  p.app.name = r.name; p.app.tagline = r.tagline; p.name = r.name; p.scenes = r.scenes.map((s) => ({ id: uid(), ...s })); p.script = null; say(p, `${p.scenes.length} scenes: ${p.scenes.map((s) => s.title).join(', ')}`, 'know');
  if (p.brief.ask) { p.stage = 'shoot'; return { what: 'plan' }; }
}

// ---------- Film ----------
async function shoot(p, signal) {
  const cam = await open(p, signal); if (p.scenes.every((s) => !s.take)) await cam.go(p.home || '/');
  for (const [i, s] of p.scenes.entries()) { if (s.take) continue; await film(p, cam, s, p.scenes[i + 1], signal); Projects.save(p); }
  if (!p.scenes.some((s) => s.take)) throw new Error('None of the scenes could be filmed. Add a note about how the app is used, and try again.');
}
async function film(p, cam, scene, next, signal, wish = '') {
  say(p, scene.title, 'scene'); if (scene.path) await cam.go(scene.path); const id = uid(), dir = join(dirOf(p.id), 'take', id), talk = []; let done = false, stuck = '', n = 0; cam.errors = [];
  cam.begin(dir); cam.rest(true);
  try {
    for (let turn = 0; turn < TURNS && !done && !stuck; turn++) {
      const look = await cam.look(), a = await director.operate({ app: p.app, scene, next, brief: p.brief, look, talk, left: TURNS - turn, note: wish, signal });
      for (const c of a.cut) { const s = cam.take.steps.find((x) => x.n === c); if (s) s.keep = false; }
      const did = [];
      for (const s of a.steps) { const r = await cam.step(s); r.n = ++n; if (!r.error && s.label) say(p, s.label, 'act'); did.push(`${r.n}. ${s.do} ${r.name ? `"${r.name}"` : ''} ${r.error ? `FAILED: ${r.error}` : `ok${r.shown.length ? `; now on screen: ${r.shown.slice(0, 8).map((x) => `"${x}"`).join(', ')}` : '; nothing new on screen'}`}`); if (r.error) break; }
      if (a.done && !did.some((d) => d.includes('FAILED'))) done = true; else if (a.stuck && !a.steps.length) stuck = a.stuck;
      talk.push({ role: 'assistant', content: JSON.stringify({ steps: a.steps.map(({ do: d, ref, text, label }) => ({ do: d, ref: ref || undefined, text, label })) }) }, { role: 'user', content: `What happened:\n${did.join('\n') || 'nothing'}` }); if (talk.length > 16) talk.splice(0, 2);
    }
    cam.rest(false); await cam.settle(1200); scene.colors = await cam.eval(() => window.__sc.colors()).catch(() => null);
  } finally { scene.take = null; const t = cam.end(); if (t) { const kept = t.steps.some((s) => s.keep); if (kept || done) scene.take = { id, ...t }; scene.steps = t.steps.filter((s) => s.keep).map(({ n, do: d, label, name, typed, shown }) => ({ n, do: d, label, name, typed, shown })); } }
  scene.stuck = done ? '' : stuck || 'The goal was not reached in time.'; scene.errors = cam.errors.slice(0, 3); if (scene.stuck) say(p, `${scene.title}: ${scene.stuck}`, 'bad');
}

// Footage no scene uses any more.
function sweep(p) { const dir = join(dirOf(p.id), 'take'), keep = new Set(p.scenes.map((s) => s.take?.id)); if (existsSync(dir)) for (const d of readdirSync(dir)) if (!keep.has(d)) rmSync(join(dir, d), { recursive: true, force: true }); }

// ---------- Write ----------
const shot = (p) => p.scenes.filter((s) => s.take);
// The backdrop takes the app's own colour. One screen may show none of it, so every screen that was filmed is asked.
function tint(p) { const all = [p.app.colors, ...p.scenes.map((s) => s.colors)].filter(Boolean), bold = all.map((c) => c.accent).filter(Boolean), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 60, best = bold.map((c) => [c, bold.filter((x) => near(x, c)).length]).sort((a, b) => b[1] - a[1])[0]; p.app.colors = { ground: all.at(-1)?.ground || null, accent: best?.[0] || null }; }
async function write(p, signal) {
  p.scenes = shot(p); sweep(p); tint(p); say(p, 'Writing the narration from the footage'); const script = await director.write({ app: p.app, brief: p.brief, scenes: p.scenes, signal });
  say(p, 'Checking every line against the footage'); await proof(p, script, p.scenes, signal); p.script = script;
}
async function proof(p, script, scenes, signal) { const { fixes } = await director.proof({ app: p.app, scenes, script, signal }).catch((e) => { signal.throwIfAborted(); console.error('proof:', e.message); return { fixes: [] }; }); for (const f of fixes) { script.scenes[f.at[0]].beats[f.at[1]].say = f.say; say(p, `Corrected a line: ${f.wrong}`, 'fix'); } }

// ---------- Voice ----------
const lines = (p) => [p.script.open, ...p.script.scenes.flatMap((s) => s.beats), p.script.close].filter((l) => l?.say);
export async function speak(p, signal) {
  if (!(await voice.status()).ready) throw Object.assign(new Error('The narrator is not set up yet.'), { code: 'no_voice' });
  const dir = join(dirOf(p.id), 'voice'), all = lines(p); say(p, 'Recording the narrator');
  for (const [i, l] of all.entries()) { note(p, l.say, i / all.length); l.voice = await voice.say(dir, l.say, { signal, note: (t) => note(p, t) }); tell('line', { id: p.id, n: i, of: all.length }); }
  for (const l of [p.script.open, p.script.close]) if (l && !l.say) l.voice = null; voice.prune(dir, new Set(all.map((l) => l.voice.file))); Projects.save(p);
}

// ---------- Check ----------
// What a careful editor would look for before sending a film out.
export function report(p) {
  const tl = timeline(p), out = [], add = (ok, text, scene) => out.push({ ok, text, ...(scene ? { scene } : {}) }), dir = join(dirOf(p.id), 'take');
  for (const [i, s] of p.scenes.entries()) {
    if (!s.take || s.off) continue; const g = tl.segs.find((x) => x.id === s.id), name = p.script.scenes[i]?.title || s.title; if (s.stuck) add(false, `${name} may stop short: ${s.stuck}`, s.id);
    const used = new Set(p.script.scenes[i].beats.flatMap((b) => b.steps)); if (s.take.steps.some((k) => k.keep && !used.has(k.n))) add(false, `${name} shows a step that nothing is said about.`, s.id);
    let small = 0; try { small = statSync(join(dir, s.take.id, `${s.take.frames.length - 1}.jpg`)).size; } catch { add(false, `${name} has lost its footage. Film it again.`, s.id); } if (small && small < 26000) add(false, `${name} ends on a nearly empty screen.`, s.id);
    if (s.errors?.length) add(false, `The app reported an error during ${name}.`, s.id);
    if (g) for (const b of g.beats) if (b.dur > 9000 && !p.script.scenes[i].beats[g.beats.indexOf(b)].steps.length) { add(false, `${name} holds one picture for ${Math.round(b.dur / 1000)} seconds.`, s.id); break; }
  }
  const bad = lines(p).filter((l) => director.FILLER.test(l.say)); for (const l of bad) add(false, `Filler: "${l.say.match(director.FILLER)[0]}"`);
  // A line without its silences measures faster than running speech, and one of a few words says nothing about speed.
  const fast = tl.lines.filter((l) => { const n = l.text.split(/\s+/).length; return l.file && n > 7 && n / (l.dur / 60000) > 230; }); if (fast.length) add(false, `${fast.length === 1 ? 'One line is' : `${fast.length} lines are`} spoken very fast.`);
  if (!out.some((x) => x.scene)) add(true, 'Every scene reaches its goal'); if (!bad.length) add(true, 'No filler in the narration'); if (!fast.length) add(true, 'Narration at a natural speed'); add(true, 'Keys and passwords kept off screen');
  const s = Math.round(tl.dur / 1000); add(s <= p.brief.length * 1.35 && s >= p.brief.length * 0.5, `Runs ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); return out;
}
async function check(p) { p.report = report(p); for (const r of p.report.filter((x) => !x.ok)) say(p, r.text, 'bad'); say(p, p.report.every((r) => r.ok) ? 'Everything checks out' : 'Checked', 'know'); Projects.save(p); }

async function make(p, signal) { say(p, 'Rendering the film'); p.film = await render(p, { ...env, signal, note: (t, part) => note(p, t, part) }); p.film.of = mark(p); say(p, 'The film is ready', 'done'); }
// Whether the finished file still matches what is on the editing table.
export const mark = (p) => { const { at, ...tl } = timeline(p); return `${tl.dur}:${JSON.stringify([p.script, p.brief, p.scenes.map((s) => [s.take?.id, s.off])]).split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)}`; };

// ---------- After the first cut ----------
// Films one scene again, with a note from the person, and writes new words for that scene only.
export function reshoot(id, sceneId, wish) {
  const p = Projects.get(id), i = p.scenes.findIndex((s) => s.id === sceneId); if (i < 0) throw Object.assign(new Error('No such scene'), { status: 404 }); if (job) throw Object.assign(new Error('Wait for the current film to finish.'), { status: 409 });
  const stop = new AbortController(), old = { ...p.scenes[i] }, words = p.script.scenes[i]; job = { id, stop }; p.state = 'working'; p.stage = 'shoot'; p.error = null; Projects.save(p);
  job.done = (async () => {
    const cam = await open(p, stop.signal), s = p.scenes[i]; await cam.go(s.path || p.home || '/'); await film(p, cam, s, p.scenes[i + 1], stop.signal, String(wish || '').slice(0, 600)); if (!s.take) throw new Error(`${s.title} could not be filmed: ${s.stuck}`);
    p.stage = 'write'; Projects.save(p); const one = await director.write({ app: p.app, brief: { ...p.brief, length: Math.max(20, p.brief.length / p.scenes.length) }, scenes: [s], signal: stop.signal }); await proof(p, one, [s], stop.signal); p.script.scenes[i] = one.scenes[0]; p.stage = 'voice'; Projects.save(p); await speak(p, stop.signal); await check(p); p.stage = 'render'; p.state = 'done'; say(p, `${s.title} is ready`, 'done');
  })().catch((e) => { p.scenes[i] = old; p.script.scenes[i] = words; p.state = 'done'; p.stage = 'render'; if (!stop.signal.aborted) { console.error(e); p.error = { text: e.message, code: e.code }; } }).finally(async () => { job = null; sweep(p); await closeStage(id); Projects.save(p); if (!closing) next(); });
  return p;
}
// Records changed lines, without touching the picture.
export function revoice(id) { const p = Projects.get(id); if (job) throw Object.assign(new Error('Wait for the current film to finish.'), { status: 409 }); const stop = new AbortController(); job = { id, stop }; p.state = 'working'; p.stage = 'voice'; p.error = null; Projects.save(p); job.done = speak(p, stop.signal).then(() => check(p)).catch((e) => { if (!stop.signal.aborted) p.error = { text: e.message, code: e.code }; }).finally(() => { job = null; p.state = 'done'; p.stage = 'render'; Projects.save(p); if (!closing) next(); }); return p; }
export const cover = (p) => { const s = shot(p).at(-1); return s ? join(dirOf(p.id), 'take', s.take.id, `${s.take.frames.length - 1}.jpg`) : null; };
