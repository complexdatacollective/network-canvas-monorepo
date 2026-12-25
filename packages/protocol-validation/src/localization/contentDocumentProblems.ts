import type { TextHeadingLevel } from '../schemas/9/localized-string.ts';
import {
  type ContentDocumentProblemKind,
  fieldIdsIn,
  headingLevelsIn,
  readContentDocument,
  readConditionalText,
} from './contentDocument.ts';
import { messageStructure } from './messageStructure.ts';

/** What a text may contain, as its declaration says (`LocalizedTextShape`). */
type TextShape = Readonly<{
  format: 'plain' | 'markdown';
  lines: 'single' | 'multiple';
  fieldBlocks?: true;
  topHeadingLevel?: TextHeadingLevel;
}>;

/**
 * The problems of a text read as a document, as researchers are told them.
 * `unreadable` is not among them: the text's syntax check reports it first.
 */
export const CONTENT_DOCUMENT_PROBLEMS: Readonly<
  Record<Exclude<ContentDocumentProblemKind, 'unreadable'>, string>
> & { fieldNotAllowedHere: string } = {
  inlineChoice:
    'This wording contains conditional text that Network Canvas cannot read. Conditional text chooses its version by conditions, by each answer of an attribute, or by whether a number is singular or plural, and none of its versions can contain a line break.',
  unrecognisedLogic:
    'This wording chooses between versions in a way that is not a conditional section. A conditional section chooses its version by conditions, by each answer of an attribute, or by whether a number is singular or plural.',
  fieldNotOwnParagraph:
    'A field in this form is not a paragraph of its own. Put the field on its own, outside any heading, link or quotation, with a blank line before and after it.',
  fieldInList:
    'A field in this form is inside a list. Move it out of the list.',
  fieldHasDescription:
    'A field in this form has alternative text, which a field cannot have.',
  fieldNotStandard:
    'A field in this form is not written in the standard way. Write it as ![](field:<id>), where <id> is the id of the field, with nothing else inside the parentheses.',
  fieldByReference:
    'A field in this form is written as a reference-style image. Write the field’s address in the image itself.',
  fieldNotAllowedHere:
    'This wording cannot contain fields. Only a form can contain fields.',
};

const HEADINGS_FROM: Readonly<Record<TextHeadingLevel, string>> = {
  1: 'Heading 1, Heading 2, Heading 3 and Heading 4',
  2: 'Heading 2, Heading 3 and Heading 4',
  3: 'Heading 3 and Heading 4',
  4: 'Heading 4',
};

/**
 * Said of text that contains a heading larger than its declaration allows
 * (`LocalizedTextShape.topHeadingLevel`), named as the editor's Text style
 * menu names the levels.
 */
export const headingAboveTopProblem = (top: TextHeadingLevel): string =>
  `This wording is shown under a title, so it can contain only ${HEADINGS_FROM[top]}. Change each larger heading to one of these, or to a paragraph.`;

const FIELD_PROBLEMS: ReadonlySet<ContentDocumentProblemKind> =
  new Set<ContentDocumentProblemKind>([
    'fieldNotOwnParagraph',
    'fieldInList',
    'fieldHasDescription',
    'fieldNotStandard',
    'fieldByReference',
  ]);

/**
 * Why a translation of a text with this shape cannot be read as the
 * document that it must be, or undefined when it can:
 * - in one-line or plain text, a choice between versions that is not conditional
 *   text (`inlineChoice`, see `readConditionalText`): only markdown of several
 *   lines has conditional sections;
 * - in markdown of several lines, a choice that is neither a conditional section nor
 *   conditional text, and a field that is not a block of its own, or that the
 *   text cannot contain;
 * - in text whose headings are limited, a heading larger than the limit, in
 *   any version of its logic.
 *
 * A message that cannot be parsed is the syntax check's to report.
 */
export const findContentDocumentTextProblem = (
  message: string,
  shape: TextShape,
): string | undefined => {
  const { topHeadingLevel } = shape;
  const headingsLimited = topHeadingLevel !== undefined && topHeadingLevel > 1;
  // A heading is written with `#`, or underlined with `=` or `-`.
  if (
    !message.includes('{') &&
    !/field/i.test(message) &&
    !(headingsLimited && /[#=-]/.test(message))
  ) {
    return undefined;
  }
  if (shape.format !== 'markdown' || shape.lines !== 'multiple') {
    const structure = messageStructure(message);
    return 'nodes' in structure &&
      structure.nodes.some(
        (node) =>
          node.kind === 'switch' && readConditionalText(node) === undefined,
      )
      ? CONTENT_DOCUMENT_PROBLEMS.inlineChoice
      : undefined;
  }
  const { nodes, problems } = readContentDocument(message);
  const fieldsAllowed = shape.fieldBlocks === true;
  for (const { kind } of problems) {
    if (kind === 'unreadable') return undefined;
    if (!fieldsAllowed && FIELD_PROBLEMS.has(kind)) {
      return CONTENT_DOCUMENT_PROBLEMS.fieldNotAllowedHere;
    }
    return CONTENT_DOCUMENT_PROBLEMS[kind];
  }
  if (!fieldsAllowed && fieldIdsIn(nodes).length > 0) {
    return CONTENT_DOCUMENT_PROBLEMS.fieldNotAllowedHere;
  }
  if (
    headingsLimited &&
    headingLevelsIn(nodes).some((level) => level < topHeadingLevel)
  ) {
    return headingAboveTopProblem(topHeadingLevel);
  }
  return undefined;
};
