import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import Entity from './Entity';
import SummaryContext from './SummaryContext';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const ADVICE = testTypeId('advice');
const KNOWS = testTypeId('knows');
const CLOSENESS = testVariableId('closeness-layout');

const protocol: CurrentProtocol = {
  name: 'Entities',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'circle' },
      },
      [VENUE]: {
        name: 'Venue',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'square' },
      },
    },
    edge: {
      [ADVICE]: {
        name: 'Asks for advice',
        color: 'edge-color-seq-1',
        directed: true,
        endpointRules: [
          { sourceType: PERSON, targetType: PERSON },
          { sourceType: PERSON, targetType: VENUE },
        ],
      },
      [KNOWS]: { name: 'Knows', color: 'edge-color-seq-2' },
    },
    layouts: { [CLOSENESS]: { name: 'Closeness' } },
  },
  stages: [
    {
      id: testId('sociogram'),
      type: 'Sociogram',
      label: 'Place your contacts',
      subject: { entity: 'node', types: [PERSON] },
      layout: CLOSENESS,
      background: { concentricCircles: 4, skewedTowardCenter: true },
      prompts: [
        {
          id: testId('sociogram-prompt'),
          text: { en: 'Place them' },
        },
      ],
    },
  ],
};

const meta = {
  title: 'Protocol Summary/Entity',
  component: Entity,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
  decorators: [
    (Story) => (
      <SummaryContext.Provider
        value={{ protocol, protocolName: 'Entities', index: [] }}
      >
        <QueryClientProvider client={new QueryClient()}>
          <Story />
        </QueryClientProvider>
      </SummaryContext.Provider>
    ),
  ],
  args: { entity: 'edge', type: ADVICE },
} satisfies Meta<typeof Entity>;

export default meta;

type Story = StoryObj<typeof meta>;

const rowCells = (canvasElement: HTMLElement, rowLabel: string) => {
  const row = within(canvasElement).getByText(rowLabel).closest('tr');
  if (!row) throw new Error(`There is no "${rowLabel}" row.`);
  const [, value] = within(row).getAllByRole('cell');
  if (!value) throw new Error(`The "${rowLabel}" row has no value.`);
  return value;
};

/** A directed edge type prints its direction and each allowed connection. */
export const DirectedEdgeTypeWithAllowedConnections: Story = {
  play: async ({ canvasElement }) => {
    await expect(rowCells(canvasElement, 'Direction')).toHaveTextContent(
      'Directed',
    );
    // Each connection prints as two node type badges joined by an arrow;
    // screen readers read the sentence instead.
    const connections = within(rowCells(canvasElement, 'Allowed connections'))
      .getAllByText(/ to /)
      .map((connection) => connection.textContent);
    await expect(connections).toEqual(['Person to Person', 'Person to Venue']);
  },
};

/** An undirected edge type with no rules may connect any two node types. */
export const UndirectedEdgeTypeWithoutRules: Story = {
  args: { type: KNOWS },
  play: async ({ canvasElement }) => {
    await expect(rowCells(canvasElement, 'Direction')).toHaveTextContent(
      'Undirected',
    );
    await expect(
      rowCells(canvasElement, 'Allowed connections'),
    ).toHaveTextContent('Any two node types');
  },
};

/** A node type lists the layouts it is placed in, linked to their pages. */
export const NodeTypeWithLayouts: Story = {
  args: {
    entity: 'node',
    type: PERSON,
    definition: protocol.codebook.node?.[PERSON],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      within(rowCells(canvasElement, 'Layouts')).getByRole('link', {
        name: 'Closeness',
      }),
    ).toHaveAttribute('href', `#layout-${CLOSENESS}`);
    await expect(canvas.queryByText('Direction')).not.toBeInTheDocument();
  },
};
