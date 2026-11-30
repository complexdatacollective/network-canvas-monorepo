import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import SummaryContext, { type IndexEntry } from '../SummaryContext';
import Prompt from './Prompt';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const CLOSE = testVariableId('close');
const VISITED = testVariableId('visited');
const ADVICE = testTypeId('advice');

const protocol: CurrentProtocol = {
  name: 'Sociogram',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [CLOSE]: { name: 'close', type: 'boolean' } },
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: { [VISITED]: { name: 'visited', type: 'boolean' } },
      },
    },
    edge: {
      [ADVICE]: {
        name: 'Asks for advice',
        color: 'edge-color-seq-1',
        directed: true,
      },
    },
  },
  stages: [],
};

const index: IndexEntry[] = [
  { id: CLOSE, name: 'close', type: 'boolean', stages: [] },
  { id: VISITED, name: 'visited', type: 'boolean', stages: [] },
];

const meta = {
  title: 'Protocol Summary/Stage/Prompt',
  component: Prompt,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
  decorators: [
    (Story) => (
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index }}
      >
        <QueryClientProvider client={new QueryClient()}>
          <Story />
        </QueryClientProvider>
      </SummaryContext.Provider>
    ),
  ],
  args: { text: { en: 'Place everyone you know' }, stageType: 'Sociogram' },
} satisfies Meta<typeof Prompt>;

export default meta;

type Story = StoryObj<typeof meta>;

const rowValue = (row: HTMLElement | null) => {
  if (!row) throw new Error('The row is missing.');
  const [, value] = within(row).getAllByRole('cell');
  if (!value) throw new Error('The row has no value.');
  return value;
};

const rowLabelled = (canvasElement: HTMLElement, rowLabel: string) =>
  rowValue(within(canvasElement).getByText(rowLabel).closest('tr'));

/**
 * A positioning task on a stage with several node types: each sort rule
 * names its node type, and the types are listed in the order they are handed
 * to participants.
 */
export const LayoutTask: Story = {
  args: {
    sortOrder: [
      { id: 's1', type: PERSON, property: CLOSE, direction: 'asc' },
      { id: 's2', type: PLACE, property: VISITED, direction: 'desc' },
    ],
    nodeTypeOrder: [PLACE, PERSON],
  },
  play: async ({ canvasElement }) => {
    await expect(rowLabelled(canvasElement, 'Task')).toHaveTextContent(
      'Position nodes',
    );
    await expect(
      within(canvasElement).queryByText('Participants can also position nodes'),
    ).not.toBeInTheDocument();
    const rules = within(
      rowLabelled(canvasElement, 'Sort by property'),
    ).getAllByRole('listitem');
    await expect(rules[0]).toHaveTextContent('Person');
    await expect(rules[0]).toHaveTextContent('close');
    await expect(rules[1]).toHaveTextContent('Place');
    await expect(rules[1]).toHaveTextContent('visited');
    const order = within(
      rowLabelled(canvasElement, 'Order of node types'),
    ).getAllByRole('listitem');
    await expect(order.map((item) => item.textContent)).toEqual([
      'Place',
      'Person',
    ]);
  },
};

/**
 * A highlighting task prints one row for each node type it marks, and says
 * that participants can also position nodes.
 */
export const HighlightTaskForEachNodeType: Story = {
  args: {
    text: { en: 'Who are you close to, and where have you been?' },
    highlight: [
      { id: 'h1', type: PERSON, variable: CLOSE },
      { id: 'h2', type: PLACE, variable: VISITED },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(rowLabelled(canvasElement, 'Task')).toHaveTextContent(
      'Highlight nodes',
    );
    await expect(
      rowLabelled(canvasElement, 'Participants can also position nodes'),
    ).toHaveTextContent('Yes');
    const rows = within(canvasElement)
      .getAllByText('Highlight attribute')
      .map((rowLabel) => rowValue(rowLabel.closest('tr')));
    await expect(rows).toHaveLength(2);
    await expect(rows[0]).toHaveTextContent('Personclose');
    await expect(rows[1]).toHaveTextContent('Placevisited');
  },
};

/**
 * A connecting task names the edge type it creates, and says when
 * participants cannot also position nodes.
 */
export const ConnectTaskOnADirectedEdgeType: Story = {
  args: {
    text: { en: 'Who asks whom for advice?' },
    edges: { create: ADVICE },
    allowPositioning: false,
  },
  play: async ({ canvasElement }) => {
    await expect(rowLabelled(canvasElement, 'Task')).toHaveTextContent(
      'Connect nodes',
    );
    await expect(
      rowLabelled(canvasElement, 'Participants can also position nodes'),
    ).toHaveTextContent('No');
    await expect(
      within(rowLabelled(canvasElement, 'Creates edge')).getByRole('link', {
        name: /Asks for advice/,
      }),
    ).toHaveAttribute('href', `#entity-${ADVICE}`);
    await expect(
      within(canvasElement).queryByText('Highlight attribute'),
    ).not.toBeInTheDocument();
  },
};

/**
 * A One to Many Dyad Census prompt on a directed edge type says which way
 * each created edge points.
 */
export const OneToManyDyadCensusDirection: Story = {
  args: {
    text: { en: 'Who does this person ask for advice?' },
    stageType: 'OneToManyDyadCensus',
    createEdge: ADVICE,
    focalRole: 'target',
  },
  play: async ({ canvasElement }) => {
    await expect(
      rowLabelled(canvasElement, 'Direction of each edge'),
    ).toHaveTextContent('From each selected node to the focal node');
  },
};
