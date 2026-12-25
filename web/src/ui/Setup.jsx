import { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Play, Square } from 'lucide-react';
import { call, go, set, toast, useStore } from '../lib/api.js';
import { Area, Btn, Sheet } from './kit.jsx';

export default function Setup() {
  const a = useStore((s) => s.account), v = useStore((s) => s.voice), close = () => set({ sheet: null });
  return <Sheet title="Settings" wide onClose={close}><div className="setup"><Brain a={a} /><Voice v={v} a={a} /></div></Sheet>;
}
const visit = (to) => go(() => call(`/api/visit/${to}`, 'POST', {}));
function Brain({ a }) {
  const [busy, setBusy] = useState(''), [key, setKey] = useState(''), [paste, setPaste] = useState(false), [models, setModels] = useState(null), on = a.chatgpt.on || a.openrouter.on;
  useEffect(() => { if (on) call('/api/models').then(setModels, () => {}); else setModels(null); }, [a.chatgpt.on, a.openrouter.on]); // eslint-disable-line
  const act = async (id, method, body) => { setBusy(id); const r = await go(() => call(`/api/${id}`, method, body)); setBusy(''); if (r) { set({ account: r }); setPaste(false); setKey(''); } };
  const pick = async (val) => { const [provider, ...m] = val.split('|'), r = await go(() => call('/api/brain', 'PUT', { provider, model: m.join('|') })); if (r) set({ account: r }); };
  return <section><h3>Thinking</h3><p className="dim">Plans, films and writes. One of these is enough.</p>
    <div className={`plug ${a.chatgpt.on ? 'on' : ''}`}><span><b>ChatGPT</b><small>{a.chatgpt.on ? a.chatgpt.who || 'Connected' : 'Uses the plan you already have'}</small></span>{a.chatgpt.on ? <><Check className="ok" size={18} /><Btn kind="sm" onClick={() => act('chatgpt', 'DELETE')}>Sign out</Btn></> : busy === 'chatgpt' ? <Btn kind="sm" onClick={() => call('/api/chatgpt/cancel', 'POST', {})}>Cancel</Btn> : <Btn kind="sm pri" onClick={() => act('chatgpt', 'POST', {})}>Sign in</Btn>}</div>
    <div className={`plug ${a.openrouter.on ? 'on' : ''}`}><span><b>OpenRouter</b><small>{a.openrouter.on ? 'Connected' : 'Any model, pay for what you use'}</small></span>{a.openrouter.on ? <><Check className="ok" size={18} /><Btn kind="sm" onClick={() => act('openrouter', 'DELETE')}>Disconnect</Btn></> : busy === 'openrouter' ? <Btn kind="sm" onClick={() => call('/api/openrouter/cancel', 'POST', {})}>Cancel</Btn> : <><Btn kind="sm" onClick={() => setPaste(!paste)}>Paste a key</Btn><Btn kind="sm pri" onClick={() => act('openrouter', 'POST', {})}>Connect</Btn></>}
      {paste && !a.openrouter.on && <form className="paste" onSubmit={(e) => { e.preventDefault(); act('openrouter', 'POST', { key }); }}><input className="inp" type="password" autoFocus placeholder="sk-or-…" aria-label="OpenRouter key" value={key} onChange={(e) => setKey(e.target.value)} /><Btn kind="sm pri" type="submit" disabled={!key.trim()}>Save</Btn></form>}</div>
    {busy && !paste && <p className="wait">Finish signing in in your browser</p>}
    {models && <label className="f">Model<select className="inp" value={a.brain.provider ? `${a.brain.provider}|${a.brain.model || ''}` : ''} onChange={(e) => pick(e.target.value)}><option value="">Best available</option>{['chatgpt', 'openrouter'].map((k) => models[k].length > 0 && <optgroup key={k} label={k === 'chatgpt' ? 'ChatGPT' : 'OpenRouter'}>{models[k].map((m) => <option key={m.id} value={`${k}|${m.id}`}>{m.name}</option>)}</optgroup>)}</select></label>}
  </section>;
}
function Voice({ v, a }) {
  const note = useStore((s) => s.voiceNote), [all, setAll] = useState(null), [busy, setBusy] = useState(false), [play, setPlay] = useState(''), [say, setSay] = useState(null), sound = useRef(null), box = v.voicebox;
  useEffect(() => { call('/api/voice').then((r) => { setAll(r.choices); setSay(r.sayings); set({ voice: r }); }, () => {}); return () => sound.current?.pause(); }, [a.openrouter.on, v.voicebox.ready]); // eslint-disable-line
  const use = async (b) => { const r = await go(() => call('/api/voice', 'PUT', b)); if (r) set({ voice: r }); return r; };
  const setup = async () => { setBusy(true); const r = await go(() => call('/api/voice/setup', 'POST', {})); setBusy(false); set({ voiceNote: null }); if (r) { set({ voice: r }); toast('The narrator is ready'); } };
  const hear = async () => { if (play === 'on') { sound.current?.pause(); return setPlay(''); } setPlay('wait'); try { const r = await fetch('/api/voice/sample'); if (!r.ok) throw new Error((await r.json()).error); const s = new Audio(URL.createObjectURL(await r.blob())); sound.current = s; s.onended = () => setPlay(''); await s.play(); setPlay('on'); } catch (e) { setPlay(''); toast(e.message, 'bad'); } };
  const or = all?.openrouter || [], model = or.find((m) => m.id === v.model), isOr = v.provider === 'openrouter';
  return <section><h3>Narrator</h3><p className="dim">Voicebox is free and speaks on this PC.</p>
    <div className={`plug ${!isOr && box.ready ? 'on' : ''}`}><span><b>Voicebox</b><small>{busy && note ? note.text : box.app ? 'Using the Voicebox app' : box.ready ? 'Ready' : box.can ? 'One download, 0.6 GB' : 'Open the Voicebox app and it connects by itself'}</small></span>{box.ready ? (isOr ? <Btn kind="sm" onClick={() => use({ provider: 'voicebox', voice: all?.voicebox[0].id })}>Use</Btn> : <Check className="ok" size={18} />) : box.can ? <Btn kind="sm pri" busy={busy} onClick={setup}>Set up</Btn> : <Btn kind="sm" onClick={() => visit('voicebox')}>Get it<ExternalLink size={14} /></Btn>}{busy && <i className="line"><i style={{ width: `${(note?.part || 0) * 100}%` }} /></i>}</div>
    <div className={`plug ${isOr ? 'on' : ''}`}><span><b>OpenRouter voices</b><small>{a.openrouter.on ? (or.length ? `${or.length} voice ${or.length === 1 ? 'model' : 'models'}` : 'Looking for voices') : 'Connect OpenRouter to use them'}</small></span>{isOr ? <Check className="ok" size={18} /> : <Btn kind="sm" disabled={!or.length} onClick={() => use({ provider: 'openrouter', model: or[0].id, voice: or[0].voices[0] || '' })}>Use</Btn>}</div>
    {all && (isOr ? <><label className="f">Voice model<select className="inp" value={v.model} onChange={(e) => { const m = or.find((x) => x.id === e.target.value); use({ provider: 'openrouter', model: m.id, voice: m.voices[0] || '' }); }}>{or.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>{model?.voices.length > 0 && <label className="f">Voice<select className="inp" value={v.voice} onChange={(e) => use({ provider: 'openrouter', model: v.model, voice: e.target.value })}>{model.voices.map((x) => <option key={x}>{x}</option>)}</select></label>}</> : box.ready && <div className="voices" role="radiogroup" aria-label="Voice">{all.voicebox.map((x) => <button type="button" key={x.id} role="radio" aria-checked={v.voice === x.id} onClick={() => use({ provider: 'voicebox', voice: x.id })}><b>{x.name}</b><small>{x.note}</small></button>)}</div>)}
    {v.ready && <Btn kind="sm hear" busy={play === 'wait'} onClick={hear}>{play === 'on' ? <><Square size={14} />Stop</> : <><Play size={14} />Hear it</>}</Btn>}
    {say != null && <label className="f">Pronunciation<Area placeholder={'Kubernetes = koo-ber-net-eez\nSQLite = sequel light'} value={say} onChange={setSay} onBlur={() => use({ sayings: say })} /></label>}
  </section>;
}
