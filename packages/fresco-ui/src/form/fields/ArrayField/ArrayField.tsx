'use client';

import { GripVerticalIcon, PlusIcon } from 'lucide-react';
import {
  AnimatePresence,
  type DragControls,
  LayoutGroup,
  motion,
  Reorder,
  useDragControls,
  useIsPresent,
} from 'motion/react';
import {
  type ComponentType,
  createContext,
  forwardRef,
  type Ref,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMergeRefs } from 'react-best-merge-refs';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';

import { MotionButton } from '../../../Button';
import { ContainerButtonSize } from '../../../ContainerButtonSize';
import useDialog from '../../../dialogs/useDialog';
import { useAccessibilityAnnouncements } from '../../../dnd/useAccessibilityAnnouncements';
import { useKeyboardReorder } from '../../../dnd/useKeyboardReorder';
import { useAnimationsDisabled } from '../../../hooks/useSafeAnimate';
import useSmoothHeight from '../../../hooks/useSmoothHeight';
import useTokenRadius from '../../../hooks/useTokenRadius';
import Surface, { useSurfaceSeries } from '../../../layout/Surface';
import {
  controlVariants,
  groupSpacingVariants,
  heightVariants,
  inputControlVariants,
  proportionalLucideIconVariants,
  stateVariants,
  textSizeVariants,
} from '../../../styles/controlVariants';
import { cva, cx } from '../../../utils/cva';
import type { CreateFormFieldProps } from '../../Field/types';
import { getInputState } from '../../utils/getInputState';
import { omitWidgetOnlyAria } from '../../utils/omitWidgetOnlyAria';
import { ArrayFieldRowContent } from './ArrayFieldRowContent';
import {
  useArrayFieldItems,
  type ArrayFieldOperation,
  type WithItemProperties,
} from './useArrayFieldItems';

export type {
  ArrayFieldOperation,
  WithItemProperties,
} from './useArrayFieldItems';
// Re-exported here because this module is the package's public entry for
// ArrayField: an item reaching a consumer carries the managed properties, so
// the consumer needs the same strip the hook uses rather than its own copy.
export { stripManagedProperties } from './useArrayFieldItems';

const messages = defineMessages({
  reorderInstructions: {
    id: 'frescoUi.arrayField.reorderInstructions',
    defaultMessage:
      'Drag to reorder. Use the up and down arrow keys with the handle focused.',
    description: 'Tooltip explaining how to operate the reorder drag handle.',
  },
  addItem: {
    id: 'frescoUi.arrayField.addItem',
    defaultMessage: 'Add Item',
    description: 'Default label of the button that adds a list item.',
  },
  emptyState: {
    id: 'frescoUi.arrayField.emptyState',
    defaultMessage: 'No items added yet. Click "Add Item" to get started.',
    description:
      'Default empty state of the list field; mention the add button by its default label.',
  },
  confirmDeleteTitle: {
    id: 'frescoUi.arrayField.confirmDeleteTitle',
    defaultMessage: 'Delete this {itemLabel}?',
    description:
      'Title of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
  confirmDeleteDescription: {
    id: 'frescoUi.arrayField.confirmDeleteDescription',
    defaultMessage: 'This {itemLabel} will be removed from the list.',
    description:
      'Body of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
  cannotBeUndone: {
    id: 'frescoUi.arrayField.cannotBeUndone',
    defaultMessage: 'This action cannot be undone.',
    description:
      'Body of the confirmation raised before one row of a list is deleted, for a list that has not named its rows.',
  },
  deleteUnavailable: {
    id: 'frescoUi.arrayField.deleteUnavailable',
    defaultMessage:
      'This list stopped accepting changes while you were confirming, so nothing was removed. Try again once the list can be edited.',
    description:
      'Shown inside a delete confirmation when the list it was opened on stopped accepting changes while the reader was still deciding, so nothing was deleted.',
  },
  confirmDeleteAction: {
    id: 'frescoUi.arrayField.confirmDeleteAction',
    defaultMessage: 'Delete {itemLabel}',
    description:
      'Confirm button of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
});

/**
 * One sentence of the delete confirmation, formatted where it is rendered
 * rather than where the dialog was raised.
 *
 * A dialog outlives the click that opened it, and `DialogProvider` formats its
 * own copy on every render, so copy frozen into strings at click time would
 * leave the title, body and action in the language the reader has just left
 * while the rest of the dialog follows the new one.
 */
function DeleteConfirmationMessage({
  message,
  itemLabel,
}: {
  message: MessageDescriptor;
  itemLabel: MessageDescriptor;
}) {
  const intl = useAppIntl();

  return (
    <>
      {intl.formatMessage(message, {
        itemLabel: intl.formatMessage(itemLabel),
      })}
    </>
  );
}

// Stable empty array to prevent infinite re-renders when value is undefined
const EMPTY_ARRAY: never[] = [];

/**
 * A list this field can render: an array whose entries are objects.
 *
 * `useArrayFieldItems` keys its internal-id WeakMap on the item objects, so a
 * primitive entry is not merely the wrong shape — it is not a legal WeakMap
 * key at all. See the render-tolerance contract on `useField`.
 */
function isItemList<T extends Record<string, unknown>>(
  value: unknown,
): value is T[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'object' && item !== null)
  );
}

const arrayFieldOwnVariants = cva({
  // `min-w-0` overrides the `min-w-fit` `controlVariants` sets for buttons,
  // whose labels should never be clipped. On this list that floor is
  // `fit-content` of every row at once — a row of selects and buttons — so
  // the group refused to shrink below ~428px and pushed the roster editor
  // past a 390px viewport (#1388). The list wraps and clips its own rows
  // (`overflow-clip text-wrap`), so it has no need of a content floor. `clip`
  // rather than `hidden`, because a list that is still growing round a new row
  // must not scroll when the row's field takes focus.
  base: 'relative w-full min-w-0 flex-col overflow-clip text-wrap',
});

const arrayFieldVariants = cva({
  composes: [
    controlVariants,
    inputControlVariants,
    groupSpacingVariants,
    stateVariants,
    arrayFieldOwnVariants,
  ],
});

/**
 * The list at `density="compact"`: no frame of its own, its rows close
 * together on the surface behind it. A row shows its focus ring outside its
 * edge, so the list does not clip its rows here.
 */
const compactArrayFieldVariants = cva({
  composes: [stateVariants],
  base: 'relative flex w-full min-w-0 flex-col gap-2 rounded text-wrap',
});

/** How much room a list takes (`ArrayFieldCustomProps.density`). */
export type ArrayFieldDensity = 'default' | 'compact';

// Read by the rows and by `ArrayFieldDragHandle`, which an item component
// renders itself, so that a compact list's handles match its rows.
const ArrayFieldDensityContext = createContext<ArrayFieldDensity>('default');

// A row takes focus only when a host sends it there (see `getId`), and then
// it shows that it has it however the researcher arrived.
const itemVariants = cva({
  base: 'focus:focus-styles w-full rounded outline-(--focus-color) select-none',
  variants: {
    density: {
      default: '',
      compact: 'rounded-sm px-3 py-1',
    },
  },
  defaultVariants: {
    density: 'default',
  },
});

/**
 * Enter and exit animations for the list's rows and its empty state.
 *
 * `initial` is resolved from `hasOpened` (see `ArrayField`): rows that
 * arrive with the field's value are simply there, and only what the researcher
 * makes appear animates in. With animations off nothing animates in, so every
 * row is drawn whole on the frame it appears.
 *
 * `exit` is deliberately NOT gated the same way. An exit that finishes in the
 * frame it starts leaves the surviving rows projected against the box the
 * empty state still occupied, and they keep a residual vertical stretch
 * (~1.12) for as long as they are on screen.
 */
const getItemAnimationProps = {
  initial: (hasOpened: boolean) => ({
    opacity: hasOpened ? 0 : 1,
    scale: hasOpened ? 0.6 : 1,
  }),
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.6 },
};

/**
 * The last row of a list, or its empty message, that takes up room: one that
 * is on its way out no longer does.
 */
const lastRow = (list: HTMLElement): HTMLElement | null => {
  for (
    let row = list.lastElementChild;
    row !== null;
    row = row.previousElementSibling
  ) {
    if (
      row instanceof HTMLElement &&
      getComputedStyle(row).position !== 'absolute'
    ) {
      return row;
    }
  }
  return null;
};

/**
 * Props passed to the item content renderer component.
 * The component renders the CONTENT inside a Reorder.Item (not the Reorder.Item itself).
 */
export type ArrayFieldItemProps<T extends Record<string, unknown>> = {
  item: Partial<WithItemProperties<T>>;
  index: number;
  /**
   * Position of this item in the last committed value, or undefined for a draft
   * that is not yet part of it. Adapters that bind index-based field paths to a
   * form store should prefer this over `index`, which tracks the live (possibly
   * mid-reorder-preview) position and is meant for visuals and drag bounds.
   */
  committedIndex?: number;
  itemCount: number;
  isNewItem: boolean;
  /**
   * Save and exit editing mode. Use for inline editing pattern. Undefined
   * when the field is disabled or read-only — an ItemComponent that renders
   * its save affordance from handler presence should omit it then.
   */
  onChange?: (value: T) => void;
  /**
   * Update item data without affecting editing state. Use for always-editing
   * pattern. Undefined when the field is disabled or read-only — an
   * ItemComponent that renders its edit affordance from handler presence
   * should omit it then.
   *
   * Answers `false` when this row is no longer one of the list's — it was
   * removed while the item component was holding on to the handler, which is
   * what an update made after an `await` does. An item component that only
   * ever updates from an event has nothing to read: the row it is rendered
   * from is there by definition. One that updates when a round trip through
   * its host finishes has to check, because the row can go while that runs and
   * an unanswered write is one the researcher is never told about.
   */
  onUpdate?: (value: Partial<T>) => void | boolean;
  onCancel: () => void;
  /**
   * Undefined when the field is disabled or read-only — an ItemComponent
   * that renders its delete affordance from handler presence should omit it
   * then, rather than wiring a live-looking control to a no-op.
   */
  onDelete?: () => void;
  /**
   * Remove this item at once, with no confirmation, and send focus to the
   * list's add button. For an item component that edits in place and lets the
   * researcher cancel an item that they have just added with `immediateAdd`:
   * there is nothing yet to confirm the loss of. Everything else is a
   * deletion, which is `onDelete`. Undefined when the field is disabled or
   * read-only.
   */
  onDiscard?: () => void;
  /**
   * Undefined when the field is disabled or read-only — an ItemComponent
   * that renders its edit affordance from handler presence should omit it
   * then, rather than wiring a live-looking control to a no-op.
   */
  onEdit?: () => void;
  /**
   * Move this item to `targetIndex` — see `ArrayFieldDragHandleProps.onMove`,
   * which every item component forwards this straight into, for the refusal
   * channel it carries.
   *
   * Declared BY REFERENCE rather than restated, deliberately. TypeScript
   * assigns a function of any return type to a `void`-returning one, so a
   * restatement that fell behind would typecheck across the whole repo while
   * quietly making a refusal unsayable for every list — and the handle would
   * then go on waiting to reclaim focus after a move that never happened,
   * firing at the next unrelated reorder. This makes the two impossible to
   * diverge.
   */
  onMove: ArrayFieldDragHandleProps['onMove'];
  isSortable: boolean;
  isBeingEdited: boolean;
  disabled: boolean;
  readOnly: boolean;
  dragControls: DragControls;
  /**
   * Attach to the control that invokes `onEdit`.
   *
   * When an external `editorComponent` closes, ArrayField returns focus here.
   * It has to be a ref rather than an element captured when editing began,
   * because a row that renders nothing while `isBeingEdited` unmounts this
   * control and mounts a FRESH one on the way back — an element captured at
   * open time is a detached node by the time focus is returned.
   */
  editTriggerRef?: (element: HTMLElement | null) => void;
  /**
   * Attach to the control that invokes `onDelete`.
   *
   * It is how the list's own delete confirmation finds the row that takes this
   * one's place: on confirm, both this row and the control that opened the
   * confirmation are gone, and focus has to land on a control the researcher
   * can carry on from rather than on `<body>`, which Base UI resolves to the
   * first tabbable element in the whole document. A ref rather than an element
   * captured when the confirmation opened, for the reason `editTriggerRef`
   * gives.
   *
   * An item component that runs its own confirmation instead does not need it.
   */
  deleteTriggerRef?: (element: HTMLElement | null) => void;
  /**
   * This list's own noun for one of its rows, as the list declared it.
   *
   * A DESCRIPTOR, formatted where the sentence around it is read: a row's
   * affordances are named for the researcher ("Edit prompt", "Delete prompt"),
   * and a list that mounts several of these at once is otherwise a row of
   * identically named buttons to anyone navigating by them. Undefined for a
   * list that has no word for its rows.
   */
  itemLabel?: MessageDescriptor;
  /**
   * Resolves the list's own add control — the one control that survives this
   * row being destroyed.
   *
   * For an item component that runs its OWN delete confirmation (rather than
   * leaning on `confirmDelete`) and so has to name its own `finalFocus`. On
   * confirm, both the row and the Remove control that opened the dialog are
   * gone; when the row was the last one there is no neighbouring row to move
   * to either, and answering `null` there sends focus to `<body>`, which Base
   * UI resolves to the first tabbable element in the whole document.
   *
   * Call it when focus is being RETURNED, not when the dialog opens — see
   * `editTriggerRef` for why an element captured earlier is a dead node by
   * then.
   */
  getAddTrigger: () => HTMLElement | null;
};

export type ArrayFieldEditorProps<T extends Record<string, unknown>> = {
  item: WithItemProperties<T> | undefined; // Undefined when no item is being edited
  index: number | null;
  isNewItem: boolean;
  // Editors get onSave to reflect the fact that this should be called once
  // the user is done editing, rather than onChange which implies continuous updates.
  // Undefined when the field is disabled or read-only — an EditorComponent
  // that renders its save affordance from handler presence should omit it
  // then, rather than wiring a live-looking control to a no-op.
  onSave?: (value: T) => void;
  onCancel: () => void;
  /**
   * Resolves the control that opened the current editing session: the edited
   * row's own `editTriggerRef`, or the add button for a new item.
   *
   * Call it when focus is being RETURNED (i.e. pass it as a dialog's
   * `finalFocus`), not when the editor opens — see `editTriggerRef`.
   */
  getEditorTrigger: () => HTMLElement | null;
};

/**
 * Custom props specific to ArrayField (excluding value/onChange/InjectedFieldProps).
 */
type ArrayFieldCustomProps<T extends Record<string, unknown>> = {
  sortable?: boolean;
  maxItems?: number;
  itemClasses?:
    | string
    | ((item: WithItemProperties<T>, isBeingEdited: boolean) => string);

  /**
   * How much room the list takes. `'compact'` is for a short list inside
   * other settings, such as the options of an attribute or a popover: the
   * list has no frame, each row is a single line with little padding
   * and no shadow. The add button is the same as in any other
   * list. Its drag handles are 24 px wide, because the rows sit too close for
   * the spacing exception described at `ArrayFieldDragHandle`.
   *
   * @default 'default'
   */
  density?: ArrayFieldDensity;

  /**
   * Optional function to extract an ID from an item.
   * If the item has its own ID, return it. Otherwise return undefined.
   * When undefined is returned, ArrayField generates and tracks an internal ID.
   *
   * @example
   * // For items with an 'id' property
   * getId={(item) => item.id}
   *
   * @example
   * // For items without IDs (all get internal IDs)
   * // Simply omit this prop
   *
   * An id it returns is also written on the item's element as
   * `data-item-id`, so a host can find the row an item is drawn in.
   */
  getId?: (item: T) => string | undefined;

  /**
   * Component that renders the content inside each Reorder.Item.
   * Receives item data (with _internalId), callbacks, and dragControls for implementing a drag handle.
   *
   * Can also render edit UI for inline editing.
   *
   * Note: ArrayField handles the Reorder.Item wrapper automatically.
   * This component only needs to render the item's visual content and styling.
   */
  itemComponent: ComponentType<ArrayFieldItemProps<T>>;

  /**
   * Provided a dedicated component used to edit an item in the array. Useful
   * for complex editors such as modals or side panels.
   *
   * Accepts ArrayFieldEditorProps<T>.
   */
  editorComponent?: ComponentType<ArrayFieldEditorProps<T>>;

  /**
   * Function that returns a new item template when adding a new item.
   * Note: You don't need to include an 'id' property - ArrayField handles ID generation internally.
   *
   * Optional: a list whose rows are filled in from nothing — every field of a
   * new row answered in the editor, no seeded defaults — adds an empty item,
   * which is what `DialogEditing` and every row dialog written after it does
   * with the template it has to pass today.
   */
  itemTemplate?: () => Partial<T>;

  /**
   * This list's own noun for one of its rows ("prompt", "option"), as a
   * DESCRIPTOR rather than a string, so the word a researcher reads is one
   * extraction sees and a translator can answer for.
   *
   * Given, the delete confirmation names what is being deleted instead of
   * asking the generic "Are you sure?"; absent, it keeps that generic copy,
   * which is all a list with no word for its rows can honestly say.
   */
  itemLabel?: MessageDescriptor;
  addButtonLabel?: string;
  emptyStateMessage?: string;
  confirmDelete?: boolean;

  /**
   * When true, clicking "Add" immediately adds a confirmed item without entering
   * editing mode. Use this for the "always editing" pattern where items show
   * editable UI at all times.
   *
   * @default false
   */
  immediateAdd?: boolean;

  /**
   * Receive one semantic descriptor for each committed mutation. When this is
   * provided, it replaces the value-level onChange callback so array-aware
   * form stores can preserve index-based metadata.
   *
   * Return `false` when the operation did NOT reach whatever this consumer
   * commits to — a document that refused the write, a row it could not resolve
   * — and the list puts its rows back to `value`. Returning nothing means the
   * operation was taken, which is what a consumer whose own `value` is the only
   * place a row can go always does. The answer matters because this list draws
   * every mutation out of its own state before reporting it and re-reads
   * `value` only when `value` changes: a consumer committing somewhere else can
   * refuse without its value changing at all, and the row would then stay on
   * screen belonging to no list.
   */
  onOperation?: (operation: ArrayFieldOperation<T>) => void | boolean;
};

export type ArrayFieldProps<T extends Record<string, unknown>> =
  CreateFormFieldProps<T[], 'ul', ArrayFieldCustomProps<T>>;

export type ArrayFieldDragHandleProps = {
  dragControls: DragControls;
  index: number;
  itemCount: number;
  /**
   * Move the item to `targetIndex`.
   *
   * Return `false` when the move is REFUSED — a list with ordering rules of its
   * own (Architect's timeline refuses a reorder that would strand a skip
   * destination) leaves the item where it was, and the handle must then not go
   * on waiting to reclaim focus. Returning nothing means the move happened,
   * which is what every caller without ordering rules does.
   */
  onMove: (targetIndex: number) => void | boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
};

/**
 * TARGET SIZE DEPENDENCY — do not tighten the gap around the handle.
 *
 * The handle renders roughly 16 x 48 px, which is under WCAG 2.5.8's 24 x 24
 * minimum. It is compliant only through that success criterion's SPACING
 * EXCEPTION: the surrounding gap keeps a >= 24 px exclusion zone around its
 * centre, because the nearest adjacent target sits ~12 px away.
 *
 * That is a deliberate, reviewed choice (the handle blends into the item panel
 * by design — see the accent Surface item treatment), NOT an oversight. But it
 * means the compliance lives in the LAYOUT, not here: any
 * change that brings a neighbouring control closer, or that packs items more
 * tightly, breaks 2.5.8 with nothing in this file to warn you.
 *
 * If you tighten the spacing, widen the handle to >= 24 px in the same change —
 * which is a pixel change, so it needs an E2E visual baseline regeneration
 * (see the `regenerating-e2e-visual-snapshots` skill). A `compact` list does
 * this: its handles are a 24 x 32 px target of their own.
 */
const dragHandleVariants = cva({
  composes: [heightVariants, textSizeVariants, proportionalLucideIconVariants],
});

const compactDragHandleClasses =
  'inline-flex h-8 w-6 shrink-0 items-center justify-center focus:outline-current';

/**
 * Pointer drag handle with an arrow-key equivalent, for any reorderable list.
 *
 * Exported for lists that are not `ArrayField`s. `onMove` carries a refusal
 * channel so a list with ordering rules of its own can answer whether a move
 * was accepted.
 */
export function ArrayFieldDragHandle({
  dragControls,
  index,
  itemCount,
  onMove,
  disabled = false,
  label,
  className,
  size = 'md',
}: ArrayFieldDragHandleProps) {
  const intl = useAppIntl();
  const density = useContext(ArrayFieldDensityContext);
  const resolvedLabel = label ?? `Reorder item ${index + 1} of ${itemCount}`;
  const { ref, ...keyboardReorder } = useKeyboardReorder({
    index,
    itemCount,
    onMove,
  });

  return (
    <button
      ref={ref}
      type="button"
      aria-label={resolvedLabel}
      title={intl.formatMessage(messages.reorderInstructions)}
      // A disabled or read-only list is not reorderable. Four call sites have
      // always passed this; the handle used to drop it on the floor, leaving
      // both the pointer drag and the arrow keys live in a form nobody was
      // allowed to edit.
      disabled={disabled}
      className={cx(
        dragHandleVariants({ size: density === 'compact' ? 'sm' : size }),
        density === 'compact' && compactDragHandleClasses,
        // `focusable` is the design system's focus ring. Reordering with the
        // keyboard is only usable if you can see which handle holds focus, and
        // this is a control that MOVES while focused.
        'focusable',
        'ui-disabled:cursor-not-allowed ui-disabled:opacity-50',
        'cursor-grab touch-none active:cursor-grabbing',
        className,
      )}
      onClick={(event) => event.stopPropagation()}
      // Guarded explicitly rather than left to the `disabled` attribute. A
      // disabled button is unfocusable and swallows clicks, but whether it
      // receives `pointerdown` is not something to bet a locked form on — and
      // announcing `aria-keyshortcuts` for keys that do nothing is its own
      // small lie.
      {...(disabled ? {} : keyboardReorder)}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (disabled) return;
        dragControls.start(event);
      }}
    >
      <GripVerticalIcon />
    </button>
  );
}

type ArrayFieldItemWrapperProps<T extends Record<string, unknown>> = {
  item: WithItemProperties<T>;
  /** The item's own id, from `getId`. */
  itemId: string | undefined;
  index: number;
  committedIndex?: number;
  itemCount: number;
  isSortable: boolean;
  isBeingEdited: boolean;
  isNewItem: boolean;
  hasOpened: boolean;
  /** Whether the row is edited in a dialog that it morphs into. */
  hasEditor: boolean;
  onCancel: () => void;
  onChange?: (value: T) => void;
  // Answers the same way `onMoveItem` below does, and for the same reason: a
  // `=> void` hop anywhere along the way type-erases the answer before it
  // reaches the item component, and still typechecks.
  onUpdateItem?: (internalId: string, value: Partial<T>) => void | boolean;
  onDeleteItem?: (internalId: string) => void;
  onDiscardItem?: (internalId: string) => void;
  onEditItem?: (internalId: string) => void;
  // Carries the refusal channel through the wrapper too, for the reason given
  // on `ArrayFieldItemProps.onMove`: a `=> void` hop anywhere along the way
  // type-erases the `false` before it reaches the handle, and still typechecks.
  onMoveItem: (
    internalId: string,
    targetIndex: number,
  ) => ReturnType<ArrayFieldDragHandleProps['onMove']>;
  onDragStartItem: (internalId: string) => void;
  onDragEndItem: () => void;
  ItemComponent: ComponentType<ArrayFieldItemProps<T>>;
  editTriggerRef: (element: HTMLElement | null) => void;
  deleteTriggerRef: (element: HTMLElement | null) => void;
  itemLabel?: MessageDescriptor;
  getAddTrigger: () => HTMLElement | null;
  disabled: boolean;
  readOnly: boolean;
  itemClasses?:
    | string
    | ((item: WithItemProperties<T>, isBeingEdited: boolean) => string);
};

/**
 * Internal wrapper component for each item that provides drag controls.
 * Uses forwardRef to allow parent components to access the underlying li element.
 */
function ArrayFieldItemWrapperInner<T extends Record<string, unknown>>(
  {
    item,
    itemId,
    index,
    committedIndex,
    itemCount,
    isSortable,
    isBeingEdited,
    isNewItem,
    hasOpened,
    hasEditor,
    onDeleteItem,
    onDiscardItem,
    onEditItem,
    onMoveItem,
    onDragStartItem,
    onDragEndItem,
    onCancel,
    onChange,
    onUpdateItem,
    ItemComponent,
    editTriggerRef,
    deleteTriggerRef,
    itemLabel,
    getAddTrigger,
    itemClasses,
    disabled,
    readOnly,
  }: ArrayFieldItemWrapperProps<T>,
  ref: Ref<HTMLLIElement>,
) {
  const dragControls = useDragControls();
  const density = useContext(ArrayFieldDensityContext);
  const isOnAccent = useSurfaceSeries() === 'accent';
  // A row morphs into the dialog that edits it through its `layoutId`. Motion
  // mixes the two ends' radii and leaves the row with the result, so the row
  // must hold its `rounded-*` value as a number as well, or the morph runs
  // from (and settles on) square corners.
  const itemRef = useRef<HTMLLIElement>(null);
  const itemRadius = useTokenRadius(itemRef);
  const itemRefs = useMergeRefs({ itemRef, ref });
  // A removed row stays mounted for as long as its exit animation runs. It is
  // not part of the list any more: leaving it in the accessibility tree and in
  // the tab ring means "the row at this index", "the last row" and every query
  // for one of its controls can answer with a node that is about to be
  // destroyed — and focus moved onto one of them falls back to `<body>` when
  // it goes.
  const isPresent = useIsPresent();

  const resolvedItemClasses =
    typeof itemClasses === 'function'
      ? itemClasses(item, isBeingEdited)
      : itemClasses;

  // Memoize item-specific callbacks to prevent re-renders. Each stays
  // `undefined` when the corresponding array-level handler is undefined
  // (the field is disabled or read-only), rather than falling back to a
  // no-op stub — an ItemComponent that renders its affordance from handler
  // presence must see it absent, not a live-looking control wired to nothing.
  const onUpdate = useMemo(
    () =>
      onUpdateItem
        ? (data: Partial<T>) => onUpdateItem(item._internalId, data)
        : undefined,
    [onUpdateItem, item._internalId],
  );

  const onDelete = useMemo(
    () => (onDeleteItem ? () => onDeleteItem(item._internalId) : undefined),
    [onDeleteItem, item._internalId],
  );

  const onDiscard = useMemo(
    () => (onDiscardItem ? () => onDiscardItem(item._internalId) : undefined),
    [onDiscardItem, item._internalId],
  );

  const onEdit = useMemo(
    () => (onEditItem ? () => onEditItem(item._internalId) : undefined),
    [onEditItem, item._internalId],
  );

  const onMove = useCallback(
    (targetIndex: number) => onMoveItem(item._internalId, targetIndex),
    [onMoveItem, item._internalId],
  );

  return (
    <Surface
      as={Reorder.Item}
      noContainer
      // Naming the series starts it again from its first level, which would
      // draw the row in the colour of an accent row that the list is in.
      {...(!isOnAccent && ({ series: 'accent' } as const))}
      {...(density === 'compact' &&
        ({ spacing: 'none', shadow: 'none' } as const))}
      ref={itemRefs}
      data-item-id={itemId}
      style={{ borderRadius: itemRadius }}
      // Motion 14.6 makes every Reorder.Item a tab stop for its own
      // grab-and-move keys. Items reorder through their drag handle, so the
      // item itself stays out of the tab order.
      tabIndex={undefined}
      value={item}
      dragListener={false}
      dragControls={dragControls}
      onDragStart={() => onDragStartItem(item._internalId)}
      onDragEnd={onDragEndItem}
      className={cx(itemVariants({ density }), resolvedItemClasses)}
      aria-hidden={isPresent ? undefined : true}
      inert={!isPresent}
      custom={hasOpened}
      // A row changes size by its real height (`ArrayFieldRowContent`), so
      // Motion only moves it: resizing it as well would be a scale, which
      // stretches its text. One that is edited in a dialog takes the size of
      // the dialog on the way back from it.
      layout={hasEditor ? true : 'position'}
      layoutId={item._internalId}
      variants={getItemAnimationProps}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <ArrayFieldRowContent
        isBeingEdited={isBeingEdited}
        opens={hasOpened}
        hasEditor={hasEditor}
      >
        <ItemComponent
          item={item}
          index={index}
          committedIndex={committedIndex}
          itemCount={itemCount}
          isSortable={isSortable}
          isBeingEdited={isBeingEdited}
          onCancel={onCancel}
          onChange={onChange}
          onUpdate={onUpdate}
          isNewItem={isNewItem}
          onDelete={onDelete}
          onDiscard={onDiscard}
          onEdit={onEdit}
          onMove={onMove}
          disabled={disabled}
          readOnly={readOnly}
          dragControls={dragControls}
          editTriggerRef={editTriggerRef}
          deleteTriggerRef={deleteTriggerRef}
          itemLabel={itemLabel}
          getAddTrigger={getAddTrigger}
        />
      </ArrayFieldRowContent>
    </Surface>
  );
}

// Generic forwardRef wrapper that preserves the generic type parameter
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- forwardRef erases the generic parameter; this is the same component with its signature restated
const ArrayFieldItemWrapper = forwardRef(ArrayFieldItemWrapperInner) as <
  T extends Record<string, unknown>,
>(
  props: ArrayFieldItemWrapperProps<T> & { ref?: Ref<HTMLLIElement> },
) => React.JSX.Element;

export default function ArrayField<T extends Record<string, unknown>>({
  value = EMPTY_ARRAY as T[],
  onChange,
  onOperation,
  sortable = false,
  maxItems,
  getId,
  itemComponent: ItemComponent,
  editorComponent: EditorComponent,
  // A row whose every field is answered in the editor starts from nothing.
  itemTemplate = () => ({}),
  itemLabel,
  addButtonLabel,
  emptyStateMessage,
  confirmDelete = true,
  immediateAdd = false,
  itemClasses,
  density = 'default',
  disabled,
  readOnly,
  className,
  ...ariaProps
}: ArrayFieldProps<T>) {
  const intl = useAppIntl();
  const resolvedAddButtonLabel =
    addButtonLabel ?? intl.formatMessage(messages.addItem);
  const resolvedEmptyStateMessage =
    emptyStateMessage ?? intl.formatMessage(messages.emptyState);
  // Props for getInputState - combines disabled/readOnly with aria props
  const inputStateProps = { disabled, readOnly, ...ariaProps };

  // Rendering only: a stored value of another shape shows an empty list until
  // the form's reset lands. Both branches are referentially stable across
  // renders, which `useArrayFieldItems`' external-value sync depends on.
  const itemValue = isItemList<T>(value) ? value : (EMPTY_ARRAY as T[]);

  const { confirm } = useDialog();
  const { announce } = useAccessibilityAnnouncements();
  const isInteractionDisabled = (disabled ?? false) || (readOnly ?? false);
  // Read by a delete confirmation when it is ANSWERED; see its `onConfirm`.
  const interactionDisabledRef = useRef(isInteractionDisabled);
  useLayoutEffect(() => {
    interactionDisabledRef.current = isInteractionDisabled;
  });

  const handleCommittedChange = useCallback(
    (nextValue: T[], operation: ArrayFieldOperation<T>): void | boolean => {
      // Answered straight through, refusal included: this list's rows go back
      // to `value` when the consumer says the operation reached nothing.
      if (onOperation) return onOperation(operation);
      // The value-level route cannot refuse — the value it is handed IS where
      // the rows live, so reporting the change is the write.
      onChange?.(nextValue);
    },
    [onChange, onOperation],
  );

  const {
    items,
    committedIndexById,
    setItems,
    editingItem,
    isAddingNew,
    startAdding,
    addItem,
    startEditing,
    cancelEditing,
    saveEditing,
    removeItem,
    updateItem,
    isDraft,
  } = useArrayFieldItems(itemValue, handleCommittedChange, { getId });

  const editingIndex = editingItem
    ? items.findIndex((item) => item._internalId === editingItem._internalId)
    : null;
  const confirmedItemCount = items.filter((item) => !item._draft).length;

  /**
   * Focus return for an external editor.
   *
   * `editTriggerElements` is keyed by `_internalId` and written by React when
   * a row's trigger MOUNTS or UNMOUNTS — not on every render, which is the
   * whole point of the memoised ref callbacks below. It therefore always holds
   * the CURRENT element for a row, including the fresh one mounted after a row
   * that hid its controls while being edited comes back. `lastEditingRef`
   * remembers which session was open, because by the time focus is returned
   * `editingItem` is already null.
   */
  const [editTriggerElements] = useState(() => new Map<string, HTMLElement>());
  /**
   * The same register for the control that opens each row's DELETE, so the
   * confirmation can hand focus to the row that takes the removed one's place
   * rather than sending the researcher back out to the add button from the
   * middle of a list.
   */
  const [deleteTriggerElements] = useState(
    () => new Map<string, HTMLElement>(),
  );
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const lastEditingRef = useRef<{ internalId: string; isNew: boolean } | null>(
    null,
  );

  useLayoutEffect(() => {
    if (editingItem) {
      lastEditingRef.current = {
        internalId: editingItem._internalId,
        isNew: isAddingNew,
      };
    }
  });

  // Cached per row so the ref identity is stable across renders — a fresh
  // callback each render would make React detach and reattach every row's
  // trigger on every keystroke.
  const [editTriggerCallbacks] = useState(
    () => new Map<string, (element: HTMLElement | null) => void>(),
  );
  const [deleteTriggerCallbacks] = useState(
    () => new Map<string, (element: HTMLElement | null) => void>(),
  );

  const registerEditTrigger = useCallback(
    (internalId: string) => {
      const cached = editTriggerCallbacks.get(internalId);
      if (cached) return cached;

      const callback = (element: HTMLElement | null) => {
        if (element) {
          editTriggerElements.set(internalId, element);
        } else {
          editTriggerElements.delete(internalId);
        }
      };
      editTriggerCallbacks.set(internalId, callback);
      return callback;
    },
    [editTriggerCallbacks, editTriggerElements],
  );

  const registerDeleteTrigger = useCallback(
    (internalId: string) => {
      const cached = deleteTriggerCallbacks.get(internalId);
      if (cached) return cached;

      const callback = (element: HTMLElement | null) => {
        if (element) {
          deleteTriggerElements.set(internalId, element);
        } else {
          deleteTriggerElements.delete(internalId);
        }
      };
      deleteTriggerCallbacks.set(internalId, callback);
      return callback;
    },
    [deleteTriggerCallbacks, deleteTriggerElements],
  );

  // The list's add button, resolved lazily. Handed to every row so an item
  // component running its own delete confirmation can name a surviving focus
  // target — the same answer this component's own `confirmDelete` path gives.
  const getAddTrigger = useCallback(() => addButtonRef.current, []);

  const getEditorTrigger = useCallback(() => {
    const session = lastEditingRef.current;
    const rowTrigger = session
      ? editTriggerElements.get(session.internalId)
      : undefined;
    // A row deleted while its editor was open has no trigger to go back to.
    const connectedRowTrigger = rowTrigger?.isConnected ? rowTrigger : null;

    if (session && !session.isNew && connectedRowTrigger) {
      return connectedRowTrigger;
    }

    // A new item was never a row, so its opener is the add button — which is
    // also the best remaining answer for an edited row that has since gone.
    //
    // Except at `maxItems`, where there IS no add button: saving the item that
    // fills the list unmounts it in the same commit that mounts the saved
    // row. Answering null there loses focus altogether — the caller's fallback
    // is that same detached button, which every `finalFocus` resolver rejects
    // for being disconnected — so hand back the row this session just
    // committed. `saveEditing` keeps the draft's `_internalId`, so the map
    // lookup above resolves to that freshly mounted control.
    return addButtonRef.current ?? connectedRowTrigger;
  }, [editTriggerElements]);

  // The rows as last rendered, or as a reorder preview has since left them.
  const latestItemsRef = useRef(items);
  useLayoutEffect(() => {
    latestItemsRef.current = items;
  });
  const pointerDragRef = useRef<{
    internalId: string;
    from: number | null;
  } | null>(null);

  const startPointerDrag = useCallback(
    (internalId: string) => {
      if (isInteractionDisabled) return;
      const itemIndex = items.findIndex(
        (item) => item._internalId === internalId,
      );
      if (itemIndex === -1) return;
      const item = items[itemIndex];
      const from = item?._draft
        ? null
        : items.slice(0, itemIndex).filter((candidate) => !candidate._draft)
            .length;
      pointerDragRef.current = { internalId, from };
      latestItemsRef.current = items;
    },
    [isInteractionDisabled, items],
  );

  const finishPointerDrag = useCallback(() => {
    const drag = pointerDragRef.current;
    pointerDragRef.current = null;
    if (!drag || drag.from === null || isInteractionDisabled) return;

    const previewItems = latestItemsRef.current;
    const itemIndex = previewItems.findIndex(
      (item) => item._internalId === drag.internalId,
    );
    if (itemIndex === -1) return;
    const to = previewItems
      .slice(0, itemIndex)
      .filter((candidate) => !candidate._draft).length;
    if (drag.from === to) return;

    setItems(previewItems, { type: 'move', from: drag.from, to });
    announce(
      `Moved item ${drag.from + 1} to position ${to + 1} of ${previewItems.length}.`,
    );
  }, [announce, isInteractionDisabled, setItems]);

  // Answers `false` on every path that leaves the item where it was, so the
  // drag handle disarms rather than waiting to reclaim focus after a move that
  // did not happen. `undefined` means it moved — the same contract every other
  // `onMove` is written to.
  const moveItem = useCallback(
    (internalId: string, targetIndex: number): void | boolean => {
      if (isInteractionDisabled) return false;

      const currentIndex = items.findIndex(
        (item) => item._internalId === internalId,
      );
      const boundedIndex = Math.max(0, Math.min(targetIndex, items.length - 1));
      if (currentIndex === -1 || currentIndex === boundedIndex) return false;

      const reorderedItems = [...items];
      const [movedItem] = reorderedItems.splice(currentIndex, 1);
      if (!movedItem) return false;
      reorderedItems.splice(boundedIndex, 0, movedItem);

      const confirmedBefore = items.filter((item) => !item._draft);
      const confirmedAfter = reorderedItems.filter((item) => !item._draft);
      const from = confirmedBefore.findIndex(
        (item) => item._internalId === internalId,
      );
      const to = confirmedAfter.findIndex(
        (item) => item._internalId === internalId,
      );
      if (from === -1 || from === to) {
        setItems(reorderedItems);
      } else {
        setItems(reorderedItems, { type: 'move', from, to });
      }
      announce(
        `Moved item ${currentIndex + 1} to position ${boundedIndex + 1} of ${items.length}.`,
      );
    },
    [announce, isInteractionDisabled, items, setItems],
  );

  const commitEditing = useCallback(
    (data: T) => {
      const wasAdding = editingItem?._draft === true;
      const newItemPosition = wasAdding
        ? items
            .slice(0, editingIndex ?? items.length)
            .filter((item) => !item._draft).length + 1
        : null;
      saveEditing(data);
      if (newItemPosition !== null) {
        announce(
          `Added item at position ${newItemPosition} of ${confirmedItemCount + 1}.`,
        );
      }
    },
    [
      announce,
      confirmedItemCount,
      editingIndex,
      editingItem?._draft,
      items,
      saveEditing,
    ],
  );

  /**
   * The delete control focus should land on once the row at `position` among
   * the committed rows is gone: the row that takes its place, the last row
   * when it was itself the last, and the add button when the list is emptied.
   *
   * Named by id rather than found in the document, so the row on its way out —
   * which stays mounted, `inert` and `aria-hidden`, until its exit animation
   * ends — cannot be the answer.
   */
  const surviving = useCallback(
    (removedId: string, position: number): HTMLElement | null => {
      const remaining = latestItemsRef.current.filter(
        (item) => !item._draft && item._internalId !== removedId,
      );
      const neighbour = remaining[Math.min(position, remaining.length - 1)];
      const control = neighbour
        ? deleteTriggerElements.get(neighbour._internalId)
        : undefined;
      return control?.isConnected ? control : addButtonRef.current;
    },
    [deleteTriggerElements],
  );

  const discardItem = useCallback(
    (internalId: string) => {
      const position =
        items
          .filter((item) => !item._draft)
          .findIndex((item) => item._internalId === internalId) + 1;
      removeItem(internalId);
      if (position > 0) {
        const remaining = confirmedItemCount - 1;
        announce(
          `Removed item ${position}. ${remaining} ${remaining === 1 ? 'item' : 'items'} remaining.`,
        );
      }
      // The item is going, and the control in it that was pressed with it.
      addButtonRef.current?.focus();
    },
    [announce, confirmedItemCount, items, removeItem],
  );

  // Handle delete with optional confirmation for non-draft items
  const requestDelete = useCallback(
    async (internalId: string) => {
      if (isInteractionDisabled) return;

      // Always delete drafts immediately without confirmation
      if (isDraft(internalId)) {
        removeItem(internalId);
        return;
      }

      const index = items.findIndex((item) => item._internalId === internalId);
      const position =
        items.slice(0, index).filter((item) => !item._draft).length + 1;
      const remaining = Math.max(0, confirmedItemCount - 1);
      const removeAndAnnounce = () => {
        removeItem(internalId);
        announce(
          `Removed item ${position}. ${remaining} ${remaining === 1 ? 'item' : 'items'} remaining.`,
        );
      };

      if (confirmDelete) {
        // A named list says what is going; an unnamed one keeps `confirm`'s
        // own "Are you sure? This action cannot be undone.", which is all it
        // can honestly say. Either way the copy goes to the dialog as nodes,
        // so it is formatted in whatever language is active while the dialog
        // is up rather than the one that was active when Delete was clicked.
        await confirm({
          title: itemLabel ? (
            <DeleteConfirmationMessage
              message={messages.confirmDeleteTitle}
              itemLabel={itemLabel}
            />
          ) : undefined,
          description: itemLabel ? (
            <DeleteConfirmationMessage
              message={messages.confirmDeleteDescription}
              itemLabel={itemLabel}
            />
          ) : (
            <AppMessage message={messages.cannotBeUndone} />
          ),
          confirmLabel: itemLabel ? (
            <DeleteConfirmationMessage
              message={messages.confirmDeleteAction}
              itemLabel={itemLabel}
            />
          ) : (
            <AppMessage message={commonMessages.delete} />
          ),
          // A confirmation is a WINDOW, and what the list will accept can
          // change inside it: a list that has gone read-only or disabled since
          // the researcher pressed Delete must not lose a row because they
          // then pressed Delete again. Read live rather than from the value
          // this callback closed over, which is the state at the moment the
          // dialog opened. Thrown rather than silently ignored — `confirm`
          // renders a throw as the dialog's own error and leaves it open — so
          // a removal that did not happen is never read as one that did.
          onConfirm: () => {
            if (interactionDisabledRef.current) {
              throw new Error(createMessageError(messages.deleteUnavailable));
            }
            removeAndAnnounce();
          },
          // On confirm the row — and the Delete control that opened this — is
          // gone, so focus goes to the row that has taken its place, and to
          // the add button when the row removed was the last one, that being
          // the only control an emptied list still has. Sending it to the add
          // button either way walks the researcher out of the middle of a list
          // they were working down. (Cancel still returns to the row's own
          // Delete control, which is untouched.)
          //
          // Resolved when focus is being RETURNED rather than now, and by row
          // IDENTITY rather than by asking the document: the removed row stays
          // mounted for its exit animation, so a search of the list would find
          // its control and hand focus to a node about to be destroyed.
          finalFocus: () => surviving(internalId, position - 1),
        });
      } else {
        // The row's Delete control goes with the row, so focus goes where a
        // confirmed deletion sends it.
        const trigger = deleteTriggerElements.get(internalId);
        const hadFocus =
          trigger !== undefined &&
          trigger.ownerDocument.activeElement === trigger;
        removeAndAnnounce();
        if (hadFocus) surviving(internalId, position - 1)?.focus();
      }
    },
    [
      announce,
      confirm,
      confirmedItemCount,
      confirmDelete,
      deleteTriggerElements,
      isDraft,
      isInteractionDisabled,
      itemLabel,
      items,
      removeItem,
      surviving,
    ],
  );

  // When using an external editor, filter out draft items from the list
  // (they're rendered in the editor instead). For inline editing, keep drafts in the list.
  const renderableItems = useMemo(
    () => (EditorComponent ? items.filter((item) => !item._draft) : items),
    [EditorComponent, items],
  );

  // Whether this list has opened: it has once it has rendered rows, or once
  // the researcher has asked it for a new one.
  //
  // Not mount, which is too early — a host form hands the field `[]` on its
  // first render and the real rows a render later, so a flag flipped at mount
  // is already `true` when those rows arrive and every one of them animates
  // in. The render that brings the list its rows must still see it closed:
  // the rows it first rendered are remembered, and the list counts as opened
  // once its rows are anything else.
  const hasRenderableItems = renderableItems.length > 0;
  const [firstRenderedRows, setFirstRenderedRows] = useState(() =>
    hasRenderableItems ? items : null,
  );
  if (firstRenderedRows === null && hasRenderableItems) {
    setFirstRenderedRows(items);
  }
  const [openedByResearcher, setOpenedByResearcher] = useState(false);
  const animationsDisabled = useAnimationsDisabled();
  const hasOpened =
    !animationsDisabled &&
    (openedByResearcher ||
      (firstRenderedRows !== null && firstRenderedRows !== items));

  const id = useId();
  // The list resizes as rows come and go; Motion keeps its corners true only
  // for a numeric radius, so its `rounded-*` class's value goes to `style`.
  const groupRef = useRef<HTMLUListElement>(null);
  const groupRadius = useTokenRadius(groupRef);
  useSmoothHeight(groupRef, { getCarrier: lastRow });
  const isAtCapacity =
    maxItems !== undefined && confirmedItemCount >= Math.max(0, maxItems);
  const effectiveSortable = sortable && !isInteractionDisabled;

  // Extract conflicting event handlers and ref before spreading to motion
  // component. `aria-readonly` and `aria-required` are dropped separately, at
  // the element they would land on — see `omitWidgetOnlyAria` below.
  const {
    onAnimationStart,
    onAnimationEnd,
    onAnimationIteration,
    onDrag,
    onDragEnd,
    onDragEnter,
    onDragExit,
    onDragLeave,
    onDragOver,
    onDragStart,
    onDrop,
    ref,
    ...safeAriaProps
  } = ariaProps;

  const list = (
    <ArrayFieldDensityContext.Provider value={density}>
      <LayoutGroup id={id} inherit={false}>
        {/* `min-w-0`, never a fixed floor. The 24rem `min-w-sm` this carried
          overflowed every container narrower than itself — measurably the sole
          source of the horizontal scroll on Architect's stage editor at phone
          widths — and a field cannot know how much room its host has. */}
        <motion.div
          layoutRoot
          className={cx(
            'flex w-full min-w-0 flex-col items-start',
            density === 'compact' ? 'gap-2' : 'gap-4',
            className,
          )}
        >
          <Reorder.Group
            axis="y"
            values={items}
            onReorder={(reorderedItems) => {
              if (!effectiveSortable) return;
              latestItemsRef.current = reorderedItems;
              setItems(reorderedItems);
            }}
            className={(density === 'compact'
              ? compactArrayFieldVariants
              : arrayFieldVariants)({
              state: getInputState(inputStateProps),
            })}
            ref={groupRef}
            style={{ borderRadius: groupRadius }}
            // Reorder.Group renders a <ul>, but Safari drops list semantics
            // from a list styled without markers, so the role stays explicit.
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="list"
            // `role="list"` allows neither `aria-readonly` nor `aria-required`,
            // and this field has no widget to move them onto. The read-only
            // state shows in the suppressed add, edit and delete affordances;
            // required-ness in the label's marker and the visually hidden
            // "Required" element this list already names in `aria-describedby`.
            {...omitWidgetOnlyAria(safeAriaProps)}
          >
            <AnimatePresence mode="popLayout">
              {renderableItems.length === 0 && (
                <motion.li
                  layout="position"
                  key="no-items"
                  className={cx(
                    'text-sm text-current/70',
                    density === 'compact' ? 'py-1' : 'm-10',
                  )}
                  custom={hasOpened}
                  variants={getItemAnimationProps}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  {resolvedEmptyStateMessage}
                </motion.li>
              )}
              {renderableItems.map((item) => {
                const index = items.findIndex(
                  (candidate) => candidate._internalId === item._internalId,
                );
                const committedIndex = committedIndexById.get(item._internalId);

                return (
                  <ArrayFieldItemWrapper
                    key={item._internalId}
                    item={item}
                    itemId={getId?.(item)}
                    index={index}
                    committedIndex={committedIndex}
                    itemCount={items.length}
                    isSortable={effectiveSortable}
                    hasOpened={hasOpened}
                    hasEditor={EditorComponent !== undefined}
                    onDeleteItem={
                      isInteractionDisabled ? undefined : requestDelete
                    }
                    onDiscardItem={
                      isInteractionDisabled ? undefined : discardItem
                    }
                    onEditItem={
                      isInteractionDisabled ? undefined : startEditing
                    }
                    onMoveItem={moveItem}
                    onDragStartItem={startPointerDrag}
                    onDragEndItem={finishPointerDrag}
                    onChange={isInteractionDisabled ? undefined : commitEditing}
                    onUpdateItem={
                      isInteractionDisabled ? undefined : updateItem
                    }
                    isNewItem={!!item._draft}
                    isBeingEdited={
                      editingItem?._internalId === item._internalId
                    }
                    onCancel={cancelEditing}
                    ItemComponent={ItemComponent}
                    editTriggerRef={registerEditTrigger(item._internalId)}
                    deleteTriggerRef={registerDeleteTrigger(item._internalId)}
                    itemLabel={itemLabel}
                    getAddTrigger={getAddTrigger}
                    itemClasses={itemClasses}
                    disabled={disabled ?? false}
                    readOnly={readOnly ?? false}
                  />
                );
              })}
            </AnimatePresence>
          </Reorder.Group>
          {!isAtCapacity && (
            <MotionButton
              ref={addButtonRef}
              layout="position"
              key="add-button"
              color="primary"
              onClick={() => {
                // The one route by which a row reaches a list that has never
                // rendered one. Set with the add, so the render it schedules
                // already sees an opened list.
                setOpenedByResearcher(true);
                if (immediateAdd) {
                  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- itemTemplate seeds a new row as a Partial<T>, which the consumer's own item type completes
                  addItem(itemTemplate() as T);
                  announce(
                    `Added item at position ${confirmedItemCount + 1} of ${confirmedItemCount + 1}.`,
                  );
                  return;
                }
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- itemTemplate seeds a new row as a Partial<T>, which the consumer's own item type completes
                startAdding(itemTemplate() as T);
              }}
              icon={<PlusIcon />}
              disabled={
                isInteractionDisabled || (!immediateAdd && !!editingItem)
              }
            >
              {resolvedAddButtonLabel}
            </MotionButton>
          )}
          {EditorComponent && (
            <EditorComponent
              item={editingItem}
              index={editingIndex}
              isNewItem={isAddingNew}
              onSave={isInteractionDisabled ? undefined : commitEditing}
              onCancel={cancelEditing}
              getEditorTrigger={getEditorTrigger}
            />
          )}
        </motion.div>
      </LayoutGroup>
    </ArrayFieldDensityContext.Provider>
  );
  // A compact list's rows are one small button high wherever it is drawn.
  return density === 'compact' ? (
    <ContainerButtonSize size="sm">{list}</ContainerButtonSize>
  ) : (
    list
  );
}
