import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import {
  type DynamicValueArgument,
  type DynamicValueArguments,
  dynamicValueCaseKeysIn,
  dynamicValueNamesIn,
  MISSING_CASE,
} from '../../localization/dynamicValueMessages.ts';
import {
  flatMapMessageNodes,
  messageStructure,
  printMessageStructure,
} from '../../localization/messageStructure.ts';
import type { StageSubject } from './common/subjects.ts';
import {
  contextualNamesInRules,
  functionIdsInRules,
  isConditionRole,
} from './conditions.ts';
import {
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
  definitionContextualAttributes,
  DEFINITION_REFUSAL_REASONS,
  definitionContextualRefusal,
} from './contextual-attributes.ts';
import {
  type ContextualBinding,
  contextualArgument,
  CONTEXTUAL_VALUES,
} from './contextual-values.ts';
import {
  isDynamicAttributeType,
  type DynamicAttributeType,
} from './dynamic-attributes.ts';
import {
  BOOLEAN_CASES,
  type DynamicValueRole,
  optionCaseKey,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  TRUE_CASE,
  FALSE_CASE,
} from './dynamic-value-names.ts';
import {
  describeFunction,
  FUNCTION_DEFINITIONS,
  functionInputs,
  type Functions,
  type FunctionKind,
  type FunctionUse,
  FunctionUseSchema,
  type FunctionValueType,
  valueTypeFits,
} from './functions.ts';
import { placesByTapping } from './stage-wording/bins.ts';
import type { VariableType } from './variables/types.ts';
import { isSameOptionValue } from './variables/variable.ts';

/**
 * Where a participant-facing text that may show dynamic values sits, which
 * decides what it can show (see `dynamicValueRolesAt`):
 * - `stageText`, text about the stage as a whole (an introduction, a panel
 *   heading, an Information screen): the participant and the interview;
 * - `prompt`, a stage's question, shown while its interface is on one active
 *   entity where it has one (the pair a Dyad Census asks about, the focal
 *   node of a one-to-many census, the node a Geospatial stage is placing,
 *   the node a bin stage in select mode is placing);
 * - `formField`, a form field's caption, shown while the form describes one
 *   entity: a node or edge form's fields, and the question a Categorical Bin
 *   asks about the node just put in its "other" bin;
 * - `codebookDefinition`, a node type's Label, shown wherever a node of the
 *   type is. It reads only its own node (its attributes and dynamic
 *   attributes), the interview's dynamic attributes, the contextual attributes
 *   that an export can work out, and the node type's conditions and functions, so that it never depends on the stage and an
 *   exporter can evaluate it. It sits on no stage, so `labelValueContext`
 *   gives what it can show rather than `dynamicValueRolesAt`;
 * - `interfaceText`, the interface text that a protocol rewords (Back,
 *   Continue, the validation messages, the Narrative Pedigree's key), which
 *   no stage owns: it is shown outside stages too, so it can show only the
 *   interview's contextual attributes and dynamic attributes, and the
 *   contextual values of its own wording (`interfaceTextValueContext`).
 *
 * Built-in wording at a site may also show the contextual values that its
 * binding gives it (`DynamicValueSiteContext.contextual`).
 *
 * Text at any site can also choose its wording by a condition: a set of
 * rules asked of what the text can show there (see `conditions.ts`).
 */
export type DynamicValueSite =
  | 'stageText'
  | 'prompt'
  | 'formField'
  | 'codebookDefinition'
  | 'interfaceText';

export {
  attributeIdNamed,
  type AttributeDynamicValueRole,
  DYNAMIC_VALUE_ROLES,
  type DynamicValueName,
  type DynamicValueRole,
  dynamicValueNameFor,
  FALSE_CASE,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  type LabelledDynamicValueRole,
  optionCaseKey,
  optionIdFromCaseKey,
  ownDynamicAttributeName,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  TRUE_CASE,
} from './dynamic-value-names.ts';

/** One name a message uses, with what it stands for and the cases it gives. */
export type DynamicValueReference = Readonly<{
  name: string;
  /** Undefined when the name stands for nothing text can show. */
  parsed: ParsedDynamicValuePath | undefined;
  /**
   * The case keys the message gives a version for in its selects on the
   * name, besides `missing` and `other`: option case keys, or `true` and
   * `false`.
   */
  caseKeys: readonly string[];
}>;

/**
 * Every name `message` uses, shown or chosen by, with what each stands for
 * and the case keys it gives. A message that does not parse uses none.
 */
export const dynamicValueReferencesIn = (
  message: string,
): readonly DynamicValueReference[] => {
  const caseKeys = dynamicValueCaseKeysIn(message);
  return dynamicValueNamesIn(message).map((name) => ({
    name,
    parsed: parseDynamicValueName(name),
    caseKeys: caseKeys.get(name) ?? [],
  }));
};

/**
 * `message` with names and case keys replaced: `name` gives the new name
 * for a name, and `caseKey` the new key for a case key of a select on a
 * name (given its name before any renaming); each leaves what it returns
 * undefined for as it is. A message that does not parse, or in which
 * nothing changes, is returned as it was.
 */
export const rewriteDynamicValueReferences = (
  message: string,
  {
    name: renameName,
    caseKey: renameCaseKey,
  }: {
    name?: (name: string) => string | undefined;
    caseKey?: (name: string, key: string) => string | undefined;
  },
): string => {
  if (!message.includes('{')) return message;
  const structure = messageStructure(message);
  if (!('nodes' in structure)) return message;
  let changed = false;
  const nodes = flatMapMessageNodes(structure.nodes, (node) => {
    if (node.kind === 'argument') {
      const name = renameName?.(node.name) ?? node.name;
      if (name !== node.name) changed = true;
      return [{ ...node, name }];
    }
    if (node.kind !== 'switch') return [node];
    const argument = renameName?.(node.argument) ?? node.argument;
    if (argument !== node.argument) changed = true;
    const versions = node.versions.map((version) => {
      const key =
        node.type === 'select' &&
        version.key !== MISSING_CASE &&
        version.key !== 'other'
          ? (renameCaseKey?.(node.argument, version.key) ?? version.key)
          : version.key;
      if (key !== version.key) changed = true;
      return { ...version, key };
    });
    return [{ ...node, argument, versions }];
  });
  return changed ? printMessageStructure(nodes) : message;
};

/** Stages whose prompts are shown about two nodes at a time. */
const DYAD_STAGE_TYPES: ReadonlySet<string> = new Set([
  'DyadCensus',
  'TieStrengthCensus',
]);

/** Stages that can place one node at a time, in select mode. */
const BIN_STAGE_TYPES: ReadonlySet<string> = new Set([
  'CategoricalBin',
  'OrdinalBin',
]);

/**
 * What of a stage decides which values its text can show: its type and, for
 * a bin stage, its behaviours (raw protocol data, so read loosely).
 */
export type DynamicValueStage = Readonly<{
  type: string;
  behaviours?: unknown;
}>;

/**
 * Whether a bin stage places one node at a time: in select mode the node
 * being placed is active, and its prompt is shown about it.
 */
const placesOneNodeAtATime = (stage: DynamicValueStage): boolean =>
  BIN_STAGE_TYPES.has(stage.type) && placesByTapping(stage);

/**
 * What a form field's form describes: its entity, and whether that is the
 * stage's own subject. A node form always describes the node its fields are
 * about: the stage's node, or the node a Network Composer node entry adds,
 * whose type the entry names. An edge form describes the edge itself only as
 * the stage's subject: a Network Composer edge type's form describes an edge
 * type of its own, which no stage text can name unambiguously.
 */
export type DynamicValueForm = Readonly<{
  entity: StageSubject['entity'];
  isStageSubject: boolean;
}>;

/**
 * The roles a site can show values of, from the stage it is on and where on
 * it it sits. This is the one table of what is available where: the
 * protocol's validation and Architect's palette both read it.
 *
 * Ego values are available everywhere, because every stage runs inside an
 * interview's network. A stage's prompts add the entities its interface is
 * on while the prompt shows: a Dyad Census's pair, a one-to-many census's
 * focal node, the node a Geospatial stage is placing. A form field adds the
 * node its form describes (the stage's node, or a Network Composer node
 * entry's), the edge its form describes when that is the stage's own
 * subject, and an edge form adds the two nodes its edge joins, by label. An interface that
 * shows many nodes at once exposes none of theirs, except a bin stage in
 * select mode, whose prompt is shown about the one node it is placing.
 */
export const dynamicValueRolesAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
  form: DynamicValueForm | undefined,
): ReadonlySet<DynamicValueRole> => {
  // A node type's Label is about its own node alone, on whichever stage shows
  // it (`labelValueContext`).
  // Interface text is shown outside stages too, so it is about nobody.
  if (site === 'codebookDefinition' || site === 'interfaceText') {
    return new Set<DynamicValueRole>();
  }
  const roles = new Set<DynamicValueRole>(['ego']);
  if (site === 'prompt') {
    if (DYAD_STAGE_TYPES.has(stage.type)) {
      roles.add('dyadSource');
      roles.add('dyadTarget');
    }
    if (stage.type === 'OneToManyDyadCensus') roles.add('focal');
    if (stage.type === 'Geospatial') roles.add('node');
    if (placesOneNodeAtATime(stage)) roles.add('node');
  }
  if (site === 'formField' && form !== undefined) {
    if (form.entity === 'node') roles.add('node');
    if (form.entity === 'edge') {
      if (form.isStageSubject) roles.add('edge');
      roles.add('edgeFrom');
      roles.add('edgeTo');
    }
  }
  return roles;
};

/** The roles of the nodes a census prompt is shown about. */
const CENSUS_NODE_ROLES: readonly DynamicValueRole[] = [
  'dyadSource',
  'dyadTarget',
  'focal',
];

/**
 * The roles at a site whose node can be of several node types, so text there
 * names only its label: the nodes a census prompt is about, when the prompt
 * asks about several node types (`nodeTypeCount`). For a One-to-Many Dyad
 * Census prompt, these are its focal types.
 */
export const dynamicValueLabelOnlyRolesAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
  nodeTypeCount: number,
): ReadonlySet<DynamicValueRole> => {
  if (nodeTypeCount < 2) return new Set<DynamicValueRole>();
  const roles = dynamicValueRolesAt(stage, site, undefined);
  return new Set(CENSUS_NODE_ROLES.filter((role) => roles.has(role)));
};

/**
 * The roles a site can show that may have no entity on screen while its text
 * shows: a bin stage in select mode has no node to place once every node has
 * been placed. Even a node's label can then be missing, so text showing it
 * needs a version for when it is.
 */
export const dynamicValueAbsentRolesAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
): ReadonlySet<DynamicValueRole> =>
  new Set<DynamicValueRole>(
    site === 'prompt' && placesOneNodeAtATime(stage) ? ['node'] : [],
  );

/**
 * Why a site does not offer a role that its stage offers in another setting:
 * a bin stage set to drag and drop places many nodes at once, so its prompt
 * has no single node being placed (design §21.3).
 */
export type DynamicValueWithholding = 'placesByDragging';

/**
 * The roles that a site would show in another setting of its stage, each
 * with the reason it does not show them now. Architect lists them, disabled
 * with the reason, so the researcher learns which setting offers them;
 * nothing else offers or accepts them (design §18).
 */
export const dynamicValueWithheldRolesAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
): ReadonlyMap<DynamicValueRole, DynamicValueWithholding> =>
  new Map<DynamicValueRole, DynamicValueWithholding>(
    site === 'prompt' &&
      BIN_STAGE_TYPES.has(stage.type) &&
      !placesByTapping(stage)
      ? [['node', 'placesByDragging']]
      : [],
  );

/**
 * The role whose node the stage is placing while text at the site shows, if
 * any: the node that a Geospatial stage, or a bin stage set to tap to place,
 * asks its prompt about.
 */
export const dynamicValuePlacedRoleAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
): DynamicValueRole | undefined =>
  site === 'prompt' &&
  (stage.type === 'Geospatial' || placesOneNodeAtATime(stage))
    ? 'node'
    : undefined;

/** Variable types a dynamic value can be. */
export const DYNAMIC_VALUE_VARIABLE_TYPES: ReadonlySet<VariableType> =
  new Set<VariableType>([
    'text',
    'number',
    'scalar',
    'datetime',
    'boolean',
    'ordinal',
    'categorical',
  ]);

/** Variable types whose values text can choose a version by case. */
export const CASED_VARIABLE_TYPES: ReadonlySet<VariableType> =
  new Set<VariableType>(['boolean', 'ordinal', 'categorical']);

/** Variable types whose values text can choose a version by number. */
const NUMERIC_VARIABLE_TYPES: ReadonlySet<VariableType> = new Set<VariableType>(
  ['number', 'scalar'],
);

/** The facts about a variable that decide how a value of it can be used. */
export type DynamicValueVariable = Readonly<{
  type: VariableType;
  name?: string;
  encrypted?: boolean;
  options?: readonly Readonly<{
    id?: unknown;
    value: unknown;
    label?: unknown;
  }>[];
}>;

/**
 * Why text cannot show a value of `variable` as words, or undefined when it
 * can. Text shows an answer by its option's label, and a yes/no attribute
 * need not have any: a Toggle never does, and a Boolean question without
 * labels shows the standard Yes and No, which are in the interface's
 * language rather than the protocol's. Such an attribute needs a label for
 * yes and for no before text shows it, though text may choose its wording by
 * it, which shows no label.
 */
export const dynamicValueUnshowableReason = (
  variable: DynamicValueVariable,
): string | undefined => {
  if (variable.type !== 'boolean') return undefined;
  const labelled = (value: boolean) =>
    variable.options?.some(
      (option) => option.value === value && option.label !== undefined,
    ) ?? false;
  if (labelled(true) && labelled(false)) return undefined;
  const attribute =
    variable.name === undefined
      ? 'the Boolean attribute'
      : `"${variable.name}"`;
  return `${attribute} is a Boolean attribute without labels for both of its answers. Add a label for true and a label for false to ${attribute}, or give the wording a different case for each answer.`;
};

/**
 * The case keys text can give a version for on a value: each option of a
 * categorical or ordinal attribute (`optionCaseKey` of its id), in codebook
 * order, and `true` and `false` for a yes/no attribute. An option without an
 * id is refused by the codebook's own check, and has no key here.
 */
const caseKeysOfVariable = (
  variable: DynamicValueVariable,
): readonly string[] => {
  if (variable.type === 'boolean') return BOOLEAN_CASES;
  if (!CASED_VARIABLE_TYPES.has(variable.type)) return [];
  return (variable.options ?? []).flatMap((option) =>
    typeof option.id === 'string' ? [optionCaseKey(option.id)] : [],
  );
};

/**
 * The case a present value chooses in a select that gives versions for
 * `givenKeys`, or undefined when it chooses none, and so reads `other`:
 * - a Boolean value (a Boolean attribute, or a condition) chooses `true` or
 *   `false`;
 * - an option of a categorical or ordinal attribute chooses its
 *   `optionCaseKey`. A categorical answer can hold several options at once:
 *   it chooses the first of them, in the codebook's order of the options,
 *   that the select gives a version for;
 * - a categorical contextual value, which Network Canvas supplies as the
 *   name of its case, chooses the case of that name.
 *
 * `variable` is the attribute's codebook variable, and is not needed for a
 * Boolean value that is not an attribute.
 */
export const dynamicValueCaseOf = (
  value: unknown,
  variable: Pick<DynamicValueVariable, 'options'> | undefined,
  givenKeys: Iterable<string>,
): string | undefined => {
  const given = new Set(givenKeys);
  if (typeof value === 'boolean') {
    const key = value ? TRUE_CASE : FALSE_CASE;
    return given.has(key) ? key : undefined;
  }
  // A contextual value's case is the string that Network Canvas supplies:
  // only it reaches here without a variable.
  if (variable === undefined && typeof value === 'string') {
    return given.has(value) ? value : undefined;
  }
  const answers: readonly unknown[] = Array.isArray(value) ? value : [value];
  for (const option of variable?.options ?? []) {
    if (typeof option.id !== 'string') continue;
    const key = optionCaseKey(option.id);
    if (
      given.has(key) &&
      answers.some((answer) => isSameOptionValue(answer, option.value))
    ) {
      return key;
    }
  }
  return undefined;
};

/**
 * The cases text gives a value, as the message checker sees them: the keys
 * the text gives, and whether they cover every answer the value can have, in
 * which case its `other` version is never read. Or the first key the text
 * gives that is not one the value has.
 */
const givenCases = (
  allowed: readonly string[],
  caseKeys: readonly string[],
):
  | Readonly<{ cases: string[]; exhaustive: boolean }>
  | Readonly<{ wrong: string }> => {
  const given = new Set(caseKeys);
  const wrong = [...given].find((key) => !allowed.includes(key));
  if (wrong !== undefined) return { wrong };
  const cases = allowed.filter((key) => given.has(key));
  return {
    cases,
    exhaustive: allowed.length > 0 && cases.length === allowed.length,
  };
};

/**
 * A name in a message as one site sees it:
 * - `available`, with its argument for the message checker;
 * - `unavailable`, naming a value that site cannot show;
 * - `unknown`, naming nothing (no such attribute, condition or role), an
 *   attribute of a kind that cannot be shown, or giving a version for a case
 *   the value does not have.
 *
 * `problem` is the rest of a sentence whose subject is the string ("This
 * wording", "This label"). It names the value as a researcher knows it (by the
 * attribute's name, "the protocol’s name"), and never by the name
 * the message uses for it, its id or a case key. A name that does not parse
 * is the only one quoted, because nothing else identifies it.
 */
export type DynamicValueStatus =
  | Readonly<{ status: 'available'; argument: DynamicValueArgument }>
  | Readonly<{ status: 'unavailable' | 'unknown'; problem: string }>;

/**
 * A dynamic attribute, as text that shows it sees it: what it is called, the
 * researcher's note on what it is, where it has one, its type, and the options
 * of a categorical one.
 */
export type DynamicValueDynamicAttribute = Readonly<{
  name: string;
  description?: string;
  type: DynamicAttributeType;
  options?: DynamicValueVariable['options'];
}>;

/** Dynamic attributes, by id. */
type DynamicValueDynamicAttributes = Readonly<
  Record<string, DynamicValueDynamicAttribute>
>;

export type DynamicValueSiteContext = Readonly<{
  roles: ReadonlySet<DynamicValueRole>;
  /**
   * The roles among `roles` that may have nothing on screen while the text
   * shows (`dynamicValueAbsentRolesAt`); absent, every role is on screen.
   */
  absentRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * Roles not among `roles` that the stage offers in another setting, with
   * the reason (`dynamicValueWithheldRolesAt`). Only for Architect to say
   * why; a value of one of them is not available here.
   */
  withheldRoles?: ReadonlyMap<DynamicValueRole, DynamicValueWithholding>;
  /**
   * The role whose node the stage is placing while the text shows
   * (`dynamicValuePlacedRoleAt`), if any.
   */
  placedRole?: DynamicValueRole;
  /**
   * The roles among `roles` whose node can be of any of several node types
   * (`dynamicValueLabelOnlyRolesAt`), so text shows none of its attributes;
   * absent, none is. Every node has a Label and its contextual attributes,
   * whatever its type.
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * Set for a node type's Label (`labelValueContext`): the entity that it is
   * about.
   */
  codebookEntity?: 'node';
  /**
   * The contextual attributes that the text can show, those of a node by each
   * role among `roles` that is one; absent, every one that has a name in text.
   */
  contextualAttributes?: ReadonlySet<ContextualAttribute>;
  /**
   * The node types that the node of each role can be of, in order: the cases
   * that a choice by its node type can have. Absent, no role has any.
   */
  nodeTypesOf?: (role: DynamicValueRole) => readonly string[];
  /**
   * The contextual values that Network Canvas supplies where the text is
   * shown, by the argument name that the text uses for each (the binding of
   * a piece of built-in wording, see `contextual-values.ts`). Absent, the
   * text can use none.
   */
  contextual?: ContextualBinding;
  /**
   * The uses of functions declared beside the text, by id (see
   * `functions.ts`). Absent where none are declared.
   */
  functions?: Functions;
  /**
   * The dynamic attributes of each role's entity type, by id, or undefined
   * where the role names no codebook entity type. Absent, no role has any.
   */
  dynamicAttributesFor?: (
    role: DynamicValueRole,
  ) => DynamicValueDynamicAttributes | undefined;
  /**
   * The dynamic attributes of the interview, by id, which text can show
   * wherever it is written. Absent where the codebook has none.
   */
  interviewDynamicAttributes?: DynamicValueDynamicAttributes;
  /**
   * The codebook type of each role's entity (a node or an edge type's id),
   * or undefined where the role names none.
   */
  entityTypeOf?: (role: DynamicValueRole) => string | undefined;
  /**
   * The conditions declared beside the text, by id, each with the role its
   * node and edge rules are asked of (absent for one that has none), and the
   * ids of the functions that its function rules compare and the names of the
   * contextual attributes that its rules compare (each absent for one that has
   * none), which say themselves which node they are read on. Absent where none
   * are declared.
   */
  conditions?: ReadonlyMap<
    string,
    Readonly<{
      about?: DynamicValueRole | undefined;
      functions?: readonly string[] | undefined;
      contextualAttributes?: readonly string[] | undefined;
    }>
  >;
  /**
   * The variables of each role's entity, or undefined where the role names
   * no codebook entity (a node role on a stage with no node subject).
   */
  variablesFor: (
    role: DynamicValueRole,
  ) => Readonly<Record<string, DynamicValueVariable>> | undefined;
}>;

const ROLE_NAMES: Readonly<Record<DynamicValueRole, string>> = {
  ego: 'the ego',
  node: 'the node this stage is about',
  edge: 'the edge this stage is about',
  dyadSource: 'the first node of the pair',
  dyadTarget: 'the second node of the pair',
  focal: 'the node being asked about',
  edgeFrom: 'the first node of the edge',
  edgeTo: 'the second node of the edge',
};

/**
 * A role as a researcher knows it on a stage. A Label has no stage, so it names
 * roles through `roleName`.
 */
export const stageRoleName = (role: DynamicValueRole): string =>
  ROLE_NAMES[role];

/**
 * Whether `role` is not the node that the Label of `context` is about. A Label
 * shows only its own node's values, so a value of any other role is refused for
 * that reason, and never named by a stage's role.
 */
const foreignToLabel = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): boolean =>
  context.codebookEntity !== undefined && role !== context.codebookEntity;

/** Why a Label cannot use a value of another entity. */
const LABEL_REASON =
  'this wording can show only the values of the node that the label describes and the values of the interview';

/**
 * A role as a researcher knows it, at a site. A Label names its own node as the
 * one that it is about, and any other entity without the stage roles that it
 * never has.
 */
const roleName = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): string => {
  if (context.codebookEntity === undefined) return ROLE_NAMES[role];
  if (role === context.codebookEntity) return 'the node that it is about';
  if (role === 'ego') return 'the ego';
  return role === 'edge' ? 'another edge' : 'another node';
};

/** The binding of a contextual value's name at a site, read as an own property. */
const contextualEntryOf = (context: DynamicValueSiteContext, name: string) =>
  readOwnProperty(context.contextual, name);

/** A use of a function, by its own id, read as an own property. */
const functionOf = (
  context: DynamicValueSiteContext,
  id: string,
): FunctionUse | undefined => readOwnProperty(context.functions, id);

/** The name of a dynamic attribute of someone on screen, or of the interview. */
type DynamicAttributeName = Extract<
  ParsedDynamicValuePath,
  { kind: 'dynamicAttribute' | 'interviewDynamicAttribute' }
>;

/** The dynamic attribute that a name names, read as an own property. */
const dynamicAttributeOf = (
  context: DynamicValueSiteContext,
  parsed: DynamicAttributeName,
): DynamicValueDynamicAttribute | undefined => {
  const definitions =
    parsed.kind === 'interviewDynamicAttribute'
      ? context.interviewDynamicAttributes
      : context.dynamicAttributesFor?.(parsed.role);
  return readOwnProperty(definitions, parsed.id);
};

/**
 * A variable of a role, read as an own property: Schema 9 keys every
 * variable by a UUID, and no name may find `Object.prototype`'s.
 */
const variableOf = (
  context: DynamicValueSiteContext,
  role: DynamicValueRole,
  variableId: string,
): DynamicValueVariable | undefined =>
  readOwnProperty(context.variablesFor(role), variableId);

/**
 * What a researcher knows a value by: the name of the attribute or dynamic
 * attribute and whose it is, the label of a node, conditional text (a
 * condition), the function, or the contextual attribute. An attribute that is
 * not in the codebook is "an attribute".
 */
const describeValue = (
  parsed: ParsedDynamicValuePath,
  context: DynamicValueSiteContext,
): string => {
  switch (parsed.kind) {
    case 'contextualAttribute': {
      const { description } = CONTEXTUAL_ATTRIBUTES[parsed.attribute];
      return 'role' in parsed
        ? `${description} of ${roleName(parsed.role, context)}`
        : description;
    }
    case 'contextual': {
      const entry = contextualEntryOf(context, parsed.name);
      return entry === undefined
        ? `"${parsed.name}"`
        : CONTEXTUAL_VALUES[entry.value].description;
    }
    case 'label':
      return `the label of ${roleName(parsed.role, context)}`;
    case 'condition':
      return 'conditional text';
    case 'function': {
      const use = functionOf(context, parsed.id);
      return use === undefined ? 'a function' : describeFunction(use);
    }
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute': {
      const name = dynamicAttributeOf(context, parsed)?.name;
      const owner =
        parsed.kind === 'dynamicAttribute'
          ? roleName(parsed.role, context)
          : 'the interview';
      return name === undefined
        ? `a dynamic attribute of ${owner}`
        : `the "${name}" dynamic attribute of ${owner}`;
    }
    case 'attribute':
    default: {
      const name = variableOf(context, parsed.role, parsed.variableId)?.name;
      return name === undefined
        ? `an attribute of ${roleName(parsed.role, context)}`
        : `the "${name}" attribute of ${roleName(parsed.role, context)}`;
    }
  }
};

const ANSWERS_ARE_NOT_CASES =
  'only a categorical, ordinal or Boolean attribute can have a different case for each answer';

/** Why a name that stands for nothing that text can show cannot be used. */
const REFERS_TO_NOTHING =
  'it does not refer to an attribute, a node’s label, a dynamic attribute, a function, a set of rules or a contextual attribute';

/**
 * Why rules or a function about `role` cannot be used where the wording does
 * not refer to it, as the end of "… about …".
 */
const aboutProblem = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): string =>
  foreignToLabel(role, context)
    ? `${roleName(role, context)}, but ${LABEL_REASON}`
    : `${roleName(role, context)}, which this wording does not refer to`;

/**
 * How a researcher knows the case a wrong key stands for, as the end of
 * "chooses between cases by …, but one of its cases is …".
 */
const wrongCaseProblem = (
  description: string,
  wrong: string,
): Readonly<{ status: 'unknown'; problem: string }> => ({
  status: 'unknown',
  problem: `chooses between cases by ${description}, but one of its cases is ${wrong}`,
});

/**
 * Why a value of `role` cannot be used where the wording is not about it:
 * a Label shows only its own node's values, and a stage's text only those of
 * the entities that it refers to.
 */
const roleUnavailable = (
  description: string,
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): DynamicValueStatus => ({
  status: 'unavailable',
  problem: foreignToLabel(role, context)
    ? `cannot use ${description}, because ${LABEL_REASON}`
    : `cannot use ${description}, because the wording does not refer to ${
        role === 'ego' ? 'the ego' : role === 'edge' ? 'that edge' : 'that node'
      }`,
});

/**
 * The type of the value that `parsed` names at a site, in the codebook's
 * vocabulary of types (`VariableType`), or undefined when it names nothing
 * there: the own type of an attribute or a dynamic attribute; text for a Label;
 * a contextual value's type, where the site binds its name; a function's result
 * (`FUNCTION_DEFINITIONS`); a contextual attribute's type
 * (`CONTEXTUAL_ATTRIBUTES`); Boolean for a condition. Every check of whether a value fits where it is used (a function's
 * parameter, a menu of values of one type) asks this.
 */
export const dynamicValueTypeOf = (
  parsed: ParsedDynamicValuePath,
  context: DynamicValueSiteContext,
): VariableType | undefined => {
  switch (parsed.kind) {
    case 'contextualAttribute':
      return CONTEXTUAL_ATTRIBUTES[parsed.attribute].type;
    case 'contextual': {
      const entry = contextualEntryOf(context, parsed.name);
      return entry === undefined
        ? undefined
        : CONTEXTUAL_VALUES[entry.value].type;
    }
    case 'label':
      return 'text';
    case 'condition':
      return context.conditions?.has(parsed.conditionId) === true
        ? 'boolean'
        : undefined;
    case 'function': {
      const use = functionOf(context, parsed.id);
      return use === undefined
        ? undefined
        : FUNCTION_DEFINITIONS[use.function].result;
    }
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute':
      return dynamicAttributeOf(context, parsed)?.type;
    case 'attribute':
    default:
      return variableOf(context, parsed.role, parsed.variableId)?.type;
  }
};

/** The type of a function's value, as the end of "… but that is not …". */
export const VALUE_TYPE_NAMES: Readonly<Record<FunctionValueType, string>> = {
  text: 'text',
  number: 'a number',
  datetime: 'a date',
};

/**
 * Why the use of a function `id` cannot be read where the text is shown, as
 * the end of "has a function that …", or undefined when it can: a function,
 * or any function that it reads through its parameters at any depth, about
 * a node that the text does not refer to; or a parameter that reads a value
 * that the text cannot read, or a value of a type that the parameter does
 * not take. A parameter that refers to nothing, and a function that reads
 * itself, are problems of the function's definition, reported there.
 */
const functionReadProblem = (
  id: string,
  context: DynamicValueSiteContext,
): string | undefined => {
  const visited = new Set<string>();
  const pending = [id];
  while (pending.length > 0) {
    const next = pending.shift();
    if (next === undefined || visited.has(next)) continue;
    visited.add(next);
    const use = functionOf(context, next);
    if (use === undefined) continue;
    if ('about' in use && !context.roles.has(use.about)) {
      return `is about ${aboutProblem(use.about, context)}`;
    }
    for (const input of functionInputs(use)) {
      const read = parseDynamicValueName(input.name);
      if (read?.kind === 'function') {
        pending.push(read.id);
        continue;
      }
      const status = dynamicValueStatus(read, context, [], input.name);
      if (status.status === 'unavailable') return status.problem;
      // A contextual value is the one that the wording showing the function
      // binds to the name: wording that binds none cannot read it.
      if (read?.kind === 'contextual' && status.status === 'unknown') {
        return `reads "${read.name}", which is not one of the contextual attributes of this wording`;
      }
      const type =
        read === undefined ? undefined : dynamicValueTypeOf(read, context);
      if (
        read !== undefined &&
        type !== undefined &&
        !valueTypeFits(type, input.values)
      ) {
        return `takes ${describeValue(read, context)}, but that is not ${VALUE_TYPE_NAMES[input.values]}`;
      }
    }
  }
  return undefined;
};

/**
 * The problem of a value of a node that can be of any of several node types
 * (`labelOnlyRoles`): only its Label and its contextual attributes, which every
 * node has, can be shown.
 */
const labelOnlyUnavailable = (
  description: string,
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): DynamicValueStatus => ({
  status: 'unavailable',
  problem: `cannot use ${description}, because this prompt asks about several node types, so none of the attributes of ${roleName(role, context)} can be shown`,
});

/**
 * The functions that always have a result where the node that they are about is
 * on screen. A function that looks for text may find none, and one that
 * calculates with a missing value has no result.
 */
const ALWAYS_PRESENT_FUNCTIONS: ReadonlySet<FunctionKind> =
  new Set<FunctionKind>([
    'nodeNumber',
    'numberOfNodes',
    'numberOfEdges',
    'today',
  ]);

/**
 * How an attribute or a dynamic attribute (`described`) reads at a site, by its
 * type and options. `optional` is whether it can be missing there.
 */
const typedValueStatus = (
  value: DynamicValueVariable,
  described: Readonly<{ description: string; noun: string }>,
  caseKeys: readonly string[],
  facts: Pick<DynamicValueArgument, 'optional' | 'multiple' | 'unshowable'>,
): DynamicValueStatus => {
  const { description, noun } = described;
  const cases = givenCases(caseKeysOfVariable(value), caseKeys);
  if ('wrong' in cases) {
    if (value.type === 'boolean') {
      return wrongCaseProblem(description, 'neither for true nor for false');
    }
    if (CASED_VARIABLE_TYPES.has(value.type)) {
      return wrongCaseProblem(
        description,
        'for an option that no longer exists',
      );
    }
    return {
      status: 'unknown',
      problem: `chooses between cases by each ${noun} of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
    };
  }
  return {
    status: 'available',
    argument: {
      description,
      cases: cases.cases,
      numeric: NUMERIC_VARIABLE_TYPES.has(value.type),
      ...facts,
      ...(cases.exhaustive && { exhaustive: true }),
    },
  };
};

/**
 * How a contextual attribute reads at a site. Every node on screen has a type
 * and a number, also where text can show none of its attributes
 * (`labelOnlyRoles`). A choice by a node's type has a case for each type that the
 * node can be of. A choice by the interview's language has none, because the
 * wording has a translation for each language.
 */
const contextualAttributeStatus = (
  parsed: Extract<ParsedDynamicValuePath, { kind: 'contextualAttribute' }>,
  context: DynamicValueSiteContext,
  caseKeys: readonly string[],
  description: string,
): DynamicValueStatus => {
  const { attribute } = parsed;
  const role = 'role' in parsed ? parsed.role : undefined;
  if (role !== undefined && !context.roles.has(role)) {
    return roleUnavailable(description, role, context);
  }
  if (context.contextualAttributes?.has(attribute) === false) {
    const refusal =
      context.codebookEntity === undefined
        ? undefined
        : definitionContextualRefusal(context.codebookEntity, attribute);
    return {
      status: 'unavailable',
      problem:
        refusal === undefined
          ? `cannot use ${description} in this wording`
          : `cannot use ${description}, ${DEFINITION_REFUSAL_REASONS[refusal]}`,
    };
  }
  const { type, optional } = CONTEXTUAL_ATTRIBUTES[attribute];
  const types =
    attribute === 'nodeType' && role !== undefined
      ? (context.nodeTypesOf?.(role) ?? [])
      : [];
  const cases = givenCases(types.map(optionCaseKey), caseKeys);
  if ('wrong' in cases) {
    if (attribute === 'nodeType') {
      return wrongCaseProblem(
        description,
        'for a node type that the node cannot have',
      );
    }
    return {
      status: 'unknown',
      problem: `chooses between cases by each value of ${description}, but ${
        attribute === 'interviewLanguage'
          ? 'the wording already has a translation for each language'
          : ANSWERS_ARE_NOT_CASES
      }`,
    };
  }
  return {
    status: 'available',
    argument: {
      description,
      cases: cases.cases,
      numeric: type === 'number',
      optional:
        optional ||
        (role !== undefined && (context.absentRoles?.has(role) ?? false)),
      ...(cases.exhaustive && { exhaustive: true }),
    },
  };
};

/**
 * How a name reads at a site (see `DynamicValueStatus`), given what it
 * stands for (`parseDynamicValueName`, undefined when nothing) and the case
 * keys the message gives a version for in its selects on it. `name` is the
 * name itself, quoted only in the problem of a name that does not parse.
 */
export const dynamicValueStatus = (
  parsed: ParsedDynamicValuePath | undefined,
  context: DynamicValueSiteContext,
  caseKeys: readonly string[] = [],
  name?: string,
): DynamicValueStatus => {
  if (parsed === undefined) {
    return {
      status: 'unknown',
      problem: `cannot use ${name === undefined ? 'a value' : `"${name}"`}: ${REFERS_TO_NOTHING}`,
    };
  }
  const description = describeValue(parsed, context);
  // A value with no cases: a select on it gives versions only for when it
  // is missing and when it is not.
  const withoutCases = () => {
    const cases = givenCases([], caseKeys);
    return 'wrong' in cases
      ? {
          status: 'unknown' as const,
          problem: `chooses between cases by each value of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
        }
      : undefined;
  };
  if (parsed.kind === 'contextualAttribute') {
    return contextualAttributeStatus(parsed, context, caseKeys, description);
  }
  if (parsed.kind === 'contextual') {
    const entry = contextualEntryOf(context, parsed.name);
    if (entry === undefined) {
      return {
        status: 'unknown',
        problem:
          context.contextual === undefined
            ? `cannot use "${parsed.name}": ${REFERS_TO_NOTHING}`
            : `cannot use "${parsed.name}": it is not one of the contextual attributes of this wording`,
      };
    }
    const argument = contextualArgument(entry, caseKeys);
    if ('wrong' in argument) {
      return wrongCaseProblem(description, 'for a case that it does not have');
    }
    return { status: 'available', argument };
  }
  if (parsed.kind === 'condition') {
    const condition = context.conditions?.get(parsed.conditionId);
    if (condition === undefined) {
      return {
        status: 'unknown',
        problem: 'has conditional text whose rules no longer exist',
      };
    }
    if (condition.about !== undefined && !context.roles.has(condition.about)) {
      return {
        status: 'unavailable',
        problem: `has conditional text whose rules are about ${aboutProblem(condition.about, context)}`,
      };
    }
    for (const read of condition.contextualAttributes ?? []) {
      const compared = parseDynamicValueName(read);
      // `validateConditions` reports a rule that names anything else.
      if (compared?.kind !== 'contextualAttribute') continue;
      const status = dynamicValueStatus(compared, context, [], read);
      if (status.status !== 'available') {
        return {
          status: 'unavailable',
          problem: `has conditional text whose rules ${status.problem}`,
        };
      }
    }
    for (const functionId of condition.functions ?? []) {
      const problem = functionReadProblem(functionId, context);
      if (problem !== undefined) {
        return {
          status: 'unavailable',
          problem: `has conditional text whose rules use a function that ${problem}`,
        };
      }
    }
    const cases = givenCases(BOOLEAN_CASES, caseKeys);
    if ('wrong' in cases) {
      return wrongCaseProblem(
        description,
        'neither for when its rules are met nor for when they are not',
      );
    }
    return {
      status: 'available',
      argument: {
        description,
        cases: cases.cases,
        numeric: false,
        optional: false,
        ...(cases.exhaustive && { exhaustive: true }),
        unshowable:
          'It chooses which case of the wording is shown. Give the wording a case for when its rules are met and a case for when they are not.',
      },
    };
  }
  if (parsed.kind === 'function') {
    const use = functionOf(context, parsed.id);
    if (use === undefined) {
      return {
        status: 'unknown',
        problem: 'refers to a function that no longer exists',
      };
    }
    const problem = withoutCases();
    if (problem !== undefined) return problem;
    const readProblem = functionReadProblem(parsed.id, context);
    if (readProblem !== undefined) {
      return {
        status: 'unavailable',
        problem: `has a function that ${readProblem}`,
      };
    }
    const absent =
      'about' in use && (context.absentRoles?.has(use.about) ?? false);
    return {
      status: 'available',
      argument: {
        description,
        cases: [],
        numeric: FUNCTION_DEFINITIONS[use.function].result === 'number',
        optional: absent || !ALWAYS_PRESENT_FUNCTIONS.has(use.function),
      },
    };
  }
  if (
    parsed.kind === 'dynamicAttribute' ||
    parsed.kind === 'interviewDynamicAttribute'
  ) {
    const role = 'role' in parsed ? parsed.role : undefined;
    if (role !== undefined && !context.roles.has(role)) {
      return roleUnavailable(description, role, context);
    }
    if (role !== undefined && context.labelOnlyRoles?.has(role) === true) {
      return labelOnlyUnavailable(description, role, context);
    }
    const dynamicAttribute = dynamicAttributeOf(context, parsed);
    if (dynamicAttribute === undefined) {
      return {
        status: 'unknown',
        problem: 'refers to a dynamic attribute that no longer exists',
      };
    }
    // Its definition reads only its own entity and the interview, so it can be
    // read wherever its entity is on screen, also where it comes from an
    // encrypted answer, which the interview decrypts for display. A Boolean
    // always has a value, and a categorical value is one option.
    const isBoolean = dynamicAttribute.type === 'boolean';
    return typedValueStatus(
      dynamicAttribute,
      { description, noun: 'value' },
      caseKeys,
      {
        optional:
          !isBoolean ||
          (role !== undefined && (context.absentRoles?.has(role) ?? false)),
        ...(isBoolean && {
          unshowable:
            'It is a Boolean dynamic attribute, which has no labels for its values. Give the wording a case for when it is true and a case for when it is not.',
        }),
      },
    );
  }
  if (!context.roles.has(parsed.role)) {
    return roleUnavailable(description, parsed.role, context);
  }
  // A node on screen always has a Label, although it may be blank (§7.7),
  // and there may be no node on screen.
  if (parsed.kind === 'label') {
    const problem = withoutCases();
    if (problem !== undefined) return problem;
    return {
      status: 'available',
      argument: {
        description,
        cases: [],
        numeric: false,
        optional: context.absentRoles?.has(parsed.role) ?? false,
      },
    };
  }
  if (context.labelOnlyRoles?.has(parsed.role) === true) {
    return labelOnlyUnavailable(description, parsed.role, context);
  }
  const variable = variableOf(context, parsed.role, parsed.variableId);
  if (variable === undefined) {
    return {
      status: 'unknown',
      problem: 'refers to an attribute that no longer exists',
    };
  }
  if (variable.encrypted === true) {
    return {
      status: 'unknown',
      problem: `cannot use ${description}, because the attribute is encrypted`,
    };
  }
  if (!DYNAMIC_VALUE_VARIABLE_TYPES.has(variable.type)) {
    return {
      status: 'unknown',
      problem: `cannot use ${description}, because a ${variable.type} attribute cannot be shown as words`,
    };
  }
  const unshowable = dynamicValueUnshowableReason(variable);
  return typedValueStatus(variable, { description, noun: 'answer' }, caseKeys, {
    optional: true,
    ...(variable.type === 'categorical' && { multiple: true }),
    ...(unshowable !== undefined && { unshowable }),
  });
};

/**
 * The arguments `message` may use at a site: each name it uses that is
 * available there, with the cases it gives. A name that is not is left out,
 * and the message checker then reports it as a value that does not exist.
 */
export const dynamicValueArgumentsAt = (
  message: string,
  context: DynamicValueSiteContext,
): DynamicValueArguments =>
  Object.fromEntries(
    dynamicValueReferencesIn(message).flatMap(({ name, parsed, caseKeys }) => {
      const status = dynamicValueStatus(parsed, context, caseKeys, name);
      return status.status === 'available' ? [[name, status.argument]] : [];
    }),
  );

/** The entry `key` of the record `value`, read as an own property. */
const entryOf = (value: unknown, key: string | undefined): unknown =>
  isRecord(value) ? readOwnProperty(value, key) : undefined;

/** An entity's variables, read leniently: each with a string `type`. */
export const variablesIn = (
  definition: unknown,
): Readonly<Record<string, DynamicValueVariable>> => {
  const variables = entryOf(definition, 'variables');
  if (!isRecord(variables)) return {};
  return Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) =>
      isRecord(variable) && typeof variable.type === 'string'
        ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the codebook is raw here; only a record with a string `type` is kept, and the rest of a variable is read defensively
          [[id, variable as DynamicValueVariable]]
        : [],
    ),
  );
};

/**
 * The dynamic attributes of a codebook owner, read leniently: each with a name
 * and a type, with its description and its options where it has them.
 */
export const dynamicAttributesIn = (
  definition: unknown,
): DynamicValueDynamicAttributes => {
  const dynamicAttributes = entryOf(definition, 'dynamicAttributes');
  if (!isRecord(dynamicAttributes)) return {};
  return Object.fromEntries(
    Object.entries(dynamicAttributes).flatMap(([id, dynamicAttribute]) => {
      const name = entryOf(dynamicAttribute, 'name');
      const type = entryOf(dynamicAttribute, 'type');
      const description = entryOf(dynamicAttribute, 'description');
      const options = entryOf(dynamicAttribute, 'options');
      if (typeof name !== 'string' || !isDynamicAttributeType(type)) return [];
      return [
        [
          id,
          {
            name,
            type,
            ...(typeof description === 'string' && { description }),
            ...(type === 'categorical' &&
              Array.isArray(options) && {
                options: options
                  .filter(isRecord)
                  .map(({ id: optionId, value, label }) => ({
                    id: optionId,
                    value,
                    label,
                  })),
              }),
          },
        ],
      ];
    }),
  );
};

/** The interview's dynamic attributes, as the field of a site context. */
export const interviewDynamicAttributesOf = (
  codebook: unknown,
): Pick<DynamicValueSiteContext, 'interviewDynamicAttributes'> => {
  const interview = entryOf(codebook, 'interview');
  return interview === undefined
    ? {}
    : { interviewDynamicAttributes: dynamicAttributesIn(interview) };
};

/**
 * The conditions that a stage or a codebook entity type declares, read
 * leniently, as a site sees them: by id, with the role each one's node and
 * edge rules are about (left out where it is not a role that a condition may
 * name, which `ConditionSchema` reports) and the functions and contextual
 * attributes that its rules compare. Undefined when the owner declares none.
 */
export const conditionsContextOf = (
  conditions: unknown,
): DynamicValueSiteContext['conditions'] => {
  if (!isRecord(conditions)) return undefined;
  return new Map(
    Object.entries(conditions).map(([id, condition]) => {
      const about = entryOf(condition, 'about');
      const rules = entryOf(condition, 'rules');
      const functions = functionIdsInRules(rules);
      const contextualAttributes = contextualNamesInRules(rules);
      return [
        id,
        {
          ...(isConditionRole(about) && { about }),
          ...(functions.length > 0 && { functions }),
          ...(contextualAttributes.length > 0 && { contextualAttributes }),
        },
      ];
    }),
  );
};

/**
 * An owner's uses of functions, by id, read leniently: a use that the schema
 * refuses is left out, and reported where it is declared. Undefined when the
 * owner declares none.
 */
export const functionsContextOf = (
  functions: unknown,
): Functions | undefined => {
  if (!isRecord(functions)) return undefined;
  return Object.fromEntries(
    Object.entries(functions).flatMap(([id, use]) => {
      const parsed = FunctionUseSchema.safeParse(use);
      return parsed.success ? [[id, parsed.data]] : [];
    }),
  );
};

/**
 * What the Label of the node type `type` can show: the attributes and dynamic
 * attributes of the node itself, by the role `node`, the interview's dynamic
 * attributes, the contextual attributes that an export can work out
 * (`definitionContextualAttributes`), and the node type's own conditions and
 * functions. It reads no other entity, so it never depends on the stage that
 * shows it, and an exporter can evaluate it. Validation and Architect's
 * palette both build their answers from this, as they do for a stage's text
 * from `dynamicValueContextFor`.
 *
 * A Label may show the encrypted attributes of its node: the interview decrypts
 * them for display, as it does wherever a node is labelled (design §7.10).
 * Everywhere else, text cannot show an encrypted attribute itself.
 */
export const labelValueContext = ({
  codebook,
  type,
}: Readonly<{
  codebook: unknown;
  type: string;
}>): DynamicValueSiteContext => {
  const definition = entryOf(entryOf(codebook, 'node'), type);
  const variables = Object.fromEntries(
    Object.entries(variablesIn(definition)).map(([id, variable]) => [
      id,
      { ...variable, encrypted: false },
    ]),
  );
  const dynamicAttributes = dynamicAttributesIn(definition);
  const functions = functionsContextOf(entryOf(definition, 'functions'));
  return {
    roles: new Set<DynamicValueRole>(['node']),
    codebookEntity: 'node',
    contextualAttributes: definitionContextualAttributes('node'),
    conditions: conditionsContextOf(entryOf(definition, 'conditions')),
    ...(functions === undefined ? {} : { functions }),
    ...interviewDynamicAttributesOf(codebook),
    dynamicAttributesFor: (role) =>
      role === 'node' ? dynamicAttributes : undefined,
    entityTypeOf: (role) => (role === 'node' ? type : undefined),
    variablesFor: (role) => (role === 'node' ? variables : undefined),
  };
};

/**
 * What interface text can show (the `interfaceText` site): the interview's
 * contextual attributes and dynamic attributes (of `codebook`), and the
 * contextual values of its own wording (`binding`), and nothing about anybody.
 * No stage owns it, so it has no conditions and no functions, and it is shown
 * outside stages too.
 */
export const interfaceTextValueContext = (
  binding: ContextualBinding | undefined,
  codebook: unknown,
): DynamicValueSiteContext => ({
  roles: new Set<DynamicValueRole>(),
  ...(binding === undefined ? {} : { contextual: binding }),
  ...interviewDynamicAttributesOf(codebook),
  variablesFor: () => undefined,
});
