import type { Command, Editor, JSONContent } from '@tiptap/core';
import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { ComponentType, ReactNode } from 'react';

import { insertBlockCommand } from './allowedHere';
import { FIELD_BLOCK_NODE } from './fieldBlockNode';
import {
  asOwnUndoStep,
  recordInsertion,
  type RemovalFocus,
} from './insertionTakeBack';
import { keepingNodeSelected } from './keepNodeSelected';
import { revealInserted } from './revealInserted';

/*
 * Logic blocks as the document holds them, and the commands that change
 * them. The node views that draw them are in `logicBlockViews`, the context
 * they read in `logicBlocksContext`, and the editor extension in
 * `logicBlockExtension`: a module that draws React components exports
 * nothing else, so that React Fast Refresh can update it in place.
 */

export const LOGIC_BLOCK_NODE = 'logicBlock';
export const LOGIC_BRANCH_NODE = 'logicBranch';

/**
 * One branch of a logic block, as its consumer names it. "Branch" is this
 * node's word for what Network Canvas calls a version of a logic block
 * elsewhere: "versions" already names the inline node of `versionsNode`.
 *
 * `key` is what the `key` is what the
 * consumer records the branch as ("If", an answer, "Otherwise"…), and `meta`
 * whatever else it needs (a condition id, say). Both are opaque here.
 */
export type RichTextLogicBranch = Readonly<{ key: string; meta: unknown }>;

/** A branch as the document holds it: its name and the blocks it shows. */
export type RichTextLogicBranchContent = Readonly<{
  type: typeof LOGIC_BRANCH_NODE;
  attrs: RichTextLogicBranch;
  content: readonly JSONContent[];
}>;

/**
 * Content shown only in some cases, as the document holds it: a block of its
 * own among the document's blocks (or inside another logic block's branch),
 * with one branch for each case. A branch holds any blocks, fields included.
 * `meta` is the consumer's (which logic, which value it reads).
 */
export type RichTextLogicBlockContent = Readonly<{
  type: typeof LOGIC_BLOCK_NODE;
  attrs: Readonly<{ meta: unknown }>;
  content: readonly RichTextLogicBranchContent[];
}>;

/**
 * The form's fields as one logic block sees them, by field id: those inside
 * the block (at any depth); those in another version of a logic block that
 * contains it, which are never shown with it; and the rest of the document's
 * fields.
 */
export type RichTextLogicBlockFieldScope = Readonly<{
  inside: readonly string[];
  otherVersions: readonly string[];
  outside: readonly string[];
}>;

/** What a logic block's view is given to draw the block. */
export type RichTextLogicBlockViewProps = Readonly<{
  meta: unknown;
  branches: readonly RichTextLogicBranch[];
  /** The branches, as editable content. The view places it, exactly once. */
  content: ReactNode;
  selected: boolean;
  editable: boolean;
  active: boolean;
  /**
   * Changes the block's logic and its branches, as one undoable edit:
   * branches whose key is kept keep their content (see `setLogicBlock`).
   */
  update: (meta: unknown, branches: readonly RichTextLogicBranch[]) => void;
  remove: () => void;
  /**
   * Takes back a block just put in, as if it had never been: when nothing
   * outside it has changed since, Undo takes it back, with any change made
   * in it, so the document is what it was before the block was put in and
   * Undo does not bring it back, though Redo can (see `takeBackInsertion`).
   * Otherwise the block is removed, as `remove`.
   * The keyboard goes back into the text unless `focus` is false
   * (`RemovalFocus`).
   */
  takeBack: (options?: RemovalFocus) => void;
  /** Selects the whole block, with the keyboard in the text. */
  select: () => void;
  /**
   * Selects the whole block and leaves focus where it is: for a control of
   * the block's own that opens over the page, such as its settings, which
   * take focus themselves.
   */
  selectKeepingFocus: () => void;
  /** The block as drawn, for anchoring a popover to. */
  element: () => HTMLElement | null;
  /** Where the document's field blocks are, seen from this block, now. */
  fieldScope: () => RichTextLogicBlockFieldScope;
  /** The keys of the block's branches that show something, now. */
  branchesWithContent: () => readonly string[];
}>;

/** What the label at the top of a branch is given. */
export type RichTextLogicBranchLabelProps = Readonly<{
  /** The `meta` of the logic block the branch belongs to. */
  blockMeta: unknown;
  branch: RichTextLogicBranch;
  /** The branch's place among the block's branches, from 0. */
  index: number;
  /** Whether the branch shows nothing (one empty paragraph). */
  empty: boolean;
  editable: boolean;
}>;

/**
 * What a field that holds logic blocks is given by its consumer, which knows
 * what the logic means.
 */
export type RichTextLogicBlocks = Readonly<{
  /** Draws a logic block: everything in it other than its branches. */
  View: ComponentType<RichTextLogicBlockViewProps>;
  /**
   * The label at the top of each branch ("If: …", "Otherwise"). It is drawn
   * in the text, so it says its own language and direction: the interface's
   * for the interface's words, or that of words from the protocol, such as
   * an answer's label (`interfaceLanguage`).
   */
  BranchLabel: ComponentType<RichTextLogicBranchLabelProps>;
  /** Shown in a branch that shows nothing, such as “Nothing is shown.” */
  emptyBranchText: string;
}>;

/** Where the extensions read their consumer from (see `InlineValuesSource`). */
export type LogicBlocksSource = Readonly<{
  current: () => RichTextLogicBlocks | undefined;
}>;

export const branchOf = (node: ProseMirrorNode): RichTextLogicBranch => ({
  key: typeof node.attrs.key === 'string' ? node.attrs.key : '',
  meta: node.attrs.meta as unknown,
});

export const branchesOf = (node: ProseMirrorNode): RichTextLogicBranch[] => {
  const branches: RichTextLogicBranch[] = [];
  node.forEach((child) => branches.push(branchOf(child)));
  return branches;
};

/** Whether a branch shows nothing: one empty paragraph. */
export const isEmptyBranch = (node: ProseMirrorNode): boolean =>
  node.childCount === 1 &&
  node.firstChild?.type.name === 'paragraph' &&
  node.firstChild.content.size === 0;

/** The keys of the branches of `block` that show something. */
export const branchesWithContent = (block: ProseMirrorNode): string[] => {
  const keys: string[] = [];
  block.forEach((branch) => {
    if (!isEmptyBranch(branch)) keys.push(branchOf(branch).key);
  });
  return keys;
};

/** A new logic block, each branch holding one empty paragraph. */
const logicBlockContent = (
  meta: unknown,
  branches: readonly RichTextLogicBranch[],
): RichTextLogicBlockContent => ({
  type: LOGIC_BLOCK_NODE,
  attrs: { meta },
  content: branches.map(({ key, meta: branchMeta }) => ({
    type: LOGIC_BRANCH_NODE,
    attrs: { key, meta: branchMeta },
    content: [{ type: 'paragraph' }],
  })),
});

/**
 * The command that puts a new logic block in at the caret, selected: only
 * where the caret is and a logic block can stand there (see
 * `blockPlacementAt`), so not in a field's question or hint, or in a list.
 * Asked through `editor.can()`, it says whether one can go in at the caret.
 */
export const logicBlockInsertion = (
  meta: unknown,
  branches: readonly RichTextLogicBranch[],
): Command =>
  insertBlockCommand(
    (schema) =>
      branches.length === 0
        ? null
        : schema.nodeFromJSON(logicBlockContent(meta, branches)),
    'node',
  );

/**
 * Puts a new logic block in at the caret (`logicBlockInsertion`), selected,
 * as a step of its own in the undo history, and notes the insertion so that
 * it can be taken back (`takeBackInsertion`). Returns where it went, or
 * null.
 */
export const insertLogicBlock = (
  editor: Editor,
  meta: unknown,
  branches: readonly RichTextLogicBranch[],
): number | null => {
  if (!editor.isEditable) return null;
  const before = editor.state;
  if (
    !editor.commands.command(asOwnUndoStep(logicBlockInsertion(meta, branches)))
  ) {
    return null;
  }
  const position = editor.state.selection.from;
  recordInsertion(editor, before, position);
  editor.view.focus();
  revealInserted(editor, position);
  return position;
};

/**
 * Rewrites the logic block at `position` with new logic and branches, as one
 * edit: a branch whose key the block already has keeps its content (and
 * takes the new `meta`), and a new key starts empty. Branches whose key goes
 * are removed with what they held.
 */
export const setLogicBlock = (
  editor: Editor,
  position: number,
  meta: unknown,
  branches: readonly RichTextLogicBranch[],
): boolean => {
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  const { schema } = state;
  const blockType = schema.nodes[LOGIC_BLOCK_NODE];
  const branchType = schema.nodes[LOGIC_BRANCH_NODE];
  const paragraph = schema.nodes.paragraph;
  if (
    node === null ||
    node.type !== blockType ||
    branchType === undefined ||
    paragraph === undefined ||
    branches.length === 0
  ) {
    return false;
  }
  const kept = new Map<string, ProseMirrorNode>();
  node.forEach((branch) => {
    const { key } = branchOf(branch);
    if (!kept.has(key)) kept.set(key, branch);
  });
  const rebuilt = blockType.create(
    { ...node.attrs, meta },
    branches.map(({ key, meta: branchMeta }) =>
      branchType.create(
        { key, meta: branchMeta },
        kept.get(key)?.content ?? paragraph.create(),
      ),
    ),
  );
  editor.view.dispatch(
    keepingNodeSelected(state.tr, position, (tr) =>
      tr.replaceWith(position, position + node.nodeSize, rebuilt),
    ),
  );
  return true;
};

/** The ids of the field blocks inside `node`, at any depth. */
const fieldIdsIn = (node: ProseMirrorNode): string[] => {
  const ids: string[] = [];
  node.descendants((child) => {
    if (child.type.name !== FIELD_BLOCK_NODE) return true;
    const { fieldId } = child.attrs;
    if (typeof fieldId === 'string' && fieldId !== '') ids.push(fieldId);
    return false;
  });
  return ids;
};

export const NO_FIELD_SCOPE: RichTextLogicBlockFieldScope = {
  inside: [],
  otherVersions: [],
  outside: [],
};

/**
 * The field scope (`RichTextLogicBlockFieldScope`) of the logic block at
 * `position` in `doc`: for each logic block that contains it, from the
 * nearest outwards, the fields of its branches other than the one that the
 * block is in are its other versions.
 */
export const logicBlockFieldScope = (
  doc: ProseMirrorNode,
  position: number,
): RichTextLogicBlockFieldScope => {
  const block = doc.nodeAt(position);
  if (block?.type.name !== LOGIC_BLOCK_NODE) return NO_FIELD_SCOPE;
  const inside = fieldIdsIn(block);
  const otherVersions: string[] = [];
  const $position = doc.resolve(position);
  for (let depth = $position.depth; depth > 0; depth -= 1) {
    if ($position.node(depth).type.name !== LOGIC_BRANCH_NODE) continue;
    const branchIndex = $position.index(depth - 1);
    $position.node(depth - 1).forEach((branch, _offset, index) => {
      if (index !== branchIndex) otherVersions.push(...fieldIdsIn(branch));
    });
  }
  const seen = new Set([...inside, ...otherVersions]);
  return {
    inside,
    otherVersions,
    outside: fieldIdsIn(doc).filter((id) => !seen.has(id)),
  };
};
