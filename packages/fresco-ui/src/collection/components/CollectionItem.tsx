'use client';

import { memo, useCallback, useContext, useRef } from 'react';

import {
  CollectionItemContext,
  NativeItemSemanticsContext,
  useCollectionId,
  useSelectionManager,
} from '../contexts';
import { useSelectableItem } from '../hooks/useSelectableItem';
import type { Layout } from '../layout/Layout';
import type { CollectionProps, ItemProps, ItemRenderer, Node } from '../types';

type CollectionItemProps<T> = {
  node: Node<T>;
  renderItem: ItemRenderer<T>;
  dragAndDropHooks?: CollectionProps<T>['dragAndDropHooks'];
  layout: Layout<T>;
};

function CollectionItemComponent<T>({
  node,
  renderItem,
  dragAndDropHooks,
  layout,
}: CollectionItemProps<T>) {
  const selectionManager = useSelectionManager();
  const collectionId = useCollectionId() ?? 'collection';
  const nativeItemSemantics = useContext(NativeItemSemanticsContext);
  const localRef = useRef<HTMLElement>(null);

  const { itemProps, isSelected, isFocused, isDisabled } = useSelectableItem({
    key: node.key,
    selectionManager,
    ref: localRef,
  });

  // Get item-level drag props if hooks provided. Whether the hook is provided
  // never changes while this is mounted: Collection keys its content on it
  // (see `dragAndDropHooksInUse`).
  const dndDragPropsRaw = dragAndDropHooks?.useDraggableItemProps
    ? // oxlint-disable-next-line react/hooks -- called on every render or on none: Collection remounts its content when the hook comes or goes
      dragAndDropHooks.useDraggableItemProps(node.key)
    : {};

  // Extract DnD props, excluding ones that would override Collection's accessibility semantics:
  // - tabIndex: Collection uses roving tabindex (-1), DnD sets 0
  // - role: Collection uses 'option', DnD sets 'button'
  // - aria-label: Should come from rendered item (e.g., Node's label), not DnD's announcedName
  // - onKeyDown: Must be composed with Collection's handler (extracted separately below)
  const {
    'ref': dragRef,
    'tabIndex': dndTabIndex,
    'role': dndRole,
    'aria-label': dndAriaLabel,
    'onKeyDown': dndOnKeyDown,
    ...dndDragProps
  } = dndDragPropsRaw as {
    'ref'?: (el: HTMLElement | null) => void;
    'tabIndex'?: number;
    'role'?: string;
    'aria-label'?: string;
    'onKeyDown'?: React.KeyboardEventHandler<HTMLElement>;
    'onPointerDown'?: React.PointerEventHandler;
    'onPointerMove'?: React.PointerEventHandler;
    [key: string]: unknown;
  };
  // These DnD props are intentionally unused - Collection overrides them
  void dndTabIndex;
  void dndRole;
  void dndAriaLabel;

  // Compose keyboard handlers: DnD handler runs first to handle drag operations,
  // then Collection's handler for selection (if not handled by DnD).
  // This order is important because:
  // - During drag mode: DnD handles Enter/Space for drop, arrow keys for navigation
  // - Normal mode: DnD only handles Ctrl+D/Alt+Space, Collection handles Enter/Space for selection
  const composedOnKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      // DnD handler first - it will preventDefault/stopPropagation if it handles the event
      if (dndOnKeyDown) {
        dndOnKeyDown(e);
      }
      // Only call Collection handler if DnD didn't handle the event
      if (!e.defaultPrevented) {
        itemProps.onKeyDown?.(e);
      }
    },
    [dndOnKeyDown, itemProps],
  );

  // Combined ref callback that also registers the element with the layout
  const combinedRef = useCallback(
    (el: HTMLElement | null) => {
      (localRef as React.MutableRefObject<HTMLElement | null>).current = el;
      if (dragRef) {
        dragRef(el);
      }
      // Register the element with the layout for DOM-based position queries
      layout.registerItemRef(node.key, el);
    },
    [dragRef, layout, node.key],
  );

  const itemId = `${collectionId}-item-${node.key}`;
  const contextValue = { key: node.key };

  // Native links and buttons do not honor aria-disabled by themselves. Use
  // capture handlers so consumers can keep their own activation handlers
  // without accidentally bypassing Collection's disabled state.
  const blockDisabledNativeClick = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  }, []);
  const blockDisabledNativeKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
    },
    [],
  );

  // Build ItemProps to pass to renderItem. In native mode only the keys the
  // Collection actually owns are present, so a consumer's own handlers survive
  // `<a onClick={…} {...itemProps}>` in either spread order.
  const fullItemProps: ItemProps = nativeItemSemantics
    ? {
        'ref': combinedRef,
        'aria-disabled': isDisabled || undefined,
        'data-collection-item': true,
        'data-selected': isSelected || undefined,
        'data-focused': isFocused || undefined,
        'data-disabled': isDisabled || undefined,
        'id': itemId,
        ...(isDisabled
          ? {
              tabIndex: -1,
              onClickCapture: blockDisabledNativeClick,
              onKeyDownCapture: blockDisabledNativeKeyDown,
            }
          : {}),
        ...(dndOnKeyDown ? { onKeyDown: dndOnKeyDown } : {}),
        ...dndDragProps,
      }
    : {
        'ref': combinedRef,
        'tabIndex': itemProps.tabIndex,
        'role': 'option',
        // An option that can be selected always states whether it is, so a
        // screen reader can say "not selected". A collection with no
        // selection says nothing.
        'aria-selected': itemProps['aria-selected'],
        'aria-disabled': isDisabled || undefined,
        'data-collection-item': true,
        'data-selected': isSelected || undefined,
        'data-focused': isFocused || undefined,
        'data-disabled': isDisabled || undefined,
        'data-dragging': undefined,
        'data-drop-target': undefined,
        'onFocus': itemProps.onFocus,
        'onClick': itemProps.onClick,
        'onKeyDown': composedOnKeyDown,
        'onPointerDown': dndDragProps.onPointerDown,
        'onPointerMove': dndDragProps.onPointerMove,
        'id': itemId,
        ...dndDragProps,
      };

  return (
    <CollectionItemContext.Provider value={contextValue}>
      {renderItem(node.value, fullItemProps)}
    </CollectionItemContext.Provider>
  );
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo() erases the component's generic parameter; this is the same component with it restored
export const CollectionItem = memo(
  CollectionItemComponent,
) as typeof CollectionItemComponent;
