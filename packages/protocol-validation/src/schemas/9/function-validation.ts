import { readOwnProperty } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import {
  type DefinitionOwner,
  definitionOwnersOf,
  ownerDefinitionOf,
  ownerPath,
} from './codebook/owners.ts';
import type { ValuesCodebook } from './codebook/values-codebook.ts';
import type { DynamicValueRole } from './dynamic-value-names.ts';
import {
  type SiteHit,
  stageDynamicValueContext,
} from './dynamic-value-validation.ts';
import {
  dynamicValueTypeOf,
  type DynamicValueSiteContext,
  parseDynamicValueName,
  stageRoleName,
  VALUE_TYPE_NAMES,
} from './dynamic-values.ts';
import {
  describeFunction,
  type FunctionInput,
  functionInputs,
  functionNamed,
  functionParameterDefinition,
  type Functions,
  type FunctionUse,
  isSortOnly,
  valueReadsFunction,
  valueTypeFits,
} from './functions.ts';
import { ownerValueOf } from './owner-values.ts';
import { stageRulesOf } from './rule-sites.ts';
import { stageSortRulesOf } from './sort-sites.ts';
import { stageTextPlace } from './stage-capabilities.ts';
import type { Stage } from './stages/index.ts';
import { encryptedAnswerReadBy, type TextReadPlace } from './text-reads.ts';
import {
  functionNamesInRules,
  functionNamesInSortRules,
  usedDefinitionsOf,
} from './used-definitions.ts';
import type { VariableType } from './variables/types.ts';

type Path = readonly (string | number)[];

/**
 * A problem with one use of a function. `encryptedControl` is a parameter that
 * decides what the function reads or how much it keeps, and that reads an
 * encrypted answer; `functionInvalid` is any other.
 */
type FunctionProblem = Readonly<{
  path: Path;
  code: 'functionInvalid' | 'encryptedControl';
  message: string;
}>;

/** The English label of the parameter that `input` is of. */
const parameterLabelOf = (use: FunctionUse, input: FunctionInput): string =>
  functionParameterDefinition(use.function, input.key)?.label ?? input.key;

/**
 * Why a parameter refuses a value of another type, as the end of a sentence
 * that starts with the function's name: what it takes, and what can give
 * that. Only a function that a stage's text uses can read an interview
 * attribute.
 */
const wrongTypeProblem = (
  use: FunctionUse,
  input: FunctionInput,
  interviewAttributes: boolean,
): string => {
  const value = VALUE_TYPE_NAMES[input.values];
  return `can only take ${value} as "${parameterLabelOf(use, input)}": an attribute or a dynamic attribute that contains ${value}, ${
    interviewAttributes && input.values === 'text'
      ? 'an interview attribute, '
      : ''
  }or the result of a function that gives ${value}`;
};

/** Why a function that only a sort rule can use (`isSortOnly`) is refused. */
const sortOnlyProblem = (use: FunctionUse) => ({
  key: 'function',
  message: `${functionNamed(use)} can only be used in a sort rule.`,
});

/**
 * How the uses of functions of one owner are checked: `useProblem` is why the
 * owner cannot use a function at all, and `inputProblem` why it cannot give a
 * value to a parameter, as the end of a sentence that starts with the
 * function's name; `readsEncrypted` is whether the value that a parameter names
 * reads an encrypted answer.
 */
type OwnerChecks = Readonly<{
  codebook: ValuesCodebook;
  functions: Functions;
  useProblem: (
    id: string,
    use: FunctionUse,
  ) => Readonly<{ key: string; message: string }> | undefined;
  inputProblem: (
    id: string,
    use: FunctionUse,
    input: FunctionInput,
  ) => string | undefined;
  readsEncrypted: (id: string, input: FunctionInput) => boolean;
}>;

/**
 * Every problem with the uses of functions of one owner, with paths from the
 * owner (`['functions', id, …]`):
 * - the owner can use the function (`useProblem`);
 * - Number of nodes counts a node type of the codebook;
 * - each parameter that reads a value reads one that the owner can read, of
 *   the type that the parameter takes (`inputProblem`), and not the result of a
 *   function that only a sort rule can use;
 * - a parameter that decides what a function reads or how much it keeps
 *   (`control`) reads no encrypted answer, in any way: that answer is not known
 *   before the participant enters their passphrase, and an export never knows
 *   it. One that only tests whether there is an answer does not read it;
 * - the result of a use is a parameter of at most one other use, once, so
 *   that the editor can show each use inside the one that reads it;
 * - no function reads its own result through other functions. A function that
 *   does so through a dynamic attribute is a problem of the dynamic attribute
 *   (`findDefinitionCycles`).
 */
const functionProblemsOf = ({
  codebook,
  functions,
  useProblem,
  inputProblem,
  readsEncrypted,
}: OwnerChecks): FunctionProblem[] => {
  const problems: FunctionProblem[] = [];
  // The uses whose result is already a parameter of another use.
  const parameterOf = new Set<string>();
  for (const [id, use] of Object.entries(functions)) {
    const path = ['functions', id];
    const refused = useProblem(id, use);
    if (refused !== undefined) {
      problems.push({
        path: [...path, refused.key],
        code: 'functionInvalid',
        message: refused.message,
      });
      continue;
    }
    if (
      use.function === 'numberOfNodes' &&
      !Object.hasOwn(codebook.node ?? {}, use.nodeType)
    ) {
      problems.push({
        path: [...path, 'nodeType'],
        code: 'functionInvalid',
        message: `${functionNamed(use)} counts the nodes of a node type that no longer exists.`,
      });
      continue;
    }
    let refusedInput = false;
    const refuse = (
      input: FunctionInput,
      code: FunctionProblem['code'],
      message: string,
    ) => {
      problems.push({ path: [...path, ...input.path, 'value'], code, message });
      refusedInput = true;
    };
    for (const input of functionInputs(use)) {
      const problem = inputProblem(id, use, input);
      if (problem !== undefined) {
        refuse(input, 'functionInvalid', `${functionNamed(use)} ${problem}.`);
        continue;
      }
      if (input.effect === 'control' && readsEncrypted(id, input)) {
        refuse(
          input,
          'encryptedControl',
          `${functionNamed(use)} cannot use the answer to an encrypted attribute as "${parameterLabelOf(use, input)}", because that answer cannot be read without the participant’s passphrase.`,
        );
        continue;
      }
      const parsed = parseDynamicValueName(input.name);
      if (parsed?.kind !== 'function') continue;
      const read = readOwnProperty(functions, parsed.id);
      if (read !== undefined && isSortOnly(read)) {
        refuse(
          input,
          'functionInvalid',
          `${functionNamed(use)} cannot use the result of ${describeFunction(read)}, which can only be used in a sort rule.`,
        );
        continue;
      }
      if (parameterOf.has(parsed.id)) {
        refuse(
          input,
          'functionInvalid',
          'The result of a function can be a parameter of only one other function.',
        );
      } else {
        parameterOf.add(parsed.id);
      }
    }
    if (refusedInput) continue;
    const cycle = functionInputs(use).find((input) =>
      valueReadsFunction(input.name, id, functions),
    );
    if (cycle !== undefined) {
      refuse(
        cycle,
        'functionInvalid',
        'A function cannot read its own result, either directly or through other functions.',
      );
    }
  }
  return problems;
};

/** Why no function about a node can be used by each owner that is not one. */
const NOT_ABOUT_A_NODE: Readonly<
  Record<Exclude<DefinitionOwner['entity'], 'node'>, string>
> = {
  edge: 'an edge type’s',
  ego: 'the ego’s',
  interview: 'the interview’s',
};

/** Why the definitions of `owner` cannot use `use`, or undefined when they can. */
const codebookUseProblem = (
  use: FunctionUse,
  { entity }: DefinitionOwner,
): Readonly<{ key: string; message: string }> | undefined => {
  if (isSortOnly(use)) return sortOnlyProblem(use);
  if (!('about' in use)) return undefined;
  if (entity === 'node') {
    return use.about === 'node'
      ? undefined
      : {
          key: 'about',
          message: `In a node type’s label and dynamic attributes, ${describeFunction(use)} must be about the node that they describe.`,
        };
  }
  return {
    key: 'function',
    message: `${functionNamed(use)} is about a node, so ${NOT_ABOUT_A_NODE[entity]} dynamic attributes cannot use it.`,
  };
};

/**
 * Every problem with the uses of functions that one owner of definitions in the
 * codebook declares (`functionProblemsOf`), with paths from the owner. Its
 * functions read only what its dynamic attributes do (`ownerValueOf`), and only
 * a node type has functions about a node, which is the node itself.
 */
export const findOwnerFunctionProblems = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
): readonly FunctionProblem[] =>
  functionProblemsOf({
    codebook,
    functions: ownerDefinitionOf(codebook, owner)?.functions ?? {},
    useProblem: (_id, use) => codebookUseProblem(use, owner),
    inputProblem: (_id, use, input) => {
      const value = ownerValueOf(codebook, owner, input.name);
      if ('problem' in value) return value.problem;
      return valueTypeFits(value.type, input.values)
        ? undefined
        : wrongTypeProblem(use, input, false);
    },
    readsEncrypted: (_id, input) =>
      encryptedAnswerReadBy(
        input.name,
        { kind: 'codebook', ...owner },
        codebook,
      ) !== undefined,
  });

/**
 * Where a stage's function is used, which decides what it can read: in the
 * stage's text and conditions, by the roles that some text on the stage refers
 * to, each of the stage's own types; or in a rule of its skip logic or a filter,
 * by the roles `node` and `edge` of whatever is filtered, which can be of any
 * type, and without the interview attributes and contextual values, which only
 * text is given; or in a sort rule (`sort`), as in a rule, of the node that is
 * sorted.
 */
type StageUse = 'text' | 'rules' | 'sort';

/** What uses a function that is not in text, in a problem. */
const USED_BY: Readonly<Record<Exclude<StageUse, 'text'>, string>> = {
  rules: 'a rule of skip logic or of a filter',
  sort: 'a sort rule',
};

/** The variables or dynamic attributes of every type of the kind of `role`. */
const everyTypeOf = (codebook: ValuesCodebook, role: DynamicValueRole) =>
  role === 'ego'
    ? codebook.ego === undefined
      ? []
      : [codebook.ego]
    : Object.values(codebook[role === 'edge' ? 'edge' : 'node'] ?? {});

/** The type of the attribute or dynamic attribute `id` of an entity of `role`. */
const typeInAnyType = (
  codebook: ValuesCodebook,
  role: DynamicValueRole,
  key: 'variables' | 'dynamicAttributes',
  id: string,
): VariableType | undefined => {
  for (const definition of everyTypeOf(codebook, role)) {
    const record = definition[key];
    if (record !== undefined && Object.hasOwn(record, id)) {
      return record[id]?.type;
    }
  }
  return undefined;
};

/**
 * Why a stage's function cannot be about, or read a value of, `role`: no
 * text on the stage refers to it, so the function could never be read
 * during the interview.
 */
const notOnStage = (role: DynamicValueRole): string =>
  `${stageRoleName(role)}, but no wording on this stage refers to ${
    role === 'ego' ? 'them' : role === 'edge' ? 'that edge' : 'that node'
  }`;

/**
 * Why a function of a stage, used in `use`, cannot give the value `input.name`
 * to a parameter, or undefined when it can. `context` is what the stage's text
 * can show. Whether each site that shows the function can read it is checked
 * where it is shown (`dynamicValueStatus`), and whether each rule that compares
 * or sorts by it is allowed to, where the rule is (`validateRules`,
 * `validateSortRules`).
 */
const stageInputProblem = (
  input: FunctionInput,
  usedIn: StageUse,
  {
    codebook,
    context,
    wrongType,
  }: Readonly<{
    codebook: ValuesCodebook;
    context: DynamicValueSiteContext;
    wrongType: string;
  }>,
): string | undefined => {
  const parsed = parseDynamicValueName(input.name);
  if (parsed === undefined) return wrongType;
  if (parsed.kind === 'label') return 'cannot read a label';
  // Only text is given these values. Nothing supplies them to a rule.
  if (
    usedIn !== 'text' &&
    (parsed.kind === 'contextual' || parsed.kind === 'intrinsic')
  ) {
    return `cannot read ${
      parsed.kind === 'contextual'
        ? 'a contextual attribute'
        : 'an interview attribute'
    }, because ${USED_BY[usedIn]} uses the function`;
  }
  // The wording that shows the function binds the name.
  if (parsed.kind === 'contextual') return undefined;
  if (
    usedIn === 'text' &&
    'role' in parsed &&
    !context.roles.has(parsed.role)
  ) {
    return `reads a value of ${notOnStage(parsed.role)}`;
  }
  const type = (() => {
    if (parsed.kind === 'attribute' || parsed.kind === 'dynamicAttribute') {
      const [key, id] =
        parsed.kind === 'attribute'
          ? (['variables', parsed.variableId] as const)
          : (['dynamicAttributes', parsed.id] as const);
      const anywhere = typeInAnyType(codebook, parsed.role, key, id);
      const what =
        parsed.kind === 'attribute' ? 'an attribute' : 'a dynamic attribute';
      if (anywhere === undefined) {
        return { problem: `reads ${what} that no longer exists` };
      }
      return usedIn !== 'text' ||
        dynamicValueTypeOf(parsed, context) !== undefined
        ? anywhere
        : {
            problem: `reads ${what} that the wording on this stage cannot read, because the wording does not refer to a ${parsed.role === 'edge' ? 'single edge type' : 'single node type'} that has it`,
          };
    }
    const found = dynamicValueTypeOf(parsed, context);
    if (found !== undefined) return found;
    if (parsed.kind === 'function') {
      return { problem: 'reads a function that no longer exists' };
    }
    return parsed.kind === 'interviewDynamicAttribute'
      ? { problem: 'reads a dynamic attribute that no longer exists' }
      : undefined;
  })();
  if (typeof type === 'object') return type.problem;
  return type !== undefined && valueTypeFits(type, input.values)
    ? undefined
    : wrongType;
};

/**
 * Every problem with the uses of functions that a stage declares
 * (`functionProblemsOf`), with paths from the stage. `roles` are those that some
 * text on the stage refers to, and `names` the values that its text names. A
 * function that is used in several ways must be valid in each; one that nothing
 * uses is checked as text would use it, except that a function that only a sort
 * rule can use is not refused until something else uses it.
 */
const stageFunctionProblems = (
  stage: Stage,
  codebook: ValuesCodebook,
  roles: ReadonlySet<DynamicValueRole>,
  names: readonly string[],
): readonly FunctionProblem[] => {
  const functions = stage.functions ?? {};
  if (Object.keys(functions).length === 0) return [];
  const context: DynamicValueSiteContext = {
    ...stageDynamicValueContext({ codebook, stage }),
    roles,
  };
  const inText = usedDefinitionsOf(stage, [
    ...names,
    ...Object.values(stage.conditions ?? {}).flatMap(({ rules }) =>
      functionNamesInRules(rules),
    ),
  ]).functions;
  const inRules = usedDefinitionsOf(
    stage,
    stageRulesOf(stage).flatMap(({ rules }) => functionNamesInRules(rules)),
  ).functions;
  const inSortRules = usedDefinitionsOf(
    stage,
    stageSortRulesOf(stage).flatMap(({ rules }) =>
      functionNamesInSortRules(rules),
    ),
  ).functions;
  const usesOf = (id: string): readonly StageUse[] => {
    const others = [
      ...(inRules.has(id) ? (['rules'] as const) : []),
      ...(inSortRules.has(id) ? (['sort'] as const) : []),
    ];
    return inText.has(id) || others.length === 0 ? ['text', ...others] : others;
  };
  const rulePlace: TextReadPlace = { kind: 'stage', functions };
  const places: Readonly<Record<StageUse, TextReadPlace>> = {
    text: stageTextPlace(stage),
    rules: rulePlace,
    sort: rulePlace,
  };
  return functionProblemsOf({
    codebook,
    functions,
    useProblem: (id, use) => {
      if (isSortOnly(use)) {
        return inText.has(id) || inRules.has(id)
          ? sortOnlyProblem(use)
          : undefined;
      }
      return 'about' in use &&
        usesOf(id).includes('text') &&
        !roles.has(use.about)
        ? {
            key: 'about',
            message: `${functionNamed(use)} is about ${notOnStage(use.about)}.`,
          }
        : undefined;
    },
    inputProblem: (id, use, input) => {
      for (const usedIn of usesOf(id)) {
        const wrongType = wrongTypeProblem(use, input, usedIn === 'text');
        const problem = stageInputProblem(input, usedIn, {
          codebook,
          context,
          wrongType,
        });
        if (problem !== undefined) return problem;
      }
      return undefined;
    },
    readsEncrypted: (id, input) =>
      usesOf(id).some(
        (usedIn) =>
          encryptedAnswerReadBy(input.name, places[usedIn], codebook) !==
          undefined,
      ),
  });
};

/**
 * Every problem with the uses of functions that the protocol's stages and the
 * owners of definitions in its codebook declare (see `functions.ts` and
 * `functionProblemsOf`). A stage's functions may be about, and read, only the
 * roles that some text on the stage refers to (`stageRolesOf`), or, where a rule
 * of its skip logic or a filter, or a sort rule, uses them, what the rule is
 * about.
 *
 * A use that nothing reads is not refused for that alone: a save leaves it
 * out (`withoutUnusedTextDefinitions`). Whether a stage's text can read a
 * function where it shows it (the node that it is about is on screen) is
 * checked where it is shown (`findDynamicValueProblems`). `hits` are the
 * protocol's localized strings (`collectLocalizedStrings`), and `stageRoles` the
 * roles of each stage in them.
 */
export const findFunctionProblems = (
  protocol: Readonly<{
    codebook: ValuesCodebook;
    stages: readonly Stage[];
  }>,
  hits: readonly SiteHit[],
  stageRoles: (stageIndex: number) => ReadonlySet<DynamicValueRole>,
): FunctionProblem[] => {
  const { codebook, stages } = protocol;
  const from = (
    path: Path,
    problems: readonly FunctionProblem[],
  ): FunctionProblem[] =>
    problems.map((problem) => ({
      ...problem,
      path: [...path, ...problem.path],
    }));
  return [
    ...stages.flatMap((stage, index) =>
      from(
        ['stages', index],
        stageFunctionProblems(
          stage,
          codebook,
          stageRoles(index),
          hits.flatMap(({ path, value }) =>
            path[0] === 'stages' && path[1] === index
              ? Object.values(value).flatMap(dynamicValueNamesIn)
              : [],
          ),
        ),
      ),
    ),
    ...definitionOwnersOf(codebook).flatMap((owner) =>
      from(
        ['codebook', ...ownerPath(owner)],
        findOwnerFunctionProblems(codebook, owner),
      ),
    ),
  ];
};
