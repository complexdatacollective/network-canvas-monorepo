'use client';

import type { Editor } from '@tiptap/core';
import { useRef, useState } from 'react';

type CaretHandBack = Readonly<{
  /**
   * Names the editor that a menu over the text hands the caret back to as
   * it closes: the one an item was just put into, or the one the insert
   * trigger was typed in. Null as a menu opens from its toolbar button, so
   * that it hands nothing back unless an item is picked from it.
   */
  setCaretReturnsTo: (into: Editor | null) => void;
  /**
   * For the `finalFocus` of a menu over the text (`root`). False once the
   * caret is handed back, or when focus is already in the text; true when
   * there is nowhere to hand it, leaving focus to the menu's button.
   */
  handCaretBack: (root: Editor | null) => boolean;
}>;

/**
 * Where the keyboard goes as a menu over a text closes. The field's toolbar
 * and a version's Show field (see `RichTextVersionField`) both use it.
 *
 * Base UI asks a popup's `finalFocus` as the popup mounts, not only as it
 * closes. So the caret moves only to an editor that `setCaretReturnsTo`
 * named, and a menu opened from its button names none until an item is
 * picked from it: moving the caret while the menu opens would take focus out
 * of the menu, and the menu would close at once.
 *
 * Focus already back in the text (`root`) stays where it is: a click into
 * the line that closed the menu, or into a version of the value just
 * inserted, put the caret there, and moving it would send what is typed next
 * somewhere else.
 */
export function useCaretHandBack(): CaretHandBack {
  const returnsTo = useRef<Editor | null>(null);
  const [handBack] = useState((): CaretHandBack => ({
    setCaretReturnsTo: (into) => {
      returnsTo.current = into;
    },
    handCaretBack: (root) => {
      const text = root === null || root.isDestroyed ? null : root;
      const active = text?.view.dom.ownerDocument.activeElement;
      if (text !== null && active instanceof Node) {
        if (text.view.dom.contains(active)) return false;
      }
      const into = returnsTo.current;
      if (into === null || into.isDestroyed) return true;
      // Through the editor, rather than by naming its element for Base UI
      // to focus: focused that way, the browser puts the caret at the start
      // of the text, and ProseMirror moves it back only if it notices
      // within 200 ms and the text was not clicked just before, so what was
      // typed next could go in at the start. The editor puts its own caret
      // back as it takes focus. A microtask later, as Base UI would have
      // moved focus.
      queueMicrotask(() => {
        if (!into.isDestroyed) into.view.focus();
      });
      return false;
    },
  }));
  return handBack;
}
