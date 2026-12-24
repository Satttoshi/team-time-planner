'use client';

import { useEffect, useRef, useCallback } from 'react';
import { usePresence } from './usePresence';

interface UsePollingOptions {
  interval?: number;
  enabled?: boolean;
}

/**
 * Runs `callback` at once and then on every interval, but only while someone
 * is looking at the page (`usePresence`). Every poll keeps the database
 * compute awake, and Neon's free plan pays per awake hour: a forgotten tab
 * must not poll. Coming back polls immediately.
 */
export function usePolling(
  callback: () => Promise<void> | void,
  { interval = 5000, enabled = true }: UsePollingOptions = {}
) {
  const isPresent = usePresence();
  const isPolling = enabled && isPresent;
  const savedCallback = useRef(callback);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Remember the latest callback
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  const startPolling = useCallback(() => {
    const tick = async () => {
      try {
        await savedCallback.current();
      } catch (error) {
        console.error('Polling error:', error);
      }
    };

    if (isPolling) {
      tick().catch(console.error); // Run immediately
      intervalRef.current = setInterval(tick, interval);
    }
  }, [interval, isPolling]);

  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isPolling) {
      startPolling();
    } else {
      stopPolling();
    }

    return stopPolling;
  }, [startPolling, stopPolling, isPolling]);

  return { startPolling, stopPolling };
}
