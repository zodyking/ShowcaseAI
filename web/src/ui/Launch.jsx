// Test-card bars rise, the mark cuts itself out of them, and they part onto the app. A click skips it.
import { useEffect, useState } from 'react';
import { BARS, Mark, quiet } from './kit.jsx';
export default function Launch({ ready, onPart, onDone }) {
  const [step, set] = useState('up');
  useEffect(() => { const t = setTimeout(() => set('hold'), quiet ? 0 : 1500); return () => clearTimeout(t); }, []);
  useEffect(() => { if (step === 'hold' && ready) set('part'); if (step !== 'part') return; document.documentElement.dataset.in = '1'; onPart(); const t = setTimeout(onDone, quiet ? 0 : 820); return () => clearTimeout(t); }, [step, ready]); // eslint-disable-line
  return <div className={`launch ${step}`} onPointerDown={() => ready && set('part')} aria-hidden="true">{BARS.map((c, i) => <i key={c} style={{ '--c': c, '--i': i, '--o': Math.abs(i - 3.5) }} />)}<div className="launch-m"><Mark size={104} /><b>{[...'ShowcaseAI'].map((l, i) => <span key={i} style={{ '--i': i }}>{l}</span>)}</b></div></div>;
}
