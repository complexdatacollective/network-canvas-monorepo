import { expect, type Locator } from '@playwright/test';

// A stage's form is a rich text document (`@codaco/protocol-builder`'s
// `FormDocumentSection`, "Form"): text, with each field as a block in it.
// The toolbar's "Field" button puts a field in at the caret and opens the
// list of attributes ("Choose an attribute") in the new field's shelf, at
// the bottom of its box; the new field's question is then typed into the
// block. Above its question each field shows the pill of its attribute. In
// the gutter at the end of its line, the field's tab has a "Field settings"
// button and a "Delete field" button, which show while the pointer is over
// the field or the field is selected (Escape from its question). Pressing
// Enter on the selected block presses the settings button, which opens its
// settings in its shelf: the attribute, its options and its validation. The
// input control is chosen on the field itself: a click on the control drawn
// in the block opens "Input control" in its shelf, with a select that lists
// the input controls for the attribute's type, and the chosen control's own
// settings below it.
//
// The helpers take the enclosing section `Locator`
// (`editor.section('Form')`), and find a field's shelf by its accessible
// name.

/** The document's own text box. */
export function formContent(section: Locator): Locator {
  return section.getByRole('textbox', { name: 'Form content', exact: true });
}

/** The document's field blocks, in order. */
export function fieldBlocks(section: Locator): Locator {
  return section.locator('[data-field-block-view]');
}

/** The field block whose question is `question`. */
export function fieldBlock(section: Locator, question: string): Locator {
  return fieldBlocks(section).filter({
    has: section.page().locator('[data-field-label]', { hasText: question }),
  });
}

/**
 * The key that moves the caret to the end of a text: Command-Down on macOS,
 * where Command-End does nothing in Chromium, and Control-End elsewhere.
 */
const TEXT_END =
  process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End';

/**
 * Puts the caret at the end of the document. The click goes to a paragraph
 * of the text, where there is one: a click in the middle of the document
 * can land on a field's control, which opens the field's settings.
 */
export async function focusFormEnd(section: Locator): Promise<void> {
  const text = formContent(section);
  const paragraph = text.locator(':scope > p').first();
  await ((await paragraph.count()) > 0 ? paragraph : text).click();
  await section.page().keyboard.press(TEXT_END);
}

/**
 * Selects the field `block` the way a keyboard user does: a click in its
 * question puts the caret there, and Escape selects the field.
 *
 * The editor takes a click's caret into its own selection a moment after
 * the click, and an Escape pressed before then finds the caret where it
 * was. So Escape is pressed once the editor's selection is in the question.
 */
async function selectFieldBlock(block: Locator): Promise<void> {
  const label = block.locator('[data-field-label]');
  await label.click();
  await expect.poll(() => editorSelectionIsIn(label)).toBe(true);
  await block.page().keyboard.press('Escape');
  await expect(block).toHaveAttribute('data-selected', /.*/);
}

/**
 * Puts the caret where the Field button puts a new field at the end of the
 * form. When the last block of the document is a field, the end of the
 * document is in that field's question, where the Field button is disabled,
 * so the field is selected instead: a new field goes in after the selected
 * field.
 */
async function focusFormEndForField(section: Locator): Promise<void> {
  if (await endsWithField(section)) {
    await selectFieldBlock(fieldBlocks(section).last());
  } else {
    await focusFormEnd(section);
  }
  await expect(
    section.getByRole('button', { name: 'Field', exact: true }),
  ).toBeEnabled();
}

/**
 * Which kind of answer an input control collects: the type an attribute
 * created for that control is given. Every control belongs to exactly one
 * type (`VARIABLE_TYPE_COMPONENTS` in protocol-validation). Keys are the
 * control names (`collectableTypes.ts`'s `CONTROL_LABELS`), values the type
 * names that the picker offers.
 */
const VARIABLE_TYPE_FOR_CONTROL: Readonly<Record<string, string>> = {
  'Text Input': 'Text',
  'Text Area': 'Text',
  'Number Input': 'Number',
  'Boolean Choice': 'Boolean',
  'Toggle': 'Boolean',
  'Radio Group': 'Ordinal',
  'Likert Scale': 'Ordinal',
  'Checkbox Group': 'Categorical',
  'Toggle Button Group': 'Categorical',
  'Visual Analog Scale': 'Scalar',
  'Date Picker': 'Date',
  'Relative Date Picker': 'Date',
};

/** The input control each type's new attribute is given first. */
const DEFAULT_CONTROL_FOR_TYPE: Readonly<Record<string, string>> = {
  Text: 'Text Input',
  Number: 'Number Input',
};

/**
 * Adds a field at the end of the form, on an attribute that does not exist
 * yet: the "Field" button, the picker's create row and type step, then the
 * question typed into the new block. When `inputControl` is not the one a
 * new attribute of its type starts with, it is chosen on the field's control
 * (`chooseInputControl`).
 */
export async function addFormField(
  section: Locator,
  opts: {
    variableName: string;
    promptText: string;
    /** A type the picker offers. Derived from `inputControl` when absent. */
    variableType?: string;
    /** A `CONTROL_LABELS` label allowed for that type. */
    inputControl?: string;
    /**
     * For a type that a name cannot finish (a list of values, a scale), which
     * opens the codebook's own editor: authors what it asks for beyond the
     * name (`authorOptions`), before "Create attribute" is pressed.
     */
    author?: (editor: Locator) => Promise<void>;
  },
): Promise<void> {
  const page = section.page();
  const inputControl = opts.inputControl ?? 'Text Input';
  const variableType =
    opts.variableType ?? VARIABLE_TYPE_FOR_CONTROL[inputControl];
  if (variableType === undefined) {
    throw new Error(
      `No codebook type is known for the input control "${inputControl}". Use one of the labels in CONTROL_LABELS (packages/protocol-builder/src/sections/collectableTypes.ts), or pass variableType.`,
    );
  }
  const before = await fieldBlocks(section).count();

  await focusFormEndForField(section);
  await section.getByRole('button', { name: 'Field', exact: true }).click();
  const picker = page.getByRole('group', {
    name: 'Choose an attribute',
    exact: true,
  });
  await picker
    .getByRole('combobox', { name: 'Find or create an attribute' })
    .fill(opts.variableName);
  await picker
    .getByRole('option', { name: `Create “${opts.variableName}”` })
    .click();
  await picker
    .getByRole('menuitem', { name: new RegExp(`^${variableType}\\b`) })
    .click();
  if (opts.author !== undefined) {
    // The codebook's own editor, which opens with the name the list took.
    const editor = page.getByRole('dialog', {
      name: `New attribute: ${opts.variableName}`,
      exact: true,
    });
    await expect(
      editor.getByRole('textbox', { name: 'Attribute name', exact: true }),
    ).toHaveValue(opts.variableName);
    await opts.author(editor);
    await editor
      .getByRole('button', { name: 'Create attribute', exact: true })
      .click();
    await editor.waitFor({ state: 'detached' });
  }
  await expect(picker).toBeHidden();

  // The caret moves into the new block's question once the picker has
  // closed; what is typed before then does not reach it.
  await expect(fieldBlocks(section)).toHaveCount(before + 1);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const node = document.getSelection()?.anchorNode;
        const element = node instanceof Element ? node : node?.parentElement;
        return (
          document.activeElement?.getAttribute('role') === 'textbox' &&
          element?.closest('[data-field-label]') !== null &&
          element?.closest('[data-field-label]') !== undefined
        );
      }),
    )
    .toBe(true);
  await page.keyboard.type(opts.promptText);
  const block = fieldBlock(section, opts.promptText);
  await expect(block).toHaveCount(1);

  if (DEFAULT_CONTROL_FOR_TYPE[variableType] !== inputControl) {
    await chooseInputControl(section, opts.promptText, inputControl);
  }
}

/**
 * The button over the control drawn in the field that asks `question`,
 * which opens "Input control" in the field's shelf. Named "Input control: "
 * and the control's name.
 */
export function inputControlTrigger(
  section: Locator,
  question: string,
): Locator {
  return fieldBlock(section, question).locator('[data-field-control-trigger]');
}

/** The name of the input control that the field asking `question` uses. */
export async function inputControlOf(
  section: Locator,
  question: string,
): Promise<string> {
  const name = await inputControlTrigger(section, question).evaluate(
    (trigger) =>
      (trigger.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(''),
  );
  return name.replace(/^Input control: /, '');
}

/**
 * Opens "Input control" in the shelf of the field that asks `question`,
 * with a click on the control drawn in the field, and answers with the
 * shelf.
 */
export async function openInputControlPopup(
  section: Locator,
  question: string,
): Promise<Locator> {
  await inputControlTrigger(section, question).click();
  const popup = section
    .page()
    .getByRole('group', { name: 'Input control', exact: true });
  await expect(popup).toBeVisible();
  return popup;
}

/**
 * Opens the list of input controls in the shelf `popup`, and answers with
 * the list.
 */
export async function openInputControlList(popup: Locator): Promise<Locator> {
  await popup
    .getByRole('combobox', { name: 'Input control', exact: true })
    .click();
  const list = popup.page().getByRole('listbox');
  await expect(list).toBeVisible();
  return list;
}

/**
 * Chooses `control` (a `CONTROL_LABELS` label) for the field that asks
 * `question`: a click on the field's control opens "Input control" in its
 * shelf, the shelf's select opens the list of input controls, and the
 * control is chosen in it. The shelf stays open after the choice, for the
 * new control's settings, and is then closed with Escape.
 */
export async function chooseInputControl(
  section: Locator,
  question: string,
  control: string,
): Promise<void> {
  const page = section.page();
  const trigger = inputControlTrigger(section, question);
  const popup = await openInputControlPopup(section, question);
  const list = await openInputControlList(popup);
  await list.getByRole('option', { name: control, exact: true }).click();
  await expect(list).toBeHidden();
  await expect(trigger).toHaveAccessibleName(`Input control: ${control}`);
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
}

/**
 * The rich text editor that Tiptap draws on its own element, as far as these
 * helpers read it.
 */
type EditorElement = HTMLElement & {
  editor?: {
    state: {
      selection: { from: number };
      doc: {
        content: { size: number };
        lastChild: { nodeSize: number } | null;
      };
    };
    view: {
      domAtPos: (position: number) => { node: Node };
      posAtDOM: (node: Node, offset: number) => number;
      nodeDOM: (position: number) => Node | null;
    };
  };
};

/** Whether the last block of the document is a field. */
const endsWithField = (section: Locator): Promise<boolean> =>
  formContent(section).evaluate((element) => {
    const editor = (
      element.closest<EditorElement>('.ProseMirror') ??
      element.querySelector<EditorElement>('.ProseMirror')
    )?.editor;
    const last = editor?.state.doc.lastChild;
    if (editor === undefined || last === null || last === undefined) {
      return false;
    }
    const dom = editor.view.nodeDOM(
      editor.state.doc.content.size - last.nodeSize,
    );
    return (
      dom instanceof Element &&
      (dom.matches('[data-field-block-view]') ||
        dom.querySelector('[data-field-block-view]') !== null)
    );
  });

/**
 * Whether the editor's own selection, which it takes from the browser's a
 * moment after a click, is inside `region`.
 */
const editorSelectionIsIn = (region: Locator): Promise<boolean> =>
  region.evaluate((element) => {
    const editor = element.closest<EditorElement>('.ProseMirror')?.editor;
    if (editor === undefined) return false;
    const { node } = editor.view.domAtPos(editor.state.selection.from);
    return element.contains(node);
  });

/**
 * Opens the settings of the field that asks `question`, the way a keyboard
 * user does: in the question's text, Escape selects the block, and Enter on
 * the selected block presses the settings button in its tab.
 */
export async function openFieldSettings(
  section: Locator,
  question: string,
): Promise<Locator> {
  const page = section.page();
  const block = fieldBlock(section, question);
  await selectFieldBlock(block);
  const settings = page.getByRole('group', {
    name: 'Field settings',
    exact: true,
  });
  // Selecting the block opens nothing: Enter presses its settings button.
  await expect(
    block.getByRole('button', { name: 'Field settings' }),
  ).toBeVisible();
  await expect(settings).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(settings).toBeVisible();
  return settings;
}

/**
 * Deletes the field that asks `question` with the delete button in its
 * tab, which shows once the field is selected (Escape from
 * its question, as `openFieldSettings` selects it).
 */
export async function deleteField(
  section: Locator,
  question: string,
): Promise<void> {
  const block = fieldBlock(section, question);
  await selectFieldBlock(block);
  await block
    .getByRole('button', { name: 'Delete field', exact: true })
    .click();
  await expect(block).toHaveCount(0);
}

/**
 * Closes a field's settings with Escape pressed in them (on their first
 * control, unless focus is already in them), which gives focus back to the
 * settings button, and then leaves the field: from the text, the Down arrow
 * moves the selection below it.
 *
 * The editor moves a selected block's selection by the Down arrow itself,
 * from its own state, so the key works however soon it follows focus. A
 * caret move left to the browser (such as Command-Down) can be undone by the
 * editor as it takes focus. The block below can be another field, which is
 * then selected, so the key is pressed once for each field that it selects,
 * each time after the field selected before it has been left.
 */
export async function closeFieldSettings(
  section: Locator,
  settings: Locator,
): Promise<void> {
  const text = formContent(section);
  const selected = fieldBlocks(section).and(
    section.page().locator('[data-selected]'),
  );
  if ((await settings.locator(':focus').count()) === 0) {
    await settings.evaluate((shelf) => {
      shelf
        .querySelector<HTMLElement>(
          'button:not([tabindex="-1"]), input:not([type="hidden"]):not([tabindex="-1"]), select, textarea',
        )
        ?.focus();
    });
  }
  await expect(settings.locator(':focus')).toHaveCount(1);
  await section.page().keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await text.focus();
  await expect(text).toBeFocused();
  const fields = await fieldBlocks(section).count();
  for (let press = 0; press <= fields; press += 1) {
    // The selection is the editor's own, so it is read as it stands, in one
    // query. A count followed by a second query that waits for the field
    // waits for nothing once the field's selection ends between the two,
    // and the editor ends it from its own state, at a moment of its own.
    const [field] = await selected.elementHandles();
    if (!field) break;
    await section.page().keyboard.press('ArrowDown');
    await expect
      .poll(() =>
        field.evaluate((element) => {
          if (!(element instanceof Element)) {
            throw new Error('A field block is not an element');
          }
          return element.hasAttribute('data-selected');
        }),
      )
      .toBe(false);
    await field.dispose();
  }
  await expect(settings).toBeHidden();
}
