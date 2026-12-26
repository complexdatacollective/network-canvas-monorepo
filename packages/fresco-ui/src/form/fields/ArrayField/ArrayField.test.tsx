import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { commonCatalogLoaders } from '@codaco/app-i18n/common';
import {
  createCatalogSource,
  ecosystemLocales,
  mergeCatalogs,
} from '@codaco/app-i18n/locales';
import { AppI18nProvider, useAppIntl } from '@codaco/app-i18n/react';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import DialogProvider from '../../../dialogs/DialogProvider';
import Surface from '../../../layout/Surface';
import { frescoUiCatalogLoaders } from '../../../locales/catalogs';
import ArrayField, {
  ArrayFieldDragHandle,
  stripManagedProperties,
  type ArrayFieldEditorProps,
  type ArrayFieldProps,
  type ArrayFieldItemProps,
} from './ArrayField';

type Item = {
  id?: string;
  label: string;
};

const catalogs = createCatalogSource(
  commonCatalogLoaders,
  frescoUiCatalogLoaders,
);
await catalogs.load('es');

function TestItem({
  item,
  index,
  itemCount,
  isSortable,
  dragControls,
  onMove,
  onChange,
  onCancel,
  onDelete,
  onEdit,
  disabled,
}: ArrayFieldItemProps<Item>) {
  return (
    <div data-testid={`item-${item.label}`} data-internal-id={item._internalId}>
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <span>{item.label}</span>
      <button
        type="button"
        onClick={() => onChange?.({ id: item.id, label: item.label ?? 'new' })}
      >
        Save
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" onClick={onEdit}>
        Edit
      </button>
      <button type="button" onClick={onDelete}>
        Delete
      </button>
    </div>
  );
}

function NestedSurfaceItem() {
  return (
    <Surface noContainer data-testid="nested-surface">
      Nested surface
    </Surface>
  );
}

function TestEditor({
  item,
  index,
  isNewItem,
  onSave,
  onCancel,
}: ArrayFieldEditorProps<Item>) {
  if (!item) return null;

  return (
    <dialog open data-index={index}>
      <span>{isNewItem ? 'New editor' : 'Existing editor'}</span>
      <button
        type="button"
        onClick={() => onSave?.({ id: item.id, label: item.label })}
      >
        Save editor
      </button>
      <button type="button" onClick={onCancel}>
        Cancel editor
      </button>
    </dialog>
  );
}

/** An editor that shows the item it was opened on, template and all. */
function TemplateReportingEditor({
  item,
  onSave,
  onCancel,
}: ArrayFieldEditorProps<Item>) {
  if (!item) return null;

  return (
    <dialog open>
      <span data-testid="new-item">
        {JSON.stringify(stripManagedProperties<Item>(item))}
      </span>
      <button
        type="button"
        onClick={() => onSave?.(stripManagedProperties<Item>(item))}
      >
        Save editor
      </button>
      <button type="button" onClick={onCancel}>
        Cancel editor
      </button>
    </dialog>
  );
}

/** An item whose edit control is registered as the row's focus-return target. */
function TriggerItem({
  item,
  onEdit,
  editTriggerRef,
}: ArrayFieldItemProps<Item>) {
  return (
    <div data-testid={`item-${item.label}`}>
      <button type="button" ref={editTriggerRef} onClick={onEdit}>
        Edit {item.label}
      </button>
    </div>
  );
}

/**
 * An external editor that returns focus the way a modal one does: it resolves
 * `getEditorTrigger` in an effect once the close has committed, not when the
 * editor opened. The timing is the point — the add button and the saved row
 * swap places in that same commit.
 */
function ReturnFocusEditor({
  item,
  onSave,
  onCancel,
  getEditorTrigger,
}: ArrayFieldEditorProps<Item>) {
  const wasOpen = useRef(false);
  const isOpen = item !== undefined;

  useEffect(() => {
    if (wasOpen.current && !isOpen) getEditorTrigger()?.focus();
    wasOpen.current = isOpen;
  }, [isOpen, getEditorTrigger]);

  if (!item) return null;

  return (
    <dialog open>
      <button
        type="button"
        onClick={() => onSave?.({ id: item.id, label: item.label })}
      >
        Save editor
      </button>
      <button type="button" onClick={onCancel}>
        Cancel editor
      </button>
    </dialog>
  );
}

const renderField = (props: Partial<ArrayFieldProps<Item>> = {}) =>
  render(
    <DialogProvider>
      <ArrayField<Item>
        value={[]}
        onChange={() => undefined}
        itemTemplate={() => ({ label: 'new' })}
        itemComponent={TestItem}
        confirmDelete={false}
        {...props}
      />
    </DialogProvider>,
  );

describe('ArrayField', () => {
  /**
   * The element that holds the items is a list, and a list supports neither
   * `aria-readonly` nor `aria-required`.
   *
   * Every field's props carry both — `useField` sets `aria-readonly` on all of
   * them, even when false — and this field spreads what it is given onto the
   * list. An attribute a role does not support is not something a screen
   * reader ignores; it is undefined behaviour, and axe reports it as a
   * critical `aria-allowed-attr` violation on every story that renders one.
   *
   * Nothing is lost by leaving them off: each item's own controls carry their
   * readonly and required state, and `aria-disabled` — which a list does
   * support — still says the whole field is unavailable. Checked with
   * `required` and `readOnly` BOTH set, because `aria-required="false"` is
   * tolerated where `aria-required="true"` is not, so the false case alone
   * would pass with the bug still in place.
   */
  it('leaves attributes a list does not support off the list', () => {
    renderField({
      'value': [{ id: 'one', label: 'one' }],
      'readOnly': true,
      'aria-readonly': true,
      'aria-required': true,
      'aria-disabled': true,
      'aria-label': 'Content blocks',
    });

    const list = screen.getByRole('list', { name: 'Content blocks' });
    expect(list).not.toHaveAttribute('aria-readonly');
    expect(list).not.toHaveAttribute('aria-required');
    // The one that IS supported, so the omission above is a rule about which
    // attributes a list may carry rather than the field dropping its state.
    expect(list).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps each item out of the tab order', () => {
    renderField({
      value: [{ id: 'one', label: 'one' }],
      itemComponent: NestedSurfaceItem,
    });

    // Motion's Reorder.Item is a tab stop by default; items reorder through
    // their drag handle instead.
    const item = screen.getByTestId('nested-surface').closest('li');
    expect(item).not.toHaveAttribute('tabindex');
  });

  /** Every editable list is added to with the same button. */
  it('gives a compact list the same add button as any other list', () => {
    const { unmount } = renderField({ density: 'default' });
    const usual = screen.getByRole('button', { name: 'Add Item' }).className;
    unmount();
    renderField({ density: 'compact' });

    expect(screen.getByRole('button', { name: 'Add Item' }).className).toBe(
      usual,
    );
  });

  it('draws the rows of a compact list on the same surface as any other list', () => {
    const surfaceOf = (density: 'default' | 'compact') => {
      const { unmount } = renderField({
        density,
        value: [{ id: 'a', label: 'Alpha' }],
      });
      const row = screen.getByTestId('item-Alpha').closest('li');
      const background = row?.className.match(/bg-surface\S*/)?.[0];
      unmount();
      return background;
    };

    expect(surfaceOf('default')).toBe('bg-surface-accent');
    expect(surfaceOf('compact')).toBe('bg-surface-accent');
  });

  it('draws the rows of a list inside an accent row one level deeper than the row', () => {
    render(
      <Surface series="accent">
        <ArrayField<Item>
          density="compact"
          value={[{ id: 'a', label: 'Alpha' }]}
          onChange={vi.fn()}
          getId={(item) => item.id}
          itemComponent={TestItem}
        />
      </Surface>,
      { wrapper: DialogProvider },
    );

    expect(screen.getByTestId('item-Alpha').closest('li')).toHaveClass(
      'bg-surface-accent-1',
    );
  });

  it('draws the rows of a list in the series that it is given', () => {
    render(
      <Surface series="accent">
        <ArrayField<Item>
          density="compact"
          rowSeries="default"
          value={[{ id: 'a', label: 'Alpha' }]}
          onChange={vi.fn()}
          getId={(item) => item.id}
          itemComponent={TestItem}
        />
      </Surface>,
      { wrapper: DialogProvider },
    );

    expect(screen.getByTestId('item-Alpha').closest('li')).toHaveClass(
      'bg-surface',
    );
  });

  it('draws the separator between each two rows, and not as an item', () => {
    const { container } = renderField({
      density: 'compact',
      separator: 'and',
      value: ['Alpha', 'Beta', 'Gamma'].map((label) => ({ id: label, label })),
    });

    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(
      Array.from(container.querySelectorAll('ul > li'), (row) =>
        row.getAttribute('aria-hidden') === 'true' ? row.textContent : 'row',
      ),
    ).toEqual(['row', 'and', 'row', 'and', 'row']);
  });

  it('draws no separator for one row', () => {
    renderField({
      density: 'compact',
      separator: 'and',
      value: [{ id: 'a', label: 'Alpha' }],
    });

    expect(screen.queryByText('and')).toBeNull();
  });

  it('keeps draft additions out of onChange until they are saved', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({ onChange });

    await user.click(screen.getByRole('button', { name: 'Add Item' }));
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenCalledWith([{ label: 'new' }]);
  });

  it('emits an insert descriptor instead of a whole-value change when requested', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onOperation = vi.fn();
    renderField({ onChange, onOperation });

    await user.click(screen.getByRole('button', { name: 'Add Item' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onOperation).toHaveBeenCalledWith({
      type: 'insert',
      index: 0,
      item: { label: 'new' },
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Added item at position 1 of 1.',
    );
  });

  it('emits replace and remove descriptors with confirmed array indices', async () => {
    const user = userEvent.setup();
    const onOperation = vi.fn();
    renderField({
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onOperation,
    });

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[1]!);
    await user.click(screen.getAllByRole('button', { name: 'Save' })[1]!);
    expect(onOperation).toHaveBeenLastCalledWith({
      type: 'replace',
      index: 1,
      item: { id: 'two', label: 'two' },
    });

    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]!);
    expect(onOperation).toHaveBeenLastCalledWith({
      type: 'remove',
      index: 0,
    });
    // Singular: the announcement is an ICU `plural`, where the template
    // literal it replaced said "1 items remaining".
    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed item 1. 1 item remaining.',
    );
  });

  it('removes a cancelled draft without changing the external value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({ onChange });

    await user.click(screen.getByRole('button', { name: 'Add Item' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('item-new')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('strips internal tracking properties from emitted values', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({
      value: [{ label: 'existing' }],
      onChange,
    });

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onChange).toHaveBeenCalledWith([{ label: 'existing' }]);
  });

  it('deletes an item without serializing internal tracking properties', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onChange,
    });

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    await user.click(deleteButtons[0]!);

    expect(onChange).toHaveBeenCalledWith([{ id: 'two', label: 'two' }]);
  });

  /**
   * A deleted row stays mounted for as long as its exit animation runs. For
   * that window the document holds a row that is no longer in the value, with
   * every one of its controls still in the accessibility tree and still
   * tabbable — so "the second row" and "the row at this index" answer with a
   * node that is about to be destroyed. What follows is focus on a removed
   * element, which falls back to `<body>`.
   *
   * Real Motion timing is the point of the test: with the suite's usual
   * instant animations the window does not exist, and a ten-second transition
   * makes it wide enough that the assertions do not race the exit.
   */
  it('drops a deleted row out of the list while it animates away', async () => {
    await withAnimationsEnabled(async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();

      render(
        <DialogProvider>
          <MotionConfig transition={{ duration: 10 }}>
            <ArrayField<Item>
              value={[
                { id: 'one', label: 'one' },
                { id: 'two', label: 'two' },
              ]}
              getId={(item) => item.id}
              onChange={onChange}
              itemTemplate={() => ({ label: 'new' })}
              itemComponent={TestItem}
              confirmDelete={false}
            />
          </MotionConfig>
        </DialogProvider>,
      );

      const [firstDelete, secondDelete] = screen.getAllByRole('button', {
        name: 'Delete',
      });
      if (!firstDelete || !secondDelete) throw new Error('expected two rows');

      await user.click(firstDelete);
      expect(onChange).toHaveBeenCalledWith([{ id: 'two', label: 'two' }]);

      // The removed row is still mounted — that window is what the assertions
      // below are about, and they say nothing without it.
      expect(firstDelete.isConnected).toBe(true);
      expect(screen.getAllByRole('button', { name: 'Delete' })).toEqual([
        secondDelete,
      ]);
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
  });

  it('passes the current item index to an external editor', async () => {
    const user = userEvent.setup();
    renderField({
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      editorComponent: TestEditor,
    });

    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    await user.click(editButtons[1]!);

    expect(screen.getByRole('dialog')).toHaveAttribute('data-index', '1');
    expect(screen.getByText('Existing editor')).toBeInTheDocument();
  });

  it('preserves an internal ID when a controlled item is replaced immutably', async () => {
    const value = [{ label: 'before' }];
    const { rerender } = render(
      <DialogProvider>
        <ArrayField<Item>
          value={value}
          onChange={() => undefined}
          itemTemplate={() => ({ label: 'new' })}
          itemComponent={TestItem}
          confirmDelete={false}
        />
      </DialogProvider>,
    );
    const originalId = screen.getByTestId('item-before').dataset.internalId;

    rerender(
      <DialogProvider>
        <ArrayField<Item>
          value={[{ label: 'after' }]}
          onChange={() => undefined}
          itemTemplate={() => ({ label: 'new' })}
          itemComponent={TestItem}
          confirmDelete={false}
        />
      </DialogProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('item-after').dataset.internalId).toBe(
        originalId,
      );
    });
  });

  it('reorders with arrow keys and clamps movement to the list bounds', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({
      sortable: true,
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onChange,
    });

    const secondHandle = screen.getByRole('button', {
      name: 'Reorder item 2 of 2',
    });
    await user.click(secondHandle);
    fireEvent.keyDown(secondHandle, { key: 'ArrowUp' });

    expect(onChange).toHaveBeenCalledWith([
      { id: 'two', label: 'two' },
      { id: 'one', label: 'one' },
    ]);

    fireEvent.keyDown(secondHandle, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('restores focus to the drag handle after a keyboard reorder', async () => {
    // jsdom does not reproduce the browser blur that follows repositioning the
    // moved element, so this asserts the refocus mechanism fires; the live focus
    // retention is verified downstream in a real browser.
    renderField({
      sortable: true,
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onChange: vi.fn(),
    });

    const secondHandle = screen.getByRole('button', {
      name: 'Reorder item 2 of 2',
    });
    secondHandle.focus();
    const focusSpy = vi.spyOn(secondHandle, 'focus');

    fireEvent.keyDown(secondHandle, { key: 'ArrowUp' });

    await waitFor(() => expect(focusSpy).toHaveBeenCalled());
  });

  it('does not refocus the handle for a clamped keyboard press at the bounds', async () => {
    renderField({
      sortable: true,
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onChange: vi.fn(),
    });

    const firstHandle = screen.getByRole('button', {
      name: 'Reorder item 1 of 2',
    });
    firstHandle.focus();
    const focusSpy = vi.spyOn(firstHandle, 'focus');

    fireEvent.keyDown(firstHandle, { key: 'ArrowUp' });

    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('commits one move descriptor for one keyboard reorder', () => {
    const onOperation = vi.fn();
    renderField({
      sortable: true,
      value: [
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
      ],
      getId: (item) => item.id,
      onOperation,
    });

    const secondHandle = screen.getByRole('button', {
      name: 'Reorder item 2 of 2',
    });
    fireEvent.keyDown(secondHandle, { key: 'ArrowUp' });

    expect(onOperation).toHaveBeenCalledOnce();
    expect(onOperation).toHaveBeenCalledWith({
      type: 'move',
      from: 1,
      to: 0,
      item: { id: 'two', label: 'two' },
    });
  });

  it('hides the add action at maxItems', () => {
    renderField({
      value: [{ label: 'only' }],
      maxItems: 1,
    });

    expect(
      screen.queryByRole('button', { name: 'Add Item' }),
    ).not.toBeInTheDocument();
  });

  // Regression: `getEditorTrigger` answered the add button for every new-item
  // session, so saving the item that reaches `maxItems` returned null — the
  // button it named had just unmounted — and focus escaped the list entirely.
  it('returns focus to the new row when saving the item that fills the list', async () => {
    const user = userEvent.setup();
    renderField({
      maxItems: 1,
      itemComponent: TriggerItem,
      editorComponent: ReturnFocusEditor,
    });

    await user.click(screen.getByRole('button', { name: 'Add Item' }));
    await user.click(screen.getByRole('button', { name: 'Save editor' }));

    // The add button is gone, so it cannot be the focus target.
    expect(
      screen.queryByRole('button', { name: 'Add Item' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit new' })).toHaveFocus();
  });

  it('blocks add, edit, delete, and reorder while disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderField({
      disabled: true,
      sortable: true,
      value: [{ id: 'one', label: 'one' }],
      getId: (item) => item.id,
      onChange,
    });

    expect(screen.getByRole('button', { name: 'Add Item' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(
      screen.queryByRole('button', { name: 'Reorder item 1 of 1' }),
    ).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // Regression: ArrayField used to swap the real onDeleteItem/onEditItem/
  // onChange/onUpdateItem handlers for `() => undefined` stubs while
  // disabled/readOnly, rather than omitting them. Every one of those stubs
  // is truthy, so an itemComponent that renders its edit/delete affordance
  // from handler presence (a normal, encouraged pattern — see below) drew a
  // live-looking control wired to a no-op instead of hiding it.
  it.each([
    ['disabled', { disabled: true }],
    ['readOnly', { readOnly: true }],
  ])(
    'omits (rather than stubs) onDelete/onEdit/onChange/onUpdate passed to itemComponent when %s',
    async (_label, fieldProps) => {
      let latestProps: ArrayFieldItemProps<Item> | undefined;
      function CapturingItem(props: ArrayFieldItemProps<Item>) {
        latestProps = props;
        return <div data-testid={`item-${props.item.label}`} />;
      }

      renderField({
        ...fieldProps,
        value: [{ id: 'one', label: 'one' }],
        getId: (item) => item.id,
        itemComponent: CapturingItem,
      });

      expect(latestProps?.onDelete).toBeUndefined();
      expect(latestProps?.onEdit).toBeUndefined();
      expect(latestProps?.onChange).toBeUndefined();
      expect(latestProps?.onUpdate).toBeUndefined();
    },
  );

  it('passes real onDelete/onEdit/onChange/onUpdate handlers to itemComponent when interaction is enabled', () => {
    let latestProps: ArrayFieldItemProps<Item> | undefined;
    function CapturingItem(props: ArrayFieldItemProps<Item>) {
      latestProps = props;
      return <div data-testid={`item-${props.item.label}`} />;
    }

    renderField({
      value: [{ id: 'one', label: 'one' }],
      getId: (item) => item.id,
      itemComponent: CapturingItem,
    });

    expect(latestProps?.onDelete).toBeInstanceOf(Function);
    expect(latestProps?.onEdit).toBeInstanceOf(Function);
    expect(latestProps?.onUpdate).toBeInstanceOf(Function);
  });

  it('lets an itemComponent hide its edit/delete affordance from handler presence while disabled', () => {
    function ConditionalItem({
      item,
      onEdit,
      onDelete,
    }: ArrayFieldItemProps<Item>) {
      return (
        <div data-testid={`item-${item.label}`}>
          {onEdit && (
            <button type="button" onClick={onEdit}>
              Edit
            </button>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete}>
              Delete
            </button>
          )}
        </div>
      );
    }

    renderField({
      disabled: true,
      value: [{ id: 'one', label: 'one' }],
      getId: (item) => item.id,
      itemComponent: ConditionalItem,
    });

    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).not.toBeInTheDocument();
  });

  it('omits onSave passed to editorComponent when disabled', () => {
    let latestOnSave: ((value: Item) => void) | undefined;
    function CapturingEditor(props: ArrayFieldEditorProps<Item>) {
      latestOnSave = props.onSave;
      return null;
    }

    renderField({
      disabled: true,
      value: [{ id: 'one', label: 'one' }],
      getId: (item) => item.id,
      editorComponent: CapturingEditor,
    });

    expect(latestOnSave).toBeUndefined();
  });

  it('adds immediately without draft state when immediateAdd is enabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    function ControlledField() {
      const [value, setValue] = useState<Item[]>([]);
      return (
        <ArrayField<Item>
          value={value}
          onChange={(nextValue) => {
            setValue(nextValue ?? []);
            onChange(nextValue);
          }}
          immediateAdd
          itemTemplate={() => ({ label: 'immediate' })}
          itemComponent={TestItem}
          confirmDelete={false}
        />
      );
    }

    render(
      <DialogProvider>
        <ControlledField />
      </DialogProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Add Item' }));

    expect(onChange).toHaveBeenCalledWith([{ label: 'immediate' }]);
  });

  describe('without an itemTemplate', () => {
    // Written out rather than through `renderField`, which passes a template:
    // the prop being omissible at all is half of what these pin.
    const renderTemplateless = (
      props: Partial<ArrayFieldProps<Item>> & {
        onChange: (v?: Item[]) => void;
      },
    ) =>
      render(
        <DialogProvider>
          <ArrayField<Item>
            value={[]}
            itemComponent={TestItem}
            confirmDelete={false}
            {...props}
          />
        </DialogProvider>,
      );

    it('opens the editor on an item with nothing in it', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderTemplateless({
        onChange,
        editorComponent: TemplateReportingEditor,
      });

      await user.click(screen.getByRole('button', { name: 'Add Item' }));

      // Every field of the new row is answered in the editor, so the row it
      // opens on carries nothing the list invented for it.
      expect(screen.getByTestId('new-item')).toHaveTextContent('{}');

      await user.click(screen.getByRole('button', { name: 'Save editor' }));

      expect(onChange).toHaveBeenCalledWith([{}]);
    });

    it('appends an item with nothing in it when there is no editor', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderTemplateless({ onChange, immediateAdd: true });

      await user.click(screen.getByRole('button', { name: 'Add Item' }));

      expect(onChange).toHaveBeenCalledWith([{}]);
    });
  });

  describe('the delete confirmation', () => {
    const promptLabel = {
      id: 'test.arrayField.prompt',
      defaultMessage: 'prompt',
    };

    const renderDeletableRow = (props: Partial<ArrayFieldProps<Item>> = {}) =>
      renderField({
        value: [{ id: 'one', label: 'one' }],
        getId: (item) => item.id,
        confirmDelete: true,
        ...props,
      });

    it('names the row when the list has a word for its rows', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderDeletableRow({ itemLabel: promptLabel, onChange });

      await user.click(screen.getByRole('button', { name: 'Delete' }));

      expect(
        await screen.findByText('Delete this prompt?'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('This prompt will be removed from the list.'),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Delete prompt' }));

      expect(onChange).toHaveBeenCalledWith([]);
    });

    /**
     * A row that names its own affordances in the list's word for a row, and
     * registers the control that opens the removal so focus can find its way
     * back into the list afterwards. What every row of a dialog-edited list
     * looks like.
     */
    function NamedRow({
      item,
      itemLabel,
      onDelete,
      deleteTriggerRef,
    }: ArrayFieldItemProps<Item>) {
      const intl = useAppIntl();
      const noun = itemLabel ? intl.formatMessage(itemLabel) : 'item';

      return (
        <div>
          <span>{item.label}</span>
          <button
            type="button"
            ref={deleteTriggerRef}
            onClick={onDelete}
            aria-label={`Remove ${noun} ${item.label ?? ''}`}
          >
            Remove
          </button>
        </div>
      );
    }

    const renderNamedRows = (labels: string[]) =>
      render(
        <DialogProvider>
          <ArrayField<Item>
            value={labels.map((label) => ({ id: label, label }))}
            getId={(item) => item.id}
            onChange={() => undefined}
            itemComponent={NamedRow}
            itemLabel={promptLabel}
            confirmDelete
          />
        </DialogProvider>,
      );

    /**
     * The row's own controls are named for the researcher, and a stage editor
     * mounts several of these lists at once — so a row that could not reach
     * the list's noun would leave every one of them a row of buttons called
     * "Remove" to anyone navigating by them (#1391). The list already declares
     * that noun for the confirmation; this is the same declaration reaching
     * the row.
     */
    it('tells each row the word the list uses for its rows', () => {
      renderNamedRows(['one']);

      expect(
        screen.getByRole('button', { name: 'Remove prompt one' }),
      ).toBeInTheDocument();
    });

    it('follows a locale change while the confirmation is up', async () => {
      const user = userEvent.setup();
      // The noun is a descriptor so that it is translated like the sentence
      // around it; this stands in for the catalog entry a real list ships.
      const view = (locale: string) => (
        <AppI18nProvider
          locale={locale}
          locales={ecosystemLocales}
          messages={mergeCatalogs(
            catalogs.peek(locale) ?? {},
            locale === 'es' ? { [promptLabel.id]: 'pregunta' } : {},
          )}
        >
          <DialogProvider>
            <ArrayField<Item>
              value={[{ id: 'one', label: 'one' }]}
              getId={(item) => item.id}
              onChange={() => undefined}
              itemComponent={TestItem}
              itemLabel={promptLabel}
              confirmDelete
            />
          </DialogProvider>
        </AppI18nProvider>
      );

      const { rerender } = render(view('en'));

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      expect(
        await screen.findByRole('dialog', { name: 'Delete this prompt?' }),
      ).toBeInTheDocument();

      // The dialog outlives the click that raised it, and the rest of it —
      // Cancel, and the copy `confirm` supplies itself — is already following
      // the reader's language, so its named copy has to as well.
      rerender(view('es'));

      const translated = screen.getByRole('dialog', {
        name: '¿Eliminar pregunta?',
      });
      expect(
        within(translated).getByText(
          'Se eliminará de la lista esta entrada (pregunta).',
        ),
      ).toBeInTheDocument();
      expect(
        within(translated).getByRole('button', { name: 'Eliminar pregunta' }),
      ).toBeInTheDocument();
      expect(
        within(translated).getByRole('button', { name: 'Cancelar' }),
      ).toBeInTheDocument();
    });

    it('keeps the generic wording when the list has no word for its rows', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderDeletableRow({ onChange });

      await user.click(screen.getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Are you sure?')).toBeInTheDocument();
      expect(
        screen.getByText('This action cannot be undone.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/prompt/)).toBeNull();

      // `Delete` is the row's own control as well as the confirm button, so
      // the confirm is the one inside the dialog.
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(onChange).toHaveBeenCalledWith([]);
    });
  });
});
