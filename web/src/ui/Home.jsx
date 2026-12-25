import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { LENGTHS, SIZES, STAGES, STYLES } from '../../../shared/options.js';
import { ago, call, canThink, clock, go, openFilm, refresh, set, toast, useStore } from '../lib/api.js';
import { Area, Ring, Switch } from './kit.jsx';

const KIND = { repo: 'Repo', folder: 'Folder', url: 'Running app' };
export default function Home() {
  const projects = useStore((s) => s.projects), account = useStore((s) => s.account), voice = useStore((s) => s.voice), last = useStore((s) => s.last), busy = useStore((s) => s.busy);
  const [text, setText] = useState(''), [src, setSrc] = useState(null), [b, setB] = useState(() => ({ ...last, context: '', audience: '', must: '', signin: '' })), [more, setMore] = useState(false), [sending, setSending] = useState(false), input = useRef(null);
  const put = (k) => (v) => setB((x) => ({ ...x, [k]: v })), set1 = !canThink(account), set2 = !voice?.ready;
  useEffect(() => { setSrc(null); if (text.trim().length < 4) return; let on = true; const t = setTimeout(() => call('/api/source', 'POST', { text }).then((r) => on && setSrc(r), (e) => on && setSrc({ error: e.message })), 220); return () => { on = false; clearTimeout(t); }; }, [text]);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  const make = async () => {
    if (set1 || set2) return set({ sheet: 'setup' }); if (!src || src.error) { input.current.focus(); return toast(src?.error || 'Paste a repo address first.', 'bad'); }
    setSending(true); const p = await go(() => call('/api/projects', 'POST', { source: text, brief: b })); setSending(false); if (p) openFilm(p.id);
  };
  const ok = src && !src.error, connect = set1 || set2;
  return <div className="home">
    <section className="ask">
      <div className="ask-l">
        <label className="source"><span className="sr">Repo, folder or web address</span><input ref={input} style={{ '--n': Math.max(20, text.length) }} value={text} spellCheck={false} autoComplete="off" placeholder="github.com/you/your-app" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && make()} /><i className={ok ? 'ok' : ''} /></label>
        <p className="source-n" aria-live="polite">{src?.error || (ok ? <><b>{src.name}</b> {KIND[src.kind]}</> : 'Paste a repo, a folder on this PC, or the address of a running app')}</p>
        <Area className="notes" aria-label="Notes about the app" placeholder="What should people know about it?" value={b.context} onChange={put('context')} />
        <button type="button" className={`more ${more ? 'on' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}><Plus size={16} />Details</button>
        <div className={`fold ${more ? 'on' : ''}`} inert={!more}><div>
          <label className="f">Must show<Area placeholder="Drag and drop on the board, the dark theme" value={b.must} onChange={put('must')} /></label><label className="f">Who is watching<Area placeholder="Freelance designers" value={b.audience} onChange={put('audience')} /></label>
          <label className="f">Demo sign-in<Area placeholder="demo@example.com / demo1234" value={b.signin} onChange={put('signin')} /><small>Use a demo account. The AI you connected reads this.</small></label><Switch on={b.ask} onChange={put('ask')} note="See the commands and the scenes first">Ask me before running and filming</Switch>
        </div></div>
      </div>
      <button type="button" className={`shutter ${ok ? 'ready' : ''} ${sending ? 'busy' : ''}`} disabled={sending} onClick={make}><Blades /><span>{connect ? 'Connect' : 'Film it'}</span></button>
    </section>
    <section className="barrel">
      <Ring label="Style" value={b.style} onChange={put('style')} options={Object.entries(STYLES).map(([k, s]) => [k, s.name, s.line])} />
      <Ring label="Length" value={String(b.length)} onChange={(v) => put('length')(+v)} options={Object.entries(LENGTHS)} />
      <Ring label="Quality" value={String(b.size)} onChange={(v) => put('size')(+v)} options={Object.keys(SIZES).map((k) => [k, k === '2160' ? '4K' : `${k}p`])} />
    </section>
    {busy && <p className="wait dim">Another film is being made. This one waits its turn.</p>}
    {!!projects.length && <section className="shelf"><h2>Films</h2><ul>{projects.map((p, i) => <Row key={p.id} p={p} i={i} />)}</ul></section>}
  </div>;
}
// The iris inside the button: closed until there is something to film, and it snaps shut on the click.
const Blades = () => <svg viewBox="-50 -50 100 100" aria-hidden="true">{['M0 0H90V-90H0z', 'M0 0H90'].map((d) => Array.from({ length: 7 }, (_, i) => <g key={d + i} transform={`rotate(${(i * 360) / 7})`}><path d={d} /></g>))}</svg>;
function Row({ p, i }) {
  const [sure, setSure] = useState(false), at = STAGES.findIndex(([k]) => k === p.stage), says = { done: p.film ? clock(p.film.dur) : 'Ready to render', working: STAGES[at]?.[1], ask: 'Waiting for you', failed: 'Needs a look', stopped: 'Paused', new: 'Up next' }[p.state];
  useEffect(() => { if (sure) { const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); } }, [sure]);
  return <li style={{ '--i': i }}><button type="button" className="film-o" onClick={() => openFilm(p.id)}><span className="cover">{p.cover && <img src={`/media/${p.id}/cover?t=${p.updated}`} alt="" loading="lazy" />}</span><b>{p.name}</b><em className={p.state}>{says}</em><small>{ago(p.updated)}</small></button><button type="button" className={`icon del ${sure ? 'sure' : ''}`} aria-label={sure ? `Delete ${p.name} for good` : `Delete ${p.name}`} onClick={async () => { if (!sure) return setSure(true); await go(() => call(`/api/projects/${p.id}`, 'DELETE')); go(refresh); }}>{sure ? 'Delete' : <Trash2 size={16} />}</button></li>;
}
