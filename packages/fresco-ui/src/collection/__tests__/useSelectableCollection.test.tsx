import { DirectionProvider } from '@base-ui/react/direction-provider';
import { fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { KeyboardDelegate } from '../keyboard/types';
import { useSelectableCollection } from '../keyboard/useSelectableCollection';
import type { SelectionManager } from '../selection/SelectionManager';
import type { Key } from '../types';

// Mock SelectionManager
function createMockSelectionManager(
  overrides: Partial<SelectionManager> = {},
): SelectionManager {
  return {
    selectionMode: 'multiple',
    focusedKey: null,
    isFocused: false,
    selectionBehavior: 'toggle',
    disabledBehavior: 'selection',
    selectedKeys: new Set(),
    isEmpty: true,
    isSelectAll: false,
    firstSelectedKey: null,
    lastSelectedKey: null,
    isSelected: vi.fn(() => false),
    isDisabled: vi.fn(() => false),
    canSelectItem: vi.fn(() => true),
    canFocusItem: vi.fn(() => true),
    setFocusedKey: vi.fn(() => {
      // no-op
    }),
    setFocused: vi.fn(() => {
      // no-op
    }),
    toggleSelection: vi.fn(() => {
      // no-op
    }),
    replaceSelection: vi.fn(() => {
      // no-op
    }),
    extendSelection: vi.fn(() => {
      // no-op
    }),
    selectAll: vi.fn(() => {
      // no-op
    }),
    clearSelection: vi.fn(() => {
      // no-op
    }),
    selectRange: vi.fn(() => {
      // no-op
    }),
    ...overrides,
  } as unknown as SelectionManager;
}

// Mock KeyboardDelegate
function createMockKeyboardDelegate(
  overrides: Partial<KeyboardDelegate> = {},
): KeyboardDelegate {
  return {
    getKeyBelow: vi.fn((key: Key) => {
      const num = Number.parseInt(key as string);
      return isNaN(num) ? null : String(num + 1);
    }),
    getKeyAbove: vi.fn((key: Key) => {
      const num = Number.parseInt(key as string);
      return isNaN(num) || num <= 1 ? null : String(num - 1);
    }),
    getFirstKey: vi.fn(() => '1'),
    getLastKey: vi.fn(() => '5'),
    getKeyForSearch: vi.fn(() => null),
    getKeyLeftOf: vi.fn(() => null),
    getKeyRightOf: vi.fn(() => null),
    ...overrides,
  };
}

// Test component that uses the hook
function TestComponent({
  selectionManager,
  keyboardDelegate,
  disallowEmptySelection = false,
  disallowSelectAll = false,
  disallowTypeAhead = false,
}: {
  selectionManager: SelectionManager;
  keyboardDelegate: KeyboardDelegate;
  disallowEmptySelection?: boolean;
  disallowSelectAll?: boolean;
  disallowTypeAhead?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { collectionProps } = useSelectableCollection({
    selectionManager,
    keyboardDelegate,
    ref,
    disallowEmptySelection,
    disallowSelectAll,
    disallowTypeAhead,
  });

  return (
    <div ref={ref} data-testid="collection" {...collectionProps}>
      {/* Stands for a control inside an item that acts on every key itself. */}
      <div
        data-testid="handles-keys"
        onKeyDown={(event) => event.preventDefault()}
      >
        Item 1
      </div>
      <div data-testid="item-2">Item 2</div>
      <div>Item 3</div>
    </div>
  );
}

describe('useSelectableCollection', () => {
  let selectionManager: SelectionManager;
  let keyboardDelegate: KeyboardDelegate;

  beforeEach(() => {
    selectionManager = createMockSelectionManager();
    keyboardDelegate = createMockKeyboardDelegate();
  });

  describe('keyboard navigation', () => {
    describe('ArrowDown', () => {
      it('should focus first item when no item is focused', () => {
        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: 'ArrowDown' });

        expect(keyboardDelegate.getFirstKey).toHaveBeenCalled();
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('1');
      });

      it('should extend selection with Shift+ArrowDown in multiple mode', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '2',
          selectionMode: 'multiple',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'ArrowDown',
          shiftKey: true,
        });

        expect(selectionManager.extendSelection).toHaveBeenCalledWith('3');
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('3');
      });

      it('should not extend selection in single mode', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '2',
          selectionMode: 'single',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'ArrowDown',
          shiftKey: true,
        });

        expect(selectionManager.extendSelection).not.toHaveBeenCalled();
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('3');
      });
    });

    describe('ArrowUp', () => {
      it('should focus last item when no item is focused', () => {
        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: 'ArrowUp' });

        expect(keyboardDelegate.getLastKey).toHaveBeenCalled();
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('5');
      });
    });

    describe('ArrowLeft/ArrowRight', () => {
      it('should navigate left when delegate supports it', () => {
        selectionManager = createMockSelectionManager({ focusedKey: '3' });
        keyboardDelegate = createMockKeyboardDelegate({
          getKeyLeftOf: vi.fn(() => '2'),
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: 'ArrowLeft' });

        expect(keyboardDelegate.getKeyLeftOf).toHaveBeenCalledWith('3');
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('2');
      });

      it('should navigate right when delegate supports it', () => {
        selectionManager = createMockSelectionManager({ focusedKey: '2' });
        keyboardDelegate = createMockKeyboardDelegate({
          getKeyRightOf: vi.fn(() => '3'),
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: 'ArrowRight' });

        expect(keyboardDelegate.getKeyRightOf).toHaveBeenCalledWith('2');
        expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('3');
      });

      it.each([
        { key: 'ArrowLeft', follows: true, moves: 'getKeyRightOf' },
        { key: 'ArrowRight', follows: true, moves: 'getKeyLeftOf' },
        { key: 'ArrowLeft', follows: false, moves: 'getKeyLeftOf' },
      ] as const)(
        'in a right-to-left layout, $key moves through $moves when the order is followed: $follows',
        ({ key, follows, moves }) => {
          selectionManager = createMockSelectionManager({ focusedKey: '2' });
          keyboardDelegate = createMockKeyboardDelegate({
            horizontalFollowsOrder: follows,
            getKeyLeftOf: vi.fn(() => '1'),
            getKeyRightOf: vi.fn(() => '3'),
          });

          const { getByTestId } = render(
            <DirectionProvider direction="rtl">
              <TestComponent
                selectionManager={selectionManager}
                keyboardDelegate={keyboardDelegate}
              />
            </DirectionProvider>,
          );

          fireEvent.keyDown(getByTestId('collection'), { key });

          expect(keyboardDelegate[moves]).toHaveBeenCalledWith('2');
        },
      );
    });

    describe('Home/End', () => {
      it('should extend selection with Shift+Home', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '3',
          selectionMode: 'multiple',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'Home',
          shiftKey: true,
        });

        expect(selectionManager.extendSelection).toHaveBeenCalledWith('1');
      });

      it('should extend selection with Shift+End', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '2',
          selectionMode: 'multiple',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'End',
          shiftKey: true,
        });

        expect(selectionManager.extendSelection).toHaveBeenCalledWith('5');
      });
    });
  });

  describe('selection', () => {
    describe('Space/Enter', () => {
      // Items handle these keys while they hold DOM focus; this arm runs when
      // the listbox itself does.
      it.each([' ', 'Enter'])('toggles the focused item on %j', (key) => {
        selectionManager = createMockSelectionManager({ focusedKey: '2' });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key });

        expect(selectionManager.toggleSelection).toHaveBeenCalledWith('2');
      });

      it.each([' ', 'Enter'])(
        'toggles once for a held %j, ignoring its repeats',
        (key) => {
          selectionManager = createMockSelectionManager({ focusedKey: '2' });

          const { getByTestId } = render(
            <TestComponent
              selectionManager={selectionManager}
              keyboardDelegate={keyboardDelegate}
            />,
          );

          fireEvent.keyDown(getByTestId('collection'), { key });
          fireEvent.keyDown(getByTestId('collection'), { key, repeat: true });

          expect(selectionManager.toggleSelection).toHaveBeenCalledOnce();
        },
      );

      it('should not toggle when selectionMode is none', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '2',
          selectionMode: 'none',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: ' ' });

        expect(selectionManager.toggleSelection).not.toHaveBeenCalled();
      });
    });

    describe('Ctrl+A', () => {
      it('should select all on Cmd+A (Mac) in multiple mode', () => {
        selectionManager = createMockSelectionManager({
          selectionMode: 'multiple',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'a',
          metaKey: true,
        });

        expect(selectionManager.selectAll).toHaveBeenCalled();
      });

      it('should not select all when disallowSelectAll is true', () => {
        selectionManager = createMockSelectionManager({
          selectionMode: 'multiple',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
            disallowSelectAll={true}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'a',
          ctrlKey: true,
        });

        expect(selectionManager.selectAll).not.toHaveBeenCalled();
      });

      it('should not select all in single mode', () => {
        selectionManager = createMockSelectionManager({
          selectionMode: 'single',
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), {
          key: 'a',
          ctrlKey: true,
        });

        expect(selectionManager.selectAll).not.toHaveBeenCalled();
      });
    });

    describe('Escape', () => {
      it('should not clear when disallowEmptySelection is true', () => {
        selectionManager = createMockSelectionManager({
          focusedKey: '2',
          isEmpty: false,
        });

        const { getByTestId } = render(
          <TestComponent
            selectionManager={selectionManager}
            keyboardDelegate={keyboardDelegate}
            disallowEmptySelection={true}
          />,
        );

        fireEvent.keyDown(getByTestId('collection'), { key: 'Escape' });

        expect(selectionManager.clearSelection).not.toHaveBeenCalled();
      });
    });
  });

  describe('a key already handled inside the collection', () => {
    // A control inside an item marks a key it has acted on as handled, as a
    // node does when Escape closes its revealed label. The collection leaves
    // that key alone, so the same Escape does not also clear the selection.
    it.each([
      ['Escape', {}, 'clearSelection'],
      ['a', { ctrlKey: true }, 'selectAll'],
      ['a', { metaKey: true }, 'selectAll'],
      [' ', {}, 'toggleSelection'],
      ['Enter', {}, 'toggleSelection'],
      ['ArrowDown', {}, 'setFocusedKey'],
      ['Home', { shiftKey: true }, 'extendSelection'],
    ] as const)('is ignored: %j %o', (key, modifiers, action) => {
      selectionManager = createMockSelectionManager({ focusedKey: '2' });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      fireEvent.keyDown(getByTestId('handles-keys'), { key, ...modifiers });
      expect(selectionManager[action]).not.toHaveBeenCalled();

      // The same key from an element that leaves it unhandled reaches the
      // collection.
      fireEvent.keyDown(getByTestId('item-2'), { key, ...modifiers });
      expect(selectionManager[action]).toHaveBeenCalled();
    });
  });

  describe('type-ahead search', () => {
    it('should not search when disallowTypeAhead is true', () => {
      keyboardDelegate = createMockKeyboardDelegate({
        getKeyForSearch: vi.fn(() => '3'),
      });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
          disallowTypeAhead={true}
        />,
      );

      fireEvent.keyDown(getByTestId('collection'), { key: 'c' });

      expect(keyboardDelegate.getKeyForSearch).not.toHaveBeenCalled();
    });

    it('should not search on modified keys', () => {
      keyboardDelegate = createMockKeyboardDelegate({
        getKeyForSearch: vi.fn(() => '3'),
      });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      // Ctrl+c should not trigger search
      fireEvent.keyDown(getByTestId('collection'), { key: 'c', ctrlKey: true });

      // Only the regular 'a' handling with ctrl should have triggered
      // But 'c' with ctrl should not trigger search
      expect(keyboardDelegate.getKeyForSearch).not.toHaveBeenCalled();
    });
  });

  describe('focus handling', () => {
    it('should set focused state on focus', () => {
      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      const collection = getByTestId('collection');
      fireEvent.focus(collection, { target: collection });

      expect(selectionManager.setFocused).toHaveBeenCalledWith(true);
    });

    it('should set initial focus to first selected item', () => {
      selectionManager = createMockSelectionManager({
        focusedKey: null,
        firstSelectedKey: '3',
      });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      const collection = getByTestId('collection');
      fireEvent.focus(collection, { target: collection });

      expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('3');
    });

    it('should set initial focus to first item if none selected', () => {
      selectionManager = createMockSelectionManager({
        focusedKey: null,
        firstSelectedKey: null,
      });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      const collection = getByTestId('collection');
      fireEvent.focus(collection, { target: collection });

      expect(selectionManager.setFocusedKey).toHaveBeenCalledWith('1');
    });

    it('should clear focused state on blur', () => {
      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      const collection = getByTestId('collection');
      fireEvent.blur(collection, { relatedTarget: null });

      expect(selectionManager.setFocused).toHaveBeenCalledWith(false);
    });
  });

  describe('tabIndex', () => {
    it('should always return tabIndex 0 for container', () => {
      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      expect(getByTestId('collection').getAttribute('tabIndex')).toBe('0');
    });

    it('should keep tabIndex 0 even when an item is focused', () => {
      selectionManager = createMockSelectionManager({ focusedKey: '2' });

      const { getByTestId } = render(
        <TestComponent
          selectionManager={selectionManager}
          keyboardDelegate={keyboardDelegate}
        />,
      );

      // Container always has tabIndex 0 - items have tabIndex -1
      expect(getByTestId('collection').getAttribute('tabIndex')).toBe('0');
    });
  });
});
