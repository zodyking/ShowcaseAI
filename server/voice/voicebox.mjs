// Voicebox (github.com/jamiepine/voicebox) speaks on this computer. If its app is open, that one is used. Otherwise its
// official release is downloaded once, on request, checked, unpacked next to the app's own files and run hidden.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { STATE } from '../store.mjs';
import { freePort } from '../workspace.mjs';

export const RELEASE = {
  version: '0.7.3', size: 566636544, sha256: '4fff9ef1ce67c432088da2c2c6ace84a95955b6718cdb0202147322e0c9ae339',
  url: 'https://github.com/jamiepine/voicebox/releases/download/v0.7.3/Voicebox_0.7.3_x64_en-US.msi',
};
const APP = 'http://127.0.0.1:17493'; // where Voicebox's own app listens
const DIR = join(STATE, 'voicebox'), BIN = join(DIR, `engine-${RELEASE.version}`), EXE = join(BIN, 'voicebox-server.exe'), RUN = join(DIR, 'run');
const own = () => process.env.SHOWCASE_VOICEBOX || ''; // a voicebox-server program or the address of one, for other systems and tests
const program = () => (own() && !/^http/.test(own()) ? own() : EXE);
const pause = (ms) => new Promise((r) => setTimeout(r, ms)), fail = (m, code) => Object.assign(new Error(m), { code });
const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);
const healthy = (base) => fetch(`${base}/health`, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok, () => false);

let seen = { at: 0, on: false }; // the Voicebox app, looked for at most every few seconds
async function appOpen() { if (Date.now() - seen.at > 4000) seen = { at: Date.now(), on: await healthy(APP) }; return seen.on; }
export async function status() {
  const app = !own() && (await appOpen()), ready = app || /^http/.test(own()) || existsSync(program());
  return { ready, app, can: ready || process.platform === 'win32', size: RELEASE.size, busy: !!installing };
}

let live = null, idle;
async function boot() {
  if (/^http/.test(own())) return { base: own().replace(/\/$/, '') };
  if (await appOpen()) return { base: APP, guest: true };
  if (!existsSync(program())) throw fail('Voicebox is not set up yet.', 'no_voice');
  const port = await freePort(); rmSync(RUN, { recursive: true, force: true }); mkdirSync(RUN, { recursive: true });
  const log = openSync(join(DIR, 'voicebox.log'), 'w');
  const child = spawn(program(), ['--port', String(port), '--data-dir', join(DIR, 'data'), '--parent-pid', String(process.pid)], { cwd: DIR, windowsHide: true, stdio: ['ignore', log, log], env: { ...process.env, VOICEBOX_MODELS_DIR: join(DIR, 'models'), TEMP: RUN, TMP: RUN, HF_HUB_DOWNLOAD_TIMEOUT: '20', HF_HUB_ETAG_TIMEOUT: '20' } });
  closeSync(log); let over = ''; child.on('error', (e) => { over = e.message; }); child.on('exit', (c) => { over ||= `stopped (${c})`; live = null; });
  const base = `http://127.0.0.1:${port}`;
  // It unpacks itself on every start, which can take a minute on a slow disk.
  for (const end = Date.now() + 240e3; Date.now() < end; await pause(400)) { if (over) throw fail(`Voicebox could not start: ${over}`); if (await healthy(base)) return { base, child }; }
  child.kill(); throw fail('Voicebox took too long to start. Try again.');
}
const up = () => (live ||= boot().catch((e) => { live = null; throw e; }));
export async function stop() {
  clearTimeout(idle); const s = await live?.catch(() => null); live = null; if (!s?.child) return;
  const gone = new Promise((r) => s.child.once('exit', r)); await fetch(`${s.base}/shutdown`, { method: 'POST', signal: AbortSignal.timeout(4000) }).catch(() => s.child.kill());
  if ((await Promise.race([gone.then(() => 'gone'), pause(8000)])) === 'gone') return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(s.child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); else s.child.kill('SIGKILL');
}
const rest = () => { clearTimeout(idle); idle = setTimeout(stop, 5 * 60e3); idle.unref(); };

async function call(path, { json, signal, raw, method } = {}) {
  let s = await up(); if (s.guest && !(await healthy(s.base))) { live = null; seen.at = 0; s = await up(); }
  // A new connection each time: Voicebox drops idle ones, and a call can land on one just as it goes.
  const r = await fetch(s.base + path, { method: method || (json ? 'POST' : 'GET'), signal, headers: { connection: 'close', ...(json ? { 'content-type': 'application/json' } : {}) }, ...(json ? { body: JSON.stringify(json) } : {}) });
  if (r.ok) return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
  const b = await r.json().catch(() => ({})), m = b.error?.message || b.detail?.message || b.detail; if (typeof m === 'string') console.error('Voicebox:', m);
  throw Object.assign(fail(typeof m === 'string' && m.length < 160 && !/\n|Traceback|[A-Z]:\\/.test(m) ? m : `Voicebox could not do that (${r.status}).`), { status: r.status });
}

const folder = (d) => { try { return readdirSync(d, { recursive: true, withFileTypes: true }).reduce((a, x) => { try { return a + (x.isFile() ? statSync(join(x.parentPath, x.name)).size : 0); } catch { return a; } }, 0); } catch { return 0; } };
async function fetchModel(model, { signal, note = () => {} } = {}) {
  const of = async () => (await call('/models/status', { signal })).models?.find((m) => m.model_name === model);
  if ((await of())?.downloaded) return;
  const had = folder(join(DIR, 'models')); await call('/models/download', { json: { model_name: model }, signal });
  for (let tries = 1; ;) {
    await pause(800);
    if (signal?.aborted) { await call('/models/download/cancel', { json: { model_name: model } }).catch(() => {}); signal.throwIfAborted(); }
    const bad = (await call('/tasks/active', { signal }).catch(() => ({}))).downloads?.find((d) => d.model_name === model && d.status === 'error');
    if (bad) { await call('/models/download/cancel', { json: { model_name: model } }).catch(() => {}); if (tries++ >= 4) throw fail('The voice could not be downloaded. Check the internet connection and try again.'); await pause(tries * 3000); await call('/models/download', { json: { model_name: model }, signal }); continue; }
    const m = await of(); if (m?.downloaded && !m.downloading) return;
    note(`Downloading the voice${folder(join(DIR, 'models')) - had > 1e6 ? `, ${mb(folder(join(DIR, 'models')) - had)}` : ''}`);
  }
}

let installing = null;
// note(text, 0..1)
export const setup = (args) => (installing ||= install(args).finally(() => { installing = null; }));
async function install({ note = () => {}, signal } = {}) {
  if (!(await status()).ready) {
    if (process.platform !== 'win32') throw fail('Open Voicebox on this computer first. ShowcaseAI finds it by itself.');
    mkdirSync(DIR, { recursive: true }); const disk = statfsSync(DIR); if (disk.bavail * disk.bsize < 4e9) throw fail('Voicebox needs 4 GB of free disk space.');
    const file = join(DIR, 'voicebox.msi'), tmp = join(DIR, 'unpack');
    try {
      rmSync(tmp, { recursive: true, force: true });
      const r = await fetch(RELEASE.url, { signal }); if (!r.ok) throw fail(`Voicebox could not be downloaded (${r.status}).`);
      const out = createWriteStream(file), hash = createHash('sha256'); let n = 0, bad; out.on('error', (e) => { bad = e; });
      for await (const part of r.body) { if (bad) throw bad; hash.update(part); n += part.length; note(`Downloading Voicebox, ${mb(n)} of ${mb(RELEASE.size)}`, (n / RELEASE.size) * 0.8); if (!out.write(part)) await once(out, 'drain'); }
      await new Promise((ok, no) => { out.once('error', no); out.end(ok); });
      if (hash.digest('hex') !== RELEASE.sha256) throw fail('The Voicebox download was damaged. Try again.');
      note('Unpacking', 0.82);
      // Windows' own installer service unpacks the package into a folder, without installing anything.
      await new Promise((ok, no) => { const p = spawn('msiexec.exe', [`/a "${file}" /qn TARGETDIR="${tmp}"`], { windowsHide: true, windowsVerbatimArguments: true, signal }); p.on('error', no); p.on('exit', (c) => (c === 0 ? ok() : no(fail(c === 1618 ? 'Windows is installing something else. Try again when it is done.' : `Voicebox could not be unpacked (${c}).`)))); });
      const exe = readdirSync(tmp, { recursive: true }).map(String).find((x) => basename(x).toLowerCase() === 'voicebox-server.exe'); if (!exe) throw fail('Voicebox could not be unpacked.');
      const from = dirname(join(tmp, exe)); rmSync(BIN, { recursive: true, force: true }); mkdirSync(BIN, { recursive: true });
      if (existsSync(join(from, 'legal'))) renameSync(join(from, 'legal'), join(BIN, 'legal'));
      renameSync(join(from, basename(exe)), EXE);
    } finally { rmSync(file, { force: true }); rmSync(tmp, { recursive: true, force: true }); }
  }
  note('Starting Voicebox', 0.88); await up(); rest();
  await fetchModel('kokoro', { signal, note: (t) => note(t, 0.92) }); note('Ready', 1);
}

const nameOf = (v) => `ShowcaseAI ${v.split(':')[1]}`;
// The person's own voices, made in the Voicebox app, can narrate too.
export const profiles = async () => ((await status()).ready ? (await call('/profiles').catch(() => [])).filter((p) => !p.name.startsWith('ShowcaseAI ')).map((p) => ({ id: `profile:${p.id}`, name: p.name, note: 'Your Voicebox voice' })) : []);

let turn = Promise.resolve();
// One line at a time: a second one would only fight the first for the processor.
export function speak(args) { const mine = turn.then(() => say(args)); turn = mine.catch(() => {}); return mine; }
async function say({ text, voice, model, signal, note = () => {} }) {
  signal?.throwIfAborted(); await up(); clearTimeout(idle);
  try {
    const [engine, id] = voice.split(':'); let profile = id;
    if (engine !== 'profile') {
      await fetchModel(model || 'kokoro', { signal, note });
      profile = (await call('/profiles', { signal })).find((p) => p.name === nameOf(voice))?.id || (await call('/profiles', { signal, json: { name: nameOf(voice), language: 'en', voice_type: 'preset', preset_engine: engine, preset_voice_id: id, default_engine: engine } })).id;
    }
    const size = /1\.7B$/.test(model || '') ? { model_size: '1.7B' } : {};
    const job = await call('/generate', { signal, json: { profile_id: profile, text, language: 'en', ...(engine === 'profile' ? {} : { engine }), ...size, seed: 7, normalize: true, effects_chain: [] } });
    try {
      for (let wait = 150; ; wait = Math.min(1000, wait * 1.3)) {
        await pause(wait); if (signal?.aborted) { await call(`/generate/${job.id}/cancel`, { method: 'POST' }).catch(() => {}); signal.throwIfAborted(); }
        const h = await call(`/history/${job.id}`); if (h.status === 'failed') throw fail('Voicebox could not read a line with this voice. Pick another voice and try again.'); if (h.status === 'completed') break;
      }
      return await call(`/audio/${job.id}`, { raw: true, signal });
    } finally { await call(`/history/${job.id}`, { method: 'DELETE' }).catch(() => {}); }
  } finally { rest(); }
}
