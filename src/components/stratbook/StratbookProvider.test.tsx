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
  const {
    me,
    setMe,
    topSide,
    setTopSide,
    isSaving,
    density,
    setDensity,
    showPictures,
    setShowPictures,
    onlyMine,
    setOnlyMine,
    collapsedStrats,
    toggleStratCollapsed,
    setStratsCollapsed,
  } = useStratbookContext();
  return (
    <div>
      <p>me: {me ? `${me.id} ${me.name}` : 'nobody'}</p>
      <p>top: {topSide}</p>
      <p>saving: {String(isSaving)}</p>
      <p>density: {density}</p>
      <p>pictures: {String(showPictures)}</p>
      <p>only mine: {String(onlyMine)}</p>
      <p>collapsed: {[...collapsedStrats].join(' ') || 'none'}</p>
      <button onClick={() => setDensity('compact')}>compact</button>
      <button onClick={() => setShowPictures(!showPictures)}>pictures</button>
      <button onClick={() => setOnlyMine(!onlyMine)}>only mine</button>
      <button onClick={() => toggleStratCollapsed(7)}>fold 7</button>
      <button onClick={() => toggleStratCollapsed(9)}>fold 9</button>
      <button onClick={() => setStratsCollapsed([7, 8], true)}>fold 7+8</button>
      <button onClick={() => setStratsCollapsed([7, 8], false)}>
        unfold 7+8
      </button>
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

  describe('overview view options', () => {
    const renderProbe = () =>
      render(
        <StratbookProvider>
          <Probe />
        </StratbookProvider>
      );

    it('starts expanded, without pictures, showing everyone, nothing folded', () => {
      renderProbe();

      expect(screen.getByText('density: expanded')).toBeInTheDocument();
      expect(screen.getByText('pictures: false')).toBeInTheDocument();
      expect(screen.getByText('only mine: false')).toBeInTheDocument();
      expect(screen.getByText('collapsed: none')).toBeInTheDocument();
    });

    it('stores the card size and the pictures toggle on the device', async () => {
      const user = userEvent.setup();
      renderProbe();

      await user.click(screen.getByRole('button', { name: 'compact' }));
      await user.click(screen.getByRole('button', { name: 'pictures' }));

      expect(screen.getByText('density: compact')).toBeInTheDocument();
      expect(screen.getByText('pictures: true')).toBeInTheDocument();
      expect(window.localStorage.getItem('stratbook-density')).toBe('compact');

      await user.click(screen.getByRole('button', { name: 'pictures' }));
      expect(screen.getByText('pictures: false')).toBeInTheDocument();
    });

    it('falls back to expanded for a stored size it does not know', () => {
      window.localStorage.setItem('stratbook-density', 'huge');
      renderProbe();

      expect(screen.getByText('density: expanded')).toBeInTheDocument();
    });

    it('shows only my rows only while somebody is picked', async () => {
      const user = userEvent.setup();
      renderProbe();

      await user.click(screen.getByRole('button', { name: 'only mine' }));
      // remembered, but there is no "me" to filter by yet
      expect(screen.getByText('only mine: false')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'be Tobi' }));
      expect(screen.getByText('only mine: true')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'only mine' }));
      expect(screen.getByText('only mine: false')).toBeInTheDocument();
    });

    it('folds and unfolds single strats, remembered per device', async () => {
      const user = userEvent.setup();
      renderProbe();

      await user.click(screen.getByRole('button', { name: 'fold 7' }));
      await user.click(screen.getByRole('button', { name: 'fold 9' }));
      expect(screen.getByText('collapsed: 7 9')).toBeInTheDocument();
      expect(window.localStorage.getItem('stratbook-collapsed')).toBe('7,9');

      await user.click(screen.getByRole('button', { name: 'fold 7' }));
      await user.click(screen.getByRole('button', { name: 'fold 9' }));
      expect(screen.getByText('collapsed: none')).toBeInTheDocument();
      expect(window.localStorage.getItem('stratbook-collapsed')).toBeNull();
    });

    it('folds and unfolds several strats at once, leaving the others alone', async () => {
      const user = userEvent.setup();
      renderProbe();

      await user.click(screen.getByRole('button', { name: 'fold 9' }));
      await user.click(screen.getByRole('button', { name: 'fold 7+8' }));
      expect(screen.getByText('collapsed: 9 7 8')).toBeInTheDocument();

      // folding again changes nothing; unfolding keeps strat 9 folded
      await user.click(screen.getByRole('button', { name: 'fold 7+8' }));
      expect(screen.getByText('collapsed: 9 7 8')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'unfold 7+8' }));
      expect(screen.getByText('collapsed: 9')).toBeInTheDocument();
    });
  });
});
