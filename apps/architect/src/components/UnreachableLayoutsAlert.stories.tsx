import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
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

import UnreachableLayoutsAlert from './UnreachableLayoutsAlert';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const CLOSENESS = testVariableId('closeness-layout');
const SEATING = testVariableId('seating-layout');

const label = (en: string) => ({ en });

// A Sociogram places people in Closeness. The Narrative shows people and
// venues in Closeness and in Seating, so no stage places venues in Closeness
// and no stage places anyone in Seating.
const protocol: CurrentProtocol = {
  name: 'Layouts',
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
    layouts: {
      [CLOSENESS]: { name: 'Closeness' },
      [SEATING]: { name: 'Seating' },
    },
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
          text: label('Place them'),
        },
      ],
    },
    {
      id: testId('narrative'),
      type: 'Narrative',
      label: 'Tell us about them',
      subject: { entity: 'node', types: [PERSON, VENUE] },
      background: { concentricCircles: 4 },
      presets: [
        {
          id: testId('closeness-preset'),
          label: label('Closeness'),
          layout: CLOSENESS,
        },
        {
          id: testId('seating-preset'),
          label: label('Seating'),
          layout: SEATING,
        },
      ],
    },
  ],
};

// The same protocol with the Narrative showing only people in Closeness.
const reachableProtocol: CurrentProtocol = {
  ...protocol,
  stages: protocol.stages.map((stage) =>
    stage.type === 'Narrative'
      ? {
          ...stage,
          subject: { entity: 'node', types: [PERSON] },
          presets: stage.presets.slice(0, 1),
        }
      : stage,
  ),
};

const createStoryStore = (source: CurrentProtocol) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(structuredClone(source)));
  return store;
};

const meta = {
  title: 'Components/UnreachableLayoutsAlert',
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
  decorators: [
    (Story) => (
      <Provider store={createStoryStore(protocol)}>
        <div className="max-w-3xl">
          <Story />
        </div>
      </Provider>
    ),
  ],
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
  decorators: [
    (Story) => (
      <Provider store={createStoryStore(reachableProtocol)}>
        <div className="max-w-3xl" data-testid="alert-container">
          <Story />
        </div>
      </Provider>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('alert-container'),
    ).toBeEmptyDOMElement();
  },
};
