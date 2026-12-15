import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/stratbook/StratbookHome', () => ({
  StratbookHome: () => <div data-testid="stratbook-home" />,
}));

import StratbookPage from './page';

describe('Stratbook page', () => {
  it('renders the stratbook home (first map or the empty state)', () => {
    render(<StratbookPage />);

    expect(screen.getByTestId('stratbook-home')).toBeInTheDocument();
  });
});
