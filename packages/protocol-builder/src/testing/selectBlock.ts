import { act, waitFor } from '@testing-library/react';

/**
 * What a test reads from the editor that Tiptap keeps on its text
 * (`element.editor`).
 */
type EditorInTest = Readonly<{
  state: Readonly<{
    doc: Readonly<{
      descendants: (
        visit: (
          node: Readonly<{
            type: Readonly<{ name: string }>;
            attrs: Readonly<Record<string, unknown>>;
          }>,
          position: number,
        ) => boolean | void,
      ) => void;
    }>;
  }>;
  commands: Readonly<{
    focus: () => boolean;
    setNodeSelection: (position: number) => boolean;
    setTextSelection: (
      range: Readonly<{ from: number; to: number }>,
    ) => boolean;
    insertContentAt: (position: number, content: string) => boolean;
  }>;
}>;

const isEditorInTest = (value: unknown): value is EditorInTest =>
  typeof value === 'object' &&
  value !== null &&
  'state' in value &&
  'commands' in value;

/** The Tiptap editor that draws the text box `textbox`. */
export const editorOf = (textbox: HTMLElement): EditorInTest => {
  const editor: unknown = Reflect.get(textbox, 'editor');
  if (!isEditorInTest(editor)) {
    throw new Error('The text box is not a rich-text editor.');
  }
  return editor;
};

/**
 * Writes `words` at the start of the case `key` of the conditional section in
 * the editor `textbox`, through the editor (see `selectBlock`).
 */
export const writeInCase = (
  textbox: HTMLElement,
  key: string,
  words: string,
): void => {
  const editor = editorOf(textbox);
  const starts: number[] = [];
  editor.state.doc.descendants((node, position) => {
    // Inside the case, and inside its first line.
    if (node.type.name === 'conditionalSectionCase' && node.attrs.key === key) {
      starts.push(position + 2);
    }
  });
  const [start] = starts;
  if (start === undefined) throw new Error(`The text has no case ${key}.`);
  act(() => {
    editor.commands.insertContentAt(start, words);
  });
};

/**
 * Selects the `index`th block of the type `type` (`conditionalSection`, `fieldBlock`,
 * `assetBlock`) in the editor `textbox`, with focus in the editor, as Escape
 * from its text or a click on it does in a browser. jsdom has no layout, so
 * neither the pointer nor the caret can reach a block there: the selection
 * is made through the editor. The block then shows its tab, or its settings. A
 * field that cannot be changed takes no focus (`focus: false`).
 */
export const selectBlock = async (
  textbox: HTMLElement,
  type: string,
  index = 0,
  { focus = true }: Readonly<{ focus?: boolean }> = {},
): Promise<void> => {
  const editor = editorOf(textbox);
  const positions: number[] = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === type) positions.push(position);
  });
  const position = positions[index];
  if (position === undefined) throw new Error(`The text has no ${type}.`);
  act(() => {
    if (focus) editor.commands.focus();
    editor.commands.setNodeSelection(position);
  });
  if (!focus) return;
  await waitFor(() => {
    if (textbox.ownerDocument.activeElement !== textbox) {
      throw new Error('The editor does not have focus.');
    }
  });
};
