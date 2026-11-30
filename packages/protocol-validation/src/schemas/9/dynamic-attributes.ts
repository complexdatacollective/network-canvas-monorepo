import { z } from 'zod';

import { CodebookNameSchema, holdsLineBreak } from '@codaco/shared-consts';

import { isBlankMessage } from '../../localization/blankText.ts';
import {
  CONTENT_DOCUMENT_PROBLEMS,
  findContentDocumentTextProblem,
} from '../../localization/contentDocumentProblems.ts';
import {
  dynamicValueNamesIn,
  findDynamicMessageSyntaxProblem,
  findFormattedMessageProblem,
} from '../../localization/dynamicValueMessages.ts';
import {
  type Logic,
  logicValueNames,
  logicVersions,
  type LogicVersionRole,
  type NumberVersionsByMessage,
} from '../../localization/logic.ts';
import {
  findDeclaredArgumentProblem,
  type MessageArguments,
} from '../../localization/messageArguments.ts';
import {
  type MessageNode,
  messageStructure,
} from '../../localization/messageStructure.ts';
import {
  dynamicValueNameReference,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { functionInputName, FunctionUseSchema } from './functions.ts';
import {
  emptyOrNonBlankText,
  heldTranslations,
  localizedString,
  type LocalizedString,
} from './localized-string.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';

export { isDynamicValueNameReference } from './dynamic-value-names.ts';

/**
 * A dynamic attribute: a value of an entity type, whose wording is chosen by
 * logic and recalculated as what it reads changes. It belongs to a codebook
 * entity type (a node type, an edge type, or the participant) and applies
 * across the whole protocol: every node type has one called Label (its
 * `label`), and any entity type may have others, each with a name (its
 * `dynamicAttributes`). A dynamic attribute stands on its own, as a name or a
 * phrase; grammar belongs in inline logic.
 *
 * Text names one by the role of the entity it is read on: the Label as
 * `<role>_label`, any other as `<role>_dynamic_<id>` (see
 * `dynamicValueNameFor`). Its definition is the same in every language: only
 * the words of a version are translated, and a version without words is
 * written once for every language (see `VersionWording`).
 *
 * A definition reads only its own entity: its attributes, its other dynamic
 * attributes, its functions and conditions, and today's date. It reads them
 * by the role of its own entity (`node_…` in a node type's definitions).
 *
 * LEGACY(W3-E): a stage's own dynamic attributes (`stage.dynamicAttributes`,
 * named by text as `dynamic_<id>`) and the `participant` kind of logic, which
 * the rule "is the participant" replaces.
 */

/**
 * The wording of one version, in each language: a few words on one line,
 * written as any other one line of text is (markdown, so bold and italics,
 * and the values its owner's text can show, including other dynamic
 * attributes). An empty version shows nothing (a mark shown only for some
 * answers, say). Which values it shows, and that no dynamic attribute shows
 * itself through it, is checked against its owner
 * (`findDynamicAttributeProblems`).
 */
const translatedWording = () =>
  localizedString(
    emptyOrNonBlankText(),
    { format: 'markdown', lines: 'single' },
    { dynamicValues: 'dynamicAttribute' },
  );

/**
 * The name, in number wording, of the number that it is worded for.
 */
export const NUMBER_WORDING_COUNT = 'count';

/**
 * What number wording may use besides the values that other wording shows:
 * the number it is worded for, as a plural whose versions may be empty.
 */
export const NUMBER_WORDING_ARGUMENTS: MessageArguments = {
  [NUMBER_WORDING_COUNT]: { kind: 'plural', emptyVersions: true },
};

/**
 * The wording for a number, in each language, with a version for each plural
 * category that the language has (`{count, plural, one {# child} other {#
 * children}}`), each written as other wording is (`translatedWording`). The
 * wording, or the version of any plural category, may be empty, and then
 * shows nothing.
 */
const translatedNumberWording = () =>
  localizedString(
    emptyOrNonBlankText(),
    { format: 'markdown', lines: 'single' },
    { dynamicValues: 'dynamicAttribute', arguments: NUMBER_WORDING_ARGUMENTS },
  );

// The markdown marks that a version may use, and the characters that a
// message's own quoting adds, are never words; nor is a character reference
// such as `&amp;`, which spells a character with letters.
const CHARACTER_REFERENCE = /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);/gi;
const LETTER = /\p{L}/u;

/** The text that `nodes` show, without the values they show. */
const textOf = (nodes: readonly MessageNode[]): string =>
  nodes
    .map((node) => {
      if (node.kind === 'text') return node.text;
      if (node.kind === 'switch') {
        return node.versions.map((version) => textOf(version.nodes)).join(' ');
      }
      return ' ';
    })
    .join('');

/**
 * Whether a message contains words: a letter of any script remains once the
 * values it shows, its message syntax and its markdown marks are removed.
 * Emoji, digits and punctuation are not words, so `{node_dynamic_…} 🌟` and
 * `{function_…}.` contain none. A version that contains words is translated;
 * one that contains none is the same in every language. A message that does
 * not parse is read as it is written.
 */
export const hasWords = (message: string): boolean => {
  const structure = messageStructure(message);
  const text = 'nodes' in structure ? textOf(structure.nodes) : message;
  return LETTER.test(text.replace(CHARACTER_REFERENCE, ' '));
};

const EVERY_LANGUAGE_WORDING = 'everyLanguageWording' as const;

/**
 * Why `message` cannot be one line of a version written once for every
 * language, or undefined when it can: the checks that one translation of a
 * version passes (`translatedWording`), and no words. Which values it shows
 * is checked against its owner, as a translation's are.
 */
const findEveryLanguageProblem = (
  message: string,
  declaration: MessageArguments | undefined,
): string | undefined => {
  if (message !== '' && isBlankMessage(message)) {
    return 'This wording cannot be blank.';
  }
  if (holdsLineBreak(message)) {
    return 'This wording cannot contain a line break.';
  }
  const problem =
    findDynamicMessageSyntaxProblem(message) ??
    findFormattedMessageProblem(message) ??
    (declaration === undefined
      ? findContentDocumentTextProblem(message, {
          format: 'markdown',
          lines: 'single',
        })
      : findDeclaredArgumentProblem(
          message,
          declaration,
          CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
        ));
  if (problem !== undefined) return problem;
  return hasWords(message)
    ? 'A version written once for every language cannot contain words. Write a version that contains words in each language.'
    : undefined;
};

/**
 * A version written once for every language: one message that contains no
 * words (`hasWords`), such as `{function_…} 🌟`. Marked, so that the walkers
 * that read a protocol's text find it (`getEveryLanguageWordingDescriptor`).
 */
const everyLanguageWording = (declaration?: MessageArguments) =>
  z.strictObject({
    everyLanguage: z
      .string()
      .superRefine((message, ctx) => {
        const problem = findEveryLanguageProblem(message, declaration);
        if (problem !== undefined) {
          ctx.addIssue({ code: 'custom', message: problem });
        }
      })
      .meta({
        [EVERY_LANGUAGE_WORDING]:
          declaration === undefined ? {} : { arguments: declaration },
      }),
  });

/** What a version written once for every language may use besides values. */
export type EveryLanguageWordingDescriptor = Readonly<{
  arguments?: MessageArguments;
}>;

/**
 * The marker of a version written once for every language, on its
 * `everyLanguage` message, or undefined when `schema` is not one: what the
 * walkers that read a protocol's text find it by.
 */
export const getEveryLanguageWordingDescriptor = (
  schema: z.ZodType,
): EveryLanguageWordingDescriptor | undefined => {
  const descriptor: unknown = schema.meta()?.[EVERY_LANGUAGE_WORDING];
  if (!isRecord(descriptor)) return undefined;
  return descriptor.arguments === NUMBER_WORDING_ARGUMENTS
    ? { arguments: NUMBER_WORDING_ARGUMENTS }
    : {};
};

/**
 * The interface text that a version may show in place of words of its own:
 * Network Canvas's wording, supplied in every language that Network Canvas
 * supplies and reworded protocol-wide in its `interfaceText`. Only
 * `nodeNumberLabel` ("Node {number}", with the number of the node the
 * version is read on), the Otherwise version of the default Label.
 */
const interfaceTextWording = () =>
  z.strictObject({ interfaceText: z.literal('nodeNumberLabel') });

/**
 * `translations`, refusing at once a version written in another form, so
 * that a problem with one is reported as that form's rather than as a
 * language tag that is not one.
 */
const asTranslations = <T extends z.ZodType<Readonly<Record<string, string>>>>(
  translations: T,
) =>
  translations.refine(
    (wording) => !('everyLanguage' in wording) && !('interfaceText' in wording),
    { abort: true, message: 'This version is not written in each language.' },
  );

/**
 * The wording of one version of a dynamic attribute:
 * - its wording in each language (`LocalizedString`), for a version that
 *   contains words;
 * - `{ everyLanguage }`, one message the same in every language, for a
 *   version that contains no words;
 * - `{ interfaceText: 'nodeNumberLabel' }`, Network Canvas's wording.
 */
export const VersionWordingSchema = z.union([
  asTranslations(translatedWording()),
  everyLanguageWording(),
  interfaceTextWording(),
]);

/**
 * The wording of a number version: one plural message, in each language, or
 * once for every language when it contains no words.
 */
const NumberVersionWordingSchema = z.union([
  asTranslations(translatedNumberWording()),
  everyLanguageWording(NUMBER_WORDING_ARGUMENTS),
]);

export type EveryLanguageWording = Readonly<{ everyLanguage: string }>;
export type InterfaceTextWording = Readonly<{
  interfaceText: 'nodeNumberLabel';
}>;
export type VersionWording =
  | LocalizedString
  | EveryLanguageWording
  | InterfaceTextWording;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a version's wording is written once for every language. */
export const isEveryLanguageWording = (
  wording: unknown,
): wording is EveryLanguageWording =>
  isRecord(wording) && typeof wording.everyLanguage === 'string';

/** Whether a version's wording is Network Canvas's interface text. */
export const isInterfaceTextWording = (
  wording: unknown,
): wording is InterfaceTextWording =>
  isRecord(wording) && wording.interfaceText === 'nodeNumberLabel';

/**
 * The messages that a version's wording contains, read leniently: each
 * translation, the one message written for every language, or none for
 * interface text (whose number is the node's, bound where it is shown).
 */
export const versionWordingMessages = (wording: unknown): readonly string[] => {
  if (isEveryLanguageWording(wording)) return [wording.everyLanguage];
  if (isInterfaceTextWording(wording)) return [];
  return Object.values(heldTranslations(wording));
};

/**
 * The stored kinds of logic, each version's wording written by `wording`, a
 * number's plural message by `pluralWording`, and the condition id of a
 * condition's version by `conditionId`.
 */
const dynamicAttributeVariantsWith = <
  Wording extends z.ZodType,
  NumberWording extends z.ZodType,
>({
  wording,
  pluralWording,
  conditionId,
}: Readonly<{
  wording: () => Wording;
  pluralWording: () => NumberWording;
  conditionId: () => z.ZodType<string>;
}>) => ({
  /** One version, always shown ("Same for every node"). */
  same: z.strictObject({
    logic: z.literal('same'),
    wording: wording(),
  }),
  /** A wording for each condition, in order, and one for when none is met. */
  conditions: z.strictObject({
    logic: z.literal('conditions'),
    cases: z
      .array(
        z.strictObject({
          /** The id of a condition of the owner (its `conditions`). */
          condition: conditionId(),
          when: z.enum(['met', 'notMet']),
          wording: wording(),
        }),
      )
      .min(1),
    otherwise: wording(),
  }),
  /**
   * A wording for each answer of a categorical, ordinal or Boolean
   * attribute, one for when it has no answer, and one for any other answer.
   */
  answers: z.strictObject({
    logic: z.literal('answers'),
    value: dynamicValueNameReference(),
    missing: wording(),
    answers: z.array(
      z.strictObject({
        /** An option's case key (`optionCaseKey`), `true` or `false`. */
        answer: z.string(),
        wording: wording(),
      }),
    ),
    other: wording(),
  }),
  /** The wording for a number, by its plural category. */
  number: z.strictObject({
    logic: z.literal('number'),
    value: dynamicValueNameReference(),
    missing: wording(),
    wording: pluralWording(),
  }),
  /**
   * LEGACY(W3-E): a wording for the participant, and one for anyone else.
   * The rule "is the participant" replaces it.
   */
  participant: z.strictObject({
    logic: z.literal('participant'),
    participant: wording(),
    otherwise: wording(),
  }),
});

/** The kinds of logic, with each version's wording a `VersionWording`. */
const DEFINITION_VARIANTS = dynamicAttributeVariantsWith({
  wording: () => VersionWordingSchema,
  pluralWording: () => NumberVersionWordingSchema,
  conditionId: () => z.uuid(),
});

/**
 * LEGACY(W3-E): a stage's own dynamic attribute, whose versions are
 * translated wording only.
 */
const LEGACY_VARIANTS = dynamicAttributeVariantsWith({
  wording: translatedWording,
  pluralWording: translatedNumberWording,
  conditionId: () => z.uuid(),
});

// LEGACY(W3-E): a stage's own dynamic attribute (`stage.dynamicAttributes`).
export const DynamicAttributeSchema = z.discriminatedUnion('logic', [
  LEGACY_VARIANTS.same,
  LEGACY_VARIANTS.conditions,
  LEGACY_VARIANTS.answers,
  LEGACY_VARIANTS.number,
  LEGACY_VARIANTS.participant,
]);

export type DynamicAttribute = z.infer<typeof DynamicAttributeSchema>;

/**
 * Dynamic attributes by id. Declared with its type written out, as
 * `Conditions` is: every stage schema contains it.
 */
export type DynamicAttributes = Record<string, DynamicAttribute>;

const dynamicAttributeIdError = (issue: { code: string; input?: unknown }) =>
  issue.code === 'invalid_key'
    ? `The dynamic attribute id ${JSON.stringify(issue.input)} is not a UUID. Every dynamic attribute id must be a UUID.`
    : undefined;

// LEGACY(W3-E): a stage's own dynamic attributes.
export const DynamicAttributesSchema: z.ZodType<DynamicAttributes> = z.record(
  z.uuid(),
  DynamicAttributeSchema,
  { error: dynamicAttributeIdError },
);

/**
 * The Label of a node type: how each of its nodes is labelled, wherever the
 * interview shows it (see `default-node-label.ts` for the definition every
 * node type starts with).
 */
export const LabelSchema = z.discriminatedUnion('logic', [
  DEFINITION_VARIANTS.same,
  DEFINITION_VARIANTS.conditions,
  DEFINITION_VARIANTS.answers,
  DEFINITION_VARIANTS.number,
]);

export type Label = z.infer<typeof LabelSchema>;

const nameField = { name: CodebookNameSchema };

/**
 * A dynamic attribute of a codebook entity type, other than a node type's
 * Label: its logic, and its name, which its pill shows. Its name is unique
 * among the names of its entity type's attributes and dynamic attributes
 * (`CodebookSchema`).
 */
export const CodebookDynamicAttributeSchema = z.discriminatedUnion('logic', [
  DEFINITION_VARIANTS.same.extend(nameField),
  DEFINITION_VARIANTS.conditions.extend(nameField),
  DEFINITION_VARIANTS.answers.extend(nameField),
  DEFINITION_VARIANTS.number.extend(nameField),
]);

export type CodebookDynamicAttribute = z.infer<
  typeof CodebookDynamicAttributeSchema
>;

/** The dynamic attributes of a codebook entity type, by id. */
export type CodebookDynamicAttributes = Record<
  string,
  CodebookDynamicAttribute
>;

export const CodebookDynamicAttributesSchema: z.ZodType<CodebookDynamicAttributes> =
  z.record(z.uuid(), CodebookDynamicAttributeSchema, {
    error: dynamicAttributeIdError,
  });

/** A new, random dynamic attribute id, for a dynamic attribute being created. */
export const createDynamicAttributeId = (): ProtocolObjectId =>
  createProtocolObjectId();

/** Wording that may be anything, or not written yet. */
const anyWording = () =>
  z
    .unknown()
    .optional()
    .transform((wording): unknown => wording);

/**
 * A dynamic attribute of any kind whose wording is read as anything, whose
 * conditions are named by any id, and which may have a name: its logic, as a
 * dynamic attribute that is still being written has it.
 */
const LENIENT_VARIANTS = dynamicAttributeVariantsWith({
  wording: () => anyWording(),
  pluralWording: () => anyWording(),
  conditionId: () => z.string(),
});

const lenientName = { name: z.unknown().optional() };

const DynamicAttributeLogicSchema = z.discriminatedUnion('logic', [
  LENIENT_VARIANTS.same.extend(lenientName),
  LENIENT_VARIANTS.conditions.extend(lenientName),
  LENIENT_VARIANTS.answers.extend(lenientName),
  LENIENT_VARIANTS.number.extend(lenientName),
  LENIENT_VARIANTS.participant.extend(lenientName),
]);

type Path = readonly (string | number)[];

/**
 * A stored dynamic attribute whose versions' wording is `W`: a stage's
 * (`DynamicAttribute`, LEGACY(W3-E)), a node type's Label (`Label`) or a
 * codebook dynamic attribute (`CodebookDynamicAttribute`).
 */
export type StoredDynamicAttribute<W> =
  | Readonly<{ logic: 'same'; wording: W }>
  | Readonly<{
      logic: 'conditions';
      cases: Readonly<{
        condition: string;
        when: 'met' | 'notMet';
        wording: W;
      }>[];
      otherwise: W;
    }>
  | Readonly<{
      logic: 'answers';
      value: string;
      missing: W;
      answers: Readonly<{ answer: string; wording: W }>[];
      other: W;
    }>
  | Readonly<{ logic: 'number'; value: string; missing: W; wording: W }>
  | Readonly<{ logic: 'participant'; participant: W; otherwise: W }>;

/**
 * Where a version is stored, from the dynamic attribute: its wording, and,
 * for a condition's or an answer's version, what chooses it (the condition
 * id or the case key).
 */
type VersionPlace = Readonly<{ path: Path; keyPath?: Path }>;

/**
 * A stored dynamic attribute as `Logic`, each version given by `version`
 * from its stored wording and its place. A number's versions are its one
 * plural message. Every view of a stored dynamic attribute's logic is built
 * here (`logicOfDynamicAttribute`, `readDynamicAttributeLogic`,
 * `dynamicAttributeVersions`); `dynamicAttributeOfLogic` writes it back.
 */
const logicOfStored = <W, V>(
  dynamicAttribute: StoredDynamicAttribute<W>,
  version: (wording: W, place: VersionPlace) => V,
): Logic<V, NumberVersionsByMessage<V>> => {
  switch (dynamicAttribute.logic) {
    case 'same':
      return {
        kind: 'same',
        version: version(dynamicAttribute.wording, { path: ['wording'] }),
      };
    case 'conditions':
      return {
        kind: 'conditions',
        versions: dynamicAttribute.cases.map((entry, index) => ({
          conditionId: entry.condition,
          when: entry.when,
          content: version(entry.wording, {
            path: ['cases', index, 'wording'],
            keyPath: ['cases', index, 'condition'],
          }),
        })),
        otherwise: version(dynamicAttribute.otherwise, { path: ['otherwise'] }),
      };
    case 'answers':
      return {
        kind: 'answers',
        value: dynamicAttribute.value,
        missing: version(dynamicAttribute.missing, { path: ['missing'] }),
        versions: dynamicAttribute.answers.map((entry, index) => ({
          caseKey: entry.answer,
          content: version(entry.wording, {
            path: ['answers', index, 'wording'],
            keyPath: ['answers', index, 'answer'],
          }),
        })),
        other: version(dynamicAttribute.other, { path: ['other'] }),
      };
    case 'number':
      return {
        kind: 'number',
        value: dynamicAttribute.value,
        missing: version(dynamicAttribute.missing, { path: ['missing'] }),
        counted: {
          by: 'message',
          content: version(dynamicAttribute.wording, { path: ['wording'] }),
        },
      };
    case 'participant':
    default:
      return {
        kind: 'participant',
        participant: version(dynamicAttribute.participant, {
          path: ['participant'],
        }),
        otherwise: version(dynamicAttribute.otherwise, { path: ['otherwise'] }),
      };
  }
};

/**
 * The logic of a dynamic attribute (see `Logic`), whose versions are its
 * versions' wording: translated wording for a stage's (LEGACY(W3-E)), any
 * `VersionWording` for a Label or a codebook dynamic attribute.
 */
export const logicOfDynamicAttribute = <W>(
  dynamicAttribute: StoredDynamicAttribute<W>,
): Logic<W, NumberVersionsByMessage<W>> =>
  logicOfStored(dynamicAttribute, (wording) => wording);

/**
 * The dynamic attribute that `logic` is, as an owner stores it: the inverse
 * of `logicOfDynamicAttribute`. A codebook dynamic attribute's name is not
 * part of its logic.
 */
export const dynamicAttributeOfLogic = <W>(
  logic: Logic<W, NumberVersionsByMessage<W>>,
): StoredDynamicAttribute<W> => {
  switch (logic.kind) {
    case 'same':
      return { logic: 'same', wording: logic.version };
    case 'conditions':
      return {
        logic: 'conditions',
        cases: logic.versions.map(({ conditionId, when, content }) => ({
          condition: conditionId,
          when,
          wording: content,
        })),
        otherwise: logic.otherwise,
      };
    case 'answers':
      return {
        logic: 'answers',
        value: logic.value,
        missing: logic.missing,
        answers: logic.versions.map(({ caseKey, content }) => ({
          answer: caseKey,
          wording: content,
        })),
        other: logic.other,
      };
    case 'number':
      return {
        logic: 'number',
        value: logic.value,
        missing: logic.missing,
        wording: logic.counted.content,
      };
    case 'participant':
    default:
      return {
        logic: 'participant',
        participant: logic.participant,
        otherwise: logic.otherwise,
      };
  }
};

/**
 * The logic of `value` read leniently, as a dynamic attribute that is still
 * being written has it: its wording may be anything, and is not read; a
 * codebook dynamic attribute's name is ignored. Undefined when `value` is not
 * a dynamic attribute's logic.
 */
export const readDynamicAttributeLogic = (
  value: unknown,
): Logic<unknown> | undefined => {
  const parsed = DynamicAttributeLogicSchema.safeParse(value);
  return parsed.success
    ? logicOfStored(parsed.data, (wording) => wording)
    : undefined;
};

export type DynamicAttributeVersion<W = LocalizedString> = Readonly<{
  /** The path of its wording, from the dynamic attribute. */
  path: Path;
  /**
   * The path of what chooses it, from the dynamic attribute: a condition
   * version's condition id, or an answer version's case key.
   */
  keyPath?: Path;
  role: LogicVersionRole;
  /** A condition version's condition id, or an answer version's case key. */
  key?: string;
  /** Its wording. */
  wording: W;
}>;

/**
 * Every version of a dynamic attribute, in the order of its versions
 * (`logicVersions`): what a pill that shows the dynamic attribute lists, and
 * what the translation table names. A condition's versions come before
 * "Otherwise"; an answer's versions are "If not known", each answer, then
 * "Any other answer".
 */
export const dynamicAttributeVersions = <W>(
  dynamicAttribute: StoredDynamicAttribute<W>,
): readonly DynamicAttributeVersion<W>[] =>
  logicVersions(
    logicOfStored(dynamicAttribute, (wording, place) => ({
      ...place,
      wording,
    })),
  ).map(({ role, key, content }) => ({
    ...content,
    role,
    ...(key !== undefined && { key }),
  }));

/**
 * Every value name that the wording of a dynamic attribute's versions shows,
 * in any language and in whichever form a version is written
 * (`versionWordingMessages`), each once: attributes, dynamic attributes,
 * functions and the rest. The number that number wording is worded for is
 * not a value. `definition` is read leniently, as a dynamic attribute that is
 * still being written has it; one that is not a dynamic attribute shows
 * none.
 */
export const dynamicAttributeWordingNames = (
  definition: unknown,
): readonly string[] => {
  const logic = readDynamicAttributeLogic(definition);
  if (logic === undefined) return [];
  const names = new Set<string>();
  for (const { role, content } of logicVersions(logic)) {
    for (const message of versionWordingMessages(content)) {
      for (const name of dynamicValueNamesIn(message)) {
        if (role === 'number' && name === NUMBER_WORDING_COUNT) continue;
        names.add(name);
      }
    }
  }
  return [...names];
};

/**
 * Every value name that a dynamic attribute reads, each once: what its logic
 * chooses a version by (`logicValueNames`), then what its versions' wording
 * shows (`dynamicAttributeWordingNames`). Read leniently.
 */
export const dynamicAttributeValueNames = (
  definition: unknown,
): readonly string[] => {
  const logic = readDynamicAttributeLogic(definition);
  return [
    ...new Set([
      ...(logic === undefined ? [] : logicValueNames(logic)),
      ...dynamicAttributeWordingNames(definition),
    ]),
  ];
};

/**
 * The dynamic attributes of one owner, by id, read leniently. A codebook
 * entity type's include its Label, if it has one, under
 * `LABEL_DEFINITION_KEY` (`codebookDefinitionsOf`).
 */
type Definitions = Readonly<Record<string, unknown>>;

/**
 * The key of a node type's Label among its definitions: no dynamic
 * attribute's id is this word, because every id is a UUID.
 */
export const LABEL_DEFINITION_KEY = 'label';

/**
 * Who owns a set of definitions, which decides how their text names them:
 * - `self`, the role by which a codebook entity type's definitions name
 *   their own entity (`node` for a node type, `edge` for an edge type, `ego`
 *   for the participant): `<self>_dynamic_<id>` and `<self>_label` are the
 *   owner's own. Absent for a stage, whose text names its own dynamic
 *   attributes as `dynamic_<id>` (LEGACY(W3-E));
 * - `functions`, the owner's uses of functions by id, read leniently: a
 *   function's parameter (`function_<id>`'s `value`) is read through them.
 */
export type DynamicAttributeOwner = Readonly<{
  self?: 'node' | 'edge' | 'ego';
  functions?: unknown;
}>;

/**
 * A codebook entity type's definitions, by id (see `Definitions`): its
 * dynamic attributes and, for a node type, its Label. Read leniently.
 */
export const codebookDefinitionsOf = (
  entityDefinition: unknown,
): Definitions => {
  if (!isRecord(entityDefinition)) return {};
  const { dynamicAttributes, label } = entityDefinition;
  return {
    ...(isRecord(dynamicAttributes) ? dynamicAttributes : {}),
    ...(label === undefined ? {} : { [LABEL_DEFINITION_KEY]: label }),
  };
};

/**
 * The key, among its owner's definitions, of the definition that `name`
 * names, or undefined when it names none of the owner's.
 */
const definitionKeyOf = (
  name: string,
  owner: DynamicAttributeOwner | undefined,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  if (parsed?.kind === 'dynamicAttribute') {
    return parsed.role === owner?.self ? parsed.id : undefined;
  }
  if (
    parsed?.kind === 'label' &&
    owner?.self !== undefined &&
    parsed.role === owner.self
  ) {
    return LABEL_DEFINITION_KEY;
  }
  return undefined;
};

/**
 * The name of the value that the owner's use of a function `name` names
 * reads (First letters' and Initials' parameter), or undefined when `name`
 * names none of the owner's functions, or one that reads none.
 */
const functionInputOf = (
  name: string,
  owner: DynamicAttributeOwner | undefined,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  const functions = owner?.functions;
  if (
    parsed?.kind !== 'function' ||
    !isRecord(functions) ||
    !Object.hasOwn(functions, parsed.id)
  ) {
    return undefined;
  }
  const use = FunctionUseSchema.safeParse(functions[parsed.id]);
  return use.success ? functionInputName(use.data) : undefined;
};

/**
 * The keys of the owner's definitions that `names` name, in order, directly
 * or as the parameter of the owner's functions they name, through any
 * number of functions.
 */
const definitionKeysIn = (
  names: readonly string[],
  owner: DynamicAttributeOwner | undefined,
): string[] => {
  const keys: string[] = [];
  const seen = new Set<string>();
  const pending = [...names];
  while (pending.length > 0) {
    const name = pending.shift();
    if (name === undefined || seen.has(name)) continue;
    seen.add(name);
    const key = definitionKeyOf(name, owner);
    if (key !== undefined) keys.push(key);
    const input = functionInputOf(name, owner);
    if (input !== undefined) pending.push(input);
  }
  return keys;
};

/**
 * The definitions of an owner that the wording of the definition `id` shows,
 * directly, through the functions whose parameter it is, or through the
 * wording of the ones it shows, each once. Includes `id` itself when it shows
 * itself, directly or through others. One that `definitions` lacks is left
 * out. `owner` says how the definitions' text names them; absent, they are a
 * stage's (LEGACY(W3-E)).
 */
export const dynamicAttributesShownBy = (
  id: string,
  definitions: Definitions,
  owner?: DynamicAttributeOwner,
): ReadonlySet<string> => {
  const shown = new Set<string>();
  const pending = [id];
  while (pending.length > 0) {
    const next = pending.pop();
    if (next === undefined || !Object.hasOwn(definitions, next)) continue;
    for (const shownId of definitionKeysIn(
      dynamicAttributeWordingNames(definitions[next]),
      owner,
    )) {
      if (shown.has(shownId) || !Object.hasOwn(definitions, shownId)) {
        continue;
      }
      shown.add(shownId);
      pending.push(shownId);
    }
  }
  return shown;
};

/**
 * Whether the wording of the definition `id` may show the definition
 * `candidate` of the same owner: not itself, and not one that shows it,
 * directly or through others, which would never finish showing. What the
 * Attribute menu of a version's wording offers.
 */
export const dynamicAttributeMayShow = (
  id: string,
  candidate: string,
  definitions: Definitions,
  owner?: DynamicAttributeOwner,
): boolean =>
  candidate !== id &&
  !dynamicAttributesShownBy(candidate, definitions, owner).has(id);

/**
 * Every value name that the owner's definitions named in `names` read,
 * through their logic and their wording, through the definitions their
 * wording shows and through the parameters of the owner's functions, each
 * once, with none of the definitions' own names: what a text that shows them
 * needs to be read. A function's name is kept, as is the name of the value
 * it reads. A definition that `definitions` lacks reads nothing.
 */
export const valueNamesReadThrough = (
  names: readonly string[],
  definitions: Definitions,
  owner?: DynamicAttributeOwner,
): readonly string[] => {
  const read = new Set<string>();
  const visited = new Set<string>();
  const pending = [...names];
  while (pending.length > 0) {
    const name = pending.shift();
    if (name === undefined || visited.has(name)) continue;
    visited.add(name);
    const key = definitionKeyOf(name, owner);
    if (key === undefined) {
      read.add(name);
      const input = functionInputOf(name, owner);
      if (input !== undefined) pending.push(input);
      continue;
    }
    if (!Object.hasOwn(definitions, key)) continue;
    pending.push(...dynamicAttributeValueNames(definitions[key]));
  }
  return [...read];
};
