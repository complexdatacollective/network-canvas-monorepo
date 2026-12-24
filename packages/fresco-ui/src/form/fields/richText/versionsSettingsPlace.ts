import { type Editor, type EditorEvents, Extension } from '@tiptap/core';
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { scrollerOf } from './blockFrames';
import { VERSIONS_NODE } from './versionsNodeName';

/**
 * Where the set of versions whose settings are open is, or null while none
 * are. They are open only while the element is what is selected, so moving
 * the selection off it, or deleting it, closes them in the same transaction.
 */
const placeKey = new PluginKey<number | null>('versionsSettingsPlace');

/** Set on the transaction that opens or closes the settings. */
type Asked = Readonly<{ open: number | null }>;

/** The element in each editor's text that its settings are drawn in. */
const hosts = new WeakMap<Editor, HTMLElement>();

/**
 * The element that the open settings of a set of versions in `editor` are
 * drawn in, in text of several lines: after the paragraph that contains the
 * set. It is the same element for the life of the editor.
 */
export const versionsSettingsHost = (editor: Editor): HTMLElement => {
  const known = hosts.get(editor);
  if (known !== undefined) return known;
  const host = document.createElement('div');
  hosts.set(editor, host);
  return host;
};

/** Where the set of versions whose settings are open is, if any is. */
export const versionsSettingsPlace = (editor: Editor): number | null =>
  editor.isDestroyed ? null : (placeKey.getState(editor.state) ?? null);

/**
 * Selects the set of versions at `position` and opens its settings, in one
 * transaction. Called from the event that opens them, never from an effect:
 * a transaction can draw node views, which React cannot do while it commits.
 */
export const openVersionsSettings = (editor: Editor, position: number) => {
  if (editor.isDestroyed) return;
  const { tr } = editor.state;
  const asked: Asked = { open: position };
  editor.view.dispatch(
    tr
      .setSelection(NodeSelection.create(tr.doc, position))
      .setMeta(placeKey, asked),
  );
};

/** Closes the open settings, and leaves the element selected. */
export const closeVersionsSettings = (editor: Editor) => {
  if (versionsSettingsPlace(editor) === null) return;
  const asked: Asked = { open: null };
  editor.view.dispatch(editor.state.tr.setMeta(placeKey, asked));
};

const isSelectedSet = ({ selection }: EditorState, position: number): boolean =>
  selection instanceof NodeSelection &&
  selection.from === position &&
  selection.node.type.name === VERSIONS_NODE;

/** Where the top of `position` is drawn, in the window. */
const topOf = (editor: Editor, position: number): number | null => {
  try {
    return editor.view.coordsAtPos(position).top;
  } catch {
    // The position is somewhere that the view does not draw.
    return null;
  }
};

/**
 * Holds still what the researcher pressed as the settings close: they stand
 * in the text, so what is below them would otherwise move up under the
 * pointer. The new selection is measured before the page changes and after,
 * and the page is scrolled by the difference.
 */
const holdStill = (editor: Editor) => {
  let before: number | null = null;
  const onBefore = ({
    transaction,
    nextState,
  }: EditorEvents['beforeTransaction']) => {
    before =
      !transaction.docChanged &&
      versionsSettingsPlace(editor) !== null &&
      placeKey.getState(nextState) === null
        ? topOf(editor, nextState.selection.from)
        : null;
  };
  const onAfter = () => {
    if (before === null) return;
    const after = topOf(editor, editor.state.selection.from);
    if (after !== null && Math.abs(after - before) >= 0.5) {
      scrollerOf(editor.view.dom).scrollBy(0, after - before);
    }
    before = null;
  };
  editor.on('beforeTransaction', onBefore);
  editor.on('transaction', onAfter);
  return () => {
    editor.off('beforeTransaction', onBefore);
    editor.off('transaction', onAfter);
  };
};

/**
 * Keeps which set of versions has its settings open. In text of several lines
 * it also gives them their place, after the paragraph that contains the set.
 * What is drawn there is not part of the document, and its keys and presses
 * are not the text's. A field of one line draws them under its line itself.
 */
export const VersionsSettingsPlace = Extension.create<{ singleLine: boolean }>({
  name: 'versionsSettingsPlace',

  addOptions() {
    return { singleLine: false };
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    const { singleLine } = this.options;
    return [
      new Plugin<number | null>({
        key: placeKey,
        state: {
          init: () => null,
          apply: (tr, open, _before, state) => {
            const asked: Asked | undefined = tr.getMeta(placeKey);
            const at =
              asked === undefined
                ? open === null
                  ? null
                  : // Words put in just before the set go before it.
                    tr.mapping.map(open)
                : asked.open;
            return at !== null && isSelectedSet(state, at) ? at : null;
          },
        },
        ...(!singleLine && {
          props: {
            decorations: (state) => {
              const open = placeKey.getState(state) ?? null;
              if (open === null) return null;
              return DecorationSet.create(state.doc, [
                Decoration.widget(
                  state.doc.resolve(open).after(),
                  () => versionsSettingsHost(editor),
                  {
                    // The same element wherever it moves to.
                    key: 'versions-settings',
                    side: -1,
                    ignoreSelection: true,
                    stopEvent: () => true,
                  },
                ),
              ]);
            },
          },
          view: () => ({ destroy: holdStill(editor) }),
        }),
      }),
    ];
  },
});
