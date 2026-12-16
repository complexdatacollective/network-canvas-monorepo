import { type Editor, Extension, Node as TiptapNode } from '@tiptap/core';
import { closeHistory, isHistoryTransaction } from '@tiptap/pm/history';
import {
  type DOMOutputSpec,
  DOMSerializer,
  Fragment,
  type Node as ProseMirrorNode,
  type Schema,
  Slice,
} from '@tiptap/pm/model';
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
} from '@tiptap/pm/state';
import type { EditorView, NodeView } from '@tiptap/pm/view';

import {
  arrowStep,
  createSlottedContent,
  type InlineValueSlot,
  type RichTextInlineValueSlots,
  SLOT_BUTTON_ATTRIBUTE,
  SLOT_CONTROL_ATTRIBUTE,
  type SlottedContent,
} from './inlineValueSlots';
import {
  dispatchRemoval,
  keptSelection,
  recordInsertion,
  takeBackInsertion,
} from './insertionTakeBack';
import { keepingNodeSelected } from './keepNodeSelected';

export type {
  InlineValueLeaving,
  InlineValueMenuRequest,
  InlineValuePart,
  InlineValueSlot,
  InlineValueSlotEntry,
  RichTextInlineValueSlots,
} from './inlineValueSlots';

/** The node type an inline value is held as. */
export const INLINE_VALUE_NODE = 'inlineValue';

/**
 * A value shown inside a line of text, such as an attribute that the
 * interview fills in, as the document holds it. The editor knows only its id
 * and its `data`, which is the consumer's: for a value with parameters, the
 * parameters (`RichTextInlineValueSlots`). What they mean, and how the value
 * is drawn, are the consumer's.
 */
export type RichTextInlineValueContent = Readonly<{
  type: typeof INLINE_VALUE_NODE;
  attrs: Readonly<{ id: string; data?: unknown }>;
}>;

/**
 * A value in the text, for its own settings (`RichTextInlineValues.onActivate`):
 * its data as the document holds it now, and how to change it. Each change
 * is a change of the document, undone with the text.
 */
export type RichTextInlineValueHandle = Readonly<{
  /** The value's data now; undefined once it is no longer in the text. */
  data: () => unknown;
  /** Changes the value's data. Changes in quick succession undo together. */
  update: (data: unknown) => void;
  /** Starts a new undo step for the next change. */
  closeHistory: () => void;
  /** Decides what happens to the value now that it is left (`leaving`). */
  leave: () => void;
}>;

/**
 * What a field that holds inline values is given by its consumer, which knows
 * what each id means.
 */
export type RichTextInlineValues = Readonly<{
  /**
   * How the value with this id is drawn: DOM that the editor builds itself,
   * not a React node view (which draws a frame late and moves the caret).
   * Drawn inside an element that carries `data-inline-value` and, while the
   * value is the selection, `data-selected`. `data` is the value's own, where
   * the document has some for it.
   */
  spec: (id: string, data?: unknown) => DOMOutputSpec;
  /**
   * The value as words: what is copied as plain text, and what a folded set
   * of versions shows for it.
   */
  text: (id: string, data?: unknown) => string;
  /**
   * Changes whenever what any value is drawn as changes (an attribute was
   * renamed, say). Every value in the text is drawn again; the text is not
   * changed, so nothing enters the history.
   */
  version: string;
  /**
   * A click on a value, or Enter while it is selected: for a value that opens
   * settings of its own. `element` is the value as drawn, for anchoring;
   * `handle` changes its data.
   */
  onActivate?: (
    id: string,
    element: HTMLElement,
    handle: RichTextInlineValueHandle,
  ) => void;
  /**
   * Values that pasted plain text can spell out, such as `{name}`: the
   * spelling arrives as the value rather than as those characters.
   */
  written?: readonly Readonly<{ id: string; text: string }>[];
  /** For values with parameters: each parameter is a slot in the value. */
  slots?: RichTextInlineValueSlots;
}>;

/**
 * Where the extension reads its consumer from. One holder for the editor's
 * whole life: changing what the consumer gives must not rebuild the editor,
 * which would start its history again. `announce` says something to a
 * screen reader, in English.
 */
export type InlineValuesSource = Readonly<{
  current: () => RichTextInlineValues | undefined;
  announce?: (text: string) => void;
}>;

const ATTRIBUTE = 'data-inline-value';
const DATA_ATTRIBUTE = 'data-inline-value-data';

// Ring drawn round the value while it is the selection, whatever the
// consumer draws it as. It stays inside the value's margin (no offset, as
// wide as the margin), so it never covers the characters on either side.
const FRAME_CLASSES =
  'mx-0.5 inline cursor-pointer rounded-full outline-offset-0 data-selected:outline-2 data-selected:outline-primary';

const idOf = (node: ProseMirrorNode): string =>
  typeof node.attrs.id === 'string' ? node.attrs.id : '';

const dataOf = (node: ProseMirrorNode): unknown => node.attrs.data;

/** The DOM the consumer draws a value as, or its words when there is none. */
const drawnContent = (
  source: InlineValuesSource,
  id: string,
  data: unknown,
): DOMOutputSpec => source.current()?.spec(id, data) ?? ['span', id];

const fillFrame = (
  frame: HTMLElement,
  source: InlineValuesSource,
  id: string,
  data: unknown,
) => {
  const { dom } = DOMSerializer.renderSpec(
    frame.ownerDocument,
    drawnContent(source, id, data),
  );
  frame.replaceChildren(dom);
};

/** The data that a copied value carries, read back. */
const parsedData = (element: HTMLElement): unknown => {
  const raw = element.getAttribute(DATA_ATTRIBUTE);
  if (raw === null) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    return undefined;
  }
};

/**
 * The values drawn from one source, in the field's editor and in the editors
 * of its versions, so a change of `version` redraws them.
 */
const DRAWN_VALUES = new WeakMap<InlineValuesSource, Set<() => void>>();

const drawnValuesOf = (source: InlineValuesSource) => {
  const drawn = DRAWN_VALUES.get(source) ?? new Set();
  DRAWN_VALUES.set(source, drawn);
  return drawn;
};

/** Draws every value from `source` again, as the consumer now draws it. */
export const redrawInlineValues = (source: InlineValuesSource) => {
  for (const redraw of DRAWN_VALUES.get(source) ?? []) redraw();
};

/** The source each editor that holds inline values draws them from. */
const SOURCE_OF_EDITOR = new WeakMap<Editor, InlineValuesSource>();

/**
 * Draws again, with every value of `editor`'s source, a value that the
 * editor shows outside a value of its own text (a value inside the pill of
 * inline logic): `redraw` runs whenever what values are drawn as changes,
 * at the same moment as the values in the text, once the source gives the
 * newest values. Returns what stops it. In an editor that holds no inline
 * values, nothing is redrawn.
 */
export const redrawWithInlineValues = (
  editor: Editor,
  redraw: () => void,
): (() => void) => {
  const source = SOURCE_OF_EDITOR.get(editor);
  if (source === undefined) return () => undefined;
  const drawn = drawnValuesOf(source);
  drawn.add(redraw);
  return () => {
    drawn.delete(redraw);
  };
};

/** What a drawn value with slots can be asked to do, by its frame. */
type SlottedValueView = Readonly<{
  /**
   * Gives the keyboard to its first or last slot, with the caret at the end
   * of its value. With `opensEmptyMenu`, a first slot that is an empty chip
   * opens its menu (a value just put in whose first parameter is chosen).
   * False where it has no slot to give it to.
   */
  enter: (
    which: 'first' | 'last',
    options?: Readonly<{ opensEmptyMenu?: boolean }>,
  ) => boolean;
  handle: RichTextInlineValueHandle;
  /**
   * Undo or Redo has just restored the document while no slot of the value
   * has the keyboard (see `settleRestoredValues`).
   */
  settle: () => void;
}>;

const VIEWS = new WeakMap<Element, SlottedValueView>();

/**
 * Whether the editor's last change was an Undo or a Redo, which can bring
 * back a value's data from part-way through its editing.
 */
const RESTORED_BY_HISTORY = new PluginKey<boolean>('inlineValueHistory');

/**
 * After Undo or Redo, each value that no slot is being edited in is decided
 * by its consumer, as it is when it is left (`leaving`): it stays, goes back
 * to its last data, or is taken out. A value with slots is only ever left
 * with data that its consumer accepts, whichever way the document reached
 * it, so the text never shows a part-made value that the consumer does not
 * store.
 */
const settleRestoredValues = (view: EditorView) => {
  const frames: Element[] = [];
  view.state.doc.descendants((node, position) => {
    if (node.type.name !== INLINE_VALUE_NODE) return true;
    const element = view.nodeDOM(position);
    if (element instanceof Element && VIEWS.has(element)) frames.push(element);
    return false;
  });
  // Each finds its own place as it settles, since one taken out moves the
  // values after it.
  for (const frame of frames) VIEWS.get(frame)?.settle();
};

/**
 * Gives the keyboard to the first (or last) slot of the value at `position`
 * in `view` (see `SlottedValueView.enter`). False where the value there has
 * no slots drawn.
 */
export const enterInlineValueSlot = (
  view: EditorView,
  position: number,
  which: 'first' | 'last',
  options?: Readonly<{ opensEmptyMenu?: boolean }>,
): boolean => {
  const element = view.nodeDOM(position);
  if (!(element instanceof Element)) return false;
  return VIEWS.get(element)?.enter(which, options) ?? false;
};

/**
 * A value has just been put in `into`, which was `before`: it is noted, so
 * that it can be taken back as if never put in (`takeBackInsertion`), and
 * with `enterSlot` its first slot takes the keyboard once the frame that
 * focuses the editor has passed.
 */
export const placedInlineValue = (
  into: Editor,
  before: EditorState,
  id: string,
  { enterSlot = false }: Readonly<{ enterSlot?: boolean }>,
) => {
  const { selection, doc } = into.state;
  // The caret is just after what was put in.
  const position = selection.from - 1;
  const placed = position >= 0 ? doc.nodeAt(position) : null;
  if (placed?.type.name !== INLINE_VALUE_NODE || idOf(placed) !== id) return;
  recordInsertion(into, before, position);
  if (!enterSlot) return;
  // After the editor's own focus, which waits a frame.
  requestAnimationFrame(() => {
    if (into.isDestroyed) return;
    const now = into.state.doc.nodeAt(position);
    if (now?.type.name !== INLINE_VALUE_NODE || idOf(now) !== id) return;
    enterInlineValueSlot(into.view, position, 'first', {
      opensEmptyMenu: true,
    });
  });
};

/**
 * Changes the data of the values in `editor`'s text to what `refresh` gives
 * for each, where it differs, without entering the history. A value whose
 * slot has the keyboard is left alone.
 */
export const refreshInlineValueDataIn = (
  editor: Editor,
  refresh: (id: string, data: unknown) => unknown,
) => {
  const { state, view } = editor;
  const active = view.dom.ownerDocument.activeElement;
  const tr = state.tr;
  state.doc.descendants((node, position) => {
    if (node.type.name !== INLINE_VALUE_NODE) return true;
    const element = view.nodeDOM(position);
    if (
      element instanceof Element &&
      active !== null &&
      element.contains(active)
    ) {
      return false;
    }
    const next = refresh(idOf(node), dataOf(node));
    if (JSON.stringify(next) !== JSON.stringify(dataOf(node))) {
      const at = tr.mapping.map(position);
      keepingNodeSelected(tr, at, (change) =>
        change.setNodeMarkup(at, undefined, { ...node.attrs, data: next }),
      );
    }
    return false;
  });
  if (!tr.docChanged) return;
  tr.setMeta('addToHistory', false);
  view.dispatch(tr);
};

/**
 * Pasted text with each value it spells out, such as `{name}`, turned into
 * the value. Text keeps its marks on both sides of one.
 */
const withWrittenValues = (
  fragment: Fragment,
  written: readonly Readonly<{ id: string; text: string }>[],
  schema: Schema,
): Fragment => {
  const valueType = schema.nodes[INLINE_VALUE_NODE];
  if (valueType === undefined) return fragment;
  const nodes: ProseMirrorNode[] = [];
  fragment.forEach((node) => {
    if (!node.isText) {
      nodes.push(
        node.isLeaf
          ? node
          : node.copy(withWrittenValues(node.content, written, schema)),
      );
      return;
    }
    let rest = node.text ?? '';
    while (rest !== '') {
      let first: { at: number; id: string; text: string } | undefined;
      for (const value of written) {
        const at = rest.indexOf(value.text);
        if (at !== -1 && (first === undefined || at < first.at)) {
          first = { at, ...value };
        }
      }
      if (first === undefined) {
        nodes.push(schema.text(rest, node.marks));
        break;
      }
      if (first.at > 0) {
        nodes.push(schema.text(rest.slice(0, first.at), node.marks));
      }
      nodes.push(valueType.create({ id: first.id }, null, node.marks));
      rest = rest.slice(first.at + first.text.length);
    }
  });
  return Fragment.fromArray(nodes);
};

/**
 * Pasted values with data of their own, as the consumer says they arrive
 * (`RichTextInlineValueSlots.pasted`): a copy within the same owner is the
 * same value; elsewhere, it may become a new one.
 */
const withPastedData = (
  fragment: Fragment,
  pasted: NonNullable<RichTextInlineValueSlots['pasted']>,
): Fragment => {
  const nodes: ProseMirrorNode[] = [];
  fragment.forEach((node) => {
    if (node.type.name === INLINE_VALUE_NODE) {
      const data = dataOf(node);
      if (data === undefined || data === null) {
        nodes.push(node);
        return;
      }
      const arrived = pasted(idOf(node), data);
      nodes.push(
        node.type.create(
          { ...node.attrs, id: arrived.id, data: arrived.data },
          null,
          node.marks,
        ),
      );
      return;
    }
    nodes.push(
      node.isLeaf ? node : node.copy(withPastedData(node.content, pasted)),
    );
  });
  return Fragment.fromArray(nodes);
};

const isInlineValueSelected = (
  selection: unknown,
): selection is NodeSelection =>
  selection instanceof NodeSelection &&
  selection.node.type.name === INLINE_VALUE_NODE;

/**
 * Opens the settings of the selected value (`RichTextInlineValues.onActivate`),
 * if a value is selected and opens any. False otherwise.
 */
const activateSelected = (
  source: InlineValuesSource,
  editor: Editor,
): boolean => {
  const { selection } = editor.state;
  const onActivate = source.current()?.onActivate;
  if (!isInlineValueSelected(selection) || onActivate === undefined) {
    return false;
  }
  const element = editor.view.nodeDOM(selection.from);
  if (!(element instanceof HTMLElement)) return false;
  const handle = VIEWS.get(element)?.handle;
  if (handle === undefined) return false;
  onActivate(idOf(selection.node), element, handle);
  return true;
};

/**
 * The keys of a selected value. Its own extension, so that they come before
 * the keys of the blocks that the value can stand in: a field's question
 * swallows Shift+Enter, so that no line break goes into it, which would also
 * swallow Shift+Enter on a value selected in the question.
 */
const createInlineValueKeys = (source: InlineValuesSource) =>
  Extension.create({
    name: 'inlineValueKeys',
    // Above `fieldBlock`'s, which is 1000.
    priority: 1100,

    addKeyboardShortcuts() {
      return {
        // A value with slots: its first slot takes the keyboard. Any other
        // value is activated (`onActivate`), if it opens anything.
        'Enter': ({ editor }) => {
          const { selection } = editor.state;
          if (!isInlineValueSelected(selection)) return false;
          if (enterInlineValueSlot(editor.view, selection.from, 'first')) {
            return true;
          }
          return activateSelected(source, editor);
        },
        // A value with slots is activated (`onActivate`), rather than the
        // line breaking in its place: a function's pill opens its popover of
        // parameters, a second way to edit what its slots edit.
        'Shift-Enter': ({ editor }) => {
          const { selection } = editor.state;
          if (!isInlineValueSelected(selection)) return false;
          const element = editor.view.nodeDOM(selection.from);
          if (
            !(element instanceof Element) ||
            !VIEWS.has(element) ||
            element.querySelector(`[${SLOT_CONTROL_ATTRIBUTE}]`) === null
          ) {
            return false;
          }
          return activateSelected(source, editor);
        },
      };
    },
  });

let descriptionIds = 0;

/**
 * A value inside a line of text, held as one character of the line: the
 * caret steps over it, Backspace removes it whole, and it is copied, dragged
 * and pasted like text, between editors too (it travels as an element that
 * names its id and carries its data). The consumer draws it
 * (`RichTextInlineValues`).
 *
 * A value whose consumer gives it slots (`RichTextInlineValueSlots`) draws
 * each of its parameters as a slot inside it: an input, or a chip whose menu
 * chooses its value. The slots are DOM that the node view draws, where
 * ProseMirror handles none of their events; every change of a parameter is
 * one change of the value's `data` in the document, so undo, redo, copy and
 * paste treat parameters as they treat text.
 */
export const createInlineValueNode = (source: InlineValuesSource) =>
  TiptapNode.create({
    name: INLINE_VALUE_NODE,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    draggable: true,

    addAttributes() {
      return {
        id: {
          default: '',
          parseHTML: (element) => element.getAttribute(ATTRIBUTE) ?? '',
          renderHTML: (attributes) => ({ [ATTRIBUTE]: attributes.id }),
        },
        // The consumer's, opaque here. Undefined by default, so a value
        // without any is written as `{ id }` alone.
        data: {
          default: undefined,
          parseHTML: parsedData,
          renderHTML: () => ({}),
        },
      };
    },

    parseHTML() {
      // Before the consumer's own markup inside it is read as text.
      return [{ tag: `span[${ATTRIBUTE}]`, priority: 60 }];
    },

    // What is copied: the element that names the value, with its data,
    // holding what the consumer draws, so that another editor reads it back
    // as the value and anything else reads it as its words.
    renderHTML({ node }): DOMOutputSpec {
      const data = dataOf(node);
      return [
        'span',
        {
          [ATTRIBUTE]: idOf(node),
          ...(data !== undefined &&
            data !== null && { [DATA_ATTRIBUTE]: JSON.stringify(data) }),
          contenteditable: 'false',
        },
        drawnContent(source, idOf(node), data),
      ];
    },

    renderText({ node }) {
      return source.current()?.text(idOf(node), dataOf(node)) ?? idOf(node);
    },

    addNodeView() {
      const { editor } = this;
      return ({ node: initial, getPos, view }): NodeView => {
        let node = initial;
        const document = view.dom.ownerDocument;
        const frame = document.createElement('span');
        frame.setAttribute(ATTRIBUTE, idOf(node));
        frame.setAttribute('contenteditable', 'false');
        frame.className = FRAME_CLASSES;
        descriptionIds += 1;
        const descriptionId = `inline-value-description-${descriptionIds}`;

        /** The slots as drawn, and what the frame they are in was drawn from. */
        let slotted: { content: SlottedContent; signature: string } | null =
          null;
        /** A slot's menu is open, so the keyboard is in it. */
        let menuOpen = false;
        /** The pointer went down on the value outside its slots. */
        let activating = false;
        /** The value is being left: a focus change it makes is its own. */
        let leavingNow = false;
        /** A `{` typed in a slot that opens its menu once it is in. */
        let menuAfterInput: string | undefined;
        /**
         * The slot that last had the keyboard. Moving to another one, by any
         * means, starts a new undo step, as leaving the value does.
         */
        let slotWithKeyboard: string | undefined;
        let destroyed = false;

        const slotsOf = () => source.current()?.slots;
        const id = () => idOf(node);
        const positionOf = (): number | undefined => {
          const position = getPos();
          return typeof position === 'number' ? position : undefined;
        };

        // The slots, where the consumer gives them and the text can be
        // edited; otherwise the value is drawn as the consumer draws it.
        const draw = () => {
          const slots = slotsOf();
          const frameSpec =
            slots === undefined || !view.editable
              ? undefined
              : slots.frame(id(), dataOf(node));
          if (slots === undefined || frameSpec === undefined) {
            slotted = null;
            frame.removeAttribute('aria-describedby');
            fillFrame(frame, source, id(), dataOf(node));
            return;
          }
          const signature = JSON.stringify(frameSpec);
          if (slotted?.signature !== signature) {
            const active = document.activeElement;
            const focusedKey =
              active instanceof HTMLElement && frame.contains(active)
                ? active.getAttribute(SLOT_CONTROL_ATTRIBUTE)
                : null;
            const { dom, contentDOM } = DOMSerializer.renderSpec(
              document,
              frameSpec,
            );
            const hole =
              contentDOM instanceof HTMLElement
                ? contentDOM
                : dom instanceof HTMLElement
                  ? dom
                  : frame;
            const description = document.createElement('span');
            description.id = descriptionId;
            description.className = 'sr-only';
            description.setAttribute('lang', 'en');
            description.textContent = slots.description;
            frame.replaceChildren(dom, description);
            frame.setAttribute('aria-describedby', descriptionId);
            slotted = { content: createSlottedContent(hole), signature };
            slotted.content.draw(
              slots.parts(id(), dataOf(node)),
              slots.slots(id(), dataOf(node)),
            );
            if (focusedKey !== null) focusSlot(focusedKey, 'end');
            return;
          }
          slotted.content.draw(
            slots.parts(id(), dataOf(node)),
            slots.slots(id(), dataOf(node)),
          );
        };

        const slotOf = (key: string): InlineValueSlot | undefined =>
          slotted?.content.slotNamed(key)?.slot;
        const controlOf = (key: string): HTMLElement | null =>
          slotted?.content.slotNamed(key)?.control ?? null;

        const focusSlot = (
          key: string,
          caret: 'start' | 'end' | 'all' = 'end',
        ): boolean => {
          const control = controlOf(key);
          if (control === null) return false;
          control.focus();
          if (control instanceof HTMLInputElement) {
            const length = control.value.length;
            if (caret === 'all') control.setSelectionRange(0, length);
            else {
              const at = caret === 'start' ? 0 : length;
              control.setSelectionRange(at, at);
            }
          }
          return true;
        };

        /** The value's data changes, as one step of the document. */
        const dispatchData = (data: unknown, keyboardElsewhere = false) => {
          const position = positionOf();
          if (position === undefined) return;
          const current = view.state.doc.nodeAt(position);
          if (current?.type.name !== INLINE_VALUE_NODE) return;
          const tr = view.state.tr.setNodeMarkup(position, undefined, {
            ...current.attrs,
            data,
          });
          // A leaf's markup is replaced whole: the value stays selected,
          // unless the keyboard has left it for somewhere else, which keeps
          // the caret that a press there put (`keptSelection`). A change
          // made in the value's own controls selects the value whatever was
          // selected before, so this is not `keepingNodeSelected`.
          tr.setSelection(
            (keyboardElsewhere ? keptSelection(view, tr) : null) ??
              NodeSelection.create(tr.doc, position),
          );
          view.dispatch(tr);
        };

        const closeHistoryNow = () => {
          view.dispatch(closeHistory(view.state.tr));
        };

        const announce = (text: string) => source.announce?.(text);

        /**
         * The value is left: the caret goes beside it (`side`), or stays
         * wherever the keyboard went (`none`), and the consumer decides
         * whether it stays, is taken back or goes back to its last data.
         */
        const leave = (side: 'after' | 'before' | 'none') => {
          if (leavingNow || destroyed) return;
          leavingNow = true;
          try {
            const position = positionOf();
            const slots = slotsOf();
            if (position === undefined) return;
            slots?.onFocusChange?.(null);
            slotWithKeyboard = undefined;
            closeHistoryNow();
            if (side !== 'none') {
              const at = side === 'after' ? position + node.nodeSize : position;
              view.dispatch(
                view.state.tr.setSelection(
                  TextSelection.create(view.state.doc, at),
                ),
              );
              view.focus();
            }
            const leaving = slots?.leaving(id(), dataOf(node)) ?? {
              outcome: 'keep',
            };
            if (leaving.outcome === 'keep') return;
            if (leaving.outcome === 'revert') {
              dispatchData(leaving.data, side === 'none');
              closeHistoryNow();
              if (side !== 'none') {
                const after = positionOf();
                if (after !== undefined) {
                  view.dispatch(
                    view.state.tr.setSelection(
                      TextSelection.create(
                        view.state.doc,
                        side === 'after' ? after + node.nodeSize : after,
                      ),
                    ),
                  );
                }
              }
              announce(leaving.announcement);
              return;
            }
            // Taken back by Undo as if never put in, so Undo does not
            // bring it back; otherwise removed as an ordinary change.
            const focus = side !== 'none';
            if (!takeBackInsertion(editor, position, { focus })) {
              const at = positionOf();
              if (at !== undefined) {
                const tr = view.state.tr.delete(at, at + node.nodeSize);
                dispatchRemoval(editor, tr, tr.selection, { focus });
              }
            }
            announce(leaving.announcement);
          } finally {
            leavingNow = false;
          }
        };

        /** The next or previous slot, or out of the value past either end. */
        const step = (
          key: string,
          direction: 1 | -1,
          caret: 'start' | 'end' | 'all',
        ) => {
          const controls = slotted?.content.controls() ?? [];
          const index = controls.findIndex(
            (control) => control.getAttribute(SLOT_CONTROL_ATTRIBUTE) === key,
          );
          const next = controls[index + direction];
          const nextKey = next?.getAttribute(SLOT_CONTROL_ATTRIBUTE);
          if (nextKey !== null && nextKey !== undefined) {
            focusSlot(nextKey, direction === 1 ? caret : 'end');
            return;
          }
          leave(direction === 1 ? 'after' : 'before');
        };

        const setExpanded = (key: string, expanded: boolean) => {
          const made = slotted?.content.slotNamed(key);
          for (const element of [made?.control, made?.button]) {
            if (
              element !== null &&
              element !== undefined &&
              made?.slot.menu &&
              // A text box cannot say it (see `createSlottedContent`).
              !(element instanceof HTMLInputElement)
            ) {
              element.setAttribute('aria-expanded', String(expanded));
            }
          }
        };

        const openMenu = (key: string, typed: string) => {
          const slots = slotsOf();
          const made = slotted?.content.slotNamed(key);
          if (slots === undefined || made === undefined || !made.slot.menu) {
            return;
          }
          menuOpen = true;
          setExpanded(key, true);
          let settled = false;
          slots.openMenu({
            id: id(),
            data: dataOf(node),
            key,
            anchor: made.frame,
            typed,
            choose: (data, focus) => {
              if (settled) return;
              settled = true;
              menuOpen = false;
              setExpanded(key, false);
              closeHistoryNow();
              dispatchData(data);
              closeHistoryNow();
              if (!focusSlot(focus ?? key)) focusSlot(key);
            },
            dismiss: () => {
              if (settled) return;
              settled = true;
              menuOpen = false;
              setExpanded(key, false);
              focusSlot(key);
            },
          });
        };

        /**
         * Opens the value's settings (`onActivate`) from a slot. The keyboard
         * goes to them without leaving the value: the settings decide, as
         * they close, what happens to it (`handle.leave`).
         */
        const activate = () => {
          const onActivate = source.current()?.onActivate;
          if (onActivate === undefined) return;
          activating = true;
          onActivate(id(), frame, handle);
        };

        /** The undo and redo keys go to the editor, never to the input. */
        const forwardToEditor = (event: KeyboardEvent, key: string) => {
          view.someProp('handleKeyDown', (handle) => handle(view, event));
          if (!destroyed) focusSlot(key);
        };

        const onSlotKey = (event: KeyboardEvent, key: string) => {
          const slot = slotOf(key);
          const control = controlOf(key);
          if (slot === undefined || control === null) return;
          const isInput = control instanceof HTMLInputElement;
          const mod = event.ctrlKey || event.metaKey;
          // A shortcut is a modifier with a character: the modifier with a
          // key that is not one (an arrow, Home, Backspace) moves the caret
          // or deletes in the input, as it does in any other.
          if (mod && !event.altKey && event.key.length === 1) {
            const letter = event.key.toLowerCase();
            if (letter === 'z' || letter === 'y') {
              event.preventDefault();
              forwardToEditor(event, key);
              return;
            }
            // Selecting, copying, cutting and pasting work in an input as
            // they always do; formatting keys do nothing in a slot.
            if (isInput && ['a', 'c', 'v', 'x'].includes(letter)) return;
            event.preventDefault();
            return;
          }
          if (event.key === 'Tab') {
            event.preventDefault();
            step(key, event.shiftKey ? -1 : 1, 'end');
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            leave('after');
            return;
          }
          if (event.key === 'ArrowDown' && event.altKey) {
            event.preventDefault();
            openMenu(key, '');
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            // The value is the selection while a slot has the keyboard, so
            // Shift+Enter opens its settings, as it does for the selected
            // value in the text.
            if (event.shiftKey) activate();
            else if (!isInput && slot.menu) openMenu(key, '');
            else leave('after');
            return;
          }
          const arrow = arrowStep(event, control);
          if (arrow !== undefined) {
            event.preventDefault();
            step(key, arrow === 'forward' ? 1 : -1, 'start');
            return;
          }
          if (isInput) {
            if (event.key === '{' && slot.menu) menuAfterInput = key;
            return;
          }
          if (event.key === 'Backspace' || event.key === 'Delete') {
            event.preventDefault();
            const slots = slotsOf();
            if (slots === undefined) return;
            dispatchData(slots.cleared(id(), dataOf(node), key));
            focusSlot(key);
            return;
          }
          if (event.key === ' ') {
            event.preventDefault();
            openMenu(key, '');
            return;
          }
          if (event.key.length === 1 && !event.altKey && slot.menu) {
            event.preventDefault();
            openMenu(key, event.key);
          }
        };

        const typedInto = (key: string) => {
          const control = controlOf(key);
          const slots = slotsOf();
          if (!(control instanceof HTMLInputElement) || slots === undefined) {
            return;
          }
          dispatchData(slots.typed(id(), dataOf(node), key, control.value));
          if (menuAfterInput === key) {
            menuAfterInput = undefined;
            openMenu(key, '{');
          }
        };

        const keyOfEvent = (event: Event): string | undefined => {
          const { target } = event;
          return slotted?.content.keyOf(target instanceof Node ? target : null);
        };

        frame.addEventListener('keydown', (event) => {
          const key = keyOfEvent(event);
          if (key === undefined) return;
          const { target } = event;
          if (
            target instanceof Element &&
            target.hasAttribute(SLOT_BUTTON_ATTRIBUTE)
          ) {
            return;
          }
          // An input method's own keys (Enter to confirm, Escape to cancel,
          // the arrows and Tab to move among its candidates) belong to it
          // while it is composing, never to the value.
          if (
            event.isComposing ||
            event.keyCode === 229 ||
            slotted?.content.composing() === true
          ) {
            return;
          }
          onSlotKey(event, key);
        });
        frame.addEventListener('input', (event) => {
          const key = keyOfEvent(event);
          if (key === undefined) return;
          if (
            (event instanceof InputEvent && event.isComposing) ||
            slotted?.content.composing() === true
          ) {
            return;
          }
          typedInto(key);
        });
        frame.addEventListener('compositionstart', () => {
          slotted?.content.setComposing(true);
        });
        frame.addEventListener('compositionend', (event) => {
          slotted?.content.setComposing(false);
          const key = keyOfEvent(event);
          if (key !== undefined) typedInto(key);
        });
        frame.addEventListener('mousedown', (event) => {
          const { target } = event;
          if (
            target instanceof Element &&
            target.closest(`[${SLOT_BUTTON_ATTRIBUTE}]`) !== null
          ) {
            // The keyboard stays where it is until the menu takes it.
            event.preventDefault();
            return;
          }
          if (keyOfEvent(event) === undefined && slotted !== null) {
            activating = true;
          }
        });
        frame.addEventListener('click', (event) => {
          const { target } = event;
          const button =
            target instanceof Element
              ? target.closest(`[${SLOT_BUTTON_ATTRIBUTE}]`)
              : null;
          const key =
            button?.getAttribute(SLOT_BUTTON_ATTRIBUTE) ?? keyOfEvent(event);
          if (key === undefined || key === null) return;
          const control = controlOf(key);
          if (
            button !== null ||
            (control !== null &&
              !(control instanceof HTMLInputElement) &&
              control.contains(target instanceof Node ? target : null))
          ) {
            event.preventDefault();
            openMenu(key, '');
          }
        });
        frame.addEventListener('focusin', (event) => {
          const key = keyOfEvent(event);
          const slots = slotsOf();
          if (key === undefined || slots === undefined) return;
          activating = false;
          if (slotWithKeyboard !== undefined && slotWithKeyboard !== key) {
            closeHistoryNow();
          }
          slotWithKeyboard = key;
          // The value is the selection while a slot has the keyboard, so it
          // draws its ring and the toolbar describes it.
          const position = positionOf();
          if (
            position !== undefined &&
            !(
              view.state.selection instanceof NodeSelection &&
              view.state.selection.from === position
            )
          ) {
            view.dispatch(
              view.state.tr.setSelection(
                NodeSelection.create(view.state.doc, position),
              ),
            );
          }
          const made = slotted?.content.slotNamed(key);
          if (made !== undefined) {
            slots.onFocusChange?.({
              id: id(),
              data: dataOf(node),
              key,
              element: made.frame,
            });
          }
        });
        frame.addEventListener('focusout', (event) => {
          if (slotted === null || leavingNow) return;
          const next = event.relatedTarget;
          if (next instanceof Node && frame.contains(next)) return;
          if (menuOpen) return;
          if (activating) {
            activating = false;
            return;
          }
          // Decided once focus has settled: a window that loses focus to
          // another application leaves the value as it is.
          setTimeout(() => {
            if (destroyed || leavingNow || menuOpen) return;
            const active = document.activeElement;
            if (active !== null && frame.contains(active)) return;
            if (!document.hasFocus()) return;
            leave('none');
          }, 0);
        });

        /**
         * Restored by Undo or Redo (`settleRestoredValues`). Neither change
         * made here enters the history, so Redo still brings back what Undo
         * took away.
         */
        const settle = () => {
          if (destroyed || leavingNow || menuOpen) return;
          if (frame.contains(document.activeElement)) return;
          const slots = slotsOf();
          const position = positionOf();
          if (slots === undefined || position === undefined) return;
          const leaving = slots.leaving(id(), dataOf(node));
          if (leaving.outcome === 'keep') return;
          const tr = view.state.tr;
          if (leaving.outcome === 'revert') {
            keepingNodeSelected(tr, position, (change) =>
              change.setNodeMarkup(position, undefined, {
                ...node.attrs,
                data: leaving.data,
              }),
            );
          } else {
            tr.delete(position, position + node.nodeSize);
          }
          tr.setMeta('addToHistory', false);
          view.dispatch(tr);
          announce(leaving.announcement);
        };

        const handle: RichTextInlineValueHandle = {
          data: () => (destroyed ? undefined : dataOf(node)),
          update: (data) => dispatchData(data),
          closeHistory: closeHistoryNow,
          leave: () => leave('none'),
        };

        VIEWS.set(frame, {
          handle,
          settle,
          enter: (which, options) => {
            const controls = slotted?.content.controls() ?? [];
            const control = which === 'first' ? controls[0] : controls.at(-1);
            const key = control?.getAttribute(SLOT_CONTROL_ATTRIBUTE);
            if (key === null || key === undefined) return false;
            focusSlot(key, 'end');
            const slot = slotOf(key);
            if (
              options?.opensEmptyMenu === true &&
              slot?.menu === true &&
              slot.entry.kind === 'chip' &&
              slot.entry.display === null
            ) {
              openMenu(key, '');
            }
            return true;
          },
        });

        draw();
        const drawn = drawnValuesOf(source);
        drawn.add(draw);
        return {
          dom: frame,
          update: (next) => {
            if (next.type !== node.type) return false;
            const changed =
              idOf(next) !== idOf(node) || dataOf(next) !== dataOf(node);
            node = next;
            if (changed) {
              frame.setAttribute(ATTRIBUTE, idOf(node));
              draw();
            }
            return true;
          },
          selectNode: () => {
            frame.setAttribute('data-selected', '');
            frame.classList.add('ProseMirror-selectednode');
          },
          deselectNode: () => {
            frame.removeAttribute('data-selected');
            frame.classList.remove('ProseMirror-selectednode');
          },
          // ProseMirror handles nothing that happens in a slot: its keys,
          // typing, composition, clicks and drags are the slot's own.
          stopEvent: (event) => {
            const { target } = event;
            return (
              slotted !== null &&
              target instanceof Node &&
              slotted.content.keyOf(target) !== undefined
            );
          },
          ignoreMutation: () => true,
          destroy: () => {
            destroyed = true;
            drawn.delete(draw);
            VIEWS.delete(frame);
            if (slotted !== null && frame.contains(document.activeElement)) {
              slotsOf()?.onFocusChange?.(null);
            }
          },
        };
      };
    },

    onBeforeCreate() {
      SOURCE_OF_EDITOR.set(this.editor, source);
    },

    // Before the keys of the blocks that the value can stand in (a field's
    // question swallows Shift+Enter, so that no line break goes into it):
    // a selected value's own keys come first.
    addExtensions() {
      return [createInlineValueKeys(source)];
    },

    addProseMirrorPlugins() {
      const { schema } = this.editor;
      return [
        new Plugin({
          key: RESTORED_BY_HISTORY,
          state: {
            init: () => false,
            apply: (tr) => isHistoryTransaction(tr),
          },
          view: () => ({
            update: (view) => {
              if (RESTORED_BY_HISTORY.getState(view.state) === true) {
                settleRestoredValues(view);
              }
            },
          }),
        }),
        new Plugin({
          key: new PluginKey('inlineValues'),
          props: {
            handleClickOn: (view, _position, node, nodePosition, event) => {
              if (node.type.name !== INLINE_VALUE_NODE) return false;
              const onActivate = source.current()?.onActivate;
              if (onActivate === undefined) return false;
              view.dispatch(
                view.state.tr.setSelection(
                  NodeSelection.create(view.state.doc, nodePosition),
                ),
              );
              const element = view.nodeDOM(nodePosition);
              const handle =
                element instanceof HTMLElement
                  ? VIEWS.get(element)?.handle
                  : undefined;
              if (element instanceof HTMLElement && handle !== undefined) {
                onActivate(idOf(node), element, handle);
              }
              event.preventDefault();
              return true;
            },
            transformPasted: (slice: Slice) => {
              const consumer = source.current();
              const pasted = consumer?.slots?.pasted;
              const written = (consumer?.written ?? []).filter(
                ({ text }) => text !== '',
              );
              let content = slice.content;
              if (pasted !== undefined) {
                content = withPastedData(content, pasted);
              }
              if (written.length > 0) {
                content = withWrittenValues(content, written, schema);
              }
              return content === slice.content
                ? slice
                : new Slice(content, slice.openStart, slice.openEnd);
            },
          },
        }),
      ];
    },
  });
