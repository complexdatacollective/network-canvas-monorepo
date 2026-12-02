import { findContentDocumentTextProblem } from '../../localization/contentDocumentProblems.ts';
import {
  type DynamicValueLookup,
  dynamicValueCaseKeysIn,
  findDynamicMessageSyntaxProblem,
  findDynamicValueProblem,
} from '../../localization/dynamicValueMessages.ts';
import type { StageSubject } from './common/subjects.ts';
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
  dynamicValuePlacedRoleAt,
  dynamicValueRolesAt,
  dynamicValueStatus,
  dynamicValueWithheldRolesAt,
  functionsContextOf,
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

const asSubject = (value: unknown): StageSubject | undefined => {
  if (!isRecord(value)) return undefined;
  if (value.entity === 'ego') return { entity: 'ego' };
  if (
    (value.entity === 'node' || value.entity === 'edge') &&
    typeof value.type === 'string'
  ) {
    // The walk reads raw protocol data, where the branded type id is the
    // same string unbranded.
    return { entity: value.entity, type: value.type } as StageSubject;
  }
  return undefined;
};

/** What of a stage decides which values its text can show. */
const dynamicValueStageOf = (stage: unknown): DynamicValueStage => ({
  type: isRecord(stage) && typeof stage.type === 'string' ? stage.type : '',
  behaviours: isRecord(stage) ? stage.behaviours : undefined,
});

/** The subject a stage's own forms and interface describe. */
const stageSubjectOf = (stage: unknown): StageSubject | undefined =>
  isRecord(stage) && stage.type === 'EgoForm'
    ? { entity: 'ego' }
    : asSubject(isRecord(stage) ? stage.subject : undefined);

const variablesOf = (
  codebook: unknown,
  subject: StageSubject | undefined,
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
  subject: StageSubject | undefined,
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
 * type for `edge`, and its node type for every other role about one node.
 * The two ends of an edge can be nodes of any type, so they have none.
 */
const roleSubjectOf = (
  role: DynamicValueRole,
  stageSubject: StageSubject | undefined,
): StageSubject | undefined => {
  if (role === 'ego') return { entity: 'ego' };
  if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
  return stageSubject?.entity === (role === 'edge' ? 'edge' : 'node')
    ? stageSubject
    : undefined;
};

/**
 * The subject a form field's form describes: the subject of the nearest
 * object between the stage and the site that names its own (a Network
 * Composer edge type's form), else the stage's.
 */
const formOf = (
  stage: unknown,
  sitePath: readonly (string | number)[],
  stageSubject: StageSubject | undefined,
): DynamicValueForm | undefined => {
  for (let length = sitePath.length - 1; length > 0; length -= 1) {
    const own = asSubject(
      valueAt(stage, [...sitePath.slice(0, length), 'subject']),
    );
    if (own !== undefined) return { entity: own.entity, isStageSubject: false };
  }
  return stageSubject === undefined
    ? undefined
    : { entity: stageSubject.entity, isStageSubject: true };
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
  const stageSubject = stageSubjectOf(stage);
  const form =
    site === 'formField' ? formOf(stage, sitePath, stageSubject) : undefined;
  const valueStage = dynamicValueStageOf(stage);

  return {
    roles: dynamicValueRolesAt(valueStage, site, form),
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
      dynamicAttributesOf(codebook, roleSubjectOf(role, stageSubject)),
    entityTypeOf: (role) => {
      const subject = roleSubjectOf(role, stageSubject);
      return subject?.entity === 'ego' ? undefined : subject?.type;
    },
    // An edge's ends are nodes of any type.
    variablesFor: (role) =>
      variablesOf(codebook, roleSubjectOf(role, stageSubject)),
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
 * and the form of each Network Composer edge type that has one (whose
 * ends, First node and Second node, its text can show). A stage with no edge
 * form never offers the ends of an edge.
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
  const edges = isRecord(stage) ? stage.edges : undefined;
  const edgeForms = (Array.isArray(edges) ? edges : []).flatMap(
    (edge: unknown, index) =>
      isRecord(edge) && edge.form !== undefined
        ? [
            ...contextAt('formField', [
              'edges',
              index,
              'form',
              'fields',
              0,
              'label',
            ]).roles,
          ]
        : [],
  );
  return {
    ...prompt,
    roles: new Set([...prompt.roles, ...formField.roles, ...edgeForms]),
    participantRoles: formField.participantRoles,
  };
};

type SiteHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
  dynamicValues?: DynamicValueSite;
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
  hits: readonly Pick<SiteHit, 'path' | 'dynamicValues'>[],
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
    const context = siteContextOf(protocol, hit.path, hit.dynamicValues);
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

/**
 * Why `message` cannot be text at a site described by `context`, or
 * undefined when it can: the first name it uses that refers to nothing, is
 * not available there, or gives a version for a case it does not have, or
 * any other misuse `findDynamicValueProblem` finds, in the order the message
 * reads. Each problem names a value as a researcher knows it (see
 * `DynamicValueStatus`). Meant for messages `findDynamicMessageSyntaxProblem`
 * accepts.
 */
export const findSiteMessageProblem = (
  message: string,
  context: DynamicValueSiteContext,
  locale: string,
): string | undefined => {
  const caseKeys = dynamicValueCaseKeysIn(message);
  const looked = new Map<string, ReturnType<DynamicValueLookup>>();
  const argumentOf: DynamicValueLookup = (name) => {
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
  return findDynamicValueProblem(message, argumentOf, locale);
};

/**
 * What the text at `path` (from the protocol's root) can show: a stage's
 * text, as its site says (`dynamicValueContextFor`), or the text of a
 * codebook entity type's dynamic attribute or of a node type's own Label
 * (`codebookDefinitionValueContext`). Undefined for text that is
 * neither.
 */
const siteContextOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  path: readonly (string | number)[],
  site: DynamicValueSite,
): DynamicValueSiteContext | undefined => {
  const [root, second, third] = path;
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
 * Every problem with the dynamic values a protocol's stages show, and that
 * the text of its codebook entity types' dynamic attributes and node types'
 * own Labels shows: at each site, in each language, a name that refers to nothing (no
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
    const context = siteContextOf(protocol, hit.path, hit.dynamicValues);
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
