'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { type RefObject, useCallback, useEffect, useRef } from 'react';

import { isEventFromOwnSubtree } from '../isEventFromOwnSubtree';
import type { SelectionManager } from '../selection/SelectionManager';
import type { KeyboardDelegate } from './types';

type UseSelectableCollectionOptions = {
  /** Selection manager for the collection */
  selectionManager: SelectionManager;
  /** Keyboard delegate for navigation */
  keyboardDelegate: KeyboardDelegate;
  /** Ref to the collection container element */
  ref: RefObject<HTMLElement | null> | null;
  /** Whether empty selection is disallowed */
  disallowEmptySelection?: boolean;
  /** Whether select all (Ctrl+A) is disabled */
  disallowSelectAll?: boolean;
  /** Whether type-ahead search is disabled */
  disallowTypeAhead?: boolean;
};

type UseSelectableCollectionResult = {
  /** Props to spread on the collection container */
  collectionProps: {
    onKeyDown: (e: React.KeyboardEvent) => void;
    onFocus: (e: React.FocusEvent) => void;
    onBlur: (e: React.FocusEvent) => void;
    tabIndex: number;
  };
};

/**
 * Provides keyboard navigation for a collection.
 * Implements roving tabindex pattern and handles selection via keyboard.
 */
export function useSelectableCollection(
  options: UseSelectableCollectionOptions,
): UseSelectableCollectionResult {
  const {
    selectionManager,
    keyboardDelegate,
    ref,
    disallowSelectAll = false,
    disallowTypeAhead = false,
  } = options;

  const isRtl = useDirection() === 'rtl';

  // Type-ahead search state
  const searchRef = useRef('');
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const handleTypeAhead = useCallback(
    (char: string) => {
      if (disallowTypeAhead || !keyboardDelegate.getKeyForSearch) {
        return;
      }

      // Clear existing timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      // Append character to search string
      searchRef.current += char;

      // Search for matching key
      const matchKey = keyboardDelegate.getKeyForSearch(
        searchRef.current,
        selectionManager.focusedKey ?? undefined,
      );

      if (matchKey !== null) {
        selectionManager.setFocusedKey(matchKey);
      }

      // Clear search after 500ms idle
      searchTimeoutRef.current = setTimeout(() => {
        searchRef.current = '';
      }, 500);
    },
    [disallowTypeAhead, keyboardDelegate, selectionManager],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // A keystroke typed into a popup this collection's items rendered through
      // a portal reaches here through the React tree. It belongs to the popup:
      // driving list navigation, type-ahead or `clearSelection()` from inside
      // an open overlay is never what the researcher asked for.
      if (!isEventFromOwnSubtree(e)) return;

      // A key that something inside the collection has already handled is
      // left alone: a keyboard drag's keys, or the Escape with which a node
      // closes its revealed label, which must not also clear the selection.
      if (e.defaultPrevented) return;

      const { focusedKey } = selectionManager;

      // An order-following delegate's "left" is the previous item, which a
      // right-to-left layout places on the right.
      const swapHorizontal = isRtl && keyboardDelegate.horizontalFollowsOrder;
      const key = !swapHorizontal
        ? e.key
        : e.key === 'ArrowLeft'
          ? 'ArrowRight'
          : e.key === 'ArrowRight'
            ? 'ArrowLeft'
            : e.key;

      // Handle navigation keys
      switch (key) {
        case 'ArrowDown': {
          e.preventDefault();
          const nextKey = focusedKey
            ? keyboardDelegate.getKeyBelow(focusedKey)
            : keyboardDelegate.getFirstKey();

          if (nextKey !== null) {
            if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
              // Range selection
              selectionManager.extendSelection(nextKey);
            }
            selectionManager.setFocusedKey(nextKey);
          }
          break;
        }

        case 'ArrowUp': {
          e.preventDefault();
          const prevKey = focusedKey
            ? keyboardDelegate.getKeyAbove(focusedKey)
            : keyboardDelegate.getLastKey();

          if (prevKey !== null) {
            if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
              // Range selection
              selectionManager.extendSelection(prevKey);
            }
            selectionManager.setFocusedKey(prevKey);
          }
          break;
        }

        case 'ArrowLeft': {
          if (keyboardDelegate.getKeyLeftOf && focusedKey) {
            e.preventDefault();
            const leftKey = keyboardDelegate.getKeyLeftOf(focusedKey);
            if (leftKey !== null) {
              if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
                selectionManager.extendSelection(leftKey);
              }
              selectionManager.setFocusedKey(leftKey);
            }
          }
          break;
        }

        case 'ArrowRight': {
          if (keyboardDelegate.getKeyRightOf && focusedKey) {
            e.preventDefault();
            const rightKey = keyboardDelegate.getKeyRightOf(focusedKey);
            if (rightKey !== null) {
              if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
                selectionManager.extendSelection(rightKey);
              }
              selectionManager.setFocusedKey(rightKey);
            }
          }
          break;
        }

        case 'Home': {
          e.preventDefault();
          const firstKey = keyboardDelegate.getFirstKey();
          if (firstKey !== null) {
            if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
              selectionManager.extendSelection(firstKey);
            }
            selectionManager.setFocusedKey(firstKey);
          }
          break;
        }

        case 'End': {
          e.preventDefault();
          const lastKey = keyboardDelegate.getLastKey();
          if (lastKey !== null) {
            if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
              selectionManager.extendSelection(lastKey);
            }
            selectionManager.setFocusedKey(lastKey);
          }
          break;
        }

        case 'PageUp': {
          if (keyboardDelegate.getKeyPageAbove && focusedKey) {
            e.preventDefault();
            const pageUpKey = keyboardDelegate.getKeyPageAbove(focusedKey);
            if (pageUpKey !== null) {
              if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
                selectionManager.extendSelection(pageUpKey);
              }
              selectionManager.setFocusedKey(pageUpKey);
            }
          }
          break;
        }

        case 'PageDown': {
          if (keyboardDelegate.getKeyPageBelow && focusedKey) {
            e.preventDefault();
            const pageDownKey = keyboardDelegate.getKeyPageBelow(focusedKey);
            if (pageDownKey !== null) {
              if (e.shiftKey && selectionManager.selectionMode === 'multiple') {
                selectionManager.extendSelection(pageDownKey);
              }
              selectionManager.setFocusedKey(pageDownKey);
            }
          }
          break;
        }

        case ' ':
        case 'Enter': {
          if (
            focusedKey !== null &&
            selectionManager.selectionMode !== 'none'
          ) {
            e.preventDefault();
            // A key held down repeats its keydown, but it is still one press.
            if (!e.repeat) selectionManager.toggleSelection(focusedKey);
          }
          break;
        }

        case 'a': {
          if (
            (e.ctrlKey || e.metaKey) &&
            !disallowSelectAll &&
            selectionManager.selectionMode === 'multiple'
          ) {
            e.preventDefault();
            selectionManager.selectAll();
            break;
          }
          // Fall through to type-ahead for regular 'a' key
          handleTypeAhead(e.key);
          break;
        }

        case 'Escape': {
          if (!options.disallowEmptySelection) {
            e.preventDefault();
            selectionManager.clearSelection();
          }
          break;
        }

        default: {
          // Type-ahead search
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            handleTypeAhead(e.key);
          }
        }
      }
    },
    [
      selectionManager,
      keyboardDelegate,
      disallowSelectAll,
      options.disallowEmptySelection,
      handleTypeAhead,
      isRtl,
    ],
  );

  const handleFocus = useCallback(
    (e: React.FocusEvent) => {
      // Focus moving between two items of a popup this collection's items
      // rendered through a portal is not focus entering this collection. Left
      // unguarded it reads as an entry from outside (the previous menu item is
      // not contained either), flipping `isFocused` false→true and re-running
      // the item's focus effect, which drags focus out of the open popup and
      // onto the row behind it.
      if (!isEventFromOwnSubtree(e)) {
        return;
      }

      // Only handle focus if it's entering the collection from outside
      // (not when focus moves between items within the collection)
      if (
        e.relatedTarget instanceof Node &&
        ref?.current?.contains(e.relatedTarget)
      ) {
        return;
      }

      selectionManager.setFocused(true);

      // Delegate focus to the appropriate item
      if (selectionManager.focusedKey === null) {
        const firstSelected = selectionManager.firstSelectedKey;
        const initialKey = firstSelected ?? keyboardDelegate.getFirstKey();
        if (initialKey !== null) {
          selectionManager.setFocusedKey(initialKey);
        }
      }
    },
    [selectionManager, keyboardDelegate, ref],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent) => {
      // Deliberately NOT filtered by `isEventFromOwnSubtree`, unlike focus and
      // keydown above. Blur may only ever CLEAR the flag, so acting on a
      // portalled popup's blur is harmless (the next real focus event inside
      // this collection sets it again, and `isFocused` gates nothing but the
      // item focus effect). Ignoring those blurs would not be harmless: a popup
      // dismissed by a click elsewhere on the page raises its blur from a node
      // outside this subtree, and skipping it would latch `isFocused` true with
      // focus somewhere else entirely — after which repairing `focusedKey`
      // (a filter, or the focused item being removed) would yank focus back
      // into the list unprompted.
      //
      // Only handle blur if focus is leaving the collection entirely
      if (
        e.relatedTarget instanceof Node &&
        ref?.current?.contains(e.relatedTarget)
      ) {
        return;
      }

      selectionManager.setFocused(false);
    },
    [selectionManager, ref],
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  return {
    collectionProps: {
      onKeyDown: handleKeyDown,
      onFocus: handleFocus,
      onBlur: handleBlur,
      tabIndex: 0, // Container is always tabbable - items have tabIndex=-1
    },
  };
}
