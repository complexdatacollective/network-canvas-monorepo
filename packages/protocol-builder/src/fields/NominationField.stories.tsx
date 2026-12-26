import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../testing/protocolFixture.ts';
import NominationField from './NominationField.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY = fixtureTypeId('node', 'family member');
const HIGHLIGHTED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'highlighted',
);

const REQUIRED =
  'Choose a Boolean attribute for each node type that has nomination turned on.';

const NOMINATES_PEOPLE = [
  { id: testId('nominate-person'), type: PERSON, variable: HIGHLIGHTED },
];

const meta = {
  title: 'Protocol Builder/Fields/Nomination',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The node types that a Sociogram prompt lets participants nominate, and the Boolean attribute that records the nomination for each type. Each node type that the stage shows is a row with a switch. A type that is switched on needs an attribute, which can be chosen or created in the row. The value is the prompt’s saved `highlight` list. On a stage that shows one node type, a prompt with no entries opens with that type switched on.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Nomination configuration',
    children: (
      <NominationField
        name="nomination"
        label="Node types"
        hint="Turn on each node type that participants can nominate, and choose the Boolean attribute that records the nomination."
        nodeTypes={[PERSON, FAMILY]}
        committed={NOMINATES_PEOPLE}
      />
    ),
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A stage that shows two node types, with a prompt that nominates people.
 * Turning a type on shows its attribute picker, and turning it off again
 * removes the picker.
 */
export const SeveralNodeTypes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('switch', {
        name: 'Nominate nodes of type person',
      }),
    ).toBeChecked();
    await expect(
      canvas.getByText('Boolean attribute for person'),
    ).toBeVisible();

    const family = canvas.getByRole('switch', {
      name: 'Nominate nodes of type family member',
    });
    await expect(family).not.toBeChecked();
    await expect(
      canvas.queryByText('Boolean attribute for family member'),
    ).toBeNull();

    await userEvent.click(family);
    await expect(family).toBeChecked();
    await expect(
      await canvas.findByText('Boolean attribute for family member'),
    ).toBeVisible();

    await userEvent.click(family);
    await waitFor(async () => {
      await expect(
        canvas.queryByText('Boolean attribute for family member'),
      ).toBeNull();
    });
  },
};

/**
 * A node type switched on without an attribute is refused when the stage is
 * saved.
 */
export const AnAttributeThatMustBeChosen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('switch', {
        name: 'Nominate nodes of type family member',
      }),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await expect(await canvas.findByText(REQUIRED)).toBeInTheDocument();
    await expect(
      canvas.getByRole('group', { name: 'Node types' }),
    ).toBeInTheDocument();
  },
};

/** A stage that shows one node type opens a new prompt with that type on. */
export const OneNodeType: Story = {
  args: {
    children: (
      <NominationField
        name="nomination"
        label="Node types"
        nodeTypes={[PERSON]}
        committed={undefined}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('switch', {
        name: 'Nominate nodes of type person',
      }),
    ).toBeChecked();
    await expect(
      canvas.getByText('Boolean attribute for person'),
    ).toBeVisible();
  },
};

/** Held elsewhere: the switches cannot be changed. */
export const ASpectator: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const family = await canvas.findByRole('switch', {
      name: 'Nominate nodes of type family member',
    });
    await userEvent.click(family);
    await expect(family).not.toBeChecked();
  },
};
