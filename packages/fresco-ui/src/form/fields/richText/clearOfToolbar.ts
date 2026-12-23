import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

/** ProseMirror's own distance from an edge that the caret is scrolled to. */
const EDGE_MARGIN = 5;

/**
 * How much of the top of what the page shows is covered over the text of
 * `view`: by the host's own bars, and by the field's toolbar, which sticks
 * below them.
 */
const coveredTopOf = (view: EditorView): number => {
  const bar = view.dom
    .closest('[data-rich-text-field]')
    ?.querySelector(':scope > [role="toolbar"]');
  if (!(bar instanceof HTMLElement)) return 0;
  const { position, top } = getComputedStyle(bar);
  if (position !== 'sticky') return 0;
  return (Number.parseFloat(top) || 0) + bar.offsetHeight;
};

/**
 * Scrolls the caret clear of the field's toolbar, which stays in view over
 * the text as the page scrolls: ProseMirror brings the caret only to the
 * edge of what the page scrolls in, which is under the toolbar.
 */
export const ClearOfToolbar = Extension.create({
  name: 'clearOfToolbar',
  addProseMirrorPlugins() {
    const { editor } = this;
    // Read by ProseMirror each time it scrolls, so measured then.
    const margin = {
      get top() {
        return coveredTopOf(editor.view) + EDGE_MARGIN;
      },
      right: EDGE_MARGIN,
      bottom: EDGE_MARGIN,
      left: EDGE_MARGIN,
    };
    const threshold = {
      get top() {
        return coveredTopOf(editor.view);
      },
      right: 0,
      bottom: 0,
      left: 0,
    };
    return [
      new Plugin({
        key: new PluginKey('clearOfToolbar'),
        props: { scrollMargin: margin, scrollThreshold: threshold },
      }),
    ];
  },
});
