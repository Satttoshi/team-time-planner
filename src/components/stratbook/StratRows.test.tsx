import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  makeStrat,
  makeStratbook,
  makeStratMap,
  makeStratRow,
} from '@/test-utils/factories';
import { buildStratbookContext } from '@/test-utils/stratbookTestContext';
import { MAX_ROWS_PER_STRAT, type StratWithRows } from '@/lib/stratbook';

const provider = vi.hoisted(() => ({ useStratbookContext: vi.fn() }));
vi.mock('./StratbookProvider', () => provider);

import { StratRows } from './StratRows';

const map = makeStratMap({ id: 1, slug: 'nuke', name: 'Nuke' });
const yush = makeStratRow({
  id: 100,
  stratId: 11,
  who: 'Yush',
  position: 'Silo',
  job: 'Smoke',
  color: 'green',
});
const newcomer = makeStratRow({
  id: 101,
  stratId: 11,
  who: 'Toby',
  color: 'gray',
});
const spawn = makeStratRow({
  id: 102,
  stratId: 11,
  kind: 'spawn',
  who: '1st spawn',
});
const strat = makeStrat({
  id: 11,
  mapId: 1,
  side: 'T',
  name: 'Bravo',
  rows: [yush, newcomer, spawn],
});
// another strat gives Toby a usual colour (yellow)
const other = makeStrat({
  id: 12,
  mapId: 1,
  rows: [makeStratRow({ id: 200, stratId: 12, who: 'Toby', color: 'yellow' })],
});
const book = makeStratbook({ maps: [map], strats: [strat, other] });

function setup(
  shown: StratWithRows = strat,
  overrides: Parameters<typeof buildStratbookContext>[0] = {}
) {
  const context = buildStratbookContext({ book, ...overrides });
  provider.useStratbookContext.mockReturnValue(context);
  render(<StratRows strat={shown} />);
  return context;
}

/** Radix opens menus on keyboard activation; jsdom lacks its pointer events. */
async function openRowMenu(label: string) {
  const user = userEvent.setup();
  screen.getByRole('button', { name: `Row options for ${label}` }).focus();
  await user.keyboard('{Enter}');
  await screen.findByRole('menu');
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StratRows cells', () => {
  it('shows every value in a cell that can be edited right away', () => {
    setup();

    expect(screen.getByLabelText('Who (row 1)')).toHaveValue('Yush');
    expect(screen.getByLabelText('Position (row 1)')).toHaveValue('Silo');
    expect(screen.getByLabelText('Job (row 1)')).toHaveValue('Smoke');
    expect(screen.getByLabelText('Who (row 3)')).toHaveValue('1st spawn');
    expect(screen.getByLabelText('Who (row 1)')).toBeEnabled();
  });

  it('sends who, position and job edits for the right row', () => {
    const context = setup();

    fireEvent.change(screen.getByLabelText('Who (row 1)'), {
      target: { value: 'Yushi' },
    });
    fireEvent.change(screen.getByLabelText('Position (row 1)'), {
      target: { value: 'Outside' },
    });
    fireEvent.change(screen.getByLabelText('Job (row 3)'), {
      target: { value: 'Flash' },
    });

    expect(context.setRowField).toHaveBeenCalledWith(100, 'who', 'Yushi');
    expect(context.setRowField).toHaveBeenCalledWith(
      100,
      'position',
      'Outside'
    );
    expect(context.setRowField).toHaveBeenCalledWith(102, 'job', 'Flash');
  });

  it('saves a cell as soon as it loses focus', () => {
    const context = setup();

    fireEvent.blur(screen.getByLabelText('Position (row 1)'));
    fireEvent.blur(screen.getByLabelText('Job (row 1)'));
    fireEvent.blur(screen.getByLabelText('Who (row 1)'));

    expect(context.flush).toHaveBeenCalledTimes(3);
  });

  it('gives a known player their usual colour when the name cell is left', () => {
    const context = setup();

    fireEvent.blur(screen.getByLabelText('Who (row 2)'));

    expect(context.setRowField).toHaveBeenCalledWith(101, 'color', 'yellow');
  });

  it('keeps a colour that was chosen, and never colours spawn rows by name', () => {
    const context = setup();

    fireEvent.blur(screen.getByLabelText('Who (row 1)')); // already green
    fireEvent.blur(screen.getByLabelText('Who (row 3)')); // spawn slot

    expect(context.setRowField).not.toHaveBeenCalled();
  });

  it('suggests roster names only on fixed-player rows', () => {
    setup();

    expect(screen.getByLabelText('Who (row 1)')).toHaveAttribute('list');
    expect(screen.getByLabelText('Who (row 3)')).not.toHaveAttribute('list');
  });

  it('marks the row of the selected player as "You"', () => {
    setup(strat, { me: 'yush' });

    expect(screen.getAllByText('You')).toHaveLength(1);
    expect(screen.getByText('You:')).toBeInTheDocument();
    const [mine, ...others] = screen.getAllByRole('listitem');
    expect(mine).toHaveAttribute('data-mine', 'true');
    for (const row of others) {
      expect(row).toHaveAttribute('data-mine', 'false');
    }
  });

  it('marks no row when nobody is selected', () => {
    setup();
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });
});

describe('StratRows keyboard', () => {
  it('moves down the column on Enter, like a spreadsheet', async () => {
    setup();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText('Position (row 1)'));
    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Position (row 2)')).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Position (row 3)')).toHaveFocus();
  });

  it('moves up the column on Shift+Enter', async () => {
    setup();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText('Job (row 2)'));
    await user.keyboard('{Shift>}{Enter}{/Shift}');

    expect(screen.getByLabelText('Job (row 1)')).toHaveFocus();
  });

  it('leaves the cell (and saves) on Enter in the last row', async () => {
    const context = setup();
    const user = userEvent.setup();

    const last = screen.getByLabelText('Who (row 3)');
    await user.click(last);
    await user.keyboard('{Enter}');

    expect(last).not.toHaveFocus();
    expect(context.flush).toHaveBeenCalled();
  });

  it('does not put a line break into the job on Enter', async () => {
    const context = setup();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText('Job (row 1)'));
    await user.keyboard('{Enter}');

    expect(context.setRowField).not.toHaveBeenCalled();
  });

  it('types normally for every other key', async () => {
    const context = setup();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText('Position (row 2)'));
    await user.keyboard('A');

    expect(context.setRowField).toHaveBeenCalledWith(101, 'position', 'A');
    expect(screen.getByLabelText('Position (row 2)')).toHaveFocus();
  });
});

describe('StratRows row options', () => {
  it('switches a row between fixed player and spawn slot', async () => {
    const context = setup();

    const user = await openRowMenu('Yush');
    await user.click(screen.getByRole('menuitem', { name: /Taken by spawn/ }));

    await waitFor(() => {
      expect(context.setRowField).toHaveBeenCalledWith(100, 'kind', 'spawn');
    });
  });

  it('changes the marker colour', async () => {
    const context = setup();

    const user = await openRowMenu('Yush');
    await user.click(screen.getByRole('menuitem', { name: 'purple' }));

    await waitFor(() => {
      expect(context.setRowField).toHaveBeenCalledWith(100, 'color', 'purple');
    });
  });

  it('moves a row up and down', async () => {
    const context = setup();

    let user = await openRowMenu('Toby');
    await user.click(screen.getByRole('menuitem', { name: /Move up/ }));
    await waitFor(() => {
      expect(context.moveRow).toHaveBeenCalledWith(11, 101, -1);
    });

    user = await openRowMenu('Toby');
    await user.click(screen.getByRole('menuitem', { name: /Move down/ }));
    await waitFor(() => {
      expect(context.moveRow).toHaveBeenCalledWith(11, 101, 1);
    });
  });

  it('cannot move the first row up', async () => {
    setup();

    await openRowMenu('Yush');

    expect(screen.getByRole('menuitem', { name: /Move up/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(
      screen.getByRole('menuitem', { name: /Move down/ })
    ).not.toHaveAttribute('aria-disabled');
  });

  it('cannot move the last row down', async () => {
    setup();

    await openRowMenu('1st spawn');

    expect(screen.getByRole('menuitem', { name: /Move down/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('deletes a row', async () => {
    const context = setup();

    const user = await openRowMenu('Toby');
    await user.click(screen.getByRole('menuitem', { name: /Delete row/ }));

    await waitFor(() => {
      expect(context.removeRow).toHaveBeenCalledWith(11, 101);
    });
  });

  it('removes a row with its own remove button, without opening the menu', async () => {
    const context = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Remove Toby' }));

    expect(context.removeRow).toHaveBeenCalledExactlyOnceWith(11, 101);
  });

  it('labels the options of an unnamed row by its number', () => {
    setup({ ...strat, rows: [makeStratRow({ id: 400, who: '' })] });

    expect(
      screen.getByRole('button', { name: 'Row options for row 1' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove row 1' })
    ).toBeInTheDocument();
  });
});

describe('StratRows adding rows', () => {
  it('adds player and spawn rows', async () => {
    const context = setup();

    await userEvent.click(screen.getByRole('button', { name: /Player row/ }));
    await userEvent.click(screen.getByRole('button', { name: /Spawn row/ }));

    expect(context.addRow).toHaveBeenNthCalledWith(1, 11, 'player');
    expect(context.addRow).toHaveBeenNthCalledWith(2, 11, 'spawn');
  });

  it('stops offering new rows at the row limit', () => {
    const rows = Array.from({ length: MAX_ROWS_PER_STRAT }, (_, index) =>
      makeStratRow({ id: 300 + index, stratId: 11 })
    );
    setup({ ...strat, rows });

    expect(screen.getByRole('button', { name: /Player row/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Spawn row/ })).toBeDisabled();
    expect(
      screen.getByText(
        `${MAX_ROWS_PER_STRAT} rows is the maximum (one per player).`
      )
    ).toBeInTheDocument();
  });

  it('prompts for a first row when the strat is empty', () => {
    setup({ ...strat, rows: [] });

    expect(
      screen.getByText('No rows yet. Add who does what below.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Player row/ })).toBeEnabled();
  });

  it('explains how to edit while there is room for more rows', () => {
    setup();

    expect(
      screen.getByText(
        'Click any cell to edit · Enter moves down · click a marker for type and colour'
      )
    ).toBeInTheDocument();
  });

  it('still works before the book is loaded (no name suggestions yet)', () => {
    const context = setup(strat, { book: null });

    fireEvent.blur(screen.getByLabelText('Who (row 2)'));

    expect(context.setRowField).not.toHaveBeenCalled();
  });
});
