import type { Command, Editor, JSONContent } from '@tiptap/core';
import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { type EditorState, NodeSelection } from '@tiptap/pm/state';
import { StepMap } from '@tiptap/pm/transform';
import type { ComponentType, ReactNode } from 'react';

import { insertBlockCommand, isOneEmptyLine } from './allowedHere';
import { FIELD_BLOCK_NODE } from './fieldBlockNode';
import {
  asOwnUndoStep,
  recordInsertion,
  type RemovalFocus,
} from './insertionTakeBack';
import { keepingNodeSelected } from './keepNodeSelected';
import { revealInserted } from './revealInserted';

/*
 * Conditional sections as the document holds them, and the commands that change
 * them. The node views that draw them are in `conditionalSectionViews`, the context
 * they read in `conditionalSectionsContext`, and the editor extension in
 * `conditionalSectionExtension`: a module that draws React components exports
 * nothing else, so that React Fast Refresh can update it in place.
 */

export const CONDITIONAL_SECTION_NODE = 'conditionalSection';
export const CONDITIONAL_SECTION_CASE_NODE = 'conditionalSectionCase';

/**
 * One case of a conditional section, as its consumer names it.
 *
 * `key` is what the consumer records the case as ("If", an answer,
 * "Otherwise"…), and `meta` whatever else it needs (a condition id, say).
 * Both are opaque here.
 */
export type RichTextConditionalSectionCase = Readonly<{
  key: string;
  meta: unknown;
}>;

/**
 * A case as a change of its block makes it. It takes the content of the
 * case that `from` names, among those that the block has before the
 * change; without `from`, that of the case with its own key.
 */
export type RichTextConditionalSectionCaseChange =
  RichTextConditionalSectionCase & Readonly<{ from?: string }>;

/** A case as the document holds it: its name and the blocks it shows. */
export type RichTextConditionalSectionCaseContent = Readonly<{
  type: typeof CONDITIONAL_SECTION_CASE_NODE;
  attrs: RichTextConditionalSectionCase;
  content: readonly JSONContent[];
}>;

/**
 * Content shown only in some cases, as the document holds it: a block of its
 * own among the document's blocks (or inside another conditional section's case),
 * with a node for each case. A case holds any blocks, fields included.
 * `meta` is the consumer's (which logic, which value it reads).
 */
export type RichTextConditionalSectionContent = Readonly<{
  type: typeof CONDITIONAL_SECTION_NODE;
  attrs: Readonly<{ meta: unknown }>;
  content: readonly RichTextConditionalSectionCaseContent[];
}>;

/**
 * The form's fields as one conditional section sees them, by field id: those inside
 * the block (at any depth); those in another case of a conditional section that
 * contains it, which are never shown with it; and the rest of the document's
 * fields.
 */
export type RichTextConditionalSectionFieldScope = Readonly<{
  inside: readonly string[];
  otherCases: readonly string[];
  outside: readonly string[];
}>;

/** What settings can do with their conditional section, and ask of it. */
export type RichTextConditionalSectionActions = Readonly<{
  /**
   * Changes the block's logic and its cases, as one undoable edit: each
   * case keeps its content, or takes that of another (see `setConditionalSection`).
   */
  update: (
    meta: unknown,
    cases: readonly RichTextConditionalSectionCaseChange[],
  ) => void;
  /** Where the document's field blocks are, seen from this block, now. */
  fieldScope: () => RichTextConditionalSectionFieldScope;
  /** The keys of the block's cases that show something, now. */
  casesWithContent: () => readonly string[];
}>;

/** What a conditional section's view is given to draw the block. */
export type RichTextConditionalSectionViewProps = Readonly<{
  meta: unknown;
  cases: readonly RichTextConditionalSectionCase[];
  /** The cases, as editable content. The view places it, exactly once. */
  content: ReactNode;
  /**
   * Whether the block shows its settings: while it is selected, or the caret
   * is in one of its cases (see `useConditionalSectionOpen`). The view draws them
   * above and below `content` (`ConditionalSectionSettingsRow`).
   */
  open: boolean;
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
}> &
  RichTextConditionalSectionActions;

/** What the label at the top of a case is given. */
export type RichTextConditionalSectionCaseLabelProps = Readonly<{
  /** The `meta` of the conditional section the case belongs to. */
  blockMeta: unknown;
  sectionCase: RichTextConditionalSectionCase;
  /** The case's place among the block's cases, from 0. */
  index: number;
}>;

/** What the settings of one case are given. */
export type RichTextConditionalSectionCaseSettingsProps = Readonly<{
  /** The `meta` of the conditional section the case belongs to. */
  blockMeta: unknown;
  /** All of the block's cases, this one included. */
  cases: readonly RichTextConditionalSectionCase[];
  sectionCase: RichTextConditionalSectionCase;
  /** The case's place among the block's cases, from 0. */
  index: number;
}> &
  RichTextConditionalSectionActions;

/**
 * What a field that holds conditional sections is given by its consumer, which knows
 * what the logic means.
 */
export type RichTextConditionalSections = Readonly<{
  /** Draws a conditional section: everything in it other than its cases. */
  View: ComponentType<RichTextConditionalSectionViewProps>;
  /**
   * The label at the top of each case ("If: …", "Otherwise"). It is drawn
   * in the text, so it says its own language and direction: the interface's
   * for the interface's words, or that of words from the protocol, such as
   * an answer's label (`interfaceLanguage`).
   */
  CaseLabel: ComponentType<RichTextConditionalSectionCaseLabelProps>;
  /**
   * The settings of each case, in the place of its label while the block
   * shows its settings (a `ConditionalSectionSettingsRow`).
   */
  CaseSettings: ComponentType<RichTextConditionalSectionCaseSettingsProps>;
  /**
   * The placeholder of the empty line of a case that shows nothing, such as
   * “Nothing is shown”. It is beside the case's label, or under its settings.
   */
  emptyCaseText: string;
}>;

/** Where the extensions read their consumer from (see `InlineValuesSource`). */
export type ConditionalSectionsSource = Readonly<{
  current: () => RichTextConditionalSections | undefined;
}>;

export const caseOf = (
  node: ProseMirrorNode,
): RichTextConditionalSectionCase => ({
  key: typeof node.attrs.key === 'string' ? node.attrs.key : '',
  meta: node.attrs.meta as unknown,
});

export const casesOf = (
  node: ProseMirrorNode,
): RichTextConditionalSectionCase[] => {
  const cases: RichTextConditionalSectionCase[] = [];
  node.forEach((child) => cases.push(caseOf(child)));
  return cases;
};

/** The keys of the cases of `block` that show something. */
export const casesWithContent = (block: ProseMirrorNode): string[] => {
  const keys: string[] = [];
  block.forEach((sectionCase) => {
    if (!isOneEmptyLine(sectionCase)) keys.push(caseOf(sectionCase).key);
  });
  return keys;
};

/** A new conditional section, each case holding one empty paragraph. */
const conditionalSectionContent = (
  meta: unknown,
  cases: readonly RichTextConditionalSectionCase[],
): RichTextConditionalSectionContent => ({
  type: CONDITIONAL_SECTION_NODE,
  attrs: { meta },
  content: cases.map(({ key, meta: caseMeta }) => ({
    type: CONDITIONAL_SECTION_CASE_NODE,
    attrs: { key, meta: caseMeta },
    content: [{ type: 'paragraph' }],
  })),
});

/**
 * The command that puts a new conditional section in after the caret's line, selected:
 * only where a conditional section can stand there (see
 * `blockPlacementAt`), so not in a field's question or hint, or in a list.
 * Asked through `editor.can()`, it says whether one can go in at the caret.
 */
export const conditionalSectionInsertion = (
  meta: unknown,
  cases: readonly RichTextConditionalSectionCase[],
): Command =>
  insertBlockCommand(
    (schema) =>
      cases.length === 0
        ? null
        : schema.nodeFromJSON(conditionalSectionContent(meta, cases)),
    'node',
  );

/**
 * Puts a new conditional section in at the caret (`conditionalSectionInsertion`), selected,
 * as a step of its own in the undo history, and notes the insertion so that
 * it can be taken back (`takeBackInsertion`). Returns where it went, or
 * null.
 */
export const insertConditionalSection = (
  editor: Editor,
  meta: unknown,
  cases: readonly RichTextConditionalSectionCase[],
): number | null => {
  if (!editor.isEditable) return null;
  const before = editor.state;
  if (
    !editor.commands.command(
      asOwnUndoStep(conditionalSectionInsertion(meta, cases)),
    )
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
 * The place, among the cases of the block at `position`, of the one that
 * contains the whole selection of `state`, or null.
 */
const caseOfSelection = (
  state: EditorState,
  position: number,
): number | null => {
  const { $from, $to } = state.selection;
  const depth = state.doc.resolve(position).depth + 1;
  if (
    $from.depth <= depth ||
    $to.depth <= depth ||
    $from.before(depth) !== position ||
    $to.before(depth) !== position ||
    $from.index(depth) !== $to.index(depth)
  ) {
    return null;
  }
  return $from.index(depth);
};

/** Where the case at `index` of `block`, which is at `position`, starts. */
const caseStart = (
  block: ProseMirrorNode,
  position: number,
  index: number,
): number => {
  let start = position + 1;
  for (let each = 0; each < index; each += 1) {
    start += block.child(each).nodeSize;
  }
  return start;
};

/**
 * Rewrites the conditional section at `position` with new logic and cases, as one
 * edit. A case takes the content of the case that the block has under
 * `from`, or else under its own key, and its new `meta`; one that finds none
 * starts empty. Content is never taken twice (the first case to name it has
 * it), so the ids of its fields stay unique. Cases that no new case takes
 * from are removed with what they contain.
 *
 * What was selected in a case stays selected where its content goes. When
 * its content goes from the block, the block is selected.
 */
export const setConditionalSection = (
  editor: Editor,
  position: number,
  meta: unknown,
  cases: readonly RichTextConditionalSectionCaseChange[],
): boolean => {
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  const { schema } = state;
  const blockType = schema.nodes[CONDITIONAL_SECTION_NODE];
  const caseType = schema.nodes[CONDITIONAL_SECTION_CASE_NODE];
  const paragraph = schema.nodes.paragraph;
  if (
    node === null ||
    node.type !== blockType ||
    caseType === undefined ||
    paragraph === undefined ||
    cases.length === 0
  ) {
    return false;
  }
  const before = casesOf(node).map(({ key }) => key);
  // Which case each new one takes its content from, by its place before.
  const taken = new Set<number>();
  const sources = cases.map(({ key, from }) => {
    const source = before.indexOf(from ?? key);
    if (source === -1 || taken.has(source)) return null;
    taken.add(source);
    return source;
  });
  const rebuilt = blockType.create(
    { ...node.attrs, meta },
    cases.map(({ key, meta: caseMeta }, index) => {
      const source = sources[index] ?? null;
      return caseType.create(
        { key, meta: caseMeta },
        source === null ? paragraph.create() : node.child(source).content,
      );
    }),
  );
  const tr = keepingNodeSelected(state.tr, position, (change) =>
    change.replaceWith(position, position + node.nodeSize, rebuilt),
  );
  const selectedIn = caseOfSelection(state, position);
  if (selectedIn !== null) {
    const goesTo = sources.indexOf(selectedIn);
    tr.setSelection(
      goesTo === -1
        ? NodeSelection.create(tr.doc, position)
        : state.selection.map(
            tr.doc,
            StepMap.offset(
              caseStart(rebuilt, position, goesTo) -
                caseStart(node, position, selectedIn),
            ),
          ),
    );
  }
  editor.view.dispatch(tr);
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

export const NO_FIELD_SCOPE: RichTextConditionalSectionFieldScope = {
  inside: [],
  otherCases: [],
  outside: [],
};

/**
 * The field scope (`RichTextConditionalSectionFieldScope`) of the conditional section at
 * `position` in `doc`: for each conditional section that contains it, from the
 * nearest outwards, the fields of its cases other than the one that the
 * block is in are those of its other cases.
 */
export const conditionalSectionFieldScope = (
  doc: ProseMirrorNode,
  position: number,
): RichTextConditionalSectionFieldScope => {
  const block = doc.nodeAt(position);
  if (block?.type.name !== CONDITIONAL_SECTION_NODE) return NO_FIELD_SCOPE;
  const inside = fieldIdsIn(block);
  const otherCases: string[] = [];
  const $position = doc.resolve(position);
  for (let depth = $position.depth; depth > 0; depth -= 1) {
    if ($position.node(depth).type.name !== CONDITIONAL_SECTION_CASE_NODE)
      continue;
    const caseIndex = $position.index(depth - 1);
    $position.node(depth - 1).forEach((sectionCase, _offset, index) => {
      if (index !== caseIndex) otherCases.push(...fieldIdsIn(sectionCase));
    });
  }
  const seen = new Set([...inside, ...otherCases]);
  return {
    inside,
    otherCases,
    outside: fieldIdsIn(doc).filter((id) => !seen.has(id)),
  };
};
