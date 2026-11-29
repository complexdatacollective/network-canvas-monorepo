import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { expect, within } from 'storybook/test';

import { testTypeId } from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';

import EntityType from './EntityType';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const ADVICE = testTypeId('advice');
const KNOWS = testTypeId('knows');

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
        shape: { default: 'circle' },
      },
      [VENUE]: {
        name: 'Venue',
        color: 'node-color-seq-2',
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
  },
  stages: [],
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
          <div className="max-w-3xl">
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

/** A directed edge type lists each allowed connection from source to target. */
export const DirectedEdgeTypeWithAllowedConnections: Story = {
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Direction')).toHaveTextContent(
      'Directed',
    );
    const connections = within(
      definitionOf(canvasElement, 'Allowed connections'),
    ).getAllByRole('listitem');
    await expect(connections.map((item) => item.textContent)).toEqual([
      'Person to Person',
      'Person to Venue',
    ]);
  },
};

/** An undirected edge type with no rules may connect any two node types. */
export const UndirectedEdgeTypeWithoutRules: Story = {
  args: { type: KNOWS },
  play: async ({ canvasElement }) => {
    await expect(definitionOf(canvasElement, 'Direction')).toHaveTextContent(
      'Undirected',
    );
    await expect(
      definitionOf(canvasElement, 'Allowed connections'),
    ).toHaveTextContent('Any two node types');
  },
};

/** A node type has no Direction or Allowed connections rows. */
export const NodeTypeHasNoConnections: Story = {
  args: { entity: 'node', type: PERSON },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', { name: 'Person node type' }),
    ).toBeVisible();
    await expect(canvas.queryByText('Direction')).not.toBeInTheDocument();
    await expect(
      canvas.queryByText('Allowed connections'),
    ).not.toBeInTheDocument();
  },
};
