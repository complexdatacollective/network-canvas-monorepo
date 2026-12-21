import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import SummaryContext, { type IndexEntry } from '../SummaryContext';
import Presets from './Presets';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const CLOSE = testVariableId('close');
const VISITED = testVariableId('visited');
const CLOSENESS = testVariableId('closeness-layout');
const MISSING_LAYOUT = testVariableId('missing-layout');

const protocol: CurrentProtocol = {
  name: 'Narrative',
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
        variables: { [CLOSE]: { name: 'close', type: 'boolean' } },
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'square' },
        variables: { [VISITED]: { name: 'visited', type: 'boolean' } },
      },
    },
    layouts: { [CLOSENESS]: { name: 'Closeness' } },
  },
  stages: [],
};

const index: IndexEntry[] = [
  { id: CLOSE, name: 'close', type: 'boolean', stages: [], hits: [] },
  { id: VISITED, name: 'visited', type: 'boolean', stages: [], hits: [] },
];

const meta = {
  title: 'Protocol Summary/Stage/Presets',
  component: Presets,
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
  args: {
    nodeTypes: [PERSON, PLACE],
    presets: [
      {
        id: 'closeness-preset',
        label: { en: 'Closeness' },
        layout: CLOSENESS,
        highlight: [
          {
            id: 'important',
            label: { en: 'Important to you' },
            attributes: [
              { id: 'person-close', type: PERSON, variable: CLOSE },
              { id: 'place-visited', type: PLACE, variable: VISITED },
            ],
          },
        ],
      },
      {
        id: 'missing-preset',
        label: { en: 'Removed layout' },
        layout: MISSING_LAYOUT,
      },
    ],
  },
} satisfies Meta<typeof Presets>;

export default meta;

type Story = StoryObj<typeof meta>;

const presetSection = (canvasElement: HTMLElement, name: string) => {
  const section = within(canvasElement)
    .getByRole('heading', { name })
    .closest('div');
  if (!section) throw new Error(`The preset "${name}" has no section.`);
  return section;
};

const rowValue = (section: HTMLElement, rowLabel: string) => {
  const row = within(section).getByText(rowLabel).closest('tr');
  if (!row) throw new Error(`There is no "${rowLabel}" row.`);
  const [, value] = within(row).getAllByRole('cell');
  if (!value) throw new Error(`The "${rowLabel}" row has no value.`);
  return value;
};

/**
 * Presets of a Narrative that shows two node types: each prints its layout by
 * name, and each highlight attribute beside its node type.
 */
export const SeveralNodeTypes: Story = {
  play: async ({ canvasElement }) => {
    const closeness = presetSection(canvasElement, 'Closeness');
    await expect(rowValue(closeness, 'Layout')).toHaveTextContent('Closeness');
    const attributes = within(
      rowValue(closeness, 'Highlight attributes'),
    ).getAllByRole('listitem');
    await expect(attributes[0]).toHaveTextContent('Important to you');
    await expect(attributes.slice(1).map((item) => item.textContent)).toEqual([
      'Personclose (attribute type: Boolean)',
      'Placevisited (attribute type: Boolean)',
    ]);

    // A layout the codebook no longer has is printed by its id.
    await expect(
      rowValue(presetSection(canvasElement, 'Removed layout'), 'Layout'),
    ).toHaveTextContent(MISSING_LAYOUT);
  },
};

/** On a stage with one node type, the type is not printed again. */
export const OneNodeType: Story = {
  args: { nodeTypes: [PERSON] },
  play: async ({ canvasElement }) => {
    const closeness = presetSection(canvasElement, 'Closeness');
    const attributes = within(
      rowValue(closeness, 'Highlight attributes'),
    ).getAllByRole('listitem');
    await expect(attributes.slice(1).map((item) => item.textContent)).toEqual([
      'close (attribute type: Boolean)',
      'visited (attribute type: Boolean)',
    ]);
  },
};
