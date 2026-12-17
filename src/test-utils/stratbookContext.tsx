import { type ReactElement } from 'react';
import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { type useStratbookContext } from '@/components/stratbook/StratbookProvider';
import { makeStratbook } from './factories';

export type StratbookContextValue = ReturnType<typeof useStratbookContext>;

/**
 * A complete stratbook context whose functions are all `vi.fn()`. Use
 * `vi.mocked(ctx.addMap).mockResolvedValue(...)` to script a result.
 */
export function makeStratbookContext(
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

let current: StratbookContextValue | null = null;

/** Sets the value the mocked `useStratbookContext` returns from now on. */
export function setStratbookContext(
  overrides: Partial<StratbookContextValue> = {}
): StratbookContextValue {
  current = makeStratbookContext(overrides);
  return current;
}

/**
 * Stand-in for `useStratbookContext`. Wire it up in a test file with:
 *
 *   vi.mock('./StratbookProvider', async () => {
 *     const helper = await import('@/test-utils/stratbookContext');
 *     return { useStratbookContext: helper.useMockStratbookContext };
 *   });
 */
export function useMockStratbookContext(): StratbookContextValue {
  if (!current) {
    throw new Error(
      'Call setStratbookContext() or renderWithStratbook() first'
    );
  }
  return current;
}

/** Renders `ui` against a fresh mocked context and returns that context too. */
export function renderWithStratbook(
  ui: ReactElement,
  overrides: Partial<StratbookContextValue> = {}
) {
  const ctx = setStratbookContext(overrides);
  return { ctx, ...render(ui) };
}
