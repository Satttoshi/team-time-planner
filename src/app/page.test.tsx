import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const seedPlayersIfNeeded = vi.hoisted(() => vi.fn());
vi.mock('@/lib/actions', () => ({ seedPlayersIfNeeded }));
vi.mock('@/components/PlannerClient', () => ({
  PlannerClient: () => <div data-testid="planner-client" />,
}));

import Home, { dynamic } from './page';

beforeEach(() => {
  vi.clearAllMocks();
  seedPlayersIfNeeded.mockResolvedValue(undefined);
});

describe('Home page', () => {
  it('renders per request so seeding is not frozen at build time', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('seeds the players and then renders the planner', async () => {
    render(await Home());

    expect(seedPlayersIfNeeded).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('planner-client')).toBeInTheDocument();
  });

  it('fails the request instead of rendering a planner when seeding fails', async () => {
    seedPlayersIfNeeded.mockRejectedValue(new Error('Failed to seed players'));

    await expect(Home()).rejects.toThrow('Failed to seed players');
  });
});
