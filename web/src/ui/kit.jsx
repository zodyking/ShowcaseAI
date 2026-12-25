import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
// A lens ring, open at the top, and the mark it turns under.
export const Mark = ({ size = 26 }) => <svg width={size} height={size} viewBox="0 0 48 48" className="mark" aria-hidden="true"><g><circle cx="24" cy="28" r="15.500" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="83.400 14" strokeDashoffset="-7" transform="rotate(-90 24 28)" /></g><path d="M17.500 1h13L24 13z" /></svg>;
export const Btn = ({ kind = '', className = '', busy, children, ...p }) => <button type="button" className={`btn ${kind} ${className}`} {...p} disabled={p.disabled || busy}>{busy ? <span className="turn" aria-label="Working" /> : children}</button>;
export const Tabs = ({ value, onChange, options, label }) => <div className="tabs" role="radiogroup" aria-label={label}>{options.map(([v, t]) => <button type="button" key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
export const Switch = ({ on, onChange, children, note }) => <button type="button" className="switch" role="switch" aria-checked={!!on} onClick={() => onChange(!on)}><span>{children}{note && <small>{note}</small>}</span><em>{on ? 'On' : 'Off'}</em><i /></button>;
export function Area({ value, onChange, className = '', ...p }) { const r = useRef(null); useLayoutEffect(() => { const el = r.current; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }, [value]); return <textarea ref={r} rows={1} className={`inp area ${className}`} value={value} onChange={(e) => onChange(e.target.value)} {...p} />; }
export function Sheet({ title, onClose, children }) {
  const box = useRef(null);
  useEffect(() => { const was = document.activeElement; box.current.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', key); return () => { removeEventListener('keydown', key); was?.focus?.(); }; }, []); // eslint-disable-line
  return <div className="veil" onPointerDown={(e) => e.target === e.currentTarget && onClose()}><section className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}><header><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button></header>{children}</section></div>;
}
// An engraved ring. What is chosen stands under the mark in the middle; choosing something else turns the ring. It can
// be clicked, dragged and moved with the arrow keys.
const STEP = () => Math.max(124, Math.min(236, innerWidth / 7.2));
export function Ring({ label, value, options, onChange }) {
  const [step, setStep] = useState(STEP), [drag, setDrag] = useState(null), at = Math.max(0, options.findIndex(([v]) => v === value)), box = useRef(null), moved = useRef(false);
  useEffect(() => { const f = () => setStep(STEP()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const near = (d) => Math.max(0, Math.min(options.length - 1, Math.round(at - d / step))), key = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = at + (d || 0); if (d && options[n]) { e.preventDefault(); onChange(options[n][0]); box.current.children[n].focus({ preventScroll: true }); } };
  return <div className={`ring ${drag ? 'held' : ''}`} onPointerDown={(e) => { moved.current = false; setDrag({ x: e.clientX, d: 0 }); }} onPointerMove={(e) => { if (!drag) return; const d = e.clientX - drag.x; if (Math.abs(d) > 5 && !moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); } setDrag({ ...drag, d }); }} onPointerUp={() => { if (moved.current) onChange(options[near(drag.d)][0]); setDrag(null); }} onPointerCancel={() => setDrag(null)}>
    <div className="ring-s" role="radiogroup" aria-label={label} ref={box} style={{ '--step': `${step}px`, transform: `translateX(${-(at + 0.5) * step + (drag?.d || 0)}px)` }}>{options.map(([v, name, note], i) => <button type="button" key={v} role="radio" aria-checked={i === at} tabIndex={i === at ? 0 : -1} onKeyDown={key} onClick={() => !moved.current && onChange(v)}><b>{name}</b>{note && <small>{note}</small>}</button>)}</div>
    <span className="ring-l">{label}</span>
  </div>;
}
