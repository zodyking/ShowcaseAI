// The studio's own small web server. It listens on this computer only and answers only the window it opened.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULTS, cleanBrief } from '../shared/options.js';
import * as chatgpt from './ai/chatgpt.mjs';
import { connections } from './ai/llm.mjs';
import * as openrouter from './ai/openrouter.mjs';
import { reveal, visit } from './browse.mjs';
import { cleanRun } from './director.mjs';
import { announce, receive } from './render.mjs';
import { parse } from './source.mjs';
import { Projects, Secrets, Settings, dirOf, tell, watch } from './store.mjs';
import * as studio from './studio.mjs';
import * as voice from './voice/index.mjs';
import * as voicebox from './voice/voicebox.mjs';

const WEB = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'web', 'dist'), TOKEN = process.env.SHOWCASE_TOKEN || randomBytes(24).toString('base64url');
const PORT = Number(process.env.PORT || 0) || (process.env.SHOWCASE_DESKTOP ? 0 : 8899);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.json': 'application/json' };
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body ?? {})); };
const oops = (m, status = 400) => Object.assign(new Error(m), { status });
async function read(req) { const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > 2e6) throw oops('Too large', 413); parts.push(c); } try { return n ? JSON.parse(Buffer.concat(parts)) : {}; } catch { throw oops('Bad request'); } }
const same = (a) => a.length === TOKEN.length && timingSafeEqual(Buffer.from(a), Buffer.from(TOKEN));

// Files with parts, so films can be scrubbed.
function file(req, res, path, cache = 'no-store') {
  if (!existsSync(path) || !statSync(path).isFile()) return send(res, 404, { error: 'missing' });
  const { size } = statSync(path), head = { 'content-type': MIME[extname(path).toLowerCase()] || 'application/octet-stream', 'cache-control': cache, 'accept-ranges': 'bytes' }, r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (!r || !size) { res.writeHead(200, { ...head, 'content-length': size }); return createReadStream(path).pipe(res); }
  const a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1; if (a > b) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
  res.writeHead(206, { ...head, 'content-length': b - a + 1, 'content-range': `bytes ${a}-${b}/${size}` }); createReadStream(path, { start: a, end: b }).pipe(res);
}

const routes = [], on = (m, p, h) => routes.push([m, new RegExp(`^${p.replace(/:(\w+)/g, '(?<$1>[\\w-]+)')}$`), h]);
const card = (p) => ({ id: p.id, name: p.name, state: p.state, stage: p.stage, updated: p.updated, source: p.source, film: p.film ? { dur: p.film.dur, at: p.film.at } : null, cover: !!studio.cover(p), colors: p.app?.colors });
const full = (p) => { const { tour, ...rest } = p; return { ...rest, fresh: !!p.film && !!p.script && p.film.of === studio.mark(p) && existsSync(p.film.file) }; };
const account = async () => ({ ...(await connections()), brain: Settings.get('brain', {}) });

on('GET', '/api/state', async () => ({ projects: Projects.list().map(card), account: await account(), voice: await voice.status(), last: { ...DEFAULTS, ...Settings.get('last', {}) }, busy: studio.busy(), theme: Settings.get('theme', '') }));
on('POST', '/api/source', ({ b }) => parse(b.text));
on('POST', '/api/projects', ({ b }) => { const p = Projects.create({ source: parse(b.source), brief: b.brief }), { style, length, size, fps, captions, clicks, ask } = p.brief; Settings.set('last', { style, length, size, fps, captions, clicks, ask }); if (!studio.busy()) studio.go(p.id, 'read'); return full(p); });
on('GET', '/api/projects/:id', ({ p }) => full(Projects.get(p.id)));
on('DELETE', '/api/projects/:id', async ({ p }) => { await studio.stop(p.id); Projects.remove(p.id); });
on('POST', '/api/projects/:id/go', ({ p, b }) => {
  const x = Projects.get(p.id); if (studio.busy()) throw oops('Another film is being made. Wait for it, or stop it first.', 409);
  if (b.run) x.app.run = cleanRun(b.run);
  if (Array.isArray(b.scenes)) { if (!b.scenes.length) throw oops('Keep at least one scene.'); x.scenes = b.scenes.slice(0, 16).map((s) => { const was = x.scenes.find((o) => o.id === s.id); return { ...(was || { id: Math.random().toString(16).slice(2, 14).padEnd(12, '0'), path: '' }), title: String(s.title || 'Scene').slice(0, 48), goal: String(s.goal || '').slice(0, 900), why: was?.why || '' }; }).filter((s) => s.goal.trim()); }
  return full(studio.go(p.id, b.from));
});
on('POST', '/api/projects/:id/stop', async ({ p }) => { await studio.stop(p.id); return full(Projects.get(p.id)); });
on('PUT', '/api/projects/:id/brief', ({ p, b }) => { const x = Projects.get(p.id); x.brief = cleanBrief({ ...x.brief, ...b }); return full(Projects.save(x)); });
// Words and titles, one at a time. at: "open", "close" or "scene.beat".
on('PUT', '/api/projects/:id/line', ({ p, b }) => {
  const x = Projects.get(p.id), s = x.script; if (!s) throw oops('There is no script yet.'); if (studio.busy() === p.id) throw oops('Wait until this step is done.', 409); const t = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  if (b.at === 'open' || b.at === 'close') { for (const [k, n] of [['title', 40], ['line', 80], ['say', 400]]) if (b[k] != null) s[b.at][k] = t(b[k], n); if (b.say != null) s[b.at].voice = null; } else { const [i, j] = String(b.at).split('.').map(Number), sc = s.scenes[i]; if (!sc) throw oops('No such line'); if (b.title != null) sc.title = t(b.title, 48); if (b.say != null) { if (!sc.beats[j]) throw oops('No such line'); const say = t(b.say, 600); if (!say) throw oops('A line needs words. Switch the scene off to leave it out.'); sc.beats[j].say = say; sc.beats[j].voice = null; } }
  return full(Projects.save(x));
});
on('PUT', '/api/projects/:id/scene/:scene', ({ p, b }) => { const x = Projects.get(p.id), s = x.scenes.find((k) => k.id === p.scene); if (!s) throw oops('No such scene', 404); if (b.off && x.scenes.filter((k) => !k.off).length < 2) throw oops('A film needs at least one scene.'); s.off = !!b.off; return full(Projects.save(x)); });
on('POST', '/api/projects/:id/scene/:scene/again', ({ p, b }) => full(studio.reshoot(p.id, p.scene, b.note)));
on('POST', '/api/projects/:id/voice', ({ p }) => full(studio.revoice(p.id)));
on('POST', '/api/projects/:id/reveal', ({ p }) => { const f = Projects.get(p.id).film?.file; if (!f || !existsSync(f)) throw oops('The file has been moved or deleted. Render it again.', 404); reveal(f); });

on('POST', '/api/chatgpt', async () => { await chatgpt.signIn(); return account(); });
on('POST', '/api/chatgpt/cancel', async () => { await chatgpt.cancel(); });
on('DELETE', '/api/chatgpt', async () => { await chatgpt.signOut(); return account(); });
on('POST', '/api/openrouter', async ({ b }) => { if (b.key) await openrouter.useKey(b.key); else await openrouter.signIn(); return account(); });
on('POST', '/api/openrouter/cancel', () => openrouter.cancel());
on('DELETE', '/api/openrouter', () => { Secrets.set('openrouter', ''); return account(); });
on('GET', '/api/models', async () => { const c = await connections(); return { chatgpt: c.chatgpt.on ? (await chatgpt.models()).map((m) => ({ id: m.slug, name: m.displayName })) : [], openrouter: c.openrouter.on ? (await openrouter.models()).map(({ id, name }) => ({ id, name })) : [] }; });
on('PUT', '/api/brain', async ({ b }) => { Settings.set('brain', ['chatgpt', 'openrouter'].includes(b.provider) ? { provider: b.provider, ...(b.model ? { model: String(b.model) } : {}) } : null); return account(); });
on('PUT', '/api/theme', ({ b }) => { Settings.set('theme', ['light', 'dark'].includes(b.theme) ? b.theme : null); });

on('GET', '/api/voice', async () => ({ ...(await voice.status()), choices: await voice.choices(), sayings: Settings.get('sayings', '') }));
on('PUT', '/api/voice', async ({ b }) => { if (b.sayings != null) Settings.set('sayings', String(b.sayings).slice(0, 4000)); if (b.provider) Settings.set('voice', { provider: b.provider === 'openrouter' ? 'openrouter' : 'voicebox', voice: String(b.voice || ''), ...(b.model ? { model: String(b.model) } : {}) }); return voice.status(); });
on('POST', '/api/voice/setup', async () => { await voicebox.setup({ note: (text, part) => tell('voice', { text, part }) }); return voice.status(); });
on('GET', '/api/voice/sample', async ({ res }) => { const b = await voice.sample(); res.writeHead(200, { 'content-type': 'audio/wav', 'cache-control': 'no-store' }); res.end(b); return false; });
const LINKS = { voicebox: 'https://github.com/jamiepine/voicebox/releases/latest', credits: 'https://openrouter.ai/settings/credits', chatgpt: 'https://chatgpt.com/settings/usage' };
on('POST', '/api/visit/:to', ({ p }) => { if (LINKS[p.to]) visit(LINKS[p.to]); });

const server = createServer(async (req, res) => {
  try {
    // Another site in the person's browser can reach this port too. It knows neither the name nor the token.
    const host = req.headers.host || ''; if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) || (req.headers.origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin))) return send(res, 403, { error: 'no' });
    const u = new URL(req.url, `http://${host}`), path = u.pathname, key = u.searchParams.get('key');
    if (key && same(key)) { res.writeHead(302, { location: '/', 'set-cookie': `sc=${TOKEN}; HttpOnly; SameSite=Strict; Path=/` }); return res.end(); }
    const cookie = /(?:^|; )sc=([\w-]+)/.exec(req.headers.cookie || '')?.[1] || req.headers['x-showcase'] || '';
    if (/^\/(api|media|render|live|film)\b/.test(path) && path !== '/render.html' && !same(cookie)) return send(res, 401, { error: 'Open ShowcaseAI from its own window.' });
    let m;
    if (path === '/api/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(':\n\n'); const off = watch((type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(type === 'project' ? full(data) : data)}\n\n`)), beat = setInterval(() => res.write(':\n\n'), 20e3); return req.on('close', () => { off(); clearInterval(beat); }); }
    if (path === '/live') { const gone = new AbortController(); res.on('close', () => gone.abort()); const x = await studio.live(+u.searchParams.get('after') || 0, gone.signal); if (gone.signal.aborted) return; if (!x) { res.writeHead(204); return res.end(); } res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-seq': String(x.seq) }); return res.end(x.buf); }
    if ((m = /^\/render\/([\w-]+)$/.exec(path)) && req.method === 'POST') { announce(m[1], +u.searchParams.get('n')); await receive(m[1], req); return send(res, 200, {}); }
    if ((m = /^\/media\/([0-9a-f]{12})\/(take\/[0-9a-f]{12}\/\d+\.jpg|voice\/[0-9a-f]{20}\.wav)$/.exec(path))) return file(req, res, join(dirOf(m[1]), m[2]), m[2].startsWith('voice') || u.searchParams.get('v') ? 'private, max-age=31536000, immutable' : 'no-store');
    if ((m = /^\/media\/([0-9a-f]{12})\/cover$/.exec(path))) return file(req, res, studio.cover(Projects.get(m[1])) || '', 'no-cache');
    if ((m = /^\/film\/([0-9a-f]{12})$/.exec(path))) return file(req, res, Projects.get(m[1]).film?.file || '');
    for (const [method, re, h] of routes) if (method === req.method && (m = re.exec(path))) { const out = await h({ p: m.groups || {}, b: /^(POST|PUT)$/.test(method) ? await read(req) : {}, u, req, res }); if (out !== false) send(res, 200, out); return; }
    if (path.startsWith('/api')) return send(res, 404, { error: 'missing' });
    const f = normalize(join(WEB, path === '/' ? 'index.html' : decodeURIComponent(path))); if (!f.startsWith(WEB + sep)) return send(res, 404, {}); file(req, res, existsSync(f) ? f : join(WEB, 'index.html'), path.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache');
  } catch (e) { if (!e.status && e.name !== 'AbortError') console.error(e); if (!res.headersSent) send(res, e.status >= 400 && e.status < 500 ? e.status : 500, { error: e.message, code: e.code }); else res.end(); }
});

// A film that was being made when the app closed can be picked up again.
for (const p of Projects.list()) if (p.state === 'working' || p.state === 'ask') { if (p.state === 'working') { p.state = 'stopped'; Projects.save(p); } }
server.requestTimeout = 0;
server.listen(PORT, '127.0.0.1', () => {
  const base = `http://127.0.0.1:${server.address().port}`; Object.assign(studio.env, { base, token: TOKEN }); console.log(`SHOWCASE_URL ${base}/?key=${TOKEN}`);
  if (!process.env.SHOWCASE_DESKTOP && !process.env.SHOWCASE_NO_OPEN) visit(`${base}/?key=${TOKEN}`);
});
let leaving = false;
async function leave() { if (leaving) return; leaving = true; setTimeout(() => process.exit(0), 6000).unref(); await Promise.allSettled([studio.closeAll(), voicebox.stop()]); process.exit(0); }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, leave);
// The desktop window holds this pipe open. When it closes, so does everything else.
if (process.env.SHOWCASE_DESKTOP) { process.stdin.resume(); process.stdin.on('end', leave); process.stdin.on('error', leave); }
