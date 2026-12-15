import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { makePlayer } from '@/test-utils/factories';
import { getTwoWeekWindow, formatDateForStorage } from '@/lib/dateUtils';

const actions = vi.hoisted(() => ({
  getAllPlayerAvailabilityForDates: vi.fn(),
  getPlayers: vi.fn(),
}));
vi.mock('@/lib/actions', () => actions);

// The Swiper wrapper drives real touch/DOM behavior that jsdom can't emulate;
// replace it with a probe that exposes the data it receives.
vi.mock('./SwiperContainer', () => ({
  SwiperContainer: ({
    playerAvailabilityMap,
  }: {
    playerAvailabilityMap: Record<string, unknown>;
  }) => (
    <div data-testid="swiper">
      {Object.keys(playerAvailabilityMap).join(',')}
    </div>
  ),
}));

import { PlannerClient } from './PlannerClient';

beforeEach(() => {
  vi.clearAllMocks();
  actions.getAllPlayerAvailabilityForDates.mockResolvedValue({});
  actions.getPlayers.mockResolvedValue([makePlayer({ id: 1, name: 'Josh' })]);
});

describe('PlannerClient', () => {
  it('shows a spinner instead of the grid until the first load resolves', async () => {
    let resolveLoad: (value: Record<string, unknown[]>) => void = () => {};
    actions.getAllPlayerAvailabilityForDates.mockReturnValue(
      new Promise(resolve => {
        resolveLoad = resolve;
      })
    );
    render(<PlannerClient />);

    expect(
      screen.getByRole('status', { name: 'Loading availability' })
    ).toBeInTheDocument();
    expect(screen.queryByTestId('swiper')).not.toBeInTheDocument();

    resolveLoad({ '2026-07-23': [] });

    expect(await screen.findByTestId('swiper')).toHaveTextContent('2026-07-23');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the spinner while both the load and the fallback fail', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    actions.getAllPlayerAvailabilityForDates.mockRejectedValue(
      new Error('network down')
    );
    actions.getPlayers.mockRejectedValue(new Error('network down'));
    render(<PlannerClient />);

    await waitFor(() => {
      expect(actions.getPlayers).toHaveBeenCalled();
    });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByTestId('swiper')).not.toBeInTheDocument();
  });

  it('polls availability for the full visible date window', async () => {
    render(<PlannerClient />);

    await waitFor(() => {
      expect(actions.getAllPlayerAvailabilityForDates).toHaveBeenCalled();
    });

    const expectedDates = getTwoWeekWindow().map(formatDateForStorage);
    expect(actions.getAllPlayerAvailabilityForDates).toHaveBeenCalledWith(
      expectedDates
    );
  });

  it('updates the UI with freshly polled data', async () => {
    actions.getAllPlayerAvailabilityForDates.mockResolvedValue({
      '2026-09-01': [],
    });
    render(<PlannerClient />);

    await waitFor(() => {
      expect(screen.getByTestId('swiper')).toHaveTextContent('2026-09-01');
    });
  });

  it('falls back to an empty grid for all players when polling fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    actions.getAllPlayerAvailabilityForDates.mockRejectedValue(
      new Error('network down')
    );
    render(<PlannerClient />);

    await waitFor(() => {
      expect(actions.getPlayers).toHaveBeenCalledWith(true);
    });

    // Every date of the window is present in the fallback map
    const expectedDates = getTwoWeekWindow().map(formatDateForStorage);
    await waitFor(() => {
      expect(screen.getByTestId('swiper')).toHaveTextContent(
        expectedDates.join(',')
      );
    });
  });

  it('links to the stratbook', async () => {
    render(<PlannerClient />);

    expect(
      screen.getByRole('link', { name: /Open the stratbook/ })
    ).toHaveAttribute('href', '/stratbook');
    // let the first poll settle so no state update lands after the test
    await screen.findByTestId('swiper');
  });
});
