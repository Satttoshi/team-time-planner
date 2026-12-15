'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useStratbook, type StratbookApi } from '@/hooks/useStratbook';
import { useLocalPref } from '@/hooks/useLocalPref';
import { type Player, type StratSide } from '@/lib/db/schema';
import { findPlayerByName } from '@/lib/stratbook';

interface StratbookContextValue extends StratbookApi {
  /** The player this device belongs to; their rows are highlighted. */
  me: Player | null;
  setMe: (playerId: number | null) => void;
  /** The side listed first on the overview. */
  topSide: StratSide;
  setTopSide: (side: StratSide) => void;
}

const StratbookContext = createContext<StratbookContextValue | null>(null);

export function StratbookProvider({ children }: { children: ReactNode }) {
  const api = useStratbook();
  // the planner player's id (older versions stored the typed nickname)
  const [storedMe, setStoredMe] = useLocalPref('stratbook-me');
  const players = api.book?.players ?? [];
  const me =
    players.find(player => String(player.id) === storedMe) ??
    findPlayerByName(players, storedMe ?? '') ??
    null;
  const [storedSide, setTopSide] = useLocalPref('stratbook-top-side');

  return (
    <StratbookContext.Provider
      value={{
        ...api,
        me,
        setMe: playerId =>
          setStoredMe(playerId === null ? null : String(playerId)),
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
