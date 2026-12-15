import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useRef, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { useDragSource } from './dnd/useDragSource';
import { useFitText } from './hooks/useFitText';
import Node, { labelVariants, NodeColors, type NodeShapeProp } from './Node';
import {
  canvasSupportsColorSpace,
  contrastRatio,
} from './storybook-support/colorContrast';
import { withDndStoreProvider } from './storybook-support/withDndStoreProvider';
import Heading from './typography/Heading';
import Paragraph from './typography/Paragraph';

/**
 * A node made a drag source in the way that a host makes one: the props of the
 * drag source are spread onto the node, and the two share one gesture
 * recognizer.
 */
function DraggableNode({
  onDragEnd,
  ...props
}: ComponentProps<typeof Node> & {
  onDragEnd?: (result: { cancelled: boolean }) => void;
}) {
  const label = props.label ?? 'Node';
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'person', items: [{ label }] }),
    announcedName: label,
    onDragEnd,
  });
  return <Node {...props} {...dragProps} />;
}

const meta: Meta<typeof Node> = {
  title: 'Components/Node',
  component: Node,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `
The Node component is the fundamental representation of an entity in Network Canvas.
Nodes represent people, places, organizations, or other entities in social network interviews.

## Visual States
- **Focus**: Outline ring (via \`focusable\` utility) - color matches node color
- **Selected**: Box-shadow ring with spring animation
- **Linking**: Pulsing box-shadow ring (separate layer, can be active with selected)
- **Loading**: Spinner replaces label
- **Disabled**: Desaturated, no pointer events

## Gestures
Each element has one gesture recognizer, which classifies every pointer
sequence on it as exactly one gesture. The node takes part in the recognizer of
its own element:
- **onClick**: taps and keyboard activation. The node shows a pointer cursor and
  the press animation, takes a tab stop, and sets \`aria-pressed\` from
  \`selected\`. The handler receives \`details.source\` ('pointer' | 'keyboard').
- **onLongPress**: a press held still, shown by the filling hold indicator. It
  fires in addition to the built-in reveal of a clipped label.
- **Dragging**: spread the props of a drag source (\`useDragSource\`) onto the
  node. The drag source joins the same recognizer, so movement past the drag
  distance is a drag. The node shows a grab cursor, and a grabbing cursor and
  \`data-dragging\` while it is dragged. A drag source also gives the node a
  tab stop, because Ctrl+D picks it up from the keyboard.

A gesture is never two things at once: a drag is not also a tap, a hold is not
also a tap, and a drag withdraws what a hold revealed. The node draws the only
hold feedback, inside its shape, even when it is a drag source.

## Labels
Labels are fitted to the node: the type size steps down the scale until the name
fits, so most names are readable in full without any interaction. A name that
still overflows at the smallest legible size is clipped, and can be read in full
by pressing and holding, or by focusing the node from the keyboard. The hold is
abandoned as soon as the pointer moves far enough to begin a drag, and the tap
that would follow it is withdrawn.
        `,
      },
    },
  },
  argTypes: {
    label: {
      control: 'text',
      description:
        'Text displayed inside the node. Labels wrap at locale-appropriate opportunities, fall back to safe character breaks, and step down the type scale until they fit. Only a label that still overflows at the smallest legible size is clipped, and it can then be read in full by pressing and holding.',
      table: {
        type: { summary: 'string' },
        defaultValue: { summary: 'Node' },
      },
    },
    size: {
      control: 'select',
      options: ['xxs', 'xs', 'sm', 'md', 'lg'],
      description: 'Size of the node.',
      table: {
        type: { summary: "'xxs' | 'xs' | 'sm' | 'md' | 'lg'" },
        defaultValue: { summary: 'md' },
      },
    },
    shape: {
      control: 'select',
      options: ['circle', 'square', 'diamond'],
      description:
        'Shape of the node: a built-in shape, or `{ svg }` for a custom shape drawn from validated SVG artwork (see the Custom shape stories).',
      table: {
        type: { summary: "'circle' | 'square' | 'diamond' | { svg: string }" },
        defaultValue: { summary: 'circle' },
      },
    },
    color: {
      control: 'select',
      options: NodeColors,
      description:
        'Color scheme for the node. Also affects the focus ring color.',
      table: {
        type: { summary: 'NodeColorSequence' },
        defaultValue: { summary: 'node-color-seq-1' },
      },
    },
    selected: {
      control: 'boolean',
      description:
        'Whether the node is selected. Shows a box-shadow ring with spring animation.',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    linking: {
      control: 'boolean',
      description:
        'Whether the node is in linking mode. Shows a pulsing box-shadow animation.',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    loading: {
      control: 'boolean',
      description:
        'Whether the node is in loading state. Shows a spinner instead of the label.',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    disabled: {
      control: 'boolean',
      description:
        'Whether the node is disabled. Desaturated appearance, no pointer events.',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    onClick: {
      description:
        'Click handler. When provided, enables press animation and pointer cursor.',
      table: {
        type: { summary: '(event: MouseEvent) => void' },
      },
    },
    onPointerDown: {
      table: { disable: true },
    },
    onPointerUp: {
      table: { disable: true },
    },
  },
  args: {
    label: 'Node',
    size: 'md',
    shape: 'circle',
    color: 'node-color-seq-1',
    selected: false,
    linking: false,
    loading: false,
    disabled: false,
  },
};

export default meta;
type Story = StoryObj<typeof Node>;

/**
 * The default node with standard settings.
 * Use the controls panel to experiment with different props.
 */
export const Default: Story = {
  render: (args) => <Node {...args} />,
};

/**
 * Nodes come in five sizes, from xxs (32px) to lg (128px).
 */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-8">
      {(['xxs', 'xs', 'sm', 'md', 'lg'] as const).map((size) => (
        <div key={size} className="flex flex-col items-center gap-2">
          <Node size={size} label={size.toUpperCase()} />
          <span className="text-xs text-current/70">{size}</span>
        </div>
      ))}
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Available sizes: `xxs` (32px), `xs` (64px), `sm` (80px), `md` (104px), `lg` (128px).',
      },
    },
  },
};

/**
 * Nodes can be circular, square, or diamond-shaped.
 */
export const Shapes: Story = {
  render: () => (
    <div className="flex gap-8">
      {(['circle', 'square', 'diamond'] as const).map((shape, i) => (
        <div key={shape} className="flex flex-col items-center gap-2">
          <Node
            shape={shape}
            label={shape}
            color={`node-color-seq-${i + 1}` as (typeof NodeColors)[number]}
          />
          <span className="text-xs text-current/70">{shape}</span>
        </div>
      ))}
    </div>
  ),
};

/**
 * Comparison of all shapes at all available sizes.
 */
export const ShapesAtAllSizes: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      {(['xxs', 'xs', 'sm', 'md', 'lg'] as const).map((size) => (
        <div key={size} className="flex items-center gap-8">
          <span className="w-12 text-sm font-medium">{size}</span>
          <div className="flex items-end gap-6">
            {(['circle', 'square', 'diamond'] as const).map((shape) => (
              <div key={shape} className="flex flex-col items-center gap-2">
                {/* Size samples, not controls: nothing here can be pressed. */}
                <Node
                  size={size}
                  shape={shape}
                  label={size === 'xxs' ? '' : shape}
                  presentational
                />
                <span className="text-xs text-current/70">{shape}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  ),
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: `
Side-by-side comparison of all shapes at each size.

**Circle nodes** use \`rounded-full\` for a perfect circle.

**Square nodes** use proportional border-radius (~25% of node size).

**Diamond nodes** are rotated squares with counter-rotated content. They use the same proportional border-radius as square, with all shadow effects (selected, linking, focus) rotating with the element.
        `,
      },
    },
  },
};

/**
 * Eight predefined colors are available, plus a custom option for arbitrary colors.
 */
export const Colors: Story = {
  render: () => (
    <div className="grid grid-cols-4 gap-6">
      {NodeColors.filter((c) => c !== 'custom').map((color, i) => (
        <div key={color} className="flex flex-col items-center gap-2">
          <Node color={color} label={`Color ${i + 1}`} />
          <span className="text-xs text-current/70">{i + 1}</span>
        </div>
      ))}
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Colors are defined in the theme and can be customized per-protocol. The focus ring color matches the node color.',
      },
    },
  },
};

export const InterviewColors: Story = {
  globals: { theme: 'interview' },
  render: () => (
    <div className="grid grid-cols-4 gap-6">
      {NodeColors.filter((c) => c !== 'custom').map((color, i) => (
        <div
          key={color}
          data-node-swatch={color}
          className="flex flex-col items-center gap-2"
        >
          <Node color={color} label={`Color ${i + 1}`} />
          <span className="text-xs text-current/70">{i + 1}</span>
        </div>
      ))}
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Every node color on the interview background. White labels reach 4.5:1 and the lighter half of every node reaches 3:1 against the background, on sRGB and P3 displays.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const swatches = [
      ...canvasElement.querySelectorAll<HTMLElement>('[data-node-swatch]'),
    ];
    await expect(swatches).toHaveLength(8);

    const colorSpaces = (['srgb', 'display-p3'] as const).filter(
      canvasSupportsColorSpace,
    );
    await expect(colorSpaces).toContain('srgb');

    const resolve = (host: Element, declaration: string) => {
      const probe = host.appendChild(document.createElement('div'));
      probe.style.display = 'none';
      probe.style.backgroundColor = declaration;
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    };

    for (const swatch of swatches) {
      const node = swatch.firstElementChild;
      if (!node) throw new Error('A swatch renders no node.');

      const base = resolve(node, 'var(--base)');
      const label = getComputedStyle(node).color;
      const background = resolve(swatch, 'var(--background)');
      await expect(base).not.toBe('rgba(0, 0, 0, 0)');
      await expect(background).not.toBe('rgba(0, 0, 0, 0)');

      for (const colorSpace of colorSpaces) {
        await expect(
          contrastRatio(label, base, colorSpace),
        ).toBeGreaterThanOrEqual(4.5);
        await expect(
          contrastRatio(base, background, colorSpace),
        ).toBeGreaterThanOrEqual(3);
      }
    }
  },
};

/**
 * Demonstrates all visual states a node can be in.
 */
export const VisualStates: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-8">
      <div className="flex flex-col items-center gap-2">
        <Node
          label="Default"
          color={args.color}
          shape={args.shape}
          size={args.size}
        />
        <span className="text-xs text-current/70">Default</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node
          label="Selected"
          selected
          color={args.color}
          shape={args.shape}
          size={args.size}
        />
        <span className="text-xs text-current/70">Selected</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node
          label="Linking"
          linking
          color={args.color}
          shape={args.shape}
          size={args.size}
        />
        <span className="text-xs text-current/70">Linking</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node
          label="Loading"
          loading
          color={args.color}
          shape={args.shape}
          size={args.size}
        />
        <span className="text-xs text-current/70">Loading</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node
          label="Disabled"
          disabled
          color={args.color}
          shape={args.shape}
          size={args.size}
        />
        <span className="text-xs text-current/70">Disabled</span>
      </div>
    </div>
  ),
  parameters: {
    chromatic: { pauseAnimationAtEnd: true },
    docs: {
      description: {
        story: `
- **Default**: Normal appearance
- **Selected**: Box-shadow ring with spring animation
- **Linking**: Pulsing box-shadow animation (for creating connections)
- **Loading**: Spinner replaces the label
- **Disabled**: Desaturated, no interactions
        `,
      },
    },
  },
};

/**
 * Selected and linking can be active simultaneously.
 * Each uses a separate visual layer (both use box-shadow but are independent).
 */
export const CombinedStates: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-8">
      <div className="flex flex-col items-center gap-2">
        <Node label="Selected" selected color="node-color-seq-1" />
        <span className="text-xs text-current/70">Selected only</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node label="Linking" linking color="node-color-seq-2" />
        <span className="text-xs text-current/70">Linking only</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node label="Both" selected linking color="node-color-seq-3" />
        <span className="text-xs text-current/70">Both active</span>
      </div>
    </div>
  ),
  parameters: {
    chromatic: { pauseAnimationAtEnd: true },
    docs: {
      description: {
        story:
          'The linking animation is rendered on a separate element, so it can pulse independently while the selected state remains visible.',
      },
    },
  },
};

/**
 * Focus ring is shown on keyboard focus and uses the node's color.
 * Tab through the nodes to see the focus ring.
 */
export const FocusRing: Story = {
  render: () => (
    <div className="flex gap-8">
      {(
        [
          'node-color-seq-1',
          'node-color-seq-2',
          'node-color-seq-3',
          'node-color-seq-4',
        ] as const
      ).map((color, i) => (
        <Node key={color} color={color} label={`Tab ${i + 1}`} />
      ))}
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Press **Tab** to navigate between nodes and see the colored focus ring. The focus ring color matches the node color.',
      },
    },
  },
};

const resilientLabelCases = [
  {
    caption: 'Short name',
    label: 'Amina',
    lang: 'en',
  },
  {
    caption: 'Natural word boundaries',
    label: 'María de los Ángeles Hernández García',
    lang: 'es',
  },
  {
    caption: 'Locale-aware hyphenation',
    label: 'Alexandra Müller-Lüdenscheidt',
    lang: 'de',
  },
  {
    caption: 'CJK line breaking',
    label: '佐藤アレクサンドラ美咲',
    lang: 'ja',
  },
  {
    caption: 'No natural break opportunities',
    label: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    lang: 'en',
  },
] as const;

const resilientLabelShapes = ['circle', 'square', 'diamond'] as const;

/**
 * Labels stay within the node shape across languages and pathological input.
 */
export const LongLabels: Story = {
  render: () => (
    <div className="flex flex-col gap-10">
      {resilientLabelCases.map(({ caption, label, lang }, index) => (
        <section key={caption} className="flex flex-col gap-3">
          <Heading level="h3" margin="none" className="text-base">
            {caption}
          </Heading>
          <div className="flex flex-wrap gap-8">
            {resilientLabelShapes.map((shape) => (
              <div
                key={shape}
                className="flex w-32 flex-col items-center gap-2"
              >
                <Node
                  label={label}
                  lang={lang}
                  shape={shape}
                  size="sm"
                  color={
                    `node-color-seq-${index + 1}` as (typeof NodeColors)[number]
                  }
                />
                <span className="text-center text-xs text-current/70">
                  {shape}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nodes = canvas.getAllByRole('button');

    await expect(nodes).toHaveLength(
      resilientLabelCases.length * resilientLabelShapes.length,
    );

    for (const node of nodes) {
      const bounds = node.getBoundingClientRect();
      await expect(Math.abs(bounds.width - bounds.height)).toBeLessThan(1);

      // Found by its own direction rather than its text: a label that needed
      // breaking carries invisible break points in its text.
      const visibleLabel = node.querySelector('span[dir="auto"]');
      if (!visibleLabel) throw new Error('node label not rendered');
      await expect(visibleLabel.textContent?.replaceAll(SOFT_HYPHEN, '')).toBe(
        node.getAttribute('aria-label'),
      );

      // Which rung the label fitted to — and whether that rung concedes to
      // hyphenation or emergency breaking — varies by label and environment;
      // the invariants are that every rung clamps and none may spill out of
      // the node.
      await expect(
        getComputedStyle(visibleLabel).getPropertyValue('-webkit-line-clamp'),
      ).toMatch(/^\d+$/);
      const labelBounds = visibleLabel.getBoundingClientRect();
      await expect(labelBounds.height).toBeLessThanOrEqual(bounds.height);
      await expect(labelBounds.width).toBeLessThanOrEqual(bounds.width);
    }
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story:
          'Every label scenario is shown on circle, square, and diamond nodes. The browser first uses Unicode and locale-aware line-breaking rules (including automatic hyphenation from the inherited `lang`). If a string has no meaningful break opportunity, it may break anywhere before reaching the shape edge. Labels that exhaust the available height are clamped with an ellipsis, while the full value remains the accessible name.',
      },
    },
  },
};

/**
 * Declared gestures decide cursor, animation, and focusability.
 */
export const DeclaredGestures: Story = {
  decorators: [withDndStoreProvider],
  render: () => (
    <div className="flex flex-col gap-8">
      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm font-medium">
          With onClick (Clickable)
        </Heading>
        <Paragraph margin="none" className="mb-4 text-xs text-current/70">
          Pointer cursor, press animation, and a tab stop — declared by onClick.
        </Paragraph>
        {/* eslint-disable-next-line no-console */}
        <Node label="Clickable" onClick={() => console.log('clicked')} />
      </div>
      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm font-medium">
          A drag source (Draggable)
        </Heading>
        <Paragraph margin="none" className="mb-4 text-xs text-current/70">
          The props of a drag source make the node draggable: a grab cursor, a
          tab stop for Ctrl+D, and data-dragging while it is dragged.
        </Paragraph>
        <DraggableNode label="Draggable" color="node-color-seq-2" />
      </div>
      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm font-medium">
          Click & drag together
        </Heading>
        <Paragraph margin="none" className="mb-4 text-xs text-current/70">
          The recognizer decides which fires: a still release taps, movement
          drags — never both.
        </Paragraph>
        <DraggableNode
          label="Both"
          // eslint-disable-next-line no-console
          onClick={() => console.log('clicked')}
          color="node-color-seq-3"
        />
      </div>
      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm font-medium">
          Display Only
        </Heading>
        <Paragraph margin="none" className="mb-4 text-xs text-current/70">
          No onClick, no cursor override. Default cursor, no press animation.
        </Paragraph>
        <Node label="Display" color="node-color-seq-4" />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Focusable exactly when focus does something for a keyboard user.
    // Activation earns a tab stop, and so does a drag source, which Ctrl+D
    // picks up. A node that only displays something earns none.
    await expect(
      canvas.getByRole('button', { name: 'Clickable' }).tabIndex,
    ).toBe(0);
    await expect(
      canvas.getByRole('button', { name: 'Draggable' }).tabIndex,
    ).toBe(0);
    await expect(canvas.getByRole('button', { name: 'Both' }).tabIndex).toBe(0);
    await expect(canvas.getByRole('button', { name: 'Display' }).tabIndex).toBe(
      -1,
    );
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: `
Declared handlers decide the visuals:
- **onClick**: pointer cursor + press animation + tab stop
- **A drag source** (\`useDragSource\`): grab cursor, grabbing while dragging, \`data-dragging\`, and a tab stop for Ctrl+D
- **Both**: the recognizer classifies each gesture as exactly one of them
- **Neither**: default cursor, no animation, out of the tab order (display only)

The drag source sets the cursor through \`style.cursor\`, which the node uses in place of its own.
        `,
      },
    },
  },
};

/**
 * Interactive example demonstrating selection toggling with actions.
 */
export const SelectionDemo: Story = {
  render: function SelectionDemoRender(args) {
    const [selected, setSelected] = useState(false);
    return (
      <div className="flex flex-col items-center gap-4">
        <Node
          {...args}
          selected={selected}
          onClick={() => setSelected((s) => !s)}
        />
        <span className="text-xs text-current/70">
          Click to toggle selection
        </span>
      </div>
    );
  },
  args: {
    label: 'Click Me',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = canvas.getByRole('button', { name: 'Click Me' });

    // A clickable node is a toggle, and announces its state from `selected`.
    await expect(node).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(node);
    await waitFor(() => expect(node).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.click(node);
    await waitFor(() => expect(node).toHaveAttribute('aria-pressed', 'false'));
  },
  parameters: {
    docs: {
      description: {
        story:
          'Click the node to toggle selection. Notice the spring animation when selecting and the smooth fade when deselecting. The announced toggle state (`aria-pressed`) follows `selected`, so what assistive technology hears always matches what is shown.',
      },
    },
  },
};

/**
 * Interactive example with multiple nodes for selection and linking.
 */
export const InteractiveDemo: Story = {
  render: function InteractiveDemoRender() {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [linkingId, setLinkingId] = useState<string | null>(null);

    const nodes = [
      { id: '1', label: 'Alice', color: 'node-color-seq-1' as const },
      { id: '2', label: 'Bob', color: 'node-color-seq-2' as const },
      { id: '3', label: 'Carol', color: 'node-color-seq-3' as const },
      { id: '4', label: 'David', color: 'node-color-seq-4' as const },
    ];

    const toggleSelection = (id: string) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    };

    const toggleLinking = (id: string) => {
      setLinkingId((prev) => (prev === id ? null : id));
    };

    return (
      <div className="flex flex-col gap-8">
        <div>
          <Paragraph margin="none" className="mb-4 text-sm text-current/70">
            <strong>Click</strong> to toggle selection ·{' '}
            <strong>Shift+Click</strong> to toggle linking mode
          </Paragraph>
          <div className="flex gap-6">
            {nodes.map((node) => (
              <Node
                key={node.id}
                label={node.label}
                color={node.color}
                selected={selectedIds.has(node.id)}
                linking={linkingId === node.id}
                onClick={(e) => {
                  if (e.shiftKey) {
                    toggleLinking(node.id);
                  } else {
                    toggleSelection(node.id);
                  }
                }}
              />
            ))}
          </div>
        </div>
        <div className="text-xs text-current/70">
          <div>
            Selected:{' '}
            {selectedIds.size > 0 ? Array.from(selectedIds).join(', ') : 'none'}
          </div>
          <div>Linking: {linkingId ?? 'none'}</div>
        </div>
      </div>
    );
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story:
          'A more complete demo showing multiple nodes with selection and linking. Click to select, Shift+click to enter linking mode.',
      },
    },
  },
};

/**
 * Disabled nodes cannot be interacted with.
 */
export const DisabledNodes: Story = {
  render: () => (
    <div className="flex gap-8">
      <div className="flex flex-col items-center gap-2">
        <Node label="Enabled" />
        <span className="text-xs text-current/70">Enabled</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node label="Disabled" disabled color="node-color-seq-2" />
        <span className="text-xs text-current/70">Disabled</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Node label="Selected" disabled selected color="node-color-seq-3" />
        <span className="text-xs text-current/70">Disabled + Selected</span>
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Disabled nodes are desaturated and have `pointer-events: none`. Visual states like selected can still be shown.',
      },
    },
  },
};

const fittingLabelCases = [
  { caption: 'Short', label: 'Ash', lang: 'en' },
  { caption: 'Eight-letter word', label: 'Mohammad Crist', lang: 'en' },
  { caption: 'Typical', label: 'María Hernández', lang: 'es' },
  { caption: 'Long', label: 'Alexandra Müller-Lüdenscheidt', lang: 'de' },
  {
    caption: 'Very long',
    label: 'Alexandria Montgomery-Fitzgerald von Habsburg III',
    lang: 'en',
  },
  {
    caption: 'Beyond any fit',
    label:
      'Alexandria Montgomery-Fitzgerald von Habsburg III of Great Britain and Ireland, Duchess of Edinburgh',
    lang: 'en',
  },
] as const;

// The one case no rung can fit, used by the reveal stories.
const beyondAnyFit = fittingLabelCases[5];

/**
 * Labels are fitted to the node instead of being clipped at one fixed size.
 */
export const LabelFitting: Story = {
  render: () => (
    <div className="flex flex-col gap-10">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <section key={size} className="flex flex-col gap-3">
          <Heading level="h3" margin="none" className="text-base">
            {size}
          </Heading>
          <div className="flex flex-wrap items-end gap-8">
            {fittingLabelCases.map(({ caption, label, lang }, index) => (
              <div
                key={caption}
                className="flex w-40 flex-col items-center gap-2"
              >
                <Node
                  label={label}
                  lang={lang}
                  size={size}
                  color={
                    `node-color-seq-${index + 1}` as (typeof NodeColors)[number]
                  }
                />
                <span className="text-center text-xs text-current/70">
                  {caption}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // These nodes have no onClick, so a tab stop exists only when the label
    // is clipped and focus would reveal it. A name shown in full offering the
    // reveal is the regression this guards: jsdom cannot reproduce it because
    // the fitter's failure mode was real layout arithmetic — fractional
    // line-height rounding read as truncation. 'Long' and 'Very long' are
    // deliberately unasserted: whether they fit depends on the environment's
    // hyphenation dictionary and the node size.
    const shownInFull = ['Short', 'Eight-letter word', 'Typical'] as const;
    for (const testCase of fittingLabelCases) {
      const nodes = canvas.getAllByRole('button', { name: testCase.label });
      for (const node of nodes) {
        if (testCase.caption === 'Beyond any fit') {
          // Focusable: the native button default, with no attribute written.
          await waitFor(() => expect(node).not.toHaveAttribute('tabindex'));
        } else if (
          (shownInFull as readonly string[]).includes(testCase.caption)
        ) {
          await waitFor(() => expect(node).toHaveAttribute('tabindex', '-1'));
        }
      }
    }
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: `
The type size steps down through the scale until the name fits, measured from
real layout after render rather than guessed from a character count. Only names
that overflow even at the smallest legible size are clipped, so most are
readable in full without any interaction.

Words are never broken while a smaller size could fit them whole. A word no
size can hold is hyphenated at a point the reader expects (using the
hyphenation dictionary for the node's language, and invisible break points
marked in long names, which browsers will not hyphenate from a dictionary
because they are capitalised), and only a word with no such point is broken
arbitrarily as a last resort, into even pieces rather than a stranded letter.

The smallest rung is deliberately a floor: below it a name stops being legible
at arm's length on a tablet, which is worse than clipping it.
        `,
      },
    },
  },
};

const SOFT_HYPHEN = '\u00AD';

/**
 * The text of each rendered line of an element, read from real layout: the
 * character boxes are grouped by the line they sit on. Soft hyphens and
 * spaces are left out, because a hyphen that is drawn at a line end is not
 * part of the name.
 */
function renderedLines(element: HTMLElement): string[] {
  const text = element.firstChild;
  if (text?.nodeType !== window.Node.TEXT_NODE) return [];
  const data = text.textContent ?? '';
  const range = document.createRange();
  const lines: string[] = [];
  let currentTop: number | undefined;
  for (let index = 0; index < data.length; index += 1) {
    const character = data.charAt(index);
    if (character === SOFT_HYPHEN || /\s/.test(character)) continue;
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    // A character that starts a line after a drawn hyphen also reports the
    // hyphen's box, so its own box is the last one.
    const boxes = range.getClientRects();
    const top = Math.round(boxes[boxes.length - 1]?.top ?? 0);
    if (currentTop === undefined || Math.abs(top - currentTop) > 3) {
      lines.push('');
      currentTop = top;
    }
    lines[lines.length - 1] += character;
  }
  return lines;
}

const generatedLabel = 'Theo\u2019s bio\u00ADlogical mother';
const capitalisedNames = [
  'Subramanian',
  'Bartholomew',
  'Fernandez',
  'Hyphenation',
  'Wolfeschlegelstein',
] as const;
/** One node per label and size; the accessible name carries the size. */
function WordBreakingNodes({ labels }: { labels: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-8 p-8">
      {labels.flatMap((label, index) =>
        (['sm', 'md'] as const).map((size) => (
          <Node
            key={`${label}-${size}`}
            label={label}
            ariaLabel={`${label.replaceAll(SOFT_HYPHEN, '')} (${size})`}
            lang="en"
            size={size}
            color={
              `node-color-seq-${(index % 8) + 1}` as (typeof NodeColors)[number]
            }
          />
        )),
      )}
    </div>
  );
}

const fittedLabelOf = (
  canvasElement: HTMLElement,
  name: string,
  size: 'sm' | 'md',
) =>
  within(canvasElement)
    .getByRole('button', { name: `${name} (${size})` })
    .querySelector<HTMLElement>('span[class*="line-clamp"]')!;

/**
 * A soft hyphen in a generated label ("bio\u00ADlogical") is only a place the
 * word MAY break. A rung that can still hold the word whole must not use it,
 * so the fitter steps down instead of breaking "biological" at the first line.
 */
export const SoftHyphenFitsWhole: Story = {
  render: () => <WordBreakingNodes labels={[generatedLabel]} />,
  play: async ({ canvasElement }) => {
    for (const size of ['sm', 'md'] as const) {
      await waitFor(() => {
        const lines = renderedLines(
          fittedLabelOf(canvasElement, 'Theo\u2019s biological mother', size),
        );
        expect(lines.some((line) => line.includes('biological'))).toBe(true);
      });
    }
  },
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
};

/**
 * Browsers decline to hyphenate a capitalised word, which is nearly every
 * name, so a name that no size can hold whole used to be broken at an
 * arbitrary character, leaving a lone letter on a line. It now breaks at
 * syllable points, never within three letters of either end, and the typed
 * letters are never changed.
 */
export const CapitalisedNamesBreakReadably: Story = {
  render: () => <WordBreakingNodes labels={capitalisedNames} />,
  play: async ({ canvasElement }) => {
    for (const name of capitalisedNames) {
      for (const size of ['sm', 'md'] as const) {
        await waitFor(() => {
          const label = fittedLabelOf(canvasElement, name, size);
          expect(label.textContent?.replaceAll(SOFT_HYPHEN, '')).toBe(name);
          const lines = renderedLines(label);
          expect(lines.join('')).toBe(name);
          for (const line of lines) {
            expect(line.length).toBeGreaterThanOrEqual(3);
          }
        });
      }
    }
  },
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
};

/**
 * A name too long to fit at any size can be read in full by pressing and holding.
 */
function FractionalLeadingProbe() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { ref, isTruncated } = useFitText<HTMLSpanElement>({
    // The ladder floor's rung with its font size pinned to a fractional
    // pixel value, the way the interview app's fluid type actually resolves
    // `text-xs` (12.64px measured in the field). On scaled displays — retina
    // Macs, tablets, a zoomed page — the resulting fractional line boxes
    // round scrollHeight a couple of pixels past clientHeight with both
    // lines fully visible, which a too-tight height tolerance reads as a
    // clipped label. CI browsers render unscaled and cannot reproduce that
    // rounding, so this probe discriminates only where the bug lives: run it
    // on the hardware participants use.
    steps: [
      labelVariants({
        size: 'sm',
        className: 'text-[12.8px] leading-[1.15]! line-clamp-4',
      }),
    ],
    containerRef,
  });
  return (
    <div
      ref={containerRef}
      className="bg-node-1 flex size-24 items-center justify-center overflow-hidden rounded-full text-white"
    >
      {/* Forced two-line label (whitespace-pre-line) so the probe does not
          depend on any font's glyph widths. */}
      <span ref={ref} data-truncated={isTruncated}>
        {'Line one\nLine two'}
      </span>
    </div>
  );
}

/**
 * Regression probe for the fitter's height arithmetic, which only real layout
 * can exercise: two fully visible lines on the floor rung measure a couple of
 * pixels of scroll-height excess from fractional line-box rounding, and the
 * fitter must read that as rounding — not report the label clipped and offer
 * a reveal for a name already shown in full.
 */
export const LabelFitRounding: Story = {
  render: () => <FractionalLeadingProbe />,
  play: async ({ canvasElement }) => {
    // Wait out the fit (a microtask) rather than racing the initial state.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const probe = canvasElement.querySelector('[data-truncated]');
    await expect(probe).toHaveAttribute('data-truncated', 'false');
  },
  parameters: { chromatic: { disableSnapshot: true } },
};

export const LabelReveal: Story = {
  render: () => (
    <div className="flex flex-wrap gap-12 p-16">
      {[beyondAnyFit, fittingLabelCases[0]].map(({ caption, label, lang }) => (
        <div key={caption} className="flex w-40 flex-col items-center gap-2">
          <Node label={label} lang={lang} onClick={fn()} />
          <span className="text-center text-xs text-current/70">{caption}</span>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const clipped = canvas.getByRole('button', {
      name: beyondAnyFit.label,
    });
    const short = canvas.getByRole('button', {
      name: fittingLabelCases[0].label,
    });

    const openTooltip = () =>
      document.querySelector(
        '[data-base-ui-portal] [data-open][role="tooltip"]',
      );

    // A hold on a clipped name shows it is underway, then reveals it in full.
    await userEvent.pointer({ keys: '[MouseLeft>]', target: clipped });
    await waitFor(() =>
      expect(clipped.querySelector('[data-node-holding]')).not.toBeNull(),
    );
    await waitFor(() =>
      expect(openTooltip()).toHaveTextContent(beyondAnyFit.label),
    );
    await userEvent.pointer({ keys: '[/MouseLeft]', target: clipped });

    // A name that already fits has nothing to reveal.
    await userEvent.click(short);
    await userEvent.pointer({ keys: '[MouseLeft>]', target: short });
    await new Promise((resolve) => setTimeout(resolve, 800));
    await expect(openTooltip()).toBeNull();
    await userEvent.pointer({ keys: '[/MouseLeft]', target: short });
  },
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: true },
    docs: {
      description: {
        story: `
Press and hold a node for half a second to read a clipped name in full. The hold
is abandoned the moment the pointer moves far enough to begin a drag, so
positioning a node on a canvas is untouched, and the tap that would follow the
hold is withdrawn so reading a name never also selects the person.

Keyboard focus reveals the same popup without the timing, and the popup itself
is transparent to the pointer so it can never intercept a gesture. The complete
name is always the node's accessible name, so the popup adds nothing for screen
reader users and is hidden from them.
        `,
      },
    },
  },
};

/**
 * The recognizer classifies every gesture as exactly one thing.
 */
export const GestureClassification: Story = {
  decorators: [withDndStoreProvider],
  render: function GestureClassificationRender() {
    const [counts, setCounts] = useState({ clicks: 0, drags: 0, holds: 0 });
    return (
      <div className="flex flex-col items-center gap-4 p-16">
        <DraggableNode
          label="Gesture"
          onClick={() => setCounts((c) => ({ ...c, clicks: c.clicks + 1 }))}
          onLongPress={() => setCounts((c) => ({ ...c, holds: c.holds + 1 }))}
          onDragEnd={() => setCounts((c) => ({ ...c, drags: c.drags + 1 }))}
        />
        <output data-testid="gesture-log" className="text-sm">
          {`clicks:${counts.clicks} drags:${counts.drags} holds:${counts.holds}`}
        </output>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = canvas.getByRole('button', { name: 'Gesture' });
    const log = () => canvas.getByTestId('gesture-log').textContent;

    // A still tap is a click and nothing else.
    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: node },
      { keys: '[/MouseLeft]' },
    ]);
    await waitFor(() => expect(log()).toBe('clicks:1 drags:0 holds:0'));

    // Movement past the threshold is a drag — and never also a click, even
    // though pointer capture still delivers the release's click to the node.
    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: node, coords: { x: 100, y: 100 } },
      { coords: { x: 160, y: 100 } },
      { keys: '[/MouseLeft]' },
    ]);
    await waitFor(() => expect(log()).toBe('clicks:1 drags:1 holds:0'));

    // A press held still is a hold — and its release is not a click either.
    await userEvent.pointer({ keys: '[MouseLeft>]', target: node });
    await waitFor(() => expect(log()).toContain('holds:1'));
    await userEvent.pointer({ keys: '[/MouseLeft]' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(log()).toBe('clicks:1 drags:1 holds:1');
  },
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: true },
    docs: {
      description: {
        story: `
An instrumented node counting what actually fired. The play function drives all
three gestures with real pointer sequences: a still tap clicks, movement past
the drag threshold drags (and the click that pointer capture still delivers is
swallowed), and a press held still holds (its release is swallowed too). Each
gesture resolves as exactly one thing.
        `,
      },
    },
  },
};

const downOn = (node: Element, pointerId: number, x = 100, y = 100) =>
  node.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: x,
      clientY: y,
      pointerId,
      isPrimary: pointerId === 1,
    }),
  );

const moveTo = (pointerId: number, x: number, y: number) =>
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerId,
    }),
  );

const upFrom = (pointerId: number, x = 100, y = 100) =>
  window.dispatchEvent(
    new PointerEvent('pointerup', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerId,
    }),
  );

/**
 * The visual and semantic states a drag moves through.
 */
export const DragStates: Story = {
  decorators: [withDndStoreProvider],
  render: () => (
    <div className="p-16">
      <DraggableNode label="Drag me" onDragEnd={fn()} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = canvas.getByRole('button', { name: 'Drag me' });

    // At rest: a drag source has a grab cursor, and a tab stop, because
    // Ctrl+D picks it up from the keyboard.
    await expect(getComputedStyle(node).cursor).toBe('grab');
    await expect(node.tabIndex).toBe(0);
    await expect(node).not.toHaveAttribute('data-dragging');

    // Mid-drag: grabbing cursor and the dragging data state.
    downOn(node, 7);
    moveTo(7, 160, 100);
    await waitFor(() => {
      expect(node).toHaveAttribute('data-dragging');
      expect(getComputedStyle(node).cursor).toBe('grabbing');
    });

    // Released: everything returns to rest.
    upFrom(7, 160, 100);
    await waitFor(() => {
      expect(node).not.toHaveAttribute('data-dragging');
      expect(getComputedStyle(node).cursor).toBe('grab');
    });
  },
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: true },
    docs: {
      description: {
        story:
          'A drag source spread onto the node sets its drag states: a grab cursor at rest, a grabbing cursor and `data-dragging` while the drag is under way, and back to rest on release.',
      },
    },
  },
};

/**
 * A hold hands off to a drag: indicator withdrawn, label withdrawn, drag live.
 */
export const HoldToDragHandoff: Story = {
  decorators: [withDndStoreProvider],
  render: () => (
    <div className="p-24">
      <DraggableNode label={beyondAnyFit.label} onClick={fn()} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = canvas.getByRole('button');
    const openPopup = () =>
      document.querySelector(
        '[data-base-ui-portal] [data-open][role="tooltip"]',
      );

    // The press becomes a deliberate hold: the indicator fills the shape.
    downOn(node, 3);
    await waitFor(() =>
      expect(node.querySelector('[data-node-holding]')).not.toBeNull(),
    );

    // The hold runs its course and reveals the clipped label.
    await waitFor(() => expect(openPopup()).not.toBeNull());

    // Movement past the threshold turns the gesture into a drag: the label
    // comes down rather than trailing the node, and the drag goes live.
    moveTo(3, 170, 100);
    await waitFor(() => {
      expect(openPopup()).toBeNull();
      expect(node).toHaveAttribute('data-dragging');
    });

    upFrom(3, 170, 100);
    await waitFor(() => expect(node).not.toHaveAttribute('data-dragging'));
  },
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: true },
    docs: {
      description: {
        story:
          'One pointer sequence passing through all three phases: hold feedback, the revealed label, then a drag that withdraws the reveal. Each phase ends cleanly before the next begins.',
      },
    },
  },
};

/**
 * A second finger cannot disturb a hold it does not own.
 */
export const TwoFingerHold: Story = {
  render: () => (
    <div className="p-24">
      <Node label={beyondAnyFit.label} onClick={fn()} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const node = canvas.getByRole('button');
    const openPopup = () =>
      document.querySelector(
        '[data-base-ui-portal] [data-open][role="tooltip"]',
      );

    // One finger holds until the label appears.
    downOn(node, 21);
    await waitFor(() => expect(openPopup()).not.toBeNull());

    // A second finger lands on the same node and lifts again: the hold owns
    // the gesture, so the label must not be snatched away mid-read.
    downOn(node, 22);
    upFrom(22);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect(openPopup()).not.toBeNull();

    // Releasing the owning finger is not an interruption either.
    upFrom(21);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await expect(openPopup()).not.toBeNull();
  },
  parameters: {
    layout: 'padded',
    chromatic: { disableSnapshot: true },
    docs: {
      description: {
        story:
          'Multi-touch ownership: the finger that began a hold is the only one that can end it. A second finger touching the node neither dismisses the revealed label nor starts a new gesture.',
      },
    },
  },
};

/**
 * A node drawn inside something that already owns the interaction.
 */
export const Presentational: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-6 p-16">
      <button
        type="button"
        className="focusable bg-surface-1 text-surface-1-contrast flex items-center gap-4 rounded px-5 py-2.5"
        onClick={fn()}
      >
        <Node label="person" size="xs" presentational />
        <span>where name is exactly equal to Dee</span>
      </button>
      <Paragraph className="max-w-prose">
        The chip is inert content, so the whole card is one control: one tab
        stop, one accessible name, and no second target for a screen reader to
        find inside the first.
      </Paragraph>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole('button');

    // A control inside a control is invalid HTML and a dead target for
    // assistive technology; `<button>` takes phrasing content, so a `<div>`
    // in there is invalid too.
    await expect(
      card.querySelectorAll('button, [role="button"], [tabindex], div'),
    ).toHaveLength(0);
    await expect(card).toHaveAccessibleName(
      /person\s*where name is exactly equal to Dee/,
    );
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        story: `
\`presentational\` renders a node as inert content — a \`<span>\` with no role,
no tab stop and no activation — for the case where the node is a picture of an
entity inside a control that owns the interaction, such as Architect's
skip-logic rule cards. The node's label still reads as part of the surrounding
control's name, and press-and-hold still reveals a clipped one; a
presentational node forwards no \`ref\` and ignores \`onClick\` and the drag
handlers.
        `,
      },
    },
  },
};

// Artwork tinted by the node's own colour: a house whose label sits inside it.
const themedHouseSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--node-color)"/><stop offset="1" stop-color="var(--node-color-dark)"/></linearGradient></defs><path d="M50 4 L95 42 L95 90 Q95 96 89 96 L11 96 Q5 96 5 90 L5 42 Z" fill="url(#shade)"/><rect id="label-area" x="16" y="46" width="68" height="40" fill="#ffffff"/></svg>`;

// Artwork with fixed colours of its own and its label below the picture.
const illustratedTreeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="44" y="40" width="12" height="30" rx="2" fill="#8b5a2b"/><circle cx="50" cy="32" r="26" fill="#3f9b4f"/><circle cx="41" cy="25" r="8" fill="#5cbf6b"/><rect id="label-area" x="4" y="73" width="92" height="25" fill="var(--text)"/></svg>`;

// A wider-than-tall picture, fitted into the square box.
const speechBubbleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><path d="M40 70 L34 96 L66 70 Z" fill="var(--node-color-dark)"/><rect x="4" y="6" width="152" height="68" rx="22" fill="var(--node-color)" stroke="var(--node-color-dark)" stroke-width="4"/><rect id="label-area" x="18" y="14" width="124" height="52" fill="#ffffff"/></svg>`;

// No label area, so the label takes the central region in the theme's text
// colour; `currentColor` is the node colour.
const starSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 1.5l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L12 18 5.5 21.4l1.3-7.2L1.5 9.1l7.3-1z" fill="currentColor" stroke="var(--node-color-dark)" stroke-width="0.6" stroke-linejoin="round"/></svg>`;

const customShapeSamples: ReadonlyArray<{
  caption: string;
  shape: NodeShapeProp;
}> = [
  { caption: 'Themed, label inside', shape: { svg: themedHouseSvg } },
  { caption: 'Fixed colours, label below', shape: { svg: illustratedTreeSvg } },
  { caption: 'Wide viewBox', shape: { svg: speechBubbleSvg } },
  { caption: 'No label area', shape: { svg: starSvg } },
];

// The eight theme colours, in order; `custom` is last and never reached.
const sequenceColor = (index: number) => NodeColors[index % 8];

const nodeSizes = ['xxs', 'xs', 'sm', 'md', 'lg'] as const;

const customShapeDocs = `
A node type can draw its nodes with researcher-supplied SVG artwork. Pass
\`shape={{ svg }}\` with the stored, validated SVG text. The artwork is parsed
once per distinct SVG and rendered as React elements (never as markup), fitted
inside the node's square box. Ids inside the artwork are namespaced per node,
so two nodes sharing a gradient id never collide.

Artwork reads the node's colour through \`var(--node-color)\` (and
\`--node-color-dark\`, \`--node-color-seq-1…8\`, plus the theme's \`--text\`,
\`--background\`, \`--surface\`, \`--primary\`, \`--accent\` and
\`--selected\`); artwork that uses no tokens keeps its own colours. A rect with
\`id="label-area"\` places the label, and its fill is the label colour.

Selected, linking, highlighted, hold and focus states are drawn on a rounded
rectangle around the artwork, with the corner radius a square node uses.
`;

/**
 * Custom SVG artwork, themed by the node colour, at every size.
 */
export const CustomShapes: Story = {
  render: () => (
    <div className="flex flex-col gap-10">
      <div className="grid grid-cols-4 gap-6">
        {NodeColors.filter((c) => c !== 'custom').map((color, i) => (
          <div key={color} className="flex flex-col items-center gap-2">
            <Node
              color={color}
              shape={{ svg: themedHouseSvg }}
              label={`Home ${i + 1}`}
            />
            <span className="text-xs text-current/70">{i + 1}</span>
          </div>
        ))}
      </div>
      {customShapeSamples.map(({ caption, shape }, index) => (
        <section key={caption} className="flex flex-col gap-3">
          <Heading level="h3" margin="none" className="text-base">
            {caption}
          </Heading>
          <div className="flex items-end gap-6">
            {nodeSizes.map((size) => (
              <div key={size} className="flex flex-col items-center gap-2">
                <Node
                  size={size}
                  shape={shape}
                  label={size === 'xxs' ? '' : 'Robin'}
                  ariaLabel="Robin"
                  color={sequenceColor(index + 1)}
                />
                <span className="text-xs text-current/70">{size}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const node of within(canvasElement).getAllByRole('button')) {
      const artwork = node.querySelector('svg[data-node-shape-artwork]');
      await expect(artwork).not.toBeNull();
      const labelArea = node.querySelector<HTMLElement>(
        '[data-node-label-area]',
      )!;
      const box = node.getBoundingClientRect();
      const area = labelArea.getBoundingClientRect();
      // The label box stays inside the node box at every size.
      await expect(area.left).toBeGreaterThanOrEqual(box.left - 0.5);
      await expect(area.right).toBeLessThanOrEqual(box.right + 0.5);
      await expect(area.top).toBeGreaterThanOrEqual(box.top - 0.5);
      await expect(area.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
    }
  },
  parameters: {
    layout: 'padded',
    docs: { description: { story: customShapeDocs } },
  },
};

function CustomShapeStateGrid({
  onClick,
}: {
  onClick?: ComponentProps<typeof Node>['onClick'];
}) {
  const states = [
    { caption: 'Default', props: {} },
    { caption: 'Selected', props: { selected: true } },
    { caption: 'Linking', props: { linking: true } },
    { caption: 'Highlighted', props: { highlighted: true } },
    { caption: 'Selected + linking', props: { selected: true, linking: true } },
    { caption: 'Loading', props: { loading: true } },
    { caption: 'Disabled', props: { disabled: true } },
  ] as const;
  return (
    <div className="flex flex-col gap-10 p-8">
      {customShapeSamples.slice(0, 3).map(({ caption, shape }, index) => (
        <section key={caption} className="flex flex-col gap-3">
          <Heading level="h3" margin="none" className="text-base">
            {caption}
          </Heading>
          <div className="flex flex-wrap items-center gap-10">
            {states.map((state) => (
              <div
                key={state.caption}
                className="flex flex-col items-center gap-3"
              >
                <Node
                  label={state.caption}
                  shape={shape}
                  color={sequenceColor(index)}
                  onClick={onClick}
                  {...state.props}
                />
                <span className="text-xs text-current/70">{state.caption}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * Every visual state on custom artwork: the rings follow a rounded rectangle.
 */
export const CustomShapeStates: Story = {
  args: { onClick: fn() },
  render: ({ onClick }) => <CustomShapeStateGrid onClick={onClick} />,
  // A disabled node on custom artwork is dimmed and takes no tap or key.
  play: async ({ args, canvasElement }) => {
    const disabledNodes = within(canvasElement).getAllByRole('button', {
      name: 'Disabled',
    });
    await expect(disabledNodes).toHaveLength(3);
    for (const node of disabledNodes) {
      await expect(
        node.querySelector('svg[data-node-shape-artwork]'),
      ).not.toBeNull();
      await expect(node).toBeDisabled();
      await expect(getComputedStyle(node).filter).toContain('saturate(0.5)');
      await userEvent.click(node, { pointerEventsCheck: 0 });
      node.focus();
      await userEvent.keyboard('{Enter}');
    }
    await expect(args.onClick).not.toHaveBeenCalled();
    const [defaultNode] = within(canvasElement).getAllByRole('button', {
      name: 'Default',
    });
    await userEvent.click(defaultNode!);
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
  parameters: {
    layout: 'padded',
    chromatic: { pauseAnimationAtEnd: true },
    docs: {
      description: {
        story:
          'Selected, linking and highlighted rings, the loading spinner and disabled desaturation on custom artwork. The rings are drawn on the rounded rectangle around the artwork, not on its outline.',
      },
    },
  },
};

// Artwork drawn in greys alone, as line art would be: it has no colour for a
// desaturating filter to take away.
const greyscaleHouseSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 4 L96 42 L96 90 Q96 96 90 96 L10 96 Q4 96 4 90 L4 42 Z" fill="#444444" stroke="#111111" stroke-width="4"/><rect id="label-area" x="14" y="44" width="72" height="44" fill="#ffffff"/></svg>`;

const disabledShapeSamples: ReadonlyArray<{
  caption: string;
  shape: NodeShapeProp;
}> = [
  { caption: 'Circle', shape: 'circle' },
  { caption: 'Square', shape: 'square' },
  { caption: 'Themed artwork', shape: { svg: themedHouseSvg } },
  { caption: 'Greyscale artwork', shape: { svg: greyscaleHouseSvg } },
];

/**
 * A disabled node is desaturated and shows the not-allowed cursor whatever its
 * shape, including artwork with no colour of its own.
 */
export const DisabledAcrossShapes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-10 p-8">
      {disabledShapeSamples.map(({ caption, shape }) => (
        <Node
          key={caption}
          label={caption}
          shape={shape}
          disabled
          color="node-color-seq-2"
        />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const nodes = within(canvasElement).getAllByRole('button');
    await expect(nodes).toHaveLength(4);
    const [circle, ...others] = nodes;
    const reference = getComputedStyle(circle!);
    for (const node of nodes) {
      const style = getComputedStyle(node);
      await expect(node).toBeDisabled();
      await expect(style.filter).toBe('saturate(0.5)');
      await expect(style.opacity).toBe('1');
      await expect(style.cursor).toBe('not-allowed');
      await expect(style.pointerEvents).toBe('auto');
      await expect(style.filter).toBe(reference.filter);
    }
    // The artwork is drawn inside the node, so the filter reaches it.
    for (const node of others.slice(1)) {
      await expect(
        node.querySelector('svg[data-node-shape-artwork]'),
      ).not.toBeNull();
    }
  },
  parameters: {
    layout: 'padded',
    chromatic: { pauseAnimationAtEnd: true },
  },
};

/**
 * Custom artwork on the dark interview theme, in every state and size.
 */
export const CustomShapesInterview: Story = {
  globals: { theme: 'interview' },
  render: () => (
    <div className="flex flex-col gap-6">
      <CustomShapeStateGrid />
      <div className="flex flex-wrap items-end gap-6 p-8">
        {customShapeSamples.map(({ caption, shape }) =>
          nodeSizes.map((size) => (
            <Node
              key={`${caption}-${size}`}
              size={size}
              shape={shape}
              label={size === 'xxs' ? '' : 'Robin'}
              ariaLabel="Robin"
            />
          )),
        )}
      </div>
    </div>
  ),
  parameters: {
    layout: 'padded',
    chromatic: { pauseAnimationAtEnd: true },
  },
};

const platedPetSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="36" r="28" fill="var(--node-color)" stroke="var(--node-color-dark)" stroke-width="3"/><circle cx="41" cy="32" r="3" fill="#2b2340"/><circle cx="59" cy="32" r="3" fill="#2b2340"/><rect id="label-plate" x="10" y="62" width="80" height="32" rx="9" fill="#ffffff" stroke="#2b2340" stroke-width="3"/><rect id="label-area" x="16" y="64" width="68" height="28" fill="#2b2340"/></svg>`;

const growingLabels = [
  'Jo',
  'Auntie Priya',
  'The big park by the river',
  'The blanket grandad gave me when I was a baby',
  'Everything I can remember about our old house in Lagos',
] as const;

/**
 * An artwork whose label sits on a rect with the id `label-plate` gives a
 * long name more room: once no size of type fits the label area, the plate is
 * drawn taller, downwards, to hold up to the smallest size's line limit. A
 * name longer than that ends in an ellipsis and is read by pressing and
 * holding.
 */
export const CustomShapeGrowingLabelPlate: Story = {
  render: () => (
    <div className="flex flex-col gap-16">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <div key={size} className="flex flex-wrap items-start gap-8">
          {growingLabels.map((label) => (
            <Node
              key={label}
              label={label}
              size={size}
              shape={{ svg: platedPetSvg }}
              color="node-color-seq-5"
            />
          ))}
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const plateHeight = (node: HTMLElement) =>
      Number(
        node.querySelector('rect[id$="label-plate"]')?.getAttribute('height'),
      );
    for (const node of canvas.getAllByRole('button', { name: 'Jo' })) {
      await expect(plateHeight(node)).toBe(32);
    }
    for (const node of canvas.getAllByRole('button', {
      name: growingLabels[3],
    })) {
      await waitFor(async () => {
        await expect(plateHeight(node)).toBeGreaterThan(32);
        const plate = node
          .querySelector('rect[id$="label-plate"]')!
          .getBoundingClientRect();
        const text = node
          .querySelector('span[class*="line-clamp"]')!
          .getBoundingClientRect();
        // The taller plate holds every line of the label.
        await expect(text.bottom).toBeLessThanOrEqual(plate.bottom + 0.5);
      });
    }
  },
  parameters: { layout: 'padded' },
};

const customLongLabels = [
  'Alexandra Müller-Lüdenscheidt',
  'Alexandria Montgomery-Fitzgerald von Habsburg III of Great Britain and Ireland',
] as const;

/**
 * Long names step down the type scale inside the label area, and a name that
 * still does not fit can be read by pressing and holding.
 */
export const CustomShapeLongLabels: Story = {
  render: () => (
    <div className="flex flex-col gap-10">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <section key={size} className="flex flex-col gap-3">
          <Heading level="h3" margin="none" className="text-base">
            {size}
          </Heading>
          <div className="flex flex-wrap items-end gap-8">
            {customShapeSamples.map(({ caption, shape }) =>
              customLongLabels.map((label) => (
                <Node
                  key={`${caption}-${label}`}
                  label={label}
                  lang="de"
                  size={size}
                  shape={shape}
                  color="node-color-seq-5"
                />
              )),
            )}
          </div>
        </section>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const node of within(canvasElement).getAllByRole('button')) {
      const labelArea = node.querySelector<HTMLElement>(
        '[data-node-label-area]',
      )!;
      const label = labelArea.querySelector<HTMLElement>(
        'span[class*="line-clamp"]',
      )!;
      await waitFor(async () => {
        const area = labelArea.getBoundingClientRect();
        const text = label.getBoundingClientRect();
        // The label never spills out of the artwork's label area.
        await expect(text.height).toBeLessThanOrEqual(area.height + 0.5);
        await expect(text.width).toBeLessThanOrEqual(area.width + 0.5);
      });
    }
  },
  parameters: { layout: 'padded' },
};

/**
 * A custom-shaped node as inert content inside another control.
 */
export const CustomShapePresentational: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-6 p-16">
      <button
        type="button"
        className="focusable bg-surface-1 text-surface-1-contrast flex items-center gap-4 rounded px-5 py-2.5"
        onClick={fn()}
      >
        <Node
          label="home"
          size="xs"
          shape={{ svg: themedHouseSvg }}
          presentational
        />
        <span>where home is exactly equal to Rented</span>
      </button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole('button');
    await expect(
      card.querySelectorAll('button, [role="button"], [tabindex], div'),
    ).toHaveLength(0);
    await expect(card.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  },
  parameters: { layout: 'padded' },
};
