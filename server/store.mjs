// Where everything lives. Documents/ShowcaseAI/Projects/<id>/ holds one video each: project.json, footage, voice, film.
// Settings and keys are machine-local, and keys are sealed with a key only this computer's account can open.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { cleanBrief } from '../shared/options.js';

const win = process.platform === 'win32';
export const HOME = process.env.SHOWCASE_HOME || join(homedir(), 'Documents', 'ShowcaseAI');
export const STATE = process.env.SHOWCASE_STATE || (win ? join(process.env.LOCALAPPDATA || homedir(), 'ShowcaseAI') : join(homedir(), '.local', 'share', 'showcaseai'));
export const PROJECTS = join(HOME, 'Projects'), FILMS = join(HOME, 'Videos');
for (const d of [PROJECTS, FILMS, STATE]) mkdirSync(d, { recursive: true });

// A crash halfway through a save must never cost the file that was there.
export function save(path, value) { const tmp = `${path}.${process.pid}.tmp`; writeFileSync(tmp, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 1), { mode: 0o600 }); renameSync(tmp, path); }
export const load = (path, or) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return or; } };

// ---------- Keys ----------
// The desktop shell hands over a key that Windows protects for this account. From source it is a private file.
const KEY = (() => {
  const env = process.env.SHOWCASE_KEY; delete process.env.SHOWCASE_KEY;
  if (/^[0-9a-f]{64}$/i.test(env || '')) return Buffer.from(env, 'hex');
  const f = join(STATE, 'device.key');
  if (!existsSync(f)) writeFileSync(f, randomBytes(32), { mode: 0o600 });
  return readFileSync(f);
})();
export const seal = (text) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', KEY, iv), ct = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]); };
export const unseal = (u8) => { const b = Buffer.from(u8), d = createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };

const SETTINGS = join(STATE, 'settings.json');
let settings = load(SETTINGS, {});
export const Settings = {
  get: (k, or) => settings[k] ?? or,
  set: (k, v) => { settings = { ...settings, [k]: v }; if (v == null) delete settings[k]; save(SETTINGS, settings); },
};
export const Secrets = {
  get: (k) => { const v = Settings.get('secrets', {})[k]; try { return v ? unseal(Buffer.from(v, 'base64')) : ''; } catch { return ''; } },
  set: (k, v) => { const all = { ...Settings.get('secrets', {}) }; if (v) all[k] = seal(v).toString('base64'); else delete all[k]; Settings.set('secrets', all); },
  all: () => Object.keys(Settings.get('secrets', {})).map(Secrets.get).filter(Boolean),
};

// ---------- Projects ----------
export const uid = () => randomUUID().replace(/-/g, '').slice(0, 12);
export const dirOf = (id) => { if (!/^[0-9a-f]{12}$/.test(id)) throw Object.assign(new Error('No such project'), { status: 404 }); return join(PROJECTS, id); };
const listeners = new Set();
export const watch = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const tell = (type, data) => { for (const fn of listeners) fn(type, data); };

const open = new Map();
export const Projects = {
  list() {
    return readdirSync(PROJECTS).filter((d) => /^[0-9a-f]{12}$/.test(d)).map((id) => { try { return Projects.get(id); } catch { return null; } }).filter(Boolean).sort((a, b) => b.updated - a.updated);
  },
  get(id) {
    if (!open.has(id)) { const p = load(join(dirOf(id), 'project.json')); if (!p) throw Object.assign(new Error('No such project'), { status: 404 }); open.set(id, p); }
    return open.get(id);
  },
  create({ source, brief }) {
    const id = uid(), now = Date.now(), p = { id, name: source.name, source, brief: cleanBrief(brief), created: now, updated: now, stage: 'read', state: 'new', log: [], scenes: [] };
    mkdirSync(dirOf(id), { recursive: true }); open.set(id, p); Projects.save(p);
    return p;
  },
  save(p) { p.updated = Date.now(); save(join(dirOf(p.id), 'project.json'), p); tell('project', p); return p; },
  remove(id) { open.delete(id); rmSync(dirOf(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); tell('removed', { id }); },
};
export const sizeOf = (path) => { try { return statSync(path).size; } catch { return 0; } };
