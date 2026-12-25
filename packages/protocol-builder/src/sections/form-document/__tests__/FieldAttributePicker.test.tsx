import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { writeInto } from '../../../editors/__tests__/writeInto.ts';
import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import FormDocumentSection from '../FormDocumentSection.tsx';
import {
  attributeList,
  attributePillOf,
  attributeRow,
  blockFor,
  caretAtEndOfFirstParagraph,
  caretReachesQuestion,
  chooseControl,
  closeFieldSettings,
  controlTriggerOf,
  fieldInSettings,
  fieldSettings,
  formEditor,
  noAttributeList,
  noFieldSettings,
  openedSettings,
  offeredIn,
  reasonIn,
  selectField,
  settingsButtonOf,
} from './formDocumentTesting.ts';

// A refusal of the control's write (see `FieldControlPicker.test.tsx`).
const refuseControl = vi.hoisted(() => ({
  message: undefined as string | undefined,
}));

vi.mock('../fieldCodebookWrites.ts', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../fieldCodebookWrites.ts')>();
  return {
    ...actual,
    useFieldCodebookWrites: (
      ...args: Parameters<typeof actual.useFieldCodebookWrites>
    ) => {
      const writes = actual.useFieldCodebookWrites(...args);
      return {
        ...writes,
        setControl: (variableId: string, component: string) =>
          refuseControl.message === undefined
            ? writes.setControl(variableId, component)
            : Promise.resolve({
                status: 'refused' as const,
                message: refuseControl.message,
              }),
      };
    },
  };
});

const PERSON = fixtureTypeId('node', 'person');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');

const FIXTURE = loadFixtureStage('alter-form-1');
const FIXTURE_FORM = FIXTURE.fields.form as Readonly<{
  content: Readonly<Record<string, string>>;
  fields: readonly Readonly<{ id: string; variable: string }>[];
}>;
const [FIRST_FIELD] = FIXTURE_FORM.fields;

const openForm = async () => {
  const harness = renderStageEditor({
    stageId: 'alter-form-1',
    sections: <FormDocumentSection subject="node" />,
  });
  await harness.opened();
  const editor = await formEditor();
  return { harness, editor };
};

/** The fixture's form with a paragraph of text before and after its fields. */
const openFormWithText = async () => {
  const content = Object.fromEntries(
    Object.entries(FIXTURE_FORM.content).map(([locale, markdown]) => [
      locale,
      `First words.\n\n${markdown}\n\nLast words.`,
    ]),
  );
  const harness = renderStageEditor({
    stage: {
      ...FIXTURE,
      fields: { ...FIXTURE.fields, form: { ...FIXTURE_FORM, content } },
    },
    sections: <FormDocumentSection subject="node" />,
  });
  await harness.opened();
  const editor = await formEditor();
  return { harness, editor };
};

const activeElement = () =>
  document.activeElement instanceof HTMLElement ? document.activeElement : null;

const fieldBlocks = (editor: HTMLElement) =>
  editor.querySelectorAll('[data-field-block-view]');

/**
 * Presses a field's question as a pointer does: the caret is put in it as
 * the press goes down, before the editor reads it, as jsdom places no caret
 * for a press.
 *
 * The editor also reads what is under the pointer, which jsdom cannot
 * place: it is told that the question is. Otherwise it reads a press more
 * than half a second after the last one (as on a loaded machine) as a press
 * at the start of the form, before the first field, and moves the selection
 * out of the new field, which closes its list.
 */
const pressQuestion = async (
  harness: ReturnType<typeof renderStageEditor>,
  question: HTMLElement,
) => {
  const caretInQuestion = () => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    const range = document.createRange();
    range.setStart(question, 0);
    range.collapse(true);
    selection?.addRange(range);
  };
  const original = document.elementFromPoint.bind(document);
  document.elementFromPoint = () => question;
  document.addEventListener('click', caretInQuestion, { capture: true });
  try {
    await harness.user.click(question);
  } finally {
    document.removeEventListener('click', caretInQuestion, { capture: true });
    document.elementFromPoint = original;
  }
};

/** The settings button in the tab of `block`. */
const settingsButtonIn = (block: HTMLElement) =>
  within(block).findByRole('button', { name: 'Field settings' });

/**
 * Closes the attribute list that is open in the settings, which stay open.
 *
 * For a test of a press outside the settings. In a browser, the list gives
 * the keyboard back to its field before the press moves it; user-event moves
 * it first, so the list would take it back from what was pressed.
 */
const closeAttributeList = async (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  await harness.user.keyboard('{Escape}');
  await waitFor(() => noAttributeList());
};

describe('the settings of a new field', () => {
  // The settings open over the page at the settings button in the new
  // field's tab, with the attribute list open and the keyboard in its search
  // box. The settings button says that they are open; the Insert button's own
  // menu stays closed.
  it.each([
    {
      insertWith: 'the Insert menu',
      insert: (harness: ReturnType<typeof renderStageEditor>) =>
        chooseFromInsertMenu(harness.user, /^Form field/),
    },
    {
      insertWith: 'Mod-Shift-F',
      // jsdom is not a Mac, so Mod is Control.
      insert: (harness: ReturnType<typeof renderStageEditor>) =>
        harness.user.keyboard('{Control>}{Shift>}f{/Shift}{/Control}'),
    },
  ])(
    'open with the keyboard in the attribute list when $insertWith put the field in',
    async ({ insert }) => {
      const { harness, editor } = await openForm();
      if (FIRST_FIELD === undefined) {
        throw new Error('The fixture has no field.');
      }
      await selectField(harness, editor, FIRST_FIELD.id);

      await insert(harness);

      // The search box of the list has the keyboard.
      await attributeList();
      expect(fieldBlocks(editor)).toHaveLength(3);
      const fieldId = await fieldInSettings();
      const newBlock = blockFor(editor, fieldId);
      expect(newBlock).toContainElement(await openedSettings());
      // The attribute is all that can be set until the field has one.
      expect((await fieldSettings()).queryByRole('switch')).toBeNull();
      expect(await settingsButtonOf(editor, fieldId)).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(await attributePillOf(editor, fieldId)).toHaveTextContent(
        'Choose an attribute',
      );
      expect(screen.getByRole('button', { name: 'Insert' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    },
  );

  it('offers Field in the Insert menu', async () => {
    const { harness } = await openForm();

    await harness.user.click(screen.getByRole('button', { name: 'Insert' }));

    expect(
      await screen.findByRole('menuitem', { name: /^Form field/ }),
    ).toBeInTheDocument();
  });

  it('puts a field in when “/fie” is typed and Enter pressed', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);

    await harness.user.keyboard(' /fie');
    const list = await screen.findByRole('listbox', { name: 'Insert' });
    expect(
      within(list).getByRole('option', { name: /^Form field/ }),
    ).toHaveAttribute('aria-selected', 'true');
    await harness.user.keyboard('{Enter}');

    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(editor).not.toHaveTextContent('/fie');
  });

  // A press in the field goes on working on it, so the field and its settings
  // stay although it is still empty: what is typed next is its question.
  it('stay open, with the new field, when its own question is pressed, and the question is typed there', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.keyboard('{Control>}{Shift>}f{/Shift}{/Control}');
    await attributeList();
    const newBlock = blockFor(editor, await fieldInSettings());
    expect(fieldBlocks(editor)).toHaveLength(3);

    // Pressed to type the question: a press outside the settings, but in
    // the block they are for.
    const question = newBlock.querySelector<HTMLElement>('[data-field-label]');
    if (question === null) throw new Error('The new field has no question.');
    await closeAttributeList(harness);
    await pressQuestion(harness, question);
    await waitFor(() => expect(editor).toHaveFocus());

    expect(newBlock).toContainElement(await openedSettings());
    expect(fieldBlocks(editor)).toHaveLength(3);
    await harness.user.keyboard('QQ');
    await waitFor(() => expect(question).toHaveTextContent('QQ'));
  });

  it('take away the new field when they are dismissed untouched', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);

    // One Escape closes the list, and the next the settings.
    await harness.user.keyboard('{Escape}');
    await waitFor(() => noAttributeList());
    expect(await fieldSettings()).toBeDefined();
    expect(fieldBlocks(editor)).toHaveLength(3);
    await harness.user.keyboard('{Escape}');

    await waitFor(() => noFieldSettings());
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    // Escape gives the keyboard back to the text.
    expect(editor).toHaveFocus();
    const saved = await harness.submit();
    expect(saved?.stageDocument.form).toEqual(FIXTURE_FORM);
  });

  // A press on another control of the stage editor, such as the stage's
  // name, dismisses the settings and takes the empty field away, and leaves the
  // keyboard in that control: what is typed next goes there, not into the
  // form at the caret.
  it('leave the keyboard in another control that a press dismisses them for', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    const stageName = document.createElement('input');
    stageName.setAttribute('aria-label', 'Stage name');
    stageName.value = 'Ego Form';
    document.body.append(stageName);
    try {
      await selectField(harness, editor, FIRST_FIELD.id);
      await chooseFromInsertMenu(harness.user, /^Form field/, editor);
      await attributeList();
      expect(fieldBlocks(editor)).toHaveLength(3);

      await closeAttributeList(harness);
      await harness.user.click(stageName);
      await waitFor(() => noFieldSettings());
      await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
      await harness.user.keyboard('QQ');

      expect(stageName).toHaveFocus();
      expect(stageName).toHaveValue('Ego FormQQ');
      expect(editor.textContent).not.toContain('QQ');
    } finally {
      stageName.remove();
    }
  });

  // A press in the form's own text dismisses the settings and takes the empty
  // field away, and leaves the caret where the press put it. The browser
  // moves the caret as the press goes down, before the editor reads it, so
  // the press is played here as the browser plays it: the caret is already
  // at the start of the paragraph pressed when they are told of the
  // press.
  it('leave the caret where a press in the form’s text put it', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await closeAttributeList(harness);
    const pressed = [...editor.querySelectorAll<HTMLElement>(':scope > p')].at(
      -1,
    );
    const pressedText = pressed?.firstChild;
    if (pressed === undefined || pressedText === null || !pressedText) {
      throw new Error('The form has no last paragraph of text.');
    }
    expect(pressed).toHaveTextContent(/^Last words\.$/);
    const caretAtPress = () => {
      const selection = document.getSelection();
      selection?.removeAllRanges();
      const range = document.createRange();
      range.setStart(pressedText, 0);
      range.collapse(true);
      selection?.addRange(range);
    };
    document.addEventListener('click', caretAtPress, { capture: true });
    try {
      await harness.user.click(pressed);
    } finally {
      document.removeEventListener('click', caretAtPress, { capture: true });
    }
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    noFieldSettings();

    await harness.user.keyboard('QQ');

    expect(editor).toHaveFocus();
    await waitFor(() =>
      expect(editor.querySelectorAll(':scope > p')).toSatisfy(
        (paragraphs: NodeListOf<Element>) =>
          [...paragraphs].some(
            (paragraph) => paragraph.textContent === 'QQLast words.',
          ),
      ),
    );
  });

  // The press on Undo closes the settings first, which takes the field back out
  // by Undo, as if it had never been put in: that is the whole of the undo.
  // The field went in as an edit of its own, however soon after the words
  // typed before it, so those words stay; Redo can bring the field back, as
  // after any Undo.
  it('take away only the new field when Undo is pressed with them open', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.keyboard(' Hello');
    await waitFor(() => expect(editor).toHaveTextContent('First words. Hello'));
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await harness.user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    noFieldSettings();
    expect(editor).toHaveTextContent('First words. Hello');

    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(redo).not.toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(redo);
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(3));
    expect(editor).toHaveTextContent('First words. Hello');
  });

  // Undo pressed on the keyboard in the list's search box, or in the type
  // step, has nothing of their own to undo, so Chrome sends it
  // to the text that was edited last, as a `beforeinput` event. The settings
  // answer it as the press on the toolbar's Undo is answered: they close
  // and take the empty field out, and the edit made before the field
  // went in stays.
  it.each([
    { where: 'the attribute list’s search box', inTypeStep: false },
    {
      where: 'the step that asks for a new attribute’s type',
      inTypeStep: true,
    },
  ])(
    'take away only the new field when Undo is pressed on the keyboard in $where',
    async ({ inTypeStep }) => {
      const { harness, editor } = await openFormWithText();
      await caretAtEndOfFirstParagraph(harness, editor);
      await harness.user.keyboard(' Hello');
      await waitFor(() =>
        expect(editor).toHaveTextContent('First words. Hello'),
      );
      await chooseFromInsertMenu(harness.user, /^Form field/, editor);
      const picker = await attributeList();
      if (inTypeStep) {
        await harness.user.keyboard('age_y');
        await within(picker).findByRole('option', { name: /Create “age_y”/ });
        await harness.user.keyboard('{ArrowDown}{Enter}');
        await waitFor(() =>
          expect(screen.getByRole('menuitem', { name: /^Text/ })).toHaveFocus(),
        );
      }
      expect(fieldBlocks(editor)).toHaveLength(3);
      const variablesBefore = Object.keys(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      );

      // What the browser sends the text for the key.
      const undo = new InputEvent('beforeinput', {
        inputType: 'historyUndo',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        editor.dispatchEvent(undo);
      });

      expect(undo.defaultPrevented).toBe(true);
      await waitFor(() => noFieldSettings());
      await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
      expect(editor).toHaveTextContent('First words. Hello');
      expect(
        Object.keys(harness.editorCodebook().node?.[PERSON]?.variables ?? {}),
      ).toEqual(variablesBefore);
    },
  );

  // A press on the settings button while they are open closes them, as it
  // does for the settings of every block.
  // The field stays, still empty: the researcher may mean to write its
  // question first.
  it('keep the new field, still empty, when their button is pressed again', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    const added = newBlockIn(editor);
    expect(fieldBlocks(editor)).toHaveLength(3);

    const button = await settingsButtonIn(added);
    await harness.user.click(button);

    await waitFor(() => noFieldSettings());
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(newBlockIn(editor)).toBe(added);
    expect(button).toHaveAttribute('aria-expanded', 'false');

    // Pressed again, the button opens them again, at the attribute list.
    await harness.user.click(button);
    await attributeList();
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  // Where the text has changed since the field went in, closing the settings
  // cannot take the field back out as if it had never been put in, so it
  // removes the empty field as an ordinary change. That removal is still
  // the one change that the press on Undo makes: the undo does not bring
  // the field back, and there is nothing to redo.
  it('remove the empty field, and nothing more, when Undo is pressed with them opened again', async () => {
    const { harness, editor } = await openFormWithText();
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    const added = newBlockIn(editor);
    await harness.user.click(await settingsButtonIn(added));
    await waitFor(() => noFieldSettings());
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.keyboard(' Typed');
    await waitFor(() => expect(editor).toHaveTextContent('First words. Typed'));
    await selectField(
      harness,
      editor,
      added.getAttribute('data-field-id') ?? '',
    );
    await harness.user.click(await settingsButtonIn(added));
    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await harness.user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => noFieldSettings());
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    expect(added.isConnected).toBe(false);
    expect(editor).toHaveTextContent('First words. Typed');
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  // A press whose button comes up in the frame it went down in, as a
  // tap-to-click does: the settings close at its click, before any frame. The
  // pressed field is selected, and the new field is taken out, as after a
  // slower press, rather than the caret going back to where the new field
  // was put in.
  it('are dismissed by a press released at once on another field’s box, which selects that field', async () => {
    const { harness, editor } = await openFormWithText();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await caretAtEndOfFirstParagraph(harness, editor);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    expect(fieldBlocks(editor)).toHaveLength(3);

    const pressed = blockFor(editor, FIRST_FIELD.id);
    act(() => {
      fireEvent.pointerDown(pressed, { button: 0, pointerType: 'mouse' });
      fireEvent.mouseDown(pressed, { button: 0 });
      fireEvent.pointerUp(pressed, { button: 0, pointerType: 'mouse' });
      fireEvent.mouseUp(pressed, { button: 0 });
      fireEvent.click(pressed, { button: 0 });
    });

    await waitFor(() => noFieldSettings());
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    expect(blockFor(editor, FIRST_FIELD.id)).toHaveAttribute('data-selected');
  });

  // As every attribute list does (`VariablePickerList`): an attribute that cannot be chosen
  // is disabled in its place, and says why once it is chosen.
  it('lists each attribute that cannot be chosen among the others, saying why once it is chosen', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);

    const reason = 'Another field on this stage already uses this attribute.';
    const taken = await attributeRow('relationship_to_ego');
    expect(taken).toHaveAttribute('aria-disabled', 'true');
    expect(taken).not.toHaveTextContent(reason);
    await harness.user.click(taken);
    await waitFor(() => expect(taken).toHaveTextContent(reason));

    const locationRow = await attributeRow('location');
    expect(locationRow).toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(locationRow);
    await waitFor(() =>
      expect(locationRow).toHaveTextContent(
        'A form cannot collect Location attributes.',
      ),
    );
    const age = await attributeRow('age');
    expect(age).not.toHaveAttribute('aria-disabled', 'true');
    expect(taken.closest('[data-attribute-group]')).toBe(
      age.closest('[data-attribute-group]'),
    );
  });

  it('heads the attributes as the Insert attribute menu does: the node, with its type colour', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);

    const picker = await attributeList();
    const heading = picker.querySelector<HTMLElement>(
      '[data-entity-heading="node"]',
    );
    expect(heading).toHaveTextContent(/^Node$/);
    const dot = heading?.querySelector<HTMLElement>('span');
    expect(dot?.style.backgroundColor).toMatch(/\S/);
    expect(within(picker).getByText('Attributes')).toBeInTheDocument();
  });

  it('gives the new field the attribute chosen, which the save writes', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);

    await harness.user.click(await attributeRow('age'));

    // The rest of the settings appear, and stay open with the keyboard on the
    // attribute, until they are dismissed.
    const settings = await fieldSettings();
    expect(
      await settings.findByRole('switch', { name: 'Show validation hints' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(settings.getByRole('combobox', { name: /age/ })).toHaveFocus(),
    );
    await closeFieldSettings(harness);
    const added = [...fieldBlocks(editor)].find(
      (frame) =>
        !FIXTURE_FORM.fields.some(
          (field) => field.id === frame.getAttribute('data-field-id'),
        ),
    );
    if (added === undefined) throw new Error('No field was added.');
    // The caret is in the new field's question, where the next words go.
    await harness.user.keyboard('How old are they?');
    // Escape leaves the question and selects the field, whose tab names its
    // attribute.
    await harness.user.keyboard('{Escape}');
    expect(
      await within(added as HTMLElement).findByText('age'),
    ).toBeInTheDocument();

    // `age` is stored with no input control, and a form needs one: the field
    // that takes it gives it the only control its type offers, so the
    // block draws that control and the save is not refused for it.
    const componentOfAge = (
      codebook: ReturnType<typeof harness.hostCodebook>,
    ) =>
      Reflect.get(codebook.node?.[PERSON]?.variables?.[AGE] ?? {}, 'component');
    expect(componentOfAge(harness.hostCodebook())).toBeUndefined();
    await waitFor(() =>
      expect(componentOfAge(harness.editorCodebook())).toBe('Number'),
    );
    expect(
      added.querySelector('[data-field-control-trigger]'),
    ).toHaveAccessibleName('Input control: Number Input');
    expect(added.querySelector('[data-field-invalid]')).toBeNull();

    const saved = await harness.submit();
    const fields = (
      saved?.stageDocument.form as
        | Readonly<{ fields: readonly Record<string, unknown>[] }>
        | undefined
    )?.fields;
    expect(fields?.at(-1)).toEqual({
      id: added.getAttribute('data-field-id'),
      variable: AGE,
      prompt: { 'en-US': 'How old are they?' },
    });
    expect(componentOfAge(harness.hostCodebook())).toBe('Number');
  });

  // The default control is the editor's, not the researcher's: a control
  // that a collaborator chooses for the attribute before the stage is saved
  // is not written over by it (`StagedSection.fills`).
  it('keeps a control that a collaborator gives the attribute after the field gave it the default', async () => {
    const { harness, editor } = await openForm();
    const name = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'name',
    );
    const componentIn = (codebook: ReturnType<typeof harness.hostCodebook>) =>
      Reflect.get(
        codebook.node?.[PERSON]?.variables?.[name] ?? {},
        'component',
      );
    /** A collaborator's revision of the attribute's control. */
    const collaboratorSets = (component: string | undefined) => {
      const section = harness.hostCodebook().node?.[PERSON];
      const variables = section?.variables;
      const held = variables?.[name];
      if (section === undefined || held === undefined) {
        throw new Error('No name attribute.');
      }
      const { component: _replaced, ...rest } = held as Record<string, unknown>;
      harness.receiveCodebookUpdate({
        node: {
          [PERSON]: {
            ...section,
            variables: {
              ...variables,
              [name]: {
                ...rest,
                ...(component === undefined ? {} : { component }),
              },
            },
          },
        },
      });
    };
    // Stored with no control, as `age` is.
    collaboratorSets(undefined);
    await waitFor(() =>
      expect(componentIn(harness.editorCodebook())).toBeUndefined(),
    );

    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await harness.user.click(await attributeRow('name'));
    await waitFor(() =>
      expect(componentIn(harness.editorCodebook())).toBe('Text'),
    );

    collaboratorSets('TextArea');
    await waitFor(() =>
      expect(componentIn(harness.editorCodebook())).toBe('TextArea'),
    );
    await harness.submit();
    expect(componentIn(harness.hostCodebook())).toBe('TextArea');
  });

  it('keeps a field with a question when dismissed, and refuses to save it without an attribute', async () => {
    const unfinished = testId('field/unfinished');
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              'en-US': `${FIXTURE_FORM.content['en-US'] ?? ''}\n\n${fieldBlockMarkdown(unfinished)}`,
            },
            fields: [
              ...FIXTURE_FORM.fields,
              {
                id: unfinished,
                variable: '',
                prompt: { 'en-US': 'Where did you meet?' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    const editor = await formEditor();

    // Its settings choose one.
    await selectField(harness, editor, unfinished);
    const button = await settingsButtonOf(editor, unfinished);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await harness.user.click(button);
    await attributeList();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await closeFieldSettings(harness);
    // The field was not just put in, so the keyboard goes to the button.
    expect(button).toHaveFocus();

    expect(blockFor(editor, unfinished)).toBeInTheDocument();

    // A click on the field itself, which is not part of the rows inside it,
    // opens them too.
    await harness.user.click(blockFor(editor, unfinished));
    await attributeList();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await closeFieldSettings(harness);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Choose an attribute for this field.'),
    ).toBeInTheDocument();
  });
});

/**
 * Asks for a new attribute named `name` of `type` in the settings of a field
 * put in from the Insert menu.
 */
const createIn = async (
  harness: ReturnType<typeof renderStageEditor>,
  name: string,
  type: string,
) => {
  await chooseFromInsertMenu(harness.user, /^Form field/, await formEditor());
  const picker = await attributeList();
  await harness.user.type(within(picker).getByRole('combobox'), name);
  await harness.user.click(
    await within(picker).findByRole('option', {
      name: new RegExp(`Create “${name}”`),
    }),
  );
  // jsdom puts no space between the type's name and its description.
  await harness.user.click(
    await (
      await fieldSettings()
    ).findByRole('menuitem', {
      name: new RegExp(`^${type}`),
    }),
  );
};

describe('a new attribute of a type with options', () => {
  it.each(['Categorical', 'Ordinal', 'Scalar'])(
    'opens the codebook editor for a %s attribute',
    async (type) => {
      const { harness, editor } = await openForm();
      if (FIRST_FIELD === undefined) {
        throw new Error('The fixture has no field.');
      }
      await selectField(harness, editor, FIRST_FIELD.id);
      await createIn(harness, 'favourite_colour', type);

      // The codebook's own editor asks for the rest of the attribute, and
      // the new field waits for it.
      expect(
        await screen.findByRole('dialog', { name: /favourite_colour/ }),
      ).toBeVisible();
      expect(fieldBlocks(editor)).toHaveLength(3);
    },
  );

  it('goes back to its type, with the settings still open, when its editor is cancelled', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) {
      throw new Error('The fixture has no field.');
    }
    await selectField(harness, editor, FIRST_FIELD.id);
    await createIn(harness, 'favourite_colour', 'Categorical');
    await screen.findByRole('dialog', { name: /favourite_colour/ });

    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /favourite_colour/ }),
      ).not.toBeInTheDocument(),
    );

    const settings = await fieldSettings();
    await waitFor(() =>
      expect(
        settings.getByRole('menuitem', { name: /^Categorical/ }),
      ).toHaveFocus(),
    );
    expect(fieldBlocks(editor)).toHaveLength(3);
  });

  it('makes the attribute with the first control its type offers, which a form needs', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) {
      throw new Error('The fixture has no field.');
    }
    await selectField(harness, editor, FIRST_FIELD.id);
    await createIn(harness, 'favourite_colour', 'Categorical');
    await screen.findByRole('dialog', { name: /favourite_colour/ });
    for (const [label, value] of [
      ['Red', 'red'],
      ['Blue', 'blue'],
    ]) {
      await harness.user.click(
        screen.getByRole('button', { name: 'Create new option' }),
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: 'Label' }),
        label ?? '',
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: 'Value' }),
        value ?? '',
      );
    }
    await harness.user.click(
      screen.getByRole('button', { name: 'Create attribute' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /favourite_colour/ }),
      ).not.toBeInTheDocument(),
    );

    const created = Object.values(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find((variable) => variable.name === 'favourite_colour');
    expect(created).toMatchObject({
      type: 'categorical',
      component: 'CheckboxGroup',
    });
  });

  it('opens the codebook editor for the first attribute of the participant', async () => {
    const harness = renderStageEditor({
      stageId: 'ego-form-1',
      sections: <FormDocumentSection subject="ego" />,
    });
    await harness.opened();
    // The protocol has asked the participant nothing yet, so it has no
    // section for the participant's attributes.
    act(() => harness.receiveCodebookUpdate({ ego: null }));
    expect(
      Object.keys(harness.protocolSections()).some((id) => id.includes('Ego')),
    ).toBe(false);
    const editor = await formEditor();
    await harness.user.click(editor);

    await createIn(harness, 'favourite_colour', 'Categorical');

    expect(
      await screen.findByRole('dialog', { name: /favourite_colour/ }),
    ).toBeVisible();
  });
});

/** The block of the field that the test put in. */
const newBlockIn = (editor: HTMLElement): HTMLElement => {
  const added = [...fieldBlocks(editor)].find(
    (frame) =>
      !FIXTURE_FORM.fields.some(
        (field) => field.id === frame.getAttribute('data-field-id'),
      ),
  );
  if (!(added instanceof HTMLElement)) throw new Error('No field was added.');
  return added;
};

describe('a new attribute that a name and a type finish', () => {
  it('is made with its type, and the new field collects it', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await createIn(harness, 'nickname', 'Text');

    // The settings stay open, with the keyboard on the attribute.
    const settings = await fieldSettings();
    await waitFor(() =>
      expect(
        settings.getByRole('combobox', { name: /nickname/ }),
      ).toHaveFocus(),
    );
    await closeFieldSettings(harness);
    await caretReachesQuestion(
      newBlockIn(editor).getAttribute('data-field-id') ?? '',
    );
    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === 'nickname');
    expect(created?.[1]).toMatchObject({ type: 'text', component: 'Text' });
    expect(created).toBeDefined();
    const added = newBlockIn(editor);
    expect(added).not.toHaveAttribute('data-indeterminate');
    // Escape leaves the question and selects the field, whose tab names its
    // attribute.
    await harness.user.keyboard('{Escape}');
    expect(await within(added).findByText('nickname')).toBeVisible();
  });

  it('moves between the types with the arrow keys, as one stop for Tab', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    const picker = await attributeList();
    await harness.user.keyboard('nickname');
    await within(picker).findByRole('option', { name: /Create “nickname”/ });
    await harness.user.keyboard('{ArrowDown}{Enter}');

    const type = (name: RegExp) => screen.getByRole('menuitem', { name });
    await waitFor(() => expect(type(/^Text/)).toHaveFocus());
    await harness.user.keyboard('{ArrowDown}');
    expect(type(/^Number/)).toHaveFocus();
    await harness.user.keyboard('{End}');
    expect(type(/^Scalar/)).toHaveFocus();
    await harness.user.keyboard('{ArrowDown}');
    expect(type(/^Text/)).toHaveFocus();
    await harness.user.keyboard('{ArrowUp}');
    expect(type(/^Scalar/)).toHaveFocus();
    await harness.user.keyboard('{Home}');
    expect(type(/^Text/)).toHaveFocus();
    // Only the row the arrows are on is a stop for Tab.
    expect(type(/^Text/)).toHaveAttribute('tabindex', '0');
    expect(type(/^Number/)).toHaveAttribute('tabindex', '-1');
    // The rows are one list of choices, which is named by its heading.
    expect(screen.getByRole('menu', { name: /nickname/ })).toContainElement(
      type(/^Text/),
    );

    // One row is highlighted at a time, and it is the row with focus:
    // whether the arrow keys or the pointer moved there.
    const highlighted = () =>
      screen
        .getAllByRole('menuitem')
        .filter((row) => row.hasAttribute('data-highlighted'));
    expect(highlighted()).toEqual([type(/^Text/)]);
    await harness.user.hover(type(/^Ordinal/));
    expect(type(/^Ordinal/)).toHaveFocus();
    expect(highlighted()).toEqual([type(/^Ordinal/)]);
    await harness.user.keyboard('{ArrowDown}');
    expect(type(/^Scalar/)).toHaveFocus();
    expect(highlighted()).toEqual([type(/^Scalar/)]);
  });

  // The settings are part of the page, so Shift+Tab leaves them for the rest
  // of the field, which is still being worked on.
  it('is chosen in settings that stay open as Shift+Tab leaves them, and that Tab comes back to', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    await attributeList();
    await harness.user.keyboard('{Escape}');
    await waitFor(() => noAttributeList());

    const settings = await openedSettings();
    const attribute = activeElement();
    expect(settings).toContainElement(attribute);
    await harness.user.tab({ shift: true });
    expect(settings).not.toContainElement(activeElement());
    expect(settings).toBeInTheDocument();
    expect(fieldBlocks(editor)).toHaveLength(3);
    await harness.user.tab();
    expect(attribute).toHaveFocus();
  });

  // The input control can be chosen before the attribute, so a press on it
  // keeps the field and its settings.
  it('keeps the new field when its input control is pressed with the settings open', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    const fieldId = await fieldInSettings();

    await closeAttributeList(harness);
    await chooseControl(harness, editor, fieldId, 'Number Input');

    expect(await fieldInSettings()).toBe(fieldId);
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(controlTriggerOf(editor, fieldId)).toHaveAccessibleName(
      'Input control: Number Input',
    );
  });

  it('can be made with the keyboard alone', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await chooseFromInsertMenu(harness.user, /^Form field/, editor);
    const askForType = async () => {
      const picker = await attributeList();
      await harness.user.keyboard('nickname');
      await within(picker).findByRole('option', { name: /Create “nickname”/ });
      await harness.user.keyboard('{ArrowDown}{Enter}');
      await waitFor(() =>
        expect(screen.getByRole('menuitem', { name: /^Text/ })).toHaveFocus(),
      );
    };

    // The type step takes the keyboard, and Back gives it to the search box
    // of the attribute list.
    await askForType();
    await harness.user.keyboard('{Shift>}{Tab}{/Shift}{Enter}');
    await askForType();
    await harness.user.keyboard('{Enter}');

    await waitFor(() =>
      expect(
        Object.values(
          harness.editorCodebook().node?.[PERSON]?.variables ?? {},
        ).some((variable) => variable.name === 'nickname'),
      ).toBe(true),
    );
    const settings = await fieldSettings();
    await waitFor(() =>
      expect(
        settings.getByRole('combobox', { name: /nickname/ }),
      ).toHaveFocus(),
    );
    await closeFieldSettings(harness);
    // Escape leaves the question and selects the field, whose tab names its
    // attribute.
    await caretReachesQuestion(
      newBlockIn(editor).getAttribute('data-field-id') ?? '',
    );
    await harness.user.keyboard('{Escape}');
    expect(
      await within(newBlockIn(editor)).findByText('nickname'),
    ).toBeVisible();
  });
});

describe('the attribute list of a field whose input control was chosen first', () => {
  const UNFINISHED = testId('field/unfinished');
  const NAME = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'name',
  );
  const LOCATION = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'location',
  );

  /** A form with a field that has an input control and no attribute. */
  const openWithControl = async (
    component: string,
    // `null` for a field with no question at all.
    prompt: string | null = 'Where did you meet?',
  ) => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            // The form's first field only: its Boolean attribute is free.
            content: {
              'en-US': `${fieldBlockMarkdown(FIRST_FIELD?.id ?? '')}\n\n${fieldBlockMarkdown(UNFINISHED)}`,
            },
            fields: [
              ...FIXTURE_FORM.fields.slice(0, 1),
              {
                id: UNFINISHED,
                variable: '',
                component,
                ...(prompt !== null && { prompt: { 'en-US': prompt } }),
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    const editor = await formEditor();
    await selectField(harness, editor, UNFINISHED);
    await harness.user.click(
      await within(blockFor(editor, UNFINISHED)).findByRole('button', {
        name: 'Field settings',
      }),
    );
    return { harness, editor, picker: await attributeList() };
  };

  const createNamed = async (
    harness: ReturnType<typeof renderStageEditor>,
    picker: HTMLElement,
    name: string,
  ) => {
    await harness.user.type(within(picker).getByRole('combobox'), name);
    await harness.user.click(
      await within(picker).findByRole('option', {
        name: new RegExp(`Create “${name}”`),
      }),
    );
  };

  const variableNamed = (
    harness: ReturnType<typeof renderStageEditor>,
    name: string,
  ) =>
    Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === name);

  it('offers only attributes of the type that the control collects, and says why for the others', async () => {
    const { harness, picker } = await openWithControl('Number');

    expect(offeredIn(picker)).toContain(AGE);
    expect(offeredIn(picker)).not.toContain(NAME);
    expect(await reasonIn(harness, picker, NAME)).toBe(
      'Number Input collects only Number attributes.',
    );
    expect(await reasonIn(harness, picker, LOCATION)).toBe(
      'A form cannot collect Location attributes.',
    );
  });

  it('creates an attribute with the type and control chosen, without asking for its type', async () => {
    const { harness, editor, picker } = await openWithControl('TextArea');

    await createNamed(harness, picker, 'notes');

    await waitFor(() => expect(variableNamed(harness, 'notes')).toBeDefined());
    expect(screen.queryByRole('menuitem', { name: /^Text/ })).toBeNull();
    const created = variableNamed(harness, 'notes');
    expect(created?.[1]).toMatchObject({ type: 'text', component: 'TextArea' });
    await waitFor(() =>
      expect(blockFor(editor, UNFINISHED)).not.toHaveAttribute(
        'data-indeterminate',
      ),
    );
    const saved = await harness.submit();
    const form = saved?.stageDocument.form as
      | Readonly<{ fields: readonly Record<string, unknown>[] }>
      | undefined;
    expect(form?.fields.find((field) => field.id === UNFINISHED)).toEqual({
      id: UNFINISHED,
      variable: created?.[0],
      prompt: { 'en-US': 'Where did you meet?' },
    });
  });

  it('opens the codebook editor for a type with options, with the control chosen', async () => {
    const { harness, picker } = await openWithControl('ToggleButtonGroup');

    await createNamed(harness, picker, 'favourite_colour');

    expect(
      await screen.findByRole('dialog', { name: /favourite_colour/ }),
    ).toBeVisible();
    for (const [label, value] of [
      ['Red', 'red'],
      ['Blue', 'blue'],
    ]) {
      await harness.user.click(
        screen.getByRole('button', { name: 'Create new option' }),
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: 'Label' }),
        label ?? '',
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: 'Value' }),
        value ?? '',
      );
    }
    await harness.user.click(
      screen.getByRole('button', { name: 'Create attribute' }),
    );

    await waitFor(() =>
      expect(variableNamed(harness, 'favourite_colour')?.[1]).toMatchObject({
        type: 'categorical',
        component: 'ToggleButtonGroup',
      }),
    );
  });

  it('goes back to the settings when the codebook editor is cancelled', async () => {
    const { harness, picker } = await openWithControl('ToggleButtonGroup');
    await createNamed(harness, picker, 'favourite_colour');
    await screen.findByRole('dialog', { name: /favourite_colour/ });

    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /favourite_colour/ }),
      ).not.toBeInTheDocument(),
    );

    const settings = await fieldSettings();
    await waitFor(() =>
      expect(
        settings.getByRole('combobox', { name: /^Attribute/ }),
      ).toHaveFocus(),
    );
  });

  it('applies the control chosen to an existing attribute that is chosen', async () => {
    const { harness, editor, picker } = await openWithControl('Toggle');

    await harness.user.click(
      within(picker).getByRole('option', { name: /^flagged/ }),
    );

    await waitFor(() =>
      expect(
        Reflect.get(variableNamed(harness, 'flagged')?.[1] ?? {}, 'component'),
      ).toBe('Toggle'),
    );
    expect(controlTriggerOf(editor, UNFINISHED)).toHaveAccessibleName(
      'Input control: Toggle',
    );
  });

  it('keeps the attribute chosen when the control cannot be applied to it, and says why under its input control', async () => {
    const { harness, editor, picker } = await openWithControl('Toggle');
    refuseControl.message = 'Robin is currently editing this attribute.';

    await harness.user.click(
      within(picker).getByRole('option', { name: /^flagged/ }),
    );

    // The refusal is shown under the control that the attribute is still
    // collected with.
    expect(
      await within(blockFor(editor, UNFINISHED)).findByRole('alert'),
    ).toHaveTextContent('Robin is currently editing this attribute.');
    expect(controlTriggerOf(editor, UNFINISHED)).toHaveAccessibleName(
      'Input control: Boolean Choice',
    );
    expect(blockFor(editor, UNFINISHED)).not.toHaveAttribute(
      'data-indeterminate',
    );
  });

  it('keeps a field that has only an input control when its settings are dismissed', async () => {
    const { harness, editor } = await openWithControl('Number', null);

    await closeFieldSettings(harness);

    expect(blockFor(editor, UNFINISHED)).toBeInTheDocument();
    expect(controlTriggerOf(editor, UNFINISHED)).toHaveAccessibleName(
      'Input control: Number Input',
    );
  });
});
