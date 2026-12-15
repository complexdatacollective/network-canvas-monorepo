import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import {
  NODE_TYPES_FIELD,
  nodeTypesOf,
} from '../editors/dyad-census/sections/censusNodeTypes.ts';
import { useEntityTypeNames } from '../editors/one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import { fixtureStageId, fixtureTypeId } from '../testing/protocolFixture.ts';
import CensusNodeTypesField from './CensusNodeTypesField.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
const CANNOT_CONNECT_ANY =
  'The “lives_with” edge type does not allow connections to or from this node type.';

/**
 * The node types of one prompt, as the prompt dialog of a Dyad Census
 * mounts them: the types ticked now decide which other types the edge type
 * can still connect.
 */
function TheNodeTypes({
  edgeType,
  initial,
}: Readonly<{ edgeType?: string; initial: readonly string[] }>) {
  const names = useEntityTypeNames();
  const item = { [NODE_TYPES_FIELD]: [...initial] };
  const values = useFormValue([NODE_TYPES_FIELD]);
  return (
    <CensusNodeTypesField
      item={item}
      edgeType={edgeType}
      chosen={nodeTypesOf(values.nodeTypes ?? item[NODE_TYPES_FIELD])}
      names={names}
    />
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Census node types',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The node types that a Dyad Census or Tie-Strength Census prompt asks about, ticked from every node type in the codebook. The participant is asked about each pair of nodes of the ticked types. Once an edge type is chosen, a node type that it cannot connect is shown faded and cannot be ticked, and the reason is shown in a popup over it. A ticked type can always be unticked.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('dyad-census-1'),
    sectionTitle: 'Edges created by this prompt',
    children: <TheNodeTypes edgeType={KNOWS} initial={[PERSON]} />,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An edge type that connects any two node types leaves every type free. */
export const AnyTwoNodeTypes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const person = await canvas.findByRole('checkbox', { name: 'person' });
    const family = canvas.getByRole('checkbox', { name: 'family member' });
    await expect(person).toBeChecked();
    await expect(family).toBeEnabled();

    await userEvent.click(family);
    await expect(family).toBeChecked();
  },
};

/** Before an edge type is chosen, nothing is ticked and every type is free. */
export const BeforeAnEdgeTypeIsChosen: Story = {
  args: { children: <TheNodeTypes initial={[]} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('checkbox', { name: 'person' }),
    ).not.toBeChecked();
    await expect(
      canvas.getByRole('checkbox', { name: 'family member' }),
    ).toBeEnabled();
  },
};

/**
 * An edge type whose allowed connections never include a node type: that
 * type is faded and cannot be ticked, and the reason is shown in a popup over
 * it.
 */
export const ATypeTheEdgeTypeCannotConnect: Story = {
  args: { children: <TheNodeTypes edgeType={LIVES_WITH} initial={[]} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const person = await canvas.findByRole('checkbox', { name: 'person' });
    await expect(person).toHaveAttribute('aria-disabled', 'true');
    await expect(person).toHaveAccessibleDescription(CANNOT_CONNECT_ANY);

    await userEvent.hover(person);
    await awaitPassiveEffects();
    const popup = await screen.findByRole('dialog', {
      name: 'This node type is not available here',
    });
    await waitFor(() => expect(popup).toBeVisible());
    await expect(popup).toHaveTextContent(CANNOT_CONNECT_ANY);
    await expect(within(popup).queryByRole('button')).toBeNull();
    await userEvent.unhover(person);

    await userEvent.click(person);
    await expect(person).not.toBeChecked();
    await expect(
      canvas.getByRole('checkbox', { name: 'family member' }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

/**
 * A type that is already ticked stays free to untick, even when the edge
 * type cannot connect it, so the researcher can correct the prompt.
 */
export const ATickedTypeTheEdgeTypeCannotConnect: Story = {
  args: {
    children: <TheNodeTypes edgeType={LIVES_WITH} initial={[PERSON]} />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const person = await canvas.findByRole('checkbox', { name: 'person' });
    await expect(person).toBeChecked();
    await expect(person).not.toHaveAttribute('aria-disabled');
    await expect(person).toHaveAccessibleDescription(CANNOT_CONNECT_ANY);
    await userEvent.click(person);
    await expect(person).not.toBeChecked();
    await expect(person).toHaveAttribute('aria-disabled', 'true');
  },
};

/** Held elsewhere: the types can be read, and none can be ticked. */
export const ASpectator: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
  },
};
