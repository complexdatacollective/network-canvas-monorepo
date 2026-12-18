import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { chooseEditingLanguage } from '../testing/chooseEditingLanguage.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import StageNameField from './StageNameField.tsx';

const STAGE = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('sociogram-1'),
});

const STAGE_NAME_LABEL = 'Stage name';

/**
 * What a stage arranging a person's network is called when nobody has named
 * it: the interface's own name, qualified by whose network it collects.
 *
 * Written down rather than derived, so a change to how a name is proposed
 * fails here instead of being absorbed by a story that asks the namer what it
 * would say and then agrees with it.
 */
const PROPOSED_NAME = 'Person Sociogram';

/**
 * The stage's title, as a host draws one: `StageNameField` is the whole of the
 * field, `proposeName` the authoring policy Architect opts into, and what is
 * left is where the title sits — which here is nothing at all.
 */
function StageName() {
  return <StageNameField className="mb-2" proposeName />;
}

/** A stage nobody has named, which is where a stage being created starts. */
const unnamed = (host: InMemoryHost) => {
  const {
    document: { label: _label, ...unlabelled },
  } = host.store.read(STAGE);
  host.store.applyAsCollaborator(STAGE, unlabelled);
};

const SETTINGS = sectionId({ kind: 'settings' });

/** A protocol written in English and French, with the stage named in both. */
const inEnglishAndFrench = (host: InMemoryHost) => {
  host.store.applyAsCollaborator(SETTINGS, {
    ...host.store.read(SETTINGS).document,
    localization: { defaultLocale: 'en-US', locales: ['en-US', 'fr'] },
  });
  host.store.applyAsCollaborator(STAGE, {
    ...host.store.read(STAGE).document,
    label: { 'en-US': 'Sociogram', 'fr': 'Sociogramme' },
  });
};

const meta = {
  title: 'Protocol Builder/Fields/Stage name',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'What the researcher calls one step of their interview, worn at the size of the page’s own heading. It is a text area rather than a single-line box for one reason: a name longer than the column has to wrap instead of being cut off at the edge with nothing saying more of it exists. The value it holds is still one line — Enter saves the stage the way it would in an ordinary text box, and a pasted name’s line breaks become spaces without the name being shortened. A stage being created is named from what it collects, and the proposal is put back if the researcher clears the name and moves on; a name they wrote themselves is never written over.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('sociogram-1'),
    // The header slot, NOT a section: a title is host chrome above the form,
    // and mounting it elsewhere is a story about an arrangement nothing ships.
    header: <StageName />,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The stage as the protocol holds it: a name the researcher settled on. */
export const Named: Story = {};

/** Nothing yet, so the placeholder stands in at the same size the name will be. */
export const NotYetNamed: Story = {
  args: { seedEdit: unnamed },
};

/** Held elsewhere: the name can be read and not rewritten. */
export const ASpectator: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The stage arrives from the host over a promise, so the editor — and
    // every control in it — is drawn a turn after the story mounts. Every play
    // in this file awaits its FIRST query for that reason.
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL }),
    ).toBeDisabled();
  },
};

/**
 * A stage has to be called something. The refusal appears only once the
 * researcher tries to save, which is also how this story knows the save was
 * refused rather than still in flight: the sentence does not exist until the
 * submit has come back.
 */
export const TheSaveIsRefusedWithoutAName: Story = {
  args: { seedEdit: unnamed },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL });
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await expect(
      await canvas.findByText('This field is required.'),
    ).toBeVisible();
    await expect(
      canvas.getByRole('status', { name: 'Save status' }),
    ).toHaveTextContent('Nothing saved yet.');
  },
};

/**
 * Enter saves the stage rather than typing a line into the name. The saved
 * document is where the two outcomes are told apart: a line break inside the
 * name would be saved along with it.
 */
export const EnterSavesTheStage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.type(
      await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL }),
      ' (revised)',
    );
    await userEvent.keyboard('{Enter}');

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('"label":{"en-US":"Sociogram (revised)"}');
    });
  },
};

/**
 * A stage being created arrives already named, from what it collects and what
 * kind of stage it is. The researcher opens an editor with something to
 * recognise the stage by rather than an empty heading to fill in first.
 */
export const ANameProposedForANewStage: Story = {
  args: { creating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL });
    await waitFor(async () => {
      await expect(box).toHaveValue(PROPOSED_NAME);
    });
  },
};

/**
 * Clearing the name to rename the stage is not fought mid-keystroke: the box
 * stays empty while the researcher is in it. Leaving it empty is a different
 * act, and the proposal comes back rather than the stage losing its name.
 */
export const TheProposalComesBackWhenTheNameIsLeftEmpty: Story = {
  args: { creating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL });
    await waitFor(async () => {
      await expect(box).toHaveValue(PROPOSED_NAME);
    });

    await userEvent.clear(box);
    await expect(box).toHaveValue('');

    // Tabbed rather than clicked away: the next thing that takes focus is the
    // save, and clicking it would submit the stage as well as leave the field.
    await userEvent.tab();
    await waitFor(async () => {
      await expect(box).toHaveValue(PROPOSED_NAME);
    });
  },
};

/**
 * And a name the researcher wrote is theirs. The proposal is never put back
 * over it, on this blur or on any later change to what the stage collects.
 */
export const ANameTheResearcherWroteIsKept: Story = {
  args: { creating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL });
    await waitFor(async () => {
      await expect(box).toHaveValue(PROPOSED_NAME);
    });

    await userEvent.clear(box);
    await userEvent.type(box, 'Who you turn to');
    await userEvent.tab();

    await expect(box).toHaveValue('Who you turn to');
  },
};

/**
 * A protocol written in more than one language names each stage in each of
 * them. The menu beside the name chooses which translation the box edits, and
 * a rename writes that translation alone.
 */
export const NamedInSeveralLanguages: Story = {
  args: { seedEdit: inEnglishAndFrench },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: STAGE_NAME_LABEL });
    await expect(box).toHaveValue('Sociogram');

    await chooseEditingLanguage(canvasElement, /^français/);
    await waitFor(async () => {
      await expect(
        canvas.getByRole('textbox', { name: STAGE_NAME_LABEL }),
      ).toHaveValue('Sociogramme');
    });

    await userEvent.type(
      canvas.getByRole('textbox', { name: STAGE_NAME_LABEL }),
      ' des proches',
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent(
        '"label":{"en-US":"Sociogram","fr":"Sociogramme des proches"}',
      );
    });
  },
};
