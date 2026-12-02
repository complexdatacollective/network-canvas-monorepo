'use client';

import {
  type AnyExtension,
  type Editor,
  getSchema,
  mergeAttributes,
  Node as TiptapNode,
} from '@tiptap/core';
import {
  type DOMOutputSpec,
  DOMSerializer,
  type Node as ProseMirrorNode,
} from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';
import {
  EditorContent,
  type JSONContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
} from '@tiptap/react';
import { isEqual } from 'es-toolkit';
import {
  createContext,
  Fragment as ReactFragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { distinctReadings } from '@codaco/shared-consts';

import { useInterfaceLanguage } from '../../../interfaceLanguage';
import {
  isPresentationalText,
  type PresentationalText,
  presentationalTextProps,
  presentationalTextValue,
} from '../../../PresentationalText';
import { cx } from '../../../utils/cva';
import { insertAtCaret } from './allowedHere';
import {
  EditorToolbar,
  EmojiMenuButton,
  formattingToolbarGroup,
  type ToolbarGroup,
} from './EditorToolbar';
import { emojiMenuItems, loadEmoji } from './emojiMenu';
import type { RichTextEmojiMenuItem } from './EmojiMenuList';
import { emojiSuggestionsShowing } from './emojiSuggestionState';
import { contentInSchema, readableContent } from './fitToSchema';
import { placeOverCaret, useFollowCaret } from './followCaret';
import { redrawWithInlineValues } from './inlineValueNode';
import { takeBackInsertion } from './insertionTakeBack';
import {
  INSERT_TRIGGER,
  type RichTextCommands,
  type RichTextInsertState,
  type RichTextInsertTools,
} from './insertTools';
import { useCaretHandBack } from './useCaretHandBack';
import { VERSIONS_NODE } from './versionsNodeName';
import {
  InlineLogicPillContent,
  inlineLogicPillClasses,
  inlineLogicPreviewText,
  inlineLogicVersionPreview,
  VersionsPillContent,
  versionsPillClasses,
} from './versionsPill';

/**
 * One version of a piece of text: what it reads in one case, such as when a
 * name is missing. `key` is what the consumer records the case as; `label`
 * says which case it is, on screen and to a screen reader. `content` is the
 * version's own line of text, as the inline nodes of a paragraph.
 */
export type RichTextVersion = Readonly<{
  key: string;
  label: string;
  content: readonly JSONContent[];
}>;

/**
 * Text that reads differently in different cases, held in the line as one
 * element: `{ type: 'versions', attrs: { label, versions } }`. `label` says
 * what the versions depend on. The editor does not know what the cases mean;
 * the consumer that builds the element does.
 */
export type RichTextVersionsAttributes = Readonly<{
  label: string;
  /**
   * What the element shows while folded, as a pill: the name of what the
   * versions depend on, such as “First name”. `label` when not given. A name
   * someone wrote, such as an attribute's, is `{ text, dir: 'auto' }`.
   */
  summary?: PresentationalText;
  versions: readonly RichTextVersion[];
  /** Whatever the consumer needs to read the element back; kept as given. */
  meta?: unknown;
}>;

/**
 * What a version's own editor is built from, supplied by the field that holds
 * the versions: the same placeholders, formatting and versions as the field,
 * on one line.
 */
type NestedEditing = Readonly<{
  extensions: AnyExtension[];
  editable: boolean;
  /** Told which editor has the caret, so the toolbar acts on it. */
  onFocusEditor: (editor: Editor) => void;
  /**
   * Whether the researcher is working in the field. An open element folds
   * back to its pill when they leave it.
   */
  active?: boolean;
  /** What a placeholder is called, for a folded element's preview. */
  tokenLabel?: (id: string) => string | undefined;
  /** How a set of versions among words is edited; `'rows'` when not given. */
  mode?: RichTextVersionsMode;
  /** Asks the consumer to open an element's settings, in `'settings'` mode. */
  onActivate?: RichTextVersionsActivate;
  /**
   * How a value is drawn (`RichTextInlineValues.spec`), for the pill of an
   * element in `'settings'` mode, which shows its versions' values.
   */
  valueSpec?: (id: string) => DOMOutputSpec | undefined;
  /** What the field gives a version's Show field (`RichTextVersionField`). */
  versionField?: VersionFieldSupport;
}>;

export const NestedEditingContext = createContext<NestedEditing | null>(null);

/**
 * How a set of versions among words is edited.
 *
 * - `'rows'`: its pill opens in place, one labelled row for each version,
 *   each edited where it is (wording that Network Canvas supplies, the
 *   translation table's cells). A text that is nothing but one set of
 *   versions lists them open.
 * - `'settings'`: inline logic. The element is always a pill that shows its
 *   versions; clicking it, or Enter or Space while it is selected, asks the
 *   consumer to open its settings (`RichTextVersionsOptions.onActivate`),
 *   where each version is written in a Show field (`RichTextVersionField`).
 */
export type RichTextVersionsMode = 'rows' | 'settings';

/**
 * Asks the consumer to open the settings of an element: its `meta`, the pill
 * as drawn (for anchoring), where the element is in its editor's document,
 * and the element itself, to read and change while the settings are open.
 */
export type RichTextVersionsActivate = (
  meta: unknown,
  element: HTMLElement,
  position: number,
  versions: RichTextVersionsHandle,
) => void;

/** How a field holds versions (`versions` of `RichTextEditorField`). */
export type RichTextVersionsOptions = Readonly<{
  mode: RichTextVersionsMode;
  /** For `'settings'` mode: opens the element's settings. */
  onActivate?: RichTextVersionsActivate;
}>;

/**
 * A change to an element (`RichTextVersionsHandle.update`). What is not given
 * is kept. A version given without `content` keeps the content of the
 * version it had with the same key, or starts empty.
 */
export type RichTextVersionsChange = Readonly<{
  label?: string;
  summary?: PresentationalText | null;
  meta?: unknown;
  versions?: readonly Readonly<{
    key: string;
    label: string;
    content?: readonly JSONContent[];
  }>[];
}>;

/**
 * One element (a set of versions) in a field's text, for the consumer's
 * settings to read and change while they are open. Each change is one edit
 * of the field's text, undone and redone with the rest of its history. Once
 * the element has gone (deleted, or undone away), `attributes` and
 * `position` are undefined and the rest do nothing.
 */
export type RichTextVersionsHandle = Readonly<{
  /** The element's attributes now. */
  attributes: () => RichTextVersionsAttributes | undefined;
  /** Where the element is in its editor's document now. */
  position: () => number | undefined;
  /** The element's pill as drawn now, for anchoring. */
  element: () => HTMLElement | null;
  /** Changes the element, as one undoable edit. */
  update: (change: RichTextVersionsChange) => void;
  /** Deletes the element, as one undoable edit, with the caret where it was. */
  remove: () => void;
  /**
   * Takes back an element just put in around `wrapped` (a line's inline
   * content, the words that it wrapped), as if it had never been: when
   * nothing outside it has changed since, the document and its undo history
   * return to what they were before it was put in, so Undo does not bring it
   * back (see `takeBackInsertion`). Otherwise `wrapped` goes where the
   * element is, in its place, as one undoable edit, with the caret after it.
   */
  takeBack: (wrapped: readonly JSONContent[]) => void;
  /** Selects the element in its line and gives the line the keyboard. */
  select: () => void;
}>;

/**
 * What the field gives the Show fields of its versions
 * (`RichTextVersionField`): their editors' extensions (single-line, with the
 * field's marks, values and history), what their toolbar offers, and how
 * they look.
 */
export type VersionFieldSupport = Readonly<{
  createExtensions: (
    hooks: Readonly<{
      /** Absent when the Show field has no insert tools. */
      onTrigger?: (editor: Editor, position: number) => void;
      placeholder: () => string;
    }>,
  ) => AnyExtension[];
  bold: boolean;
  italic: boolean;
  /** Names the emoji button; absent when the field offers no emoji. */
  emojiLabel?: string;
  /** Shown in an empty Show field unless its consumer says otherwise. */
  placeholder: string;
  containerClassName: string;
  contentClassName: string;
  /**
   * Reports what the field holds and has not reported, as the field's own
   * blur does, when focus leaves a Show field for somewhere outside the field.
   */
  flush: (next: EventTarget | null) => void;
}>;

/** What a handle acts on: the element's editor and where the element is. */
type VersionsHandleInternals = Readonly<{
  editor: Editor;
  nested: () => NestedEditing | null;
}>;

const handleInternals = new WeakMap<
  RichTextVersionsHandle,
  VersionsHandleInternals
>();

/**
 * Elements just put in by `insertVersions` in `'settings'` mode, whose
 * settings open as soon as they are drawn.
 */
const activateWhenDrawn = new WeakSet<ProseMirrorNode>();

/** Opens the settings of `node` as soon as its pill is drawn. */
export const activateOnceDrawn = (node: ProseMirrorNode) => {
  activateWhenDrawn.add(node);
};

/**
 * One version a piece of text is in: the `meta` of the set of versions it
 * belongs to, as its consumer gave it, and the version's `key`.
 */
export type RichTextVersionPlace = Readonly<{ meta: unknown; key: string }>;

type VersionPathEntry = RichTextVersionPlace & Readonly<{ label: string }>;

/**
 * The versions a version's editor sits inside, outermost first: what a nested
 * row's editor names itself by besides its own label, so that it says which
 * case it is the wording for.
 */
const VersionPathContext = createContext<readonly VersionPathEntry[]>([]);

/** Each version's editor by its element, for stepping between rows. */
const versionEditorsByElement = new WeakMap<HTMLElement, Editor>();

/** Each version's editor's place, outermost version first. */
const versionPlaces = new WeakMap<Editor, readonly RichTextVersionPlace[]>();

/**
 * The versions the text `editor` edits is in, outermost first; empty for the
 * field's own line.
 */
export const versionPlaceOf = (
  editor: Editor,
): readonly RichTextVersionPlace[] => versionPlaces.get(editor) ?? [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Something that names a node type. Whether the editor has that type, and
 * whether the node has the shape its type needs, is checked by the version's
 * editor, which knows its schema.
 */
const isTypedNode = (value: unknown): value is JSONContent =>
  isRecord(value) && typeof value.type === 'string';

/**
 * The well-formed versions in a stored or pasted value. Anything can arrive
 * there (a hand-edited document, a paste from elsewhere), so a member without
 * a text key and label and a list of content is dropped, as unreadable JSON
 * is, and a version keeps only the content that names a node type. Its
 * editor then drops a node it has no type for, or whose shape it refuses.
 */
const versionsIn = (value: unknown): RichTextVersion[] =>
  Array.isArray(value)
    ? value.flatMap((version: unknown) =>
        isRecord(version) &&
        typeof version.key === 'string' &&
        typeof version.label === 'string' &&
        Array.isArray(version.content)
          ? [
              {
                key: version.key,
                label: version.label,
                content: version.content.filter(isTypedNode),
              },
            ]
          : [],
      )
    : [];

const versionsAttributesOf = (
  attrs: Record<string, unknown>,
): RichTextVersionsAttributes => ({
  label: typeof attrs.label === 'string' ? attrs.label : '',
  ...(isPresentationalText(attrs.summary) &&
    presentationalTextValue(attrs.summary) !== '' && {
      summary: attrs.summary,
    }),
  versions: versionsIn(attrs.versions),
  ...(attrs.meta !== undefined && attrs.meta !== null && { meta: attrs.meta }),
});

// How many versions a folded element previews, and how much of each.
const PREVIEWED_VERSIONS = 3;
const PREVIEW_LENGTH = 16;

/** What a version's line reads as, with each value named. */
const previewText = (
  content: readonly JSONContent[],
  tokenLabel: (id: string) => string | undefined,
): string =>
  content
    .map((node) => {
      if (node.type === 'text') return node.text ?? '';
      if (node.type === 'hardBreak') return ' ';
      if (node.type === VERSIONS_NODE && isRecord(node.attrs)) {
        const inner = versionsAttributesOf(node.attrs);
        return presentationalTextValue(inner.summary ?? inner.label);
      }
      const id: unknown = node.attrs?.id;
      return typeof id === 'string' ? (tokenLabel(id) ?? id) : '';
    })
    .join('');

/**
 * What a folded element can show, so that its pill says more than what it
 * depends on: the first few versions that show something, each cut short,
 * and how many more there are. A version that shows nothing, or only the
 * value the pill already names, adds nothing and is left out.
 */
export const versionsPreview = (
  attributes: RichTextVersionsAttributes,
  tokenLabel: (id: string) => string | undefined = () => undefined,
): Readonly<{ shown: readonly string[]; more: number }> => {
  const named = presentationalTextValue(
    attributes.summary ?? attributes.label,
  ).trim();
  const texts = attributes.versions
    .map((version) =>
      previewText(version.content, tokenLabel).replace(/\s+/g, ' ').trim(),
    )
    .filter((text) => text !== '' && text !== named);
  const unique = [...new Set(texts)];
  return {
    shown: unique.slice(0, PREVIEWED_VERSIONS).map((text) => {
      const characters = Array.from(text);
      return characters.length > PREVIEW_LENGTH
        ? `${characters.slice(0, PREVIEW_LENGTH - 1).join('')}…`
        : text;
    }),
    more: Math.max(0, unique.length - PREVIEWED_VERSIONS),
  };
};

/**
 * Whether `doc` is one line holding a single set of versions and nothing but
 * whitespace around it: the field's whole message is that one switch.
 */
const isWholeMessageVersions = (doc: ProseMirrorNode): boolean => {
  if (doc.childCount !== 1) return false;
  const line = doc.child(0);
  let sets = 0;
  let other = false;
  line.forEach((child) => {
    if (child.type.name === VERSIONS_NODE) sets += 1;
    else if (!(child.isText && (child.text ?? '').trim() === '')) other = true;
  });
  return sets === 1 && !other;
};

/**
 * Whether a version's editor is a row the arrow keys can stop at. The rule,
 * which is the only place it is stated:
 *
 * - it is rendered, and neither it nor anything around it is `hidden`. A set
 *   folded to a pill among words keeps its editors mounted but hidden, so
 *   they are not there to step to until the pill is opened; and
 * - it is not a pure frame: a row whose own document is a single set of
 *   versions and nothing else (the test that decides what opens) holds no
 *   words, its rows are the ones to stop at.
 *
 * It is read from the row's own editor and its place in the page, never from
 * what is inside it: a hidden set inside a row says nothing about the row.
 *
 * Every row inside a set of versions listed open is one of them, and every
 * editor there steps by this one rule, at the moment of the key: a set among
 * words that has been opened is drawn in the flow of its row, so its rows are
 * visible rows holding words like any other, and the keys walk into and out
 * of it in reading order. Outside any set listed open there are no rows to
 * walk, and the arrow keys are the line's own.
 */
const isNavigableRow = (element: HTMLElement): boolean => {
  const editor = versionEditorsByElement.get(element);
  if (!editor || editor.isDestroyed) return false;
  if (element.closest('[hidden]') !== null) return false;
  return !isWholeMessageVersions(editor.state.doc);
};

/**
 * The rows the arrow keys stop at among the versions listed open that `row`
 * is one of, in the order they read: the navigable rows (see
 * `isNavigableRow`) of the outermost such element.
 */
const navigableRowsAround = (row: HTMLElement): HTMLElement[] => {
  let outermost: Element | null = row.closest('[data-always-open]');
  while (outermost?.parentElement) {
    const outer: Element | null =
      outermost.parentElement.closest('[data-always-open]');
    if (outer === null) break;
    outermost = outer;
  }
  if (outermost === null) return [];
  return [...outermost.querySelectorAll<HTMLElement>('[data-version]')].filter(
    isNavigableRow,
  );
};

/**
 * The navigable row above (-1) or below (1) `row`. None when there is no such
 * row, and none when `row` is not itself one of them: a row the arrow keys
 * do not stop at has no neighbours to step to, so the key is left alone.
 */
const rowBeside = (
  row: HTMLElement,
  delta: -1 | 1,
): HTMLElement | undefined => {
  const rows = navigableRowsAround(row);
  const at = rows.indexOf(row);
  return at === -1 ? undefined : rows[at + delta];
};

/**
 * Whether the rows listed open have one beside `row`, above (-1) or below
 * (1) it, which the arrow keys step to.
 */
export const hasVersionRowBeside = (row: HTMLElement, delta: -1 | 1) =>
  rowBeside(row, delta) !== undefined;

/** Moves the caret to the row beside `row`; false when there is none. */
const stepToVersionRow = (row: HTMLElement, delta: -1 | 1): boolean => {
  const target = rowBeside(row, delta);
  const editor = target && versionEditorsByElement.get(target);
  if (!editor || editor.isDestroyed) return false;
  editor
    .chain()
    .focus(delta === 1 ? 'start' : 'end')
    .run();
  return true;
};

/** Asks an element's view to open, from the line's keyboard handling. */
const EXPAND_EVENT = 'versions:expand';
/** Asks an element's view to fold back to its pill. */
const COLLAPSE_EVENT = 'versions:collapse';

const lineOf = (content: readonly JSONContent[]): JSONContent => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      ...(content.length > 0 && { content: [...content] }),
    },
  ],
});

const contentOf = (doc: JSONContent): JSONContent[] =>
  doc.content?.[0]?.content ?? [];

// Each version is a row of the open element's grid: its label, then its
// line. The row itself draws nothing, so the labels line up in one column.
const versionClasses = cx('contents');

// Rows line up at their tops rather than their baselines: a version's line is
// an inline block, whose baseline is its last line, and WebKit sizes a row
// aligned on that baseline as if the version were one line tall, so a version
// that wraps grew up out of the box. The label keeps the version's font for
// its own line, padded as the version's is, so its smaller words still sit on
// the baseline of the version's first line.
// In a field too narrow for the label beside a line of words, the label sits
// above its line instead (see the grid's own classes).
const versionLabelClasses = cx('py-1 select-none @max-lg/rich-text:pb-0');
// Inside another version the rows are always stacked, so the whole message
// reads as an outline: a case, then what it shows, indented under it.
const nestedVersionLabelClasses = cx('py-1 pb-0 select-none');

const versionLabelTextClasses = cx('text-xs font-semibold text-current/70');

// A version is one line, as tall as its words. Its paragraph is an inline
// block rather than inline: ProseMirror ends a paragraph that is empty, or
// that ends in a value, with a line break, and in an inline paragraph that
// break starts a second, empty line, which doubled the version's height.
// The line is at least wide enough for a value and a few words, and its
// padding and the room after its last value belong to the editor, so a click
// anywhere in the box puts the caret in the line.
// An empty version shows a muted hint that it shows nothing; the hint is
// drawn by the placeholder, never written into the version.
const versionEditorClasses = cx(
  'block min-w-48 rounded-sm bg-current/5',
  'focus-within:outline-primary focus-within:outline-2',
  '[&_.tiptap]:cursor-text [&_.tiptap]:px-2 [&_.tiptap]:py-1 [&_.tiptap]:outline-none',
  '[&_.tiptap_p]:inline-block [&_.tiptap_p]:min-w-full [&_.tiptap_p]:pe-4',
  '[&_.tiptap_p.is-editor-empty::before]:content-[attr(data-placeholder)]',
  '[&_.tiptap_p.is-editor-empty::before]:pointer-events-none',
  '[&_.tiptap_p.is-editor-empty::before]:float-start',
  '[&_.tiptap_p.is-editor-empty::before]:h-0',
  '[&_.tiptap_p.is-editor-empty::before]:font-normal',
  '[&_.tiptap_p.is-editor-empty::before]:italic',
  '[&_.tiptap_p.is-editor-empty::before]:text-current/50',
);

/**
 * One version's line, edited in place by an editor of its own. It keeps no
 * history of its own: each edit is an edit of the line around it, undone and
 * redone there, from either editor. Escape hands the caret back to the line
 * around the versions, with the versions selected.
 */
function VersionEditor({
  version,
  meta,
  onChange,
  onEscape,
  field,
}: {
  version: RichTextVersion;
  /** The `meta` of the set of versions this one belongs to. */
  meta: unknown;
  onChange: (content: JSONContent[]) => void;
  /** Absent, Escape is left to whatever is around the version. */
  onEscape?: () => void;
  /**
   * Drawn as a Show field (`RichTextVersionField`) rather than as a row: no
   * label beside it, its own name and classes, and its editor reported.
   */
  field?: Readonly<{
    accessibleName?: string;
    className: string;
    onEditor: (editor: Editor | null) => void;
  }>;
}) {
  const nested = useContext(NestedEditingContext);
  // A version's label is the interface's words, like a pill's.
  const labelLanguage = useInterfaceLanguage();
  // The content this editor last wrote into the line, to tell its own edit
  // coming back from a change made in the line, such as an undo.
  const writtenRef = useRef<readonly JSONContent[] | null>(null);
  const onChangeRef = useRef(onChange);
  const onEscapeRef = useRef(onEscape);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onEscapeRef.current = onEscape;
  });
  const intl = useAppIntl();
  const parentPath = useContext(VersionPathContext);
  const path = useMemo(
    () => [...parentPath, { meta, key: version.key, label: version.label }],
    [parentPath, meta, version.key, version.label],
  );
  // Which case this row is wording for, from the outermost down: a row inside
  // another version names both, so it is not mistaken for its namesakes.
  const labels = path.map(({ label }) => label);
  const accessibleName =
    field?.accessibleName ??
    (labels.length === 1
      ? version.label
      : intl.formatList(labels, { type: 'unit', style: 'short' }));

  const extensions = nested?.extensions;
  const schema = useMemo(
    () =>
      extensions !== undefined && extensions.length > 0
        ? getSchema(extensions)
        : undefined,
    [extensions],
  );
  // A version can arrive holding a mark the field does not offer (a link,
  // loaded into a single-line field or pasted from a multi-line one); its
  // editor keeps the words without it rather than starting empty.
  const content = useMemo(
    () =>
      schema === undefined
        ? version.content
        : readableContent(contentInSchema(version.content, schema), schema),
    [version.content, schema],
  );

  const editor = useEditor(
    {
      extensions: nested?.extensions ?? [],
      content: lineOf(content),
      editable: nested?.editable ?? false,
      editorProps: {
        attributes: {
          'role': 'textbox',
          'aria-multiline': 'false',
          'aria-label': accessibleName,
          'data-version': version.key,
        },
        handleKeyDown: (view, event) => {
          // While emoji are being suggested the keys below are the list's:
          // an arrow moves through it and Escape puts it away, where they
          // would otherwise leave the version or fold the whole element.
          if (emojiSuggestionsShowing(view)) return false;
          if (
            (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
            !event.shiftKey &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey
          ) {
            // Only from the line's first or last position, so a version that
            // wraps is still walked a line at a time.
            const { selection, doc } = view.state;
            const up = event.key === 'ArrowUp';
            const atEdge =
              selection.empty &&
              selection.head === (up ? 1 : doc.content.size - 1);
            if (atEdge && stepToVersionRow(view.dom, up ? -1 : 1)) {
              event.preventDefault();
              return true;
            }
            return false;
          }
          const escape = onEscapeRef.current;
          if (event.key !== 'Escape' || escape === undefined) return false;
          event.preventDefault();
          // Escape is spent here: a dialog around the text must not also
          // take it as a request to close.
          event.stopPropagation();
          escape();
          return true;
        },
      },
      onUpdate: ({ editor: updated }) => {
        const written = contentOf(updated.getJSON());
        writtenRef.current = written;
        onChangeRef.current(written);
      },
      onFocus: ({ editor: focused }) => {
        nested?.onFocusEditor(focused);
      },
    },
    [nested?.extensions],
  );

  // The outer document is the record: an undo there, or a value replaced by
  // the host, reaches this version through its attributes, also while the
  // caret is in it. What this editor wrote itself is already here.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (isEqual(contentOf(editor.getJSON()), content)) return;
    if (editor.isFocused && isEqual(writtenRef.current, version.content)) {
      return;
    }
    const { from } = editor.state.selection;
    writtenRef.current = null;
    editor.commands.setContent(lineOf(content), { emitUpdate: false });
    if (editor.isFocused) {
      editor.commands.setTextSelection(
        Math.min(from, editor.state.doc.content.size - 1),
      );
    }
  }, [editor, content, version.content]);

  useEffect(() => {
    editor?.setEditable(nested?.editable ?? false, false);
  }, [editor, nested?.editable]);

  useEffect(() => {
    if (!editor) return undefined;
    const element = editor.view.dom;
    versionEditorsByElement.set(element, editor);
    return () => {
      versionEditorsByElement.delete(element);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return undefined;
    versionPlaces.set(editor, path);
    return () => {
      versionPlaces.delete(editor);
    };
  }, [editor, path]);

  // A row that is only another set of versions listed open is a frame for
  // its rows, not a place to type: Tab goes on to them.
  const holdsOpenVersions = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current !== null && isWholeMessageVersions(current.state.doc),
  });
  const framesRows = holdsOpenVersions;

  useEffect(() => {
    editor?.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        attributes: {
          'role': 'textbox',
          'aria-multiline': 'false',
          'aria-label': accessibleName,
          'data-version': version.key,
          ...(framesRows && { tabindex: '-1' }),
        },
      },
    });
  }, [editor, version.key, accessibleName, framesRows]);

  const onEditor = field?.onEditor;
  useEffect(() => {
    if (onEditor === undefined) return undefined;
    onEditor(editor);
    return () => onEditor(null);
  }, [editor, onEditor]);

  if (field !== undefined) {
    return (
      <VersionPathContext.Provider value={path}>
        <EditorContent editor={editor} className={field.className} />
      </VersionPathContext.Provider>
    );
  }

  return (
    <span className={versionClasses}>
      <span
        className={cx(
          parentPath.length > 0
            ? nestedVersionLabelClasses
            : versionLabelClasses,
          'flex flex-col items-start gap-1',
        )}
      >
        <span
          aria-hidden
          {...labelLanguage}
          className={versionLabelTextClasses}
        >
          {version.label}
        </span>
      </span>
      <VersionPathContext.Provider value={path}>
        <EditorContent
          editor={editor}
          // A frame for rows draws none of the row's own box: the rows in it
          // are the boxes.
          className={cx(
            versionEditorClasses,
            framesRows &&
              'bg-transparent focus-within:outline-0 [&_.tiptap]:p-0',
            // Rows inside a version take what room there is: each level of
            // nesting has already used some of it.
            parentPath.length > 0 && 'min-w-0',
          )}
        />
      </VersionPathContext.Provider>
    </span>
  );
}

function VersionRowsView({
  node,
  editor,
  getPos,
  selected,
  updateAttributes,
}: ReactNodeViewProps) {
  const attributes = useMemo(
    () => versionsAttributesOf(node.attrs),
    [node.attrs],
  );
  // Read by a version's change, which can arrive before the next render.
  const latest = useRef(attributes);
  useLayoutEffect(() => {
    latest.current = attributes;
  });
  const nested = useContext(NestedEditingContext);
  const intl = useAppIntl();
  const active = nested?.active ?? true;
  const versionsId = useId();
  const pillLanguage = useInterfaceLanguage(
    attributes.summary ?? attributes.label,
  );
  const wrapperRef = useRef<HTMLElement>(null);
  // The versions are the whole message: nothing but whitespace is around the
  // element in its line. Followed as the line is edited, since text typed
  // beside the element makes it one in a sentence.
  const isWholeMessage = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      isWholeMessageVersions(current.state.doc),
  });
  // The versions of a message that is nothing but one set of versions stay
  // open: the field is then those versions, and a pill hiding all of its
  // words would be a field that shows nothing at rest.
  const alwaysOpen = isWholeMessage;
  const tokenLabel = nested?.tokenLabel;
  const preview = useMemo(
    () => versionsPreview(attributes, tokenLabel),
    [attributes, tokenLabel],
  );
  const insideVersion = useContext(VersionPathContext).length > 0;

  // Open while the element is selected, until Escape or leaving the field
  // folds it back to its pill; selecting it again after the caret has been
  // elsewhere, or clicking its pill, opens it again. Open, too, while the
  // caret is in one of its versions: an edit there rewrites the element in
  // the line, which can move the line's selection off it.
  const [folded, setFolded] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  // Followed as they change, while rendering. A field that is not active as
  // the element mounts folds it at once.
  const [wasSelected, setWasSelected] = useState(selected);
  const [wasActive, setWasActive] = useState(true);
  if (selected !== wasSelected) {
    setWasSelected(selected);
    if (!selected) setFolded(false);
  }
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) {
      setFolded(true);
      setFocusWithin(false);
    }
  }
  const expanded = alwaysOpen || ((selected || focusWithin) && !folded);

  useEffect(() => {
    const element = wrapperRef.current;
    if (element === null) return undefined;
    const expand = () => setFolded(false);
    const collapse = () => setFolded(true);
    element.addEventListener(EXPAND_EVENT, expand);
    element.addEventListener(COLLAPSE_EVENT, collapse);
    return () => {
      element.removeEventListener(EXPAND_EVENT, expand);
      element.removeEventListener(COLLAPSE_EVENT, collapse);
    };
  }, []);

  /** Selects the element, with the caret in the line around it. */
  const selectSelf = () => {
    const position = getPos();
    if (typeof position !== 'number') return;
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setSelection(NodeSelection.create(tr.doc, position));
        return true;
      })
      .run();
  };
  /** Folds the element and hands the caret back to the line, on its pill. */
  const foldToPill = () => {
    setFolded(true);
    selectSelf();
  };
  return (
    <NodeViewWrapper
      ref={wrapperRef}
      as="span"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the element sits inline in a line of text, where a <fieldset> cannot.
      role="group"
      aria-label={attributes.label}
      data-versions-element=""
      data-expanded={expanded || undefined}
      data-always-open={alwaysOpen || undefined}
      // Space between the pill and the words beside it. Open, the versions
      // take the whole width of the line when their rows stack, and a margin
      // would push them past its edge.
      className={expanded ? undefined : 'mx-0.5'}
    >
      {!alwaysOpen && (
        <>
          {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus, jsx-a11y/click-events-have-key-events -- an atom in the editor's line: the caret reaches it as a node selection and the editor's Enter and Space shortcuts open it (openOrEnter), so it is not a tab stop of its own. */}
          <span
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above: a <button> would be a tab stop inside the editable line.
            role="button"
            aria-expanded={expanded}
            aria-controls={versionsId}
            data-versions-pill=""
            data-selected={selected || undefined}
            {...pillLanguage}
            // Open, the element shows its versions in the pill's place.
            hidden={expanded}
            className={versionsPillClasses(
              cx('mx-0 cursor-pointer', expanded && 'hidden'),
            )}
            // Selects the element and opens it, also when it was already
            // selected and folded.
            onClick={() => {
              selectSelf();
              setFolded(false);
            }}
          >
            <VersionsPillContent
              label={attributes.summary ?? attributes.label}
            />
            {preview.shown.length > 0 && (
              // What the versions can show, so the pill says more than what
              // they depend on. In the language of the text, not the pill's.
              <span
                data-versions-preview=""
                dir="auto"
                className="text-match-parent font-normal"
              >
                {': '}
                {preview.shown.join(' · ')}
                {preview.more > 0 && ` · +${intl.formatNumber(preview.more)}`}
              </span>
            )}
          </span>
        </>
      )}
      <span
        id={versionsId}
        // Folded versions stay mounted, so their editors keep their history
        // and a value being inserted from the toolbar still has its target.
        hidden={!expanded}
        onFocus={() => setFocusWithin(true)}
        // Focus that moves on to the toolbar, or to a menu it opens, is
        // still working in this version; only the line around it, or
        // leaving the field, takes it elsewhere.
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (
            next instanceof Node &&
            editor.view.dom.contains(next) &&
            !event.currentTarget.contains(next)
          ) {
            setFocusWithin(false);
          }
        }}
        // One row for each version, its label then its line, in the order
        // the consumer gives them.
        className={cx(
          expanded ? 'inline-grid' : 'hidden',
          // A long label wraps in its column rather than pushing the lines
          // out of the field.
          'max-w-full grid-cols-[fit-content(16rem)_minmax(0,1fr)] items-start gap-x-3 gap-y-2 align-baseline',
          // The field's text area is the container. Its width, not the
          // window's, decides when the rows stack: below 32rem (a cell of a
          // table, a narrow window), where a label beside its line would
          // leave the line too little room for its words and values. Inside
          // a version they always stack, for the room each level of nesting
          // would take.
          insideVersion
            ? 'w-full grid-cols-[minmax(0,1fr)] gap-y-1'
            : '@max-lg/rich-text:w-full @max-lg/rich-text:grid-cols-[minmax(0,1fr)] @max-lg/rich-text:gap-y-1',
          'border-primary/40 bg-primary/5 rounded-sm border border-dashed',
          insideVersion ? 'px-2 py-1.5' : 'px-3 py-2',
          // With no pill to show it, the element being selected in the line
          // (what Escape in a row leaves it) is shown by its frame: whatever
          // is typed next replaces it.
          alwaysOpen && selected && 'border-primary border-solid',
        )}
      >
        {attributes.versions.map((version, index) => (
          <VersionEditor
            key={version.key}
            version={version}
            meta={node.attrs.meta}
            // A permanently open element has nothing to fold back to: Escape
            // hands the caret back to the line, with the element selected.
            onEscape={alwaysOpen ? selectSelf : foldToPill}
            onChange={(content) => {
              const current = latest.current;
              updateAttributes({
                versions: current.versions.map((existing, at) =>
                  at === index ? { ...existing, content } : existing,
                ),
              });
            }}
          />
        ))}
      </span>
    </NodeViewWrapper>
  );
}

/** The attributes of the element at `position` in `editor`, if one is there. */
const versionsAt = (
  editor: Editor,
  position: number,
): RichTextVersionsAttributes | undefined => {
  if (editor.isDestroyed) return undefined;
  const node = editor.state.doc.nodeAt(position);
  return node?.type.name === VERSIONS_NODE
    ? versionsAttributesOf(node.attrs)
    : undefined;
};

/** Rewrites the element at `position` with `change`, as one edit. */
const rewriteVersions = (
  editor: Editor,
  position: number,
  change: RichTextVersionsChange,
) => {
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  if (node?.type.name !== VERSIONS_NODE) return;
  const current = versionsAttributesOf(node.attrs);
  const kept = new Map(
    current.versions.map((version) => [version.key, version.content]),
  );
  const versions =
    change.versions?.map((version): RichTextVersion => ({
      key: version.key,
      label: version.label,
      content: version.content ?? kept.get(version.key) ?? [],
    })) ?? current.versions;
  const attrs = {
    ...node.attrs,
    ...(change.label !== undefined && { label: change.label }),
    ...(change.summary !== undefined && { summary: change.summary }),
    ...(Object.hasOwn(change, 'meta') && { meta: change.meta ?? null }),
    versions,
  };
  if (isEqual(attrs, node.attrs)) return;
  editor.view.dispatch(state.tr.setNodeMarkup(position, undefined, attrs));
};

/**
 * A handle on the element that `position` finds, while its view is drawn
 * (see `RichTextVersionsHandle`).
 */
const createVersionsHandle = ({
  editor,
  position: positionNow,
  element,
  nested,
}: Readonly<{
  editor: Editor;
  position: () => number | undefined;
  element: () => HTMLElement | null;
  nested: () => NestedEditing | null;
}>): RichTextVersionsHandle => {
  const position = () => {
    if (editor.isDestroyed) return undefined;
    const at = positionNow();
    return typeof at === 'number' && versionsAt(editor, at) !== undefined
      ? at
      : undefined;
  };
  const handle: RichTextVersionsHandle = {
    attributes: () => {
      const at = position();
      return at === undefined ? undefined : versionsAt(editor, at);
    },
    position,
    element: () => (position() === undefined ? null : element()),
    update: (change) => {
      const at = position();
      if (at === undefined || !editor.isEditable) return;
      rewriteVersions(editor, at, change);
    },
    remove: () => {
      const at = position();
      const node = at === undefined ? null : editor.state.doc.nodeAt(at);
      if (at === undefined || node === null || !editor.isEditable) return;
      const tr = editor.state.tr.delete(at, at + node.nodeSize);
      editor.view.dispatch(
        tr.setSelection(TextSelection.create(tr.doc, at)).scrollIntoView(),
      );
      editor.view.focus();
    },
    takeBack: (wrapped) => {
      const at = position();
      const node = at === undefined ? null : editor.state.doc.nodeAt(at);
      if (at === undefined || node === null || !editor.isEditable) return;
      if (takeBackInsertion(editor, at)) return;
      const { schema } = editor;
      const nodes = readableContent(
        contentInSchema(wrapped, schema),
        schema,
      ).map((each) => schema.nodeFromJSON(each));
      const tr = editor.state.tr.replaceWith(at, at + node.nodeSize, nodes);
      const after = nodes.reduce((end, each) => end + each.nodeSize, at);
      editor.view.dispatch(
        tr.setSelection(TextSelection.create(tr.doc, after)).scrollIntoView(),
      );
      editor.view.focus();
    },
    select: () => {
      const at = position();
      if (at === undefined) return;
      const { state } = editor;
      editor.view.dispatch(
        state.tr.setSelection(NodeSelection.create(state.doc, at)),
      );
      editor.view.focus();
    },
  };
  handleInternals.set(handle, { editor, nested });
  return handle;
};

/**
 * A value in an inline logic pill, drawn as the field draws values: as the
 * frame mounts, and again whenever what values are drawn as changes, at the
 * same moment as the values in the text (`redrawWithInlineValues`), once
 * the field gives its newest values. Drawing it again from a render of the
 * pill would read the values of the render before, which the field has not
 * yet replaced (an attribute that exists would be drawn as deleted).
 */
function DrawnValue({ id, editor }: { id: string; editor: Editor }) {
  const nested = useContext(NestedEditingContext);
  const spec = nested?.valueSpec;
  const tokenLabel = nested?.tokenLabel;
  const draw = useCallback(
    (frame: HTMLSpanElement | null) => {
      if (frame === null) return undefined;
      const fill = () => {
        const drawn = spec?.(id);
        if (drawn === undefined) {
          frame.textContent = tokenLabel?.(id) ?? id;
          return;
        }
        frame.replaceChildren(
          DOMSerializer.renderSpec(frame.ownerDocument, drawn).dom,
        );
      };
      fill();
      return redrawWithInlineValues(editor, fill);
    },
    [editor, id, spec, tokenLabel],
  );
  // At the size the value is drawn at anywhere else, inside logic or not.
  return (
    <span ref={draw} data-inline-logic-value={id} className="mx-0.5 inline" />
  );
}

/** What a set of versions inside a version is called in a pill. */
const nestedVersionsWords = (
  node: Readonly<{ type?: string; attrs?: unknown }>,
) =>
  node.type === VERSIONS_NODE && isRecord(node.attrs)
    ? presentationalTextValue(
        versionsAttributesOf(node.attrs).summary ??
          versionsAttributesOf(node.attrs).label,
      )
    : '';

/**
 * Inline logic (`'settings'` mode): a pill that shows the element's versions
 * and asks the consumer to open its settings when it is clicked, or when
 * Enter or Space is pressed while it is selected. It never opens in place.
 */
function InlineLogicView({ node, editor, getPos }: ReactNodeViewProps) {
  const nested = useContext(NestedEditingContext);
  // Whether the element is the line's selection, read from the editor's
  // state rather than the view's \`selected\`: selecting an element that is
  // already selected (as \`select\` does when the settings close) does not
  // draw the view again.
  const selected = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      return selection instanceof NodeSelection && selection.from === getPos();
    },
  });
  const attributes = useMemo(
    () => versionsAttributesOf(node.attrs),
    [node.attrs],
  );
  const pill = useRef<HTMLSpanElement>(null);
  const wrapperRef = useRef<HTMLElement>(null);
  // Read by the handle, which outlives a render.
  const latest = useRef({ getPos, nested });
  useLayoutEffect(() => {
    latest.current = { getPos, nested };
  });
  // The element, for the consumer's settings. It finds the element through
  // the view, so it goes dead with it (`getPos` has nothing to give then).
  const handleRef = useRef<RichTextVersionsHandle | null>(null);
  useEffect(() => {
    handleRef.current ??= createVersionsHandle({
      editor,
      position: () => latest.current.getPos(),
      element: () => pill.current,
      nested: () => latest.current.nested,
    });
  });
  const tokenLabel = nested?.tokenLabel;
  const valueWords = useCallback(
    (id: string) => tokenLabel?.(id) ?? id,
    [tokenLabel],
  );
  const previews = useMemo(
    () =>
      attributes.versions.map((version) =>
        inlineLogicVersionPreview(version.key, version.content, {
          value: valueWords,
          nested: nestedVersionsWords,
        }),
      ),
    [attributes.versions, valueWords],
  );
  // What a screen reader calls the pill: what the consumer calls the logic,
  // then every version it shows, in full, each wording once.
  const accessibleName = useMemo(() => {
    const shown = distinctReadings(
      attributes.versions.map((version) =>
        inlineLogicPreviewText(
          inlineLogicVersionPreview(
            version.key,
            version.content,
            { value: valueWords, nested: nestedVersionsWords },
            Number.POSITIVE_INFINITY,
          ),
          valueWords,
        ),
      ),
      (text) => text,
    );
    const label = attributes.label.trim();
    if (shown.length === 0) return label;
    return label === '' ? shown.join(' / ') : `${label}: ${shown.join(' / ')}`;
  }, [attributes.label, attributes.versions, valueWords]);

  const activate = () => {
    const position = getPos();
    const element = pill.current;
    const handle = handleRef.current;
    if (typeof position !== 'number' || element === null || handle === null) {
      return;
    }
    nested?.onActivate?.(node.attrs.meta as unknown, element, position, handle);
  };
  const activateRef = useRef(activate);
  useLayoutEffect(() => {
    activateRef.current = activate;
  });

  useEffect(() => {
    const element = wrapperRef.current;
    if (element === null) return undefined;
    const expand = () => activateRef.current();
    element.addEventListener(EXPAND_EVENT, expand);
    return () => element.removeEventListener(EXPAND_EVENT, expand);
  }, []);

  // Just put in by `insertVersions`: its settings open at once.
  useEffect(() => {
    if (!activateWhenDrawn.has(node)) return;
    activateWhenDrawn.delete(node);
    activateRef.current();
  }, [node]);

  return (
    <NodeViewWrapper
      ref={wrapperRef}
      as="span"
      data-versions-element=""
      data-versions-mode="settings"
    >
      {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus, jsx-a11y/click-events-have-key-events -- an atom in the editor's line: the caret reaches it as a node selection and the editor's Enter and Space shortcuts activate it (openOrEnter), so it is not a tab stop of its own. */}
      <span
        ref={pill}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above: a <button> would be a tab stop inside the editable line.
        role="button"
        aria-haspopup="dialog"
        aria-label={accessibleName}
        data-versions-pill=""
        data-selected={selected || undefined}
        className={inlineLogicPillClasses()}
        onClick={() => {
          // Selected without taking focus back from the settings that open.
          const position = getPos();
          if (typeof position === 'number' && !editor.isDestroyed) {
            editor.view.dispatch(
              editor.state.tr.setSelection(
                NodeSelection.create(editor.state.doc, position),
              ),
            );
          }
          activate();
        }}
      >
        <InlineLogicPillContent
          versions={previews}
          fallback={attributes.summary ?? attributes.label}
          renderValue={(id) => <DrawnValue id={id} editor={editor} />}
        />
      </span>
    </NodeViewWrapper>
  );
}

/** A set of versions, drawn as its field's mode says (`RichTextVersionsMode`). */
function VersionsView(props: ReactNodeViewProps) {
  const nested = useContext(NestedEditingContext);
  return nested?.mode === 'settings' ? (
    <InlineLogicView {...props} />
  ) : (
    <VersionRowsView {...props} />
  );
}

// An event in one of the versions' own editors is that editor's to handle.
const isInVersionEditor = (event: Event) =>
  event.target instanceof Element &&
  event.target.closest('[data-version]') !== null;

/** The selected element's view, when the selection is one. */
const selectedElement = (editor: Editor): HTMLElement | null => {
  const { selection } = editor.state;
  if (
    !(selection instanceof NodeSelection) ||
    selection.node.type.name !== VERSIONS_NODE
  ) {
    return null;
  }
  const dom = editor.view.nodeDOM(selection.from);
  return dom instanceof HTMLElement
    ? dom.querySelector<HTMLElement>('[data-versions-element]')
    : null;
};

// Enter or Space on a folded element opens it; on an open one, moves into its
// first version.
const openOrEnter = ({ editor }: { editor: Editor }) => {
  const element = selectedElement(editor);
  if (element === null) return false;
  if (!element.hasAttribute('data-expanded')) {
    element.dispatchEvent(new Event(EXPAND_EVENT));
    return true;
  }
  const first = element.querySelector<HTMLElement>('[role="textbox"]');
  if (first === null) return false;
  first.focus();
  return true;
};

/** Whether `element` is laid out right to left. */
const readsRightToLeft = (element: HTMLElement): boolean => {
  try {
    if (element.matches(':dir(rtl)')) return true;
  } catch {
    // A browser without `:dir()` goes by the computed direction.
  }
  return getComputedStyle(element).direction === 'rtl';
};

/**
 * In `'settings'` mode, an arrow key on a selected element moves the caret
 * off it, to the side the arrow points to (the start of the line is on the
 * right where it reads right to left). The browser's own caret, left to
 * ProseMirror, stays on an element at the start of a line.
 */
const stepOff = (editor: Editor, arrow: 'left' | 'right'): boolean => {
  const { selection, doc } = editor.state;
  if (
    !(selection instanceof NodeSelection) ||
    selection.node.type.name !== VERSIONS_NODE
  ) {
    return false;
  }
  const drawn = editor.view.nodeDOM(selection.from);
  const element =
    drawn instanceof HTMLElement
      ? drawn.querySelector<HTMLElement>('[data-versions-mode="settings"]')
      : null;
  if (element === null) return false;
  const forward = (arrow === 'right') !== readsRightToLeft(element);
  editor.view.dispatch(
    editor.state.tr.setSelection(
      TextSelection.create(doc, forward ? selection.to : selection.from),
    ),
  );
  return true;
};

/**
 * Versions of a piece of text, held in the line as one element. The caret
 * steps over it in the line around it, and it is selected, moved, copied and
 * deleted whole. It shows as a pill naming what the versions depend on, and
 * opens to show its versions while it is selected: clicked, reached with the
 * keyboard, or just inserted. Each version is edited in place in an editor of
 * its own: Enter or Space on the selected element opens it, or moves into its
 * versions once it is open, and Escape moves back out to the pill and folds
 * the element. Leaving the field folds it too.
 *
 * The versions of a message that is nothing else are shown permanently open
 * instead, one labelled
 * row each, with no pill; the arrow keys step between the rows, and Escape
 * moves out of a row to the line without hiding anything.
 */
export const VersionsNode = TiptapNode.create({
  name: VERSIONS_NODE,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (element) => element.getAttribute('aria-label') ?? '',
        renderHTML: (attributes) => ({ 'aria-label': attributes.label }),
      },
      summary: {
        default: null,
        // The text, and the language and direction of text that has its own.
        parseHTML: (element): PresentationalText | null => {
          const text = element.getAttribute('data-versions-summary');
          if (text === null) return null;
          const lang = element.getAttribute('data-versions-summary-lang');
          const dir = element.getAttribute('data-versions-summary-dir');
          if (dir === 'auto') return { text, dir };
          if (lang !== null && (dir === 'ltr' || dir === 'rtl')) {
            return { text, lang, dir };
          }
          return text;
        },
        renderHTML: (attributes) => {
          const { summary } = attributes;
          if (!isPresentationalText(summary)) return {};
          const own = presentationalTextProps(summary);
          return {
            'data-versions-summary': presentationalTextValue(summary),
            ...(own.lang !== undefined && {
              'data-versions-summary-lang': own.lang,
            }),
            ...(own.dir !== undefined && {
              'data-versions-summary-dir': own.dir,
            }),
          };
        },
      },
      meta: {
        default: null,
        parseHTML: (element) => {
          try {
            return JSON.parse(
              element.getAttribute('data-versions-meta') ?? 'null',
            ) as unknown;
          } catch {
            return null;
          }
        },
        renderHTML: (attributes) => ({
          'data-versions-meta': JSON.stringify(attributes.meta ?? null),
        }),
      },
      versions: {
        default: [],
        parseHTML: (element) => {
          try {
            const parsed: unknown = JSON.parse(
              element.getAttribute('data-versions') ?? '[]',
            );
            return versionsIn(parsed);
          } catch {
            return [];
          }
        },
        renderHTML: (attributes) => ({
          'data-versions': JSON.stringify(attributes.versions ?? []),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-versions]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { role: 'group' })];
  },

  renderText() {
    return '';
  },

  addKeyboardShortcuts() {
    return {
      Enter: openOrEnter,
      Space: openOrEnter,
      ArrowLeft: ({ editor }) => stepOff(editor, 'left'),
      ArrowRight: ({ editor }) => stepOff(editor, 'right'),
    };
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          // Folds an open element back to its pill, which stays selected.
          // Escape is spent on that, so a dialog around the text does not
          // also take it as a request to close.
          handleKeyDown: (_view, event) => {
            if (event.key !== 'Escape') return false;
            const element = selectedElement(editor);
            // Nothing to fold on an element that is always open: Escape is
            // left to whatever surrounds the text.
            if (
              element === null ||
              !element.hasAttribute('data-expanded') ||
              element.hasAttribute('data-always-open')
            ) {
              return false;
            }
            event.preventDefault();
            event.stopPropagation();
            element.dispatchEvent(new Event(COLLAPSE_EVENT));
            return true;
          },
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VersionsView, {
      as: 'span',
      stopEvent: ({ event }) => isInVersionEditor(event),
      ignoreMutation: () => true,
    });
  },
});

/** What a Show field (`RichTextVersionField`) is given. */
export type RichTextVersionFieldProps = Readonly<{
  /** The element, as its settings were given it (`onActivate`). */
  'versions': RichTextVersionsHandle;
  /** Which of its versions this field writes. */
  'versionKey': string;
  /** Names the field to a screen reader; the version's label when absent. */
  'aria-label'?: string;
  /** Shown while the version is empty; the field's own words when absent. */
  'placeholder'?: string;
  /**
   * The consumer's tools for putting things in the version, such as its
   * Attribute menu, drawn after Bold, Italic and Emoji (see
   * `RichTextInsertTools`). Typing `{` asks them for a value.
   */
  'insertTools'?: RichTextInsertTools;
}>;

/** Where a typed `{` sits in a Show field. */
type ShowFieldTrigger = Readonly<{ editor: Editor; position: number }>;

/**
 * One version of an element in `'settings'` mode, written in the consumer's
 * settings: the Show field of inline logic. A single-line rich text editor
 * with its own toolbar (Bold, Italic and Emoji as the field offers them,
 * then the consumer's `insertTools`). Its edits are edits of the field's
 * text, so undo and redo, in the Show field or in the field, step through
 * one history.
 */
export function RichTextVersionField({
  'versions': handle,
  versionKey,
  'aria-label': ariaLabel,
  placeholder,
  insertTools,
}: RichTextVersionFieldProps) {
  const internals = handleInternals.get(handle);
  const nested = internals?.nested() ?? null;
  const support = nested?.versionField;
  const attributes = useEditorState({
    editor: internals?.editor ?? null,
    selector: () => handle.attributes(),
    equalityFn: isEqual,
  });
  const version = attributes?.versions.find(({ key }) => key === versionKey);
  const [own, setOwn] = useState<Editor | null>(null);
  const [triggered, setTriggered] = useState<ShowFieldTrigger | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiItems, setEmojiItems] = useState<
    readonly RichTextEmojiMenuItem[]
  >([]);
  // Where `{` was typed, for the insert tools to open beside, kept there as
  // the Show field's text scrolls.
  const anchorRef = useRef<HTMLSpanElement>(null);
  useFollowCaret(anchorRef, triggered, placeOverCaret);
  const placeholderText = placeholder ?? support?.placeholder ?? '';
  const placeholderRef = useRef(placeholderText);
  useLayoutEffect(() => {
    placeholderRef.current = placeholderText;
  });
  const offersTrigger = insertTools !== undefined;
  // Where the keyboard goes as a menu over the Show field closes, as in the
  // field's toolbar: back to this text once something is put in, or after
  // `{` was typed here; otherwise to the menu's button.
  const { setCaretReturnsTo, handCaretBack } = useCaretHandBack();
  const onTrigger = useCallback(
    (typedIn: Editor, position: number) => {
      setTriggered({ editor: typedIn, position });
      setCaretReturnsTo(typedIn);
    },
    [setCaretReturnsTo],
  );
  const extensions = useMemo(
    () =>
      support?.createExtensions({
        ...(offersTrigger && { onTrigger }),
        placeholder: () => placeholderRef.current,
      }) ?? [],
    [support, offersTrigger, onTrigger],
  );
  const ownNested = useMemo(
    (): NestedEditing | null =>
      nested === null
        ? null
        : {
            ...nested,
            extensions,
            // The field's toolbar does not act on a Show field: it has its
            // own.
            onFocusEditor: () => undefined,
            active: true,
          },
    [nested, extensions],
  );
  // Which marks are on, and what the Show field's controls can do at its
  // caret, as `editor.can()` says of the command each runs.
  const marks = useEditorState({
    editor: own,
    selector: ({ editor: current }) => {
      const has = (name: string) =>
        current !== null &&
        !current.isDestroyed &&
        name in current.extensionManager.commands;
      return {
        bold: current?.isActive('bold') ?? false,
        italic: current?.isActive('italic') ?? false,
        canBold: has('toggleBold') && current?.can().toggleBold() === true,
        canItalic:
          has('toggleItalic') && current?.can().toggleItalic() === true,
        canText:
          current?.can().command(insertAtCaret({ type: 'text', text: ' ' })) ===
          true,
      };
    },
  });

  // The Show field's commands, for its insert tools: one object for its
  // life, acting on its editor as it is when they run.
  const latestOwn = useRef(own);
  const latestTrigger = useRef(triggered);
  useLayoutEffect(() => {
    latestOwn.current = own;
    latestTrigger.current = triggered;
  });
  const [commands] = useState((): RichTextCommands => {
    const editable = () => {
      const into = latestOwn.current;
      return into === null || into.isDestroyed || !into.isEditable
        ? null
        : into;
    };
    const insertContent = (given: JSONContent | readonly JSONContent[]) => {
      const into = editable();
      if (into === null) return;
      const typed = latestTrigger.current;
      const { doc } = into.state;
      // In place of the trigger typed, if it is still there; otherwise at
      // the caret, through the command everything put in at a caret uses.
      const range =
        typed !== null &&
        doc.textBetween(
          typed.position,
          Math.min(typed.position + INSERT_TRIGGER.length, doc.content.size),
        ) === INSERT_TRIGGER
          ? {
              from: typed.position,
              to: typed.position + INSERT_TRIGGER.length,
            }
          : undefined;
      into.chain().focus().command(insertAtCaret(given, range)).run();
      setTriggered(null);
      setCaretReturnsTo(into);
    };
    return {
      insertInlineValue: (id) =>
        insertContent({ type: 'inlineValue', attrs: { id } }),
      insertContent,
      // A Show field is one line: no blocks, and no logic of its own.
      insertFieldBlock: () => null,
      insertLogicBlock: () => null,
      insertVersions: () => null,
      removeInlineValues: (id) => {
        const into = editable();
        if (into === null) return;
        const ranges: { from: number; to: number }[] = [];
        into.state.doc.descendants((node, position) => {
          if (node.type.name === 'inlineValue' && node.attrs.id === id) {
            ranges.push({ from: position, to: position + node.nodeSize });
          }
          return true;
        });
        if (ranges.length === 0) return;
        const tr = into.state.tr;
        for (const range of ranges.toReversed())
          tr.delete(range.from, range.to);
        into.view.dispatch(tr);
        into.view.focus();
      },
      focus: () => {
        const into = latestOwn.current;
        if (into !== null && !into.isDestroyed) into.view.focus();
      },
      returnFocus: () => handCaretBack(latestOwn.current),
    };
  });

  if (
    internals === undefined ||
    support === undefined ||
    ownNested === null ||
    attributes === null ||
    attributes === undefined ||
    version === undefined
  ) {
    return null;
  }

  const editable = ownNested.editable;
  const insertState: RichTextInsertState = {
    commands,
    canInsertFieldBlocks: false,
    canInsertLogicBlocks: false,
    canInsertVersions: false,
    canInsertInline: editable && marks?.canText === true,
    trigger:
      triggered === null
        ? null
        : { anchor: anchorRef, dismiss: () => setTriggered(null) },
    versionPlace: own === null ? [] : versionPlaceOf(own),
  };
  const toggle = (mark: 'bold' | 'italic') => {
    if (own === null || own.isDestroyed) return;
    if (mark === 'bold') own.chain().focus().toggleBold().run();
    else own.chain().focus().toggleItalic().run();
  };
  const groups: readonly ToolbarGroup[] = [
    formattingToolbarGroup({
      offered: { bold: support.bold, italic: support.italic },
      active: { bold: marks?.bold ?? false, italic: marks?.italic ?? false },
      disabled: {
        bold: !editable || marks?.canBold !== true,
        italic: !editable || marks?.canItalic !== true,
      },
      toggle,
    }),
    {
      key: 'insert',
      label: 'Insert an emoji',
      items: [
        support.emojiLabel !== undefined && (
          <EmojiMenuButton
            key="emoji"
            label={support.emojiLabel}
            items={emojiItems}
            open={emojiOpen}
            disabled={!insertState.canInsertInline}
            onOpenChange={(open) => {
              if (open) {
                void loadEmoji().then((loaded) =>
                  setEmojiItems(emojiMenuItems(loaded)),
                );
                // Opened from its button, the menu hands nothing back unless
                // an emoji is picked from it.
                setCaretReturnsTo(null);
              }
              setEmojiOpen(open);
            }}
            finalFocus={commands.returnFocus}
            onPick={(item) => {
              setEmojiOpen(false);
              commands.insertContent(item.content);
            }}
          />
        ),
      ],
    },
    {
      key: 'insertTools',
      label: insertTools?.label ?? '',
      items: [
        insertTools !== undefined && (
          <ReactFragment key="insertTools">
            {insertTools.render(insertState)}
          </ReactFragment>
        ),
      ],
      named: true,
    },
  ];

  return (
    <NestedEditingContext.Provider value={ownNested}>
      <div
        className={support.containerClassName}
        data-version-field={versionKey}
        onBlur={(event) => {
          if (
            event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            return;
          }
          support.flush(event.relatedTarget);
        }}
      >
        <VersionEditor
          version={version}
          meta={attributes.meta ?? null}
          onChange={(content) => {
            const current = handle.attributes();
            if (current === undefined) return;
            handle.update({
              versions: current.versions.map((each) =>
                each.key === versionKey ? { ...each, content } : each,
              ),
            });
          }}
          field={{
            accessibleName: ariaLabel,
            className: support.contentClassName,
            onEditor: setOwn,
          }}
        />
        <EditorToolbar groups={groups} unavailable={!editable} />
        {triggered !== null && (
          // Where `{` was typed, for the insert tools to open beside.
          <span
            ref={anchorRef}
            aria-hidden
            className="pointer-events-none fixed w-0"
          />
        )}
      </div>
    </NestedEditingContext.Provider>
  );
}
