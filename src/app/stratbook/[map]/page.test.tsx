import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/stratbook/MapOverview', () => ({
  MapOverview: ({ slug }: { slug: string }) => (
    <div data-testid="map-overview">{slug}</div>
  ),
}));

import StratbookMapPage from './page';

describe('Stratbook map page', () => {
  it('shows the overview of the map named by the URL slug', async () => {
    render(
      await StratbookMapPage({ params: Promise.resolve({ map: 'dust2' }) })
    );

    expect(screen.getByTestId('map-overview')).toHaveTextContent('dust2');
  });
});
