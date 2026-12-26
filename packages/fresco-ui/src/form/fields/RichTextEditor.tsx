'use client';

import {
  type AnyExtension,
  type Command,
  type Editor,
  Extension,
  findParentNode,
  getSchema,
  InputRule,
  isList,
  Node as TiptapNode,
} from '@tiptap/core';
import { BulletList } from '@tiptap/extension-bullet-list';
import { Heading } from '@tiptap/extension-heading';
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { OrderedList } from '@tiptap/extension-ordered-list';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Placeholder } from '@tiptap/extension-placeholder';
import { GapCursor } from '@tiptap/pm/gapcursor';
import {
  closeHistory,
  isHistoryTransaction,
  redoDepth,
  undoDepth,
} from '@tiptap/pm/history';
import {
  type DOMOutputSpec,
  Fragment,
  type Node as ProseMirrorNode,
} from '@tiptap/pm/model';
import {
  AllSelection,
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  type SelectionBookmark,
  type Transaction,
} from '@tiptap/pm/state';
import { Step, StepMap, StepResult } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  EditorContent,
  type JSONContent,
  useEditor,
  useEditorState,
} from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { isEqual } from 'es-toolkit';
import {
  Check,
  Image,
  Link,
  Minus,
  Redo,
  Smile,
  Trash2,
  Undo,
  Video,
  Volume2,
} from 'lucide-react';
import {
  Fragment as ReactFragment,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { Button } from '../../Button';
import { useFocusWithin } from '../../hooks/useFocusWithin';
import Surface from '../../layout/Surface';
import { LINK_ADDRESS_PATTERN, linkAddress } from '../../linkAddress';
import { MenuScrollArea } from '../../MenuScrollArea';
import { Popover, PopoverContent, PopoverTrigger } from '../../Popover';
import {
  controlVariants,
  inputControlVariants,
  interactiveStateVariants,
  multilineContentVariants,
  stateVariants,
} from '../../styles/controlVariants';
import { useEnclosingHeadingLevel } from '../../typography/EnclosingHeadingLevel';
import { headingVariants } from '../../typography/Heading';
import { paragraphVariants } from '../../typography/Paragraph';
import { listVariants } from '../../typography/UnorderedList';
import { cva, cx } from '../../utils/cva';
import type { CreateFormFieldProps } from '../Field/types';
import { textEntryDirection } from '../textEntryDirection';
import { getInputState } from '../utils/getInputState';
import InputField from './InputField';
import { afterEffects } from './richText/afterEffects';
import {
  ContentAtCaret,
  insertAtCaret,
  insertBlockCommand,
  lineAtGap,
  MarksOnLine,
  onScratch,
  placeBlocks,
  placeInline,
  selectedBlockAt,
  setLines,
  toggleLinesHeading,
  toggleListWhereItFits,
} from './richText/allowedHere';
import {
  AssetBlockFieldContext,
  assetBlockInsertion,
  AssetBlockNode,
  type RichTextAssetBlockAttributes,
  type RichTextAssetBlockContent,
  type RichTextAssetBlockKind,
  type RichTextAssetBlocks,
  type RichTextAssetBlockViewProps,
} from './richText/assetBlockNode';
import { AtCaret } from './richText/AtCaret';
import {
  BlockFrameLayer,
  BlockFramesContext,
  createBlockFrameStore,
} from './richText/blockFrames';
import { caretPlaceOf } from './richText/caretPlace';
import { ClearOfToolbar } from './richText/clearOfToolbar';
import { createConditionalSectionNodes } from './richText/conditionalSectionExtension';
import {
  insertConditionalSection,
  conditionalSectionInsertion,
  type ConditionalSectionsSource,
  type RichTextConditionalSections,
} from './richText/conditionalSectionNode';
import { ConditionalSectionsContext } from './richText/conditionalSectionsContext';
import {
  EditorToolbar,
  type FormattingMark,
  MarkButton,
  ToolbarButton,
  type ToolbarContents,
  type ToolbarLook,
} from './richText/EditorToolbar';
import {
  type EmojiSuggestion,
  emojiMenuItems,
  loadEmoji,
  suggestEmoji,
  typedEmojiName,
} from './richText/emojiMenu';
import type { RichTextEmojiMenuItem } from './richText/EmojiMenuList';
import { EmojiMenuPopover } from './richText/EmojiMenuPopover';
import {
  createFieldBlockNodes,
  fieldBlockInsertion,
  type FieldBlocksSource,
  FieldBlocksContext,
  insertFieldBlock as insertFieldBlockInto,
  setFieldBlocksWriting,
  type RichTextFieldBlocks,
  type RichTextFieldBlockText,
} from './richText/fieldBlockNode';
import { documentInSchema } from './richText/fitToSchema';
import {
  type CaretAt,
  placeListAtCaret,
  placeOverCaret,
  useFollowCaret,
} from './richText/followCaret';
import { GapCaret } from './richText/gapCaret';
import { useInlineSelected } from './richText/inlineFocus';
import {
  createInlineValueNode,
  INLINE_VALUE_NODE,
  type InlineValuesSource,
  placedInlineValue,
  redrawInlineValues,
  refreshInlineValueDataIn,
  type RichTextInlineValues,
} from './richText/inlineValueNode';
import {
  asOwnUndoStep,
  elementRemovedSince,
  recordInsertion,
  removalMark,
} from './richText/insertionTakeBack';
import {
  InsertList,
  InsertMenu,
  matchInsertItems,
  TypedInsertMenu,
} from './richText/InsertMenu';
import {
  INSERT_TRIGGER,
  type RichTextCommands,
  type RichTextInsertAbility,
  type RichTextInsertItem,
  type RichTextInsertState,
  type RichTextInsertTools,
  type RichTextVersionsInsert,
} from './richText/insertTools';
import { type ListKind, ListMenu } from './richText/ListMenu';
import { MoreMenu } from './richText/MoreMenu';
import {
  asOneLine,
  oneLineContentOf,
  oneLineDocumentOf,
} from './richText/oneLine';
import { documentFor, replaceDocument } from './richText/replaceDifference';
import { revealInserted } from './richText/revealInserted';
import {
  blockKeyDescription,
  DocumentBlocks,
  SECTION_GROUP,
} from './richText/sectionBlocks';
import { shownSelection } from './richText/shownSelection';
import { type HeadingLevel, TextStyleMenu } from './richText/TextStyleMenu';
import { toolbarMessages } from './richText/toolbarMessages';
import { TouchingText } from './richText/touchingText';
import {
  createTypedSuggestions,
  typedInsertCommand,
  type TypedSuggestionHooks,
  useTypedInsertCommand,
} from './richText/typedSuggestions';
import { useCaretHandBack } from './richText/useCaretHandBack';
import {
  NestedEditingContext,
  type RichTextVersionsActivate,
  type RichTextVersionsOptions,
  settingsIn,
  type VersionFieldSupport,
  VersionsNode,
  versionPlaceOf,
} from './richText/versionsNode';
import { VERSIONS_NODE } from './richText/versionsNodeName';
import {
  VERSIONS_SETTINGS,
  VersionsSettingsContext,
  VersionsSettingsShelf,
} from './richText/versionsSettings';
import {
  openVersionsSettings,
  VersionsSettingsPlace,
} from './richText/versionsSettingsPlace';

const messages = defineMessages({
  emojiMenu: {
    id: 'frescoUi.richTextEditor.emojiMenu',
    defaultMessage: 'Insert emoji',
    description:
      'Accessible name of the searchable menu of emoji that the Emoji item of the rich text editor’s Insert menu opens.',
  },
  emoji: {
    id: 'frescoUi.richTextEditor.emoji',
    defaultMessage: 'Emoji',
    description:
      'Item of the rich text editor’s Insert menu, which opens a searchable menu of emoji.',
  },
  emojiDescription: {
    id: 'frescoUi.richTextEditor.emojiDescription',
    defaultMessage:
      'Add an emoji to the text, such as a smiley face in a welcome message.',
    description:
      'What “Emoji” does, under its name in the rich text editor’s Insert menu.',
  },
  horizontalLine: {
    id: 'frescoUi.richTextEditor.horizontalLine',
    defaultMessage: 'Horizontal line',
    description:
      'Item of the rich text editor’s Insert menu, which adds a line across the page between two paragraphs.',
  },
  horizontalLineDescription: {
    id: 'frescoUi.richTextEditor.horizontalLineDescription',
    defaultMessage: 'Draw a line across the page, such as between two topics.',
    description:
      'What “Horizontal line” does, under its name in the rich text editor’s Insert menu.',
  },
  image: {
    id: 'frescoUi.richTextEditor.image',
    defaultMessage: 'Image',
    description: 'Item of the rich text editor’s Insert menu.',
  },
  imageDescription: {
    id: 'frescoUi.richTextEditor.imageDescription',
    defaultMessage:
      'Show a picture, such as a diagram that helps to explain the instructions.',
    description:
      'What “Image” does, under its name in the rich text editor’s Insert menu.',
  },
  audio: {
    id: 'frescoUi.richTextEditor.audio',
    defaultMessage: 'Audio',
    description:
      'Item of the rich text editor’s Insert menu, which adds a sound recording.',
  },
  audioDescription: {
    id: 'frescoUi.richTextEditor.audioDescription',
    defaultMessage:
      'Add a sound recording, such as the instructions read aloud.',
    description:
      'What “Audio” does, under its name in the rich text editor’s Insert menu.',
  },
  video: {
    id: 'frescoUi.richTextEditor.video',
    defaultMessage: 'Video',
    description: 'Item of the rich text editor’s Insert menu.',
  },
  videoDescription: {
    id: 'frescoUi.richTextEditor.videoDescription',
    defaultMessage: 'Show a video, such as a demonstration of a task.',
    description:
      'What “Video” does, under its name in the rich text editor’s Insert menu.',
  },
  emptyVersion: {
    id: 'frescoUi.richTextEditor.emptyVersion',
    defaultMessage: 'Shows nothing',
    description:
      'Muted hint shown inside an empty case of conditional text, such as the case for a participant’s name that is not known. An empty case is allowed: nothing is shown in its place when it applies. The hint is not part of the text.',
  },
  linkUrlLabel: {
    id: 'frescoUi.richTextEditor.linkUrlLabel',
    defaultMessage: 'Link URL',
    description: 'Label of the URL input in the link popover.',
  },
  linkUrlPlaceholder: {
    id: 'frescoUi.richTextEditor.linkUrlPlaceholder',
    defaultMessage: 'https://example.com',
    description:
      'Example URL shown as the placeholder of the link popover input.',
  },
  removeLinkShort: {
    id: 'frescoUi.richTextEditor.removeLinkShort',
    defaultMessage: 'Remove',
    description: 'Visible label of the link popover button removing the link.',
  },
  applyLinkShort: {
    id: 'frescoUi.richTextEditor.applyLinkShort',
    defaultMessage: 'Apply',
    description: 'Visible label of the link popover button applying the link.',
  },
});

// Get the classes from the typography components
const paragraphClasses = paragraphVariants();
const h1Classes = headingVariants({ level: 'h1' });
const h2Classes = headingVariants({ level: 'h2' });
const h3Classes = headingVariants({ level: 'h3' });
const h4Classes = headingVariants({ level: 'h4' });

/**
 * A document that is one paragraph and cannot become two.
 *
 * `singleLine` is a promise about the VALUE — one line of text — and the
 * schema is the only place that promise can be kept. Enforcing it on the way
 * out instead leaves the editor free to hold a document the single-line form
 * cannot express, and whatever serialises it then has to invent a join for the
 * paragraphs it was never meant to see. Architect's markdown adapter joined
 * them with a space, so a field whose emptied first paragraph the caret had
 * just left saved "Never met" as " Never met".
 */
const SingleLineDocument = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'paragraph',
});

/**
 * A document whose blocks can include sections: a form's fields and conditional
 * sections, which stand among the document's own blocks but never inside a
 * list item, a heading or a paragraph.
 */
const SectionDocument = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: `(block | ${SECTION_GROUP})+`,
});

export type {
  RichTextInlineValues,
  RichTextFieldBlocks,
  RichTextConditionalSections,
};
export type {
  InlineValueLeaving,
  InlineValueMenuRequest,
  InlineValuePart,
  InlineValueSlot,
  InlineValueSlotEntry,
  RichTextInlineValueContent,
  RichTextInlineValueHandle,
  RichTextInlineValueSlots,
} from './richText/inlineValueNode';
export { INLINE_VALUE_NODE };
export type {
  RichTextFieldBlockAttributes,
  RichTextFieldBlockContent,
  RichTextFieldBlockInsertEvent,
  RichTextFieldBlockText,
  RichTextFieldBlockViewProps,
} from './richText/fieldBlockNode';
export {
  FIELD_BLOCK_NODE,
  FIELD_HINT_NODE,
  FIELD_LABEL_NODE,
} from './richText/fieldBlockNode';
export type {
  RichTextConditionalSectionActions,
  RichTextConditionalSectionContent,
  RichTextConditionalSectionFieldScope,
  RichTextConditionalSectionViewProps,
  RichTextConditionalSectionCase,
  RichTextConditionalSectionCaseChange,
  RichTextConditionalSectionCaseContent,
  RichTextConditionalSectionCaseLabelProps,
  RichTextConditionalSectionCaseSettingsProps,
} from './richText/conditionalSectionNode';
export {
  CONDITIONAL_SECTION_NODE,
  CONDITIONAL_SECTION_CASE_NODE,
} from './richText/conditionalSectionNode';
export { useLeavingConditionalSection } from './richText/conditionalSectionOpen';
export { ConditionalSectionSettingsRow } from './richText/conditionalSectionSettings';
export type {
  RichTextCommands,
  RichTextInsertAbility,
  RichTextInsertItem,
  RichTextInsertState,
  RichTextInsertTools,
} from './richText/insertTools';
/**
 * On the field while a list is open at the caret: the Insert menu opened by
 * `/`, or the emoji suggested for a name. The list takes Enter, Tab, Escape
 * and the up and down arrows from the text, so a host that gives those keys
 * a use of its own leaves them alone while this is here.
 */
export const RICH_TEXT_CARET_LIST = 'data-caret-list';

export { INSERT_TRIGGER } from './richText/insertTools';
export type {
  RichTextAssetBlockAttributes,
  RichTextAssetBlockContent,
  RichTextAssetBlockKind,
  RichTextAssetBlocks,
  RichTextAssetBlockViewProps,
};
export {
  assetBlockControlsProps,
  assetBlockFileProps,
  AssetBlockResizeHandle,
} from './richText/assetBlockNode';
export {
  blockActionProps,
  blockBoxProps,
  BlockTab,
  RICH_TEXT_COVERED_TOP,
  useBlockShowsChrome,
} from './richText/blockFrames';
export { BlockShelf, BlockShelfRoot } from './richText/blockShelf';
export { firstSettingsControlIn } from './richText/settingsControls';
export type {
  BlockShelfChange,
  BlockShelfTakeOut,
} from './richText/blockShelf';
export {
  BlockDeleteButton,
  BlockSettingsButton,
} from './richText/blockButtons';

// The Insert menu's items for putting in a file, one for each kind of file.
const ASSET_BLOCK_ITEMS = [
  {
    kind: 'image',
    message: messages.image,
    description: messages.imageDescription,
    Icon: Image,
  },
  {
    kind: 'audio',
    message: messages.audio,
    description: messages.audioDescription,
    Icon: Volume2,
  },
  {
    kind: 'video',
    message: messages.video,
    description: messages.videoDescription,
    Icon: Video,
  },
] as const;
export type {
  RichTextVersion,
  RichTextVersionFieldProps,
  RichTextVersionPlace,
  RichTextVersionsActivate,
  RichTextVersionsAttributes,
  RichTextVersionsChange,
  RichTextVersionsHandle,
  RichTextVersionsOptions,
} from './richText/versionsNode';
export type {
  RichTextInlineValueInsert,
  RichTextVersionsInsert,
} from './richText/insertTools';
export { RichTextVersionField } from './richText/versionsNode';
export type { RichTextVersionsSettings } from './richText/versionsSettings';
export { VERSIONS_NODE, VERSIONS_SETTINGS };
export { useInlineSettingsOpen } from './richText/inlineFocus';
export { LogicIcon } from './richText/LogicIcon';
export {
  ConditionalTextNothing,
  ConditionalTextPillMark,
  conditionalTextPillLookClasses,
  ConditionalTextPillSeparator,
  ConditionalTextTogetherRun,
  ConditionalSectionIcon,
  shownVersions,
} from './richText/versionsPill';

const NO_SETTINGS: RichTextVersionsOptions['settings'] = [];

const swallowKeystroke = () => true;

/** The ref of a list's highlighted option, for a list too long for its room. */
const scrollOptionIntoView = (option: HTMLElement | null) => {
  option?.scrollIntoView({ block: 'nearest' });
};

/** The element a node at `position` is drawn as, for anchoring to. */
const elementAt = (into: Editor, position: number | null) => {
  if (position === null) return null;
  const element = into.view.nodeDOM(position);
  return element instanceof HTMLElement ? element : null;
};

/**
 * Enter in a one-line document is swallowed rather than left to fail:
 * `splitBlock` cannot make a second paragraph in `SingleLineDocument`, but
 * ProseMirror then falls through to inserting a hard break instead, which
 * puts the line break back inside the one paragraph. A keystroke that does
 * nothing at all is what "one line" means.
 *
 * Pasted and dropped content is flattened rather than clipped, as it is
 * wherever a line can hold nothing beside it (see `ContentAtCaret`): a
 * researcher pasting two lines of a question meant both, so the lines are
 * joined with spaces.
 */
const SingleLineInput = Extension.create({
  name: 'singleLineInput',

  addKeyboardShortcuts() {
    return {
      'Enter': swallowKeystroke,
      'Shift-Enter': swallowKeystroke,
      'Mod-Enter': swallowKeystroke,
    };
  },
});

// Markdown's `- ` and `1. ` make a list where the list buttons can: a
// heading becomes a paragraph to be wrapped, as `toggleListWhereItFits`
// makes it. The rule then wraps the line where it stands, or does nothing.
const listInputRules = (rules: readonly InputRule[]): InputRule[] =>
  rules.map(
    (rule) =>
      new InputRule({
        find: rule.find,
        handler: (props) => {
          const { state, range } = props;
          const $start = state.doc.resolve(range.from);
          const paragraph = state.schema.nodes.paragraph;
          if (
            paragraph !== undefined &&
            $start.parent.type.name === 'heading' &&
            $start
              .node(-1)
              .canReplaceWith(
                $start.index(-1),
                $start.indexAfter(-1),
                paragraph,
              )
          ) {
            state.tr.setNodeMarkup($start.before(), paragraph);
          }
          return rule.handler(props);
        },
        undoable: rule.undoable,
      }),
  );

type ExtensionOptions = {
  headingLevels: HeadingLevel[];
  /**
   * The level of the heading the field sits under, or 0 at the top of a page.
   * The text's own headings are its reader's outline, not the page's: an `h1`
   * in a field under a section's `h3` is a level-4 heading of the page, and
   * read as level 1 it would jump the outline back to the top and then skip
   * two levels at the next section. So each keeps its tag, which is how it
   * looks, and states its place below the enclosing heading as `aria-level`.
   */
  enclosingHeadingDepth: number;
  /**
   * Whether the text can be bold, and italic: the schema has the mark, so its
   * keyboard shortcut and typing shortcut work, only where the toolbar
   * offers its button (`ToolbarOptions.bold`, `ToolbarOptions.italic`).
   */
  enableBold: boolean;
  enableItalic: boolean;
  enableBulletList: boolean;
  enableOrderedList: boolean;
  enableLinks: boolean;
  enableThematicBreak: boolean;
  singleLine: boolean;
  /**
   * The placeholder of `editor`, read each time it is drawn, so that new
   * words for it need no new editor. Absent when the field has none.
   */
  placeholder?: (editor: Editor) => string;
  /** Where the field's inline values come from, when it holds any. */
  inlineValues?: InlineValuesSource;
  /** Where the field's form fields come from, when it holds any. */
  fieldBlocks?: FieldBlocksSource;
  /** Whether those fields' blocks contain their text (`RichTextFieldBlocks.text`). */
  fieldBlockText?: RichTextFieldBlockText;
  /** Where the field's conditional sections come from, when it holds any. */
  conditionalSections?: ConditionalSectionsSource;
  /** Whether the text can hold files as blocks (see `AssetBlockNode`). */
  assetBlocks?: boolean;
  /** The interface's language, which a placeholder is written in. */
  interfaceLang: string;
  versions: boolean;
  /** Typing this character asks the insert tools for a value. */
  trigger?: string;
  /** Told when the trigger is typed, and where it now sits. */
  onTrigger: (editor: Editor, position: number) => void;
  /** Drives the emoji suggested as a name is typed; absent, none are. */
  emojiSuggestions?: TypedSuggestionHooks;
  /** Drives the Insert menu opened by typing `/`; absent, none is. */
  insertCommand?: TypedSuggestionHooks;
  /**
   * For a version's own editor: the history its edits belong to, the field's.
   * The version keeps none of its own, and its undo and redo keys act on the
   * field's, so an edit in a version is undone like any other.
   */
  history?: SharedHistory;
  /** Shows the placeholder while the editor cannot be edited, too. */
  placeholderWhenReadOnly?: boolean;
};

/** Undo and redo in an editor that keeps the history for another. */
type SharedHistory = Readonly<{
  undo: () => boolean;
  redo: () => boolean;
}>;

/**
 * The field editor's history, for the editors of its versions. It is built
 * before there is a field editor — a version's extensions are made during
 * render — so it is told which editor that is once the field has one, and
 * steps whichever editor it was last given.
 */
class FieldEditorHistory implements SharedHistory {
  private field: Editor | null = null;

  attach(field: Editor | null) {
    this.field = field;
  }

  readonly undo = () => this.step('undo');

  readonly redo = () => this.step('redo');

  private step(step: 'undo' | 'redo') {
    const field = this.field;
    if (field === null || field.isDestroyed) return false;
    const done = field.commands[step]();
    // A step that takes away the version the caret was in hands the caret
    // to the line, once the version's editor has gone.
    setTimeout(() => {
      const active = document.activeElement;
      if (field.isDestroyed) return;
      if (active === null || active === document.body) {
        field.commands.focus();
      }
    }, 0);
    return done;
  }
}

/**
 * A value that a field's text goes with but that is kept outside its
 * document, such as the conditions that the text's logic tests, as the host
 * reads and writes it (`RichTextOutsideHistory`).
 */
export type RichTextOutsideValue = Readonly<{
  /**
   * The value as it is now, read before and after each change
   * (`RichTextOutsideHistory.change`): what a step of the history puts back,
   * and what it makes again. A write must be read at once.
   */
  read: () => unknown;
  /**
   * Writes `to`, as Undo or Redo takes a change back or makes it again: the
   * step's change from `from` to `to`, which a host whose value others also
   * change can write as that change alone.
   */
  write: (to: unknown, from: unknown) => void;
  /**
   * Read as the field's editor is created, as `historyStart` is: the value
   * that the history starts from and the value now, where they differ. The
   * first Undo then puts back `from` with the document that `historyStart`
   * gives, in one step. Undefined where the value has nothing to take back.
   */
  historyStart?: () => Readonly<{ from: unknown; to: unknown }> | undefined;
}>;

/**
 * One change to a value kept outside the editor's document, as a step of the
 * document's history: it leaves the document as it is, and its inverse is
 * the change back. Undone or redone, it is written by the
 * `RichTextOutsideHistory` that made it.
 */
class OutsideChangeStep extends Step {
  readonly history: RichTextOutsideHistory;
  readonly from: unknown;
  readonly to: unknown;

  constructor(history: RichTextOutsideHistory, from: unknown, to: unknown) {
    super();
    this.history = history;
    this.from = from;
    this.to = to;
  }

  apply(doc: ProseMirrorNode) {
    return StepResult.ok(doc);
  }

  getMap() {
    return StepMap.empty;
  }

  invert() {
    return new OutsideChangeStep(this.history, this.to, this.from);
  }

  map() {
    return this;
  }

  // Never written out: the history is kept only while the editor is open.
  toJSON() {
    return { stepType: 'outsideChange' };
  }
}

/** Marks the transaction that records outside changes as they are made. */
const OUTSIDE_CHANGE_RECORDED = 'outsideChangeRecorded';

/** Whether `tr` changes only values kept outside the document. */
const isOutsideChangeOnly = (tr: Transaction) =>
  tr.steps.length > 0 &&
  tr.steps.every((step) => step instanceof OutsideChangeStep);

/**
 * Makes each change to a value kept outside a field's document, made from
 * within the field, one step of the field's undo history, as an edit of its
 * text is: Undo in the field's toolbar or by its keys takes it back, and Redo
 * makes it again. The host makes one for the value, gives it to one field as
 * its `outsideHistory`, and makes each change to the value through `change`.
 *
 * A change made in the same event as an edit of the document (logic put in
 * with its new condition, say) is the same step as that edit, whichever was
 * made first. A change made while the field has no editor is made, with no
 * history to keep it.
 */
export class RichTextOutsideHistory {
  private editor: Editor | null = null;
  // The changes of this event, recorded together once it is over.
  private pending: { from: unknown; to: unknown }[] = [];
  // Whether the document has been edited in this event.
  private editedInEvent = false;
  private readonly value: RichTextOutsideValue;

  constructor(value: RichTextOutsideValue) {
    this.value = value;
  }

  /** The field's editor, which keeps the history. */
  attach(editor: Editor) {
    this.editor = editor;
  }

  /** The field's editor has gone, unless another took its place. */
  detach(editor: Editor) {
    if (this.editor === editor) this.editor = null;
  }

  /**
   * Runs `write`, which changes the value, and makes the change one step of
   * the history: the value as it was read before `write` and as it is read
   * after it. A write that leaves the value as it was is no step.
   */
  change(write: () => void) {
    const from = this.value.read();
    write();
    const to = this.value.read();
    if (isEqual(from, to)) return;
    if (this.editor === null || this.editor.isDestroyed) return;
    if (this.pending.length === 0) queueMicrotask(() => this.record());
    this.pending.push({ from, to });
  }

  /** The change from the history's start to the value now, if any. */
  startChange() {
    return this.value.historyStart?.();
  }

  /** The step that makes `change`, for a transaction of the history. */
  step(change: Readonly<{ from: unknown; to: unknown }>) {
    return new OutsideChangeStep(this, change.from, change.to);
  }

  /**
   * Told of each transaction of the field's editor: one that Undo or Redo
   * made writes the value that its outside changes leave, and an edit of the
   * document notes that this event edited it.
   */
  noteTransaction(tr: Transaction) {
    if (isHistoryTransaction(tr)) {
      this.editedInEvent = false;
      const written = tr.steps.filter(
        (step): step is OutsideChangeStep =>
          step instanceof OutsideChangeStep && step.history === this,
      );
      for (const step of written) this.value.write(step.to, step.from);
      return;
    }
    if (
      !tr.docChanged ||
      tr.getMeta('addToHistory') === false ||
      tr.getMeta(OUTSIDE_CHANGE_RECORDED) === true
    ) {
      return;
    }
    if (!this.editedInEvent) {
      this.editedInEvent = true;
      // An event's work, and the promises it starts, are done before the
      // next task.
      setTimeout(() => {
        this.editedInEvent = false;
      }, 0);
    }
  }

  private record() {
    const changes = this.pending;
    this.pending = [];
    const editor = this.editor;
    const [first] = changes;
    const last = changes.at(-1);
    if (
      editor === null ||
      editor.isDestroyed ||
      first === undefined ||
      last === undefined
    ) {
      return;
    }
    const tr = editor.state.tr
      .step(this.step({ from: first.from, to: last.to }))
      .setMeta(OUTSIDE_CHANGE_RECORDED, true)
      .setMeta('preventUpdate', true)
      .setMeta(NOT_PLACED, true);
    // The history adds a transaction that another appended to the step that
    // other transaction is in: so a change made in the same event as an
    // edit of the document is one step with it. Any other change is a step
    // of its own.
    if (this.editedInEvent) tr.setMeta('appendedTransaction', tr);
    else closeHistory(tr);
    editor.view.dispatch(tr);
  }
}

/** Hands the undo and redo keys to the editor that keeps the history. */
const createSharedHistoryKeys = (history: SharedHistory) =>
  Extension.create({
    name: 'sharedHistoryKeys',
    addKeyboardShortcuts() {
      return {
        'Mod-z': () => history.undo(),
        'Shift-Mod-z': () => history.redo(),
        'Mod-y': () => history.redo(),
      };
    },
  });

/**
 * Tells the insert tools when their trigger character is typed. The
 * character is typed as usual, so dismissing the tools keeps it; inserting
 * something replaces it.
 */
const createInsertTrigger = (
  trigger: string,
  onTrigger: (editor: Editor, position: number) => void,
) =>
  Extension.create({
    name: 'insertTrigger',
    addProseMirrorPlugins() {
      const { editor } = this;
      return [
        new Plugin({
          key: new PluginKey('insertTrigger'),
          props: {
            handleTextInput: (_view, from, _to, text) => {
              if (text !== trigger) return false;
              // After the character is in: what is inserted next replaces
              // it.
              queueMicrotask(() => onTrigger(editor, from));
              return false;
            },
          },
        }),
      ];
    },
  });

/**
 * The placeholder that `editor`'s field gives it now (`data-placeholder`
 * among its attributes), which the editor's options take on as the field
 * draws again, or nothing.
 */
const placeholderOf = (editor: Editor): string => {
  const { attributes } = editor.options.editorProps;
  const text =
    typeof attributes === 'object' ? attributes['data-placeholder'] : undefined;
  return text ?? '';
};

// Factory function to create custom extensions with typography classes
const PLACEHOLDER_LANGUAGE = new PluginKey('placeholderLanguage');

/**
 * The placeholder is the interface's words, drawn by the empty paragraph it
 * stands in for (`data-placeholder`, through `::before`), in a field whose
 * region is in the language of the text being written. While the text is
 * empty, the paragraph says the interface's language, so the placeholder is
 * read and set as that language; the first letter typed ends it, and what is
 * typed is in the region's. Its direction is its own (`unicode-bidi:
 * plaintext` on the placeholder), so the caret stays where the text starts.
 */
const createPlaceholderLanguage = (
  lang: string,
  placeholder: (editor: Editor) => string,
) =>
  Extension.create({
    name: 'placeholderLanguage',
    addProseMirrorPlugins() {
      const { editor } = this;
      return [
        new Plugin({
          key: PLACEHOLDER_LANGUAGE,
          props: {
            decorations: ({ doc }) => {
              const only = doc.firstChild;
              if (
                doc.childCount !== 1 ||
                only === null ||
                only.type.name !== 'paragraph' ||
                only.content.size !== 0 ||
                placeholder(editor) === ''
              ) {
                return DecorationSet.empty;
              }
              return DecorationSet.create(doc, [
                Decoration.node(0, only.nodeSize, { lang }),
              ]);
            },
          },
        }),
      ];
    },
  });

/**
 * A key acts on the selection the page shows, even when the page selected
 * the text a moment before the key was pressed.
 *
 * ProseMirror hears of a selection that the page made (rather than one it
 * made itself) from the browser's `selectionchange` event, which the browser
 * queues as an ordinary task. Chrome can handle a key that arrives while it
 * draws a frame before that task runs, and ProseMirror then applies the key
 * to the selection it had before. A test driver, a screen reader or a script
 * that selects the whole text and presses Delete deleted nothing: the key
 * acted on the caret. Before any handler reads the selection for a key, this
 * reads the page's selection (`shownSelection`) and, where it is not the
 * editor's own, selects it in the editor. When the browser's queued event
 * runs, ProseMirror finds the page showing the editor's selection. Keys of a
 * composition are left alone, as ProseMirror leaves them.
 */
const ReadSelectionBeforeKeys = Extension.create({
  name: 'readSelectionBeforeKeys',
  // Before every other handler of a key, so that none of them reads the old
  // selection.
  priority: 10_000,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('readSelectionBeforeKeys'),
        props: {
          handleDOMEvents: {
            keydown: (view, event) => {
              if (
                view.composing ||
                event.isComposing ||
                event.keyCode === 229
              ) {
                return false;
              }
              const shown = shownSelection(view);
              if (shown !== null && !shown.eq(view.state.selection)) {
                view.dispatch(view.state.tr.setSelection(shown));
              }
              // ProseMirror goes on to handle the key itself.
              return false;
            },
          },
        },
      }),
    ];
  },
});

/**
 * The keyboard's Undo and Redo change the text only while the keyboard is in
 * it.
 *
 * Chrome keeps one Undo history for the whole page. Undo pressed in a
 * control that has nothing of its own to undo (the search box of a list over
 * the text, a button in a block's settings) is sent to the element that was
 * edited last, as a `beforeinput` event whose `inputType` is
 * `historyUndo` or `historyRedo`, and the editor's history then takes a step
 * behind the list or settings. That step can take out the very element they
 * act on, and they stay open for an element that is no longer there. Such an
 * event is refused here, before the history's own handler reads it, so that
 * the keyboard's Undo and Redo act on the text only from the text. The
 * toolbar's buttons act on it from anywhere. A list or
 * settings that is to answer the keys itself does so before the event
 * reaches the editor (see the attribute list of a new field).
 */
const HistoryKeysFromTheText = Extension.create({
  name: 'historyKeysFromTheText',
  // Before the history's handler of the same event.
  priority: 10_000,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('historyKeysFromTheText'),
        props: {
          handleDOMEvents: {
            beforeinput: (view, event) => {
              if (
                event.inputType !== 'historyUndo' &&
                event.inputType !== 'historyRedo'
              ) {
                return false;
              }
              const active = view.dom.ownerDocument.activeElement;
              if (active !== null && view.dom.contains(active)) return false;
              event.preventDefault();
              return true;
            },
          },
        },
      }),
    ];
  },
});

/**
 * The command that puts a rule in at the caret, where a block can stand
 * there (see `placeBlocks`), with the caret on the line after it: the
 * toolbar's button and `setHorizontalRule` alike. `placed` is told where the
 * rule went, which the toolbar scrolls to the middle of the page.
 */
const ruleInsertion = (placed?: (position: number) => void): Command =>
  insertBlockCommand(
    (schema) => schema.nodes[HorizontalRule.name]?.create() ?? null,
    'after',
    placed === undefined ? undefined : (_tr, position) => placed(position),
  );

/**
 * Where the list that a list button has just made, from the lines that were
 * selected, starts: the list itself, where each of its items is one of
 * those lines, or else (where they joined a list next to them) the first
 * item they made.
 */
const madeListAt = (editor: Editor): number | undefined => {
  const { selection } = editor.state;
  const list = findParentNode((node) =>
    isList(node.type.name, editor.extensionManager.extensions),
  )(selection);
  if (list === undefined) return undefined;
  const { $from, $to } = selection;
  if ($from.depth <= list.depth) return list.pos;
  const whole =
    $to.depth > list.depth &&
    $to.start(list.depth) === list.start &&
    $from.index(list.depth) === 0 &&
    $to.index(list.depth) === list.node.childCount - 1;
  return whole ? list.pos : $from.before(list.depth + 1);
};

function createCustomExtensions({
  headingLevels,
  enclosingHeadingDepth,
  enableBold,
  enableItalic,
  enableBulletList,
  enableOrderedList,
  enableLinks,
  enableThematicBreak,
  singleLine,
  placeholder,
  inlineValues,
  fieldBlocks,
  fieldBlockText = 'editable',
  conditionalSections,
  assetBlocks = false,
  interfaceLang,
  versions,
  trigger,
  onTrigger,
  emojiSuggestions,
  insertCommand,
  history,
  placeholderWhenReadOnly = false,
}: ExtensionOptions): AnyExtension[] {
  // A section needs other blocks to sit among, which one line does not have.
  const holdsSections =
    !singleLine &&
    (fieldBlocks !== undefined || conditionalSections !== undefined);
  const CustomParagraph = Paragraph.extend({
    addCommands() {
      return {
        ...this.parent?.(),
        setParagraph: () => setLines(this.name),
      };
    },
    renderHTML({ HTMLAttributes }): DOMOutputSpec {
      return ['p', { ...HTMLAttributes, class: paragraphClasses }, 0];
    },
  });

  // A command that changes the line into a heading or a list changes it
  // where it stands, lifting it out of a list or making a heading a
  // paragraph where that is needed, and never out of anything else (see
  // `setLines` and `toggleListWhereItFits`), whether its toolbar button, its
  // keys or its Markdown typing rule asks for it.
  const CustomHeading = Heading.extend({
    addCommands() {
      const { levels } = this.options;
      return {
        ...this.parent?.(),
        setHeading: (attributes) => (props) =>
          levels.includes(attributes.level) &&
          setLines(this.name, attributes)(props),
        toggleHeading: (attributes) => (props) =>
          levels.includes(attributes.level) &&
          toggleLinesHeading(attributes)(props),
      };
    },
    // `# ` to `#### ` make the line a heading through `setHeading`, as the
    // Text style menu does.
    addInputRules() {
      const { levels } = this.options;
      return (this.parent?.() ?? []).flatMap((rule, index) => {
        const level = levels[index];
        if (level === undefined) return [];
        return [
          new InputRule({
            find: rule.find,
            handler: ({ state, range, commands }) => {
              state.tr.delete(range.from, range.to);
              return commands.setHeading({ level }) ? undefined : null;
            },
            undoable: rule.undoable,
          }),
        ];
      });
    },
    renderHTML({ node, HTMLAttributes }): DOMOutputSpec {
      const level = typeof node.attrs.level === 'number' ? node.attrs.level : 1;
      const classMap: Record<number, string> = {
        1: h1Classes,
        2: h2Classes,
        3: h3Classes,
        4: h4Classes,
      };
      return [
        `h${level}`,
        {
          ...HTMLAttributes,
          class: classMap[level] ?? h1Classes,
          ...(enclosingHeadingDepth > 0
            ? { 'aria-level': String(enclosingHeadingDepth + level) }
            : {}),
        },
        0,
      ];
    },
  });

  // Spaced as the interview spaces a list (`listVariants`), with the room
  // for the markers inside the list, so that its frame takes them in.
  const CustomBulletList = BulletList.extend({
    addInputRules() {
      return listInputRules(this.parent?.() ?? []);
    },
    addCommands() {
      const { toggleBulletList, ...rest } = this.parent?.() ?? {};
      return {
        ...rest,
        ...(toggleBulletList && {
          toggleBulletList: () =>
            toggleListWhereItFits(toggleBulletList(), this.name),
        }),
      };
    },
    renderHTML({ HTMLAttributes }): DOMOutputSpec {
      return [
        'ul',
        {
          ...HTMLAttributes,
          class: listVariants({ kind: 'bullet', indent: 'padding' }),
        },
        0,
      ];
    },
  });

  const CustomOrderedList = OrderedList.extend({
    addInputRules() {
      return listInputRules(this.parent?.() ?? []);
    },
    addCommands() {
      const { toggleOrderedList, ...rest } = this.parent?.() ?? {};
      return {
        ...rest,
        ...(toggleOrderedList && {
          toggleOrderedList: () =>
            toggleListWhereItFits(toggleOrderedList(), this.name),
        }),
      };
    },
    renderHTML({ HTMLAttributes }): DOMOutputSpec {
      return [
        'ol',
        {
          ...HTMLAttributes,
          class: listVariants({ kind: 'ordered', indent: 'padding' }),
        },
        0,
      ];
    },
  });

  const extensions: AnyExtension[] = [
    StarterKit.configure({
      blockquote: false,
      // Drawn as an empty line with a text caret instead (see `GapCaret`).
      gapcursor: false,
      // A mark the toolbar does not offer is not in the schema at all, so no
      // keyboard shortcut (Mod-B, Mod-I) or typing shortcut (`**`, `*`) can
      // make one, and a value or a paste that holds one loses it.
      ...(!enableBold && { bold: false as const }),
      ...(!enableItalic && { italic: false as const }),
      // Replaced below, so the schema's top node holds one paragraph rather
      // than any run of blocks.
      ...(singleLine ? { document: false as const } : {}),
      paragraph: false,
      heading: false,
      bulletList: false,
      orderedList: false,
      code: false,
      codeBlock: false,
      // Added below, as a rule only where blocks can be.
      horizontalRule: false,
      link: enableLinks
        ? {
            openOnClick: false,
            // Only an address the interview draws as a link is made one
            // (see `linkAddress`), so a link is never shown here that the
            // participant would read as words. Email addresses are links to
            // linkify already, so no scheme is registered.
            isAllowedUri: (url) => linkAddress(url) !== undefined,
            HTMLAttributes: {
              class: 'text-link underline underline-offset-4',
              rel: 'noopener noreferrer',
              target: '_blank',
            },
          }
        : false,
      strike: false,
      underline: false,
      // It appends an empty paragraph whenever the text ends in anything
      // else, so turning a last line into a heading left a blank line under
      // it, written into the value. Enter at the end of a heading or in an
      // empty last list item opens a paragraph, and a rule added at the end
      // brings one with it.
      trailingNode: false,
      ...(history !== undefined && { undoRedo: false as const }),
      // Replaced below by one whose blocks can include sections.
      ...(holdsSections && { document: false as const }),
    }),
    CustomParagraph,
    ReadSelectionBeforeKeys,
    HistoryKeysFromTheText,
    GapCaret,
    MarksOnLine,
    ContentAtCaret,
  ];

  // Blocks have frames and handles (see `BlockFrameLayer`) in a document
  // that holds sections or files: the text of a form or a page.
  if (holdsSections || (assetBlocks && !singleLine)) {
    extensions.push(DocumentBlocks);
  }

  if (holdsSections) {
    extensions.push(SectionDocument);
    if (fieldBlocks !== undefined) {
      extensions.push(
        ...createFieldBlockNodes(fieldBlocks, {
          inlineValues: inlineValues !== undefined,
          versions,
          text: fieldBlockText,
        }),
      );
    }
    if (conditionalSections !== undefined) {
      extensions.push(...createConditionalSectionNodes(conditionalSections));
    }
  }

  if (history !== undefined) {
    extensions.push(createSharedHistoryKeys(history));
  }

  if (singleLine) {
    extensions.push(SingleLineDocument, SingleLineInput);
  }

  if (inlineValues !== undefined) {
    extensions.push(createInlineValueNode(inlineValues));
  }

  if (versions) {
    extensions.push(
      VersionsNode,
      VersionsSettingsPlace.configure({ singleLine }),
    );
  }

  if (inlineValues !== undefined || versions) {
    extensions.push(TouchingText);
  }

  // A block needs other blocks to sit among, which one line does not have.
  if (assetBlocks && !singleLine) {
    extensions.push(AssetBlockNode);
  }

  if (trigger !== undefined && trigger !== '') {
    extensions.push(createInsertTrigger(trigger, onTrigger));
  }

  if (emojiSuggestions !== undefined) {
    extensions.push(
      createTypedSuggestions(
        'emojiSuggestions',
        typedEmojiName,
        emojiSuggestions,
      ),
    );
  }

  if (insertCommand !== undefined) {
    extensions.push(
      createTypedSuggestions(
        'insertCommand',
        typedInsertCommand,
        insertCommand,
      ),
    );
  }

  if (!singleLine) extensions.push(ClearOfToolbar);

  if (headingLevels.length > 0) {
    extensions.push(
      CustomHeading.configure({
        levels: headingLevels,
      }),
    );
  }

  if (enableBulletList) {
    extensions.push(CustomBulletList);
  }

  if (enableOrderedList) {
    extensions.push(CustomOrderedList);
  }

  // Drawn by the theme's own rule for `hr`, as the interview draws it. A
  // rule goes in at the caret, where a block can stand there (see
  // `placeBlocks`), from its toolbar button and from typing `---` alike:
  // not in a field's question or hint, and never splitting a field.
  if (enableThematicBreak) {
    extensions.push(
      HorizontalRule.extend({
        addCommands() {
          return {
            ...this.parent?.(),
            setHorizontalRule: () => ruleInsertion(),
          };
        },
        // The line holding only `---` becomes the rule, where the rule can
        // stand in its place.
        addInputRules() {
          const { type } = this;
          return (this.parent?.() ?? []).map(
            (rule) =>
              new InputRule({
                find: rule.find,
                handler: ({ state, range }) => {
                  state.tr.delete(range.from, range.to);
                  const placed = placeBlocks(
                    state.tr,
                    Fragment.from(type.create()),
                    'after',
                  );
                  return placed === null ? null : undefined;
                },
                undoable: rule.undoable,
              }),
          );
        },
      }),
    );
  }

  if (placeholder !== undefined) {
    extensions.push(
      Placeholder.configure({
        placeholder: ({ editor }) => placeholder(editor),
        showOnlyWhenEditable: !placeholderWhenReadOnly,
      }),
      createPlaceholderLanguage(interfaceLang, placeholder),
    );
  }

  return extensions;
}

// The text is a contenteditable element rather than an input, which the
// shared ring (`interactiveStateVariants`) looks for. The field has the same
// ring for as long as the researcher is working in it (`data-working`): in
// its text, in its toolbar, or in what either has opened over the page. While
// that is in one of its blocks, or on a value or conditional text that is
// selected, that has the ring in place of the field (`data-focused-part`), so
// that only one of them has it at a time. An input in a block's settings is
// inside the field too, and the shared ring looks for one; its selector is the
// more specific, hence `!`.
const editorContainerOwnVariants = cva({
  base: 'data-working:not-data-focused-part:focus-styles flex h-auto w-full min-w-0 outline-(--focus-color,currentColor) data-focused-part:outline-none!',
  variants: {
    singleLine: {
      // The tools stand at the end of the line, or under it where the field
      // is too narrow for both.
      true: 'flex-row flex-wrap items-start',
      // The toolbar stands over the text. The field clips without being a
      // scroller, so that the toolbar, and a block's tab (`BlockTab`), stick
      // below the top of what the page scrolls in. The toolbar sticks where
      // the host's own bars end; the text is told that the toolbar covers
      // more (`editorContentVariants`).
      false:
        'relative flex-col overflow-clip! [--rich-text-toolbar-top:var(--rich-text-covered-top,0px)]',
    },
  },
  defaultVariants: { singleLine: false },
});

const editorContainerVariants = cva({
  composes: [
    controlVariants,
    inputControlVariants,
    stateVariants,
    interactiveStateVariants,
    editorContainerOwnVariants,
  ],
});

/** What is read of a text to find where something can go in it. */
type TextState = Pick<EditorState, 'schema' | 'doc' | 'selection'>;

/**
 * Where the first line of the text starts: the first line of its own, outside
 * its sections (a form's fields, conditional sections), that a set of versions can go
 * in. Undefined where it has none.
 */
const firstVersionsLineOf = (state: TextState): number | undefined => {
  const type = state.schema.nodes[VERSIONS_NODE];
  if (type === undefined) return undefined;
  let found: number | undefined;
  state.doc.descendants((node, position) => {
    if (found !== undefined || node.type.isInGroup(SECTION_GROUP)) {
      return false;
    }
    if (!node.isTextblock) return true;
    if (node.canReplaceWith(0, 0, type)) found = position + 1;
    return false;
  });
  return found;
};

/**
 * What a set of versions replaces (`RichTextCommands.insertVersions`): what is
 * selected on its first line, since a version is one line, or, with `wrap`
 * and nothing selected, the caret's whole line. With everything selected
 * (Mod-a) that first line is the first line of the text, whole. Null where a
 * set of versions cannot go in a line: a block is selected (the set goes on
 * a new line below it instead; see `versionsInsertion`), or the line cannot
 * hold one. Whether it is null does not depend on `wrap`.
 */
const versionsInsertRange = (
  state: TextState,
  wrap: boolean,
): { from: number; to: number } | null => {
  const type = state.schema.nodes[VERSIONS_NODE];
  if (type === undefined) return null;
  const { selection, doc } = state;
  if (selection instanceof AllSelection) {
    const start = firstVersionsLineOf(state);
    return start === undefined
      ? null
      : { from: start, to: doc.resolve(start).end() };
  }
  const { $from, $to } = selection;
  const line = $from.parent;
  if (
    !line.inlineContent ||
    !line.canReplaceWith($from.index(), $from.index(), type)
  ) {
    return null;
  }
  if (wrap && selection.empty) return { from: $from.start(), to: $from.end() };
  return {
    from: selection.from,
    to: $from.sameParent($to) ? selection.to : $from.end(),
  };
};

/**
 * Puts a set of versions in at the caret, in place of what is selected on
 * its first line, or wraps that (or, with nothing selected, the caret's
 * line) into the first version (`RichTextCommands.insertVersions`; see
 * `versionsInsertRange`), and selects it. At a gap, on the line that typing
 * there makes (see `lineAtGap`). Refused where none can go.
 */
const versionsInsertion =
  (insert: RichTextVersionsInsert): Command =>
  ({ tr, dispatch }) =>
    onScratch(tr, dispatch !== undefined, (scratch) => {
      const { schema } = scratch.doc.type;
      const type = schema.nodes[VERSIONS_NODE];
      if (type === undefined || insert.versions.length === 0) return false;
      const make = (wrappedLine: JSONContent[] | null) =>
        type.create({
          label: insert.label ?? '',
          summary: insert.summary ?? null,
          meta: insert.meta ?? null,
          versions: insert.versions.map((version, index) => ({
            key: version.key,
            label: version.label,
            content:
              index === 0 && wrappedLine !== null
                ? wrappedLine
                : [...(version.content ?? [])],
          })),
        });
      // Over a selected block, on a new line below it, as all inline
      // content goes (see `placeInline`): there is no line to wrap.
      if (selectedBlockAt(scratch.selection) !== null) {
        const node = make(null);
        return placeInline(scratch, Fragment.from(node));
      }
      const wrap = insert.wrapSelection === true;
      lineAtGap(scratch);
      const range = versionsInsertRange(
        { schema, doc: scratch.doc, selection: scratch.selection },
        wrap,
      );
      if (range === null) return false;
      const { from, to } = range;
      // ProseMirror types `toJSON()` as `any`; a fragment's JSON is a list of
      // JSONContent nodes, or null when it is empty.
      const wrapped: JSONContent[] | null = wrap
        ? scratch.doc.slice(from, to).content.toJSON()
        : null;
      const node = make(
        wrapped === null ? null : oneLineContentOf(wrapped, schema),
      );
      scratch.replaceWith(from, to, node);
      scratch.setSelection(NodeSelection.create(scratch.doc, from));
      scratch.scrollIntoView();
      return true;
    });

/** The `insertVersions` command, where the text can hold versions. */
/**
 * Whether the command `name` can run in `editor` now, as `editor.can()`
 * says; false in an editor without that command (a version's line has no
 * headings, lists, rules, files, fields or conditional sections).
 */
const canRun = (
  editor: Editor,
  name: string,
  run: (can: ReturnType<Editor['can']>) => boolean,
): boolean => hasCommand(editor, name) && run(editor.can());

/** Whether `editor` was made with the command `name` at all. */
const hasCommand = (editor: Editor, name: string): boolean =>
  name in editor.extensionManager.commands;

/** Where nothing can be done: an editor that is not there. */
const NOTHING_AVAILABLE = {
  textStyle: false,
  bulletList: false,
  orderedList: false,
  rule: false,
  bold: false,
  italic: false,
  link: false,
  text: false,
  assetBlock: false,
  fieldBlock: false,
  conditionalSection: false,
  versions: false,
};

/**
 * What can be done at the selection of `editor`, control by control: each
 * is `editor.can()` of the command the control runs. A probe stands in for
 * what is not known until it is picked (the field, the file, the emoji),
 * since where something goes depends only on what kind of thing it is.
 */
const availableAt = (
  editor: Editor | null,
  headingLevels: readonly HeadingLevel[],
  fieldBlockText: RichTextFieldBlockText,
): Record<keyof typeof NOTHING_AVAILABLE, boolean> => {
  if (editor === null || editor.isDestroyed) return NOTHING_AVAILABLE;
  const { schema } = editor;
  return {
    textStyle:
      canRun(editor, 'setParagraph', (can) => can.setParagraph()) ||
      headingLevels.some((level) =>
        canRun(editor, 'setHeading', (can) => can.setHeading({ level })),
      ),
    bulletList: canRun(editor, 'toggleBulletList', (can) =>
      can.toggleBulletList(),
    ),
    orderedList: canRun(editor, 'toggleOrderedList', (can) =>
      can.toggleOrderedList(),
    ),
    rule: canRun(editor, 'setHorizontalRule', (can) => can.setHorizontalRule()),
    bold: canRun(editor, 'toggleBold', (can) => can.toggleBold()),
    italic: canRun(editor, 'toggleItalic', (can) => can.toggleItalic()),
    // The link popover's Apply runs `setLink`, which checks the address
    // and then puts the mark on as `setMark` does.
    link:
      schema.marks.link !== undefined &&
      canRun(editor, 'setMark', (can) => can.setMark('link')),
    // The rest are run through Tiptap's `command`: each is refused in an
    // editor whose schema has no such thing (a version's line has no files,
    // fields or conditional sections).
    text: editor.can().command(insertAtCaret({ type: 'text', text: ' ' })),
    assetBlock: editor.can().command(assetBlockInsertion('')),
    fieldBlock: editor
      .can()
      .command(
        fieldBlockInsertion({ fieldId: '', variable: '' }, fieldBlockText),
      ),
    conditionalSection: editor
      .can()
      .command(conditionalSectionInsertion(null, [{ key: '', meta: null }])),
    versions: editor
      .can()
      .command(
        versionsInsertion({ meta: null, versions: [{ key: '', label: '' }] }),
      ),
  };
};

/**
 * Whether the document ends in a block that holds no line of its own (a
 * field, a conditional section, a file, a rule), after which a line can be typed:
 * where ProseMirror's gap cursor can stand at its end.
 */
const endsInBlock = (doc: ProseMirrorNode): boolean => {
  if (doc.contentMatchAt(doc.childCount).defaultType?.isTextblock !== true) {
    return false;
  }
  for (let node = doc.lastChild; node !== null; node = node.lastChild) {
    if (
      (node.childCount === 0 && !node.inlineContent) ||
      node.isAtom ||
      node.type.spec.isolating === true
    ) {
      return true;
    }
    if (node.inlineContent) return false;
  }
  return false;
};

/**
 * The end of the document, as a caret: at the end of its last line, or,
 * after a last block that holds no line of its own, between that block and
 * the end, where typing makes a line (see `GapCaret`).
 */
const endOf = (doc: ProseMirrorNode): Selection =>
  endsInBlock(doc)
    ? new GapCursor(doc.resolve(doc.content.size))
    : Selection.atEnd(doc);

/**
 * The editors whose caret has been placed: each that has had focus, or whose
 * selection was set (a field selected for the researcher, say) other than
 * by the editor itself (`NOT_PLACED`). Until then its caret is wherever the
 * editor put it.
 */
const caretPlaced = new WeakSet<Editor>();

/** Marks a transaction whose selection nobody placed (see `caretPlaced`). */
const NOT_PLACED = 'caretNotPlaced';

const notePlacedCaret = (editor: Editor, tr: Transaction) => {
  if (tr.selectionSet && tr.getMeta(NOT_PLACED) !== true) {
    caretPlaced.add(editor);
  }
};

/**
 * Puts the caret that nobody placed (see `caretPlaced`) at the end of the
 * document (`endOf`), as the editor opens and whenever the host replaces its
 * document. The toolbar shows what can be done there, and a button pressed
 * before the text is first clicked acts there: in every text the same
 * controls are available, and what goes in goes in at the end. A caret the
 * researcher placed stays where they left it.
 */
const placeUnplacedCaret = (editor: Editor) => {
  if (editor.isDestroyed || editor.view.hasFocus() || caretPlaced.has(editor)) {
    return;
  }
  const { state } = editor;
  const end = endOf(state.doc);
  if (state.selection.eq(end)) return;
  editor.view.dispatch(
    state.tr
      .setSelection(end)
      .setMeta('addToHistory', false)
      .setMeta(NOT_PLACED, true),
  );
};

/**
 * Shows the document the host holds (or, given null, an empty one) in place
 * of the editor's, without reporting it back as a change. It is not an edit
 * made in the editor, so it is kept out of the editor's history: undone, it
 * would put back the document the host replaced and report that as the
 * person's edit. When the host's value first arrives, that is the whole text
 * gone at the first Undo after opening. The edits made before it were to a
 * document no longer shown, so the history starts again from it, and Undo is
 * unavailable until the next edit.
 */
const showHostDocument = (editor: Editor, content: JSONContent | null) => {
  const replace = editor
    .chain()
    .setMeta('addToHistory', false)
    .setMeta(NOT_PLACED, true);
  if (content === null) replace.clearContent(false).run();
  else {
    // Only what differs is replaced (`replaceDocument`), so the selection
    // stays where the host's change does not reach: a field selected while
    // its settings are open stays selected.
    replace
      .command(({ tr }) => {
        replaceDocument(tr, documentFor(editor, content));
        tr.setMeta('preventUpdate', true);
        return true;
      })
      .run();
  }
  placeUnplacedCaret(editor);
  if (undoDepth(editor.state) === 0 && redoDepth(editor.state) === 0) return;
  const { plugins } = editor.state;
  // Taken out and put back, the history starts again empty; every other
  // plugin keeps its state.
  if (editor.unregisterPlugin('history') === undefined) return;
  editor.view.updateState(editor.state.reconfigure({ plugins }));
  // Tells what reads the editor's state from its transactions (the toolbar's
  // Undo and Redo) that it changed.
  editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false));
};

/**
 * Gives a new editor one step of history, back to `start` (see
 * `historyStart`) and, where the value kept outside its document changed too
 * (`RichTextOutsideValue.historyStart`), back to that value's start with it:
 * the editor's document is replaced with `start` outside the history, then
 * put back as the step that Undo takes back, which also changes the outside
 * value from its start to what it is now. Neither replacement is reported as
 * a change, and the outside value is not written: the host already holds
 * both. Edits made afterwards are steps of their own.
 */
const startHistoryFrom = (
  editor: Editor,
  start: JSONContent | undefined,
  outside: RichTextOutsideHistory | null,
) => {
  if (editor.isDestroyed) return;
  const opened = editor.state.doc;
  const startDocument =
    start === undefined ? opened : documentFor(editor, start);
  const outsideChange = outside?.startChange();
  const documentChanged = !startDocument.eq(opened);
  if (!documentChanged && outsideChange === undefined) return;
  if (documentChanged) {
    editor.view.dispatch(
      replaceDocument(editor.state.tr, startDocument)
        .setMeta('addToHistory', false)
        .setMeta('preventUpdate', true)
        .setMeta(NOT_PLACED, true),
    );
  }
  const tr = replaceDocument(editor.state.tr, opened);
  if (outside !== null && outsideChange !== undefined) {
    tr.step(outside.step(outsideChange)).setMeta(OUTSIDE_CHANGE_RECORDED, true);
  }
  editor.view.dispatch(
    tr.setMeta('preventUpdate', true).setMeta(NOT_PLACED, true),
  );
  // The first edit is a step of its own, however soon it follows.
  editor.view.dispatch(closeHistory(editor.state.tr));
};

const editorContentVariants = cva({
  base: cx(
    // Named for the rows of versions inside it, which stack when it is narrow.
    // Not the field itself: a container is a containing block for fixed
    // elements, and the field holds the insert tools' caret anchor.
    '@container/rich-text',
    'outline-none',
    '[&_.tiptap]:outline-none',
    // Placeholder styles
    '[&_.tiptap_p.is-editor-empty:first-child::before]:text-input-contrast/50',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:pointer-events-none',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:float-start',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:h-0',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:italic',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]',
    '[&_.tiptap_p.is-editor-empty:first-child::before]:[unicode-bidi:plaintext]',
  ),
  variants: {
    singleLine: {
      // A field Enter cannot add a line to opens one line tall, not as a box
      // for paragraphs: as tall as the tools at its end, which are 40px
      // buttons with 4px around them. The single line sits in the middle of
      // the row, and the whole row up to the tools is the `.tiptap` element,
      // so a click anywhere in it focuses the editor. Text that wraps grows
      // the row, and the row's padding keeps the wrapped lines off the
      // field's edge.
      true: cx(
        'flex-[1_1_14rem] ps-6 pe-2',
        '[--editable-min-h:--spacing(12)]',
        'min-h-(--editable-min-h)',
        '[&>.tiptap]:grid [&>.tiptap]:min-h-(--editable-min-h) [&>.tiptap]:grid-cols-1 [&>.tiptap]:content-center [&>.tiptap]:py-2.5',
      ),
      // What sticks in the text, and what is scrolled to in it, stays clear
      // of the toolbar over it, a bar 14 units and its border tall.
      false: cx(
        multilineContentVariants(),
        'flex-1 [&>.tiptap]:min-h-[120px]',
        '[--rich-text-covered-top:calc(var(--rich-text-toolbar-top,0px)+var(--spacing)*14+1px)]',
        '[&_.tiptap_*]:scroll-mt-14',
      ),
    },
    // Text whose blocks have frames leaves a gutter at its start for their
    // drag handles (see `BlockFrameLayer`), and one at its end for their
    // tabs (`BlockTab`), with room under the last block for the tab of a
    // short one.
    blockFrames: {
      true: 'ps-13 pe-14 pb-6',
      false: '',
    },
  },
  defaultVariants: { blockFrames: false },
});

/**
 * What the text can hold and the toolbar offers. Each option is one setting
 * for both: `bold: false` takes away the Bold button AND bold itself, so
 * Mod-B, typing `**`, and a pasted or given bold word make nothing bold.
 * The same goes for italic, links, headings, lists and rules.
 */
type ToolbarOptions = {
  bold?: boolean;
  italic?: boolean;
  links?: boolean;
  headings?:
    | boolean
    | { h1?: boolean; h2?: boolean; h3?: boolean; h4?: boolean };
  lists?: boolean | { bullet?: boolean; ordered?: boolean };
  thematicBreak?: boolean;
  history?: boolean;
};

const defaultToolbarOptions: Required<ToolbarOptions> = {
  bold: true,
  italic: true,
  links: false,
  headings: true,
  lists: true,
  thematicBreak: false,
  history: true,
};

type ChangeMode = 'blur' | 'input';

/**
 * The editor's lines of text, each laid out by its own first letter: its
 * paragraphs and headings, and a field's question and hint. The utility goes
 * on every line, not on the editor: `unicode-bidi` is not inherited, so a
 * paragraph inside an element that has it still takes the interface's
 * direction.
 */
const OWN_DIRECTION_BLOCKS =
  '[&_:is(p,h1,h2,h3,h4,h5,h6,[data-field-label],[data-field-hint])]:text-own-direction';

type RichTextEditorFieldProps = CreateFormFieldProps<
  JSONContent,
  'div',
  {
    'toolbarOptions'?: ToolbarOptions;
    'changeMode'?: ChangeMode;
    'autoFocus'?: boolean;
    /**
     * Shown while the field is empty. Changing it redraws it in the same
     * editor; giving or taking away a placeholder builds a new one, so a
     * field whose placeholder comes and goes while it is written passes an
     * empty string, which shows nothing, while it has none.
     */
    'placeholder'?: string;
    /**
     * Holds the value to one line: the document is a single paragraph, Enter
     * and Shift-Enter do nothing, and pasted lines arrive joined by spaces.
     * The block controls go with it — a heading, a list or a rule cannot be
     * made in this schema, so the toolbar does not offer one.
     *
     * The height follows: the field opens one line tall, with its tools at
     * the end of the line, and grows as the text wraps, rather than opening
     * as the 120px box under a toolbar that a multi-line editor does. A tall
     * box would say the field takes paragraphs, which it does not.
     */
    'singleLine'?: boolean;
    /**
     * Values the text can hold among its words, such as an attribute the
     * interview fills in: drawn by the consumer, and moved, copied and pasted
     * as one character of the line. The value holds one as
     * `{ type: 'inlineValue', attrs: { id } }` (see `RichTextInlineValues`).
     * The consumer offers them, usually through `insertTools`.
     */
    'inlineValues'?: RichTextInlineValues;
    /**
     * Lets the text hold a form's fields as blocks, each with its label and
     * hint typed in the block, drawn by the consumer (see
     * `RichTextFieldBlocks`). The value holds one as
     * `{ type: 'fieldBlock', attrs, content: [fieldLabel, fieldHint] }`, or
     * without `content` where the blocks contain no text
     * (`RichTextFieldBlocks.text`). Mod-Shift-F puts in a new one at the
     * caret. Not for a single-line field.
     */
    'fieldBlocks'?: RichTextFieldBlocks;
    /**
     * Lets the text hold conditional sections: content shown only in some cases,
     * drawn by the consumer (see `RichTextConditionalSections`). The value
     * holds one as `{ type: 'conditionalSection', attrs: { meta }, content:
     * [conditionalSectionCase…] }`. Not for a single-line field.
     */
    'conditionalSections'?: RichTextConditionalSections;
    /**
     * The consumer's tools for putting things in the text (values, fields,
     * conditional sections): controls drawn in the toolbar beside the Insert menu,
     * and items of that menu (see `RichTextInsertTools`). Typing `{` asks
     * the controls for a value at the caret, and typing `/` opens the menu
     * there.
     */
    'insertTools'?: RichTextInsertTools;
    /**
     * Given the field's commands (see `RichTextCommands`), for a consumer
     * that changes the text from outside the toolbar, such as from a value's
     * own settings. The same object for as long as the field is mounted; the
     * insert tools are given it too (`RichTextInsertState.commands`).
     */
    'commandsRef'?: Ref<RichTextCommands>;
    /**
     * Whether the text can contain versions: conditional text, a piece of text
     * that reads differently in different cases (see
     * `RichTextVersionsAttributes`). Each set of versions is a pill that
     * shows its versions; clicking it, or Enter or Space while it is
     * selected, calls `onActivate` for the consumer to give its `settings`,
     * which open under its line and where each version is written in a
     * `RichTextVersionField`. Put one in
     * with `RichTextCommands.insertVersions`. Without it, the text contains
     * no versions.
     */
    'versions'?: RichTextVersionsOptions;
    /**
     * Whether the editor offers emoji: suggested beside the caret as a colon
     * and the start of an emoji's name are typed (`:sm`), and from the
     * Insert menu. An emoji is inserted as the character itself. On unless
     * turned off.
     */
    'emojiMenu'?: boolean;
    /**
     * Lets the text hold files as blocks among its paragraphs: images, audio
     * and video. The consumer says how one is chosen and drawn (see
     * `RichTextAssetBlocks`), and the Insert menu has an item for each kind.
     * The value holds one as `{ type: 'assetBlock', attrs }` (see
     * `RichTextAssetBlockAttributes`). Not for a single-line field, which
     * has no blocks.
     */
    'assetBlocks'?: RichTextAssetBlocks;
    /**
     * The document that the editor's history starts from, for a field that
     * opens on a change that is not saved yet. Where it differs from the
     * value, the editor opens with the value and one step in its history, so
     * that the first Undo puts this document back and Redo brings the value
     * back again. Read as the editor is created.
     */
    'historyStart'?: JSONContent;
    /**
     * The value kept outside the document whose changes, made from within
     * this field, are steps of this field's undo history
     * (`RichTextOutsideHistory`). Given to this field alone: any other
     * editor, such as one in a popover that writes another text, keeps a
     * history of its own.
     */
    'outsideHistory'?: RichTextOutsideHistory;
    'id': string;
    'name': string;
    'aria-describedby'?: string;
  }
>;

const NO_HEADINGS = { h1: false, h2: false, h3: false, h4: false };
const NO_LISTS = { bullet: false, ordered: false };

// Helper to normalize toolbar options into a flat structure
function normalizeToolbarOptions(options?: ToolbarOptions, singleLine = false) {
  const merged = { ...defaultToolbarOptions, ...options };

  const headings =
    typeof merged.headings === 'boolean'
      ? {
          h1: merged.headings,
          h2: merged.headings,
          h3: merged.headings,
          h4: merged.headings,
        }
      : { h1: true, h2: true, h3: true, h4: true, ...merged.headings };

  const lists =
    typeof merged.lists === 'boolean'
      ? { bullet: merged.lists, ordered: merged.lists }
      : { bullet: true, ordered: true, ...merged.lists };

  return {
    bold: merged.bold ?? true,
    italic: merged.italic ?? true,
    // A single-line document has no room for a block. The schema refuses one,
    // so a heading or list button there is a control that does nothing.
    headings: singleLine ? NO_HEADINGS : headings,
    lists: singleLine ? NO_LISTS : lists,
    links: merged.links ?? false,
    thematicBreak: singleLine ? false : (merged.thematicBreak ?? false),
    history: merged.history ?? true,
  };
}

export default function RichTextEditorField({
  id,
  name,
  value,
  onChange,
  disabled,
  readOnly,
  toolbarOptions,
  changeMode = 'blur',
  autoFocus = false,
  placeholder,
  singleLine = false,
  inlineValues: inlineValuesProp,
  fieldBlocks: fieldBlocksProp,
  conditionalSections: conditionalSectionsProp,
  insertTools,
  commandsRef,
  versions: versionsOption,
  emojiMenu: offersEmoji = true,
  assetBlocks,
  historyStart,
  outsideHistory: outsideHistoryProp,
  className,
  onFocus,
  onBlur,
  ...props
}: RichTextEditorFieldProps) {
  const intl = useAppIntl();
  const offersVersions = versionsOption !== undefined;
  const onActivateVersions = versionsOption?.onActivate;
  const versionsSettings = versionsOption?.settings ?? NO_SETTINGS;
  const onChangeRef = useRef(onChange);
  // Where in the text what is open (`openMenu`) was asked for: the editor,
  // and the position. Null when it was asked for from the toolbar, and once
  // it is done with.
  const [triggered, setTriggered] = useState<{
    editor: Editor;
    position: number;
    /** What was typed to open it, which an insertion replaces. */
    typed: string;
  } | null>(null);
  // Which list an item of the Insert menu opened: the emoji menu, or the
  // consumer's own (`insertTools.list`).
  const [openMenu, setOpenMenu] = useState<'emoji' | 'list' | null>(null);
  // The emoji, once they have been asked for: the list is loaded then.
  const [emojiList, setEmojiList] = useState<readonly EmojiSuggestion[] | null>(
    null,
  );
  const askForEmoji = useCallback(() => {
    void loadEmoji().then(setEmojiList);
  }, []);
  // The start of an emoji's name being typed, in which editor and where,
  // and which of the emoji suggested for it is highlighted.
  const [typedEmoji, setTypedEmoji] = useState<{
    editor: Editor;
    from: number;
    typed: string;
    index: number;
  } | null>(null);
  const suggestions = useMemo(
    () =>
      typedEmoji === null || emojiList === null
        ? []
        : suggestEmoji(emojiList, typedEmoji.typed.slice(1)),
    [typedEmoji, emojiList],
  );
  const emojiMenuList = useMemo(
    () => (emojiList === null ? [] : emojiMenuItems(emojiList)),
    [emojiList],
  );
  const pickEmoji = (suggestion: EmojiSuggestion) => {
    if (typedEmoji === null || typedEmoji.editor.isDestroyed) return;
    const { editor: into, from, typed } = typedEmoji;
    // A command changes the text whether or not the editor is editable, so
    // a field that went read-only or disabled under the list takes nothing.
    if (!into.isEditable) {
      setTypedEmoji(null);
      return;
    }
    into
      .chain()
      .focus()
      .command(
        insertAtCaret(
          { type: 'text', text: suggestion.emoji },
          { from, to: from + typed.length },
        ),
      )
      .run();
    setTypedEmoji(null);
  };
  // The editors hold these hooks for as long as they live, so the hooks
  // reach what they act on through what was last drawn.
  const emojiKeys = useRef<(event: KeyboardEvent) => boolean>(() => false);
  useLayoutEffect(() => {
    emojiKeys.current = (event) => {
      if (typedEmoji === null || suggestions.length === 0) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setTypedEmoji({
          ...typedEmoji,
          index:
            (typedEmoji.index + step + suggestions.length) % suggestions.length,
        });
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const picked = suggestions[typedEmoji.index] ?? suggestions[0];
        if (picked !== undefined) pickEmoji(picked);
        return true;
      }
      return false;
    };
  });
  const [emojiHooks] = useState<TypedSuggestionHooks>(() => ({
    onTyped: (typedIn, found) => {
      if (found === null) {
        setTypedEmoji(null);
        return;
      }
      askForEmoji();
      setTypedEmoji((current) => ({
        editor: typedIn,
        from: found.from,
        typed: found.typed,
        // What is typed next narrows the list, so its first is the best.
        index: current?.typed === found.typed ? current.index : 0,
      }));
    },
    onKey: (event) => emojiKeys.current(event),
  }));
  // The editor that a closing list hands the caret back to: the one an
  // item was just put into, so the next key, Undo included, acts on the text
  // the item went into rather than on the button that opened the menu, or
  // else the one the insert trigger was typed in. Null when the menu was
  // opened from the toolbar and nothing has been picked. Set afresh whenever
  // the menu is asked to open — including an open that lands in the same
  // render as a pick's close, and so never shows the menu as closed.
  const { setCaretReturnsTo, handCaretBack } = useCaretHandBack();
  // Typed, the trigger opens the consumer's list of values at the caret.
  // Read apart, so that drawing them does not read as a change to the props.
  const drawInsertList = insertTools?.list;
  const insertToolsItems = insertTools?.items;
  const triggerCharacter = drawInsertList === undefined ? '' : INSERT_TRIGGER;
  const onTrigger = useCallback(
    (typedIn: Editor, position: number) => {
      setTriggered({
        editor: typedIn,
        position,
        typed: triggerCharacter,
      });
      setCaretReturnsTo(typedIn);
      setOpenMenu('list');
    },
    [setTriggered, setCaretReturnsTo, setOpenMenu, triggerCharacter],
  );
  const emojiSuggestions = offersEmoji ? emojiHooks : undefined;
  // The Insert menu that typing `/` opens at the caret.
  const {
    command: typedCommand,
    close: closeTypedCommand,
    hooks: insertCommandHooks,
    onKeys: onInsertCommandKeys,
  } = useTypedInsertCommand();
  // The buttons that what a menu's item opens is placed beside.
  const insertButtonRef = useRef<HTMLButtonElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  // The version being written, when the caret is in one: the toolbar acts on
  // it rather than on the line around it.
  const [versionEditor, setVersionEditor] = useState<Editor | null>(null);
  const changeModeRef = useRef(changeMode);
  const linkSelectionRef = useRef<SelectionBookmark | null>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const [linkHref, setLinkHref] = useState('');
  const [linkValidationMessage, setLinkValidationMessage] = useState('');
  const [isEditingExistingLink, setIsEditingExistingLink] = useState(false);
  const [isLinkPopoverOpen, setIsLinkPopoverOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  // Whether the researcher is working in the field: its text, a version's
  // own editor, its toolbar, or a menu the toolbar opened. Expanded versions
  // fold back to their pill once it is false. Leaving, the version folds but
  // stays mounted, so the toolbar would go on acting on its hidden text the
  // next time it is used directly: it acts on the field's line again.
  const {
    focusWithin: isActive,
    onFocus: activeOnFocus,
    onBlur: activeOnBlur,
  } = useFocusWithin(() => setVersionEditor(null));
  const options = normalizeToolbarOptions(toolbarOptions, singleLine);
  const holdsAssetBlocks = assetBlocks !== undefined && !singleLine;
  // What a block's view is told of the field around it.
  const assetBlockField = useMemo(
    () => ({
      blocks: assetBlocks ?? null,
      editable: !disabled && !readOnly,
      active: isActive,
    }),
    [assetBlocks, disabled, readOnly, isActive],
  );
  // What the consumer gives for values, fields and conditional sections, read by the
  // editor's extensions whenever they need it. The extensions are made once
  // for the editor's life: the consumer passing a new object must not rebuild
  // the editor, which would start its history again. Only whether the field
  // offers each at all changes the schema.
  const inlineValuesRef = useRef(inlineValuesProp);
  const fieldBlocksRef = useRef(fieldBlocksProp);
  const conditionalSectionsRef = useRef(conditionalSectionsProp);
  useLayoutEffect(() => {
    inlineValuesRef.current = inlineValuesProp;
    fieldBlocksRef.current = fieldBlocksProp;
    conditionalSectionsRef.current = conditionalSectionsProp;
  });
  // What a value with slots says to a screen reader as it is left (a value
  // taken back, or put back to its last parameters).
  const [inlineValueAnnouncement, setInlineValueAnnouncement] = useState('');
  const [sources] = useState(() => ({
    inlineValues: {
      current: () => inlineValuesRef.current,
      announce: setInlineValueAnnouncement,
    },
    fieldBlocks: { current: () => fieldBlocksRef.current },
    conditionalSections: { current: () => conditionalSectionsRef.current },
  }));
  const offersInsertMenu =
    offersEmoji ||
    options.thematicBreak ||
    (holdsAssetBlocks && assetBlocks.pick !== undefined) ||
    insertToolsItems !== undefined;
  const insertCommand = offersInsertMenu ? insertCommandHooks : undefined;
  const offersInlineValues = inlineValuesProp !== undefined;
  const offersFieldBlocks = fieldBlocksProp !== undefined && !singleLine;
  // Part of the schema, so changing it makes the editor again.
  const fieldBlockText = fieldBlocksProp?.text ?? 'editable';
  const offersConditionalSections =
    conditionalSectionsProp !== undefined && !singleLine;
  // Blocks have frames, a handle and (for those with settings) a tab in a
  // document that holds sections or files (see `BlockFrameLayer`).
  const showsBlockFrames =
    offersFieldBlocks || offersConditionalSections || holdsAssetBlocks;
  // What the pointer is over, read by the frames and by the blocks' views.
  const [blockFrames] = useState(createBlockFrameStore);
  // A block's settings can open a dialog, which takes focus out of the field
  // while the researcher is still working in the block.
  const blockSettingsOpen = useSyncExternalStore(
    blockFrames.subscribe,
    () => blockFrames.openSettings() !== null,
    () => false,
  );
  const blockFocused = useSyncExternalStore(
    blockFrames.subscribe,
    () => blockFrames.framed() !== null,
    () => false,
  );
  // What a field or conditional section's view is told of the field around it.
  const fieldBlocksField = useMemo(
    () => ({
      blocks: fieldBlocksProp ?? null,
      editable: !disabled && !readOnly,
      active: isActive,
    }),
    [fieldBlocksProp, disabled, readOnly, isActive],
  );
  const conditionalSectionsField = useMemo(
    () => ({
      blocks: conditionalSectionsProp ?? null,
      editable: !disabled && !readOnly,
    }),
    [conditionalSectionsProp, disabled, readOnly],
  );
  const editorId = id ?? name ?? 'rich-text-editor';
  const editorName = name ?? editorId;
  const linkInputId = `${editorId}-link-url`;
  const linkErrorId = `${linkInputId}-error`;
  const ariaDescribedBy = props['aria-describedby'];
  const ariaInvalid = props['aria-invalid'];
  const ariaLabel = props['aria-label'];
  const ariaLabelledBy = props['aria-labelledby'];
  const ariaRequired = props['aria-required'];
  const knownDirection = props.dir;

  // Read by the editor's handlers when they run.
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    changeModeRef.current = changeMode;
  });

  // Whether the FIELD is unavailable — read-only, or disabled while its form
  // submits. Read by a hook below, so it is worked out before the early
  // return rather than beside the toolbar that shows it.
  const isDisabled = Boolean(disabled) || Boolean(readOnly);
  // The handle and the frames are hidden from assistive technology, so the
  // editor describes the keys that do what they do (`blockKeyDescription`),
  // after what the caller's own description says.
  const describesBlockKeys = showsBlockFrames && !isDisabled;
  const blockKeysId = `${editorId}-block-keys`;
  const describedBy =
    [ariaDescribedBy, describesBlockKeys ? blockKeysId : undefined]
      .filter((given) => given !== undefined && given !== '')
      .join(' ') || undefined;

  const inputState = getInputState({
    disabled,
    readOnly,
    'aria-invalid': ariaInvalid,
  });
  const editorAttributes = useMemo<Record<string, string>>(() => {
    const attributes: Record<string, string> = {
      'role': 'textbox',
      // Enter does not open a line in a single-line document, and a screen
      // reader tells its user which of the two this box is before they try.
      'aria-multiline': singleLine ? 'false' : 'true',
      'name': editorName,
      'id': editorId,
    };

    if (ariaLabelledBy) {
      attributes['aria-labelledby'] = ariaLabelledBy;
    } else {
      attributes['aria-label'] = ariaLabel ?? editorName;
    }

    if (describedBy) {
      attributes['aria-describedby'] = describedBy;
    }

    if (ariaInvalid || inputState === 'invalid') {
      attributes['aria-invalid'] = 'true';
    }

    if (ariaRequired) {
      attributes['aria-required'] = 'true';
    }

    if (disabled) {
      attributes['aria-disabled'] = 'true';
    }

    if (readOnly) {
      attributes['aria-readonly'] = 'true';
    }

    if (placeholder) {
      attributes['aria-placeholder'] = placeholder;
      attributes['data-placeholder'] = placeholder;
    }

    // A caller that knows the text's language gives its direction. Otherwise
    // each paragraph and heading reads in the direction of its own first
    // letter, as a text box's lines do (`textEntryDirection`).
    const direction = textEntryDirection({ dir: knownDirection });
    if (direction.dir !== undefined) {
      attributes.dir = direction.dir;
    } else if (direction.className !== undefined) {
      attributes.class = OWN_DIRECTION_BLOCKS;
    }

    return attributes;
  }, [
    knownDirection,
    describedBy,
    ariaInvalid,
    ariaLabel,
    ariaLabelledBy,
    ariaRequired,
    disabled,
    editorId,
    editorName,
    inputState,
    placeholder,
    readOnly,
    singleLine,
  ]);

  // Compute which heading levels are enabled
  const headingLevels = useMemo(
    () =>
      (
        [
          options.headings.h1 && 1,
          options.headings.h2 && 2,
          options.headings.h3 && 3,
          options.headings.h4 && 4,
        ] as const
      ).filter((level): level is HeadingLevel => typeof level === 'number'),
    [
      options.headings.h1,
      options.headings.h2,
      options.headings.h3,
      options.headings.h4,
    ],
  );
  const enclosingHeadingLevel = useEnclosingHeadingLevel();
  const enclosingHeadingDepth =
    enclosingHeadingLevel === null ? 0 : Number(enclosingHeadingLevel.slice(1));
  // New words for the placeholder are drawn by the editor there is, which is
  // rebuilt only when the field gains or loses a placeholder: rebuilding it
  // as the researcher types (a version that says it shows nothing until a
  // word is written in it) took the caret out of the text after one letter.
  const hasPlaceholder = placeholder !== undefined;
  const editorExtensions = useMemo(
    () =>
      createCustomExtensions({
        headingLevels,
        enclosingHeadingDepth,
        enableBold: options.bold,
        enableItalic: options.italic,
        enableBulletList: options.lists.bullet,
        enableOrderedList: options.lists.ordered,
        enableLinks: options.links,
        enableThematicBreak: options.thematicBreak,
        singleLine,
        placeholder: hasPlaceholder ? placeholderOf : undefined,
        inlineValues: offersInlineValues ? sources.inlineValues : undefined,
        fieldBlocks: offersFieldBlocks ? sources.fieldBlocks : undefined,
        fieldBlockText,
        conditionalSections: offersConditionalSections
          ? sources.conditionalSections
          : undefined,
        assetBlocks: holdsAssetBlocks,
        interfaceLang: intl.locale,
        versions: offersVersions,
        trigger: triggerCharacter,
        onTrigger,
        emojiSuggestions,
        insertCommand,
      }),
    [
      holdsAssetBlocks,
      intl.locale,
      offersInlineValues,
      offersFieldBlocks,
      fieldBlockText,
      offersConditionalSections,
      sources,
      headingLevels,
      enclosingHeadingDepth,
      options.bold,
      options.italic,
      options.lists.bullet,
      options.lists.ordered,
      options.links,
      options.thematicBreak,
      singleLine,
      hasPlaceholder,
      offersVersions,
      triggerCharacter,
      onTrigger,
      emojiSuggestions,
      insertCommand,
    ],
  );
  // The field's own editor, once there is one, keeps the history of every
  // edit, those made in a version's own editor included.
  const [sharedHistory] = useState(() => new FieldEditorHistory());
  const emptyVersionText = intl.formatMessage(messages.emptyVersion);
  // What each version of a piece of text is edited with: everything the
  // field's own line can hold, on one line. A version has no history of its
  // own: an edit in it is an edit of the field's line, undone from either.
  // An empty version says that it shows nothing, which is a choice the text
  // can make, such as leaving out a greeting's name when it is not known.
  const versionExtensions = useMemo(
    () =>
      offersVersions
        ? createCustomExtensions({
            headingLevels: [],
            // A version holds no headings, so none needs re-levelling.
            enclosingHeadingDepth: 0,
            // The field's toolbar acts on the version being written, with
            // the same buttons.
            enableBold: options.bold,
            enableItalic: options.italic,
            enableBulletList: false,
            enableOrderedList: false,
            enableLinks: options.links,
            enableThematicBreak: false,
            singleLine: true,
            placeholder: () => emptyVersionText,
            placeholderWhenReadOnly: true,
            inlineValues: offersInlineValues ? sources.inlineValues : undefined,
            interfaceLang: intl.locale,
            versions: offersVersions,
            trigger: triggerCharacter,
            onTrigger,
            emojiSuggestions,
            insertCommand,
            history: sharedHistory,
          })
        : [],
    [
      intl.locale,
      options.bold,
      options.italic,
      options.links,
      offersInlineValues,
      sources,
      offersVersions,
      triggerCharacter,
      onTrigger,
      emojiSuggestions,
      insertCommand,
      sharedHistory,
      emptyVersionText,
    ],
  );
  // Where the trigger was typed, for the insert tools to open beside, and
  // the emoji suggested for a name being typed, under it: each kept beside
  // its place in the text as the text scrolls.
  const caretAnchorRef = useRef<HTMLSpanElement>(null);
  useFollowCaret(caretAnchorRef, triggered, placeOverCaret);
  const emojiSuggestionsRef = useRef<HTMLElement>(null);
  useFollowCaret(
    emojiSuggestionsRef,
    typedEmoji === null
      ? null
      : { editor: typedEmoji.editor, position: typedEmoji.from },
    placeListAtCaret,
  );
  // What each value is called, for the preview a folded set of versions
  // shows of what it holds.
  const inlineValueText = inlineValuesProp?.text;
  const tokenLabel = useMemo(
    () => (valueId: string) => inlineValueText?.(valueId),
    [inlineValueText],
  );
  // The schema these extensions make, worked out before there is an editor to
  // ask. A value has to be flattened against the marks the field will actually
  // have, and the first value is read while the editor is being built.
  const editorSchema = useMemo(
    () => getSchema(editorExtensions),
    [editorExtensions],
  );

  // What the field holds and the host has not been told about. `changeMode`
  // decides how long that lasts: on `input` it is over as soon as the update
  // is reported, and on `blur` it lasts until the caret leaves. For as long
  // as it lasts, this is the only copy of the researcher's typing there is.
  const unemittedDocumentRef = useRef<JSONContent | null>(null);
  const syncedEditorRef = useRef<Editor | null>(null);
  // Where focus was as the field appeared. The editor takes `autoFocus` a
  // tick after it mounts, and focus that has moved on meanwhile — to a field
  // the researcher clicked, say — is theirs, not the editor's to take back.
  const [focusAtMount] = useState(() =>
    typeof document === 'undefined' ? null : document.activeElement,
  );
  // Read as each editor is created (`startHistoryFrom`).
  const historyStartRef = useRef(historyStart);
  useLayoutEffect(() => {
    historyStartRef.current = historyStart;
  });
  // The value kept outside the document whose changes are steps of this
  // field's history, if the host has one; read as each editor is created and
  // as each of its transactions is made.
  const outsideHistory = outsideHistoryProp ?? null;
  const outsideHistoryRef = useRef(outsideHistory);
  useLayoutEffect(() => {
    outsideHistoryRef.current = outsideHistory;
  });
  // The field as a whole, which focus has left when it leaves this.
  const fieldRef = useRef<HTMLDivElement>(null);
  // The consumer's `onActivate`, read when a pill is activated.
  const onActivateRef = useRef(onActivateVersions);
  useLayoutEffect(() => {
    onActivateRef.current = onActivateVersions;
  });
  const [activateVersions] = useState(
    (): RichTextVersionsActivate => (handle) => onActivateRef.current?.(handle),
  );
  // What a case is called, read when a pill's tooltip is drawn.
  const caseLabelRef = useRef(versionsOption?.caseLabel);
  useLayoutEffect(() => {
    caseLabelRef.current = versionsOption?.caseLabel;
  });
  const [caseLabel] = useState(
    () => (meta: unknown, key: string) => caseLabelRef.current?.(meta, key),
  );
  // How a value is drawn, for the pill of conditional text.
  const [valueSpec] = useState(
    () => (valueId: string) => sources.inlineValues.current()?.spec(valueId),
  );
  // What a version's Show field (`RichTextVersionField`) is made with: one
  // line, the marks and values of the field, emoji, and the field's history.
  const showFieldState = getInputState({ disabled, readOnly });
  const versionField = useMemo(
    (): VersionFieldSupport => ({
      createExtensions: ({
        onTrigger: showTrigger,
        insertCommand: showInsertCommand,
        placeholder: showPlaceholder,
      }) =>
        createCustomExtensions({
          headingLevels: [],
          enclosingHeadingDepth: 0,
          enableBold: options.bold,
          enableItalic: options.italic,
          enableBulletList: false,
          enableOrderedList: false,
          // The Show field's toolbar has no link button.
          enableLinks: false,
          enableThematicBreak: false,
          singleLine: true,
          placeholder: () => showPlaceholder(),
          placeholderWhenReadOnly: true,
          inlineValues: offersInlineValues ? sources.inlineValues : undefined,
          interfaceLang: intl.locale,
          versions: offersVersions,
          ...(showTrigger !== undefined && { trigger: INSERT_TRIGGER }),
          onTrigger: showTrigger ?? (() => undefined),
          emojiSuggestions,
          ...(offersEmoji && { insertCommand: showInsertCommand }),
          history: sharedHistory,
        }),
      bold: options.bold,
      italic: options.italic,
      ...(offersEmoji && {
        emoji: {
          label: intl.formatMessage(messages.emoji),
          description: intl.formatMessage(messages.emojiDescription),
          menuLabel: intl.formatMessage(messages.emojiMenu),
        },
      }),
      placeholder: emptyVersionText,
      containerClassName: editorContainerVariants({
        state: showFieldState,
        singleLine: true,
      }),
      contentClassName: editorContentVariants({
        singleLine: true,
        // In settings, it has less room than a field of its own.
        className: 'ps-4',
      }),
      flush: (next) => {
        if (next instanceof Node && fieldRef.current?.contains(next)) return;
        const pending = unemittedDocumentRef.current;
        if (changeModeRef.current !== 'blur' || pending === null) return;
        unemittedDocumentRef.current = null;
        onChangeRef.current?.(pending);
      },
    }),
    [
      options.bold,
      options.italic,
      offersInlineValues,
      sources,
      intl,
      offersVersions,
      emojiSuggestions,
      sharedHistory,
      offersEmoji,
      emptyVersionText,
      showFieldState,
    ],
  );
  const nestedEditing = useMemo(
    () => ({
      extensions: versionExtensions,
      editable: !disabled && !readOnly,
      onFocusEditor: setVersionEditor,
      tokenLabel,
      onActivate: activateVersions,
      valueSpec,
      versionField,
      caseLabel,
    }),
    [
      versionExtensions,
      disabled,
      readOnly,
      setVersionEditor,
      tokenLabel,
      activateVersions,
      valueSpec,
      versionField,
      caseLabel,
    ],
  );

  const editor = useEditor(
    {
      editorProps: {
        attributes: editorAttributes,
      },
      extensions: editorExtensions,
      // Flattened here rather than after the editor exists: `useEditor` reads
      // this option itself, and reading a value with a block the single-line
      // schema has no type for is what loses it. `onCreate` is too late twice
      // over — it fires a tick after the field has painted, and by then the
      // document it would flatten is already empty.
      content:
        value === undefined
          ? value
          : singleLine
            ? oneLineDocumentOf(value, editorSchema)
            : documentInSchema(value, editorSchema),
      editable: !disabled && !readOnly,
      autofocus: false,
      // Changing what the field offers rebuilds the editor around a new
      // schema, and it is rebuilt from what the field holds — which on
      // `changeMode="blur"` is a whole sentence ahead of `value` by design.
      // Seeding the replacement from the value instead threw that sentence
      // away mid-edit. This runs as each editor is created, against its own
      // schema and before its document is read, so it swaps in the unemitted
      // document when there is one.
      onBeforeCreate: ({ editor: creating }) => {
        const unemitted = unemittedDocumentRef.current;
        if (unemitted === null) return;
        creating.setOptions({
          content: singleLine
            ? oneLineDocumentOf(unemitted, creating.schema)
            : documentInSchema(unemitted, creating.schema),
        });
      },
      onCreate: ({ editor: created }) => {
        const start = historyStartRef.current;
        startHistoryFrom(
          created,
          start === undefined
            ? undefined
            : singleLine
              ? oneLineDocumentOf(start, created.schema)
              : documentInSchema(start, created.schema),
          outsideHistoryRef.current,
        );
        if (!autoFocus) {
          placeUnplacedCaret(created);
          return;
        }
        const active = document.activeElement;
        const focusMovedOn =
          active !== null &&
          active !== document.body &&
          active !== focusAtMount &&
          !created.view.dom.contains(active);
        if (focusMovedOn) return;
        // Here and now: the focus command waits another frame, by when the
        // researcher may already be somewhere else.
        const { state, view } = created;
        // The end of the last text, where there is any: text that ends in a
        // block (a file, a rule) would otherwise open with that block
        // selected, and its settings showing, rather than a caret.
        const end = state.doc.resolve(state.doc.content.size);
        view.dispatch(
          state.tr.setSelection(
            Selection.findFrom(end, -1, true) ?? Selection.atEnd(state.doc),
          ),
        );
        view.focus();
      },
      onUpdate: ({ editor: updateEditor, transaction }) => {
        // Undo or Redo of a change kept outside the document leaves the
        // document as it was: nothing to report.
        if (isOutsideChangeOnly(transaction)) return;
        const updated = updateEditor.getJSON();

        if (changeModeRef.current === 'input') {
          unemittedDocumentRef.current = null;
          onChangeRef.current?.(updated);
          return;
        }

        unemittedDocumentRef.current = updated;
      },
      onTransaction: ({ editor: changed, transaction }) => {
        notePlacedCaret(changed, transaction);
        outsideHistoryRef.current?.noteTransaction(transaction);
      },
      onFocus: ({ editor: focused }) => {
        caretPlaced.add(focused);
        setVersionEditor(null);
      },
      onBlur: ({ editor: blurEditor }) => {
        if (changeModeRef.current === 'blur') {
          unemittedDocumentRef.current = null;
          onChangeRef.current?.(blurEditor.getJSON());
        }
      },
    },
    [autoFocus, editorExtensions],
  );
  // Every value is drawn again when what the consumer draws them as changes.
  const inlineValuesVersion = inlineValuesProp?.version;
  const drawnVersionRef = useRef(inlineValuesVersion);
  useLayoutEffect(() => {
    if (drawnVersionRef.current === inlineValuesVersion) return;
    drawnVersionRef.current = inlineValuesVersion;
    redrawInlineValues(sources.inlineValues);
  });
  useLayoutEffect(() => {
    sharedHistory.attach(editor);
  }, [sharedHistory, editor]);
  useLayoutEffect(() => {
    if (outsideHistory === null) return undefined;
    outsideHistory.attach(editor);
    return () => outsideHistory.detach(editor);
  }, [outsideHistory, editor]);
  // The fields show which of them is being written only while the
  // researcher is working in the field.
  useLayoutEffect(() => {
    if (editor !== null && offersFieldBlocks) {
      setFieldBlocksWriting(editor, isActive);
    }
  }, [editor, offersFieldBlocks, isActive]);

  const working = !isDisabled && (isActive || blockSettingsOpen);
  const inlineSelected = useInlineSelected(editor);
  const focusedPart =
    isActive && !isDisabled && inlineSelected
      ? 'inline'
      : !isDisabled && blockFocused
        ? 'block'
        : undefined;

  const target =
    versionEditor !== null && !versionEditor.isDestroyed
      ? versionEditor
      : editor;

  // Track editor state changes to update toolbar button states. Read from
  // the editor being written in now, not the one the hook was last told of:
  // told of a version's editor as the caret moves into it, the hook keeps
  // the field's own editor until the version's next transaction.
  const editorState = useEditorState({
    editor: target,
    selector: () => {
      const e = target;
      return {
        isBold: e?.isActive('bold') ?? false,
        isItalic: e?.isActive('italic') ?? false,
        isH1: e?.isActive('heading', { level: 1 }) ?? false,
        isH2: e?.isActive('heading', { level: 2 }) ?? false,
        isH3: e?.isActive('heading', { level: 3 }) ?? false,
        isH4: e?.isActive('heading', { level: 4 }) ?? false,
        isLink: e?.isActive('link') ?? false,
        isBulletList: e?.isActive('bulletList') ?? false,
        isOrderedList: e?.isActive('orderedList') ?? false,
        // Whether each control's command can run at the selection, as
        // `editor.can()` says: the same command the control, its keys and
        // its Markdown typing rule run, so each is available exactly where
        // what it does can happen (see `allowedHere`).
        can: availableAt(e, headingLevels, fieldBlockText),
        place: caretPlaceOf(e),
      };
    },
  });
  // The field's editor keeps the history, of edits in its versions too.
  const historyState = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e?.can().undo() ?? false,
      canRedo: e?.can().redo() ?? false,
    }),
  });

  useEffect(() => {
    // A destroyed editor keeps its last document but nothing to change it
    // with: `destroy` drops the schema and the command manager. Changing what
    // the field offers — the single-line restriction included — rebuilds the
    // editor, and this effect runs once more against the outgoing one before
    // the new one arrives.
    if (!editor || editor.isDestroyed) return undefined;

    const rebuilt = syncedEditorRef.current !== editor;
    syncedEditorRef.current = editor;

    // A rebuild that carried edits the host has not seen: the field now holds
    // a document the outgoing schema could not express — the researcher's own
    // words, flattened. Report it, and reconcile nothing this pass. `value` is
    // what the host held a keystroke ago, and comparing against it here is
    // what threw those words away.
    if (rebuilt && unemittedDocumentRef.current !== null) {
      unemittedDocumentRef.current = null;
      onChangeRef.current?.(editor.getJSON());
      return undefined;
    }

    if (value === undefined) {
      return afterEffects(() => {
        if (!editor.isDestroyed && !editor.isEmpty) {
          showHostDocument(editor, null);
        }
      });
    }

    // Don't overwrite the editor mid-edit; the effect re-runs on blur
    // (isFocused is a dependency) to apply any value change deferred here.
    if (isFocused) return undefined;

    // The document comparison is the ONLY guard. A one-shot "ignore the next
    // sync" flag used to sit here as well, meant to swallow the echo of this
    // editor's own emission — but the echo is already a no-op below, and the
    // flag swallowed whichever sync happened to arrive next, which need not be
    // that echo. A host clearing or replacing the value from outside was
    // silently discarded, and the editor went on showing a document the form
    // store no longer held (#1393). Keying the flag on the emitted document
    // instead is no better: it then refuses a host that legitimately sends the
    // same document back, which is exactly what undo-then-redo does.
    // Compared as the editor will hold it, not as the host sent it: a
    // single-line field flattens what it is given, so a host that keeps
    // sending two paragraphs would otherwise never match and the document
    // would be replaced again on every pass.
    // Compared as documents, not as JSON: the host's JSON can leave out an
    // attribute that has its default value (a field with no input control),
    // which the editor's JSON writes out, and the two are then the same
    // document. Showing an equal document changes nothing on screen
    // (`showHostDocument` replaces only what differs, so the caret and a
    // selected field stay where they are), but it starts the history again:
    // each time the host sent back the editor's own document, the
    // researcher's edits would be taken out of Undo.
    return afterEffects(() => {
      if (editor.isDestroyed) return;
      const incoming = singleLine
        ? asOneLine(value, editor.schema)
        : documentInSchema(value, editor.schema);
      if (!documentFor(editor, incoming).eq(editor.state.doc)) {
        showHostDocument(editor, incoming);
      }
    });
  }, [editor, value, isFocused, singleLine]);

  // A LAYOUT effect: the editable flag lives in the DOM as `contenteditable`,
  // and a non-editable ProseMirror node carries no tabindex, so it cannot take
  // focus at all. `useForm` sends focus to the first errored control from a
  // layout effect of its own; a passive effect here would still be holding
  // `contenteditable="false"` from the submitting render at that moment, and
  // the focus call would silently land on `<body>`. Child layout effects run
  // before the form's, so this puts the DOM back in step first.
  useLayoutEffect(() => {
    if (editor) {
      // `emitUpdate: false` — becoming disabled or read-only is not an edit.
      // TipTap's `setEditable` emits an update by default, which reported the
      // editor's current document back to the host as a change. Every form
      // disables its fields while submitting, so that turned a submit into a
      // write of whatever the editor happened to be showing — resurrecting a
      // value the host had already replaced.
      editor.setEditable(!disabled && !readOnly, false);
    }
  }, [editor, disabled, readOnly]);

  useEffect(() => {
    if (editor) {
      editor.setOptions({
        editorProps: {
          attributes: editorAttributes,
        },
      });
    }
  }, [editor, editorAttributes]);

  // A popover outlives the button that opened it. Disabling the trigger says
  // nothing about the panel already on screen: its URL box and its Apply and
  // Remove buttons are in a portal of their own, and they went on running
  // editor commands against a field the host had just made read-only —
  // reporting the result back as a change a researcher had made. So the
  // popover is closed when the field stops being one anybody can edit.
  // Adjusted during render rather than after a commit: the panel is gone in
  // the same paint that disables the field, and cannot reappear on re-enable.
  if (isDisabled && (isLinkPopoverOpen || linkValidationMessage !== '')) {
    setIsLinkPopoverOpen(false);
    setLinkValidationMessage('');
  }

  const latestEditor = useRef(editor);
  useLayoutEffect(() => {
    latestEditor.current = editor;
  });

  // Through the same command as everything else put in at the caret
  // (`insertAtCaret`), which puts it only where it can stand.
  // Gives back the editor it went into, that editor's state before it, and
  // whether it replaced a typed trigger (`{` or `:`) rather than coming from
  // the toolbar; or null where it went into none. What can be taken back (an
  // inline value, `placedInlineValue`) goes in as a step of its own in the
  // undo history (`ownUndoStep`).
  const insertItem = (
    item: RichTextEmojiMenuItem,
    ownUndoStep = false,
  ): Readonly<{ into: Editor; before: EditorState; typed: boolean }> | null => {
    const insertion = (range?: Readonly<{ from: number; to: number }>) => {
      const command = insertAtCaret(item.content, range);
      return ownUndoStep ? asOwnUndoStep(command) : command;
    };
    // Where the caret is now: the editor picked in may have been replaced
    // by one holding the same document while the menu was open.
    const opened = triggered;
    const picked = target;
    if (picked === null) return null;
    const pickedRange = {
      from: picked.state.selection.from,
      to: picked.state.selection.to,
    };
    const pickedInField = picked === editor;
    setTriggered(null);
    setOpenMenu(null);
    if (opened !== null && !opened.editor.isDestroyed) {
      const { editor: into, position } = opened;
      // The trigger that was typed is replaced, if it is still there.
      const typed =
        opened.typed.length > 0 &&
        into.state.doc.textBetween(
          position,
          Math.min(position + opened.typed.length, into.state.doc.content.size),
        ) === opened.typed;
      const before = into.state;
      into
        .chain()
        .focus()
        .command(
          insertion({
            from: position,
            to: typed ? position + opened.typed.length : position,
          }),
        )
        .run();
      setCaretReturnsTo(into);
      return { into, before, typed: true };
    }
    // The field's editor as it is now: the one picked in may have been
    // replaced since, without yet knowing it.
    const into =
      pickedInField || picked.isDestroyed ? latestEditor.current : picked;
    if (into === null || into.isDestroyed) return null;
    // The same place in the editor that took the picked one's place, when
    // that was the field's own; otherwise wherever its caret is.
    if (into !== picked && pickedInField) {
      const size = into.state.doc.content.size;
      into.commands.setTextSelection({
        from: Math.min(pickedRange.from, size),
        to: Math.min(pickedRange.to, size),
      });
    }
    const before = into.state;
    into.chain().focus().command(insertion()).run();
    setCaretReturnsTo(into);
    return { into, before, typed: false };
  };
  // What the toolbar put in is scrolled to the middle of the page; what
  // replaced a typed trigger keeps ProseMirror's own scroll.
  const insertItemFromMenu = (
    item: RichTextEmojiMenuItem,
    ownUndoStep = false,
  ) => {
    const inserted = insertItem(item, ownUndoStep);
    if (inserted !== null && !inserted.typed) revealInserted(inserted.into);
    return inserted;
  };
  // Opened by an item of the Insert menu: beside the menu's button, or at
  // the caret where the menu was opened there.
  const openMenuAt = (menu: 'emoji' | 'list', at: CaretAt | null) => {
    setTriggered(at === null ? null : { ...at, typed: '' });
    setCaretReturnsTo(at === null ? null : at.editor);
    setOpenMenu(menu);
  };
  const openEmojiMenu = (at: CaretAt | null) => {
    askForEmoji();
    openMenuAt('emoji', at);
  };
  const closeOpenMenu = () => {
    setOpenMenu(null);
    setTriggered(null);
  };
  // The commands the consumer is given (`commandsRef`, and the insert tools'
  // `commands`): one object for the field's life, whose commands act through
  // what was last drawn, on the field's own editor as it is when they run
  // (it may have been rebuilt since).
  const drawnCommands = useRef<RichTextCommands | null>(null);
  const currentEditor = () => {
    const into = latestEditor.current;
    return into === null || into.isDestroyed || !into.isEditable ? null : into;
  };
  // The text being written: a version's, or else the field's.
  const writingIn = () =>
    target !== null && !target.isDestroyed && target.isEditable
      ? target
      : currentEditor();
  useLayoutEffect(() => {
    drawnCommands.current = {
      insertInlineValue: (valueId, inserting = {}) => {
        if (!offersInlineValues || isDisabled) return;
        const inserted = insertItemFromMenu(
          {
            id: valueId,
            label: valueId,
            content: {
              type: INLINE_VALUE_NODE,
              attrs: {
                id: valueId,
                ...(inserting.data !== undefined && { data: inserting.data }),
              },
            },
          },
          true,
        );
        if (inserted !== null) {
          placedInlineValue(inserted.into, inserted.before, valueId, inserting);
        }
      },
      insertContent: (content) => {
        if (isDisabled) return;
        insertItem({ id: 'content', label: '', content });
      },
      // Each in the text being written, a version's or else the field's,
      // at its caret, and only where it can go there: a version's line
      // takes no field or conditional section.
      insertFieldBlock: (attrs) => {
        const into = writingIn();
        if (into === null || !offersFieldBlocks) return null;
        return elementAt(
          into,
          insertFieldBlockInto(into, attrs, fieldBlockText),
        );
      },
      insertConditionalSection: (meta, cases) => {
        const into = writingIn();
        if (into === null || !offersConditionalSections) return null;
        return elementAt(into, insertConditionalSection(into, meta, cases));
      },
      insertVersions: (insert) => {
        const into = writingIn();
        if (into === null || !offersVersions || isDisabled) return null;
        const before = into.state;
        if (!into.commands.command(asOwnUndoStep(versionsInsertion(insert)))) {
          return null;
        }
        const position = into.state.selection.from;
        recordInsertion(into, before, position);
        // Here and now: the settings that open take focus from it.
        into.view.focus();
        revealInserted(into, position);
        openVersionsSettings(into, position);
        return elementAt(into, position);
      },
      removeInlineValues: (valueId) => {
        const into = currentEditor();
        if (into === null) return;
        const ranges: { from: number; to: number }[] = [];
        into.state.doc.descendants((node, position) => {
          if (
            node.type.name === INLINE_VALUE_NODE &&
            node.attrs.id === valueId
          ) {
            ranges.push({ from: position, to: position + node.nodeSize });
          }
          return true;
        });
        if (ranges.length === 0) return;
        into
          .chain()
          .focus()
          .command(({ tr }) => {
            // From the end, so each range is still where it was found.
            for (const range of ranges.toReversed()) {
              tr.delete(range.from, range.to);
            }
            return true;
          })
          .run();
      },
      refreshInlineValueData: (refresh) => {
        const into = currentEditor();
        if (into !== null) refreshInlineValueDataIn(into, refresh);
      },
      focus: () => {
        if (target === null || target.isDestroyed) return;
        // Here and now, not through the focus command, which waits for the
        // next frame: a menu or list that has just closed took focus with
        // it, and keys typed before that frame reached no element at all.
        target.view.focus();
        if (target.view.hasFocus()) {
          target.commands.scrollIntoView();
          return;
        }
        // Behind a modal dialog that is still closing, the page is inert and
        // the text cannot take focus yet: the focus command tries again on
        // the next frame.
        target.commands.focus();
      },
      returnFocus: () => handCaretBack(editor) && insertButtonRef.current,
    };
  });
  const [commands] = useState((): RichTextCommands => ({
    insertInlineValue: (valueId, inserting) =>
      drawnCommands.current?.insertInlineValue(valueId, inserting),
    insertContent: (content) => drawnCommands.current?.insertContent(content),
    insertFieldBlock: (attrs) =>
      drawnCommands.current?.insertFieldBlock(attrs) ?? null,
    insertConditionalSection: (meta, cases) =>
      drawnCommands.current?.insertConditionalSection(meta, cases) ?? null,
    insertVersions: (insert) =>
      drawnCommands.current?.insertVersions(insert) ?? null,
    removeInlineValues: (valueId) =>
      drawnCommands.current?.removeInlineValues(valueId),
    refreshInlineValueData: (refresh) =>
      drawnCommands.current?.refreshInlineValueData(refresh),
    focus: () => drawnCommands.current?.focus(),
    returnFocus: () => drawnCommands.current?.returnFocus() ?? null,
  }));
  useImperativeHandle(commandsRef, () => commands, [commands]);
  // What the removal of an element from the text (`removalMark`) was as a
  // press on Undo or Redo began; null between presses.
  const historyPress = useRef<Readonly<{ mark: object | undefined }> | null>(
    null,
  );

  if (!editor) {
    return null;
  }

  const actOn = target ?? editor;
  // Each control is available where its command can run at the caret (see
  // `availableAt`), in a field that can be edited.
  const available = editorState.can;

  const activeHeadingLevel = (): HeadingLevel | undefined => {
    if (editorState.isH1) return 1;
    if (editorState.isH2) return 2;
    if (editorState.isH3) return 3;
    if (editorState.isH4) return 4;
    return undefined;
  };

  const activeList: ListKind | undefined = editorState.isBulletList
    ? 'bullet'
    : editorState.isOrderedList
      ? 'ordered'
      : undefined;

  const prepareLinkPopoverState = () => {
    const previousHref = actOn.getAttributes('link').href;
    // As a bookmark, so that a caret between blocks (a gap) comes back as
    // that, not as a text caret where there is no line.
    linkSelectionRef.current = actOn.state.selection.getBookmark();
    setLinkHref(typeof previousHref === 'string' ? previousHref : '');
    setIsEditingExistingLink(typeof previousHref === 'string');
    setLinkValidationMessage('');
  };

  const setLinkPopoverOpen = (open: boolean) => {
    if (open) {
      prepareLinkPopoverState();
    }

    if (!open) {
      setLinkValidationMessage('');
    }

    setIsLinkPopoverOpen(open);
  };

  const restoreLinkSelection = ({
    extendLinkRange = false,
  }: { extendLinkRange?: boolean } = {}) => {
    const selection = linkSelectionRef.current;
    const chain = actOn.chain().focus();

    if (selection) {
      chain.command(({ tr }) => {
        tr.setSelection(selection.resolve(tr.doc));
        return true;
      });
    }

    if (extendLinkRange) {
      return chain.extendMarkRange('link');
    }

    return chain;
  };

  const applyLink = () => {
    const linkInput = linkInputRef.current;

    if (linkInput && !linkInput.checkValidity()) {
      setLinkValidationMessage(linkInput.validationMessage);
      linkInput.reportValidity();
      return;
    }

    const trimmedHref = (linkInputRef.current?.value ?? linkHref).trim();

    restoreLinkSelection({
      extendLinkRange: isEditingExistingLink,
    })
      .setLink({ href: trimmedHref })
      .run();

    setLinkValidationMessage('');
    setIsLinkPopoverOpen(false);
  };

  const removeLink = () => {
    restoreLinkSelection({ extendLinkRange: true }).unsetLink().run();
    setLinkHref('');
    setIsEditingExistingLink(false);
    setIsLinkPopoverOpen(false);
  };

  const showHeadings = headingLevels.length > 0;
  // How a file is chosen, where the text can hold files as blocks.
  const pickAsset = holdsAssetBlocks ? assetBlocks?.pick : undefined;
  // A file is chosen in the consumer's picker, which takes focus and time,
  // and goes in where the caret was when it was asked for, in the field's
  // editor as it is by then.
  const pickAssetBlock = async (kind: RichTextAssetBlockKind) => {
    if (pickAsset === undefined) return;
    const askedAt = editor.state.selection.toJSON();
    const assetId = await pickAsset(kind);
    const into = latestEditor.current;
    if (assetId === undefined || into === null || into.isDestroyed) return;
    if (!into.isEditable) return;
    // Where the selection was when the file was asked for, whatever it was
    // (a caret, a selected block, a gap), or the end of the text where the
    // document has changed under it since.
    let asked: Selection;
    try {
      asked = Selection.fromJSON(into.state.doc, askedAt);
    } catch {
      asked = Selection.atEnd(into.state.doc);
    }
    const inserted = into
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setSelection(asked);
        return true;
      })
      .command(assetBlockInsertion(assetId))
      .run();
    if (inserted) revealInserted(into);
  };
  const highlighted =
    typedEmoji === null ? undefined : suggestions[typedEmoji.index];

  const showHistory = options.history;
  // Undone or redone in the field's history, with the caret handed back to
  // the editor it was in: a version's, while that version is still there.
  // A press that closes the list or settings of an element that is removed
  // when they close (such as a field that still has no attribute) removes
  // that element before the press reaches the button: it is taken back out
  // as if it had never been put in (`takeBackInsertion`), or, where the text
  // has changed since it went in, removed as an ordinary change. Either way
  // the press has already made one change, so it does nothing more: one
  // press, one step. Otherwise the undo would bring back the element that
  // the same press removed.
  const noteHistoryPress = () => {
    historyPress.current = { mark: removalMark(editor) };
  };
  const stepInHistory = (step: 'undo' | 'redo') => {
    if (actOn === editor) {
      editor.chain().focus()[step]().run();
      return;
    }
    editor.commands[step]();
    if (!actOn.isDestroyed) actOn.commands.focus();
  };
  const actInHistory = (step: 'undo' | 'redo', event: ReactMouseEvent) => {
    const press = historyPress.current;
    historyPress.current = null;
    // A click from the keyboard (detail 0) has no press to compare with.
    if (
      event.detail > 0 &&
      press !== null &&
      elementRemovedSince(editor, press.mark)
    ) {
      return;
    }
    stepInHistory(step);
  };

  const place = editorState.place;
  const undoUnavailable = isDisabled || !historyState?.canUndo;
  const redoUnavailable = isDisabled || !historyState?.canRedo;
  const historyItems = showHistory
    ? [
        <ToolbarButton
          key="undo"
          disabled={undoUnavailable}
          tip={{
            name: intl.formatMessage(toolbarMessages.undo),
            shortcut: 'Mod-z',
            ...(undoUnavailable && {
              reason: intl.formatMessage(toolbarMessages.nothingToUndo),
            }),
          }}
          onPointerDownCapture={noteHistoryPress}
          onClick={(event) => actInHistory('undo', event)}
        >
          <Undo aria-hidden />
        </ToolbarButton>,
        <ToolbarButton
          key="redo"
          disabled={redoUnavailable}
          tip={{
            name: intl.formatMessage(toolbarMessages.redo),
            shortcut: 'Mod-Shift-z',
            ...(redoUnavailable && {
              reason: intl.formatMessage(toolbarMessages.nothingToRedo),
            }),
          }}
          onPointerDownCapture={noteHistoryPress}
          onClick={(event) => actInHistory('redo', event)}
        >
          <Redo aria-hidden />
        </ToolbarButton>,
      ]
    : [];

  // Nothing in a field that cannot be edited changes its text, and neither
  // does the style of a line that cannot be a block of its own, such as a
  // version's or a field's question.
  const textStyleUnavailable = isDisabled || !available.textStyle;
  const pickTextStyle = (level: HeadingLevel | undefined) => {
    // The editor is asked as well as this render: a list that is closing is
    // still drawn for a moment as it was when it was open, and a choice made
    // in that moment would arrive with what was true then.
    if (textStyleUnavailable || !editor.isEditable) return false;
    if (level === undefined) actOn.chain().focus().setParagraph().run();
    // A heading made from the toolbar is scrolled to the middle of the page,
    // as everything the toolbar puts in is (`revealInserted`).
    else if (actOn.chain().focus().setHeading({ level }).run()) {
      revealInserted(actOn);
    }
    return true;
  };
  const textStyleItems = showHeadings
    ? [
        <TextStyleMenu
          key="textStyle"
          levels={headingLevels}
          active={activeHeadingLevel()}
          place={place}
          unavailable={textStyleUnavailable}
          onPick={pickTextStyle}
        />,
      ]
    : [];

  const toggleMark = (mark: FormattingMark) => {
    if (mark === 'bold') actOn.chain().focus().toggleBold().run();
    else actOn.chain().focus().toggleItalic().run();
  };
  const pressMark = (mark: FormattingMark) => {
    // Here and now: the focus command waits for the next frame, and what was
    // typed before it would go to the button, where a space presses it again.
    // Not for Italic in the More menu: the open menu would take the focus back,
    // and the focus command does nothing later if the text already has it.
    actOn.view.focus();
    toggleMark(mark);
  };
  const boldButton = options.bold && (
    <MarkButton
      key="bold"
      mark="bold"
      active={editorState.isBold}
      disabled={isDisabled || !available.bold}
      onToggle={pressMark}
    />
  );
  const italicButton = options.italic && (
    <MarkButton
      key="italic"
      mark="italic"
      active={editorState.isItalic}
      disabled={isDisabled || !available.italic}
      onToggle={pressMark}
    />
  );

  const lists = {
    offered: options.lists,
    active: activeList,
    available: {
      bullet: !isDisabled && available.bulletList,
      ordered: !isDisabled && available.orderedList,
    },
    onPick: (kind: ListKind) => {
      const chain = actOn.chain().focus();
      const changed = (
        kind === 'bullet' ? chain.toggleBulletList() : chain.toggleOrderedList()
      ).run();
      // A list made from the toolbar is scrolled to the middle of the page
      // (`madeListAt`); one taken away is not.
      if (changed && activeList !== kind) {
        revealInserted(actOn, madeListAt(actOn));
      }
    },
  };
  const showLists = options.lists.bullet || options.lists.ordered;

  // A link, only on words that can carry one: not in a field's question or
  // hint.
  const linkUnavailable = isDisabled || !available.link;
  const linkName = intl.formatMessage(
    editorState.isLink ? toolbarMessages.editLink : toolbarMessages.addLink,
  );
  const linkPopover = {
    // Closed by the render that makes the field unavailable, not by the
    // effect that follows it: an effect leaves one commit in which the panel
    // is on screen with its controls live.
    open: isLinkPopoverOpen && !linkUnavailable,
    onOpenChange: setLinkPopoverOpen,
  };
  const linkForm = (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        applyLink();
      }}
    >
      <label className="font-heading text-sm font-bold" htmlFor={linkInputId}>
        {intl.formatMessage(messages.linkUrlLabel)}
      </label>
      <InputField
        ref={linkInputRef}
        id={linkInputId}
        name={linkInputId}
        type="url"
        // What the interview draws as a link (see `linkAddress`); the
        // browser reports any other address as it reports a typing
        // mistake.
        pattern={LINK_ADDRESS_PATTERN}
        required
        value={linkHref}
        onChange={(nextHref) => {
          setLinkHref(nextHref ?? '');
          setLinkValidationMessage('');
        }}
        onInvalid={(event) => {
          setLinkValidationMessage(event.currentTarget.validationMessage);
        }}
        placeholder={intl.formatMessage(messages.linkUrlPlaceholder)}
        size="sm"
        autoFocus
        aria-invalid={Boolean(linkValidationMessage)}
        aria-describedby={linkValidationMessage ? linkErrorId : undefined}
      />
      <div
        id={linkErrorId}
        className="text-destructive-ink min-h-5 text-sm leading-snug"
        aria-live="polite"
      >
        {linkValidationMessage}
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="text"
          color="destructive"
          icon={<Trash2 />}
          aria-label="Remove link"
          disabled={!isEditingExistingLink}
          onClick={removeLink}
        >
          {intl.formatMessage(messages.removeLinkShort)}
        </Button>
        <Button
          type="submit"
          size="sm"
          color="primary"
          icon={<Check />}
          aria-label="Apply link"
          onClick={(event) => {
            event.preventDefault();
            applyLink();
          }}
        >
          {intl.formatMessage(messages.applyLinkShort)}
        </Button>
      </div>
    </form>
  );
  const linkButton = options.links && (
    <Popover key="link" {...linkPopover}>
      {/*
        The trigger is told as well as the button it renders. A disclosure
        works out its own availability, and left to itself this one counts as
        available while every one of its siblings is not:
        `aria-disabled="false"`, undimmed, and ready to open on a press.
      */}
      <PopoverTrigger asChild disabled={linkUnavailable}>
        <ToolbarButton
          disabled={linkUnavailable}
          tip={{
            name: linkName,
            ...(linkUnavailable && {
              reason: intl.formatMessage(toolbarMessages.linkNotHere, {
                place,
              }),
            }),
          }}
          // No `aria-pressed`: PopoverTrigger makes this a disclosure, and a
          // disclosure must not also claim to be a toggle. Whether a link is
          // present is already carried by the accessible name; `selected`
          // gives the selected look without an ARIA state.
          selected={editorState.isLink}
          onMouseDown={(event) => {
            event.preventDefault();
            prepareLinkPopoverState();
          }}
        >
          <Link aria-hidden />
        </ToolbarButton>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        className="w-80"
        aria-label={linkName}
      >
        {linkForm}
      </PopoverContent>
    </Popover>
  );
  // What the consumer's insert tools are drawn with.
  const insertAbility: RichTextInsertAbility = {
    commands,
    canInsertFieldBlocks:
      !isDisabled && offersFieldBlocks && available.fieldBlock,
    canInsertConditionalSections:
      !isDisabled && offersConditionalSections && available.conditionalSection,
    canInsertVersions: !isDisabled && offersVersions && available.versions,
    canInsertInline: !isDisabled && available.text,
    versionPlace: versionPlaceOf(triggered?.editor ?? actOn),
    openList: (at) => openMenuAt('list', at),
  };
  const insertState: RichTextInsertState = {
    ...insertAbility,
    list:
      openMenu === 'list' && !isDisabled
        ? {
            anchor: triggered === null ? insertButtonRef : caretAnchorRef,
            dismiss: closeOpenMenu,
          }
        : null,
  };

  // What the Insert menu offers, in the toolbar and at the caret: the
  // consumer's items and the field's own. The menu lists them by group.
  const insertItems: readonly RichTextInsertItem[] = [
    ...(insertToolsItems?.(insertAbility) ?? []),
    ...(pickAsset === undefined
      ? []
      : ASSET_BLOCK_ITEMS.map(({ kind, message, description, Icon }) => ({
          key: kind,
          group: 'media' as const,
          place: 'ownLine' as const,
          icon: <Icon />,
          label: intl.formatMessage(message),
          description: intl.formatMessage(description),
          disabled: isDisabled || !available.assetBlock,
          onSelect: () => void pickAssetBlock(kind),
        }))),
    ...(options.thematicBreak
      ? [
          {
            key: 'horizontalLine',
            group: 'media' as const,
            place: 'ownLine' as const,
            icon: <Minus />,
            label: intl.formatMessage(messages.horizontalLine),
            description: intl.formatMessage(messages.horizontalLineDescription),
            typed: '---',
            disabled: isDisabled || !available.rule,
            // The rule itself is scrolled to the middle of the page, not the
            // line after it that the caret moves to.
            onSelect: () => {
              let placed: number | undefined;
              const inserted = actOn
                .chain()
                .focus()
                .command(
                  ruleInsertion((position) => {
                    placed = position;
                  }),
                )
                .run();
              if (inserted) revealInserted(actOn, placed);
            },
          },
        ]
      : []),
    ...(offersEmoji
      ? [
          {
            key: 'emoji',
            group: 'symbol' as const,
            place: 'sentence' as const,
            icon: <Smile />,
            label: intl.formatMessage(messages.emoji),
            description: intl.formatMessage(messages.emojiDescription),
            typed: ':',
            disabled: isDisabled || !available.text,
            onSelect: openEmojiMenu,
          },
        ]
      : []),
  ];
  const insertContents = { items: insertItems, caretPlace: place };
  // The menu of everything that can be added, which is the only control that
  // adds something.
  const insertGroup = (look: ToolbarLook, more?: ReactNode) => ({
    key: 'insert',
    label: 'Insert',
    items: [
      insertItems.length > 0 && (
        <InsertMenu
          key="insertMenu"
          contents={insertContents}
          look={look}
          buttonRef={insertButtonRef}
          fieldUnavailable={isDisabled}
        />
      ),
      more,
    ],
  });

  // The toolbar's controls, in the order they are shown: what kind of block
  // the line is; how its words are marked, its list and its link; what can
  // be put in; and at the far end, what was done and can be undone. A field
  // of one line has no buttons for its history, whose keys still work.
  const fullToolbar: ToolbarContents = {
    start: [
      { key: 'textStyle', label: 'Text style', items: textStyleItems },
      {
        key: 'format',
        label: 'Format',
        items: [
          boldButton,
          italicButton,
          showLists && (
            <ListMenu
              key="list"
              lists={lists}
              place={place}
              fieldUnavailable={isDisabled}
            />
          ),
          linkButton,
        ],
      },
      insertGroup(singleLine ? 'icon' : 'labelled'),
    ],
    end: singleLine
      ? []
      : [{ key: 'history', label: 'History', items: historyItems }],
  };
  // Where the field is too narrow for all of them.
  const compactToolbar: ToolbarContents = {
    start: [
      {
        key: 'textStyle',
        label: 'Text style',
        items: textStyleItems,
        shrinks: true,
      },
      { key: 'format', label: 'Format', items: [boldButton] },
    ],
    end: [
      insertGroup(
        'icon',
        <ReactFragment key="more">
          <MoreMenu
            buttonRef={moreButtonRef}
            fieldUnavailable={isDisabled}
            {...(options.italic && {
              italic: {
                active: editorState.isItalic,
                disabled: isDisabled || !available.italic,
                onPick: () => toggleMark('italic'),
              },
            })}
            {...(showLists && { lists })}
            {...(options.links && {
              link: {
                active: editorState.isLink,
                disabled: linkUnavailable,
                onPick: () => setLinkPopoverOpen(true),
              },
            })}
            {...(showHistory && {
              history: {
                undo: {
                  disabled: undoUnavailable,
                  onPick: () => stepInHistory('undo'),
                },
                redo: {
                  disabled: redoUnavailable,
                  onPick: () => stepInHistory('redo'),
                },
              },
            })}
          />
          {options.links && (
            <Popover {...linkPopover}>
              <PopoverContent
                align="end"
                side="bottom"
                className="w-80"
                aria-label={linkName}
                anchor={moreButtonRef}
                finalFocus={moreButtonRef}
              >
                {linkForm}
              </PopoverContent>
            </Popover>
          )}
        </ReactFragment>,
      ),
    ],
  };
  const listAtCaret =
    !isDisabled &&
    ((typedCommand !== null &&
      matchInsertItems(insertItems, typedCommand.typed).length > 0) ||
      (typedEmoji !== null && suggestions.length > 0));
  const toolbar = (
    <EditorToolbar
      layout={singleLine ? 'inline' : 'bar'}
      full={fullToolbar}
      compact={compactToolbar}
      fieldLabel={props['aria-label']}
      fieldLabelledBy={props['aria-labelledby']}
      unavailable={isDisabled}
    />
  );

  return (
    <div
      ref={fieldRef}
      className={editorContainerVariants({
        state: inputState,
        singleLine,
        className,
      })}
      data-rich-text-field=""
      {...{ [RICH_TEXT_CARET_LIST]: listAtCaret || undefined }}
      data-block-frames-host={showsBlockFrames || undefined}
      data-working={working || undefined}
      data-focused-part={focusedPart}
      onFocus={(event) => {
        activeOnFocus();
        setIsFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        activeOnBlur(event);
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return;
        }
        // An edit in a version's own editor reaches the field's document
        // while the caret is in the version, after the field's editor has
        // already lost focus to it, so that editor's blur never reports it.
        // Leaving the field as a whole does.
        const pending = unemittedDocumentRef.current;
        if (changeModeRef.current === 'blur' && pending !== null) {
          unemittedDocumentRef.current = null;
          onChangeRef.current?.(pending);
        }
        setIsFocused(false);
        onBlur?.(event);
      }}
    >
      {/* Before the text it acts on, as it is seen: Shift-Tab from the text
          reaches it. The tools of a field of one line are after the text. */}
      {!singleLine && toolbar}
      <NestedEditingContext.Provider value={nestedEditing}>
        <BlockFramesContext.Provider
          value={showsBlockFrames ? blockFrames : null}
        >
          <AssetBlockFieldContext.Provider value={assetBlockField}>
            <FieldBlocksContext.Provider value={fieldBlocksField}>
              <ConditionalSectionsContext.Provider
                value={conditionalSectionsField}
              >
                <EditorContent
                  editor={editor}
                  className={editorContentVariants({
                    singleLine,
                    blockFrames: showsBlockFrames,
                  })}
                />
              </ConditionalSectionsContext.Provider>
            </FieldBlocksContext.Provider>
          </AssetBlockFieldContext.Provider>
        </BlockFramesContext.Provider>
      </NestedEditingContext.Provider>
      {showsBlockFrames && editor !== null && !isDisabled && (
        <BlockFrameLayer
          editor={editor}
          store={blockFrames}
          active={isActive}
        />
      )}
      {triggered !== null && (
        // Where a list was asked for in the text, for it to open beside.
        <AtCaret>
          {' '}
          <span
            ref={caretAnchorRef}
            aria-hidden
            className="pointer-events-none fixed w-0"
          />
        </AtCaret>
      )}
      {typedEmoji !== null && suggestions.length > 0 && !isDisabled && (
        // Beside the caret, under the name being typed (or above it, where
        // the window has no room below), while the keyboard stays in the
        // text: the arrow keys move through the list, Enter or Tab takes the
        // one highlighted, and Escape puts it away.
        <AtCaret>
          <Surface
            ref={emojiSuggestionsRef}
            floating
            noContainer
            spacing="xs"
            shadow="md"
            role="listbox"
            // Read only by a screen reader, and the emoji's names are
            // English too.
            lang="en"
            aria-label="Emoji suggestions"
            data-emoji-suggestions=""
            className="fixed z-3000 flex max-h-[min(18rem,calc(50dvh-2rem))] w-max max-w-72 flex-col"
            // The caret stays in the text when the list's padding or its
            // scrollbar is pressed.
            onMouseDown={(event) => event.preventDefault()}
          >
            <MenuScrollArea>
              {suggestions.map((suggestion, index) => (
                <div
                  key={suggestion.emoji}
                  ref={
                    index === typedEmoji.index
                      ? scrollOptionIntoView
                      : undefined
                  }
                  role="option"
                  aria-selected={index === typedEmoji.index}
                  tabIndex={-1}
                  data-highlighted={index === typedEmoji.index || undefined}
                  className={cx(
                    'flex cursor-default items-center gap-2 rounded-sm px-2 py-1 text-sm select-none',
                    'data-highlighted:bg-primary data-highlighted:text-primary-contrast',
                  )}
                  // Before the editor would lose the caret to the click.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pickEmoji(suggestion);
                  }}
                  // Highlighted where the pointer is moved, not where the list
                  // passes under a pointer that stays still: the list follows
                  // the caret as the text scrolls, and the browser tells the
                  // emoji it passes under that the pointer entered them.
                  onMouseMove={(event) => {
                    if (event.movementX === 0 && event.movementY === 0) return;
                    if (index !== typedEmoji.index) {
                      setTypedEmoji({ ...typedEmoji, index });
                    }
                  }}
                >
                  <span aria-hidden>{suggestion.emoji}</span>
                  <span
                    dir="ltr"
                    className="text-match-parent min-w-0 wrap-anywhere"
                  >
                    :{suggestion.names[0]}:
                  </span>
                </div>
              ))}
            </MenuScrollArea>
          </Surface>
        </AtCaret>
      )}
      {offersEmoji && (
        // The keyboard is in the text, not in the list, so the emoji
        // highlighted is said here. It is a live region with no role: it is
        // in every editor, and an empty `status` there would read as a notice
        // to anything that looks for one.
        <span
          aria-live="polite"
          aria-atomic="true"
          lang="en"
          className="sr-only"
        >
          {highlighted === undefined
            ? ''
            : `${highlighted.emoji} ${highlighted.names[0] ?? ''}`}
        </span>
      )}
      {offersInlineValues && (
        // Said as a value with parameters is left: what happened to it.
        <span
          aria-live="polite"
          aria-atomic="true"
          lang="en"
          className="sr-only"
        >
          {inlineValueAnnouncement}
        </span>
      )}
      {describesBlockKeys && (
        // What the editor's description says of its blocks' keys. Read only
        // by a screen reader, so in English.
        <p id={blockKeysId} lang="en" className="sr-only">
          {blockKeyDescription(offersFieldBlocks && available.fieldBlock)}
        </p>
      )}
      {offersEmoji && (
        <EmojiMenuPopover
          label={intl.formatMessage(messages.emojiMenu)}
          items={emojiMenuList}
          open={openMenu === 'emoji' && !isDisabled}
          onOpenChange={(open) => {
            if (!open) closeOpenMenu();
          }}
          anchor={triggered === null ? insertButtonRef : caretAnchorRef}
          // Closed by a pick, or opened in the text, the menu hands the
          // caret back to the text.
          finalFocus={commands.returnFocus}
          onPick={(item) => insertItemFromMenu(item)}
        />
      )}
      <InsertList draw={drawInsertList} insert={insertState} />
      {typedCommand !== null && !isDisabled && (
        <TypedInsertMenu
          command={typedCommand}
          contents={insertContents}
          onClose={closeTypedCommand}
          onKeys={onInsertCommandKeys}
        />
      )}
      {singleLine && toolbar}
      {editor !== null && !editor.isDestroyed && (
        <VersionsSettingsContext.Provider value={versionsSettings}>
          {settingsIn(editor, versionsSettings).map((settings) => (
            <VersionsSettingsShelf
              key={settings.handle.id}
              editor={editor}
              singleLine={singleLine}
              hasGutters={showsBlockFrames}
              settings={settings}
            />
          ))}
        </VersionsSettingsContext.Provider>
      )}
    </div>
  );
}
