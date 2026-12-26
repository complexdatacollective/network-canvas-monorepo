import { readOwnProperty } from '@codaco/shared-consts';

import type { DefinitionOwner } from './codebook/owners.ts';
import type { ValuesCodebook } from './codebook/values-codebook.ts';
import type { ConditionRole, Conditions } from './conditions.ts';
import {
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
  type ContextualAttributeRefusal,
} from './contextual-attributes.ts';
import { ruleAttributeEncrypted } from './definition-graph.ts';
import {
  type DynamicValueRole,
  dynamicValueNameFor,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { stageTextPlace } from './dynamic-value-validation.ts';
import { stageRoleName, VALUE_TYPE_NAMES } from './dynamic-values.ts';
import {
  type ContextualRule,
  FilterOperandKinds,
  type FilterRule,
  type FunctionRule,
  isPresenceOperator,
  LAYOUT_RULE_OPERATORS,
  OperatorsByVariableType,
} from './filters/filter.ts';
import {
  describeFunction,
  FUNCTION_DEFINITIONS,
  functionRolesRead,
  type Functions,
} from './functions.ts';
import { ownerValueOf } from './owner-values.ts';
import {
  contextualRuleOperators,
  functionRuleOperators,
  namesDynamicAttribute,
  resolveRuleAttribute,
} from './rule-attributes.ts';
import {
  contextualRuleRefusal,
  RULE_SITES,
  type RuleSite,
  ruleSiteAllowsFunction,
} from './rule-sites.ts';
import { getStageNodeTypes } from './stage-capabilities.ts';
import type { Stage } from './stages/index.ts';
import { encryptedAnswerReadBy, type TextReadPlace } from './text-reads.ts';
import { attributeOfType } from './variables/attribute-type-phrase.ts';

type Path = readonly (string | number)[];

/** Reports one problem, at its path in the protocol. */
export type IssueReporter = (issue: {
  message: string;
  path: (string | number)[];
}) => void;

/** What the check of one rule needs, wherever the rule is. */
type RuleContext = Readonly<{
  codebook: ValuesCodebook;
  /** The functions of the stage or codebook owner that contains the rule. */
  functions: Functions;
  /** Where the names that the functions read are read. */
  place: TextReadPlace;
  addIssue: IssueReporter;
}>;

/** Why a rule on an encrypted answer cannot compare it, as a last sentence. */
const CHECKED_WITHOUT_PASSPHRASE =
  "Rules are checked without the participant's passphrase, so they cannot compare its answers.";

/**
 * The problems with a rule that compares the result of a function (see
 * `FunctionRuleSchema`): the function is one of the owner's, the operator is
 * one that the function has (`functionRuleOperators`), and the value is one
 * that the operator compares with. A function whose result may come from an
 * encrypted answer can only be checked for whether it gives a result, as a rule
 * on the attribute itself can only check whether it is answered.
 */
const checkFunctionRule = (
  rule: FunctionRule,
  rulePath: Path,
  { codebook, functions, place, addIssue }: RuleContext,
) => {
  const optionsPath = [...rulePath, 'options'];
  const { function: functionId, operator, value } = rule.options;
  const use = readOwnProperty(functions, functionId);
  if (use === undefined) {
    addIssue({
      message: 'This rule uses a function that no longer exists.',
      path: [...optionsPath, 'function'],
    });
    return;
  }
  const resultType = FUNCTION_DEFINITIONS[use.function].result;
  const resultName = VALUE_TYPE_NAMES[resultType];
  if (!functionRuleOperators(use.function).includes(operator)) {
    addIssue({
      message: `This rule uses a comparison that is not available for the result of ${describeFunction(use)}, which is ${resultName}. Choose another comparison.`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  const name = dynamicValueNameFor({ kind: 'function', id: functionId });
  const encrypted = isPresenceOperator(operator)
    ? undefined
    : encryptedAnswerReadBy(name, place, codebook);
  if (encrypted !== undefined) {
    addIssue({
      message: `The attribute "${encrypted.variable.name}" is encrypted, and ${describeFunction(use)} ${encrypted.certain ? 'reads' : 'may read'} it, so a rule can only check whether the function gives a result. ${CHECKED_WITHOUT_PASSPHRASE}`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  if (value === undefined) return;
  const kind = FilterOperandKinds[operator];
  if (kind === 'none') return;
  const comparesNumber =
    kind === 'number' || kind === 'integer' || resultType === 'number';
  if (typeof value === (comparesNumber ? 'number' : 'string')) return;
  const expected = comparesNumber ? 'a number' : resultName;
  addIssue({
    message: `This rule compares the result of ${describeFunction(use)} with ${expected}, so the value that it compares with must be ${expected}.`,
    path: [...optionsPath, 'value'],
  });
};

/** The contextual attribute that a rule names, or undefined for any other name. */
const contextualTargetOf = ({ options }: ContextualRule) => {
  const parsed = parseDynamicValueName(options.attribute);
  return parsed?.kind === 'contextualAttribute' ? parsed : undefined;
};

/** What a rule compares each contextual attribute with, in a problem. */
const comparedWith = (attribute: ContextualAttribute): string => {
  const { type } = CONTEXTUAL_ATTRIBUTES[attribute];
  if (type !== 'categorical') return VALUE_TYPE_NAMES[type];
  return attribute === 'nodeType' ? 'a node type' : 'a language';
};

/**
 * The problems with a rule that compares a contextual attribute (see
 * `ContextualRuleSchema`): it names one, the operator is one that the attribute
 * has (`contextualRuleOperators`), and the value is one that the operator compares
 * with. A node's type is compared only with node types that the node can be of.
 */
const checkContextualRule = (
  rule: ContextualRule,
  rulePath: Path,
  { codebook, place, addIssue }: RuleContext,
) => {
  const optionsPath = [...rulePath, 'options'];
  const { operator, value } = rule.options;
  const target = contextualTargetOf(rule);
  if (target === undefined) {
    addIssue({
      message:
        'This rule does not name a contextual attribute. Choose the value that it compares.',
      path: [...optionsPath, 'attribute'],
    });
    return;
  }
  const { attribute } = target;
  const { description, type } = CONTEXTUAL_ATTRIBUTES[attribute];
  if (!contextualRuleOperators(attribute).includes(operator)) {
    addIssue({
      message: `This rule uses a comparison that is not available for ${description}. Choose another comparison.`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  const kind = FilterOperandKinds[operator];
  if (value === undefined || kind === 'none') return;
  const comparesNumber = type === 'number' || kind === 'number';
  // One of several values matches "includes" and "excludes".
  const values: readonly unknown[] =
    type === 'categorical' &&
    (operator === 'INCLUDES' || operator === 'EXCLUDES') &&
    Array.isArray(value) &&
    value.length > 0
      ? value
      : [value];
  if (
    values.some(
      (each) => typeof each !== (comparesNumber ? 'number' : 'string'),
    )
  ) {
    const expected = comparesNumber ? 'a number' : comparedWith(attribute);
    addIssue({
      message: `This rule compares ${description} with ${expected}, so the value that it compares with must be ${expected}.`,
      path: [...optionsPath, 'value'],
    });
    return;
  }
  if (!('role' in target) || target.attribute !== 'nodeType') return;
  const possible =
    (place.kind === 'stage' ? place.typesOf?.(target.role) : undefined) ??
    Object.keys(codebook.node ?? {});
  for (const each of values) {
    const known =
      typeof each === 'string' && Object.hasOwn(codebook.node ?? {}, each);
    if (known && possible.includes(each)) continue;
    addIssue({
      message: known
        ? 'This rule compares the node type with one that the node cannot have.'
        : 'This rule is about a node type that is not in the codebook.',
      path: [...optionsPath, 'value'],
    });
    return;
  }
};

/**
 * The problems of one rule against the codebook: the entity type and the
 * attribute that it names exist, a rule on an encrypted answer only checks
 * whether there is one, and the operator is one that the type of the attribute
 * has. The one check of a rule, for every place that contains rules.
 *
 * What shape a rule's operand may have needs no codebook, so it is not asked
 * here: `filterRuleSchema` holds every rule's value to its operator's operand
 * kind (`FilterOperandKinds`) as the rule is parsed, which is what lets a host
 * that validates a filter alone reach the same verdict as one that validates a
 * whole protocol.
 *
 * No rule may compare an encrypted answer. The filter of a side panel that
 * lists the rows of a data file is no exception: no column of the file can be
 * mapped to an encrypted attribute (`findColumnMappingProblems`), so its rows
 * never have one.
 */
const checkRule = (
  rule: FilterRule,
  rulePath: Path,
  context: RuleContext,
): void => {
  if (rule.type === 'function') {
    checkFunctionRule(rule, rulePath, context);
    return;
  }
  if (rule.type === 'contextual') {
    checkContextualRule(rule, rulePath, context);
    return;
  }
  const { codebook, addIssue } = context;
  const { operator } = rule.options;
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;

  // The participant always exists, so a rule about whether there is one has no
  // meaning.
  if (rule.type === 'ego' && !id) {
    addIssue({
      message: 'A rule about the ego must name one of its attributes.',
      path: [...rulePath, 'options', 'attribute'],
    });
    return;
  }

  if (rule.type === 'ego' && codebook.ego === undefined) {
    addIssue({
      message:
        'This rule is about the ego, but the codebook does not define the ego.',
      path: [...rulePath, 'options', 'type'],
    });
  }
  if (
    (rule.type === 'node' || rule.type === 'edge') &&
    !Object.hasOwn(codebook[rule.type] ?? {}, rule.options.type ?? '')
  ) {
    addIssue({
      message: `This rule is about ${rule.type === 'edge' ? 'an edge' : 'a node'} type that is not in the codebook.`,
      path: [...rulePath, 'options', 'type'],
    });
  }
  if (!id) return;

  const attribute = resolveRuleAttribute(codebook, rule);
  if (attribute === undefined) {
    addIssue({
      message:
        rule.type === 'interview'
          ? 'This rule is about a dynamic attribute of the interview that is not in the codebook.'
          : 'This rule is about an attribute that is not in the codebook.',
      path: [...rulePath, 'options', 'attribute'],
    });
    return;
  }

  // A node rule may name a layout, as it named a layout variable in schema 8:
  // positions are stored on nodes under the layout's id. Whether a stage sets
  // the layout for the rule's type is not asked, so a migrated rule stays valid
  // when no stage does.
  if (attribute.kind === 'layout') {
    const operators: readonly string[] = LAYOUT_RULE_OPERATORS;
    if (!operators.includes(operator)) {
      addIssue({
        message: `Operator "${operator}" is not valid for a layout. Valid operators: ${LAYOUT_RULE_OPERATORS.join(', ')}`,
        path: [...rulePath, 'options', 'operator'],
      });
    }
    return;
  }

  // An encrypted answer is stored as ciphertext that only the participant's
  // passphrase opens. Rules are evaluated without it, so a rule comparing
  // one would compare the ciphertext, and could reveal the answer through
  // what it skips or lists. Whether it was answered at all survives
  // encryption: an answer is encrypted into another string, and an
  // unanswered attribute is stored as no value.
  if (!isPresenceOperator(operator) && ruleAttributeEncrypted(codebook, rule)) {
    addIssue({
      message:
        attribute.kind === 'dynamicAttribute'
          ? `The dynamic attribute "${attribute.name}" reads the answer to an encrypted attribute, so a rule can only check whether it has a value. ${CHECKED_WITHOUT_PASSPHRASE}`
          : `The attribute "${attribute.name}" is encrypted, so a rule can only check whether it has an answer. ${CHECKED_WITHOUT_PASSPHRASE}`,
      path: [...rulePath, 'options', 'operator'],
    });
  }

  const validOperators = OperatorsByVariableType[attribute.type];
  if (validOperators !== undefined && !validOperators.includes(operator)) {
    addIssue({
      message: `This rule uses a comparison that is not available for the ${attribute.kind === 'dynamicAttribute' ? 'value of' : 'answer to'} ${attributeOfType(attribute.type)}. Choose another comparison.`,
      path: [...rulePath, 'options', 'operator'],
    });
  }
};

/** Whether the rules at a site are about the rows of a data file. */
const listsDataFile = (site: RuleSite) => site === 'panelDataFile';

/**
 * Why the function `functionId` cannot be compared by a rule at `site`, from
 * the roles that it reads (`RULE_SITES`), or undefined when it can.
 */
const functionSiteProblem = (
  functionId: string,
  functions: Functions,
  site: RuleSite,
): string | undefined => {
  const allowed = RULE_SITES[site].function;
  if (allowed === 'none') {
    return 'A side panel that lists the rows of a data file cannot filter them by the result of a function. Remove this rule.';
  }
  const use = readOwnProperty(functions, functionId);
  if (
    use === undefined ||
    ruleSiteAllowsFunction(site, functionRolesRead(functionId, functions))
  ) {
    return undefined;
  }
  if (allowed === 'interview') {
    return `Skip logic can use only a function that reads values of the ego or of the interview, and ${describeFunction(use)} in this rule reads a value of a node or an edge. Remove this rule.`;
  }
  if (allowed === 'any') {
    return `The filter of a side panel can use only a function that reads values of the listed node, the ego or the interview, and ${describeFunction(use)} in this rule reads another value. Remove this rule.`;
  }
  return `A filter of the nodes or edges of a stage can use only a function that reads a value of the node or of the edge that is filtered, and not of both. This is not true of ${describeFunction(use)} in this rule. Remove this rule.`;
};

/** Each reason why a rule at a site cannot compare a contextual attribute. */
const contextualSiteMessage = (
  refusal: ContextualAttributeRefusal,
  site: RuleSite,
  description: string,
): string => {
  const place =
    site === 'skipLogic'
      ? 'Skip logic'
      : site === 'panelNetwork'
        ? 'The filter of a side panel'
        : 'A filter of the nodes or edges of a stage';
  switch (refusal) {
    case 'notInDataFile':
      return `A side panel that lists the rows of a data file cannot filter them by ${description}, because the file does not contain it. Remove this rule.`;
    case 'aboutNode':
      return `${place} cannot compare ${description}, because it is a value of one node. Remove this rule.`;
    case 'sameForAll':
      return `${place} cannot compare ${description}, because it is the same for every node and edge. Use a rule about a node or an edge.`;
    case 'typeIsKnown':
      return `${place} cannot compare ${description}, because a rule about a node already names its type. Use a rule about a node instead.`;
    case 'sortOnly':
    case 'notRecorded':
    default:
      return `${place} cannot compare ${description}. Remove this rule.`;
  }
};

/**
 * Why a rule about a contextual attribute cannot be used at `site`
 * (`contextualRuleRefusal`), or undefined when it can. The node that is filtered
 * has the role `node`. A name that is not a contextual attribute's is reported by
 * `checkContextualRule`.
 */
const contextualSiteProblem = (
  rule: ContextualRule,
  site: RuleSite,
): string | undefined => {
  const target = contextualTargetOf(rule);
  if (target === undefined) return undefined;
  const { description } = CONTEXTUAL_ATTRIBUTES[target.attribute];
  const refusal = contextualRuleRefusal(site, target.attribute);
  if (refusal !== undefined) {
    return contextualSiteMessage(refusal, site, description);
  }
  return 'role' in target && target.role !== 'node'
    ? 'This rule must be about the node that is filtered. Remove this rule.'
    : undefined;
};

/**
 * Why a rule cannot be used at `site` (`RULE_SITES`), and where in the rule. A
 * rule about an edge in the filter of a side panel that lists the rows of a data
 * file is not among the problems: it needs no codebook to refuse, so the stage's
 * own schema does (`panels.ts`).
 */
const siteProblem = (
  rule: FilterRule,
  site: RuleSite,
  { codebook, functions }: Pick<RuleContext, 'codebook' | 'functions'>,
): Readonly<{ message: string; path: Path }> | undefined => {
  const allowed = RULE_SITES[site];
  if (rule.type === 'function') {
    const message = functionSiteProblem(rule.options.function, functions, site);
    return message === undefined
      ? undefined
      : { message, path: ['options', 'function'] };
  }
  if (rule.type === 'contextual') {
    const message = contextualSiteProblem(rule, site);
    return message === undefined
      ? undefined
      : { message, path: ['options', 'attribute'] };
  }
  if (rule.type === 'ego' && !allowed.ego) {
    return {
      message: listsDataFile(site)
        ? 'A side panel that lists the rows of a data file cannot filter them by a rule about the ego. Remove this rule.'
        : 'A filter of the nodes or edges of a stage cannot use a rule about the ego. Use a rule about a node or an edge.',
      path: ['type'],
    };
  }
  if (rule.type === 'interview' && !allowed.interview) {
    return {
      message: listsDataFile(site)
        ? 'A side panel that lists the rows of a data file cannot filter them by a rule about the interview. Remove this rule.'
        : 'A filter of the nodes or edges of a stage cannot use a rule about the interview, because a dynamic attribute of the interview has the same value for every node and edge. Use a rule about a node or an edge.',
      path: ['type'],
    };
  }
  if (
    rule.type === 'node' &&
    !allowed.dynamicAttributes &&
    namesDynamicAttribute(codebook, rule)
  ) {
    return {
      message:
        'A side panel that lists the rows of a data file cannot filter them by a dynamic attribute, because the file does not contain its values. Remove this rule.',
      path: ['options', 'attribute'],
    };
  }
  return undefined;
};

/**
 * Checks the rules at one site of a stage outside its conditions (`RuleSite`),
 * which are at `path`: each is one that the site allows (`RULE_SITES`), and is
 * valid against the codebook (`checkRule`). `functions` are the stage's. A
 * function reads, by the roles `node` and `edge`, the node or edge that is
 * filtered, which can be of any type.
 */
export const validateRules = (
  rules: readonly FilterRule[],
  {
    codebook,
    site,
    functions = {},
    path,
    addIssue,
  }: Readonly<{
    codebook: ValuesCodebook;
    site: RuleSite;
    functions?: Functions | undefined;
    path: Path;
    addIssue: IssueReporter;
  }>,
): void => {
  const context: RuleContext = {
    codebook,
    functions,
    place: { kind: 'stage', functions },
    addIssue,
  };
  rules.forEach((rule, index) => {
    const rulePath = [...path, index];
    const problem = siteProblem(rule, site, context);
    if (problem === undefined) {
      checkRule(rule, rulePath, context);
      return;
    }
    addIssue({
      message: problem.message,
      path: [...rulePath, ...problem.path],
    });
  });
};

// A node rule in a condition about an edge is refused before these apply.
const SEVERAL_TYPES_NODE_RULE_MESSAGES: Record<
  Exclude<ConditionRole, 'edge'>,
  string
> = {
  node: 'A condition about a node cannot test its attributes when the stage has several node types.',
  dyadSource:
    'A condition about a node of a census pair cannot test its attributes when the stage has several node types.',
  dyadTarget:
    'A condition about a node of a census pair cannot test its attributes when the stage has several node types.',
  focal:
    'A condition about the focal node cannot test its attributes when the stage has several node types.',
};

/** The entity that the node and edge rules of an owner's conditions are asked of. */
type ConditionsSubject =
  | Readonly<{ entity: 'node'; types: readonly string[] }>
  | Readonly<{ entity: 'edge'; type: string }>
  | undefined;

/**
 * Who declares a set of conditions, which decides what their rules may ask:
 * - `stage`, a stage, whose rules are asked of its subject (its node types, or
 *   its edge type), of the participant and of the interview. A condition may be about only a role that
 *   some text on the stage refers to (`roles`, `stageRolesOf`).
 * - `codebook`, an owner of definitions, whose rules are asked of its own
 *   entity and of the interview.
 */
type ConditionsOwner =
  | Readonly<{
      kind: 'stage';
      stage: Stage;
      roles: ReadonlySet<DynamicValueRole>;
    }>
  | Readonly<{ kind: 'codebook'; owner: DefinitionOwner }>;

/** What the conditions of each codebook owner can test, in a problem. */
const CODEBOOK_OWNER_TESTS: Readonly<
  Record<DefinitionOwner['entity'], string>
> = {
  node: 'A node type’s label and dynamic attributes can test only the node itself, its edges and the interview',
  edge: 'An edge type’s dynamic attributes can test only the edge itself and the interview',
  ego: 'The ego’s dynamic attributes can test only the ego and the interview',
  interview:
    'The interview’s dynamic attributes can test only other dynamic attributes of the interview and the results of functions',
};

const subjectOf = (owner: ConditionsOwner): ConditionsSubject => {
  if (owner.kind === 'stage') {
    const { stage } = owner;
    const types = getStageNodeTypes(stage);
    if (types.length > 0) return { entity: 'node', types };
    return 'subject' in stage && stage.subject.entity === 'edge'
      ? stage.subject
      : undefined;
  }
  const own = owner.owner;
  if (own.entity === 'node') return { entity: 'node', types: [own.type] };
  return own.entity === 'edge' ? { entity: 'edge', type: own.type } : undefined;
};

/**
 * Why a rule is about something that the definitions of a codebook owner
 * cannot test, or undefined when it is not.
 */
const codebookOwnerProblem = (
  rule: FilterRule,
  { entity }: DefinitionOwner,
): string | undefined => {
  const foreign =
    rule.type === 'ego'
      ? entity !== 'ego' && 'the ego'
      : rule.type === 'node'
        ? entity !== 'node' && 'a node'
        : rule.type === 'edge'
          ? entity !== 'node' && entity !== 'edge' && 'an edge'
          : false;
  return foreign === false
    ? undefined
    : `${CODEBOOK_OWNER_TESTS[entity]}, so they cannot use a rule about ${foreign}. Remove this rule.`;
};

/**
 * Why a condition of `owner` cannot compare the contextual attribute that `rule`
 * names, or undefined when it can: one of a codebook owner reads what the owner's
 * definitions can (`ownerValueOf`), and one of a stage is about a node that some
 * text on the stage refers to.
 */
const contextualConditionProblem = (
  rule: ContextualRule,
  codebook: ValuesCodebook,
  owner: ConditionsOwner,
): string | undefined => {
  const target = contextualTargetOf(rule);
  if (target === undefined) return undefined;
  if (owner.kind === 'codebook') {
    const value = ownerValueOf(codebook, owner.owner, rule.options.attribute);
    return 'problem' in value ? `This rule ${value.problem}.` : undefined;
  }
  return 'role' in target && !owner.roles.has(target.role)
    ? `This rule is about ${stageRoleName(target.role)}, but no wording on this stage refers to that node.`
    : undefined;
};

/**
 * Checks the rules of `conditions`, which are at `path`, against the codebook,
 * the entity that their node and edge rules are asked of, and the owner's
 * `functions`. A node rule is about a node of the subject's type; an edge rule
 * asks about that node's edges, or, where the subject is an edge, about that
 * edge itself. An interview rule compares a dynamic attribute of the interview,
 * a function rule one of the owner's functions, and a contextual rule a contextual
 * attribute. The last two say themselves which node they are about.
 *
 * No condition of a codebook owner can check a layout. Deleting a layout looks
 * for the rules that name it in stages only, and schema 8 had no codebook
 * conditions that a migrated layout rule could be in.
 */
export const validateConditions = (
  conditions: Conditions | undefined,
  {
    codebook,
    owner,
    functions = {},
    path,
    addIssue,
  }: Readonly<{
    codebook: ValuesCodebook;
    owner: ConditionsOwner;
    functions?: Functions | undefined;
    path: Path;
    addIssue: IssueReporter;
  }>,
): void => {
  const subject = subjectOf(owner);
  const context: RuleContext = {
    codebook,
    functions,
    place:
      owner.kind === 'stage'
        ? stageTextPlace(owner.stage)
        : { kind: 'codebook', ...owner.owner },
    addIssue,
  };
  for (const [conditionId, condition] of Object.entries(conditions ?? {})) {
    const conditionPath = [...path, conditionId];
    const aboutEdge = condition.about === 'edge';
    // A codebook owner's definitions read only its own entity, by the role of
    // its kind. A rule about any other entity is refused below.
    if (owner.kind === 'codebook') {
      const own = owner.owner;
      if (
        condition.about !== undefined &&
        condition.about !== own.entity &&
        condition.rules.every(
          (rule) => codebookOwnerProblem(rule, own) === undefined,
        )
      ) {
        addIssue({
          message:
            own.entity === 'node'
              ? 'This condition must be about the node that the label or dynamic attribute describes.'
              : own.entity === 'edge'
                ? 'This condition must be about the edge that the dynamic attribute describes.'
                : 'This condition cannot be about a node or an edge.',
          path: [...conditionPath, 'about'],
        });
        continue;
      }
    } else if (condition.about !== undefined) {
      if (subject?.entity !== (aboutEdge ? 'edge' : 'node')) {
        addIssue({
          message: aboutEdge
            ? 'This condition is about an edge, but the wording that uses it does not refer to an edge.'
            : 'This condition is about a node, but the wording that uses it does not refer to a node.',
          path: [...conditionPath, 'about'],
        });
        continue;
      }
      // A stage's condition is about a role that some text on the stage
      // refers to; any other could never be used during the interview.
      if (!owner.roles.has(condition.about)) {
        addIssue({
          message: `This condition is about ${stageRoleName(condition.about)}, but no wording on this stage refers to that ${aboutEdge ? 'edge' : 'node'}.`,
          path: [...conditionPath, 'about'],
        });
        continue;
      }
    }
    condition.rules.forEach((rule, ruleIndex) => {
      const rulePath = [...conditionPath, 'rules', ruleIndex];
      const refused =
        owner.kind === 'codebook'
          ? codebookOwnerProblem(rule, owner.owner)
          : undefined;
      if (refused !== undefined) {
        addIssue({ message: refused, path: [...rulePath, 'type'] });
        return;
      }
      if (rule.type === 'contextual') {
        const problem = contextualConditionProblem(rule, codebook, owner);
        if (problem !== undefined) {
          addIssue({
            message: problem,
            path: [...rulePath, 'options', 'attribute'],
          });
          return;
        }
      }
      if (rule.type === 'node') {
        if (condition.about === 'edge' || subject === undefined) {
          addIssue({
            message: 'A node rule needs a condition that is about a node.',
            path: [...rulePath, 'type'],
          });
          return;
        }
        // A node of a stage that shows several node types can be of any of
        // them, so a node rule could name attributes it does not have.
        if (subject.entity === 'node' && subject.types.length > 1) {
          addIssue({
            message:
              SEVERAL_TYPES_NODE_RULE_MESSAGES[condition.about ?? 'node'],
            path: [...rulePath, 'type'],
          });
          return;
        }
        if (
          owner.kind === 'codebook' &&
          resolveRuleAttribute(codebook, rule)?.kind === 'layout'
        ) {
          addIssue({
            message:
              'A condition of a node type’s label or dynamic attributes cannot check a layout. Only the rules of a stage can check where a node is placed.',
            path: [...rulePath, 'options', 'attribute'],
          });
          return;
        }
      }
      const subjectType =
        subject?.entity === 'node' ? subject.types[0] : subject?.type;
      if (
        subject !== undefined &&
        (rule.type === 'node' || (rule.type === 'edge' && aboutEdge)) &&
        rule.options.type !== subjectType
      ) {
        addIssue({
          message:
            'This rule is about the node or edge that the wording refers to, so it must name the type of that node or edge.',
          path: [...rulePath, 'options', 'type'],
        });
      }
      checkRule(rule, rulePath, context);
    });
  }
};
