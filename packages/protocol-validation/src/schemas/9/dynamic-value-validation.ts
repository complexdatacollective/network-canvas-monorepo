import { isRecord, valueAtPath } from '@codaco/shared-consts';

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
import {
  conditionsContextOf,
  type DynamicValueForm,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStage,
  type DynamicValueVariable,
  dynamicValueAbsentRolesAt,
  dynamicValueLabelOnlyRolesAt,
  dynamicValuePlacedRoleAt,
  dynamicValueRolesAt,
  dynamicValueStatus,
  dynamicValueWithheldRolesAt,
  functionsContextOf,
  interfaceTextValueContext,
  interviewDynamicAttributesOf,
  labelValueContext,
  parseDynamicValueName,
  dynamicAttributesIn,
  variablesIn,
} from './dynamic-values.ts';
import type { Functions } from './functions.ts';
import type { Stage } from './stages/index.ts';
import type { TextReadPlace } from './text-reads.ts';

type Path = (string | number)[];

export type DynamicValueProblem = Readonly<{ path: Path; message: string }>;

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

/** What the codebook has of the entity type `subject`, or of the participant. */
const definitionOf = (codebook: unknown, subject: ResolvedSubject): unknown =>
  valueAtPath(
    codebook,
    subject.entity === 'ego' ? ['ego'] : [subject.entity, subject.type],
  );

/** The variables of a codebook entity type, by id, read leniently. */
const variablesOf = (
  codebook: unknown,
  subject: ResolvedSubject | undefined,
): Readonly<Record<string, DynamicValueVariable>> | undefined =>
  subject && variablesIn(definitionOf(codebook, subject));

/** The dynamic attributes of a codebook entity type, by id, read leniently. */
const dynamicAttributesOf = (
  codebook: unknown,
  subject: ResolvedSubject | undefined,
): ReturnType<typeof dynamicAttributesIn> | undefined =>
  subject && dynamicAttributesIn(definitionOf(codebook, subject));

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

/** The node types that raw protocol data gives a subject, each a string. */
const subjectNodeTypesOf = (subject: unknown): string[] => {
  const resolved = resolveSubjectValue(subject);
  if (resolved !== undefined) {
    return resolved.entity === 'node' ? [resolved.type] : [];
  }
  return isRecord(subject) && subject.entity === 'node'
    ? stringsOf(subject.types)
    : [];
};

/**
 * The node types that the node in `role` can be of where text on `stage` shows
 * it: that of the form that the text is in, those that the census prompts name
 * (`censusNodeTypes`), those of the stage's subject, or, outside the forms of a
 * Network Composer, those of its node entries. An edge can join nodes of any
 * type, so its two ends can be of every node type of the codebook.
 */
const nodeTypesInRole = (
  role: DynamicValueRole,
  {
    codebook,
    stage,
    form,
    censusNodeTypes,
  }: Readonly<{
    codebook: unknown;
    stage: unknown;
    form: { subject: ResolvedSubject } | undefined;
    censusNodeTypes: readonly string[];
  }>,
): readonly string[] => {
  if (role === 'ego' || role === 'edge') return [];
  if (role === 'edgeFrom' || role === 'edgeTo') {
    const types = valueAtPath(codebook, ['node']);
    return isRecord(types) ? Object.keys(types) : [];
  }
  if (role === 'node' && form?.subject.entity === 'node') {
    return [form.subject.type];
  }
  if (censusNodeTypes.length > 0) return censusNodeTypes;
  if (!isRecord(stage)) return [];
  const own = subjectNodeTypesOf(stage.subject);
  if (own.length > 0) return own;
  const entries: readonly unknown[] = Array.isArray(stage.nodes)
    ? stage.nodes
    : [];
  return [
    ...new Set(
      entries.flatMap((entry) =>
        isRecord(entry) ? subjectNodeTypesOf(entry.subject) : [],
      ),
    ),
  ];
};

/**
 * The entity types that the entity in `role` may be of where the conditions
 * and functions of `stage` are read, which every text of the stage shares: its
 * edge type for `edge`, and otherwise what `nodeTypesInRole` gives for the
 * stage as a whole. Undefined where the stage names no type for the role, as
 * for the two ends of an edge, which can be nodes of any type
 * (`TextReadPlace.typesOf`).
 */
const stageRoleTypes =
  (stage: Stage) =>
  (role: DynamicValueRole): readonly string[] | undefined => {
    if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
    if (role === 'edge') {
      return 'subject' in stage && stage.subject.entity === 'edge'
        ? [stage.subject.type]
        : undefined;
    }
    const types = nodeTypesInRole(role, {
      codebook: undefined,
      stage,
      form: undefined,
      censusNodeTypes: censusNodeTypesAt(stage, []),
    });
    return types.length > 0 ? types : undefined;
  };

/**
 * Where the text of `stage`, its conditions and its functions name values: the
 * place from which every check of what they read starts. The rules of its skip
 * logic and filters are read elsewhere: they are about whichever type each one
 * names.
 */
export const stageTextPlace = (stage: Stage): TextReadPlace => ({
  kind: 'stage',
  conditions: stage.conditions,
  functions: stage.functions,
  typesOf: stageRoleTypes(stage),
});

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
      valueAtPath(stage, [...sitePath.slice(0, length), 'subject']),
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
    conditions: conditionsContextOf(
      isRecord(stage) ? stage.conditions : undefined,
    ),
    ...withFunctions(
      functionsContextOf(isRecord(stage) ? stage.functions : undefined),
    ),
    ...interviewDynamicAttributesOf(codebook),
    dynamicAttributesFor: (role) =>
      dynamicAttributesOf(codebook, roleSubjectOf(role, stageSubject, form)),
    nodeTypesOf: (role) =>
      nodeTypesInRole(role, { codebook, stage, form, censusNodeTypes }),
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
  };
};

/** A localized string of a protocol, as the checks of its text read it. */
export type SiteHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
  dynamicValues?: DynamicValueSite;
  /** For built-in wording: its contextual values (`collectLocalizedStrings`). */
  contextualValues?: ContextualBinding;
  /**
   * How the text is written (`collectLocalizedStrings` gives it). Without
   * it, a message is not read as a document, and a choice that is not a
   * conditional section is checked as any other.
   */
  format?: 'plain' | 'markdown';
  lines?: 'single' | 'multiple';
  fieldBlocks?: true;
}>;

const NO_STAGE_ROLES: ReadonlySet<DynamicValueRole> =
  new Set<DynamicValueRole>();

/**
 * The roles that some text on each stage of a protocol refers to, by the
 * stage's index: the union of what each site of the stage's text can show
 * (`dynamicValueContextFor`), over the text that the stage has. A stage's
 * conditions and functions may be about only these: one about any other role
 * could never be used during the interview. A stage with no text has none. `hits` are the protocol's localized strings
 * (`collectLocalizedStrings`).
 */
export const stageRolesOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  hits: readonly Pick<SiteHit, 'path' | 'dynamicValues' | 'contextualValues'>[],
): ((stageIndex: number) => ReadonlySet<DynamicValueRole>) => {
  const byStage = new Map<number, Set<DynamicValueRole>>();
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
    const roles = byStage.get(stageIndex) ?? new Set<DynamicValueRole>();
    for (const role of context.roles) roles.add(role);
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
 * What the text at `path` (from the protocol's root) can show: a stage's
 * text, as its site says (`dynamicValueContextFor`); a node type's Label
 * (`labelValueContext`); or interface text (`interfaceTextValueContext`). Built-in wording can also show the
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
    return interfaceTextValueContext(undefined, protocol.codebook);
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
  return root === 'codebook' &&
    second === 'node' &&
    typeof third === 'string' &&
    site === 'codebookDefinition'
    ? labelValueContext({ codebook: protocol.codebook, type: third })
    : undefined;
};

/**
 * Every problem with the dynamic values that a protocol's stages, the Labels of
 * its node types and its interface text show: at each site, in each language, a
 * name that refers to nothing (no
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
      // that is not a conditional section.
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
