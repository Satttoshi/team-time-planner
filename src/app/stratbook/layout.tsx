import type { Metadata } from 'next';
import { StratbookProvider } from '@/components/stratbook/StratbookProvider';
import { StratbookShell } from '@/components/stratbook/StratbookShell';

export const metadata: Metadata = {
  title: 'Stratbook · Reveal Planner',
};

// The provider lives in the layout so the book (and its polling) survives
// navigating between maps and strats.
export default function StratbookLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <StratbookProvider>
      <StratbookShell>{children}</StratbookShell>
    </StratbookProvider>
  );
}
