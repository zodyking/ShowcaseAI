// A small film of a small page through the whole road: server, hidden browser, editing, voice and render.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { studio } from './help/film.mjs';

const site = fileURLToPath(new URL('./site', import.meta.url));
const script = {
  read: { name: 'Tidy', tagline: 'A list that stays short', what: 'Tidy is a to-do list. It is for people with full days.', web: true, run: { start: 'static' }, features: [] },
  plan: { name: 'Tidy', tagline: 'A list that stays short', scenes: [{ title: 'Add a task', goal: 'Type a task and add it.' }, { title: 'A key', goal: 'Show the key.' }] },
  scenes: { 'Add a task': [{ do: 'type', on: 'textbox', text: 'Call the baker', enter: true, label: 'Write a task' }, { do: 'hover', on: 'button "Add', label: 'Look at the button' }], 'A key': [{ do: 'click', on: 'button "Show key', label: 'Show the key' }] },
  write: { open: { title: 'Tidy', line: 'A list that stays short', say: 'This is Tidy.' }, close: { line: 'Start short', say: 'It is free.' }, scenes: { 'Add a task': { beats: [[0, 'Type it and press Enter.']] }, 'A key': { beats: [[0, 'Keys are blurred.']] } } },
};
test('from a folder to a film', { timeout: 280e3 }, async () => {
  const s = await studio(script); try {
    assert.equal((await fetch(`${s.base}/api/state`)).status, 401); assert.equal((await fetch(`${s.base}/api/state`, { headers: { 'x-showcase': 'test', origin: 'https://evil.example' } })).status, 403);
    await s.call('/api/voice', 'PUT', { provider: 'openrouter', model: 'test/voice', voice: 'one' });
    let p = await s.call('/api/projects', 'POST', { source: site, brief: { length: 30, fps: 30, ask: true } }); const at = `/api/projects/${p.id}`;
    p = await s.until(p.id); assert.equal(p.state, 'ask', p.error?.text); assert.equal(p.ask.what, 'run'); await assert.rejects(s.call(`${at}/go`, 'POST', { from: 'nowhere' }));
    await s.call(`${at}/go`, 'POST', { from: 'start', run: p.app.run }); p = await s.until(p.id); assert.equal(p.ask?.what, 'plan', p.error?.text);
    await s.call(`${at}/go`, 'POST', { from: 'shoot', scenes: p.scenes }); p = await s.until(p.id); assert.equal(p.state, 'done', p.error?.text);

    assert.deepEqual(p.scenes.map((x) => x.stuck), ['', '']); assert.ok(p.scenes[0].steps[0].shown.some((x) => /Call the baker/.test(x))); assert.deepEqual(p.app.colors.accent, [36, 86, 230]);
    assert.ok(!JSON.stringify(s.brain.asked).includes('abcdefghijklmnop') && !JSON.stringify(p).includes('abcdefghijklmnop'), 'a key on screen reaches neither the AI nor the project');
    assert.ok(p.fresh && existsSync(p.film.file) && existsSync(p.film.file.replace('.mp4', '.srt')));
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', p.film.file])).streams, v = probe.find((x) => x.codec_type === 'video'), a = probe.find((x) => x.codec_type === 'audio'); assert.deepEqual([v.width, v.height, v.r_frame_rate, v.pix_fmt], [1920, 1080, '30/1', 'yuv420p']); assert.ok(Math.abs(v.duration * 1000 - p.film.dur) < 50 && Math.abs(v.duration - a.duration) < 0.1);

    // A changed line costs one recording and only the segments it touches.
    const spoken = () => s.brain.asked.filter((x) => x[0] === 'speech').length, before = spoken(), parts = () => readdirSync(join(s.home, 'docs', 'Projects', p.id, 'render')).filter((f) => /^[0-9a-f]{20}\.mp4$/.test(f)), was = parts();
    p = await s.call(`${at}/line`, 'PUT', { at: '1.0', say: 'Anything that looks like a key is blurred.' }); assert.equal(p.fresh, false); await assert.rejects(s.call(`${at}/line`, 'PUT', { at: '1.0', say: ' ' }));
    await s.call(`${at}/go`, 'POST', { from: 'voice' }); p = await s.until(p.id); assert.equal(p.state, 'done', p.error?.text); assert.equal(spoken(), before + 1); assert.ok(parts().filter((f) => was.includes(f)).length >= 2);
    // One scene filmed again, with a note, leaves the other alone.
    const [one, two] = p.scenes.map((x) => x.take.id); await s.call(`${at}/scene/${p.scenes[0].id}/again`, 'POST', { note: 'Slower' }); p = await s.until(p.id); assert.equal(p.error, null); assert.notEqual(p.scenes[0].take.id, one); assert.equal(p.scenes[1].take.id, two);
    p = await s.call(`${at}/scene/${p.scenes[0].id}`, 'PUT', { off: true }); await assert.rejects(s.call(`${at}/scene/${p.scenes[1].id}`, 'PUT', { off: true })); assert.match(readFileSync(p.film.file.replace('.mp4', '.srt'), 'utf8'), /This is Tidy/);
    // Asked for while another one is being made: it starts when that one is done.
    await s.call(`${at}/go`, 'POST', { from: 'check' }); const q = await s.call('/api/projects', 'POST', { source: site, brief: { ask: true } }); assert.equal(q.state, 'new'); await s.until(p.id); assert.equal((await s.until(q.id)).ask?.what, 'run'); p = await s.call(at);
    await s.call(at, 'DELETE'); await assert.rejects(s.call(at)); assert.ok(existsSync(p.film.file), 'the finished film is kept');
  } finally { await s.close(); }
});
