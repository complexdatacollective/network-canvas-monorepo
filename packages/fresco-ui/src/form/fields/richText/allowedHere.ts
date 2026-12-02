import {
  type Command,
  CommandManager,
  commands as coreCommands,
  Extension,
} from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  EditorState,
  NodeSelection,
  Selection,
  TextSelection,
  type Transaction,
} from '@tiptap/pm/state';

/**
 * What the schema allows where the selection is, asked by the toolbar and by
 * the commands and keys behind it, so that a control is available exactly
 * where what it does can happen.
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
 * The state as the toolbar reads it: at a gap, with the line that typing
 * there would make (see `lineAtGap`); otherwise `state` itself.
 */
export const readAt = (state: EditorState): EditorState => {
  if (!(state.selection instanceof GapCursor)) return state;
  // A state of its own: a command's state (Tiptap's chainable state) gives
  // out the command's own transaction as its \`tr\`.
  const own = EditorState.create({
    doc: state.doc,
    selection: state.selection,
  });
  const tr = own.tr;
  return lineAtGap(tr) ? own.apply(tr) : state;
};

/** Two blocks where there is one: room for a block beside another. */
const twoBlocksOf = (state: EditorState): Fragment | null => {
  const paragraph = state.schema.nodes.paragraph;
  return paragraph === undefined
    ? null
    : Fragment.from([paragraph.create(), paragraph.create()]);
};

/** Whether the line `node`, child `index` of `parent`, stands among blocks. */
const lineAmongBlocks = (
  parent: ProseMirrorNode | null,
  index: number,
  twoBlocks: Fragment,
): boolean => parent !== null && parent.canReplace(index, index + 1, twoBlocks);

/**
 * Whether the lines at the selection can be made headings or a list (Text
 * style, Bullet list, Numbered list): each line the selection takes in is a
 * paragraph or heading of the text, or a paragraph of a list item, and it
 * takes in nothing else. A line that is all its block can hold (a field's
 * question or hint, a single-line text) cannot, and neither can a selected
 * block that is not a line (a field, a logic block, a file, a rule): these
 * controls change the line, and do not put anything in beside it.
 */
export const linesAllowedAt = (state: EditorState): boolean => {
  const read = readAt(state);
  const twoBlocks = twoBlocksOf(read);
  if (twoBlocks === null) return false;
  const { selection, doc } = read;
  if (selection instanceof NodeSelection) {
    const { $from } = selection;
    return (
      selection.node.isTextblock &&
      lineAmongBlocks($from.parent, $from.index(), twoBlocks)
    );
  }
  let lines = 0;
  let allowed = true;
  for (const { $from, $to } of selection.ranges) {
    doc.nodesBetween($from.pos, $to.pos, (node, _position, parent, index) => {
      if (!allowed) return false;
      if (node.isTextblock) {
        lines += 1;
        if (!lineAmongBlocks(parent, index, twoBlocks)) allowed = false;
        return false;
      }
      if (node.isAtom) {
        allowed = false;
        return false;
      }
      return true;
    });
  }
  return allowed && lines > 0;
};

/**
 * Whether a block can be put in at the selection (Thematic break): beside the
 * line of the caret, which it splits, or after a selected block, wherever
 * there is room for a block among others.
 */
export const blockAllowedAt = (state: EditorState): boolean => {
  const twoBlocks = twoBlocksOf(state);
  if (twoBlocks === null) return false;
  const { $from } = state.selection;
  if ($from.parent.isTextblock) {
    return (
      $from.depth > 0 &&
      lineAmongBlocks($from.node(-1), $from.index(-1), twoBlocks)
    );
  }
  const index = $from.index();
  return $from.parent.canReplace(index, index, twoBlocks);
};

/**
 * Whether the mark `name` can be put on the selection, as ProseMirror's own
 * `toggleMark` decides it: some text selected, or the line of the caret,
 * can carry it. At a gap, the line that typing there makes.
 */
export const markAllowedAt = (state: EditorState, name: string): boolean => {
  const read = readAt(state);
  const type = read.schema.marks[name];
  if (type === undefined) return false;
  const { doc, selection } = read;
  return selection.ranges.some(({ $from, $to }) => {
    let allowed =
      $from.depth === 0
        ? doc.inlineContent && doc.type.allowsMarkType(type)
        : false;
    doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (allowed) return false;
      allowed = node.inlineContent && node.type.allowsMarkType(type);
      return true;
    });
    return allowed;
  });
};

/**
 * `command`, run at a gap on the line that typing there makes (see
 * `lineAtGap`), as one edit; elsewhere as it is. It runs on a state of its
 * own that starts from that line, since Tiptap's commands read positions as
 * if the transaction they are given had no steps yet, and its steps then
 * join the edit. Asked whether it can run, it answers for that line.
 */
const onLineAtGap =
  (command: Command): Command =>
  (props) => {
    if (!(props.state.selection instanceof GapCursor)) return command(props);
    const { tr, editor } = props;
    const own = EditorState.create({ doc: tr.doc, selection: tr.selection });
    const lineTr = own.tr;
    if (!lineAtGap(lineTr)) return command(props);
    const onLine = own.apply(lineTr);
    const inner = onLine.tr;
    const done = command(
      new CommandManager({ editor, state: onLine }).buildProps(
        inner,
        props.dispatch !== undefined,
      ),
    );
    if (!props.dispatch) return done;
    for (const step of [...lineTr.steps, ...inner.steps]) tr.step(step);
    tr.setSelection(Selection.fromJSON(tr.doc, inner.selection.toJSON()));
    if (inner.storedMarksSet) tr.setStoredMarks(inner.storedMarks);
    return done;
  };

/**
 * `command` (a heading or list command), run only where the lines at the
 * selection can be changed (`linesAllowedAt`), so that its toolbar button
 * and its keys do nothing elsewhere: not even a step of nothing in the
 * history. At a gap it changes the line that typing there makes.
 */
export const whereLinesAllowed =
  <Args extends unknown[]>(command: (...args: Args) => Command) =>
  (...args: Args): Command =>
  (props) =>
    linesAllowedAt(props.state) && onLineAtGap(command(...args))(props);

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
 * `command` (a rule), run only where a block can go in (`blockAllowedAt`),
 * so that its toolbar button and its keys do nothing elsewhere.
 */
export const whereBlockAllowed =
  <Args extends unknown[]>(command: (...args: Args) => Command) =>
  (...args: Args): Command =>
  (props) =>
    blockAllowedAt(props.state) && command(...args)(props);
