import { canThink, useStore } from '../lib/api.js';
import Editor from './Editor.jsx';
import Room from './Room.jsx';

// The film can be edited once it has pictures and words, whatever happened to the last render.
export const editable = (p) => !!p.script && ['done', 'stopped', 'failed'].includes(p.state) && (p.state === 'done' || p.stage === 'render');
export const FilmBar = () => { const f = useStore((s) => s.film); return <span className="sp crumb">{f && <b>{f.name}</b>}</span>; };
export default function Film() { const p = useStore((s) => s.film), account = useStore((s) => s.account); if (!p) return <div className="loading" aria-label="Opening" />; return editable(p) ? <Editor key={p.id} p={p} /> : <Room key={p.id} p={p} thinks={canThink(account)} />; }
