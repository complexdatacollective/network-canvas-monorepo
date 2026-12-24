import type { ValuesCodebook } from './codebook/values-codebook.ts';
import {
  type ConditionRole,
  type ConditionRule,
  type Conditions,
  isEdgeCountRule,
} from './conditions.ts';
import {
  type DefinitionOwner,
  ruleAttributeEncrypted,
} from './definition-graph.ts';
import {
  type DynamicValueRole,
  dynamicValueNameFor,
} from './dynamic-value-names.ts';
import { stageRoleName, VALUE_TYPE_NAMES } from './dynamic-values.ts';
import {
  FilterOperandKinds,
  type FilterRule,
  type FunctionRule,
  LAYOUT_RULE_OPERATORS,
  OperatorsByVariableType,
  TypeLevelOperators,
} from './filters/filter.ts';
import {
  describeFunction,
  FUNCTION_RESULT_TYPES,
  functionRolesRead,
  type Functions,
} from './functions.ts';
import { resolveRuleAttribute } from './rule-attributes.ts';
import { RULE_SITES, type RuleSite } from './rule-sites.ts';
import { attributesReadBy, type TextReadPlace } from './text-reads.ts';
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
 * `FunctionRuleSchema`): the function is one of the owner's, the operator
 * compares a result of its type, and the value is one that the operator
 * compares with. A function whose result may come from an encrypted answer can
 * only be checked for whether it gives a result, as a rule on the attribute
 * itself can only check whether it is answered.
 */
const checkFunctionRule = (
  rule: FunctionRule,
  rulePath: Path,
  { codebook, functions, place, addIssue }: RuleContext,
) => {
  const optionsPath = [...rulePath, 'options'];
  const { function: functionId, operator, value } = rule.options;
  const use = Object.hasOwn(functions, functionId)
    ? functions[functionId]
    : undefined;
  if (use === undefined) {
    addIssue({
      message: 'This rule uses a function that no longer exists.',
      path: [...optionsPath, 'function'],
    });
    return;
  }
  const resultType = FUNCTION_RESULT_TYPES[use.function];
  const resultName = VALUE_TYPE_NAMES[resultType];
  const validOperators = OperatorsByVariableType[resultType] ?? [];
  if (!validOperators.includes(operator)) {
    addIssue({
      message: `This rule compares the result of ${describeFunction(use)}, which is ${resultName}, in a way that ${resultName} cannot be compared. Choose another comparison.`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  const name = dynamicValueNameFor({ kind: 'function', id: functionId });
  const encrypted = TypeLevelOperators.safeParse(operator).success
    ? undefined
    : attributesReadBy([{ name, place }], codebook).find(
        ({ variable, presenceOnly }) =>
          variable?.encrypted === true && !presenceOnly,
      );
  if (encrypted?.variable !== undefined) {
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
  if (
    !TypeLevelOperators.safeParse(operator).success &&
    ruleAttributeEncrypted(codebook, rule)
  ) {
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
      message: `This rule compares the ${attribute.kind === 'dynamicAttribute' ? 'value' : 'answer'} in a way that ${attributeOfType(attribute.type)} cannot be compared. Choose another comparison.`,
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
  const use = Object.hasOwn(functions, functionId)
    ? functions[functionId]
    : undefined;
  if (use === undefined) return undefined;
  const roles = functionRolesRead(functionId, functions);
  const readsOnly = (...offered: DynamicValueRole[]) =>
    [...roles].every((role) => offered.includes(role));
  if (allowed === 'interview') {
    return readsOnly('ego')
      ? undefined
      : `Skip logic can use only a function that reads values of the participant or of the interview, and ${describeFunction(use)} in this rule reads a value of a node or an edge. Remove this rule.`;
  }
  if (allowed === 'any') {
    return readsOnly('node', 'ego')
      ? undefined
      : `The filter of a side panel can use only a function that reads values of the listed node, the participant or the interview, and ${describeFunction(use)} in this rule reads another value. Remove this rule.`;
  }
  return readsOnly('node', 'edge', 'ego') &&
    roles.has('node') !== roles.has('edge')
    ? undefined
    : `A filter of the nodes or edges of a stage can use only a function that reads a value of the node or of the edge that is filtered, and not of both. This is not true of ${describeFunction(use)} in this rule. Remove this rule.`;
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
  if (rule.type === 'ego' && !allowed.ego) {
    return {
      message: listsDataFile(site)
        ? 'A side panel that lists the rows of a data file cannot filter them by a rule about the participant. Remove this rule.'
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
    resolveRuleAttribute(codebook, rule)?.kind === 'dynamicAttribute'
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
export type ConditionsSubject =
  | Readonly<{ entity: 'node'; types: readonly string[] }>
  | Readonly<{ entity: 'edge'; type: string }>
  | undefined;

/**
 * Who declares a set of conditions, which decides what their rules may ask:
 * - `stage`, a stage, whose rules are asked of its subject (`subject`), of the
 *   participant and of the interview. A condition may be about only a role that
 *   some text on the stage refers to (`roles`, `stageRolesOf`).
 * - `codebook`, an owner of definitions, whose rules are asked of its own
 *   entity and of the interview.
 */
export type ConditionsOwner =
  | Readonly<{
      kind: 'stage';
      subject: ConditionsSubject;
      roles: ReadonlySet<DynamicValueRole>;
    }>
  | Readonly<{ kind: 'codebook'; owner: DefinitionOwner }>;

/** What the conditions of each codebook owner can test, in a problem. */
const CODEBOOK_OWNER_TESTS: Readonly<
  Record<DefinitionOwner['entity'], string>
> = {
  node: 'A node type’s label and dynamic attributes can test only the node itself, its edges and the interview',
  edge: 'An edge type’s dynamic attributes can test only the edge itself and the interview',
  ego: 'The participant’s dynamic attributes can test only the participant and the interview',
  interview:
    'The interview’s dynamic attributes can test only other dynamic attributes of the interview and the results of functions',
};

const subjectOf = (owner: ConditionsOwner): ConditionsSubject => {
  if (owner.kind === 'stage') return owner.subject;
  const own = owner.owner;
  if (own.entity === 'node') return { entity: 'node', types: [own.type] };
  return own.entity === 'edge' ? { entity: 'edge', type: own.type } : undefined;
};

/**
 * Why a rule is about something that the definitions of a codebook owner
 * cannot test, or undefined when it is not.
 */
const codebookOwnerProblem = (
  rule: ConditionRule,
  { entity }: DefinitionOwner,
): string | undefined => {
  const foreign =
    rule.type === 'ego'
      ? entity !== 'ego' && 'the participant'
      : rule.type === 'node'
        ? entity !== 'node' && 'a node'
        : rule.type === 'edge'
          ? entity !== 'node' && entity !== 'edge' && 'an edge'
          : false;
  return foreign === false
    ? undefined
    : `${CODEBOOK_OWNER_TESTS[entity]}, so they cannot use a rule about ${foreign}. Remove this rule.`;
};

/** Where the names that the functions of an owner's conditions read are read. */
const placeOfConditions = (
  owner: ConditionsOwner,
  functions: Functions,
): TextReadPlace => {
  if (owner.kind === 'codebook') return { kind: 'codebook', ...owner.owner };
  const { subject } = owner;
  const types =
    subject?.entity === 'node'
      ? subject.types
      : subject === undefined
        ? []
        : [subject.type];
  return {
    kind: 'stage',
    functions,
    // The two ends of an edge can be nodes of any type.
    typesOf: (role) =>
      role === 'edgeFrom' || role === 'edgeTo'
        ? undefined
        : subject?.entity === (role === 'edge' ? 'edge' : 'node')
          ? types
          : [],
  };
};

/**
 * Checks the rules of `conditions`, which are at `path`, against the codebook,
 * the entity that their node and edge rules are asked of, and the owner's
 * `functions`. A node rule is about a node of the subject's type; an edge rule
 * asks about that node's edges, or, where the subject is an edge, about that
 * edge itself; a rule that counts edges needs a node to count for. An interview
 * rule compares a dynamic attribute of the interview, and a function rule one
 * of the owner's functions.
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
    place: placeOfConditions(owner, functions),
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
      if (isEdgeCountRule(rule)) {
        if (aboutEdge) {
          addIssue({
            message:
              'Edges are counted for a node, so a condition about an edge cannot count them.',
            path: [...rulePath, 'options', 'count'],
          });
        }
        const edgeType = rule.options.type;
        if (
          edgeType !== undefined &&
          !Object.hasOwn(codebook.edge ?? {}, edgeType)
        ) {
          addIssue({
            message:
              'This rule counts the edges of a type that is not in the codebook.',
            path: [...rulePath, 'options', 'type'],
          });
        }
        return;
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
