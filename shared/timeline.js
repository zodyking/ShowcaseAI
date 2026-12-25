// Turns takes and spoken lines into a film. A pure function of the project: nothing is stored, so changing a line, a voice
// or a style retimes every cut, camera move and caption by itself. All times are whole milliseconds.
import { STYLES } from './options.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const R = Math.round;
const STILL = 420; // the longest the picture may stand still inside an action before the wait is cut out

// The stretches of a take between a and b in which something moves. Loading and waiting shrink to a beat.
export function lively(take, a, b, still = STILL) {
  const at = [...new Set([a, ...take.frames.filter((t) => t > a && t < b), ...take.cursor.map((c) => c[0]).filter((t) => t > a && t < b), b])].sort((x, y) => x - y), out = [];
  let from = a;
  for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > still) { out.push([from, at[i - 1] + still * 0.6]); from = at[i] - still * 0.4; }
  out.push([from, b]);
  return out.map(([x, y]) => [R(x), R(y)]).filter(([x, y]) => y > x);
}
// A spinner moves too. A long wait keeps its start and its end.
const trimmed = (spans, most) => { const len = spans.reduce((s, [a, b]) => s + b - a, 0); if (len <= most) return spans; const head = [], tail = []; let h = most * 0.4, t = most * 0.6; for (const [a, b] of spans) { if (h <= 0) break; head.push([a, R(Math.min(b, a + h))]); h -= b - a; } for (const [a, b] of [...spans].reverse()) { if (t <= 0) break; tail.unshift([R(Math.max(a, b - t)), b]); t -= b - a; } return [...head, ...tail]; };

const pieces = (take, s) => {
  const typing = s.do === 'type' || s.do === 'press', act = s.do === 'wait' ? trimmed(lively(take, s.t0, s.t1), 1100) : s.do === 'open' ? trimmed(lively(take, s.t0, s.t1), 700) : lively(take, s.t0, s.t1), after = trimmed(lively(take, s.t1, s.t2), 1500);
  return [...act.map(([a, b]) => ({ a, b, soft: typing })), ...after.map(([a, b]) => ({ a, b, soft: true }))];
};

// Where the camera looks: the middle of the view and how close it is. 1 shows the whole window.
export function viewOf(rect, [W, H], most) {
  if (!rect) return { x: W / 2, y: H / 2, z: 1 };
  const [x, y, w, h] = rect, z = clamp(Math.min((W * 0.6) / Math.max(w, 1), (H * 0.52) / Math.max(h, 1)), 1, most);
  if (z < 1.15) return { x: W / 2, y: H / 2, z: 1 };
  return { x: clamp(x + w / 2, W / 2 / z, W - W / 2 / z), y: clamp(y + h / 2, H / 2 / z, H - H / 2 / z), z };
}
const holds = (v, rect, [W, H]) => { const m = 0.07, w = W / v.z, h = H / v.z, l = v.x - w / 2 + w * m, t = v.y - h / 2 + h * m; return rect[0] >= l && rect[1] >= t && rect[0] + rect[2] <= l + w * (1 - 2 * m) && rect[1] + rect[3] <= t + h * (1 - 2 * m); };
const around = (a, b) => { const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]; };

function sceneOf(scene, script, st) {
  const { take } = scene, size = take.size, steps = new Map(take.steps.filter((s) => s.keep).map((s) => [s.n, s])), clips = [], looks = [], voice = [], clicks = [], beats = [];
  let at = 0, src = steps.size ? Math.max(0, Math.min(...[...steps.values()].map((s) => s.t0))) : take.frames.at(-1) || 0, first = true, last = null;
  const put = (a, b, dur, cut) => { dur = R(dur); if (dur < 1) return; clips.push({ at, dur, a, b, ...(cut ? { cut: true } : {}) }); at += dur; src = b; };
  const hold = (ms) => put(src, src, ms);
  for (const beat of script.beats) {
    const mine = beat.steps.map((n) => steps.get(n)).filter(Boolean), said = beat.voice?.dur || Math.max(900, beat.say.split(/\s+/).length * 370), start = at, all = mine.map((s) => pieces(take, s)), long = all.flat().reduce((n, p) => n + p.b - p.a, 0), soft = all.flat().filter((p) => p.soft).reduce((n, p) => n + p.b - p.a, 0), opening = first ? st.enter * 700 : 0;
    // The words wait for the picture: a click that opens something is under way before the line about it begins.
    const shows = mine[0]?.moved && mine[0].click ? opening + all[0].reduce((n, p) => n + clamp(mine[0].click - p.a, 0, p.b - p.a), 0) : 0, lead = R(clamp(shows - 700, first ? 260 : 60, first ? 1100 : 700)), want = lead + said + 260;
    voice.push({ at: at + lead, dur: said, file: beat.voice?.file, gaps: beat.voice?.gaps || [], text: beat.say });
    // More picture than words: typing and settling run faster, up to twice, clicks never do. More words than picture: the result stays.
    const over = long + opening - want, rate = over > 0 && soft ? clamp(soft / Math.max(soft - over, 1), 1, 2) : 1, real = long - soft + soft / rate + opening, spare = Math.max(0, want - real), before = mine.length ? opening + Math.min(spare * 0.12, 300) : spare + opening, each = mine.length ? (spare + opening - before) / mine.length : 0;
    hold(before);
    mine.forEach((s, i) => {
      const from = at; let act = null;
      for (const p of all[i]) { const k = p.soft ? rate : 1, jump = Math.abs(p.a - src) > 60; if (s.click && act == null && s.click >= p.a && s.click <= p.b) act = at + (s.click - p.a) / k; put(p.a, p.b, (p.b - p.a) / k, jump && last && (last.n !== s.n - 1 || s.do === 'open') && p === all[i][0]); }
      if (act != null) clicks.push({ at: R(act), t: s.click });
      const hit = act ?? from + 500;
      if (s.moved) looks.push({ by: R(act != null ? act + 250 : from), rect: null }); else if (s.rect && s.do !== 'open') looks.push({ by: R(hit), rect: s.rect, ...(s.do === 'type' ? { stay: true } : {}) });
      if (!s.moved && s.result && s.do !== 'type' && s.do !== 'hover') { const wide = viewOf(s.result, size, st.zoom).z < 1.15; looks.push({ by: R(wide ? hit + 2300 : Math.min(at + each * 0.5, hit + 1150)), rect: wide ? null : s.result, back: wide }); }
      last = s; hold(each);
    });
    beats.push({ at: start, dur: at - start }); first = false;
  }
  // Going back to the whole window is only worth it when there is time to look around before the next close-up.
  for (let i = looks.length - 1; i >= 0; i--) if (looks[i].back && (looks[i].by > at - 1500 || (looks[i + 1] && looks[i + 1].by - looks[i].by < 2000))) looks.splice(i, 1);
  // One move per idea: looks that come close together become one that shows both.
  const kept = [];
  for (const l of looks) { const p = kept.at(-1); if (p && l.by - p.by < 950) { const both = p.rect && l.rect && around(p.rect, l.rect); if (both && viewOf(both, size, st.zoom).z >= 1.2) { p.rect = both; continue; } if (!l.rect) { p.rect = null; continue; } if (l.by - p.by < 500) { p.rect = both ? null : l.rect; continue; } } kept.push({ ...l }); }
  const cam = [{ from: 0, to: 0, ...viewOf(null, size) }];
  for (const l of kept) {
    const now = cam.at(-1); if (now.z > 1 && l.rect && holds(now, l.rect, size)) continue;
    const v = viewOf(l.rect, size, st.zoom); if (Math.abs(v.z - now.z) < 0.06 && Math.hypot(v.x - now.x, v.y - now.y) * now.z < size[0] * 0.06) continue;
    const ms = clamp(520 + Math.hypot(v.x - now.x, v.y - now.y) * 0.5 + Math.abs(v.z - now.z) * 260, 620, 1050) / st.pace, to = Math.max(l.by - 60, now.to + ms * 0.75, st.enter * 1000 + 200), from = Math.max(now.to, to - ms); if (from > at - 700) continue;
    cam.push({ from: R(from), to: R(Math.max(to, from + 420)), ...v });
  }
  // A held picture is never quite still: with nothing to follow, the camera leans in slowly to where the pointer is.
  for (let i = cam.length - 1; i >= 0; i--) {
    const a = cam[i], end = (cam[i + 1]?.from ?? at) - 80, from = Math.max(a.to + 200, st.enter * 1000 + 500); if (a.z > 1 || end - from < 2200) continue;
    const c = cursorAt(take, sourceAt({ clips }, end).t) || [size[0] / 2, size[1] / 2], z = 1 + Math.min(0.06, (end - from) * 0.000012); cam.splice(i + 1, 0, { from: R(from), to: R(end), slow: true, z, x: clamp(c[0], size[0] / 2 / z, size[0] - size[0] / 2 / z), y: clamp(c[1], size[1] / 2 / z, size[1] - size[1] / 2 / z) });
  }
  return { kind: 'scene', id: scene.id, title: script.title, size, clips, cam, voice, clicks, beats, dur: at };
}

// Which moment of the take is on screen at t, and the clip it belongs to.
export function sourceAt(seg, t) {
  let lo = 0, hi = seg.clips.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (seg.clips[m].at <= t) lo = m; else hi = m - 1; }
  const c = seg.clips[lo]; if (!c) return { t: 0, clip: null };
  return { t: c.a + (c.b - c.a) * clamp((t - c.at) / c.dur, 0, 1), clip: c, i: lo };
}
export const frameAt = (frames, t) => { let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (frames[m] <= t) lo = m; else hi = m - 1; } return lo; };
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export function camAt(seg, t) {
  let i = seg.cam.length - 1; while (i > 0 && seg.cam[i].from > t) i--;
  const b = seg.cam[i], a = seg.cam[i - 1]; if (!a || t >= b.to) return b;
  // Zoom moves by ratio, not by amount, so it looks as fast going in as coming out.
  const q = clamp((t - b.from) / (b.to - b.from), 0, 1), p = b.slow ? q * q * (3 - 2 * q) : ease(q), z = a.z * (b.z / a.z) ** p, k = Math.abs(b.z - a.z) < 0.01 ? p : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z };
}
export function cursorAt(take, t) {
  const c = take.cursor; if (!c.length) return null; let lo = 0, hi = c.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m][0] <= t) lo = m; else hi = m - 1; }
  const a = c[lo], b = c[lo + 1]; if (!b || b[0] - a[0] > 60) return [a[1], a[2]]; const p = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return [a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
}

// Captions: a few words at a time, changing where the speaker breathes. words carry their own start for the highlight.
export function captions(line) {
  const words = line.text.split(/\s+/).filter(Boolean); if (!words.length) return [];
  // Time runs only while there is sound; a word takes as long as it is long, and a comma takes a breath.
  const gaps = line.gaps.filter(([a, b]) => a > 0 && b < line.dur), quiet = gaps.reduce((s, [a, b]) => s + b - a, 0), cost = words.map((w) => 1.6 + w.replace(/[^\p{L}\p{N}]/gu, '').length + (/[\d]/.test(w) ? 3 : 0)), total = cost.reduce((a, b) => a + b, 0), loud = line.dur - quiet;
  const real = (x) => { let t = x; for (const [a, b] of gaps) if (t >= a) t += b - a; return t; };
  let run = 0; const timed = words.map((w, i) => { const at = real((run / total) * loud); run += cost[i]; return { w, at: R(line.at + at) }; }), out = []; let cur = [];
  const flush = () => { if (cur.length) out.push({ at: cur[0].at, words: cur }); cur = []; };
  timed.forEach((w, i) => { cur.push(w); const n = cur.reduce((s, x) => s + x.w.length + 1, 0), left = timed.length - 1 - i; if (/[.!?…]["”’)]?$/.test(w.w) || (n > 20 && /[,;:]$/.test(w.w)) || (n > 34 && left > 1)) flush(); }); flush();
  out.forEach((c, i) => { c.end = i + 1 < out.length ? out[i + 1].at : line.at + line.dur + 160; });
  return out;
}

const spokenFor = (say, v) => v?.dur || (say ? Math.max(900, say.split(/\s+/).length * 370) : 0);
// The whole film: segments that can each be drawn on their own, one after the other.
export function timeline(p) {
  const st = STYLES[p.brief.style] || STYLES.professional, s = p.script, out = [], shot = (p.scenes || []).filter((x) => x.take?.frames?.length); if (!s || !shot.length) return { dur: 0, segs: [], cues: [] };
  const card = (kind, c, least, lead) => { const said = spokenFor(c.say, c.voice); return { kind, id: kind, title: c.title || '', line: c.line || '', dur: Math.max(least, lead + said + (kind === 'close' ? 1300 : 320)), voice: c.say ? [{ at: lead, dur: said, file: c.voice?.file, gaps: c.voice?.gaps || [], text: c.say }] : [], clicks: [] }; };
  if (s.open) out.push({ ...card('open', s.open, 2400, 520), shot: shot.at(-1).id });
  s.scenes.forEach((sc, i) => { const scene = p.scenes[i]; if (scene?.take?.frames?.length && !scene.off) out.push(sceneOf(scene, sc, st)); });
  if (s.close) out.push({ ...card('close', s.close, 2600, 420), shot: shot.at(-1).id });
  let at = 0; for (const g of out) { g.at = at; g.enter = st.enter * 1000; at += g.dur; }
  const cues = out.flatMap((g) => g.voice.flatMap((v) => captions(v).map((c) => ({ at: g.at + c.at, end: g.at + c.end, words: c.words.map((w) => ({ w: w.w, at: g.at + w.at })) }))));
  return { dur: at, segs: out, cues, clicks: out.flatMap((g) => g.clicks.map((c) => g.at + c.at)), lines: out.flatMap((g) => g.voice.map((v) => ({ ...v, at: g.at + v.at }))) };
}

const stamp = (ms, sep = ',') => { const n = (x, l = 2) => String(Math.floor(x)).padStart(l, '0'); return `${n(ms / 36e5)}:${n((ms / 6e4) % 60)}:${n((ms / 1000) % 60)}${sep}${n(ms % 1000, 3)}`; };
export const srt = (tl) => tl.cues.map((c, i) => `${i + 1}\n${stamp(c.at)} --> ${stamp(c.end)}\n${c.words.map((w) => w.w).join(' ')}\n`).join('\n');
export const chapters = (tl) => tl.segs.filter((g) => g.kind !== 'close').map((g) => { const s = Math.floor(g.at / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ${g.kind === 'open' ? 'Intro' : g.title}`; }).join('\n');
