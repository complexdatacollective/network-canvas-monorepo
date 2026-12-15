import {
  type DynamicValueArgument,
  type DynamicValueArguments,
  dynamicValueCaseKeysIn,
  dynamicValueNamesIn,
  MISSING_CASE,
} from '../../localization/dynamicValueMessages.ts';
import {
  type MessageNode,
  messageStructure,
  printMessageStructure,
} from '../../localization/messageStructure.ts';
import type { StageSubject } from './common/subjects.ts';
import { CONDITION_ROLES, type ConditionRole } from './conditions.ts';
import {
  type ContextualBinding,
  contextualArgument,
  CONTEXTUAL_VALUES,
} from './contextual-values.ts';
import {
  BOOLEAN_CASES,
  type DynamicValueRole,
  INTRINSIC_DYNAMIC_VALUES,
  type IntrinsicDynamicValue,
  optionCaseKey,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  TRUE_CASE,
  FALSE_CASE,
} from './dynamic-value-names.ts';
import {
  describeFunction,
  FUNCTION_DEFINITIONS,
  FUNCTION_RESULT_TYPES,
  functionInputs,
  functionReadsDynamicAttribute,
  type Functions,
  type FunctionUse,
  FunctionUseSchema,
  type FunctionValueType,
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
 * - `codebookDefinition`, the text of a codebook entity type's definitions:
 *   a node type's own Label and any entity type's dynamic attributes, shown
 *   wherever text shows them. They read only their own entity (its
 *   attributes, Label, dynamic attributes, conditions and functions) and
 *   today's date, so that they never depend on the stage and an exporter
 *   can evaluate them. They sit on no stage, so
 *   `codebookDefinitionValueContext` gives what they can show rather than
 *   `dynamicValueRolesAt`;
 * - `interfaceText`, the interface text that a protocol rewords (Back,
 *   Continue, the validation messages, the Narrative Pedigree's key), which
 *   no stage owns: it is shown outside stages too, so it can show only the
 *   interview attributes and the contextual values of its own wording
 *   (`interfaceTextValueContext`).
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
  type AttributeDynamicValueRole,
  DYNAMIC_VALUE_ROLES,
  type DynamicValueName,
  type DynamicValueRole,
  dynamicValueNameFor,
  FALSE_CASE,
  INTRINSIC_DYNAMIC_VALUES,
  type IntrinsicDynamicValue,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  type LabelledDynamicValueRole,
  optionCaseKey,
  optionIdFromCaseKey,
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
  const rewrite = (nodes: readonly MessageNode[]): MessageNode[] =>
    nodes.map((node): MessageNode => {
      if (node.kind === 'argument') {
        const renamed = renameName?.(node.name);
        if (renamed === undefined || renamed === node.name) return node;
        changed = true;
        return { kind: 'argument', name: renamed };
      }
      if (node.kind !== 'switch') return node;
      const renamed = renameName?.(node.argument) ?? node.argument;
      if (renamed !== node.argument) changed = true;
      return {
        ...node,
        argument: renamed,
        versions: node.versions.map((version) => {
          const key =
            node.type === 'select' &&
            version.key !== MISSING_CASE &&
            version.key !== 'other'
              ? (renameCaseKey?.(node.argument, version.key) ?? version.key)
              : version.key;
          if (key !== version.key) changed = true;
          return { key, nodes: rewrite(version.nodes) };
        }),
      };
    });
  const nodes = rewrite(structure.nodes);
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
  // A codebook definition is about its own entity alone, on whichever stage
  // shows it (`codebookDefinitionValueContext`).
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
 * The roles at a site whose node may be the participant, so the conditions
 * of text there can ask whether it is (the rule "is the participant"): the
 * node that a Family Pedigree's person form describes, which is the
 * participant when the panel is about them. This is the only place where the
 * rule is available: no other site, and no codebook text, has a node that may
 * be the participant. Architect's editor, the validation of a stage's
 * conditions and the validation of the text that uses them all read it.
 */
export const dynamicValueParticipantRolesAt = (
  stage: DynamicValueStage,
  site: DynamicValueSite,
  form: DynamicValueForm | undefined,
): ReadonlySet<DynamicValueRole> =>
  new Set<DynamicValueRole>(
    stage.type === 'FamilyPedigree' &&
      site === 'formField' &&
      form?.entity === 'node' &&
      form.isStageSubject
      ? ['node']
      : [],
  );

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
  return `${attribute} is a Boolean attribute without labels for both of its answers. Add a label for yes and for no to ${attribute}, or give the wording a different version for each answer.`;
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
 * attribute's name, "today’s date", "a logic block"), and never by the name
 * the message uses for it, its id or a case key. A name that does not parse
 * is the only one quoted, because nothing else identifies it.
 */
export type DynamicValueStatus =
  | Readonly<{ status: 'available'; argument: DynamicValueArgument }>
  | Readonly<{ status: 'unavailable' | 'unknown'; problem: string }>;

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
   * The roles among `roles` whose node may be the participant
   * (`dynamicValueParticipantRolesAt`); absent, none is.
   */
  participantRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * The roles among `roles` whose node can be of any of several node types
   * (`dynamicValueLabelOnlyRolesAt`), so text shows only its Label; absent,
   * none is.
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * Set for the definitions of a codebook entity type
   * (`codebookDefinitionValueContext`): the entity that they are about.
   */
  codebookEntity?: 'node' | 'edge' | 'ego';
  /**
   * The values the interview knows that the text can show; absent, every one
   * (`INTRINSIC_DYNAMIC_VALUES`).
   */
  intrinsics?: ReadonlySet<IntrinsicDynamicValue>;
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
   * The dynamic attributes of each role's entity type, by id, other than its
   * Label (a codebook entity type's `dynamicAttributes`), or undefined where
   * the role names no codebook entity type. Absent, no role has any.
   */
  dynamicAttributesFor?: (
    role: DynamicValueRole,
  ) => Readonly<Record<string, Readonly<{ name: string }>>> | undefined;
  /**
   * The codebook type of each role's entity (a node or an edge type's id),
   * or undefined where the role names none.
   */
  entityTypeOf?: (role: DynamicValueRole) => string | undefined;
  /**
   * The conditions declared beside the text, by id, each with the role its
   * node and edge rules are asked of (absent for one that has none), the
   * ids of the functions that its function rules compare (absent for one
   * that has none), which say themselves which node they are read on, and
   * whether it asks whether the node is the participant.
   * Absent where none are declared.
   */
  conditions?: ReadonlyMap<
    string,
    Readonly<{
      about?: DynamicValueRole | undefined;
      functions?: readonly string[] | undefined;
      /**
       * Set for a condition with a rule that asks whether the node is the
       * participant (`ParticipantRule`): text can use it only where
       * `participantRoles` contains its `about`.
       */
      asksParticipant?: true | undefined;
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
  ego: 'the participant',
  node: 'the node this stage is about',
  edge: 'the edge this stage is about',
  dyadSource: 'the first node of the pair',
  dyadTarget: 'the second node of the pair',
  focal: 'the node being asked about',
  edgeFrom: 'the first node of the edge',
  edgeTo: 'the second node of the edge',
};

/** The entity that a codebook definition is about, as a researcher knows it. */
const CODEBOOK_ENTITY_NAMES: Readonly<
  Record<NonNullable<DynamicValueSiteContext['codebookEntity']>, string>
> = {
  node: 'the node that it is about',
  edge: 'the edge that it is about',
  ego: 'the participant',
};

/**
 * A role as a researcher knows it on a stage. Codebook text has no stage, so
 * it names roles through `roleName`.
 */
export const stageRoleName = (role: DynamicValueRole): string =>
  ROLE_NAMES[role];

/**
 * Whether `role` is not the entity that the codebook text of `context` is
 * about. Codebook text shows only its own entity's values, so a value of any
 * other role is refused for that reason, and never named by a stage's role.
 */
const foreignToCodebook = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): boolean =>
  context.codebookEntity !== undefined && role !== context.codebookEntity;

/**
 * What the definitions of a codebook entity type can show, as the end of
 * "… can show only the values of": they describe only their own entity.
 */
export const CODEBOOK_OWN_ENTITY: Readonly<
  Record<NonNullable<DynamicValueSiteContext['codebookEntity']>, string>
> = {
  node: 'the node that this node type’s Label and dynamic attributes describe',
  edge: 'the edge that this edge type’s dynamic attributes describe',
  ego: 'the participant',
};

/** Why codebook text cannot use a value of another entity. */
const codebookReason = (
  entity: NonNullable<DynamicValueSiteContext['codebookEntity']>,
): string =>
  `this wording can show only the values of ${CODEBOOK_OWN_ENTITY[entity]}`;

/**
 * A role as a researcher knows it, at a site. Codebook text names its own
 * entity as the one that it is about, and any other entity without the
 * stage roles that it never has.
 */
const roleName = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): string => {
  if (context.codebookEntity !== undefined) {
    if (role === context.codebookEntity) {
      return CODEBOOK_ENTITY_NAMES[context.codebookEntity];
    }
    if (role === 'ego') return 'the participant';
    return role === 'edge' ? 'another edge' : 'another node';
  }
  return ROLE_NAMES[role];
};

/** The values the interview knows, as a researcher knows them. */
const INTRINSIC_NAMES: Readonly<Record<IntrinsicDynamicValue, string>> = {
  now: 'today’s date',
  protocolName: 'the protocol’s name',
  interviewLanguage: 'the interview’s language',
  interviewId: 'the interview’s ID',
};

/** The binding of a contextual value's name at a site, read as an own property. */
const contextualEntryOf = (context: DynamicValueSiteContext, name: string) =>
  context.contextual !== undefined && Object.hasOwn(context.contextual, name)
    ? context.contextual[name]
    : undefined;

/** A use of a function, by its own id, read as an own property. */
const functionOf = (
  context: DynamicValueSiteContext,
  id: string,
): FunctionUse | undefined =>
  context.functions !== undefined && Object.hasOwn(context.functions, id)
    ? context.functions[id]
    : undefined;

/**
 * A dynamic attribute of a role's entity type, by its id, read as an own
 * property.
 */
const roleDynamicAttributeOf = (
  context: DynamicValueSiteContext,
  role: DynamicValueRole,
  id: string,
): Readonly<{ name: string }> | undefined => {
  const definitions = context.dynamicAttributesFor?.(role);
  return definitions !== undefined && Object.hasOwn(definitions, id)
    ? definitions[id]
    : undefined;
};

/**
 * A variable of a role, read as an own property: Schema 9 keys every
 * variable by a UUID, and no name may find `Object.prototype`'s.
 */
const variableOf = (
  context: DynamicValueSiteContext,
  role: DynamicValueRole,
  variableId: string,
): DynamicValueVariable | undefined => {
  const variables = context.variablesFor(role);
  return variables !== undefined && Object.hasOwn(variables, variableId)
    ? variables[variableId]
    : undefined;
};

/**
 * What a researcher knows a value by: the name of the attribute or dynamic
 * attribute and whose it is, the label of a node, logic (a condition,
 * inline or in a logic block), the function, the interview attribute, or
 * today's date. An attribute that is not in the codebook is "an attribute".
 */
const describeValue = (
  parsed: ParsedDynamicValuePath,
  context: DynamicValueSiteContext,
): string => {
  switch (parsed.kind) {
    case 'intrinsic':
      return INTRINSIC_NAMES[parsed.name];
    case 'contextual': {
      const entry = contextualEntryOf(context, parsed.name);
      return entry === undefined
        ? `"${parsed.name}"`
        : CONTEXTUAL_VALUES[entry.value].description;
    }
    case 'label':
      return `the label of ${roleName(parsed.role, context)}`;
    case 'condition':
      return 'logic';
    case 'function': {
      const use = functionOf(context, parsed.id);
      return use === undefined ? 'a function' : describeFunction(use);
    }
    case 'dynamicAttribute': {
      const name = roleDynamicAttributeOf(
        context,
        parsed.role,
        parsed.id,
      )?.name;
      return name === undefined
        ? `a dynamic attribute of ${roleName(parsed.role, context)}`
        : `the "${name}" dynamic attribute of ${roleName(parsed.role, context)}`;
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
  'only a categorical, ordinal or Boolean attribute can have a different version for each answer';

/**
 * Why rules about `about` cannot choose a version where the wording does not
 * refer to it, as the end of "has logic …".
 */
const rulesAboutProblem = (
  about: DynamicValueRole,
  context: DynamicValueSiteContext,
): string =>
  context.codebookEntity !== undefined && foreignToCodebook(about, context)
    ? `whose rules are about ${roleName(about, context)}, but ${codebookReason(context.codebookEntity)}`
    : `whose rules are about ${roleName(about, context)}, which this wording does not refer to`;

/**
 * How a researcher knows the case a wrong key stands for, as the end of
 * "chooses between versions by …, but one of its versions is …".
 */
const wrongCaseProblem = (
  description: string,
  wrong: string,
): Readonly<{ status: 'unknown'; problem: string }> => ({
  status: 'unknown',
  problem: `chooses between versions by ${description}, but one of its versions is ${wrong}`,
});

/**
 * Why a value of `role` cannot be used where the wording is not about it:
 * codebook text shows only its own entity's values, and a stage's text only
 * those of the entities that it refers to.
 */
const roleUnavailable = (
  description: string,
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): DynamicValueStatus => ({
  status: 'unavailable',
  problem:
    context.codebookEntity !== undefined && foreignToCodebook(role, context)
      ? `cannot use ${description}, because ${codebookReason(context.codebookEntity)}`
      : `cannot use ${description}, because the wording does not refer to ${
          role === 'ego'
            ? 'the participant'
            : role === 'edge'
              ? 'that edge'
              : 'that node'
        }`,
});

/**
 * The type of the value that `parsed` names at a site, in the codebook's
 * vocabulary of types (`VariableType`), or undefined when it names nothing
 * there: an attribute's own type; text for a Label and a dynamic attribute;
 * a contextual value's type, where the site binds its name;
 * a function's result (`FUNCTION_DEFINITIONS`); an interview attribute's
 * type (`now` is a date, the others text); Boolean for logic. Every check of
 * whether a value fits where it is used (a function's parameter, a menu of
 * values of one type) asks this.
 */
export const dynamicValueTypeOf = (
  parsed: ParsedDynamicValuePath,
  context: DynamicValueSiteContext,
): VariableType | undefined => {
  switch (parsed.kind) {
    case 'intrinsic':
      return INTRINSIC_DYNAMIC_VALUES[parsed.name].type;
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
      return roleDynamicAttributeOf(context, parsed.role, parsed.id) ===
        undefined
        ? undefined
        : 'text';
    case 'attribute':
    default:
      return variableOf(context, parsed.role, parsed.variableId)?.type;
  }
};

/** A value type, as the end of "… but that is not …". */
const VALUE_TYPE_NAMES: Readonly<Record<FunctionValueType, string>> = {
  text: 'text',
  number: 'a number',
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
      return context.codebookEntity !== undefined &&
        foreignToCodebook(use.about, context)
        ? `is about ${roleName(use.about, context)}, but ${codebookReason(context.codebookEntity)}`
        : `is about ${roleName(use.about, context)}, which this wording does not refer to`;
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
      if (read !== undefined && type !== undefined && type !== input.values) {
        return `takes ${describeValue(read, context)}, but that is not ${VALUE_TYPE_NAMES[input.values]}`;
      }
    }
  }
  return undefined;
};

/**
 * The problem of a value of a node that can be of any of several node types
 * (`labelOnlyRoles`): only its Label, which every node type has, can be shown.
 */
const labelOnlyUnavailable = (
  description: string,
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): DynamicValueStatus => ({
  status: 'unavailable',
  problem: `cannot use ${description}, because this prompt asks about several node types, so only the label of ${roleName(role, context)} can be shown`,
});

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
      problem: `cannot use ${name === undefined ? 'a value' : `"${name}"`}: it does not refer to an attribute, a node’s label, a dynamic attribute, a function, a condition, an interview attribute or today’s date`,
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
          problem: `chooses between versions by each value of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
        }
      : undefined;
  };
  if (parsed.kind === 'intrinsic') {
    if (
      context.intrinsics !== undefined &&
      !context.intrinsics.has(parsed.name)
    ) {
      return {
        status: 'unavailable',
        problem:
          context.codebookEntity === undefined
            ? `cannot use ${description} in this wording`
            : `cannot use ${description}: a dynamic attribute, including the Label, cannot show an interview attribute`,
      };
    }
    const problem = withoutCases();
    if (problem !== undefined) return problem;
    return {
      status: 'available',
      argument: {
        description,
        cases: [],
        numeric: false,
        optional: INTRINSIC_DYNAMIC_VALUES[parsed.name].optional,
      },
    };
  }
  if (parsed.kind === 'contextual') {
    const entry = contextualEntryOf(context, parsed.name);
    if (entry === undefined) {
      return {
        status: 'unknown',
        problem:
          context.contextual === undefined
            ? `cannot use "${parsed.name}": it does not refer to an attribute, a node’s label, a dynamic attribute, a function, a condition, an interview attribute or today’s date`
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
        problem: 'has logic whose rules no longer exist',
      };
    }
    if (condition.about !== undefined && !context.roles.has(condition.about)) {
      return {
        status: 'unavailable',
        problem: `has logic ${rulesAboutProblem(condition.about, context)}`,
      };
    }
    // Whether a node is the participant is known only where the node that
    // the rules are about may be the participant: the person form of a
    // Family Pedigree stage (`dynamicValueParticipantRolesAt`).
    if (
      condition.asksParticipant === true &&
      (condition.about === undefined ||
        context.participantRoles?.has(condition.about) !== true)
    ) {
      return {
        status: 'unavailable',
        problem:
          'has logic whose rules ask whether the node is the participant, which is known only in the fields of a Family Pedigree stage’s person form',
      };
    }
    for (const functionId of condition.functions ?? []) {
      const problem = functionReadProblem(functionId, context);
      if (problem !== undefined) {
        return {
          status: 'unavailable',
          problem: `has logic whose rules use a function that ${problem}`,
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
          'It chooses which version of the wording is shown. Give the wording a version for when its rules are met and a version for when they are not.',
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
    const numeric = FUNCTION_RESULT_TYPES[use.function] === 'number';
    // A function whose result is text may find no answer. A number is always
    // there, unless the node that it is about may have nothing on screen.
    // (Node number and Number of nodes, the functions whose result is a
    // number, read no other value.)
    const absent =
      'about' in use && (context.absentRoles?.has(use.about) ?? false);
    // Logic cannot choose by a Label or a dynamic attribute, nor by a
    // function of one: the interview works out a node's Label from the
    // answers that a form's logic shows, so the form's logic cannot read it
    // first.
    const readsWording =
      context.functions !== undefined &&
      functionReadsDynamicAttribute(parsed.id, context.functions);
    return {
      status: 'available',
      argument: {
        description,
        cases: [],
        numeric,
        optional: !numeric || absent,
        ...(readsWording && {
          unchoosable: `This wording chooses between versions by ${description}, but that function reads a Label or a dynamic attribute, so it cannot choose which version is shown.`,
        }),
      },
    };
  }
  if (parsed.kind === 'dynamicAttribute') {
    if (!context.roles.has(parsed.role)) {
      return roleUnavailable(description, parsed.role, context);
    }
    if (context.labelOnlyRoles?.has(parsed.role) === true) {
      return labelOnlyUnavailable(description, parsed.role, context);
    }
    if (roleDynamicAttributeOf(context, parsed.role, parsed.id) === undefined) {
      return {
        status: 'unknown',
        problem: 'refers to a dynamic attribute that no longer exists',
      };
    }
    const problem = withoutCases();
    if (problem !== undefined) return problem;
    // Its definition reads only its own entity, which is on screen, so it can
    // be read wherever its entity can. A version may show nothing.
    return {
      status: 'available',
      argument: { description, cases: [], numeric: false, optional: true },
    };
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
  const cases = givenCases(caseKeysOfVariable(variable), caseKeys);
  if ('wrong' in cases) {
    if (variable.type === 'boolean') {
      return wrongCaseProblem(description, 'neither for yes nor for no');
    }
    if (CASED_VARIABLE_TYPES.has(variable.type)) {
      return wrongCaseProblem(
        description,
        'for an option that no longer exists',
      );
    }
    return {
      status: 'unknown',
      problem: `chooses between versions by each answer of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
    };
  }
  const unshowable = dynamicValueUnshowableReason(variable);
  return {
    status: 'available',
    argument: {
      description,
      cases: cases.cases,
      numeric: NUMERIC_VARIABLE_TYPES.has(variable.type),
      optional: true,
      ...(cases.exhaustive && { exhaustive: true }),
      ...(variable.type === 'categorical' && { multiple: true }),
      ...(unshowable !== undefined && { unshowable }),
    },
  };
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The entry `key` of the record `value`, read as an own property. */
const entryOf = (value: unknown, key: string | undefined): unknown =>
  isRecord(value) && key !== undefined && Object.hasOwn(value, key)
    ? value[key]
    : undefined;

/** An entity type's variables, read leniently: each with a string `type`. */
const variablesIn = (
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

/** An entity type's dynamic attributes, read leniently: each with a name. */
const namedDefinitionsIn = (
  definition: unknown,
): Readonly<Record<string, Readonly<{ name: string }>>> => {
  const dynamicAttributes = entryOf(definition, 'dynamicAttributes');
  if (!isRecord(dynamicAttributes)) return {};
  return Object.fromEntries(
    Object.entries(dynamicAttributes).flatMap(([id, dynamicAttribute]) => {
      const name = entryOf(dynamicAttribute, 'name');
      return typeof name === 'string' ? [[id, { name }]] : [];
    }),
  );
};

/**
 * The conditions that a stage or a codebook entity type declares, read
 * leniently, as a site sees them: by id, with the role each one's node and
 * edge rules are about (left out where it is not a role that a condition may
 * name, which `ConditionSchema` reports), the functions that its function
 * rules compare, and whether one of its rules asks whether the node is the
 * participant. Undefined when the owner declares none.
 */
export const conditionsContextOf = (
  conditions: unknown,
): DynamicValueSiteContext['conditions'] => {
  if (!isRecord(conditions)) return undefined;
  return new Map(
    Object.entries(conditions).map(([id, condition]) => {
      const about = entryOf(condition, 'about');
      const rules = entryOf(condition, 'rules');
      const ruleList: unknown[] = Array.isArray(rules) ? rules : [];
      const functions = ruleList.flatMap((rule: unknown) => {
        const functionId = entryOf(entryOf(rule, 'options'), 'function');
        return entryOf(rule, 'type') === 'function' &&
          typeof functionId === 'string'
          ? [functionId]
          : [];
      });
      const asksParticipant = ruleList.some(
        (rule) => entryOf(rule, 'type') === 'participant',
      );
      return [
        id,
        {
          ...(typeof about === 'string' && isConditionRole(about) && { about }),
          ...(functions.length > 0 && { functions }),
          ...(asksParticipant && { asksParticipant: true as const }),
        },
      ];
    }),
  );
};

const isConditionRole = (value: string): value is ConditionRole =>
  CONDITION_ROLES.some((role) => role === value);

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
 * What the definitions of a codebook entity type can show: a node type's
 * Label and any entity type's dynamic attributes (`entity`, and `type` for a
 * node or an edge type). They are about the entity itself, by the role of
 * its kind (`node`, `edge`, `ego`): its attributes, its Label and other
 * dynamic attributes, and its own conditions and functions; and of what the
 * interview knows, today's date only. They read no other entity and nothing
 * about the interview, so they never depend on the stage that shows them,
 * and an exporter can evaluate them. They never ask whether the node is the
 * participant: only the fields of a Family Pedigree stage's person form can
 * (`dynamicValueParticipantRolesAt`), and the Family Pedigree labels the
 * participant's node itself.
 * Validation and Architect's palette both build their answers from this, as
 * they do for a stage's text from `dynamicValueContextFor`.
 *
 * A node type's Label and dynamic attributes may show its encrypted
 * attributes: the interview decrypts them for display, as it does wherever a
 * node is labelled (design §7.10). Everywhere else, text cannot show an
 * encrypted attribute.
 */
export const codebookDefinitionValueContext = ({
  codebook,
  entity,
  type,
}: Readonly<{
  codebook: unknown;
  entity: 'node' | 'edge' | 'ego';
  /** The node or edge type; not read for the participant. */
  type?: string;
}>): DynamicValueSiteContext => {
  const definition =
    entity === 'ego'
      ? entryOf(codebook, 'ego')
      : entryOf(entryOf(codebook, entity), type);
  const declared = variablesIn(definition);
  const variables =
    entity === 'node'
      ? Object.fromEntries(
          Object.entries(declared).map(([id, variable]) => [
            id,
            { ...variable, encrypted: false },
          ]),
        )
      : declared;
  const dynamicAttributes = namedDefinitionsIn(definition);
  const functions = functionsContextOf(entryOf(definition, 'functions'));
  return {
    roles: new Set<DynamicValueRole>([entity]),
    participantRoles: new Set<DynamicValueRole>(),
    codebookEntity: entity,
    intrinsics: new Set<IntrinsicDynamicValue>(['now']),
    conditions: conditionsContextOf(entryOf(definition, 'conditions')),
    ...(functions === undefined ? {} : { functions }),
    dynamicAttributesFor: (role) =>
      role === entity ? dynamicAttributes : undefined,
    entityTypeOf: (role) =>
      role === entity && entity !== 'ego' ? type : undefined,
    variablesFor: (role) => (role === entity ? variables : undefined),
  };
};

/**
 * What interface text can show (the `interfaceText` site): the interview
 * attributes and the contextual values of its own wording (`binding`), and
 * nothing about anybody. No stage owns it, so it has no conditions and no
 * functions, and it is shown outside stages too.
 */
export const interfaceTextValueContext = (
  binding: ContextualBinding | undefined,
): DynamicValueSiteContext => ({
  roles: new Set<DynamicValueRole>(),
  participantRoles: new Set<DynamicValueRole>(),
  ...(binding === undefined ? {} : { contextual: binding }),
  variablesFor: () => undefined,
});
