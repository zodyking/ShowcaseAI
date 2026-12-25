// Plays the film straight from the editing table: the same drawing code as the render, with the narrator in step.
import { STYLES } from '../../../shared/options.js';
import { timeline } from '../../../shared/timeline.js';
import { draw, filmOf, needs } from '../../../shared/compose.js';
import { frames } from './frames.js';

export class Player {
  constructor(canvas, id) { this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false }); this.id = id; this.pic = frames(id, 60, 1440); this.T = 0; this.playing = false; this.sounds = new Map(); this.live = []; this.on = () => {}; this.loop = this.loop.bind(this); Promise.all([480, 560, 600, 680, 740, 780].map((w) => document.fonts.load(`${w} 40px "Archivo Variable"`))).then(() => { this.dirty = true; }); this.raf = requestAnimationFrame(this.loop); }
  use(p) { const at = this.playing; if (at) this.pause(); this.tl = timeline(p); this.film = filmOf(p, this.tl, STYLES); this.clicks = p.brief.clicks; this.T = Math.min(this.T, Math.max(0, this.tl.dur - 1)); this.dirty = true; for (const l of this.tl.lines || []) if (l.file) this.load(l.file).catch(() => {}); if (at) this.play(); }
  close() { cancelAnimationFrame(this.raf); this.gone = true; this.quiet(); this.pic.clear(); this.ctx?.close(); }
  load(f) { this.ctx ||= new AudioContext(); if (!this.sounds.has(f)) { const p = fetch(`/media/${this.id}/voice/${f}`).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)); p.catch(() => this.sounds.delete(f)); this.sounds.set(f, p); } return this.sounds.get(f); }
  quiet() { for (const n of this.live) try { n.stop(); } catch {} this.live = []; }
  async play() {
    if (!this.tl?.dur) return; if (this.T >= this.tl.dur - 30) this.T = 0; this.ctx ||= new AudioContext(); const run = (this.run = {}); await this.ctx.resume(); const lines = (this.tl.lines || []).filter((l) => l.file && l.at + l.dur > this.T), bufs = await Promise.all(lines.map((l) => this.load(l.file).catch(() => null))); if (this.run !== run || this.gone) return;
    this.t0 = this.ctx.currentTime + 0.06 - this.T / 1000; this.playing = true; this.on();
    lines.forEach((l, i) => { if (!bufs[i]) return; const n = this.ctx.createBufferSource(); n.buffer = bufs[i]; n.connect(this.ctx.destination); const at = this.t0 + l.at / 1000, late = Math.max(0, this.ctx.currentTime - at); n.start(Math.max(at, this.ctx.currentTime), late); this.live.push(n); });
    if (this.clicks) for (const at of this.tl.clicks) if (at > this.T) this.tick(this.t0 + at / 1000);
  }
  tick(at) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = 2100; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.05, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0004, at + 0.03); o.connect(g).connect(this.ctx.destination); o.start(at); o.stop(at + 0.04); this.live.push(o); }
  pause() { this.run = null; this.quiet(); this.playing = false; this.dirty = true; this.on(); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  seek(T) { const was = this.playing; if (was) this.pause(); this.T = Math.max(0, Math.min(T, (this.tl?.dur || 1) - 1)); this.dirty = true; this.on(); if (was) this.play(); }
  loop() {
    if (this.gone) return; this.raf = requestAnimationFrame(this.loop); if (!this.film?.tl.segs.length) return;
    if (this.playing) { this.T = Math.max(0, (this.ctx.currentTime - this.t0) * 1000); if (this.T >= this.tl.dur) { this.T = this.tl.dur - 1; this.pause(); } }
    const T = this.T || this.playing ? this.T : Math.min(1900, this.tl.segs[0].dur - 400); // before the first play, a still in which the title has landed
    const want = needs(this.film, T), missing = want.some(([id, n]) => !this.pic.ready(id, n)); if (!this.playing && !this.dirty && !this.waiting) return;
    this.waiting = missing; this.dirty = false; draw(this.c, this.cv.width, this.cv.height, this.film, T, this.pic.get);
    if (this.playing) for (let k = 1; k <= 12; k++) for (const [id, n] of needs(this.film, this.T + k * 34)) if (!this.pic.ready(id, n)) this.pic.wait(id, n);
    this.on();
  }
}
