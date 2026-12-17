'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useStratbook, type StratbookApi } from '@/hooks/useStratbook';
import { useLocalPref } from '@/hooks/useLocalPref';
import { type Player, type StratSide } from '@/lib/db/schema';
import {
  findPlayerByName,
  isStratDensity,
  parseIdSet,
  serializeIdSet,
  type StratDensity,
} from '@/lib/stratbook';

interface StratbookContextValue extends StratbookApi {
  /** The player this device belongs to; their rows are highlighted. */
  me: Player | null;
  setMe: (playerId: number | null) => void;
  /** The side listed first on the overview. */
  topSide: StratSide;
  setTopSide: (side: StratSide) => void;
  /** How much room a card takes on the overview. */
  density: StratDensity;
  setDensity: (density: StratDensity) => void;
  /** Show a strat's pictures on its overview card. */
  showPictures: boolean;
  setShowPictures: (show: boolean) => void;
  /** Overview cards list only the rows of `me` (needs `me`). */
  onlyMine: boolean;
  setOnlyMine: (only: boolean) => void;
  /** Strats this device folded down to their title on the overview. */
  collapsedStrats: ReadonlySet<number>;
  toggleStratCollapsed: (stratId: number) => void;
  /** Folds (or unfolds) several strats at once, e.g. a whole map. */
  setStratsCollapsed: (stratIds: number[], collapsed: boolean) => void;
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
  const [storedDensity, setDensity] = useLocalPref('stratbook-density');
  const [storedPictures, setStoredPictures] = useLocalPref(
    'stratbook-show-pictures'
  );
  const [storedOnlyMine, setStoredOnlyMine] = useLocalPref(
    'stratbook-only-mine'
  );
  const [storedCollapsed, setStoredCollapsed] = useLocalPref(
    'stratbook-collapsed'
  );
  const collapsedStrats = parseIdSet(storedCollapsed);

  return (
    <StratbookContext.Provider
      value={{
        ...api,
        me,
        setMe: playerId =>
          setStoredMe(playerId === null ? null : String(playerId)),
        topSide: storedSide === 'CT' ? 'CT' : 'T',
        setTopSide,
        density: isStratDensity(storedDensity) ? storedDensity : 'expanded',
        setDensity,
        showPictures: storedPictures === '1',
        setShowPictures: show => setStoredPictures(show ? '1' : null),
        // the choice is kept while nobody is picked, it just has no effect
        onlyMine: storedOnlyMine === '1' && me !== null,
        setOnlyMine: only => setStoredOnlyMine(only ? '1' : null),
        collapsedStrats,
        setStratsCollapsed: (stratIds, collapsed) => {
          const next = new Set(collapsedStrats);
          for (const id of stratIds) {
            if (collapsed) next.add(id);
            else next.delete(id);
          }
          setStoredCollapsed(serializeIdSet(next));
        },
        toggleStratCollapsed: stratId => {
          const next = new Set(collapsedStrats);
          if (!next.delete(stratId)) next.add(stratId);
          setStoredCollapsed(serializeIdSet(next));
        },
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
