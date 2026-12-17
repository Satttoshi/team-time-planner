import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  makePlayer,
  makeStrat,
  makeStratMap,
  makeStratRow,
  makeStratbook,
} from '@/test-utils/factories';
import { renderWithStratbook } from '@/test-utils/stratbookContext';

const nav = vi.hoisted(() => {
  const params: { map?: string } = {};
  return { params, router: { push: vi.fn(), replace: vi.fn() } };
});
vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useParams: () => nav.params,
}));
vi.mock('./StratbookProvider', async () => {
  const helper = await import('@/test-utils/stratbookContext');
  return { useStratbookContext: helper.useMockStratbookContext };
});

import { StratbookShell } from './StratbookShell';

const yuna = makePlayer({ id: 11, name: 'Yuna', color: 'green' });
const dima = makePlayer({ id: 12, name: 'Dima', color: 'orange' });
const benched = makePlayer({ id: 13, name: 'Benched', isActive: 0 });

function bookWithRoster() {
  const ancient = makeStratMap({ id: 1, slug: 'ancient', name: 'Ancient' });
  const nuke = makeStratMap({ id: 2, slug: 'nuke', name: 'Nuke' });
  return makeStratbook({
    players: [yuna, dima, benched],
    maps: [ancient, nuke],
    strats: [
      makeStrat({
        mapId: 1,
        rows: [
          makeStratRow({ who: 'Yush', color: 'green' }),
          makeStratRow({ who: 'dimi', color: 'orange' }),
          makeStratRow({ kind: 'spawn', who: '1st spawn' }),
        ],
      }),
    ],
  });
}

const shell = (
  <StratbookShell>
    <p>page content</p>
  </StratbookShell>
);

beforeEach(() => {
  vi.clearAllMocks();
  nav.params = {};
});

describe('StratbookShell', () => {
  it('shows a spinner instead of the page until the book has loaded', () => {
    renderWithStratbook(shell, { book: null });

    expect(
      screen.getByRole('status', { name: 'Loading stratbook' })
    ).toBeInTheDocument();
    expect(screen.queryByText('page content')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Manage maps' })
    ).not.toBeInTheDocument();
  });

  it('links every map and marks the open one as the current page', () => {
    nav.params = { map: 'nuke' };
    renderWithStratbook(shell, { book: bookWithRoster() });

    const mapNav = screen.getByRole('navigation', { name: 'Map' });
    const ancient = within(mapNav).getByRole('link', { name: 'Ancient' });
    const nuke = within(mapNav).getByRole('link', { name: 'Nuke' });
    expect(ancient).toHaveAttribute('href', '/stratbook/ancient');
    expect(ancient).not.toHaveAttribute('aria-current');
    expect(nuke).toHaveAttribute('href', '/stratbook/nuke');
    expect(nuke).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('page content')).toBeInTheDocument();
  });

  it('links back to the team planner', () => {
    renderWithStratbook(shell, { book: bookWithRoster() });

    expect(screen.getByRole('link', { name: /Team planner/ })).toHaveAttribute(
      'href',
      '/'
    );
  });

  it.each([
    [{ isSaving: false, loadFailed: false }, 'Saved'],
    [{ isSaving: true, loadFailed: false }, 'Saving…'],
    // a failed poll wins: nothing is known to be saved while offline
    [{ isSaving: true, loadFailed: true }, 'Offline – retrying'],
  ])('reports the sync state %o as "%s"', (state, label) => {
    renderWithStratbook(shell, { book: bookWithRoster(), ...state });

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('shows a failed save and lets the user dismiss it', async () => {
    const user = userEvent.setup();
    const { ctx } = renderWithStratbook(shell, {
      book: bookWithRoster(),
      saveError: 'Could not save your last change.',
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not save your last change.'
    );
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(ctx.dismissSaveError).toHaveBeenCalledTimes(1);
  });

  it('shows no alert while saving works', () => {
    renderWithStratbook(shell, { book: bookWithRoster() });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('"I am" picker', () => {
    it('offers the active planner players, not the names typed on rows', () => {
      renderWithStratbook(shell, { book: bookWithRoster() });

      const select = screen.getByLabelText('I am');
      expect(
        within(select)
          .getAllByRole('option')
          .map(option => option.textContent)
      ).toEqual(['nobody', 'Yuna', 'Dima']);
      expect(select).toHaveValue('');
    });

    it('stores the id of the picked player and null for nobody', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(shell, {
        book: bookWithRoster(),
        me: yuna,
      });
      const select = screen.getByLabelText('I am');
      expect(select).toHaveValue('11');

      await user.selectOptions(select, 'Dima');
      expect(ctx.setMe).toHaveBeenLastCalledWith(12);

      await user.selectOptions(select, 'nobody');
      expect(ctx.setMe).toHaveBeenLastCalledWith(null);
    });

    it('keeps an inactive player selectable while they are the chosen one', () => {
      renderWithStratbook(shell, { book: bookWithRoster(), me: benched });

      const select = screen.getByLabelText('I am');
      expect(select).toHaveValue('13');
      expect(
        within(select).getByRole('option', { name: 'Benched' })
      ).toBeInTheDocument();
    });
  });

  describe('on a phone', () => {
    it('keeps the map that is open in view in the scrolling map row', () => {
      nav.params.map = 'nuke';
      const scrolled: string[] = [];
      const original = HTMLElement.prototype.scrollIntoView;
      HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
        scrolled.push(this.textContent ?? '');
      };
      try {
        renderWithStratbook(shell, { book: bookWithRoster() });
      } finally {
        HTMLElement.prototype.scrollIntoView = original;
        delete nav.params.map;
      }

      expect(scrolled).toEqual(['Nuke']);
    });

    it('always spells out trouble, also where "Saved" is just a dot', () => {
      const view = renderWithStratbook(shell, { book: bookWithRoster() });
      expect(screen.getByText('Saved').className).toContain('max-sm:sr-only');
      view.unmount();

      renderWithStratbook(shell, { book: bookWithRoster(), loadFailed: true });
      expect(screen.getByText('Offline – retrying').className).not.toContain(
        'sr-only'
      );
    });
  });
});
