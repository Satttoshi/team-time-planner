import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useElementWidth } from './useElementWidth';

type Callback = (entries: { contentRect: { width: number } }[]) => void;

function stubResizeObserver() {
  const state: { callback: Callback | null; disconnected: boolean } = {
    callback: null,
    disconnected: false,
  };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: Callback) {
        state.callback = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {
        state.disconnected = true;
      }
    }
  );
  return state;
}

function Probe() {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  return <div ref={ref}>width: {width}</div>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useElementWidth', () => {
  it('is 0 until measured, then follows the element', () => {
    const observer = stubResizeObserver();
    render(<Probe />);
    expect(screen.getByText('width: 0')).toBeInTheDocument();

    act(() => observer.callback?.([{ contentRect: { width: 900 } }]));
    expect(screen.getByText('width: 900')).toBeInTheDocument();

    act(() => observer.callback?.([{ contentRect: { width: 400 } }]));
    expect(screen.getByText('width: 400')).toBeInTheDocument();
  });

  it('ignores an empty report and stops observing on unmount', () => {
    const observer = stubResizeObserver();
    const view = render(<Probe />);

    act(() => observer.callback?.([]));
    expect(screen.getByText('width: 0')).toBeInTheDocument();

    view.unmount();
    expect(observer.disconnected).toBe(true);
  });
});
