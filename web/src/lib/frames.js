// Footage, frame by frame, with the ones in use kept ready. get() never waits: while a frame is still coming it hands
// back the nearest one that is there, so the preview never blinks.
export function frames(project, keep = 40, width = 0) {
  const have = new Map(), coming = new Map(), key = (id, n) => `${id}/${n}`, last = new Map();
  const load = (id, n) => {
    const k = key(id, n); if (have.has(k)) return Promise.resolve(have.get(k)); if (coming.has(k)) return coming.get(k);
    const p = fetch(`/media/${project}/take/${id}/${n}.jpg?v=1`).then((r) => { if (!r.ok) throw new Error('missing'); return r.blob(); }).then((b) => (width ? createImageBitmap(b, { resizeWidth: width, resizeQuality: 'medium' }) : createImageBitmap(b))).then((b) => { have.set(k, b); for (const old of [...have.keys()].slice(0, Math.max(0, have.size - keep))) { if (old !== k && ![...last.values()].includes(old)) { have.get(old).close(); have.delete(old); } } return b; }).finally(() => coming.delete(k));
    p.catch(() => {}); coming.set(k, p); return p;
  };
  return {
    wait: load, clear: () => { for (const b of have.values()) b.close(); have.clear(); last.clear(); },
    ready: (id, n) => have.has(key(id, n)),
    get: (id, n) => { const k = key(id, n), b = have.get(k); if (b) { have.delete(k); have.set(k, b); last.set(id, k); return b; } load(id, n); return have.get(last.get(id)) || null; },
  };
}
