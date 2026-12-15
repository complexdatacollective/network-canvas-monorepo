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
 * - `nodeLabel`, the label a node type gives its nodes (the codebook's
 *   `dynamicLabel`), shown on every node of that type wherever the interview
 *   draws one: only that node, by its attributes and the label the interview
 *   would otherwise choose for it. It sits on no stage, so
 *   `nodeLabelValueContext` gives what it can show rather than
 *   `dynamicValueRolesAt`.
 *
 * Text at any site can also choose its wording by a condition: a set of
 * rules asked of what the text can show there (see `conditions.ts`).
 */
export type DynamicValueSite =
  | 'stageText'
  | 'prompt'
  | 'formField'
  | 'nodeLabel';

/**
 * Values the interview itself knows, rather than an attribute of someone in
 * it. Only today's date, for text that anchors a question in time ("since
 * {today}"). Identifiers and protocol metadata (the interview's ID or case
 * ID, its start time, the protocol's name or hash, the stage's ID) are left
 * out on purpose: a participant has no use for them. `optional` marks a value
 * a host may not supply, which text then needs a `missing` version for.
 */
export const INTRINSIC_DYNAMIC_VALUES = {
  now: { type: 'datetime', optional: false },
} as const satisfies Record<string, { type: VariableType; optional: boolean }>;

export type IntrinsicDynamicValue = keyof typeof INTRINSIC_DYNAMIC_VALUES;

const isIntrinsic = (path: string): path is IntrinsicDynamicValue =>
  Object.hasOwn(INTRINSIC_DYNAMIC_VALUES, path);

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
 * The case keys of a yes/no value: a yes/no attribute, a condition, and
 * whether a node is the participant. Text reads `other` for whichever it
 * gives no version.
 */
export const TRUE_CASE = 'true';
export const FALSE_CASE = 'false';

const BOOLEAN_CASES: readonly string[] = [TRUE_CASE, FALSE_CASE];

// Words after a role that name something other than an attribute. Variable
// ids are UUIDs, so no attribute is called either.
const LABEL_WORD = 'label';
const PARTICIPANT_WORD = 'isParticipant';
const CONDITION_WORD = 'condition';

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
 * nothing (`ego_first_name`, `ego_now`, `ego_toString`).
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
 * undefined for a key that names no option (`true`, `false`).
 */
export const optionIdFromCaseKey = (key: string): string | undefined =>
  idFromName(key);

/**
 * What one name in a message stands for:
 * - `intrinsic`, a value the interview knows (`now`);
 * - `label`, the label the interview shows on a node (`node_label`);
 * - `participant`, whether the node a form describes is the participant
 *   (`node_isParticipant`);
 * - `condition`, whether one of the conditions declared beside the text is
 *   met (`condition_<id>`);
 * - `attribute`, an attribute of someone on screen (`ego_<variable id>`).
 */
export type ParsedDynamicValuePath =
  | Readonly<{ kind: 'intrinsic'; name: IntrinsicDynamicValue }>
  | Readonly<{ kind: 'label'; role: LabelledDynamicValueRole }>
  | Readonly<{ kind: 'participant'; role: 'node' }>
  | Readonly<{ kind: 'condition'; conditionId: string }>
  | Readonly<{
      kind: 'attribute';
      role: AttributeDynamicValueRole;
      variableId: string;
    }>;

/**
 * The name text uses for a value. Attributes and conditions are named by
 * their ids, so renaming an attribute changes no message, and each id is
 * prefixed by whose it is: the two nodes of a pair are often of one type, so
 * one attribute can be shown for each.
 * - an attribute: `<role>_<variable id>`, as `ego_3377af3f_3c79_…`;
 * - a node's label: `<role>_label`, as `dyadSource_label`;
 * - whether the node is the participant: `node_isParticipant`;
 * - a condition: `condition_<condition id>`;
 * - today's date: `now`.
 */
export const dynamicValueNameFor = (value: ParsedDynamicValuePath): string => {
  switch (value.kind) {
    case 'intrinsic':
      return value.name;
    case 'label':
      return `${value.role}_${LABEL_WORD}`;
    case 'participant':
      return `${value.role}_${PARTICIPANT_WORD}`;
    case 'condition':
      return `${CONDITION_WORD}_${idAsName(value.conditionId)}`;
    case 'attribute':
    default:
      return `${value.role}_${idAsName(value.variableId)}`;
  }
};

/**
 * What a name in a message stands for (see `dynamicValueNameFor`), or
 * undefined when it stands for nothing text can show.
 */
export const parseDynamicValueName = (
  name: string,
): ParsedDynamicValuePath | undefined => {
  if (isIntrinsic(name)) return { kind: 'intrinsic', name };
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
  if (!isDynamicValueRole(head)) return undefined;
  if (rest === LABEL_WORD) {
    return isLabelledDynamicValueRole(head)
      ? { kind: 'label', role: head }
      : undefined;
  }
  if (rest === PARTICIPANT_WORD) {
    return head === 'node' ? { kind: 'participant', role: head } : undefined;
  }
  const variableId = idFromName(rest);
  return isAttributeDynamicValueRole(head) && variableId !== undefined
    ? { kind: 'attribute', role: head, variableId }
    : undefined;
};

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
  // A node's label is about that node alone, on whichever stage draws it.
  if (site === 'nodeLabel') return new Set<DynamicValueRole>(['node']);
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
 * The roles at a site whose node may be the participant, so text there can
 * choose its wording by whether it is: the node a Family Pedigree's person
 * form describes, which is the participant when the panel is about them.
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
    variable.name === undefined ? 'the yes/no attribute' : `"${variable.name}"`;
  return `${attribute} is a yes/no attribute without labels for both of its answers. Add a label for yes and for no to ${attribute}, or give this string a different wording for each answer.`;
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
 * - a yes/no value (a yes/no attribute, a condition, whether a node is the
 *   participant) chooses `true` or `false`;
 * - an option of a categorical or ordinal attribute chooses its
 *   `optionCaseKey`. A categorical answer can hold several options at once:
 *   it chooses the first of them, in the codebook's order of the options,
 *   that the select gives a version for.
 *
 * `variable` is the attribute's codebook variable, and is not needed for a
 * yes/no value that is no attribute.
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
 * `problem` is the rest of a sentence whose subject is the text ("This
 * text", "This label"). It names the value as a researcher knows it (by the
 * attribute's name, "today’s date", "an If block"), and never by the name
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
   * The roles among `roles` whose node may be the participant
   * (`dynamicValueParticipantRolesAt`); absent, none is.
   */
  participantRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * The roles among `roles` whose node can be of any of several node types
   * (`dynamicValueLabelOnlyRolesAt`), so text shows only its label; absent,
   * none is.
   */
  labelOnlyRoles?: ReadonlySet<DynamicValueRole>;
  /**
   * Set for a node type's own label, which shows no value the interview
   * knows (today's date): it is drawn on many nodes at once, on every stage.
   * There, a node's label is the one the interview would otherwise choose.
   */
  nodeLabel?: boolean;
  /**
   * The conditions declared beside the text, by id, each with the role its
   * node and edge rules are asked of (absent for one that asks only about
   * the participant). Absent where none are declared.
   */
  conditions?: ReadonlyMap<
    string,
    Readonly<{ about?: DynamicValueRole | undefined }>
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

/** A role as a researcher knows it, at a site. */
const roleName = (
  role: DynamicValueRole,
  context: DynamicValueSiteContext,
): string =>
  context.nodeLabel === true && role === 'node'
    ? 'the node that the label is on'
    : ROLE_NAMES[role];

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
 * What a researcher knows a value by: the attribute's name and whose it is,
 * the label of a node, whether the node is the participant, an If block (a
 * condition), or today's date. An attribute that is not in the codebook is
 * "an attribute".
 */
const describeValue = (
  parsed: ParsedDynamicValuePath,
  context: DynamicValueSiteContext,
): string => {
  switch (parsed.kind) {
    case 'intrinsic':
      return 'today’s date';
    case 'label':
      return `the label of ${roleName(parsed.role, context)}`;
    case 'participant':
      return 'whether the node is the participant';
    case 'condition':
      return 'an If block';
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
  'only a categorical, ordinal or yes/no attribute can have a different version for each answer';

/**
 * How a researcher knows the case a wrong key stands for, as the end of
 * "chooses its wording by …, but one of its versions is …".
 */
const wrongCaseProblem = (
  description: string,
  wrong: string,
): Readonly<{ status: 'unknown'; problem: string }> => ({
  status: 'unknown',
  problem: `chooses its wording by ${description}, but one of its versions is ${wrong}`,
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
      problem: `cannot use ${name === undefined ? 'a value' : `"${name}"`}: it does not refer to an attribute, a node’s label, a condition or today’s date`,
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
          problem: `chooses its wording by each value of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
        }
      : undefined;
  };
  if (parsed.kind === 'intrinsic') {
    if (context.nodeLabel === true) {
      return {
        status: 'unavailable',
        problem: `cannot use ${description}: a node’s label can show only what is known about that node`,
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
  if (parsed.kind === 'condition') {
    const condition = context.conditions?.get(parsed.conditionId);
    if (condition === undefined) {
      return {
        status: 'unknown',
        problem: 'has an If block whose rules no longer exist',
      };
    }
    if (condition.about !== undefined && !context.roles.has(condition.about)) {
      return {
        status: 'unavailable',
        problem: `has an If block whose rules are about ${roleName(condition.about, context)}, which the string does not refer to`,
      };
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
          'It chooses which version of this string is shown. Give this string a version for when its rules are met and a version for when they are not.',
      },
    };
  }
  if (!context.roles.has(parsed.role)) {
    return {
      status: 'unavailable',
      problem: `cannot use ${description}, because the string does not refer to ${
        parsed.role === 'ego'
          ? 'the participant'
          : parsed.role === 'edge'
            ? 'that edge'
            : 'that node'
      }`,
    };
  }
  // A node on screen always shows a label, its type's name at least, but
  // there may be no node on screen.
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
  if (parsed.kind === 'participant') {
    if (!(context.participantRoles?.has(parsed.role) ?? false)) {
      return {
        status: 'unavailable',
        problem: `cannot use ${description}, because this is known only in the questions of a Family Pedigree stage’s person form`,
      };
    }
    const cases = givenCases(BOOLEAN_CASES, caseKeys);
    if ('wrong' in cases) {
      return wrongCaseProblem(
        description,
        'neither for the participant nor for everyone else',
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
          'It chooses which version of this string is shown. Give this string a version for the participant and a version for everyone else.',
      },
    };
  }
  if (context.labelOnlyRoles?.has(parsed.role) === true) {
    return {
      status: 'unavailable',
      problem: `cannot use ${description}, because this prompt asks about several node types, so only the label of ${roleName(parsed.role, context)} can be shown`,
    };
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
      problem: `cannot use ${description}, because a ${variable.type} attribute cannot be shown in text`,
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
      problem: `chooses its wording by each answer of ${description}, but ${ANSWERS_ARE_NOT_CASES}`,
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
