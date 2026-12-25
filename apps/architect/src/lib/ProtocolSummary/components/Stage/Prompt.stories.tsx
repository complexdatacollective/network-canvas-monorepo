import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';

import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
  stageDynamicValueContext,
} from '@codaco/protocol-validation';

import SummaryContext, { type IndexEntry } from '../SummaryContext';
import { SummaryDynamicValuesContext } from '../SummaryText';
import Prompt from './Prompt';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const CLOSE = testVariableId('close');
const KIN = testVariableId('kin');
const VISITED = testVariableId('visited');
const ADVICE = testTypeId('advice');
const KNOWS = testTypeId('knows');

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
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'circle' },
        variables: {
          [CLOSE]: { name: 'close', type: 'boolean' },
          [KIN]: {
            name: 'kin',
            type: 'categorical',
            options: [
              {
                id: testOptionId(KIN, 'family'),
                value: 'family',
                label: { en: 'Family' },
              },
              {
                id: testOptionId(KIN, 'friend'),
                value: 'friend',
                label: { en: 'Friend' },
              },
            ],
          },
        },
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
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
      [KNOWS]: { name: 'Knows', color: 'edge-color-seq-2' },
    },
  },
  stages: [],
};

const index: IndexEntry[] = [
  { id: CLOSE, name: 'close', type: 'boolean', stages: [], hits: [] },
  { id: KIN, name: 'kin', type: 'categorical', stages: [], hits: [] },
  { id: VISITED, name: 'visited', type: 'boolean', stages: [], hits: [] },
];

/** What the stage's text and rules can read, with the function that a rule uses. */
const EXISTING_ORDER = testId('existing order');
const SITE = {
  context: stageDynamicValueContext({
    codebook: protocol.codebook,
    stage: {
      type: 'Sociogram',
      subject: { entity: 'node', types: [PERSON, PLACE] },
      functions: {
        [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
      },
    },
  }),
};

const meta = {
  title: 'Protocol Summary/Stage/Prompt',
  component: Prompt,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
  decorators: [
    (Story) => (
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index }}
      >
        <SummaryDynamicValuesContext value={SITE}>
          <QueryClientProvider client={new QueryClient()}>
            <Story />
          </QueryClientProvider>
        </SummaryDynamicValuesContext>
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

/** The sort rules of a row, each with the numbered list it ends with. */
const sortRules = (canvasElement: HTMLElement, rowLabel: string) => {
  const [list] = within(rowLabelled(canvasElement, rowLabel)).getAllByRole(
    'list',
  );
  if (!list) throw new Error('The row has no list.');
  return Array.from(list.children).filter(
    (item): item is HTMLElement => item instanceof HTMLElement,
  );
};

const orderedItems = (rule: HTMLElement | undefined) => {
  if (!rule) throw new Error('The sort rule is missing.');
  return within(within(rule).getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
};

/**
 * A positioning task on a stage with several node types: the sort rules are
 * printed in order, each attribute rule with its node type, a node type rule
 * with the node types in its order, and a function with its parameters.
 */
export const LayoutTask: Story = {
  args: {
    sortOrder: [
      { id: 's1', type: PERSON, property: CLOSE, direction: 'asc' },
      { id: 's2', property: '@type', order: [PLACE, PERSON] },
      { id: 's3', type: PLACE, property: VISITED, direction: 'desc' },
      { id: 's4', function: EXISTING_ORDER, direction: 'desc' },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(rowLabelled(canvasElement, 'Task')).toHaveTextContent(
      'Position nodes',
    );
    await expect(
      within(canvasElement).queryByText('Allow positioning'),
    ).not.toBeInTheDocument();
    const rules = sortRules(canvasElement, 'Sort by property');
    await expect(rules).toHaveLength(4);
    await expect(rules[0]).toHaveTextContent(
      'Personclose (attribute type: Boolean) (ascending)',
    );
    await expect(rules[1]).toHaveTextContent('Node type (in this order)');
    await expect(orderedItems(rules[1])).toEqual(['Place', 'Person']);
    await expect(rules[2]).toHaveTextContent(
      'Placevisited (attribute type: Boolean) (descending)',
    );
    await expect(rules[3]).toHaveTextContent(
      'Existing order (function) (descending)',
    );
  },
};

/**
 * A sort rule that puts the options of a categorical attribute in an order
 * the researcher chose prints the option labels in that order. A value that
 * is no longer an option prints as it is stored.
 */
export const SortByOrderOfValues: Story = {
  args: {
    sortOrder: [
      {
        id: 's1',
        type: PERSON,
        property: KIN,
        order: ['friend', 'neighbour', 'family'],
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const [rule] = sortRules(canvasElement, 'Sort by property');
    await expect(rule).toHaveTextContent(
      'Personkin (attribute type: Categorical) (in this order)',
    );
    await expect(orderedItems(rule)).toEqual(['Friend', 'neighbour', 'Family']);
  },
};

/**
 * A nomination task prints one row for each node type it nominates, and says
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
      'Nominate nodes',
    );
    await expect(
      rowLabelled(canvasElement, 'Allow positioning'),
    ).toHaveTextContent('Yes');
    const rows = within(canvasElement)
      .getAllByText('Nomination attribute')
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
      rowLabelled(canvasElement, 'Allow positioning'),
    ).toHaveTextContent('No');
    await expect(
      within(rowLabelled(canvasElement, 'Creates edge')).getByRole('link', {
        name: /Asks for advice/,
      }),
    ).toHaveAttribute('href', `#entity-${ADVICE}`);
    await expect(
      within(canvasElement).queryByText('Nomination attribute'),
    ).not.toBeInTheDocument();
  },
};

/**
 * A One to Many Dyad Census prompt on a directed edge type prints its focal
 * and listed node types, and which way each created edge points.
 */
export const OneToManyDyadCensusDirection: Story = {
  args: {
    text: { en: 'Who does this person ask for advice?' },
    stageType: 'OneToManyDyadCensus',
    createEdge: ADVICE,
    focalTypes: [PERSON],
    listedTypes: [PERSON],
    focalRole: 'target',
  },
  play: async ({ canvasElement }) => {
    await expect(
      rowLabelled(canvasElement, 'Focal node types'),
    ).toHaveTextContent('Person');
    await expect(
      rowLabelled(canvasElement, 'Listed node types'),
    ).toHaveTextContent('Person');
    await expect(
      rowLabelled(canvasElement, 'Edge direction'),
    ).toHaveTextContent('From the listed nodes to the focal node');
    await expect(
      within(canvasElement).queryByText('Repeated pairs'),
    ).not.toBeInTheDocument();
  },
};

/**
 * A prompt on an undirected edge type whose focal node type is also listed
 * has no direction to print. A pair of nodes can come up twice, so the prompt
 * says whether each pair is asked about once or twice.
 */
export const OneToManyDyadCensusRepeatedPairs: Story = {
  args: {
    text: { en: 'Which of these does this person know?' },
    stageType: 'OneToManyDyadCensus',
    createEdge: KNOWS,
    focalTypes: [PERSON],
    listedTypes: [PERSON, PLACE],
    removeAfterConsideration: true,
  },
  play: async ({ canvasElement }) => {
    await expect(
      rowLabelled(canvasElement, 'Repeated pairs'),
    ).toHaveTextContent(
      'Ask about each pair once. A node that has been shown is no longer listed.',
    );
    await expect(
      within(canvasElement).queryByText('Edge direction'),
    ).not.toBeInTheDocument();
  },
};

/**
 * A Dyad Census prompt on a directed edge type prints each pair of the
 * prompt's node types, with two questions about each pair of nodes: one for
 * each direction of the edge.
 */
export const DyadCensusPairs: Story = {
  args: {
    text: { en: 'Does the first person ask the second for advice?' },
    stageType: 'DyadCensus',
    nodeTypes: [PERSON, PLACE],
    createEdge: ADVICE,
  },
  play: async ({ canvasElement }) => {
    const items = within(
      rowLabelled(canvasElement, 'Pairs that the participant is asked about'),
    ).getAllByRole('listitem');
    await expect(items.map((item) => item.textContent)).toEqual([
      'PersonPersonTwo questions about each pair, one for each direction',
      'PersonPlaceTwo questions about each pair, one for each direction',
      'PlacePlaceTwo questions about each pair, one for each direction',
    ]);
  },
};
