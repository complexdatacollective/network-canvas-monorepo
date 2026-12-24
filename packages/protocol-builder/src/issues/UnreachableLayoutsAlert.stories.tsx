import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, within } from 'storybook/test';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import {
  REACHABLE_LAYOUTS_PROTOCOL,
  UNPLACED_NODES_PROTOCOL,
} from '../testing/issueProtocols.ts';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import UnreachableLayoutsAlert from './UnreachableLayoutsAlert.tsx';

const inEditorOf = (protocol: CurrentProtocol) => {
  const host = createMemoryEditorHost({ protocol });
  return (Story: () => ReactNode) => (
    <EditorHostProvider host={host}>
      <div className="max-w-3xl" data-testid="alert-container">
        <Story />
      </div>
    </EditorHostProvider>
  );
};

const meta = {
  title: 'Issues/UnreachableLayoutsAlert',
  component: UnreachableLayoutsAlert,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof UnreachableLayoutsAlert>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The Narrative shows two layouts in which no stage places some of its
 * nodes: the warning lists the stage once for each layout.
 */
export const StageShowsUnplacedNodes: Story = {
  decorators: [inEditorOf(UNPLACED_NODES_PROTOCOL)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('No stage places some nodes in a layout'),
    ).toBeVisible();
    const items = canvas.getAllByRole('listitem');
    await expect(items).toHaveLength(2);
    await expect(items[0]).toHaveTextContent(
      'Tell us about them shows the layout “Closeness”, in which no stage places Venue nodes.',
    );
    await expect(items[1]).toHaveTextContent(
      'Tell us about them shows the layout “Seating”, in which no stage places nodes of the types Person and Venue.',
    );
  },
};

/** A stage places every node the Narrative shows: no warning. */
export const EveryNodePlaced: Story = {
  decorators: [inEditorOf(REACHABLE_LAYOUTS_PROTOCOL)],
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('alert-container'),
    ).toBeEmptyDOMElement();
  },
};
