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
  type DynamicValueForm,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStage,
  type DynamicValueVariable,
  dynamicValueAbsentRolesAt,
  dynamicValueParticipantRolesAt,
  dynamicValueLabelOnlyRolesAt,
  dynamicValueRolesAt,
  dynamicValueStatus,
  parseDynamicValueName,
} from './dynamic-values.ts';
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
    participantRoles: dynamicValueParticipantRolesAt(valueStage, site, form),
    conditions: conditionsContextOf(
      isRecord(stage) ? stage.conditions : undefined,
    ),
    variablesFor: (role) => {
      if (role === 'ego') return variablesOf(codebook, { entity: 'ego' });
      // An edge's ends are nodes of any type.
      if (role === 'edgeFrom' || role === 'edgeTo') return undefined;
      // A node form's node is of the form's own type (a Network Composer
      // node entry's), else of the stage's.
      const subject =
        role === 'node' && form?.subject.entity === 'node'
          ? form.subject
          : stageSubject;
      return subject?.entity === (role === 'edge' ? 'edge' : 'node')
        ? variablesOf(codebook, subject)
        : undefined;
    },
  };
};

/**
 * What any text on `stage` can show, for a place that shows the stage's text
 * rather than editing one site of it (a collapsed preview, the protocol
 * summary): every value its prompts or its forms' fields could show, the
 * node of a Network Composer node entry's form and the ends of its edge
 * type's form included.
 */
export const stageDynamicValueContext = ({
  codebook,
  stage,
}: {
  codebook: unknown;
  stage: unknown;
}): DynamicValueSiteContext => {
  const contextAt = (site: DynamicValueSite) =>
    dynamicValueContextFor({ codebook, stage, sitePath: [], site });
  const prompt = contextAt('prompt');
  const formField = contextAt('formField');
  const edgeForm = dynamicValueRolesAt(
    dynamicValueStageOf(stage),
    'formField',
    {
      entity: 'edge',
      isStageSubject: false,
    },
  );
  const nodeForm =
    isRecord(stage) && Array.isArray(stage.nodes)
      ? dynamicValueRolesAt(dynamicValueStageOf(stage), 'formField', {
          entity: 'node',
          isStageSubject: false,
        })
      : [];
  return {
    ...prompt,
    roles: new Set([
      ...prompt.roles,
      ...formField.roles,
      ...nodeForm,
      ...edgeForm,
    ]),
    participantRoles: formField.participantRoles,
  };
};

type SiteHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
  dynamicValues?: DynamicValueSite;
}>;

/**
 * Why `message` cannot be text at a site described by `context`, or
 * undefined when it can: the first name it uses that refers to nothing, is
 * not available there, or gives a version for a case it does not have, or
 * any other misuse `findDynamicValueProblem` finds, in the order the message
 * reads. `text` is how the problem names the string: "This string", "This
 * label". Each problem names a value as a researcher knows it (see
 * `DynamicValueStatus`). Meant for messages `findDynamicMessageSyntaxProblem`
 * accepts.
 */
export const findSiteMessageProblem = (
  message: string,
  context: DynamicValueSiteContext,
  locale: string,
  text = 'This string',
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
        : `${text} ${status.problem}.`;
    looked.set(name, found);
    return found;
  };
  return findDynamicValueProblem(message, argumentOf, locale);
};

/**
 * The conditions a stage or a node type's label declares, as a site sees
 * them: by id, with the role each one's rules are about.
 */
export const conditionsContextOf = (
  conditions: unknown,
): DynamicValueSiteContext['conditions'] => {
  if (!isRecord(conditions)) return undefined;
  return new Map(
    Object.entries(conditions).map(([id, condition]) => {
      const about = isRecord(condition) ? condition.about : undefined;
      return [
        id,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- raw protocol data; `ConditionSchema` holds `about` to its roles, and a role the text is not shown with is refused where the condition is used
        typeof about === 'string' ? { about: about as DynamicValueRole } : {},
      ];
    }),
  );
};

/**
 * Every problem with the dynamic values a protocol's stages show: at each
 * site, in each language, a name that refers to nothing (no such attribute,
 * condition or role), a value that site cannot show, a version for a case
 * the value does not have, and any misuse `findDynamicValueProblem` finds.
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
    const [root, stageIndex, ...sitePath] = hit.path;
    if (
      hit.dynamicValues === undefined ||
      root !== 'stages' ||
      typeof stageIndex !== 'number'
    ) {
      continue;
    }
    const stage = protocol.stages[stageIndex];
    if (!isRecord(stage)) continue;
    const context = dynamicValueContextFor({
      codebook: protocol.codebook,
      stage,
      sitePath,
      site: hit.dynamicValues,
    });
    for (const [locale, message] of Object.entries(hit.value)) {
      // The field's own check reports what needs no stage.
      if (findDynamicMessageSyntaxProblem(message) !== undefined) continue;
      const problem = findSiteMessageProblem(message, context, locale);
      if (problem !== undefined) {
        problems.push({ path: [...hit.path, locale], message: problem });
      }
    }
  }
  return problems;
};
