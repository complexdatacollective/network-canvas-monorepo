import type { Meta, StoryObj } from '@storybook/react-vite';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { expect, within } from 'storybook/test';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import Variables from './Variables';

const LONG_NAME =
  'participant_neighbourhood_social_support_contact_frequency_last_twelve_months';

const PERSON = testTypeId('person');
const LONG_NAME_ID = testVariableId('long-name');
const SHORT_NAME_ID = testVariableId('short-name');

const createStoryStore = () =>
  createStore(() => ({
    activeProtocol: {
      present: {
        stages: [],
        codebook: {
          node: {
            [PERSON]: withDefaultNodeLabel({
              variables: {
                [LONG_NAME_ID]: { name: LONG_NAME, type: 'text' },
                [SHORT_NAME_ID]: { name: 'age', type: 'number' },
              },
            }),
          },
          edge: {},
          ego: { variables: {} },
        },
      },
    },
  }));

const variables = [
  {
    id: LONG_NAME_ID,
    name: LONG_NAME,
    component: 'Text',
    inUse: true,
    usage: [{ id: 'stage-1', label: 'Roster' }],
    usageString: 'Roster',
  },
  {
    id: SHORT_NAME_ID,
    name: 'age',
    component: 'Number',
    inUse: false,
    usage: [],
  },
];

const meta = {
  title: 'Components/Codebook/Variables',
  component: Variables,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <Provider store={createStoryStore()}>
        <div className="w-[48rem]">
          <Story />
        </div>
      </Provider>
    ),
  ],
  args: { entity: 'node' as const, type: PERSON, variables },
} satisfies Meta<typeof Variables>;

/** The orbiting border marks a picker's held value; a table row holds none. */
export const StaticNameBorder: Story = {
  play: async ({ canvasElement }) => {
    const pill = within(canvasElement).getByRole('button', {
      name: `Edit attribute name: ${LONG_NAME}`,
    });
    await expect(getComputedStyle(pill).backgroundImage).not.toContain(
      'conic-gradient',
    );
  },
};

export default meta;

type Story = StoryObj<typeof meta>;

const horizontalScrollPortOf = (element: HTMLElement) => {
  for (
    let ancestor = element.parentElement;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const { overflowX } = getComputedStyle(ancestor);
    if (overflowX === 'auto' || overflowX === 'scroll') return ancestor;
  }
  throw new Error('The table has no horizontal scroll port.');
};

export const LongAttributeName: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scrollPort = horizontalScrollPortOf(canvas.getByRole('table'));

    expect(scrollPort.scrollWidth).toBeLessThanOrEqual(
      scrollPort.clientWidth + 1,
    );

    const label = canvas.getByText(LONG_NAME);
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);

    const portRight = scrollPort.getBoundingClientRect().right;
    const rowButtons = canvas.getAllByRole('button', {
      name: /Delete attribute|In use — cannot be deleted/,
    });
    expect(rowButtons).toHaveLength(variables.length);
    for (const button of rowButtons) {
      expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
        portRight + 1,
      );
    }

    expect(
      canvas.getByRole('button', { name: `Edit attribute name: ${LONG_NAME}` }),
    ).toBeVisible();
  },
};
