// The room the app runs in. It gets its own home, its own temp folder and none of this computer's keys, so nothing
// personal can end up on screen. It is a clean room for the film, not a jail: the code still runs as this user, which is
// why nothing starts before the person has seen the commands.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, createServer as tcp } from 'node:net';
import { createRequire } from 'node:module';
import { delimiter, dirname, extname, join, normalize, resolve, sep } from 'node:path';

const win = process.platform === 'win32';
export const freePort = () => new Promise((ok, no) => { const s = tcp(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const answers = (port) => new Promise((ok) => { const s = connect({ port, host: '127.0.0.1' }); s.setTimeout(800); s.on('connect', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); s.on('timeout', () => { s.destroy(); ok(false); }); });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// The app brings Node itself, so npm is made from the copy that ships with it. Projects need nothing installed for that.
function tools(dir) {
  mkdirSync(dir, { recursive: true });
  let cli; try { cli = join(dirname(createRequire(import.meta.url).resolve('npm/package.json')), 'bin'); } catch { return; }
  for (const t of ['npm', 'npx']) {
    writeFileSync(join(dir, win ? `${t}.cmd` : t), win ? `@"${process.execPath}" "${join(cli, `${t}-cli.js`)}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${join(cli, `${t}-cli.js`)}" "$@"\n`, { mode: 0o755 });
  }
}

// Only what programs need to run at all. Everything else about this computer stays out.
const PASS = ['SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'SYSTEMDRIVE', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMDATA', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS', 'LANG', 'LC_ALL', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE'];
export function roomEnv(root, extra = {}) {
  const home = join(root, 'home'), tmp = join(root, 'tmp'), bin = join(root, 'bin'); for (const d of [home, tmp]) mkdirSync(d, { recursive: true }); tools(bin);
  const env = {}; for (const [k, v] of Object.entries(process.env)) if (PASS.includes(k.toUpperCase())) env[k] = v;
  const path = Object.entries(process.env).find(([k]) => k.toUpperCase() === 'PATH')?.[1] || '';
  return { ...env, PATH: [bin, dirname(process.execPath), path].join(delimiter), HOME: home, USERPROFILE: home, APPDATA: join(home, 'AppData', 'Roaming'), LOCALAPPDATA: join(home, 'AppData', 'Local'), TEMP: tmp, TMP: tmp, TMPDIR: tmp, USER: 'demo', USERNAME: 'demo', LOGNAME: 'demo', HOSTNAME: 'demo', CI: '1', BROWSER: 'none', NO_UPDATE_NOTIFIER: '1', npm_config_fund: 'false', npm_config_audit: 'false', npm_config_update_notifier: 'false', NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1', FORCE_COLOR: '0', ...extra };
}

// Whatever happens to the studio, the app it started must not live on.
const alive = new Set();
process.on('exit', () => { for (const p of alive) try { if (win) execFileSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); else process.kill(-p.pid, 'SIGKILL'); } catch {} });

const clean = (s) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\r(?!\n)/g, '\n');
export class Room {
  constructor(root, { say = () => {} } = {}) { this.root = root; this.code = join(root, 'code'); this.say = say; this.tail = ''; }
  spawn(command, cwd, env) {
    const at = resolve(this.code, cwd || '.'); if (at !== this.code && !at.startsWith(this.code + sep)) throw new Error('That folder is outside the project.');
    const p = spawn(command, { cwd: at, env: roomEnv(this.root, env), shell: true, windowsHide: true, detached: !win, stdio: ['ignore', 'pipe', 'pipe'] });
    alive.add(p); p.on('exit', () => alive.delete(p));
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { const t = clean(String(d)); this.tail = (this.tail + t).slice(-6000); for (const l of t.split('\n')) if (l.trim()) this.say(l.trim().slice(0, 240)); });
    return p;
  }
  run(command, { cwd, env, signal, limit = 15 * 60e3 }) {
    this.tail = '';
    return new Promise((ok, no) => {
      const p = this.spawn(command, cwd, env), end = (e) => { clearTimeout(t); signal?.removeEventListener('abort', stop); e ? no(e) : ok(); };
      const stop = () => { kill(p); end(signal.reason); }, t = setTimeout(() => { kill(p); end(new Error(`"${command}" did not finish in ${limit / 60e3} minutes.`)); }, limit);
      signal?.addEventListener('abort', stop, { once: true });
      p.on('error', end); p.on('exit', (c) => end(c === 0 ? null : Object.assign(new Error(`"${command}" failed.`), { tail: this.tail })));
    });
  }
  // Starts the app and resolves with its address once it answers.
  async start({ start, cwd, env, port }, { signal, wait = 240e3 } = {}) {
    await this.stop();
    if (start === 'static') { this.server = await serve(resolve(this.code, cwd || '.')); return (this.url = `http://localhost:${this.server.address().port}/`); }
    if (port && (await answers(port))) throw new Error(`Something else on this computer already uses port ${port}. Close it and try again.`);
    this.tail = ''; let over = null, plain = 0;
    const p = (this.child = this.spawn(start, cwd, { PORT: String(port || 3000), HOST: '127.0.0.1', ...env }));
    p.on('error', (e) => { over = e; }); p.on('exit', (c) => { over ||= Object.assign(new Error(`The app stopped right after it started (${c}).`), { tail: this.tail }); });
    for (const end = Date.now() + wait; Date.now() < end; await pause(400)) {
      signal?.throwIfAborted(); if (over) { this.child = null; throw Object.assign(over, { tail: this.tail }); }
      // The address an app prints beats the one that was expected.
      const said = [...this.tail.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})(\/[^\s"'<>)]*)?/g)].map((m) => [+m[1], m[2] || '/']);
      for (const [n, path, guess] of [...said, [port, '/', true]]) {
        if (!n || (guess && said.length)) continue;
        const url = `http://localhost:${n}${path.replace(/[.,;]$/, '')}`, r = await fetch(url, { signal: AbortSignal.timeout(20e3), redirect: 'manual' }).catch(() => null);
        if (r && /html/.test(r.headers.get('content-type') || (r.status >= 300 && r.status < 400 ? 'html' : '')) && r.status < 500) {
          // The port can answer a moment before the app prints its address, which may carry a one-time key.
          if (guess && (plain ||= Date.now()) > Date.now() - 1500) continue;
          return (this.url = url);
        }
      }
    }
    await this.stop(); throw Object.assign(new Error('The app started but never answered with a page.'), { tail: this.tail });
  }
  async stop() { this.server?.close(); this.server?.closeAllConnections?.(); this.server = null; const p = this.child; this.child = null; if (p && p.exitCode == null) { const gone = new Promise((r) => p.once('exit', r)); kill(p); await Promise.race([gone, pause(6000)]); } }
}
function kill(p) {
  if (!p.pid) return;
  try { if (win) execFileSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); else { process.kill(-p.pid, 'SIGTERM'); setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch {} }, 2500).unref(); } } catch {}
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg' };
const serve = (root) => new Promise((ok, no) => {
  const s = createServer((req, res) => {
    let f; try { f = join(root, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { res.writeHead(400).end(); return; }
    if (f !== root && !f.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(404).end(); return; }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f) && !extname(f)) f = existsSync(`${f}.html`) ? `${f}.html` : join(root, 'index.html');
    if (!existsSync(f)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(f).toLowerCase()] || 'application/octet-stream' }); createReadStream(f).pipe(res);
  });
  s.on('error', no); s.listen(0, '127.0.0.1', () => ok(s));
});
