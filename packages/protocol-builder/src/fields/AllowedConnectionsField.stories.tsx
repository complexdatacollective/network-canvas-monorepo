import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import type { ConnectionRow } from '../codebook/edgeTypeDraft.ts';
import { chooseSelectOption } from '../testing/chooseSelectOption.ts';
import AllowedConnectionsField, {
  type ConnectionNodeType,
} from './AllowedConnectionsField.tsx';

const NODE_TYPES: readonly ConnectionNodeType[] = [
  {
    id: 'person',
    name: 'Person',
    appearance: { color: 'node-color-seq-1', shape: { default: 'circle' } },
  },
  {
    id: 'place',
    name: 'Place',
    appearance: { color: 'node-color-seq-2', shape: { default: 'square' } },
  },
  {
    id: 'group',
    name: 'Group',
    appearance: { color: 'node-color-seq-3', shape: { default: 'diamond' } },
  },
];

/**
 * The control on its own, with the connections it last reported written out
 * below it, so a play can read what the edge type would save.
 */
function Control({
  isDirected,
  initialValue,
  showIncomplete,
}: Readonly<{
  isDirected: boolean;
  initialValue: ConnectionRow[];
  showIncomplete?: boolean;
}>) {
  const [value, setValue] = useState(initialValue);

  return (
    <DialogProvider>
      <div className="max-w-2xl p-6">
        <AllowedConnectionsField
          name="connections"
          isDirected={isDirected}
          nodeTypes={NODE_TYPES}
          showIncomplete={showIncomplete}
          value={value}
          onChange={(next) => setValue(next ?? [])}
        />
        <output data-testid="reported-connections">
          {value
            .map((row) => `${row.sourceType || '?'}-${row.targetType || '?'}`)
            .join(', ')}
        </output>
      </div>
    </DialogProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Allowed connections',
  component: Control,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The pairs of node types that edges of one edge type may connect. Each row names a node type at each end: "From" and "To" for a directed edge type, "Between" and "and" for an undirected one. A row that repeats an earlier row is marked as soon as it is made. With no rows, edges of the type may connect nodes of any types.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Control>;

export default meta;
type Story = StoryObj<typeof meta>;

const reported = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('reported-connections').textContent;

/** No rows: any two node types may be connected. */
export const NoConnections: Story = {
  args: { isDirected: false, initialValue: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(
        'No connections are listed, so edges of this type may connect nodes of any types.',
      ),
    ).toBeVisible();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Add connection' }),
    );
    await chooseSelectOption(
      userEvent,
      canvas.getByRole('combobox', { name: 'Between' }),
      'Person',
    );
    await chooseSelectOption(
      userEvent,
      canvas.getByRole('combobox', { name: 'and' }),
      'Group',
    );
    await expect(reported(canvasElement)).toBe('person-group');
  },
};

/** A directed edge type, whose rows read from one node type to the other. */
export const Directed: Story = {
  args: {
    isDirected: true,
    initialValue: [
      { sourceType: 'person', targetType: 'place' },
      { sourceType: 'place', targetType: 'person' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole('combobox', { name: 'From' }),
    ).toHaveLength(2);
    // The same two types the other way round are a different connection.
    await expect(
      canvas.queryByText('This connection is already listed.'),
    ).not.toBeInTheDocument();

    const [firstRemove] = canvas.getAllByRole('button', {
      name: 'Remove connection',
    });
    if (!firstRemove) throw new Error('No Remove connection button');
    await userEvent.click(firstRemove);
    await expect(reported(canvasElement)).toBe('place-person');
  },
};

/** An undirected edge type, where the order of the two node types does not matter. */
export const UndirectedRepeat: Story = {
  args: {
    isDirected: false,
    initialValue: [
      { sourceType: 'person', targetType: 'place' },
      { sourceType: 'place', targetType: 'person' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(
        'This connection is already listed. For an undirected edge type, the order of the two node types does not matter.',
      ),
    ).toBeVisible();
    const repeated = canvas.getAllByRole('combobox', { name: 'Between' })[1];
    await expect(repeated).toHaveAttribute('aria-invalid', 'true');
  },
};

/** An undirected edge type with distinct rows, none of them marked. */
export const Undirected: Story = {
  args: {
    isDirected: false,
    initialValue: [
      { sourceType: 'person', targetType: 'place' },
      { sourceType: 'group', targetType: 'group' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole('combobox', { name: 'Between' }),
    ).toHaveLength(2);
    await expect(
      canvas.queryByText(/This connection is already listed/),
    ).not.toBeInTheDocument();
  },
};

/** A row left without a node type, after a save was refused for it. */
export const Incomplete: Story = {
  args: {
    isDirected: true,
    initialValue: [{ sourceType: 'person', targetType: '' }],
    showIncomplete: true,
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(
        'Choose a node type for both ends of this connection.',
      ),
    ).toBeVisible();
  },
};
