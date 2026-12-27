import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { awaitPassiveEffects } from '../storybook-support/awaitPassiveEffects';
import HistoryToolbarGroup from './HistoryToolbarGroup';
import { SegmentedToolbar } from './SegmentedToolbar';

const LAST = 2;

/** Three states, of which the first shown has a change on either side. */
function Steps() {
  const [at, setAt] = useState(1);
  return (
    <SegmentedToolbar aria-label="Editing">
      <HistoryToolbarGroup
        canUndo={at > 0}
        canRedo={at < LAST}
        onUndo={() => setAt(at - 1)}
        onRedo={() => setAt(at + 1)}
      />
    </SegmentedToolbar>
  );
}

const meta = {
  title: 'Components/HistoryToolbarGroup',
  component: HistoryToolbarGroup,
  args: {
    canUndo: true,
    canRedo: false,
    onUndo: () => undefined,
    onRedo: () => undefined,
  },
  render: (args) => (
    <SegmentedToolbar aria-label="Editing">
      <HistoryToolbarGroup {...args} />
    </SegmentedToolbar>
  ),
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `The Undo and Redo buttons of a \`SegmentedToolbar\`.

\`\`\`tsx
import HistoryToolbarGroup from '@codaco/fresco-ui/HistoryToolbarGroup';

<SegmentedToolbar aria-label="Editing">
  {(canUndo || canRedo) && (
    <HistoryToolbarGroup
      canUndo={canUndo}
      canRedo={canRedo}
      onUndo={undo}
      onRedo={redo}
    />
  )}
</SegmentedToolbar>
\`\`\`

- \`canUndo\` and \`canRedo\` make each button available.
- \`onUndo\` and \`onRedo\` take the last change back and make it again.`,
      },
    },
  },
} satisfies Meta<typeof HistoryToolbarGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A button that becomes unavailable keeps the focus. */
export const AtTheStart: Story = {
  render: () => <Steps />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const undo = canvas.getByRole('button', { name: 'Undo' });
    await userEvent.click(undo);
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await expect(undo).toHaveFocus();
    await userEvent.click(canvas.getByRole('button', { name: 'Redo' }));
    await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
  },
};
