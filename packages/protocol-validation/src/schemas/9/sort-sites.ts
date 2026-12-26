import { isRecord, valueAtPath } from '@codaco/shared-consts';

import {
  type ContextualAttribute,
  contextualAttributeDefinition,
  type ContextualAttributeRefusal,
} from './contextual-attributes.ts';
import type { DynamicValueRole } from './dynamic-value-names.ts';
import type { StageSortRule } from './filters/sort.ts';
import type { FunctionKind } from './functions.ts';
import type { Stage } from './stages/index.ts';

/**
 * The places that contain sort rules, by what they sort:
 * - `nodes`, nodes of the interview: the nodes that wait to be placed on a
 *   Sociogram or in a bin, and those in a bin;
 * - `dataFile`, the rows of a data file: the items of a Name Generator Roster.
 */
export type SortSite = 'nodes' | 'dataFile';

/** What a rule at one site can sort by, besides an attribute. */
export type SortSiteDefinition = Readonly<{
  /** Whether it can be a dynamic attribute of the node type that is sorted. */
  dynamicAttributes: boolean;
  /**
   * Which functions it can be. Each reads the listed item, by the role `node`,
   * and otherwise only the participant and the interview, because the result of
   * any other is the same for every item:
   * - `any`, every function that does;
   * - `existingOrder`, only "Existing order".
   */
  function: 'any' | 'existingOrder';
}>;

/**
 * What the rules at each site can sort by: the one table that the schema and
 * Architect's editor of sort rules both read. A rule about the rows of a data
 * file can use only the values that the file provides. The order of the rows
 * can be set by a mapped attribute or by "Existing order". Dynamic attributes
 * and other functions cannot be used there. Which contextual attributes each
 * site can use follows from what they are about (`contextualSortRefusal`).
 *
 * It is not part of `RULE_SITES`, whose rules have operators.
 */
export const SORT_SITES: Readonly<Record<SortSite, SortSiteDefinition>> = {
  nodes: { dynamicAttributes: true, function: 'any' },
  dataFile: { dynamicAttributes: false, function: 'existingOrder' },
};

/**
 * Whether a rule at `site` can sort by the function `kind`, used so that it
 * reads `roles` (`functionRolesRead`), as `SORT_SITES` says.
 */
export const sortSiteAllowsFunction = (
  site: SortSite,
  kind: FunctionKind,
  roles: ReadonlySet<DynamicValueRole>,
): boolean =>
  (SORT_SITES[site].function === 'any' || kind === 'existingOrder') &&
  roles.has('node') &&
  [...roles].every((role) => role === 'node' || role === 'ego');

/**
 * Why a rule at `site` cannot sort by `attribute`, or undefined when it can. It
 * must be able to differ between the listed items: a value of the interview is
 * the same for all of them, and the node type is unless `nodeTypes` lists
 * several.
 */
export const contextualSortRefusal = (
  site: SortSite,
  attribute: ContextualAttribute,
  nodeTypes: readonly string[],
): ContextualAttributeRefusal | undefined => {
  const { about, inDataFile } = contextualAttributeDefinition(attribute);
  if (about === 'interview') return 'sameForAll';
  if (site === 'dataFile' && inDataFile !== true) return 'notInDataFile';
  return attribute === 'nodeType' && nodeTypes.length < 2
    ? 'typeIsKnown'
    : undefined;
};

/**
 * Whether `rule` is a sort rule by a function, read leniently, as an editor
 * stores one that is not complete: it names the function that it sorts by.
 */
export const isStoredFunctionSortRule = (
  rule: unknown,
): rule is Record<string, unknown> & { function: string } =>
  isRecord(rule) && typeof rule.function === 'string';

/** The sort rules at one site of a stage, with where they are, from the stage. */
export type StageSortRules<Rule> = Readonly<{
  site: SortSite;
  path: readonly (string | number)[];
  rules: readonly Rule[];
}>;

/** The settings of a prompt that contain sort rules. */
const PROMPT_SORT_KEYS = [
  'sortOrder',
  'bucketSortOrder',
  'binSortOrder',
] as const;

/**
 * Every list of sort rules of a stage, by where it is: those of each prompt,
 * and the order in which a roster starts. A stage that is still being written
 * is read leniently.
 */
export function stageSortRulesOf(stage: Stage): StageSortRules<StageSortRule>[];
export function stageSortRulesOf(stage: unknown): StageSortRules<unknown>[];
export function stageSortRulesOf(stage: unknown): StageSortRules<unknown>[] {
  const at = (
    site: SortSite,
    path: readonly (string | number)[],
  ): StageSortRules<unknown>[] => {
    const rules = valueAtPath(stage, path);
    return Array.isArray(rules) ? [{ site, path, rules }] : [];
  };
  const prompts = valueAtPath(stage, ['prompts']);
  return [
    ...(Array.isArray(prompts) ? prompts : []).flatMap((_prompt, index) =>
      PROMPT_SORT_KEYS.flatMap((key) => at('nodes', ['prompts', index, key])),
    ),
    ...at('dataFile', ['sortOptions', 'sortOrder']),
  ];
}
