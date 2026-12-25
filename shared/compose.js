// Draws one moment of the film on a canvas. The preview in the app and the final render both call this, so what is seen
// while editing is what is exported. Sizes are fractions of the frame: 1080p and 4K look the same.
import { camAt, cursorAt, sourceAt, frameAt } from './timeline.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const out = (p) => 1 - (1 - clamp(p)) ** 4, inn = (p) => clamp(p) ** 3;
const back = (p) => { p = clamp(p); return 1 + 2.1 * (p - 1) ** 3 + 1.1 * (p - 1) ** 2; };
export const FONT = "'Archivo Variable', Archivo, 'Segoe UI', system-ui, sans-serif";

// ---------- Colour ----------
const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i, l = (a + i) / 2; const h = !d ? 0 : a === r ? ((g - b) / d) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
const glow = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4); };
const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100).toFixed(0)}%)`;
// The backdrop belongs to the app: its own strongest colour, deep enough that the window stands out and white reads on it.
export function paint(colors) {
  const c = colors?.accent || null, [h, s0, l0] = c ? toHsl(c) : [220, 0.08, 0.2], dull = !c || s0 < 0.18, warm = h > 38 && h < 75, s = dull ? 0.07 : clamp(s0, 0.35, 0.82);
  // Yellow gone dark is mud, so it stays bright and the type on it goes dark instead.
  if (warm && !dull) return { base: hsl(h, clamp(s0, 0.7, 0.95), 0.58), shape: hsl(h, clamp(s0, 0.7, 0.95), 0.64), deep: hsl(h - 4, 0.8, 0.5), ink: '#14161a', soft: 'rgba(20,22,26,.68)', mark: '#14161a' };
  // Green and cyan look lighter than blue at the same lightness, so it goes down until white type reads on the lightest part.
  let l = dull ? 0.15 : clamp(l0 * 0.72, 0.24, 0.4); while (l > 0.12 && glow(h, s, l + 0.045) > 0.2) l -= 0.01;
  return { base: hsl(h, s, l), shape: hsl(h, s, l + 0.045), deep: hsl(h, s, l - 0.05), ink: '#ffffff', soft: 'rgba(255,255,255,.72)', mark: dull ? '#ffffff' : hsl(h, clamp(s0, 0.5, 0.95), 0.78) };
}

function backdrop(c, W, H, look, v = { x: 0.5, y: 0.5, z: 1 }) {
  c.fillStyle = look.base; c.fillRect(0, 0, W, H);
  // Two big plain shapes that lag behind the camera, for depth without decoration.
  const k = 1 + (v.z - 1) * 0.35, dx = (0.5 - v.x) * W * 0.5 * k, dy = (0.5 - v.y) * H * 0.5 * k; c.save(); c.translate(W / 2 + dx, H / 2 + dy); c.scale(k, k); c.translate(-W / 2, -H / 2);
  c.fillStyle = look.shape; c.beginPath(); c.arc(W * 0.86, H * 0.1, H * 0.62, 0, 7); c.fill(); c.fillStyle = look.deep; c.beginPath(); c.arc(W * 0.06, H * 1.04, H * 0.5, 0, 7); c.fill(); c.restore();
}

const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
// A blurred shadow is slow, so each size is drawn once and stretched.
const shadows = new Map();
function shadow(c, x, y, w, h, r, H) {
  const key = `${Math.round(w / 8)}:${Math.round(h / 8)}:${H}`; let s = shadows.get(key);
  if (!s) {
    const q = 0.25, pad = H * 0.12, cv = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), {}) : new OffscreenCanvas(1, 1); cv.width = Math.ceil((w + pad * 2) * q); cv.height = Math.ceil((h + pad * 2) * q);
    const g = cv.getContext('2d'); g.filter = `blur(${H * 0.026 * q}px)`; g.fillStyle = 'rgba(0,0,0,.42)'; rr(g, pad * q, (pad + H * 0.018) * q, w * q, h * q, r * q); g.fill(); g.filter = `blur(${H * 0.004 * q}px)`; g.fillStyle = 'rgba(0,0,0,.22)'; rr(g, pad * q, (pad + H * 0.003) * q, w * q, h * q, r * q); g.fill();
    s = { cv, pad }; if (shadows.size > 24) shadows.clear(); shadows.set(key, s);
  }
  c.drawImage(s.cv, x - s.pad, y - s.pad, w + s.pad * 2, h + s.pad * 2);
}

function arrow(c, x, y, s, press) {
  c.save(); c.translate(x, y); c.scale(s * (1 - press * 0.14), s * (1 - press * 0.14)); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 17.2); c.lineTo(4.1, 13.5); c.lineTo(6.9, 19.8); c.lineTo(9.8, 18.5); c.lineTo(7.1, 12.4); c.lineTo(12.6, 12.1); c.closePath();
  c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 5 * s; c.shadowOffsetY = 2 * s; c.fillStyle = '#0c0d0f'; c.fill(); c.shadowColor = 'transparent'; c.lineWidth = 1.5; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.stroke(); c.restore();
}

const font = (c, weight, px, stretch = 'normal') => { c.font = `${weight} ${px}px ${FONT}`; if ('fontStretch' in c) c.fontStretch = stretch; if ('letterSpacing' in c) c.letterSpacing = '0px'; };
// Breaks a line where it fits and evens the rows out, so the last one is never a single word.
function wrap(c, text, max) { const words = text.split(' '), all = (lim) => { const o = []; let l = ''; for (const w of words) { const t = l ? `${l} ${w}` : w; if (l && c.measureText(t).width > lim) { o.push(l); l = w; } else l = t; } o.push(l); return o; }; const n = all(max).length; let lo = max * 0.4, hi = max; for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (all(m).length <= n && all(m).every((l) => c.measureText(l).width <= max)) hi = m; else lo = m; } return all(hi); }

// Words come up out of a line one after the other. t counts from when the first one starts.
function rise(c, text, x, y, px, t, { step = 70, dur = 620, leave = Infinity, align = 'left', style = 'rise' } = {}) {
  const words = text.split(' '), space = c.measureText(' ').width, wide = c.measureText(text).width; let X = align === 'center' ? x - wide / 2 : x;
  words.forEach((w, i) => {
    const ww = c.measureText(w).width, p = out((t - i * step) / dur), q = inn((t - leave - i * 22) / 300); if (p > 0 && q < 1) {
      c.save(); c.beginPath(); c.rect(X - px * 0.2, y - px * 1.02, ww + px * 0.4, px * 1.34); c.clip();
      if (style === 'punch') { const s = 0.6 + 0.4 * back((t - i * step) / (dur * 0.8)); c.globalAlpha *= clamp((t - i * step) / 120); c.translate(X + ww / 2, y - px * 0.35); c.scale(s, s); c.translate(-X - ww / 2, -y + px * 0.35); }
      c.fillText(w, X, y + (style === 'punch' ? 0 : (1 - p) * px * 1.25) - q * px * 1.25); c.restore();
    } X += ww + space;
  });
  return wide;
}

// Where the filmed window sits in the frame when the camera is all the way back. The strip above it holds the title.
const seat = (W, H, [a, b]) => { let h = H * 0.835, w = (h * a) / b; if (w > W * 0.9) { w = W * 0.9; h = (w * b) / a; } return { x: (W - w) / 2, y: H * 0.108 + (H * 0.835 - h) / 2, w, h }; };

function scene(c, W, H, seg, t, x) {
  const { take, look, picture } = x, s = seat(W, H, seg.size), v = camAt(seg, t), k = s.w / seg.size[0], enter = out(t / seg.enter), leave = inn((t - seg.dur + 260) / 260);
  // The camera works in the frame's own space: looking at a spot in the window moves everything around it.
  const fx = (s.x + v.x * k) / W, fy = (s.y + v.y * k) / H, near = clamp((v.z - 1) / 0.25), px = 0.5 + (fx - 0.5) * near,
    // A slight push-in keeps the title in view; only a real close-up may leave it behind.
    py = Math.min(0.5 + (fy - 0.5) * near, 0.5 / v.z + 0.03 + clamp((v.z - 1.06) / 0.2));
  backdrop(c, W, H, look, { x: px, y: py, z: v.z });
  c.save(); c.translate(W / 2, H / 2); c.scale(v.z, v.z); c.translate(-px * W, -py * H);
  c.save(); const sc = 0.93 + 0.07 * enter - 0.03 * leave, dy = (1 - enter) * H * 0.16 - leave * H * 0.05; c.globalAlpha = clamp(t / (seg.enter * 0.45)) * (1 - leave); c.translate(W / 2, H / 2 + dy); c.scale(sc, sc); c.translate(-W / 2, -H / 2);
  const r = H * 0.0125, src = sourceAt(seg, t), n = frameAt(take.frames, src.t), pic = picture(take.id, n);
  shadow(c, s.x, s.y, s.w, s.h, r, H); c.save(); rr(c, s.x, s.y, s.w, s.h, r); c.clip(); c.fillStyle = '#fff'; c.fillRect(s.x, s.y, s.w, s.h); if (pic) c.drawImage(pic, s.x, s.y, s.w, s.h);
  // Where housekeeping was cut out, the two sides melt into each other.
  if (src.clip?.cut && t - src.clip.at < 240 && src.i) { const was = picture(take.id, frameAt(take.frames, seg.clips[src.i - 1].b)); if (was) { const a = c.globalAlpha; c.globalAlpha = a * (1 - (t - src.clip.at) / 240); c.drawImage(was, s.x, s.y, s.w, s.h); c.globalAlpha = a; } }
  const cur = cursorAt(take, src.t), hits = seg.clicks.filter((h) => t >= h.at - 90 && t - h.at < 620); let press = 0;
  if (cur) {
    for (const h of hits) { const age = t - h.at; press = Math.max(press, age < 0 ? 1 + age / 90 : clamp(1 - age / 160)); if (age >= 0) { const at = cursorAt(take, h.t), p = out(age / 620); c.save(); c.globalAlpha *= (1 - p) * 0.9; c.lineWidth = H * 0.0032 * (1 - p * 0.5); c.strokeStyle = x.ring; c.beginPath(); c.arc(s.x + at[0] * k, s.y + at[1] * k, H * (0.006 + 0.03 * p), 0, 7); c.stroke(); c.restore(); } }
    // Close up, the pointer grows less than the picture does.
    arrow(c, s.x + cur[0] * k, s.y + cur[1] * k, (H / 1080) * 1.75 / v.z ** 0.45, press);
  }
  c.restore(); c.restore();
  if (seg.title) { const size = H * 0.036; font(c, 680, size); c.fillStyle = look.ink; c.textAlign = 'left'; c.globalAlpha = 1 - leave; rise(c, seg.title, s.x + H * 0.004, s.y - H * 0.034, size, t - 120, { dur: 560, style: 'rise' }); c.globalAlpha = 1; }
  c.restore();
}

function card(c, W, H, seg, t, x) {
  const { look, picture, film } = x, open = seg.kind === 'open', leave = open ? inn((t - seg.dur + 300) / 300) : 0; backdrop(c, W, H, look); if (!open) t += 190; // the last scene has just left, so the end card is already on its way in
  const size = H * (seg.title.length > 16 ? 0.105 : 0.14), L = W * 0.075, shot = film.shots[seg.shot], pic = shot && picture(shot.id, shot.frames.length - 1);
  // The app itself, already finished, stands beside its name.
  if (pic) { const [a, b] = shot.size, h = H * 0.74, w = (h * a) / b, p = out((t - 180) / 900), q = open ? leave : 0, X = W * 0.5 + (1 - p) * W * 0.3, Y = H * 0.13 + (1 - p) * H * 0.06 - t * H * 0.0000022; c.save(); c.globalAlpha = clamp((t - 180) / 260) * (1 - q); c.translate(X, Y); c.rotate(-0.022 * p); shadow(c, 0, 0, w, h, H * 0.012, H); c.save(); rr(c, 0, 0, w, h, H * 0.012); c.clip(); c.drawImage(pic, 0, 0, w, h); c.restore(); c.restore(); }
  c.textAlign = 'left'; c.fillStyle = look.ink; const max = W * 0.4;
  if (open) {
    font(c, 780, size, 'normal'); let px = size; const fit = Math.min(1, max / Math.max(...seg.title.split(' ').map((w) => c.measureText(w).width))); px *= fit; font(c, 780, px); const rows = wrap(c, seg.title, max), small = H * 0.041; font(c, 480, small); const sub = seg.line ? wrap(c, seg.line, max) : [], high = rows.length * px * 1.02 + sub.length * small * 1.3 + H * 0.03; let y = H / 2 - high / 2 + px * 0.82;
    rows.forEach((l, i) => { font(c, 780, px); c.fillStyle = look.ink; rise(c, l, L, y, px, t - 200 - i * 90, { leave: seg.dur - 480 - 200, style: film.title }); y += px * 1.02; }); y += H * 0.03 - px * 0.82 + small * 0.6; sub.forEach((l, i) => { font(c, 480, small); c.fillStyle = look.soft; rise(c, l, L, y, small, t - 620 - i * 80, { step: 36, leave: seg.dur - 420 - 620 }); y += small * 1.3; });
  } else {
    const big = H * 0.074, small = H * 0.036; font(c, 740, big); const rows = wrap(c, seg.line || film.name, max); let y = H / 2 - ((rows.length - 1) * big * 1.08) / 2 - H * 0.01; rows.forEach((l, i) => { font(c, 740, big); c.fillStyle = look.ink; rise(c, l, L, y, big, t - 240 - i * 90); y += big * 1.08; });
    font(c, 560, small); c.fillStyle = look.soft; if (seg.line) rise(c, film.name, L, y - big * 0.22 + small, small, t - 700); if (film.link) { font(c, 480, small * 0.86); rise(c, film.link, L, y - big * 0.22 + small * (seg.line ? 2.5 : 1), small, t - 820); }
  }
}

function caption(c, W, H, cues, T) {
  const q = cues.find((x) => T >= x.at && T < x.end); if (!q) return; const px = H * 0.034, text = q.words.map((w) => w.w).join(' '); font(c, 600, px); c.textAlign = 'left';
  const rows = wrap(c, text, W * 0.62), wide = Math.max(...rows.map((r) => c.measureText(r).width)), pad = px * 0.62, h = rows.length * px * 1.32 + pad * 1.1, y = H * 0.955 - h, p = out((T - q.at) / 170);
  c.save(); c.globalAlpha = p; c.fillStyle = 'rgba(12,13,15,.86)'; rr(c, W / 2 - wide / 2 - pad, y, wide + pad * 2, h, px * 0.42); c.fill();
  let i = 0; const space = c.measureText(' ').width; rows.forEach((r, k) => { let X = W / 2 - c.measureText(r).width / 2; const Y = y + pad * 0.55 + px * (0.98 + k * 1.32); for (const w of r.split(' ')) { c.fillStyle = T >= q.words[i].at ? '#fff' : 'rgba(255,255,255,.5)'; c.fillText(w, X, Y); X += c.measureText(w).width + space; i++; } }); c.restore();
}

// film: { tl, takes: {id: take}, colors, name, link, title, captions }. picture(id, n) hands over a loaded frame, or nothing yet.
export function draw(c, W, H, film, T, picture) {
  const seg = film.tl.segs.findLast((g) => g.at <= T) || film.tl.segs[0]; if (!seg) return; const t = T - seg.at, look = (film.look ||= paint(film.colors));
  c.save(); c.globalAlpha = 1; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.textBaseline = 'alphabetic';
  if (seg.kind === 'scene') scene(c, W, H, seg, t, { take: film.shots[seg.id], look, picture, ring: film.ring || '#ff4d3d' }); else card(c, W, H, seg, t, { look, picture, film });
  if (film.captions) caption(c, W, H, film.tl.cues, T); c.restore();
}
// The frames a moment needs, so a renderer can have them ready.
export function needs(film, T) {
  const seg = film.tl.segs.findLast((g) => g.at <= T); if (!seg) return []; if (seg.kind !== 'scene') { const s = film.shots[seg.shot]; return s ? [[s.id, s.frames.length - 1]] : []; }
  const take = film.shots[seg.id], src = sourceAt(seg, T - seg.at), list = [[take.id, frameAt(take.frames, src.t)]]; if (src.clip?.cut && src.i) list.push([take.id, frameAt(take.frames, seg.clips[src.i - 1].b)]); return list;
}
// Two moments with the same mark look the same, so a renderer can reuse the picture. Empty while something moves by itself.
export function mark(film, T) {
  const seg = film.tl.segs.findLast((g) => g.at <= T); if (!seg || seg.kind !== 'scene') return ''; const t = T - seg.at, src = sourceAt(seg, t);
  if (t < Math.max(seg.enter, 120 + 560 + seg.title.split(' ').length * 70) || t > seg.dur - 262 || (src.clip?.cut && t - src.clip.at < 240) || seg.clicks.some((h) => t >= h.at - 90 && t - h.at < 620)) return '';
  const q = film.captions && film.tl.cues.find((x) => T >= x.at && T < x.end); if (q && T - q.at < 170) return '';
  const v = camAt(seg, t), take = film.shots[seg.id]; return [seg.id, frameAt(take.frames, src.t), v.x.toFixed(2), v.y.toFixed(2), v.z.toFixed(4), cursorAt(take, src.t)?.map((n) => n.toFixed(1)), q ? `${q.at}/${q.words.filter((w) => T >= w.at).length}` : ''].join('|');
}
// Everything draw() needs, from a project.
export const filmOf = (p, tl, styles) => ({ tl, shots: Object.fromEntries(p.scenes.filter((s) => s.take).map((s) => [s.id, s.take])), colors: p.app?.colors, name: p.script?.open?.title || p.app?.name || p.name, link: p.source.kind === 'folder' ? '' : p.source.value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), title: styles[p.brief.style]?.title, captions: p.brief.captions });
