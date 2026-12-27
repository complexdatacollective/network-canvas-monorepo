import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  anonymisationStage,
  familyPedigreeStage,
} from '@codaco/protocol-validation';

import { REQUIRED } from '../form/requiredField.ts';
import { markdownTextShapeAt } from '../localization/textShape.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import { LocalizedRichTextField } from './LocalizedStringField.tsx';

/** What an anonymisation stage tells the participant before asking for a passphrase. */
const EXPLANATION_FIELD = 'explanationText';
const EXPLANATION_LABEL = 'Explanation';

/** The instruction a family pedigree shows while the family is being drawn. */
const CENSUS_FIELD = 'prompt';
const CENSUS_LABEL = 'Prompt text';

const EXPLANATION_SHAPE = markdownTextShapeAt(anonymisationStage, [
  EXPLANATION_FIELD,
]);
const CENSUS_SHAPE = markdownTextShapeAt(familyPedigreeStage, [CENSUS_FIELD]);

const ANONYMISATION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('anonymisation-1'),
});

/**
 * A passage, which the stage declares several lines: headings, lists and
 * links are all available, and Enter starts a new paragraph.
 */
const explanation = (
  <Field<typeof LocalizedRichTextField>
    name={EXPLANATION_FIELD}
    component={LocalizedRichTextField}
    shape={EXPLANATION_SHAPE}
    label={EXPLANATION_LABEL}
    hint="Say which answers the passphrase protects, who can read them, and that the answers cannot be recovered without it."
    placeholder="Some of your answers are stored so that only you can unlock them."
    required={REQUIRED}
  />
);

/**
 * One line, which is what the stage declares its prompt to be.
 *
 * The restriction is told to the editor as well as to the markdown conversion:
 * a document the editor was free to split left the conversion joining two
 * paragraphs into one line by inventing a separator, and a label a participant
 * reads was saved with a space in front of it.
 */
const censusPrompt = (
  <Field<typeof LocalizedRichTextField>
    name={CENSUS_FIELD}
    component={LocalizedRichTextField}
    label={CENSUS_LABEL}
    hint="Shown to the participant above the canvas for the whole stage."
    placeholder="Enter your prompt..."
    shape={CENSUS_SHAPE}
    required={REQUIRED}
  />
);

/** A stage whose participant-facing prose has not been written yet. */
const nothingWritten = (host: InMemoryHost) => {
  const { explanationText: _written, ...rest } =
    host.store.read(ANONYMISATION).document;
  host.store.applyAsCollaborator(ANONYMISATION, rest);
};

const meta = {
  title: 'Protocol Builder/Fields/Markdown text',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The box every piece of participant-facing text in the builder is written in — a prompt, an explanation, the sentence under a heading. It holds markdown, and it shows the researcher what the participant will see rather than the characters that produce it. Two shapes: a passage, which may have headings, lists and links and takes as many paragraphs as it needs; and a single line, offered by callers whose value is read in a place that has room for one — a button’s label, a question in a row. The single line is held to one line by the editor itself, not only by the conversion to markdown, so a pasted passage arrives as one sentence rather than as a saved line break nobody asked for.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('anonymisation-1'),
    sectionTitle: 'What the participant is told',
    children: explanation,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The stage as the protocol holds it: a passage somebody has written. */
export const Written: Story = {};

/** Nothing written yet, so the box shows an example of the prose it wants. */
export const NothingWrittenYet: Story = {
  args: { seedEdit: nothingWritten },
};

/**
 * Held elsewhere: the passage can be read, and neither the text nor the
 * formatting can be changed. The toolbar stays on screen rather than
 * disappearing — a control that vanishes cannot show that editing is held
 * somewhere else.
 */
export const ASpectator: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The stage arrives from the host over a promise, so the editor — and
    // every control in it — is drawn a turn after the story mounts. Every play
    // in this file awaits its FIRST query for that reason.
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('textbox', { name: EXPLANATION_LABEL }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(canvas.getByRole('button', { name: 'Bold' })).toBeDisabled();
  },
};

/**
 * A passage the participant has to read, left blank. The refusal appears only
 * once the researcher tries to save, which is also how this story knows the
 * save was refused rather than still in flight: the sentence does not exist
 * until the submit has come back.
 */
export const TheSaveIsRefusedWithNothingWritten: Story = {
  args: { seedEdit: nothingWritten },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await canvas.findByRole('textbox', { name: EXPLANATION_LABEL });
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
 * The whole toolbar, and a box that takes as many paragraphs as the passage
 * needs. `aria-multiline` is how a screen reader is told that Enter does
 * something here.
 */
export const APassage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('textbox', { name: EXPLANATION_LABEL }),
    ).toHaveAttribute('aria-multiline', 'true');
    await expect(
      canvas.getByRole('button', { name: /^Text style:/ }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'List' }),
    ).toBeInTheDocument();
  },
};

/**
 * One line. Nothing that would need a second block is offered at all —
 * headings, lists and horizontal lines are withheld rather than shown and
 * refused — and the control says it holds one line, so a reader is not
 * promised an Enter that does nothing.
 */
export const OneLineOnly: Story = {
  args: {
    stageId: fixtureStageId('family-pedigree-1'),
    sectionTitle: 'What the participant is asked',
    children: censusPrompt,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: CENSUS_LABEL });
    await expect(box).toHaveAttribute('aria-multiline', 'false');
    // Enter cannot add a line, so the box is one line tall too: as tall as
    // the toolbar beside it, not the tall area a multi-line field opens at.
    const editableHeight = box.parentElement?.getBoundingClientRect().height;
    const toolbarHeight = canvas
      .getByRole('toolbar')
      .getBoundingClientRect().height;
    await expect(editableHeight).toBeLessThan(120);
    await expect(
      Math.abs((editableHeight ?? 0) - toolbarHeight),
    ).toBeLessThanOrEqual(1);
    await expect(
      canvas.queryByRole('button', { name: /^Text style:/ }),
    ).toBeNull();
    await expect(canvas.queryByRole('button', { name: 'List' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Insert' }));
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole('menuitem', { name: /^Emoji/ });
    await expect(
      body.queryByRole('menuitem', { name: /^Horizontal line/ }),
    ).toBeNull();
    await userEvent.keyboard('{Escape}');
  },
};
