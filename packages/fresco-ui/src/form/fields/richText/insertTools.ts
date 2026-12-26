import type { JSONContent } from '@tiptap/core';
import type { ReactNode, RefObject } from 'react';

import type { PresentationalText } from '../../../PresentationalText';
import type { RichTextConditionalSectionCase } from './conditionalSectionNode';
import type { CaretAt } from './followCaret';
import type { RichTextVersionPlace } from './versionsNode';

/**
 * The character that, typed in a field whose insert tools have a list
 * (`RichTextInsertTools.list`), opens the list at the caret: `{`, as an ICU
 * argument is written.
 */
export const INSERT_TRIGGER = '{';

/**
 * The consumer's list of values, while it is open: at `anchor`, the place in
 * the text where it was asked for, or the toolbar's Insert button. A value
 * inserted while it is open closes it, and replaces the character typed to
 * open it (`INSERT_TRIGGER`); `dismiss` closes it and leaves the character
 * where it is.
 */
export type RichTextInsertList = Readonly<{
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
   * Puts in a conditional section, selected, at the caret, and gives back its frame.
   * Null where none can go (`RichTextInsertState.canInsertConditionalSections`).
   */
  insertConditionalSection: (
    meta: unknown,
    cases: readonly RichTextConditionalSectionCase[],
  ) => HTMLElement | null;
  /**
   * Puts in a set of versions (`RichTextVersionsAttributes`), selected, at
   * the caret of the text being written (the field's line, or a version's),
   * in place of what is selected. A version is one line, so a selection
   * that spans several lines counts only as far as the end of its first
   * line, and with everything selected (Mod-a) that is the first line of
   * the text. With `wrapSelection`, what is selected, or the whole line when
   * nothing is, becomes the content of the first version instead, as one
   * line (an empty line keeps the content given for that version). The
   * element's settings open at once: `RichTextVersionsOptions.onActivate` is
   * called as soon as the element is drawn. Gives back the element as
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
   * For the `finalFocus` of a list the tools open over the text: as it
   * closes, hands the keyboard to the text a value was just put into, or
   * else the text the list was opened in, with the caret where it was
   * (focused by the browser instead, the caret can land at the start of the
   * text). Leaves focus alone if it is already back in the text. False once
   * it has handed the keyboard back; otherwise the toolbar's Insert button,
   * which the list was opened from.
   */
  returnFocus: () => false | HTMLElement | null;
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
 * What the consumer's items of the Insert menu are given: the field's
 * commands, and what can go in at the caret as it is in this render.
 */
export type RichTextInsertAbility = Readonly<{
  commands: RichTextCommands;
  /**
   * Whether a field block (`insertFieldBlock`) can go in at the caret now:
   * below the caret's line, or below the field whose question or hint the
   * caret is in. Not with the caret in a list.
   */
  canInsertFieldBlocks: boolean;
  /** Whether a conditional section (`insertConditionalSection`) can go in at the caret now. */
  canInsertConditionalSections: boolean;
  /** Whether a set of versions (`insertVersions`) can go in at the caret now. */
  canInsertVersions: boolean;
  /**
   * Whether inline content (a value, words, a set of versions) can go in at
   * the caret now (`insertInlineValue`, `insertContent`): wherever words can
   * be typed, and below a selected block.
   */
  canInsertInline: boolean;
  /**
   * The versions that what is put in goes into, outermost first: those of
   * the version the list was opened in, or else of the one the toolbar acts
   * on; none in the field's own line.
   */
  versionPlace: readonly RichTextVersionPlace[];
  /**
   * Opens the consumer's list of values (`RichTextInsertTools.list`): the
   * `onSelect` of the item that stands for it, given where the menu was
   * opened.
   */
  openList: (at: CaretAt | null) => void;
}>;

/** What the consumer's list of values is drawn with. */
export type RichTextInsertState = Readonly<{
  /** Where the list is open; null while it is closed. */
  list: RichTextInsertList | null;
}> &
  RichTextInsertAbility;

/** The groups of the Insert menu, in the order in which it lists them. */
export const INSERT_GROUPS = ['content', 'media', 'symbol'] as const;

/** One thing that the toolbar's Insert menu can add to the text. */
export type RichTextInsertItem = Readonly<{
  key: string;
  /**
   * The group of the menu that it is listed in: what the text says and asks
   * (`content`), what is put between its paragraphs (`media`), or symbols.
   * A line separates the groups, and each lists its items in the order in
   * which they are given.
   */
  group: (typeof INSERT_GROUPS)[number];
  /**
   * Where it goes: among the words of the sentence, or on a line of its own
   * below the caret's (below the whole field, with the caret in a field's
   * question or hint).
   */
  place: 'sentence' | 'ownLine';
  icon: ReactNode;
  /** Its name, in the interface's words. */
  label: string;
  /** What it does and an example of its use, as a sentence. */
  description: string;
  /** The keys that do the same, as a keymap names them (`Mod-Shift-f`). */
  shortcut?: string;
  /** Or what can be typed in the text instead (`---`). */
  typed?: string;
  /**
   * What the text lacks that the item adds, as a sentence. The item says so
   * in place of its description and is marked with a dot, and so is the
   * Insert button.
   */
  missing?: string;
  /** It cannot be added where the caret is. */
  disabled: boolean;
  /**
   * Why, for an item that is off for a reason of its own. The menu gives the
   * reason itself for something on a line of its own that cannot be added
   * where the caret is.
   */
  reason?: string;
  /**
   * Adds it at the caret. `at` is where the menu was opened in the text, for
   * an item that opens something else first; null from the toolbar.
   */
  onSelect: (at: CaretAt | null) => void;
}>;

/**
 * The consumer's tools for putting things in the text. Everything that can be
 * added is an item of the Insert menu, in the toolbar and at the caret alike:
 * the toolbar has no other button that adds something.
 */
export type RichTextInsertTools = Readonly<{
  /** Its items of the Insert menu, which lists them among the field's own. */
  items: (insert: RichTextInsertAbility) => readonly RichTextInsertItem[];
  /**
   * Draws the list of values that one of the items opens (`openList`), and
   * that typing `INSERT_TRIGGER` in the text opens at the caret: a popover,
   * open while `RichTextInsertState.list` is given. Drawn while it is closed
   * too, so that it can close in its own time.
   */
  list?: (insert: RichTextInsertState) => ReactNode;
}>;
