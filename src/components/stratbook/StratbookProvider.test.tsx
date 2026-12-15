import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const api = vi.hoisted((): { book: Stratbook | null; isSaving: boolean } => ({
  book: null,
  isSaving: false,
}));
vi.mock('@/hooks/useStratbook', () => ({ useStratbook: () => api }));

import { makePlayer, makeStratbook } from '@/test-utils/factories';
import { type Stratbook } from '@/lib/stratbook';
import { StratbookProvider, useStratbookContext } from './StratbookProvider';

function Probe() {
  const { me, setMe, topSide, setTopSide, isSaving } = useStratbookContext();
  return (
    <div>
      <p>me: {me ? `${me.id} ${me.name}` : 'nobody'}</p>
      <p>top: {topSide}</p>
      <p>saving: {String(isSaving)}</p>
      <button onClick={() => setMe(2)}>be Tobi</button>
      <button onClick={() => setMe(null)}>be nobody</button>
      <button onClick={() => setTopSide('CT')}>CT first</button>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  api.book = makeStratbook({
    players: [
      makePlayer({ id: 1, name: 'Dimi' }),
      makePlayer({ id: 2, name: 'Tobi' }),
    ],
  });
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
    window.localStorage.setItem('stratbook-me', '1');
    window.localStorage.setItem('stratbook-top-side', 'CT');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: 1 Dimi')).toBeInTheDocument();
    expect(screen.getByText('top: CT')).toBeInTheDocument();
  });

  it('still understands a nickname stored by an older version', () => {
    window.localStorage.setItem('stratbook-me', 'tobi');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: 2 Tobi')).toBeInTheDocument();
  });

  it('is nobody for a stored player the planner no longer has', () => {
    window.localStorage.setItem('stratbook-me', '99');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: nobody')).toBeInTheDocument();
  });

  it('is nobody while the book has not loaded', () => {
    api.book = null;
    window.localStorage.setItem('stratbook-me', '1');

    render(
      <StratbookProvider>
        <Probe />
      </StratbookProvider>
    );

    expect(screen.getByText('me: nobody')).toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: 'be Tobi' }));
    await user.click(screen.getByRole('button', { name: 'CT first' }));

    expect(screen.getByText('me: 2 Tobi')).toBeInTheDocument();
    expect(screen.getByText('top: CT')).toBeInTheDocument();
    expect(window.localStorage.getItem('stratbook-me')).toBe('2');
    expect(window.localStorage.getItem('stratbook-top-side')).toBe('CT');

    await user.click(screen.getByRole('button', { name: 'be nobody' }));

    expect(screen.getByText('me: nobody')).toBeInTheDocument();
    expect(window.localStorage.getItem('stratbook-me')).toBeNull();
  });
});
