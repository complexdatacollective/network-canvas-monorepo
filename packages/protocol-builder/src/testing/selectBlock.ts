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
          node: Readonly<{ type: Readonly<{ name: string }> }>,
          position: number,
        ) => boolean | void,
      ) => void;
    }>;
  }>;
  commands: Readonly<{
    focus: () => boolean;
    setNodeSelection: (position: number) => boolean;
  }>;
}>;

const isEditorInTest = (value: unknown): value is EditorInTest =>
  typeof value === 'object' &&
  value !== null &&
  'state' in value &&
  'commands' in value;

/**
 * Selects the `index`th block of the type `type` (`logicBlock`, `fieldBlock`,
 * `assetBlock`) in the editor `textbox`, with focus in the editor, as Escape
 * from its text or a click on it does in a browser. jsdom has no layout, so
 * neither the pointer nor the caret can reach a block there: the selection
 * is made through the editor. The block then shows its tab. A field that
 * cannot be changed takes no focus (`focus: false`).
 */
export const selectBlock = async (
  textbox: HTMLElement,
  type: string,
  index = 0,
  { focus = true }: Readonly<{ focus?: boolean }> = {},
): Promise<void> => {
  const editor: unknown = Reflect.get(textbox, 'editor');
  if (!isEditorInTest(editor)) {
    throw new Error('The text box is not a rich-text editor.');
  }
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
