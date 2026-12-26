import type { Meta, StoryObj } from '@storybook/react-vite';
import { PencilIcon, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { action } from 'storybook/actions';
import { useArgs } from 'storybook/preview-api';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { Button, IconButton, MotionButton } from '../../../Button';
import Dialog from '../../../dialogs/Dialog';
import Surface from '../../../layout/Surface';
import {
  nextDrawing,
  pressAndHold,
  restoreAnimationsAfterwards,
  withAnimations,
} from '../../../storybook-support/withAnimations';
import { withDialogProvider } from '../../../storybook-support/withDialogProvider';
import { cx } from '../../../utils/cva';
import Field from '../../Field/Field';
import { FormWithoutProvider } from '../../Form';
import FormStoreProvider from '../../store/formStoreProvider';
import SubmitButton from '../../SubmitButton';
import InputField from '../InputField';
import ArrayField, {
  ArrayFieldDragHandle,
  type ArrayFieldEditorProps,
  type ArrayFieldItemProps,
} from './ArrayField';

type SimpleItemBase = { id: string; label: string };

/**
 * Simple inline editor for basic label items.
 * Demonstrates the inline editing pattern where the item component
 * handles both display and edit modes using isBeingEdited.
 */
function SimpleInlineItem({
  item,
  isSortable,
  isBeingEdited,
  isNewItem,
  onChange,
  onCancel,
  onEdit,
  onDelete,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<SimpleItemBase>) {
  const [label, setLabel] = useState(item?.label ?? '');

  // Seed the draft from the item whenever editing starts, or the item under
  // the open editor is replaced. Done during render so the input never paints
  // a frame holding the previous item's text.
  const [seededFrom, setSeededFrom] = useState({ isBeingEdited, item });
  if (seededFrom.isBeingEdited !== isBeingEdited || seededFrom.item !== item) {
    setSeededFrom({ isBeingEdited, item });
    if (isBeingEdited) setLabel(item?.label ?? '');
  }

  if (isBeingEdited) {
    return (
      <div className="flex gap-2">
        <InputField
          name="label"
          value={label}
          onChange={(v) => setLabel(v ?? '')}
          placeholder="Enter a label..."
          minLength={2}
          // Enter key saves
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onChange?.({ id: item.id ?? '', label });
            }
            // Escape key cancels
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          autoFocus
        />
        <div className="flex gap-2">
          <IconButton
            color="primary"
            onClick={() => onChange?.({ id: item.id ?? '', label })}
            disabled={label.trim() === ''}
            icon={<PencilIcon />}
            aria-label={isNewItem ? 'Add item' : 'Save changes'}
          />
          <IconButton
            onClick={onCancel}
            aria-label="Cancel editing"
            icon={<X />}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <div className="flex-1">{item.label}</div>
      <div className="ms-auto flex items-center gap-1">
        <IconButton
          size="sm"
          variant="text"
          className="text-current"
          color="primary"
          onClick={onEdit}
          aria-label="Edit item"
          icon={<PencilIcon />}
        />
        <IconButton
          variant="text"
          className="text-current"
          color="destructive"
          size="sm"
          onClick={onDelete}
          icon={<X />}
          aria-label="Remove item"
        />
      </div>
    </div>
  );
}

// ============================================================================
// Sample Data Types
// ============================================================================

type SimpleItemType = { id: string; label: string };

const sampleItems: SimpleItemType[] = [
  { id: '1', label: 'First item' },
  { id: '2', label: 'Second item' },
  { id: '3', label: 'Third item' },
];

// ============================================================================
// Meta Configuration
// ============================================================================

const meta: Meta<typeof ArrayField<SimpleItemType>> = {
  title: 'Systems/Form/Fields/ArrayField',
  component: ArrayField<SimpleItemType>,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `
ArrayField manages arrays of items with support for:
- **Inline editing**: Item component handles both display and edit modes
- **Dialog editing**: Separate editorComponent for complex forms in dialogs
- **Drag-and-drop reordering**: Enable with \`sortable\` prop
- **Keyboard reordering**: Use \`ArrayFieldDragHandle\` for arrow-key movement.
  Focus follows the handle to its new position, so repeated presses keep
  working. A list with ordering rules of its own may answer \`false\` from
  \`onMove\` to refuse a move; focus is then left where it is, because nothing
  moved.
- **Draft items**: New items are drafts until saved
- **Item limits**: Set \`maxItems\` to prevent additional items at a fixed cap

Each item renderer receives both \`index\` — the live position, which follows a
reorder preview and is meant for visuals and drag bounds — and \`committedIndex\`
— the item's position in the last committed value (\`undefined\` for an unsaved
draft). Adapters that bind index-based field paths to a form store should prefer
\`committedIndex\` so those paths stay attached to the right item mid-drag.

## Three Editing Patterns

### 1. Inline Editing (No editorComponent)
The \`itemComponent\` handles both display and edit modes using \`isBeingEdited\`.
When editing, call \`onChange\` to save and exit edit mode.

### 2. Dialog Editing (With editorComponent)
The \`itemComponent\` only displays items. A separate \`editorComponent\` receives
\`item\`, \`index\`, \`isNewItem\`, \`onSave\`, \`onCancel\`, and \`getEditorTrigger\` to
handle editing in a dialog. Pass \`getEditorTrigger\` to the dialog's
\`finalFocus\`: it resolves lazily, at the moment focus is returned, to the row's
own Edit control — which a row that hides its controls while being edited
unmounts and remounts as a different element.
### 3. Always editing (always display editing UI)
For simple cases, the \`itemComponent\` can always show editing UI without
needing to call \`onEdit\`. Useful for lists where all items are edited
immediately upon creation.
        `,
      },
    },
  },
  argTypes: {
    'disabled': { control: 'boolean' },
    'readOnly': { control: 'boolean' },
    'aria-invalid': { control: 'boolean' },
    'sortable': {
      control: 'boolean',
      description: 'Enable drag-and-drop reordering of items',
      table: { defaultValue: { summary: 'false' } },
    },
    'maxItems': {
      control: 'number',
      description: 'Hide the add action after this many items are present',
    },
    'density': {
      control: 'inline-radio',
      options: ['default', 'compact'],
      description:
        'Draw the rows with less padding and less space between them, for a list of short entries',
      table: { defaultValue: { summary: 'default' } },
    },
    'confirmDelete': {
      control: 'boolean',
      description: 'Show a confirmation dialog before deleting an item',
      table: { defaultValue: { summary: 'true' } },
    },
    'addButtonLabel': {
      control: 'text',
      description: 'Label for the "Add Item" button',
      table: { defaultValue: { summary: 'Add Item' } },
    },
    'emptyStateMessage': {
      control: 'text',
      description: 'Message shown when the list is empty',
    },
    'itemComponent': {
      control: false,
      description:
        'Component for rendering each item. Receives ArrayFieldItemProps including isBeingEdited for inline editing, plus committedIndex for adapters that bind field paths to committed positions.',
    },
    'editorComponent': {
      control: false,
      description:
        "Optional component for dialog-based editing. Receives ArrayFieldEditorProps: onSave/onCancel, and getEditorTrigger for the dialog's finalFocus.",
    },
    'itemTemplate': {
      control: false,
      description:
        'Optional function that returns a new item template when adding. Omitted, a new item starts empty.',
    },
    'itemLabel': {
      control: false,
      description:
        'MessageDescriptor for this list’s own noun for one of its rows, used to name the row in the delete confirmation.',
    },
  },
  args: {
    sortable: false,
    confirmDelete: true,
    addButtonLabel: 'Add Item',
    emptyStateMessage: 'No items added yet. Click "Add Item" to get started.',
  },
  decorators: [
    withDialogProvider,
    (Story) => (
      <div className="w-lg">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof meta>;

// ============================================================================
// Basic Stories
// ============================================================================

/**
 * Default ArrayField with inline editing.
 * The SimpleInlineItem component handles both display and edit modes.
 */
export const Default: Story = {
  // Renders through Storybook's useArgs, which only Storybook's own render
  // may call, so the mirror check cannot draw it afresh. The other stories
  // here cover the same layout.
  tags: ['!mirror'],
  args: {
    value: [],
    itemTemplate: () => ({ id: crypto.randomUUID(), label: '' }),
    itemComponent: SimpleInlineItem,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ArrayField
        {...args}
        onChange={(newValue) => {
          updateArgs({ value: newValue });
          action('onChange')(newValue);
        }}
      />
    );
  },
};

/**
 * ArrayField with pre-populated items and sorting enabled.
 */
export const WithInitialItems: Story = {
  // Renders through Storybook's useArgs, which only Storybook's own render
  // may call, so the mirror check cannot draw it afresh. The other stories
  // here cover the same layout.
  tags: ['!mirror'],
  args: {
    value: sampleItems,
    sortable: true,
    itemTemplate: () => ({ id: crypto.randomUUID(), label: '' }),
    itemComponent: SimpleInlineItem,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ArrayField
        {...args}
        onChange={(newValue) => {
          updateArgs({ value: newValue });
          action('onChange')(newValue);
        }}
      />
    );
  },
};

/**
 * The add action is removed once the configured item limit is reached.
 */
export const MaximumItems: Story = {
  // Renders through Storybook's useArgs, which only Storybook's own render
  // may call, so the mirror check cannot draw it afresh. The other stories
  // here cover the same layout.
  tags: ['!mirror'],
  args: {
    value: sampleItems.slice(0, 2),
    maxItems: 2,
    itemTemplate: () => ({ id: crypto.randomUUID(), label: '' }),
    itemComponent: SimpleInlineItem,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ArrayField
        {...args}
        onChange={(newValue) => {
          updateArgs({ value: newValue });
          action('onChange')(newValue);
        }}
      />
    );
  },
};

// ============================================================================
// Inline Editing Pattern
// ============================================================================

type TagItem = {
  id: string;
  label: string;
  color: 'node-1' | 'node-2' | 'node-3' | 'node-4' | 'node-5';
};

const TAG_COLORS: Record<TagItem['color'], string> = {
  'node-1': 'var(--color-node-1)',
  'node-2': 'var(--color-node-2)',
  'node-3': 'var(--color-node-3)',
  'node-4': 'var(--color-node-4)',
  'node-5': 'var(--color-node-5)',
};

/**
 * Inline editing item component for TagItem.
 * Handles both display and edit modes within the same component.
 */
function TagInlineItem({
  item,
  isSortable,
  isBeingEdited,
  isNewItem,
  onChange,
  onCancel,
  onEdit,
  onDelete,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<TagItem>) {
  const [label, setLabel] = useState(item?.label ?? '');
  const [color, setColor] = useState<TagItem['color']>(item?.color ?? 'node-1');

  // Seed the draft from the item whenever editing starts, or the item under
  // the open editor is replaced. Done during render so the editor never paints
  // a frame holding the previous item's values.
  const [seededFrom, setSeededFrom] = useState({ isBeingEdited, item });
  if (seededFrom.isBeingEdited !== isBeingEdited || seededFrom.item !== item) {
    setSeededFrom({ isBeingEdited, item });
    if (isBeingEdited) {
      setLabel(item?.label ?? '');
      setColor(item?.color ?? 'node-1');
    }
  }

  // Edit mode
  if (isBeingEdited) {
    return (
      <div className={cx('flex w-full flex-col gap-4 p-4')}>
        <div className="flex flex-col gap-2">
          <label htmlFor="tag-label-input" className="text-sm font-medium">
            Label
          </label>
          <InputField
            id="tag-label-input"
            name="label"
            value={label}
            onChange={(v) => setLabel(v ?? '')}
            placeholder="Enter tag label"
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Color</span>
          <div className="flex gap-2">
            {(Object.keys(TAG_COLORS) as TagItem['color'][]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: TAG_COLORS[c] }}
                className={cx(
                  'size-8 rounded-full transition-all',
                  color === c
                    ? 'ring-primary ring-2 ring-offset-2'
                    : 'opacity-50 hover:opacity-100',
                )}
                aria-label={c}
              />
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            color="primary"
            size="sm"
            onClick={() => onChange?.({ id: item.id ?? '', label, color })}
            disabled={label.trim() === ''}
          >
            {isNewItem ? 'Add' : 'Save'}
          </Button>
          <Button size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <div className="flex-1">{item.label}</div>
      <div className="ms-auto flex items-center gap-1">
        <IconButton
          size="sm"
          variant="text"
          className="text-current"
          color="primary"
          onClick={onEdit}
          aria-label="Edit item"
          icon={<PencilIcon />}
        />
        <IconButton
          variant="text"
          className="text-current"
          color="destructive"
          size="sm"
          onClick={onDelete}
          icon={<X />}
          aria-label="Remove item"
        />
      </div>
    </div>
  );
}

/**
 * Inline editing pattern demonstration.
 * The TagInlineItem component handles both display and edit modes.
 * No separate editorComponent is needed.
 */
export const InlineEditing: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**Inline Editing Pattern**

The item component handles both display and edit modes:
- Check \`isBeingEdited\` to determine which UI to render
- In edit mode, call \`onChange(updatedItem)\` to save
- Call \`onCancel()\` to cancel and discard changes
- Use \`isNewItem\` to show "Add" vs "Save" button labels
- Do not animate the size of what the item draws: the list does so
        `,
      },
    },
  },
  render: function Render() {
    const [tags, setTags] = useState<TagItem[]>([
      { id: '1', label: 'Important', color: 'node-1' },
      { id: '2', label: 'In Progress', color: 'node-2' },
      { id: '3', label: 'Completed', color: 'node-3' },
    ]);

    return (
      <ArrayField<TagItem>
        sortable
        confirmDelete={false}
        addButtonLabel="Add Tag"
        emptyStateMessage="No tags yet. Create one!"
        value={tags}
        onChange={(newValue) => {
          setTags(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemTemplate={() => ({
          id: crypto.randomUUID(),
          label: '',
          color: 'node-1',
        })}
        itemComponent={TagInlineItem}
        itemClasses={(item, isBeingEdited) =>
          cx([
            'flex w-full items-center gap-2 border px-3 py-2 select-none',
            item.color === 'node-1' &&
              'border-node-1/30 bg-node-1/10 text-node-1',
            item.color === 'node-2' &&
              'border-node-2/30 bg-node-2/10 text-node-2',
            item.color === 'node-3' &&
              'border-node-3/30 bg-node-3/10 text-node-3',
            item.color === 'node-4' &&
              'border-node-4/30 bg-node-4/10 text-node-4',
            item.color === 'node-5' &&
              'border-node-5/30 bg-node-5/10 text-node-5',
            isBeingEdited &&
              'bg-surface-2 text-surface-2-contrast border-inherit',
          ])
        }
      />
    );
  },
};

const heightOf = (element: Element) => element.getBoundingClientRect().height;

/** The largest scale that anything in an element, or round it, is drawn at. */
const scaleOf = (element: HTMLElement) => {
  const scales = [element, ...element.querySelectorAll<HTMLElement>('*')]
    .filter(({ offsetHeight }) => offsetHeight > 0)
    .map((part) => Math.abs(heightOf(part) / part.offsetHeight - 1))
    // An element a few pixels high is off by more than this from rounding.
    .filter((scale) => Number.isFinite(scale) && scale > 0.1);
  return Math.max(0, ...scales);
};

/** Styles that an animation of the height could have left in a list. */
const leftBehindIn = (list: HTMLElement) =>
  [list, ...list.querySelectorAll<HTMLElement>('li, li > *')].filter(
    ({ style }) =>
      [style.height, style.marginBottom, style.overflow].some(
        (value) => value !== '',
      ),
  );

/**
 * A row that opens in place grows by its real height: its text is never
 * stretched, and the rows and the button below it move with its edge. Closing
 * it half way carries on from the height that it has by then.
 */
export const OpensByRealHeight: Story = {
  tags: ['!autodocs'],
  decorators: [withAnimations()],
  beforeEach: restoreAnimationsAfterwards,
  render: InlineEditing.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole('list');
    const [row, next] = canvas.getAllByRole('listitem');
    const add = canvas.getByRole('button', { name: 'Add Tag' });
    if (!row || !next) throw new Error('the list has too few rows');
    const edit = within(row).getByRole('button', { name: 'Edit item' });
    const closed = heightOf(row);
    const closedList = heightOf(list);
    const gap =
      next.getBoundingClientRect().top - row.getBoundingClientRect().bottom;

    await nextDrawing();
    const opening = await pressAndHold(edit);
    // A picture of the row's line fades out over the fields that fade in.
    const picture = row.lastElementChild;
    await expect(row.children).toHaveLength(2);
    await expect(picture).toHaveAttribute('aria-hidden', 'true');
    const heights: number[] = [];
    for (const time of [0, 40, 80, 120, 160, 240, 320]) {
      opening.at(time);
      heights.push(heightOf(row));
      await expect(scaleOf(row)).toBe(0);
      await expect(
        next.getBoundingClientRect().top - row.getBoundingClientRect().bottom,
      ).toBeCloseTo(gap, 0);
      await expect(heightOf(list) - closedList).toBeCloseTo(
        heightOf(row) - closed,
        0,
      );
    }
    await expect(Math.abs((heights[0] ?? 0) - closed)).toBeLessThan(1);
    await expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    await expect(new Set(heights.map(Math.round)).size).toBe(heights.length);

    // Half way, the row is closed again.
    opening.at(80);
    const halfWay = heightOf(row);
    const closing = await pressAndHold(
      within(row).getByRole('button', { name: 'Cancel' }),
    );
    closing.at(0);
    opening.at(80);
    await expect(Math.abs(heightOf(row) - halfWay)).toBeLessThan(1);
    await expect(scaleOf(row)).toBe(0);

    await opening.finish();
    await closing.finish();
    await waitFor(() =>
      expect(row.getAnimations({ subtree: true })).toEqual([]),
    );
    await expect(heightOf(row)).toBeCloseTo(closed, 0);
    await expect(row.children).toHaveLength(1);
    await expect(leftBehindIn(list)).toEqual([]);
    await expect(add).toBeVisible();
  },
};

/** With reduced motion, a row that opens in place is open at once. */
export const OpensAtOnceWithReducedMotion: Story = {
  tags: ['!autodocs'],
  decorators: [withAnimations('always')],
  beforeEach: restoreAnimationsAfterwards,
  render: InlineEditing.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole('list');
    const [row] = canvas.getAllByRole('listitem');
    if (!row) throw new Error('the list has no rows');
    const closed = heightOf(row);
    await nextDrawing();

    const { held } = await pressAndHold(
      within(row).getByRole('button', { name: 'Edit item' }),
    );
    // Neither a margin nor a fade: nothing of the row is animated but colours.
    await expect(
      held.filter((animation) => !(animation instanceof CSSTransition)),
    ).toEqual([]);
    await expect(heightOf(row)).toBeGreaterThan(closed * 2);
    await expect(row.scrollHeight).toBeLessThanOrEqual(row.clientHeight);
    await expect(row.children).toHaveLength(1);
    await expect(leftBehindIn(list)).toEqual([]);
  },
};

// ============================================================================
// Dialog Editing Pattern
// ============================================================================

type ContactItem = {
  id: string;
  name: string;
  email: string;
  phone?: string;
};

/**
 * Display-only item component for contacts.
 * Editing is handled by the separate dialog editor.
 */
function ContactDisplayItem({
  item,
  isSortable,
  isBeingEdited,
  onEdit,
  onDelete,
  deleteTriggerRef,
  itemLabel,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<ContactItem>) {
  const intl = useAppIntl();
  // The list's own word for a row, so this row's affordances are named for the
  // researcher rather than being one more "Remove" among several lists.
  const noun = itemLabel ? intl.formatMessage(itemLabel) : 'contact';
  // Hide when being edited (dialog takes over) or when it's a new draft
  if (isBeingEdited || item._draft) {
    return null;
  }

  return (
    <motion.div
      layoutId={item._internalId}
      className="border-b-input-contrast/10 flex w-full items-center gap-3 border-b p-2 last:border-b-0"
    >
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <div className="flex flex-1 flex-col">
        <span className="font-medium">{item.name}</span>
        <span className="text-sm text-current/70">{item.email}</span>
        {item.phone && (
          <span className="text-sm text-current/50">{item.phone}</span>
        )}
      </div>
      <div className="ms-auto flex items-center gap-1">
        <IconButton
          size="sm"
          variant="text"
          className="text-current"
          color="primary"
          onClick={onEdit}
          aria-label={`Edit ${noun}`}
          icon={<PencilIcon />}
        />
        <IconButton
          // Registered so the removal confirmation can hand focus to the row
          // that takes this one's place instead of to the add button.
          ref={deleteTriggerRef}
          variant="text"
          className="text-current"
          color="destructive"
          size="sm"
          onClick={onDelete}
          icon={<X />}
          aria-label={`Remove ${noun}`}
        />
      </div>
    </motion.div>
  );
}

// Simulated list of "existing" emails on the server
const EXISTING_EMAILS = [
  'john@example.com',
  'jane@example.com',
  'admin@example.com',
  'test@example.com',
];

/**
 * Simulates checking if an email already exists on the server.
 * Returns true if the email is already taken.
 */
async function checkEmailExists(
  email: string,
  currentItemEmail?: string,
): Promise<boolean> {
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 800));

  // If we're editing and the email hasn't changed, it's valid
  if (email.toLowerCase() === currentItemEmail?.toLowerCase()) {
    return false;
  }

  // Check against "existing" emails
  return EXISTING_EMAILS.some(
    (existing) => existing.toLowerCase() === email.toLowerCase(),
  );
}

/**
 * Dialog editor for contacts.
 * Demonstrates async validation - checking if email already exists on server.
 */
function ContactDialogEditor({
  item,
  isNewItem,
  onSave,
  onCancel,
}: ArrayFieldEditorProps<ContactItem>) {
  const formId = `contact-form-${item?._internalId ?? 'new'}`;

  return (
    <FormStoreProvider>
      <Dialog
        title={isNewItem ? 'Add Contact' : 'Edit Contact'}
        description="Enter the contact details below"
        open={!!item}
        closeDialog={onCancel}
        layoutId={isNewItem ? undefined : item?._internalId}
        footer={
          <>
            <MotionButton type="button" onClick={onCancel}>
              Cancel
            </MotionButton>
            <SubmitButton form={formId} color="primary">
              {isNewItem ? 'Add Contact' : 'Save Changes'}
            </SubmitButton>
          </>
        }
      >
        <FormWithoutProvider
          id={formId}
          onSubmit={async (data: unknown) => {
            const formData = data as Record<string, string>;
            const email = formData.email ?? '';

            if (isNewItem) {
              // Check if email already exists on server
              const emailExists = await checkEmailExists(email, item?.email);

              if (emailExists) {
                return {
                  success: false,
                  fieldErrors: {
                    email: ['This email address is already in use'],
                  },
                };
              }
            }

            onSave?.({
              id: item?.id ?? crypto.randomUUID(),
              name: formData.name ?? '',
              email,
              phone: formData.phone,
            });

            return { success: true };
          }}
        >
          <Field
            name="name"
            label="Name"
            hint="Full name of the contact"
            component={InputField}
            initialValue={item?.name}
            required
          />
          <Field
            name="email"
            label="Email"
            hint="Try 'admin@example.com' or 'test@example.com' to see validation error"
            component={InputField}
            type="email"
            initialValue={item?.email}
            required
          />
          <Field
            name="phone"
            label="Phone"
            hint="Optional phone number"
            component={InputField}
            type="tel"
            initialValue={item?.phone}
          />
        </FormWithoutProvider>
      </Dialog>
    </FormStoreProvider>
  );
}

/**
 * Dialog editing pattern demonstration.
 * Uses a separate editorComponent for complex form editing in a dialog.
 */
export const DialogEditing: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**Dialog Editing Pattern**

For complex forms, use a separate \`editorComponent\`:
- \`itemComponent\` only handles display (return null when \`isBeingEdited\` or \`item._draft\`)
- \`editorComponent\` receives \`item\`, \`isNewItem\`, \`onSave\`, and \`onCancel\`
- Check \`!!item\` to determine if the dialog should be open
- Call \`onSave(updatedItem)\` to save and close
- Use \`layoutId\` for smooth animations between item and dialog
        `,
      },
    },
  },
  render: function Render() {
    const [contacts, setContacts] = useState<ContactItem[]>([
      {
        id: '1',
        name: 'John Doe',
        email: 'john@example.com',
        phone: '555-1234',
      },
      { id: '2', name: 'Jane Smith', email: 'jane@example.com' },
    ]);

    return (
      <ArrayField<ContactItem>
        sortable
        addButtonLabel="Add Contact"
        emptyStateMessage="No contacts yet. Add your first contact!"
        value={contacts}
        itemLabel={contactLabel}
        onChange={(newValue) => {
          setContacts(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemTemplate={() => ({
          id: crypto.randomUUID(),
          name: '',
          email: '',
        })}
        itemComponent={ContactDisplayItem}
        editorComponent={ContactDialogEditor}
      />
    );
  },
};

// ============================================================================
// Display-Only (No Editing)
// ============================================================================

/**
 * Display-only item component without edit functionality.
 */
function DisplayOnlyItem({
  item,
  isSortable,
  onDelete,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<SimpleItemType>) {
  return (
    <div className="border-b-input-contrast/10 flex w-full items-center gap-2 border-b px-2 py-1 last:border-b-0">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <div className="flex-1">{item.label}</div>
      <IconButton
        variant="text"
        className="text-current"
        color="destructive"
        size="sm"
        onClick={onDelete}
        icon={<X />}
        aria-label="Remove item"
      />
    </div>
  );
}

/**
 * Simplified ArrayField without editing.
 * Items can only be added (with template values) and removed.
 */
export const NoEditing: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**No Editing Pattern**

For simple lists where items are added with default values:
- \`itemComponent\` only shows display UI and delete button
- Don't call \`onEdit\` - items are created fully-formed from template
- Useful for lists where items don't need customization
        `,
      },
    },
  },
  render: function Render() {
    const [items, setItems] = useState<SimpleItemType[]>([
      { id: '1', label: 'Pre-defined item 1' },
      { id: '2', label: 'Pre-defined item 2' },
    ]);

    let counter = items.length;

    return (
      <ArrayField<SimpleItemType>
        sortable
        confirmDelete={false}
        addButtonLabel="Add Pre-defined Item"
        emptyStateMessage="No items yet."
        value={items}
        onChange={(newValue) => {
          setItems(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemTemplate={() => ({
          id: crypto.randomUUID(),
          label: `Pre-defined item ${++counter}`,
        })}
        itemComponent={DisplayOnlyItem}
      />
    );
  },
};

function OrderedValueItem({
  item,
  isSortable,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<SimpleItemType>) {
  return (
    <div className="flex w-full items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
          label={`Move ${item.label ?? ''}`}
        />
      )}
      <span className="flex-1">{item.label}</span>
    </div>
  );
}

const orderedValues: SimpleItemType[] = [
  { id: '1', label: 'Family Member' },
  { id: '2', label: 'Friends' },
  { id: '3', label: 'Work Colleague' },
  { id: '4', label: 'School' },
];

/**
 * A compact list puts a fixed set of short entries in order, such as the
 * options of an attribute in a sort rule. Its rows have less padding and sit
 * closer together, and each drag handle is a 24 px wide target of its own.
 */
export const Compact: Story = {
  render: function Render() {
    const [items, setItems] = useState(orderedValues);
    return (
      <ArrayField<SimpleItemType>
        sortable
        density="compact"
        maxItems={items.length}
        confirmDelete={false}
        aria-label="Order of values"
        value={items}
        onChange={(newValue) => {
          setItems(newValue ?? []);
          action('onChange')(newValue);
        }}
        getId={(item) => item.id}
        itemComponent={OrderedValueItem}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const handle = await canvas.findByRole('button', {
      name: 'Move Family Member',
    });
    const { width, height } = handle.getBoundingClientRect();
    await expect(width).toBeGreaterThanOrEqual(24);
    await expect(height).toBeGreaterThanOrEqual(24);
    const row = handle.closest('li');
    await expect(row?.getBoundingClientRect().height ?? 0).toBeLessThan(48);
  },
};

/** The four corners of a row, clockwise from the top left. */
const cornersOf = (row: Element) => {
  const style = getComputedStyle(row);
  return [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map((radius) => Number.parseFloat(radius) > 0);
};
const FIRST = [true, true, false, false];
const MIDDLE = [false, false, false, false];
const LAST = [false, false, true, true];

/**
 * The rows of a compact list can be one block, with something of the host's own
 * between each two of them. What is between them stays in its place while a row
 * is dragged. The row that is dragged is lifted out of the block as a card, and
 * the corners follow the new order when it is dropped.
 */
export const Joined: Story = {
  render: function Render() {
    const [items, setItems] = useState(orderedValues);
    return (
      <ArrayField<SimpleItemType>
        sortable
        density="compact"
        joined
        separator={<div className="h-px bg-current/30" />}
        maxItems={items.length}
        confirmDelete={false}
        aria-label="Order of values"
        value={items}
        onChange={(newValue) => setItems(newValue ?? [])}
        getId={(item) => item.id}
        itemComponent={OrderedValueItem}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const handle = await canvas.findByRole('button', {
      name: 'Move Family Member',
    });
    const rows = () => canvas.getAllByRole('listitem');
    await waitFor(() =>
      expect(rows().map(cornersOf)).toEqual([FIRST, MIDDLE, MIDDLE, LAST]),
    );

    // The keyboard moves a row, whose corners are those of its new place.
    handle.focus();
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(rows()[1]).toContainElement(handle));
    await waitFor(() =>
      expect(rows().map(cornersOf)).toEqual([FIRST, MIDDLE, MIDDLE, LAST]),
    );
    await waitFor(() => expect(handle).toHaveFocus());
  },
};

/**
 * Always editing - used for situations such as configuration lists.
 * The item component always shows editing UI without needing to call onEdit.
 */

type ConfigItem = { label: string };

/**
 * Item component for always-editing pattern.
 * Uses onUpdate to directly update item data without affecting editing state.
 */
function AlwaysEditingItem({
  item,
  isSortable,
  onDelete,
  onUpdate,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
}: ArrayFieldItemProps<ConfigItem>) {
  return (
    <div className="flex items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled}
        />
      )}
      <InputField
        value={item.label ?? ''}
        onChange={(label) => onUpdate?.({ label })}
        placeholder="Enter a label..."
        className="flex-1"
      />
      <IconButton
        variant="text"
        className="text-current"
        color="destructive"
        size="sm"
        onClick={onDelete}
        icon={<X />}
        aria-label="Remove item"
      />
    </div>
  );
}

export const AlwaysEditing: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**Always Editing Pattern**

For lists where all items are edited immediately:
- Set \`immediateAdd={true}\` to add items directly without entering editing mode
- \`itemComponent\` always shows editing UI
- Uses \`onUpdate\` to update item data without exiting editing mode
- No need to call \`onEdit\` or manage editing state
- Uses internal \`_internalId\` for tracking (no custom id field needed)

The key difference from inline editing:
- \`onChange\` saves and exits editing mode
- \`onUpdate\` updates the item data without affecting editing state
        `,
      },
    },
  },
  render: function Render() {
    const [items, setItems] = useState<ConfigItem[]>([
      { label: 'Config item 1' },
      { label: 'Config item 2' },
    ]);

    return (
      <ArrayField<ConfigItem>
        sortable
        confirmDelete={false}
        immediateAdd
        addButtonLabel="Add Config Item"
        emptyStateMessage="No configuration items yet."
        value={items}
        onChange={(newValue) => {
          setItems(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemTemplate={() => ({ label: '' })}
        itemComponent={AlwaysEditingItem}
      />
    );
  },
};

// ============================================================================
// Many Items
// ============================================================================

/**
 * Performance test with many items.
 */
export const ManyItems: Story = {
  // Renders through Storybook's useArgs, which only Storybook's own render
  // may call, so the mirror check cannot draw it afresh. The other stories
  // here cover the same layout.
  tags: ['!mirror'],
  args: {
    sortable: true,
    value: Array.from({ length: 20 }, (_, i) => ({
      id: String(i + 1),
      label: `Item number ${i + 1}`,
    })),
    itemTemplate: () => ({ id: crypto.randomUUID(), label: '' }),
    itemComponent: SimpleInlineItem,
  },
  render: function Render(args) {
    const [, updateArgs] = useArgs();

    return (
      <ArrayField
        {...args}
        onChange={(newValue) => {
          updateArgs({ value: newValue });
          action('onChange')(newValue);
        }}
      />
    );
  },
};

// ============================================================================
// Naming the rows
// ============================================================================

// Story-only descriptors. Stories are excluded from message extraction, so
// these are never shipped copy — they stand in for the nouns a real list
// passes from its own catalog.
const promptLabel: MessageDescriptor = {
  id: 'frescoUiStories.arrayField.prompt',
  defaultMessage: 'prompt',
};

const contactLabel: MessageDescriptor = {
  id: 'frescoUiStories.arrayField.contact',
  defaultMessage: 'contact',
};

/**
 * A list that has a word for its rows says what is being deleted.
 */
export const NamedRows: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**Naming the rows**

Pass \`itemLabel\` — a \`MessageDescriptor\`, so the word is extracted and
translated like any other — and the delete confirmation asks "Delete this
prompt?" instead of the generic "Are you sure?", and its action reads
"Delete prompt".

Without it the confirmation keeps that generic wording, which is all a list
with no word for its rows can honestly say.
        `,
      },
    },
  },
  render: function Render() {
    const [prompts, setPrompts] = useState<SimpleItemType[]>([
      { id: '1', label: 'Who do you turn to for advice?' },
      { id: '2', label: 'Who have you spent time with recently?' },
    ]);

    return (
      <ArrayField<SimpleItemType>
        sortable
        itemLabel={promptLabel}
        addButtonLabel="Add prompt"
        emptyStateMessage="No prompts yet."
        value={prompts}
        onChange={(newValue) => {
          setPrompts(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemTemplate={() => ({ id: crypto.randomUUID(), label: '' })}
        itemComponent={SimpleInlineItem}
      />
    );
  },
};

/**
 * A host sending focus to one row, as a problem about the item in it does.
 */
export const FocusedRow: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**Finding a row**

With \`getId\`, each row carries its item's id as \`data-item-id\`, so a host
can find the row an item is drawn in however the list has been reordered.
A row is not in the tab order. When a host focuses it (making it focusable
with \`tabindex="-1"\` for the purpose), the row shows the focus ring however
the researcher arrived, a click included.
        `,
      },
    },
  },
  render: function Render() {
    const [prompts, setPrompts] = useState<SimpleItemType[]>([
      { id: 'first', label: 'Who do you turn to for advice?' },
      { id: 'second', label: 'Who have you spent time with recently?' },
      { id: 'third', label: 'Who do you work with?' },
    ]);

    return (
      <ArrayField<SimpleItemType>
        sortable
        itemLabel={promptLabel}
        addButtonLabel="Add prompt"
        value={prompts}
        onChange={(newValue) => setPrompts(newValue ?? [])}
        getId={(item) => item.id}
        itemComponent={SimpleInlineItem}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>(
      '[data-item-id="second"]',
    );
    await expect(row).not.toBeNull();
    row?.setAttribute('tabindex', '-1');
    row?.focus();
    await expect(row).toHaveFocus();
    await expect(
      within(row ?? canvasElement).getByText(
        'Who have you spent time with recently?',
      ),
    ).toBeInTheDocument();
  },
};

/**
 * A list whose every field is answered in the row dialog passes no
 * `itemTemplate`: adding opens the editor on an empty row.
 */
export const DialogEditingWithoutTemplate: Story = {
  parameters: {
    docs: {
      description: {
        story: `
**No item template**

\`itemTemplate\` is optional. Omit it when every field of a new row is answered
in the editor and there is nothing to seed: "Add" opens the editor on an empty
row, and — with \`immediateAdd\`, or with no \`editorComponent\` — appends an
empty object instead.
        `,
      },
    },
  },
  render: function Render() {
    const [contacts, setContacts] = useState<ContactItem[]>([
      { id: '1', name: 'John Doe', email: 'john@example.com' },
    ]);

    return (
      <ArrayField<ContactItem>
        itemLabel={contactLabel}
        addButtonLabel="Add Contact"
        emptyStateMessage="No contacts yet. Add your first contact!"
        value={contacts}
        onChange={(newValue) => {
          setContacts(newValue ?? []);
          action('onChange')(newValue);
        }}
        itemComponent={ContactDisplayItem}
        editorComponent={ContactDialogEditor}
      />
    );
  },
};

function NestedSurfaceItem({ item }: ArrayFieldItemProps<SimpleItemType>) {
  return (
    <Surface noContainer data-testid="nested-surface">
      {item?.label}
    </Surface>
  );
}

/**
 * Each row is an accent Surface, so a Surface an item renders inside it
 * steps one level up the accent ladder rather than restarting it.
 */
export const NestedSurfaces: Story = {
  render: () => (
    <ArrayField<SimpleItemType>
      value={sampleItems}
      onChange={action('onChange')}
      itemComponent={NestedSurfaceItem}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const backgroundOf = (className: string) => {
      const probe = document.createElement('span');
      probe.className = className;
      canvasElement.append(probe);
      const { backgroundColor } = getComputedStyle(probe);
      probe.remove();
      return backgroundColor;
    };
    const accent = backgroundOf('bg-surface-accent');
    const accentRaised = backgroundOf('bg-surface-accent-1');
    await expect(accent).not.toBe(accentRaised);

    const nestedSurfaces = await canvas.findAllByTestId('nested-surface');
    await expect(nestedSurfaces).toHaveLength(sampleItems.length);
    for (const nested of nestedSurfaces) {
      const row = nested.closest('li');
      if (!row) throw new Error('Expected each item inside a list row');
      const rowStyle = getComputedStyle(row);
      const nestedStyle = getComputedStyle(nested);
      await expect(rowStyle.getPropertyValue('--surface-depth').trim()).toBe(
        '0',
      );
      await expect(nestedStyle.getPropertyValue('--surface-depth').trim()).toBe(
        '1',
      );
      await expect(rowStyle.backgroundColor).toBe(accent);
      await expect(nestedStyle.backgroundColor).toBe(accentRaised);
    }
  },
};
