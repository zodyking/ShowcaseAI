// FFmpeg packs the finished pictures and sound into a video file. The portable app brings its own copy.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const win = process.platform === 'win32', near = fileURLToPath(new URL(`../runtime/ffmpeg${win ? '.exe' : ''}`, import.meta.url));
export const FFMPEG = process.env.SHOWCASE_FFMPEG || (existsSync(near) ? near : 'ffmpeg');

export function start(args, { signal } = {}) {
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], signal }); let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-1500); }); p.stdin.on('error', () => {});
  const done = new Promise((ok, no) => { p.on('error', (e) => no(e.code === 'ENOENT' ? new Error('FFmpeg is missing. Install it, or use the ShowcaseAI app, which brings it.') : e)); p.on('close', (c) => (c === 0 ? ok() : no(new Error(`FFmpeg: ${err.trim().split('\n').pop() || `stopped (${c})`}`)))); });
  done.catch(() => {}); return { p, done };
}
export async function ffmpeg(args, o) { const { p, done } = start(args, o); p.stdin.end(); p.stdout.resume(); await done; }
// Any sound file as { rate, data } with one channel.
export async function decode(buf, rate = 48000) {
  const { p, done } = start(['-i', 'pipe:0', '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1']), parts = []; p.stdout.on('data', (d) => parts.push(d)); p.stdin.end(buf); await done;
  const b = Buffer.concat(parts), out = new Float32Array(b.length >> 2); for (let i = 0; i < out.length; i++) out[i] = b.readFloatLE(i * 4); return { rate, data: out };
}
