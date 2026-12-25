// Plain sound maths. A sound is { rate, data: Float32Array }, one channel unless said otherwise.
export function readWav(buf) {
  const b = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), tag = (o) => String.fromCharCode(b.getUint8(o), b.getUint8(o + 1), b.getUint8(o + 2), b.getUint8(o + 3));
  if (buf.byteLength < 44 || tag(0) !== 'RIFF') throw new Error('Not a WAV file');
  let rate = 24000, ch = 1, bits = 16, float = false;
  for (let o = 12; o + 8 <= buf.byteLength;) {
    const id = tag(o), len = b.getUint32(o + 4, true), at = o + 8;
    if (id === 'fmt ') { const f = b.getUint16(at, true); float = f === 3 || (f === 0xfffe && b.getUint16(at + 24, true) === 3); ch = b.getUint16(at + 2, true); rate = b.getUint32(at + 4, true); bits = b.getUint16(at + 14, true); }
    if (id === 'data') {
      const step = (bits / 8) * ch, n = Math.floor(Math.min(len, buf.byteLength - at) / step), out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let c = 0; c < ch; c++) { const p = at + i * step + (c * bits) / 8; s += float ? b.getFloat32(p, true) : bits === 16 ? b.getInt16(p, true) / 32768 : bits === 24 ? (b.getUint8(p) | (b.getUint8(p + 1) << 8) | (b.getInt8(p + 2) << 16)) / 8388608 : b.getInt32(p, true) / 2147483648; }
        out[i] = s / ch;
      }
      return { rate, data: out };
    }
    o = at + len + (len & 1);
  }
  throw new Error('Not a WAV file');
}

// data: one Float32Array per channel.
export function writeWav({ rate, channels }) {
  const n = channels[0].length, ch = channels.length, out = new Uint8Array(44 + n * 2 * ch), b = new DataView(out.buffer), put = (o, s) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); b.setUint32(4, 36 + n * 2 * ch, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, ch, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2 * ch, true); b.setUint16(32, 2 * ch, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, n * 2 * ch, true);
  const pcm = new Int16Array(out.buffer, 44);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) pcm[i * ch + c] = Math.max(-1, Math.min(1, channels[c][i])) * 32767;
  return out;
}

export const fromPcm16 = (buf, rate) => { const n = buf.byteLength >> 1, v = new DataView(buf.buffer, buf.byteOffset, n * 2), data = new Float32Array(n); for (let i = 0; i < n; i++) data[i] = v.getInt16(i * 2, true) / 32768; return { rate, data }; };

// Cuts the silence before the first and after the last word, and brings every line to the same loudness.
export function tidy({ rate, data }, loud = 0.1) {
  const win = Math.round(rate * 0.01), level = [];
  for (let i = 0; i < data.length; i += win) { let s = 0; const end = Math.min(data.length, i + win); for (let j = i; j < end; j++) s += data[j] ** 2; level.push(Math.sqrt(s / (end - i))); }
  const top = Math.max(...level, 1e-6), floor = top * 0.03;
  let a = level.findIndex((x) => x > floor), z = level.findLastIndex((x) => x > floor);
  if (a < 0) return { rate, data };
  a = Math.max(0, a - 3) * win; z = Math.min(data.length, (z + 9) * win);
  const out = data.slice(a, z), said = level.filter((x) => x > top * 0.12), rms = Math.sqrt(said.reduce((s, x) => s + x * x, 0) / said.length);
  let gain = loud / rms, peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x));
  gain = Math.min(gain, 0.95 / peak);
  const fade = Math.min(win, out.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / fade, (out.length - 1 - i) / fade);
  return { rate, data: out };
}

export function resample({ rate, data }, to) {
  if (rate === to) return data;
  const n = Math.floor((data.length * to) / rate), out = new Float32Array(n), k = rate / to;
  // Cubic between four neighbours: speech at 24 kHz has nothing near the edge that would need more.
  for (let i = 0; i < n; i++) {
    const p = i * k, j = Math.floor(p), f = p - j, a = data[j - 1] ?? data[0], b = data[j], c = data[j + 1] ?? b, d = data[j + 2] ?? c;
    out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  return out;
}

// Where the speaker pauses, as [start, end] in seconds. Captions change there.
export function pauses({ rate, data }, least = 0.12) {
  const win = Math.round(rate * 0.01), out = []; let top = 0; const level = [];
  for (let i = 0; i < data.length; i += win) { let s = 0; const end = Math.min(data.length, i + win); for (let j = i; j < end; j++) s += data[j] ** 2; const r = Math.sqrt(s / (end - i)); level.push(r); top = Math.max(top, r); }
  let from = -1;
  level.forEach((r, i) => { if (r < top * 0.05) { if (from < 0) from = i; } else { if (from > 0 && (i - from) * 0.01 >= least) out.push([from * 0.01, i * 0.01]); from = -1; } });
  return out;
}
