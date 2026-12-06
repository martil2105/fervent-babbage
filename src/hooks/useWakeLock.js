import { useEffect } from 'react';
import { keepScreenAwake } from '../utils/wakeLock';

// Hold a screen wake lock for as long as `active` is true. Mounted at the
// app root, so it holds whichever tab is open during a workout.
export function useWakeLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    return keepScreenAwake();
  }, [active]);
}
