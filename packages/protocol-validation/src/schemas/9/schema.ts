import type { z } from 'zod';

import { isBlankMessage } from '../../localization/blankText.ts';
import {
  isCanonicalLocale,
  isUndeterminedLocale,
} from '../../localization/localeTag.ts';
import {
  collectEntityAttributeReferencesFromSchema,
  collectLayoutReferences,
} from '../../utils/collectEntityAttributeReferences.ts';
import { collectLocalizedStringsFromSchema } from '../../utils/collectLocalizedStrings.ts';
import {
  findExclusiveVariableConflicts,
  findInterfaceOwnedOptionBindings,
  findStageManagedOptionBindings,
} from '../../utils/findExclusiveVariableConflicts.ts';
import { variableNameFor } from '../../utils/referenceSubjects.ts';
import { validateReferences } from '../../utils/validateEntityAttributeReferences.ts';
import {
  entityExists,
  filterRuleAttributeExists,
  filterRuleEntityExists,
  getFilterRuleVariable,
  getFilterRuleVariableType,
  getVariablesForSubject,
  variableExists,
} from '../../utils/validation-helpers.ts';
import { findAssetBlockProblems } from './asset-block-validation.ts';
import { findColumnMappingProblems } from './common/data-file-columns.ts';
import {
  type ConditionRole,
  type Conditions,
  type FunctionRule,
  isEdgeCountRule,
} from './conditions.ts';
import { findDynamicAttributeProblems } from './dynamic-attribute-validation.ts';
import type { DynamicValueRole } from './dynamic-value-names.ts';
import {
  findDynamicValueProblems,
  type StageRoles,
  stageRolesOf,
} from './dynamic-value-validation.ts';
import { stageRoleName } from './dynamic-values.ts';
import {
  FilterOperandKinds,
  LAYOUT_RULE_OPERATORS,
  OperatorsByVariableType,
  TypeLevelOperators,
} from './filters/index.ts';
import { findFormDocumentProblems } from './form-document-validation.ts';
import {
  encryptedAttributeReadBy,
  findFunctionProblems,
} from './function-validation.ts';
import {
  describeFunction,
  FUNCTION_RESULT_TYPES,
  functionReadsDynamicAttribute,
  type Functions,
} from './functions.ts';

// Re-export all the split schemas
export * from './assets/index.ts';
export * from './color-reference.ts';
export * from './codebook/index.ts';
export * from './common/index.ts';
export * from './entity-attribute-reference.ts';
export * from './filters/index.ts';
export * from './interface-owned-options.ts';
export * from './stages/index.ts';
export * from './variables/index.ts';

import {
  edgeTypeAllowsAnyPair,
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '../../utils/edgeTypeRules.ts';
import { findEmptyTextPaths } from './built-in-wording.ts';
// Import what we need for the ProtocolSchema
import {
  getCustomShapeId,
  isCustomShapeReference,
  type Codebook,
  type NodeDefinition,
  type NodeShapeReference,
} from './codebook/index.ts';
import type { FormField } from './common/index.ts';
import {
  resolveSubjectValue,
  type ResolvedSubject,
} from './common/subjects.ts';
import { isSuppliedOptionLabelSet } from './family-pedigree-option-labels.ts';
import type { FilterRule } from './filters/index.ts';
import { findNodeTypeSortingProblems } from './filters/node-type-sorting.ts';
import {
  findOneToManyTypeProblems,
  oneToManyPromptHasPair,
} from './focal-types.ts';
import {
  INTERFACE_OWNED_OPTION_SETS,
  optionsMatchInterfaceOwnedSet,
} from './interface-owned-options.ts';
import { ProtocolLocalizationSchema } from './localized-string.ts';
import { ProtocolStructureSchema } from './protocol-structure.ts';
import {
  getSingleStageNodeType,
  getStageNodeTypes,
} from './stage-capabilities.ts';
import { CATEGORICAL_BIN_MAX_BINS } from './stages/categorical-bin.ts';
import type { Prompt, Stage } from './stages/index.ts';
import type { ComposerFormField } from './stages/network-composer.ts';
import { attributeOfType } from './variables/attribute-type-phrase.ts';
import { contradictionSentence } from './variables/contradiction-messages.ts';
import {
  ComponentTypes,
  NON_RENDERABLE_VARIABLE_TYPES,
  type Variable,
  VARIABLE_REFERENCE_VALIDATIONS,
  VARIABLE_TYPE_COMPONENTS,
} from './variables/index.ts';
import {
  findValidationContradictions,
  type ValidationContradiction,
} from './variables/validation-contradictions.ts';

type IssueReporter = (issue: {
  message: string;
  path: (string | number)[];
}) => void;

/**
 * Validate a set of filter rules against the CODEBOOK: entity and attribute
 * existence, that a rule on an encrypted attribute only checks whether it is
 * answered, and operator validity for the attribute's variable type. Shared
 * between an inline stage.filter, skipLogic.filter and panel filters.
 *
 * What shape a rule's operand may have needs no codebook, so it is not asked
 * here: `filterRuleSchema` holds every rule's value to its operator's operand
 * kind (`FilterOperandKinds`) as the rule is parsed, which is what lets a host
 * validating a bare filter reach the same verdict as one validating a whole
 * protocol.
 *
 * `allowEgoRules` is false for stage NODE/EDGE filters, where an ego rule has no
 * meaning as a node/edge filter, and for a side panel that lists the rows of a
 * data file, which has no participant to test. `egoRuleRefusal` is the
 * message for an ego rule there, when it is not a stage filter's.
 *
 * No rule set may compare an encrypted attribute's answers. A side panel that
 * lists the rows of a data file is no exception: no column of the file can be
 * mapped to an encrypted attribute (`findColumnMappingProblems`), so its rows
 * never carry one.
 *
 * `allowLayoutRules` is false for the conditions of a codebook entity type
 * (a node type's Label and dynamic attributes). Deleting a layout looks for
 * the rules naming it in stages only, and schema 8 had no codebook conditions
 * that a migrated layout rule could be in.
 */
const validateFilterRules = (
  rules: FilterRule[],
  codebook: Codebook,
  basePath: (string | number)[],
  addIssue: IssueReporter,
  {
    allowEgoRules,
    egoRuleRefusal = 'A filter of the nodes or edges of a stage cannot use a rule about the ego. Use a rule about a node or an edge.',
    allowLayoutRules,
  }: {
    allowEgoRules: boolean;
    egoRuleRefusal?: string;
    allowLayoutRules: boolean;
  },
) => {
  rules.forEach((rule, ruleIndex) => {
    const rulePath = [...basePath, ruleIndex];

    // An ego rule inside a node/edge filter is degenerate.
    if (rule.type === 'ego' && !allowEgoRules) {
      addIssue({
        message: egoRuleRefusal,
        path: [...rulePath, 'type'],
      });
      return;
    }

    const hasAttribute = 'attribute' in rule.options && rule.options.attribute;

    // A type-level ego rule (no attribute) is degenerate: the ego entity always
    // exists, so EXISTS/NOT_EXISTS against it has no meaning.
    if (rule.type === 'ego' && !hasAttribute) {
      addIssue({
        message: 'A rule about the ego must name one of its attributes.',
        path: [...rulePath, 'options', 'attribute'],
      });
      return;
    }

    // Check entity exists
    if (!filterRuleEntityExists(rule, codebook)) {
      addIssue({
        message:
          rule.type === 'ego'
            ? 'This rule is about the ego, but the codebook does not define the ego.'
            : `This rule is about ${rule.type === 'edge' ? 'an edge' : 'a node'} type that is not in the codebook.`,
        path: [...rulePath, 'options', 'type'],
      });
    }

    // A node rule may name a layout, as it named a layout variable in schema
    // 8: positions are stored on nodes under the layout's id. Whether a stage
    // sets the layout for the rule's type is not asked, so a migrated rule
    // stays valid when no stage does.
    const layoutAttribute =
      rule.type === 'node' &&
      'attribute' in rule.options &&
      rule.options.attribute !== undefined &&
      Object.hasOwn(codebook.layouts ?? {}, rule.options.attribute);
    if (layoutAttribute) {
      if (!allowLayoutRules) {
        addIssue({
          message:
            'A condition of a node type’s Label or dynamic attributes cannot check a layout. Only the rules of a stage can check where a node is placed.',
          path: [...rulePath, 'options', 'attribute'],
        });
        return;
      }
      const operators: readonly string[] = LAYOUT_RULE_OPERATORS;
      if (!operators.includes(rule.options.operator)) {
        addIssue({
          message: `Operator "${rule.options.operator}" is not valid for a layout. Valid operators: ${LAYOUT_RULE_OPERATORS.join(', ')}`,
          path: [...rulePath, 'options', 'operator'],
        });
      }
      return;
    }

    // Check attribute exists
    const attributeExists =
      !hasAttribute || filterRuleAttributeExists(rule, codebook);
    if (!attributeExists && hasAttribute && 'attribute' in rule.options) {
      addIssue({
        message: 'This rule is about an attribute that is not in the codebook.',
        path: [...rulePath, 'options', 'attribute'],
      });
    }

    // An encrypted answer is stored as ciphertext that only the participant's
    // passphrase opens. Rules are evaluated without it, so a rule comparing
    // one would compare the ciphertext, and could reveal the answer through
    // what it skips or lists. Whether it was answered at all survives
    // encryption: an answer is encrypted into another string, and an
    // unanswered attribute is stored as no value.
    const variable = hasAttribute
      ? getFilterRuleVariable(rule, codebook)
      : undefined;
    if (
      variable?.encrypted &&
      !TypeLevelOperators.safeParse(rule.options.operator).success
    ) {
      addIssue({
        message: `The attribute "${variable.name}" is encrypted, so a rule can only check whether it has an answer. Rules are checked without the participant's passphrase, so they cannot compare its answers.`,
        path: [...rulePath, 'options', 'operator'],
      });
    }

    // Validate operator based on variable type (only if attribute exists and is valid)
    if (hasAttribute && attributeExists) {
      const variableType = getFilterRuleVariableType(rule, codebook);
      if (variableType) {
        const validOperators = OperatorsByVariableType[variableType];
        const shouldAddIssue =
          validOperators && !validOperators.includes(rule.options.operator);
        if (shouldAddIssue) {
          addIssue({
            message: `This rule compares the answer in a way that ${attributeOfType(variableType)} cannot be compared. Choose another comparison.`,
            path: [...rulePath, 'options', 'operator'],
          });
        }
      }
    }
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

/**
 * The problems with a rule that compares the result of a function (see
 * `FunctionRuleSchema`), at `rulePath`: the function is one of the owner's
 * (`functions`), the operator compares a result of its type, the value is
 * one that the operator compares with, and the function reads no dynamic
 * attribute or Label, which a rule cannot read. A function whose result may
 * come from an encrypted attribute (`variablesFor` gives the variables that
 * each role's entity may have) can only be checked for whether it gives a
 * result, as a rule on the attribute itself can only check whether it is
 * answered (see `validateFilterRules`).
 */
const validateFunctionRule = (
  rule: FunctionRule,
  rulePath: (string | number)[],
  functions: Functions,
  variablesFor: (
    role: DynamicValueRole,
  ) => readonly Readonly<Record<string, Variable>>[],
  addIssue: IssueReporter,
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
  if (functionReadsDynamicAttribute(functionId, functions)) {
    addIssue({
      message: `Rules cannot read a dynamic attribute or a Label, so this rule cannot use ${describeFunction(use)}, which reads one.`,
      path: [...optionsPath, 'function'],
    });
    return;
  }
  const resultType = FUNCTION_RESULT_TYPES[use.function];
  const validOperators = OperatorsByVariableType[resultType] ?? [];
  if (!validOperators.includes(operator)) {
    addIssue({
      message: `This rule compares the result of ${describeFunction(use)}, which is ${resultType === 'number' ? 'a number' : 'text'}, in a way that ${resultType === 'number' ? 'a number' : 'text'} cannot be compared. Choose another comparison.`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  const encrypted = encryptedAttributeReadBy(
    functionId,
    functions,
    variablesFor,
  );
  if (
    encrypted !== undefined &&
    !TypeLevelOperators.safeParse(operator).success
  ) {
    addIssue({
      message: `The attribute "${encrypted.name}" is encrypted, and ${describeFunction(use)} ${encrypted.certain ? 'reads' : 'may read'} it, so a rule can only check whether the function gives a result. Rules are checked without the participant's passphrase, so they cannot compare its answers.`,
      path: [...optionsPath, 'operator'],
    });
    return;
  }
  if (value === undefined) return;
  const kind = FilterOperandKinds[operator];
  const expected =
    kind === 'none'
      ? undefined
      : kind === 'string' || (kind === 'attribute' && resultType === 'text')
        ? 'string'
        : 'number';
  if (expected !== undefined && typeof value !== expected) {
    addIssue({
      message: `This rule compares the result of ${describeFunction(use)} with ${expected === 'string' ? 'text' : 'a number'}, so the value that it compares with must be ${expected === 'string' ? 'text' : 'a number'}.`,
      path: [...optionsPath, 'value'],
    });
  }
};

/**
 * Who declares a set of conditions, which decides what their rules may ask:
 * - `stage`, a stage, whose rules are asked of its subject (`subject`) and
 *   of the participant. A condition may be about only a role that some text
 *   on the stage refers to (`roles`, `stageRolesOf`). A participant rule
 *   needs a node that may be the participant (`roles.participantRoles`):
 *   only the fields of a Family Pedigree's person form have one.
 * - `codebook`, a codebook entity type, whose rules are asked of the entity
 *   itself (`subject`, absent for the participant, whose conditions have
 *   only rules about the participant's own attributes). Codebook text never
 *   asks whether the node is the participant, so a participant rule is
 *   refused in every codebook entity type's conditions.
 */
type ConditionsSubject =
  | { entity: 'node'; types: readonly string[] }
  | { entity: 'edge'; type: string }
  | undefined;

type ConditionsOwner =
  | Readonly<{
      kind: 'stage';
      subject: ConditionsSubject;
      roles: StageRoles;
    }>
  | Readonly<{
      kind: 'codebook';
      subject: ConditionsSubject;
    }>;

/**
 * The variables of each entity type that the entity of `role` may be of, in
 * the conditions of `owner`. A codebook entity type's conditions read only
 * the entity itself. A stage's read the participant, and its subject by the
 * roles of one node or one edge; the two ends of an edge can be nodes of any
 * type.
 */
const conditionVariablesFor =
  (codebook: Codebook, owner: ConditionsOwner) =>
  (role: DynamicValueRole): readonly Readonly<Record<string, Variable>>[] => {
    const { subject } = owner;
    // The variables of each type the subject may be of: a stage that shows
    // several node types has a node of any of them.
    const subjectVariables =
      subject === undefined
        ? []
        : subject.entity === 'node'
          ? subject.types.map((type) => codebook.node?.[type]?.variables ?? {})
          : [codebook.edge?.[subject.type]?.variables ?? {}];
    if (owner.kind === 'codebook') {
      if (subject === undefined) {
        return role === 'ego' ? [codebook.ego?.variables ?? {}] : [];
      }
      return role === subject.entity ? subjectVariables : [];
    }
    if (role === 'ego') return [codebook.ego?.variables ?? {}];
    if (role === 'edgeFrom' || role === 'edgeTo') {
      return Object.values(codebook.node ?? {}).map(
        (definition) => definition.variables ?? {},
      );
    }
    const entity = role === 'edge' ? 'edge' : 'node';
    return subject?.entity === entity ? subjectVariables : [];
  };

const PARTICIPANT_RULE_REFUSAL =
  'A rule can ask whether a node is the participant only in the fields of a Family Pedigree stage’s person form. Remove this rule.';

/**
 * Checks the rules of `conditions`, which sit at `basePath`, against the
 * codebook, the entity (`owner.subject`) their node and edge rules are asked
 * of, and the owner's `functions`. A node rule is about a node of the
 * subject's type; an edge rule asks about that node's edges, or, where the
 * subject is an edge, about that edge itself; a rule that counts edges needs
 * a node to count for. A function rule compares one of the owner's
 * functions; a participant rule asks about a node that may be the
 * participant. A codebook entity type's conditions are about the entity
 * itself.
 */
const validateConditions = (
  conditions: Conditions | undefined,
  basePath: (string | number)[],
  codebook: Codebook,
  owner: ConditionsOwner,
  {
    allowEgoRules,
    allowLayoutRules,
  }: { allowEgoRules: boolean; allowLayoutRules: boolean },
  addIssue: IssueReporter,
  functions: Functions = {},
) => {
  const { subject } = owner;
  const variablesFor = conditionVariablesFor(codebook, owner);
  for (const [conditionId, condition] of Object.entries(conditions ?? {})) {
    const conditionPath = [...basePath, conditionId];
    const rulesPath = [...conditionPath, 'rules'];
    const aboutEdge = condition.about === 'edge';
    if (
      condition.about !== undefined &&
      subject?.entity !== (aboutEdge ? 'edge' : 'node')
    ) {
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
    if (
      owner.kind === 'stage' &&
      condition.about !== undefined &&
      !owner.roles.roles.has(condition.about)
    ) {
      addIssue({
        message: `This condition is about ${stageRoleName(condition.about)}, but no wording on this stage refers to that ${condition.about === 'edge' ? 'edge' : 'node'}.`,
        path: [...conditionPath, 'about'],
      });
      continue;
    }
    // A codebook entity type's definitions read only the entity itself.
    if (
      owner.kind === 'codebook' &&
      condition.about !== undefined &&
      condition.about !== 'node' &&
      condition.about !== 'edge'
    ) {
      addIssue({
        message:
          'This condition must be about the node that the Label or dynamic attribute describes.',
        path: [...conditionPath, 'about'],
      });
      continue;
    }
    condition.rules.forEach((rule, ruleIndex) => {
      const rulePath = [...rulesPath, ruleIndex];
      if (rule.type === 'function') {
        validateFunctionRule(rule, rulePath, functions, variablesFor, addIssue);
        return;
      }
      if (rule.type === 'participant') {
        // The one table of where a node may be the participant
        // (`dynamicValueParticipantRolesAt`): a codebook entity type's
        // definitions have none.
        const mayBeParticipant =
          owner.kind === 'stage' &&
          condition.about !== undefined &&
          owner.roles.participantRoles.has(condition.about);
        if (!mayBeParticipant) {
          addIssue({
            message: PARTICIPANT_RULE_REFUSAL,
            path: [...rulePath, 'type'],
          });
        }
        return;
      }
      // A node or an edge type's definitions read only the entity itself,
      // never the participant; a stage filter's message would name a stage
      // that is not there.
      if (rule.type === 'ego' && owner.kind === 'codebook' && !allowEgoRules) {
        addIssue({
          message:
            subject?.entity === 'edge'
              ? 'An edge type’s dynamic attributes can test only the edge itself, so they cannot use a rule about the participant. Remove this rule.'
              : 'A node type’s Label and dynamic attributes can test only the node itself, so they cannot use a rule about the participant. Remove this rule.',
          path: [...rulePath, 'type'],
        });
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
        if (edgeType !== undefined && !codebook.edge?.[edgeType]) {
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
      }
      const subjectType =
        subject?.entity === 'node' ? subject.types[0] : subject?.type;
      if (
        subject !== undefined &&
        ((rule.type === 'node' && rule.options.type !== subjectType) ||
          (rule.type === 'edge' &&
            aboutEdge &&
            rule.options.type !== subjectType))
      ) {
        addIssue({
          message:
            'This rule is about the node or edge that the wording refers to, so it must name the type of that node or edge.',
          path: [...rulePath, 'options', 'type'],
        });
      }
      // The same checks a filter's rules get, reported at this rule.
      validateFilterRules(
        [rule],
        codebook,
        rulesPath,
        (issue) =>
          addIssue({
            ...issue,
            path: [...rulePath, ...issue.path.slice(rulePath.length)],
          }),
        { allowEgoRules, allowLayoutRules },
      );
    });
  }
};

const validateFormFieldVariable = (
  codebook: Codebook,
  fieldVariable: string,
  subject: ResolvedSubject,
  path: (string | number)[],
  addIssue: IssueReporter,
) => {
  const variable = getVariablesForSubject(codebook, subject)[fieldVariable];
  if (!variable) return;
  if (NON_RENDERABLE_VARIABLE_TYPES.has(variable.type)) {
    addIssue({
      message: `The attribute "${variable.name}" is ${attributeOfType(variable.type)}, which a form cannot ask about.`,
      path,
    });
  } else if (!('component' in variable) || variable.component === undefined) {
    addIssue({
      message: `The attribute "${variable.name}" has no input control, so a form cannot ask about it. Choose an input control for it.`,
      path,
    });
  }
};

/**
 * NetworkComposer stage-field component check (thirteenth-wave Finding 3). A
 * composer field picks its own `component` from ComposerComponentSchema,
 * which lists every renderable control rather than the ones legal for the
 * variable it writes — so a numeric `age` rendered as a `DatePicker` parsed
 * cleanly, while the runtime rendered a date control and still classified the
 * field numeric (interview's useProtocolForm keys `type: 'number'` off the
 * codebook variable), persisting a date string into a numeric variable.
 *
 * The legal pairings come from `VARIABLE_TYPE_COMPONENTS`, the same lists the
 * codebook variable schemas build their own `component` fields from, so this
 * check cannot drift from what a codebook variable may declare. Layout and
 * location variables have no control at all (their list is empty), so any
 * field for one is rejected with the non-renderable wording
 * `validateFormFieldVariable` uses for ordinary form fields.
 *
 * A field naming a variable absent from the codebook is skipped: the
 * entity-attribute reference pass owns that error.
 *
 * Twenty-eighth-wave Finding 1: `Boolean` is a legal control for every
 * boolean variable regardless of the codebook's own `options` — the pairing
 * check above only cares about `variable.type`, and variable.ts's shape rule
 * only rejects `options: []` when the variable's OWN declared `component` is
 * `Boolean` (see that schema's comment). So a componentless (or
 * Toggle-declared) boolean carrying an explicitly empty `options` array
 * passes the pairing check even where a composer field renders it through
 * `Boolean` — a pairing that IS broken: fresco-ui's BooleanField renders no
 * buttons at all when `options` is an explicit empty array, so the control
 * has nothing to offer a participant. This is the one place a field's
 * EFFECTIVE rendering is known independently of the codebook default, so the
 * check belongs here rather than at the record level.
 */
const validateComposerFieldComponents = (
  codebookVariables: Record<string, Variable>,
  fields: ComposerFormField[] | undefined,
  fieldsPath: (string | number)[],
  addIssue: IssueReporter,
) => {
  if (!fields) return;
  fields.forEach((field, fieldIndex) => {
    const variable = codebookVariables[field.variable];
    if (!variable) return;
    const allowedComponents: readonly string[] =
      VARIABLE_TYPE_COMPONENTS[variable.type];
    const path = [...fieldsPath, fieldIndex, 'component'];
    if (allowedComponents.includes(field.component)) {
      if (
        field.component === ComponentTypes.Boolean &&
        'options' in variable &&
        Array.isArray(variable.options) &&
        variable.options.length === 0
      ) {
        addIssue({
          message: `A Network Composer field asks about "${variable.name}" with two buttons, but the attribute has no options for the buttons. Give the attribute its options, or choose another input control.`,
          path,
        });
      }
      return;
    }
    if (allowedComponents.length === 0) {
      addIssue({
        message: `A Network Composer field asks about "${variable.name}", which is ${attributeOfType(variable.type)} that a form cannot ask about.`,
        path,
      });
      return;
    }
    addIssue({
      message: `A Network Composer field asks about "${variable.name}" with an input control that cannot collect ${attributeOfType(variable.type)}. Choose another input control.`,
      path,
    });
  });
};

const REFERENCE_RULE_NAMES: ReadonlySet<string> = new Set<string>(
  VARIABLE_REFERENCE_VALIDATIONS,
);

/**
 * Variable ids reference-connected to any of `seedIds` within `variables`,
 * following the canonical reference-rule list in either direction (seeds
 * included). Used by `validateComposerFieldContradictions` to anchor an
 * overlay-introduced contradiction none of whose participants is itself a
 * field of the form: every analyser pass only ever relates variables along
 * an explicit reference-rule edge, so the causing field's variable is always
 * in this set. The overlay never touches `validation` (only
 * component/parameters), so connectivity over the bare visible subset equals
 * the overlaid view's.
 */
const referenceConnectedIds = (
  variables: Record<string, Variable>,
  seedIds: readonly string[],
): ReadonlySet<string> => {
  const adjacency = new Map<string, Set<string>>();
  const link = (from: string, to: string): void => {
    const neighbours = adjacency.get(from);
    if (neighbours) {
      neighbours.add(to);
    } else {
      adjacency.set(from, new Set([to]));
    }
  };
  for (const [id, variable] of Object.entries(variables)) {
    if (!('validation' in variable) || variable.validation === undefined) {
      continue;
    }
    const validation: Record<string, unknown> = variable.validation;
    for (const [rule, target] of Object.entries(validation)) {
      if (
        !REFERENCE_RULE_NAMES.has(rule) ||
        typeof target !== 'string' ||
        !(target in variables)
      ) {
        continue;
      }
      link(id, target);
      link(target, id);
    }
  }
  const connected = new Set(seedIds);
  const queue = [...seedIds];
  while (queue.length > 0) {
    const current = queue.pop();
    if (current === undefined) break;
    for (const neighbour of adjacency.get(current) ?? []) {
      if (connected.has(neighbour)) continue;
      connected.add(neighbour);
      queue.push(neighbour);
    }
  }
  return connected;
};

const contradictionKey = (contradiction: ValidationContradiction): string =>
  [
    contradiction.class,
    [...contradiction.variableIds].toSorted().join(','),
    contradiction.strips
      .map((strip) => `${strip.variableId}:${strip.rule}`)
      .toSorted()
      .join(','),
  ].join('|');

/** The attributes of a contradiction, by the names that the researcher gave them. */
const namesOf = (
  variables: Readonly<Record<string, Variable>>,
  ids: readonly string[],
): string[] => ids.map((id) => variables[id]?.name ?? id);

const visibleVariablesForStage = (
  codebookVariables: Record<string, Variable>,
  unknownRendering: ReadonlySet<string>,
): Record<string, Variable> =>
  Object.fromEntries(
    Object.entries(codebookVariables).filter(
      ([id]) => !unknownRendering.has(id),
    ),
  );

// Stage rendering may make a codebook-valid rule set unsatisfiable. Comparing
// stable contradiction identities keeps the codebook refinement responsible
// for errors that already existed before the stage-effective view was applied.
const contradictionsIntroducedByStageRendering = (
  visible: Record<string, Variable>,
  effective: Record<string, unknown>,
): ValidationContradiction[] => {
  const baseKeys = new Set(
    findValidationContradictions(visible).map(contradictionKey),
  );
  return findValidationContradictions(effective, {
    stageEffectiveComponents: true,
  }).filter((contradiction) => !baseKeys.has(contradictionKey(contradiction)));
};

/**
 * NetworkComposer stage-effective-overlay contradiction check (seventh-wave
 * Finding 2; direction fix ninth-wave Finding 2; widened from the narrow
 * mixed-resolution query to the FULL analyser by tenth-wave Finding 1). A
 * NetworkComposer field carries its OWN `component`/`parameters` independent
 * of the codebook variable (see network-composer.ts's
 * ComposerFormFieldSchema), so a stage can render a codebook variable with a
 * different input control than the codebook default — a different DatePicker
 * resolution, or a differently pinned min/max window — and the per-subject
 * codebook check (`rejectValidationContradictions`, run per node/edge type)
 * never sees this, because it only ever looks at the codebook variables
 * themselves. This builds the STAGE-EFFECTIVE view for one subject (codebook
 * definitions with this stage's own composer fields' component/parameters
 * overlaid on top, for exactly the variables those fields write) and runs
 * `findValidationContradictions` against it. Previously only the
 * mixed-resolution sameAs check ran here, so overlay-induced contradictions
 * of every other class — e.g. two sameAs-joined datetime fields pinned to
 * disjoint fixed date windows — slipped through.
 *
 * The overlay models the runtime's own resolution: interview's
 * selectors/forms.ts resolves a composer field's rendering as
 * `fieldComponent ?? codebookComponent` and `fieldParameters ??
 * codebookParameters`, so a field that omits `parameters` INHERITS the
 * codebook variable's rather than rendering with none (twelfth-wave
 * Finding 1). Writing `parameters: undefined` here instead clobbered the
 * codebook's, falsely rejecting e.g. a year-resolution sameAs pair one of
 * whose fields re-declares `component: 'DatePicker'` without repeating
 * `{ type: 'year' }`. `component` is required on ComposerFormFieldSchema, so
 * the field's own value always wins and needs no fallback.
 *
 * The codebook record must itself pass the record-level contradiction check,
 * so any contradiction found in the overlay but NOT in the bare codebook is
 * necessarily introduced by the field overrides. Contradictions the bare
 * codebook already exhibits are skipped rather than double-reported — the
 * record-level check anchors those at the codebook rule. Each remaining
 * contradiction is anchored at the FIRST field (in field-array order) whose
 * variable participates in it.
 *
 * Thirtieth-wave Finding 1: an override can break a pair it never names —
 * pinning A's floor where A declares `sameAs: B` propagates that bound into
 * B through the equality group, and B's OWN comparator against a pinned C
 * becomes infeasible; the analyser reports participants [B, C] only. The
 * participant-membership anchor then finds no field and used to drop the
 * contradiction outright, accepting a stage whose form is unusable. Whether
 * such a no-participant contradiction is the OVERLAY's doing is decided by a
 * SECOND baseline over the same visible subset, run in the same
 * stage-effective mode as the overlaid run (mirroring Architect's
 * findDraftContradictions diff): those two runs differ only in the overlay
 * entries, so a key absent from that baseline is overlay-introduced no
 * matter which variables it names, and is reported — anchored at the first
 * field whose variable is reference-connected to the participants (see
 * `referenceConnectedIds`), or defensively at the fields node itself. A key
 * present in BOTH stage-effective runs is a latent flag-only pair among
 * variables this form never renders (e.g. two singleton-domain Booleans no
 * composer field anywhere overrides) and stays unreported here, exactly as
 * the membership filter always declined it.
 *
 * Twentieth-wave Finding 3: this is a PER-STAGE view, so it may only reason
 * over variables whose effective rendering it actually knows. A variable this
 * form does not write, but some OTHER composer form overrides, renders at that
 * other form's control — reading it here through its unused codebook default
 * invented cross-stage mismatches: two codebook-full datetimes joined by
 * `sameAs`, one rendered as a year picker in stage 1 and the other as a year
 * picker in stage 2, both really store 'YYYY' and both forms submit, yet each
 * stage's view paired its own year override against the other variable's
 * unused full-resolution default and BOTH stages were rejected. Such variables
 * are therefore dropped from the overlay entirely (`unknownRendering`), which
 * makes references to them unusable and leaves the pair unjudged. A variable
 * no composer field overrides anywhere keeps its codebook definition — that
 * default IS its effective rendering, since only NetworkComposer fields carry
 * their own control (the shared `FormFieldSchema` has no component/parameters).
 * The cost is a missed detection: a genuine mismatch whose two endpoints are
 * overridden by two DIFFERENT composer forms is no longer reported. A false
 * rejection is the worse failure for this analyser, so the trade is deliberate.
 */
const validateComposerFieldContradictions = (
  codebookVariables: Record<string, Variable>,
  fields: ComposerFormField[] | undefined,
  fieldsPath: (string | number)[],
  unknownRendering: ReadonlySet<string>,
  addIssue: IssueReporter,
) => {
  if (!fields || fields.length === 0) return;

  const visible = visibleVariablesForStage(codebookVariables, unknownRendering);

  const overlaid: Record<string, unknown> = { ...visible };
  for (const field of fields) {
    const base = codebookVariables[field.variable];
    if (!base) continue;
    // Spreading `base` first, then overriding `parameters` only when the
    // field declares its own, is exactly the runtime's `fieldParameters ??
    // codebookParameters`: absent on the field inherits the codebook's, and
    // absent on both stays absent rather than becoming an explicit undefined.
    overlaid[field.variable] = {
      ...base,
      component: field.component,
      ...(field.parameters !== undefined
        ? { parameters: field.parameters }
        : {}),
    };
  }

  // The baseline runs over the SAME visible subset so its contradiction keys
  // (which carry group membership) are comparable with the overlay's — and in
  // the same RECORD-LEVEL mode as `rejectValidationContradictions`, so its
  // keys are exactly the contradictions the codebook layer already anchors.
  // Only the overlaid run passes `stageEffectiveComponents` (twenty-sixth-wave
  // Finding 1): there every judged variable's `component` is its resolved
  // rendering — the field's own for written variables, the codebook default
  // for variables no composer field anywhere overrides — so an explicit
  // `component: 'Boolean'` may read its `options` as the participant-facing
  // domain here, which the record level (with no stages in scope) never may.
  // A contradiction that needs that reading is by construction absent from
  // the baseline keys, so it reports here, anchored at a participating field.
  // Thirtieth-wave Finding 1 (see the function comment): computed lazily —
  // only a new contradiction with no participating field ever needs it.
  let stageEffectiveBaseKeys: Set<string> | undefined;

  for (const contradiction of contradictionsIntroducedByStageRendering(
    visible,
    overlaid,
  )) {
    const fieldIndex = fields.findIndex((field) =>
      contradiction.variableIds.includes(field.variable),
    );
    const anchorField = fieldIndex === -1 ? undefined : fields[fieldIndex];
    if (anchorField) {
      const anchorName =
        codebookVariables[anchorField.variable]?.name ?? anchorField.variable;
      addIssue({
        message: `The settings of the Network Composer field for "${anchorName}" leave its validation rules impossible to satisfy. ${contradictionSentence(contradiction, namesOf(codebookVariables, contradiction.variableIds))}`,
        path: [...fieldsPath, fieldIndex, 'parameters'],
      });
      continue;
    }

    // No reported participant is a field of this form. Diff against the
    // stage-effective no-overlay baseline: absent means the overlay entries
    // introduced it (the two runs differ in nothing else); present means a
    // latent flag-only pair this form never renders, which is not this
    // stage's to report.
    stageEffectiveBaseKeys ??= new Set(
      findValidationContradictions(visible, {
        stageEffectiveComponents: true,
      }).map(contradictionKey),
    );
    if (stageEffectiveBaseKeys.has(contradictionKey(contradiction))) continue;

    const connected = referenceConnectedIds(visible, contradiction.variableIds);
    const causeIndex = fields.findIndex((field) =>
      connected.has(field.variable),
    );
    const causeField = causeIndex === -1 ? undefined : fields[causeIndex];
    if (!causeField) {
      addIssue({
        message: `The settings of the Network Composer fields on this form leave validation rules impossible to satisfy. ${contradictionSentence(contradiction, namesOf(codebookVariables, contradiction.variableIds))}`,
        path: fieldsPath,
      });
      continue;
    }
    const causeName =
      codebookVariables[causeField.variable]?.name ?? causeField.variable;
    addIssue({
      message: `The settings of the Network Composer field for "${causeName}" leave the validation rules of the attributes that it is compared with impossible to satisfy. ${contradictionSentence(contradiction, namesOf(codebookVariables, contradiction.variableIds))}`,
      path: [...fieldsPath, causeIndex, 'parameters'],
    });
  }
};

/**
 * Shared form fields use the codebook component without an override. The
 * record-level analyser deliberately cannot treat that component as final,
 * because NetworkComposer may replace it elsewhere; a concrete shared form can.
 * Only contradictions involving a field rendered by this form are anchored
 * here. Variables overridden by another composer form remain unknown unless
 * this shared form renders them itself, matching the composer visible-subset
 * rule without hiding the current form's known codebook rendering.
 */
const validateSharedFormContradictions = (
  codebookVariables: Record<string, Variable>,
  fields: FormField[] | undefined,
  fieldsPath: (string | number)[],
  unknownRendering: ReadonlySet<string>,
  addIssue: IssueReporter,
) => {
  if (!fields || fields.length === 0) return;

  const visible = visibleVariablesForStage(codebookVariables, unknownRendering);
  for (const contradiction of contradictionsIntroducedByStageRendering(
    visible,
    visible,
  )) {
    const fieldIndex = fields.findIndex((field) =>
      contradiction.variableIds.includes(field.variable),
    );
    if (fieldIndex === -1) continue;
    const field = fields[fieldIndex];
    if (!field) continue;
    const fieldName = codebookVariables[field.variable]?.name ?? field.variable;
    addIssue({
      message: `The validation rules of "${fieldName}" cannot be satisfied with the input control that this form uses. ${contradictionSentence(contradiction, namesOf(codebookVariables, contradiction.variableIds))}`,
      path: [...fieldsPath, fieldIndex, 'variable'],
    });
  }
};

/** What a Geospatial stage calls each of its map's resources. */
const MAP_RESOURCE_NAMES = {
  tokenAssetId: 'map API key',
  dataSourceAssetId: 'map data',
} as const;

/** A stage type as a researcher reads it: "a Family Pedigree stage". */
const stageNameFor = (type: string | undefined): string => {
  if (!type) return 'a stage';
  const name = type.replace(/([a-z])([A-Z])/g, '$1 $2');
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} stage`;
};

/** A node or edge type as a researcher reads it: its codebook name, or its id when the codebook does not define it. */
const entityTypeName = (
  codebook: Codebook,
  entity: 'node' | 'edge',
  type: string,
): string => {
  const definitions = codebook[entity] ?? {};
  return Object.hasOwn(definitions, type)
    ? (definitions[type]?.name ?? type)
    : type;
};

/** Every value of `values` that repeats an earlier one, with its index. */
const repeatedValues = (
  values: readonly string[],
): { value: string; index: number }[] =>
  values.flatMap((value, index) =>
    values.indexOf(value) === index ? [] : [{ value, index }],
  );

/**
 * The one subject a stage's forms, prompts and checks are about: the
 * participant, its edge type, or its node type when it has exactly one.
 */
const resolvedSubjectOf = (stage: Stage): ResolvedSubject | undefined =>
  stage.type === 'EgoForm'
    ? { entity: 'ego' }
    : 'subject' in stage
      ? resolveSubjectValue(stage.subject)
      : undefined;

const subjectKey = (subject: ResolvedSubject): string =>
  subject.entity === 'ego' ? 'ego' : `${subject.entity}:${subject.type}`;

/**
 * Every variable a NetworkComposer field anywhere in the protocol renders with
 * its own control, keyed by the subject that variable belongs to. Feeds
 * `validateComposerFieldContradictions`' `unknownRendering` set — see its
 * comment for why a per-stage view must not read another stage's variables
 * through their codebook defaults (twentieth-wave Finding 3).
 */
const collectComposerFieldOverrides = (
  stages: Stage[],
): Map<string, Set<string>> => {
  const counts = new Map<string, Set<string>>();
  const record = (subject: ResolvedSubject, variable: string): void => {
    const key = subjectKey(subject);
    const bucket = counts.get(key) ?? new Set<string>();
    bucket.add(variable);
    counts.set(key, bucket);
  };
  for (const stage of stages) {
    if (stage.type !== 'NetworkComposer') continue;
    for (const node of stage.nodes) {
      for (const field of node.form?.fields ?? []) {
        record(node.subject, field.variable);
      }
    }
    for (const edge of stage.edges ?? []) {
      for (const field of edge.form?.fields ?? []) {
        record(edge.subject, field.variable);
      }
    }
  }
  return counts;
};

/**
 * The subject's variables whose effective rendering THIS form does not
 * determine: overridden by a composer field somewhere, but not by a field of
 * this form.
 */
const unknownRenderingFor = (
  overrides: Map<string, Set<string>>,
  subject: ResolvedSubject,
  fields: readonly { variable: string }[] | undefined,
): ReadonlySet<string> => {
  const bucket = overrides.get(subjectKey(subject));
  if (!bucket) return new Set();
  const written = new Set<string>(
    (fields ?? []).map((field) => field.variable),
  );
  return new Set([...bucket].filter((id) => !written.has(id)));
};

const ProtocolSchema = ProtocolStructureSchema.superRefine((protocol, ctx) => {
  // Walk the protocol's structure to validate all entity-attribute
  // references.
  const hits = collectEntityAttributeReferencesFromSchema(
    ProtocolStructureSchema,
    protocol,
  );
  for (const issue of validateReferences(protocol.codebook, hits)) {
    ctx.addIssue(issue);
  }

  // A stage setting naming a layout names one of the codebook's layouts.
  for (const { path, layoutId } of collectLayoutReferences(protocol)) {
    if (Object.hasOwn(protocol.codebook.layouts ?? {}, layoutId)) continue;
    ctx.addIssue({
      code: 'custom' as const,
      message: `Layout "${layoutId}" is not defined in the codebook`,
      path,
    });
  }

  // A Family Pedigree reads parent and child from each edge's kind, not its
  // direction, and connects its node type to itself.
  protocol.stages.forEach((stage, stageIndex) => {
    if (stage.type !== 'FamilyPedigree') return;
    const edgeType = stage.edgeConfiguration.type;
    if (!Object.hasOwn(protocol.codebook.edge ?? {}, edgeType)) return;
    const path = ['stages', stageIndex, 'edgeConfiguration', 'type'];
    const edgeTypeName = protocol.codebook.edge?.[edgeType]?.name ?? edgeType;
    if (isDirectedEdgeType(protocol.codebook, edgeType)) {
      ctx.addIssue({
        code: 'custom' as const,
        message: `Edge type "${edgeTypeName}" is directed. A Family Pedigree needs an undirected edge type.`,
        path,
      });
    }
    const personType = getSingleStageNodeType(stage);
    if (
      personType !== undefined &&
      !edgeTypeAllowsEndpoints(
        protocol.codebook,
        edgeType,
        personType,
        personType,
      )
    ) {
      const personTypeName =
        protocol.codebook.node?.[personType]?.name ?? personType;
      ctx.addIssue({
        code: 'custom' as const,
        message: `Edge type "${edgeTypeName}" does not allow connections between two "${personTypeName}" nodes, which a Family Pedigree draws.`,
        path,
      });
    }
  });

  // Translations are checked against the declared languages only once that
  // declaration is itself valid; otherwise every key would be reported as
  // undeclared on top of the declaration's own issue.
  const localization = ProtocolLocalizationSchema.safeParse(
    protocol.localization,
  ).success
    ? protocol.localization
    : undefined;

  const localizedStrings = collectLocalizedStringsFromSchema(
    ProtocolStructureSchema,
    protocol,
  );

  for (const path of findEmptyTextPaths(protocol, localizedStrings, hits)) {
    ctx.addIssue({
      code: 'custom' as const,
      message: 'This wording must have at least one translation.',
      path: [...path],
    });
  }

  if (localization) {
    for (const hit of localizedStrings) {
      for (const locale of Object.keys(hit.value)) {
        // A malformed or undetermined tag is already reported by the
        // field's own schema.
        if (
          !isCanonicalLocale(locale) ||
          isUndeterminedLocale(locale) ||
          localization.locales.includes(locale)
        ) {
          continue;
        }
        ctx.addIssue({
          code: 'custom' as const,
          message: `This wording has a translation for "${locale}", which is not one of the protocol's languages.`,
          path: [...hit.path, locale],
        });
      }
    }
  }

  // The files text shows as blocks: among the protocol's assets, and of a
  // kind a page can show. Each language is checked on its own.
  for (const problem of findAssetBlockProblems(
    protocol.assetManifest,
    localizedStrings,
  )) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The values each stage's text shows: bound, and available where shown.
  // Each language is checked on its own.
  for (const problem of findDynamicValueProblems(
    { codebook: protocol.codebook, stages: protocol.stages },
    localizedStrings,
  )) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The dynamic attributes of the codebook entity types (a node type's Label
  // among them): never showing themselves.
  for (const problem of findDynamicAttributeProblems({
    codebook: protocol.codebook,
    stages: protocol.stages,
  })) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The documents of the forms: each language's places its fields once each,
  // and every field is placed in some language.
  for (const problem of findFormDocumentProblems(
    { codebook: protocol.codebook, stages: protocol.stages },
    localizedStrings,
  )) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The uses of functions of the stages and codebook entity types: each one
  // usable by its owner, reading text that it can read, and never itself.
  for (const problem of findFunctionProblems(
    { codebook: protocol.codebook, stages: protocol.stages },
    localizedStrings,
  )) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The column mappings of the stages and panels that add nodes from a data
  // file, as far as they need the codebook.
  for (const problem of findColumnMappingProblems({
    codebook: protocol.codebook,
    stages: protocol.stages,
  })) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The rules of the conditions text chooses its wording by. A codebook
  // entity type's are asked of the entity itself, and never of the
  // participant unless the entity is the participant: its definitions are
  // shown on every stage. A stage's are asked of its subject and of the
  // participant, and only about a role that some text on the stage refers
  // to.
  const stageRoles = stageRolesOf(
    { codebook: protocol.codebook, stages: protocol.stages },
    localizedStrings,
  );
  const reportIssue: IssueReporter = (issue) =>
    ctx.addIssue({ code: 'custom' as const, ...issue });
  for (const [nodeType, definition] of Object.entries(
    protocol.codebook.node ?? {},
  )) {
    validateConditions(
      definition.conditions,
      ['codebook', 'node', nodeType, 'conditions'],
      protocol.codebook,
      { kind: 'codebook', subject: { entity: 'node', types: [nodeType] } },
      { allowEgoRules: false, allowLayoutRules: false },
      reportIssue,
      definition.functions,
    );
  }
  for (const [edgeType, definition] of Object.entries(
    protocol.codebook.edge ?? {},
  )) {
    validateConditions(
      definition.conditions,
      ['codebook', 'edge', edgeType, 'conditions'],
      protocol.codebook,
      { kind: 'codebook', subject: { entity: 'edge', type: edgeType } },
      { allowEgoRules: false, allowLayoutRules: false },
      reportIssue,
      definition.functions,
    );
  }
  validateConditions(
    protocol.codebook.ego?.conditions,
    ['codebook', 'ego', 'conditions'],
    protocol.codebook,
    { kind: 'codebook', subject: undefined },
    { allowEgoRules: true, allowLayoutRules: false },
    reportIssue,
    protocol.codebook.ego?.functions,
  );
  protocol.stages.forEach((stage, stageIndex) => {
    const nodeTypes = getStageNodeTypes(stage);
    const subject =
      nodeTypes.length > 0
        ? { entity: 'node' as const, types: nodeTypes }
        : 'subject' in stage && stage.subject.entity === 'edge'
          ? stage.subject
          : undefined;
    validateConditions(
      stage.conditions,
      ['stages', stageIndex, 'conditions'],
      protocol.codebook,
      { kind: 'stage', subject, roles: stageRoles(stageIndex) },
      { allowEgoRules: true, allowLayoutRules: true },
      reportIssue,
      stage.functions,
    );
  });

  // Interface-owned structural slots: an interface that DERIVES an
  // attribute's values from the structure a participant builds cannot share
  // that attribute with anything else, or the two writers overwrite each
  // other. Declared on the schema reference (`exclusive`) and derived here,
  // so a newly-tagged slot is enforced without a new hand-written check.
  for (const conflict of findExclusiveVariableConflicts(protocol, hits)) {
    ctx.addIssue({
      code: 'custom' as const,
      message: `Attribute "${conflict.variableName}" is set by ${conflict.owner.owner}, so nothing else in this protocol may set it.`,
      path: conflict.path,
    });
  }

  // Interface-owned value sets: the interview and the genetics engine branch
  // on these exact values, so a variable bound to such a slot must still
  // carry its canonical options. Only fires for a categorical or ordinal
  // variable that exists and whose options have drifted, so a
  // legitimately-authored protocol always passes.
  for (const binding of findInterfaceOwnedOptionBindings(protocol, hits)) {
    const { entity, type } = binding.subject;
    // A node/edge reference with no resolvable type names no codebook at
    // all; the reference validator above already reports that.
    if (entity !== 'ego' && type === undefined) continue;
    const subject: ResolvedSubject =
      entity === 'ego' ? { entity } : { entity, type: type ?? '' };
    const variable = getVariablesForSubject(protocol.codebook, subject)[
      binding.variableId
    ];
    if (
      !variable ||
      (variable.type !== 'categorical' && variable.type !== 'ordinal')
    ) {
      continue;
    }
    const optionSet = INTERFACE_OWNED_OPTION_SETS[binding.optionSet];
    const owningStageIndex = binding.path[1];
    const owningStage =
      typeof owningStageIndex === 'number'
        ? protocol.stages[owningStageIndex]
        : undefined;
    if (optionsMatchInterfaceOwnedSet(variable.options, optionSet.options)) {
      // The interview shows these labels as the answers themselves, with no
      // wording of its own to fall back on, so none may be blank.
      if (isSuppliedOptionLabelSet(binding.optionSet)) {
        variable.options.forEach((option, index) => {
          for (const [locale, label] of Object.entries(option.label)) {
            if (!isBlankMessage(label)) continue;
            ctx.addIssue({
              code: 'custom' as const,
              message: `Every option of the ${optionSet.label} attribute "${variableNameFor(protocol, subject, binding.variableId)}" used by ${stageNameFor(owningStage?.type)} needs a label, because participants choose from them.`,
              path: [
                'codebook',
                ...(entity === 'ego' ? ['ego'] : [entity, type ?? '']),
                'variables',
                binding.variableId,
                'options',
                index,
                'label',
                locale,
              ],
            });
          }
        });
      }
      continue;
    }
    ctx.addIssue({
      code: 'custom' as const,
      message: `The ${optionSet.label} attribute "${variableNameFor(protocol, subject, binding.variableId)}" used by ${stageNameFor(owningStage?.type)} must keep its fixed options.`,
      path: binding.path,
    });
  }

  // Stage-managed option lists: the stage that manages a variable's options
  // keeps what each option means beside them (the Family Pedigree's kinship
  // words), in its own section. A second managing stage would hold its own
  // copy of that meaning, which an options edit made from the first could
  // not rewrite, so the two would silently disagree. One stage manages a
  // variable's options: every stage that shares one is refused, naming the
  // others, as Architect refuses it in each of them.
  const managedBindings = findStageManagedOptionBindings(protocol, hits);
  const managedKey = (binding: (typeof managedBindings)[number]) =>
    JSON.stringify([
      binding.subject.entity,
      binding.subject.type ?? null,
      binding.variableId,
    ]);
  for (const binding of managedBindings) {
    const { entity, type } = binding.subject;
    if (entity !== 'ego' && type === undefined) continue;
    const key = managedKey(binding);
    const others = [
      ...new Set(
        managedBindings
          .filter(
            (other) =>
              other.stageId !== binding.stageId && managedKey(other) === key,
          )
          .map((other) => `"${other.stageLabel}"`),
      ),
    ];
    if (others.length === 0) continue;
    const subject: ResolvedSubject =
      entity === 'ego' ? { entity } : { entity, type: type ?? '' };
    ctx.addIssue({
      code: 'custom' as const,
      message: `The options of attribute "${variableNameFor(protocol, subject, binding.variableId)}" are also managed by ${others.length === 1 ? 'the stage' : 'the stages'} ${others.join(', ')}, but only one stage may manage them, because each decides ${binding.descriptor.owner}. Choose another attribute.`,
      path: binding.path,
    });
  }

  // A Family Pedigree stage's gender identity terms map the options of its
  // gender identity attribute to kinship words, and no option may be mapped
  // twice. A term for a value the attribute does not have is NOT an error:
  // the attribute's options are edited in the codebook before the stage that
  // owns the words is saved, so the two are briefly out of step while a
  // researcher works, and the interview ignores such a term. A missing or
  // retyped attribute is reported by the reference validator above.
  protocol.stages.forEach((stage, stageIndex) => {
    if (stage.type !== 'FamilyPedigree') return;
    const genderIdentity = stage.nodeConfiguration.genderIdentity;
    if (!genderIdentity) return;
    const seen = new Set<string | number>();
    genderIdentity.terms.forEach((term, termIndex) => {
      if (seen.has(term.value)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Family Pedigree gender identity words are given more than once for "${term.value}". Each option takes one set of words.`,
          path: [
            'stages',
            stageIndex,
            'nodeConfiguration',
            'genderIdentity',
            'terms',
            termIndex,
            'value',
          ],
        });
      }
      seen.add(term.value);
    });
  });

  // A Family Pedigree stage records each of its own answers about a person
  // in an attribute of its own: the name, gender identity, sex assigned at
  // birth and each nomination prompt's selection. Two of them sharing an
  // attribute would overwrite each other, and the stage's additional person
  // fields may collect none of them, as the stage already asks or sets them
  // itself. (The participant marker, the relationship to the participant
  // and the relatives-not-recorded attribute are exclusive slots, which the
  // exclusivity check above already keeps from every other writer.)
  protocol.stages.forEach((stage, stageIndex) => {
    if (stage.type !== 'FamilyPedigree') return;
    const { nodeConfiguration } = stage;
    const personSubject = resolvedSubjectOf(stage) ?? { entity: 'ego' };
    const stagePath = ['stages', stageIndex] as const;
    const bindings: {
      variable: string;
      role: string;
      path: (string | number)[];
    }[] = [
      {
        variable: nodeConfiguration.nameAttribute,
        role: 'name',
        path: [...stagePath, 'nodeConfiguration', 'nameAttribute'],
      },
      ...(nodeConfiguration.genderIdentity
        ? [
            {
              variable: nodeConfiguration.genderIdentity.attribute,
              role: 'gender identity',
              path: [
                ...stagePath,
                'nodeConfiguration',
                'genderIdentity',
                'attribute',
              ],
            },
          ]
        : []),
      {
        variable: nodeConfiguration.sexAssignedAtBirthAttribute,
        role: 'sex assigned at birth',
        path: [
          ...stagePath,
          'nodeConfiguration',
          'sexAssignedAtBirthAttribute',
        ],
      },
      ...(stage.nominationPrompts ?? []).map((prompt, promptIndex) => ({
        variable: prompt.attribute,
        role: 'nomination prompt',
        path: [...stagePath, 'nominationPrompts', promptIndex, 'attribute'],
      })),
    ];
    const roleOf = new Map<string, string>();
    for (const binding of bindings) {
      const earlier = roleOf.get(binding.variable);
      if (earlier !== undefined) {
        const name = variableNameFor(protocol, personSubject, binding.variable);
        ctx.addIssue({
          code: 'custom' as const,
          message:
            earlier === binding.role
              ? `Attribute "${name}" is already the attribute of another ${earlier} of this Family Pedigree stage. Each ${earlier} needs an attribute of its own.`
              : `Attribute "${name}" is already the ${earlier} attribute of this Family Pedigree stage, so it cannot also hold its ${binding.role} answer. Each needs an attribute of its own.`,
          path: binding.path,
        });
      } else {
        roleOf.set(binding.variable, binding.role);
      }
    }
    stage.form?.fields.forEach((field, fieldIndex) => {
      const role = roleOf.get(field.variable);
      if (role === undefined) return;
      ctx.addIssue({
        code: 'custom' as const,
        message: `Attribute "${variableNameFor(protocol, personSubject, field.variable)}" is the ${role} attribute of this Family Pedigree stage, which the stage records itself, so its additional person fields cannot collect it as well.`,
        path: [...stagePath, 'form', 'fields', fieldIndex, 'variable'],
      });
    });
  });

  const composerFieldOverrides = collectComposerFieldOverrides(protocol.stages);

  // 1. Stage validation
  protocol.stages.forEach((stage, stageIndex) => {
    const skipDestination = stage.skipLogic?.destination;
    if (skipDestination?.type === 'stage') {
      const destinationIndex = protocol.stages.findIndex(
        (candidate) => candidate.id === skipDestination.stageId,
      );

      if (destinationIndex === -1) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'The skip logic of this stage goes to a stage that is not in the protocol.',
          path: ['stages', stageIndex, 'skipLogic', 'destination', 'stageId'],
        });
      } else if (destinationIndex <= stageIndex) {
        ctx.addIssue({
          code: 'custom' as const,
          message: 'The skip logic of this stage must go to a later stage.',
          path: ['stages', stageIndex, 'skipLogic', 'destination', 'stageId'],
        });
      }
    }

    // Schema 9 alone refuses an Anonymisation stage whose minimum
    // passphrase length is above its maximum, since no participant could
    // choose a passphrase. Schema 8 still accepts one, so the 8 to 9
    // migration can remove the pair rather than refuse the protocol.
    if (stage.type === 'Anonymisation') {
      const minLength = stage.validation?.minLength;
      const maxLength = stage.validation?.maxLength;
      if (
        minLength !== undefined &&
        maxLength !== undefined &&
        minLength > maxLength
      ) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The minimum passphrase length (${minLength}) is longer than the maximum (${maxLength}), so no participant could choose a passphrase.`,
          path: ['stages', stageIndex, 'validation', 'minLength'],
        });
      }
    }

    // Check stage subject exists in codebook
    const stageSubject = resolvedSubjectOf(stage);
    if ('subject' in stage) {
      const subjects: ResolvedSubject[] =
        stage.subject.entity === 'node'
          ? stage.subject.types.map((type) => ({ entity: 'node', type }))
          : [stage.subject];
      if (
        subjects.some((subject) => !entityExists(protocol.codebook, subject))
      ) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'This stage is about a node or edge type that is not in the codebook.',
          path: ['stages', stageIndex, 'subject'],
        });
      }
      // Type ids, compared exactly and never case-folded.
      if (stage.subject.entity === 'node') {
        for (const { value, index } of repeatedValues(stage.subject.types)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Node type "${entityTypeName(protocol.codebook, 'node', value)}" is listed more than once.`,
            path: ['stages', stageIndex, 'subject', 'types', index],
          });
        }
      }
    }
    if (stage.type === 'NetworkComposer') {
      stage.nodes.forEach((node, nodeIndex) => {
        if (entityExists(protocol.codebook, node.subject)) return;
        ctx.addIssue({
          code: 'custom' as const,
          message: `Node type "${node.subject.type}" of a Network Composer node entry is not defined in the codebook.`,
          path: ['stages', stageIndex, 'nodes', nodeIndex, 'subject', 'type'],
        });
      });
      const nodeTypes = stage.nodes.map((node) => node.subject.type);
      for (const { value, index } of repeatedValues(nodeTypes)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Network Composer node entries list node type "${entityTypeName(protocol.codebook, 'node', value)}" more than once.`,
          path: ['stages', stageIndex, 'nodes', index, 'subject', 'type'],
        });
      }
      const edgeTypes = (stage.edges ?? []).map((edge) => edge.subject.type);
      for (const { value, index } of repeatedValues(edgeTypes)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Network Composer edge entries list edge type "${entityTypeName(protocol.codebook, 'edge', value)}" more than once.`,
          path: ['stages', stageIndex, 'edges', index, 'subject', 'type'],
        });
      }
    }

    // Canvas image backgrounds must resolve to image assets. The stage-level
    // schema enforces the background shape; this protocol-level check binds
    // the referenced id to the manifest.
    if (
      'background' in stage &&
      stage.background &&
      'image' in stage.background &&
      typeof stage.background.image === 'string'
    ) {
      const imageAssetId = stage.background.image;
      const asset = protocol.assetManifest?.[imageAssetId];
      if (!asset) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            "The background image of this stage is not one of the protocol's resources. Choose another image.",
          path: ['stages', stageIndex, 'background', 'image'],
        });
      } else if (asset.type !== 'image') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The background image of this stage must be an image, but "${asset.name}" is not an image. Choose another image.`,
          path: ['stages', stageIndex, 'background', 'image'],
        });
      }
    }

    // Form field type validation: existence is covered by the
    // entity-attribute reference validator above; here we additionally reject
    // variables whose type cannot be rendered as a form field (location).
    if ('form' in stage && stage.form?.fields) {
      const subject = stageSubject;

      stage.form.fields.forEach((field: FormField, fieldIndex: number) => {
        if (subject) {
          validateFormFieldVariable(
            protocol.codebook,
            field.variable,
            subject,
            ['stages', stageIndex, 'form', 'fields', fieldIndex, 'variable'],
            (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
          );
        }
      });
      if (subject) {
        validateSharedFormContradictions(
          getVariablesForSubject(protocol.codebook, subject),
          stage.form.fields,
          ['stages', stageIndex, 'form', 'fields'],
          unknownRenderingFor(
            composerFieldOverrides,
            subject,
            stage.form.fields,
          ),
          (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        );
      }
    }

    // 3b.ii. NetworkComposer: a stage field's own component/parameters
    // overlay must not introduce a validation contradiction the codebook
    // alone does not have (seventh-wave Finding 2, widened by tenth-wave
    // Finding 1) — the editor's sibling-overlay guard only runs in
    // Architect, so an imported protocol can otherwise ship a stage that
    // breaks at interview time. Each node entry's form and each edge type's
    // form are checked independently: validation references are scoped to a
    // single subject (R2/owningVariable), so they can never share a group.
    if (stage.type === 'NetworkComposer') {
      stage.nodes.forEach((node, nodeIndex) => {
        if (!entityExists(protocol.codebook, node.subject)) return;
        const nodeVariables = getVariablesForSubject(
          protocol.codebook,
          node.subject,
        );
        const nodeFormPath = [
          'stages',
          stageIndex,
          'nodes',
          nodeIndex,
          'form',
          'fields',
        ];
        validateComposerFieldComponents(
          nodeVariables,
          node.form?.fields,
          nodeFormPath,
          (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        );
        validateComposerFieldContradictions(
          nodeVariables,
          node.form?.fields,
          nodeFormPath,
          unknownRenderingFor(
            composerFieldOverrides,
            node.subject,
            node.form?.fields,
          ),
          (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        );
      });
      if (stage.convexHullVariable !== undefined && stage.nodes.length > 1) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'A Network Composer can draw groups only when it has one node entry.',
          path: ['stages', stageIndex, 'convexHullVariable'],
        });
      }
      const nodeTypes = getStageNodeTypes(stage);
      stage.edges?.forEach((edge, edgeIndex) => {
        const edgeType = edge.subject.type;
        if (!Object.hasOwn(protocol.codebook.edge ?? {}, edgeType)) return;
        if (edgeTypeAllowsAnyPair(protocol.codebook, edgeType, nodeTypes)) {
          return;
        }
        ctx.addIssue({
          code: 'custom' as const,
          message: `Edge type "${protocol.codebook.edge?.[edgeType]?.name ?? edgeType}" allows no connection between the node types this stage adds.`,
          path: ['stages', stageIndex, 'edges', edgeIndex, 'subject', 'type'],
        });
      });
      stage.edges?.forEach((edge, edgeIndex) => {
        const edgeVariables = getVariablesForSubject(
          protocol.codebook,
          edge.subject,
        );
        const edgeFormPath = [
          'stages',
          stageIndex,
          'edges',
          edgeIndex,
          'form',
          'fields',
        ];
        validateComposerFieldComponents(
          edgeVariables,
          edge.form?.fields,
          edgeFormPath,
          (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        );
        validateComposerFieldContradictions(
          edgeVariables,
          edge.form?.fields,
          edgeFormPath,
          unknownRenderingFor(
            composerFieldOverrides,
            edge.subject,
            edge.form?.fields,
          ),
          (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        );
      });
    }

    // 3c. Comprehensive prompt validation
    if ('prompts' in stage && stage.prompts) {
      stage.prompts.forEach((prompt: Prompt, promptIndex: number) => {
        // createEdge references validation (entity-type reference, not attribute)
        if ('createEdge' in prompt && prompt.createEdge) {
          if (
            !(
              protocol.codebook.edge &&
              Object.keys(protocol.codebook.edge).includes(prompt.createEdge)
            )
          ) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `Prompt ${promptIndex + 1} creates edges of a type that is not in the codebook.`,
              path: [
                'stages',
                stageIndex,
                'prompts',
                promptIndex,
                'createEdge',
              ],
            });
          }
        }
      });
    }

    // 3d. Sociogram highlights: each entry is about one of the stage's
    // node types, and a prompt has at most one entry per type. The
    // attribute's existence and boolean type are checked through its
    // reference, against the entry's own type.
    if (stage.type === 'Sociogram') {
      const nodeTypes = getStageNodeTypes(stage);
      stage.prompts.forEach((prompt, promptIndex) => {
        const seen = new Set<string>();
        prompt.highlight?.forEach((entry, entryIndex) => {
          const typeName = entityTypeName(
            protocol.codebook,
            'node',
            entry.type,
          );
          const path = [
            'stages',
            stageIndex,
            'prompts',
            promptIndex,
            'highlight',
            entryIndex,
            'type',
          ];
          if (!nodeTypes.includes(entry.type)) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `A highlight entry is about node type "${typeName}", which this stage does not show.`,
              path,
            });
          }
          if (seen.has(entry.type)) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `A prompt highlights node type "${typeName}" more than once.`,
              path,
            });
          }
          seen.add(entry.type);
        });
      });
      stage.prompts.forEach((prompt, promptIndex) => {
        const promptPath = ['stages', stageIndex, 'prompts', promptIndex];
        for (const issue of findNodeTypeSortingProblems({
          nodeTypeNames: protocol.codebook.node ?? {},
          nodeTypes,
          rules: prompt.sortOrder,
          rulesPath: [...promptPath, 'sortOrder'],
        })) {
          ctx.addIssue({ code: 'custom' as const, ...issue });
        }
      });
      stage.prompts.forEach((prompt, promptIndex) => {
        const edgeType = prompt.edges?.create;
        if (edgeType === undefined) return;
        if (!Object.hasOwn(protocol.codebook.edge ?? {}, edgeType)) return;
        if (edgeTypeAllowsAnyPair(protocol.codebook, edgeType, nodeTypes)) {
          return;
        }
        ctx.addIssue({
          code: 'custom' as const,
          message: `Edge type "${protocol.codebook.edge?.[edgeType]?.name ?? edgeType}" allows no connection between the node types this stage shows.`,
          path: [
            'stages',
            stageIndex,
            'prompts',
            promptIndex,
            'edges',
            'create',
          ],
        });
      });
    }

    // 3d.ii. Narrative presets: each highlight entry lights one attribute per
    // node type it names, each one of the stage's node types and named once
    // in the entry. Groups are drawn only for a stage with one node type.
    if (stage.type === 'Narrative') {
      const nodeTypes = getStageNodeTypes(stage);
      const nameOf = (type: string) =>
        entityTypeName(protocol.codebook, 'node', type);
      stage.presets.forEach((preset, presetIndex) => {
        const presetPath = ['stages', stageIndex, 'presets', presetIndex];
        if (preset.groupVariable !== undefined && nodeTypes.length > 1) {
          ctx.addIssue({
            code: 'custom' as const,
            message:
              'A preset can draw groups only on a stage that shows one node type.',
            path: [...presetPath, 'groupVariable'],
          });
        }
        preset.highlight?.forEach((entry, entryIndex) => {
          const seen = new Set<string>();
          entry.attributes.forEach((attribute, attributeIndex) => {
            const path = [
              ...presetPath,
              'highlight',
              entryIndex,
              'attributes',
              attributeIndex,
              'type',
            ];
            if (!nodeTypes.includes(attribute.type)) {
              ctx.addIssue({
                code: 'custom' as const,
                message: `A highlight is about node type "${nameOf(attribute.type)}", which this stage does not show.`,
                path,
              });
            }
            if (seen.has(attribute.type)) {
              ctx.addIssue({
                code: 'custom' as const,
                message: `A highlight names node type "${nameOf(attribute.type)}" more than once.`,
                path,
              });
            }
            seen.add(attribute.type);
          });
        });
      });
    }

    // 3d.iii. Census stages: each prompt names the node types it asks about.
    // A Dyad Census or Tie Strength Census prompt's node types are defined in
    // the codebook, each once, and its edge type must allow some pair among
    // them. Each focal and listed node type of a One-to-Many prompt is
    // defined in the codebook, once, with a type on the other side that the
    // edge type connects it to, and its bucket and bin sort rules are about
    // its focal and its listed node types.
    if (
      stage.type === 'DyadCensus' ||
      stage.type === 'TieStrengthCensus' ||
      stage.type === 'OneToManyDyadCensus'
    ) {
      const edgeTypes = protocol.codebook.edge ?? {};
      const nodeTypeDefinitions = protocol.codebook.node ?? {};
      stage.prompts.forEach((prompt, promptIndex) => {
        const promptPath = ['stages', stageIndex, 'prompts', promptIndex];
        if ('nodeTypes' in prompt) {
          prompt.nodeTypes.forEach((type, typeIndex) => {
            if (Object.hasOwn(nodeTypeDefinitions, type)) return;
            ctx.addIssue({
              code: 'custom' as const,
              message: `Node type "${type}" is not defined in the codebook. Remove it from the node types of this prompt.`,
              path: [...promptPath, 'nodeTypes', typeIndex],
            });
          });
          for (const { value, index } of repeatedValues(prompt.nodeTypes)) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `Node type "${entityTypeName(protocol.codebook, 'node', value)}" is listed more than once.`,
              path: [...promptPath, 'nodeTypes', index],
            });
          }
        }
        const edgeType = prompt.createEdge;
        if (!Object.hasOwn(edgeTypes, edgeType)) return;
        const edgeTypeName = edgeTypes[edgeType]?.name ?? edgeType;
        if ('nodeTypes' in prompt) {
          const nodeTypes = prompt.nodeTypes.filter((type) =>
            Object.hasOwn(nodeTypeDefinitions, type),
          );
          if (
            nodeTypes.length === 0 ||
            edgeTypeAllowsAnyPair(protocol.codebook, edgeType, nodeTypes)
          ) {
            return;
          }
          const [onlyNodeType] = nodeTypes;
          const cannotConnect =
            new Set(nodeTypes).size === 1 && onlyNodeType !== undefined
              ? `cannot connect two nodes of type "${entityTypeName(protocol.codebook, 'node', onlyNodeType)}"`
              : 'cannot connect any two of the node types of this prompt';
          ctx.addIssue({
            code: 'custom' as const,
            message: `Edge type "${edgeTypeName}" ${cannotConnect}. Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "${edgeTypeName}".`,
            path: [...promptPath, 'createEdge'],
          });
          return;
        }
        const { focalTypes, listedTypes } = prompt;
        const focalRole = prompt.focalRole ?? 'source';
        if (
          prompt.focalRole === 'target' &&
          !isDirectedEdgeType(protocol.codebook, edgeType)
        ) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Edge type "${edgeTypeName}" is undirected, so its edges have no target and the focal node cannot be the target. Remove the focal role from this prompt, or make edge type "${edgeTypeName}" directed.`,
            path: [...promptPath, 'focalRole'],
          });
        }
        const definedFocalTypes = focalTypes.filter((type) =>
          Object.hasOwn(nodeTypeDefinitions, type),
        );
        const definedListedTypes = listedTypes.filter((type) =>
          Object.hasOwn(nodeTypeDefinitions, type),
        );
        const hasPair = oneToManyPromptHasPair({
          codebook: protocol.codebook,
          edgeType,
          focalTypes: definedFocalTypes,
          listedTypes: definedListedTypes,
          focalRole,
        });
        if (
          !hasPair &&
          definedFocalTypes.length > 0 &&
          definedListedTypes.length > 0
        ) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Edge type "${edgeTypeName}" cannot connect a node of any of the focal node types to a node of any of the listed node types. Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "${edgeTypeName}".`,
            path: [...promptPath, 'createEdge'],
          });
        }
        for (const issue of findOneToManyTypeProblems({
          codebook: protocol.codebook,
          edgeType,
          edgeTypeName,
          focalTypes,
          listedTypes,
          focalRole,
          // A prompt whose edge type connects nothing is refused above, and
          // every type would repeat it.
          judgeConnections: hasPair,
          promptPath,
        })) {
          ctx.addIssue({ code: 'custom' as const, ...issue });
        }
        const sortedTypes = [
          {
            rulesKey: 'bucketSortOrder',
            types: focalTypes,
            notAmong: 'is not one of the focal node types of this prompt',
          },
          {
            rulesKey: 'binSortOrder',
            types: listedTypes,
            notAmong: 'is not one of the listed node types of this prompt',
          },
        ] as const;
        for (const { rulesKey, types, notAmong } of sortedTypes) {
          for (const issue of findNodeTypeSortingProblems({
            nodeTypeNames: protocol.codebook.node ?? {},
            nodeTypes: types,
            rules: prompt[rulesKey],
            rulesPath: [...promptPath, rulesKey],
            notAmong,
          })) {
            ctx.addIssue({ code: 'custom' as const, ...issue });
          }
        }
      });
    }

    // 3e. NameGeneratorQuickAdd: quickAdd must reference an existing text
    // variable on the subject node type.
    if (
      stage.type === 'NameGeneratorQuickAdd' &&
      'quickAdd' in stage &&
      stage.quickAdd &&
      stageSubject
    ) {
      const variable = getVariablesForSubject(protocol.codebook, stageSubject)[
        stage.quickAdd
      ];
      if (variable && variable.type !== 'text') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The attribute "${variable.name}" that quick add stores names in must be a text attribute, but is ${attributeOfType(variable.type)}.`,
          path: ['stages', stageIndex, 'quickAdd'],
        });
      }
    }

    // 3e.ii. NameGeneratorRoster: dataSource must reference a manifest entry
    // of type 'network' (reject 'existing', missing ids, non-network types).
    if (stage.type === 'NameGeneratorRoster' && 'dataSource' in stage) {
      const asset = protocol.assetManifest?.[stage.dataSource];
      if (!asset) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            "The roster of this stage is not one of the protocol's resources. Choose another data file.",
          path: ['stages', stageIndex, 'dataSource'],
        });
      } else if (asset.type !== 'network') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The roster of this stage must be a network data file, but "${asset.name}" is not one. Choose another data file.`,
          path: ['stages', stageIndex, 'dataSource'],
        });
      }
    }

    // 3e.iii. Geospatial: token/dataSource map assets must resolve to manifest
    // entries of the correct type, and the prompt variable must be 'location'.
    if (stage.type === 'Geospatial' && 'mapOptions' in stage) {
      const checkMapAsset = (
        assetId: string,
        allowedTypes: string[],
        field: 'tokenAssetId' | 'dataSourceAssetId',
      ) => {
        const asset = protocol.assetManifest?.[assetId];
        if (!asset) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The ${MAP_RESOURCE_NAMES[field]} of this stage is not one of the protocol's resources. Choose another resource.`,
            path: ['stages', stageIndex, 'mapOptions', field],
          });
        } else if (!allowedTypes.includes(asset.type)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The ${MAP_RESOURCE_NAMES[field]} of this stage must be ${field === 'tokenAssetId' ? 'an API key' : 'a GeoJSON or network data file'}, but "${asset.name}" is not. Choose another resource.`,
            path: ['stages', stageIndex, 'mapOptions', field],
          });
        }
      };

      checkMapAsset(stage.mapOptions.tokenAssetId, ['apikey'], 'tokenAssetId');
      checkMapAsset(
        stage.mapOptions.dataSourceAssetId,
        ['geojson', 'network'],
        'dataSourceAssetId',
      );

      if (stageSubject) {
        stage.prompts.forEach((prompt, promptIndex) => {
          if (
            'variable' in prompt &&
            prompt.variable &&
            variableExists(protocol.codebook, stageSubject, prompt.variable)
          ) {
            const variable = getVariablesForSubject(
              protocol.codebook,
              stageSubject,
            )[prompt.variable];
            if (variable && variable.type !== 'location') {
              ctx.addIssue({
                code: 'custom' as const,
                message: `Prompt ${promptIndex + 1} stores the answer in the attribute "${variable.name}", which must be a location attribute, but is ${attributeOfType(variable.type)}.`,
                path: [
                  'stages',
                  stageIndex,
                  'prompts',
                  promptIndex,
                  'variable',
                ],
              });
            }
          }
        });
      }
    }

    // 3e.iii.c. NarrativePedigree: sourceStageId must reference a FamilyPedigree
    // stage; disease attributes must resolve on the source node type. (Two
    // diseases whose labels read the same are refused only of a protocol
    // handed over: `labelCollisionIssues`.)
    if (stage.type === 'NarrativePedigree') {
      const sourceStageIndex = protocol.stages.findIndex(
        (s) => s.id === stage.sourceStageId,
      );
      const sourceStage = protocol.stages[sourceStageIndex];

      if (!sourceStage) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'This stage shows the family tree of a Family Pedigree stage that is not in the protocol. Choose another Family Pedigree stage.',
          path: ['stages', stageIndex, 'sourceStageId'],
        });
      } else if (sourceStage.type !== 'FamilyPedigree') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `This stage must show the family tree of a Family Pedigree stage, but the stage that it shows is ${stageNameFor(sourceStage.type)}.`,
          path: ['stages', stageIndex, 'sourceStageId'],
        });
      } else {
        // The narrative shows the family the participant drew, so a source
        // that runs later has drawn nothing yet when the narrative opens.
        if (sourceStageIndex > stageIndex) {
          ctx.addIssue({
            code: 'custom' as const,
            message:
              'This stage must show the family tree of a Family Pedigree stage that comes before it.',
            path: ['stages', stageIndex, 'sourceStageId'],
          });
        }
        // sourceStage is confirmed FamilyPedigree — resolve each disease
        // attribute on its people, the stage's subject node type. These are
        // typically the boolean attributes its nomination prompts set. A
        // source that lists no single type is reported at its own subject.
        const sourceNodeType = getSingleStageNodeType(sourceStage);
        if (sourceNodeType !== undefined) {
          const sourceVariables = getVariablesForSubject(protocol.codebook, {
            entity: 'node',
            type: sourceNodeType,
          });

          stage.diseases.forEach((disease, diseaseIndex) => {
            const sourceVariable = sourceVariables[disease.attribute];
            if (!sourceVariable) {
              ctx.addIssue({
                code: 'custom' as const,
                message: `Disease ${diseaseIndex + 1} uses an attribute that the people in the family tree do not have. Choose another attribute.`,
                path: [
                  'stages',
                  stageIndex,
                  'diseases',
                  diseaseIndex,
                  'attribute',
                ],
              });
            } else if (sourceVariable.type !== 'boolean') {
              // The genetics engine's affection predicate is a strict boolean
              // `=== true`; a non-boolean attribute would silently yield an empty
              // affected set (a clinically blank pedigree).
              ctx.addIssue({
                code: 'custom' as const,
                message: `Disease ${diseaseIndex + 1} uses the attribute "${sourceVariable.name}", which must be a Boolean attribute (affected or not affected), but is ${attributeOfType(sourceVariable.type)}.`,
                path: [
                  'stages',
                  stageIndex,
                  'diseases',
                  diseaseIndex,
                  'attribute',
                ],
              });
            }
          });
        }
      }
    }

    // 3e.iv. Bin stages: the prompt variable must match the bin type.
    if (
      (stage.type === 'OrdinalBin' || stage.type === 'CategoricalBin') &&
      stageSubject
    ) {
      const expectedType =
        stage.type === 'OrdinalBin' ? 'ordinal' : 'categorical';
      stage.prompts.forEach((prompt, promptIndex) => {
        if (
          'variable' in prompt &&
          prompt.variable &&
          variableExists(protocol.codebook, stageSubject, prompt.variable)
        ) {
          const variable = getVariablesForSubject(
            protocol.codebook,
            stageSubject,
          )[prompt.variable];
          if (variable && variable.type !== expectedType) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `Prompt ${promptIndex + 1} sorts nodes by the attribute "${variable.name}", which must be ${expectedType === 'ordinal' ? 'an ordinal' : 'a categorical'} attribute, but is ${attributeOfType(variable.type)}.`,
              path: ['stages', stageIndex, 'prompts', promptIndex, 'variable'],
            });
          } else if (
            stage.type === 'CategoricalBin' &&
            variable &&
            'options' in variable
          ) {
            const binCount =
              (variable.options?.length ?? 0) +
              ('otherVariable' in prompt && prompt.otherVariable ? 1 : 0);
            if (binCount > CATEGORICAL_BIN_MAX_BINS) {
              ctx.addIssue({
                code: 'custom' as const,
                message: `Prompt ${promptIndex + 1} would show ${binCount} bins for the options of the attribute "${variable.name}", but at most ${CATEGORICAL_BIN_MAX_BINS} bins fit on the screen. The bin for other answers counts towards this limit when it is turned on.`,
                path: [
                  'stages',
                  stageIndex,
                  'prompts',
                  promptIndex,
                  'variable',
                ],
              });
            }
          }
        }
      });
    }

    // Filter rules validation (comprehensive)
    if ('filter' in stage && stage.filter?.rules) {
      // A stage NODE/EDGE filter cannot use ego rules (degenerate at
      // runtime); ego rules remain valid in skip logic and in the filters
      // of side panels that list the interview's own network.
      validateFilterRules(
        stage.filter.rules,
        protocol.codebook,
        ['stages', stageIndex, 'filter', 'rules'],
        (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        { allowEgoRules: false, allowLayoutRules: true },
      );
    }

    // 3g.i.b. Narrative presets[].filter rules — a preset's filter narrows
    // the nodes and edges the preset shows, as a stage filter does.
    if (stage.type === 'Narrative') {
      stage.presets.forEach((preset, presetIndex) => {
        if (preset.filter?.rules) {
          validateFilterRules(
            preset.filter.rules,
            protocol.codebook,
            ['stages', stageIndex, 'presets', presetIndex, 'filter', 'rules'],
            (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
            { allowEgoRules: false, allowLayoutRules: true },
          );
        }
      });
    }

    // 3g.ii. skipLogic.filter rules — operator/value and ego-attribute
    // validation (ego rules allowed here, unlike a stage node/edge filter).
    if (stage.skipLogic?.filter?.rules) {
      validateFilterRules(
        stage.skipLogic.filter.rules,
        protocol.codebook,
        ['stages', stageIndex, 'skipLogic', 'filter', 'rules'],
        (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        { allowEgoRules: true, allowLayoutRules: true },
      );
    }

    // 3g.iii. panels[].filter rules — same validation per panel. A panel
    // that lists the interview's network can test the participant, who is
    // there while it is shown; one that lists the rows of a data file has
    // no participant to test.
    if ('panels' in stage && stage.panels) {
      stage.panels.forEach((panel, panelIndex) => {
        if (panel.filter?.rules) {
          validateFilterRules(
            panel.filter.rules,
            protocol.codebook,
            ['stages', stageIndex, 'panels', panelIndex, 'filter', 'rules'],
            (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
            {
              allowEgoRules: panel.dataSource === 'existing',
              egoRuleRefusal:
                'A side panel that lists the rows of a data file cannot filter them by a rule about the participant. Remove this rule.',
              allowLayoutRules: true,
            },
          );
        }
      });
    }
  });

  // Validate node shape mappings
  if (protocol.codebook.node) {
    const discreteEligibleTypes = new Set([
      'categorical',
      'ordinal',
      'boolean',
    ]);
    const breakpointEligibleTypes = new Set(['number', 'scalar']);

    for (const [nodeType, nodeDef] of Object.entries(
      protocol.codebook.node,
    ) as [string, NodeDefinition][]) {
      const shapePath = ['codebook', 'node', nodeType, 'shape'];
      const shapeReferences: [NodeShapeReference, (string | number)[]][] = [
        [nodeDef.shape.default, [...shapePath, 'default']],
      ];
      const mapping = nodeDef.shape.dynamic;
      if (mapping?.type === 'discrete') {
        mapping.map.forEach((entry, index) => {
          shapeReferences.push([
            entry.shape,
            [...shapePath, 'dynamic', 'map', index, 'shape'],
          ]);
        });
      } else if (mapping?.type === 'breakpoints') {
        mapping.thresholds.forEach((threshold, index) => {
          shapeReferences.push([
            threshold.shape,
            [...shapePath, 'dynamic', 'thresholds', index, 'shape'],
          ]);
        });
      }
      for (const [reference, path] of shapeReferences) {
        if (!isCustomShapeReference(reference)) continue;
        const shapeId = getCustomShapeId(reference);
        if (
          !nodeDef.customShapes ||
          !Object.hasOwn(nodeDef.customShapes, shapeId)
        ) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The node type "${nodeDef.name}" uses a custom shape that it does not have. Choose another shape.`,
            path,
          });
        }
      }

      for (const [shapeId, customShape] of Object.entries(
        nodeDef.customShapes ?? {},
      )) {
        const assetPath = [
          'codebook',
          'node',
          nodeType,
          'customShapes',
          shapeId,
          'asset',
        ];
        const asset = protocol.assetManifest?.[customShape.asset];
        if (!asset) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The custom shape "${customShape.name}" uses an image that is not one of the protocol's resources. Choose another image.`,
            path: assetPath,
          });
        } else if (asset.type !== 'image') {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The custom shape "${customShape.name}" must use an image, but "${asset.name}" is not an image. Choose another image.`,
            path: assetPath,
          });
        }
      }

      if (nodeDef.shape?.dynamic) {
        const { dynamic } = nodeDef.shape;
        const basePath = ['codebook', 'node', nodeType, 'shape', 'dynamic'];

        const variable = nodeDef.variables?.[dynamic.variable];
        if (variable) {
          if (
            dynamic.type === 'discrete' &&
            !discreteEligibleTypes.has(variable.type)
          ) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `A shape for each value needs a categorical, ordinal or Boolean attribute, but "${variable.name}" is ${attributeOfType(variable.type)}.`,
              path: [...basePath, 'type'],
            });
          }
          if (
            dynamic.type === 'breakpoints' &&
            !breakpointEligibleTypes.has(variable.type)
          ) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `A shape for each range of values needs a number or scalar attribute, but "${variable.name}" is ${attributeOfType(variable.type)}.`,
              path: [...basePath, 'type'],
            });
          }
        }
      }
    }
  }
});

export const ProtocolSchemaV9 = ProtocolSchema;
export type ProtocolSchemaV9 = z.infer<typeof ProtocolSchema>;

export default ProtocolSchema;
