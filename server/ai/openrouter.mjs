// OpenRouter: sign-in with a yes in the browser (PKCE) or a pasted key, chat, and speech.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { visit } from '../browse.mjs';
import { Secrets } from '../store.mjs';

export const BASE = process.env.SHOWCASE_OPENROUTER || 'https://openrouter.ai/api/v1';
export const keyOf = () => Secrets.get('openrouter');
const rand = () => randomBytes(32).toString('base64url');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>ShowcaseAI</title><body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#101214;color:#fff;font:500 17px system-ui"><h1 style="margin:0 0 8px;font-size:34px">${title}</h1>${text}`;

let stop = null;
export const cancel = () => stop?.();
export async function signIn({ open = visit, wait = 600e3 } = {}) {
  cancel();
  const verifier = rand(), state = rand(), server = createServer();
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  let timer;
  const code = new Promise((ok, no) => {
    const end = (m) => no(Object.assign(new Error(m), { status: 400 }));
    stop = () => end('Sign-in was cancelled.');
    timer = setTimeout(() => end('The sign-in took too long. Try again.'), wait);
    server.on('request', (req, res) => {
      const u = new URL(req.url, 'http://localhost'), got = u.searchParams.get('code'), mine = u.pathname === '/callback' && same(u.searchParams.get('state') || '', state);
      res.writeHead(mine ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', connection: 'close' });
      if (!mine) return res.end();
      res.end(got ? page('Connected', 'You can close this tab and go back to ShowcaseAI.') : page('Not connected', 'Go back to ShowcaseAI to try again.'));
      if (got) ok(got); else end('OpenRouter was not connected.');
    });
  });
  const mine = stop;
  code.catch(() => {});
  try {
    open(`https://openrouter.ai/auth?${new URLSearchParams({ callback_url: `http://localhost:${server.address().port}/callback?state=${state}`, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state })}`);
    const { key } = await call('/auth/keys', { json: { code: await code, code_verifier: verifier, code_challenge_method: 'S256' }, key: '' });
    if (!key) throw new Error('OpenRouter did not hand over a key. Try again.');
    Secrets.set('openrouter', key);
  } finally { clearTimeout(timer); if (stop === mine) stop = null; server.close(); }
}
export async function useKey(key) {
  key = String(key || '').trim();
  await call('/key', { key }).catch((e) => { throw e.status === 401 || e.status === 403 ? Object.assign(new Error("OpenRouter doesn't know this key."), { status: 400 }) : e; });
  Secrets.set('openrouter', key);
}

export async function call(path, { json, key = keyOf(), signal, raw, timeout = 240e3 } = {}) {
  const t = AbortSignal.timeout(timeout);
  const r = await fetch(BASE + path, { method: json ? 'POST' : 'GET', signal: signal ? AbortSignal.any([signal, t]) : t, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(json ? { 'content-type': 'application/json' } : {}), 'x-title': 'ShowcaseAI' }, ...(json ? { body: JSON.stringify(json) } : {}) });
  if (r.ok) return raw ? { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' } : r.json();
  const b = await r.json().catch(() => ({})), m = b.error?.message || b.message || r.statusText;
  const text = r.status === 402 ? 'Your OpenRouter credit has run out.' : r.status === 401 ? 'OpenRouter no longer accepts this key. Connect it again.' : `OpenRouter: ${typeof m === 'string' ? m : JSON.stringify(m)}`;
  throw Object.assign(new Error(text), { status: r.status });
}

let known = {};
export async function models(kind = 'text') {
  if (known[kind]?.at > Date.now() - 36e5) return known[kind].list;
  const { data = [] } = await call(kind === 'speech' ? '/models?output_modalities=speech' : '/models');
  const list = data.filter((m) => !/:(?!free$)[\w-]+$/.test(m.id) && !(m.expiration_date && Date.parse(m.expiration_date) < Date.now()) && (kind === 'speech' || !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text')))
    .map((m) => ({ id: m.id, name: m.name || m.id, created: m.created || 0, sees: !!m.architecture?.input_modalities?.includes('image'), thinks: !!m.supported_parameters?.includes('reasoning'), voices: m.supported_voices || [] }))
    .sort((a, b) => b.created - a.created);
  known[kind] = { at: Date.now(), list };
  return list;
}
