import { createDocument, type Editor, type JSONContent } from '@tiptap/core';
import {
  Fragment,
  type Node as ProseMirrorNode,
  Slice,
} from '@tiptap/pm/model';
import { type Transaction } from '@tiptap/pm/state';
import { Transform } from '@tiptap/pm/transform';

/** A part of a document to replace: from `from` to `to`, by `slice`. */
type Replacement = Readonly<{ from: number; to: number; slice: Slice }>;

/**
 * The one range in which the content of `now` differs from that of `wanted`,
 * as the replacement that turns it into `wanted`'s, or null where it does
 * not differ. `now` starts at `at` in the document being changed, and
 * `wanted` at `wantedAt` in `target`, whose slice the replacement puts in:
 * a slice that starts or ends inside a line joins the text on either side.
 */
const differingRange = (
  now: ProseMirrorNode,
  at: number,
  wanted: ProseMirrorNode,
  wantedAt: number,
  target: ProseMirrorNode,
): Replacement | null => {
  const start = now.content.findDiffStart(wanted.content);
  if (start === null) return null;
  const ends = now.content.findDiffEnd(wanted.content);
  // Contents that differ always have a last difference; without one, the
  // whole content is replaced.
  let { a: endNow, b: endWanted } = ends ?? {
    a: now.content.size,
    b: wanted.content.size,
  };
  // Where the two share text on both sides of the difference, the ends can
  // be found before the start: they are moved past it.
  const overlap = start - Math.min(endNow, endWanted);
  if (overlap > 0) {
    endNow += overlap;
    endWanted += overlap;
  }
  return {
    from: at + start,
    to: at + endNow,
    slice: target.slice(wantedAt + start, wantedAt + endWanted),
  };
};

/**
 * The replacements that turn `doc` into `target`, each as small as it can
 * be: for each block of the document that differs, where the two have the
 * same number of blocks, the range of it that differs (the whole block where
 * its kind or settings differ), and otherwise the one range of the document
 * that differs. Last first, so that each leaves the positions of the ones
 * after it alone.
 */
const replacements = (
  doc: ProseMirrorNode,
  target: ProseMirrorNode,
): readonly Replacement[] => {
  if (doc.childCount !== target.childCount) {
    const range = differingRange(doc, 0, target, 0, target);
    return range === null ? [] : [range];
  }
  const found: Replacement[] = [];
  let position = 0;
  let wantedPosition = 0;
  doc.forEach((block, _offset, index) => {
    const wanted = target.child(index);
    if (!block.eq(wanted)) {
      const range =
        block.sameMarkup(wanted) && !block.isLeaf
          ? differingRange(
              block,
              position + 1,
              wanted,
              wantedPosition + 1,
              target,
            )
          : {
              from: position,
              to: position + block.nodeSize,
              slice: new Slice(Fragment.from(wanted), 0, 0),
            };
      if (range !== null) found.push(range);
    }
    position += block.nodeSize;
    wantedPosition += wanted.nodeSize;
  });
  return found.toReversed();
};

/**
 * Changes `tr`'s document into `target` by replacing only the parts of it
 * that differ, so that the selection, mapped through the change, stays where
 * the change does not reach: a selected field stays selected while text
 * before and after it changes. Gives back whether it could; when it could
 * not (the replacements do not give `target` exactly), `tr` is unchanged.
 */
export const replaceDifference = (
  tr: Transaction,
  target: ProseMirrorNode,
): boolean => {
  const trial = new Transform(tr.doc);
  for (const { from, to, slice } of replacements(tr.doc, target)) {
    trial.replace(from, to, slice);
  }
  if (!trial.doc.eq(target)) return false;
  for (const step of trial.steps) tr.step(step);
  return true;
};

/**
 * Changes `tr`'s document into `target`: only the parts that differ where it
 * can (`replaceDifference`), and the whole document where it cannot.
 */
export const replaceDocument = (
  tr: Transaction,
  target: ProseMirrorNode,
): Transaction => {
  if (!replaceDifference(tr, target)) {
    tr.replaceWith(0, tr.doc.content.size, target.content);
  }
  return tr;
};

/**
 * `content` as the editor's document, as `setContent` would make it: with
 * the attributes that it leaves out set to their defaults, and with what the
 * schema requires and it lacks filled in (a line in an empty document). Two
 * values that give the same document show the same thing.
 */
export const documentFor = (
  editor: Editor,
  content: JSONContent,
): ProseMirrorNode => {
  const { state } = editor;
  return state.tr.replaceWith(
    0,
    state.doc.content.size,
    createDocument(
      content,
      editor.schema,
      {},
      { errorOnInvalidContent: false },
    ),
  ).doc;
};
