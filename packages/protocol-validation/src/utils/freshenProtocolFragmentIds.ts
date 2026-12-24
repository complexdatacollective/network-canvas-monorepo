import { z } from 'zod';

import {
  attributeIdNamed,
  dynamicValueNameFor,
  optionCaseKey,
  optionIdFromCaseKey,
  parseDynamicValueName,
  rewriteDynamicValueReferences,
} from '../schemas/9/dynamic-values.ts';
import {
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
} from '../schemas/9/functions.ts';
import {
  createProtocolObjectId,
  isProtocolObjectId,
  type ProtocolObjectId,
} from '../schemas/9/protocol-object-id.ts';
import { stageRulesOf } from '../schemas/9/rule-sites.ts';
import { stageSchema } from '../schemas/9/stages/index.ts';
import { collectLocalizedStringsFromSchema } from './collectLocalizedStrings.ts';
import {
  formPathOfField,
  renameKeys,
  rewriteFieldBlockReferences,
  rewriteStageReferences,
  setObjectIdAt,
  unshareObjects,
  valueAt,
} from './protocolObjectIdRewrite.ts';
import { findMarkedObjects } from './protocolObjectIds.ts';

export type FreshenedProtocolFragment<T> = {
  fragment: T;
  /**
   * Each id that was replaced, mapped to the id that replaced its first
   * occurrence in the fragment. Condition and function keys are included.
   */
  idMap: Map<string, ProtocolObjectId>;
};

const stagesSchema = z.array(stageSchema);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * An option by its attribute as well as its id: two attributes' options may
 * share an id, and text names an option only through the attribute or dynamic
 * attribute that it belongs to.
 */
const optionKey = (attributeId: string, optionId: string) =>
  JSON.stringify([attributeId, optionId]);

const startsWith = (
  path: readonly (string | number)[],
  prefix: readonly (string | number)[],
) => prefix.every((step, index) => path[index] === step);

/** The name of the function that `name` names, once renamed by `renames`. */
const renamedFunctionName = (
  name: string,
  renames: ReadonlyMap<string, string> | undefined,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  if (parsed?.kind !== 'function') return undefined;
  const renamed = renames?.get(parsed.id);
  return renamed === undefined
    ? undefined
    : dynamicValueNameFor({ ...parsed, id: renamed });
};

/**
 * A copy of `fragment` (a stage, an array of stages, or any part of a
 * protocol described by `schema`) that can be added to a protocol whose
 * object ids are `destinationIds` without repeating one. An id is kept when
 * it is a UUID that neither the destination nor an earlier object in the
 * fragment holds; every other id, and every missing one, is replaced with a
 * new random id. Stage references inside the fragment that named a replaced
 * stage name its replacement.
 *
 * The conditions and functions of each stage in the fragment are treated
 * alike, by their keys, and so are the options of the attributes and dynamic
 * attributes in it, by their ids. Text in the fragment that names a
 * replaced condition (`condition_<id>`) or function (`function_<id>`), or
 * gives a version for a replaced option of an attribute, names its
 * replacement; so does a rule that compares a replaced function (in a
 * condition, skip logic, a filter, a preset or a side panel), a function
 * that reads a replaced function's result, a dynamic attribute whose value is a
 * replaced option, and a form's text that places a replaced field. `fragment`
 * is not changed.
 *
 * The conditions and functions of an owner in the codebook are unique only
 * within it, and are named only by its own definitions: they keep their keys,
 * and so do its definitions. Every node type created with the starting Label has the
 * same ones (`withDefaultNodeLabel`).
 */
export const freshenProtocolFragmentIds = <T>(
  fragment: T,
  destinationIds: Iterable<string>,
  schema: z.ZodType = Array.isArray(fragment) ? stagesSchema : stageSchema,
): FreshenedProtocolFragment<T> => {
  const taken = new Set<string>(destinationIds);
  const idMap = new Map<string, ProtocolObjectId>();
  const stageRenames = new Map<string, string>();
  // By `optionKey`: two variables' options may share an id.
  const optionRenames = new Map<string, string>();
  // The attributes that those options are of. The value of a dynamic attribute
  // names its own options.
  const renamedOptionOwners = new Map<
    string,
    { attributeId: string; path: readonly (string | number)[] }
  >();
  const stagePaths: (string | number)[][] = [];
  // By form: a form's text names only its own fields.
  const fieldRenames = new Map<
    string,
    { formPath: readonly (string | number)[]; renames: Map<string, string> }
  >();
  const copy = structuredClone(fragment);
  unshareObjects(copy);

  const seen = new Set<string>();
  const seenOnStages = new Set<string>();
  for (const { id, path, objectKind } of findMarkedObjects(schema, copy)) {
    const firstOccurrence = id !== undefined && !seen.has(id);
    // A stage reference only ever names a stage, so an earlier prompt or rule
    // holding the same id must not stop the stage's rename being recorded.
    const firstStageOccurrence =
      objectKind === 'stage' && id !== undefined && !seenOnStages.has(id);
    if (id !== undefined) seen.add(id);
    if (objectKind === 'stage' && id !== undefined) seenOnStages.add(id);
    if (objectKind === 'stage') stagePaths.push(path.slice(0, -1));
    if (id !== undefined && isProtocolObjectId(id) && !taken.has(id)) {
      taken.add(id);
      continue;
    }
    // A random UUID never repeats one already taken in practice.
    const fresh = createProtocolObjectId();
    taken.add(fresh);
    setObjectIdAt(copy, path.slice(0, -1), fresh);
    if (id !== undefined && firstOccurrence) idMap.set(id, fresh);
    if (id !== undefined && firstStageOccurrence) stageRenames.set(id, fresh);
    if (objectKind === 'formField' && id !== undefined) {
      const formPath = formPathOfField(path);
      const key = JSON.stringify(formPath);
      const form = fieldRenames.get(key) ?? { formPath, renames: new Map() };
      if (!form.renames.has(id)) form.renames.set(id, fresh);
      fieldRenames.set(key, form);
    }
    // An option's id is at
    // `[…, 'variables' or 'dynamicAttributes', <id>, 'options', <index>, 'id']`.
    const attributeId = objectKind === 'option' ? path.at(-4) : undefined;
    if (id !== undefined && typeof attributeId === 'string') {
      const key = optionKey(attributeId, id);
      if (!optionRenames.has(key)) optionRenames.set(key, fresh);
      renamedOptionOwners.set(JSON.stringify(path.slice(0, -3)), {
        attributeId,
        path: path.slice(0, -3),
      });
    }
  }

  rewriteStageReferences(schema, copy, (id) => stageRenames.get(id));
  for (const { formPath, renames } of fieldRenames.values()) {
    rewriteFieldBlockReferences(copy, formPath, renames);
  }

  for (const { attributeId, path } of renamedOptionOwners.values()) {
    const value = valueAt(copy, [...path, 'value']);
    if (!isRecord(value)) continue;
    const cases: unknown[] = Array.isArray(value.cases) ? value.cases : [];
    for (const chosen of [
      ...cases.map((each) => valueAt(each, ['value'])),
      value.otherwise,
    ]) {
      if (!isRecord(chosen) || typeof chosen.option !== 'string') continue;
      chosen.option =
        optionRenames.get(optionKey(attributeId, chosen.option)) ??
        chosen.option;
    }
  }

  // The texts that may name conditions and options. Each stage declares the
  // conditions that its text names.
  const texts = collectLocalizedStringsFromSchema(schema, copy).filter(
    (hit) => hit.dynamicValues !== undefined,
  );
  // A condition's key is unique only among the conditions of its stage, not
  // across the protocol: two stages may each declare a
  // condition with one key, and text names only the conditions declared
  // beside it. So each owner's renames are kept apart, and each text is
  // rewritten by the renames of the owner that declares its conditions. A
  // key is still replaced when it is not a UUID, or is an id taken by the
  // destination or by an earlier object or condition in the fragment, so
  // that `idMap` names each replaced key once.
  const conditionRenames = new Map<string, Map<string, string>>();
  // Functions are keyed like conditions, and kept apart by owner for the
  // same reason.
  const functionRenames = new Map<string, Map<string, string>>();
  const renameOwnKeys = (record: Record<string, unknown>) => {
    const renames = new Map<string, string>();
    for (const key of Object.keys(record)) {
      if (isProtocolObjectId(key) && !taken.has(key)) {
        taken.add(key);
        continue;
      }
      const fresh = createProtocolObjectId();
      taken.add(fresh);
      renames.set(key, fresh);
      if (!idMap.has(key)) idMap.set(key, fresh);
    }
    renameKeys(record, renames);
    return renames;
  };
  for (const owner of stagePaths) {
    const conditions = valueAt(copy, [...owner, 'conditions']);
    if (isRecord(conditions)) {
      conditionRenames.set(JSON.stringify(owner), renameOwnKeys(conditions));
    }
    const functions = valueAt(copy, [...owner, 'functions']);
    if (isRecord(functions)) {
      functionRenames.set(JSON.stringify(owner), renameOwnKeys(functions));
    }
  }

  // A rule names a function of its owner, wherever the stage has the rule, and
  // a function the result of another.
  for (const owner of stagePaths) {
    const renames = functionRenames.get(JSON.stringify(owner));
    if (renames === undefined || renames.size === 0) continue;
    const stage = valueAt(copy, owner);
    const conditions = valueAt(stage, ['conditions']);
    const rules = [
      ...stageRulesOf(stage).flatMap((at) => at.rules),
      ...Object.values(isRecord(conditions) ? conditions : {}).flatMap(
        (condition): unknown[] =>
          isRecord(condition) && Array.isArray(condition.rules)
            ? condition.rules
            : [],
      ),
    ];
    for (const rule of rules) {
      if (
        !isRecord(rule) ||
        rule.type !== 'function' ||
        !isRecord(rule.options) ||
        typeof rule.options.function !== 'string'
      ) {
        continue;
      }
      rule.options.function =
        renames.get(rule.options.function) ?? rule.options.function;
    }
    const functions = valueAt(stage, ['functions']);
    for (const use of isRecord(functions) ? Object.values(functions) : []) {
      if (!isRecord(use) || typeof use.function !== 'string') continue;
      const kind = FUNCTION_KINDS.find((each) => each === use.function);
      if (kind === undefined) continue;
      // Every value of a parameter stored as `{ value }` may name another use.
      for (const { key } of FUNCTION_DEFINITIONS[kind].parameters) {
        const stored = use[key];
        const values: unknown[] = Array.isArray(stored) ? stored : [stored];
        for (const parameter of values) {
          if (!isRecord(parameter) || typeof parameter.value !== 'string') {
            continue;
          }
          parameter.value =
            renamedFunctionName(parameter.value, renames) ?? parameter.value;
        }
      }
    }
  }

  for (const hit of texts) {
    // The innermost owner holding the text declares the conditions it names.
    const owner = stagePaths
      .filter((path) => startsWith(hit.path, path))
      .reduce<(string | number)[] | undefined>(
        (innermost, path) =>
          innermost === undefined || path.length > innermost.length
            ? path
            : innermost,
        undefined,
      );
    const renames =
      owner === undefined
        ? undefined
        : conditionRenames.get(JSON.stringify(owner));
    const ownFunctionRenames =
      owner === undefined
        ? undefined
        : functionRenames.get(JSON.stringify(owner));
    const translations = valueAt(copy, hit.path);
    if (!isRecord(translations)) continue;
    for (const [locale, message] of Object.entries(translations)) {
      if (typeof message !== 'string') continue;
      translations[locale] = rewriteDynamicValueReferences(message, {
        name: (name) => {
          const parsed = parseDynamicValueName(name);
          if (parsed?.kind === 'function') {
            return renamedFunctionName(name, ownFunctionRenames);
          }
          if (parsed?.kind !== 'condition') return undefined;
          const renamed = renames?.get(parsed.conditionId);
          return renamed === undefined
            ? undefined
            : dynamicValueNameFor({ ...parsed, conditionId: renamed });
        },
        caseKey: (name, key) => {
          const parsed = parseDynamicValueName(name);
          const optionId = optionIdFromCaseKey(key);
          const attributeId =
            parsed === undefined ? undefined : attributeIdNamed(parsed);
          if (attributeId === undefined || optionId === undefined) {
            return undefined;
          }
          const renamed = optionRenames.get(optionKey(attributeId, optionId));
          return renamed === undefined ? undefined : optionCaseKey(renamed);
        },
      });
    }
  }
  return { fragment: copy, idMap };
};
