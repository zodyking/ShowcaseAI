// Stands in for OpenRouter when no account may be used: answers from a script, finds the buttons it was told to press on
// the real screen, and speaks in tones or with a local voice. script: { read, plan, scenes: { title: [steps] }, write }.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { writeWav } from '../../shared/wave.js';

const tone = (text) => { const rate = 24000, n = Math.round(rate * Math.max(0.6, text.length * 0.058)), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin((i / rate) * 2 * Math.PI * 180) * (0.55 + 0.45 * Math.sin((i / rate) * 24)); return Buffer.from(writeWav({ rate, channels: [d] })); };
const speech = (text) => { try { return execFileSync('espeak-ng', ['-v', 'en-us', '-s', '165', '--stdout', text], { maxBuffer: 5e7 }); } catch { return tone(text); } };

export async function brain(script, { voice = tone, port = 0 } = {}) {
  const asked = [], at = {};
  const answer = ({ messages }) => {
    const system = messages[0].content, last = messages.at(-1).content;
    if (/From a repo you work out/.test(system)) return script.read;
    if (/^You direct short product films/.test(system)) return script.plan;
    if (/^You operate an app/.test(system)) {
      const title = system.match(/Scene "(.+?)":/)[1], todo = script.scenes[title], i = (at[title] ??= 0); if (!todo || i >= todo.length) { at[title] = 0; return { steps: [], done: true }; }
      const s = { ...todo[i] }, find = (re) => { const m = last.split('\n').filter((l) => l.startsWith('[') && new RegExp(re).test(l)).at(0); return m ? +m.match(/\[(\d+)\]/)[1] : 0; };
      if (s.on) { s.ref = find(s.on); if (!s.ref) { if (s.maybe) { at[title]++; return answer({ messages }); } return { steps: [{ do: 'wait', seconds: 1, keep: false }] }; } } if (s.onto) s.to = find(s.onto); at[title]++; return { steps: [s], done: at[title] >= todo.length };
    }
    if (/^You write the narration/.test(system)) { const w = structuredClone(script.write), n = [...last.matchAll(/^SCENE \d+ "(.+?)"\n([\s\S]*?)(?=\n\nSCENE|\n\nWrite about)/gm)]; w.scenes = n.map((m) => { const steps = [...m[2].matchAll(/^ {2}step (\d+):/gm)].map((x) => +x[1]), lines = script.write.scenes[m[1]]; return { title: lines.title || m[1], beats: lines.beats.map(([from, say]) => ({ steps: steps.slice(from, from + 1), say })) }; }); return w; }
    if (/^You check narration/.test(system)) return { fixes: [] };
    if (/^You get web apps running/.test(system)) return script.fix;
    throw new Error(`nothing to say to: ${system.slice(0, 80)}`);
  };
  const server = createServer(async (req, res) => {
    const parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts)) : {}, json = (x, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (req.url.startsWith('/key')) return json({ data: {} });
    if (req.url.includes('output_modalities=speech')) return json({ data: [{ id: 'test/voice', name: 'Test voice', supported_voices: ['one'] }] });
    if (req.url.startsWith('/models')) return json({ data: [{ id: 'openai/gpt-6-sol', name: 'Test', created: 1 }] });
    if (req.url.startsWith('/audio/speech')) { asked.push(['speech', b.input]); res.writeHead(200, { 'content-type': 'audio/wav' }); return res.end(voice(b.input)); }
    try { const a = answer(b); asked.push(['chat', b.messages[0].content.slice(0, 40), a]); json({ choices: [{ message: { content: JSON.stringify(a) } }] }); } catch (e) { json({ error: { message: e.message } }, 400); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r)); return { url: `http://127.0.0.1:${server.address().port}`, asked, speech, close: () => server.close() };
}
brain.speech = speech; brain.tone = tone;
