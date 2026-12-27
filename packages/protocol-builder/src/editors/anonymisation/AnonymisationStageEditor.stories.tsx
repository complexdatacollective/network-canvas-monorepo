import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import StageEditor from '../../StageEditor.tsx';
import {
  loadFixtureStage,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { anonymisationStageEditor } from './AnonymisationStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const RELATIONSHIP_TO_EGO = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);

const meta = {
  title: 'Protocol Builder/Stage editors/Anonymisation',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('anonymisation-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={anonymisationStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The stage that asks a participant for the passphrase protecting their answers: what they are told before choosing one, whether it has to meet any requirements, and which attributes it protects. The last of those is not a property of this stage — `encrypted` belongs to a codebook attribute — so ticking a box there commits a codebook change on its own rather than waiting for this stage to be saved.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Renaming a stage and saving it: the whole editor, end to end. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Stage name' }),
      ' (revised)',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Anonymisation (revised)”.');
    });
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent('"label": "Anonymisation (revised)"');
  },
};

/**
 * Encryption protects text only, and the offer is read from the codebook.
 *
 * The one part of this editor that is not a stage field at all, so the story
 * proves the codebook reached it: each node type is asked separately, and a
 * number or a boolean is never offered — encrypting one would store it in the
 * clear while telling the researcher otherwise.
 */
export const ChoosingWhatIsProtected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // Each type has a switch of its own, and one protecting nothing yet stands
    // off: saying this type is protected at all is the first decision.
    await userEvent.click(
      await canvas.findByRole('switch', { name: 'person' }),
    );

    const group = await canvas.findByRole('group', {
      name: 'Encrypted attributes for person',
    });
    await expect(
      within(group).getByRole('checkbox', { name: 'name' }),
    ).toBeInTheDocument();
    await expect(
      within(group).queryByRole('checkbox', { name: 'age' }),
    ).toBeNull();
  },
};

const ANONYMISATION = loadFixtureStage('anonymisation-1');

/**
 * An attribute whose answers a rule compares cannot be protected.
 *
 * Rules are checked without the participant's passphrase, so a rule comparing
 * an encrypted attribute would only ever compare its encrypted text, and the
 * schema refuses one. The tick is refused before anything is written, and the
 * notice names the stage whose rule compares it — here this stage's own skip
 * logic, so the rule is on the same page as the refusal.
 */
export const AttributeARuleReads: Story = {
  args: {
    stage: {
      type: ANONYMISATION.type,
      fields: {
        ...ANONYMISATION.fields,
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                id: testId('rule-1'),
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: NAME,
                  operator: 'EXACTLY',
                  value: 'Ada',
                },
              },
            ],
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('switch', { name: 'person' }),
    );
    const group = await canvas.findByRole('group', {
      name: 'Encrypted attributes for person',
    });
    const name = within(group).getByRole('checkbox', { name: 'name' });
    await userEvent.click(name);

    await expect(
      await canvas.findByText(
        '"name" cannot be encrypted while a rule in "Anonymisation" uses its answers. Rules are applied without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule or change it. A rule that only checks whether the attribute is answered can stay.',
      ),
    ).toBeInTheDocument();
    await expect(name).not.toBeChecked();
  },
};

/**
 * An attribute a rule only asks about can still be protected.
 *
 * Whether an attribute was answered survives encryption — an answer becomes
 * another string, and no answer stays no answer — so a rule asking only that
 * keeps working, and the tick goes through.
 */
export const AttributeARuleAsksAbout: Story = {
  args: {
    stage: {
      type: ANONYMISATION.type,
      fields: {
        ...ANONYMISATION.fields,
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                id: testId('rule-1'),
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: RELATIONSHIP_TO_EGO,
                  operator: 'NOT_EXISTS',
                },
              },
            ],
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('switch', { name: 'person' }),
    );
    const group = await canvas.findByRole('group', {
      name: 'Encrypted attributes for person',
    });
    const relationship = within(group).getByRole('checkbox', {
      name: 'relationship_to_ego',
    });
    await userEvent.click(relationship);

    await waitFor(async () => {
      await expect(relationship).toBeChecked();
    });
    await expect(canvas.queryByText(/cannot be encrypted/)).toBeNull();
    await expect(canvas.queryByText(/compares the answers/)).toBeNull();
  },
};

/**
 * An attribute that a column of a data file is mapped to cannot be protected.
 *
 * A data file is stored in the protocol without encryption, so the schema
 * refuses a column mapped to an encrypted attribute. The fixture's roster
 * stage maps its "name" column to the name attribute, so the tick is refused
 * before anything is written, naming that stage.
 */
export const AttributeADataFileColumnIsMappedTo: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('switch', { name: 'person' }),
    );
    const group = await canvas.findByRole('group', {
      name: 'Encrypted attributes for person',
    });
    const name = within(group).getByRole('checkbox', { name: 'name' });
    await userEvent.click(name);

    await expect(
      await canvas.findByText(
        '"name" cannot be encrypted while a column of a data file in "Name Generator Roster" is mapped to it. Data files are stored in the protocol without encryption, so their columns cannot be mapped to encrypted attributes. To encrypt this attribute, first map the column to another attribute, or leave the column unmapped.',
      ),
    ).toBeInTheDocument();
    await expect(name).not.toBeChecked();
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};
