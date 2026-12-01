import { z } from 'zod';

import { CodebookNameSchema } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import { parseDynamicValueName } from './dynamic-value-names.ts';
import { functionInputName, FunctionUseSchema } from './functions.ts';
import {
  heldTranslations,
  localizedString,
  type LocalizedString,
  nonBlankText,
} from './localized-string.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';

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
 * Every value name that the text of a codebook entity type's dynamic
 * attribute or own Label uses, in any language, each once: attributes,
 * dynamic attributes, functions, conditions and the rest, its inline logic
 * included (`codebookTextOf`). The default Label shows nothing of its entity
 * type's own (see `default-node-label.ts`). `definition` is read leniently,
 * as a definition that is still being written has it.
 */
export const dynamicAttributeValueNames = (
  definition: unknown,
): readonly string[] => {
  const names = new Set<string>();
  for (const message of Object.values(codebookTextOf(definition))) {
    for (const name of dynamicValueNamesIn(message)) names.add(name);
  }
  return [...names];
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
 *   owner's own;
 * - `functions`, the owner's uses of functions by id, read leniently: a
 *   function's parameter (`function_<id>`'s `value`) is read through them.
 */
export type DynamicAttributeOwner = Readonly<{
  self: 'node' | 'edge' | 'ego';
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
  owner: DynamicAttributeOwner,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  if (parsed?.kind === 'dynamicAttribute') {
    return parsed.role === owner.self ? parsed.id : undefined;
  }
  return parsed?.kind === 'label' && parsed.role === owner.self
    ? LABEL_DEFINITION_KEY
    : undefined;
};

/**
 * The name of the value that the owner's use of a function `name` names
 * reads (First letters' and Initials' parameter), or undefined when `name`
 * names none of the owner's functions, or one that reads none.
 */
const functionInputOf = (
  name: string,
  owner: DynamicAttributeOwner,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  const { functions } = owner;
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
  owner: DynamicAttributeOwner,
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
 * out. `owner` says how the definitions' text names them.
 */
export const dynamicAttributesShownBy = (
  id: string,
  definitions: Definitions,
  owner: DynamicAttributeOwner,
): ReadonlySet<string> => {
  const shown = new Set<string>();
  const pending = [id];
  while (pending.length > 0) {
    const next = pending.pop();
    if (next === undefined || !Object.hasOwn(definitions, next)) continue;
    for (const shownId of definitionKeysIn(
      dynamicAttributeValueNames(definitions[next]),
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
  owner: DynamicAttributeOwner,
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
  owner: DynamicAttributeOwner,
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
