import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Any database access from the page would throw here: only the client loads data
vi.mock('@/lib/db', () => {
  throw new Error('the page must not load the database');
});
vi.mock('@/components/PlannerClient', () => ({
  PlannerClient: () => <div data-testid="planner-client" />,
}));

import Home from './page';

describe('Home page', () => {
  it('renders the planner without touching the database', () => {
    render(<Home />);

    expect(screen.getByTestId('planner-client')).toBeInTheDocument();
  });
});
