import { findContentDocumentTextProblem } from '../../localization/contentDocumentProblems.ts';
import {
  type DynamicValueLookup,
  dynamicValueCaseKeysIn,
  findDynamicMessageSyntaxProblem,
  findDynamicValueProblem,
} from '../../localization/dynamicValueMessages.ts';
import {
  resolveSubjectValue,
  type ResolvedSubject,
} from './common/subjects.ts';
import {
  type ContextualBinding,
  findMissingContextualValue,
} from './contextual-values.ts';
import { DEFAULT_NODE_LABEL_INTERFACE_TEXT } from './default-node-label.ts';
import {
  codebookDefinitionValueContext,
  conditionsContextOf,
  type DynamicValueForm,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStage,
  type DynamicValueVariable,
  dynamicValueAbsentRolesAt,
  dynamicValueParticipantRolesAt,
  dynamicValueLabelOnlyRolesAt,
  dynamicValuePlacedRoleAt,
  dynamicValueRolesAt,
  dynamicValueStatus,
  dynamicValueWithheldRolesAt,
  functionsContextOf,
  interfaceTextValueContext,
  type IntrinsicDynamicValue,
  parseDynamicValueName,
} from './dynamic-values.ts';
import type { Functions } from './functions.ts';

type Path = (string | number)[];

export type DynamicValueProblem = Readonly<{ path: Path; message: string }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const valueAt = (value: unknown, path: readonly (string | number)[]) =>
  path.reduce<unknown>(
    (current, step) =>
      Array.isArray(current) && typeof step === 'number'
        ? current[step]
        : isRecord(current) && typeof step === 'string'
          ? current[step]
          : undefined,
    value,
  );

/** What of a stage decides which values its text can show. */
const dynamicValueStageOf = (stage: unknown): DynamicValueStage => ({
  type: isRecord(stage) && typeof stage.type === 'string' ? stage.type : '',
  behaviours: isRecord(stage) ? stage.behaviours : undefined,
});

/** The subject a stage's own forms and interface describe. */
const stageSubjectOf = (stage: unknown): ResolvedSubject | undefined =>
  isRecord(stage) && stage.type === 'EgoForm'
    ? { entity: 'ego' }
    : resolveSubjectValue(isRecord(stage) ? stage.subject : undefined);

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

/**
 * The node types that the nodes a census prompt is shown about can be of
 * (raw protocol data): a Dyad Census or Tie Strength Census prompt's node
 * types, or a One-to-Many Dyad Census prompt's focal types.
 */
const censusPromptNodeTypesOf = (prompt: unknown): string[] => {
  if (!isRecord(prompt)) return [];
  return stringsOf(
    prompt.nodeTypes !== undefined ? prompt.nodeTypes : prompt.focalTypes,
  );
};

const CENSUS_STAGE_TYPES: ReadonlySet<unknown> = new Set([
  'DyadCensus',
  'TieStrengthCensus',
  'OneToManyDyadCensus',
]);

/**
 * The node types that the nodes a census stage's text at `sitePath` is
 * shown about can be of, each once: those of the prompt the site belongs to,
 * or of every prompt for a site outside the prompts. Empty on any other
 * stage.
 */
const censusNodeTypesAt = (
  stage: unknown,
  sitePath: readonly (string | number)[],
): string[] => {
  if (!isRecord(stage) || !CENSUS_STAGE_TYPES.has(stage.type)) return [];
  const prompts = Array.isArray(stage.prompts) ? stage.prompts : [];
  const [root, promptIndex] = sitePath;
  const sitePrompts =
    root === 'prompts' && typeof promptIndex === 'number'
      ? [prompts[promptIndex]]
      : prompts;
  return [...new Set(sitePrompts.flatMap(censusPromptNodeTypesOf))];
};

const variablesOf = (
  codebook: unknown,
  subject: ResolvedSubject | undefined,
): Readonly<Record<string, DynamicValueVariable>> | undefined => {
  if (subject === undefined) return undefined;
  const variables =
    subject.entity === 'ego'
      ? valueAt(codebook, ['ego', 'variables'])
      : valueAt(codebook, [subject.entity, subject.type, 'variables']);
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
 * The dynamic attributes of a codebook entity type (its `dynamicAttributes`,
 * not its Label), by id, each with its name, read leniently.
 */
const dynamicAttributesOf = (
  codebook: unknown,
  subject: ResolvedSubject | undefined,
): Readonly<Record<string, Readonly<{ name: string }>>> | undefined => {
  if (subject === undefined) return undefined;
  const definitions =
    subject.entity === 'ego'
      ? valueAt(codebook, ['ego', 'dynamicAttributes'])
      : valueAt(codebook, [subject.entity, subject.type, 'dynamicAttributes']);
  if (!isRecord(definitions)) return {};
  return Object.fromEntries(
    Object.entries(definitions).flatMap(([id, definition]) =>
      isRecord(definition) && typeof definition.name === 'string'
        ? [[id, { name: definition.name }]]
        : [],
    ),
  );
};

/**
 * The codebook entity that a role's value is read on, on a stage whose
 * subject is `stageSubject`: the participant for `ego`, the stage's edge
 * type for `edge`, and for every other role about one node, the node type of
 * the form the site is in when that form is about a node (a Network
 * Composer node entry's), else the stage's node type. The two ends of an
 * edge can be nodes of any type, so they have none.
 */
const roleSubjectOf = (
  role: DynamicValueRole,
  stageSubject: ResolvedSubject | undefined,
  form?: { subject: ResolvedSubject },
): ResolvedSubject | undefined => {
  if (role === 'ego') return { entity: 'ego' };
  if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
  const subject =
    role === 'node' && form?.subject.entity === 'node'
      ? form.subject
      : stageSubject;
  return subject?.entity === (role === 'edge' ? 'edge' : 'node')
    ? subject
    : undefined;
};

/**
 * The subject a form field's form describes: the subject of the nearest
 * object between the stage and the site that names its own (a Network
 * Composer node entry or edge type), else the stage's.
 */
const formOf = (
  stage: unknown,
  sitePath: readonly (string | number)[],
  stageSubject: ResolvedSubject | undefined,
): (DynamicValueForm & { subject: ResolvedSubject }) | undefined => {
  for (let length = sitePath.length - 1; length > 0; length -= 1) {
    const own = resolveSubjectValue(
      valueAt(stage, [...sitePath.slice(0, length), 'subject']),
    );
    if (own !== undefined) {
      return { entity: own.entity, isStageSubject: false, subject: own };
    }
  }
  return stageSubject === undefined
    ? undefined
    : {
        entity: stageSubject.entity,
        isStageSubject: true,
        subject: stageSubject,
      };
};

/**
 * Everything that decides which values a site on `stage` can show: where it
 * sits (`sitePath`, from the stage's root, and `site`), the stage's type and
 * subject, and the codebook. Validation and Architect's palette both build
 * their answers from this.
 *
 * A form field shows the attributes of its form's subject only when that is
 * the stage's own subject: a Network Composer's edge forms each describe
 * their own edge type, which no stage text can name unambiguously.
 */
export const dynamicValueContextFor = ({
  codebook,
  stage,
  sitePath,
  site,
}: {
  codebook: unknown;
  stage: unknown;
  sitePath: readonly (string | number)[];
  site: DynamicValueSite;
}): DynamicValueSiteContext => {
  const censusNodeTypes = censusNodeTypesAt(stage, sitePath);
  const [censusNodeType] = censusNodeTypes;
  // A census stage has no subject: the nodes its prompts are about are of
  // the prompt's node types, whose attributes it can show when there is one.
  const stageSubject: ResolvedSubject | undefined =
    censusNodeTypes.length === 1 && censusNodeType !== undefined
      ? { entity: 'node', type: censusNodeType }
      : stageSubjectOf(stage);
  const form =
    site === 'formField' ? formOf(stage, sitePath, stageSubject) : undefined;
  const valueStage = dynamicValueStageOf(stage);

  return {
    roles: dynamicValueRolesAt(valueStage, site, form),
    labelOnlyRoles: dynamicValueLabelOnlyRolesAt(
      valueStage,
      site,
      censusNodeTypes.length,
    ),
    absentRoles: dynamicValueAbsentRolesAt(valueStage, site),
    withheldRoles: dynamicValueWithheldRolesAt(valueStage, site),
    ...withPlacedRole(dynamicValuePlacedRoleAt(valueStage, site)),
    participantRoles: dynamicValueParticipantRolesAt(valueStage, site, form),
    conditions: conditionsContextOf(
      isRecord(stage) ? stage.conditions : undefined,
    ),
    ...withFunctions(
      functionsContextOf(isRecord(stage) ? stage.functions : undefined),
    ),
    dynamicAttributesFor: (role) =>
      dynamicAttributesOf(codebook, roleSubjectOf(role, stageSubject, form)),
    entityTypeOf: (role) => {
      const subject = roleSubjectOf(role, stageSubject, form);
      return subject?.entity === 'ego' ? undefined : subject?.type;
    },
    variablesFor: (role) =>
      variablesOf(codebook, roleSubjectOf(role, stageSubject, form)),
  };
};

/** `placedRole` as the field of a site context, when there is one. */
const withPlacedRole = (
  placedRole: DynamicValueRole | undefined,
): Pick<DynamicValueSiteContext, 'placedRole'> =>
  placedRole === undefined ? {} : { placedRole };

/** `functions` as the field of a site context, when there are any. */
const withFunctions = (
  functions: Functions | undefined,
): Pick<DynamicValueSiteContext, 'functions'> =>
  functions === undefined ? {} : { functions };

/**
 * What any text on `stage` can show, for a place that shows the stage's text
 * rather than editing one site of it (a collapsed preview, the protocol
 * summary): every value its prompts or its forms' fields could show. Only
 * the forms that the stage has count: the form about the stage's subject,
 * the form of each Network Composer node entry that has one (about a node of
 * the entry's type), and the form of each Network Composer edge type that
 * has one (whose ends, First node and Second node, its text can show). A
 * stage with no edge form never offers the ends of an edge.
 */
export const stageDynamicValueContext = ({
  codebook,
  stage,
}: {
  codebook: unknown;
  stage: unknown;
}): DynamicValueSiteContext => {
  const contextAt = (
    site: DynamicValueSite,
    sitePath: readonly (string | number)[] = [],
  ) => dynamicValueContextFor({ codebook, stage, sitePath, site });
  const prompt = contextAt('prompt');
  const formField = contextAt('formField');
  // The roles of the form of each entry of `list` (a Network Composer's node
  // entries or edge types) that has one, read at the form's first field so
  // that the form's own subject is the one its text is about.
  const entryFormRoles = (list: 'nodes' | 'edges') => {
    const entries = isRecord(stage) ? stage[list] : undefined;
    return (Array.isArray(entries) ? entries : []).flatMap(
      (entry: unknown, index) =>
        isRecord(entry) && entry.form !== undefined
          ? [
              ...contextAt('formField', [
                list,
                index,
                'form',
                'fields',
                0,
                'label',
              ]).roles,
            ]
          : [],
    );
  };
  return {
    ...prompt,
    roles: new Set([
      ...prompt.roles,
      ...formField.roles,
      ...entryFormRoles('nodes'),
      ...entryFormRoles('edges'),
    ]),
    participantRoles: formField.participantRoles,
  };
};

type SiteHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
  dynamicValues?: DynamicValueSite;
  /** For built-in wording: its contextual values (`collectLocalizedStrings`). */
  contextualValues?: ContextualBinding;
  /**
   * How the text is written (`collectLocalizedStrings` gives it). Without
   * it, a message is not read as a document, and a choice that is not a
   * logic block is checked as any other.
   */
  format?: 'plain' | 'markdown';
  lines?: 'single' | 'multiple';
  fieldBlocks?: true;
}>;

/**
 * The roles that some text on a stage refers to (`roles`), and those among
 * them whose node may be the participant (`participantRoles`): what the
 * stage's conditions and functions may be about. A condition or a function
 * about any other role could never be used during the interview.
 */
export type StageRoles = Readonly<{
  roles: ReadonlySet<DynamicValueRole>;
  participantRoles: ReadonlySet<DynamicValueRole>;
}>;

const NO_STAGE_ROLES: StageRoles = {
  roles: new Set<DynamicValueRole>(),
  participantRoles: new Set<DynamicValueRole>(),
};

/**
 * The roles of each stage of a protocol (`StageRoles`), by its index: the
 * union of what each site of the stage's text can show
 * (`dynamicValueContextFor`), over the text that the stage has. A stage
 * with no text has none. `hits` are the protocol's localized strings
 * (`collectLocalizedStrings`).
 */
export const stageRolesOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  hits: readonly Pick<SiteHit, 'path' | 'dynamicValues' | 'contextualValues'>[],
): ((stageIndex: number) => StageRoles) => {
  const byStage = new Map<
    number,
    { roles: Set<DynamicValueRole>; participantRoles: Set<DynamicValueRole> }
  >();
  for (const hit of hits) {
    const [root, stageIndex] = hit.path;
    if (
      root !== 'stages' ||
      typeof stageIndex !== 'number' ||
      hit.dynamicValues === undefined
    ) {
      continue;
    }
    const context = siteContextOf(
      protocol,
      hit.path,
      hit.dynamicValues,
      hit.contextualValues,
    );
    if (context === undefined) continue;
    const roles = byStage.get(stageIndex) ?? {
      roles: new Set<DynamicValueRole>(),
      participantRoles: new Set<DynamicValueRole>(),
    };
    for (const role of context.roles) roles.roles.add(role);
    for (const role of context.participantRoles ?? []) {
      roles.participantRoles.add(role);
    }
    byStage.set(stageIndex, roles);
  }
  return (stageIndex) => byStage.get(stageIndex) ?? NO_STAGE_ROLES;
};

/** What a name that is not checked (`findSiteMessageProblem`'s `skip`) is. */
const SKIPPED_ARGUMENT = {
  description: 'a function',
  cases: [],
  numeric: true,
  optional: true,
} as const;

/**
 * Why `message` cannot be text at a site described by `context`, or
 * undefined when it can: the first name it uses that refers to nothing, is
 * not available there, or gives a version for a case it does not have, or
 * any other misuse `findDynamicValueProblem` finds, in the order the message
 * reads; then, for built-in wording, a contextual value that its binding
 * requires and some version does not show (`findMissingContextualValue`). Each problem names a value as a researcher knows it (see
 * `DynamicValueStatus`). Meant for messages `findDynamicMessageSyntaxProblem`
 * accepts.
 *
 * The names in `skip` are not checked: an editor passes the functions whose
 * parameters are being written, which the owner does not declare yet, so
 * that their pills are not reported as functions that no longer exist.
 * Protocol validation never passes it.
 */
export const findSiteMessageProblem = (
  message: string,
  context: DynamicValueSiteContext,
  locale: string,
  skip: ReadonlySet<string> = new Set(),
): string | undefined => {
  const caseKeys = dynamicValueCaseKeysIn(message);
  const looked = new Map<string, ReturnType<DynamicValueLookup>>();
  const argumentOf: DynamicValueLookup = (name) => {
    if (skip.has(name)) return SKIPPED_ARGUMENT;
    const known = looked.get(name);
    if (known !== undefined) return known;
    const status = dynamicValueStatus(
      parseDynamicValueName(name),
      context,
      caseKeys.get(name) ?? [],
      name,
    );
    const found =
      status.status === 'available'
        ? status.argument
        : `This wording ${status.problem}.`;
    looked.set(name, found);
    return found;
  };
  return (
    findDynamicValueProblem(message, argumentOf, locale) ??
    (context.contextual === undefined
      ? undefined
      : findMissingContextualValue(message, context.contextual, locale))
  );
};

/**
 * What the default Label's wording can show (`interfaceText.messages.
 * defaultNodeLabel`): its own contextual values, which are bound to the fixed
 * definitions that it reads (see `default-node-label.ts`), and, as any
 * codebook text, today's date (§19).
 */
const DEFAULT_NODE_LABEL_INTRINSICS: ReadonlySet<IntrinsicDynamicValue> =
  new Set<IntrinsicDynamicValue>(['now']);

/**
 * What the text at `path` (from the protocol's root) can show: a stage's
 * text, as its site says (`dynamicValueContextFor`); the text of a codebook
 * entity type's dynamic attribute or of a node type's own Label
 * (`codebookDefinitionValueContext`); or interface text
 * (`interfaceTextValueContext`). Built-in wording can also show the
 * contextual values of its binding (`contextual`). Undefined for text that
 * is none of these.
 */
const siteContextOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  path: readonly (string | number)[],
  site: DynamicValueSite,
  contextual: ContextualBinding | undefined,
): DynamicValueSiteContext | undefined => {
  const context = ownSiteContextOf(protocol, path, site);
  return context === undefined || contextual === undefined
    ? context
    : { ...context, contextual };
};

const ownSiteContextOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  path: readonly (string | number)[],
  site: DynamicValueSite,
): DynamicValueSiteContext | undefined => {
  const [root, second, third] = path;
  if (root === 'interfaceText' && site === 'interfaceText') {
    const context = interfaceTextValueContext(undefined);
    return second === DEFAULT_NODE_LABEL_INTERFACE_TEXT.group &&
      third === DEFAULT_NODE_LABEL_INTERFACE_TEXT.key
      ? { ...context, intrinsics: DEFAULT_NODE_LABEL_INTRINSICS }
      : context;
  }
  if (root === 'stages' && typeof second === 'number') {
    const stage = protocol.stages[second];
    if (!isRecord(stage)) return undefined;
    return dynamicValueContextFor({
      codebook: protocol.codebook,
      stage,
      sitePath: path.slice(2),
      site,
    });
  }
  if (root !== 'codebook' || site !== 'codebookDefinition') return undefined;
  if (second === 'ego') {
    return codebookDefinitionValueContext({
      codebook: protocol.codebook,
      entity: 'ego',
    });
  }
  if ((second === 'node' || second === 'edge') && typeof third === 'string') {
    return codebookDefinitionValueContext({
      codebook: protocol.codebook,
      entity: second,
      type: third,
    });
  }
  return undefined;
};

/**
 * Every problem with the dynamic values a protocol's stages show, that the
 * text of its codebook entity types' dynamic attributes and node types' own
 * Labels shows, and that its interface text shows: at each site, in each language, a name that refers to nothing (no
 * such attribute, condition, function, dynamic attribute or role), a value
 * that site cannot show, a version for a case the value does not have, and
 * any misuse `findDynamicValueProblem` finds.
 *
 * `hits` are the protocol's localized strings (`collectLocalizedStrings`).
 */
export const findDynamicValueProblems = (
  protocol: Readonly<{
    codebook: unknown;
    stages: readonly unknown[];
  }>,
  hits: readonly SiteHit[],
): DynamicValueProblem[] => {
  const problems: DynamicValueProblem[] = [];
  for (const hit of hits) {
    if (hit.dynamicValues === undefined) continue;
    const context = siteContextOf(
      protocol,
      hit.path,
      hit.dynamicValues,
      hit.contextualValues,
    );
    if (context === undefined) continue;
    for (const [locale, message] of Object.entries(hit.value)) {
      // The field's own check reports what needs no stage, and a choice
      // that is not a logic block.
      if (
        findDynamicMessageSyntaxProblem(message) !== undefined ||
        (hit.format !== undefined &&
          hit.lines !== undefined &&
          findContentDocumentTextProblem(message, {
            format: hit.format,
            lines: hit.lines,
            fieldBlocks: hit.fieldBlocks,
          }) !== undefined)
      ) {
        continue;
      }
      const problem = findSiteMessageProblem(message, context, locale);
      if (problem !== undefined) {
        problems.push({ path: [...hit.path, locale], message: problem });
      }
    }
  }
  return problems;
};
