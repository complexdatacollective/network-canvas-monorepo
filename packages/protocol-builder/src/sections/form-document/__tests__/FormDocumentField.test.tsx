import {
  fireEvent,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, type MockInstance, vi } from 'vitest';

import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { useFormContentValidation } from '../../../fields/FormDocumentField.tsx';
import { problemLocaleOf } from '../../../localization/problemLanguage.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import FormDocumentSection from '../FormDocumentSection.tsx';
import {
  giveAgeAControl,
  blockFor,
  caretInQuestion,
  chooseControl,
  controlTriggerOf,
  editIn,
  formEditor,
  insertPicker,
  openControlPopup,
} from './formDocumentTesting.ts';

const PERSON = fixtureTypeId('node', 'person');
const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
// An attribute of a type that no input control collects.
const LOCATION = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'location',
);

const FIXTURE = loadFixtureStage('alter-form-1');
const RELATIONSHIP_FIELD = testId('field/relationship');
const AGE_FIELD = testId('field/age');

const BILINGUAL = {
  defaultLocale: 'en-US',
  locales: ['en-US', 'es'],
} as const;

/** The fixture's alter form, with `form` in place of its own. */
const alterFormWith = (form: Readonly<Record<string, unknown>>) => ({
  stage: { ...FIXTURE, fields: { ...FIXTURE.fields, form } },
  sections: <FormDocumentSection subject="node" />,
});

const TWO_FIELDS = [
  {
    id: RELATIONSHIP_FIELD,
    variable: RELATIONSHIP,
    prompt: { 'en-US': 'How do you know them?', 'es': '¿De qué lo conoces?' },
  },
  { id: AGE_FIELD, variable: AGE, prompt: { 'en-US': 'How old are they?' } },
];

const ENGLISH_DOCUMENT = `${fieldBlockMarkdown(RELATIONSHIP_FIELD)}\n\n${fieldBlockMarkdown(AGE_FIELD)}`;

describe('a form that has no field in one language', () => {
  const form = {
    content: { 'en-US': ENGLISH_DOCUMENT, 'es': 'Solo texto.' },
    fields: TWO_FIELDS.map((field) => ({
      ...field,
      prompt: { 'en-US': field.prompt['en-US'] },
    })),
  };

  it('is refused, naming the language, while another language is edited', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Add at least one field to the form in español.'),
    ).toBeInTheDocument();
  });

  it('is refused as a problem in that language, which the list of problems leads to', async () => {
    const { result } = renderHook(() => useFormContentValidation(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ProtocolLocalizationProvider localization={BILINGUAL}>
          {children}
        </ProtocolLocalizationProvider>
      ),
    });

    const { schema } = result.current.custom;
    const rule = typeof schema === 'function' ? await schema({}) : schema;
    const refusal = rule.safeParse(form.content).error?.issues[0]?.message;

    expect(refusal).toBeDefined();
    expect(problemLocaleOf(refusal ?? '')).toBe('es');
  });

  it('is refused in plain words while that language is edited', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();
    await editIn(harness, /español/);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Add at least one field to this form.'),
    ).toBeInTheDocument();
  });
});

describe('the note about fields that differ between languages', () => {
  const form = {
    content: {
      'en-US': ENGLISH_DOCUMENT,
      'es': fieldBlockMarkdown(RELATIONSHIP_FIELD),
    },
    fields: TWO_FIELDS,
  };

  it('says which fields the language being edited leaves out', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();
    await editIn(harness, /español/);

    const note = await screen.findByText(/does not include 1 field/);
    expect(note).toHaveTextContent(
      'The español form does not include 1 field that the American English form contains: age.',
    );
    // Information, never a problem: the form saves as it is.
    expect(await harness.submit()).not.toBeNull();
  });

  it('is one paragraph in a small notice', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();
    await editIn(harness, /español/);

    const note = await screen.findByText(/does not include 1 field/);
    const alert = note.closest<HTMLElement>('[data-language-fields]');
    if (alert === null) throw new Error('The note is not in its Alert.');

    // Every sentence of the note is in one paragraph.
    const paragraphs = alert.querySelectorAll('p');
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toHaveTextContent(
      'The español form does not include 1 field that the American English form contains: age. Forms in different languages can contain different fields.',
    );
    // The Alert's compact density: the content is centred beside the small
    // icon, as in the other small notices of the stage editor.
    expect(alert).toHaveClass('items-center');
    expect(alert).not.toHaveClass('items-start');
    expect(alert.querySelector(':scope > [aria-hidden="true"]')).toHaveClass(
      'size-7',
    );
  });

  it('lists the attributes as a list, under the menu of the language that it compares', async () => {
    const NAME = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'name',
    );
    const NAME_FIELD = testId('field/name');
    const harness = renderStageEditor({
      ...alterFormWith({
        content: {
          'en-US': `${ENGLISH_DOCUMENT}\n\n${fieldBlockMarkdown(NAME_FIELD)}`,
          'es': fieldBlockMarkdown(RELATIONSHIP_FIELD),
        },
        fields: [
          ...TWO_FIELDS,
          { id: NAME_FIELD, variable: NAME, prompt: { 'en-US': 'Name?' } },
        ],
      }),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();
    await editIn(harness, /español/);

    const note = await screen.findByText(/does not include 2 fields/);
    expect(note).toHaveTextContent(
      'The español form does not include 2 fields that the American English form contains: age and name.',
    );
    const menus = screen.getAllByRole('button', { name: /Editing language/ });
    const formMenu = menus.at(-1);
    expect(
      (formMenu?.compareDocumentPosition(note) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('is in the language and direction of the interface', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
      locale: 'en',
      direction: 'rtl',
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();
    await editIn(harness, /español/);

    const note = await screen.findByText(/does not include 1 field/);
    const wording = note
      .closest('[data-language-fields]')
      ?.parentElement?.closest('[lang]');
    expect(wording).toHaveAttribute('lang', 'en');
    expect(wording).toHaveAttribute('dir', 'rtl');
  });

  it('is not shown in the default language', async () => {
    const harness = renderStageEditor({
      ...alterFormWith(form),
      localization: BILINGUAL,
    });
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();

    expect(screen.queryByText(/does not include/)).toBeNull();
  });
});

describe('saving the form', () => {
  it('refuses a field that has no attribute', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: {
          'en-US': `${ENGLISH_DOCUMENT}\n\n${fieldBlockMarkdown(testId('x'))}`,
        },
        fields: [
          ...TWO_FIELDS,
          { id: testId('x'), variable: '', prompt: { 'en-US': 'Where?' } },
        ],
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Choose an attribute for this field.'),
    ).toBeInTheDocument();
  });

  it('refuses a field placed without a question in that language', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: [
          TWO_FIELDS[0],
          { id: AGE_FIELD, variable: AGE, prompt: { es: '¿Cuántos años?' } },
        ],
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    await formEditor();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Type the question of each field.'),
    ).toBeInTheDocument();
  });

  it('names the field that has a problem, and selects it', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: [
          TWO_FIELDS[0],
          { id: AGE_FIELD, variable: AGE, prompt: { es: '¿Cuántos años?' } },
        ],
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();

    expect(await harness.submit()).toBeNull();

    // The list of problems finds the form's fields at this field, and names
    // the field by its attribute.
    const age = blockFor(editor, AGE_FIELD);
    await waitFor(() =>
      expect(
        age.querySelector('[data-field-path="form.fields"]'),
      ).not.toBeNull(),
    );
    expect(
      document.querySelectorAll('[data-field-path="form.fields"]'),
    ).toHaveLength(1);
    expect(age.querySelector('label')).toHaveTextContent('Field “age”');
    // And the refused save selects it.
    await waitFor(() => {
      expect(editor).toHaveFocus();
      expect(age).toHaveAttribute('data-selected');
    });
  });

  it('selects the field that the refusal names when an earlier field has another problem', async () => {
    const UNCHOSEN = testId('field/unchosen');
    const harness = renderStageEditor(
      alterFormWith({
        // The age field, first, has no question; the last has no attribute,
        // which the refusal names first.
        content: {
          'en-US': `${ENGLISH_DOCUMENT}\n\n${fieldBlockMarkdown(UNCHOSEN)}`,
        },
        fields: [
          TWO_FIELDS[0],
          { id: AGE_FIELD, variable: AGE, prompt: { es: '¿Cuántos años?' } },
          { id: UNCHOSEN, variable: '', prompt: { 'en-US': 'Where?' } },
        ],
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Choose an attribute for this field.'),
    ).toBeInTheDocument();

    const unchosen = blockFor(editor, UNCHOSEN);
    await waitFor(() =>
      expect(
        unchosen.querySelector('[data-field-path="form.fields"]'),
      ).not.toBeNull(),
    );
    expect(
      document.querySelectorAll('[data-field-path="form.fields"]'),
    ).toHaveLength(1);
  });

  it('discards the attribute changes made in the form when the stage is cancelled', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: TWO_FIELDS.map((field) => ({
          ...field,
          prompt: { 'en-US': field.prompt['en-US'] },
        })),
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();
    const componentOf = (
      codebook: ReturnType<typeof harness.hostCodebook>,
    ): unknown => {
      const variable: unknown =
        codebook.node?.[PERSON]?.variables?.[RELATIONSHIP];
      return typeof variable === 'object' && variable !== null
        ? Reflect.get(variable, 'component')
        : undefined;
    };
    const before = componentOf(harness.hostCodebook());

    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);
    await chooseControl(harness, popup, 'Text Area');
    await waitFor(() =>
      expect(componentOf(harness.editorCodebook())).toBe('TextArea'),
    );
    // The field names the control it is collected with now.
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Area',
    );
    // Kept with the stage, not yet written to the protocol.
    expect(componentOf(harness.hostCodebook())).toBe(before);

    await harness.cancel();

    expect(componentOf(harness.hostCodebook())).toBe(before);
    expect(
      within(document.body).queryByRole('group', { name: 'Field settings' }),
    ).toBeNull();
  });
});

/** The view of the field `fieldId` says that the field has a problem. */
const flaggedIn = (editor: HTMLElement, fieldId: string) =>
  blockFor(editor, fieldId).querySelector('[data-field-invalid]') !== null;

describe('a field block with a problem', () => {
  const questionless = {
    content: { 'en-US': ENGLISH_DOCUMENT },
    fields: [TWO_FIELDS[0], { id: AGE_FIELD, variable: AGE, prompt: {} }],
  };

  it('says so once the form’s problems are shown, for that field only, until it is put right', async () => {
    const harness = renderStageEditor(alterFormWith(questionless));
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();

    expect(await harness.submit()).toBeNull();
    await waitFor(() => expect(flaggedIn(editor, AGE_FIELD)).toBe(true));
    expect(flaggedIn(editor, RELATIONSHIP_FIELD)).toBe(false);

    await caretInQuestion(harness, editor, AGE_FIELD);
    await harness.user.keyboard('How old are they?');
    await waitFor(() => expect(flaggedIn(editor, AGE_FIELD)).toBe(false));
  });

  it('says so while no input control can collect its attribute', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: [
          TWO_FIELDS[0],
          {
            id: AGE_FIELD,
            variable: LOCATION,
            prompt: { 'en-US': 'Where are they?' },
          },
        ],
      }),
    );
    await harness.opened();
    const editor = await formEditor();
    await waitFor(() => expect(flaggedIn(editor, AGE_FIELD)).toBe(true));
    expect(flaggedIn(editor, RELATIONSHIP_FIELD)).toBe(false);
  });
});

describe('the actions row of a field block', () => {
  const openTwoFields = async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: TWO_FIELDS,
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();
    return { harness, editor };
  };

  it('selects the field for a click outside its question, but not for a drag that begins in the question and ends on the box', async () => {
    const { editor } = await openTwoFields();
    const block = blockFor(editor, AGE_FIELD);
    const question = block.querySelector<HTMLElement>('[data-field-label]');
    const row = block.querySelector<HTMLElement>(
      '[data-field-block] > [contenteditable="false"]',
    );
    if (question === null || row === null) throw new Error('No field parts');
    // Marked as the editor selects it, before the view draws it selected.
    const selected = () =>
      editor.querySelector('.ProseMirror-selectednode')?.contains(block) ===
      true;

    // A browser sends the click of a drag to the element that contains both
    // ends: here the box, whose padding is where the drag was released.
    fireEvent.mouseDown(question);
    fireEvent.mouseUp(block);
    fireEvent.click(block);
    expect(selected()).toBe(false);

    fireEvent.mouseDown(row);
    fireEvent.mouseUp(row);
    fireEvent.click(row);
    expect(selected()).toBe(true);
  });

  it('opens the field’s settings from the attribute’s pill', async () => {
    const { harness, editor } = await openTwoFields();
    const pill = blockFor(
      editor,
      RELATIONSHIP_FIELD,
    ).querySelector<HTMLElement>('[data-attribute-pill]');
    if (pill === null) throw new Error('No attribute pill');
    // Out of the Tab order: the settings button is the keyboard's way.
    expect(pill).toHaveAttribute('tabindex', '-1');
    await harness.user.click(pill);
    await screen.findByRole('group', { name: 'Field settings' });
  });

  it('keeps the "Choose an attribute" pill of a field that is not being worked on out of the Tab order', async () => {
    const NEW_FIELD = testId('x');
    const harness = renderStageEditor(
      alterFormWith({
        content: {
          'en-US': `${ENGLISH_DOCUMENT}\n\n${fieldBlockMarkdown(NEW_FIELD)}`,
        },
        fields: [
          ...TWO_FIELDS,
          { id: NEW_FIELD, variable: '', prompt: { 'en-US': 'Where?' } },
        ],
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();
    const choose = blockFor(editor, NEW_FIELD).querySelector<HTMLElement>(
      '[data-choose-attribute]',
    );
    if (choose === null) throw new Error('No "Choose an attribute" pill');

    // Tab from the question of another field leaves that field's text: it
    // does not jump to the pill of the last field in the form.
    await caretInQuestion(harness, editor, RELATIONSHIP_FIELD);
    await harness.user.tab();
    expect(document.activeElement).not.toBe(choose);
    expect(choose).toHaveAttribute('tabindex', '-1');
  });

  it('never has the field’s settings and its input control popup open together', async () => {
    const { harness, editor } = await openTwoFields();
    const settingsOpen = () =>
      screen.queryByRole('group', { name: 'Field settings' }) !== null;
    const controlsOpen = () =>
      screen.queryByRole('group', { name: 'Input control' }) !== null;

    const pill = blockFor(editor, AGE_FIELD).querySelector<HTMLElement>(
      '[data-attribute-pill]',
    );
    if (pill === null) throw new Error('No attribute pill');
    await harness.user.click(pill);
    await waitFor(() => expect(settingsOpen()).toBe(true));

    await openControlPopup(harness, editor, AGE_FIELD);
    await waitFor(() => expect(settingsOpen()).toBe(false));
    expect(controlsOpen()).toBe(true);

    // A click alone (no press first), which no popup takes as a press
    // outside it: only the field closes the list as its settings open.
    fireEvent.click(pill);
    await waitFor(() => expect(settingsOpen()).toBe(true));
    expect(controlsOpen()).toBe(false);
  });
});

describe('what the Field button puts in', () => {
  const centred = (spy: MockInstance<Element['scrollIntoView']>) =>
    spy.mock.calls.flatMap((call, index) => {
      const [options] = call;
      const context: unknown = spy.mock.contexts[index];
      return typeof options === 'object' &&
        options.block === 'center' &&
        context instanceof Element
        ? [context]
        : [];
    });

  it('is scrolled to the middle of the page, and not again once its attribute is chosen', async () => {
    const harness = renderStageEditor(
      alterFormWith({
        content: { 'en-US': ENGLISH_DOCUMENT },
        fields: TWO_FIELDS,
      }),
    );
    await harness.opened();
    giveAgeAControl(harness);
    const editor = await formEditor();
    await caretInQuestion(harness, editor, RELATIONSHIP_FIELD);
    await harness.user.keyboard('{Escape}');
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    try {
      await harness.user.click(screen.getByRole('button', { name: 'Field' }));
      const picker = await insertPicker();
      const fieldId = picker.getAttribute('data-field-insert-picker') ?? '';
      await waitFor(() => expect(centred(scrolled)).toHaveLength(1));
      const [element] = centred(scrolled);
      // The new block itself, not the line its question is on.
      expect(element?.contains(blockFor(editor, fieldId))).toBe(true);
      expect(element?.closest('[data-field-label]')).toBeNull();

      await harness.user.click(
        await within(picker).findByRole('option', { name: /name/ }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('group', { name: 'Choose an attribute' }),
        ).toBeNull(),
      );
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      expect(centred(scrolled)).toHaveLength(1);
    } finally {
      scrolled.mockRestore();
    }
  });
});
