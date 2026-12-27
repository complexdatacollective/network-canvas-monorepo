import { type Editor, isList } from '@tiptap/core';
import { AllSelection } from '@tiptap/pm/state';

import { FIELD_HINT_NODE, FIELD_LABEL_NODE } from './fieldBlockNode';

/**
 * The part of the text that the caret is in, where the part decides what can
 * be done there: the reasons the toolbar gives name it (`toolbarMessages`).
 * `lines` is a selection of more than one line.
 */
export type CaretPlace = 'question' | 'hint' | 'list' | 'lines' | 'other';

export const caretPlaceOf = (editor: Editor | null): CaretPlace => {
  if (editor === null || editor.isDestroyed) return 'other';
  const { selection } = editor.state;
  const { $from, $to } = selection;
  const manyLines =
    selection instanceof AllSelection ||
    ($from.parent.isTextblock && !$from.sameParent($to));
  if (manyLines) return 'lines';
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const { name } = $from.node(depth).type;
    if (name === FIELD_LABEL_NODE) return 'question';
    if (name === FIELD_HINT_NODE) return 'hint';
    if (isList(name, editor.extensionManager.extensions)) return 'list';
  }
  return 'other';
};
