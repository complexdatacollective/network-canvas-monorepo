import type { z } from 'zod';

import {
  type LocalizedTextShape,
  localizedTextShapeAt,
  type TextHeadingLevel,
} from '@codaco/protocol-validation';

/** A localized field's declared shape, for a field that holds markdown. */
export type MarkdownTextShape = Readonly<{
  format: 'markdown';
  lines: LocalizedTextShape['lines'];
  assetBlocks?: true;
  topHeadingLevel?: TextHeadingLevel;
}>;

/**
 * The declared shape of the markdown field at `path` in `schema` (see
 * `localizedTextShapeAt`), for an editor that names the field it edits
 * rather than restating what the field may hold. Throws, as the editor's
 * module loads, when the field is not markdown: such a field is edited as
 * plain text (`LocalizedInputField`).
 */
export const markdownTextShapeAt = (
  schema: z.ZodType,
  path: readonly (string | number)[],
): MarkdownTextShape => {
  const { format, lines, assetBlocks, topHeadingLevel } = localizedTextShapeAt(
    schema,
    path,
  );
  if (format !== 'markdown') {
    throw new Error(
      `The localized text at ${path.join('.')} is plain, not markdown.`,
    );
  }
  return {
    format,
    lines,
    ...(assetBlocks === true && { assetBlocks }),
    ...(topHeadingLevel !== undefined && { topHeadingLevel }),
  };
};

/** How a text field edits text of one declared shape. */
type TextFieldShapeProps = Readonly<{
  /** The text is markdown, edited with formatting. */
  markdown: boolean;
  /**
   * The text is one paragraph: Enter moves on rather than breaking the line,
   * and the editor offers formatting for words (bold, italics) only.
   */
  singleLine: boolean;
  /**
   * The text may hold files of the protocol as blocks among its paragraphs:
   * images, audio and video, each put in from the toolbar.
   */
  assetBlocks: boolean;
  /**
   * The largest heading the text may contain, for text shown under a title
   * of its own; absent where every level is allowed.
   */
  topHeadingLevel?: TextHeadingLevel;
}>;

/**
 * The props a text field takes for text of the shape `shape` declares. Every
 * surface that edits a localized field configures itself through this, from
 * the field's own declaration: the stage and codebook editors and the
 * translation table, so a field is edited the same way wherever it is.
 */
export const textFieldPropsFor = ({
  format,
  lines,
  assetBlocks,
  topHeadingLevel,
}: LocalizedTextShape): TextFieldShapeProps => ({
  markdown: format === 'markdown',
  singleLine: lines === 'single',
  assetBlocks: assetBlocks === true,
  ...(topHeadingLevel === undefined ? {} : { topHeadingLevel }),
});

/**
 * The levels of heading that the toolbar offers: every level, or those from
 * the text's largest allowed heading (`LocalizedTextShape.topHeadingLevel`)
 * down. A heading above them that the text already contains is kept as it
 * is, and validation reports it.
 */
const headingsFrom = (topHeadingLevel: TextHeadingLevel | undefined) =>
  topHeadingLevel === undefined
    ? true
    : {
        h1: topHeadingLevel <= 1,
        h2: topHeadingLevel <= 2,
        h3: topHeadingLevel <= 3,
        h4: true,
      };

/**
 * The formatting the rich text editor's toolbar offers for a one-line or a
 * several-line text: one line holds one paragraph, so it has no blocks —
 * headings, lists, rules — and no links. `disallowed` withholds more, and
 * `topHeadingLevel` withholds the headings above it.
 */
export const richTextToolbarFor = (
  singleLine: boolean,
  disallowed: readonly string[] = [],
  topHeadingLevel?: TextHeadingLevel,
) => ({
  bold: !disallowed.includes('bold'),
  italic: !disallowed.includes('italic'),
  links: !singleLine,
  headings:
    !singleLine &&
    !disallowed.includes('headings') &&
    headingsFrom(topHeadingLevel),
  lists: !singleLine && !disallowed.includes('lists'),
  thematicBreak: !singleLine && !disallowed.includes('thematic_break'),
  history: !disallowed.includes('history'),
});

/**
 * The toolbar of text that is plain words, with no formatting at all: only
 * undo and redo, beside any insert tools.
 */
export const PLAIN_TEXT_TOOLBAR = Object.freeze({
  bold: false,
  italic: false,
  links: false,
  headings: false,
  lists: false,
  thematicBreak: false,
  history: true,
});
