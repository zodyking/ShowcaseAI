// The page the hidden browser opens to make the film: draws every frame and hands them to the server in order.
import '@fontsource-variable/archivo/wdth.css';
import { STYLES } from '../../shared/options.js';
import { timeline } from '../../shared/timeline.js';
import { draw, filmOf, mark, needs } from '../../shared/compose.js';
import { frames } from './lib/frames.js';

window.film = async (project) => { await Promise.all([480, 560, 600, 680, 740, 780].map((w) => document.fonts.load(`${w} 40px "Archivo Variable"`))); const pic = frames(project.id, 10); window.F = { film: filmOf(project, timeline(project), STYLES), pic, id: project.id }; return true; };
const toJpeg = (cv, q = 0.96) => new Promise((ok) => cv.toBlob(ok, 'image/jpeg', q));
// Frames first..last-1 at fps, as one stream of pictures.
window.make = async ({ W, H, fps, first, last, to }) => {
  const { film, pic } = window.F, cv = document.getElementById('c'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { alpha: false }); let batch = [], sent = Promise.resolve(), was = '', blob = null, drawn = 0;
  const flush = () => { const body = new Blob(batch), n = batch.length; batch = []; const before = sent; sent = before.then(async () => { const r = await fetch(`${to}&n=${n}`, { method: 'POST', body }); if (!r.ok) throw new Error('stopped'); }); return before; };
  for (let i = first; i < last; i++) {
    const T = (i * 1000) / fps, m = mark(film, T);
    if (!m || m !== was || !blob) { await Promise.all(needs(film, T).map(([id, n]) => pic.wait(id, n))); draw(c, W, H, film, T, pic.get); blob = await toJpeg(cv); drawn++; } was = m;
    batch.push(blob); if (batch.length >= 12) await flush();
  }
  await flush(); await sent; return drawn;
};
window.still = async ({ W, H, T }) => { const { film, pic } = window.F, cv = document.getElementById('c'); cv.width = W; cv.height = H; await Promise.all(needs(film, T).map(([id, n]) => pic.wait(id, n))); draw(cv.getContext('2d', { alpha: false }), W, H, film, T, pic.get); return cv.toDataURL('image/jpeg', 0.92); };
