import '@fontsource-variable/archivo/wdth.css'; // the films are set in it
import '@fontsource-variable/geist';
import './app.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Moon, Settings2, Sun } from 'lucide-react';
import { call, go, home, listen, refresh, route, set, useStore } from './lib/api.js';
import { Mark } from './ui/kit.jsx';
import Film, { FilmBar } from './ui/Film.jsx';
import Home from './ui/Home.jsx';
import Launch from './ui/Launch.jsx';
import Setup from './ui/Setup.jsx';

const root = document.documentElement;
// Every screen opens like an iris from where the last click was.
addEventListener('pointerdown', (e) => { root.style.setProperty('--x', `${e.clientX}px`); root.style.setProperty('--y', `${e.clientY - 60}px`); }, true);
function Theme() { const [t, setT] = useState(root.dataset.theme); const flip = () => { const n = t === 'dark' ? 'light' : 'dark', apply = () => { root.dataset.theme = n; localStorage.theme = n; setT(n); }; if (document.startViewTransition) document.startViewTransition(apply); else apply(); go(() => call('/api/theme', 'PUT', { theme: n })); }; return <button type="button" className="icon" aria-label={t === 'dark' ? 'Light mode' : 'Dark mode'} title={t === 'dark' ? 'Light mode' : 'Dark mode'} onClick={flip}>{t === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>; }
function App() {
  const ready = useStore((s) => s.ready), open = useStore((s) => s.open), sheet = useStore((s) => s.sheet), toast = useStore((s) => s.toast), [launch, setLaunch] = useState(!sessionStorage.launched), [shown, setShown] = useState(!launch);
  useEffect(() => { if (!launch) root.dataset.in = '1'; listen(); refresh().then((x) => { if (x.theme && !localStorage.theme) root.dataset.theme = x.theme; route(); }, (e) => set({ dead: e.message })); }, []); // eslint-disable-line
  const dead = useStore((s) => s.dead); if (dead) return <div className="dead"><Mark size={48} /><h1>{dead}</h1></div>;
  return <>
    {ready && <div className="app">
      <header className="top"><button type="button" className="brand" onClick={home} aria-label="All films"><Mark size={26} /><b>ShowcaseAI</b></button>{open ? <FilmBar /> : <span className="sp" />}<Theme /><button type="button" className="icon" aria-label="Settings" title="Settings" onClick={() => set({ sheet: 'setup' })}><Settings2 size={18} /></button></header>
      {shown && <main key={open || 'home'}>{open ? <Film /> : <Home />}</main>}
    </div>}
    {sheet && <Setup />}
    {toast && <div key={toast.id} role="status" className={`toast ${toast.kind}`}>{toast.text}</div>}
    {launch && <Launch ready={ready} onPart={() => setShown(true)} onDone={() => { sessionStorage.launched = 1; setLaunch(false); }} />}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
