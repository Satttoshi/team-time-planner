'use client';

import { useEffect, useState } from 'react';

/** Without any input for this long, a visible tab counts as unattended. */
export const IDLE_AFTER_MS = 3 * 60 * 1000;

const ACTIVITY_EVENTS = [
  'pointermove',
  'pointerdown',
  'keydown',
  'wheel',
  'touchstart',
  'focus',
] as const;

/**
 * True while someone is looking at the page: the tab is visible and there was
 * input within the last `idleAfter` ms. Any input, or coming back to the tab,
 * makes it true again at once.
 */
export function usePresence(idleAfter: number = IDLE_AFTER_MS): boolean {
  const [isPresent, setIsPresent] = useState(true);

  useEffect(() => {
    const isHidden = () => document.visibilityState === 'hidden';
    const leave = () => setIsPresent(false);
    // a tab opened in the background is unattended from the start
    let timer = setTimeout(leave, isHidden() ? 0 : idleAfter);

    const stay = () => {
      if (isHidden()) return;
      clearTimeout(timer);
      timer = setTimeout(leave, idleAfter);
      setIsPresent(true);
    };
    const onVisibilityChange = () => {
      if (isHidden()) {
        clearTimeout(timer);
        leave();
      } else {
        stay();
      }
    };

    // capture: also see events that a drag or swipe handler stops
    const options = { capture: true, passive: true };
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, stay, options);
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimeout(timer);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, stay, options);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [idleAfter]);

  return isPresent;
}
