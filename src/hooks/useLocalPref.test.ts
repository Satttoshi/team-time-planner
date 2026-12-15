import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLocalPref } from './useLocalPref';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useLocalPref', () => {
  it('is null until something is stored', () => {
    const { result } = renderHook(() => useLocalPref('pref'));
    expect(result.current[0]).toBeNull();
  });

  it('reads a value that is already stored', () => {
    window.localStorage.setItem('pref', 'dimi');
    const { result } = renderHook(() => useLocalPref('pref'));
    expect(result.current[0]).toBe('dimi');
  });

  it('stores a value and removes it again when set to null', () => {
    const { result } = renderHook(() => useLocalPref('pref'));

    act(() => result.current[1]('Yush'));
    expect(result.current[0]).toBe('Yush');
    expect(window.localStorage.getItem('pref')).toBe('Yush');

    act(() => result.current[1](null));
    expect(result.current[0]).toBeNull();
    expect(window.localStorage.getItem('pref')).toBeNull();
  });

  it('keeps every component using the same key in sync', () => {
    const first = renderHook(() => useLocalPref('pref'));
    const second = renderHook(() => useLocalPref('pref'));
    const other = renderHook(() => useLocalPref('other'));

    act(() => first.result.current[1]('Toby'));

    expect(second.result.current[0]).toBe('Toby');
    expect(other.result.current[0]).toBeNull();
  });

  it('picks up a change made in another tab (storage event)', () => {
    const { result } = renderHook(() => useLocalPref('pref'));

    act(() => {
      window.localStorage.setItem('pref', 'CT');
      window.dispatchEvent(new StorageEvent('storage', { key: 'pref' }));
    });

    expect(result.current[0]).toBe('CT');
  });

  it('stops listening after unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useLocalPref('pref'));
    unmount();
    expect(removeSpy.mock.calls.map(call => call[0])).toEqual(
      expect.arrayContaining(['storage', 'local-pref-change'])
    );
  });

  it('behaves like an empty pref when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    const { result } = renderHook(() => useLocalPref('pref'));
    expect(result.current[0]).toBeNull();
    expect(() => act(() => result.current[1]('x'))).not.toThrow();
    expect(() => act(() => result.current[1](null))).not.toThrow();
    expect(result.current[0]).toBeNull();
  });
});
