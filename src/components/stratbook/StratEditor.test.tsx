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
import { MAX_ROWS_PER_STRAT } from '@/lib/stratbook';

const provider = vi.hoisted(() => ({ useStratbookContext: vi.fn() }));
vi.mock('./StratbookProvider', () => provider);

import { StratEditor } from './StratEditor';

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
  note: 'old note',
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
  props: Partial<Parameters<typeof StratEditor>[0]> = {},
  overrides: Parameters<typeof buildStratbookContext>[0] = {}
) {
  const context = buildStratbookContext({ book, ...overrides });
  provider.useStratbookContext.mockReturnValue(context);
  const onDone = vi.fn();
  const onDeleted = vi.fn();
  render(
    <StratEditor
      strat={strat}
      canMoveUp
      canMoveDown
      onDone={onDone}
      onDeleted={onDeleted}
      {...props}
    />
  );
  return { context, onDone, onDeleted };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StratEditor fields', () => {
  it('sends name and note edits for this strat and saves on blur', () => {
    const { context } = setup();

    const name = screen.getByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Bravo fast' } });
    expect(context.setStratField).toHaveBeenCalledWith(
      11,
      'name',
      'Bravo fast'
    );

    const note = screen.getByLabelText(/^Note/);
    fireEvent.change(note, { target: { value: 'new note' } });
    expect(context.setStratField).toHaveBeenCalledWith(11, 'note', 'new note');

    expect(context.flush).not.toHaveBeenCalled();
    fireEvent.blur(name);
    fireEvent.blur(note);
    expect(context.flush).toHaveBeenCalledTimes(2);
  });

  it('switches the side', async () => {
    const { context } = setup();

    expect(screen.getByRole('button', { name: 'T side' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await userEvent.click(screen.getByRole('button', { name: 'CT side' }));

    expect(context.setStratField).toHaveBeenCalledWith(11, 'side', 'CT');
  });

  it('sends who, position and job edits for the right row', () => {
    const { context } = setup();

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

  it('saves a row field as soon as it loses focus', () => {
    const { context } = setup();

    fireEvent.blur(screen.getByLabelText('Position (row 1)'));
    fireEvent.blur(screen.getByLabelText('Job (row 1)'));
    fireEvent.blur(screen.getByLabelText('Who (row 1)'));

    expect(context.flush).toHaveBeenCalledTimes(3);
  });

  it('gives a known player their usual colour when the name field is left', () => {
    const { context } = setup();

    fireEvent.blur(screen.getByLabelText('Who (row 2)'));

    expect(context.setRowField).toHaveBeenCalledWith(101, 'color', 'yellow');
  });

  it('keeps a colour that was chosen, and never colours spawn rows by name', () => {
    const { context } = setup();

    fireEvent.blur(screen.getByLabelText('Who (row 1)')); // already green
    fireEvent.blur(screen.getByLabelText('Who (row 3)')); // spawn slot

    expect(context.setRowField).not.toHaveBeenCalled();
  });

  it('suggests roster names only on fixed-player rows', () => {
    setup();

    expect(screen.getByLabelText('Who (row 1)')).toHaveAttribute('list');
    expect(screen.getByLabelText('Who (row 3)')).not.toHaveAttribute('list');
  });

  it('toggles a row between fixed player and spawn slot', async () => {
    const { context } = setup();

    await userEvent.click(
      screen.getByRole('button', { name: 'Yush: fixed player. Switch' })
    );
    await userEvent.click(
      screen.getByRole('button', { name: '1st spawn: taken by spawn. Switch' })
    );

    expect(context.setRowField).toHaveBeenCalledWith(100, 'kind', 'spawn');
    expect(context.setRowField).toHaveBeenCalledWith(102, 'kind', 'player');
  });

  it('changes the marker colour from the colour menu', async () => {
    const { context } = setup();
    const user = userEvent.setup();

    // Radix opens the menu on keyboard activation; pointer events are not
    // fully emulated by jsdom
    screen.getByRole('button', { name: 'Colour of Yush: green' }).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitem', { name: 'purple' }));

    await waitFor(() => {
      expect(context.setRowField).toHaveBeenCalledWith(100, 'color', 'purple');
    });
  });
});

describe('StratEditor rows', () => {
  it('adds player and spawn rows', async () => {
    const { context } = setup();

    await userEvent.click(screen.getByRole('button', { name: /Player row/ }));
    await userEvent.click(screen.getByRole('button', { name: /Spawn row/ }));

    expect(context.addRow).toHaveBeenNthCalledWith(1, 11, 'player');
    expect(context.addRow).toHaveBeenNthCalledWith(2, 11, 'spawn');
  });

  it('stops offering new rows at the row limit', () => {
    const rows = Array.from({ length: MAX_ROWS_PER_STRAT }, (_, index) =>
      makeStratRow({ id: 300 + index, stratId: 11 })
    );
    setup({ strat: { ...strat, rows } });

    expect(screen.getByRole('button', { name: /Player row/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Spawn row/ })).toBeDisabled();
    expect(
      screen.getByText(`${MAX_ROWS_PER_STRAT} rows is the maximum.`)
    ).toBeInTheDocument();
  });

  it('prompts for a first row when the strat is empty', () => {
    setup({ strat: { ...strat, rows: [] } });

    expect(
      screen.getByText('No rows yet. Add a fixed player or a spawn slot.')
    ).toBeInTheDocument();
  });

  it('moves and removes rows', async () => {
    const { context } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Move Toby up' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Move Toby down' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove Toby' }));

    expect(context.moveRow).toHaveBeenNthCalledWith(1, 11, 101, -1);
    expect(context.moveRow).toHaveBeenNthCalledWith(2, 11, 101, 1);
    expect(context.removeRow).toHaveBeenCalledWith(11, 101);
  });

  it('cannot move the first row up or the last row down', () => {
    setup();

    expect(screen.getByRole('button', { name: 'Move Yush up' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move 1st spawn down' })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move Yush down' })
    ).toBeEnabled();
  });

  it('labels the controls of an unnamed row by its number', () => {
    setup({
      strat: { ...strat, rows: [makeStratRow({ id: 400, who: '' })] },
    });

    expect(
      screen.getByRole('button', { name: 'Remove row 1' })
    ).toBeInTheDocument();
  });
});

describe('StratEditor strat actions', () => {
  it('moves the strat earlier and later', async () => {
    const { context } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Move earlier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move later' }));

    expect(context.moveStrat).toHaveBeenNthCalledWith(1, 11, -1);
    expect(context.moveStrat).toHaveBeenNthCalledWith(2, 11, 1);
  });

  it('disables moving at the ends of the side list', () => {
    setup({ canMoveUp: false, canMoveDown: false });

    expect(screen.getByRole('button', { name: 'Move earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move later' })).toBeDisabled();
  });

  it('deletes only after a second, explicit confirmation', async () => {
    const { context, onDeleted } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Delete strat' }));
    expect(context.removeStrat).not.toHaveBeenCalled();
    expect(
      screen.getByText('Delete this strat for everyone?')
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(context.removeStrat).toHaveBeenCalledWith(11);
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it('can back out of deleting', async () => {
    const { context, onDeleted } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Delete strat' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByRole('button', { name: 'Delete strat' })
    ).toBeInTheDocument();
    expect(context.removeStrat).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('saves pending edits and leaves edit mode on Done', async () => {
    const { context, onDone } = setup();

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(context.flush).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
