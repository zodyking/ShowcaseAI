// Everything a person can choose about a video, in one place: the app draws it, the AI reads it, the editor obeys it.
export const STYLES = {
  professional: {
    name: 'Professional', line: 'Calm, precise, product-led',
    voice: 'A senior product presenter. Calm, exact, warm. Short declarative sentences. No hype.',
    zoom: 1.7, pace: 1, enter: 0.6, title: 'rise',
  },
  youtube: {
    name: 'YouTube', line: 'Upbeat host, quick cuts',
    voice: 'A software YouTuber who has really used this. Conversational and quick, talks to one viewer as "you". Real opinions tied to what is on screen. Never says "hey guys", never asks to like or subscribe.',
    zoom: 2, pace: 1.12, enter: 0.42, title: 'punch',
  },
  launch: {
    name: 'Launch trailer', line: 'Few words, big moments',
    voice: 'A launch film. Very few words. One idea per line, most lines under nine words. Let the picture do the work.',
    zoom: 2.1, pace: 1.18, enter: 0.38, title: 'wide',
  },
  tutorial: {
    name: 'Tutorial', line: 'Step by step, unhurried',
    voice: 'A patient teacher. Says where to click and what happens, in order. Names controls by the exact words on screen.',
    zoom: 1.8, pace: 0.94, enter: 0.6, title: 'rise',
  },
};
export const LENGTHS = { 30: '30 sec', 60: '1 min', 120: '2 min', 300: '5 min' };
export const SIZES = { 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] };
export const RATES = [30, 60];

export const DEFAULTS = {
  context: '', audience: '', must: '', signin: '',
  style: 'professional', length: 60, size: 1080, fps: 60, captions: true, clicks: true,
  ask: true, // stop for a yes before running the app and before filming
};

export function cleanBrief(b = {}) {
  const text = (v, n) => String(v ?? '').slice(0, n), out = { ...DEFAULTS };
  for (const [k, n] of [['context', 8000], ['audience', 400], ['must', 2000], ['signin', 1000]]) if (b[k] != null) out[k] = text(b[k], n);
  if (STYLES[b.style]) out.style = b.style;
  if (LENGTHS[b.length]) out.length = +b.length;
  if (SIZES[b.size]) out.size = +b.size;
  if (RATES.includes(+b.fps)) out.fps = +b.fps;
  for (const k of ['captions', 'clicks', 'ask']) if (typeof b[k] === 'boolean') out[k] = b[k];
  return out;
}

// How many scenes fit, and how many words may be said over them.
export const scenesFor = (sec) => (sec <= 30 ? 3 : sec <= 60 ? 4 : sec <= 120 ? 6 : 11);
export const wordsFor = (sec, style = 'professional') => Math.round(sec * (style === 'launch' ? 1.3 : style === 'tutorial' ? 2.1 : 2.3));

// The road from an address to a film, in the words the app shows.
export const STAGES = [
  ['read', 'Read'], ['start', 'Start'], ['plan', 'Plan'], ['shoot', 'Film'], ['write', 'Write'], ['voice', 'Voice'], ['check', 'Check'], ['render', 'Render'],
];

const K = (id, name, note) => ({ id: `kokoro:${id}`, name, note, model: 'kokoro' });
const Q = (id, name, note) => ({ id: `qwen_custom_voice:${id}`, name, note, model: 'qwen-custom-voice-1.7B' });
export const VOICES = [
  K('am_michael', 'Michael', 'American man'), K('af_heart', 'Heart', 'American woman'), K('bm_george', 'George', 'British man'), K('bf_emma', 'Emma', 'British woman'),
  K('am_fenrir', 'Fenrir', 'American man'), K('af_bella', 'Bella', 'American woman'), K('am_puck', 'Puck', 'American man'), K('af_nicole', 'Nicole', 'American woman, soft'),
  K('bm_fable', 'Fable', 'British man'), K('bf_isabella', 'Isabella', 'British woman'), K('am_onyx', 'Onyx', 'American man, deep'), K('af_sarah', 'Sarah', 'American woman'),
  Q('Ryan', 'Ryan', 'Expressive man, slower to make'), Q('Aiden', 'Aiden', 'Sunny American man, slower to make'),
];
