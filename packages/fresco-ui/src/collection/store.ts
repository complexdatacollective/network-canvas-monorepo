import { subscribeWithSelector } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { withoutBidiFormatting } from '@codaco/app-i18n/messages';

import { defaultFilterState, type FilterState } from './filtering/types';
import { Selection } from './selection/Selection';
import type {
  DisabledBehavior,
  FocusStrategy,
  SelectionBehavior,
  SelectionMode,
  SelectionState,
} from './selection/types';
import createCollectionSorter, {
  type SortFn,
} from './sorting/createCollectionSorter';
import { sortStateForRules } from './sorting/initialSortRules';
import {
  defaultSortState,
  type SortDirection,
  type SortProperty,
  type SortRule,
  type SortState,
  type SortType,
} from './sorting/types';
import type {
  CollectionState,
  CollectionStore,
  Key,
  KeyExtractor,
  Node,
  TextValueExtractor,
} from './types';

/**
 * Combined state including collection, selection, sort, and filter.
 */
type FullCollectionState<T> = CollectionState<T> &
  SelectionState &
  SortState &
  FilterState;

/**
 * Combined store type including collection, selection, sort, and filter actions.
 */
export type FullCollectionStore<T> = CollectionStore<T> & {
  // Selection state (already in SelectionState)
  selectionMode: SelectionMode;
  selectedKeys: Set<Key> | 'all';
  focusedKey: Key | null;
  isFocused: boolean;
  childFocusStrategy: FocusStrategy | null;
  disabledKeys: Set<Key>;
  disabledBehavior: DisabledBehavior;
  selectionBehavior: SelectionBehavior;
  disallowEmptySelection: boolean;

  // Selection actions
  setSelectionMode: (mode: SelectionMode) => void;
  setSelectedKeys: (keys: Set<Key> | 'all') => void;
  setFocusedKey: (key: Key | null, childFocusStrategy?: FocusStrategy) => void;
  setFocused: (isFocused: boolean) => void;
  setDisabledKeys: (keys: Set<Key>) => void;
  setSelectionBehavior: (behavior: SelectionBehavior) => void;
  setDisallowEmptySelection: (disallow: boolean) => void;
  updateSelectionState: (updates: Partial<SelectionState>) => void;

  // Sort state (already in SortState)
  sortProperty: SortProperty | null;
  sortDirection: SortDirection;
  sortType: SortType;
  sortRules: SortRule[];
  /**
   * The language text is ordered in. Undefined leaves it to the runtime's own
   * locale.
   */
  sortLocale: string | undefined;

  // Sort actions
  setSortProperty: (property: SortProperty | null) => void;
  setSortDirection: (direction: SortDirection) => void;
  setSortType: (type: SortType) => void;
  setSortRules: (rules: SortRule[]) => void;
  setSortLocale: (locale: string | undefined) => void;
  updateSortState: (updates: Partial<SortState>) => void;

  // Filter state (already in FilterState)
  filterQuery: string;
  filterDebouncedQuery: string;
  filterIsFiltering: boolean;
  filterIsIndexing: boolean;
  filterMatchCount: number | null;
  filterMatchingKeys: Set<Key> | null;
  filterScores: Map<Key, number> | null;

  // Filter actions
  updateFilterState: (updates: Partial<FilterState>) => void;

  // Internal state for re-sorting (not part of public API)
  _originalItems: T[];
  _keyExtractor: KeyExtractor<T> | null;
  _textValueExtractor: TextValueExtractor<T> | null;

  // Re-sort and filter items using current rules
  resortItems: () => void;
};

/**
 * Internal state for re-sorting
 */
type InternalSortState<T> = {
  sortLocale: string | undefined;
  _originalItems: T[];
  _keyExtractor: KeyExtractor<T> | null;
  _textValueExtractor: TextValueExtractor<T> | null;
};

/**
 * Full collection state including internal sort state
 */
type FullCollectionStateWithInternal<T> = FullCollectionState<T> &
  InternalSortState<T>;

/**
 * Default initial state for the collection store.
 */
const defaultInitState = <T>(): FullCollectionStateWithInternal<T> => ({
  // Collection state
  items: new Map(),
  orderedKeys: [],
  size: 0,
  // Selection state
  selectionMode: 'none',
  selectedKeys: new Selection(),
  focusedKey: null,
  isFocused: false,
  childFocusStrategy: null,
  disabledKeys: new Set(),
  disabledBehavior: 'selection',
  selectionBehavior: 'toggle',
  disallowEmptySelection: false,
  // Sort state
  ...defaultSortState,
  sortLocale: undefined,
  // Filter state
  ...defaultFilterState,
  // Internal state for re-sorting
  _originalItems: [],
  _keyExtractor: null,
  _textValueExtractor: null,
});

/**
 * Build nodes from items array.
 * Converts user items into Node objects with computed metadata.
 */
function buildNodes<T>(
  items: T[],
  keyExtractor: KeyExtractor<T>,
  textValueExtractor: TextValueExtractor<T>,
): { itemsMap: Map<Key, Node<T>>; orderedKeys: Key[] } {
  const itemsMap = new Map<Key, Node<T>>();
  const orderedKeys: Key[] = [];

  items.forEach((item, index) => {
    const key = keyExtractor(item);
    // Skip duplicate keys — the first occurrence wins. External data sources
    // (e.g. roster CSVs) can legitimately contain rows that produce the same
    // key when the extractor collapses them (for example, a `_uid` column
    // that repeats across rows). Duplicates in orderedKeys cause measurement
    // to never complete because the Map-based measurement count can never
    // equal the array length.
    if (itemsMap.has(key)) {
      // eslint-disable-next-line no-console -- the item is not shown, and nothing on the page says so
      console.warn(
        `[collection/store] Duplicate key "${String(key)}" encountered at index ${index}; skipping. ` +
          'This row will not be displayed. Check that your keyExtractor returns a unique value for each item.',
      );
      return;
    }
    const node: Node<T> = {
      key,
      type: 'item',
      value: item,
      // Without bidi formatting characters, which change how text is laid
      // out but not what it says, and which nobody types: a label formatted
      // in a right-to-left language begins with the isolate before its first
      // value, so type-ahead would never find it by its first letter.
      textValue: withoutBidiFormatting(textValueExtractor(item)),
      index,
      level: 0,
    };
    itemsMap.set(key, node);
    orderedKeys.push(key);
  });

  return { itemsMap, orderedKeys };
}

/**
 * Find the item that should receive focus when an item is removed from the
 * collection. Prefer the next surviving item in the previous ordering, then
 * the previous surviving item. This keeps focus near the removed item instead
 * of sending virtualized collections back to their first row.
 */
function getFocusAfterRemoval<T>(
  removedKey: Key,
  previousOrderedKeys: Key[],
  nextItems: Map<Key, Node<T>>,
  nextOrderedKeys: Key[],
): Key | null {
  const removedIndex = previousOrderedKeys.indexOf(removedKey);

  if (removedIndex !== -1) {
    for (
      let index = removedIndex + 1;
      index < previousOrderedKeys.length;
      index++
    ) {
      const key = previousOrderedKeys[index];
      if (key !== undefined && nextItems.has(key)) return key;
    }

    for (let index = removedIndex - 1; index >= 0; index--) {
      const key = previousOrderedKeys[index];
      if (key !== undefined && nextItems.has(key)) return key;
    }
  }

  return nextOrderedKeys[0] ?? null;
}

/**
 * Filter items by matching keys, then sort with optional relevance prefix.
 * Relevance comparator (from filter scores) is chained before user sort rules,
 * so it acts as the primary sort key with user rules as tiebreakers.
 */
function filterAndSort<T>(
  items: T[],
  keyExtractor: KeyExtractor<T>,
  sortRules: SortRule[],
  filterMatchingKeys: Set<Key> | null,
  filterScores: Map<Key, number> | null,
  sortLocale: string | undefined,
): T[] {
  const filtered =
    filterMatchingKeys !== null
      ? items.filter((item) => filterMatchingKeys.has(keyExtractor(item)))
      : [...items];

  const prefixFns: SortFn<
    T & Record<string, unknown> & { _createdIndex?: number }
  >[] = [];
  if (filterScores !== null && filterScores.size > 0) {
    prefixFns.push((a, b) => {
      const scoreA = filterScores.get(keyExtractor(a)) ?? 1;
      const scoreB = filterScores.get(keyExtractor(b)) ?? 1;
      return scoreA - scoreB;
    });
  }

  if (prefixFns.length > 0 || sortRules.length > 0) {
    const sorter = createCollectionSorter<T & Record<string, unknown>>(
      sortRules,
      prefixFns,
      sortLocale,
    );
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the store's T is unconstrained while the sorter reads properties by path; it reorders the same items and returns them as the T they came in as
    return sorter(filtered as (T & Record<string, unknown>)[]) as T[];
  }

  return filtered;
}

/**
 * Factory function to create a collection store.
 * Follows the pattern from components/ui/dnd/store.ts.
 *
 * @param initState - Optional initial state
 * @returns Zustand store with collection state and actions
 */
export const createCollectionStore = <T>(
  initState: FullCollectionStateWithInternal<T> = defaultInitState<T>(),
) => {
  return createStore<FullCollectionStore<T>>()(
    subscribeWithSelector((set, get) => ({
      ...initState,

      // ============================================================
      // Collection Actions
      // ============================================================

      setItems: (
        items: T[],
        keyExtractor: KeyExtractor<T>,
        textValueExtractor: TextValueExtractor<T>,
      ) => {
        const state = get();

        // Idempotency guard: if the inputs are referentially identical to the
        // last call, skip everything. This catches React StrictMode's effect
        // double-invoke (which would otherwise create a fresh items Map on
        // each invocation and cascade invalidation through every memoised
        // `useCollectionData` consumer), and also handles parents that
        // re-render without changing the items prop.
        if (
          state._originalItems === items &&
          state._keyExtractor === keyExtractor &&
          state._textValueExtractor === textValueExtractor
        ) {
          return;
        }

        // Store original items and extractors for re-sorting
        const originalItems = items;
        const storedKeyExtractor = keyExtractor;
        const storedTextValueExtractor = textValueExtractor;

        const sortedItems = filterAndSort(
          items,
          keyExtractor,
          state.sortRules,
          state.filterMatchingKeys,
          state.filterScores,
          state.sortLocale,
        );

        const { itemsMap, orderedKeys } = buildNodes(
          sortedItems,
          keyExtractor,
          textValueExtractor,
        );

        // Clean up selection state for removed items
        let newSelectedKeys = state.selectedKeys;
        let newFocusedKey = state.focusedKey;

        if (newSelectedKeys !== 'all' && newSelectedKeys.size > 0) {
          const validKeys = new Selection();
          for (const key of newSelectedKeys) {
            if (itemsMap.has(key)) {
              validKeys.add(key);
            }
          }
          if (validKeys.size !== newSelectedKeys.size) {
            newSelectedKeys = validKeys;
          }
        }

        if (newFocusedKey !== null && !itemsMap.has(newFocusedKey)) {
          newFocusedKey = getFocusAfterRemoval(
            newFocusedKey,
            state.orderedKeys,
            itemsMap,
            orderedKeys,
          );
        }

        set({
          items: itemsMap,
          orderedKeys,
          size: orderedKeys.length,
          selectedKeys: newSelectedKeys,
          focusedKey: newFocusedKey,
          // Store for re-sorting
          _originalItems: originalItems,
          _keyExtractor: storedKeyExtractor,
          _textValueExtractor: storedTextValueExtractor,
        });
      },

      getItem: (key: Key) => {
        return get().items.get(key);
      },

      getKeyBefore: (key: Key) => {
        const state = get();
        const index = state.orderedKeys.indexOf(key);
        if (index <= 0) return null;
        return state.orderedKeys[index - 1] ?? null;
      },

      getKeyAfter: (key: Key) => {
        const state = get();
        const index = state.orderedKeys.indexOf(key);
        if (index === -1 || index >= state.orderedKeys.length - 1) return null;
        return state.orderedKeys[index + 1] ?? null;
      },

      getFirstKey: () => {
        const state = get();
        return state.orderedKeys[0] ?? null;
      },

      getLastKey: () => {
        const state = get();
        return state.orderedKeys[state.orderedKeys.length - 1] ?? null;
      },

      getKeys: () => {
        return get().orderedKeys;
      },

      // ============================================================
      // Selection Actions
      // ============================================================

      setSelectionMode: (mode: SelectionMode) => {
        set({ selectionMode: mode });
      },

      setSelectedKeys: (keys: Set<Key> | 'all') => {
        set({ selectedKeys: keys });
      },

      setFocusedKey: (
        key: Key | null,
        childFocusStrategy: FocusStrategy = 'first',
      ) => {
        set({ focusedKey: key, childFocusStrategy });
      },

      setFocused: (isFocused: boolean) => {
        set({ isFocused });
      },

      setDisabledKeys: (keys: Set<Key>) => {
        set({ disabledKeys: keys });
      },

      setSelectionBehavior: (behavior: SelectionBehavior) => {
        set({ selectionBehavior: behavior });
      },

      setDisallowEmptySelection: (disallow: boolean) => {
        set({ disallowEmptySelection: disallow });
      },

      updateSelectionState: (updates: Partial<SelectionState>) => {
        set(updates);
      },

      // ============================================================
      // Sort Actions
      // ============================================================

      setSortProperty: (property: SortProperty | null) => {
        set({ sortProperty: property });
      },

      setSortDirection: (direction: SortDirection) => {
        set({ sortDirection: direction });
      },

      setSortType: (type: SortType) => {
        set({ sortType: type });
      },

      setSortRules: (rules: SortRule[]) => {
        set({ sortRules: rules });
      },

      setSortLocale: (locale: string | undefined) => {
        set({ sortLocale: locale });
      },

      updateSortState: (updates: Partial<SortState>) => {
        set(updates);
      },

      // ============================================================
      // Filter Actions
      // ============================================================

      updateFilterState: (updates: Partial<FilterState>) => {
        set(updates);
      },

      // ============================================================
      // Combined Re-sort/Re-filter
      // ============================================================

      resortItems: () => {
        const state = get();
        const {
          _originalItems,
          _keyExtractor,
          _textValueExtractor,
          sortRules,
          sortLocale,
          filterMatchingKeys,
          filterScores,
        } = state;

        // Can't re-sort if we don't have the original data
        if (
          !_keyExtractor ||
          !_textValueExtractor ||
          _originalItems.length === 0
        ) {
          return;
        }

        const sortedItems = filterAndSort(
          _originalItems,
          _keyExtractor,
          sortRules,
          filterMatchingKeys,
          filterScores,
          sortLocale,
        );

        const { itemsMap, orderedKeys } = buildNodes(
          sortedItems,
          _keyExtractor,
          _textValueExtractor,
        );

        // If the focused item was filtered out, move focus to the first
        // remaining item so keyboard focus / aria-activedescendant never points
        // at a hidden row (otherwise the visible results can't be reached).
        // Selection is intentionally left untouched — a filtered-out selected
        // item stays selected and reappears when the filter is cleared.
        let newFocusedKey = state.focusedKey;
        if (newFocusedKey !== null && !itemsMap.has(newFocusedKey)) {
          newFocusedKey = orderedKeys[0] ?? null;
        }

        set({
          items: itemsMap,
          orderedKeys,
          size: orderedKeys.length,
          focusedKey: newFocusedKey,
        });
      },
    })),
  );
};

/**
 * What a collection starts with besides its items: the order they are in,
 * which of them are disabled, and which are selected. Seeded alongside the
 * items so the first render already carries all of it.
 */
export type CollectionSeed = {
  sortRules?: SortRule[];
  /** The language text is ordered in; see `SortProps.sortLocale`. */
  sortLocale?: string;
  disabledKeys?: Iterable<Key>;
  selectionMode?: SelectionMode;
  selectedKeys?: Iterable<Key>;
};

/**
 * Create a store whose *initial* state already holds `items`, sorted,
 * disabled and selected per `seed`. Zustand serves `getInitialState()` as the
 * server snapshot, so anything written after creation — the items, or the
 * state applied to them — would never appear in server-rendered or static
 * markup.
 */
export const createSeededCollectionStore = <T>(
  items: T[],
  keyExtractor: KeyExtractor<T>,
  textValueExtractor: TextValueExtractor<T>,
  {
    sortRules = [],
    sortLocale,
    disabledKeys = [],
    selectionMode = 'none',
    selectedKeys,
  }: CollectionSeed = {},
) => {
  const seed = createCollectionStore<T>();
  const state = seed.getState();
  state.updateSortState(sortStateForRules(sortRules));
  state.setSortLocale(sortLocale);
  state.setDisabledKeys(new Set(disabledKeys));
  state.setSelectionMode(selectionMode);
  if (selectedKeys) state.setSelectedKeys(new Selection(selectedKeys));
  state.setItems(items, keyExtractor, textValueExtractor);
  return createCollectionStore<T>(seed.getState());
};

/**
 * Type for the store instance returned by createCollectionStore.
 */
export type CollectionStoreApi<T> = ReturnType<typeof createCollectionStore<T>>;
