import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  makePlayer,
  makeStrat,
  makeStratMap,
  makeStratRow,
  makeStratbook,
} from '@/test-utils/factories';
import { renderWithStratbook } from '@/test-utils/stratbookContext';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => ({}),
}));
vi.mock('./StratbookProvider', async () => {
  const helper = await import('@/test-utils/stratbookContext');
  return { useStratbookContext: helper.useMockStratbookContext };
});

import { MapOverview } from './MapOverview';

const nuke = makeStratMap({ id: 1, slug: 'nuke', name: 'Nuke' });
const mirage = makeStratMap({ id: 2, slug: 'mirage', name: 'Mirage' });

function nukeBook() {
  return makeStratbook({
    maps: [nuke, mirage],
    strats: [
      makeStrat({
        id: 11,
        mapId: 1,
        side: 'T',
        name: 'Default',
        rows: [
          makeStratRow({ who: 'Yush', position: 'Silo', job: 'Hold' }),
          makeStratRow({ who: 'dimi / Toby', position: 'Lobby' }),
        ],
      }),
      makeStrat({
        id: 12,
        mapId: 1,
        side: 'T',
        name: 'Outside rush',
        note: 'Video: https://www.youtube.com/watch?v=abc',
        rows: [
          makeStratRow({ kind: 'spawn', who: '1st spawn', job: 'Smoke' }),
          makeStratRow({ who: 'dimi', job: 'Entry' }),
        ],
        pictures: [
          { id: 1, title: 'Spawns' },
          { id: 2, title: 'Smoke' },
        ],
      }),
      makeStrat({
        id: 13,
        mapId: 1,
        side: 'CT',
        name: 'Tower',
        rows: [makeStratRow({ kind: 'spawn', who: 'first 3' })],
        pictures: [{ id: 3, title: 'Setup' }],
      }),
      // another map's strat must never leak into this overview
      makeStrat({ id: 21, mapId: 2, side: 'T', name: 'Mirage only' }),
    ],
  });
}

const card = (name: string) => {
  const article = screen.getByRole('link', { name }).closest('article');
  if (!article) throw new Error(`No card for ${name}`);
  return within(article);
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('MapOverview', () => {
  it('explains an unknown slug and offers the way back', () => {
    renderWithStratbook(<MapOverview slug="vertigo" />, { book: nukeBook() });

    expect(
      screen.getByRole('heading', { name: /No map .vertigo./ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Go to the stratbook' })
    ).toHaveAttribute('href', '/stratbook');
  });

  it('renders nothing while the book is loading', () => {
    const { container } = renderWithStratbook(<MapOverview slug="nuke" />, {
      book: null,
    });

    expect(container).toBeEmptyDOMElement();
  });

  it('gives every card a grip to reorder it, and keeps the link undraggable', () => {
    renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

    expect(
      screen.getByRole('button', { name: 'Reorder Default' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reorder Outside rush' })
    ).toBeInTheDocument();
    // a native link drag would fight the card drag
    expect(screen.getByRole('link', { name: 'Default' })).toHaveAttribute(
      'draggable',
      'false'
    );
  });

  it('opens a strat on a plain click of its card link', () => {
    renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

    expect(screen.getByRole('link', { name: 'Default' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/11'
    );
  });

  it('shows the map with its strats only, counted per side and in total', () => {
    renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

    expect(screen.getByRole('heading', { name: 'Nuke' })).toBeInTheDocument();
    expect(screen.getByText(/^3 strats/)).toBeInTheDocument();
    expect(screen.getByText('2 strats')).toBeInTheDocument();
    expect(screen.getByText('1 strat')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Mirage only' })
    ).not.toBeInTheDocument();
  });

  it.each([
    ['T', ['T side', 'CT side']],
    ['CT', ['CT side', 'T side']],
  ] as const)('lists the %s side first when it is on top', (topSide, order) => {
    renderWithStratbook(<MapOverview slug="nuke" />, {
      book: nukeBook(),
      topSide,
    });

    expect(
      screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    ).toEqual(order);
  });

  it('says when a side has no strats yet', () => {
    renderWithStratbook(<MapOverview slug="mirage" />, { book: nukeBook() });

    expect(screen.getAllByText('No strats for this side yet.')).toHaveLength(1);
    expect(screen.getByText('0 strats')).toBeInTheDocument();
  });

  describe('inactive strats', () => {
    function bookWithInactive() {
      const book = nukeBook();
      return {
        ...book,
        strats: [
          ...book.strats,
          makeStrat({
            id: 14,
            mapId: 1,
            side: 'T',
            name: 'Old exec',
            isActive: false,
          }),
        ],
      };
    }

    it('keeps them out of the list and the counts, behind one quiet line', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: bookWithInactive(),
      });

      expect(screen.queryByRole('link', { name: 'Old exec' })).toBeNull();
      expect(screen.getByText(/^3 strats/)).toBeInTheDocument();
      expect(screen.getByText('2 strats')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: '1 inactive T strat' })
      ).toHaveAttribute('aria-expanded', 'false');
      // the CT side has none, so it gets no such line
      expect(screen.getAllByRole('button', { name: /inactive/ })).toHaveLength(
        1
      );
    });

    it('shows them without a number on demand, and hides them again', async () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: bookWithInactive(),
      });
      const toggle = screen.getByRole('button', { name: '1 inactive T strat' });

      await userEvent.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('link', { name: 'Old exec' })).toHaveAttribute(
        'href',
        '/stratbook/nuke/14'
      );
      expect(card('Old exec').getByText('–')).toBeInTheDocument();
      // the active cards keep their numbers
      expect(card('Outside rush').getByText('2')).toBeInTheDocument();

      await userEvent.click(toggle);

      expect(screen.queryByRole('link', { name: 'Old exec' })).toBeNull();
    });

    it('says so when a side has only inactive strats', () => {
      renderWithStratbook(<MapOverview slug="mirage" />, {
        book: makeStratbook({
          maps: [mirage],
          strats: [
            makeStrat({ id: 30, mapId: 2, side: 'T', isActive: false }),
            makeStrat({ id: 31, mapId: 2, side: 'T', isActive: false }),
          ],
        }),
      });

      expect(
        screen.getByText('No active strats on this side.')
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: '2 inactive T strats' })
      ).toBeInTheDocument();
    });
  });

  describe('strat card', () => {
    it('links to the strat and numbers cards per side', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      expect(screen.getByRole('link', { name: 'Default' })).toHaveAttribute(
        'href',
        '/stratbook/nuke/11'
      );
      expect(card('Default').getByText('1')).toBeInTheDocument();
      expect(card('Outside rush').getByText('2')).toBeInTheDocument();
      // numbering restarts on the other side
      expect(card('Tower').getByText('1')).toBeInTheDocument();
    });

    it('shows who does what and labels the strat by its rows', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      const first = card('Default');
      expect(first.getByText('Yush')).toBeInTheDocument();
      expect(first.getByText('Silo')).toBeInTheDocument();
      expect(first.getByText('Hold')).toBeInTheDocument();
      expect(first.getByText('Fixed roles')).toBeInTheDocument();
      expect(card('Outside rush').getByText('Mixed')).toBeInTheDocument();
      expect(card('Tower').getByText('Spawn based')).toBeInTheDocument();
    });

    it('announces spawn rows as such to screen readers', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      expect(card('Tower').getByText('By spawn:')).toBeInTheDocument();
      expect(card('Default').queryByText(/By spawn/)).not.toBeInTheDocument();
    });

    it('renders links inside a note as anchors', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      expect(
        card('Outside rush').getByRole('link', { name: /youtube\.com/ })
      ).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc');
      expect(card('Default').queryByText('Note')).not.toBeInTheDocument();
    });

    it('mentions how many pictures wait in the details', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      expect(
        card('Outside rush').getByText('2 pictures in details')
      ).toBeInTheDocument();
      expect(
        card('Tower').getByText('1 picture in details')
      ).toBeInTheDocument();
      expect(card('Default').queryByText(/in details/)).not.toBeInTheDocument();
    });

    it('marks my rows, including shared ones, and only mine', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        me: makePlayer({ name: 'dimi' }),
      });

      // "dimi / Toby" in Default and "dimi" in Outside rush
      expect(screen.getAllByText('You:')).toHaveLength(2);
      expect(card('Default').getAllByText('You:')).toHaveLength(1);
      expect(card('Tower').queryByText(/You:/)).not.toBeInTheDocument();
    });

    it('marks nothing when nobody is picked', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: nukeBook() });

      expect(screen.queryByText(/You:/)).not.toBeInTheDocument();
    });

    it('falls back to a placeholder for a strat without a name', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: makeStratbook({
          maps: [nuke],
          strats: [makeStrat({ id: 5, mapId: 1, name: '' })],
        }),
      });

      expect(
        screen.getByRole('link', { name: 'Untitled strat' })
      ).toHaveAttribute('href', '/stratbook/nuke/5');
    });
  });

  describe('adding a strat', () => {
    it('creates it on the chosen side and opens it', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });
      vi.mocked(ctx.addStrat).mockResolvedValue(
        makeStrat({ id: 77, mapId: 1, side: 'CT', name: 'Retake B' })
      );

      await user.click(screen.getByRole('button', { name: /Add CT strat/ }));
      await user.type(
        screen.getByLabelText('Name of the new CT strat'),
        ' Retake B '
      );
      await user.click(screen.getByRole('button', { name: 'Create' }));

      expect(ctx.addStrat).toHaveBeenCalledWith(1, 'CT', 'Retake B');
      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith('/stratbook/nuke/77')
      );
    });

    it('does not create a strat without a name', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });

      await user.click(screen.getByRole('button', { name: /Add T strat/ }));
      expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
      await user.type(
        screen.getByLabelText('Name of the new T strat'),
        '  {Enter}'
      );

      expect(ctx.addStrat).not.toHaveBeenCalled();
    });

    it('stays on the overview when creating fails', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });
      vi.mocked(ctx.addStrat).mockResolvedValue(undefined);

      await user.click(screen.getByRole('button', { name: /Add T strat/ }));
      await user.type(
        screen.getByLabelText('Name of the new T strat'),
        'Rush{Enter}'
      );

      await waitFor(() => expect(ctx.addStrat).toHaveBeenCalled());
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled()
      );
      expect(router.push).not.toHaveBeenCalled();
    });

    it.each([
      [
        'Escape',
        async (user: ReturnType<typeof userEvent.setup>) => {
          await user.keyboard('{Escape}');
        },
      ],
      [
        'Cancel',
        async (user: ReturnType<typeof userEvent.setup>) => {
          await user.click(screen.getByRole('button', { name: 'Cancel' }));
        },
      ],
    ])('%s closes the form without creating anything', async (_how, close) => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });

      await user.click(screen.getByRole('button', { name: /Add T strat/ }));
      await user.type(screen.getByLabelText('Name of the new T strat'), 'Ru');
      await close(user);

      expect(
        screen.queryByLabelText('Name of the new T strat')
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Add T strat/ })
      ).toBeInTheDocument();
      expect(ctx.addStrat).not.toHaveBeenCalled();
    });
  });

  describe('view options', () => {
    it('switches the card size', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });

      expect(screen.getByRole('button', { name: 'Expanded' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await user.click(screen.getByRole('button', { name: 'Compact' }));

      expect(ctx.setDensity).toHaveBeenCalledWith('compact');
    });

    it('keeps every row and the note on compact cards, minus the label', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        density: 'compact',
      });

      expect(card('Default').getByText('Hold')).toBeInTheDocument();
      expect(
        card('Outside rush').getByRole('link', { name: /youtube\.com/ })
      ).toBeInTheDocument();
      expect(card('Outside rush').queryByText('Note')).not.toBeInTheDocument();
    });

    it('toggles pictures on the cards', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Pictures' }));

      expect(ctx.setShowPictures).toHaveBeenCalledWith(true);
    });

    it('renders the pictures on the card instead of counting them', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        showPictures: true,
      });

      const thumbs = card('Outside rush').getAllByRole('button', {
        name: /^Enlarge picture/,
      });
      expect(thumbs).toHaveLength(2);
      expect(thumbs[0].querySelector('img')).toHaveAttribute(
        'src',
        '/stratbook/pictures/1'
      );
      expect(screen.queryByText(/in details/)).not.toBeInTheDocument();
      expect(
        card('Default').queryByRole('button', { name: /^Enlarge picture/ })
      ).not.toBeInTheDocument();
    });

    it('enlarges a picture on click and steps to the next one', async () => {
      const user = userEvent.setup();
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        showPictures: true,
      });

      await user.click(
        screen.getByRole('button', { name: 'Enlarge picture: Spawns' })
      );
      const dialog = within(screen.getByRole('dialog', { name: 'Spawns' }));
      expect(dialog.getByRole('img', { name: 'Spawns' })).toBeInTheDocument();

      await user.click(dialog.getByRole('button', { name: 'Next picture' }));
      expect(screen.getByRole('dialog', { name: 'Smoke' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('offers "only my job" once somebody is picked', async () => {
      const user = userEvent.setup();
      const view = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
      });
      expect(
        screen.getByRole('button', { name: 'Only my job' })
      ).toBeDisabled();
      view.unmount();

      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        me: makePlayer({ name: 'dimi' }),
      });
      await user.click(screen.getByRole('button', { name: 'Only my job' }));

      expect(ctx.setOnlyMine).toHaveBeenCalledWith(true);
    });

    it('lists only my rows, or the spawn rows where I have none', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        me: makePlayer({ name: 'dimi' }),
        onlyMine: true,
      });

      // Default: "dimi / Toby" stays, Yush goes
      expect(card('Default').getByText('dimi / Toby')).toBeInTheDocument();
      expect(card('Default').queryByText('Yush')).not.toBeInTheDocument();
      // Outside rush: my fixed row wins over the spawn row
      expect(card('Outside rush').getByText('Entry')).toBeInTheDocument();
      expect(
        card('Outside rush').queryByText('1st spawn')
      ).not.toBeInTheDocument();
      // Tower: nothing fixed for me, so the spawn rows tell me what to do
      expect(card('Tower').getByText('first 3')).toBeInTheDocument();
    });

    it('says so when a strat has no job for me', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        me: makePlayer({ name: 'Nobody else' }),
        onlyMine: true,
      });

      expect(
        card('Default').getByText('No job for you in this strat.')
      ).toBeInTheDocument();
      expect(card('Default').queryByText('Yush')).not.toBeInTheDocument();
    });

    it('folds a single strat down to its title', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        showPictures: true,
        collapsedStrats: new Set([12]),
      });

      const folded = card('Outside rush');
      expect(folded.queryByText('Entry')).not.toBeInTheDocument();
      expect(folded.queryByText('Note')).not.toBeInTheDocument();
      expect(folded.queryByRole('img')).not.toBeInTheDocument();
      expect(
        folded.getByRole('button', { name: 'Expand Outside rush' })
      ).toHaveAttribute('aria-expanded', 'false');
      // the others stay open
      expect(card('Default').getByText('Hold')).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: 'Collapse Default' })
      );
      expect(ctx.toggleStratCollapsed).toHaveBeenCalledWith(11);
    });
  });

  describe('side toggle', () => {
    it('marks the side that is on top and switches on click', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        topSide: 'CT',
      });

      const group = screen.getByRole('group', { name: 'Side shown on top' });
      const t = within(group).getByRole('button', { name: 'T on top' });
      const ct = within(group).getByRole('button', { name: 'CT on top' });
      expect(t).toHaveAttribute('aria-pressed', 'false');
      expect(ct).toHaveAttribute('aria-pressed', 'true');

      await user.click(t);
      expect(ctx.setTopSide).toHaveBeenCalledWith('T');
    });
  });

  describe('folding every strat', () => {
    it('folds all strats of this map, and only this map', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        collapsedStrats: new Set([12]),
      });

      await user.click(screen.getByRole('button', { name: 'Fold all' }));

      expect(ctx.setStratsCollapsed).toHaveBeenCalledWith([11, 12, 13], true);
    });

    it('offers to unfold once everything is folded', async () => {
      const user = userEvent.setup();
      const { ctx } = renderWithStratbook(<MapOverview slug="nuke" />, {
        book: nukeBook(),
        collapsedStrats: new Set([11, 12, 13]),
      });

      await user.click(screen.getByRole('button', { name: 'Unfold all' }));

      expect(ctx.setStratsCollapsed).toHaveBeenCalledWith([11, 12, 13], false);
    });

    it('has nothing to fold on a map without strats', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: makeStratbook({ maps: [nuke] }),
      });

      expect(screen.getByRole('button', { name: 'Fold all' })).toBeDisabled();
    });
  });

  describe('packed columns', () => {
    type Report = (entries: { contentRect: { width: number } }[]) => void;
    const observers: Report[] = [];

    beforeEach(() => {
      observers.length = 0;
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(report: Report) {
            observers.push(report);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        }
      );
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const resizeTo = (width: number) =>
      act(() => {
        for (const report of observers) report([{ contentRect: { width } }]);
      });

    const tColumns = () => {
      const grid = screen
        .getByRole('link', { name: 'A' })
        .closest('[data-columns]');
      if (!grid) throw new Error('no grid');
      return [...grid.children].map(column =>
        within(column instanceof HTMLElement ? column : document.body)
          .getAllByRole('heading', { level: 4 })
          .map(heading => heading.textContent)
      );
    };

    const fiveStrats = () =>
      makeStratbook({
        maps: [nuke],
        strats: ['A', 'B', 'C', 'D', 'E'].map((name, index) =>
          makeStrat({ id: 40 + index, mapId: 1, side: 'T', name })
        ),
      });

    it('stacks everything in one column until the width is known', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: fiveStrats() });

      expect(tColumns()).toEqual([['A', 'B', 'C', 'D', 'E']]);
    });

    it('deals the cards across as many columns as fit, numbers unchanged', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, { book: fiveStrats() });

      resizeTo(900);
      expect(tColumns()).toEqual([
        ['A', 'C', 'E'],
        ['B', 'D'],
      ]);
      // "D" is still strat 4, although it now sits second in its column
      expect(card('D').getByText('4')).toBeInTheDocument();

      resizeTo(1400);
      expect(tColumns()).toEqual([['A', 'D'], ['B', 'E'], ['C']]);
    });

    it('fits more columns of the narrower compact cards', () => {
      renderWithStratbook(<MapOverview slug="nuke" />, {
        book: fiveStrats(),
        density: 'compact',
      });

      // two expanded cards would fit here, but three compact ones do
      resizeTo(950);
      expect(tColumns()).toEqual([['A', 'D'], ['B', 'E'], ['C']]);
    });
  });
});
