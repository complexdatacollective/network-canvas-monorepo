import {
  type Command,
  CommandManager,
  type CommandProps,
  commands as coreCommands,
  Extension,
  findParentNode,
  isList,
  isNodeActive,
  type JSONContent,
} from '@tiptap/core';
import { setBlockType } from '@tiptap/pm/commands';
import { GapCursor } from '@tiptap/pm/gapcursor';
import {
  Fragment,
  type Node as ProseMirrorNode,
  type NodeType,
  type ResolvedPos,
  type Schema,
  Slice,
} from '@tiptap/pm/model';
import { liftListItem, wrapInList } from '@tiptap/pm/schema-list';
import {
  AllSelection,
  EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { oneLineContentOf } from './oneLine';
import { VERSIONS_NODE } from './versionsNodeName';

/**
 * Whether `node` (a conditional section's branch, or a document) contains nothing but
 * one empty line: the place where its content is written.
 */
export const isOneEmptyLine = (node: ProseMirrorNode): boolean =>
  node.childCount === 1 &&
  node.firstChild?.type.name === 'paragraph' &&
  node.firstChild.content.size === 0;

/**
 * Where something can be put in or changed, decided once for each action by
 * the command that does it: the toolbar enables a control where
 * `editor.can()` says its command can run, and its keys, its Markdown
 * typing rule, the consumer's insert tools, paste and drop all ask the same
 * command or the same check. Each checks the schema at the place it would
 * change, the caret's own line or the block selected: it never climbs to an
 * ancestor that would accept the content, and never lets ProseMirror split a
 * block (a field, a conditional section, a list item) to make it fit. Where the
 * schema does not allow it, the command does nothing.
 *
 * The caret between two blocks that hold no text, or after the last of them
 * (`GapCursor`), is drawn as the empty line that typing there makes (see
 * `GapCaret`), and it is read as that line: what can be done on an empty
 * line can be done there, and a command that changes a line makes that line
 * first (`lineAtGap`).
 */

/**
 * At a gap (`GapCursor`), puts in `tr` the empty line that typing there
 * would make, as ProseMirror's own gap cursor makes it, with the caret in
 * it. Gives back whether it did; elsewhere it changes nothing.
 */
export const lineAtGap = (tr: Transaction): boolean => {
  const { selection } = tr;
  if (!(selection instanceof GapCursor)) return false;
  const { $from } = selection;
  const text = tr.doc.type.schema.nodes.text;
  if (text === undefined) return false;
  const wrapping = $from.parent
    .contentMatchAt($from.index())
    .findWrapping(text);
  if (wrapping === null || wrapping.length === 0) return false;
  let line = Fragment.empty;
  for (const type of wrapping.toReversed()) {
    const node = type.createAndFill(null, line);
    if (node === null) return false;
    line = Fragment.from(node);
  }
  tr.insert($from.pos, line);
  tr.setSelection(TextSelection.near(tr.doc.resolve($from.pos + 1)));
  return true;
};

/**
 * A transaction of its own, on a state that starts where `tr` is now, for
 * an action that has to make changes before it knows whether it can go on
 * (a line at a gap, a selection taken out): its steps join `tr` only when
 * it can (`onScratch`). Tiptap's chainable state gives out the command's own
 * transaction as its `tr`, so a state of its own is made.
 */
const scratchOf = (tr: Transaction): Transaction =>
  EditorState.create({ doc: tr.doc, selection: tr.selection }).tr;

/**
 * Runs `act` on a transaction of its own (see `scratchOf`), and, when it can
 * go on and the command is dispatching, puts its steps and selection into
 * `tr`. Gives back whether it could.
 */
export const onScratch = (
  tr: Transaction,
  dispatching: boolean,
  act: (scratch: Transaction) => boolean,
): boolean => {
  const scratch = scratchOf(tr);
  if (!act(scratch)) return false;
  if (!dispatching) return true;
  for (const step of scratch.steps) tr.step(step);
  tr.setSelection(Selection.fromJSON(tr.doc, scratch.selection.toJSON()));
  if (scratch.storedMarksSet) tr.setStoredMarks(scratch.storedMarks);
  if (scratch.scrolledIntoView) tr.scrollIntoView();
  return true;
};

/**
 * Runs `command` after `prepare`, on a state of its own that starts from
 * what `prepare` made of the selection (a line at a gap, lines lifted out
 * of a list, headings made paragraphs), as one edit: since Tiptap's commands
 * read positions as if the transaction they are given had no steps yet, the
 * steps of both join `tr` only once `command` has run. Gives back whether
 * `command` ran, or null where `prepare` made nothing; asked whether it can
 * run, it answers for what `prepare` made.
 */
const runPrepared = (
  props: CommandProps,
  prepare: (state: EditorState) => Transaction | null,
  command: Command,
): boolean | null => {
  const { tr, editor } = props;
  const own = EditorState.create({ doc: tr.doc, selection: tr.selection });
  const prepared = prepare(own);
  if (prepared === null) return null;
  const next = own.apply(prepared);
  const inner = next.tr;
  const done = command(
    new CommandManager({ editor, state: next }).buildProps(
      inner,
      props.dispatch !== undefined,
    ),
  );
  if (!done || !props.dispatch) return done;
  for (const step of [...prepared.steps, ...inner.steps]) tr.step(step);
  tr.setSelection(Selection.fromJSON(tr.doc, inner.selection.toJSON()));
  if (inner.storedMarksSet) tr.setStoredMarks(inner.storedMarks);
  return true;
};

/** What `lineAtGap` makes of `state`, or null away from a gap. */
const lineMadeAtGap = (state: EditorState): Transaction | null => {
  const { tr } = state;
  return lineAtGap(tr) ? tr : null;
};

/**
 * `command`, run at a gap on the line that typing there makes (see
 * `lineAtGap`), as one edit; elsewhere as it is. Asked whether it can run,
 * it answers for that line.
 */
const onLineAtGap =
  (command: Command): Command =>
  (props) => {
    if (!(props.state.selection instanceof GapCursor)) return command(props);
    return runPrepared(props, lineMadeAtGap, command) ?? command(props);
  };

/**
 * The block selected whole, wherever it stands (a field, a conditional section, a
 * file, a rule, a whole list, a paragraph selected as a node), or null.
 * Everything put in at the selection asks this one question: blocks go
 * after it, and inline content, typed words and pasted words on a new line
 * below it.
 */
export const selectedBlockAt = (
  selection: Selection,
): Readonly<{ pos: number; node: ProseMirrorNode }> | null =>
  selection instanceof NodeSelection && !selection.node.isInline
    ? { pos: selection.from, node: selection.node }
    : null;

/**
 * Whether the selection is a block that is not a line: a field, a conditional
 * section, a file, a rule, a whole list. The controls that change lines
 * (text style, lists) change nothing in it.
 */
const isBlockSelected = (selection: Selection): boolean =>
  selectedBlockAt(selection)?.node.isTextblock === false;

/** Whether the line the selection starts in stands in a list item. */
const inListItem = (selection: Selection, item: NodeType): boolean =>
  selection.$from.depth > 1 && selection.$from.node(-1).type === item;

/**
 * Lifts the list items at the selection out of every list they are in, to
 * stand where the outermost list stands (in the text, or in a conditional section's
 * branch): what a list item's first line needs before it can become a
 * heading. Null where the selection is not in a list item, or its items
 * cannot be lifted. Never lifts anything out of a field or a conditional section.
 */
const outOfLists = (state: EditorState): Transaction | null => {
  const item = state.schema.nodes.listItem;
  if (item === undefined || !inListItem(state.selection, item)) return null;
  const { tr } = state;
  let current = state;
  // Each lift takes the items one list further out, so there are no more
  // lifts than the caret is deep.
  for (let lifts = state.selection.$from.depth; ; lifts -= 1) {
    if (!inListItem(current.selection, item)) return tr;
    if (lifts === 0) return null;
    const lifted: Transaction[] = [];
    liftListItem(item)(current, (made) => lifted.push(made));
    const [made] = lifted;
    if (made === undefined) return null;
    for (const step of made.steps) tr.step(step);
    tr.setSelection(Selection.fromJSON(tr.doc, made.selection.toJSON()));
    current = current.apply(made);
  }
};

/** Whether a line at the selection is not yet a `type` with `attrs`. */
const linesToChange = (
  state: EditorState,
  type: NodeType,
  attrs: Readonly<Record<string, unknown>> | null,
): boolean => {
  let found = false;
  for (const { $from, $to } of state.selection.ranges) {
    state.doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (found) return false;
      if (!node.isTextblock) return true;
      found = !node.hasMarkup(type, attrs === null ? null : { ...attrs });
      return false;
    });
  }
  return found;
};

/**
 * Makes the lines at the selection paragraphs or headings (`typeName`, with
 * `attrs`): where they stand, or, for a list item's first line (which must
 * be a paragraph), once it is lifted out of its lists (`outOfLists`), as
 * Tiptap's own `setNode` does. Nothing else is lifted: a field's question
 * or hint and a single line stay as they are, and the command does nothing
 * there. The Text style menu, Mod-Alt-0 to Mod-Alt-4 and Markdown's `# `
 * run this same command. At a gap it changes the line that typing there
 * makes.
 */
export const setLines = (
  typeName: string,
  attrs?: Readonly<Record<string, unknown>>,
): Command =>
  onLineAtGap((props) => {
    const type = props.state.schema.nodes[typeName];
    if (type === undefined || isBlockSelected(props.state.selection)) {
      return false;
    }
    const own = attrs === undefined ? null : { ...attrs };
    const set: Command = ({ state, dispatch }) =>
      setBlockType(type, own)(state, dispatch);
    if (set(props)) return true;
    if (!linesToChange(props.state, type, own)) return false;
    return runPrepared(props, outOfLists, set) ?? false;
  });

/**
 * Turns a heading at the selection back into a paragraph, or the lines
 * into headings (`setLines`): Tiptap's `toggleHeading`, lifting only out of
 * a list.
 */
export const toggleLinesHeading =
  (attrs: Readonly<Record<string, unknown>>): Command =>
  (props) =>
    isNodeActive(props.state, 'heading', { ...attrs })
      ? setLines('paragraph')(props)
      : setLines('heading', attrs)(props);

/**
 * The headings at the selection made paragraphs, as a list needs its lines
 * to be; null where there is none, or one cannot be a paragraph where it
 * stands.
 */
const headingsAsParagraphs = (state: EditorState): Transaction | null => {
  const { paragraph, heading } = state.schema.nodes;
  if (paragraph === undefined || heading === undefined) return null;
  let headings = false;
  for (const { $from, $to } of state.selection.ranges) {
    state.doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (node.type === heading) headings = true;
      return !headings && !node.isTextblock;
    });
  }
  if (!headings) return null;
  const made: Transaction[] = [];
  setBlockType(paragraph)(state, (tr) => made.push(tr));
  return made[0] ?? null;
};

/**
 * `toggle`, where it changes a list the selection is in, or where the lines
 * at the selection can be wrapped in the list `listName` where they stand.
 */
const listWhereItStands =
  (toggle: Command, listName: string): Command =>
  (props) => {
    const { state, editor } = props;
    const listType = state.schema.nodes[listName];
    if (listType === undefined) return false;
    const { $from, $to } = state.selection;
    const range = $from.blockRange($to);
    if (range === null) return false;
    const list = findParentNode((node) =>
      isList(node.type.name, editor.extensionManager.extensions),
    )(state.selection);
    const inList =
      list !== undefined && range.depth >= 1 && range.depth - list.depth <= 1;
    if (!inList && !wrapInList(listType)(state)) return false;
    return toggle(props);
  };

/**
 * `toggle` (Tiptap's `toggleBulletList` or `toggleOrderedList`), run only
 * where it changes a list the selection is in, or where the lines at the
 * selection can be wrapped in the list `listName` where they stand, once
 * any heading among them is a paragraph (as Markdown's `- ` and `1. `
 * check): never after lifting them out of what they stand in, as Tiptap's
 * own command does when they cannot be wrapped, so never out of a field or
 * a conditional section. At a gap, on the line that typing there makes.
 */
export const toggleListWhereItFits = (
  toggle: Command,
  listName: string,
): Command =>
  onLineAtGap((props) => {
    if (isBlockSelected(props.state.selection)) return false;
    const where = listWhereItStands(toggle, listName);
    return (
      where(props) || (runPrepared(props, headingsAsParagraphs, where) ?? false)
    );
  });

/**
 * A mark put on at a gap (bold, italic, a link, from the toolbar or a key)
 * goes on the line that typing there makes, as it would on an empty line:
 * ProseMirror keeps the marks to type with only at a text caret. In place of
 * Tiptap's own `setMark`, which every mark command uses, and so after the
 * extension that adds it.
 */
export const MarksOnLine = Extension.create({
  name: 'marksOnLine',
  priority: 1,
  addCommands() {
    return {
      setMark: (typeOrName, attributes) =>
        onLineAtGap(coreCommands.setMark(typeOrName, attributes)),
    };
  },
});

/**
 * Whether the line at `$pos` is the only one of its kind that the node it
 * stands in can hold there: a field's question or hint, a single-line text,
 * a version's line. Such a line cannot become two, by Enter or by what is
 * pasted or dropped in it: a hard break, or a line break inside pasted
 * words, would put a second line in it all the same.
 */
const isOneLine = ($pos: ResolvedPos): boolean => {
  const line = $pos.parent;
  if (!line.isTextblock || $pos.depth === 0) return false;
  const after = $pos.index(-1) + 1;
  return !$pos.node(-1).canReplaceWith(after, after, line.type);
};

/**
 * Where blocks put in at the selection go (see `blockPlacementAt`):
 *
 * - `at`: at a position between blocks (after a selected block, after the
 *   field whose question or hint the caret is in, or at a gap).
 * - `line`: at the caret's line, from `start` to `end`, with what is
 *   selected in it (`from` to `to`) taken out first: in place of the line
 *   when that leaves it empty, before it when the caret is at its start,
 *   after it when the caret is at its end, and otherwise splitting it at
 *   the caret. A block that is not to split the line goes after it, or in
 *   place of it when it is empty.
 */
type BlockPlacement =
  | Readonly<{ kind: 'at'; at: number }>
  | Readonly<{
      kind: 'line';
      start: number;
      end: number;
      from: number;
      to: number;
      where: 'replace' | 'before' | 'after' | 'inside';
    }>;

/**
 * What a block put in on a line of text does to the line: `split` puts it
 * exactly at the caret, as pasting and typing `---` do; `keep` leaves the
 * line whole and puts the block after it, as the commands of the toolbar do.
 * A field's question or hint is one line that nothing can follow inside the
 * field, so with `keep` the block goes after the field.
 */
type LineTreatment = 'split' | 'keep';

/** Where on its line a block goes (`BlockPlacement`), and what it replaces. */
const placeOnLine = (
  { $from, $to }: Selection,
  treatment: LineTreatment,
): Readonly<{
  where: 'replace' | 'before' | 'after' | 'inside';
  from: number;
  to: number;
}> => {
  const line = $from.parent;
  if (treatment === 'keep') {
    return {
      where: line.content.size === 0 ? 'replace' : 'after',
      from: $to.pos,
      to: $to.pos,
    };
  }
  const leftEmpty = $from.parentOffset === 0;
  const rightEmpty = $to.parentOffset === line.content.size;
  const where = leftEmpty
    ? rightEmpty
      ? 'replace'
      : 'before'
    : rightEmpty
      ? 'after'
      : 'inside';
  return { where, from: $from.pos, to: $to.pos };
};

/**
 * Where the blocks `content` go in at `selection`, or null where they
 * cannot: on the caret's line, as `treatment` says, in the node the line
 * stands in, which must allow them there; after a selected block, in the node
 * it stands in; at a gap. With the caret in a field's question or hint, after
 * the field where the line is to be kept, and nowhere otherwise: a block
 * never splits a field. Never further out of anything else: a field cannot go
 * in with the caret in a list item. Nothing goes in where there is no caret
 * (everything selected), or across a selection of several lines.
 */
const blockPlacementAt = (
  selection: Selection,
  content: Fragment,
  treatment: LineTreatment,
): BlockPlacement | null => {
  if (content.childCount === 0) return null;
  let inline = false;
  content.forEach((node) => {
    if (node.isInline) inline = true;
  });
  if (inline || selection instanceof AllSelection) return null;
  const { $from, $to } = selection;
  if (selectedBlockAt(selection) !== null) {
    const index = $from.index() + 1;
    return $from.parent.canReplace(index, index, content)
      ? { kind: 'at', at: selection.to }
      : null;
  }
  const line = $from.parent;
  if (!line.isTextblock) {
    if (!selection.empty) return null;
    const index = $from.index();
    return line.canReplace(index, index, content)
      ? { kind: 'at', at: $from.pos }
      : null;
  }
  if (!$from.sameParent($to) || $from.depth === 0) return null;
  if (treatment === 'keep' && $from.depth > 1 && isOneLine($from)) {
    const below = $from.index(-2) + 1;
    return $from.node(-2).canReplace(below, below, content)
      ? { kind: 'at', at: $from.after(-1) }
      : null;
  }
  const container = $from.node(-1);
  const index = $from.index(-1);
  const { where, from, to } = placeOnLine(selection, treatment);
  const fits =
    where === 'replace'
      ? container.canReplace(index, index + 1, content)
      : where === 'before'
        ? container.canReplace(index, index, content)
        : where === 'after'
          ? container.canReplace(index + 1, index + 1, content)
          : container.canReplace(
              index,
              index + 1,
              Fragment.from(line.cut(0, $from.parentOffset))
                .append(content)
                .addToEnd(line.cut($to.parentOffset)),
            );
  return fits
    ? {
        kind: 'line',
        start: $from.before(),
        end: $from.after(),
        from,
        to,
        where,
      }
    : null;
};

/**
 * Whether the block `node` can go in at `selection` (see
 * `blockPlacementAt`): what every command that puts a block in asks, and
 * what says whether a key that puts one in works there.
 */
export const blockFitsAt = (
  selection: Selection,
  node: ProseMirrorNode,
): boolean => blockPlacementAt(selection, Fragment.from(node), 'keep') !== null;

/** Puts `content` in at `placement`, in `tr`, and gives back where it went. */
const applyPlacement = (
  tr: Transaction,
  placement: BlockPlacement,
  content: Fragment,
): number => {
  if (placement.kind === 'at') {
    tr.insert(placement.at, content);
    return placement.at;
  }
  const { start, end, from, to, where } = placement;
  // The placement's positions are of the document as it is now: only what
  // follows moves them.
  const steps = tr.mapping.maps.length;
  if (where === 'replace') {
    tr.replaceWith(start, end, content);
    return start;
  }
  if (from < to) tr.delete(from, to);
  if (where === 'before') {
    tr.insert(start, content);
    return start;
  }
  if (where === 'after') {
    const at = tr.mapping.slice(steps).map(end);
    tr.insert(at, content);
    return at;
  }
  tr.split(from);
  tr.insert(from + 1, content);
  return from + 1;
};

/**
 * Where the selection goes once blocks are put in: the block itself
 * (`node`), the caret at the start of its first line of text (`text`), or
 * the caret after it (`after`), on the line that follows, or on a new one
 * where the next block is not a line.
 */
type BlockSelection = 'node' | 'text' | 'after';

/**
 * Puts the blocks `content` in at the selection of `tr` (see
 * `blockPlacementAt`), and selects as `select` says. Blocks that would end
 * the document bring an empty paragraph with them, so that there is
 * somewhere to type below them. Gives back where they went, or null (with
 * `tr` unchanged) where they cannot go.
 */
export const placeBlocks = (
  tr: Transaction,
  content: Fragment,
  select: BlockSelection,
  treatment: LineTreatment = 'split',
): number | null => {
  const placement = blockPlacementAt(tr.selection, content, treatment);
  if (placement === null) return null;
  const at = applyPlacement(tr, placement, content);
  const after = at + content.size;
  const { schema } = tr.doc.type;
  const paragraph = schema.nodes.paragraph;
  if (
    after === tr.doc.content.size &&
    paragraph !== undefined &&
    tr.doc.canReplaceWith(tr.doc.childCount, tr.doc.childCount, paragraph)
  ) {
    tr.insert(after, paragraph.create());
  }
  if (select === 'node' && content.childCount === 1) {
    tr.setSelection(NodeSelection.create(tr.doc, at));
  } else if (select === 'text') {
    tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)));
  } else {
    // On the line that follows, or on a new one made for it, so that what
    // is typed next goes after the block (as after a rule typed as `---`).
    const $after = tr.doc.resolve(after);
    const type = $after.parent.contentMatchAt($after.index()).defaultType;
    if ($after.nodeAfter?.isTextblock !== true && type?.isTextblock === true) {
      tr.insert(after, type.create());
    }
    tr.setSelection(
      tr.doc.resolve(after).nodeAfter?.isTextblock === true
        ? TextSelection.create(tr.doc, after + 1)
        : Selection.near(tr.doc.resolve(after), -1),
    );
  }
  tr.scrollIntoView();
  return at;
};

/**
 * The command that puts the block `make` builds in after the line the caret
 * is in, in place of an empty one, or after the field whose question or hint
 * the caret is in (see `placeBlocks`), or that says, asked through
 * `editor.can()`, whether it can go there. `then` adds to the edit once the
 * block is in, given where.
 */
export const insertBlockCommand =
  (
    make: (schema: Schema) => ProseMirrorNode | null,
    select: BlockSelection,
    then?: (tr: Transaction, position: number) => void,
  ): Command =>
  ({ tr, dispatch }) => {
    let content: Fragment;
    try {
      const node = make(tr.doc.type.schema);
      if (node === null) return false;
      node.check();
      content = Fragment.from(node);
    } catch {
      return false;
    }
    if (!dispatch) {
      return blockPlacementAt(tr.selection, content, 'keep') !== null;
    }
    const at = placeBlocks(tr, content, select, 'keep');
    if (at === null) return false;
    then?.(tr, at);
    return true;
  };

/** A range of the document: what a typed trigger takes up. */
type ContentRange = Readonly<{ from: number; to: number }>;

/**
 * Selects what was just put in from `start` to `end`: a set of versions it
 * holds, whose settings open next, or else the caret after it.
 */
const selectPlaced = (tr: Transaction, start: number, end: number) => {
  let versions: number | undefined;
  tr.doc.nodesBetween(start, end, (node, position) => {
    if (versions !== undefined) return false;
    if (node.type.name !== VERSIONS_NODE) return true;
    versions = position;
    return false;
  });
  tr.setSelection(
    versions === undefined
      ? Selection.near(tr.doc.resolve(end), -1)
      : NodeSelection.create(tr.doc, versions),
  );
};

/**
 * Puts the inline content `fragment` (text, a value, a set of versions) in
 * `tr`: over `range` when given (a typed trigger), otherwise at the
 * selection. Over a selected block it goes on a new line below the block,
 * as typed words do (see `ContentAtCaret`); at a gap, on the line that
 * typing there makes; over a selection of several lines (or everything),
 * in place of it. Only where the line allows what it holds. Gives back
 * whether it went in; `tr` may have changed when it did not.
 */
export const placeInline = (
  tr: Transaction,
  fragment: Fragment,
  range?: ContentRange,
): boolean => {
  const { schema } = tr.doc.type;
  if (range === undefined) {
    const selected = selectedBlockAt(tr.selection);
    if (selected !== null) {
      const paragraph = schema.nodes.paragraph;
      const $block = tr.doc.resolve(selected.pos);
      const index = $block.index() + 1;
      if (
        paragraph === undefined ||
        !paragraph.validContent(fragment) ||
        !$block.parent.canReplaceWith(index, index, paragraph)
      ) {
        return false;
      }
      const below = selected.pos + selected.node.nodeSize;
      tr.insert(below, paragraph.create(null, fragment));
      selectPlaced(tr, below + 1, below + 1 + fragment.size);
      return true;
    }
    lineAtGap(tr);
  }
  let from = range?.from ?? tr.selection.from;
  let to = range?.to ?? tr.selection.to;
  let $from = tr.doc.resolve(from);
  if (!$from.sameParent(tr.doc.resolve(to)) || !$from.parent.inlineContent) {
    if (range !== undefined || tr.selection.empty) return false;
    tr.deleteSelection();
    from = tr.selection.from;
    to = from;
    $from = tr.doc.resolve(from);
    if (!$from.parent.inlineContent) return false;
  }
  if (!$from.parent.canReplace($from.index(), $from.index(), fragment)) {
    return false;
  }
  // `to` is a position of the document as it is now, after any line made
  // at a gap: only what follows moves it.
  const steps = tr.mapping.maps.length;
  const only = fragment.childCount === 1 ? fragment.firstChild : null;
  if (only?.isText === true && only.marks.length === 0) {
    // As typed words: with the marks of the words around them.
    tr.insertText(only.text ?? '', from, to);
  } else {
    tr.replaceWith(from, to, fragment);
  }
  selectPlaced(tr, from, tr.mapping.slice(steps).map(to));
  return true;
};

// `Array.isArray` does not narrow a `readonly` array out of a union.
const isContentList = (
  content: JSONContent | readonly JSONContent[],
): content is readonly JSONContent[] => Array.isArray(content);

/**
 * The command behind everything the consumer, the emoji menu and the insert
 * tools put in (`RichTextCommands.insertContent`, `insertInlineValue`):
 * inline content at the caret, or over `range` (see `placeInline`); blocks
 * in place of a selected block, which is what a block chosen for it
 * replaces (a field that becomes a field the form already has), or else at
 * the caret (see `placeBlocks`). Content the schema cannot read, or that
 * cannot stand there, is refused.
 */
export const insertAtCaret =
  (
    content: JSONContent | readonly JSONContent[],
    range?: ContentRange,
  ): Command =>
  ({ tr, dispatch }) => {
    const { schema } = tr.doc.type;
    let nodes: ProseMirrorNode[];
    try {
      nodes = (isContentList(content) ? content : [content]).map((json) => {
        const node = schema.nodeFromJSON(json);
        node.check();
        return node;
      });
    } catch {
      return false;
    }
    if (nodes.length === 0) return false;
    const fragment = Fragment.fromArray(nodes);
    if (nodes.every((node) => node.isInline)) {
      return onScratch(tr, dispatch !== undefined, (scratch) => {
        if (!placeInline(scratch, fragment, range)) return false;
        scratch.scrollIntoView();
        return true;
      });
    }
    if (nodes.some((node) => node.isInline)) return false;
    const selected = range === undefined ? selectedBlockAt(tr.selection) : null;
    if (selected !== null) {
      const $block = tr.doc.resolve(selected.pos);
      const index = $block.index();
      if (!$block.parent.canReplace(index, index + 1, fragment)) return false;
      if (dispatch) {
        tr.replaceWith(
          selected.pos,
          selected.pos + selected.node.nodeSize,
          fragment,
        );
        tr.setSelection(
          Selection.near(tr.doc.resolve(selected.pos + fragment.size), -1),
        );
        tr.scrollIntoView();
      }
      return true;
    }
    if (range !== undefined) return false;
    if (!dispatch)
      return blockPlacementAt(tr.selection, fragment, 'split') !== null;
    return placeBlocks(tr, fragment, 'node') !== null;
  };

/**
 * Whether `content` (the top of a pasted or dropped slice) can stand at
 * `$pos` as it is: in the line there, inline content the line allows; blocks
 * in the node the line stands in, splitting the line; between blocks, in the
 * node there. The same check as for blocks put in from the toolbar.
 */
const sliceFitsAt = ($pos: ResolvedPos, content: Fragment): boolean => {
  if (content.childCount === 0) return true;
  const first = content.firstChild;
  const line = $pos.parent;
  if (first?.isInline === true) {
    // Between blocks, in a line made for it.
    if (!line.inlineContent) {
      return (
        line.contentMatchAt($pos.index()).findWrapping(first.type) !== null
      );
    }
    return line.canReplace($pos.index(), $pos.index(), content);
  }
  if (!line.isTextblock) {
    return line.canReplace($pos.index(), $pos.index(), content);
  }
  if ($pos.depth === 0) return false;
  const halves = Fragment.from(line.type.create(line.attrs));
  return $pos
    .node(-1)
    .canReplace(
      $pos.index(-1),
      $pos.index(-1) + 1,
      halves.append(content).append(halves),
    );
};

/**
 * What is pasted or dropped at `$pos`: the slice as it is, where it can stand
 * there (see `sliceFitsAt`) and the line there can hold more than one line;
 * otherwise, in a line, what the slice says run together as one line, with
 * only what the line allows (a field's question, a list item that cannot
 * hold a field, a one-line field); and nothing between blocks that cannot
 * hold it.
 */
const sliceFor = ($pos: ResolvedPos, slice: Slice, schema: Schema): Slice => {
  if (!isOneLine($pos) && sliceFitsAt($pos, slice.content)) return slice;
  const line = $pos.parent;
  if (!line.inlineContent) return Slice.empty;
  // ProseMirror types `toJSON()` as `any`; a fragment's JSON is a list of
  // JSONContent nodes, or null when it is empty.
  const pasted: JSONContent[] | null = slice.content.toJSON();
  const nodes = oneLineContentOf(pasted, schema).flatMap((json) => {
    const node = schema.nodeFromJSON(json);
    if (!line.type.contentMatch.matchType(node.type)) return [];
    return [node.mark(line.type.allowedMarks(node.marks))];
  });
  return nodes.length === 0
    ? Slice.empty
    : new Slice(Fragment.fromArray(nodes), 0, 0);
};

/**
 * The node that each editor's drag moves, noted as the drag begins: a node
 * that can be dragged (a value, a piece of conditional text) that the drag began
 * on, or null where the drag moves the selection.
 */
const draggedNodes = new WeakMap<EditorView, NodeSelection | null>();

/**
 * The position of the innermost node whose element contains `target`, or
 * null where `target` is not in the document's elements.
 */
const nodeContaining = (view: EditorView, target: Node): number | null => {
  let position: number;
  try {
    position = view.posAtDOM(target, 0);
  } catch {
    return null;
  }
  const $position = view.state.doc.resolve(position);
  const candidates = [position];
  for (let depth = $position.depth; depth > 0; depth -= 1) {
    candidates.push($position.before(depth));
  }
  return (
    candidates.find((at) => view.nodeDOM(at)?.contains(target) === true) ?? null
  );
};

/**
 * What a drag that begins with `event` moves, by ProseMirror's rule: the
 * selection, where the drag begins on it; otherwise the node that the drag
 * begins on, where that node can be dragged; otherwise the selection.
 */
const draggedAt = (
  view: EditorView,
  event: DragEvent,
): NodeSelection | null => {
  const { selection, doc } = view.state;
  const at = selection.empty
    ? null
    : view.posAtCoords({ left: event.clientX, top: event.clientY });
  const end =
    selection instanceof NodeSelection ? selection.to - 1 : selection.to;
  if (at !== null && at.pos >= selection.from && at.pos <= end) return null;
  const { target } = event;
  if (!(target instanceof Node)) return null;
  const position = nodeContaining(view, target);
  const node = position === null ? null : doc.nodeAt(position);
  return position !== null && node?.type.spec.draggable === true
    ? NodeSelection.create(doc, position)
    : null;
};

/**
 * The node that a drag moves, kept at its place where the document changes
 * during the drag, as ProseMirror keeps it: found where it was, or moved by
 * as much as the document grew or shrank. Where it is found in neither
 * place, the drag moves the selection, as ProseMirror's does.
 */
const keepDraggedNode = (view: EditorView, before: EditorState) => {
  const dragged = draggedNodes.get(view);
  const { doc } = view.state;
  if (dragged === undefined || dragged === null || doc === before.doc) return;
  const { from, node } = dragged;
  const moved = from + (doc.content.size - before.doc.content.size);
  const found = [from, moved].find(
    (at) => at > 0 && at < doc.content.size && doc.nodeAt(at) === node,
  );
  draggedNodes.set(
    view,
    found === undefined ? null : NodeSelection.create(doc, found),
  );
};

/** Marks `tr` as a paste, as ProseMirror's own paste does. */
const asPaste = (tr: Transaction) =>
  tr.scrollIntoView().setMeta('paste', true).setMeta('uiEvent', 'paste');

/**
 * Paste and drop, which ask of each slice the check that the commands that
 * put content in at the caret ask (`insertAtCaret`, `placeBlocks`), at the
 * place it goes (`sliceFor`). Every editor has it.
 *
 * - Typing or pasting over a selected block puts what is typed or pasted
 *   below it, as everything else put in over it goes, where the node it
 *   stands in can hold it.
 * - What is pasted or dropped where it cannot stand arrives as one line of
 *   its words, where it lands in a line, and not at all between blocks:
 *   never in an ancestor ProseMirror would climb to (after the field whose
 *   question it was dropped in, after the list it was pasted in), and never
 *   splitting a field.
 * - Where it can stand, it goes in at the caret, or exactly where it was
 *   dropped, as it would be pasted there: for blocks in a line, splitting
 *   the line, in the node the line stands in. A drop is never left to
 *   ProseMirror, which would move blocks out to an ancestor that takes them
 *   whole (before the list a rule was dropped in).
 */
export const ContentAtCaret = Extension.create({
  name: 'contentAtCaret',

  addProseMirrorPlugins() {
    const { schema } = this.editor;
    return [
      new Plugin({
        key: new PluginKey('contentAtCaret'),
        view: () => ({ update: keepDraggedNode }),
        props: {
          handleDOMEvents: {
            // What a drag moves, noted before ProseMirror begins it, for
            // `handleDrop`.
            dragstart: (view, event) => {
              draggedNodes.set(view, draggedAt(view, event));
              return false;
            },
            dragend: (view) => {
              draggedNodes.delete(view);
              return false;
            },
          },
          // Text typed over a selection replaces it, and a selected block
          // is a selection: a whole field, file or paragraph would go with
          // one key. The words start a paragraph below it instead, as
          // anything else put in over it does (`insertAtCaret`).
          handleTextInput: (view, _from, _to, text) => {
            if (selectedBlockAt(view.state.selection) === null) return false;
            return this.editor.commands.command(
              insertAtCaret({ type: 'text', text }),
            );
          },
          handlePaste: (view, _event, slice) => {
            const { state } = view;
            const selected = selectedBlockAt(state.selection);
            if (selected !== null) {
              const below = selected.pos + selected.node.nodeSize;
              if (!sliceFitsAt(state.doc.resolve(below), slice.content)) {
                return true;
              }
              const { tr } = state;
              tr.replaceRange(below, below, slice);
              let end = below;
              tr.mapping.maps.at(-1)?.forEach((_from, _to, _newFrom, newTo) => {
                end = newTo;
              });
              tr.setSelection(Selection.near(tr.doc.resolve(end), -1));
              view.dispatch(asPaste(tr));
              return true;
            }
            // Where the paste lands once what is selected is taken out: in a
            // one-line field with everything selected, its one line.
            const landing = state.tr.deleteSelection();
            const fitted = sliceFor(landing.selection.$from, slice, schema);
            if (fitted === slice) return false;
            view.dispatch(asPaste(state.tr.replaceSelection(fitted)));
            return true;
          },
          handleDrop: (view, event, slice, moved) => {
            const at = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            if (at === null) return false;
            const $mouse = view.state.doc.resolve(at.pos);
            const fitted = sliceFor($mouse, slice, schema);
            if (fitted.size === 0) return true;
            const { tr } = view.state;
            if (moved) {
              const dragged = draggedNodes.get(view) ?? null;
              if (dragged === null) tr.deleteSelection();
              else dragged.replace(tr);
            }
            draggedNodes.delete(view);
            const position = tr.mapping.map($mouse.pos);
            tr.replaceRange(position, position, fitted);
            let end = position;
            tr.mapping.maps.at(-1)?.forEach((_from, _to, _newFrom, newTo) => {
              end = newTo;
            });
            tr.setSelection(Selection.near(tr.doc.resolve(end), -1));
            view.focus();
            view.dispatch(tr.setMeta('uiEvent', 'drop'));
            return true;
          },
        },
      }),
    ];
  },
});
