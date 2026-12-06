// Keep the screen on while a workout is running, so the phone doesn't
// auto-lock between sets.
//
// The Screen Wake Lock API works in Safari since 16.4, and in Home Screen web
// apps since iOS 18.4. The system drops the lock whenever the page is hidden
// (app switcher, lock button, Home Screen), so it has to be asked for again
// when the page comes back. iOS can refuse that re-request (NotAllowedError)
// until the next tap after a trip to the Home Screen, so a failed request is
// retried on the next pointerdown, which is a user gesture.

export const wakeLockSupported = (nav = globalThis.navigator) =>
  !!nav && 'wakeLock' in nav && typeof nav.wakeLock?.request === 'function';

/**
 * Start holding a screen wake lock. Returns a function that stops (and
 * releases the lock). Safe to call where the API is missing: it does nothing.
 * `env` is for tests; the defaults are the real browser globals.
 */
export function keepScreenAwake({ nav = globalThis.navigator, doc = globalThis.document } = {}) {
  if (!wakeLockSupported(nav) || !doc) return () => {};

  let sentinel = null;
  let pending = false;
  let stopped = false;

  const held = () => !!sentinel && !sentinel.released;

  const acquire = async () => {
    if (stopped || pending || held() || doc.visibilityState !== 'visible') return;
    pending = true;
    try {
      const s = await nav.wakeLock.request('screen');
      if (stopped) {
        s.release?.().catch?.(() => {});
        return;
      }
      sentinel = s;
      s.addEventListener?.('release', () => {
        if (sentinel === s) sentinel = null;
      });
    } catch {
      // Refused (hidden page, Low Power Mode, no gesture yet). The
      // visibilitychange and pointerdown listeners try again.
    } finally {
      pending = false;
    }
  };

  const onVisibility = () => {
    if (doc.visibilityState === 'visible') acquire();
  };

  doc.addEventListener('visibilitychange', onVisibility);
  // Cheap when the lock is held: acquire() returns at once.
  doc.addEventListener('pointerdown', acquire, { passive: true });
  acquire();

  return () => {
    stopped = true;
    doc.removeEventListener('visibilitychange', onVisibility);
    doc.removeEventListener('pointerdown', acquire);
    const s = sentinel;
    sentinel = null;
    if (s && !s.released) s.release?.().catch?.(() => {});
  };
}
