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
import {
  type EditorState,
  NodeSelection,
  TextSelection,
} from '@tiptap/pm/state';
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
import { Smile } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useFocusWithin } from '../../../hooks/useFocusWithin';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import {
  isPresentationalText,
  type PresentationalText,
  presentationalTextProps,
  presentationalTextValue,
} from '../../../PresentationalText';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../Tooltip';
import { afterEffects } from './afterEffects';
import { insertAtCaret } from './allowedHere';
import { AtCaret } from './AtCaret';
import {
  EditorToolbar,
  type FormattingMark,
  MarkButton,
  type ToolbarContents,
} from './EditorToolbar';
import { emojiMenuItems, loadEmoji } from './emojiMenu';
import type { RichTextEmojiMenuItem } from './EmojiMenuList';
import { EmojiMenuPopover } from './EmojiMenuPopover';
import { contentInSchema, readableContent } from './fitToSchema';
import { type CaretAt, placeOverCaret, useFollowCaret } from './followCaret';
import { useInlineSelected } from './inlineFocus';
import {
  placedInlineValue,
  redrawWithInlineValues,
  refreshInlineValueDataIn,
} from './inlineValueNode';
import {
  dispatchRemoval,
  type RemovalFocus,
  takeBackInsertion,
} from './insertionTakeBack';
import { InsertList, InsertMenu, TypedInsertMenu } from './InsertMenu';
import {
  INSERT_TRIGGER,
  type RichTextCommands,
  type RichTextInsertAbility,
  type RichTextInsertState,
  type RichTextInsertTools,
} from './insertTools';
import { updateNodeAttributes } from './keepNodeSelected';
import { documentFor, replaceDocument } from './replaceDifference';
import {
  type TypedSuggestionHooks,
  useTypedInsertCommand,
} from './typedSuggestions';
import { useCaretHandBack } from './useCaretHandBack';
import { VERSIONS_NODE } from './versionsNodeName';
import {
  ConditionalTextPillContent,
  conditionalTextPillClasses,
  conditionalTextPreviewText,
  conditionalTextVersionPreview,
  type ConditionalTextVersionPreview,
  shownVersions,
} from './versionsPill';
import {
  type RichTextVersionsSettings,
  VersionsSettingsContext,
  VersionsSettingsShelf,
} from './versionsSettings';
import {
  openVersionsSettings,
  versionsSettingsPlace,
} from './versionsSettingsPlace';

const messages = defineMessages({
  nothing: {
    id: 'frescoUi.richTextEditor.versionShowsNothing',
    defaultMessage: 'nothing',
    description:
      'Stands for a case of conditional text that has no words, among the words of its other cases, in the element that shows the conditional text in a sentence (“friend / nothing”) and in its tooltip (“Otherwise: nothing”).',
  },
  caseWithWords: {
    id: 'frescoUi.richTextEditor.versionWithWords',
    defaultMessage: '{label}: {words}',
    description:
      'One line of the tooltip of conditional text. label is the case, such as “If Age is at least 18” or “Otherwise”. words is what the participant sees in that case.',
  },
});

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
  /** What a value is called, for the words of an element's pill. */
  tokenLabel?: (id: string) => string | undefined;
  /** Asks the consumer to open an element's settings. */
  onActivate?: RichTextVersionsActivate;
  /**
   * How a value is drawn (`RichTextInlineValues.spec`), for the pill of an
   * element, which shows its versions' values.
   */
  valueSpec?: (id: string) => DOMOutputSpec | undefined;
  /** What the field gives a version's Show field (`RichTextVersionField`). */
  versionField?: VersionFieldSupport;
  /** What each version is called in the pill's tooltip. */
  caseLabel?: RichTextVersionsOptions['caseLabel'];
}>;

export const NestedEditingContext = createContext<NestedEditing | null>(null);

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

/**
 * How a field holds versions (`versions` of `RichTextEditorField`): conditional
 * text. Each set of versions is a pill that shows its versions; clicking
 * it, or Enter or Space while it is selected, calls `onActivate` for the
 * consumer to open its settings, where each version is written in a Show
 * field (`RichTextVersionField`).
 */
export type RichTextVersionsOptions = Readonly<{
  /**
   * Asks for the element's settings, which the consumer then gives as
   * `settings`.
   */
  onActivate: RichTextVersionsActivate;
  /**
   * The settings that are open, outermost first: none, those of one element,
   * or those of an element and of one inside one of its versions. They are
   * drawn in the page, under the line that contains their element. They are
   * open for as long as the element is selected, and `onClose` then says
   * that they have closed.
   */
  settings: readonly RichTextVersionsSettings[];
  /**
   * What the version `key` of the element with `meta` is called in the
   * tooltip of its pill, where that says more than the version's `label`.
   */
  caseLabel?: (meta: unknown, key: string) => PresentationalText | undefined;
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
  /** The same for as long as the element is drawn, and no other element's. */
  id: string;
  /**
   * The element's attributes now: the same object until they change. What is
   * drawn from them reads them with `useSyncExternalStore` and `subscribe`,
   * as the handle itself never changes.
   */
  attributes: () => RichTextVersionsAttributes | undefined;
  /**
   * Calls `listener` whenever the text changes, until the returned
   * function is called.
   */
  subscribe: (listener: () => void) => () => void;
  /** Where the element is in its editor's document now. */
  position: () => number | undefined;
  /** The element's pill as drawn now. */
  element: () => HTMLElement | null;
  /** Whether its settings are open, which they are only while it is selected. */
  settingsOpen: () => boolean;
  /** Whether it is inside one of the versions of the element `outer`. */
  isInside: (outer: RichTextVersionsHandle) => boolean;
  /** Changes the element, as one undoable edit. */
  update: (change: RichTextVersionsChange) => void;
  /** Deletes the element, as one undoable edit, with the caret where it was. */
  remove: () => void;
  /**
   * Takes back an element just put in around `wrapped` (a line's inline
   * content, the words that it wrapped), as if it had never been: when
   * nothing outside it has changed since, Undo takes it back, with any change
   * made in it, so the document is what it was before the element was put in
   * and Undo does not bring it back, though Redo can (see
   * `takeBackInsertion`). Otherwise `wrapped` goes where the
   * element is, in its place, as one undoable edit, with the caret after it.
   * The keyboard goes back into the text unless `focus` is false
   * (`RemovalFocus`).
   */
  takeBack: (wrapped: readonly JSONContent[], options?: RemovalFocus) => void;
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
      /** Drives the Insert menu opened by typing `/`. */
      insertCommand: TypedSuggestionHooks;
      placeholder: () => string;
    }>,
  ) => AnyExtension[];
  bold: boolean;
  italic: boolean;
  /**
   * The words of the Insert menu's Emoji item, and the name of the menu of
   * emoji that it opens; absent when the field offers no emoji.
   */
  emoji?: Readonly<{ label: string; description: string; menuLabel: string }>;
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

/** The element that each version's editor is a version of. */
const elementsOfEditors = new WeakMap<Editor, RichTextVersionsHandle>();

/**
 * One version a piece of text is in: the `meta` of the set of versions it
 * belongs to, as its consumer gave it, and the version's `key`.
 */
export type RichTextVersionPlace = Readonly<{ meta: unknown; key: string }>;

type VersionPathEntry = RichTextVersionPlace & Readonly<{ label: string }>;

/**
 * The versions a version's editor sits inside, outermost first: what a nested
 * version's editor names itself by besides its own label, so that it says
 * which case it is the wording for.
 */
const VersionPathContext = createContext<readonly VersionPathEntry[]>([]);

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

/** Asks an element's view to open its settings, from the line's keyboard. */
const EXPAND_EVENT = 'versions:expand';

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

/**
 * One version's line, written in its Show field (`RichTextVersionField`) by
 * an editor of its own. It keeps no history of its own: each edit is an edit
 * of the line around it, undone and redone there, from either editor.
 */
function VersionEditor({
  version,
  meta,
  onChange,
  field,
}: {
  version: RichTextVersion;
  /** The `meta` of the set of versions this one belongs to. */
  meta: unknown;
  onChange: (content: JSONContent[]) => void;
  /** The Show field's own name and classes, and where its editor is reported. */
  field: Readonly<{
    accessibleName?: string;
    className: string;
    onEditor: (editor: Editor | null) => void;
  }>;
}) {
  const nested = useContext(NestedEditingContext);
  // The content this editor last wrote into the line, to tell its own edit
  // coming back from a change made in the line, such as an undo.
  const writtenRef = useRef<readonly JSONContent[] | null>(null);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  const intl = useAppIntl();
  const parentPath = useContext(VersionPathContext);
  const path = useMemo(
    () => [...parentPath, { meta, key: version.key, label: version.label }],
    [parentPath, meta, version.key, version.label],
  );
  // Which case this version is wording for, from the outermost down: a
  // version inside another names both, so it is not mistaken for its
  // namesakes.
  const labels = path.map(({ label }) => label);
  const accessibleName =
    field.accessibleName ??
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
    if (!editor) return undefined;
    return afterEffects(() => {
      if (editor.isDestroyed) return;
      if (isEqual(contentOf(editor.getJSON()), content)) return;
      if (editor.isFocused && isEqual(writtenRef.current, version.content)) {
        return;
      }
      writtenRef.current = null;
      // Only what differs is replaced (`replaceDocument`), so the caret stays
      // where the change does not reach it.
      const tr = replaceDocument(
        editor.state.tr,
        documentFor(editor, lineOf(content)),
      );
      if (tr.docChanged) {
        editor.view.dispatch(tr.setMeta('preventUpdate', true));
      }
    });
  }, [editor, content, version.content]);

  useEffect(() => {
    editor?.setEditable(nested?.editable ?? false, false);
  }, [editor, nested?.editable]);

  useEffect(() => {
    if (!editor) return undefined;
    versionPlaces.set(editor, path);
    return () => {
      versionPlaces.delete(editor);
    };
  }, [editor, path]);

  useEffect(() => {
    editor?.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        attributes: {
          'role': 'textbox',
          'aria-multiline': 'false',
          'aria-label': accessibleName,
          'data-version': version.key,
        },
      },
    });
  }, [editor, version.key, accessibleName]);

  const { onEditor } = field;
  useEffect(() => {
    onEditor(editor);
    return () => onEditor(null);
  }, [editor, onEditor]);

  return (
    <VersionPathContext.Provider value={path}>
      <EditorContent editor={editor} className={field.className} />
    </VersionPathContext.Provider>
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
  // The element stays selected while its settings change it.
  updateNodeAttributes(editor, position, attrs);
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
  id,
}: Readonly<{
  editor: Editor;
  id: string;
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
  let read: Readonly<{
    attrs: ProseMirrorNode['attrs'];
    attributes: RichTextVersionsAttributes;
  }> | null = null;
  const handle: RichTextVersionsHandle = {
    id,
    attributes: () => {
      const at = position();
      const node = at === undefined ? null : editor.state.doc.nodeAt(at);
      if (node === null) return undefined;
      if (read?.attrs !== node.attrs) {
        read = {
          attrs: node.attrs,
          attributes: versionsAttributesOf(node.attrs),
        };
      }
      return read.attributes;
    },
    subscribe: (listener) => {
      editor.on('transaction', listener);
      return () => {
        editor.off('transaction', listener);
      };
    },
    position,
    element: () => (position() === undefined ? null : element()),
    settingsOpen: () => {
      const at = position();
      return at !== undefined && versionsSettingsPlace(editor) === at;
    },
    isInside: (outer) => {
      const around = elementsOfEditors.get(editor);
      return (
        around !== undefined && (around === outer || around.isInside(outer))
      );
    },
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
    takeBack: (wrapped, { focus = true } = {}) => {
      const at = position();
      const node = at === undefined ? null : editor.state.doc.nodeAt(at);
      if (at === undefined || node === null || !editor.isEditable) return;
      if (takeBackInsertion(editor, at, { focus })) return;
      const { schema } = editor;
      const nodes = readableContent(
        contentInSchema(wrapped, schema),
        schema,
      ).map((each) => schema.nodeFromJSON(each));
      const tr = editor.state.tr.replaceWith(at, at + node.nodeSize, nodes);
      const after = nodes.reduce((end, each) => end + each.nodeSize, at);
      dispatchRemoval(editor, tr, TextSelection.create(tr.doc, after), {
        focus,
      });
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
 * The open settings of the elements in `editor`'s own text, which the field
 * that `editor` writes draws.
 */
export const settingsIn = (
  editor: Editor,
  settings: readonly RichTextVersionsSettings[],
): readonly RichTextVersionsSettings[] =>
  settings.filter(
    ({ handle }) => handleInternals.get(handle)?.editor === editor,
  );

/**
 * A value in a conditional text pill, drawn as the field draws values: as the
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
    <span
      ref={draw}
      data-conditional-text-value={id}
      className="mx-0.5 inline"
    />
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

/** The words of one case in the tooltip, or what stands for none. */
function CaseWords({
  editor,
  preview,
}: Readonly<{ editor: Editor; preview: ConditionalTextVersionPreview }>) {
  const intl = useAppIntl();
  if (preview.parts.length === 0) {
    return (
      <span className="italic opacity-75">
        {intl.formatMessage(messages.nothing)}
      </span>
    );
  }
  return (
    <span>
      {preview.parts.map((part, at) =>
        part.kind === 'value' ? (
          // oxlint-disable-next-line react/no-array-index-key -- the parts of one line, drawn afresh as it changes
          <DrawnValue key={at} id={part.id} editor={editor} />
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- the parts of one line, drawn afresh as it changes
          <span key={at}>{part.text}</span>
        ),
      )}
      {preview.cut && '…'}
    </span>
  );
}

/**
 * What the tooltip of a pill says: each case on a line of its own, with the
 * words that it shows. A component of its own, so that the cases are named
 * only while the tooltip is open.
 */
function CaseLines({
  editor,
  attributes,
  previews,
}: Readonly<{
  editor: Editor;
  attributes: RichTextVersionsAttributes;
  previews: readonly ConditionalTextVersionPreview[];
}>) {
  const intl = useAppIntl();
  const caseLabel = useContext(NestedEditingContext)?.caseLabel;
  return (
    <ul className="flex flex-col gap-1">
      {previews.map((preview, index) => {
        const label =
          caseLabel?.(attributes.meta, preview.key) ??
          attributes.versions[index]?.label ??
          '';
        return (
          <li key={preview.key}>
            {intl.formatMessage(messages.caseWithWords, {
              label: (
                <span
                  key="label"
                  {...presentationalTextProps(label)}
                  className="font-bold"
                >
                  {presentationalTextValue(label)}
                </span>
              ),
              words: (
                <CaseWords key="words" editor={editor} preview={preview} />
              ),
            })}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Conditional text: a pill that shows the element's versions, and each case with
 * its words in a tooltip. It asks the consumer to open its settings when it
 * is clicked, or when Enter or Space is pressed while it is selected.
 */
function ConditionalTextView({ node, editor, getPos }: ReactNodeViewProps) {
  const intl = useAppIntl();
  const interfaceWords = useInterfaceLanguage();
  const id = useId();
  const nested = useContext(NestedEditingContext);
  // Whether the element is the line's selection, and whether its settings are
  // open, read from the editor's state rather than the view's `selected`:
  // selecting an element that is already selected (as `select` does when the
  // settings close) does not draw the view again.
  const { selected, open } = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      const position = getPos();
      return {
        selected:
          selection instanceof NodeSelection && selection.from === position,
        open:
          position !== undefined && versionsSettingsPlace(current) === position,
      };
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
  useLayoutEffect(() => {
    handleRef.current ??= createVersionsHandle({
      editor,
      id,
      position: () => latest.current.getPos(),
      element: () => pill.current,
      nested: () => latest.current.nested,
    });
  });
  const tokenLabel = nested?.tokenLabel;
  const valueWords = useCallback(
    (valueId: string) => tokenLabel?.(valueId) ?? valueId,
    [tokenLabel],
  );
  const previews = useMemo(
    () =>
      attributes.versions.map((version) =>
        conditionalTextVersionPreview(version.key, version.content, {
          value: valueWords,
          nested: nestedVersionsWords,
        }),
      ),
    [attributes.versions, valueWords],
  );
  // What a screen reader calls the pill: what the consumer calls the logic,
  // then every version it shows, in full, as the pill lists them.
  const nothing = intl.formatMessage(messages.nothing);
  const accessibleName = useMemo(() => {
    const shown = shownVersions(
      attributes.versions.map((version) =>
        conditionalTextPreviewText(
          conditionalTextVersionPreview(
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
    const words = shown.map((text) => text || nothing).join(' / ');
    return label === '' ? words : `${label}: ${words}`;
  }, [attributes.label, attributes.versions, nothing, valueWords]);

  // Asks the consumer for the settings, whose place in the page is there.
  const askForSettings = () => {
    const position = getPos();
    const element = pill.current;
    const handle = handleRef.current;
    if (position === undefined || element === null || handle === null) return;
    nested?.onActivate?.(node.attrs.meta as unknown, element, position, handle);
  };
  const activate = () => {
    const position = getPos();
    if (position === undefined) return;
    openVersionsSettings(editor, position);
    askForSettings();
  };
  const activateRef = useRef(activate);
  useLayoutEffect(() => {
    activateRef.current = activate;
  });

  // Drawn with its settings already open: it was just put in
  // (`RichTextCommands.insertVersions`), which opens them before there is a
  // view to give the consumer. The document is not changed from here.
  const drawnOpen = useRef(() => {
    if (handleRef.current?.settingsOpen() === true) askForSettings();
  });
  useLayoutEffect(() => {
    drawnOpen.current();
  }, []);

  useLayoutEffect(() => {
    const element = wrapperRef.current;
    if (element === null) return undefined;
    const expand = () => activateRef.current();
    element.addEventListener(EXPAND_EVENT, expand);
    return () => element.removeEventListener(EXPAND_EVENT, expand);
  }, []);

  return (
    <NodeViewWrapper
      ref={wrapperRef}
      as="span"
      data-versions-element=""
      data-versions-mode="settings"
      // In place of TipTap's own `normal`: the pill's words wrap where it
      // sets them to (`ConditionalTextPillContent`), and never straight after
      // its last run of words, so a character that touches the pill's end
      // stays on a line with it (`TouchingText`).
      style={{ whiteSpace: 'nowrap' }}
    >
      {/* The settings show what each case shows, while they are open. */}
      <Tooltip disabled={open}>
        <TooltipTrigger
          render={
            /* oxlint-disable-next-line jsx-a11y/interactive-supports-focus, jsx-a11y/click-events-have-key-events -- an atom in the editor's line: the caret reaches it as a node selection and the editor's Enter and Space shortcuts activate it (openSelected), so it is not a tab stop of its own. */
            <span
              ref={pill}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above: a <button> would be a tab stop inside the editable line.
              role="button"
              aria-expanded={open}
              aria-label={accessibleName}
              data-versions-pill=""
              data-selected={selected || undefined}
              data-settings-open={open || undefined}
              className={conditionalTextPillClasses()}
              onClick={activate}
            />
          }
        >
          <ConditionalTextPillContent
            versions={previews}
            fallback={attributes.summary ?? attributes.label}
            nothing={nothing}
            renderValue={(valueId) => (
              <DrawnValue id={valueId} editor={editor} />
            )}
          />
        </TooltipTrigger>
        <TooltipContent {...interfaceWords} className="max-w-md">
          <CaseLines
            editor={editor}
            attributes={attributes}
            previews={previews}
          />
        </TooltipContent>
      </Tooltip>
    </NodeViewWrapper>
  );
}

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

// Enter or Space on a selected element opens its settings.
const openSelected = ({ editor }: { editor: Editor }) => {
  const element = selectedElement(editor);
  if (element === null) return false;
  element.dispatchEvent(new Event(EXPAND_EVENT));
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
 * An arrow key on a selected element moves the caret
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
 * Versions of a piece of text, held in the line as one element: conditional
 * text. The caret steps over it in the line around it, and it is selected,
 * moved, copied and deleted whole. It shows as a pill that shows its
 * versions. Clicking it, or Enter or Space while it is selected, asks the
 * consumer to open its settings (`RichTextVersionsOptions.onActivate`), where
 * each version is written in a Show field (`RichTextVersionField`).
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
      Enter: openSelected,
      Space: openSelected,
      ArrowLeft: ({ editor }) => stepOff(editor, 'left'),
      ArrowRight: ({ editor }) => stepOff(editor, 'right'),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ConditionalTextView, {
      as: 'span',
      // The pill's clicks and keys are the line's: ProseMirror selects it,
      // and its shortcuts open its settings.
      stopEvent: () => false,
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
   * The consumer's tools for putting things in the version, such as its list
   * of attributes (see `RichTextInsertTools`).
   */
  'insertTools'?: RichTextInsertTools;
}>;

/** The list open over a Show field: the emoji menu, or the consumer's. */
type ShowFieldList = Readonly<{
  menu: 'emoji' | 'list';
  /** Where in the text it was asked for; null from the toolbar. */
  at: CaretAt | null;
  /** What was typed to open it, which an insertion replaces. */
  typed: string;
}>;

/**
 * One version of an element, written in the consumer's
 * settings: the Show field of conditional text. A single-line rich text editor
 * with its own tools at the end of the line (Bold and Italic as the field
 * offers them, and the Insert menu, which has the consumer's `insertTools`
 * and emoji). Its edits are edits of the field's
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
  const openSettings = useContext(VersionsSettingsContext);
  const support = nested?.versionField;
  const attributes = useEditorState({
    editor: internals?.editor ?? null,
    selector: () => handle.attributes(),
    equalityFn: isEqual,
  });
  const version = attributes?.versions.find(({ key }) => key === versionKey);
  const [own, setOwn] = useState<Editor | null>(null);
  const onEditor = useCallback(
    (editor: Editor | null) => {
      if (editor !== null) elementsOfEditors.set(editor, handle);
      setOwn(editor);
    },
    [handle],
  );
  // The Show field has the focus ring as the field does (see
  // `editorContainerOwnVariants`).
  const { focusWithin, onFocus, onBlur } = useFocusWithin();
  const inlineSelected = useInlineSelected(own);
  const [openList, setOpenList] = useState<ShowFieldList | null>(null);
  const openedAt = openList?.at ?? null;
  const {
    command: typedCommand,
    close: closeTypedCommand,
    hooks: insertCommand,
    onKeys: onInsertCommandKeys,
  } = useTypedInsertCommand();
  const insertButtonRef = useRef<HTMLButtonElement>(null);
  const [emojiItems, setEmojiItems] = useState<
    readonly RichTextEmojiMenuItem[]
  >([]);
  // Where `{` or `/` was typed, for a list to open beside, kept there as the
  // Show field's text scrolls.
  const anchorRef = useRef<HTMLSpanElement>(null);
  useFollowCaret(anchorRef, openedAt, placeOverCaret);
  const placeholderText = placeholder ?? support?.placeholder ?? '';
  const placeholderRef = useRef(placeholderText);
  useLayoutEffect(() => {
    placeholderRef.current = placeholderText;
  });
  const offersTrigger = insertTools?.list !== undefined;
  // Where the keyboard goes as a menu over the Show field closes, as in the
  // field's toolbar: back to this text once something is put in, or after
  // `{` was typed here; otherwise to the menu's button.
  const { setCaretReturnsTo, handCaretBack } = useCaretHandBack();
  const onTrigger = useCallback(
    (typedIn: Editor, position: number) => {
      setOpenList({
        menu: 'list',
        at: { editor: typedIn, position },
        typed: INSERT_TRIGGER,
      });
      setCaretReturnsTo(typedIn);
    },
    [setCaretReturnsTo],
  );
  const extensions = useMemo(
    () =>
      support?.createExtensions({
        ...(offersTrigger && { onTrigger }),
        insertCommand,
        placeholder: () => placeholderRef.current,
      }) ?? [],
    [support, offersTrigger, onTrigger, insertCommand],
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
          },
    [nested, extensions],
  );
  // Which marks are on, and what the Show field's controls can do at its
  // caret, as `editor.can()` says of the command each runs. Read from `own`
  // and not from the snapshot, which still has no editor when the Show
  // field's is first reported and until something changes in it.
  const marks = useEditorState({
    editor: own,
    selector: () => {
      const has = (name: string) =>
        own !== null &&
        !own.isDestroyed &&
        name in own.extensionManager.commands;
      return {
        bold: own?.isActive('bold') ?? false,
        italic: own?.isActive('italic') ?? false,
        canBold: has('toggleBold') && own?.can().toggleBold() === true,
        canItalic: has('toggleItalic') && own?.can().toggleItalic() === true,
        canText:
          own?.can().command(insertAtCaret({ type: 'text', text: ' ' })) ===
          true,
      };
    },
  });

  // The Show field's commands, for its insert tools: one object for its
  // life, acting on its editor as it is when they run.
  const latestOwn = useRef(own);
  const latestList = useRef(openList);
  useLayoutEffect(() => {
    latestOwn.current = own;
    latestList.current = openList;
  });
  const [commands] = useState((): RichTextCommands => {
    const editable = () => {
      const into = latestOwn.current;
      return into === null || into.isDestroyed || !into.isEditable
        ? null
        : into;
    };
    const insertContent = (
      given: JSONContent | readonly JSONContent[],
    ): Readonly<{ into: Editor; before: EditorState }> | null => {
      const into = editable();
      if (into === null) return null;
      const opened = latestList.current;
      const position = opened?.at?.position;
      const typed = opened?.typed ?? '';
      const { doc } = into.state;
      // In place of the trigger typed, if it is still there; otherwise at
      // the caret, through the command everything put in at a caret uses.
      const range =
        position !== undefined &&
        typed !== '' &&
        doc.textBetween(
          position,
          Math.min(position + typed.length, doc.content.size),
        ) === typed
          ? { from: position, to: position + typed.length }
          : undefined;
      const before = into.state;
      into.chain().focus().command(insertAtCaret(given, range)).run();
      setOpenList(null);
      setCaretReturnsTo(into);
      return { into, before };
    };
    return {
      insertInlineValue: (id, inserting = {}) => {
        const inserted = insertContent({
          type: 'inlineValue',
          attrs: {
            id,
            ...(inserting.data !== undefined && { data: inserting.data }),
          },
        });
        if (inserted !== null) {
          placedInlineValue(inserted.into, inserted.before, id, inserting);
        }
      },
      insertContent: (given) => {
        insertContent(given);
      },
      // A Show field is one line: no blocks, and no logic of its own.
      insertFieldBlock: () => null,
      insertConditionalSection: () => null,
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
      refreshInlineValueData: (refresh) => {
        const into = editable();
        if (into !== null) refreshInlineValueDataIn(into, refresh);
      },
      focus: () => {
        const into = latestOwn.current;
        if (into !== null && !into.isDestroyed) into.view.focus();
      },
      returnFocus: () =>
        handCaretBack(latestOwn.current) && insertButtonRef.current,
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
  const openListAt = (menu: ShowFieldList['menu'], at: CaretAt | null) => {
    // Opened from the toolbar, the list hands nothing back unless something
    // is picked from it.
    setCaretReturnsTo(at === null ? null : at.editor);
    setOpenList({ menu, at, typed: '' });
  };
  const closeList = () => setOpenList(null);
  const listAnchor = openedAt === null ? insertButtonRef : anchorRef;
  const insertAbility: RichTextInsertAbility = {
    commands,
    canInsertFieldBlocks: false,
    canInsertConditionalSections: false,
    canInsertVersions: false,
    canInsertInline: editable && marks?.canText === true,
    versionPlace: own === null ? [] : versionPlaceOf(own),
    openList: (at) => openListAt('list', at),
  };
  const insertState: RichTextInsertState = {
    ...insertAbility,
    list:
      openList?.menu === 'list' && editable
        ? { anchor: listAnchor, dismiss: closeList }
        : null,
  };
  const toggle = (mark: FormattingMark) => {
    if (own === null || own.isDestroyed) return;
    if (mark === 'bold') own.chain().focus().toggleBold().run();
    else own.chain().focus().toggleItalic().run();
  };
  const openEmojiMenu = (at: CaretAt | null) => {
    void loadEmoji().then((loaded) => setEmojiItems(emojiMenuItems(loaded)));
    openListAt('emoji', at);
  };
  const insertContents = {
    items: [
      ...(insertTools?.items(insertAbility) ?? []),
      ...(support.emoji === undefined
        ? []
        : [
            {
              key: 'emoji',
              group: 'symbol' as const,
              place: 'sentence' as const,
              icon: <Smile />,
              label: support.emoji.label,
              description: support.emoji.description,
              typed: ':',
              disabled: !insertState.canInsertInline,
              onSelect: openEmojiMenu,
            },
          ]),
    ],
    caretPlace: 'other' as const,
  };
  const toolbar: ToolbarContents = {
    start: [
      {
        key: 'format',
        label: 'Format',
        items: [
          support.bold && (
            <MarkButton
              key="bold"
              mark="bold"
              active={marks?.bold ?? false}
              disabled={!editable || marks?.canBold !== true}
              onToggle={toggle}
            />
          ),
          support.italic && (
            <MarkButton
              key="italic"
              mark="italic"
              active={marks?.italic ?? false}
              disabled={!editable || marks?.canItalic !== true}
              onToggle={toggle}
            />
          ),
        ],
      },
      {
        key: 'insert',
        label: 'Insert',
        items: [
          insertContents.items.length > 0 && (
            <InsertMenu
              key="insertMenu"
              contents={insertContents}
              look="icon"
              buttonRef={insertButtonRef}
              fieldUnavailable={!editable}
            />
          ),
        ],
      },
    ],
    end: [],
  };

  return (
    <NestedEditingContext.Provider value={ownNested}>
      <div
        className={support.containerClassName}
        data-version-field={versionKey}
        // Which element the version is one of, where one is inside another.
        data-version-of={handle.id}
        data-working={(editable && focusWithin) || undefined}
        data-focused-part={
          editable && focusWithin && inlineSelected ? 'inline' : undefined
        }
        onFocus={onFocus}
        onBlur={(event) => {
          onBlur(event);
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
            onEditor,
          }}
        />
        <EditorToolbar
          layout="inline"
          full={toolbar}
          fieldLabel={ariaLabel ?? version.label}
          unavailable={!editable}
        />
        {support.emoji !== undefined && (
          <EmojiMenuPopover
            label={support.emoji.menuLabel}
            items={emojiItems}
            open={openList?.menu === 'emoji' && editable}
            onOpenChange={(open) => {
              if (!open) closeList();
            }}
            anchor={listAnchor}
            finalFocus={commands.returnFocus}
            onPick={(item) => {
              closeList();
              commands.insertContent(item.content);
            }}
          />
        )}
        <InsertList draw={insertTools?.list} insert={insertState} />
        {typedCommand !== null && editable && (
          <TypedInsertMenu
            command={typedCommand}
            contents={insertContents}
            onClose={closeTypedCommand}
            onKeys={onInsertCommandKeys}
          />
        )}
        {openedAt !== null && (
          // For what opens in the text to be placed beside.
          <AtCaret>
            {' '}
            <span
              ref={anchorRef}
              aria-hidden
              className="pointer-events-none fixed w-0"
            />
          </AtCaret>
        )}
        {own !== null &&
          settingsIn(own, openSettings).map((settings) => (
            <VersionsSettingsShelf
              key={settings.handle.id}
              editor={own}
              singleLine
              settings={settings}
            />
          ))}
      </div>
    </NestedEditingContext.Provider>
  );
}
