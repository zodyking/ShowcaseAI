// Makes a film from a written-down script through the real server, start to finish. node tests/help/film.mjs <script> [voice]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brain } from './brain.mjs';

export async function studio(script, { voice, home = mkdtempSync(join(tmpdir(), 'showcase-t-')), env = {}, log = () => {} } = {}) {
  const b = await brain(script, { voice }), port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, [fileURLToPath(new URL('../../server/index.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, SHOWCASE_HOME: join(home, 'docs'), SHOWCASE_STATE: join(home, 'state'), SHOWCASE_OPENROUTER: b.url, SHOWCASE_TOKEN: 'test', SHOWCASE_NO_OPEN: '1', PORT: String(port), ...env } });
  await new Promise((ok, no) => { p.stdout.on('data', (d) => /SHOWCASE_URL/.test(d) && ok()); p.on('exit', () => no(new Error('the server stopped'))); });
  const base = `http://127.0.0.1:${port}`, call = async (path, method = 'GET', body) => { const r = await fetch(base + path, { method, headers: { 'x-showcase': 'test' }, ...(body ? { body: JSON.stringify(body) } : {}) }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j; };
  await call('/api/openrouter', 'POST', { key: 'test-key' });
  const until = async (id, states = ['done', 'failed', 'ask', 'stopped']) => { let n = 0; for (;;) { const x = await call(`/api/projects/${id}`); for (const l of x.log.slice(n)) log(`${new Date(l.at).toISOString().slice(14, 19)} ${l.text}`); n = x.log.length; if (states.includes(x.state)) return x; await new Promise((r) => setTimeout(r, 500)); } };
  return { base, home, call, until, brain: b, close: async () => { p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); b.close(); } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { default: script } = await import(pathToFileURL(resolve(process.argv[2]))), [provider = 'openrouter', id = 'kokoro:am_michael'] = (process.argv[3] || '').split('=').filter(Boolean);
  const s = await studio(script, { voice: brain.speech, home: process.env.FILM_HOME, log: console.log }); let bad = 0;
  try {
    if (provider === 'voicebox') { console.log('Setting up Voicebox'); await s.call('/api/voice/setup', 'POST', {}); await s.call('/api/voice', 'PUT', { provider, voice: id }); } else await s.call('/api/voice', 'PUT', { provider: 'openrouter', model: 'test/voice', voice: 'one' });
    const p = await s.call('/api/projects', 'POST', { source: script.source, brief: { ...script.brief, ...JSON.parse(process.env.FILM_BRIEF || '{}') } }), done = await s.until(p.id);
    console.log(done.state, done.film?.file || '', done.error ? `${done.error.text}\n${done.error.tail || ''}` : ''); console.log(done.report?.map((r) => `${r.ok ? 'ok ' : 'BAD'} ${r.text}`).join('\n')); bad = done.state === 'done' ? 0 : 1;
  } finally { await s.close(); } process.exit(bad);
}
