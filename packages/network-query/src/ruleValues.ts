import type {
  DynamicValueRole,
  FilterRule,
  ParsedDynamicValuePath,
  ValuesOwner,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcEdge,
  type NcEntity,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import { namesDynamicAttribute, resultMatches } from './conditions.ts';
import { isStoredEncrypted } from './encrypted.ts';
import type { InterviewReads, RuleReads } from './interviewReads.ts';
import { readDynamicValue } from './logicInputs.ts';
import predicate from './predicate.ts';
import type {
  AttributeReading,
  DynamicValueReading,
  LogicSources,
} from './sources.ts';

/** What a rule is asked of, or whose dynamic attribute is read. */
export type RuleSubject =
  | Readonly<{ entity: 'node'; node: NcNode }>
  | Readonly<{ entity: 'edge'; edge: NcEdge }>
  | Readonly<{ entity: 'ego' }>
  | Readonly<{ entity: 'interview' }>;

type AttributeRule = Exclude<FilterRule, { type: 'function' }>;
type FunctionRule = Extract<FilterRule, { type: 'function' }>;

/** The node or edge that `subject` is, or undefined for any other. */
const typedEntityOf = (subject: RuleSubject): NcNode | NcEdge | undefined => {
  switch (subject.entity) {
    case 'node':
      return subject.node;
    case 'edge':
      return subject.edge;
    case 'ego':
    case 'interview':
      return undefined;
    default: {
      const unhandled: never = subject;
      throw new Error('Unhandled subject of a rule', { cause: unhandled });
    }
  }
};

/** The entity that `subject` is. The interview is not an entity. */
const entityOf = (
  subject: RuleSubject,
  { network }: InterviewReads,
): NcEntity | undefined =>
  subject.entity === 'ego' ? network.ego : typedEntityOf(subject);

/**
 * What the values of `subject` are read from: the node or edge that it is, in
 * the role `node` or `edge`, with the participant and the whole interview. An
 * answer that is stored encrypted is an answer that cannot be read.
 */
const sourcesOfSubject = (
  subject: RuleSubject,
  interview: InterviewReads,
): LogicSources => {
  const { network, codebook, today, index, connectivity, values } = interview;
  const entity = typedEntityOf(subject);
  const ofEntity = <T>(value: (known: NcNode | NcEdge) => T) =>
    entity === undefined ? {} : { [subject.entity]: value(entity) };
  const inRole = (role: DynamicValueRole): NcEntity | undefined => {
    if (role === 'ego') return network.ego;
    return role === subject.entity ? entity : undefined;
  };
  const ownerOf = (role: DynamicValueRole): ValuesOwner | undefined => {
    if (role === 'ego') return codebook?.ego;
    if (entity === undefined || role !== subject.entity) return undefined;
    const types = role === 'edge' ? codebook?.edge : codebook?.node;
    return types === undefined
      ? undefined
      : readOwnProperty(types, entity.type);
  };
  const variablesFor = (role: DynamicValueRole) =>
    ownerOf(role)?.variables ?? {};
  return {
    attributes: {
      ego: network.ego[entityAttributesProperty],
      ...ofEntity((known) => known[entityAttributesProperty]),
    },
    entityIds: ofEntity((known) => known[entityPrimaryKeyProperty]),
    types: ofEntity((known) => known.type),
    nodeType: subject.entity === 'node' ? subject.node.type : undefined,
    variablesFor,
    readAttribute: (role, variableId): AttributeReading => {
      const stored = inRole(role);
      const value = readOwnProperty(
        stored?.[entityAttributesProperty] ?? {},
        variableId,
      );
      return isStoredEncrypted(
        value,
        readOwnProperty(variablesFor(role), variableId),
        readOwnProperty(stored?.[entitySecureAttributesMeta] ?? {}, variableId),
      )
        ? { kind: 'encrypted' }
        : { kind: 'value', value };
    },
    network: index,
    connectivity,
    codebook,
    today,
    values,
  };
};

/**
 * The value of the dynamic attribute `id` of `subject`: what rules compare and
 * exports write, which is what text shows too (`readDynamicValue`).
 */
export const dynamicAttributeReading = (
  subject: RuleSubject,
  id: string,
  interview: InterviewReads,
): DynamicValueReading => {
  const path: ParsedDynamicValuePath =
    subject.entity === 'interview'
      ? { kind: 'interviewDynamicAttribute', id }
      : { kind: 'dynamicAttribute', role: subject.entity, id };
  return readDynamicValue(path, sourcesOfSubject(subject, interview));
};

/**
 * Whether `subject` matches a rule that compares an attribute, with the
 * comparison that every rule makes: of the stored answer, or of the value of a
 * dynamic attribute. Undefined for a rule that names no attribute, which asks
 * only of which type an entity is.
 */
export const attributeMatcher = (
  rule: AttributeRule,
  { interview }: RuleReads,
): ((subject: RuleSubject) => boolean) | undefined => {
  const attribute =
    'attribute' in rule.options ? rule.options.attribute : undefined;
  if (!attribute) return undefined;
  const { operator, value: other } = rule.options;
  if (namesDynamicAttribute(rule, interview.codebook)) {
    return (subject) =>
      resultMatches(
        dynamicAttributeReading(subject, attribute, interview),
        operator,
        other,
      );
  }
  const matches = predicate(operator);
  return (subject) =>
    matches({
      value: readOwnProperty(
        entityOf(subject, interview)?.[entityAttributesProperty] ?? {},
        attribute,
      ),
      other,
    });
};

/**
 * Whether the result of the function that a rule names matches the rule, read
 * on `subject`: a function that reads a node is asked of a node, and one that
 * reads neither a node nor an edge gives the same whatever it is asked of.
 */
export const functionMatches = (
  { options }: FunctionRule,
  subject: RuleSubject,
  { interview, functions }: RuleReads,
): boolean =>
  resultMatches(
    readDynamicValue(
      { kind: 'function', id: options.function },
      { ...sourcesOfSubject(subject, interview), functions },
    ),
    options.operator,
    options.value,
  );
