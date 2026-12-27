import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import StageEditor from '../../StageEditor.tsx';
import { fixtureStageId } from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { familyPedigreeStageEditor } from './FamilyPedigreeStageEditor.ts';

const meta = {
  title: 'Protocol Builder/Stage editors/Family pedigree',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('family-pedigree-1'),
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={familyPedigreeStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The editor for the stage a participant draws their family on: they select anyone on the canvas and add a parent, sibling, partner or child, describing each new person in a side panel. The researcher chooses the node type people are, writes the instruction shown on the canvas, binds the attributes the interface records about each person and each relationship, chooses the words used for family members, and may add further questions about each person, a completeness requirement, and nomination prompts: questions asked of the whole family once it is drawn.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A configured pedigree, every slot bound. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('heading', { name: 'Person configuration' }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('heading', { name: 'Relationship configuration' }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('heading', { name: 'Wording' }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('heading', { name: 'Nomination prompts' }),
    ).toBeInTheDocument();
  },
};

/**
 * The wording a participant reads for their family. A stage that stores
 * nothing uses everyday kinship words, which is drawn as the chosen card.
 */
export const Wording: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('option', { name: /^Everyday kinship words/ }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      canvas.getByRole('option', { name: /^Egg parent and sperm parent/ }),
    ).toHaveAttribute('aria-selected', 'false');
    await expect(
      canvas.getByRole('option', { name: /^Let the participant choose/ }),
    ).toBeInTheDocument();
  },
};

/**
 * Writing a nomination prompt: the question, the boolean attribute that
 * records who is selected, and an optional limit by sex assigned at birth,
 * which is open to anyone until the researcher says otherwise.
 */
export const AddingANominationPrompt: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Create new nomination prompt',
      }),
    );

    // The dialog is drawn in a portal, outside the canvas.
    const dialog = within(await within(document.body).findByRole('dialog'));
    await expect(
      await dialog.findByRole('textbox', { name: 'Prompt text' }),
    ).toBeInTheDocument();
    await expect(
      await dialog.findByText('Attribute', { selector: 'label' }),
    ).toBeInTheDocument();
    await expect(
      dialog.getByRole('option', { name: 'Anyone' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      dialog.getByRole('option', {
        name: 'Anyone except people assigned male at birth',
      }),
    ).toBeInTheDocument();
  },
};

/**
 * The gender identity options and their kinship words, edited together. The
 * stage shows each option's words read-only beside the button; the dialog it
 * opens is wide enough for a words choice beside each option's label and
 * value, and shows the attribute type read-only, because the stage only takes
 * a categorical one.
 */
export const EditingGenderIdentityOptions: Story = {
  globals: { appLocale: 'en' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const summary = await canvas.findByRole('table', {
      name: 'Gender identity option values',
    });
    await expect(
      within(summary).getByRole('row', { name: /^Woman/ }),
    ).toHaveTextContent('Feminine words (mother, sister)');

    await userEvent.click(canvas.getByRole('button', { name: 'Edit options' }));

    // The dialog is drawn in a portal, outside the canvas.
    const dialogElement = await within(document.body).findByRole('dialog', {
      name: 'Edit gender identity options',
    });
    const dialog = within(dialogElement);
    // Wider than the readable dialog an options list opens in elsewhere, which
    // stops at 42rem (672px) and has no room for the words beside each option.
    await expect(
      Number.parseFloat(getComputedStyle(dialogElement).maxWidth),
    ).toBeGreaterThan(672);
    await expect(
      dialog.getByRole('textbox', { name: 'Attribute type' }),
    ).toHaveAttribute('readonly');
    // Each option says its words on its one line, and opens to change them.
    await expect(
      dialog.getByText('Masculine words (father, brother)'),
    ).toBeVisible();
    await userEvent.click(
      dialog.getByRole('button', { name: 'Edit option 1' }),
    );
    await expect(
      await dialog.findByRole('combobox', { name: 'Kinship words' }),
    ).toHaveTextContent('Feminine words (mother, sister)');
  },
};

/**
 * A new gender identity attribute, invented from its slot. It starts from the
 * suggested options, each with its words, so the codebook's editor opens as
 * wide as the options dialog above.
 */
export const CreatingAGenderIdentityAttribute: Story = {
  globals: { appLocale: 'en' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(document.body);
    await awaitPassiveEffects();

    const label = await canvas.findByText('Gender identity attribute', {
      selector: 'label[id$="-label"]',
    });
    const field = label.closest<HTMLElement>('[data-field-name]');
    const trigger = field?.querySelector<HTMLElement>(
      'button[data-field-focus-target]',
    );
    if (trigger === null || trigger === undefined) {
      throw new Error('the gender identity slot has no attribute picker');
    }
    await userEvent.click(trigger);

    // Found by its own marker: the window is titled after the slot's question.
    const attributeWindow = await waitFor(() => {
      const found = document.body.querySelector<HTMLElement>(
        '[data-attribute-picker-popup][data-open]',
      );
      if (found === null) throw new Error('the attribute window did not open');
      return found;
    });
    await userEvent.type(
      within(attributeWindow).getByRole('combobox', {
        name: 'Find or create an attribute',
      }),
      'gender_new',
    );
    await userEvent.click(
      within(attributeWindow).getByRole('option', {
        name: 'Create “gender_new”',
      }),
    );

    const editor = await body.findByRole('dialog', {
      name: 'Create a new gender identity attribute',
    });
    // Wider than the readable dialog, which stops at 42rem (672px).
    await expect(
      Number.parseFloat(getComputedStyle(editor).maxWidth),
    ).toBeGreaterThan(672);
  },
};

/**
 * The person type's symbols: one choice at the end of the person attributes.
 * The fixture's type draws everyone as a circle, so "Set manually in the codebook" is
 * chosen and says so; choosing sex assigned at birth writes a circle for
 * female, a square for male and a diamond for everyone else to the codebook
 * at once, and the choice then shows it chosen.
 */
export const Symbols: Story = {
  globals: { appLocale: 'en' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const symbols = within(
      await canvas.findByRole('listbox', { name: 'Map node shape' }),
    );
    const codebook = symbols.getByRole('option', {
      name: /^Set manually in the codebook/,
    });
    await expect(codebook).toHaveAttribute('aria-selected', 'true');
    await expect(codebook).toHaveTextContent(
      'Everyone is drawn as a circle until you create your own attribute mapping by editing the node type.',
    );
    await expect(
      symbols.getByRole('option', { name: /^Gender identity/ }),
    ).toBeInTheDocument();

    const sex = symbols.getByRole('option', { name: /^Sex assigned at birth/ });
    await userEvent.click(sex);

    // The write goes through the host's lock and back over its channel.
    await waitFor(() => expect(sex).toHaveAttribute('aria-selected', 'true'), {
      timeout: 5000,
    });
    await waitFor(
      () =>
        expect(
          symbols.getByRole('option', {
            name: /^Set manually in the codebook/,
          }),
        ).toHaveTextContent(
          'Everyone is drawn as a diamond until you create your own attribute mapping by editing the node type.',
        ),
      { timeout: 5000 },
    );
  },
};

/** Someone else holds the lease: every control is inert and saving is refused. */
export const Spectating: Story = {
  args: { readOnly: true },
};
