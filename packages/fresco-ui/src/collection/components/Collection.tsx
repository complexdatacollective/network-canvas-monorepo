'use client';

import { useEffect, useId, useMemo, useRef } from 'react';
import { useMergeRefs } from 'react-best-merge-refs';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { ScrollArea } from '../../ScrollArea';
import { cx } from '../../utils/cva';
import { CollectionProvider } from '../CollectionProvider';
import {
  CollectionIdContext,
  FilterManagerContext,
  ItemsContainControlsContext,
  NativeItemSemanticsContext,
  SelectionManagerContext,
  SortManagerContext,
  useCollectionStore,
} from '../contexts';
import type { DragAndDropHooks } from '../dnd/types';
import { useCollectionSetup } from '../hooks/useCollectionSetup';
import { useFilterState } from '../hooks/useFilterState';
import { useSortState } from '../hooks/useSortState';
import { getInitialSortRules } from '../sorting/initialSortRules';
import type { SortState } from '../sorting/types';
import type { CollectionProps, Key } from '../types';
import { StaticRenderer } from './StaticRenderer';
import { VirtualizedRenderer } from './VirtualizedRenderer';

const messages = defineMessages({
  noItems: {
    id: 'frescoUi.collection.noItems',
    defaultMessage: 'No items to display.',
    description: 'Default empty state shown when a collection has no items.',
  },
});

type CollectionContentProps<T> = Omit<
  CollectionProps<T>,
  'items' | 'textValueExtractor'
> & {
  items: T[];
};

/**
 * Internal component that renders the collection items.
 * Separated to use hooks within the provider context.
 */
/**
 * Which drag-and-drop hooks a collection calls. They are hooks, so the set a
 * mounted collection calls cannot change: a collection that gains or loses
 * one mounts its content afresh, keyed on this.
 */
const dragAndDropHooksInUse = (hooks: DragAndDropHooks | undefined) =>
  `draggable:${Boolean(hooks?.useDraggableItemProps)} droppable:${Boolean(hooks?.useDroppableCollectionState)}`;

function CollectionContent<T extends Record<string, unknown>>({
  items,
  keyExtractor,
  layout,
  renderItem,
  emptyState,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  selectionMode,
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  disabledKeys,
  disallowEmptySelection,
  nativeItemSemantics = false,
  itemsContainControls = false,
  animate,
  animationKey,
  dragAndDropHooks,
  scrollable = true,
  virtualized,
  overscan,
  viewportClassName,
  fade,
  orientation,
  layoutGroupId,
  movingInKeys,
  // Sort props
  sortBy,
  sortDirection,
  sortType,
  defaultSortBy,
  defaultSortDirection,
  defaultSortType,
  onSortChange,
  sortRules,
  sortLocale,
  // Filter props
  filterQuery,
  filterExecution,
  defaultFilterQuery,
  onFilterChange,
  onFilterResultsChange,
  filterKeys,
  filterFuseOptions,
  filterDebounceMs,
  filterMinQueryLength,
  children,
}: CollectionContentProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Stable, component-local fallback id. Previously this called
  // `crypto.randomUUID()` inline on every render, which created a new id each
  // time and invalidated downstream memoisation keyed on `collectionId`
  // (layout ref registration, context value, aria ids, renderer memo props).
  const fallbackId = useId();
  const collectionId = useMemo(() => id ?? fallbackId, [id, fallbackId]);

  // Use shared setup hook for selection, keyboard, DnD
  const {
    collection,
    selectionManager,
    collectionProps,
    dndCollectionProps,
    containerCallbackRef,
    dropState,
  } = useCollectionSetup<T>(
    {
      selectionMode,
      selectedKeys,
      defaultSelectedKeys,
      onSelectionChange,
      disabledKeys,
      disallowEmptySelection,
      dragAndDropHooks,
      layout,
      collectionId,
    },
    containerRef,
  );

  // Use sort state hook for sorting
  const sortManager = useSortState({
    sortBy,
    sortDirection,
    sortType,
    defaultSortBy,
    defaultSortDirection,
    defaultSortType,
    onSortChange,
    sortRules,
    sortLocale,
  });

  // Use filter state hook for filtering (only if filterKeys is provided)
  const filterManager = useFilterState({
    filterQuery,
    filterExecution,
    defaultFilterQuery,
    onFilterChange,
    onFilterResultsChange,
    filterKeys,
    filterFuseOptions,
    filterDebounceMs,
    filterMinQueryLength,
    items,
    keyExtractor,
  });

  // Reset scroll position when filter results or sort state changes
  const filterDebouncedQuery = useCollectionStore<unknown, string>(
    (state) => state.filterDebouncedQuery,
  );
  const storeSortProperty = useCollectionStore<
    unknown,
    SortState['sortProperty']
  >((state) => state.sortProperty);
  const storeSortDirection = useCollectionStore<
    unknown,
    SortState['sortDirection']
  >((state) => state.sortDirection);
  /**
   * Which row is active, subscribed to rather than read off the selection
   * manager.
   *
   * The manager is deliberately stable — it resolves everything through the
   * store so it need not be rebuilt on every change — so reading `focusedKey`
   * from it during render answers for whichever render last happened to run.
   * Arrow keys move focus through the store alone, so this container never
   * re-rendered and `aria-activedescendant` below stayed at whatever it was
   * when the list was drawn: absent, for every list a researcher has only
   * navigated with the keyboard.
   */
  const focusedKey = useCollectionStore<unknown, Key | null>(
    (state) => state.focusedKey,
  );
  // A new filter or sort is a different list: show it from the top.
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the query and sort are the triggers for the scroll reset; the effect has no use for their values
  }, [filterDebouncedQuery, storeSortProperty, storeSortDirection]);

  // Extract ref and tabIndex from dndCollectionProps
  // - ref: merged with containerRef
  // - tabIndex: excluded - Collection's collectionProps.tabIndex (0) takes precedence
  //   over drop target's tabIndex (-1 when not dragging)
  const {
    ref: dndRef,
    tabIndex,
    ...restDndProps
  } = dndCollectionProps as {
    ref?: (el: HTMLElement | null) => void;
    tabIndex?: number;
  };
  // tabIndex is intentionally unused - Collection's tabIndex takes precedence
  void tabIndex;
  const mergedRef = useMergeRefs({
    containerRef,
    containerCallbackRef,
    dndRef,
  });

  useEffect(() => {
    // Consumer bundlers replace this flag, so the check is dropped from
    // production builds.
    if (import.meta.env.DEV && !scrollable && virtualized) {
      // oxlint-disable-next-line no-console -- dev-only warning for a misconfigured prop, dead-code-eliminated from production builds by the DEV guard above
      console.warn(
        'Collection: `virtualized` needs a scroll container to measure against and is ignored when `scrollable` is false.',
      );
    }
  }, [scrollable, virtualized]);

  // An empty listbox is allowed; one holding anything but options is not. The
  // empty state is drawn where the items would be, so in a listbox it is
  // hidden from assistive technology and given to the list as its
  // description instead: "Added people, list box, No items".
  const showEmptyState = collection.size === 0 && !!emptyState;
  const emptyStateId = `${collectionId}-empty`;
  const describesEmptyState = showEmptyState && !nativeItemSemantics;

  const regionProps = {
    'role': nativeItemSemantics
      ? undefined
      : itemsContainControls
        ? 'grid'
        : 'listbox',
    'id': collectionId,
    'aria-label': nativeItemSemantics ? undefined : ariaLabel,
    'aria-labelledby': nativeItemSemantics ? undefined : ariaLabelledBy,
    'aria-multiselectable': nativeItemSemantics
      ? undefined
      : selectionMode === 'multiple' || undefined,
    'aria-activedescendant':
      !nativeItemSemantics && focusedKey !== null
        ? `${collectionId}-item-${focusedKey}`
        : undefined,
    ...(nativeItemSemantics ? {} : collectionProps),
    ...restDndProps,
    'aria-describedby': describesEmptyState ? emptyStateId : undefined,
    'className': 'size-full',
  };

  const renderedItems = (
    <>
      {virtualized && scrollable ? (
        <VirtualizedRenderer
          layout={layout}
          collection={collection}
          renderItem={renderItem}
          animate={animate}
          animationKey={animationKey}
          collectionId={collectionId}
          dragAndDropHooks={dragAndDropHooks}
          scrollRef={containerRef}
          overscan={overscan}
          layoutGroupId={layoutGroupId}
        />
      ) : (
        <StaticRenderer
          layout={layout}
          collection={collection}
          renderItem={renderItem}
          animate={animate}
          animationKey={animationKey}
          collectionId={collectionId}
          dragAndDropHooks={dragAndDropHooks}
          layoutGroupId={layoutGroupId}
          movingInKeys={movingInKeys}
        />
      )}
      {showEmptyState && (
        <div
          id={emptyStateId}
          aria-hidden={describesEmptyState || undefined}
          className="text-center text-current/70"
        >
          {emptyState}
        </div>
      )}
    </>
  );

  const collectionElements = (
    <div
      className={cx('min-h-0 w-full flex-1', className)}
      data-drop-target-over={dropState?.isOver ?? undefined}
      data-drop-target-valid={dropState?.willAccept ?? undefined}
      data-dragging={dropState?.isDragging ?? undefined}
    >
      {scrollable ? (
        <ScrollArea
          ref={mergedRef}
          viewportClassName={viewportClassName}
          fade={fade}
          orientation={orientation}
          tabIndex={nativeItemSemantics ? -1 : undefined}
          {...regionProps}
        >
          {renderedItems}
        </ScrollArea>
      ) : (
        <div ref={mergedRef} {...regionProps}>
          {renderedItems}
        </div>
      )}
    </div>
  );

  return (
    <SelectionManagerContext.Provider value={selectionManager}>
      <SortManagerContext.Provider value={sortManager}>
        <FilterManagerContext.Provider value={filterManager}>
          <NativeItemSemanticsContext.Provider value={nativeItemSemantics}>
            <ItemsContainControlsContext.Provider value={itemsContainControls}>
              <CollectionIdContext.Provider value={collectionId}>
                {children(collectionElements)}
              </CollectionIdContext.Provider>
            </ItemsContainControlsContext.Provider>
          </NativeItemSemanticsContext.Provider>
        </FilterManagerContext.Provider>
      </SortManagerContext.Provider>
    </SelectionManagerContext.Provider>
  );
}

/**
 * Collection component that renders a list of items with support for:
 * - Selection (single/multiple)
 * - Keyboard navigation
 * - Drag and drop
 *
 * The layout prop controls positioning:
 * - ListLayout: Vertical list using CSS flexbox
 * - GridLayout: CSS grid layout
 *
 * @example List layout
 * ```tsx
 * <Collection
 *   items={users}
 *   keyExtractor={(user) => user.id}
 *   layout={new ListLayout({ gap: 2 })}
 *   renderItem={(user) => (
 *     <div className="p-2">{user.name}</div>
 *   )}
 * />
 * ```
 *
 * @example Grid layout
 * ```tsx
 * <Collection
 *   items={products}
 *   keyExtractor={(p) => p.id}
 *   layout={new GridLayout({ minItemWidth: 200 })}
 *   renderItem={(product) => <ProductCard product={product} />}
 * />
 * ```
 */
export function Collection<T extends Record<string, unknown>>({
  items,
  keyExtractor,
  textValueExtractor,
  layout,
  renderItem,
  emptyState,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  selectionMode,
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  disabledKeys,
  disallowEmptySelection,
  nativeItemSemantics,
  itemsContainControls,
  animate = true,
  animationKey,
  dragAndDropHooks,
  scrollable,
  virtualized,
  overscan,
  viewportClassName,
  fade,
  orientation,
  layoutGroupId,
  movingInKeys,
  // Sort props
  sortBy,
  sortDirection,
  sortType,
  defaultSortBy,
  defaultSortDirection,
  defaultSortType,
  onSortChange,
  sortRules,
  sortLocale,
  // Filter props
  filterQuery,
  filterExecution,
  defaultFilterQuery,
  onFilterChange,
  onFilterResultsChange,
  filterKeys,
  filterFuseOptions,
  filterDebounceMs,
  filterMinQueryLength,
  children,
}: CollectionProps<T>) {
  const intl = useAppIntl();
  const resolvedSortLocale = sortLocale ?? intl.locale;

  const disabledKeysSet = useMemo(
    () => (disabledKeys ? new Set(disabledKeys) : undefined),
    [disabledKeys],
  );
  const selectedKeysSet = useMemo(
    () => (selectedKeys ? new Set(selectedKeys) : undefined),
    [selectedKeys],
  );
  const defaultSelectedKeysSet = useMemo(
    () => (defaultSelectedKeys ? new Set(defaultSelectedKeys) : undefined),
    [defaultSelectedKeys],
  );

  return (
    <CollectionProvider
      items={items}
      keyExtractor={keyExtractor}
      textValueExtractor={textValueExtractor}
      seed={{
        sortRules: getInitialSortRules({
          sortBy,
          sortDirection,
          sortType,
          defaultSortBy,
          defaultSortDirection,
          defaultSortType,
          sortRules,
        }),
        // Text is ordered in the language the host says it is in, else the
        // interface language, rather than whichever the runtime defaults to.
        sortLocale: resolvedSortLocale,
        disabledKeys: disabledKeysSet,
        selectionMode,
        selectedKeys: selectedKeysSet ?? defaultSelectedKeysSet,
      }}
    >
      <CollectionContent
        key={dragAndDropHooksInUse(dragAndDropHooks)}
        items={items}
        keyExtractor={keyExtractor}
        layout={layout}
        renderItem={renderItem}
        emptyState={
          // `undefined` only, not nullish: `emptyState` is a ReactNode, and
          // `null` is how a caller says "render no empty state at all" —
          // which is what the default parameter this replaced meant too.
          emptyState === undefined
            ? intl.formatMessage(messages.noItems)
            : emptyState
        }
        className={className}
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        selectionMode={selectionMode}
        selectedKeys={selectedKeysSet}
        defaultSelectedKeys={defaultSelectedKeysSet}
        onSelectionChange={onSelectionChange}
        disabledKeys={disabledKeysSet}
        disallowEmptySelection={disallowEmptySelection}
        nativeItemSemantics={nativeItemSemantics}
        itemsContainControls={itemsContainControls}
        animate={animate}
        animationKey={animationKey}
        dragAndDropHooks={dragAndDropHooks}
        scrollable={scrollable}
        virtualized={virtualized}
        overscan={overscan}
        viewportClassName={viewportClassName}
        fade={fade}
        orientation={orientation}
        layoutGroupId={layoutGroupId}
        movingInKeys={movingInKeys}
        // Sort props
        sortBy={sortBy}
        sortDirection={sortDirection}
        sortType={sortType}
        defaultSortBy={defaultSortBy}
        defaultSortDirection={defaultSortDirection}
        defaultSortType={defaultSortType}
        onSortChange={onSortChange}
        sortRules={sortRules}
        sortLocale={resolvedSortLocale}
        // Filter props
        filterQuery={filterQuery}
        filterExecution={filterExecution}
        defaultFilterQuery={defaultFilterQuery}
        onFilterChange={onFilterChange}
        onFilterResultsChange={onFilterResultsChange}
        filterKeys={filterKeys}
        filterFuseOptions={filterFuseOptions}
        filterDebounceMs={filterDebounceMs}
        filterMinQueryLength={filterMinQueryLength}
      >
        {children}
      </CollectionContent>
    </CollectionProvider>
  );
}
