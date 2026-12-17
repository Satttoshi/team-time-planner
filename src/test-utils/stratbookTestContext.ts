import { vi } from 'vitest';
import { type useStratbookContext } from '@/components/stratbook/StratbookProvider';
import { makeStratbook } from './factories';

export type StratbookContextValue = ReturnType<typeof useStratbookContext>;

/**
 * A complete stratbook context value for component tests: an empty book,
 * nobody selected, and a fresh `vi.fn()` behind every action. Override what a
 * test cares about (pass your own typed `vi.fn` to control a return value).
 */
export function buildStratbookContext(
  overrides: Partial<StratbookContextValue> = {}
): StratbookContextValue {
  return {
    book: makeStratbook(),
    loadFailed: false,
    saveError: null,
    dismissSaveError: vi.fn(),
    pendingKeys: new Set<string>(),
    isSaving: false,
    flush: vi.fn(async () => {}),
    setStratField: vi.fn(),
    setStratActive: vi.fn(),
    setRowField: vi.fn(),
    setRowPlayer: vi.fn(),
    setPlayerColor: vi.fn(),
    addStrat: vi.fn(async () => undefined),
    removeStrat: vi.fn(async () => undefined),
    sortStrats: vi.fn(),
    addRow: vi.fn(async () => undefined),
    removeRow: vi.fn(async () => undefined),
    moveRow: vi.fn(),
    addMap: vi.fn(async () => undefined),
    renameMap: vi.fn(async () => undefined),
    removeMap: vi.fn(async () => undefined),
    moveMap: vi.fn(),
    addPicture: vi.fn(async () => undefined),
    removePicture: vi.fn(async () => undefined),
    me: null,
    setMe: vi.fn(),
    topSide: 'T',
    setTopSide: vi.fn(),
    density: 'expanded',
    setDensity: vi.fn(),
    showPictures: false,
    setShowPictures: vi.fn(),
    onlyMine: false,
    setOnlyMine: vi.fn(),
    collapsedStrats: new Set<number>(),
    toggleStratCollapsed: vi.fn(),
    setStratsCollapsed: vi.fn(),
    ...overrides,
  };
}
