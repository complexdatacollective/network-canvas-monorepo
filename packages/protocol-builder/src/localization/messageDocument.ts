import { isEqual } from 'es-toolkit';

import type {
  RichTextVersion,
  RichTextVersionsAttributes,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';
import {
  assetBlocksInMarkdown,
  type ContentLogic,
  type ContentNode,
  type ContentNodes,
  fieldBlockMarkdown,
  type InlineContent,
  type ConditionalText,
  isPluralCategory,
  type Logic,
  logicSwitchNodes,
  MISSING_CASE,
  type MessageNode,
  messageStructure,
  parseDynamicValueName,
  type PluralCategory,
  printContentDocument,
  printMessageStructure,
  readContentDocument,
  readConditionalText,
  VERSION_LINE_LEAD,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import {
  blankLineMarkdown,
  markdownToBlocks,
  markdownToRichTextContent,
  type RichTextContent,
  richTextContentToMarkdown,
} from '../markdown/markdownAdapter';

/**
 * How a message's text is read: as markdown, or as plain text. Markdown of
 * several lines is a document (`readContentDocument`): paragraphs and other
 * blocks, files as blocks where the text may contain them, conditional sections, and,
 * in a form, its fields. A message of one line is words, values, formatting
 * and conditional text.
 */
export type MessageDocumentFormat = Readonly<{
  markdown: boolean;
  singleLine: boolean;
  /** Whether markdown of several lines may contain files as blocks. */
  assetBlocks?: boolean;
}>;

/**
 * A field of a form as its block shows it: the attribute it collects, whether
 * it shows validation hints, whether its question is beside its answer
 * (`inline`), and its question and hint in the language being
 * edited, each one line of markdown as a message (`prompt`, `hint`). Read
 * from the form's `fields` when a document opens, and collected from its
 * blocks when it is written (`documentToMessage`).
 */
export type FieldText = Readonly<{
  variable: string;
  showValidationHints: boolean;
  inline: boolean;
  /**
   * The input control chosen for a field that has no attribute yet; absent
   * when none is chosen.
   */
  component?: string;
  /** The question; absent when it is empty. */
  prompt?: string;
  /** The hint; absent when it is empty. */
  hint?: string;
}>;

/**
 * What the editor calls a piece of conditional text and each of its versions,
 * in the interface's words: what its pill and its Show fields are named for
 * a screen reader. Without them, each version is named by its key.
 */
export type ConditionalTextLabels = Readonly<{
  logicLabel: (meta: ConditionalTextMeta) => string;
  /**
   * An answer is the option's label in its own language; the rest are the
   * interface's words.
   */
  versionLabel: (meta: ConditionalTextMeta, key: string) => PresentationalText;
}>;

type MessageDocumentOptions = Readonly<{
  /** What researcher text calls its conditional text (`ConditionalTextLabels`). */
  conditionalText?: ConditionalTextLabels;
  /** The field each field block names, for the text of a form. */
  fieldText?: (fieldId: string) => FieldText | undefined;
  /**
   * Whether each field block contains the field's question and hint
   * (`'editable'`, the default), or no text, for an editor whose field
   * blocks have none (fresco-ui's `RichTextFieldBlocks.text`).
   */
  fieldBlockText?: 'editable' | 'none';
  /**
   * The data of the value `name`'s pill, if it has some: for a function,
   * its use and the uses nested in its parameters (`FunctionPillData`),
   * which the pill's slots edit.
   */
  inlineValueData?: (name: string) => unknown;
}>;

/**
 * Why a message cannot be shown in the editor as it is: a value inside a link
 * address, a choice of versions inside a sentence of researcher text that is
 * not conditional text (`readConditionalText`), a
 * document that `readContentDocument` cannot read as one (a conditional section of
 * no known shape, a field written where a block cannot stand), or a file
 * written where the editor holds no block, which it would write back as the
 * file's description alone.
 */
type MessageDocumentProblemKind =
  | 'valueInLinkAddress'
  | 'inlineChoice'
  | 'unreadableDocument'
  | 'linesInVersion'
  | 'misplacedFile';

export class MessageDocumentProblem extends Error {
  readonly kind: MessageDocumentProblemKind;

  constructor(kind: MessageDocumentProblemKind) {
    super(kind);
    this.kind = kind;
  }
}

/** The editor's node for a value shown in a line (fresco-ui's). */
const INLINE_VALUE = 'inlineValue';
const FIELD_BLOCK = 'fieldBlock';
const FIELD_LABEL = 'fieldLabel';
const FIELD_HINT = 'fieldHint';
const CONDITIONAL_SECTION = 'conditionalSection';
const SECTION_CASE = 'conditionalSectionCase';

const inlineValue = (id: string, reading: Reading): RichTextContent => {
  const data = reading.options.inlineValueData?.(id);
  return {
    type: INLINE_VALUE,
    attrs: data === undefined ? { id } : { id, data },
  };
};

// ---------------------------------------------------------------------------
// Conditional sections as the editor holds them
// ---------------------------------------------------------------------------

/**
 * What a conditional section's node records about its logic (its `meta`). The condition
 * versions of a `conditions` block are its cases (`ConditionVersionMeta`);
 * the value an `answers` or `number` block reads is here.
 */
export type ConditionalSectionMeta =
  | Readonly<{ kind: 'conditions' }>
  | Readonly<{ kind: 'answers'; value: string }>
  | Readonly<{ kind: 'number'; value: string }>;

/**
 * What a case of a `conditions` block records: the condition of its
 * condition version.
 */
export type ConditionVersionMeta = Readonly<{
  conditionId: string;
  when: 'met' | 'notMet';
}>;

/**
 * One case of a conditional section: its key, and, for a `conditions` block, its
 * condition version.
 */
export type SectionCase = Readonly<{
  key: string;
  meta: ConditionVersionMeta | null;
}>;

/**
 * The key of the last case of a conditional section: the one shown when no condition
 * version of a `conditions` block applies, or when an `answers` block's answer
 * has no case. One key for both, so a block whose logic changes between
 * “If” and “Different content for each answer” keeps the content of its last
 * case.
 */
export const OTHERWISE_VERSION = 'otherwise';
/** The key of the case shown when the value is not known. */
export const MISSING_VERSION = MISSING_CASE;

const CONDITION_VERSION_KEY_PREFIX = 'row:';

/**
 * The key of the case for a condition version of a `conditions` block, and
 * of the version of conditional text for it.
 */
export const conditionVersionKey = (conditionId: string): string =>
  `${CONDITION_VERSION_KEY_PREFIX}${conditionId}`;

/** The logic a block's `meta` records, or undefined when it records none. */
export const conditionalSectionMetaOf = (
  meta: unknown,
): ConditionalSectionMeta | undefined => {
  if (!isRecord(meta)) return undefined;
  switch (meta.kind) {
    case 'conditions':
      return { kind: 'conditions' };
    case 'answers':
    case 'number':
      return typeof meta.value === 'string' && meta.value !== ''
        ? { kind: meta.kind, value: meta.value }
        : undefined;
    default:
      return undefined;
  }
};

/**
 * The condition version a case's `meta` records, or undefined for any other
 * case.
 */
export const conditionVersionMetaOf = (
  meta: unknown,
): ConditionVersionMeta | undefined =>
  isRecord(meta) &&
  typeof meta.conditionId === 'string' &&
  (meta.when === 'met' || meta.when === 'notMet')
    ? { conditionId: meta.conditionId, when: meta.when }
    : undefined;

/** The cases of a `conditions` block with these condition versions. */
export const conditionCases = (
  conditionVersions: readonly ConditionVersionMeta[],
): SectionCase[] => [
  ...conditionVersions.map((conditionVersion) => ({
    key: conditionVersionKey(conditionVersion.conditionId),
    meta: conditionVersion,
  })),
  { key: OTHERWISE_VERSION, meta: null },
];

/**
 * Whether new logic on the value `value` has a version for when it is not
 * known: logic on a contextual value has none, because the place that shows
 * the built-in wording always supplies the value.
 */
const hasMissingVersion = (value: string): boolean =>
  parseDynamicValueName(value)?.kind !== 'contextual';

/**
 * The “Not known” case of new logic on `value`, where it has one.
 * `alwaysKnown` says that this place always knows a value that another may not
 * (`LogicState`).
 */
const missingCases = (value: string, alwaysKnown: boolean): SectionCase[] =>
  !alwaysKnown && hasMissingVersion(value)
    ? [{ key: MISSING_VERSION, meta: null }]
    : [];

/**
 * The cases of an `answers` block on `value` giving a case to each of
 * `caseKeys`, then to any other answer, then to an answer that is not known.
 */
export const answerCases = (
  value: string,
  caseKeys: readonly string[],
  alwaysKnown = false,
): SectionCase[] => [
  ...caseKeys.map((key) => ({ key, meta: null })),
  { key: OTHERWISE_VERSION, meta: null },
  ...missingCases(value, alwaysKnown),
];

/**
 * The cases of a `number` block on `value`: one per plural category,
 * `other` last of them, then one for a number that is not known.
 */
export const numberCases = (
  value: string,
  categories: readonly PluralCategory[],
  alwaysKnown = false,
): SectionCase[] => [
  ...categories
    .filter((category) => category !== 'other')
    .map((key) => ({ key, meta: null })),
  { key: 'other', meta: null },
  ...missingCases(value, alwaysKnown),
];

/**
 * A message of several lines read as a document (`readContentDocument`),
 * where the editor can show it: undefined for a message that it cannot read
 * as one.
 */
export const editableContentDocument = (
  message: string,
): ContentNodes | undefined => {
  const document = readContentDocument(message);
  return document.problems.length === 0 ? document.nodes : undefined;
};

/** What a conditional section's node records about `logic` (its `meta`). */
export const metaOfLogic = (logic: ContentLogic): ConditionalSectionMeta => {
  if (logic.kind === 'conditions') return { kind: 'conditions' };
  return { kind: logic.kind, value: logic.value };
};

/**
 * The “Not known” case, which logic on a contextual value does not have:
 * the place that shows the wording always knows the value.
 */
const missingCase = (content: ContentNodes | undefined) =>
  content === undefined
    ? []
    : [{ key: MISSING_VERSION, meta: null, content } as const];

/** Each case of `logic`, with the content it shows. */
export const casesOfLogic = (
  logic: ContentLogic,
): readonly (SectionCase & Readonly<{ content: ContentNodes }>)[] => {
  if (logic.kind === 'conditions') {
    return [
      ...logic.versions.map(({ conditionId, when, content }) => ({
        key: conditionVersionKey(conditionId),
        meta: { conditionId, when },
        content,
      })),
      { key: OTHERWISE_VERSION, meta: null, content: logic.otherwise },
    ];
  }
  if (logic.kind === 'answers') {
    return [
      ...logic.versions.map(({ caseKey, content }) => ({
        key: caseKey,
        meta: null,
        content,
      })),
      { key: OTHERWISE_VERSION, meta: null, content: logic.other },
      ...missingCase(logic.missing),
    ];
  }
  return [
    ...logic.counted.versions.map(({ category, content }) => ({
      key: category,
      meta: null,
      content,
    })),
    { key: 'other', meta: null, content: logic.counted.other },
    ...missingCase(logic.missing),
  ];
};

type CaseContent = Readonly<{
  key: string;
  meta: unknown;
  content: ContentNodes;
}>;

/** The logic a block of `meta` with these cases is. */
const logicOfCases = (
  meta: ConditionalSectionMeta,
  cases: readonly CaseContent[],
): ContentLogic => {
  const contentOf = (key: string): ContentNodes =>
    cases.find((sectionCase) => sectionCase.key === key)?.content ?? [];
  const missing = cases.some(
    (sectionCase) => sectionCase.key === MISSING_VERSION,
  )
    ? { missing: contentOf(MISSING_VERSION) }
    : {};
  switch (meta.kind) {
    case 'conditions':
      return {
        kind: 'conditions',
        versions: cases.flatMap((sectionCase) => {
          const conditionVersion = conditionVersionMetaOf(sectionCase.meta);
          return conditionVersion === undefined
            ? []
            : [{ ...conditionVersion, content: sectionCase.content }];
        }),
        otherwise: contentOf(OTHERWISE_VERSION),
      };
    case 'answers':
      return {
        kind: 'answers',
        value: meta.value,
        ...missing,
        versions: cases
          .filter(
            ({ key }) =>
              key !== MISSING_VERSION &&
              key !== OTHERWISE_VERSION &&
              key !== '',
          )
          .map(({ key, content }) => ({ caseKey: key, content })),
        other: contentOf(OTHERWISE_VERSION),
      };
    case 'number':
    default:
      return {
        kind: 'number',
        value: meta.value,
        ...missing,
        counted: {
          versions: cases.flatMap(({ key, content }) =>
            isPluralCategory(key) && key !== 'other'
              ? [{ category: key, content }]
              : [],
          ),
          other: contentOf('other'),
        },
      };
  }
};

// ---------------------------------------------------------------------------
// Conditional text as the editor holds it
// ---------------------------------------------------------------------------

/**
 * What a versions element of conditional text records about its logic (its
 * `meta`): the condition versions of an “If”, in order, or the value that
 * an answers or number element reads. Its versions are keyed as a conditional
 * section's cases are (see `conditionalTextKeys`).
 */
export type ConditionalTextMeta =
  | Readonly<{
      kind: 'conditions';
      conditionVersions: readonly ConditionVersionMeta[];
    }>
  | Readonly<{ kind: 'answers'; value: string }>
  | Readonly<{ kind: 'number'; value: string }>;

/** The conditional text a versions element's `meta` records, if it records one. */
export const conditionalTextMetaOf = (
  meta: unknown,
): ConditionalTextMeta | undefined => {
  if (!isRecord(meta)) return undefined;
  if (meta.kind === 'conditions') {
    if (!Array.isArray(meta.conditionVersions)) return undefined;
    const conditionVersions = meta.conditionVersions.flatMap(
      (each: unknown) => {
        const conditionVersion = conditionVersionMetaOf(each);
        return conditionVersion === undefined ? [] : [conditionVersion];
      },
    );
    return conditionVersions.length === meta.conditionVersions.length
      ? { kind: 'conditions', conditionVersions }
      : undefined;
  }
  const block = conditionalSectionMetaOf(meta);
  return block === undefined || block.kind === 'conditions' ? undefined : block;
};

/**
 * The keys of the versions of conditional text with `meta`, in the order in
 * which the editor shows them: each condition version, then `otherwise`;
 * each answer (`caseKeys`), then any other answer; each plural category
 * (`caseKeys`, without `other`), then `other`. The version for an answer or a
 * number that is not known is the last, as the participant most often sees one
 * that is known. Logic on a contextual value has none (`hasMissingVersion`).
 */
export const conditionalTextKeys = (
  meta: ConditionalTextMeta,
  caseKeys: readonly string[] = [],
  alwaysKnown = false,
): string[] => {
  const missing = (value: string) =>
    missingCases(value, alwaysKnown).map(({ key }) => key);
  switch (meta.kind) {
    case 'conditions':
      return [
        ...meta.conditionVersions.map(({ conditionId }) =>
          conditionVersionKey(conditionId),
        ),
        OTHERWISE_VERSION,
      ];
    case 'answers':
      return [...caseKeys, OTHERWISE_VERSION, ...missing(meta.value)];
    case 'number':
    default:
      return [
        ...caseKeys.filter((key) => key !== 'other'),
        'other',
        ...missing(meta.value),
      ];
  }
};

/**
 * What `logic` records (`ConditionalTextMeta`), and its versions, in the order
 * in which the editor shows them (`conditionalTextKeys`).
 */
export const conditionalTextVersions = <T>(
  logic: Logic<T>,
): Readonly<{
  meta: ConditionalTextMeta;
  versions: readonly Readonly<{ key: string; content: T }>[];
}> => {
  switch (logic.kind) {
    case 'conditions':
      return {
        meta: {
          kind: 'conditions',
          conditionVersions: logic.versions.map(({ conditionId, when }) => ({
            conditionId,
            when,
          })),
        },
        versions: [
          ...logic.versions.map(({ conditionId, content }) => ({
            key: conditionVersionKey(conditionId),
            content,
          })),
          { key: OTHERWISE_VERSION, content: logic.otherwise },
        ],
      };
    case 'answers':
      return {
        meta: { kind: 'answers', value: logic.value },
        versions: [
          ...logic.versions.map(({ caseKey, content }) => ({
            key: caseKey,
            content,
          })),
          { key: OTHERWISE_VERSION, content: logic.other },
          ...(logic.missing === undefined
            ? []
            : [{ key: MISSING_VERSION, content: logic.missing }]),
        ],
      };
    case 'number':
    default:
      return {
        meta: { kind: 'number', value: logic.value },
        versions: [
          ...logic.counted.versions.map(({ category, content }) => ({
            key: category,
            content,
          })),
          { key: 'other', content: logic.counted.other },
          ...(logic.missing === undefined
            ? []
            : [{ key: MISSING_VERSION, content: logic.missing }]),
        ],
      };
  }
};

/**
 * The message nodes of the content of a version of conditional text, with each
 * piece of conditional text inside it written as its switch (`conditionalTextNodes`).
 */
export const inlineContentNodes = (content: InlineContent): MessageNode[] =>
  content.flatMap((node): MessageNode[] => {
    if (node.kind !== 'conditionalText') return [node];
    const { meta, versions } = conditionalTextVersions(node.logic);
    return conditionalTextNodes(
      conditionalTextOfVersions(
        meta,
        versions.map((version) => ({
          key: version.key,
          content: inlineContentNodes(version.content),
        })),
        [],
      ),
    );
  });

/** The logic that an element with `meta` and these versions is. */
const conditionalTextOfVersions = <T>(
  meta: ConditionalTextMeta,
  versions: readonly Readonly<{ key: string; content: T }>[],
  empty: T,
): Logic<T> => {
  const contentOf = (key: string): T =>
    versions.find((version) => version.key === key)?.content ?? empty;
  const missing = versions.some((version) => version.key === MISSING_VERSION)
    ? { missing: contentOf(MISSING_VERSION) }
    : {};
  switch (meta.kind) {
    case 'conditions':
      return {
        kind: 'conditions',
        versions: meta.conditionVersions.map((conditionVersion) => ({
          ...conditionVersion,
          content: contentOf(conditionVersionKey(conditionVersion.conditionId)),
        })),
        otherwise: contentOf(OTHERWISE_VERSION),
      };
    case 'answers':
      return {
        kind: 'answers',
        value: meta.value,
        ...missing,
        versions: versions
          .filter(
            ({ key }) =>
              key !== MISSING_VERSION &&
              key !== OTHERWISE_VERSION &&
              key !== '',
          )
          .map(({ key, content }) => ({ caseKey: key, content })),
        other: contentOf(OTHERWISE_VERSION),
      };
    case 'number':
    default:
      return {
        kind: 'number',
        value: meta.value,
        ...missing,
        counted: {
          versions: versions.flatMap(({ key, content }) =>
            isPluralCategory(key) && key !== 'other'
              ? [{ category: key, content }]
              : [],
          ),
          other: contentOf('other'),
        },
      };
  }
};

/**
 * The message nodes that conditional text is written as: one switch in the
 * shape of its kind, written by the printer that writes a conditional section
 * (`logicSwitchNodes`), with each version's message nodes as they are.
 */
const conditionalTextNodes = (
  logic: Logic<readonly MessageNode[]>,
): MessageNode[] => logicSwitchNodes(logic, (content) => content);

// ---------------------------------------------------------------------------
// Versions elements
// ---------------------------------------------------------------------------

/**
 * Whether one entry of a versions element's `versions` is a version. The
 * element is read back from the editor's document, so an entry that is not
 * shaped like one is left out rather than read from.
 */
const isRichTextVersion = (value: unknown): value is RichTextVersion =>
  typeof value === 'object' &&
  value !== null &&
  'key' in value &&
  typeof value.key === 'string' &&
  'label' in value &&
  typeof value.label === 'string' &&
  'content' in value &&
  Array.isArray(value.content) &&
  value.content.every((node) => typeof node === 'object' && node !== null);

// ---------------------------------------------------------------------------
// Markers: values held in place while the words around them are markdown
// ---------------------------------------------------------------------------

// Stand-ins for the values and switches while the text around them is read
// as markdown: private-use characters that authored text cannot contain, so
// no markdown syntax forms around them and none is mistaken for one.
const MARKER_OPEN = '\u{e000}';
const MARKER_CLOSE = '\u{e001}';
const MARKER = /\u{e000}(\d+)\u{e001}/gu;
const markerFor = (index: number) => `${MARKER_OPEN}${index}${MARKER_CLOSE}`;
const containsMarker = (text: string) => text.includes(MARKER_OPEN);

// A version is read behind `VERSION_LINE_LEAD` and a space, which are then
// taken off. The lead keeps the start of a version from being read as the
// start of a block (a heading, a list); the space lets emphasis open at the
// version's first character, as it can in the sentence the version sits in.
const LINE_LEAD = `${VERSION_LINE_LEAD} `;
const withoutLineLead = (
  line: readonly RichTextContent[],
): RichTextContent[] => {
  const [first, ...rest] = line;
  if (first?.type !== 'text' || !first.text?.startsWith(VERSION_LINE_LEAD)) {
    return [...line];
  }
  // An empty version reads as the lead alone: markdown drops the space at
  // the end of a line.
  const text = first.text.startsWith(LINE_LEAD)
    ? first.text.slice(LINE_LEAD.length)
    : first.text.slice(VERSION_LINE_LEAD.length);
  return text === '' ? rest : [{ ...first, text }, ...rest];
};

const PLAIN_LINE = (text: string): RichTextContent => ({
  type: 'doc',
  content: [
    text === ''
      ? { type: 'paragraph' }
      : { type: 'paragraph', content: [{ type: 'text', text }] },
  ],
});

/**
 * Replaces each marker in the document's text with the node it stands for,
 * carrying the text's marks onto it. A marker in an attribute (a link
 * address, a file's address or description) cannot be shown.
 */
const restoreMarkers = (
  content: RichTextContent,
  pieces: readonly RichTextContent[],
): RichTextContent => {
  for (const mark of content.marks ?? []) {
    if (JSON.stringify(mark.attrs ?? {}).includes(MARKER_OPEN)) {
      throw new MessageDocumentProblem('valueInLinkAddress');
    }
  }
  if (
    content.type !== 'text' &&
    content.attrs !== undefined &&
    JSON.stringify(content.attrs).includes(MARKER_OPEN)
  ) {
    throw new MessageDocumentProblem('valueInLinkAddress');
  }
  if (content.type === 'text') return content;
  if (content.content === undefined) return content;

  const restored: RichTextContent[] = [];
  for (const child of content.content) {
    if (child.type !== 'text' || !containsMarker(child.text ?? '')) {
      restored.push(restoreMarkers(child, pieces));
      continue;
    }
    restoreMarkers(child, pieces);
    const text = child.text ?? '';
    let at = 0;
    for (const match of text.matchAll(MARKER)) {
      if (match.index > at) {
        restored.push({ ...child, text: text.slice(at, match.index) });
      }
      const piece = pieces[Number(match[1])];
      if (piece !== undefined) {
        restored.push(
          child.marks === undefined ? piece : { ...piece, marks: child.marks },
        );
      }
      at = match.index + match[0].length;
    }
    if (at < text.length) restored.push({ ...child, text: text.slice(at) });
  }
  return { ...content, content: restored };
};

// The spaces at each end of a text, and what lies between them; text that is
// all spaces is all `before`.
const edgeSpace = (text: string): [string, string, string] => {
  const start = text.length - text.trimStart().length;
  const end = text.trimEnd().length;
  if (end <= start) return [text, '', ''];
  return [text.slice(0, start), text.slice(start, end), text.slice(end)];
};

// Whether markdown names a file anywhere but in a paragraph of its own, the
// one place a block is written.
const misplacesFile = (markdown: string): boolean =>
  assetBlocksInMarkdown(markdown).some(({ problems }) =>
    problems.some(
      ({ kind }) => kind === 'notInParagraph' || kind === 'byReference',
    ),
  );

// ---------------------------------------------------------------------------
// Reading: message → document
// ---------------------------------------------------------------------------

type Reading = Readonly<{
  format: MessageDocumentFormat;
  options: MessageDocumentOptions;
}>;

type Level = { text: string; pieces: RichTextContent[] };

/**
 * One level of a message as text with a marker for each value and each
 * piece of conditional text, and the nodes the markers stand for.
 */
const levelOf = (nodes: readonly MessageNode[], reading: Reading): Level => {
  const pieces: RichTextContent[] = [];
  let text = '';
  for (const node of nodes) {
    if (node.kind === 'text') {
      text += node.text;
      continue;
    }
    if (node.kind === 'count') {
      // `#` is a plural's number only inside one: a switch is read as conditional
      // text below, which reads its own `#`, and a number conditional section reads
      // its `#` as the value it is on (`readContentDocument`).
      text += '#';
      continue;
    }
    text += markerFor(pieces.length);
    if (node.kind === 'argument') {
      pieces.push(inlineValue(node.name, reading));
      continue;
    }
    // A switch inside a line is conditional text.
    const logic = readConditionalText(node);
    if (logic === undefined) throw new MessageDocumentProblem('inlineChoice');
    pieces.push(conditionalTextElement(logic, reading));
  }
  return { text, pieces };
};

/**
 * One level of a version of conditional text as text with a marker for each
 * value and each piece of conditional text inside it, and the nodes the markers
 * stand for (see `levelOf`).
 */
const inlineLevelOf = (nodes: InlineContent, reading: Reading): Level => {
  const pieces: RichTextContent[] = [];
  let text = '';
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        text += node.text;
        break;
      case 'argument':
        text += markerFor(pieces.length);
        pieces.push(inlineValue(node.name, reading));
        break;
      case 'conditionalText':
        text += markerFor(pieces.length);
        pieces.push(conditionalTextElement(node.logic, reading));
        break;
      case 'count':
      default:
        // `readConditionalText` reads a number's `#` as the value it is on; a `#`
        // anywhere else is the character.
        text += '#';
        break;
    }
  }
  return { text, pieces };
};

/**
 * The versions element of a piece of conditional text, in `'settings'` mode: its
 * logic as `meta` (`ConditionalTextMeta`), and each version a line of its own,
 * in the order that `conditionalTextKeys` gives.
 */
const conditionalTextElement = (
  logic: ConditionalText,
  reading: Reading,
): RichTextContent => {
  const { meta, versions } = conditionalTextVersions(logic);
  const labels = reading.options.conditionalText;
  const attrs: RichTextVersionsAttributes = {
    label: labels?.logicLabel(meta) ?? '',
    versions: versions.map((version) => ({
      key: version.key,
      label:
        labels === undefined
          ? version.key
          : presentationalTextValue(labels.versionLabel(meta, version.key)),
      content: versionLine(
        inlineLevelOf(version.content, reading),
        reading.format,
      ),
    })),
    meta,
  };
  return { type: 'versions', attrs };
};

/**
 * A version's line from its markdown. Markdown drops the spaces at the ends
 * of a line, but a version's spaces are part of the sentence it sits in, so
 * they are kept as text.
 */
const versionLine = (
  { text, pieces }: Level,
  format: MessageDocumentFormat,
): RichTextContent[] => {
  if (!format.markdown) {
    return restoreMarkers(PLAIN_LINE(text), pieces).content?.[0]?.content ?? [];
  }
  if (text.includes('\n')) {
    throw new MessageDocumentProblem('linesInVersion');
  }
  const [before, middle, after] = edgeSpace(text);
  const parsed = restoreMarkers(
    markdownToRichTextContent(LINE_LEAD + middle, {
      inline: true,
      links: true,
    }),
    pieces,
  );
  const line = withoutLineLead(parsed.content?.[0]?.content ?? []);
  if (before !== '') line.unshift({ type: 'text', text: before });
  if (after !== '') line.push({ type: 'text', text: after });
  return line;
};

/** The one paragraph of a message of one line, as the editor holds it. */
const lineDocumentOf = (
  nodes: readonly MessageNode[],
  reading: Reading,
): RichTextContent => {
  const top = levelOf(nodes, reading);
  if (!reading.format.markdown) {
    return restoreMarkers(PLAIN_LINE(top.text), top.pieces);
  }
  return restoreMarkers(
    markdownToRichTextContent(top.text, { inline: true, links: true }),
    top.pieces,
  );
};

/**
 * The inline content of a field's question or hint, as one line of markdown.
 */
const fieldLineOf = (
  message: string | undefined,
  reading: Reading,
): RichTextContent[] | undefined => {
  if (message === undefined || message === '') return undefined;
  const structure = messageStructure(message);
  if (!('nodes' in structure)) {
    throw new MessageDocumentProblem('unreadableDocument');
  }
  const line =
    lineDocumentOf(structure.nodes, {
      format: { markdown: true, singleLine: true },
      // A field's question is researcher text, with conditional text.
      options: {
        fieldText: reading.options.fieldText,
        ...(reading.options.conditionalText !== undefined && {
          conditionalText: reading.options.conditionalText,
        }),
        ...(reading.options.inlineValueData !== undefined && {
          inlineValueData: reading.options.inlineValueData,
        }),
      },
    }).content?.[0]?.content ?? [];
  return line.length > 0 ? line : undefined;
};

/** The editor's block for the field `fieldId`. */
const fieldBlockOf = (fieldId: string, reading: Reading): RichTextContent => {
  const field = reading.options.fieldText?.(fieldId);
  const attrs = {
    fieldId,
    variable: field?.variable ?? '',
    showValidationHints: field?.showValidationHints ?? false,
    inline: field?.inline ?? false,
    ...(field?.component !== undefined &&
      field.component !== '' && { component: field.component }),
  };
  if (reading.options.fieldBlockText === 'none') {
    return { type: FIELD_BLOCK, attrs };
  }
  const label = fieldLineOf(field?.prompt, reading);
  const hint = fieldLineOf(field?.hint, reading);
  return {
    type: FIELD_BLOCK,
    attrs,
    content: [
      {
        type: FIELD_LABEL,
        ...(label !== undefined && { content: label }),
      },
      { type: FIELD_HINT, ...(hint !== undefined && { content: hint }) },
    ],
  };
};

/** The blocks of markdown that a run of a document is. */
const markdownBlocksOf = (
  nodes: readonly MessageNode[],
  reading: Reading,
): RichTextContent[] => {
  const level = levelOf(nodes, reading);
  if (reading.format.assetBlocks === true && misplacesFile(level.text)) {
    throw new MessageDocumentProblem('misplacedFile');
  }
  return markdownToBlocks(level.text, {
    assetBlocks: reading.format.assetBlocks === true,
  }).map((block) => restoreMarkers(block, level.pieces));
};

/** The editor's blocks for a document's nodes. */
const blocksOf = (nodes: ContentNodes, reading: Reading): RichTextContent[] =>
  nodes.flatMap((node): RichTextContent[] => {
    if (node.kind === 'markdown') {
      return markdownBlocksOf(node.nodes, reading);
    }
    if (node.kind === 'field') return [fieldBlockOf(node.fieldId, reading)];
    return [conditionalSectionOf(node.logic, reading)];
  });

/** A case's blocks; one empty paragraph for a case that shows nothing. */
const caseBlocks = (blocks: RichTextContent[]): RichTextContent[] =>
  blocks.length === 0 ? [{ type: 'paragraph' }] : blocks;

const conditionalSectionOf = (
  logic: ContentLogic,
  reading: Reading,
): RichTextContent => ({
  type: CONDITIONAL_SECTION,
  attrs: { meta: metaOfLogic(logic) },
  content: casesOfLogic(logic).map((sectionCase) => ({
    type: SECTION_CASE,
    attrs: { key: sectionCase.key, meta: sectionCase.meta },
    content: caseBlocks(blocksOf(sectionCase.content, reading)),
  })),
});

/**
 * The editor's document for a message: its text read as markdown or plain
 * text, each value an `inlineValue`, each switch inside a line a versions
 * element of conditional text (`ConditionalTextMeta`) whose versions are lines of
 * their own, and, in
 * markdown of several lines, each conditional section a `conditionalSection` and each field of a form a
 * `fieldBlock` (with its question and hint from `options.fieldText`, unless
 * `options.fieldBlockText` is `'none'`).
 *
 * Throws `MessageDocumentProblem` for a message the editor cannot show.
 */
export const messageToDocument = (
  message: string,
  format: MessageDocumentFormat,
  options: MessageDocumentOptions = {},
): RichTextContent => {
  const reading: Reading = { format, options };
  if (format.markdown && !format.singleLine) {
    const document = readContentDocument(message);
    if (document.problems.length > 0) {
      throw new MessageDocumentProblem(
        document.problems.some(({ kind }) => kind === 'inlineChoice')
          ? 'inlineChoice'
          : 'unreadableDocument',
      );
    }
    const blocks = blocksOf(document.nodes, reading);
    return {
      type: 'doc',
      content: blocks.length === 0 ? [{ type: 'paragraph' }] : blocks,
    };
  }
  const structure = messageStructure(message);
  if (!('nodes' in structure)) {
    throw new MessageDocumentProblem('unreadableDocument');
  }
  return lineDocumentOf(structure.nodes, reading);
};

// ---------------------------------------------------------------------------
// Writing: document → message
// ---------------------------------------------------------------------------

const plainTextOf = (content: RichTextContent): string => {
  if (content.type === 'text') return content.text ?? '';
  if (content.type === 'hardBreak') return '\n';
  return (content.content ?? []).map(plainTextOf).join('');
};

/**
 * Replaces each value and versions element with a marker, keeping its marks
 * on the marker, so the text around them can be written as markdown.
 */
const withMarkers = (
  content: RichTextContent,
  pieces: RichTextContent[],
): RichTextContent => {
  if (content.type === INLINE_VALUE || content.type === 'versions') {
    const index = pieces.length;
    pieces.push(content);
    return {
      type: 'text',
      text: markerFor(index),
      ...(content.marks !== undefined && { marks: content.marks }),
    };
  }
  if (content.content === undefined) return content;
  // Text on both sides of a value with the same marks is one run again, so
  // `**Hello {name}**` is written as one bold run, not two.
  const merged: RichTextContent[] = [];
  for (const child of content.content.map((node) =>
    withMarkers(node, pieces),
  )) {
    const last = merged.at(-1);
    if (
      last?.type === 'text' &&
      child.type === 'text' &&
      isEqual(last.marks ?? [], child.marks ?? [])
    ) {
      merged[merged.length - 1] = {
        ...last,
        text: (last.text ?? '') + (child.text ?? ''),
      };
    } else {
      merged.push(child);
    }
  }
  return { ...content, content: merged };
};

const lineDocument = (line: readonly RichTextContent[]): RichTextContent => ({
  type: 'doc',
  content: [
    line.length === 0
      ? { type: 'paragraph' }
      : { type: 'paragraph', content: [...line] },
  ],
});

/** The message nodes of a value's pill or a piece of conditional text. */
const pieceNodes = (
  piece: RichTextContent,
  format: MessageDocumentFormat,
): MessageNode[] => {
  const attrs = piece.attrs ?? {};
  if (piece.type === INLINE_VALUE) {
    const id = typeof attrs.id === 'string' ? attrs.id : '';
    return [{ kind: 'argument', name: id }];
  }
  const logic = conditionalTextMetaOf(attrs.meta);
  if (logic === undefined || !Array.isArray(attrs.versions)) return [];
  // A version of conditional text is written outside any plural, so its number
  // is written as the value the logic is on, as in a conditional section.
  return conditionalTextNodes(
    conditionalTextOfVersions(
      logic,
      attrs.versions.filter(isRichTextVersion).map((version) => ({
        key: version.key,
        content: messageNodesOf(lineDocument(version.content), format, true),
      })),
      [],
    ),
  );
};

const messageNodesOf = (
  document: RichTextContent,
  format: MessageDocumentFormat,
  isVersion: boolean,
): MessageNode[] => {
  const pieces: RichTextContent[] = [];
  const marked = withMarkers(document, pieces);
  let text: string;
  if (!format.markdown) {
    text = plainTextOf(marked);
  } else if (isVersion) {
    // A version keeps the spaces at its ends: they sit in a sentence.
    const line = marked.content?.[0]?.content ?? [];
    const [before, , after] = edgeSpace(plainTextOf(marked));
    const written = richTextContentToMarkdown(lineDocument(line), true, true);
    text = before + written.trim() + after;
  } else {
    text = richTextContentToMarkdown(marked, format.singleLine, true);
  }

  const nodes: MessageNode[] = [];
  let at = 0;
  for (const match of text.matchAll(MARKER)) {
    if (match.index > at) {
      nodes.push({ kind: 'text', text: text.slice(at, match.index) });
    }
    const piece = pieces[Number(match[1])];
    if (piece !== undefined) {
      nodes.push(...pieceNodes(piece, format));
    }
    at = match.index + match[0].length;
  }
  if (at < text.length) nodes.push({ kind: 'text', text: text.slice(at) });
  return nodes;
};

/**
 * Whether a message structure (`messageStructure`) shows nothing: only blank
 * words. PV's `isBlankMessage` asks the same of a stored message.
 */
export const isBlankStructure = (nodes: readonly MessageNode[]): boolean =>
  nodes.every((node) => node.kind === 'text' && node.text.trim() === '');

const MARKDOWN_LINE: MessageDocumentFormat = {
  markdown: true,
  singleLine: true,
};

/** A field's question or hint as a message, or undefined when it is empty. */
const fieldLineMessage = (
  content: readonly RichTextContent[] | undefined,
): string | undefined => {
  const nodes = messageNodesOf(
    lineDocument(content ?? []),
    MARKDOWN_LINE,
    false,
  );
  return isBlankStructure(nodes) ? undefined : printMessageStructure(nodes);
};

const fieldTextOf = (block: RichTextContent): [string, FieldText] => {
  const attrs = block.attrs ?? {};
  const fieldId = typeof attrs.fieldId === 'string' ? attrs.fieldId : '';
  const [label, hint] = [FIELD_LABEL, FIELD_HINT].map(
    (type) => block.content?.find((child) => child.type === type)?.content,
  );
  const prompt = fieldLineMessage(label);
  const hintMessage = fieldLineMessage(hint);
  return [
    fieldId,
    {
      variable: typeof attrs.variable === 'string' ? attrs.variable : '',
      showValidationHints: attrs.showValidationHints === true,
      inline: attrs.inline === true,
      ...(typeof attrs.component === 'string' &&
        attrs.component !== '' && { component: attrs.component }),
      ...(prompt !== undefined && { prompt }),
      ...(hintMessage !== undefined && { hint: hintMessage }),
    },
  ];
};

type Writing = Readonly<{
  format: MessageDocumentFormat;
  fieldTexts: Map<string, FieldText>;
}>;

/**
 * A document's nodes from the editor's blocks. A blank line between two of
 * them is written as markdown of its own where a field or a conditional section is
 * on either side of it, and by the markdown writer inside a run of text. One
 * at either end of the document is left out, as the markdown writer does.
 */
const contentOfBlocks = (
  blocks: readonly RichTextContent[],
  writing: Writing,
): ContentNode[] => {
  const nodes: ContentNode[] = [];
  let blankLines: ContentNode[] = [];
  const addBlankLine = (block: RichTextContent) => {
    const text = blankLineMarkdown(block);
    if (text === undefined || nodes.length === 0) return;
    blankLines.push({ kind: 'markdown', nodes: [{ kind: 'text', text }] });
  };
  const addNode = (node: ContentNode) => {
    nodes.push(...blankLines, node);
    blankLines = [];
  };
  let run: RichTextContent[] = [];
  const endRun = () => {
    if (run.length === 0) return;
    const last = run.findLastIndex(
      (block) => blankLineMarkdown(block) === undefined,
    );
    const after = run.slice(last + 1);
    // In a case of a number block, the number is written as the value the
    // block is on, which reads the same in every case.
    const written = messageNodesOf(
      { type: 'doc', content: run },
      writing.format,
      false,
    );
    if (!isBlankStructure(written))
      addNode({ kind: 'markdown', nodes: written });
    after.forEach(addBlankLine);
    run = [];
  };
  for (const block of blocks) {
    if (block.type === FIELD_BLOCK) {
      endRun();
      const [fieldId, text] = fieldTextOf(block);
      writing.fieldTexts.set(fieldId, text);
      addNode({ kind: 'field', fieldId });
      continue;
    }
    if (block.type === CONDITIONAL_SECTION) {
      endRun();
      const logic = contentLogicOf(block, writing);
      if (logic !== undefined) addNode({ kind: 'logic', logic });
      continue;
    }
    if (run.length === 0 && blankLineMarkdown(block) !== undefined) {
      addBlankLine(block);
      continue;
    }
    run.push(block);
  }
  endRun();
  return nodes;
};

const contentLogicOf = (
  block: RichTextContent,
  writing: Writing,
): ContentLogic | undefined => {
  const meta = conditionalSectionMetaOf(block.attrs?.meta);
  if (meta === undefined) return undefined;
  const cases = (block.content ?? [])
    .filter((child) => child.type === SECTION_CASE)
    .map((child): CaseContent => {
      const key = typeof child.attrs?.key === 'string' ? child.attrs.key : '';
      return {
        key,
        meta: child.attrs?.meta,
        content: contentOfBlocks(child.content ?? [], writing),
      };
    });
  return logicOfCases(meta, cases);
};

/**
 * The message nodes the editor's document of one line is: its text as
 * markdown or plain text, each value an argument, and each versions element
 * conditional text in its one shape.
 */
const documentToMessageNodes = (
  document: RichTextContent,
  format: MessageDocumentFormat,
): MessageNode[] => messageNodesOf(document, format, false);

/**
 * The message the editor's document is, or undefined for a document that says
 * nothing, and the question, hint and settings of each field it places, by
 * field id (for the text of a form; see `FieldText`). Markdown of several
 * lines is written as `printContentDocument` writes a document: its blocks
 * separated by blank lines, each conditional section in its one shape, each field as
 * `![](field:<id>)`.
 */
export const documentToMessage = (
  document: RichTextContent,
  format: MessageDocumentFormat,
): Readonly<{
  message: string | undefined;
  fieldTexts: ReadonlyMap<string, FieldText>;
}> => {
  const fieldTexts = new Map<string, FieldText>();
  if (format.markdown && !format.singleLine) {
    const nodes = contentOfBlocks(document.content ?? [], {
      format,
      fieldTexts,
    });
    const message = printContentDocument(nodes);
    return {
      message: message.trim() === '' ? undefined : message,
      fieldTexts,
    };
  }
  const nodes = documentToMessageNodes(document, format);
  return {
    message: isBlankStructure(nodes) ? undefined : printMessageStructure(nodes),
    fieldTexts,
  };
};

/**
 * The editor node of one field block, with `text` as its question and hint:
 * what a form's text holds for the field `fieldId`. Conditional text in the
 * question is named as the editor names it (`conditionalText`). Undefined where
 * the block cannot be opened (`MessageDocumentProblem`).
 */
export const fieldBlockNodeOf = (
  fieldId: string,
  text: FieldText,
  conditionalText?: ConditionalTextLabels,
): RichTextContent | undefined => {
  try {
    return messageToDocument(
      fieldBlockMarkdown(fieldId),
      { markdown: true, singleLine: false },
      {
        fieldText: (candidate) => (candidate === fieldId ? text : undefined),
        ...(conditionalText !== undefined && { conditionalText }),
      },
    ).content?.[0];
  } catch (error) {
    if (error instanceof MessageDocumentProblem) return undefined;
    throw error;
  }
};
