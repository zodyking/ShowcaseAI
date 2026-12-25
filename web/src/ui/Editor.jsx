import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Clapperboard, Copy, Eye, EyeOff, FolderOpen, Maximize, Mic, Pause, Play } from 'lucide-react';
import { SIZES, STYLES } from '../../../shared/options.js';
import { chapters, timeline } from '../../../shared/timeline.js';
import { call, clock, go, set, take, toast, useStore } from '../lib/api.js';
import { Player } from '../lib/player.js';
import { Area, BARS, Btn, Seg, Switch } from './kit.jsx';

const send = (p, path, method, body) => go(async () => take(await call(`/api/projects/${p.id}/${path}`, method, body || {})));
const barOf = (p, id) => BARS[(p.scenes.findIndex((s) => s.id === id) + 1) % 8];
// The address of every spoken line, in the order the film says them.
const keysOf = (p) => { const s = p.script, out = []; if (s.open?.say) out.push('open'); s.scenes.forEach((sc, i) => { const x = p.scenes[i]; if (x?.take?.frames?.length && !x.off) sc.beats.forEach((_, j) => out.push(`${i}.${j}`)); }); if (s.close?.say) out.push('close'); return out; };

export default function Editor({ p }) {
  const cv = useRef(null), player = useRef(null), head = useRef(null), time = useRef(null), strip = useRef(null), box = useRef(null), [playing, setPlaying] = useState(false), [line, setLine] = useState(''), [tab, setTab] = useState('script'), busy = useStore((s) => s.busy);
  const tl = useMemo(() => timeline(p), [p]), keys = useMemo(() => keysOf(p), [p]), live = useRef({}); live.current = { tl, keys };
  const mute = [p.script.open, p.script.close, ...p.script.scenes.flatMap((s) => s.beats)].filter((l) => l?.say && !l.voice).length;
  useEffect(() => {
    const pl = (player.current = new Player(cv.current, p.id));
    pl.on = () => { const { tl: t, keys: k } = live.current; if (head.current) head.current.style.left = `${(pl.T / (t.dur || 1)) * 100}%`; if (time.current) time.current.textContent = clock(pl.T); setPlaying(pl.playing); const i = (t.lines || []).findLastIndex((l) => l.at <= pl.T); setLine(k[i] || ''); };
    const key = (e) => { if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) || document.querySelector('.sheet')) return; if (e.key === ' ') { e.preventDefault(); pl.toggle(); } else if (e.key === 'ArrowLeft') pl.seek(pl.T - 5000); else if (e.key === 'ArrowRight') pl.seek(pl.T + 5000); };
    addEventListener('keydown', key); document.fonts.ready.then(() => { pl.dirty = true; }); return () => { removeEventListener('keydown', key); pl.close(); };
  }, [p.id]);
  useEffect(() => { player.current.use(p); player.current.on(); }, [p]);
  const scrub = (e) => { const r = strip.current.getBoundingClientRect(); player.current.seek(((e.clientX - r.left) / r.width) * tl.dur); }, drag = (e) => { if (e.buttons & 1) scrub(e); };
  const jump = (k) => { const i = keys.indexOf(k); if (i >= 0) player.current.seek(tl.lines[i].at + 40); };
  const render = () => { player.current.pause(); send(p, 'go', 'POST', { from: mute ? 'voice' : 'check' }); };
  return <div className="edit">
    <div className="edit-l">
      <div className="player" ref={box}><canvas ref={cv} width="1440" height="810" onClick={() => player.current.toggle()} />{!playing && <button type="button" className="bigplay" aria-label="Play" onClick={() => player.current.toggle()}><Play size={34} fill="currentColor" /></button>}</div>
      <div className="transport"><button type="button" className="icon" aria-label={playing ? 'Pause' : 'Play'} onClick={() => player.current.toggle()}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><span className="time"><b ref={time}>0:00</b> / {clock(tl.dur)}</span><span className="sp" /><button type="button" className="icon" aria-label="Full screen" onClick={() => box.current.requestFullscreen?.()}><Maximize size={17} /></button></div>
      <div className="strip" ref={strip} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }} onPointerMove={drag} role="slider" aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(tl.dur / 1000)} aria-valuenow={0} tabIndex={0}>
        {tl.segs.map((g, i) => { const s = p.scenes.find((x) => x.id === g.id); return <span key={g.id} className={`seg-c ${s ? '' : 'card'}`} style={{ flexGrow: g.dur, '--c': s ? barOf(p, g.id) : 'var(--mut)', '--i': i }}>{s && <img src={`/media/${p.id}/take/${s.take.id}/${s.take.frames.length - 1}.jpg?v=1`} alt="" loading="lazy" draggable={false} />}<b>{s ? g.title : g.kind === 'open' ? 'Intro' : 'End'}</b></span>; })}<i className="head" ref={head} /></div>
      {p.error && <p className="oops" role="alert"><AlertTriangle size={16} />{p.error.text}{p.error.code === 'no_voice' && <Btn kind="sm" onClick={() => set({ sheet: 'setup' })}>Set up the narrator</Btn>}</p>}
      <Finish p={p} tl={tl} mute={mute} busy={busy && busy !== p.id} render={render} />
    </div>
    <aside className="panel"><Seg label="Panel" value={tab} onChange={setTab} options={[['script', 'Script'], ['look', 'Look'], ['checks', 'Checks']]} />
      <div className="panel-b" key={tab}>{tab === 'script' ? <Script p={p} line={line} jump={jump} mute={mute} playing={playing} /> : tab === 'look' ? <Look p={p} /> : <Checks p={p} />}</div></aside>
  </div>;
}
function Finish({ p, tl, mute, busy, render }) {
  const copy = () => navigator.clipboard.writeText(chapters(tl)).then(() => toast('Chapters copied'), () => toast('Copying is blocked here.', 'bad'));
  return <div className="finish">{p.fresh ? <><Btn kind="pri" onClick={() => go(() => call(`/api/projects/${p.id}/reveal`, 'POST', {}))}><FolderOpen size={17} />Show the film</Btn><span className="dim">{p.film.file.split(/[\\/]/).pop()}</span></> : <><Btn kind="pri" disabled={busy} onClick={render}><Clapperboard size={17} />{mute ? `Record ${mute} ${mute === 1 ? 'line' : 'lines'} and render` : p.film ? 'Render the changes' : 'Render the film'}</Btn><span className="dim">{busy ? 'Another film is being made' : `${p.brief.size === 2160 ? '4K' : `${p.brief.size}p`}, ${p.brief.fps} fps`}</span></>}<span className="sp" /><Btn kind="sm" onClick={copy}><Copy size={14} />Chapters</Btn></div>;
}
// A field that keeps what is being typed to itself and saves on leaving.
function Line({ value, save, as: T = Area, ...p }) { const [v, setV] = useState(value || ''), typing = useRef(false); useEffect(() => { if (!typing.current) setV(value || ''); }, [value]); const done = async () => { typing.current = false; if (v.trim() !== (value || '').trim() && !(await save(v))) setV(value || ''); }, common = { ...p, value: v, onFocus: (e) => { typing.current = true; p.onFocus?.(e); }, onBlur: done, onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur(); } } }; return T === Area ? <Area {...common} onChange={setV} /> : <input {...common} className={`inp ${p.className || ''}`} onChange={(e) => setV(e.target.value)} />; }
function Script({ p, line, jump, mute, playing }) {
  const s = p.script, box = useRef(null), save = (at) => (x) => send(p, 'line', 'PUT', { at, ...x });
  useEffect(() => { if (playing) box.current?.querySelector('.say.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [line]); // eslint-disable-line
  const say = (at, l, key = at) => <div key={key} className={`say ${line === at ? 'on' : ''} ${l.say && !l.voice ? 'new' : ''}`}><Line value={l.say} aria-label="Narration" placeholder="No words here" save={(v) => save(at)({ say: v })} onFocus={() => !playing && jump(at)} /></div>;
  return <div className="script" ref={box}>
    {mute > 0 && <Btn kind="sm" className="rerec" onClick={() => send(p, 'voice', 'POST')}><Mic size={14} />Record {mute} changed {mute === 1 ? 'line' : 'lines'}</Btn>}
    {s.open && <section style={{ '--c': 'var(--mut)' }}><header><Line as="input" className="ti" aria-label="Title" value={s.open.title} save={(v) => save('open')({ title: v })} /></header><Line as="input" className="sub" aria-label="Line under the title" value={s.open.line} save={(v) => save('open')({ line: v })} />{say('open', s.open)}</section>}
    {s.scenes.map((sc, i) => { const x = p.scenes[i]; if (!x) return null; return <Scene key={x.id} p={p} x={x} title={<Line as="input" className="ti" aria-label="Scene title" value={sc.title} save={(v) => save(`${i}.0`)({ title: v })} />}>{sc.beats.map((b, j) => say(`${i}.${j}`, b))}</Scene>; })}
    {s.close && <section style={{ '--c': 'var(--mut)' }}><header><Line as="input" className="ti" aria-label="End card" value={s.close.line} save={(v) => save('close')({ line: v })} /></header>{say('close', s.close)}</section>}
  </div>;
}
function Scene({ p, x, title, children }) {
  const [again, setAgain] = useState(false), [note, setNote] = useState('');
  return <section className={x.off ? 'off' : ''} style={{ '--c': barOf(p, x.id) }}><header>{title}<button type="button" className="icon" aria-label="Film this scene again" title="Film again" aria-expanded={again} onClick={() => setAgain(!again)}><Clapperboard size={16} /></button><button type="button" className="icon" aria-label={x.off ? 'Put this scene back' : 'Leave this scene out'} title={x.off ? 'Put back' : 'Leave out'} onClick={() => send(p, `scene/${x.id}`, 'PUT', { off: !x.off })}>{x.off ? <EyeOff size={16} /> : <Eye size={16} />}</button></header>
    {again && <form className="again" onSubmit={(e) => { e.preventDefault(); send(p, `scene/${x.id}/again`, 'POST', { note }); }}><Area autoFocus placeholder="What should be different? Open the calendar view instead" value={note} onChange={setNote} /><Btn kind="sm pri" type="submit">Film again</Btn></form>}{!x.off && children}</section>;
}
function Look({ p }) {
  const b = p.brief, put = (x) => send(p, 'brief', 'PUT', x), v = useStore((s) => s.voice);
  return <div className="look"><h3>Style</h3><div className="picks" role="radiogroup" aria-label="Style">{Object.entries(STYLES).map(([k, s]) => <button type="button" key={k} role="radio" aria-checked={b.style === k} onClick={() => put({ style: k })}><b>{s.name}</b><small>{s.line}</small></button>)}</div>
    <h3>Quality</h3><Seg label="Quality" value={String(b.size)} onChange={(x) => put({ size: +x })} options={Object.keys(SIZES).map((k) => [k, k === '2160' ? '4K' : `${k}p`])} /><Seg label="Frames per second" value={String(b.fps)} onChange={(x) => put({ fps: +x })} options={[['30', '30 fps'], ['60', '60 fps']]} />
    <Switch on={b.captions} onChange={(x) => put({ captions: x })}>Captions</Switch><Switch on={b.clicks} onChange={(x) => put({ clicks: x })}>Click sounds</Switch>
    <h3>Narrator</h3><button type="button" className="plug as" onClick={() => set({ sheet: 'setup' })}><span><b>{v?.voice?.split(':').pop() || 'Voice'}</b><small>{v?.provider === 'openrouter' ? 'OpenRouter' : 'Voicebox'}</small></span>Change</button><Btn kind="sm" onClick={() => send(p, 'voice', 'POST')}><Mic size={14} />Record the film with this voice</Btn>
    <h3>Start over</h3><div className="acts"><Again sure="Replace the script?" run={() => send(p, 'go', 'POST', { from: 'write' })}>Write a new script</Again><Again sure="Replace everything?" run={() => send(p, 'go', 'POST', { from: 'plan' })}>Plan and film again</Again></div></div>;
}
// These throw work away, so they ask once more on the button itself.
function Again({ sure, run, children }) { const [ask, setAsk] = useState(false); useEffect(() => { if (ask) { const t = setTimeout(() => setAsk(false), 3500); return () => clearTimeout(t); } }, [ask]); return <Btn kind={ask ? 'sm bad' : 'sm'} onClick={() => (ask ? run() : setAsk(true))}>{ask ? sure : children}</Btn>; }
const Checks = ({ p }) => <ul className="checks">{(p.report || []).map((r, i) => <li key={i} className={r.ok ? 'ok' : 'bad'} style={{ '--i': i }}>{r.ok ? <Check size={17} /> : <AlertTriangle size={17} />}<span>{r.text}</span></li>)}</ul>;
