import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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

// The gallery and the editor have their own tests; here they are probes that
// expose the props the detail screen hands them.
vi.mock('./PictureGallery', () => ({
  PictureGallery: ({ editing }: { editing: boolean }) => (
    <div data-testid="gallery">{editing ? 'editing' : 'viewing'}</div>
  ),
}));
vi.mock('./StratEditor', () => ({
  StratEditor: ({
    canMoveUp,
    canMoveDown,
    onDone,
    onDeleted,
  }: {
    canMoveUp: boolean;
    canMoveDown: boolean;
    onDone: () => void;
    onDeleted: () => void;
  }) => (
    <div data-testid="editor">
      {`up:${canMoveUp} down:${canMoveDown}`}
      <button onClick={onDone}>probe done</button>
      <button onClick={onDeleted}>probe deleted</button>
    </div>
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
  note: 'Bad spawns: open windows',
  rows: [
    makeStratRow({
      id: 100,
      stratId: 11,
      who: 'Yush',
      position: 'Silo',
      job: 'Smoke outside',
    }),
    makeStratRow({
      id: 101,
      stratId: 11,
      kind: 'spawn',
      who: '1st spawn',
      position: '',
      job: '',
    }),
  ],
});
const ctOnly = makeStrat({ id: 12, mapId: 1, side: 'CT', name: 'Charlie' });
const book = makeStratbook({ maps: [map], strats: [tFirst, tSecond, ctOnly] });

function setup(
  stratId: number,
  overrides: Parameters<typeof buildStratbookContext>[0] = {}
) {
  const context = buildStratbookContext({ book, ...overrides });
  provider.useStratbookContext.mockReturnValue(context);
  render(<StratDetail slug="nuke" stratId={stratId} />);
  return context;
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

  it('shows side, position in the side list, name, type and note', () => {
    setup(11);

    expect(screen.getByText('T side')).toBeInTheDocument();
    expect(screen.getByText('Nuke · strat 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bravo' })).toBeInTheDocument();
    expect(screen.getByText('Mixed')).toBeInTheDocument();
    expect(screen.getByText('Bad spawns: open windows')).toBeInTheDocument();
    expect(screen.getByTestId('gallery')).toHaveTextContent('viewing');
  });

  it('lists every row both as a table and as stacked phone rows', () => {
    setup(11);

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3); // header + 2
    expect(within(rows[1]).getByText('Yush')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Silo')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Smoke outside')).toBeInTheDocument();
    // empty cells show a dash in the table, and spawn rows are announced
    expect(within(rows[2]).getAllByText('–')).toHaveLength(2);
    expect(within(rows[2]).getByText('By spawn:')).toBeInTheDocument();

    const stacked = screen.getAllByRole('list')[0];
    expect(within(stacked).getAllByRole('listitem')).toHaveLength(2);
    expect(within(stacked).getByText('Smoke outside')).toBeInTheDocument();
  });

  it('marks the row of the selected player as "You"', () => {
    setup(11, { me: 'yush' });

    const table = screen.getByRole('table');
    expect(within(table).getByText('You')).toBeInTheDocument();
    expect(within(table).getByText('You:')).toBeInTheDocument();
  });

  it('marks no row when nobody is selected', () => {
    setup(11);
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });

  it('invites to edit when the strat has no rows', () => {
    setup(10);

    expect(
      screen.getByText('No rows yet. Press Edit to add who does what.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('links previous and next in overview order (top side first)', () => {
    setup(11);

    expect(
      screen.getByRole('link', { name: 'Previous: Alpha' })
    ).toHaveAttribute('href', '/stratbook/nuke/10');
    expect(screen.getByRole('link', { name: 'Next: Charlie' })).toHaveAttribute(
      'href',
      '/stratbook/nuke/12'
    );
  });

  it('wraps around and follows the side that is on top', () => {
    // CT on top: Charlie, Alpha, Bravo
    setup(12, { topSide: 'CT' });

    expect(
      screen.getByRole('link', { name: 'Previous: Bravo' })
    ).toHaveAttribute('href', '/stratbook/nuke/11');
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

  it('enters edit mode for this strat when Edit is pressed', async () => {
    const context = setup(11);

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(context.setEditingStratId).toHaveBeenCalledWith(11);
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  it('shows the editor instead of the read view while editing this strat', () => {
    setup(11, { editingStratId: 11 });

    // Bravo is the last of two T strats: it can move up but not down
    expect(screen.getByTestId('editor')).toHaveTextContent(
      'up:true down:false'
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByTestId('gallery')).toHaveTextContent('editing');
  });

  it('stays in read mode while a different strat is being edited', () => {
    setup(11, { editingStratId: 10 });
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
  });

  it('leaves edit mode on Done, and returns to the overview after a delete', async () => {
    const context = setup(11, { editingStratId: 11 });

    await userEvent.click(screen.getByRole('button', { name: 'probe done' }));
    expect(context.setEditingStratId).toHaveBeenCalledWith(null);
    expect(router.replace).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole('button', { name: 'probe deleted' })
    );
    expect(router.replace).toHaveBeenCalledWith('/stratbook/nuke');
  });
});
