import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  makePlayer,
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
const other = makeStrat({
  id: 12,
  mapId: 1,
  rows: [makeStratRow({ id: 200, stratId: 12, who: 'Toby', color: 'yellow' })],
});
// the planner's players: only these can be linked to a row
const tobi = makePlayer({ id: 1, name: 'Tobi', color: 'yellow' });
const benched = makePlayer({ id: 2, name: 'Benched', isActive: 0 });
const book = makeStratbook({
  maps: [map],
  strats: [strat, other],
  players: [tobi, benched],
});
// a strat whose first row is linked to the planner player Tobi
const linked = makeStratRow({
  id: 300,
  stratId: 13,
  playerId: 1,
  who: 'Tobi',
  color: 'yellow',
});
const linkedStrat = makeStrat({ id: 13, mapId: 1, rows: [linked] });
const dimi = makePlayer({ id: 3, name: 'Dimi', color: 'blue' });
const pickerBook = makeStratbook({
  maps: [map],
  strats: [strat, other],
  players: [tobi, benched, dimi],
});

function renderRows() {
  provider.useStratbookContext.mockReturnValue(buildStratbookContext({ book }));
  return render(<StratRows strat={strat} />);
}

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

  it('links a row to the planner player whose exact name is typed', () => {
    const context = setup();

    fireEvent.change(screen.getByLabelText('Who (row 2)'), {
      target: { value: 'tobi' },
    });

    expect(context.setRowPlayer).toHaveBeenCalledWith(101, tobi);
    // the player's name is used, not the typed spelling
    expect(context.setRowField).not.toHaveBeenCalled();
  });

  it('keeps other text as free text without linking', () => {
    const context = setup();

    fireEvent.change(screen.getByLabelText('Who (row 2)'), {
      target: { value: 'Tobi / Yush' },
    });

    expect(context.setRowPlayer).not.toHaveBeenCalled();
    expect(context.setRowField).toHaveBeenCalledWith(101, 'who', 'Tobi / Yush');
  });

  it('does not link while a space is being typed after the name', () => {
    const context = setup();

    fireEvent.change(screen.getByLabelText('Who (row 2)'), {
      target: { value: 'Tobi ' },
    });

    expect(context.setRowPlayer).not.toHaveBeenCalled();
    expect(context.setRowField).toHaveBeenCalledWith(101, 'who', 'Tobi ');
  });

  it('never links a spawn row or an inactive player', () => {
    const context = setup();

    fireEvent.change(screen.getByLabelText('Who (row 3)'), {
      target: { value: 'Tobi' },
    });
    fireEvent.change(screen.getByLabelText('Who (row 2)'), {
      target: { value: 'Benched' },
    });

    expect(context.setRowPlayer).not.toHaveBeenCalled();
    expect(context.setRowField).toHaveBeenCalledWith(102, 'who', 'Tobi');
    expect(context.setRowField).toHaveBeenCalledWith(101, 'who', 'Benched');
  });

  it('unlinks a linked row when its name is edited into something else', () => {
    const context = setup(linkedStrat);

    fireEvent.change(screen.getByLabelText('Who (row 1)'), {
      target: { value: 'Tobi / Yush' },
    });

    expect(context.setRowPlayer).toHaveBeenCalledWith(300, null);
    expect(context.setRowField).toHaveBeenCalledWith(300, 'who', 'Tobi / Yush');
  });

  it('shows a ring on the name while the link is being saved', () => {
    setup(linkedStrat, { pendingKeys: new Set(['row:300:playerId']) });

    expect(screen.getByLabelText('Who (row 1)').className).toContain('ring');
  });

  it('only saves when the name cell is left, without touching the colour', () => {
    const context = setup();

    fireEvent.blur(screen.getByLabelText('Who (row 2)'));

    expect(context.flush).toHaveBeenCalledTimes(1);
    expect(context.setRowField).not.toHaveBeenCalled();
    expect(context.setPlayerColor).not.toHaveBeenCalled();
  });

  it('offers every active planner player in the picker, whoever is set', async () => {
    setup(linkedStrat, { book: pickerBook });
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Pick player (row 1)' }).focus();
    await user.keyboard('{Enter}');

    expect(
      (await screen.findAllByRole('menuitem')).map(item => item.textContent)
    ).toEqual(['Tobi✓', 'Dimi']);
  });

  it('swaps the player of a row with one pick', async () => {
    const context = setup(linkedStrat, { book: pickerBook });
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Pick player (row 1)' }).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitem', { name: 'Dimi' }));

    await waitFor(() => {
      expect(context.setRowPlayer).toHaveBeenCalledExactlyOnceWith(300, dimi);
    });
  });

  it('lets the same player take several rows of a strat', async () => {
    const twice = makeStrat({
      id: 14,
      mapId: 1,
      rows: [linked, makeStratRow({ id: 301, stratId: 14, who: 'Yush' })],
    });
    const context = setup(twice, { book: pickerBook });
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Pick player (row 2)' }).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitem', { name: 'Tobi' }));

    await waitFor(() => {
      expect(context.setRowPlayer).toHaveBeenCalledExactlyOnceWith(301, tobi);
    });
  });

  it('does nothing when the current player is picked again', async () => {
    const context = setup(linkedStrat, { book: pickerBook });
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Pick player (row 1)' }).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitem', { name: /Tobi/ }));

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
    expect(context.setRowPlayer).not.toHaveBeenCalled();
  });

  it('has a player picker on fixed-player rows only', () => {
    setup();

    expect(
      screen.getByRole('button', { name: 'Pick player (row 1)' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pick player (row 3)' })
    ).not.toBeInTheDocument();
  });

  it('marks the row of the selected player as "You"', () => {
    setup(strat, { me: makePlayer({ name: 'yush' }) });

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
    expect(context.setPlayerColor).not.toHaveBeenCalled();
  });

  it('changes the colour of a linked row on its player, for every strat', async () => {
    const context = setup(linkedStrat);

    const user = await openRowMenu('Tobi');
    expect(
      screen.getByRole('group', { name: 'Colour of Tobi in every strat' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'purple' }));

    await waitFor(() => {
      expect(context.setPlayerColor).toHaveBeenCalledWith(1, 'purple');
    });
    expect(context.setRowField).not.toHaveBeenCalled();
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
      screen.getByText(`${MAX_ROWS_PER_STRAT} rows is the maximum.`)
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
        'Click any cell to edit · Enter moves down · ▾ swaps the player · click a marker for type and colour'
      )
    ).toBeInTheDocument();
  });

  it('still works before the book is loaded (nobody to link to yet)', () => {
    const context = setup(strat, { book: null });

    fireEvent.change(screen.getByLabelText('Who (row 2)'), {
      target: { value: 'Tobi' },
    });

    expect(context.setRowPlayer).not.toHaveBeenCalled();
    expect(context.setRowField).toHaveBeenCalledWith(101, 'who', 'Tobi');
  });
});
