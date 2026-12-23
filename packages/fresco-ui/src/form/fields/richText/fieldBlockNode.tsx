'use client';

import {
  type AnyExtension,
  type Command,
  type Editor,
  type JSONContent,
  mergeAttributes,
  Node as TiptapNode,
} from '@tiptap/core';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  type SelectionBookmark,
  TextSelection,
} from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type ReactNodeViewProps,
} from '@tiptap/react';
import {
  type ComponentType,
  createContext,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useContext,
  useMemo,
  useRef,
} from 'react';

import { headingVariants } from '../../../typography/Heading';
import { cx } from '../../../utils/cva';
import { fieldSpacingVariants } from '../../Field/BaseField';
import { insertBlockCommand } from './allowedHere';
import {
  BLOCK_OWN_FRAME_PROPS,
  BlockChromeContext,
  selectBlock,
  selectBlockKeepingFocus,
  useBlockChrome,
  withBlockChrome,
} from './blockFrames';
import { INLINE_VALUE_NODE } from './inlineValueNode';
import {
  asOwnUndoStep,
  dispatchRemoval,
  recordInsertion,
  type RemovalFocus,
  takeBackInsertion,
} from './insertionTakeBack';
import { keepingNodeSelected, updateNodeAttributes } from './keepNodeSelected';
import { PLACEHOLDER_CLASSES } from './placeholderClasses';
import { revealInserted } from './revealInserted';
import { SECTION_GROUP } from './sectionBlocks';
import { VERSIONS_NODE } from './versionsNodeName';

export const FIELD_BLOCK_NODE = 'fieldBlock';
export const FIELD_LABEL_NODE = 'fieldLabel';
export const FIELD_HINT_NODE = 'fieldHint';

/**
 * A form's field as its block holds it. `fieldId` names the field (the same
 * field in every language's document); `variable` is the attribute it
 * collects, or `''` while none is chosen yet (an indeterminate field).
 */
export type RichTextFieldBlockAttributes = Readonly<{
  fieldId: string;
  variable: string;
  showValidationHints: boolean;
  /**
   * Whether the field's question is beside its answer, where there is room
   * (`inline` on fresco-ui's `Field`), rather than above it.
   */
  inline: boolean;
  /**
   * The input control chosen for a field that has no attribute yet; `''`
   * while none is chosen, and once the field has an attribute.
   */
  component: string;
}>;

/**
 * Whether a field block contains the field's label and hint as text that is
 * typed in the block (`'editable'`), or contains no text at all (`'none'`),
 * as where the field's question is written somewhere else and the view shows
 * it in its own way.
 */
export type RichTextFieldBlockText = 'editable' | 'none';

/**
 * A field as the document stores it: a block of its own among the document's
 * blocks (or inside a logic block's branch). With editable text it contains
 * the field's label (the question) and hint as one line of text each; with
 * no text (`RichTextFieldBlocks.text`) it has no content.
 */
export type RichTextFieldBlockContent = Readonly<{
  type: typeof FIELD_BLOCK_NODE;
  attrs: RichTextFieldBlockAttributes;
  content?: readonly [
    Readonly<{ type: typeof FIELD_LABEL_NODE; content?: JSONContent[] }>,
    Readonly<{ type: typeof FIELD_HINT_NODE; content?: JSONContent[] }>,
  ];
}>;

/** What a field block's view is given to draw the field. */
export type RichTextFieldBlockViewProps = Readonly<{
  attributes: RichTextFieldBlockAttributes;
  /**
   * The field's label and hint, as editable text. The view places it,
   * exactly once. An ancestor of it carrying `data-field-required` draws the
   * label with the asterisk of a required field. Null where the block has no
   * text (`RichTextFieldBlocks.text`).
   */
  content: ReactNode;
  /**
   * The block is the selection: clicked, or reached with Escape or the arrow
   * keys. The view draws the block's tab (`BlockTab`), which shows itself
   * when it should, and its settings, in a popover or in a shelf. The block
   * as a whole draws no hover state.
   *
   * An element inside the view that carries `data-field-invalid` turns the
   * ring of the selected block to the invalid colour: the view says when the
   * field has a problem.
   */
  selected: boolean;
  /** The field can be changed; a read-only or disabled one cannot. */
  editable: boolean;
  /** Focus is in the field's editor, or in something it shows over the page. */
  active: boolean;
  /** Whether the label and the hint are both empty; true with no text. */
  empty: boolean;
  /** Changes the block's attributes, as one undoable edit. */
  update: (changes: Partial<RichTextFieldBlockAttributes>) => void;
  /**
   * Removes the block, as one undoable edit, with the keyboard back in the
   * text unless `focus` is false (`RemovalFocus`).
   */
  remove: (options?: RemovalFocus) => void;
  /** Selects the whole block, with the keyboard in the text. */
  select: () => void;
  /**
   * Selects the whole block and leaves focus where it is: for a control of
   * the block's own that opens over the page, such as its settings, which
   * take focus themselves.
   */
  selectKeepingFocus: () => void;
  /** The block's frame as drawn, for anchoring a popover to. */
  element: () => HTMLElement | null;
}>;

/** A field block was put in by its keyboard command (Mod-Shift-F). */
export type RichTextFieldBlockInsertEvent = Readonly<{
  fieldId: string;
  origin: 'keyboard';
}>;

/**
 * What a field that holds a form's fields is given by its consumer, which
 * knows what a field collects and how it is answered.
 */
export type RichTextFieldBlocks = Readonly<{
  /** Draws a field: everything in the block other than its label and hint. */
  View: ComponentType<RichTextFieldBlockViewProps>;
  /** A new field's id. */
  createId: () => string;
  /**
   * Told when Mod-Shift-F has put in a new, indeterminate field at the caret,
   * so the consumer can open its attribute picker on the block.
   */
  onInsert: (event: RichTextFieldBlockInsertEvent) => void;
  /**
   * Whether each block contains the field's label and hint as text typed in
   * the block (the default), or no text (see `RichTextFieldBlockText`). With
   * no text a block is one unit that the caret cannot enter, and the value
   * holds it without content. Read when the editor is made: a field that
   * changes it is made again.
   */
  text?: RichTextFieldBlockText;
  /**
   * The label and hint of the field `fieldId` in the language being edited,
   * as a block's content (a label and a hint, as in
   * `RichTextFieldBlockContent`), for a block that arrives as that field with
   * an empty label and hint, such as one pasted from a field whose blocks
   * contain no text. Undefined where the consumer has none. Unused with no
   * text.
   */
  textOf?: (fieldId: string) => readonly JSONContent[] | undefined;
  /** Shown in an empty label, such as “Type the question”. Unused with no text. */
  labelPlaceholder: string;
  /** Shown in an empty hint, such as “Add a hint (optional)”. Unused with no text. */
  hintPlaceholder: string;
}>;

/** Where the extensions read their consumer from (see `InlineValuesSource`). */
export type FieldBlocksSource = Readonly<{
  current: () => RichTextFieldBlocks | undefined;
}>;

/** What a field block's view is told of the field around it. */
type FieldBlocksField = Readonly<{
  blocks: RichTextFieldBlocks | null;
  editable: boolean;
  active: boolean;
}>;

export const FieldBlocksContext = createContext<FieldBlocksField>({
  blocks: null,
  editable: true,
  active: false,
});

/** A block's attributes as the view reads them, whatever the value held. */
const fieldBlockAttributesOf = (
  attrs: Record<string, unknown>,
): RichTextFieldBlockAttributes => ({
  fieldId: typeof attrs.fieldId === 'string' ? attrs.fieldId : '',
  variable: typeof attrs.variable === 'string' ? attrs.variable : '',
  showValidationHints: attrs.showValidationHints === true,
  inline: attrs.inline === true,
  component: typeof attrs.component === 'string' ? attrs.component : '',
});

/**
 * A new field block, with an empty label and hint where blocks have text
 * (`RichTextFieldBlocks.text`).
 */
const newFieldBlock = (
  attrs: Readonly<{ fieldId: string; variable: string }>,
  text: RichTextFieldBlockText,
): RichTextFieldBlockContent => ({
  type: FIELD_BLOCK_NODE,
  attrs: { ...attrs, showValidationHints: false, inline: false, component: '' },
  ...(text === 'editable' && {
    content: [{ type: FIELD_LABEL_NODE }, { type: FIELD_HINT_NODE }],
  }),
});

/**
 * Where the selection was when each field block still waiting for its first
 * attribute or words was put in, by field id, mapped through every edit
 * since. Removing such a block puts the selection back there (see
 * `removeFieldBlock`). A block is forgotten once it has an attribute, an input
 * control or text, or is gone.
 */
type InsertedFrom = ReadonlyMap<string, SelectionBookmark>;

const INSERTED_FROM = new PluginKey<InsertedFrom>('fieldBlockInsertedFrom');

type InsertedFromMeta = Readonly<{
  fieldId: string;
  bookmark: SelectionBookmark;
}>;

const isInsertedFromMeta = (meta: unknown): meta is InsertedFromMeta =>
  typeof meta === 'object' &&
  meta !== null &&
  'fieldId' in meta &&
  typeof meta.fieldId === 'string' &&
  'bookmark' in meta;

/**
 * Whether a field block has no attribute, no input control chosen and no
 * words.
 */
const isUntouched = (node: ProseMirrorNode): boolean =>
  fieldBlockAttributesOf(node.attrs).variable === '' &&
  fieldBlockAttributesOf(node.attrs).component === '' &&
  (node.isLeaf ||
    (node.firstChild?.content.size === 0 &&
      node.lastChild?.content.size === 0));

const insertedFromPlugin = () =>
  new Plugin<InsertedFrom>({
    key: INSERTED_FROM,
    state: {
      init: () => new Map(),
      apply: (tr, value, _oldState, newState) => {
        const recorded: unknown = tr.getMeta(INSERTED_FROM);
        if (!tr.docChanged && !isInsertedFromMeta(recorded)) return value;
        const next = new Map(
          [...value].map(([fieldId, bookmark]) => [
            fieldId,
            bookmark.map(tr.mapping),
          ]),
        );
        if (isInsertedFromMeta(recorded)) {
          next.set(recorded.fieldId, recorded.bookmark);
        }
        if (!tr.docChanged || next.size === 0) return next;
        const waiting = new Set<string>();
        newState.doc.descendants((node) => {
          if (node.type.name !== FIELD_BLOCK_NODE) return true;
          if (isUntouched(node)) {
            waiting.add(fieldBlockAttributesOf(node.attrs).fieldId);
          }
          return false;
        });
        for (const fieldId of next.keys()) {
          if (!waiting.has(fieldId)) next.delete(fieldId);
        }
        return next;
      },
    },
  });

/** Where the field block `fieldId` is in `doc`, if it is there. */
const fieldBlockPosition = (
  doc: ProseMirrorNode,
  fieldId: string,
): number | null => {
  let found: number | null = null;
  doc.descendants((node, position) => {
    if (found !== null) return false;
    if (node.type.name !== FIELD_BLOCK_NODE) return true;
    if (fieldBlockAttributesOf(node.attrs).fieldId === fieldId) {
      found = position;
    }
    return false;
  });
  return found;
};

/**
 * The command that puts a new field block in after the caret's line, with the
 * caret in its question, or after the field whose question or hint the caret
 * is in: only where a field can stand there (see `blockPlacementAt`), so
 * never with the caret in a list. It remembers where the selection was, which removing
 * the block before it has an attribute or words puts back
 * (`removeFieldBlock`). Asked through `editor.can()`, it says whether a
 * field can go in at the caret.
 */
export const fieldBlockInsertion =
  (
    attrs: Readonly<{ fieldId: string; variable: string }>,
    text: RichTextFieldBlockText,
  ): Command =>
  (props) => {
    const bookmark = props.tr.selection.getBookmark();
    return insertBlockCommand(
      (schema) => schema.nodeFromJSON(newFieldBlock(attrs, text)),
      'text',
      (tr) => {
        const meta: InsertedFromMeta = {
          fieldId: attrs.fieldId,
          bookmark: bookmark.map(tr.mapping),
        };
        tr.setMeta(INSERTED_FROM, meta);
      },
    )(props);
  };

/**
 * Puts a new field block in at the caret (`fieldBlockInsertion`), as a step
 * of its own in the undo history, scrolls it to the middle of the page
 * (`revealInserted`), and notes the insertion, so that removing the block
 * before it has an attribute or words takes it back (`removeFieldBlock`).
 * Gives back where the block went, or null when it could not go in.
 */
export const insertFieldBlock = (
  editor: Editor,
  attrs: Readonly<{ fieldId: string; variable: string }>,
  text: RichTextFieldBlockText,
): number | null => {
  if (!editor.isEditable) return null;
  const before = editor.state;
  const inserted = editor.commands.command(
    asOwnUndoStep(fieldBlockInsertion(attrs, text)),
  );
  if (!inserted) return null;
  const position = fieldBlockPosition(editor.state.doc, attrs.fieldId);
  if (position === null) return null;
  recordInsertion(editor, before, position);
  editor.view.focus();
  revealInserted(editor, position);
  return position;
};

/**
 * Removes the field block at `position`, as one edit. A block still as it
 * was put in (no attribute, no words) is taken back as if it had never been
 * put in, where nothing else has changed since (`takeBackInsertion`): the
 * text is as it was, and the caret is where it was. Otherwise
 * the selection goes where it was when the block was put in, if the block
 * is still as it was then (see `insertFieldBlock`), or else to the end of
 * the line before it, so that what is typed next never goes into the field
 * after it.
 */
const removeFieldBlock = (
  editor: Editor,
  position: number,
  focus: RemovalFocus,
) => {
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  if (node?.type.name !== FIELD_BLOCK_NODE) return;
  if (isUntouched(node) && takeBackInsertion(editor, position, focus)) return;
  const tr = state.tr.delete(position, position + node.nodeSize);
  const bookmark = isUntouched(node)
    ? INSERTED_FROM.getState(state)?.get(
        fieldBlockAttributesOf(node.attrs).fieldId,
      )
    : undefined;
  dispatchRemoval(
    editor,
    tr,
    bookmark === undefined
      ? Selection.near(tr.doc.resolve(tr.mapping.map(position)), -1)
      : bookmark.map(tr.mapping).resolve(tr.doc),
    focus,
  );
};

function FieldBlockView({
  node,
  selected,
  editor,
  getPos,
}: ReactNodeViewProps) {
  const { blocks, editable, active } = useContext(FieldBlocksContext);
  const frame = useRef<HTMLElement>(null);
  const chrome = useMemo(() => ({ editor, getPos }), [editor, getPos]);
  const attributes = fieldBlockAttributesOf(node.attrs);
  const indeterminate = attributes.variable === '';
  const { shows, framed } = useBlockChrome(editor, getPos);
  // A block with no text is a leaf: it has no label or hint to be empty.
  const empty =
    node.isLeaf ||
    (node.firstChild?.content.size === 0 && node.lastChild?.content.size === 0);
  const content = node.isLeaf ? null : (
    // The hint right under the label, as the interview draws them.
    <NodeViewContent data-field-text="" className="flex flex-col" />
  );
  return (
    <NodeViewWrapper
      ref={frame}
      data-field-block-view=""
      data-field-id={attributes.fieldId}
      data-selected={selected || undefined}
      data-ring={framed ? 'focused' : shows ? 'hovered' : undefined}
      data-indeterminate={indeterminate || undefined}
      {...BLOCK_OWN_FRAME_PROPS}
      className={FIELD_BLOCK_CLASSES}
      // A press on the block itself, outside what the view draws in it,
      // selects the field, as a press on the view's own rows does: the
      // browser would put the caret in the nearest text, the question of
      // this field or of the next. ProseMirror leaves presses on a view's
      // own elements to the browser.
      //
      // Preventing the press's default action also prevents it from giving
      // the editor the keyboard, so the editor takes it here, as the press
      // goes down, as the browser would have. A popup that the press closes
      // (a new field's list of attributes) reads where the keyboard went
      // when the press's click arrives, which can be in the same frame:
      // TipTap's `focus` waits a frame in Chrome, and the popup would find
      // the keyboard still in itself and put the caret back where it was.
      onMouseDown={(event: ReactMouseEvent<HTMLElement>) => {
        if (
          event.button !== 0 ||
          event.target !== event.currentTarget ||
          !editable
        ) {
          return;
        }
        if (getPos() === undefined) return;
        event.preventDefault();
        selectBlock(editor, getPos);
      }}
    >
      {blocks === null ? (
        content
      ) : (
        <BlockChromeContext value={chrome}>
          <blocks.View
            attributes={attributes}
            content={content}
            selected={selected}
            editable={editable}
            active={active}
            empty={empty}
            // The field stays selected as its attributes change, as when its
            // attribute is chosen in its settings (`updateNodeAttributes`).
            update={(changes) => {
              if (editable) updateNodeAttributes(editor, getPos(), changes);
            }}
            remove={({ focus = true } = {}) => {
              const position = getPos();
              if (!editable || position === undefined) return;
              removeFieldBlock(editor, position, { focus });
            }}
            select={() => selectBlock(editor, getPos)}
            selectKeepingFocus={() => selectBlockKeepingFocus(editor, getPos)}
            element={() => frame.current}
          />
        </BlockChromeContext>
      )}
    </NodeViewWrapper>
  );
}

// A field has no box of its own at rest: it is drawn as wide as the text
// round it. While the pointer is over it, it has a ring outside it in
// platinum. While the researcher is working in it (the caret is in its
// question or hint, it is selected, or its settings are open: `framed`), it
// has the same ring as a form field with focus, which the editor then does not
// have (`data-focused-part`), unless a value or inline logic in its text is
// selected, which then has the ring. The ring turns to the invalid colour while an
// element inside the view says the field has a problem
// (`data-field-invalid`); the frame layer draws no other frame for it
// (`data-block-own-frame`). The ring's corners grow with its distance from
// the field, so the field's own are that much smaller than the corners of
// other blocks' frames. Its spacing is on the element the editor draws round
// the view (see `addNodeView`).
const FIELD_BLOCK_CLASSES = cx(
  'relative rounded-[calc(var(--radius-sm)-10px)] outline-offset-8',
  'data-[ring=hovered]:outline-platinum data-[ring=hovered]:outline-2',
  'data-[ring=focused]:outline-2 data-[ring=focused]:outline-(--focus-color,currentColor)',
  'data-[ring=focused]:has-[[data-field-invalid]]:outline-destructive',
  'data-[ring=focused]:in-data-[focused-part=inline]:outline-none',
  '[[data-block-lifted]_&]:outline-none',
);

// The label looks as the interview's field label does, the hint as its hint.
// An empty one shows its placeholder (`data-placeholder`, set below). An
// empty hint that shows none takes no room, as a field without a hint takes
// none in the interview (`data-collapsed`).
//
// A required field's label ends with an asterisk, after its text, or after
// its placeholder while it is empty. An empty label still holds the line
// break that keeps its caret, which would put the asterisk on a line of its
// own; so an empty label is only as wide as its placeholder, and the
// asterisk is placed just past its end, on the first line.
const LABEL_CLASSES = cx(
  headingVariants({ level: 'label', margin: 'none' }),
  'min-h-lh',
  '[[data-field-required]_&]:after:text-destructive-ink [[data-field-required]_&]:after:content-["_*"]',
  'data-placeholder:relative data-placeholder:w-fit data-placeholder:after:absolute data-placeholder:after:inset-s-full data-placeholder:after:top-0 data-placeholder:after:whitespace-pre',
  PLACEHOLDER_CLASSES,
);

const HINT_CLASSES = cx(
  'text-sm text-current/70 data-collapsed:h-0 data-collapsed:overflow-hidden',
  PLACEHOLDER_CLASSES,
);

/**
 * Whether the researcher is working in the field (see
 * `setFieldBlocksWriting`): only then is the field the caret is in being
 * written, and its empty hint shows its placeholder.
 */
const PLACEHOLDERS = new PluginKey<boolean>('fieldBlockPlaceholders');

/**
 * Tells the field blocks whether the researcher is working in the field that
 * holds them: its text, or something it shows over the page, such as a
 * field's settings. A field whose caret was never placed shows no field as
 * being written.
 */
export const setFieldBlocksWriting = (editor: Editor, writing: boolean) => {
  if (editor.isDestroyed || PLACEHOLDERS.getState(editor.state) === writing) {
    return;
  }
  editor.view.dispatch(
    editor.state.tr
      .setMeta(PLACEHOLDERS, writing)
      .setMeta('addToHistory', false),
  );
};

/**
 * Where the field block being written starts: the one that the selection is
 * in, or that is selected, while the researcher is working in the field, or
 * else one just put in and still untouched (its attribute is being chosen).
 * Undefined when no field is being written.
 */
const activeFieldBlockAt = (state: EditorState): number | undefined => {
  const { selection } = state;
  const writing = PLACEHOLDERS.getState(state) === true;
  const justInserted = (node: ProseMirrorNode) =>
    isUntouched(node) &&
    INSERTED_FROM.getState(state)?.has(
      fieldBlockAttributesOf(node.attrs).fieldId,
    ) === true;
  if (
    selection instanceof NodeSelection &&
    selection.node.type.name === FIELD_BLOCK_NODE
  ) {
    return writing || justInserted(selection.node) ? selection.from : undefined;
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === FIELD_BLOCK_NODE) {
      return writing || justInserted(node) ? $from.before(depth) : undefined;
    }
  }
  return undefined;
};

/**
 * An empty label always shows its placeholder: a field needs a question. An
 * empty hint shows its own only while the field is being written (the caret
 * is in it, or it is selected), and otherwise takes no room.
 */
const placeholderDecorations = (
  state: EditorState,
  source: FieldBlocksSource,
): DecorationSet => {
  const blocks = source.current();
  if (blocks === undefined) return DecorationSet.empty;
  const active = activeFieldBlockAt(state);
  const decorations: Decoration[] = [];
  state.doc.descendants((node, position) => {
    if (node.type.name === FIELD_BLOCK_NODE) {
      node.forEach((part, offset) => {
        if (part.content.size > 0) return;
        const from = position + 1 + offset;
        const label = part.type.name === FIELD_LABEL_NODE;
        decorations.push(
          Decoration.node(
            from,
            from + part.nodeSize,
            label || active === position
              ? {
                  'data-placeholder': label
                    ? blocks.labelPlaceholder
                    : blocks.hintPlaceholder,
                }
              : { 'data-collapsed': '' },
          ),
        );
      });
      return false;
    }
    return true;
  });
  return DecorationSet.create(state.doc, decorations);
};

/**
 * A block pasted, dropped as a copy, or brought back by Undo into a document
 * that already has its field (the same id, or another field collecting the
 * same attribute) arrives as a new field with no attribute chosen: a field
 * appears once in a document. Still needed: paste, drop and Undo can bring a
 * copy of any field into any document, which no check of where it goes can
 * prevent. It is no longer what makes a field split in two look like two
 * fields: nothing splits a field block now, since every command, paste and
 * drop checks where it puts things (see `allowedHere`). Blocks that were there before keep what they
 * have. A block that arrives as the field it is, with an empty label and
 * hint, takes the field's own text from the consumer (`textOf`), as one
 * pasted from a field whose blocks contain no text does.
 */
const uniqueFieldsPlugin = (source: FieldBlocksSource, hasText: boolean) =>
  new Plugin({
    key: new PluginKey('uniqueFieldBlocks'),
    appendTransaction: (transactions, oldState, newState) => {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      const mapping = new Mapping(
        transactions.flatMap((tr) => tr.mapping.maps),
      );
      const survivors = new Set<number>();
      oldState.doc.descendants((node, position) => {
        if (node.type.name !== FIELD_BLOCK_NODE) return true;
        const mapped = mapping.mapResult(position, 1);
        if (!mapped.deleted) survivors.add(mapped.pos);
        return false;
      });
      const blocks: { position: number; node: ProseMirrorNode }[] = [];
      newState.doc.descendants((node, position) => {
        if (node.type.name === FIELD_BLOCK_NODE) {
          blocks.push({ position, node });
        }
        return true;
      });
      const ids = new Set<string>();
      const variables = new Set<string>();
      const claim = ({ node }: { node: ProseMirrorNode }) => {
        const { fieldId, variable } = fieldBlockAttributesOf(node.attrs);
        ids.add(fieldId);
        if (variable !== '') variables.add(variable);
      };
      const arrived = blocks.filter(({ position }) => {
        if (!survivors.has(position)) return true;
        return false;
      });
      for (const block of blocks) {
        if (survivors.has(block.position)) claim(block);
      }
      const renamed: typeof blocks = [];
      const kept: typeof blocks = [];
      for (const block of arrived) {
        const { fieldId, variable } = fieldBlockAttributesOf(block.node.attrs);
        if (
          fieldId === '' ||
          ids.has(fieldId) ||
          (variable !== '' && variables.has(variable))
        ) {
          renamed.push(block);
        } else {
          claim(block);
          kept.push(block);
        }
      }
      const textOf = hasText ? source.current()?.textOf : undefined;
      const filled = kept.flatMap(({ position, node }) => {
        const empty =
          node.firstChild?.content.size === 0 &&
          node.lastChild?.content.size === 0;
        const text = empty
          ? textOf?.(fieldBlockAttributesOf(node.attrs).fieldId)
          : undefined;
        if (text === undefined) return [];
        try {
          const content = Fragment.fromArray(
            text.map((part) => newState.schema.nodeFromJSON(part)),
          );
          // Text the block cannot contain is left out, and the block stays
          // empty.
          return node.type.validContent(content)
            ? [{ position, node, content }]
            : [];
        } catch {
          return [];
        }
      });
      if (renamed.length === 0 && filled.length === 0) return null;
      const createId =
        source.current()?.createId ?? (() => crypto.randomUUID());
      const tr = newState.tr;
      // A field that arrives selected (dropped whole) stays selected.
      for (const { position, node } of renamed) {
        keepingNodeSelected(tr, position, (change) =>
          change.setNodeMarkup(position, undefined, {
            ...node.attrs,
            fieldId: createId(),
            variable: '',
          }),
        );
      }
      // From the end, so that each block is still where it was found.
      for (const { position, node, content } of filled.toReversed()) {
        tr.replaceWith(position + 1, position + node.nodeSize - 1, content);
      }
      return tr;
    },
  });

/** The label or hint the caret is in, with the depth of its field block. */
const fieldTextAt = (
  state: EditorState,
): Readonly<{ kind: 'label' | 'hint'; blockDepth: number }> | null => {
  const { $from } = state.selection;
  if ($from.depth < 1) return null;
  const { name } = $from.parent.type;
  if (name === FIELD_LABEL_NODE) {
    return { kind: 'label', blockDepth: $from.depth - 1 };
  }
  if (name === FIELD_HINT_NODE) {
    return { kind: 'hint', blockDepth: $from.depth - 1 };
  }
  return null;
};

/** Selects the field block the caret is in. */
const selectEnclosingBlock = (editor: Editor): boolean => {
  const found = fieldTextAt(editor.state);
  if (found === null) return false;
  const { $from } = editor.state.selection;
  editor.view.dispatch(
    editor.state.tr.setSelection(
      NodeSelection.create(editor.state.doc, $from.before(found.blockDepth)),
    ),
  );
  return true;
};

/**
 * A field's label and hint, and the block that holds them, with the field's
 * keys:
 *
 * - Enter in the label moves to the hint; Enter in the hint starts a
 *   paragraph after the field. Shift-Enter and Mod-Enter do nothing: each is
 *   one line.
 * - Backspace at the start of the hint moves to the end of the label, and
 *   Delete at the end of the label moves to the start of the hint; neither
 *   can be selected as a whole, so no key empties one at a stroke.
 *   Backspace in an empty label of a field with an empty hint selects the
 *   field, and a second Backspace removes it.
 * - Escape in the label or hint selects the field. Enter on a selected field
 *   presses the settings button in its tab (see `DocumentBlocks`). Enter on a
 *   value selected in the label or hint is the value's own (see
 *   `createInlineValueNode`).
 * - Mod-Shift-F puts in a new field where Field in the Insert menu would
 *   (`fieldBlockInsertion`): from a label or hint, below its field. The key
 *   does nothing where that item is disabled, such as in a list.
 *
 * Text pasted into a label or hint arrives as one line, since a field can
 * hold nothing else there (see `ContentAtCaret`).
 *
 * A label or hint holds what a line of the editor holds besides text: its
 * values (`inlineValues`) and its inline logic (`versions`), each only where
 * the editor has it, with bold and italic as its only marks.
 *
 * With no text (`text: 'none'`, see `RichTextFieldBlocks.text`) the block is
 * an atom, without a label or hint: the caret moves past it, and only its
 * Enter and Mod-Shift-F remain. A block pasted from a field whose blocks have
 * text arrives without it.
 */
export const createFieldBlockNodes = (
  source: FieldBlocksSource,
  {
    inlineValues,
    versions,
    text,
  }: Readonly<{
    inlineValues: boolean;
    versions: boolean;
    text: RichTextFieldBlockText;
  }>,
): AnyExtension[] => {
  const hasText = text === 'editable';
  // Only the node types the editor registers: an expression naming one it
  // does not have cannot be made into a schema.
  const lineContent = `(${[
    'text',
    ...(inlineValues ? [INLINE_VALUE_NODE] : []),
    ...(versions ? [VERSIONS_NODE] : []),
  ].join(' | ')})*`;

  const FieldLabel = TiptapNode.create({
    name: FIELD_LABEL_NODE,
    content: lineContent,
    marks: 'bold italic',
    defining: true,
    // Never a node selection: one would draw nothing, and a key pressed then
    // would empty it (ProseMirror puts an empty one back).
    selectable: false,
    parseHTML() {
      return [{ tag: 'div[data-field-label]', priority: 60 }];
    },
    renderHTML({ HTMLAttributes }) {
      return [
        'div',
        mergeAttributes(HTMLAttributes, {
          'data-field-label': '',
          'class': LABEL_CLASSES,
        }),
        0,
      ];
    },
  });

  const FieldHint = TiptapNode.create({
    name: FIELD_HINT_NODE,
    content: lineContent,
    marks: 'bold italic',
    defining: true,
    // Never a node selection: one would draw nothing, and a key pressed then
    // would empty it (ProseMirror puts an empty one back).
    selectable: false,
    parseHTML() {
      return [{ tag: 'div[data-field-hint]', priority: 60 }];
    },
    renderHTML({ HTMLAttributes }) {
      return [
        'div',
        mergeAttributes(HTMLAttributes, {
          'data-field-hint': '',
          'class': HINT_CLASSES,
        }),
        0,
      ];
    },
  });

  const FieldBlock = TiptapNode.create({
    name: FIELD_BLOCK_NODE,
    group: SECTION_GROUP,
    ...(hasText
      ? { content: `${FIELD_LABEL_NODE} ${FIELD_HINT_NODE}`, isolating: true }
      : { atom: true }),
    selectable: true,
    // Moved by the handle its frame shows (see `BlockFrameLayer`).
    draggable: false,
    // Its keys come before the editor's own Enter, Backspace and Delete.
    priority: 1000,

    addAttributes() {
      return {
        fieldId: {
          default: '',
          parseHTML: (element) => element.getAttribute('data-field-id') ?? '',
          renderHTML: (attributes) => ({
            'data-field-id': attributes.fieldId,
          }),
        },
        variable: {
          default: '',
          parseHTML: (element) => element.getAttribute('data-variable') ?? '',
          renderHTML: (attributes) => ({
            'data-variable': attributes.variable,
          }),
        },
        showValidationHints: {
          default: false,
          parseHTML: (element) =>
            element.getAttribute('data-show-validation-hints') === 'true',
          renderHTML: (attributes) => ({
            'data-show-validation-hints': String(
              attributes.showValidationHints === true,
            ),
          }),
        },
        inline: {
          default: false,
          parseHTML: (element) =>
            element.getAttribute('data-inline') === 'true',
          renderHTML: (attributes) => ({
            'data-inline': String(attributes.inline === true),
          }),
        },
        component: {
          default: '',
          parseHTML: (element) => element.getAttribute('data-component') ?? '',
          renderHTML: (attributes) => ({
            'data-component': attributes.component,
          }),
        },
      };
    },

    parseHTML() {
      return [{ tag: 'div[data-field-block]', priority: 60 }];
    },

    renderHTML({ HTMLAttributes }) {
      const attributes = mergeAttributes(
        { 'data-field-block': '' },
        HTMLAttributes,
      );
      return hasText ? ['div', attributes, 0] : ['div', attributes];
    },

    addKeyboardShortcuts() {
      return {
        'Enter': ({ editor }) => {
          // A selected field: Enter presses its settings button (see
          // `DocumentBlocks`). A value selected in the label or hint: its own
          // Enter opens it.
          if (editor.state.selection instanceof NodeSelection) return false;
          const found = fieldTextAt(editor.state);
          if (found === null) return false;
          const { $from } = editor.state.selection;
          const { tr, schema } = editor.state;
          if (found.kind === 'label') {
            tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1));
          } else {
            const paragraph = schema.nodes.paragraph;
            if (paragraph === undefined) return true;
            const after = $from.after(found.blockDepth);
            tr.insert(after, paragraph.create());
            tr.setSelection(TextSelection.create(tr.doc, after + 1));
          }
          editor.view.dispatch(tr.scrollIntoView());
          return true;
        },
        'Shift-Enter': ({ editor }) => fieldTextAt(editor.state) !== null,
        'Mod-Enter': ({ editor }) => fieldTextAt(editor.state) !== null,
        'Backspace': ({ editor }) => {
          const { selection } = editor.state;
          const found = fieldTextAt(editor.state);
          if (found === null || !selection.empty) return false;
          const { $from } = selection;
          if ($from.parentOffset > 0) return false;
          const block = $from.node(found.blockDepth);
          if (found.kind === 'hint') {
            editor.view.dispatch(
              editor.state.tr.setSelection(
                TextSelection.create(editor.state.doc, $from.before() - 1),
              ),
            );
            return true;
          }
          const empty =
            block.firstChild?.content.size === 0 &&
            block.lastChild?.content.size === 0;
          if (empty) return selectEnclosingBlock(editor);
          // The start of a label: nothing before it in the field to join.
          return true;
        },
        'Delete': ({ editor }) => {
          const { selection } = editor.state;
          const found = fieldTextAt(editor.state);
          if (found?.kind !== 'label' || !selection.empty) return false;
          const { $from } = selection;
          if ($from.parentOffset < $from.parent.content.size) return false;
          editor.view.dispatch(
            editor.state.tr.setSelection(
              TextSelection.create(editor.state.doc, $from.after() + 1),
            ),
          );
          return true;
        },
        'Mod-Shift-f': ({ editor }) => {
          const blocks = source.current();
          if (blocks === undefined || !editor.isEditable) return false;
          // Where no field can go at the caret, the key does nothing, as
          // Field in the Insert menu is disabled there.
          if (
            !editor
              .can()
              .command(fieldBlockInsertion({ fieldId: '', variable: '' }, text))
          ) {
            return true;
          }
          const fieldId = blocks.createId();
          const position = insertFieldBlock(
            editor,
            { fieldId, variable: '' },
            text,
          );
          if (position === null) return true;
          blocks.onInsert({ fieldId, origin: 'keyboard' });
          return true;
        },
      };
    },

    addProseMirrorPlugins() {
      return [
        uniqueFieldsPlugin(source, hasText),
        insertedFromPlugin(),
        new Plugin<boolean>({
          key: PLACEHOLDERS,
          state: {
            init: () => false,
            apply: (tr, writing) => {
              const told: unknown = tr.getMeta(PLACEHOLDERS);
              return typeof told === 'boolean' ? told : writing;
            },
          },
          props: {
            decorations: (state) => placeholderDecorations(state, source),
            handleKeyDown: (view, event) => {
              if (event.key !== 'Escape' || fieldTextAt(view.state) === null) {
                return false;
              }
              // Spent here: a dialog around the text must not also close.
              event.stopPropagation();
              const { $from } = view.state.selection;
              const found = fieldTextAt(view.state);
              if (found === null) return false;
              view.dispatch(
                view.state.tr.setSelection(
                  NodeSelection.create(
                    view.state.doc,
                    $from.before(found.blockDepth),
                  ),
                ),
              );
              return true;
            },
          },
        }),
      ];
    },

    addNodeView() {
      // Spaced as the interview spaces a field. On the element the editor
      // draws round the view, which stands among the document's other
      // blocks: on the view itself, "unless it is the last" would always
      // find it the last, as the only thing in that element.
      return withBlockChrome(
        ReactNodeViewRenderer(FieldBlockView, {
          // The space above it is as tall as its tab, which would otherwise
          // cover the end of the line before, and is there at rest, so that
          // nothing moves as the tab appears. The first block of a document
          // or a branch needs less, as there is padding above it, and the
          // last has space for the ring. A cell of Architect's translation
          // table spaces its fields in the same way at rest.
          className: cx(fieldSpacingVariants(), 'mt-9 first:mt-7 last:mb-2'),
        }),
      );
    },
  });

  return hasText ? [FieldBlock, FieldLabel, FieldHint] : [FieldBlock];
};
