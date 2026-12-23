import {
  type EditorState,
  Plugin,
  PluginKey,
  type Transaction,
} from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

import { isOneEmptyLine } from './allowedHere';

/**
 * A block being dragged by its handle (see `BlockFrameLayer`): where it is
 * (`from`), and where it would go if it were dropped now (`to`, a position
 * between two blocks), or null where it would stay where it is.
 */
export type BlockDrag = Readonly<{ from: number; to: number | null }>;

const isBlockDrag = (value: unknown): value is BlockDrag =>
  typeof value === 'object' &&
  value !== null &&
  'from' in value &&
  typeof value.from === 'number' &&
  'to' in value &&
  (value.to === null || typeof value.to === 'number');

const BLOCK_DRAG = new PluginKey<BlockDrag | null>('blockDrag');

/** The block being dragged in `state`, if one is. */
export const blockDragOf = (state: EditorState): BlockDrag | null =>
  BLOCK_DRAG.getState(state) ?? null;

/**
 * Says where the block being dragged would go, or (given null) that no block
 * is being dragged any more. Changes nothing in the document, so it is no
 * edit, and nothing to undo.
 */
export const showBlockDrag = (view: EditorView, drag: BlockDrag | null) => {
  view.dispatch(view.state.tr.setMeta(BLOCK_DRAG, drag));
};

/** Marks `tr` as ending the drag: no block is being dragged after it. */
export const endBlockDrag = (tr: Transaction): Transaction =>
  tr.setMeta(BLOCK_DRAG, null);

/** The properties that decide where the browser breaks a line of text. */
const LINE_BREAKING_PROPERTIES = [
  'white-space-collapse',
  'text-wrap-mode',
  'text-wrap-style',
  'overflow-wrap',
  'word-break',
  'line-break',
  'hyphens',
  'tab-size',
] as const;

/**
 * What a block looks like where it would go: a copy of it as it is drawn,
 * faded, with nothing in it to reach, to read out or to hear (its tab, its
 * shelf and the handle that resizes a picture are left out, its ids and its
 * text are a copy's, and a player in it is silent), and spaced as the block
 * itself is.
 */
export const copyOfBlock = (element: HTMLElement): HTMLElement => {
  const copy = element.cloneNode(true);
  if (!(copy instanceof HTMLElement)) return document.createElement('div');
  // Its lines break where the block's do. Where the browser breaks a line
  // depends on properties inherited from what is round the block (the
  // editor keeps spaces as typed, and `text-pretty` is not applied to text
  // whose spaces are kept), and the copy may be drawn somewhere else, so
  // each element of the copy takes those properties from its original.
  const originals = [element, ...element.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  originals.forEach((original, index) => {
    const each = copies[index];
    if (!(each instanceof HTMLElement)) return;
    const drawn = getComputedStyle(original);
    for (const property of LINE_BREAKING_PROPERTIES) {
      each.style.setProperty(property, drawn.getPropertyValue(property));
    }
  });
  copy.style.removeProperty('display');
  copy.classList.remove('ProseMirror-selectednode');
  for (const each of [copy, ...copy.querySelectorAll('[data-chromed]')]) {
    each.removeAttribute('data-chromed');
  }
  for (const drawnOver of copy.querySelectorAll(
    '[data-block-tab-column], [data-block-tab], [data-block-shelf], [data-asset-block-controls]',
  )) {
    drawnOver.remove();
  }
  for (const player of copy.querySelectorAll('video, audio')) {
    if (!(player instanceof HTMLMediaElement)) continue;
    player.muted = true;
    player.autoplay = false;
  }
  for (const each of [copy, ...copy.querySelectorAll('[id]')]) {
    each.removeAttribute('id');
  }
  for (const each of [copy, ...copy.querySelectorAll('[contenteditable]')]) {
    each.setAttribute('contenteditable', 'false');
  }
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  return copy;
};

/**
 * Shows what dropping the block being dragged would do, without doing it: the
 * block is taken out of where it is, and a faded copy of it stands where it
 * would go, so the blocks around both places move as they would. While it
 * would stay where it is, it stays, marked as picked up
 * (`data-block-lifted`).
 */
export const blockDragPlugin = () =>
  new Plugin<BlockDrag | null>({
    key: BLOCK_DRAG,
    state: {
      init: () => null,
      apply: (tr, current) => {
        const given: unknown = tr.getMeta(BLOCK_DRAG);
        if (given === null || isBlockDrag(given)) return given;
        // The document changed under the drag: what it would do is unknown.
        return tr.docChanged ? null : current;
      },
    },
    props: {
      decorations: (state) => {
        const drag = BLOCK_DRAG.getState(state) ?? null;
        if (drag === null) return null;
        const { from, to } = drag;
        const node = state.doc.nodeAt(from);
        if (node === null) return null;
        // Picked up, where it would stay: it is marked, so that what its
        // view draws over it (its tab) goes while the copy is held.
        if (to === null) {
          return DecorationSet.create(state.doc, [
            Decoration.node(from, from + node.nodeSize, {
              'data-block-lifted': '',
            }),
          ]);
        }
        // The empty line of a branch that shows nothing goes as a block is
        // dropped there (`moveBlockTo`).
        const $to = state.doc.resolve(to);
        const replaced =
          $to.depth > 0 && isOneEmptyLine($to.parent)
            ? [
                Decoration.node($to.start(), $to.end(), {
                  style: 'display: none',
                }),
              ]
            : [];
        return DecorationSet.create(state.doc, [
          ...replaced,
          Decoration.node(from, from + node.nodeSize, {
            'style': 'display: none',
            'data-block-dragged': '',
          }),
          Decoration.widget(
            to,
            (view) => {
              const dom = view.nodeDOM(from);
              const copy =
                dom instanceof HTMLElement
                  ? copyOfBlock(dom)
                  : document.createElement('div');
              copy.setAttribute('data-block-drop-preview', '');
              // On the element, over whatever its own classes give it.
              copy.style.pointerEvents = 'none';
              copy.style.opacity = '0.5';
              return copy;
            },
            { key: `block-drop-${from}-${to}`, side: -1 },
          ),
        ]);
      },
    },
  });
