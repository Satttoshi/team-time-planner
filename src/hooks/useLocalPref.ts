'use client';

import { useCallback, useSyncExternalStore } from 'react';

const CHANGE_EVENT = 'local-pref-change';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // storage can be blocked (private mode); the pref then lives nowhere
    return null;
  }
}

/**
 * A per-device preference kept in localStorage ("who am I", "which side on
 * top"). Renders `null` on the server and during hydration, then the stored
 * value, and stays in sync across tabs.
 */
export function useLocalPref(
  key: string
): [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null
  );

  const setValue = useCallback(
    (next: string | null) => {
      try {
        if (next === null) {
          window.localStorage.removeItem(key);
        } else {
          window.localStorage.setItem(key, next);
        }
      } catch {
        // ignore: see read()
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [key]
  );

  return [value, setValue];
}
