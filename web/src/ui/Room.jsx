// The production room: a screen that shows what the hidden browser sees, the road to the film, and a diary.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Square, Trash2 } from 'lucide-react';
import { STAGES } from '../../../shared/options.js';
import { call, go, set, take, useStore } from '../lib/api.js';
import { Area, Btn } from './kit.jsx';

const act = (p, path, body) => go(async () => take(await call(`/api/projects/${p.id}/${path}`, 'POST', body || {})));
const LIVE = ['start', 'plan', 'shoot'], VERB = { read: 'Reading the code', start: 'Starting the app', plan: 'Planning the scenes', shoot: 'Filming', write: 'Writing the script', voice: 'Recording the narrator', check: 'Checking the cut', render: 'Rendering' };

export default function Room({ p, thinks }) {
  const note = useStore((s) => s.note), busy = useStore((s) => s.busy), at = STAGES.findIndex(([k]) => k === p.stage), on = p.state === 'working';
  // The ring stands between two steps while one is being done, as far along as the work is.
  return <div className="room">
    <div className="barrel steps"><div className="ring"><ol className="ring-s" style={{ transform: `translateX(calc(var(--step) * ${-(at + (p.state === 'done' ? 1 : on ? 0.12 + 0.76 * (note?.part ?? 0.35) : 0.5))}))` }}>{STAGES.map(([k, name], i) => <li key={k} className={i < at || p.state === 'done' ? 'did' : i === at ? 'at' : ''} aria-current={i === at ? 'step' : undefined}><b>{name}</b></li>)}</ol></div></div>
    <div className="room-b">
      <aside className="diary-w"><Diary log={p.log} />{on && <div className="room-f"><p aria-live="polite">{note?.text || ''}</p><Btn onClick={() => act(p, 'stop')}><Square size={13} />Stop</Btn></div>}</aside>
      <div className="screen">{p.ask?.what === 'run' ? <RunGate p={p} /> : p.ask?.what === 'plan' ? <PlanGate p={p} /> : on ? <Now p={p} note={note} /> : <Halt p={p} thinks={thinks} busy={busy && busy !== p.id} />}</div>
    </div>
  </div>;
}
function Now({ p, note }) {
  const live = LIVE.includes(p.stage) && p.source, [seen, setSeen] = useState(false), last = p.log.findLast((l) => l.kind === 'scene' || l.kind === 'do');
  return <>
    {!(live && seen) && <div className="now" key={p.stage}>{p.stage === 'render' && p.scenes.length > 0 ? <span className="develop" style={{ '--p': note?.part || 0 }}><img src={`/media/${p.id}/cover`} alt="" /><img src={`/media/${p.id}/cover`} alt="" /><b>{Math.round((note?.part || 0) * 100)}%</b></span> : <><Dial /><h1 key={p.stage === 'voice' ? note?.text : ''} className={p.stage === 'voice' && note?.text ? 'quote' : ''}>{(p.stage === 'voice' && note?.text) || VERB[p.stage]}</h1></>}</div>}
    {live && <Live seen={seen} onSeen={() => setSeen(true)} />}
    {live && seen && p.stage === 'shoot' && <span className="rec" key={last?.text}><i />{last?.text}</span>}
  </>;
}
// The hidden screen, one picture after the other, each asked for once the last one is up.
function Live({ seen, onSeen }) {
  const cv = useRef(null);
  useEffect(() => {
    const stop = new AbortController(); let after = 0;
    (async () => { while (!stop.signal.aborted) try { const r = await fetch(`/live?after=${after}`, { signal: stop.signal }); if (r.status !== 200) { await new Promise((ok) => setTimeout(ok, r.ok ? 50 : 1500)); continue; } after = r.headers.get('x-seq'); const b = await createImageBitmap(await r.blob(), { resizeWidth: 1440, resizeQuality: 'medium' }); if (stop.signal.aborted) return; const c = cv.current; if (c.width !== b.width || c.height !== b.height) { c.width = b.width; c.height = b.height; } c.getContext('2d').drawImage(b, 0, 0); b.close(); onSeen(); } catch { if (!stop.signal.aborted) await new Promise((ok) => setTimeout(ok, 1500)); } })();
    return () => stop.abort();
  }, []); // eslint-disable-line
  return <canvas ref={cv} className={`live ${seen ? 'on' : ''}`} role="img" aria-label="The app being filmed" />;
}
// Two rings turning against each other, like focusing by hand.
const Dial = () => <svg className="dial" viewBox="-60 -60 120 120" aria-hidden="true"><circle r="52" pathLength="120" /><circle r="38" pathLength="60" /><path d="M-5-60H5L0-49z" /></svg>;
function Halt({ p, thinks, busy }) {
  const e = p.error, fix = e?.code === 'no_voice' ? 'Set up the narrator' : (!thinks || e?.code === 'no_brain') ? 'Connect an AI' : '';
  return <div className={`halt ${e ? 'bad' : ''}`}><h1>{e ? 'This needs a look' : busy ? 'Next in line' : p.state === 'new' ? 'Ready to go' : 'Paused'}</h1>{e && <p>{e.text}</p>}{busy && !e && <p>Another film is being made.</p>}{e?.tail && <pre>{e.tail}</pre>}<div className="acts">{fix && <Btn kind="pri" onClick={() => set({ sheet: 'setup' })}>{fix}</Btn>}<Btn kind={fix ? '' : 'pri'} disabled={busy} onClick={() => act(p, 'go')}>{e ? <><RotateCcw size={16} />Try again</> : p.state === 'new' ? 'Start' : 'Continue'}</Btn>{e && p.stage === 'start' && p.app?.run && <Btn onClick={() => take({ ...p, state: 'ask', ask: { what: 'run', again: true } })}>Change the commands</Btn>}</div></div>;
}
function RunGate({ p }) {
  const [r, setR] = useState(p.app.run), [busy, setBusy] = useState(false), f = (k, label, hint) => <label className="f mono">{label}<input className="inp" spellCheck={false} value={r[k] ?? ''} placeholder={hint} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></label>, env = Object.entries(r.env || {});
  return <div className="gate"><h1>{p.ask.again ? 'Try it this way?' : 'Run this on your PC?'}</h1><p>{p.ask.again ? p.app.why : 'These commands come from the repo. Only run code you trust.'}</p>
    {p.app.missing && <p className="warn">{p.app.missing}</p>}
    <div className="cmds">{f('install', 'Install', 'Nothing to install')}{f('build', 'Build', 'No build step')}{f('start', 'Start', 'npm start')}<label className="f mono short">Port<input className="inp" inputMode="numeric" value={r.port || ''} onChange={(e) => setR({ ...r, port: +e.target.value.replace(/\D/g, '') })} /></label></div>
    <label className="f mono">Settings<Area value={env.length || r.envText != null ? r.envText ?? env.map(([k, v]) => `${k}=${v}`).join('\n') : ''} placeholder="NAME=value, one per line" spellCheck={false} onChange={(t) => setR({ ...r, envText: t, env: Object.fromEntries(t.split('\n').map((l) => l.match(/^\s*(\w+)\s*=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()])) })} /></label>
    <div className="acts"><Btn kind="pri" busy={busy} disabled={!r.start?.trim()} onClick={async () => { setBusy(true); const { envText, ...run } = r; await act(p, 'go', { from: 'start', run }); setBusy(false); }}>Run it</Btn><Btn onClick={() => act(p, 'stop')}>Not now</Btn></div></div>;
}
function PlanGate({ p }) {
  const [list, setList] = useState(p.scenes), [busy, setBusy] = useState(false), put = (i, x) => setList(list.map((s, k) => (k === i ? { ...s, ...x } : s))), move = (i, d) => { const n = [...list], [s] = n.splice(i, 1); n.splice(i + d, 0, s); setList(n); };
  return <div className="gate plan"><h1>Film these scenes?</h1>
    <ol className="scenes">{list.map((s, i) => <li key={s.id} style={{ '--i': i }}><div><input className="inp ti" aria-label={`Title of scene ${i + 1}`} value={s.title} onChange={(e) => put(i, { title: e.target.value })} /><Area aria-label={`What happens in scene ${i + 1}`} placeholder="What should happen" value={s.goal} onChange={(v) => put(i, { goal: v })} /></div><span className="tools"><button type="button" className="icon" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={15} /></button><button type="button" className="icon" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button><button type="button" className="icon" aria-label={`Remove ${s.title}`} disabled={list.length < 2} onClick={() => setList(list.filter((_, k) => k !== i))}><Trash2 size={15} /></button></span></li>)}</ol>
    <div className="acts"><Btn kind="pri" busy={busy} disabled={list.some((s) => !s.goal.trim())} onClick={async () => { setBusy(true); await act(p, 'go', { from: 'shoot', scenes: list }); setBusy(false); }}>Film it</Btn><Btn onClick={() => setList([...list, { id: `new${Date.now()}`, title: 'New scene', goal: '' }])}><Plus size={16} />Add a scene</Btn><Btn onClick={() => act(p, 'go', { from: 'plan' })}><RotateCcw size={15} />Plan again</Btn></div></div>;
}
function Diary({ log }) {
  const box = useRef(null); useEffect(() => { const el = box.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 240) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [log.length]);
  useLayoutEffect(() => { box.current.scrollTop = box.current.scrollHeight; }, []);
  return <div className="diary" ref={box} role="log" aria-label="What happened so far"><ol>{log.map((l, i) => <li key={`${l.at}${i}`} className={l.kind}>{l.text}</li>)}</ol></div>;
}
