// One way to ask for structured thinking, whichever account is connected. ChatGPT sign-in takes text only, so nothing
// here may depend on pictures, tools or a reply format: every answer is JSON read out of plain text, checked, and asked
// for again when it does not fit.
import * as chatgpt from './chatgpt.mjs';
import * as openrouter from './openrouter.mjs';
import { Settings } from '../store.mjs';

// Newest of a family, so a new release is used the day it is listed. "deep" plans and writes, "quick" operates the app.
const FAMILIES = {
  deep: [/^(openai\/)?gpt-[\d.]+-sol$/, /^(openai\/)?gpt-[\d.]+-terra$/, /^(openai\/)?gpt-[\d.]+$/, /^anthropic\/claude-sonnet-[\d.-]+$/, /^google\/gemini-[\d.]+-pro/],
  quick: [/^(openai\/)?gpt-[\d.]+-terra$/, /^(openai\/)?gpt-[\d.]+-luna$/, /^(openai\/)?gpt-[\d.]+-mini$/, /^(openai\/)?gpt-[\d.]+$/, /^google\/gemini-[\d.]+-flash$/],
};
const num = (id) => id.match(/[\d.]+/)?.[0].split('.').map(Number) || [0];
const newer = (a, b) => (b.created || 0) - (a.created || 0) || num(b.id)[0] - num(a.id)[0] || (num(b.id)[1] || 0) - (num(a.id)[1] || 0);
export const choose = (list, kind) => { for (const re of FAMILIES[kind]) { const m = list.filter((x) => re.test(x.id)).sort(newer)[0]; if (m) return m; } return list[0]; };

export async function connections() {
  const s = await chatgpt.session();
  return { chatgpt: { on: s.status === 'connected' && s.sharing !== false, status: s.status, who: s.identity?.email || s.identity?.name || '' }, openrouter: { on: !!openrouter.keyOf() } };
}
async function route(kind) {
  const c = await connections(), want = Settings.get('brain', {}), order = want.provider ? [want.provider] : ['chatgpt', 'openrouter'];
  for (const id of [...order, 'chatgpt', 'openrouter']) {
    if (!c[id]?.on) continue;
    const list = id === 'chatgpt' ? (await chatgpt.models()).map((m) => ({ id: m.slug, name: m.displayName })) : await openrouter.models();
    const m = (want.provider === id && list.find((x) => x.id === want.model)) || choose(list, kind);
    if (m) return { id, model: m.id, thinks: m.thinks };
  }
  throw Object.assign(new Error('Connect ChatGPT or OpenRouter first.'), { status: 412, code: 'no_brain' });
}

async function ask1({ id, model, thinks }, { system, messages, signal, room }) {
  if (id === 'chatgpt') return (await chatgpt.respond({ model, instructions: system, input: messages, signal })).text;
  const r = await openrouter.call('/chat/completions', { signal, json: { model, max_tokens: room + (thinks ? 8000 : 0), ...(thinks ? { reasoning: { effort: 'low' } } : {}), messages: [{ role: 'system', content: system }, ...messages] } });
  return r.choices?.[0]?.message?.content || '';
}

export function readJson(text) {
  const s = String(text).replace(/^[\s\S]*?```(?:json)?\s*(?=[[{])/, '').trim();
  for (const from of [s.indexOf('{')]) {
    if (from < 0) break;
    // The first whole object, whatever is written around it.
    for (let i = from, deep = 0, str = false; i < s.length; i++) {
      const c = s[i];
      if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '{') deep++; else if (c === '}' && !--deep) return JSON.parse(s.slice(from, i + 1));
    }
  }
  throw new Error('no JSON');
}

const pause = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });

// check(answer) returns the cleaned answer, or throws with words the model can act on.
export async function think({ kind = 'deep', system, messages, check = (x) => x, signal, room = 6000 }) {
  if (typeof messages === 'string') messages = [{ role: 'user', content: messages }];
  const talk = [...messages], rules = `${system}\n\nReply with one JSON object and nothing else.`;
  let rt = await route(kind), last;
  for (let i = 0; i < 4; i++) {
    signal?.throwIfAborted();
    let text;
    try { text = await ask1(rt, { system: rules, messages: talk, signal, room }); }
    catch (e) {
      signal?.throwIfAborted(); last = e;
      // The plan is used up for now: the other account carries on when there is one.
      if (rt.id === 'chatgpt' && (e.status === 429 || /usage_limit/.test(e.code || '')) && openrouter.keyOf()) { const m = choose(await openrouter.models(), kind); rt = { id: 'openrouter', model: m.id, thinks: m.thinks }; continue; }
      if (e.status && e.status < 500 && e.status !== 429 && e.status !== 408) throw e;
      await pause(1500 * 2 ** i, signal); continue;
    }
    try { return check(readJson(text)); }
    catch (e) { last = new Error(`The AI's answer could not be used: ${e.message}`); talk.push({ role: 'assistant', content: text.slice(0, 6000) || '(empty)' }, { role: 'user', content: `That can't be used: ${e.message}. Send the whole corrected JSON object.` }); }
  }
  throw last;
}
