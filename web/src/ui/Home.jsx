import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, FolderClosed, GitBranch, Globe, Trash2 } from 'lucide-react';
import { LENGTHS, SIZES, STAGES, STYLES } from '../../../shared/options.js';
import { ago, call, canThink, clock, go, openFilm, refresh, set, toast, useStore } from '../lib/api.js';
import { Area, BARS, Btn, Seg, Switch, Wide } from './kit.jsx';

const KIND = { repo: [GitBranch, 'Repo'], folder: [FolderClosed, 'Folder'], url: [Globe, 'Running app'] };
// Bars at the foot of the stage: they idle like a level meter, jump with every key, and become a full test card once
// the address is understood.
function Meter({ beat, full }) { const h = useMemo(() => BARS.map((_, i) => 14 + ((Math.sin(beat * 1.7 + i * 2.1) + 1) / 2) * 34), [beat]); return <div className={`meter ${full ? 'full' : ''}`} aria-hidden="true">{BARS.map((c, i) => <i key={c} style={{ '--c': c, '--h': `${h[i]}%`, '--i': i }} />)}</div>; }

export default function Home() {
  const projects = useStore((s) => s.projects), account = useStore((s) => s.account), voice = useStore((s) => s.voice), last = useStore((s) => s.last), busy = useStore((s) => s.busy);
  const [text, setText] = useState(''), [src, setSrc] = useState(null), [beat, setBeat] = useState(0), [b, setB] = useState(() => ({ ...last, context: '', audience: '', must: '', signin: '' })), [more, setMore] = useState(false), [sending, setSending] = useState(false), input = useRef(null);
  const put = (k) => (v) => setB((x) => ({ ...x, [k]: v })), set1 = !canThink(account), set2 = !voice?.ready;
  useEffect(() => { setSrc(null); if (text.trim().length < 4) return; let on = true; const t = setTimeout(() => call('/api/source', 'POST', { text }).then((r) => on && setSrc(r), (e) => on && setSrc({ error: e.message })), 220); return () => { on = false; clearTimeout(t); }; }, [text]);
  useEffect(() => { const t = setInterval(() => setBeat((n) => n + 1), 2400); input.current?.focus({ preventScroll: true }); return () => clearInterval(t); }, []);
  const make = async () => {
    if (set1 || set2) return set({ sheet: 'setup' }); if (!src || src.error) { input.current.focus(); return toast(src?.error || 'Paste a repo address first.', 'bad'); }
    setSending(true); const p = await go(() => call('/api/projects', 'POST', { source: text, brief: b })); setSending(false); if (p) openFilm(p.id);
  };
  const Icon = src && !src.error && KIND[src.kind][0], ok = !!Icon;
  return <div className="home">
    <section className={`stage ${ok ? 'lit' : ''}`}>
      <Meter beat={beat} full={ok} />
      <div className="stage-c"><Wide text={ok ? src.name : 'What are we filming?'} key={ok ? src.name : ''} />
        <label className="source"><span className="sr">Repo, folder or web address</span>{ok ? <Icon size={22} /> : <GitBranch size={22} />}<input ref={input} value={text} spellCheck={false} autoComplete="off" placeholder="github.com/you/your-app" onChange={(e) => { setText(e.target.value); setBeat((n) => n + 1); }} onKeyDown={(e) => e.key === 'Enter' && make()} />{ok && <em>{KIND[src.kind][1]}</em>}</label>
        <p className="source-n" aria-live="polite">{src?.error || 'A repo, a folder on this PC, or the address of a running app'}</p></div>
    </section>
    <section className="brief">
      <div className="brief-l"><h2>What should people know about it?</h2><Area className="big" placeholder="What it does, who it's for, what you're proudest of" value={b.context} onChange={put('context')} />
        <button type="button" className={`more ${more ? 'on' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}>More details<ChevronDown size={16} /></button>
        <div className={`fold ${more ? 'on' : ''}`} inert={!more}><div><label className="f">Must show<Area placeholder="Drag and drop on the board, the dark theme" value={b.must} onChange={put('must')} /></label><label className="f">Who is watching<Area placeholder="Freelance designers" value={b.audience} onChange={put('audience')} /></label><label className="f">Demo sign-in<Area placeholder="demo@example.com / demo1234" value={b.signin} onChange={put('signin')} /><small>Use a demo account. The AI you connected reads this.</small></label>
          <Switch on={b.ask} onChange={put('ask')} note="See the commands and the scenes first">Ask me before running and filming</Switch></div></div></div>
      <div className="brief-r"><h2>Style</h2><div className="styles" role="radiogroup" aria-label="Style">{Object.entries(STYLES).map(([id, s]) => <button type="button" key={id} role="radio" aria-checked={b.style === id} className={`style s-${id}`} onClick={() => put('style')(id)}><span className="reel" aria-hidden="true"><i><u /><u /><u /></i><b /></span><strong>{s.name}</strong><small>{s.line}</small></button>)}</div>
        <div className="row"><div><h2>Length</h2><Seg label="Length" value={String(b.length)} onChange={(v) => put('length')(+v)} options={Object.entries(LENGTHS)} /></div><div><h2>Quality</h2><Seg label="Quality" value={String(b.size)} onChange={(v) => put('size')(+v)} options={Object.keys(SIZES).map((k) => [k, k === '2160' ? '4K' : `${k}p`])} /></div></div></div>
    </section>
    <div className="launchpad"><Btn kind="pri xl" busy={sending} onClick={make}>{set1 || set2 ? 'Connect and start' : 'Make the film'}<ArrowRight size={20} /></Btn>{busy && <span className="dim">Another film is being made. This one waits its turn.</span>}</div>
    {!!projects.length && <section className="shelf"><h2>Your films</h2><div className="films">{projects.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div></section>}
  </div>;
}
function Card({ p, i }) {
  const [sure, setSure] = useState(false), at = STAGES.findIndex(([k]) => k === p.stage), says = { done: p.film ? clock(p.film.dur) : 'Ready to render', working: STAGES[at]?.[1], ask: 'Waiting for you', failed: 'Needs a look', stopped: 'Paused', new: 'Up next' }[p.state];
  useEffect(() => { if (sure) { const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); } }, [sure]);
  return <article className="film-c" style={{ '--i': i }}><button type="button" className="film-o" onClick={() => openFilm(p.id)}><span className="cover">{p.cover ? <img src={`/media/${p.id}/cover?t=${p.updated}`} alt="" loading="lazy" /> : <span className="bars">{BARS.map((c, k) => <i key={c} style={{ background: c, '--i': k }} />)}</span>}<em className={p.state}>{says}</em></span><b>{p.name}</b><small>{ago(p.updated)}</small></button><button type="button" className={`icon del ${sure ? 'sure' : ''}`} aria-label={sure ? `Delete ${p.name} for good` : `Delete ${p.name}`} onClick={async () => { if (!sure) return setSure(true); await go(() => call(`/api/projects/${p.id}`, 'DELETE')); go(refresh); }}>{sure ? 'Delete' : <Trash2 size={16} />}</button></article>;
}
