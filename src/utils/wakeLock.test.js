import { describe, it, expect, vi } from 'vitest';
import { keepScreenAwake, wakeLockSupported } from './wakeLock';

// A minimal document: visibility plus add/removeEventListener.
const makeDoc = (visibilityState = 'visible') => {
  const listeners = {};
  return {
    visibilityState,
    addEventListener: (type, fn) => { (listeners[type] ||= new Set()).add(fn); },
    removeEventListener: (type, fn) => { listeners[type]?.delete(fn); },
    fire: (type) => Promise.all([...(listeners[type] || [])].map((fn) => fn())),
    count: (type) => listeners[type]?.size || 0
  };
};

const makeSentinel = () => {
  const onRelease = [];
  const s = {
    released: false,
    release: vi.fn(async () => {
      s.released = true;
      onRelease.forEach((fn) => fn());
    }),
    addEventListener: (type, fn) => { if (type === 'release') onRelease.push(fn); },
    // The system dropping the lock (page hidden)
    drop: () => { s.released = true; onRelease.forEach((fn) => fn()); }
  };
  return s;
};

const makeNav = (impl) => ({ wakeLock: { request: vi.fn(impl) } });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('wakeLockSupported', () => {
  it('is false without the API', () => {
    expect(wakeLockSupported({})).toBe(false);
    expect(wakeLockSupported(undefined)).toBe(false);
  });
  it('is true with navigator.wakeLock.request', () => {
    expect(wakeLockSupported(makeNav(async () => makeSentinel()))).toBe(true);
  });
});

describe('keepScreenAwake', () => {
  it('does nothing (and stops cleanly) where the API is missing', () => {
    const doc = makeDoc();
    const stop = keepScreenAwake({ nav: {}, doc });
    expect(doc.count('visibilitychange')).toBe(0);
    expect(() => stop()).not.toThrow();
  });

  it('requests a screen lock straight away and releases it on stop', async () => {
    const s = makeSentinel();
    const nav = makeNav(async () => s);
    const doc = makeDoc();
    const stop = keepScreenAwake({ nav, doc });
    await flush();
    expect(nav.wakeLock.request).toHaveBeenCalledWith('screen');
    stop();
    expect(s.release).toHaveBeenCalled();
    expect(doc.count('visibilitychange')).toBe(0);
    expect(doc.count('pointerdown')).toBe(0);
  });

  it('asks again when the page becomes visible after the system dropped the lock', async () => {
    const first = makeSentinel();
    const second = makeSentinel();
    const nav = makeNav(vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second));
    const doc = makeDoc();
    keepScreenAwake({ nav, doc });
    await flush();
    first.drop();
    doc.visibilityState = 'hidden';
    await doc.fire('visibilitychange');
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(1);
    doc.visibilityState = 'visible';
    await doc.fire('visibilitychange');
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it('retries on the next tap when a request is refused', async () => {
    const s = makeSentinel();
    const nav = makeNav(vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))
      .mockResolvedValueOnce(s));
    const doc = makeDoc();
    keepScreenAwake({ nav, doc });
    await flush();
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(1);
    await doc.fire('pointerdown');
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(2);
    // Held now: further taps don't ask again
    await doc.fire('pointerdown');
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("doesn't ask while hidden", async () => {
    const nav = makeNav(async () => makeSentinel());
    keepScreenAwake({ nav, doc: makeDoc('hidden') });
    await flush();
    expect(nav.wakeLock.request).not.toHaveBeenCalled();
  });

  it('releases a lock that arrives after stop', async () => {
    const s = makeSentinel();
    let resolve;
    const nav = makeNav(() => new Promise((r) => { resolve = r; }));
    const stop = keepScreenAwake({ nav, doc: makeDoc() });
    stop();
    resolve(s);
    await flush();
    expect(s.release).toHaveBeenCalled();
  });
});
