import {
  CONTENT_DOCUMENT_PROBLEMS,
  findContentDocumentTextProblem,
} from '../../localization/contentDocumentProblems.ts';
import {
  type DynamicValueArgument,
  type DynamicValueLookup,
  dynamicValueCaseKeysIn,
  findDynamicMessageSyntaxProblem,
  findDynamicValueProblem,
} from '../../localization/dynamicValueMessages.ts';
import {
  findDeclaredArgumentProblem,
  type MessageArguments,
} from '../../localization/messageArguments.ts';
import type { StageSubject } from './common/subjects.ts';
import { DynamicAttributeSchema } from './dynamic-attributes.ts';
import {
  codebookDefinitionValueContext,
  type DynamicValueForm,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStage,
  type DynamicValueVariable,
  dynamicValueAbsentRolesAt,
  dynamicValueParticipantRolesAt,
  dynamicValueRolesAt,
  dynamicValueStatus,
  parseDynamicValueName,
} from './dynamic-values.ts';
import { type Functions, FunctionUseSchema } from './functions.ts';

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
      return parsed.success ? [[id, parsed.data] as const] : [];
    }),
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
  // A dynamic attribute's wording is shown wherever its stage's text shows
  // the dynamic attribute.
  if (site === 'dynamicAttribute') {
    return stageDynamicValueContext({ codebook, stage });
  }
  const stageSubject = stageSubjectOf(stage);
  const form =
    site === 'formField' ? formOf(stage, sitePath, stageSubject) : undefined;
  const valueStage = dynamicValueStageOf(stage);

  return {
    roles: dynamicValueRolesAt(valueStage, site, form),
    absentRoles: dynamicValueAbsentRolesAt(valueStage, site),
    participantRoles: dynamicValueParticipantRolesAt(valueStage, site, form),
    conditions: conditionsContextOf(
      isRecord(stage) ? stage.conditions : undefined,
    ),
    ...withFunctions(
      functionsContextOf(isRecord(stage) ? stage.functions : undefined),
    ),
    // LEGACY(W3-E): the stage's own dynamic attributes.
    dynamicAttributes: dynamicAttributesContextOf(
      isRecord(stage) ? stage.dynamicAttributes : undefined,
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

/** `functions` as the field of a site context, when there are any. */
const withFunctions = (
  functions: Functions | undefined,
): Pick<DynamicValueSiteContext, 'functions'> =>
  functions === undefined ? {} : { functions };

/**
 * What the definitions of a codebook entity type can show, for validation:
 * `codebookDefinitionValueContext`, except that a node type's Label and
 * dynamic attributes may show its encrypted attributes. The interview
 * decrypts them for display, as it does wherever a node is labelled
 * (design §7.10); everywhere else, text cannot show an encrypted attribute.
 */
export const codebookDefinitionValidationContext = (
  codebook: unknown,
  entity: 'node' | 'edge' | 'ego',
  type?: string,
): DynamicValueSiteContext => {
  const context = codebookDefinitionValueContext({
    codebook,
    entity,
    ...(type === undefined ? {} : { type }),
  });
  if (entity !== 'node') return context;
  return {
    ...context,
    variablesFor: (role) => {
      const variables = context.variablesFor(role);
      if (variables === undefined) return undefined;
      return Object.fromEntries(
        Object.entries(variables).map(([id, variable]) => [
          id,
          { ...variable, encrypted: false },
        ]),
      );
    },
  };
};

/**
 * What any text on `stage` can show, for a place that shows the stage's text
 * rather than editing one site of it (a collapsed preview, the protocol
 * summary): every value its prompts or its forms' fields could show, the
 * ends of a Network Composer edge type's form included.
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
  return {
    ...prompt,
    roles: new Set([...prompt.roles, ...formField.roles, ...edgeForm]),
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
  /**
   * What the text may use besides dynamic values (see `localizedString`):
   * the number of a dynamic attribute's number wording.
   */
  arguments?: MessageArguments;
}>;

/**
 * Why `message` cannot be text at a site described by `context`, or
 * undefined when it can: the first name it uses that refers to nothing, is
 * not available there, or gives a version for a case it does not have, or
 * any other misuse `findDynamicValueProblem` finds, in the order the message
 * reads. `text` is how the problem names the string: "This wording",
 * "This label". Each problem names a value as a researcher knows it (see
 * `DynamicValueStatus`). Meant for messages `findDynamicMessageSyntaxProblem`
 * accepts.
 */
export const findSiteMessageProblem = (
  message: string,
  context: DynamicValueSiteContext,
  locale: string,
  text = 'This wording',
  declared: MessageArguments = {},
): string | undefined => {
  const caseKeys = dynamicValueCaseKeysIn(message);
  const looked = new Map<string, ReturnType<DynamicValueLookup>>();
  const argumentOf: DynamicValueLookup = (name) => {
    const known = looked.get(name);
    if (known !== undefined) return known;
    // What the text declares besides its values: a number to choose a
    // version by, shown where `#` is written in one of its versions.
    if (Object.hasOwn(declared, name)) {
      const number: DynamicValueArgument = {
        description: 'the number',
        cases: [],
        numeric: true,
        optional: false,
        unshowable:
          'Show it by writing “#” in a version of the wording for each number.',
      };
      looked.set(name, number);
      return number;
    }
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
 * them: by id, with the role each one's rules are about, and the functions
 * that its function rules compare.
 */
export const conditionsContextOf = (
  conditions: unknown,
): DynamicValueSiteContext['conditions'] => {
  if (!isRecord(conditions)) return undefined;
  return new Map(
    Object.entries(conditions).map(([id, condition]) => {
      const about = isRecord(condition) ? condition.about : undefined;
      const rules =
        isRecord(condition) && Array.isArray(condition.rules)
          ? condition.rules
          : [];
      const functions = rules.flatMap((rule: unknown) =>
        isRecord(rule) &&
        rule.type === 'function' &&
        isRecord(rule.options) &&
        typeof rule.options.function === 'string'
          ? [rule.options.function]
          : [],
      );
      return [
        id,
        {
          ...(typeof about === 'string' && {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- raw protocol data; `ConditionSchema` holds `about` to its roles, and a role the text is not shown with is refused where the condition is used
            about: about as DynamicValueRole,
          }),
          ...(functions.length > 0 && { functions }),
        },
      ];
    }),
  );
};

/**
 * The dynamic attributes a stage or a node type's label declares, as a site
 * sees them: by id. A definition that the schema refuses is left out; the
 * schema reports it where it is declared.
 */
export const dynamicAttributesContextOf = (
  dynamicAttributes: unknown,
): DynamicValueSiteContext['dynamicAttributes'] => {
  if (!isRecord(dynamicAttributes)) return undefined;
  return new Map(
    Object.entries(dynamicAttributes).flatMap(([id, definition]) => {
      const parsed = DynamicAttributeSchema.safeParse(definition);
      return parsed.success ? [[id, parsed.data] as const] : [];
    }),
  );
};

/**
 * What the text at `path` (from the protocol's root) can show: a stage's
 * text, as its site says (`dynamicValueContextFor`), or the wording of a
 * codebook entity type's Label or dynamic attribute
 * (`codebookDefinitionValidationContext`). Undefined for text that is
 * neither: LEGACY(W3-E) a node type's own label is checked by
 * `findNodeLabelProblems`.
 */
const siteContextOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  path: readonly (string | number)[],
  site: DynamicValueSite,
): DynamicValueSiteContext | undefined => {
  const [root, second, third, fourth] = path;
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
  if (root !== 'codebook' || site !== 'dynamicAttribute') return undefined;
  if (second === 'ego' && third === 'dynamicAttributes') {
    return codebookDefinitionValidationContext(protocol.codebook, 'ego');
  }
  if (
    (second === 'node' || second === 'edge') &&
    typeof third === 'string' &&
    (fourth === 'dynamicAttributes' ||
      (second === 'node' && fourth === 'label'))
  ) {
    return codebookDefinitionValidationContext(
      protocol.codebook,
      second,
      third,
    );
  }
  return undefined;
};

/**
 * Every problem with the dynamic values a protocol's stages show, and that
 * the wording of its codebook entity types' Labels and dynamic attributes
 * shows: at each site, in each language, a name that refers to nothing (no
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
        (hit.arguments !== undefined &&
          findDeclaredArgumentProblem(
            message,
            hit.arguments,
            CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
          ) !== undefined) ||
        (hit.format !== undefined &&
          hit.lines !== undefined &&
          hit.arguments === undefined &&
          findContentDocumentTextProblem(message, {
            format: hit.format,
            lines: hit.lines,
            fieldBlocks: hit.fieldBlocks,
          }) !== undefined)
      ) {
        continue;
      }
      const problem = findSiteMessageProblem(
        message,
        context,
        locale,
        undefined,
        hit.arguments,
      );
      if (problem !== undefined) {
        problems.push({ path: [...hit.path, locale], message: problem });
      }
    }
  }
  return problems;
};
