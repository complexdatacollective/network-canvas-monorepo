import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  asEntityAttributeReference,
  type CurrentProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import Layouts from './Layouts';
import SummaryContext from './SummaryContext';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const CLOSENESS = testVariableId('closeness-layout');
const SEATING = testVariableId('seating-layout');
const CHECKED_BY_A_RULE = testVariableId('checked-layout');
const UNUSED = testVariableId('unused-layout');

const label = (en: string) => ({ en });

// A Sociogram places people and venues in Closeness and checks Checked in its
// filter; a Narrative shows Closeness and Seating; nothing uses Unused.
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
      [CHECKED_BY_A_RULE]: { name: 'Checked' },
      [UNUSED]: { name: 'Unused' },
    },
  },
  stages: [
    {
      id: testId('sociogram'),
      type: 'Sociogram',
      label: 'Place your contacts',
      subject: { entity: 'node', types: [PERSON, VENUE] },
      layout: CLOSENESS,
      background: { concentricCircles: 4, skewedTowardCenter: true },
      prompts: [
        {
          id: testId('sociogram-prompt'),
          text: label('Place them'),
        },
      ],
      filter: {
        join: 'OR',
        rules: [
          {
            type: 'node',
            id: testId('checked-rule'),
            options: {
              type: PERSON,
              attribute: asEntityAttributeReference(CHECKED_BY_A_RULE),
              operator: 'EXISTS',
            },
          },
        ],
      },
    },
    {
      id: testId('narrative'),
      type: 'Narrative',
      label: 'Tell us about them',
      subject: { entity: 'node', types: [PERSON] },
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

const meta = {
  title: 'Protocol Summary/Layouts',
  component: Layouts,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: true } },
  decorators: [
    (Story) => (
      <SummaryContext.Provider
        value={{ protocol, protocolName: 'Layouts', index: [] }}
      >
        <QueryClientProvider client={new QueryClient()}>
          <Story />
        </QueryClientProvider>
      </SummaryContext.Provider>
    ),
  ],
} satisfies Meta<typeof Layouts>;

export default meta;

type Story = StoryObj<typeof meta>;

const layoutSection = (canvasElement: HTMLElement, name: string) => {
  const heading = within(canvasElement).getByRole('heading', {
    level: 2,
    name,
  });
  const section = heading.parentElement;
  if (!section) throw new Error(`The layout "${name}" has no section.`);
  return within(section);
};

const row = (
  section: ReturnType<typeof layoutSection>,
  rowLabel: string,
): HTMLElement => {
  const found = section.getByText(rowLabel).closest('tr');
  if (!found) throw new Error(`There is no "${rowLabel}" row.`);
  return found;
};

/**
 * The layouts page: each layout with the stages that place nodes in it, show
 * its positions or name it in a rule, and the node types placed in it.
 */
export const LayoutsPage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', { level: 1, name: 'Layouts' }),
    ).toBeVisible();

    const closeness = layoutSection(canvasElement, 'Closeness');
    await expect(row(closeness, 'Created on')).toHaveTextContent(
      'Place your contacts',
    );
    await expect(row(closeness, 'Shown on')).toHaveTextContent(
      'Tell us about them',
    );
    const nodeTypes = within(row(closeness, 'Applied to')).getAllByRole('link');
    await expect(nodeTypes.map((link) => link.textContent)).toEqual([
      'Person',
      'Venue',
    ]);
    await expect(nodeTypes[0]).toHaveAttribute('href', `#entity-${PERSON}`);

    const seating = layoutSection(canvasElement, 'Seating');
    await expect(row(seating, 'Shown on')).toHaveTextContent(
      'Tell us about them',
    );
    await expect(seating.queryByText('Created on')).not.toBeInTheDocument();
    await expect(seating.queryByText('Applied to')).not.toBeInTheDocument();

    const checked = layoutSection(canvasElement, 'Checked');
    await expect(row(checked, 'Named in rules on')).toHaveTextContent(
      'Place your contacts',
    );

    const unused = layoutSection(canvasElement, 'Unused');
    await expect(unused.getByText('Not in use')).toBeVisible();
    await expect(unused.queryByRole('table')).not.toBeInTheDocument();
  },
};
