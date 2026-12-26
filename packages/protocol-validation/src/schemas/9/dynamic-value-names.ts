import { z } from 'zod';

import {
  CONTEXTUAL_ATTRIBUTES,
  type InterviewContextualAttribute,
  isInterviewContextualAttribute,
  nodeContextualAttributeNamed,
  type NodeContextualAttribute,
} from './contextual-attributes.ts';

// The names text gives the values it shows, and what each stands for. A leaf
// module but for the table of contextual attributes, imported by
// `dynamic-values.ts` (which re-exports everything here)
// and by the readers of text that must not depend on the codebook's schema
// (`localization/contentDocument.ts`).

// A contextual value's name: one camelCase word, as Network Canvas's
// catalogs name the arguments of their wording (`count`, `isYou`).
const CONTEXTUAL_NAME = /^[a-z][A-Za-z0-9]*$/;

/**
 * Whether `name` can name a contextual value (see `contextual-values.ts`):
 * one camelCase word that is not the name of a contextual attribute of the
 * interview (`today`). Every
 * other kind of name contains an underscore (`ego_<id>`, `node_label`,
 * `node_type`, `condition_<id>`, `function_<id>`, `<role>_dynamic_<id>`,
 * `interview_dynamic_<id>`), so no other name is one.
 */
export const isContextualName = (name: string): boolean =>
  CONTEXTUAL_NAME.test(name) && !isInterviewContextualAttribute(name);

/**
 * Whose value it is: the participant (`ego`), the one entity a form or
 * interface is on (`node`, `edge`), the two nodes a Dyad Census asks about
 * (`dyadSource`, `dyadTarget`), the focal node of a one-to-many census, or
 * the two nodes an edge form's edge joins (`edgeFrom`, `edgeTo`).
 */
export type DynamicValueRole =
  | 'ego'
  | 'node'
  | 'edge'
  | 'dyadSource'
  | 'dyadTarget'
  | 'focal'
  | 'edgeFrom'
  | 'edgeTo';

/** Every role, by the name text writes it with. */
export const DYNAMIC_VALUE_ROLES: readonly DynamicValueRole[] = [
  'ego',
  'node',
  'edge',
  'dyadSource',
  'dyadTarget',
  'focal',
  'edgeFrom',
  'edgeTo',
];

const isDynamicValueRole = (value: string): value is DynamicValueRole =>
  DYNAMIC_VALUE_ROLES.some((role) => role === value);

/**
 * The roles that are a node, and so have the label the interview shows on
 * it (see `dynamicValueNameFor`).
 */
export type LabelledDynamicValueRole = Exclude<
  DynamicValueRole,
  'ego' | 'edge'
>;

/**
 * The roles whose attributes text can name. An edge's two ends can be nodes
 * of any type, so no codebook says which attributes they have: text names
 * them only by their label.
 */
export type AttributeDynamicValueRole = Exclude<
  DynamicValueRole,
  'edgeFrom' | 'edgeTo'
>;

export const isLabelledDynamicValueRole = (
  role: DynamicValueRole,
): role is LabelledDynamicValueRole => role !== 'ego' && role !== 'edge';

export const isAttributeDynamicValueRole = (
  role: DynamicValueRole,
): role is AttributeDynamicValueRole =>
  role !== 'edgeFrom' && role !== 'edgeTo';

/**
 * The case keys of a Boolean value: a Boolean attribute, or a condition. Text
 * reads `other` for whichever it gives no version.
 */
export const TRUE_CASE = 'true';
export const FALSE_CASE = 'false';

export const BOOLEAN_CASES: readonly string[] = [TRUE_CASE, FALSE_CASE];

// Words after a role that name something other than an attribute. Variable
// ids are UUIDs, so no attribute is called either, and `node_dynamic_<id>`
// can never be the name of an attribute of the node.
const LABEL_WORD = 'label';
const CONDITION_WORD = 'condition';
// The word that, after a role, opens the name of a dynamic attribute of that
// entity's type (`node_dynamic_<id>`), and after `interview`, of one of the
// interview's own (`interview_dynamic_<id>`).
const DYNAMIC_ATTRIBUTE_WORD = 'dynamic';
// The word that opens the name of a dynamic attribute of the interview. It is
// not a role: a role is an entity on screen.
const INTERVIEW_WORD = 'interview';
// The word that opens the name of a use of a function (`function_<id>`).
const FUNCTION_WORD = 'function';

// A UUID as a name writes it, with underscores for its hyphens.
const UUID_AS_NAME =
  /^[0-9a-f]{8}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{12}$/i;

/**
 * An id as text writes it. A message's argument names and select keys cannot
 * contain `-`, so a UUID's hyphens are written as underscores. No UUID
 * contains an underscore, so the change can always be undone (`idFromName`).
 */
const idAsName = (id: string): string => id.replaceAll('-', '_');

/**
 * The id a name's part stands for: the UUID it spells with underscores for
 * hyphens, or undefined when it spells none. Schema 9 keys every attribute,
 * option and condition by a UUID, so a part that is anything else names
 * nothing (`ego_first_name`, `ego_toString`).
 */
const idFromName = (part: string): string | undefined =>
  UUID_AS_NAME.test(part) ? part.replaceAll('_', '-') : undefined;

/**
 * The select case key that chooses an option of a categorical or ordinal
 * attribute: its id, written as a name (see `idAsName`). Answers are stored
 * by the option's value, which need not be a name; the id always is.
 */
export const optionCaseKey = (optionId: string): string => idAsName(optionId);

/**
 * The option id a case key names (the inverse of `optionCaseKey`), or
 * undefined for a key that names no option (`true`, `false`). A case of a node's
 * type is keyed by the type's id in the same way.
 */
export const optionIdFromCaseKey = (key: string): string | undefined =>
  idFromName(key);

/**
 * What one name in a message stands for:
 * - `contextualAttribute`, a value that Network Canvas knows about the
 *   interview (`protocolName`) or about a node on screen (`<role>_type`,
 *   `<role>_number`; see `contextual-attributes.ts`). An edge's two ends have
 *   these too, because they do not depend on the node's type;
 * - `contextual`, a value that Network Canvas supplies where a piece of
 *   built-in wording is shown, named by the argument name that its catalogs
 *   use (`count`, `isYou`; see `contextual-values.ts`). Whether text at a
 *   site may use it is the site's binding's to say;
 * - `label`, the label the interview shows on a node (`node_label`);
 * - `condition`, whether one of the conditions declared beside the text is
 *   met (`condition_<id>`);
 * - `function`, the result of one of the uses of a function declared beside
 *   the text (`function_<id>`, see `functions.ts`);
 * - `dynamicAttribute`, a dynamic attribute of the entity type of someone on
 *   screen (`<role>_dynamic_<id>`, see `dynamic-attributes.ts`). An edge's
 *   two ends are nodes of any type, so text names only their label;
 * - `interviewDynamicAttribute`, a dynamic attribute of the interview
 *   (`interview_dynamic_<id>`);
 * - `attribute`, an attribute of someone on screen (`ego_<variable id>`).
 */
export type ParsedDynamicValuePath =
  | Readonly<{
      kind: 'contextualAttribute';
      attribute: InterviewContextualAttribute;
    }>
  | Readonly<{
      kind: 'contextualAttribute';
      attribute: NodeContextualAttribute;
      role: LabelledDynamicValueRole;
    }>
  | Readonly<{ kind: 'contextual'; name: string }>
  | Readonly<{ kind: 'label'; role: LabelledDynamicValueRole }>
  | Readonly<{ kind: 'condition'; conditionId: string }>
  | Readonly<{ kind: 'function'; id: string }>
  | Readonly<{
      kind: 'dynamicAttribute';
      id: string;
      role: AttributeDynamicValueRole;
    }>
  | Readonly<{ kind: 'interviewDynamicAttribute'; id: string }>
  | Readonly<{
      kind: 'attribute';
      role: AttributeDynamicValueRole;
      variableId: string;
    }>;

/**
 * The id of the attribute or dynamic attribute that a name names, of anyone on
 * screen or of the interview: what a case key of a select on it is an option of.
 */
export const attributeIdNamed = (
  parsed: ParsedDynamicValuePath,
): string | undefined => {
  switch (parsed.kind) {
    case 'attribute':
      return parsed.variableId;
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute':
      return parsed.id;
    case 'contextualAttribute':
    case 'contextual':
    case 'label':
    case 'condition':
    case 'function':
    default:
      return undefined;
  }
};

/** The name of a value, as `dynamicValueNameFor` describes it. */
const nameOf = (value: ParsedDynamicValuePath): string => {
  switch (value.kind) {
    case 'contextualAttribute':
      return 'role' in value
        ? `${value.role}_${CONTEXTUAL_ATTRIBUTES[value.attribute].nameWord}`
        : value.attribute;
    case 'contextual':
      return value.name;
    case 'label':
      return `${value.role}_${LABEL_WORD}`;
    case 'condition':
      return `${CONDITION_WORD}_${idAsName(value.conditionId)}`;
    case 'function':
      return `${FUNCTION_WORD}_${idAsName(value.id)}`;
    case 'dynamicAttribute':
      return `${value.role}_${DYNAMIC_ATTRIBUTE_WORD}_${idAsName(value.id)}`;
    case 'interviewDynamicAttribute':
      return `${INTERVIEW_WORD}_${DYNAMIC_ATTRIBUTE_WORD}_${idAsName(value.id)}`;
    case 'attribute':
    default:
      return `${value.role}_${idAsName(value.variableId)}`;
  }
};

declare const DYNAMIC_VALUE_NAME: unique symbol;

/**
 * The name that text uses for a value, as `dynamicValueNameFor` writes it:
 * a string that only that function makes, so that a name built by hand
 * (`'node_dynamic_' + id`) cannot be passed where a value's name is asked for.
 * A name read from a message is a plain string until
 * `parseDynamicValueName` says what it stands for.
 */
export type DynamicValueName = string & {
  readonly [DYNAMIC_VALUE_NAME]: true;
};

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the one place a name is made: every caller below writes it by the grammar that `parseDynamicValueName` reads
const asDynamicValueName = (name: string) => name as DynamicValueName;

/**
 * The name text uses for a value. Attributes and conditions are named by
 * their ids, so renaming an attribute changes no message, and each id is
 * prefixed by whose it is: the two nodes of a pair are often of one type, so
 * one attribute can be shown for each.
 * - an attribute: `<role>_<variable id>`, as `ego_3377af3f_3c79_…`;
 * - a node's Label: `<role>_label`, as `dyadSource_label`;
 * - a dynamic attribute of an entity's type:
 *   `<role>_dynamic_<dynamic attribute id>`, as `node_dynamic_9f1c…`, for
 *   every role but an edge's two ends;
 * - a dynamic attribute of the interview:
 *   `interview_dynamic_<dynamic attribute id>`;
 * - a condition: `condition_<condition id>`;
 * - a use of a function: `function_<function id>`;
 * - a contextual attribute of the interview: its key, as `protocolName`;
 * - a contextual attribute of a node: `<role>_type` or `<role>_number`, for
 *   every role that is a node, an edge's two ends included;
 * - a value of one piece of built-in wording: its argument name, as `count`.
 */
export const dynamicValueNameFor = (
  value: ParsedDynamicValuePath,
): DynamicValueName => asDynamicValueName(nameOf(value));

/**
 * The name of the dynamic attribute `id` where its owner is read by the role of
 * its own kind: on a node, an edge or the participant, or in the interview.
 */
export const ownDynamicAttributeName = (
  entity: 'node' | 'edge' | 'ego' | 'interview',
  id: string,
): DynamicValueName =>
  dynamicValueNameFor(
    entity === 'interview'
      ? { kind: 'interviewDynamicAttribute', id }
      : { kind: 'dynamicAttribute', role: entity, id },
  );

/**
 * What a name in a message stands for (see `dynamicValueNameFor`), or
 * undefined when it stands for nothing text can show.
 */
export const parseDynamicValueName = (
  name: string,
): ParsedDynamicValuePath | undefined => {
  if (isInterviewContextualAttribute(name)) {
    return { kind: 'contextualAttribute', attribute: name };
  }
  if (isContextualName(name)) return { kind: 'contextual', name };
  const separator = name.indexOf('_');
  if (separator <= 0) return undefined;
  const head = name.slice(0, separator);
  const rest = name.slice(separator + 1);
  if (rest === '') return undefined;
  if (head === CONDITION_WORD) {
    const conditionId = idFromName(rest);
    return conditionId === undefined
      ? undefined
      : { kind: 'condition', conditionId };
  }
  if (head === FUNCTION_WORD) {
    const id = idFromName(rest);
    return id === undefined ? undefined : { kind: 'function', id };
  }
  const dynamicAttributeId = rest.startsWith(`${DYNAMIC_ATTRIBUTE_WORD}_`)
    ? idFromName(rest.slice(DYNAMIC_ATTRIBUTE_WORD.length + 1))
    : undefined;
  if (head === INTERVIEW_WORD) {
    return dynamicAttributeId === undefined
      ? undefined
      : { kind: 'interviewDynamicAttribute', id: dynamicAttributeId };
  }
  if (!isDynamicValueRole(head)) return undefined;
  if (dynamicAttributeId !== undefined) {
    return isAttributeDynamicValueRole(head)
      ? { kind: 'dynamicAttribute', id: dynamicAttributeId, role: head }
      : undefined;
  }
  if (rest === LABEL_WORD) {
    return isLabelledDynamicValueRole(head)
      ? { kind: 'label', role: head }
      : undefined;
  }
  const attribute = nodeContextualAttributeNamed(rest);
  if (attribute !== undefined) {
    return isLabelledDynamicValueRole(head)
      ? { kind: 'contextualAttribute', attribute, role: head }
      : undefined;
  }
  const variableId = idFromName(rest);
  return isAttributeDynamicValueRole(head) && variableId !== undefined
    ? { kind: 'attribute', role: head, variableId }
    : undefined;
};

const DYNAMIC_VALUE_NAME_REFERENCE = 'dynamicValueName' as const;

/**
 * The name of a value that text can show (`<role>_<variable id>`,
 * `function_<id>` and the rest), stored outside any text: what a
 * function's parameter reads, or the value of a dynamic attribute. Marked, so
 * that the walkers that find the attributes that a protocol uses find it (see
 * `schemaReferenceWalk.ts`).
 */
export const dynamicValueNameReference = () =>
  z.string().meta({ [DYNAMIC_VALUE_NAME_REFERENCE]: true });

const CONTEXTUAL_RULE_VALUE = 'contextualRuleValue' as const;

/**
 * `schema`, marked as the value with which a rule compares a contextual
 * attribute. That of a rule about a node's type is one or more ids of node types,
 * so the walkers that find the types that a protocol uses find them (see
 * `schemaReferenceWalk.ts`).
 */
export const contextualRuleValue = <T extends z.ZodType>(schema: T) =>
  schema.meta({ [CONTEXTUAL_RULE_VALUE]: true });

/** Whether this schema node is a `contextualRuleValue`. */
export const isContextualRuleValue = (schema: z.ZodType): boolean =>
  schema.meta()?.[CONTEXTUAL_RULE_VALUE] === true;

/** Whether this schema node is a `dynamicValueNameReference`. */
export const isDynamicValueNameReference = (schema: z.ZodType): boolean =>
  schema.meta()?.[DYNAMIC_VALUE_NAME_REFERENCE] === true;
