import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ArrowLeftToLine,
  Bold,
  Download,
  Ellipsis,
  Grid3x3,
  Italic,
  List,
  Pencil,
  Printer,
  Redo2,
  Settings2,
  Snowflake,
  Star,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { type ComponentProps, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button';
import { DropdownMenuItem } from '../DropdownMenu';
import { awaitPassiveEffects } from '../storybook-support/awaitPassiveEffects';
import {
  SegmentedToolbar,
  ToolbarButton as ToolbarButtonComponent,
  ToolbarGroup as ToolbarGroupComponent,
  ToolbarIconButton as ToolbarIconButtonComponent,
  ToolbarMenu as ToolbarMenuComponent,
  ToolbarPopover as ToolbarPopoverComponent,
  ToolbarRow as ToolbarRowComponent,
  ToolbarSeparator as ToolbarSeparatorComponent,
  ToolbarToggleGroup as ToolbarToggleGroupComponent,
} from './SegmentedToolbar';

const meta = {
  title: 'Components/SegmentedToolbar',
  component: SegmentedToolbar,
  subcomponents: {
    ToolbarButton: ToolbarButtonComponent,
    ToolbarIconButton: ToolbarIconButtonComponent,
    ToolbarGroup: ToolbarGroupComponent,
    ToolbarToggleGroup: ToolbarToggleGroupComponent,
    ToolbarSeparator: ToolbarSeparatorComponent,
    ToolbarMenu: ToolbarMenuComponent,
    ToolbarPopover: ToolbarPopoverComponent,
    ToolbarRow: ToolbarRowComponent,
  },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `A composable Base UI toolbar rendered as a floating Fresco surface.

### Composition

Pass controls and groups as children. Each group needs an accessible name. Separators are explicit, so the composition visible in JSX is the composition exposed to assistive technology.

\`\`\`tsx
<SegmentedToolbar aria-label="Editing tools">
  <ToolbarGroup aria-label="History">
    <ToolbarIconButton aria-label="Undo" icon={<Undo2 />} />
    <ToolbarIconButton aria-label="Redo" icon={<Redo2 />} />
  </ToolbarGroup>
  <ToolbarSeparator />
  <ToolbarToggleGroup aria-label="View" defaultValue={['list']}>
    <ToolbarIconButton value="list" aria-label="List" icon={<List />} />
    <ToolbarIconButton value="grid" aria-label="Grid" icon={<Grid3x3 />} />
  </ToolbarToggleGroup>
</SegmentedToolbar>
\`\`\`

### Components

| Component | Purpose |
| --- | --- |
| \`SegmentedToolbar\` | Accessible toolbar root, animated surface, size/orientation context, and optional drag behavior. |
| \`ToolbarButton\` | Base UI toolbar item rendered with Fresco \`Button\`. It can also act as a toggle. |
| \`ToolbarIconButton\` | Base UI toolbar item rendered with Fresco \`IconButton\`; its \`aria-label\` is also its default tooltip. |
| \`ToolbarGroup\` | Base UI \`Toolbar.Group\`. Requires \`aria-label\`; \`disabled\` disables every child. |
| \`ToolbarToggleGroup\` | Base UI \`ToggleGroup\`. Child buttons require a unique \`value\`. |
| \`ToolbarSeparator\` | Base UI separator whose orientation follows the toolbar. |
| \`ToolbarMenu\` | Fresco \`DropdownMenu\` composed with an animated toolbar button trigger. |
| \`ToolbarPopover\` | Fresco \`Popover\` composed with an animated toolbar button trigger. |
| \`ToolbarRow\` | Horizontal toolbars that share a row, and collapse in the order of their \`collapseOrder\`. |

A \`ToolbarGroup\` with \`joined\` draws its buttons as the parts of one button, such as a command and its settings.

### Limited room

A \`ToolbarButton\` with \`collapsible\` is drawn as its icon alone where the controls of the toolbar do not fit with their labels. All of the collapsible controls of a toolbar collapse together, except those with \`collapsible="last"\`, which follow only if the others were not enough.

Custom direct children must be registered with defineToolbarChild. The helper requires the component to declare a React 19 ref prop and that ref must be forwarded to one toolbar primitive.

A toolbar is one tab stop, so disabled controls stay in its roving focus by default: they expose \`aria-disabled\` instead of the native \`disabled\` attribute, keeping keyboard focus inside the toolbar when a command such as Undo disables itself. Pass \`focusableWhenDisabled={false}\` for the rare control that must be genuinely unfocusable.

### Motion

Only the documented Toolbar components may be direct children. A custom wrapper would otherwise hide Motion's popLayout ref and make its exit happen in two stages. TypeScript rejects registered components that do not declare the required ref prop, and the toolbar rejects unregistered wrappers at runtime.

The toolbar, every group, every separator, and every button participates in one isolated Motion \`LayoutGroup\`. Nested \`AnimatePresence\` boundaries use \`popLayout\`, allowing exits, entrances, sibling movement, and surface resizing to run simultaneously. Initial page render is not animated, and reduced-motion preferences make every transition immediate. Conditional children must have stable React keys when rendered from a collection.`,
      },
    },
  },
  tags: ['autodocs'],
  args: {
    'aria-label': 'Editing tools',
    'orientation': 'horizontal',
    'size': 'md',
    'draggable': false,
  },
  argTypes: {
    orientation: {
      control: 'inline-radio',
      options: ['horizontal', 'vertical'],
    },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg', 'xl'] },
    draggable: { control: 'boolean' },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof SegmentedToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;
type ConditionalItemsArgs = ComponentProps<typeof SegmentedToolbar> & {
  showFavorite: boolean;
  showFormatting: boolean;
  showMenu: boolean;
  showPopover: boolean;
  showDisabledGroup: boolean;
};
type ConditionalItemsStory = StoryObj<ConditionalItemsArgs>;
type TrailingRestArgs = ComponentProps<typeof SegmentedToolbar> & {
  width: number;
};
type TrailingRestStory = StoryObj<TrailingRestArgs>;

const noop = () => {};

export const Default: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="History">
        <ToolbarIconButtonComponent
          aria-label="Undo"
          icon={<Undo2 />}
          onClick={noop}
        />
        <ToolbarIconButtonComponent
          aria-label="Redo"
          icon={<Redo2 />}
          onClick={noop}
        />
      </ToolbarGroupComponent>
      <ToolbarSeparatorComponent />
      <ToolbarButtonComponent icon={<Pencil />} onClick={noop}>
        Edit
      </ToolbarButtonComponent>
      <ToolbarSeparatorComponent />
      <ToolbarToggleGroupComponent aria-label="View" defaultValue={['list']}>
        <ToolbarIconButtonComponent
          value="list"
          aria-label="List"
          icon={<List />}
        />
        <ToolbarIconButtonComponent
          value="grid"
          aria-label="Grid"
          icon={<Grid3x3 />}
        />
      </ToolbarToggleGroupComponent>
    </SegmentedToolbar>
  ),
};

/** A visible-label toolbar control rendered with Fresco Button. */
export const ToolbarButton: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarButtonComponent
        icon={<Download />}
        color="success"
        variant="default"
        onClick={noop}
      >
        Download
      </ToolbarButtonComponent>
    </SegmentedToolbar>
  ),
};

/** An icon-only Fresco IconButton with an accessible name and tooltip. */
export const ToolbarIconButton: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarIconButtonComponent
        aria-label="Delete"
        icon={<Trash2 />}
        color="destructive"
        onClick={noop}
      />
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', {
      name: 'Delete',
    });
    await awaitPassiveEffects();
    await userEvent.hover(button);
    expect(await within(document.body).findByRole('tooltip')).toHaveTextContent(
      'Delete',
    );
  },
};

/** A named Base UI Toolbar.Group containing related commands. */
export const ToolbarGroup: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="History">
        <ToolbarIconButtonComponent
          aria-label="Undo"
          icon={<Undo2 />}
          onClick={noop}
        />
        <ToolbarIconButtonComponent
          aria-label="Redo"
          icon={<Redo2 />}
          onClick={noop}
        />
      </ToolbarGroupComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    expect(
      within(canvasElement).getByRole('group', { name: 'History' }),
    ).toBeInTheDocument();
  },
};

/** Buttons become Base UI toggles when composed inside ToolbarToggleGroup. */
export const ToolbarToggleGroup: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarToggleGroupComponent
        aria-label="Formatting"
        multiple
        defaultValue={['bold']}
      >
        <ToolbarIconButtonComponent
          value="bold"
          aria-label="Bold"
          icon={<Bold />}
        />
        <ToolbarIconButtonComponent
          value="italic"
          aria-label="Italic"
          icon={<Italic />}
        />
        <ToolbarIconButtonComponent
          value="underline"
          aria-label="Underline"
          icon={<Underline />}
        />
      </ToolbarToggleGroupComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bold = canvas.getByRole('button', { name: 'Bold' });
    const italic = canvas.getByRole('button', { name: 'Italic' });
    expect(bold).toHaveAttribute('aria-pressed', 'true');
    expect(italic).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(italic);
    expect(italic).toHaveAttribute('aria-pressed', 'true');
    expect(bold).toHaveAttribute('aria-pressed', 'true');
  },
};

/** Separator orientation is derived from the containing toolbar. */
export const ToolbarSeparator: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="History">
        <ToolbarIconButtonComponent
          aria-label="Undo"
          icon={<Undo2 />}
          onClick={noop}
        />
      </ToolbarGroupComponent>
      <ToolbarSeparatorComponent />
      <ToolbarGroupComponent aria-label="Editing">
        <ToolbarIconButtonComponent
          aria-label="Edit"
          icon={<Pencil />}
          onClick={noop}
        />
      </ToolbarGroupComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByRole('separator')).toHaveAttribute(
      'aria-orientation',
      'vertical',
    );
  },
};

/** A Fresco dropdown menu composed with an animated toolbar control. */
export const ToolbarMenu: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarMenuComponent
        trigger={
          <ToolbarIconButtonComponent
            aria-label="More actions"
            icon={<Ellipsis />}
          />
        }
      >
        <DropdownMenuItem onClick={noop}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem onClick={noop}>Archive</DropdownMenuItem>
      </ToolbarMenuComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'More actions' }),
    );
    expect(
      await within(document.body).findByRole('menuitem', { name: 'Duplicate' }),
    ).toBeInTheDocument();
  },
};

/** A Fresco popover composed with an animated toolbar control. */
export const ToolbarPopover: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarPopoverComponent
        trigger={
          <ToolbarIconButtonComponent
            aria-label="Canvas settings"
            icon={<Settings2 />}
          />
        }
        contentProps={{ className: 'w-64' }}
      >
        <p>Adjust how the canvas is displayed.</p>
      </ToolbarPopoverComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Canvas settings' }),
    );
    expect(
      await within(document.body).findByText(
        'Adjust how the canvas is displayed.',
      ),
    ).toBeInTheDocument();
  },
};

/**
 * Conditional controls, separators, and complete groups animate concurrently.
 * The surrounding surface resizes on the same spring while siblings slide to
 * their new positions rather than waiting for the exiting item. Toggle the
 * disabled group to inspect its visual treatment during the same transitions.
 */
export const ConditionalItems: ConditionalItemsStory = {
  args: {
    'aria-label': 'Conditional tools',
    'orientation': 'horizontal',
    'size': 'md',
    'draggable': false,
    'showFavorite': true,
    'showFormatting': true,
    'showMenu': true,
    'showPopover': true,
    'showDisabledGroup': true,
  },
  argTypes: {
    showFavorite: {
      control: 'boolean',
      description: 'Render the Favorite button.',
    },
    showFormatting: {
      control: 'boolean',
      description: 'Render the Formatting toggle group.',
    },
    showMenu: {
      control: 'boolean',
      description: 'Render the More actions menu.',
    },
    showPopover: {
      control: 'boolean',
      description: 'Render the Canvas settings popover.',
    },
    showDisabledGroup: {
      control: 'boolean',
      description: 'Render a disabled group of actions.',
    },
  },
  render: ({
    showFavorite,
    showFormatting,
    showMenu,
    showPopover,
    showDisabledGroup,
    ...args
  }) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="History">
        <ToolbarIconButtonComponent
          aria-label="Undo"
          icon={<Undo2 />}
          onClick={noop}
        />
        <ToolbarIconButtonComponent
          aria-label="Redo"
          icon={<Redo2 />}
          onClick={noop}
        />
        {showFavorite ? (
          <ToolbarIconButtonComponent
            key="favorite"
            aria-label="Favorite"
            icon={<Star />}
            color="warning"
            onClick={noop}
          />
        ) : null}
      </ToolbarGroupComponent>

      {showFormatting ? (
        <ToolbarSeparatorComponent key="formatting-separator" />
      ) : null}
      {showFormatting ? (
        <ToolbarToggleGroupComponent
          key="formatting"
          aria-label="Formatting"
          multiple
          defaultValue={['bold']}
        >
          <ToolbarIconButtonComponent
            value="bold"
            aria-label="Bold"
            icon={<Bold />}
          />
          <ToolbarIconButtonComponent
            value="italic"
            aria-label="Italic"
            icon={<Italic />}
          />
        </ToolbarToggleGroupComponent>
      ) : null}

      {showMenu ? <ToolbarSeparatorComponent key="menu-separator" /> : null}
      {showMenu ? (
        <ToolbarMenuComponent
          key="menu"
          trigger={
            <ToolbarIconButtonComponent
              aria-label="More actions"
              icon={<Ellipsis />}
            />
          }
        >
          <DropdownMenuItem onClick={noop}>Duplicate</DropdownMenuItem>
          <DropdownMenuItem onClick={noop}>Archive</DropdownMenuItem>
        </ToolbarMenuComponent>
      ) : null}

      {showPopover ? (
        <ToolbarSeparatorComponent key="popover-separator" />
      ) : null}
      {showPopover ? (
        <ToolbarPopoverComponent
          key="popover"
          trigger={
            <ToolbarIconButtonComponent
              aria-label="Canvas settings"
              icon={<Settings2 />}
            />
          }
          contentProps={{ className: 'w-64' }}
        >
          <p>Adjust how the canvas is displayed.</p>
        </ToolbarPopoverComponent>
      ) : null}

      {showDisabledGroup ? (
        <ToolbarSeparatorComponent key="disabled-separator" />
      ) : null}
      {showDisabledGroup ? (
        <ToolbarGroupComponent
          key="disabled"
          aria-label="Unavailable actions"
          disabled
        >
          <ToolbarButtonComponent onClick={noop}>
            Publish
          </ToolbarButtonComponent>
          <ToolbarIconButtonComponent
            aria-label="Freeze layout"
            icon={<Snowflake />}
            onClick={noop}
          />
        </ToolbarGroupComponent>
      ) : null}
    </SegmentedToolbar>
  ),
};

/** Group-level disabled state reaches every contained control. */
export const DisabledGroups: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="Editing" disabled>
        <ToolbarButtonComponent onClick={noop}>Edit</ToolbarButtonComponent>
        <ToolbarIconButtonComponent
          aria-label="Freeze layout"
          icon={<Snowflake />}
          onClick={noop}
        />
      </ToolbarGroupComponent>
      <ToolbarSeparatorComponent />
      <ToolbarToggleGroupComponent
        aria-label="View"
        disabled
        defaultValue={['list']}
      >
        <ToolbarIconButtonComponent
          value="list"
          aria-label="List"
          icon={<List />}
        />
        <ToolbarIconButtonComponent
          value="grid"
          aria-label="Grid"
          icon={<Grid3x3 />}
        />
      </ToolbarToggleGroupComponent>
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['Edit', 'Freeze layout', 'List', 'Grid']) {
      const control = canvas.getByRole('button', { name });
      expect(control).toHaveAttribute('aria-disabled', 'true');
      expect(getComputedStyle(control).opacity).toBe('0.5');
    }
  },
};

/**
 * Disabled controls stay in the toolbar's roving focus by default, so a
 * command that disables itself never drops keyboard focus to `<body>`.
 */
export const FocusableWhenDisabled: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarIconButtonComponent
        aria-label="Undo"
        icon={<Undo2 />}
        disabled
        onClick={noop}
      />
      <ToolbarIconButtonComponent
        aria-label="Redo"
        icon={<Redo2 />}
        onClick={noop}
      />
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    const undo = within(canvasElement).getByRole('button', { name: 'Undo' });
    expect(undo).not.toBeDisabled();
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    undo.focus();
    expect(undo).toHaveFocus();
  },
};

/**
 * `focusableWhenDisabled={false}` opts a control back into native `disabled`
 * semantics, removing it from the toolbar's roving focus entirely.
 */
export const UnfocusableWhenDisabled: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarIconButtonComponent
        aria-label="Undo"
        icon={<Undo2 />}
        disabled
        focusableWhenDisabled={false}
        onClick={noop}
      />
      <ToolbarIconButtonComponent
        aria-label="Redo"
        icon={<Redo2 />}
        onClick={noop}
      />
    </SegmentedToolbar>
  ),
  play: async ({ canvasElement }) => {
    const undo = within(canvasElement).getByRole('button', { name: 'Undo' });
    expect(undo).toBeDisabled();
    expect(undo).not.toHaveAttribute('aria-disabled');
  },
};

/** The drag handle is separate from toolbar focus and supports arrow-key nudging. */
export const Draggable: Story = {
  args: { draggable: true },
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarIconButtonComponent
        aria-label="Undo"
        icon={<Undo2 />}
        onClick={noop}
      />
      <ToolbarIconButtonComponent
        aria-label="Redo"
        icon={<Redo2 />}
        onClick={noop}
      />
    </SegmentedToolbar>
  ),
};

// Architect's page-actions host slides the toolbar in with this translate.
// Chrome cannot resolve a translate that mixes `%` and `rem` without layout,
// and a hand-off that lands while it is still moving is the one where Chrome
// records the lane's overflow with Motion's scale correction applied, then
// never measures it again once the correction is removed.
const HOST_HIDDEN = 'calc(100% + 1.25rem)';
const HOST_SHOWN = 'calc(0% + 0rem)';

/**
 * Mirrors Architect's page actions: a trailing primary action, and a route
 * hand-off that adds a control between it and the leading one while the
 * toolbar's host is still sliding in.
 */
function PageActions({ width, ...args }: TrailingRestArgs) {
  const [showPrint, setShowPrint] = useState(false);

  return (
    // The preview skips Motion animations under automation, but the overshoot
    // these stories guard against only exists while the toolbar animates.
    <MotionConfig skipAnimations={false}>
      <div className="flex flex-col items-end gap-4" style={{ width }}>
        <Button size="sm" onClick={() => setShowPrint(true)}>
          Add Print
        </Button>
        <motion.div
          initial={{ y: HOST_HIDDEN }}
          animate={{ y: HOST_SHOWN }}
          transition={{ duration: 1 }}
          className="max-w-full"
        >
          <SegmentedToolbar {...args}>
            <ToolbarButtonComponent
              icon={<ArrowLeftToLine className="rtl:-scale-x-100" />}
              onClick={noop}
            >
              Return to Start Screen
            </ToolbarButtonComponent>
            <ToolbarSeparatorComponent />
            {showPrint ? (
              <ToolbarButtonComponent
                key="print"
                icon={<Printer />}
                onClick={noop}
              >
                Print
              </ToolbarButtonComponent>
            ) : null}
            {showPrint ? (
              <ToolbarSeparatorComponent key="print-separator" />
            ) : null}
            <ToolbarButtonComponent
              icon={<Download />}
              color="success"
              variant="default"
              onClick={noop}
            >
              Download
            </ToolbarButtonComponent>
          </SegmentedToolbar>
        </motion.div>
      </div>
    </MotionConfig>
  );
}

/**
 * Adds Print while the host is still sliding in, then waits for every
 * animation to finish by reading inline styles only. Querying layout
 * mid-animation makes Chrome recompute the lane's scrollable overflow, which
 * would hide the stale `scrollWidth` these stories guard against.
 */
async function addPrintAndSettle(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await document.fonts.ready;
  await userEvent.click(canvas.getByRole('button', { name: 'Add Print' }));
  const print = canvas.getByRole('button', { name: 'Print' });
  const atRest = ['', 'none', `translateY(${HOST_SHOWN})`];
  // With animations off a segment never grows in, so it has no filter at all.
  const grownIn = ['', 'blur(0px) opacity(100%)'];
  await waitFor(() => {
    expect(grownIn).toContain(print.style.filter);
    for (const element of canvasElement.querySelectorAll<HTMLElement>('*')) {
      expect(atRest).toContain(element.style.transform);
    }
  });
  return canvas.getByRole('toolbar', { name: 'Page actions' });
}

/**
 * The elements between a segment and the toolbar's pill, the pill included,
 * that clip what the segment paints past its edges (its focus ring, or a glow).
 */
function clippingBoxes(segment: HTMLElement, lane: HTMLElement) {
  const clipping: string[] = [];
  const pill = lane.parentElement?.parentElement;
  for (
    let element = segment.parentElement;
    element && element !== pill?.parentElement;
    element = element.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(element);
    if (overflowX !== 'visible' || overflowY !== 'visible') {
      clipping.push(`${element.tagName} ${overflowX}/${overflowY}`);
    }
  }
  return clipping;
}

/**
 * `restAt="end"` keeps a trailing primary action on screen. When every control
 * fits, the lane rests at its start with no edge fade, including after a
 * hand-off grows the pill and Motion's scale correction briefly pushes the
 * lane's `scrollWidth` past its width. Nothing between a segment and the
 * pill's edge clips while the lane does not scroll, so a segment's glow
 * reaches past the pill.
 */
export const TrailingRest: TrailingRestStory = {
  args: { 'aria-label': 'Page actions', 'restAt': 'end', 'width': 640 },
  render: (args) => <PageActions {...args} />,
  play: async ({ canvasElement }) => {
    const lane = await addPrintAndSettle(canvasElement);
    const frame = lane.parentElement;
    expect(lane.scrollLeft).toBe(0);
    const download = within(lane).getByRole('button', { name: 'Download' });
    expect(clippingBoxes(download, lane)).toEqual([]);
    const pill = lane.parentElement?.parentElement;
    if (!pill) throw new Error('The lane is not inside the pill.');
    expect(getComputedStyle(pill).overflowX).toBe('visible');
    expect(
      frame?.style.getPropertyValue('--scroll-area-overflow-x-start'),
    ).toBe('0px');
    expect(frame?.style.getPropertyValue('--scroll-area-overflow-x-end')).toBe(
      '0px',
    );
  },
};

/**
 * Where the controls do not fit, the lane scrolls, and both the lane and the
 * pill clip. The lane rests at its trailing end so the primary action stays
 * whole, and fades the leading edge that it hides.
 */
export const TrailingRestOverflowing: TrailingRestStory = {
  args: { 'aria-label': 'Page actions', 'restAt': 'end', 'width': 320 },
  render: (args) => <PageActions {...args} />,
  play: async ({ canvasElement }) => {
    const lane = await addPrintAndSettle(canvasElement);
    const frame = lane.parentElement;
    expect(getComputedStyle(lane).overflowX).toBe('auto');
    // The pill clips too, so the edge fades and the segments cut off at the
    // scroll edge stay inside its rounded ends.
    const pill = lane.parentElement?.parentElement;
    if (!pill) throw new Error('The lane is not inside the pill.');
    expect(getComputedStyle(pill).overflowX).toBe('clip');
    const download = within(lane)
      .getByRole('button', { name: 'Download' })
      .getBoundingClientRect();
    const visible = lane.getBoundingClientRect();
    expect(download.left).toBeGreaterThanOrEqual(visible.left);
    expect(download.right).toBeLessThanOrEqual(visible.right);
    expect(lane.scrollLeft).toBeGreaterThan(0);
    expect(
      frame?.style.getPropertyValue('--scroll-area-overflow-x-start'),
    ).toBe(`${lane.scrollLeft}px`);
    expect(frame?.style.getPropertyValue('--scroll-area-overflow-x-end')).toBe(
      '0px',
    );
  },
};

type CrowdedStory = StoryObj<
  ComponentProps<typeof SegmentedToolbar> & { width: number }
>;

/**
 * A toolbar whose room changes: Narrow and Widen set the width of the
 * element that it is placed in.
 */
function RoomForPageActions({
  width,
  ...args
}: ComponentProps<typeof SegmentedToolbar> & { width: number }) {
  const [room, setRoom] = useState(width);

  return (
    <div className="flex flex-col items-end gap-4">
      <div className="flex gap-2">
        <Button size="sm" onClick={() => setRoom(380)}>
          Narrow
        </Button>
        <Button size="sm" onClick={() => setRoom(width)}>
          Widen
        </Button>
      </div>
      <div className="flex justify-end" style={{ width: room }}>
        <SegmentedToolbar {...args}>
          <ToolbarButtonComponent
            icon={<ArrowLeftToLine className="rtl:-scale-x-100" />}
            collapsible
            onClick={noop}
          >
            Return to Start Screen
          </ToolbarButtonComponent>
          <ToolbarSeparatorComponent />
          <ToolbarButtonComponent
            icon={<Printer />}
            collapsible
            badge={
              <span className="bg-primary text-primary-contrast inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs leading-6 font-bold">
                2
              </span>
            }
            onClick={noop}
          >
            Print
          </ToolbarButtonComponent>
          <ToolbarSeparatorComponent />
          <ToolbarButtonComponent
            icon={<Download />}
            color="success"
            variant="default"
            onClick={noop}
          >
            Download
          </ToolbarButtonComponent>
        </SegmentedToolbar>
      </div>
    </div>
  );
}

/**
 * Where the controls, drawn with their labels, do not fit, the collapsible
 * controls are drawn as their icons alone (a badge stays beside its icon),
 * so that every control is whole. Their labels stay their accessible names.
 * Given room again, they are drawn with their labels.
 */
export const CollapsesWhenCrowded: CrowdedStory = {
  args: { 'aria-label': 'Page actions', 'restAt': 'end', 'width': 640 },
  render: (args) => <RoomForPageActions {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await document.fonts.ready;
    const lane = canvas.getByRole('toolbar', { name: 'Page actions' });
    const control = (name: string) =>
      within(lane).getByRole('button', { name });
    // Whether the label is drawn where it can be read: a label drawn as
    // screen-reader text alone is in a box a single pixel wide.
    const labelShown = (name: string) => {
      const label = [control(name), ...control(name).querySelectorAll('*')]
        .flatMap((element) => [...element.childNodes])
        .find(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent === name,
        );
      if (label?.parentElement == null) {
        throw new Error(`No label "${name}".`);
      }
      return label.parentElement.getBoundingClientRect().width > 2;
    };
    const allWhole = () => {
      const visible = lane.getBoundingClientRect();
      return within(lane)
        .getAllByRole('button')
        .every((button) => {
          const box = button.getBoundingClientRect();
          return box.left >= visible.left - 1 && box.right <= visible.right + 1;
        });
    };

    expect(labelShown('Return to Start Screen')).toBe(true);
    expect(labelShown('Print')).toBe(true);
    expect(allWhole()).toBe(true);
    // A control keeps its element as it collapses, and with it focus and
    // whatever it is the trigger of.
    const print = control('Print');

    await userEvent.click(canvas.getByRole('button', { name: 'Narrow' }));
    await waitFor(() => {
      expect(labelShown('Return to Start Screen')).toBe(false);
      expect(allWhole()).toBe(true);
    });
    // The badge is still drawn beside the icon; the control that cannot
    // collapse keeps its label.
    expect(control('Print')).toBe(print);
    expect(within(control('Print')).getByText('2')).toBeVisible();
    expect(labelShown('Download')).toBe(true);

    await userEvent.click(canvas.getByRole('button', { name: 'Widen' }));
    await waitFor(() => {
      expect(labelShown('Return to Start Screen')).toBe(true);
      expect(labelShown('Print')).toBe(true);
      expect(allWhole()).toBe(true);
    });
  },
};

const labels = (toolbar: HTMLElement) =>
  within(toolbar)
    .getAllByRole('button')
    .map((button) => !button.hasAttribute('data-toolbar-collapsed'));

function RoomForARow({ width }: { width: number }) {
  const [room, setRoom] = useState(width);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {[width, 390, 300].map((next) => (
          <Button key={next} size="sm" onClick={() => setRoom(next)}>
            {`${next}px`}
          </Button>
        ))}
      </div>
      <div style={{ width: room }}>
        <ToolbarRowComponent className="gap-2">
          <SegmentedToolbar aria-label="Actions" size="sm">
            <ToolbarGroupComponent aria-label="Actions">
              <ToolbarButtonComponent icon={<Printer />} collapsible>
                Print
              </ToolbarButtonComponent>
              <ToolbarButtonComponent icon={<Download />} collapsible>
                Download
              </ToolbarButtonComponent>
            </ToolbarGroupComponent>
          </SegmentedToolbar>
          <div className="ms-auto flex min-w-0">
            <SegmentedToolbar
              aria-label="Navigation"
              size="sm"
              restAt="end"
              collapseOrder={2}
            >
              <ToolbarButtonComponent icon={<Undo2 />} collapsible>
                Cancel
              </ToolbarButtonComponent>
              <ToolbarButtonComponent
                icon={<Pencil />}
                variant="default"
                color="primary"
                collapsible="last"
              >
                Finish
              </ToolbarButtonComponent>
            </SegmentedToolbar>
          </div>
        </ToolbarRowComponent>
      </div>
    </div>
  );
}

/**
 * Two toolbars that share a row. As the row narrows, the actions become icons
 * together, then the navigation does (`collapseOrder={2}`), and its most
 * important control last of all (`collapsible="last"`).
 */
export const RowOfToolbars: StoryObj<{ width: number }> = {
  args: { width: 720 },
  render: (args) => <RoomForARow {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await document.fonts.ready;
    const actions = canvas.getByRole('toolbar', { name: 'Actions' });
    const navigation = canvas.getByRole('toolbar', { name: 'Navigation' });
    const expectLabels = async (
      width: number,
      inActions: boolean[],
      inNavigation: boolean[],
    ) => {
      await userEvent.click(canvas.getByRole('button', { name: `${width}px` }));
      await waitFor(() => {
        expect(labels(actions)).toEqual(inActions);
        expect(labels(navigation)).toEqual(inNavigation);
      });
    };

    await expectLabels(720, [true, true], [true, true]);
    await expectLabels(390, [false, false], [true, true]);
    await expectLabels(300, [false, false], [false, true]);
    // The labels stay the accessible names.
    expect(
      within(actions).getByRole('button', { name: 'Print' }),
    ).toBeVisible();
    await expectLabels(720, [true, true], [true, true]);
  },
};

/** A command and its settings, drawn as the two parts of one button. */
export const JoinedGroup: Story = {
  render: (args) => (
    <SegmentedToolbar {...args}>
      <ToolbarGroupComponent aria-label="Print" joined>
        <ToolbarButtonComponent
          icon={<Printer />}
          variant="default"
          color="primary"
          onClick={noop}
        >
          Print
        </ToolbarButtonComponent>
        <ToolbarIconButtonComponent
          aria-label="Print settings"
          icon={<Settings2 />}
          variant="default"
          color="primary"
          onClick={noop}
        />
      </ToolbarGroupComponent>
    </SegmentedToolbar>
  ),
};
