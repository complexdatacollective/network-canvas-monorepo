import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { writeInto } from '../../../editors/__tests__/writeInto.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import FormDocumentSection from '../FormDocumentSection.tsx';
import {
  attributeRow,
  blockFor,
  caretAtEndOfFirstParagraph,
  controlPopup,
  controlSelectIn,
  controlTriggerOf,
  formEditor,
  insertPicker,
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

const fieldBlocks = (editor: HTMLElement) =>
  editor.querySelectorAll('[data-field-block-view]');

// Widths that tell the Field button, a field's "Choose an attribute" pill and
// a field's block apart, as what the list stands beside: jsdom draws nothing,
// so every element is otherwise 0 by 0.
const FIELD_BUTTON_WIDTH = 87;
const PILL_WIDTH = 151;
const BLOCK_WIDTH = 640;

/** Gives the Field button, the pills and the field blocks the widths above. */
const measureAnchors = () => {
  const measure = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function boundingRect(this: HTMLElement) {
      if (this.hasAttribute('data-insert-field')) {
        return new DOMRect(0, 0, FIELD_BUTTON_WIDTH, 32);
      }
      if (this.hasAttribute('data-choose-attribute')) {
        return new DOMRect(20, 120, PILL_WIDTH, 26);
      }
      // The block's frame, or the node view that the editor draws it in.
      if (
        this.hasAttribute('data-field-block-view') ||
        this.querySelector(':scope > [data-field-block-view]') !== null
      ) {
        return new DOMRect(0, 100, BLOCK_WIDTH, 120);
      }
      return measure.call(this);
    },
  );
};

/** The width of the element that the list of `picker` stands beside. */
const anchorWidthOf = (picker: HTMLElement) =>
  picker.parentElement?.style.getPropertyValue('--anchor-width');

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  refuseControl.message = undefined;
});

describe('the attribute list of a new field', () => {
  // The list opens under the new block's own "Choose an attribute" pill,
  // which says that it is open; the Field button says nothing of it.
  it.each([
    {
      insertWith: 'the Field button',
      insert: (harness: ReturnType<typeof renderStageEditor>) =>
        harness.user.click(screen.getByRole('button', { name: 'Field' })),
    },
    {
      insertWith: 'Mod-Shift-F',
      // jsdom is not a Mac, so Mod is Control.
      insert: (harness: ReturnType<typeof renderStageEditor>) =>
        harness.user.keyboard('{Control>}{Shift>}f{/Shift}{/Control}'),
    },
  ])(
    'opens from the new block’s own pill when $insertWith put the field in',
    async ({ insert }) => {
      const { harness, editor } = await openForm();
      if (FIRST_FIELD === undefined) {
        throw new Error('The fixture has no field.');
      }
      await selectField(harness, editor, FIRST_FIELD.id);

      measureAnchors();

      await insert(harness);

      const picker = await insertPicker();
      await waitFor(() =>
        expect(anchorWidthOf(picker)).toBe(`${PILL_WIDTH}px`),
      );
      expect(fieldBlocks(editor)).toHaveLength(3);
      const newBlock = blockFor(
        editor,
        picker.getAttribute('data-field-insert-picker') ?? '',
      );
      const pill = within(newBlock).getByRole('button', {
        name: 'Choose an attribute',
      });
      expect(pill).toHaveAttribute('aria-expanded', 'true');
      expect(pill).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.getByRole('button', { name: 'Field' })).not.toHaveAttribute(
        'aria-expanded',
      );
    },
  );

  it('keeps the new field when its own question is pressed, and closes the list', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.keyboard('{Control>}{Shift>}f{/Shift}{/Control}');
    const picker = await insertPicker();
    const newBlock = blockFor(
      editor,
      picker.getAttribute('data-field-insert-picker') ?? '',
    );
    expect(fieldBlocks(editor)).toHaveLength(3);

    // Pressed to type the question: a press outside the list, but in the
    // block the list is for.
    const question = newBlock.querySelector<HTMLElement>('[data-field-label]');
    if (question === null) throw new Error('The new field has no question.');
    await harness.user.click(question);

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(newBlock.isConnected).toBe(true);
  });

  it('takes away the new field when it is dismissed untouched', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await harness.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    // Escape gives the keyboard back to the text.
    expect(editor).toHaveFocus();
    const saved = await harness.submit();
    expect(saved?.stageDocument.form).toEqual(FIXTURE_FORM);
  });

  // A press on another control of the stage editor, such as the stage's
  // name, dismisses the list and takes the empty field away, and leaves the
  // keyboard in that control: what is typed next goes there, not into the
  // form at the caret.
  it('leaves the keyboard in another control that a press dismisses the list for', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    const stageName = document.createElement('input');
    stageName.setAttribute('aria-label', 'Stage name');
    stageName.value = 'Ego Form';
    document.body.append(stageName);
    try {
      await selectField(harness, editor, FIRST_FIELD.id);
      await harness.user.click(screen.getByRole('button', { name: 'Field' }));
      await insertPicker();
      expect(fieldBlocks(editor)).toHaveLength(3);

      await harness.user.click(stageName);
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
        ).toBeNull(),
      );
      await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
      await harness.user.keyboard('QQ');

      expect(stageName).toHaveFocus();
      expect(stageName).toHaveValue('Ego FormQQ');
      expect(editor.textContent).not.toContain('QQ');
    } finally {
      stageName.remove();
    }
  });

  // A press in the form's own text dismisses the list and takes the empty
  // field away, and leaves the caret where the press put it. The browser
  // moves the caret as the press goes down, before the editor reads it, so
  // the press is played here as the browser plays it: the caret is already
  // at the start of the paragraph pressed when the list is told of the
  // press.
  it('leaves the caret where a press in the form’s text put it', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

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
    expect(
      screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
    ).toBeNull();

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

  // The press on Undo closes the list first, which takes the field back out
  // as if it had never been put in: that is the whole of the undo. The edit
  // made before the field was put in stays, and there is nothing to redo.
  it('takes away only the new field when Undo is pressed with the list open', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.keyboard(' Hello');
    await waitFor(() => expect(editor).toHaveTextContent('First words. Hello'));
    // Later than ProseMirror groups an edit with the one before (half a
    // second), so that the field goes in as an edit of its own.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 1000);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await harness.user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    expect(
      screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
    ).toBeNull();
    expect(editor).toHaveTextContent('First words. Hello');
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  // Undo pressed on the keyboard in the list's search box, or in its type
  // step, has nothing of the list's own to undo, so Chrome sends it
  // to the text that was edited last, as a `beforeinput` event. The list
  // answers it as the press on the toolbar's Undo is answered: the list
  // closes and takes the empty field out, and the edit made before the field
  // went in stays.
  it.each([
    { where: 'its search box', inTypeStep: false },
    {
      where: 'the step that asks for a new attribute’s type',
      inTypeStep: true,
    },
  ])(
    'takes away only the new field when Undo is pressed on the keyboard in $where',
    async ({ inTypeStep }) => {
      const { harness, editor } = await openFormWithText();
      await caretAtEndOfFirstParagraph(harness, editor);
      await harness.user.keyboard(' Hello');
      await waitFor(() =>
        expect(editor).toHaveTextContent('First words. Hello'),
      );
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(Date.now() + 1000);
      await harness.user.click(screen.getByRole('button', { name: 'Field' }));
      const picker = await insertPicker();
      const search = within(picker).getByRole('combobox');
      await waitFor(() => expect(search).toHaveFocus());
      if (inTypeStep) {
        await harness.user.keyboard('age_y');
        await within(picker).findByRole('option', { name: /Create “age_y”/ });
        await harness.user.keyboard('{ArrowDown}{Enter}');
        await waitFor(() =>
          expect(
            within(picker).getByRole('menuitem', { name: /^Text/ }),
          ).toHaveFocus(),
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
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
        ).toBeNull(),
      );
      await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
      expect(editor).toHaveTextContent('First words. Hello');
      expect(
        Object.keys(harness.editorCodebook().node?.[PERSON]?.variables ?? {}),
      ).toEqual(variablesBefore);
    },
  );

  // Where the text has changed since the field went in, closing the list
  // cannot take the field back out as if it had never been put in, so it
  // removes the empty field as an ordinary change. That removal is still
  // the one change that the press on Undo makes: the undo does not bring
  // the field back, and there is nothing to redo.
  it('removes the empty field, and nothing more, when Undo is pressed with the list reopened from its pill', async () => {
    const { harness, editor } = await openFormWithText();
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    const picker = await insertPicker();
    const added = blockFor(
      editor,
      picker.getAttribute('data-field-insert-picker') ?? '',
    );
    const question = added.querySelector<HTMLElement>('[data-field-label]');
    if (question === null) throw new Error('The new field has no question.');
    await harness.user.click(question);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.keyboard(' Typed');
    await waitFor(() => expect(editor).toHaveTextContent('First words. Typed'));
    await harness.user.click(
      within(added).getByRole('button', { name: 'Choose an attribute' }),
    );
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

    await harness.user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    expect(added.isConnected).toBe(false);
    expect(editor).toHaveTextContent('First words. Typed');
    expect(screen.getByRole('button', { name: 'Redo' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  // Pressing the pill moves focus out of the list into the field, which
  // closes the list as a press on the field does, and the pill then opens
  // it again: the field, still empty, is not taken away.
  it('keeps the new field when its pill is pressed with the list open', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    const added = newBlockIn(editor);

    await harness.user.click(
      within(added).getByRole('button', { name: 'Choose an attribute' }),
    );

    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(newBlockIn(editor)).toBe(added);
  });

  // With the list reopened from its pill, a press on the field's question
  // moves focus out of the list to the text as a whole, which is the only
  // part of the text that can take focus, and that closes the list before
  // the press's click. The press was still on the field: the field stays,
  // and what is typed next is its question.
  it('keeps the new field when its own question is pressed with the list reopened from its pill', async () => {
    const { harness, editor } = await openFormWithText();
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    const added = newBlockIn(editor);
    const question = added.querySelector<HTMLElement>('[data-field-label]');
    if (question === null) throw new Error('The new field has no question.');
    await harness.user.click(question);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    await harness.user.click(
      within(added).getByRole('button', { name: 'Choose an attribute' }),
    );
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

    // Where the browser puts the caret as the press goes down, in the
    // question pressed: put there before the editor reads it, as jsdom
    // places no caret for a press.
    const caretInQuestion = () => {
      const selection = document.getSelection();
      selection?.removeAllRanges();
      const range = document.createRange();
      range.setStart(question, 0);
      range.collapse(true);
      selection?.addRange(range);
    };
    document.addEventListener('click', caretInQuestion, { capture: true });
    try {
      await harness.user.click(question);
    } finally {
      document.removeEventListener('click', caretInQuestion, {
        capture: true,
      });
    }

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    expect(fieldBlocks(editor)).toHaveLength(3);
    expect(added.isConnected).toBe(true);
    await harness.user.keyboard('QQ');
    await waitFor(() => expect(question).toHaveTextContent('QQ'));
    expect(editor.querySelector(':scope > p')).toHaveTextContent(
      /^First words\.$/,
    );
  });

  // A press whose button comes up in the frame it went down in, as a
  // tap-to-click does: the list closes at its click, before any frame. The
  // pressed field is selected, and the new field is taken out, as after a
  // slower press, rather than the caret going back to where the new field
  // was put in.
  it('selects a field whose box is pressed and released at once with the list open', async () => {
    const { harness, editor } = await openFormWithText();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await caretAtEndOfFirstParagraph(harness, editor);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    await insertPicker();
    expect(fieldBlocks(editor)).toHaveLength(3);

    const pressed = blockFor(editor, FIRST_FIELD.id);
    act(() => {
      fireEvent.pointerDown(pressed, { button: 0, pointerType: 'mouse' });
      fireEvent.mouseDown(pressed, { button: 0 });
      fireEvent.pointerUp(pressed, { button: 0, pointerType: 'mouse' });
      fireEvent.mouseUp(pressed, { button: 0 });
      fireEvent.click(pressed, { button: 0 });
    });

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(fieldBlocks(editor)).toHaveLength(2));
    expect(blockFor(editor, FIRST_FIELD.id)).toHaveAttribute('data-selected');
  });

  // As the Attribute picker in a field's settings does
  // (`FIELD_PICKER_UNAVAILABLE_DISPLAY`): an attribute that cannot be chosen
  // is listed under "Not available here", and says why once it is chosen.
  it('lists each attribute that cannot be chosen after the others, saying why once it is chosen', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));

    const reason = 'Another field on this stage already uses this attribute.';
    const taken = await attributeRow('relationship_to_ego');
    expect(taken).toHaveAttribute('aria-disabled', 'true');
    expect(taken.closest('[role="group"]')).toHaveTextContent(
      'Not available here',
    );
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
    expect(age.closest('[role="group"]')).not.toHaveTextContent(
      'Not available here',
    );
  });

  it('heads the attributes as the Insert attribute menu does: the node, with its type colour', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));

    const picker = await insertPicker();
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
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));

    await harness.user.click(await attributeRow('age'));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const added = [...fieldBlocks(editor)].find(
      (frame) =>
        !FIXTURE_FORM.fields.some(
          (field) => field.id === frame.getAttribute('data-field-id'),
        ),
    );
    if (added === undefined) throw new Error('No field was added.');
    // The caret is in the new field's question, where the next words go.
    await harness.user.keyboard('How old are they?');
    // Escape leaves the question and selects the field, whose pill names
    // its attribute.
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
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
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

    // Its pill chooses one.
    await selectField(harness, editor, unfinished);
    const pill = await within(blockFor(editor, unfinished)).findByRole(
      'button',
      { name: 'Choose an attribute' },
    );
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    await harness.user.click(pill);
    await insertPicker();
    expect(pill).toHaveAttribute('aria-expanded', 'true');
    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(blockFor(editor, unfinished)).toBeInTheDocument();

    // A click on the padding of its box, which is the box's own and not
    // part of the rows inside it, opens the list too.
    await harness.user.click(blockFor(editor, unfinished));
    await insertPicker();
    expect(pill).toHaveAttribute('aria-expanded', 'true');
    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Choose an attribute for this field.'),
    ).toBeInTheDocument();
  });
});

/**
 * Asks for a new attribute named `name` of `type` in the list of a field put
 * in from the Field button.
 */
const createIn = async (
  harness: ReturnType<typeof renderStageEditor>,
  name: string,
  type: string,
) => {
  await harness.user.click(screen.getByRole('button', { name: 'Field' }));
  const picker = await insertPicker();
  await harness.user.type(within(picker).getByRole('combobox'), name);
  await harness.user.click(
    await within(picker).findByRole('option', {
      name: new RegExp(`Create “${name}”`),
    }),
  );
  // jsdom puts no space between the type's name and its description.
  await harness.user.click(
    await within(await insertPicker()).findByRole('menuitem', {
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

  it('makes the attribute with the first control its type offers, which a form needs', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) {
      throw new Error('The fixture has no field.');
    }
    await selectField(harness, editor, FIRST_FIELD.id);
    await createIn(harness, 'favourite_colour', 'Categorical');
    await screen.findByRole('dialog', { name: /favourite_colour/ });
    for (const [index, [label, value]] of [
      ['Red', 'red'],
      ['Blue', 'blue'],
    ].entries()) {
      const position = index + 1;
      await harness.user.click(
        screen.getByRole('button', { name: 'Create new option' }),
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: `Option ${position} label` }),
        label ?? '',
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: `Option ${position} value` }),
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

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === 'nickname');
    expect(created?.[1]).toMatchObject({ type: 'text', component: 'Text' });
    expect(created).toBeDefined();
    const added = newBlockIn(editor);
    expect(added).not.toHaveAttribute('data-indeterminate');
    // Escape leaves the question and selects the field, whose pill names
    // its attribute.
    await harness.user.keyboard('{Escape}');
    expect(await within(added).findByText('nickname')).toBeVisible();
  });

  it('moves between the types with the arrow keys, as one stop for Tab', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    const picker = await insertPicker();
    await waitFor(() =>
      expect(within(picker).getByRole('combobox')).toHaveFocus(),
    );
    await harness.user.keyboard('nickname');
    await within(picker).findByRole('option', { name: /Create “nickname”/ });
    await harness.user.keyboard('{ArrowDown}{Enter}');

    const type = (name: RegExp) =>
      within(picker).getByRole('menuitem', { name });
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
    expect(
      within(picker).getByRole('menu', { name: /nickname/ }),
    ).toContainElement(type(/^Text/));

    // One row is highlighted at a time, and it is the row with focus:
    // whether the arrow keys or the pointer moved there.
    const highlighted = () =>
      within(picker)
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

  it('keeps Tab inside the list, which has no button to hand focus back to', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    const picker = await insertPicker();
    const search = within(picker).getByRole('combobox');
    await waitFor(() => expect(search).toHaveFocus());

    // The search box is its only stop for Tab (the arrow keys move in the
    // list under it): Tab and Shift+Tab go round to it, never out to the
    // page.
    await harness.user.tab({ shift: true });
    expect(search).toHaveFocus();
    await harness.user.tab();
    expect(search).toHaveFocus();
  });

  it('can be made with the keyboard alone', async () => {
    const { harness, editor } = await openForm();
    if (FIRST_FIELD === undefined) throw new Error('The fixture has no field.');
    await selectField(harness, editor, FIRST_FIELD.id);
    await harness.user.click(screen.getByRole('button', { name: 'Field' }));
    const picker = await insertPicker();
    const search = within(picker).getByRole('combobox');
    await waitFor(() => expect(search).toHaveFocus());

    await harness.user.keyboard('nickname');
    await within(picker).findByRole('option', { name: /Create “nickname”/ });
    await harness.user.keyboard('{ArrowDown}{Enter}');

    // The type step takes the keyboard, and Back gives it to the search box.
    const text = await within(picker).findByRole('menuitem', { name: /^Text/ });
    await waitFor(() => expect(text).toHaveFocus());
    await harness.user.keyboard('{Shift>}{Tab}{/Shift}{Enter}');
    await waitFor(() =>
      expect(within(picker).getByRole('combobox')).toHaveFocus(),
    );
    await harness.user.keyboard('nickname');
    await within(picker).findByRole('option', { name: /Create “nickname”/ });
    await harness.user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() =>
      expect(
        within(picker).getByRole('menuitem', { name: /^Text/ }),
      ).toHaveFocus(),
    );
    await harness.user.keyboard('{Enter}');

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === 'nickname');
    expect(created).toBeDefined();
    // Escape leaves the question and selects the field, whose pill names
    // its attribute.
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
        name: 'Choose an attribute',
      }),
    );
    return { harness, editor, picker: await insertPicker() };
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

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).toBeNull(),
    );
    expect(screen.queryByRole('menuitem', { name: /^Text/ })).toBeNull();
    const created = variableNamed(harness, 'notes');
    expect(created?.[1]).toMatchObject({ type: 'text', component: 'TextArea' });
    expect(blockFor(editor, UNFINISHED)).not.toHaveAttribute(
      'data-indeterminate',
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
    for (const [index, [label, value]] of [
      ['Red', 'red'],
      ['Blue', 'blue'],
    ].entries()) {
      const position = index + 1;
      await harness.user.click(
        screen.getByRole('button', { name: 'Create new option' }),
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: `Option ${position} label` }),
        label ?? '',
      );
      await writeInto(
        harness,
        screen.getByRole('textbox', { name: `Option ${position} value` }),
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

  it('keeps the attribute chosen when the control cannot be applied to it, and says why in its list of controls', async () => {
    const { harness, editor, picker } = await openWithControl('Toggle');
    refuseControl.message = 'Robin is currently editing this attribute.';

    await harness.user.click(
      within(picker).getByRole('option', { name: /^flagged/ }),
    );

    const popup = await controlPopup();
    // The refusal is shown under the select, which keeps the control that
    // the attribute is still collected with.
    expect(
      await popup.findByText('Robin is currently editing this attribute.'),
    ).toBeInTheDocument();
    expect(controlSelectIn(popup)).toHaveAttribute('aria-invalid', 'true');
    expect(controlSelectIn(popup)).toHaveTextContent('Boolean Choice');
    expect(blockFor(editor, UNFINISHED)).not.toHaveAttribute(
      'data-indeterminate',
    );
    // The field's actions row is shown while its list of controls is open.
    expect(await settingsButtonOf(editor, UNFINISHED)).toBeVisible();
  });

  it('keeps a field that has only an input control when the list is dismissed', async () => {
    const { harness, editor } = await openWithControl('Number', null);

    await harness.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(blockFor(editor, UNFINISHED)).toBeInTheDocument();
    expect(controlTriggerOf(editor, UNFINISHED)).toHaveAccessibleName(
      'Input control: Number Input',
    );
  });
});
