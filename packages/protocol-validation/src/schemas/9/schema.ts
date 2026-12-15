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
import {
  type ConditionRole,
  type Conditions,
  isEdgeCountRule,
} from './conditions.ts';
import { findDynamicValueProblems } from './dynamic-value-validation.ts';
import {
  LAYOUT_RULE_OPERATORS,
  OperatorsByVariableType,
  TypeLevelOperators,
} from './filters/index.ts';
import { findNodeLabelProblems } from './node-label.ts';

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
 * meaning as a node/edge filter (it is silently dropped at runtime).
 *
 * `readsInterview` is false for an external-data panel, whose rules read the
 * researcher's own rows. Those rows are never encrypted, so a rule there may
 * compare an encrypted attribute's values.
 *
 * `allowLayoutRules` is false for a node type's label conditions. Deleting a
 * layout looks for the rules naming it in stages only, and schema 8 had no
 * label conditions that a migrated layout rule could be in.
 */
const validateFilterRules = (
  rules: FilterRule[],
  codebook: Codebook,
  basePath: (string | number)[],
  addIssue: IssueReporter,
  {
    allowEgoRules,
    readsInterview,
    allowLayoutRules,
  }: {
    allowEgoRules: boolean;
    readsInterview: boolean;
    allowLayoutRules: boolean;
  },
) => {
  rules.forEach((rule, ruleIndex) => {
    const rulePath = [...basePath, ruleIndex];

    // An ego rule inside a node/edge filter is degenerate.
    if (rule.type === 'ego' && !allowEgoRules) {
      addIssue({
        message:
          'Ego rules are not valid inside a stage node/edge filter; use a node or edge rule.',
        path: [...rulePath, 'type'],
      });
      return;
    }

    const hasAttribute = 'attribute' in rule.options && rule.options.attribute;

    // A type-level ego rule (no attribute) is degenerate: the ego entity always
    // exists, so EXISTS/NOT_EXISTS against it has no meaning.
    if (rule.type === 'ego' && !hasAttribute) {
      addIssue({
        message:
          'An ego rule must reference an attribute; a type-level ego rule (no attribute) is not valid.',
        path: [...rulePath, 'options', 'attribute'],
      });
      return;
    }

    // Check entity exists
    if (!filterRuleEntityExists(rule, codebook)) {
      addIssue({
        message:
          rule.type === 'ego'
            ? 'Entity type "Ego" is not defined in codebook'
            : `Rule option type "${rule.options.type}" is not defined in codebook`,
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
            'A condition in the label of a node type cannot check a layout. Only the rules of a stage can check where a node is placed.',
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
        message: `"${rule.options.attribute}" is not a valid attribute ID`,
        path: [...rulePath, 'options', 'attribute'],
      });
    }

    // An encrypted answer is stored as ciphertext that only the participant's
    // passphrase opens. Rules are evaluated without it, so a rule comparing
    // one would compare the ciphertext, and could reveal the answer through
    // what it skips or lists. Whether it was answered at all survives
    // encryption: an answer is encrypted into another string, and an
    // unanswered attribute is stored as no value.
    const variable =
      readsInterview && hasAttribute
        ? getFilterRuleVariable(rule, codebook)
        : undefined;
    if (
      variable?.encrypted &&
      !TypeLevelOperators.safeParse(rule.options.operator).success
    ) {
      addIssue({
        message: `Attribute "${variable.name}" is encrypted, so a rule can only check whether it is answered (${TypeLevelOperators.options.join(' or ')}): rules are checked without the participant's passphrase, so they cannot compare its answers.`,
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
            message: `Operator "${rule.options.operator}" is not valid for attribute type "${variableType}". Valid operators: ${validOperators.join(', ')}`,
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
 * Checks the rules of `conditions`, which sit at `basePath`, against the
 * codebook and the entity (`subject`) their node and edge rules are asked
 * of. A node rule is about a node of the subject's type; an edge rule asks
 * about that node's edges, or, where the subject is an edge, about that
 * edge itself; a rule that counts edges needs a node to count for.
 */
const validateConditions = (
  conditions: Conditions | undefined,
  basePath: (string | number)[],
  codebook: Codebook,
  subject:
    | { entity: 'node'; types: readonly string[] }
    | { entity: 'edge'; type: string }
    | undefined,
  {
    allowEgoRules,
    allowLayoutRules,
  }: { allowEgoRules: boolean; allowLayoutRules: boolean },
  addIssue: IssueReporter,
) => {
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
          ? 'This condition is about an edge, but the string that contains it does not refer to an edge.'
          : 'This condition is about a node, but the string that contains it does not refer to a node.',
        path: [...conditionPath, 'about'],
      });
      continue;
    }
    condition.rules.forEach((rule, ruleIndex) => {
      const rulePath = [...rulesPath, ruleIndex];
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
            message: `Rule option type "${edgeType}" is not defined in codebook`,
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
            'This rule is asked of the entity that the string refers to, so it must name that entity’s type.',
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
        { allowEgoRules, readsInterview: true, allowLayoutRules },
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
      message: `Form field attribute "${fieldVariable}" of type "${variable.type}" cannot be rendered as a form field.`,
      path,
    });
  } else if (!('component' in variable) || variable.component === undefined) {
    addIssue({
      message: `Form field attribute "${fieldVariable}" must define a component (input control) to be rendered as a form field.`,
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
          message: `NetworkComposer field for "${variable.name}" renders it with the "Boolean" control, but its codebook options are empty — the control has no choice to offer.`,
          path,
        });
      }
      return;
    }
    if (allowedComponents.length === 0) {
      addIssue({
        message: `NetworkComposer field attribute "${variable.name}" of type "${variable.type}" cannot be rendered as a form field.`,
        path,
      });
      return;
    }
    addIssue({
      message: `NetworkComposer field for "${variable.name}" uses the "${field.component}" input control, which cannot render a ${variable.type} attribute. Valid controls: ${allowedComponents.join(', ')}.`,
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
        message: `NetworkComposer field overrides for "${anchorName}" make its validation contradictory: ${contradiction.message}`,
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
        message: `NetworkComposer field overrides on this form make validation contradictory: ${contradiction.message}`,
        path: fieldsPath,
      });
      continue;
    }
    const causeName =
      codebookVariables[causeField.variable]?.name ?? causeField.variable;
    addIssue({
      message: `NetworkComposer field overrides for "${causeName}" propagate through its validation rules and make its linked attributes contradictory: ${contradiction.message}`,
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
      message: `Form field for "${fieldName}" renders its codebook component with contradictory validation: ${contradiction.message}`,
      path: [...fieldsPath, fieldIndex, 'variable'],
    });
  }
};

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
      message: 'This string must have at least one translation.',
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
          message: `This string has a translation for "${locale}", which is not one of the protocol's languages.`,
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

  // The values each stage's text shows: bound, available where shown, and
  // guarded where they can be missing. Each language is checked on its own.
  for (const problem of findDynamicValueProblems(
    { codebook: protocol.codebook, stages: protocol.stages },
    localizedStrings,
  )) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The values each node type's label shows, checked as a stage's text is.
  for (const problem of findNodeLabelProblems(protocol, localizedStrings)) {
    ctx.addIssue({ code: 'custom' as const, ...problem });
  }

  // The rules of the conditions text chooses its wording by: a node type
  // label's are asked of a node of that type and never of the participant
  // (a label is drawn on every stage); a stage's are asked of its subject
  // and of the participant.
  const reportIssue: IssueReporter = (issue) =>
    ctx.addIssue({ code: 'custom' as const, ...issue });
  for (const [nodeType, definition] of Object.entries(
    protocol.codebook.node ?? {},
  )) {
    validateConditions(
      definition.dynamicLabel?.conditions,
      ['codebook', 'node', nodeType, 'dynamicLabel', 'conditions'],
      protocol.codebook,
      { entity: 'node', types: [nodeType] },
      { allowEgoRules: false, allowLayoutRules: false },
      reportIssue,
    );
  }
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
      subject,
      { allowEgoRules: true, allowLayoutRules: true },
      reportIssue,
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
          message: `Skip destination stage "${skipDestination.stageId}" does not exist.`,
          path: ['stages', stageIndex, 'skipLogic', 'destination', 'stageId'],
        });
      } else if (destinationIndex <= stageIndex) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Skip destination stage "${skipDestination.stageId}" must come after the stage that references it.`,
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
          message: 'Stage subject is not defined in the codebook',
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
          message: `Canvas background image "${imageAssetId}" does not reference an asset in the manifest.`,
          path: ['stages', stageIndex, 'background', 'image'],
        });
      } else if (asset.type !== 'image') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Canvas background image "${imageAssetId}" must reference an 'image' asset, but is of type "${asset.type}".`,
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
              message: `"${prompt.createEdge}" definition for createEdge not found in codebook["edge"]`,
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
          message: `quickAdd attribute "${stage.quickAdd}" must be of type "text", but is "${variable.type}".`,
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
          message: `Roster dataSource "${stage.dataSource}" does not reference an asset in the manifest.`,
          path: ['stages', stageIndex, 'dataSource'],
        });
      } else if (asset.type !== 'network') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Roster dataSource "${stage.dataSource}" must reference a 'network' asset, but is of type "${asset.type}".`,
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
            message: `Geospatial ${field} "${assetId}" does not reference an asset in the manifest.`,
            path: ['stages', stageIndex, 'mapOptions', field],
          });
        } else if (!allowedTypes.includes(asset.type)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Geospatial ${field} "${assetId}" must reference an asset of type ${allowedTypes.map((t) => `'${t}'`).join(' or ')}, but is of type "${asset.type}".`,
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
                message: `Geospatial prompt attribute "${prompt.variable}" must be of type "location", but is "${variable.type}".`,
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
          message: `NarrativePedigree sourceStageId "${stage.sourceStageId}" does not reference an existing stage.`,
          path: ['stages', stageIndex, 'sourceStageId'],
        });
      } else if (sourceStage.type !== 'FamilyPedigree') {
        ctx.addIssue({
          code: 'custom' as const,
          message: `NarrativePedigree sourceStageId "${stage.sourceStageId}" must reference a FamilyPedigree stage, but references a "${sourceStage.type}" stage.`,
          path: ['stages', stageIndex, 'sourceStageId'],
        });
      } else {
        // The narrative shows the family the participant drew, so a source
        // that runs later has drawn nothing yet when the narrative opens.
        if (sourceStageIndex > stageIndex) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `NarrativePedigree sourceStageId "${stage.sourceStageId}" must reference a FamilyPedigree stage that comes before it.`,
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
                message: `NarrativePedigree disease attribute "${disease.attribute}" does not exist on source node type "${sourceNodeType}".`,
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
                message: `NarrativePedigree disease attribute "${disease.attribute}" must be a boolean attribute (affected/not affected), but is "${sourceVariable.type}".`,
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
              message: `${stage.type} prompt attribute "${prompt.variable}" must be of type "${expectedType}", but is "${variable.type}".`,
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
                message: `CategoricalBin prompt draws ${binCount} bins, but the interface supports at most ${CATEGORICAL_BIN_MAX_BINS}. The "other" bin counts towards the limit when otherVariable is set.`,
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
      // runtime); ego rules remain valid in skipLogic/panel/query filters.
      validateFilterRules(
        stage.filter.rules,
        protocol.codebook,
        ['stages', stageIndex, 'filter', 'rules'],
        (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
        { allowEgoRules: false, readsInterview: true, allowLayoutRules: true },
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
            {
              allowEgoRules: false,
              readsInterview: true,
              allowLayoutRules: true,
            },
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
        { allowEgoRules: true, readsInterview: true, allowLayoutRules: true },
      );
    }

    // 3g.iii. panels[].filter rules — same validation per panel.
    if ('panels' in stage && stage.panels) {
      stage.panels.forEach((panel, panelIndex) => {
        if (panel.filter?.rules) {
          validateFilterRules(
            panel.filter.rules,
            protocol.codebook,
            ['stages', stageIndex, 'panels', panelIndex, 'filter', 'rules'],
            (issue) => ctx.addIssue({ code: 'custom' as const, ...issue }),
            {
              allowEgoRules: true,
              readsInterview: panel.dataSource === 'existing',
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
            message: `Shape "${reference}" refers to a custom shape "${shapeId}" that node type "${nodeDef.name}" does not define`,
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
            message: `Custom shape "${customShape.name}" uses the image "${customShape.asset}", which is not an asset in the manifest.`,
            path: assetPath,
          });
        } else if (asset.type !== 'image') {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Custom shape "${customShape.name}" must use an 'image' asset, but "${customShape.asset}" is of type "${asset.type}".`,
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
              message: `Discrete shape mapping requires a categorical, ordinal, or boolean attribute, but "${dynamic.variable}" is of type "${variable.type}"`,
              path: [...basePath, 'type'],
            });
          }
          if (
            dynamic.type === 'breakpoints' &&
            !breakpointEligibleTypes.has(variable.type)
          ) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `Breakpoint shape mapping requires a number or scalar attribute, but "${dynamic.variable}" is of type "${variable.type}"`,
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
