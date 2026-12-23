import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';

const PERSON = fixtureTypeId('node', 'person');
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const MET_ON = testId('story/variable/met-on');
const CLOSENESS = testId('story/variable/closeness');

const CONTACT_FIELD = testId('story/field-settings/contact');
const NAME_FIELD = testId('story/field-settings/name');
const MET_ON_FIELD = testId('story/field-settings/met-on');
const CLOSENESS_FIELD = testId('story/field-settings/closeness');

/** The button that puts the date and scale attributes in the codebook. */
const ADD_ATTRIBUTES = 'Add a date and a scale attribute as a collaborator';

/**
 * The fixture's person type, with two attributes the fixture does not have:
 * a date collected with a Date Picker and a number collected with a Visual
 * Analog Scale.
 */
const personWithDateAndScale = (): SectionDoc => {
  const person = fixtureProtocolSections()[
    sectionId({ kind: 'codebookNode', typeId: PERSON })
  ] as (SectionDoc & { variables: Record<string, unknown> }) | undefined;
  if (person === undefined) throw new Error('The fixture has no person.');
  return {
    ...person,
    variables: {
      ...person.variables,
      [MET_ON]: { name: 'met_on', type: 'datetime', component: 'DatePicker' },
      [CLOSENESS]: {
        name: 'closeness',
        type: 'scalar',
        component: 'VisualAnalogScale',
        parameters: {
          minLabel: { 'en-US': 'Not close' },
          maxLabel: { 'en-US': 'Very close' },
        },
      },
    },
  };
};

/**
 * An alter form in English and Spanish (which shows the English form) with a
 * field for a categorical attribute that another stage also uses, a text
 * field, a date field and a scale field.
 */
const ALTER_FORM = {
  type: 'AlterForm' as const,
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    form: {
      content: {
        'en-US': [
          'Tell us a little about each person that you named.',
          fieldBlockMarkdown(CONTACT_FIELD),
          fieldBlockMarkdown(NAME_FIELD),
          fieldBlockMarkdown(MET_ON_FIELD),
          fieldBlockMarkdown(CLOSENESS_FIELD),
        ].join('\n\n'),
      },
      fields: [
        {
          id: CONTACT_FIELD,
          variable: CONTACT_TYPE,
          prompt: { 'en-US': 'How do you keep in touch?' },
        },
        {
          id: NAME_FIELD,
          variable: NAME,
          prompt: { 'en-US': 'What is their name?' },
        },
        {
          id: MET_ON_FIELD,
          variable: MET_ON,
          prompt: { 'en-US': 'When did you meet?' },
        },
        {
          id: CLOSENESS_FIELD,
          variable: CLOSENESS,
          prompt: { 'en-US': 'How close are you?' },
        },
      ],
    },
  },
};

const meta = {
  title: 'Protocol Builder/Sections/Form/Field settings',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('story/field-settings-form'),
    stage: ALTER_FORM,
    localization: { defaultLocale: 'en-US', locales: ['en-US', 'es'] },
    collaboratorRevision: {
      controlLabel: ADD_ATTRIBUTES,
      section: sectionId({ kind: 'codebookNode', typeId: PERSON }),
      document: personWithDateAndScale(),
    },
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={alterFormStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The settings of a field, in a popover at its settings button: the attribute that the field collects, the options of a categorical or ordinal attribute, the settings of its input control, the attribute’s validation, and whether the field shows its validation hints.',
      },
    },
  },
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const formEditor = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('textbox', { name: 'Form content' });

/** The block of the field `fieldId`. */
const fieldBlock = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const block = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (block === null) throw new Error(`No field "${fieldId}"`);
  return block;
};

/**
 * Puts the date and scale attributes in the codebook, as a collaborator
 * would, and waits for their fields to show them.
 */
const addDateAndScale = async (
  canvasElement: HTMLElement,
  editor: HTMLElement,
) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: ADD_ATTRIBUTES }),
  );
  // Drawn with the control that the attribute is collected with.
  await waitFor(() =>
    expect(
      fieldBlock(editor, CLOSENESS_FIELD).querySelector(
        '[data-field-control] [role="slider"], [data-field-control] input',
      ),
    ).not.toBeNull(),
  );
};

/** Opens the settings of the field `fieldId` from its settings button. */
const openSettings = async (
  canvasElement: HTMLElement,
  editor: HTMLElement,
  fieldId: string,
) => {
  const block = fieldBlock(editor, fieldId);
  // Selected from its question, the field shows its settings button.
  const question = block.querySelector('[data-field-label]');
  if (question === null) throw new Error('The field has no question.');
  await userEvent.click(question);
  await userEvent.keyboard('{Escape}');
  await userEvent.click(
    await within(block).findByRole('button', { name: 'Field settings' }),
  );
  const settings = await within(canvasElement.ownerDocument.body).findByRole(
    'dialog',
    { name: 'Field settings' },
  );
  await waitFor(() =>
    expect(settings.contains(settings.ownerDocument.activeElement)).toBe(true),
  );
  return settings;
};

/**
 * The settings of a field whose attribute is categorical, which another stage
 * and the Spanish form also use: the attribute's options edited in place,
 * its validation, and the validation hints switch, with no note about where
 * else the attribute is used. An option added here is written to the
 * attribute at once (kept with the stage until it is saved), and the field
 * draws it.
 */
export const CategoricalOptionsInline: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const settings = within(
      await openSettings(canvasElement, editor, CONTACT_FIELD),
    );

    await expect(
      settings.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
    await expect(
      settings.queryByRole('button', { name: 'Edit options' }),
    ).toBeNull();
    await expect(settings.queryByRole('alert')).toBeNull();
    await expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toHaveAccessibleDescription(
      'When this is on, the rules that the answer must follow are shown under the question before the participant answers.',
    );

    await userEvent.click(
      settings.getByRole('button', { name: 'Create new option' }),
    );
    await userEvent.click(
      await settings.findByRole('textbox', { name: 'Label' }),
    );
    await userEvent.keyboard('By letter');
    await userEvent.click(settings.getByRole('textbox', { name: 'Value' }));
    await userEvent.keyboard('letter');

    // The field draws the new option, with the settings still open.
    const control = fieldBlock(editor, CONTACT_FIELD).querySelector(
      '[data-field-control]',
    );
    await waitFor(() => expect(control).toHaveTextContent('By letter'));
    await expect(
      settings.getByRole('textbox', { name: 'Value' }),
    ).toHaveFocus();
  },
};

/**
 * An option opened in the settings takes focus to its label, and Escape there
 * puts the option back as it was. The settings stay open: Escape is theirs
 * only once no option is being edited.
 */
export const CancellingAnOption: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const dialog = await openSettings(canvasElement, editor, CONTACT_FIELD);
    const settings = within(dialog);

    await userEvent.click(
      settings.getByRole('button', { name: 'Edit option 2' }),
    );
    const label = await settings.findByRole('textbox', { name: 'Label' });
    // Through the frame in which a popover that lost the focused element
    // would take focus for itself.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await waitFor(() => expect(label).toHaveFocus());
    await userEvent.keyboard(' again');
    await expect(label).toHaveTextContent('again');

    await userEvent.keyboard('{Escape}');
    const edit = await settings.findByRole('button', { name: 'Edit option 2' });
    await expect(edit).toHaveFocus();
    await expect(edit.closest('li')).not.toHaveTextContent('again');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('data-open');
  },
};

/** What scrolls `element`: its nearest ancestor that scrolls. */
const scrollerOf = (element: HTMLElement): HTMLElement => {
  for (
    let ancestor = element.parentElement;
    ancestor !== null;
    ancestor = ancestor.parentElement
  ) {
    if (
      /(auto|scroll)/.test(getComputedStyle(ancestor).overflowY) &&
      ancestor.scrollHeight > ancestor.clientHeight
    ) {
      return ancestor;
    }
  }
  throw new Error('The page does not scroll.');
};

/**
 * Settings that are taller than the room on the screen scroll inside their
 * popover, and stay scrolled where the researcher scrolled them as they
 * change height (an option added at the end of the options). The popover opens
 * on the side of its button that has room for it, and stays there. The field
 * stays selected as the settings change it (Show validation hints).
 */
export const KeepTheirPlaceAsTheyChange: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const dialog = await openSettings(canvasElement, editor, CONTACT_FIELD);
    const settings = within(dialog);
    const block = fieldBlock(editor, CONTACT_FIELD);
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));

    const create = settings.getByRole('button', { name: 'Create new option' });
    const scroller = scrollerOf(create);
    await expect(dialog.contains(scroller)).toBe(true);
    await expect(dialog.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    );
    // Beside its button, not over it, wherever one side is wide enough.
    const button = within(block)
      .getByRole('button', { name: 'Field settings' })
      .getBoundingClientRect();
    const opened = dialog.getBoundingClientRect();
    const room = Math.max(button.left, window.innerWidth - button.right);
    await expect(room).toBeGreaterThan(opened.width + 20);
    await expect(
      opened.right <= button.left || opened.left >= button.right,
    ).toBe(true);
    scroller.scrollTop = 50;
    const scrolledTo = scroller.scrollTop;
    await expect(scrolledTo).toBe(50);

    await userEvent.click(create);
    await settings.findByRole('textbox', { name: 'Label' });
    // Measured as the settings change height, and still scrolled there.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await expect(scroller.scrollTop).toBeGreaterThanOrEqual(scrolledTo);
    await expect(dialog.getBoundingClientRect().left).toBe(opened.left);

    await userEvent.click(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    );
    await expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toBeChecked();
    await expect(block).toHaveAttribute('data-selected');
  },
};

/** The settings of a field whose attribute is text. */
export const TextField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const settings = within(
      await openSettings(canvasElement, editor, NAME_FIELD),
    );
    await expect(
      settings.getByRole('checkbox', { name: 'Required' }),
    ).toBeInTheDocument();
    await expect(
      settings.queryByRole('heading', { name: 'Options' }),
    ).toBeNull();
  },
};

/**
 * The settings of a scale field, with a second scale attribute for its rules
 * to compare it with. Each rule's attribute picker stands on the line of the
 * rule's name, at the end of the row, however long the name is: a long name
 * wraps beside the picker rather than pushing the picker onto a line of its
 * own. Drawn in a narrow window, where the settings are narrow too.
 */
export const ComparisonPickersBesideTheirRules: Story = {
  args: {
    renderEditor: ({ actions, ...editor }) => (
      <div className="w-[34rem]">
        <StageEditor
          {...editor}
          registry={alterFormStageEditor}
          actions={actions}
        />
      </div>
    ),
    collaboratorRevision: {
      controlLabel: ADD_ATTRIBUTES,
      section: sectionId({ kind: 'codebookNode', typeId: PERSON }),
      document: (() => {
        const person = personWithDateAndScale() as SectionDoc & {
          variables: Record<string, unknown>;
        };
        return {
          ...person,
          variables: {
            ...person.variables,
            [testId('story/variable/trust')]: {
              name: 'trust',
              type: 'scalar',
              component: 'VisualAnalogScale',
            },
          },
        };
      })(),
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await addDateAndScale(canvasElement, editor);
    const dialog = await openSettings(canvasElement, editor, CLOSENESS_FIELD);
    const settings = within(dialog);
    // The scale has no rules yet, so its Validation section is off.
    await userEvent.click(settings.getByRole('switch', { name: 'Validation' }));
    await settings.findByRole('checkbox', { name: 'Required' });

    const rows = settings
      .getAllByRole('checkbox')
      .map((checkbox) => checkbox.getAttribute('aria-labelledby'))
      .map((id) => (id === null ? null : document.getElementById(id)))
      .filter((name): name is HTMLElement => name !== null)
      .filter((name) => /another attribute/.test(name.textContent ?? ''))
      .map((name) => {
        const rule = name.textContent ?? '';
        // The picker is named by its rule, then by what it shows.
        const picker = settings.getByRole('combobox', {
          name: (accessibleName) => accessibleName.startsWith(`${rule} `),
        });
        const range = document.createRange();
        range.selectNodeContents(name);
        const width = [...range.getClientRects()].reduce(
          (total, line) => total + line.width,
          0,
        );
        return { rule, name, picker, width };
      });

    // At least one name is too long to stand on one line before its picker,
    // or this story would not show what happens to such a name.
    await expect(
      rows.some(
        ({ name, picker, width }) =>
          width >
          picker.getBoundingClientRect().left -
            name.getBoundingClientRect().left,
      ),
    ).toBe(true);
    for (const { rule, name, picker } of rows) {
      const nameBox = name.getBoundingClientRect();
      const pickerBox = picker.getBoundingClientRect();
      // The picker overlaps the lines of its rule's name.
      await expect({
        rule,
        beside:
          pickerBox.top < nameBox.bottom && pickerBox.bottom > nameBox.top,
      }).toEqual({ rule, beside: true });
    }
  },
};

/**
 * The settings of a field whose attribute is a date collected with a Date
 * Picker: its earliest and latest dates are rows of the validation, after
 * Required. Checking one makes its date box ready for a date.
 */
export const DatePickerWithDateRows: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await addDateAndScale(canvasElement, editor);
    const dialog = await openSettings(canvasElement, editor, MET_ON_FIELD);
    const settings = within(dialog);

    // The new date has no rules yet, so its Validation section is off.
    await userEvent.click(settings.getByRole('switch', { name: 'Validation' }));
    const required = await settings.findByRole('checkbox', {
      name: 'Required',
    });
    const earliest = settings.getByRole('checkbox', { name: 'Earliest date' });
    const latest = settings.getByRole('checkbox', { name: 'Latest date' });
    const after = (first: Element, second: Element) =>
      Boolean(
        first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    await expect(after(required, earliest) && after(earliest, latest)).toBe(
      true,
    );

    const box = dialog.querySelector<HTMLInputElement>(
      'input[name="validation-value-earliestDate"]',
    );
    await expect(box).toBeDisabled();
    await userEvent.click(earliest);
    await waitFor(() => expect(box).toBeEnabled());
  },
};

/**
 * The settings of a field whose attribute is a scale contain the labels of
 * the scale's ends, edited in place.
 */
export const VisualAnalogScaleField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await addDateAndScale(canvasElement, editor);
    const settings = within(
      await openSettings(canvasElement, editor, CLOSENESS_FIELD),
    );
    await expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toBeInTheDocument();
    await expect(
      settings.getByRole('textbox', { name: 'Minimum label' }),
    ).toHaveTextContent('Not close');
    await expect(
      settings.queryByRole('button', { name: 'Edit control settings' }),
    ).toBeNull();
  },
};
