import { expect, type Locator } from '@playwright/test';

import { chooseFromInsertMenu } from '../rich-text.js';

// A stage's form is a rich text document (`@codaco/protocol-builder`'s
// `FormDocumentSection`, "Form Configuration"): text, with each field
// as a block in it.
// "Form Field", in the toolbar's Insert menu, puts a field in at the caret and
// opens its settings, with the list of attributes open; the new field's question is
// typed into the block once the settings are closed. The field's tab, on the
// field's top edge, shows its attribute's pill, a "Field settings" button
// and a "Delete field" button while the pointer is over the field or the
// field is selected (Escape from its question). Pressing Enter on the
// selected block presses the settings button, which opens its settings in a
// popover: its attribute, the attribute's options, the settings of its input
// control and its validation. The input control is chosen on the
// field itself: a click on the control drawn in the block opens the list of
// the input controls for the attribute's type.
//
// The helpers take the enclosing section `Locator`
// (`editor.section('Form Configuration')`), and find a field's settings by their
// accessible name.

/** The document's own text box. */
export function formContent(section: Locator): Locator {
  return section.getByRole('textbox', { name: 'Form content', exact: true });
}

/**
 * The document's editor, which contains its text and its toolbar. A form with
 * a title has a second editor in its section, the title's, with a toolbar of
 * its own.
 */
export function formEditor(section: Locator): Locator {
  return section.locator('[data-rich-text-field]').filter({
    has: section
      .page()
      .getByRole('textbox', { name: 'Form content', exact: true }),
  });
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
 * Puts the caret where the Field item puts a new field at the end of the
 * form. When the last block of the document is a field, the end of the
 * document is in that field's question, where the Field item is disabled,
 * so the field is selected instead: a new field goes in after the selected
 * field.
 */
export async function focusFormEndForField(section: Locator): Promise<void> {
  if (await endsWithField(section)) {
    await selectFieldBlock(fieldBlocks(section).last());
  } else {
    await focusFormEnd(section);
  }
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
 * yet: the Insert menu's "Form Field", the picker's create row and type step, then the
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
  await chooseFromInsertMenu(formEditor(section), /^Form Field/);
  // The list of attributes opens over the page, outside the settings.
  const settings = fieldSettings(section);
  await page
    .getByRole('combobox', { name: 'Find or create an attribute' })
    .fill(opts.variableName);
  await page
    .getByRole('option', { name: `Create “${opts.variableName}”` })
    .click();
  await settings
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
  await dismissNewFieldSettings(section, opts.variableName);

  // The caret moves into the new block's question once the settings have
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
 * which opens the list of input controls. Named "Input control: " and the
 * control's name.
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
 * Opens the list of input controls of the field that asks `question`, with a
 * click on the control drawn in the field, and answers with the list.
 */
export async function openInputControlList(
  section: Locator,
  question: string,
): Promise<Locator> {
  await inputControlTrigger(section, question).click();
  const list = section.page().getByRole('listbox');
  await expect(list).toBeVisible();
  return list;
}

/**
 * Chooses `control` (a `CONTROL_LABELS` label) for the field that asks
 * `question`: a click on the field's control opens the list of input
 * controls, and the control is chosen in it, which closes the list.
 */
export async function chooseInputControl(
  section: Locator,
  question: string,
  control: string,
): Promise<void> {
  const list = await openInputControlList(section, question);
  await list.getByRole('option', { name: control, exact: true }).click();
  await expect(list).toBeHidden();
  await expect(inputControlTrigger(section, question)).toHaveAccessibleName(
    `Input control: ${control}`,
  );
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

/** The open settings of a field: a popover over the page. */
export function fieldSettings(section: Locator): Locator {
  return section
    .page()
    .getByRole('dialog', { name: 'Field settings', exact: true });
}

/**
 * Closes the settings of a field just put in, once they show the attribute
 * `variableName` that was made for it, with Escape. The keyboard then goes
 * to the field's question.
 */
export async function dismissNewFieldSettings(
  section: Locator,
  variableName: string,
): Promise<void> {
  const settings = fieldSettings(section);
  const attribute = settings.getByRole('combobox', { name: /^Attribute/ });
  await expect(attribute).toContainText(variableName);
  await expect(attribute).toBeFocused();
  await section.page().keyboard.press('Escape');
  await expect(settings).toBeHidden();
}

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
  const settings = fieldSettings(section);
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
 * Closes a field's settings with Escape pressed on their attribute (in an
 * option being edited, Escape cancels the change to the option instead), which gives
 * focus back to the settings button, and then leaves the field: from the text, the Down arrow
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
  const attribute = settings.getByRole('combobox', { name: /^Attribute/ });
  await attribute.focus();
  await expect(attribute).toBeFocused();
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
