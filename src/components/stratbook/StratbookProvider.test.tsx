import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted(() => ({ book: null, isSaving: false }));
vi.mock('@/hooks/useStratbook', () => ({ useStratbook: () => api }));

import { StratbookProvider, useStratbookContext } from './StratbookProvider';

function Probe() {
  const { me, setMe, topSide, setTopSide, isSaving } = useStratbookContext();
  return (
    <div>
      <p>me: {me ?? 'nobody'}</p>
      <p>top: {topSide}</p>
      <p>saving: {String(isSaving)}</p>
      <button onClick={() => setMe('Toby')}>be Toby</button>
      <button onClick={() => setMe(null)}>be nobody</button>
      <button onClick={() => setTopSide('CT')}>CT first</button>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('StratbookProvider', () => {
  it('refuses to hand out a context without a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow(
      'useStratbookContext needs a StratbookProvider above it'
    );
  });

  it('defaults to nobody and T on top, and passes the hook state through', () => {
    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: nobody')).toBeInTheDocument();
    expect(screen.getByText('top: T')).toBeInTheDocument();
    expect(screen.getByText('saving: false')).toBeInTheDocument();
  });

  it('reads the device preferences from localStorage', () => {
    window.localStorage.setItem('stratbook-me', 'dimi');
    window.localStorage.setItem('stratbook-top-side', 'CT');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: dimi')).toBeInTheDocument();
    expect(screen.getByText('top: CT')).toBeInTheDocument();
  });

  it('falls back to T for a stored side it does not know', () => {
    window.localStorage.setItem('stratbook-top-side', 'spectator');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('top: T')).toBeInTheDocument();
  });

  it('stores changed preferences and re-renders with them', async () => {
    const user = userEvent.setup();
    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    await user.click(screen.getByRole('button', { name: 'be Toby' }));
    await user.click(screen.getByRole('button', { name: 'CT first' }));

    expect(screen.getByText('me: Toby')).toBeInTheDocument();
    expect(screen.getByText('top: CT')).toBeInTheDocument();
    expect(window.localStorage.getItem('stratbook-me')).toBe('Toby');
    expect(window.localStorage.getItem('stratbook-top-side')).toBe('CT');

    await user.click(screen.getByRole('button', { name: 'be nobody' }));

    expect(screen.getByText('me: nobody')).toBeInTheDocument();
    expect(window.localStorage.getItem('stratbook-me')).toBeNull();
  });
});
