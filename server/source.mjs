// What the video is about: a git address, a folder on this computer, or an app that is already running somewhere.
// The code is always copied into the project's own folder, without its secrets, and only the copy is touched.
import { spawn } from 'node:child_process';
import { cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, extname, isAbsolute, join, relative, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const bad = (m) => Object.assign(new Error(m), { status: 400 });

export function parse(text) {
  const s = String(text || '').trim().replace(/^["']|["']$/g, '');
  if (!s) throw bad('Paste a repo address, a folder or a web address.');
  const short = s.match(/^([\w-]+)\/([\w.-]+)$/), ssh = s.match(/^git@([\w.-]+):([\w./-]+?)(?:\.git)?$/);
  if (isAbsolute(s) || /^~[\\/]/.test(s) || /^[a-z]:[\\/]/i.test(s)) {
    const path = s.replace(/^~/, homedir());
    if (!existsSync(path) || !statSync(path).isDirectory()) throw bad("That folder isn't on this computer.");
    return { kind: 'folder', value: path, name: title(basename(path)) };
  }
  if (short) return { kind: 'repo', value: `https://github.com/${short[1]}/${short[2].replace(/\.git$/, '')}`, name: title(short[2]) };
  if (ssh) return { kind: 'repo', value: `https://${ssh[1]}/${ssh[2]}`, name: title(basename(ssh[2])) };
  let u; try { u = new URL(/^https?:/i.test(s) ? s : `https://${s}`); } catch { throw bad("That doesn't look like an address."); }
  if (u.username || u.password) throw bad('Leave the password out of the address. Sign in to git on this computer instead.');
  if (!/^https?:$/.test(u.protocol) || (!u.hostname.includes('.') && u.hostname !== 'localhost')) throw bad("That doesn't look like an address.");
  const parts = u.pathname.split('/').filter(Boolean);
  if (/^(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)$/.test(u.hostname) || u.pathname.endsWith('.git')) {
    if (parts.length < 2) throw bad('That address has no repo in it.');
    const tree = parts.indexOf('tree') > 1 ? parts.indexOf('tree') : 0, path = (tree ? parts.slice(0, parts[tree - 1] === '-' ? tree - 1 : tree) : u.hostname === 'gitlab.com' ? parts : parts.slice(0, 2)).join('/').replace(/\.git$/, '');
    return { kind: 'repo', value: `${u.origin}/${path}`, name: title(basename(path)), ...(tree && parts[tree + 1] ? { branch: parts[tree + 1], sub: parts.slice(tree + 2).join('/') } : {}) };
  }
  return { kind: 'url', value: u.href, name: title(u.hostname.replace(/^www\./, '').split('.')[0]) };
}
const title = (s) => s.replace(/\.git$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()).trim() || 'Untitled';

const run = (cmd, args, { signal, cwd } = {}) => new Promise((ok, no) => {
  let err = ''; const p = spawn(cmd, args, { cwd, signal, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
  p.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); p.on('error', no); p.on('exit', (c) => (c === 0 ? ok() : no(new Error(err.trim().split('\n').pop() || `${cmd} stopped (${c})`))));
});

const SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.next', '.nuxt', 'target', '.cache', '.turbo']);
// Real keys and passwords stay where they are. Example files are fine.
export const secretFile = (name) => (/^\.env(\.|$)/i.test(name) && !/(example|sample|template|defaults?)$/i.test(name)) || /\.(pem|key|p12|pfx|keystore)$/i.test(name) || /^(id_rsa|id_ed25519|\.npmrc|\.netrc|credentials\.json|service-account.*\.json)$/i.test(name);

export async function fetchCode(source, dir, { signal } = {}) {
  rmSync(dir, { recursive: true, force: true });
  if (source.kind === 'folder') {
    cpSync(source.value, dir, { recursive: true, filter: (from) => from === source.value || (!SKIP.has(basename(from)) && !secretFile(basename(from))) });
    return;
  }
  let why;
  try { await run('git', ['-c', 'core.longpaths=true', 'clone', '--depth', '1', '--single-branch', ...(source.branch ? ['--branch', source.branch] : []), '--', source.value, dir], { signal }); rmSync(join(dir, '.git'), { recursive: true, force: true }); return; }
  catch (e) { signal?.throwIfAborted(); why = e; }
  // Without git on this computer: GitHub hands out public repos as one archive, which Windows and macOS can both open.
  const gh = source.value.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)$/);
  if (why.code !== 'ENOENT' || !gh) throw new Error(why.code === 'ENOENT' ? 'Git is needed for this address. Install it from git-scm.com.' : /not found|could not read|authentication|terminal prompts/i.test(why.message) ? 'That repo is private or does not exist. Sign in to git on this computer, or pick its folder instead.' : `The repo could not be copied: ${why.message}`);
  const r = await fetch(`https://codeload.github.com/${gh[1]}/tar.gz/${source.branch || 'HEAD'}`, { signal });
  if (!r.ok) throw new Error(r.status === 404 ? 'That repo is private or does not exist.' : `GitHub did not hand over the repo (${r.status}).`);
  mkdirSync(dir, { recursive: true });
  const file = `${dir}.tgz`;
  try { await pipeline(Readable.fromWeb(r.body), createWriteStream(file)); await run('tar', ['-xzf', file, '-C', dir, '--strip-components=1'], { signal }); } finally { rmSync(file, { force: true }); }
}

// ---------- Reading ----------
const TEXT = new Set(['.md', '.mdx', '.txt', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.astro', '.py', '.rb', '.php', '.go', '.rs', '.java', '.cs', '.html', '.json', '.toml', '.yml', '.yaml', '.erb', '.ejs', '.hbs']);
export function walk(dir, max = 4000) {
  const out = [];
  (function go(d) {
    let items; try { items = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const x of items.sort((a, b) => a.name.localeCompare(b.name))) {
      if (out.length >= max) return;
      if (x.isDirectory()) { if (!SKIP.has(x.name) && !/^(dist|build|coverage|vendor)$/.test(x.name)) go(join(d, x.name)); } else if (x.isFile()) out.push(relative(dir, join(d, x.name)).split(sep).join('/'));
    }
  })(dir);
  return out;
}
const slurp = (dir, f, n) => { try { return statSync(join(dir, f)).size > 2e6 ? '' : readFileSync(join(dir, f), 'utf8').slice(0, n); } catch { return ''; } };

// What a person would open first to understand an app: its readme, how it is started, and the screens it has.
export function digest(dir, room = 60000) {
  const files = walk(dir), out = [], rank = (f) => {
    const b = basename(f).toLowerCase(), deep = f.split('/').length;
    if (/^readme\.(md|mdx|txt)$/.test(b)) return deep === 1 ? 0 : 30 + deep;
    if (/^(package\.json|pyproject\.toml|requirements\.txt|docker-compose\.ya?ml|compose\.ya?ml|dockerfile|makefile|procfile|manage\.py|cargo\.toml|go\.mod|gemfile|composer\.json|\.env\.(example|sample|template))$/.test(b)) return 1 + deep;
    if (/(test|spec|stories|\.d\.ts|\.min\.|lock)/.test(f)) return 999;
    if (/(^|\/)(app|main|index|server|routes?|router|urls)\.\w+$/.test(f)) return 10 + deep;
    if (/(^|\/)(pages?|routes?|views?|screens?|app|templates)\//.test(f)) return 14 + deep;
    if (/(^|\/)docs?\//.test(f)) return 28 + deep;
    if (/(^|\/)(components?|features?)\//.test(f)) return 26 + deep;
    return 60 + deep;
  };
  out.push(`FILES (${files.length}):\n${files.slice(0, 350).join('\n')}`);
  let left = room - out[0].length;
  for (const f of files.filter((f) => (TEXT.has(extname(f)) || /^(Dockerfile|Makefile|Procfile|\.env\..+)$/.test(basename(f))) && rank(f) < 60).sort((a, b) => rank(a) - rank(b))) {
    if (left < 1500) break;
    const t = slurp(dir, f, Math.min(left, rank(f) === 0 ? 14000 : rank(f) < 10 ? 5000 : 4000)); if (!t.trim()) continue;
    out.push(`--- ${f}\n${t}`); left -= t.length;
  }
  return out.join('\n\n');
}

// A first guess at how the app starts, from its files alone. The AI gets it as a hint and may know better.
export function guessRun(dir) {
  const at = (cwd) => {
    const pkg = (() => { try { return JSON.parse(readFileSync(join(dir, cwd, 'package.json'), 'utf8')); } catch { return null; } })(), has = (f) => existsSync(join(dir, cwd, f));
    if (pkg) {
      const deps = { ...pkg.dependencies, ...pkg.devDependencies }, s = pkg.scripts || {}, script = ['dev', 'start', 'serve', 'preview'].find((k) => s[k]); if (!script) return null;
      const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : 'npm';
      const port = +(s[script].match(/(?:--port|-p|PORT=)[ =]?(\d{4,5})/)?.[1] || 0) || (deps.vite || deps['@sveltejs/kit'] ? 5173 : deps.astro ? 4321 : deps['@angular/core'] ? 4200 : 3000);
      return { cwd, install: pm === 'npm' ? (has('package-lock.json') ? 'npm ci' : 'npm install') : `npx -y ${pm} install`, build: '', start: pm === 'npm' ? `npm run ${script}` : `npx -y ${pm} run ${script}`, port, env: {} };
    }
    if (has('manage.py')) return { cwd, install: 'python -m pip install -r requirements.txt', build: 'python manage.py migrate', start: 'python manage.py runserver 8000', port: 8000, env: {} };
    if (has('requirements.txt') || has('pyproject.toml')) { const f = ['app.py', 'main.py', 'server.py'].find(has); if (f) return { cwd, install: has('requirements.txt') ? 'python -m pip install -r requirements.txt' : 'python -m pip install .', build: '', start: `python ${f}`, port: 5000, env: {} }; }
    if (has('index.html')) return { cwd, install: '', build: '', start: 'static', port: 0, env: {} };
    return null;
  };
  for (const d of ['', ...['web', 'app', 'frontend', 'client', 'apps/web', 'public', 'docs'].filter((d) => existsSync(join(dir, d)))]) { const r = at(d); if (r) return r; }
  return null;
}
