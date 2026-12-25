import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export const BARS = ['#c3c8d0', '#f4c430', '#27b5c4', '#35ad63', '#c250b4', '#ee4b3c', '#3b62e0', '#f08a35'];
export const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const Mark = ({ size = 28 }) => <svg width={size} height={size} viewBox="0 0 64 64" className="mark" aria-hidden="true"><clipPath id="mk"><path d="M10 11.500C10 7 14.800 4.300 18.600 6.600l36 21.500c3.700 2.300 3.700 7.600 0 9.800l-36 21.500C14.800 61.700 10 59 10 54.500z" /></clipPath><g clipPath="url(#mk)">{['#f4c430', '#27b5c4', '#35ad63', '#ee4b3c', '#3b62e0'].map((c, i) => <rect key={c} x={9 + i * 10} y="0" width={i === 4 ? 14 : 10.4} height="64" fill={c} style={{ '--i': i }} />)}</g></svg>;
export const Btn = ({ kind = '', className = '', busy, children, ...p }) => <button type="button" className={`btn ${kind} ${className}`} {...p} disabled={p.disabled || busy}>{busy ? <span className="dots" aria-label="Working"><i /><i /><i /></span> : children}</button>;
export const Seg = ({ value, onChange, options, label }) => {
  const box = useRef(null), [at, setAt] = useState(null);
  useLayoutEffect(() => { const el = box.current?.querySelector('[aria-checked=true]'); if (el) setAt({ left: el.offsetLeft, width: el.offsetWidth }); }, [value, options.length]);
  return <div className="seg" role="radiogroup" aria-label={label} ref={box}>{at && <span className="seg-on" style={at} />}{options.map(([v, t]) => <button type="button" key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
};
export const Switch = ({ on, onChange, children, note }) => <button type="button" className="switch" role="switch" aria-checked={!!on} onClick={() => onChange(!on)}><span>{children}{note && <small>{note}</small>}</span><i /></button>;
export function Area({ value, onChange, className = '', ...p }) { const r = useRef(null); useLayoutEffect(() => { const el = r.current; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }, [value]); return <textarea ref={r} rows={1} className={`inp area ${className}`} value={value} onChange={(e) => onChange(e.target.value)} {...p} />; }
export function Sheet({ title, onClose, children, wide }) {
  const box = useRef(null);
  useEffect(() => { const was = document.activeElement; box.current.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', key); return () => { removeEventListener('keydown', key); was?.focus?.(); }; }, []); // eslint-disable-line
  return <div className="veil" onPointerDown={(e) => e.target === e.currentTarget && onClose()}><section className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}><header><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button></header><div className="sheet-b">{children}</div></section></div>;
}
// A headline that opens up like a lens: narrow letters widen into place, word by word.
export const Wide = ({ text, as: T = 'h1', className = '', delay = 0 }) => <T className={`lens ${className}`} aria-label={text}>{text.split(' ').map((w, i) => <span key={`${w}${i}`} aria-hidden="true" style={{ '--d': `${delay + i * 70}ms` }}>{w}</span>)}</T>;
