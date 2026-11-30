import { boundedCache } from '@codaco/shared-consts';

import {
  dynamicValueNameFor,
  FALSE_CASE,
  parseDynamicValueName,
  TRUE_CASE,
} from '../schemas/9/dynamic-value-names.ts';
import { MISSING_CASE } from './dynamicValueMessages.ts';
import { fieldBlockMarkdown, readFieldBlockUrl } from './fieldBlock.ts';
import {
  type ConditionVersion,
  type Logic,
  logicVersions,
  type NumberVersionsByCategory,
} from './logic.ts';
import { markdownTree } from './markdownTree.ts';
import { isPluralCategory } from './messageArguments.ts';
import {
  type MessageNode,
  type MessageSwitch,
  type MessageVersion,
  messageStructure,
  printMessageStructure,
} from './messageStructure.ts';

/**
 * Text of several lines read as a document: runs of markdown, the fields of a
 * form, and logic blocks, each of which shows one of its versions. This is the
 * one reading of such text. Validation, the editor, the interview and the
 * protocol summary all read it through `readContentDocument`, and the editor
 * writes it through `printContentDocument`.
 *
 * A logic block is an ICU `select` (or a `select` around a `plural`) that is
 * a whole block of the text: the text before it is empty or ends with a
 * blank line, and the text after it is empty or starts with one. Each of its
 * versions is a document of its own, which may contain any block, including
 * fields and further logic blocks. A field is a paragraph that contains only
 * `![](field:<id>)` (see `fieldBlock.ts`).
 */
export type ContentNodes = readonly ContentNode[];

export type ContentNode =
  /**
   * Whole markdown blocks: text, the values it shows, and its inline logic.
   * A `#` in a version of a number block is read as the value the block is
   * on, which is the number it shows (`withCountAsValue`). A switch that is
   * not a whole block is kept here as it is written: inline logic, whose
   * versions `readInlineLogic` reads, or, in text with a problem
   * (`inlineChoice`, `unrecognisedLogic`), a switch that is kept so that it
   * is not lost, with any `#` of a plural inside it.
   */
  | Readonly<{ kind: 'markdown'; nodes: readonly MessageNode[] }>
  | Readonly<{ kind: 'field'; fieldId: string }>
  | Readonly<{ kind: 'logic'; logic: ContentLogic }>;

/**
 * The logic of a logic block (see `Logic`), whose versions are documents. A
 * number block has a version for each plural category of its language.
 */
export type ContentLogic = Logic<
  ContentNodes,
  NumberVersionsByCategory<ContentNodes>
>;

export type ContentDocumentProblemKind =
  /** The text is not a message that can be read (bad ICU syntax). */
  | 'unreadable'
  /**
   * A choice of versions inside a line that is not inline logic (see
   * `readInlineLogic`).
   */
  | 'inlineChoice'
  /** A whole-block choice that is not one of the logic block shapes. */
  | 'unrecognisedLogic'
  /** A field block beside other content, or inside other markdown. */
  | 'fieldNotOwnParagraph'
  /** A field block inside a list. */
  | 'fieldInList'
  /** A field block written with alternative text. */
  | 'fieldHasDescription'
  /**
   * A field block written in a form other than `![](field:<id>)`, such as
   * with a title or with its address in angle brackets.
   */
  | 'fieldNotStandard'
  /** A field block named through a reference (`![][x]`, `[x]: field:…`). */
  | 'fieldByReference';

type ContentDocumentProblem = Readonly<{
  kind: ContentDocumentProblemKind;
  /** The version keys from the top of the text to where the problem is. */
  at: readonly string[];
}>;

type ContentDocumentReading = Readonly<{
  nodes: ContentNodes;
  problems: readonly ContentDocumentProblem[];
}>;

const OTHER_CASE = 'other';
const PARTICIPANT_NAME = dynamicValueNameFor({
  kind: 'participant',
  role: 'node',
});

// Stands where a run shows a value, a count or a switch, so that markdown
// reads it as one character of text. A private-use character, which authored
// text does not contain and markdown gives no meaning.
const NOT_TEXT = '';

const BLANK_LINE_BEFORE = /\n[^\S\n]*\n[^\S\n]*$/;
const BLANK_LINE_AFTER = /^[^\S\n]*\n[^\S\n]*\n/;
const LEADING_BLANK_LINES = /^(?:[^\S\n]*\n)+/;

const isBlank = (text: string) => text.trim() === '';

type Run = MessageNode[];

const runText = (run: readonly MessageNode[]): string =>
  run.map((node) => (node.kind === 'text' ? node.text : NOT_TEXT)).join('');

/**
 * The nodes of `run` that cover characters `start` to `end` of its text
 * (`runText`), where each node that is not text is one character.
 */
const sliceRun = (
  run: readonly MessageNode[],
  start: number,
  end: number,
): MessageNode[] => {
  const nodes: MessageNode[] = [];
  let offset = 0;
  for (const node of run) {
    const length = node.kind === 'text' ? node.text.length : 1;
    const from = Math.max(start, offset);
    const to = Math.min(end, offset + length);
    if (from < to) {
      nodes.push(
        node.kind === 'text'
          ? { kind: 'text', text: node.text.slice(from - offset, to - offset) }
          : node,
      );
    }
    offset += length;
  }
  return nodes;
};

/** `run` without blank lines at its start or white space at its end. */
const trimRun = (run: readonly MessageNode[]): MessageNode[] => {
  const nodes = [...run];
  const first = nodes[0];
  if (first?.kind === 'text') {
    const text = first.text.replace(LEADING_BLANK_LINES, '');
    if (text === '') nodes.shift();
    else nodes[0] = { kind: 'text', text };
  }
  const last = nodes.at(-1);
  if (last?.kind === 'text') {
    // `trimEnd` removes what `\s+$` matches, in time that grows with the
    // length of the text: the expression is tried from each white space
    // character, so a long run of it before other text takes time that grows
    // with the square of the run's length.
    const text = last.text.trimEnd();
    if (text === '') nodes.pop();
    else nodes[nodes.length - 1] = { kind: 'text', text };
  }
  return nodes;
};

type MarkdownTreeNode = Readonly<{
  type: string;
  url?: string;
  alt?: string | null;
  children?: readonly MarkdownTreeNode[];
  position?: Readonly<{
    start: Readonly<{ offset?: number }>;
    end: Readonly<{ offset?: number }>;
  }>;
}>;

type FieldParagraph = Readonly<{
  fieldId: string;
  start: number;
  end: number;
  described: boolean;
  /** Whether the image is written exactly as `fieldBlockMarkdown` writes it. */
  standard: boolean;
}>;

const fieldOf = (node: MarkdownTreeNode): string | undefined =>
  (node.type === 'image' || node.type === 'definition') &&
  typeof node.url === 'string'
    ? readFieldBlockUrl(node.url)
    : undefined;

/** The paragraph's field, when the paragraph contains a field image only. */
const ownFieldOf = (paragraph: MarkdownTreeNode): string | undefined => {
  const [only, ...rest] = paragraph.children ?? [];
  if (only === undefined || rest.length > 0 || only.type !== 'image') {
    return undefined;
  }
  return fieldOf(only);
};

/** Problems with field images below `node`, which is not a field paragraph. */
const misplacedFields = (
  node: MarkdownTreeNode,
  inList: boolean,
): ContentDocumentProblemKind[] => {
  if (fieldOf(node) !== undefined) {
    if (node.type === 'definition') return ['fieldByReference'];
    return [inList ? 'fieldInList' : 'fieldNotOwnParagraph'];
  }
  const nestedInList = inList || node.type === 'list';
  return (node.children ?? []).flatMap((child) =>
    misplacedFields(child, nestedInList),
  );
};

/**
 * The run's top-level field paragraphs, by their place in its text, and the
 * problems with every other field image in it.
 */
const fieldsInRun = (
  text: string,
): Readonly<{
  fields: readonly FieldParagraph[];
  problems: readonly ContentDocumentProblemKind[];
}> => {
  // Most text names no field; its markdown need not be read for one.
  if (!/field/i.test(text)) return { fields: [], problems: [] };
  const fields: FieldParagraph[] = [];
  const problems: ContentDocumentProblemKind[] = [];
  const root = markdownTree(text) as MarkdownTreeNode;
  for (const child of root.children ?? []) {
    const fieldId = child.type === 'paragraph' ? ownFieldOf(child) : undefined;
    const start = child.position?.start.offset;
    const end = child.position?.end.offset;
    if (fieldId !== undefined && start !== undefined && end !== undefined) {
      const [image] = child.children ?? [];
      const imageStart = image?.position?.start.offset;
      const imageEnd = image?.position?.end.offset;
      fields.push({
        fieldId,
        start,
        end,
        described: typeof image?.alt === 'string' && image.alt.trim() !== '',
        standard:
          imageStart !== undefined &&
          imageEnd !== undefined &&
          text.slice(imageStart, imageEnd) === fieldBlockMarkdown(fieldId),
      });
      continue;
    }
    problems.push(...misplacedFields(child, false));
  }
  return { fields, problems };
};

/**
 * The blocks of one run of text: markdown, split at each paragraph that is a
 * field.
 */
const runBlocks = (
  run: readonly MessageNode[],
  at: readonly string[],
  problems: ContentDocumentProblem[],
): ContentNode[] => {
  const text = runText(run);
  if (isBlank(text)) return [];
  const found = fieldsInRun(text);
  for (const kind of found.problems) problems.push({ kind, at });
  const blocks: ContentNode[] = [];
  const pushMarkdown = (start: number, end: number) => {
    const nodes = trimRun(sliceRun(run, start, end));
    if (nodes.length > 0) blocks.push({ kind: 'markdown', nodes });
  };
  let offset = 0;
  for (const field of found.fields) {
    pushMarkdown(offset, field.start);
    if (field.described) problems.push({ kind: 'fieldHasDescription', at });
    else if (!field.standard) problems.push({ kind: 'fieldNotStandard', at });
    blocks.push({ kind: 'field', fieldId: field.fieldId });
    offset = field.end;
  }
  pushMarkdown(offset, text.length);
  return blocks;
};

const versionOf = (
  node: MessageSwitch,
  key: string,
): MessageVersion | undefined =>
  node.versions.find((version) => version.key === key);

const hasExactKeys = (node: MessageSwitch, keys: readonly string[]) =>
  node.versions.length === keys.length &&
  keys.every((key) => versionOf(node, key) !== undefined);

/**
 * A plural version's nodes with each `#` of that plural read as the value
 * the plural is on: `#` shows the number, and a version of a number block
 * is shown on its own, outside the plural, where `#` would be only text.
 * The value is the same number, formatted as any number the text shows,
 * and the editor writes it this way. A `#` in a switch inside the version
 * is not this plural's: in a nested plural it is that plural's number, and
 * in a select ICU reads it as text (it is a text node already).
 */
const withCountAsValue = (
  nodes: readonly MessageNode[],
  argument: string,
): MessageNode[] =>
  nodes.map((node) =>
    node.kind === 'count' ? { kind: 'argument', name: argument } : node,
  );

/** How the versions of a switch are read, as a logic block or inline logic. */
type LogicReading<C> = Readonly<{
  /** The content of a version, from its message nodes. */
  read: (nodes: readonly MessageNode[], at: readonly string[]) => C;
  /**
   * The `conditions` logic that a version's content is, when it is that and
   * nothing else: an `other` version that is the next version ("else if").
   */
  nestedConditions: (
    content: C,
  ) => Extract<SwitchLogic<C>, { kind: 'conditions' }> | undefined;
  /** LEGACY(W3-E): whether the `participant` kind is read (blocks only). */
  participant: boolean;
}>;

/** Logic whose versions are `C`, as a switch writes it. */
type SwitchLogic<C> = Logic<C, NumberVersionsByCategory<C>>;

/**
 * The logic a switch is, or undefined when its shape is none of the kinds:
 * `{condition_<id>, select, true {…} other {…}}` (`false` for "If not", and
 * an `other` that is one further such switch for "else if");
 * `{<value>, select, missing {…} <case key> {…} other {…}}` for each answer;
 * `{<value>, select, missing {…} other {{<value>, plural, …}}}` for a
 * number.
 */
const logicOf = <C>(
  node: MessageSwitch,
  at: readonly string[],
  { read, nestedConditions, participant }: LogicReading<C>,
): SwitchLogic<C> | undefined => {
  if (node.type !== 'select') return undefined;
  const parsed = parseDynamicValueName(node.argument);
  const readVersion = (key: string) =>
    read(versionOf(node, key)?.nodes ?? [], [...at, key]);

  if (parsed?.kind === 'condition') {
    const when = hasExactKeys(node, [TRUE_CASE, OTHER_CASE])
      ? ('met' as const)
      : hasExactKeys(node, [FALSE_CASE, OTHER_CASE])
        ? ('notMet' as const)
        : undefined;
    if (when === undefined) return undefined;
    const first: ConditionVersion<C> = {
      conditionId: parsed.conditionId,
      when,
      content: readVersion(when === 'met' ? TRUE_CASE : FALSE_CASE),
    };
    const otherwise = readVersion(OTHER_CASE);
    // An `other` that is one further `conditions` switch is its next
    // version ("else if"), as the editor shows it.
    const nested = nestedConditions(otherwise);
    if (nested !== undefined) {
      return {
        kind: 'conditions',
        versions: [first, ...nested.versions],
        otherwise: nested.otherwise,
      };
    }
    return { kind: 'conditions', versions: [first], otherwise };
  }

  // LEGACY(W3-E): the rule "is the participant" replaces it.
  if (node.argument === PARTICIPANT_NAME) {
    if (!participant || !hasExactKeys(node, [TRUE_CASE, OTHER_CASE])) {
      return undefined;
    }
    return {
      kind: 'participant',
      participant: readVersion(TRUE_CASE),
      otherwise: readVersion(OTHER_CASE),
    };
  }

  // A dynamic attribute has neither answers nor a number, and is never
  // missing: logic that chose by one would always show the same version.
  if (
    parsed?.kind === 'dynamicAttribute' ||
    versionOf(node, MISSING_CASE) === undefined ||
    versionOf(node, OTHER_CASE) === undefined
  ) {
    return undefined;
  }

  // A number: a `missing` version, and an `other` version that is only a
  // plural on the same value.
  const otherNodes = versionOf(node, OTHER_CASE)?.nodes ?? [];
  const [plural, ...afterPlural] = otherNodes;
  if (
    node.versions.length === 2 &&
    plural?.kind === 'switch' &&
    plural.type === 'plural' &&
    plural.argument === node.argument &&
    afterPlural.length === 0
  ) {
    if (
      plural.offset !== undefined ||
      plural.versions.some(({ key }) => !isPluralCategory(key))
    ) {
      return undefined;
    }
    const readCounted = (nodes: readonly MessageNode[], key: string) =>
      read(withCountAsValue(nodes, node.argument), [...at, OTHER_CASE, key]);
    return {
      kind: 'number',
      value: node.argument,
      missing: readVersion(MISSING_CASE),
      counted: {
        by: 'category',
        versions: plural.versions.flatMap(({ key, nodes }) =>
          isPluralCategory(key) && key !== OTHER_CASE
            ? [{ category: key, content: readCounted(nodes, key) }]
            : [],
        ),
        other: readCounted(
          versionOf(plural, OTHER_CASE)?.nodes ?? [],
          OTHER_CASE,
        ),
      },
    };
  }

  return {
    kind: 'answers',
    value: node.argument,
    missing: readVersion(MISSING_CASE),
    versions: node.versions
      .filter(({ key }) => key !== MISSING_CASE && key !== OTHER_CASE)
      .map(({ key, nodes }) => ({
        caseKey: key,
        content: read(nodes, [...at, key]),
      })),
    other: readVersion(OTHER_CASE),
  };
};

/** The `conditions` logic block that a document is, when it is only that. */
const nestedConditionsBlock = (
  content: ContentNodes,
): Extract<ContentLogic, { kind: 'conditions' }> | undefined => {
  const [only, ...rest] = content;
  return only?.kind === 'logic' &&
    only.logic.kind === 'conditions' &&
    rest.length === 0
    ? only.logic
    : undefined;
};

/**
 * One node of the content of a version of inline logic: text and the values
 * it shows, as a message has them (a `#` of a number's version is read as
 * the value, as in a logic block), or further inline logic.
 */
export type InlineNode =
  | Exclude<MessageNode, MessageSwitch>
  | Readonly<{ kind: 'inlineLogic'; logic: InlineLogic }>;

/** The content of a version of inline logic: part of one line. */
export type InlineContent = readonly InlineNode[];

/**
 * Inline logic: logic within one line of text, or within a paragraph, whose
 * versions are parts of that line (see `Logic`). It is written as a switch
 * inside the line, in the shapes that a logic block has (see `logicOf`),
 * and is the same choice as a logic block, made inside a sentence. A
 * version cannot contain a line break, and so no block.
 */
export type InlineLogic = SwitchLogic<InlineContent>;

/** The `conditions` inline logic that content is, when it is only that. */
const nestedInlineConditions = (
  content: InlineContent,
): Extract<InlineLogic, { kind: 'conditions' }> | undefined => {
  const [only, ...rest] = content;
  return only?.kind === 'inlineLogic' &&
    only.logic.kind === 'conditions' &&
    rest.length === 0
    ? only.logic
    : undefined;
};

const LINE_BREAK = /[\r\n]/;

/**
 * The inline logic that a switch inside a line is, or undefined when it is
 * not inline logic: a switch of none of the shapes of logic (see `logicOf`),
 * or one with a version, at any depth, that contains a line break or a
 * switch that is not inline logic either. The switch is the stored form;
 * this is what an editor shows of it and what validation reads.
 */
export const readInlineLogic = (
  node: MessageSwitch,
): InlineLogic | undefined => {
  let readable = true;
  const reading: LogicReading<InlineContent> = {
    read: (nodes) =>
      nodes.flatMap((inner): InlineNode[] => {
        if (inner.kind === 'switch') {
          const logic = logicOf(inner, [], reading);
          if (logic === undefined) {
            readable = false;
            return [];
          }
          return [{ kind: 'inlineLogic', logic }];
        }
        if (inner.kind === 'text' && LINE_BREAK.test(inner.text)) {
          readable = false;
        }
        return [inner];
      }),
    nestedConditions: nestedInlineConditions,
    participant: false,
  };
  const logic = logicOf(node, [], reading);
  return readable ? logic : undefined;
};

/**
 * Whether the switch at `index` of `nodes` is a whole block: the text since
 * the last switch is blank or ends with a blank line, and the text up to the
 * next switch is blank or starts with one.
 */
const standsAsBlock = (
  nodes: readonly MessageNode[],
  index: number,
): boolean => {
  let before = '';
  for (let at = index - 1; at >= 0; at -= 1) {
    const node = nodes[at];
    if (node === undefined || node.kind === 'switch') break;
    before = (node.kind === 'text' ? node.text : NOT_TEXT) + before;
  }
  let after = '';
  for (let at = index + 1; at < nodes.length; at += 1) {
    const node = nodes[at];
    if (node === undefined || node.kind === 'switch') break;
    after += node.kind === 'text' ? node.text : NOT_TEXT;
  }
  const blankBefore = isBlank(before) || BLANK_LINE_BEFORE.test(before);
  const blankAfter = isBlank(after) || BLANK_LINE_AFTER.test(after);
  // Indented, the switch would continue a list item or start code.
  const indented = /[^\S\n]$/.test(before) && !isBlank(before);
  return blankBefore && blankAfter && !indented;
};

const readLevel = (
  nodes: readonly MessageNode[],
  at: readonly string[],
  problems: ContentDocumentProblem[],
): ContentNodes => {
  const reading: LogicReading<ContentNodes> = {
    read: (inner, innerAt) => readLevel(inner, innerAt, problems),
    nestedConditions: nestedConditionsBlock,
    participant: true,
  };
  const blocks: ContentNode[] = [];
  let run: Run = [];
  const endRun = () => {
    blocks.push(...runBlocks(run, at, problems));
    run = [];
  };
  nodes.forEach((node, index) => {
    if (node.kind !== 'switch') {
      run.push(node);
      return;
    }
    if (!standsAsBlock(nodes, index)) {
      // Inline logic stays in its line, as it is written.
      if (readInlineLogic(node) === undefined) {
        problems.push({ kind: 'inlineChoice', at });
      }
      run.push(node);
      return;
    }
    const logic = logicOf(node, at, reading);
    if (logic === undefined) {
      problems.push({ kind: 'unrecognisedLogic', at });
      endRun();
      blocks.push({ kind: 'markdown', nodes: [node] });
      return;
    }
    endRun();
    blocks.push({ kind: 'logic', logic });
  });
  endRun();
  return blocks;
};

const readMessage = (message: string): ContentDocumentReading => {
  const structure = messageStructure(message);
  if (!('nodes' in structure)) {
    return { nodes: [], problems: [{ kind: 'unreadable', at: [] }] };
  }
  const problems: ContentDocumentProblem[] = [];
  const nodes = readLevel(structure.nodes, [], problems);
  return { nodes, problems };
};

/**
 * The document a message of several lines is (see `ContentNode`), with what
 * stops it being read as one: a choice inside a sentence, a whole-block
 * choice that is no logic block, and a field written where it cannot be a
 * block. Leading and trailing blank lines of each version are not
 * significant.
 *
 * Validation, the editor and the interview read the same text many times,
 * mostly text that has not changed, and a reading is only ever read, so
 * readings are kept (`boundedCache`).
 */
export const readContentDocument: (message: string) => ContentDocumentReading =
  boundedCache(500, readMessage);

const BLOCK_SEPARATOR: MessageNode = { kind: 'text', text: '\n\n' };

const version = (key: string, nodes: ContentNodes): MessageVersion => ({
  key,
  nodes: documentNodes(nodes),
});

/**
 * The message nodes of a logic block: one switch, in the shape of its kind.
 * A `conditions` block without versions chooses nothing, and is written as
 * its `otherwise` content.
 */
const logicNodes = (logic: ContentLogic): readonly MessageNode[] => {
  switch (logic.kind) {
    // No switch reads as `same`; written, it is its one version.
    case 'same':
      return documentNodes(logic.version);
    case 'conditions': {
      const [first, ...rest] = logic.versions;
      if (first === undefined) return documentNodes(logic.otherwise);
      // Each further version is the whole `other` version ("else if").
      const otherwise: ContentNodes =
        rest.length === 0
          ? logic.otherwise
          : [{ kind: 'logic', logic: { ...logic, versions: rest } }];
      return [
        {
          kind: 'switch',
          argument: dynamicValueNameFor({
            kind: 'condition',
            conditionId: first.conditionId,
          }),
          type: 'select',
          versions: [
            version(
              first.when === 'met' ? TRUE_CASE : FALSE_CASE,
              first.content,
            ),
            version(OTHER_CASE, otherwise),
          ],
        },
      ];
    }
    case 'answers':
      return [
        {
          kind: 'switch',
          argument: logic.value,
          type: 'select',
          versions: [
            version(MISSING_CASE, logic.missing),
            ...logic.versions.map(({ caseKey, content }) =>
              version(caseKey, content),
            ),
            version(OTHER_CASE, logic.other),
          ],
        },
      ];
    case 'number': {
      // `other` last; ICU requires one.
      const plural: MessageSwitch = {
        kind: 'switch',
        argument: logic.value,
        type: 'plural',
        versions: [
          ...logic.counted.versions.map(({ category, content }) =>
            version(category, content),
          ),
          version(OTHER_CASE, logic.counted.other),
        ],
      };
      return [
        {
          kind: 'switch',
          argument: logic.value,
          type: 'select',
          versions: [
            version(MISSING_CASE, logic.missing),
            { key: OTHER_CASE, nodes: [plural] },
          ],
        },
      ];
    }
    case 'participant':
    default:
      return [
        {
          kind: 'switch',
          argument: PARTICIPANT_NAME,
          type: 'select',
          versions: [
            version(TRUE_CASE, logic.participant),
            version(OTHER_CASE, logic.otherwise),
          ],
        },
      ];
  }
};

const blockNodes = (node: ContentNode): readonly MessageNode[] => {
  switch (node.kind) {
    case 'markdown':
      return node.nodes;
    case 'field':
      return [{ kind: 'text', text: fieldBlockMarkdown(node.fieldId) }];
    case 'logic':
    default:
      return logicNodes(node.logic);
  }
};

/** The message nodes of a document: its blocks, separated by blank lines. */
const documentNodes = (nodes: ContentNodes): MessageNode[] =>
  nodes.flatMap((node, index) => [
    ...(index === 0 ? [] : [BLOCK_SEPARATOR]),
    ...blockNodes(node),
  ]);

/**
 * The message a document is written as: its blocks separated by one blank
 * line, each logic block in its one shape (see `ContentLogic`), each field
 * as `![](field:<id>)`. Text read by `readContentDocument` and printed again
 * comes back unchanged when it was written this way.
 */
export const printContentDocument = (nodes: ContentNodes): string =>
  printMessageStructure(documentNodes(nodes));

/** The documents of a logic block's versions, in the order they are written. */
const versionContents = (logic: ContentLogic): readonly ContentNodes[] =>
  logicVersions(logic).map(({ content }) => content);

/**
 * The id of every field the document places, in document order, in every
 * version of every logic block.
 */
export const fieldIdsIn = (nodes: ContentNodes): readonly string[] =>
  nodes.flatMap((node) => {
    if (node.kind === 'field') return [node.fieldId];
    if (node.kind === 'logic')
      return versionContents(node.logic).flatMap(fieldIdsIn);
    return [];
  });

/**
 * Every logic block of the document, at any depth, outer blocks before the
 * blocks inside them, each with the fields inside it (at any depth).
 */
export const logicBlocksIn = (
  nodes: ContentNodes,
): readonly Readonly<{
  logic: ContentLogic;
  fieldIds: readonly string[];
}>[] =>
  nodes.flatMap((node) => {
    if (node.kind !== 'logic') return [];
    const versions = versionContents(node.logic);
    return [
      { logic: node.logic, fieldIds: versions.flatMap(fieldIdsIn) },
      ...versions.flatMap(logicBlocksIn),
    ];
  });
