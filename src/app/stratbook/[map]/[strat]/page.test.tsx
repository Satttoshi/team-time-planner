import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/stratbook/StratDetail', () => ({
  StratDetail: ({ slug, stratId }: { slug: string; stratId: number }) => (
    <div data-testid="strat-detail">
      {slug}:{typeof stratId}:{String(stratId)}
    </div>
  ),
}));

import StratbookStratPage from './page';

const renderPage = async (strat: string) =>
  render(
    await StratbookStratPage({
      params: Promise.resolve({ map: 'nuke', strat }),
    })
  );

describe('Stratbook strat page', () => {
  it('passes the map slug and the strat id as a number', async () => {
    await renderPage('42');

    expect(screen.getByTestId('strat-detail')).toHaveTextContent(
      'nuke:number:42'
    );
  });

  it('passes NaN for a non-numeric id, which matches no strat', async () => {
    await renderPage('oops');

    expect(screen.getByTestId('strat-detail')).toHaveTextContent(
      'nuke:number:NaN'
    );
  });
});
