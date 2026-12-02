import type { JSONContent } from '@tiptap/core';
import type { ReactNode, RefObject } from 'react';

import type { PresentationalText } from '../../../PresentationalText';
import type { RichTextLogicBranch } from './logicBlockNode';
import type { RichTextVersionPlace } from './versionsNode';

/**
 * The character that, typed in a field with insert tools, asks the tools for
 * a value at the caret: `{`, as an ICU argument is written.
 */
export const INSERT_TRIGGER = '{';

/**
 * The trigger character (`INSERT_TRIGGER`) typed at the caret: the
 * consumer opens its menu of values at `anchor`, an element placed where the
 * character was typed. A value inserted while it is open replaces the
 * character; `dismiss` leaves the character where it is.
 */
export type RichTextInsertTrigger = Readonly<{
  anchor: RefObject<HTMLElement | null>;
  dismiss: () => void;
}>;

/**
 * What a consumer can do to the text of a rich text field. The object keeps
 * its identity for as long as the field is mounted (see `commandsRef`), and
 * each command acts on the field's editor as it is when the command runs.
 * Each change is one undoable edit, at the caret (or where the trigger was
 * typed), and leaves the keyboard in the text.
 */
export type RichTextCommands = Readonly<{
  /**
   * Puts in a value at the caret, replacing a typed trigger character, with
   * its data (`RichTextInlineValueInsert`).
   */
  insertInlineValue: (id: string, options?: RichTextInlineValueInsert) => void;
  /**
   * Puts in inline content at the caret, replacing a typed trigger
   * character, as `insertInlineValue` does: for a value that comes with text
   * of its own, such as a set of versions (`versions`), whose first version
   * is then selected.
   */
  insertContent: (content: JSONContent | readonly JSONContent[]) => void;
  /**
   * Puts in a field block at the caret, with the caret in its label, and
   * gives back its frame, for anchoring a picker. Null where no field block
   * can go (`RichTextInsertState.canInsertFieldBlocks` is false): the editor
   * has none, is read-only, or the caret is where no field can stand.
   */
  insertFieldBlock: (
    attrs: Readonly<{ fieldId: string; variable: string }>,
  ) => HTMLElement | null;
  /**
   * Puts in a logic block, selected, at the caret, and gives back its frame.
   * Null where none can go (`RichTextInsertState.canInsertLogicBlocks`).
   */
  insertLogicBlock: (
    meta: unknown,
    branches: readonly RichTextLogicBranch[],
  ) => HTMLElement | null;
  /**
   * Puts in a set of versions (`RichTextVersionsAttributes`), selected, at
   * the caret of the text being written (the field's line, or a version's),
   * in place of what is selected. A version is one line, so a selection
   * that spans several lines counts only as far as the end of its first
   * line, and with everything selected (Mod-a) that is the first line of
   * the text. With `wrapSelection`, what is selected, or the whole line when
   * nothing is, becomes the content of the first version instead, as one
   * line (an empty line keeps the content given for that version). In
   * `'settings'` mode the element's settings open at once
   * (`RichTextVersionsOptions.onActivate`). Gives back the element as
   * drawn, or null where none can go: the field holds no versions, cannot
   * be edited, or no versions are given, or a block is selected
   * (`RichTextInsertState.canInsertVersions` is false).
   */
  insertVersions: (insert: RichTextVersionsInsert) => HTMLElement | null;
  /**
   * Takes every value `id` out of the field's text, as one undoable edit,
   * with the keyboard back in the text. For a value's own settings, which
   * offer to remove it. Values inside a set of versions (`versions`) are
   * their own editors' and are left as they are.
   */
  removeInlineValues: (id: string) => void;
  /**
   * Changes the data of values in the field's own text (not those in a set
   * of versions) to what `refresh` gives for each, where that differs: for a
   * consumer whose data has changed outside this field. A value whose slot
   * has the keyboard is left as it is. Not undoable: the history is not
   * changed.
   */
  refreshInlineValueData: (
    refresh: (id: string, data: unknown) => unknown,
  ) => void;
  /** Gives the keyboard back to the text, with the caret where it was. */
  focus: () => void;
  /**
   * For the `finalFocus` of a menu the tools open over the text: as it
   * closes, hands the keyboard to the text a value was just put into, or
   * else the text the trigger was typed in, with the caret where it was
   * (focused by the browser instead, the caret can land at the start of the
   * text). Leaves focus alone if it is already back in the text. False once
   * it has handed the keyboard back; true when it has nowhere to hand it,
   * leaving focus to the menu.
   */
  returnFocus: () => boolean;
}>;

/** How a value is put in (`RichTextCommands.insertInlineValue`). */
export type RichTextInlineValueInsert = Readonly<{
  /** The value's data (`RichTextInlineValueContent`). */
  data?: unknown;
  /**
   * Whether its first slot takes the keyboard once it is drawn
   * (`RichTextInlineValueSlots`); a first slot that is an empty chip opens
   * its menu. It can be taken back as if never put in, as long as nothing
   * else has changed since.
   */
  enterSlot?: boolean;
}>;

/** A set of versions to put in (`RichTextCommands.insertVersions`). */
export type RichTextVersionsInsert = Readonly<{
  /** Whatever the consumer needs to read the element back. */
  meta: unknown;
  /** What the versions depend on, for the pill and for a screen reader. */
  label?: string;
  summary?: PresentationalText;
  /** The versions, in order; each starts empty unless given content. */
  versions: readonly Readonly<{
    key: string;
    label: string;
    content?: readonly JSONContent[];
  }>[];
  /** Wraps the selection, or the line, into the first version. */
  wrapSelection?: boolean;
}>;

/**
 * What the consumer's insert tools (`insertTools`) are drawn with: the
 * field's commands, and the state of the text as it is in this render.
 */
export type RichTextInsertState = Readonly<{
  commands: RichTextCommands;
  /**
   * Whether a field block (`insertFieldBlock`) can go in at the caret now:
   * where the caret is, and a field can stand there. Not with the caret in a
   * field's question or hint, or in a list, since nothing is put in anywhere
   * but at the caret.
   */
  canInsertFieldBlocks: boolean;
  /** Whether a logic block (`insertLogicBlock`) can go in at the caret now. */
  canInsertLogicBlocks: boolean;
  /** Whether a set of versions (`insertVersions`) can go in at the caret now. */
  canInsertVersions: boolean;
  /**
   * Whether inline content (a value, words, a set of versions) can go in at
   * the caret now (`insertInlineValue`, `insertContent`): wherever words can
   * be typed, and below a selected block.
   */
  canInsertInline: boolean;
  /** Where the trigger character was typed, while it is waiting for a value. */
  trigger: RichTextInsertTrigger | null;
  /**
   * The versions that what is put in goes into, outermost first: those of
   * the version the trigger was typed in, or else of the one the toolbar
   * acts on; none in the field's own line.
   */
  versionPlace: readonly RichTextVersionPlace[];
}>;

/**
 * The consumer's tools for putting things in the text (values, fields, logic
 * blocks), drawn as one group of the toolbar. Typing `INSERT_TRIGGER` in the
 * text asks them for a value at the caret (`RichTextInsertState.trigger`).
 */
export type RichTextInsertTools = Readonly<{
  /**
   * The name of the group, as a screen reader says it: what the tools put
   * in, such as "Insert an attribute, field or logic block". English, as
   * every name in the toolbar is.
   */
  label: string;
  /**
   * Draws the tools. Each control should be a `ToolbarButton`, so the
   * toolbar's arrow keys reach it; a labelled one is drawn with
   * `toolbarLabelledButtonStyles`.
   */
  render: (insert: RichTextInsertState) => ReactNode;
}>;
