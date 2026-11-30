import { z } from 'zod';

import { CodebookNameSchema } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import {
  type Logic,
  logicValueNames,
  logicVersions,
  type LogicVersionRole,
  type NumberVersionsByMessage,
} from '../../localization/logic.ts';
import type { MessageArguments } from '../../localization/messageArguments.ts';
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
  nonBlankText,
} from './localized-string.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';

export { isDynamicValueNameReference } from './dynamic-value-names.ts';

/**
 * A dynamic attribute: a value of an entity type that text shows, which is
 * recalculated as what it reads changes. It belongs to a codebook entity type
 * (a node type, an edge type, or the participant) and applies across the
 * whole protocol: every node type has one called Label (its `label`), and any
 * entity type may have others, each with a name (its `dynamicAttributes`). A
 * dynamic attribute stands on its own, as a name or a phrase; grammar belongs
 * in inline logic.
 *
 * Each is one line of text (`CodebookTextSchema`), translated like any other
 * text, whose inline logic chooses its words: each language's text has its
 * own logic, built on the conditions and functions that the entity type
 * declares beside it. Text names one by the role of the entity it is read
 * on: the Label as `<role>_label`, any other as `<role>_dynamic_<id>` (see
 * `dynamicValueNameFor`).
 *
 * A codebook entity type's text reads only its own entity: its attributes,
 * its Label and other dynamic attributes, its functions and conditions, and
 * today's date. It reads them by the role of its own entity (`node_…` in a
 * node type's text).
 *
 * LEGACY(W3-E): a stage's own dynamic attributes (`stage.dynamicAttributes`,
 * named by text as `dynamic_<id>`), whose logic is stored as kinds with
 * versions, and the `participant` kind of logic, which the rule "is the
 * participant" replaces.
 */

/**
 * The text of a codebook entity type's dynamic attribute, or of a node
 * type's own Label: one line of markdown (bold and italics; emoji are
 * ordinary characters), in each language, that may show what its entity
 * type's text can show (the `codebookDefinition` site) and contain inline
 * logic. Which values it shows, and that no dynamic attribute shows itself
 * through it, is checked against its entity type
 * (`findDynamicAttributeProblems`).
 */
export const CodebookTextSchema = localizedString(
  nonBlankText(),
  { format: 'markdown', lines: 'single' },
  { dynamicValues: 'codebookDefinition' },
);

/**
 * The value of a node type's `label` that means the default Label: Network
 * Canvas's wording (the interface text `defaultNodeLabel`, see
 * `default-node-label.ts`), which the node type does not store.
 */
export const DEFAULT_LABEL = 'default';

/**
 * A node type's Label: `'default'`, Network Canvas's default Label
 * (`DEFAULT_LABEL`), or the researcher's own text (`CodebookTextSchema`).
 */
export const LabelSchema = z.union([
  z.literal(DEFAULT_LABEL),
  CodebookTextSchema,
]);

export type Label = z.infer<typeof LabelSchema>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a node type uses the default Label: its `label` is absent or
 * `'default'`. Read leniently, from the node type's definition.
 */
export const isDefaultNodeLabel = (definition: unknown): boolean => {
  const label = isRecord(definition) ? definition.label : undefined;
  return label === undefined || label === DEFAULT_LABEL;
};

/**
 * A dynamic attribute of a codebook entity type, other than a node type's
 * Label: its name, which its pill shows, and its text. Its name is unique
 * among the names of its entity type's attributes and dynamic attributes
 * (`CodebookSchema`).
 */
export const CodebookDynamicAttributeSchema = z.strictObject({
  name: CodebookNameSchema,
  text: CodebookTextSchema,
});

export type CodebookDynamicAttribute = z.infer<
  typeof CodebookDynamicAttributeSchema
>;

/** The dynamic attributes of a codebook entity type, by id. */
export type CodebookDynamicAttributes = Record<
  string,
  CodebookDynamicAttribute
>;

const dynamicAttributeIdError = (issue: { code: string; input?: unknown }) =>
  issue.code === 'invalid_key'
    ? `The dynamic attribute id ${JSON.stringify(issue.input)} is not a UUID. Every dynamic attribute id must be a UUID.`
    : undefined;

export const CodebookDynamicAttributesSchema: z.ZodType<CodebookDynamicAttributes> =
  z.record(z.uuid(), CodebookDynamicAttributeSchema, {
    error: dynamicAttributeIdError,
  });

/**
 * The text of a codebook definition, read leniently: a dynamic attribute's
 * `text`, or a node type's own Label. The default Label (`'default'`) has
 * none of its own, and nor has anything that is not a definition.
 */
export const codebookTextOf = (definition: unknown): LocalizedString =>
  isRecord(definition) && Object.hasOwn(definition, 'text')
    ? heldTranslations(definition.text)
    : heldTranslations(definition);

/** A new, random dynamic attribute id, for a dynamic attribute being created. */
export const createDynamicAttributeId = (): ProtocolObjectId =>
  createProtocolObjectId();

/**
 * LEGACY(W3-E): the wording of one version of a stage's own dynamic
 * attribute: a few words on one line, written as any other one line of text
 * is (markdown, so bold and italics, and the values its stage's text can
 * show). An empty version shows nothing (a mark shown only for some
 * answers, say).
 */
const versionWording = () =>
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
const NUMBER_WORDING_ARGUMENTS: MessageArguments = {
  [NUMBER_WORDING_COUNT]: { kind: 'plural', emptyVersions: true },
};

/**
 * LEGACY(W3-E): the wording for a number, in each language, with a version
 * for each plural category that the language has
 * (`{count, plural, one {# child} other {# children}}`), each written as
 * other wording is (`versionWording`). The wording, or the version of any
 * plural category, may be empty, and then shows nothing.
 */
const numberWording = () =>
  localizedString(
    emptyOrNonBlankText(),
    { format: 'markdown', lines: 'single' },
    { dynamicValues: 'dynamicAttribute', arguments: NUMBER_WORDING_ARGUMENTS },
  );

/**
 * LEGACY(W3-E): the stored kinds of logic of a stage's own dynamic
 * attribute, each version's wording written by `wording`, a number's plural
 * message by `pluralWording`, and the condition id of a condition's version
 * by `conditionId`.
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
}>) =>
  z.discriminatedUnion('logic', [
    /** A wording for each condition, in order, and one for when none is met. */
    z.strictObject({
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
    z.strictObject({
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
    z.strictObject({
      logic: z.literal('number'),
      value: dynamicValueNameReference(),
      missing: wording(),
      wording: pluralWording(),
    }),
    /**
     * A wording for the participant, and one for anyone else. The rule "is
     * the participant" replaces it.
     */
    z.strictObject({
      logic: z.literal('participant'),
      participant: wording(),
      otherwise: wording(),
    }),
  ]);

// LEGACY(W3-E): a stage's own dynamic attribute (`stage.dynamicAttributes`).
export const DynamicAttributeSchema = dynamicAttributeVariantsWith({
  wording: versionWording,
  pluralWording: numberWording,
  conditionId: () => z.uuid(),
});

export type DynamicAttribute = z.infer<typeof DynamicAttributeSchema>;

/**
 * LEGACY(W3-E): a stage's own dynamic attributes, by id. Declared with its
 * type written out, as `Conditions` is: every stage schema contains it.
 */
export type DynamicAttributes = Record<string, DynamicAttribute>;

// LEGACY(W3-E): a stage's own dynamic attributes.
export const DynamicAttributesSchema: z.ZodType<DynamicAttributes> = z.record(
  z.uuid(),
  DynamicAttributeSchema,
  { error: dynamicAttributeIdError },
);

/** Wording that may be anything, or not written yet. */
const anyWording = () =>
  z
    .unknown()
    .optional()
    .transform((wording): unknown => wording);

/**
 * LEGACY(W3-E): a stage's own dynamic attribute whose wording is read as
 * anything, and whose conditions are named by any id: its logic, as a
 * dynamic attribute that is still being written has it.
 */
const DynamicAttributeLogicSchema = dynamicAttributeVariantsWith({
  wording: () => anyWording(),
  pluralWording: () => anyWording(),
  conditionId: () => z.string(),
});

type Path = readonly (string | number)[];

/**
 * LEGACY(W3-E): a stored dynamic attribute of a stage, whose versions'
 * wording is `W`.
 */
export type StoredDynamicAttribute<W> =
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
 * LEGACY(W3-E): the logic of a stage's own dynamic attribute (see `Logic`),
 * whose versions are its versions' wording.
 */
export const logicOfDynamicAttribute = <W>(
  dynamicAttribute: StoredDynamicAttribute<W>,
): Logic<W, NumberVersionsByMessage<W>> =>
  logicOfStored(dynamicAttribute, (wording) => wording);

/**
 * LEGACY(W3-E): the stage's dynamic attribute that `logic` is, as a stage
 * stores it: the inverse of `logicOfDynamicAttribute`.
 */
export const dynamicAttributeOfLogic = <W>(
  logic: Logic<W, NumberVersionsByMessage<W>>,
): StoredDynamicAttribute<W> => {
  switch (logic.kind) {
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
 * LEGACY(W3-E): the logic of `value` read leniently, as a stage's dynamic
 * attribute that is still being written has it: its wording may be anything,
 * and is not read. Undefined when `value` is not a stage's dynamic
 * attribute, as a codebook entity type's is not: its text is its logic.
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
 * LEGACY(W3-E): every version of a stage's dynamic attribute, in the order
 * of its versions (`logicVersions`): what a pill that shows the dynamic
 * attribute lists, and what the translation table names. A condition's
 * versions come before "Otherwise"; an answer's versions are "If not known",
 * each answer, then "Any other answer".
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

/** Every name that the messages of `translations` use, each once. */
const namesInTranslations = (
  translations: LocalizedString,
  skip?: string,
): string[] => {
  const names = new Set<string>();
  for (const message of Object.values(translations)) {
    for (const name of dynamicValueNamesIn(message)) {
      if (name !== skip) names.add(name);
    }
  }
  return [...names];
};

/**
 * Every value name that a definition's text shows, in any language, each
 * once: attributes, dynamic attributes, functions and the rest. For a
 * codebook entity type's dynamic attribute or own Label, every name its
 * text uses, its inline logic included (`codebookTextOf`); the default
 * Label shows nothing of its entity type's own (see `default-node-label.ts`).
 * LEGACY(W3-E): for a stage's dynamic attribute, what the wording of its
 * versions shows; the number that number wording is worded for is not a
 * value. `definition` is read leniently, as a definition that is still being
 * written has it.
 */
export const dynamicAttributeWordingNames = (
  definition: unknown,
): readonly string[] => {
  const logic = readDynamicAttributeLogic(definition);
  if (logic === undefined) {
    return namesInTranslations(codebookTextOf(definition));
  }
  const names = new Set<string>();
  for (const { role, content } of logicVersions(logic)) {
    for (const name of namesInTranslations(
      heldTranslations(content),
      role === 'number' ? NUMBER_WORDING_COUNT : undefined,
    )) {
      names.add(name);
    }
  }
  return [...names];
};

/**
 * Every value name that a definition reads, each once. For a codebook
 * entity type's dynamic attribute or own Label, every name its text uses
 * (`dynamicAttributeWordingNames`); for the default Label, none of its
 * entity type's own. LEGACY(W3-E): for a stage's dynamic attribute, what its
 * logic chooses a version by (`logicValueNames`), then what its versions'
 * wording shows. Read leniently.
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
 * The dynamic attributes of one owner, by id, read leniently. A node type's
 * include its Label under `LABEL_DEFINITION_KEY` (`codebookDefinitionsOf`).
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
 * A codebook entity type's definitions, by key (see `Definitions`): its
 * dynamic attributes and, for a node type, its Label, as it is stored
 * (`'default'`, or its own text). Read leniently.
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
export const definitionKeysIn = (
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
 * The definitions of an owner that the text of the definition `id` shows,
 * directly, through the functions whose parameter it is, or through the
 * text of the ones it shows, each once. Includes `id` itself when it shows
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
 * Whether the text of the definition `id` may show the definition
 * `candidate` of the same owner: not itself, and not one that shows it,
 * directly or through others, which would never finish showing. What the
 * Attribute menu of a definition's text offers.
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
 * through their text, through the definitions their text shows and through
 * the parameters of the owner's functions, each once, with none of the
 * definitions' own names: what a text that shows them needs to be read. A
 * function's name is kept, as is the name of the value it reads. A
 * definition that `definitions` lacks reads nothing, and so does the default
 * Label, whose fixed definitions are not its owner's (see
 * `defaultNodeLabelValueNames`).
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
