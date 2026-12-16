import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import { SETTINGS_MARGIN } from '../../fields/assetBlocks/settingsPlacement.ts';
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
          'The settings of a field, opened from its settings button or its attribute’s pill: the attribute that the field collects, the options of a categorical or ordinal attribute, the attribute’s validation, and whether the field shows its validation hints.',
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
  await waitFor(() =>
    expect(
      fieldBlock(editor, CLOSENESS_FIELD).querySelector(
        '[data-attribute-pill]',
      ),
    ).toHaveTextContent('closeness'),
  );
};

/** Opens the settings of the field `fieldId` from its attribute's pill. */
const openSettings = async (
  canvasElement: HTMLElement,
  editor: HTMLElement,
  fieldId: string,
) => {
  const pill = await waitFor(() => {
    const found = fieldBlock(editor, fieldId).querySelector<HTMLElement>(
      '[data-attribute-pill]',
    );
    if (found === null) throw new Error('The field shows no attribute.');
    return found;
  });
  await userEvent.click(pill);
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
 * and the Spanish form also use: the attribute, its options edited in place,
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

/** What scrolls inside the settings `dialog`, which are cut short. */
const scrollerIn = (dialog: HTMLElement): HTMLElement => {
  const found = [...dialog.querySelectorAll<HTMLElement>('*')].find(
    (element) =>
      /(auto|scroll)/.test(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight,
  );
  if (found === undefined) throw new Error('The settings do not scroll.');
  return found;
};

/**
 * Settings that are cut short stay scrolled where the researcher scrolled
 * them as they change height (an option added at the end of the options),
 * and the field stays selected as the settings change it (Show validation
 * hints).
 */
export const KeepTheirPlaceAsTheyChange: Story = {
  // The page scrolls in a box as large as a tablet held sideways, where the
  // settings of a categorical field are cut short.
  decorators: [
    (Story) => (
      <div className="h-[768px] w-[1024px] overflow-y-auto">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const dialog = await openSettings(canvasElement, editor, CONTACT_FIELD);
    const settings = within(dialog);
    const block = fieldBlock(editor, CONTACT_FIELD);
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));

    const scroller = scrollerIn(dialog);
    const create = settings.getByRole('button', { name: 'Create new option' });
    scroller.scrollTop = 100;
    const scrolledTo = scroller.scrollTop;
    await expect(scrolledTo).toBe(100);

    await userEvent.click(create);
    await settings.findByRole('textbox', { name: 'Label' });
    // Measured as the settings change height, and still scrolled there.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await expect(scroller.scrollTop).toBeGreaterThanOrEqual(scrolledTo);

    await userEvent.click(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    );
    await expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toBeChecked();
    await expect(block).toHaveAttribute('data-selected');
  },
};

/**
 * The settings of a field that are taller than the room around the field
 * open over the field that they configure, where they have the most room:
 * kept clear of the field, they would be cut down to the room left above,
 * below or beside it.
 */
export const OpenOverTheField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, CONTACT_FIELD);
    // The field a third of the way down the window: there is more room
    // under its settings button than above it, and less under the field.
    block.scrollIntoView({ block: 'start', behavior: 'instant' });
    let scroller = block.parentElement;
    while (
      scroller !== null &&
      !(
        /(auto|scroll)/.test(getComputedStyle(scroller).overflowY) &&
        scroller.scrollHeight > scroller.clientHeight
      )
    ) {
      scroller = scroller.parentElement;
    }
    (scroller ?? window).scrollBy({
      top: block.getBoundingClientRect().top - window.innerHeight / 3,
      behavior: 'instant',
    });
    await waitFor(() =>
      expect(
        Math.abs(block.getBoundingClientRect().top - window.innerHeight / 3),
      ).toBeLessThanOrEqual(1),
    );
    const settings = await openSettings(canvasElement, editor, CONTACT_FIELD);
    await waitFor(() => {
      const drawn = settings.getBoundingClientRect();
      const field = block.getBoundingClientRect();
      // Taller than half the window: cut short only by its edges.
      expect(drawn.height).toBeGreaterThan(window.innerHeight / 2);
      // Over part of the field.
      expect(
        drawn.top < field.bottom &&
          drawn.bottom > field.top &&
          drawn.left < field.right &&
          drawn.right > field.left,
      ).toBe(true);
    });
  },
};

/**
 * The settings of a field are aligned to the end of their button, and are
 * wider than the room from the start edge of what the page scrolls in to
 * the button's end: they are moved along the line to stay inside it, and
 * keep clear of its edges, as a block's settings keep clear of the host's
 * bars.
 */
export const KeptClearOfThePageEdges: Story = {
  // The page scrolls in a box as wide as a tablet held upright, at the
  // window's start edge.
  decorators: [
    (Story) => (
      <div className="h-dvh w-[768px] overflow-y-auto">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, CONTACT_FIELD);
    const settings = await openSettings(canvasElement, editor, CONTACT_FIELD);
    const button = block.querySelector<HTMLElement>(
      '[aria-haspopup="dialog"][aria-expanded="true"]',
    );
    if (button === null) throw new Error('No open settings button');
    await waitFor(() => {
      const drawn = settings.getBoundingClientRect();
      // Wider than the room before the button's end, so moved along.
      expect(drawn.width).toBeGreaterThan(button.getBoundingClientRect().right);
      expect(drawn.left).toBeGreaterThanOrEqual(SETTINGS_MARGIN);
      expect(drawn.right).toBeLessThanOrEqual(768 - SETTINGS_MARGIN);
    });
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
      settings.getByRole('checkbox', { name: 'Required answer' }),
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
 * own.
 */
export const ComparisonPickersBesideTheirRules: Story = {
  args: {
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
 * Required answer. Checking one makes its date box ready for a date.
 */
export const DatePickerWithDateRows: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await addDateAndScale(canvasElement, editor);
    const dialog = await openSettings(canvasElement, editor, MET_ON_FIELD);
    const settings = within(dialog);

    const required = settings.getByRole('checkbox', {
      name: 'Required answer',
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
 * The settings of a field whose attribute is a scale: no settings of the
 * scale itself, whose end labels are set with its input control.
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
      settings.queryByRole('heading', { name: 'Control settings' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Edit control settings' }),
    ).toBeNull();
  },
};
