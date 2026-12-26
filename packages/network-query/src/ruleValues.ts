import type {
  ContextualAttribute,
  DynamicValueRole,
  FilterRule,
  ParsedDynamicValuePath,
} from '@codaco/protocol-validation';
import { namesDynamicAttribute } from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcEdge,
  type NcEntity,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import {
  contextualRuleHolds,
  functionRuleHolds,
  resultMatches,
} from './conditions.ts';
import { isStoredEncrypted } from './encrypted.ts';
import type { InterviewReads, RuleReads } from './interviewReads.ts';
import { readDynamicValue } from './logicInputs.ts';
import { variablesIn } from './owners.ts';
import predicate from './predicate.ts';
import {
  type AttributeReading,
  type DynamicValueReading,
  type LogicSources,
  present,
} from './sources.ts';

/** What a rule is asked of, or whose dynamic attribute is read. */
export type RuleSubject =
  | Readonly<{ entity: 'node'; of: NcNode }>
  | Readonly<{ entity: 'edge'; of: NcEdge }>
  | Readonly<{ entity: 'ego' }>
  | Readonly<{ entity: 'interview' }>;

type AttributeRule = Exclude<FilterRule, { type: 'function' | 'contextual' }>;
type ContextualRule = Extract<FilterRule, { type: 'contextual' }>;
type FunctionRule = Extract<FilterRule, { type: 'function' }>;

/** The node or edge that `subject` is, or undefined for any other. */
const typedEntityOf = (subject: RuleSubject): NcNode | NcEdge | undefined =>
  'of' in subject ? subject.of : undefined;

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
  const {
    network,
    codebook,
    today,
    interviewValues,
    networkIndex,
    connectivity,
    values,
  } = interview;
  const entity = typedEntityOf(subject);
  const ofEntity = <T>(value: (known: NcNode | NcEdge) => T) =>
    entity === undefined ? {} : { [subject.entity]: value(entity) };
  const inRole = (role: DynamicValueRole): NcEntity | undefined => {
    if (role === 'ego') return network.ego;
    return role === subject.entity ? entity : undefined;
  };
  const sources: LogicSources = {
    attributes: {
      ego: network.ego[entityAttributesProperty],
      ...ofEntity((known) => known[entityAttributesProperty]),
    },
    entityIds: ofEntity((known) => known[entityPrimaryKeyProperty]),
    types: ofEntity((known) => known.type),
    networkIndex,
    connectivity,
    codebook,
    today,
    interviewValues,
    values,
  };
  return {
    ...sources,
    readAttribute: (role, variableId): AttributeReading => {
      const stored = inRole(role);
      const value = readOwnProperty(
        stored?.[entityAttributesProperty],
        variableId,
      );
      return isStoredEncrypted(
        value,
        readOwnProperty(variablesIn(role, sources), variableId),
        readOwnProperty(stored?.[entitySecureAttributesMeta], variableId),
      )
        ? { kind: 'encrypted' }
        : { kind: 'value', value };
    },
  };
};

/**
 * The value of the dynamic attribute `id` of `subject`: what rules compare,
 * what sort rules sort by and what exports write, which is what text shows too (`readDynamicValue`).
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
 * The value of the contextual attribute `attribute` for `subject`: what sort
 * rules sort by. One about a node is missing for anything else. The existing
 * order of a node is its position among all the nodes of the network, whatever
 * their type, so that no two nodes have the same one.
 */
export const contextualAttributeReading = (
  attribute: ContextualAttribute,
  subject: RuleSubject,
  interview: InterviewReads,
): DynamicValueReading => {
  switch (attribute) {
    case 'existingOrder':
      return present(
        subject.entity === 'node'
          ? interview.networkIndex.overallPositionOf(
              subject.of[entityPrimaryKeyProperty],
            )
          : undefined,
      );
    case 'nodeType':
    case 'nodeNumber':
      return readDynamicValue(
        { kind: 'contextualAttribute', attribute, role: 'node' },
        sourcesOfSubject(subject, interview),
      );
    case 'interviewId':
    case 'protocolName':
    case 'interviewLanguage':
    case 'today':
    default:
      return readDynamicValue(
        { kind: 'contextualAttribute', attribute },
        sourcesOfSubject(subject, interview),
      );
  }
};

/** What a function of the stage is read from, on `subject`. */
const functionSourcesOf = (
  subject: RuleSubject,
  { interview, functions }: RuleReads,
): LogicSources => ({ ...sourcesOfSubject(subject, interview), functions });

/**
 * The result of the function that the stage's use `id` names, read on
 * `subject`: a function that reads a node is asked of a node, and one that
 * reads neither a node nor an edge gives the same whatever it is asked of. It
 * is what rules compare and what sort rules sort by.
 */
export const functionReading = (
  id: string,
  subject: RuleSubject,
  reads: RuleReads,
): DynamicValueReading =>
  readDynamicValue({ kind: 'function', id }, functionSourcesOf(subject, reads));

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
  if (namesDynamicAttribute(interview.codebook, rule)) {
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
        entityOf(subject, interview)?.[entityAttributesProperty],
        attribute,
      ),
      other,
    });
};

/**
 * Whether the result of the function that a rule names matches the rule, read
 * on `subject`: the comparison that a condition makes (`functionRuleHolds`),
 * also with every other node of the interview, whatever the filter leaves out.
 */
export const functionMatches = (
  rule: FunctionRule,
  subject: RuleSubject,
  reads: RuleReads,
): boolean =>
  functionRuleHolds(rule, functionSourcesOf(subject, reads), readDynamicValue);

/**
 * Whether the contextual attribute that a rule names matches the rule, read on
 * `subject`, with the comparison that a condition makes (`contextualRuleHolds`).
 */
export const contextualMatches = (
  rule: ContextualRule,
  subject: RuleSubject,
  { interview }: RuleReads,
): boolean =>
  contextualRuleHolds(
    rule,
    sourcesOfSubject(subject, interview),
    readDynamicValue,
  );
