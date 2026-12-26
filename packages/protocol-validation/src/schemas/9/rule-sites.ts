import { isRecord, valueAtPath } from '@codaco/shared-consts';

import {
  type ContextualAttribute,
  contextualAttributeDefinition,
  type ContextualAttributeRefusal,
} from './contextual-attributes.ts';
import type { DynamicValueRole } from './dynamic-value-names.ts';
import type { FilterRule } from './filters/filter.ts';
import type { Stage } from './stages/index.ts';

/**
 * The places outside a condition that contain rules. Sort rules compare
 * nothing, and have a table of their own (`sort-sites.ts`):
 * - `skipLogic`, the skip logic of a stage;
 * - `stageFilter`, the filter of the nodes and edges of a stage;
 * - `presetFilter`, the filter of a preset of a Narrative;
 * - `panelNetwork`, the filter of a side panel that lists the nodes of the
 *   interview;
 * - `panelDataFile`, the filter of a side panel that lists the rows of a data
 *   file.
 */
export type RuleSite =
  | 'skipLogic'
  | 'stageFilter'
  | 'presetFilter'
  | 'panelNetwork'
  | 'panelDataFile';

/**
 * What the rules at one site can be about. Every site can have rules about a
 * node.
 */
export type RuleSiteDefinition = Readonly<{
  edge: boolean;
  ego: boolean;
  /** Whether a rule can compare a dynamic attribute of the interview. */
  interview: boolean;
  /**
   * Whether a rule about a node, an edge or the participant can compare a
   * dynamic attribute of that entity.
   */
  dynamicAttributes: boolean;
  /**
   * Which functions a rule can compare, by the roles that they read
   * (`functionRolesRead`):
   * - `none`, no function;
   * - `interview`, one that reads nothing but the participant and the
   *   interview;
   * - `entity`, one that reads exactly one of `node` and `edge` (the node or
   *   the edge that is filtered), and otherwise only the participant and the
   *   interview, because the result of any other is the same for every node;
   * - `any`, one that reads nothing but the listed node, the participant and
   *   the interview.
   */
  function: 'none' | 'interview' | 'entity' | 'any';
  /**
   * What the contextual attributes that a rule can compare are about: `node`, the
   * node that is filtered, or `interview` (`contextualRuleRefusal`).
   */
  contextual: readonly ('node' | 'interview')[];
}>;

const ENTITY_FILTER: RuleSiteDefinition = {
  edge: true,
  ego: false,
  interview: false,
  dynamicAttributes: true,
  function: 'entity',
  contextual: ['node'],
};

/**
 * What the rules at each site can be about: the one table that the schema and
 * Architect's rule editor both read. A value that is the same for every node
 * cannot filter nodes, and a rule about a row of a data file can test only
 * what the file provides.
 */
export const RULE_SITES: Readonly<Record<RuleSite, RuleSiteDefinition>> = {
  skipLogic: {
    edge: true,
    ego: true,
    interview: true,
    dynamicAttributes: true,
    function: 'interview',
    contextual: ['interview'],
  },
  stageFilter: ENTITY_FILTER,
  presetFilter: ENTITY_FILTER,
  panelNetwork: {
    edge: true,
    ego: true,
    interview: true,
    dynamicAttributes: true,
    function: 'any',
    contextual: ['node', 'interview'],
  },
  panelDataFile: {
    edge: false,
    ego: false,
    interview: false,
    dynamicAttributes: false,
    function: 'none',
    contextual: [],
  },
};

/**
 * Whether a rule at `site` can compare a function that reads `roles`
 * (`functionRolesRead`), as `RULE_SITES` says.
 */
export const ruleSiteAllowsFunction = (
  site: RuleSite,
  roles: ReadonlySet<DynamicValueRole>,
): boolean => {
  const readsOnly = (...offered: DynamicValueRole[]) =>
    [...roles].every((role) => offered.includes(role));
  const allowed = RULE_SITES[site].function;
  switch (allowed) {
    case 'none':
      return false;
    case 'interview':
      return readsOnly('ego');
    case 'any':
      return readsOnly('node', 'ego');
    case 'entity':
      return (
        readsOnly('node', 'edge', 'ego') &&
        roles.has('node') !== roles.has('edge')
      );
    default: {
      const unhandled: never = allowed;
      throw new Error('Unhandled rule site', { cause: unhandled });
    }
  }
};

/**
 * Why a rule at `site` cannot compare `attribute`, or undefined when it can
 * (`RULE_SITES`). No rule outside a condition compares a node's type, because
 * each rule about a node already names one.
 */
export const contextualRuleRefusal = (
  site: RuleSite,
  attribute: ContextualAttribute,
): ContextualAttributeRefusal | undefined => {
  const { about, sortOnly } = contextualAttributeDefinition(attribute);
  if (sortOnly === true) return 'sortOnly';
  if (site === 'panelDataFile') return 'notInDataFile';
  if (!RULE_SITES[site].contextual.includes(about)) {
    return about === 'node' ? 'aboutNode' : 'sameForAll';
  }
  return attribute === 'nodeType' ? 'typeIsKnown' : undefined;
};

/** The rules at one site of a stage, with where they are, from the stage. */
export type StageRules<Rule> = Readonly<{
  site: RuleSite;
  path: readonly (string | number)[];
  rules: readonly Rule[];
}>;

/**
 * The rules of a stage outside its conditions, by where they are: its skip
 * logic, its filter, the filter of each preset and that of each side panel. A
 * stage that is still being written is read leniently.
 */
export function stageRulesOf(stage: Stage): StageRules<FilterRule>[];
export function stageRulesOf(stage: unknown): StageRules<unknown>[];
export function stageRulesOf(stage: unknown): StageRules<unknown>[] {
  const at = (
    site: RuleSite,
    path: readonly (string | number)[],
  ): StageRules<unknown>[] => {
    const rulesPath = [...path, 'filter', 'rules'];
    const rules = valueAtPath(stage, rulesPath);
    return Array.isArray(rules) ? [{ site, path: rulesPath, rules }] : [];
  };
  const listed = (
    key: 'presets' | 'panels',
    siteOf: (entry: unknown) => RuleSite,
  ) => {
    const entries = valueAtPath(stage, [key]);
    return Array.isArray(entries)
      ? entries.flatMap((entry: unknown, index) =>
          at(siteOf(entry), [key, index]),
        )
      : [];
  };
  return [
    ...at('skipLogic', ['skipLogic']),
    ...at('stageFilter', []),
    ...listed('presets', () => 'presetFilter'),
    ...listed('panels', (panel) =>
      isRecord(panel) && panel.dataSource === 'existing'
        ? 'panelNetwork'
        : 'panelDataFile',
    ),
  ];
}
