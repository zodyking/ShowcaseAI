import { useSyncExternalStore } from 'react';
export async function call(path, method = 'GET', body) {
  let r; try { r = await fetch(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }); } catch { throw new Error('ShowcaseAI is not running any more. Open it again.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'That did not work.'), { status: r.status, code: j.code }); return j;
}
// One small store. The server says what changed; nothing asks twice.
let s = { ready: false, projects: [], open: null, film: null, note: null, live: 0, account: null, voice: null, last: null, busy: null, sheet: null, toast: null, voiceNote: null };
const fns = new Set();
export const get = () => s, set = (x) => { s = { ...s, ...(typeof x === 'function' ? x(s) : x) }; fns.forEach((f) => f()); };
export const useStore = (pick) => useSyncExternalStore((f) => { fns.add(f); return () => fns.delete(f); }, () => pick(s));
let t; export const toast = (text, kind = '') => { clearTimeout(t); set({ toast: { text, kind, id: Date.now() } }); t = setTimeout(() => set({ toast: null }), 5200); };
// Runs something and says so when it fails.
export const go = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, 'bad'); return undefined; } };

export async function refresh() { const x = await call('/api/state'); set({ ...x, ready: true }); return x; }
export async function openFilm(id) { set({ open: id, film: s.film?.id === id ? s.film : null, note: null }); if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`); const f = await go(() => call(`/api/projects/${id}`)); if (f) take(f); else home(); }
export const home = () => { set({ open: null, film: null }); if (location.hash) history.pushState(null, '', location.pathname); go(refresh); };
export const take = (f) => { if (f?.id) set((x) => ({ film: x.open === f.id ? f : x.film })); return f; };
export function listen() {
  const es = new EventSource('/api/events'), on = (k, fn) => es.addEventListener(k, (e) => fn(JSON.parse(e.data)));
  let was = false; es.onopen = () => { if (was) { go(refresh); if (s.open) call(`/api/projects/${s.open}`).then(take, () => {}); } was = true; };
  on('project', (f) => { take(f); set((x) => ({ busy: f.state === 'working' ? f.id : x.busy === f.id ? null : x.busy, note: f.state === 'working' ? x.note : null })); });
  on('say', ({ id, line }) => set((x) => (x.film?.id === id && !x.film.log.some((l) => l.at === line.at && l.text === line.text) ? { film: { ...x.film, log: [...x.film.log, line] }, note: null } : {})));
  on('note', (n) => { if (n.id === s.open) set({ note: n }); }); on('voice', (n) => set({ voiceNote: n })); on('removed', ({ id }) => { if (s.open === id) home(); });
  addEventListener('popstate', route);
}
export const route = () => { const id = location.hash.slice(1); if (/^[0-9a-f]{12}$/.test(id)) openFilm(id); else if (s.open) home(); };
export const canThink = (a) => !!(a?.chatgpt.on || a?.openrouter.on);
export const clock = (ms) => { const x = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
export const ago = (t) => { const m = (Date.now() - t) / 6e4; return m < 1 ? 'Just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
