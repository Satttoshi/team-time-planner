import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeStrat, makeStratMap, makeStratbook } from '@/test-utils/factories';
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

import { ManageMapsDialog } from './ManageMapsDialog';

const ancient = makeStratMap({ id: 1, slug: 'ancient', name: 'Ancient' });
const mirage = makeStratMap({ id: 2, slug: 'mirage', name: 'Mirage' });
const nuke = makeStratMap({ id: 3, slug: 'nuke', name: 'Nuke' });

function threeMaps() {
  return makeStratbook({
    maps: [ancient, mirage, nuke],
    strats: [
      makeStrat({ mapId: 1 }),
      makeStrat({ mapId: 1, side: 'CT' }),
      makeStrat({ mapId: 3 }),
    ],
  });
}

async function openDialog(overrides = {}) {
  const user = userEvent.setup();
  const { ctx } = renderWithStratbook(<ManageMapsDialog />, {
    book: threeMaps(),
    ...overrides,
  });
  await user.click(screen.getByRole('button', { name: 'Manage maps' }));
  const dialog = await screen.findByRole('dialog', { name: 'Maps' });
  return { user, ctx, dialog };
}

beforeEach(() => {
  vi.clearAllMocks();
  nav.params = {};
});

describe('ManageMapsDialog', () => {
  it('stays closed until the gear button is pressed', () => {
    renderWithStratbook(<ManageMapsDialog />, { book: threeMaps() });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists every map with its number of strats', async () => {
    const { dialog } = await openDialog();

    const items = within(dialog).getAllByRole('listitem');
    expect(items.map(item => item.textContent)).toEqual([
      'Ancient2 strats',
      'Mirage0 strats',
      'Nuke1 strat',
    ]);
  });

  it('says so when there are no maps yet', async () => {
    const { dialog } = await openDialog({ book: makeStratbook() });

    expect(within(dialog).getByText('No maps yet.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('listitem')).not.toBeInTheDocument();
  });

  describe('adding', () => {
    it('creates the map, closes the dialog and opens the new map', async () => {
      const { user, ctx, dialog } = await openDialog();
      vi.mocked(ctx.addMap).mockResolvedValue(
        makeStratMap({ slug: 'overpass', name: 'Overpass' })
      );

      await user.type(
        within(dialog).getByLabelText('New map name'),
        '  Overpass '
      );
      await user.click(within(dialog).getByRole('button', { name: /Add map/ }));

      expect(ctx.addMap).toHaveBeenCalledWith('Overpass');
      await waitFor(() =>
        expect(nav.router.push).toHaveBeenCalledWith('/stratbook/overpass')
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('cannot add a map without a name', async () => {
      const { user, ctx, dialog } = await openDialog();
      const add = within(dialog).getByRole('button', { name: /Add map/ });
      expect(add).toBeDisabled();

      await user.type(within(dialog).getByLabelText('New map name'), '   ');

      expect(add).toBeDisabled();
      expect(ctx.addMap).not.toHaveBeenCalled();
    });

    it('blocks a name that already exists, whatever its case', async () => {
      const { user, ctx, dialog } = await openDialog();

      await user.type(
        within(dialog).getByLabelText('New map name'),
        'nuke{Enter}'
      );

      expect(
        within(dialog).getByText('There already is a map with this name.')
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole('button', { name: /Add map/ })
      ).toBeDisabled();
      expect(ctx.addMap).not.toHaveBeenCalled();
    });

    it('keeps the dialog and the typed name when creating fails', async () => {
      const { user, ctx, dialog } = await openDialog();
      vi.mocked(ctx.addMap).mockResolvedValue(undefined);
      const input = within(dialog).getByLabelText('New map name');

      await user.type(input, 'Overpass{Enter}');

      await waitFor(() => expect(ctx.addMap).toHaveBeenCalled());
      expect(nav.router.push).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(input).toHaveValue('Overpass');
    });
  });

  describe('renaming', () => {
    it('renames and follows the open map to its new slug', async () => {
      nav.params = { map: 'mirage' };
      const { user, ctx, dialog } = await openDialog();
      vi.mocked(ctx.renameMap).mockResolvedValue({
        ...mirage,
        name: 'Mirage 2',
        slug: 'mirage-2',
      });

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Mirage' })
      );
      const input = within(dialog).getByLabelText('New name for Mirage');
      expect(input).toHaveValue('Mirage');
      await user.clear(input);
      await user.type(input, 'Mirage 2');
      await user.click(within(dialog).getByRole('button', { name: /Save/ }));

      expect(ctx.renameMap).toHaveBeenCalledWith(2, 'Mirage 2');
      await waitFor(() =>
        expect(nav.router.replace).toHaveBeenCalledWith('/stratbook/mirage-2')
      );
    });

    it('does not navigate when another map than the open one is renamed', async () => {
      nav.params = { map: 'ancient' };
      const { user, ctx, dialog } = await openDialog();
      vi.mocked(ctx.renameMap).mockResolvedValue({
        ...mirage,
        name: 'Mirage 2',
        slug: 'mirage-2',
      });

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Mirage' })
      );
      const input = within(dialog).getByLabelText('New name for Mirage');
      await user.clear(input);
      await user.type(input, 'Mirage 2{Enter}');

      await waitFor(() => expect(ctx.renameMap).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          within(dialog).queryByLabelText('New name for Mirage')
        ).not.toBeInTheDocument()
      );
      expect(nav.router.replace).not.toHaveBeenCalled();
    });

    it('saves nothing for an unchanged or empty name', async () => {
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Nuke' })
      );
      await user.click(within(dialog).getByRole('button', { name: /Save/ }));
      expect(ctx.renameMap).not.toHaveBeenCalled();

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Nuke' })
      );
      await user.clear(within(dialog).getByLabelText('New name for Nuke'));
      await user.click(within(dialog).getByRole('button', { name: /Save/ }));
      expect(ctx.renameMap).not.toHaveBeenCalled();
    });

    it('cancel discards the typed name', async () => {
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Nuke' })
      );
      await user.type(within(dialog).getByLabelText('New name for Nuke'), 'd');
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(ctx.renameMap).not.toHaveBeenCalled();

      await user.click(
        within(dialog).getByRole('button', { name: 'Rename Nuke' })
      );
      expect(within(dialog).getByLabelText('New name for Nuke')).toHaveValue(
        'Nuke'
      );
    });
  });

  describe('deleting', () => {
    it('asks first, naming how many strats go with the map', async () => {
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Delete Ancient' })
      );

      expect(
        within(dialog).getByText(/and its 2 strats\? This cannot be undone\./)
      ).toBeInTheDocument();
      expect(ctx.removeMap).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(ctx.removeMap).not.toHaveBeenCalled();
      expect(
        within(dialog).getByRole('button', { name: 'Delete Ancient' })
      ).toBeInTheDocument();
    });

    it('uses the singular and no strat clause where it fits', async () => {
      const { user, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Delete Nuke' })
      );
      expect(within(dialog).getByText(/and its 1 strat\?/)).toBeInTheDocument();

      await user.click(
        within(dialog).getByRole('button', { name: 'Delete Mirage' })
      );
      expect(
        within(dialog).queryByText(/its 0 strats/)
      ).not.toBeInTheDocument();
    });

    it('deletes the open map and leaves its page', async () => {
      nav.params = { map: 'ancient' };
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Delete Ancient' })
      );
      await user.click(
        within(dialog).getByRole('button', { name: /Yes, delete/ })
      );

      expect(ctx.removeMap).toHaveBeenCalledWith(1);
      await waitFor(() =>
        expect(nav.router.replace).toHaveBeenCalledWith('/stratbook')
      );
    });

    it('stays on the page when another map is deleted', async () => {
      nav.params = { map: 'nuke' };
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Delete Ancient' })
      );
      await user.click(
        within(dialog).getByRole('button', { name: /Yes, delete/ })
      );

      await waitFor(() => expect(ctx.removeMap).toHaveBeenCalledWith(1));
      expect(nav.router.replace).not.toHaveBeenCalled();
    });
  });

  describe('reordering', () => {
    it('cannot move the first map up or the last map down', async () => {
      const { dialog } = await openDialog();
      const button = (name: string) =>
        within(dialog).getByRole('button', { name });

      expect(button('Move Ancient up')).toBeDisabled();
      expect(button('Move Ancient down')).toBeEnabled();
      expect(button('Move Mirage up')).toBeEnabled();
      expect(button('Move Mirage down')).toBeEnabled();
      expect(button('Move Nuke up')).toBeEnabled();
      expect(button('Move Nuke down')).toBeDisabled();
    });

    it('moves a map one place in the chosen direction', async () => {
      const { user, ctx, dialog } = await openDialog();

      await user.click(
        within(dialog).getByRole('button', { name: 'Move Mirage up' })
      );
      expect(ctx.moveMap).toHaveBeenLastCalledWith(2, -1);

      await user.click(
        within(dialog).getByRole('button', { name: 'Move Mirage down' })
      );
      expect(ctx.moveMap).toHaveBeenLastCalledWith(2, 1);
    });
  });
});
