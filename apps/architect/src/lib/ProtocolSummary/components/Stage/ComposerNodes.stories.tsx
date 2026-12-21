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
import ComposerNodes from './ComposerNodes';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NICKNAME = testVariableId('nickname');
const PLACE_NAME = testVariableId('place-name');
const OPENING_HOURS = testVariableId('opening-hours');

const protocol: CurrentProtocol = {
  name: 'Network Composer',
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
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'square' },
      },
    },
  },
  stages: [],
};

const index: IndexEntry[] = [
  { id: NICKNAME, name: 'nickname', type: 'text', stages: [], hits: [] },
  { id: PLACE_NAME, name: 'place_name', type: 'text', stages: [], hits: [] },
  {
    id: OPENING_HOURS,
    name: 'opening_hours',
    type: 'text',
    stages: [],
    hits: [],
  },
];

const meta = {
  title: 'Protocol Summary/Stage/ComposerNodes',
  component: ComposerNodes,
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
    nodes: [
      {
        id: 'person-entry',
        subject: { entity: 'node', type: PERSON },
        label: { en: 'Add a friend' },
        quickAdd: NICKNAME,
      },
      {
        id: 'place-entry',
        subject: { entity: 'node', type: PLACE },
        label: { en: 'Add a place' },
        quickAdd: PLACE_NAME,
        form: { fields: [{ variable: OPENING_HOURS }] },
      },
    ],
  },
} satisfies Meta<typeof ComposerNodes>;

export default meta;

type Story = StoryObj<typeof meta>;

const cellsOf = (canvasElement: HTMLElement, addButtonLabel: string) => {
  const row = within(canvasElement).getByRole('row', {
    name: new RegExp(addButtonLabel),
  });
  return within(row).getAllByRole('cell');
};

/**
 * Two node types the interviewer can add, each with the words on its add
 * button, its quick-add attribute and the attributes its form sets.
 */
export const TwoNodeEntries: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('heading', { name: 'Node types' }),
    ).toBeVisible();

    const [friendType, , friendQuickAdd, friendForm] = cellsOf(
      canvasElement,
      'Add a friend',
    );
    await expect(friendType).toHaveTextContent('Person');
    await expect(friendQuickAdd).toHaveTextContent('nickname');
    await expect(friendForm?.textContent).toBe('');

    const [placeType, , placeQuickAdd, placeForm] = cellsOf(
      canvasElement,
      'Add a place',
    );
    await expect(placeType).toHaveTextContent('Place');
    await expect(placeQuickAdd).toHaveTextContent('place_name');
    await expect(placeForm).toHaveTextContent('opening_hours');
  },
};

/** A stage with no node entries prints no section. */
export const NoNodeEntries: Story = {
  args: { nodes: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).queryByRole('heading', { name: 'Node types' }),
    ).not.toBeInTheDocument();
  },
};
