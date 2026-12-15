import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeStratMap, makeStratbook } from '@/test-utils/factories';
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

import { StratbookHome } from './StratbookHome';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StratbookHome', () => {
  it('goes to the first map of the book', async () => {
    renderWithStratbook(<StratbookHome />, {
      book: makeStratbook({
        maps: [
          makeStratMap({ slug: 'ancient', name: 'Ancient' }),
          makeStratMap({ slug: 'nuke', name: 'Nuke' }),
        ],
      }),
    });

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/stratbook/ancient')
    );
    expect(
      screen.getByRole('status', { name: 'Opening stratbook' })
    ).toBeInTheDocument();
  });

  it('waits without redirecting while the book is still loading', () => {
    renderWithStratbook(<StratbookHome />, { book: null });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('offers to create the first map when the book is empty', async () => {
    const user = userEvent.setup();
    const created = makeStratMap({ slug: 'overpass', name: 'Overpass' });
    const { ctx } = renderWithStratbook(<StratbookHome />);
    vi.mocked(ctx.addMap).mockResolvedValue(created);

    expect(
      screen.getByRole('heading', { name: 'Start your stratbook' })
    ).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('New map name'), 'Overpass');
    await user.click(screen.getByRole('button', { name: /Add map/ }));

    expect(ctx.addMap).toHaveBeenCalledWith('Overpass');
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith('/stratbook/overpass')
    );
  });
});
