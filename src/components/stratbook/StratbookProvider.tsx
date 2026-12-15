'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useStratbook, type StratbookApi } from '@/hooks/useStratbook';
import { useLocalPref } from '@/hooks/useLocalPref';
import { type StratSide } from '@/lib/db/schema';

interface StratbookContextValue extends StratbookApi {
  /** The player this device belongs to; their rows are highlighted. */
  me: string | null;
  setMe: (name: string | null) => void;
  /** The side listed first on the overview. */
  topSide: StratSide;
  setTopSide: (side: StratSide) => void;
}

const StratbookContext = createContext<StratbookContextValue | null>(null);

export function StratbookProvider({ children }: { children: ReactNode }) {
  const api = useStratbook();
  const [me, setMe] = useLocalPref('stratbook-me');
  const [storedSide, setTopSide] = useLocalPref('stratbook-top-side');

  return (
    <StratbookContext.Provider
      value={{
        ...api,
        me,
        setMe,
        topSide: storedSide === 'CT' ? 'CT' : 'T',
        setTopSide,
      }}
    >
      {children}
    </StratbookContext.Provider>
  );
}

export function useStratbookContext(): StratbookContextValue {
  const value = useContext(StratbookContext);
  if (!value) {
    throw new Error('useStratbookContext needs a StratbookProvider above it');
  }
  return value;
}
