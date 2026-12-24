import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { IDLE_AFTER_MS, usePresence } from './usePresence';

let visibility: DocumentVisibilityState;

const setVisibility = (state: DocumentVisibilityState) =>
  act(() => {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
  });

const input = (type: string, target: EventTarget = window) =>
  act(() => {
    target.dispatchEvent(new Event(type, { bubbles: true }));
  });

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('usePresence', () => {
  it('ends after the idle time and returns with the next input', async () => {
    const { result } = renderHook(() => usePresence());

    await wait(IDLE_AFTER_MS - 1);
    expect(result.current).toBe(true);
    await wait(1);
    expect(result.current).toBe(false);

    input('keydown');
    expect(result.current).toBe(true);
  });

  it.each(['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'])(
    'is extended by %s',
    async type => {
      const { result } = renderHook(() => usePresence());

      await wait(IDLE_AFTER_MS - 1000);
      input(type);
      await wait(IDLE_AFTER_MS - 1000);

      expect(result.current).toBe(true);
    }
  );

  it('notices input that a component keeps to itself', async () => {
    const { result } = renderHook(() => usePresence());
    const drag = document.body.appendChild(document.createElement('div'));
    drag.addEventListener('pointermove', event => event.stopPropagation());
    await wait(IDLE_AFTER_MS);

    input('pointermove', drag);

    expect(result.current).toBe(true);
    drag.remove();
  });

  it('ends at once when the tab is hidden and returns when it is shown', async () => {
    const { result } = renderHook(() => usePresence());

    setVisibility('hidden');
    expect(result.current).toBe(false);

    // events in a hidden tab do not count as someone looking at it
    input('focus');
    expect(result.current).toBe(false);

    setVisibility('visible');
    expect(result.current).toBe(true);
    await wait(IDLE_AFTER_MS);
    expect(result.current).toBe(false);
  });

  it('ends right away for a tab opened in the background', async () => {
    visibility = 'hidden';
    const { result } = renderHook(() => usePresence());

    await wait(0);

    expect(result.current).toBe(false);
  });

  it('stops listening after unmount', async () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => usePresence());

    unmount();

    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledWith(
      'pointermove',
      expect.any(Function),
      expect.objectContaining({ capture: true })
    );
  });
});
