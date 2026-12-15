import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('@/components/stratbook/StratbookProvider', () => ({
  StratbookProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="provider">{children}</div>
  ),
}));
vi.mock('@/components/stratbook/StratbookShell', () => ({
  StratbookShell: ({ children }: { children: ReactNode }) => (
    <div data-testid="shell">{children}</div>
  ),
}));

import StratbookLayout, { metadata } from './layout';

describe('Stratbook layout', () => {
  it('wraps every stratbook page in the provider and, inside it, the shell', () => {
    render(
      <StratbookLayout>
        <p>page content</p>
      </StratbookLayout>
    );

    const shell = within(screen.getByTestId('provider')).getByTestId('shell');
    expect(within(shell).getByText('page content')).toBeInTheDocument();
  });

  it('titles the section', () => {
    expect(metadata.title).toBe('Stratbook · Reveal Planner');
  });
});
