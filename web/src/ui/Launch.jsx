// Five lens rings spin up, stop with the name under the mark, and open. A click skips it.
import { useEffect, useState } from 'react';
import { quiet } from './kit.jsx';
const RINGS = [['0.7', '1', '1.5', '2', '3', '5', '10', '∞'], ['24', '28', '35', '50', '70', '85', '105', '135'], null, ['22', '16', '11', '8', '5.6', '4', '2.8', '1.4'], ['1/15', '1/30', '1/60', '1/125', '1/250', '1/500', '1/1000', '1/2000']];
export default function Launch({ ready, onPart, onDone }) {
  const [step, set] = useState('up');
  useEffect(() => { const t = setTimeout(() => set('hold'), quiet ? 0 : 1750); return () => clearTimeout(t); }, []);
  useEffect(() => { if (step === 'hold' && ready) set('part'); if (step !== 'part') return; document.documentElement.dataset.in = '1'; onPart(); const t = setTimeout(onDone, quiet ? 0 : 900); return () => clearTimeout(t); }, [step, ready]); // eslint-disable-line
  return <div className={`launch ${step}`} onPointerDown={() => ready && set('part')} aria-hidden="true">{RINGS.map((r, i) => <div key={i} className={r ? '' : 'name'} style={{ '--i': i, '--from': `${[70, -90, 120, -70, 90][i]}vw`, '--away': i < 2 ? '-320%' : i > 2 ? '320%' : '0%' }}><span>{r ? [...r, ...r].map((x, k) => <i key={k}>{x}</i>) : <b>ShowcaseAI</b>}</span></div>)}<em /></div>;
}
