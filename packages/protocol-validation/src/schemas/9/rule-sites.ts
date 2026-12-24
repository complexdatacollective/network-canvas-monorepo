/**
 * The places outside a condition that contain rules:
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
}>;

const ENTITY_FILTER: RuleSiteDefinition = {
  edge: true,
  ego: false,
  interview: false,
  dynamicAttributes: true,
  function: 'entity',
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
  },
  stageFilter: ENTITY_FILTER,
  presetFilter: ENTITY_FILTER,
  panelNetwork: {
    edge: true,
    ego: true,
    interview: true,
    dynamicAttributes: true,
    function: 'any',
  },
  panelDataFile: {
    edge: false,
    ego: false,
    interview: false,
    dynamicAttributes: false,
    function: 'none',
  },
};
