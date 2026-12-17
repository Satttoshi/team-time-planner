import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import {
  makeStrat,
  makeStratbook,
  makeStratMap,
  makeStratRow,
} from '@/test-utils/factories';
import { buildStratbookContext } from '@/test-utils/stratbookTestContext';

const provider = vi.hoisted(() => ({ useStratbookContext: vi.fn() }));
vi.mock('./StratbookProvider', () => provider);

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

// The gallery and the rows sheet have their own tests; here they are probes.
vi.mock('./PictureGallery', () => ({
  PictureGallery: ({ strat }: { strat: { id: number } }) => (
    <div data-testid="gallery">{strat.id}</div>
  ),
}));
vi.mock('./StratRows', () => ({
  StratRows: ({ strat }: { strat: { id: number } }) => (
    <div data-testid="rows">{strat.id}</div>
  ),
}));

import { StratDetail } from './StratDetail';

const map = makeStratMap({ id: 1, slug: 'nuke', name: 'Nuke' });
const tFirst = makeStrat({ id: 10, mapId: 1, side: 'T', name: 'Alpha' });
const tSecond = makeStrat({
  id: 11,
  mapId: 1,
  side: 'T',
  name: 'Bravo',
  note: 'Bad spawns: watch https://example.com/vod now',
  rows: [
    makeStratRow({ id: 100, stratId: 11, who: 'Yush' }),
    makeStratRow({ id: 101, stratId: 11, kind: 'spawn', who: '1st spawn' }),
  ],
});
const tThird = makeStrat({ id: 13, mapId: 1, side: 'T', name: 'Delta' });
const ctOnly = makeStrat({ id: 12, mapId: 1, side: 'CT', name: 'Charlie' });
const book = makeStratbook({
  maps: [map],
  strats: [tFirst, tSecond, tThird, ctOnly],
});

function setup(
  stratId: number,
  overrides: Parameters<typeof buildStratbookContext>[0] = {}
) {
  const context = buildStratbookContext({ book, ...overrides });
  provider.useStratbookContext.mockReturnValue(context);
  render(<StratDetail slug="nuke" stratId={stratId} />);
  return context;
}

/** Radix opens menus on keyboard activation; jsdom lacks its pointer events. */
async function openStratMenu() {
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Strat options' }).focus();
  await user.keyboard('{Enter}');
  await screen.findByRole('menu');
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StratDetail', () => {
  it('renders nothing until the book is loaded', () => {
    provider.useStratbookContext.mockReturnValue(
      buildStratbookContext({ book: null })
    );
    const { container } = render(<StratDetail slug="nuke" stratId={11} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains that the map does not exist for an unknown slug', () => {
    provider.useStratbookContext.mockReturnValue(
      buildStratbookContext({ book })
    );
    render(<StratDetail slug="vertigo" stratId={11} />);

    expect(
      screen.getByRole('heading', { name: 'No map “vertigo”' })
    ).toBeInTheDocument();
  });

  it('says the strat is gone and links back to the map overview', () => {
    setup(999);

    expect(
      screen.getByRole('heading', { name: 'This strat is gone' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Nuke overview/ })).toHaveAttribute(
      'href',
      '/stratbook/nuke'
    );
  });

  it('does not show a strat under another map than its own', () => {
    const other = makeStratMap({ id: 2, slug: 'mirage', name: 'Mirage' });
    provider.useStratbookContext.mockReturnValue(
      buildStratbookContext({
        book: makeStratbook({ maps: [map, other], strats: book.strats }),
      })
    );
    render(<StratDetail slug="mirage" stratId={11} />);

    expect(screen.getByText('This strat is gone')).toBeInTheDocument();
  });

  it('shows side, position in the side list, type, rows and pictures', () => {
    setup(11);

    expect(screen.getByText('T side')).toBeInTheDocument();
    expect(screen.getByText('Nuke · strat 2')).toBeInTheDocument();
    expect(screen.getByText('Mixed')).toBeInTheDocument();
    expect(screen.getByTestId('rows')).toHaveTextContent('11');
    expect(screen.getByTestId('gallery')).toHaveTextContent('11');
  });

  it('has no edit mode: there is no Edit button to press first', () => {
    setup(11);

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  it('links previous and next in overview order (top side first)', () => {
    setup(11);

    expect(
      screen.getByRole('link', { name: 'Previous: Alpha' })
    ).toHaveAttribute('href', '/stratbook/nuke/10');
    expect(screen.getByRole('link', { name: 'Next: Delta' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/13'
    );
  });

  it('wraps around and follows the side that is on top', () => {
    // CT on top: Charlie, Alpha, Bravo, Delta
    setup(12, { topSide: 'CT' });

    expect(
      screen.getByRole('link', { name: 'Previous: Delta' })
    ).toHaveAttribute('href', '/stratbook/nuke/13');
    expect(screen.getByRole('link', { name: 'Next: Alpha' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/10'
    );
  });

  it('offers no previous/next when the map has a single strat', () => {
    provider.useStratbookContext.mockReturnValue(
      buildStratbookContext({
        book: makeStratbook({ maps: [map], strats: [tFirst] }),
      })
    );
    render(<StratDetail slug="nuke" stratId={10} />);

    expect(screen.queryByRole('link', { name: /Previous/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Next/ })).toBeNull();
  });
});

describe('StratDetail inactive strat', () => {
  const parked = makeStrat({
    id: 14,
    mapId: 1,
    side: 'T',
    name: 'Echo',
    isActive: false,
  });
  const withParked = makeStratbook({
    maps: [map],
    strats: [tFirst, tSecond, parked, ctOnly],
  });

  it('sets an active strat inactive from the strat options', async () => {
    const context = setup(11);
    expect(screen.queryByRole('status')).toBeNull();

    const user = await openStratMenu();
    await user.click(screen.getByRole('menuitem', { name: /Set inactive/ }));

    await waitFor(() => {
      expect(context.setStratActive).toHaveBeenCalledWith(11, false);
    });
  });

  it('says that the strat is inactive and offers the way back', async () => {
    const context = setup(14, { book: withParked });

    expect(screen.getByRole('status')).toHaveTextContent(/Inactive/);
    expect(screen.getByText(/Nuke · inactive/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Set active' }));

    expect(context.setStratActive).toHaveBeenCalledWith(14, true);
  });

  it('offers "Set active" in the strat options too', async () => {
    const context = setup(14, { book: withParked });

    const user = await openStratMenu();
    await user.click(screen.getByRole('menuitem', { name: /Set active/ }));

    await waitFor(() => {
      expect(context.setStratActive).toHaveBeenCalledWith(14, true);
    });
  });

  it('skips inactive strats in previous/next', () => {
    // active order: Alpha, Bravo, Charlie
    setup(11, { book: withParked });

    expect(screen.getByRole('link', { name: 'Next: Charlie' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/12'
    );
  });

  it('leads from an inactive strat back into the active ones', () => {
    setup(14, { book: withParked });

    expect(
      screen.getByRole('link', { name: 'Previous: Charlie' })
    ).toHaveAttribute('href', '/stratbook/nuke/12');
    expect(screen.getByRole('link', { name: 'Next: Alpha' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/10'
    );
  });
});

describe('StratDetail name', () => {
  it('is a heading you can type into directly', () => {
    const context = setup(11);

    const name = screen.getByRole('textbox', { name: 'Strat name' });
    expect(name).toHaveValue('Bravo');
    expect(screen.getByRole('heading', { level: 2 })).toContainElement(name);

    fireEvent.change(name, { target: { value: 'Bravo fast' } });
    expect(context.setStratField).toHaveBeenCalledWith(
      11,
      'name',
      'Bravo fast'
    );
  });

  it('saves when the name is left, and Enter leaves it', async () => {
    const context = setup(11);
    const user = userEvent.setup();

    const name = screen.getByRole('textbox', { name: 'Strat name' });
    await user.click(name);
    expect(context.flush).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');

    expect(name).not.toHaveFocus();
    expect(context.flush).toHaveBeenCalledTimes(1);
  });

  it('keeps typing in the name on other keys', async () => {
    setup(11);
    const user = userEvent.setup();

    const name = screen.getByRole('textbox', { name: 'Strat name' });
    await user.click(name);
    await user.keyboard('x');

    expect(name).toHaveFocus();
  });
});

describe('StratDetail note', () => {
  it('offers to add a note when there is none, and opens a text box for it', async () => {
    const context = setup(10);

    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '+ Add a note' }));

    const note = screen.getByRole('textbox', { name: 'Note' });
    expect(note).toHaveFocus();
    fireEvent.change(note, { target: { value: 'Bad spawns' } });
    expect(context.setStratField).toHaveBeenCalledWith(
      10,
      'note',
      'Bad spawns'
    );
  });

  it('shows an existing note as a card with real links', () => {
    setup(11);

    expect(screen.getByRole('button', { name: 'Edit note' })).toBeVisible();
    expect(screen.getByRole('link', { name: /example\.com/ })).toHaveAttribute(
      'href',
      'https://example.com/vod'
    );
    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
  });

  it('turns the note into a text box when it is clicked', async () => {
    setup(11);

    await userEvent.click(screen.getByText(/Bad spawns: watch/));

    const note = screen.getByRole('textbox', { name: 'Note' });
    expect(note).toHaveValue('Bad spawns: watch https://example.com/vod now');
    expect(note).toHaveFocus();
  });

  it('follows a link inside the note instead of starting to edit', () => {
    setup(11);

    // fireEvent: a real click would make jsdom try to navigate
    fireEvent.click(screen.getByRole('link', { name: /example\.com/ }));

    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
  });

  it('starts editing the note from the keyboard with Enter or Space', async () => {
    setup(11);
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Edit note' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('textbox', { name: 'Note' })).toBeInTheDocument();

    fireEvent.blur(screen.getByRole('textbox', { name: 'Note' }));
    screen.getByRole('button', { name: 'Edit note' }).focus();
    await user.keyboard(' ');
    expect(screen.getByRole('textbox', { name: 'Note' })).toBeInTheDocument();
  });

  it('ignores other keys on the note card, and keys pressed on its link', async () => {
    setup(11);
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Edit note' }).focus();
    await user.keyboard('a');
    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();

    fireEvent.keyDown(screen.getByRole('link', { name: /example\.com/ }), {
      key: 'Enter',
    });
    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
  });

  it('saves and returns to the card when the note is left', async () => {
    const context = setup(11);

    await userEvent.click(screen.getByText(/Bad spawns: watch/));
    fireEvent.blur(screen.getByRole('textbox', { name: 'Note' }));

    expect(context.flush).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeVisible();
  });

  it('leaves the note on Escape, but not on other keys', async () => {
    const context = setup(11);
    const user = userEvent.setup();

    await user.click(screen.getByText(/Bad spawns: watch/));
    await user.keyboard('!');
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('textbox', { name: 'Note' })).toBeNull();
    expect(context.flush).toHaveBeenCalledTimes(1);
  });
});

describe('StratDetail strat options', () => {
  it('switches the strat to the other side', async () => {
    const context = setup(11);

    const user = await openStratMenu();
    await user.click(
      screen.getByRole('menuitem', { name: /Switch to CT side/ })
    );

    await waitFor(() => {
      expect(context.setStratField).toHaveBeenCalledWith(11, 'side', 'CT');
    });
  });

  it('offers the T side for a CT strat', async () => {
    const context = setup(12);

    const user = await openStratMenu();
    await user.click(
      screen.getByRole('menuitem', { name: /Switch to T side/ })
    );

    await waitFor(() => {
      expect(context.setStratField).toHaveBeenCalledWith(12, 'side', 'T');
    });
  });

  it('leaves reordering to the overview: no move items in the menu', async () => {
    setup(11);

    await openStratMenu();

    expect(
      screen.queryByRole('menuitem', { name: /Move/ })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /Delete strat/ })
    ).toBeInTheDocument();
  });

  it('deletes only after a second, explicit confirmation', async () => {
    const context = setup(11);

    const user = await openStratMenu();
    await user.click(screen.getByRole('menuitem', { name: /Delete strat/ }));

    const confirm = await screen.findByRole('alertdialog', {
      name: 'Delete strat',
    });
    expect(confirm).toHaveTextContent('Delete Bravo for everyone?');
    expect(context.removeStrat).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Yes, delete/ }));

    expect(context.removeStrat).toHaveBeenCalledWith(11);
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/stratbook/nuke');
    });
  });

  it('can back out of deleting', async () => {
    const context = setup(11);

    const user = await openStratMenu();
    await user.click(screen.getByRole('menuitem', { name: /Delete strat/ }));
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(context.removeStrat).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('names an unnamed strat generically in the confirmation', async () => {
    provider.useStratbookContext.mockReturnValue(
      buildStratbookContext({
        book: makeStratbook({
          maps: [map],
          strats: [makeStrat({ id: 30, mapId: 1, side: 'T', name: '' })],
        }),
      })
    );
    render(<StratDetail slug="nuke" stratId={30} />);

    const user = await openStratMenu();
    await user.click(screen.getByRole('menuitem', { name: /Delete strat/ }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Delete this strat for everyone?'
    );
  });
});
