import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  NodeTypeChoice,
  type NodeTypeChoiceSource,
} from './NodeTypeChoice.tsx';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');

const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person' }),
    [PLACE]: nodeTypeFixture({ name: 'Place', color: 'node-color-seq-2' }),
  },
  edge: {
    [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' },
  },
};

const STAGE_NAMES: Readonly<Record<string, string>> = {
  'who-knows-whom': 'Who knows whom',
  'family-and-friends': 'Family and friends',
};

/** Two Sociogram stages that connect Person nodes with Knows edges. */
const CONNECTING: NodeTypeChoiceSource = {
  codebook: CODEBOOK,
  stages: Object.keys(STAGE_NAMES).map((id) => ({
    id,
    type: 'Sociogram',
    subject: { entity: 'node', types: [PERSON] },
    prompts: [{ id: `${id}-prompt`, edges: { create: KNOWS } }],
  })),
  stageName: (stageId) => STAGE_NAMES[stageId] ?? stageId,
};

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Node type choice',
  component: NodeTypeChoice,
  parameters: {
    docs: {
      description: {
        component:
          'The first step of a label pill for one end of an edge, whose node can be of any type: the node types whose label can be edited, each with the stages that connect its nodes with the edge type, or every node type where no stage does. The wording popover of the translation table asks it, and the dialog of the label offers the same node types.',
      },
    },
  },
  args: {
    end: 'first',
    edgeType: KNOWS,
    source: CONNECTING,
    onChoose: fn(),
    onRemove: fn(),
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NodeTypeChoice>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Where stages connect nodes with the edge type, only their node types are
 * offered, each with the stages that connect them.
 */
export const ConnectedByStages: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('heading', {
        name: 'Which node type’s label do you want to edit?',
      }),
    ).toBeVisible();
    const choices = canvas
      .getAllByRole('button')
      .filter((button) => button.closest('li') !== null);
    await expect(choices).toHaveLength(1);
    const [person] = choices;
    if (person === undefined) throw new Error('Person is not offered.');
    await expect(person).toHaveTextContent(
      'Connected by Knows edges on the stages "Who knows whom" and "Family and friends"',
    );
    await userEvent.click(person);
    await expect(args.onChoose).toHaveBeenCalledWith(PERSON);
  },
};

/** Where no stage connects nodes with the edge type, every node type is offered. */
export const NoConnectingStage: Story = {
  args: {
    end: 'second',
    source: { ...CONNECTING, stages: [] },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/The second node of a Knows edge/),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: /^Place/ }));
    await expect(args.onChoose).toHaveBeenCalledWith(PLACE);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove from this wording' }),
    );
    await expect(args.onRemove).toHaveBeenCalledOnce();
  },
};
