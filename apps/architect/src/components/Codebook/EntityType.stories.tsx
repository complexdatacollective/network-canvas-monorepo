import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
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
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';

import EntityType from './EntityType';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const ADVICE = testTypeId('advice');
const KNOWS = testTypeId('knows');
const VISITS = testTypeId('visits');
const CLOSENESS = testVariableId('closeness-layout');
const SOCIOGRAM = testId('sociogram');

const protocol: CurrentProtocol = {
  name: 'Edge types',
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
      [VISITS]: {
        name: 'Visits',
        color: 'edge-color-seq-3',
        endpointRules: [{ sourceType: PERSON, targetType: VENUE }],
      },
    },
    layouts: { [CLOSENESS]: { name: 'Closeness' } },
  },
  stages: [
    {
      id: SOCIOGRAM,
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

const createStoryStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(structuredClone(protocol)));
  return store;
};

const meta = {
  title: 'Components/Codebook/EntityType',
  component: EntityType,
  parameters: { layout: 'padded' },
  args: { entity: 'edge', type: ADVICE, usage: [] },
  decorators: [
    (Story) => (
      <Provider store={createStoryStore()}>
        <QueryClientProvider client={new QueryClient()}>
          {/* As wide as the Codebook page. */}
          <div className="max-w-6xl">
            <Story />
          </div>
        </QueryClientProvider>
      </Provider>
    ),
  ],
} satisfies Meta<typeof EntityType>;

export default meta;

type Story = StoryObj<typeof meta>;

const definitionOf = (canvasElement: HTMLElement, term: string) => {
  const definition = within(canvasElement).getByText(term, {
    selector: 'dt',
  }).nextElementSibling;
  if (!(definition instanceof HTMLElement)) {
    throw new Error(`"${term}" has no definition.`);
  }
  return definition;
};

/**
 * The sentences that screen readers read for an edge type's allowed
 * connections. The page shows each one as two node type badges joined by an
 * arrow or a line, which screen readers skip.
 */
const spokenConnections = (canvasElement: HTMLElement) =>
  within(definitionOf(canvasElement, 'Allowed connections'))
    .getAllByText(/^(.+ to .+|between .+ and .+)$/)
    .map((sentence) => sentence.textContent);

const usage = [
  { id: testId('edge-creation'), label: 'Sociogram Edge Creation' },
  { id: testId('nomination'), label: 'Sociogram Attribute Nomination' },
  { id: testId('narrative'), label: 'Narrative Interface' },
];

/** A directed edge type lists each allowed connection from source to target. */
export const DirectedEdgeTypeWithAllowedConnections: Story = {
  args: { usage: usage.slice(0, 1) },
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Direction')).toHaveTextContent(
      'Directed',
    );
    await expect(spokenConnections(canvasElement)).toEqual([
      'Person to Person',
      'Person to Venue',
    ]);
  },
};

/** An undirected edge type with no rules may connect any two node types. */
export const UndirectedEdgeTypeWithoutRules: Story = {
  args: { type: KNOWS, usage },
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Used in')).toHaveTextContent(
      'Sociogram Edge Creation',
    );
    await expect(definitionOf(canvasElement, 'Direction')).toHaveTextContent(
      'Undirected',
    );
    await expect(
      definitionOf(canvasElement, 'Allowed connections'),
    ).toHaveTextContent('Any two node types');
  },
};

/** An undirected edge type with one rule reads "between" the two types. */
export const UndirectedEdgeTypeWithOneRule: Story = {
  args: { type: VISITS, usage: usage.slice(2) },
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Direction')).toHaveTextContent(
      'Undirected',
    );
    await expect(spokenConnections(canvasElement)).toEqual([
      'between Person and Venue',
    ]);
  },
};

/** A node type lists its layouts and has no Direction or Allowed connections rows. */
export const NodeTypeWithLayouts: Story = {
  args: {
    entity: 'node',
    type: PERSON,
    usage: [{ id: SOCIOGRAM, label: 'Place your contacts' }],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', { name: 'Person node type' }),
    ).toBeVisible();
    await expect(
      within(definitionOf(canvasElement, 'Layouts')).getByRole('link', {
        name: 'Closeness',
      }),
    ).toBeVisible();
    await expect(canvas.queryByText('Direction')).not.toBeInTheDocument();
    await expect(
      canvas.queryByText('Allowed connections'),
    ).not.toBeInTheDocument();
  },
};

/** A type that no stage uses says so where its stages would be listed. */
export const UnusedType: Story = {
  args: { entity: 'node', type: VENUE, inUse: false },
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Used in')).toHaveTextContent(
      'not in use',
    );
  },
};
