import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Provider } from 'react-redux';
import { expect, within } from 'storybook/test';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import Pair from './Pair';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');

const person = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: PERSON,
  [entityAttributesProperty]: { [NAME]: name },
});

const ada = person('ada', 'Ada');
const grace = person('grace', 'Grace');

const protocol = {
  id: 'pair-protocol',
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [NAME]: { name: 'name', type: 'text' } },
      },
    },
  },
  stages: [
    {
      id: 'census',
      type: 'DyadCensus',
      label: { en: 'Census' },
      subject: { entity: 'node', types: [PERSON] },
      prompts: [{ id: 'prompt', text: { en: 'Do they know each other?' } }],
    },
  ],
  assets: [],
};

const session = {
  id: 'pair-session',
  currentStep: 0,
  promptIndex: 0,
  network: {
    nodes: [ada, grace],
    edges: [],
    ego: { [entityAttributesProperty]: {} },
  },
};

const ui = { encryptionKeyId: null, showPassphrasePrompter: false };

const store = configureStore({
  reducer: {
    session: (state: typeof session = session) => state,
    protocol: (state: typeof protocol = protocol) => state,
    ui: (state: typeof ui = ui) => state,
  },
});

const meta: Meta<typeof Pair> = {
  title: 'Components/Pair',
  component: Pair,
  decorators: [
    (Story) => (
      <Provider store={store}>
        <div className="flex w-full max-w-3xl items-center justify-center p-8">
          <Story />
        </div>
      </Provider>
    ),
  ],
  args: {
    fromNode: ada,
    toNode: grace,
    edgeColor: 'edge-color-seq-1',
    hasEdge: false,
    labelId: 'pair-label',
  },
};

export default meta;
type Story = StoryObj<typeof Pair>;

/** An undirected pair: a line with no arrowhead, named as a list. */
export const Undirected: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Ada and Grace'),
    ).toBeInTheDocument();
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toBeNull();
  },
};

/**
 * A directed pair asks about a connection from the first node to the second,
 * shown by an arrowhead at the second, faded until the connection exists.
 */
export const Directed: Story = {
  args: { direction: 'forward' },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('From Ada to Grace'),
    ).toBeInTheDocument();
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toHaveClass('opacity-50');
  },
};

export const DirectedWithEdge: Story = {
  args: { direction: 'forward', hasEdge: true },
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelector('[data-pair-arrowhead]'),
    ).toHaveClass('opacity-100');
  },
};
