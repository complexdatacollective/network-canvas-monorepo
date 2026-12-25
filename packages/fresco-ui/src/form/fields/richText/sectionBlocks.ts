import { Extension } from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode, NodeType } from '@tiptap/pm/model';
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { blockFitsAt, isOneEmptyLine } from './allowedHere';
import { blockDragPlugin, endBlockDrag } from './blockDrag';
import { firstSettingsControlIn } from './settingsControls';

/**
 * The schema group of the blocks that stand as whole sections of a document
 * (a form's fields, conditional sections): allowed among the document's own blocks
 * and inside a conditional section's branches, never inside a list item, a heading or
 * a paragraph.
 */
export const SECTION_GROUP = 'section';

const isSectionType = (type: NodeType): boolean =>
  (type.spec.group ?? '').split(' ').includes(SECTION_GROUP);

const isSection = (node: ProseMirrorNode): boolean => isSectionType(node.type);

const sectionTypesOf = (type: NodeType): NodeType[] =>
  Object.values(type.schema.nodes).filter(isSectionType);

/** Whether a node of `type` can hold sections among its children. */
export const holdsSections = (type: NodeType): boolean =>
  sectionTypesOf(type).some((section) => type.contentMatch.matchType(section));

/** Whether `node` is a block whose own children contain blocks: a conditional section. */
export const holdsBranches = (node: ProseMirrorNode): boolean => {
  const first = node.firstChild;
  return first !== null && !node.isTextblock && holdsSections(first.type);
};

/** Whether the children of `node`, at `depth`, are blocks: the document, or a branch. */
const isBlockContainer = (node: ProseMirrorNode, depth: number): boolean =>
  depth === 0 || holdsSections(node.type);

/** A block of the document, and where it is. */
type FoundBlock = Readonly<{ pos: number; node: ProseMirrorNode }>;

/**
 * The block the selection is: a block selected whole (a paragraph, a heading,
 * a whole list, a rule, a field, a conditional section, a file), not text in one. A
 * caret in a paragraph is not a selection of the paragraph.
 */
export const selectedBlockOf = (
  state: Pick<EditorState, 'selection'>,
): FoundBlock | null => {
  const { selection } = state;
  if (!(selection instanceof NodeSelection)) return null;
  const { $from } = selection;
  return isBlockContainer($from.parent, $from.depth)
    ? { pos: selection.from, node: selection.node }
    : null;
};

/**
 * The block the selection is in: a block selected whole, or the innermost
 * block that the caret (or the start of a selection of text) is in. In a
 * list, that is the whole list: its items are not blocks.
 */
export const blockAtSelection = (state: EditorState): FoundBlock | null => {
  const selected = selectedBlockOf(state);
  if (selected !== null) return selected;
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if (isBlockContainer($from.node(depth - 1), depth - 1)) {
      return { pos: $from.before(depth), node: $from.node(depth) };
    }
  }
  return null;
};

/**
 * The innermost conditional section whose branches contain the whole selection: the
 * one round the caret, or round the block that is selected.
 */
export const branchedSectionAround = (
  state: Pick<EditorState, 'selection'>,
): FoundBlock | null => {
  const { $from, to } = state.selection;
  for (let depth = $from.sharedDepth(to); depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (holdsBranches(node)) return { pos: $from.before(depth), node };
  }
  return null;
};

/**
 * The conditional section that is being worked in: the one selected, or else the
 * innermost whose branches contain the selection. It is the one that shows
 * its settings.
 */
export const branchedSectionAt = (
  state: Pick<EditorState, 'selection'>,
): FoundBlock | null => {
  const selected = selectedBlockOf(state);
  return selected !== null && holdsBranches(selected.node)
    ? selected
    : branchedSectionAround(state);
};

/**
 * The caret directly after the block at `position`, as Arrow Down leaves it:
 * at the start of the text that comes next, or, where a block with no text of
 * its own (or nothing) comes next, in the gap between them (`GapCaret`).
 */
const caretAfter = (doc: ProseMirrorNode, position: number): Selection => {
  const after = position + (doc.nodeAt(position)?.nodeSize ?? 0);
  let at = after;
  for (
    let node = doc.resolve(after).nodeAfter;
    node !== null && !isSection(node);
    node = node.firstChild
  ) {
    at += 1;
    if (node.isTextblock) return TextSelection.create(doc, at);
  }
  return new GapCursor(doc.resolve(after));
};

/**
 * The first control in the settings of `block`, a conditional section, which shows
 * them in place while it is selected (`ConditionalSectionSettingsRow`).
 */
const settingsControlOf = (
  view: EditorView,
  block: FoundBlock,
): HTMLElement | null => {
  if (!holdsBranches(block.node)) return null;
  const dom = view.nodeDOM(block.pos);
  const settings =
    dom instanceof HTMLElement
      ? dom.querySelector('[data-logic-settings]')
      : null;
  return settings === null ? null : firstSettingsControlIn(settings);
};

/**
 * The tab of `block` (`BlockTab`), where it has one now: its own, and not
 * the tab of a block inside it (a conditional section's branches hold blocks of
 * their own). A tab belongs to the block whose line (the element that its
 * view draws, `data-node-view-wrapper`) is the nearest round it.
 */
const tabOf = (view: EditorView, block: FoundBlock): HTMLElement | null => {
  const dom = view.nodeDOM(block.pos);
  if (!(dom instanceof HTMLElement)) return null;
  const line = dom.querySelector(':scope > [data-node-view-wrapper]') ?? dom;
  return (
    Array.from(dom.querySelectorAll<HTMLElement>('[data-block-tab]')).find(
      (tab) => (tab.closest('[data-node-view-wrapper]') ?? dom) === line,
    ) ?? null
  );
};

/**
 * What Tab on the selected block moves to: the first control of its tab that
 * is a Tab stop, or, for a conditional section, the first control of its settings. A
 * button kept out of the Tab order (a field's button that its settings button
 * reaches) is passed over.
 */
export const tabControlOf = (
  view: EditorView,
  block: FoundBlock,
): HTMLElement | null =>
  settingsControlOf(view, block) ??
  tabOf(view, block)?.querySelector<HTMLElement>(
    'button:not([disabled]):not([tabindex="-1"])',
  ) ??
  null;

/** The button of a block's tab that Enter on the selected block presses. */
export const tabActionOf = (
  view: EditorView,
  block: FoundBlock,
): HTMLElement | null =>
  tabOf(view, block)?.querySelector<HTMLElement>(
    '[data-block-action]:not([disabled])',
  ) ?? null;

/** Whether `node` is a section whose first or last child holds sections. */
const enterableAt = (
  node: ProseMirrorNode,
  side: 'first' | 'last',
): boolean => {
  if (!isSection(node)) return false;
  const child = side === 'first' ? node.firstChild : node.lastChild;
  return child !== null && holdsSections(child.type);
};

/**
 * Where a block moved one step up or down goes: past the block beside it,
 * into the nearest branch of a conditional section beside it, or out of the branch it
 * is in, into the branch beside that or past the conditional section.
 * Null at the very top or bottom of the document.
 */
const moveTarget = (
  doc: ProseMirrorNode,
  position: number,
  size: number,
  direction: 'up' | 'down',
): number | null => {
  const $pos = doc.resolve(position);
  const parent = $pos.parent;
  const index = $pos.index();
  if (direction === 'up') {
    const before = index > 0 ? parent.child(index - 1) : null;
    if (before !== null) {
      const start = position - before.nodeSize;
      // The end of the last branch: inside the block and inside the branch.
      return enterableAt(before, 'last') ? start + before.nodeSize - 2 : start;
    }
    if ($pos.depth < 2 || !isSection($pos.node($pos.depth - 1))) return null;
    const branchIndex = $pos.index($pos.depth - 1);
    const branchStart = $pos.before($pos.depth);
    // The end of the branch before, or before the whole conditional section.
    return branchIndex > 0 ? branchStart - 1 : $pos.before($pos.depth - 1);
  }
  const end = position + size;
  const after = index < parent.childCount - 1 ? parent.child(index + 1) : null;
  if (after !== null) {
    return enterableAt(after, 'first') ? end + 2 : end + after.nodeSize;
  }
  if ($pos.depth < 2 || !isSection($pos.node($pos.depth - 1))) return null;
  const block = $pos.node($pos.depth - 1);
  const branchIndex = $pos.index($pos.depth - 1);
  const branchEnd = $pos.after($pos.depth);
  return branchIndex < block.childCount - 1
    ? branchEnd + 1
    : $pos.after($pos.depth - 1);
};

/**
 * Moves the block at `position` to `target` (a position between two blocks,
 * in the document as it is before the move), in `tr`, and selects it there:
 * the whole block, or the text at `offset` inside it. `bias` says which way
 * `target` leans when the block is taken out right beside it. Taking the
 * last block out of a branch leaves it an empty paragraph, and a block put
 * in a branch that shows nothing takes the place of that paragraph, as one
 * put in with the caret there does (`placeBlocks`). Returns where the block
 * went, or null (with `tr` left unusable) where it cannot go there.
 */
const placeBlock = (
  tr: Transaction,
  position: number,
  target: number,
  bias: -1 | 1,
  select: 'node' | Readonly<{ offset: number }>,
): number | null => {
  const node = tr.doc.nodeAt(position);
  if (node === null) return null;
  const { parent: into } = tr.doc.resolve(target);
  const replacesLine = holdsSections(into.type) && isOneEmptyLine(into);
  tr.delete(position, position + node.nodeSize);
  let placed = tr.mapping.map(target, bias);
  try {
    tr.insert(placed, node);
  } catch {
    return null;
  }
  if (tr.doc.nodeAt(placed)?.type !== node.type) return null;
  if (replacesLine) {
    const above = tr.doc.resolve(placed).nodeBefore;
    if (above === null) {
      const start = placed + node.nodeSize;
      tr.delete(start, start + into.content.size);
    } else {
      tr.delete(placed - above.nodeSize, placed);
      placed -= above.nodeSize;
    }
  }
  tr.setSelection(
    select === 'node'
      ? NodeSelection.create(tr.doc, placed)
      : TextSelection.create(tr.doc, placed + select.offset),
  );
  return placed;
};

/**
 * A block moved up or down by the researcher (`moved`), or one that could
 * not move that way, since it is already at the top or the bottom of the
 * document: said by the transaction that moves it, or by one that changes
 * nothing, so that the move can be announced (see `BlockFrameLayer`).
 */
export type BlockMove = Readonly<{ direction: 'up' | 'down'; moved: boolean }>;

const BLOCK_MOVE = 'blockMove';

const isBlockMove = (value: unknown): value is BlockMove =>
  typeof value === 'object' &&
  value !== null &&
  'direction' in value &&
  (value.direction === 'up' || value.direction === 'down') &&
  'moved' in value &&
  typeof value.moved === 'boolean';

const markBlockMove = (tr: Transaction, move: BlockMove): Transaction =>
  tr.setMeta(BLOCK_MOVE, move);

/** The move of a block that `tr` makes, or says could not be made. */
export const blockMoveOf = (tr: Transaction): BlockMove | null => {
  const given: unknown = tr.getMeta(BLOCK_MOVE);
  return isBlockMove(given) ? given : null;
};

/**
 * Moves the block at `position` to `target`, a position between two blocks
 * (in the document or in a conditional section's branch), as one edit that is undone
 * on its own, and selects it there: what a block dropped by its handle does
 * (see `BlockFrameLayer`). The drag ends with it. Returns whether it moved.
 */
export const moveBlockTo = (
  view: EditorView,
  position: number,
  target: number,
): boolean => {
  const tr = view.state.tr;
  const bias = target > position ? 1 : -1;
  if (placeBlock(tr, position, target, bias, 'node') === null) return false;
  markBlockMove(tr, { direction: bias === 1 ? 'down' : 'up', moved: true });
  view.dispatch(closeHistory(endBlockDrag(tr)).scrollIntoView());
  return true;
};

/**
 * Moves the selected block (or the block the caret is in) one step up or
 * down, as one edit, keeping what was selected. Mod-Shift-ArrowUp and
 * Mod-Shift-ArrowDown: the keyboard's way of dragging a block by its handle.
 * A block already at the top or the bottom of the document stays where it
 * is, and the transaction says so (`blockMoveOf`), as a move says where the
 * block went, so that either can be announced.
 */
export const moveBlock = (
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  direction: 'up' | 'down',
): boolean => {
  const found = blockAtSelection(state);
  if (found === null) return false;
  const { pos: position, node } = found;
  const target = moveTarget(state.doc, position, node.nodeSize, direction);
  if (dispatch === undefined) return true;
  if (target === null) {
    dispatch(markBlockMove(state.tr, { direction, moved: false }));
    return true;
  }
  const { selection } = state;
  const tr = state.tr;
  const placed = placeBlock(
    tr,
    position,
    target,
    direction === 'up' ? -1 : 1,
    selection instanceof NodeSelection
      ? 'node'
      : { offset: selection.from - position },
  );
  if (placed === null) return false;
  dispatch(markBlockMove(tr, { direction, moved: true }).scrollIntoView());
  return true;
};

/**
 * Backspace on an empty line that is first among its blocks, with a block
 * that is not a line (a field, a conditional section, a file) under it, removes the
 * line and selects that block: there is nothing above the line for
 * ProseMirror to join it to, so it would otherwise stay.
 */
const removeFirstEmptyLine = (
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean => {
  const { $from, empty } = state.selection;
  const { parent: line, depth } = $from;
  if (
    !empty ||
    line.type.name !== 'paragraph' ||
    line.content.size > 0 ||
    depth < 1 ||
    !isBlockContainer($from.node(depth - 1), depth - 1) ||
    $from.index(depth - 1) > 0
  ) {
    return false;
  }
  const next = $from.node(depth - 1).maybeChild(1);
  if (next === null || next.isTextblock || !NodeSelection.isSelectable(next)) {
    return false;
  }
  const start = $from.before(depth);
  const tr = state.tr.delete(start, $from.after(depth));
  dispatch(
    tr.setSelection(NodeSelection.create(tr.doc, start)).scrollIntoView(),
  );
  return true;
};

/**
 * Whether `target` is in text that can be written in, inside `container`:
 * not in something drawn there that is not text (a field's control, a
 * value among the words).
 */
const isWrittenIn = (target: EventTarget | null, container: Node): boolean => {
  if (!(target instanceof Element) || !container.contains(target)) {
    return false;
  }
  const nearest = target.closest('[contenteditable]');
  return (
    nearest !== null && nearest.getAttribute('contenteditable') !== 'false'
  );
};

/**
 * Whether Mod is the Command key, as it is on Apple's platforms, where
 * ProseMirror reads it as Meta. Elsewhere it is Control.
 */
export const modIsCommand = (): boolean =>
  typeof navigator !== 'undefined' &&
  /Mac|iP(hone|[oa]d)/.test(navigator.platform);

/** Mod, as `aria-keyshortcuts` names it. */
const modKeyName = (): 'Meta' | 'Control' =>
  modIsCommand() ? 'Meta' : 'Control';

/**
 * Mod-Shift-F, which puts in a field, as `aria-keyshortcuts` names it: on
 * the editor, and on a button that does the same.
 */
const insertFieldKeyShortcut = (): string => `${modKeyName()}+Shift+F`;

/**
 * Whether a field can go in at the selection of `state`: where Mod-Shift-F
 * puts one in (`fieldBlockInsertion`, which asks the same of the field it
 * makes). Not in a document without fields, and not with the caret in a list.
 */
const fieldFitsAt = (state: EditorState): boolean => {
  const field = state.schema.nodes.fieldBlock?.createAndFill();
  return (
    field !== null && field !== undefined && blockFitsAt(state.selection, field)
  );
};

/**
 * The keys that work on the document's blocks, as `aria-keyshortcuts` names
 * them, since the handle and the frames that do the same with the pointer
 * are hidden from assistive technology: Escape selects the block the caret
 * is in, Mod-Shift-ArrowUp and Mod-Shift-ArrowDown move it, and Mod-Shift-F
 * puts in a field where one can go in at the caret. The editor also
 * describes them in words (see `RichTextEditor`).
 */
const blockKeyShortcuts = (state: EditorState): string => {
  const mod = modKeyName();
  return [
    'Escape',
    `${mod}+Shift+ArrowUp`,
    `${mod}+Shift+ArrowDown`,
    ...(fieldFitsAt(state) ? [insertFieldKeyShortcut()] : []),
  ].join(' ');
};

/**
 * The keys that work on the document's blocks, described in words for a
 * screen reader (which reads them with the editor's description), in
 * English, as text that only a screen reader reads always is: the sentences
 * that `blockKeyShortcuts` names the keys of, with Tab and Enter, which reach
 * and open a selected block's settings. `fields` says whether a field can go
 * in at the caret, which is where Mod-Shift-F puts one in.
 */
export const blockKeyDescription = (fields: boolean): string => {
  const mod = modIsCommand() ? 'Command' : 'Control';
  return [
    'Press Escape to select the block that you are in.',
    'If the block has settings, press Tab to reach them, or Enter to open them.',
    `Press ${mod}+Shift+Up Arrow or ${mod}+Shift+Down Arrow to move the block.`,
    ...(fields ? [`Press ${mod}+Shift+F to add a field.`] : []),
  ].join(' ');
};

/**
 * The selection one level outwards from the selection of `state`, where
 * Escape goes, and whether the key is spent on it; null where there is no
 * level outside it (see `DocumentBlocks`).
 */
const oneLevelOutwards = (
  state: EditorState,
): Readonly<{ selection: Selection; spent: boolean }> | null => {
  const { doc, selection } = state;
  const around = branchedSectionAround(state);
  const selected = selectedBlockOf(state);
  if (selected !== null) {
    if (holdsBranches(selected.node)) {
      return { selection: caretAfter(doc, selected.pos), spent: true };
    }
    return around === null
      ? null
      : { selection: NodeSelection.create(doc, around.pos), spent: true };
  }
  if (selection instanceof NodeSelection && around === null) return null;
  const block = blockAtSelection(state);
  return block === null
    ? null
    : {
        selection: NodeSelection.create(doc, block.pos),
        spent: around !== null,
      };
};

/**
 * What every block of a document shares where blocks have frames (see
 * `BlockFrameLayer`):
 *
 * - Mod-Shift-ArrowUp and Mod-Shift-ArrowDown move the selected block, or the
 *   block the caret is in, one step up or down (`moveBlock`). The editor
 *   names them, with Escape and a field's Mod-Shift-F, in its
 *   `aria-keyshortcuts` (`blockKeyShortcuts`), and the frames announce each
 *   move (`BlockFrameLayer`).
 * - Escape goes one level outwards. In a block's text it selects the block (a
 *   field's question and hint have their own Escape). On a block selected in
 *   a conditional section it selects the conditional section, and on a selected conditional section it
 *   puts the caret directly after it. In or on a conditional section it is spent;
 *   elsewhere it is not, and what the editor stands in may act on it too.
 * - Tab on a selected block moves to the first control of its tab, where it
 *   has one (`BlockTab`), and both Tab and Enter on a selected conditional section to
 *   the first control of its settings. Enter presses the tab's action, which
 *   opens the block's settings, or, in a tab with no action (a file that
 *   cannot be shown has no settings), moves to its first control as Tab does.
 *   Either way Enter on a block with a tab never changes the text.
 * - Backspace on an empty first line above a field, a conditional section or a file
 *   removes the line (`removeFirstEmptyLine`).
 * - Text typed or pasted over a selected block goes below it (see
 *   `ContentAtCaret`).
 * - A click on a section's frame, or on what its view draws that is not
 *   text, selects the whole section.
 * - A block is moved only by its handle, never by the browser's own drag: a
 *   press in the text of a selected block (a branch of a conditional section, a
 *   field's question) puts the caret there, as the click would, so that
 *   moving the pointer selects text rather than picking the block up.
 * - While a block is dragged by its handle, the document shows what dropping
 *   it would do (`blockDragPlugin`).
 */
export const DocumentBlocks = Extension.create({
  name: 'documentBlocks',

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-ArrowUp': ({ editor }) =>
        moveBlock(editor.state, editor.view.dispatch, 'up'),
      'Mod-Shift-ArrowDown': ({ editor }) =>
        moveBlock(editor.state, editor.view.dispatch, 'down'),
      'Backspace': ({ editor }) =>
        editor.isEditable &&
        removeFirstEmptyLine(editor.state, editor.view.dispatch),
      'Tab': ({ editor }) => {
        const selected = selectedBlockOf(editor.state);
        if (selected === null) return false;
        const control = tabControlOf(editor.view, selected);
        if (control === null) return false;
        control.focus();
        return true;
      },
      'Enter': ({ editor }) => {
        const selected = selectedBlockOf(editor.state);
        if (selected === null || !editor.isEditable) return false;
        const action = tabActionOf(editor.view, selected);
        if (action !== null) {
          action.click();
          return true;
        }
        const control = tabControlOf(editor.view, selected);
        if (control === null) return false;
        control.focus();
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      blockDragPlugin(),
      new Plugin({
        key: new PluginKey('documentBlocks'),
        props: {
          // The keys that select, move and put in blocks, named for
          // assistive technology, as the handle is hidden from it. They are
          // named only where they work: a read-only or disabled editor
          // moves and puts in nothing (as Tiptap's own `tabindex` is given
          // only to an editable editor).
          attributes: (state): Record<string, string> =>
            this.editor.isEditable
              ? { 'aria-keyshortcuts': blockKeyShortcuts(state) }
              : {},
          handleDOMEvents: {
            // ProseMirror lets the browser drag a selected node from any
            // press inside it, which would carry the whole block (a conditional
            // section, from a press in one of its branches).
            mousedown: (view, event) => {
              if (event.button !== 0 || event.shiftKey) return false;
              const selected = selectedBlockOf(view.state);
              const dom = selected === null ? null : view.nodeDOM(selected.pos);
              if (dom === null || !isWrittenIn(event.target, dom)) {
                return false;
              }
              const at = view.posAtCoords({
                left: event.clientX,
                top: event.clientY,
              });
              if (at === null) return false;
              view.dispatch(
                view.state.tr.setSelection(
                  Selection.near(view.state.doc.resolve(at.pos)),
                ),
              );
              // ProseMirror goes on to handle the press, from the caret.
              return false;
            },
          },
          handleKeyDown: (view, event) => {
            if (event.key !== 'Escape' || event.isComposing) return false;
            const outwards = oneLevelOutwards(view.state);
            if (outwards === null) return false;
            const tr = view.state.tr.setSelection(outwards.selection);
            const isCaret = !(outwards.selection instanceof NodeSelection);
            // The end of a long conditional section can be out of sight.
            view.dispatch(isCaret ? tr.scrollIntoView() : tr);
            // Outside a conditional section it is not spent: a host that undoes its
            // changes on Escape still does.
            if (!outwards.spent) return false;
            event.stopPropagation();
            return true;
          },
          // A click on a section's frame, or on what its view draws that is
          // not text (a field's control, a conditional section's heading, a branch's
          // label), selects the whole section.
          handleClickOn: (
            view,
            _position,
            node,
            nodePosition,
            event,
            direct,
          ) => {
            if (!direct || !view.editable) return false;
            let at: number | null = null;
            if (isSection(node)) {
              at = nodePosition;
            } else if (holdsSections(node.type) && nodePosition > 0) {
              const $branch = view.state.doc.resolve(nodePosition);
              if (isSection($branch.parent)) at = $branch.before();
            }
            if (at === null) return false;
            view.dispatch(
              view.state.tr.setSelection(
                NodeSelection.create(view.state.doc, at),
              ),
            );
            event.preventDefault();
            return true;
          },
        },
      }),
    ];
  },
});
