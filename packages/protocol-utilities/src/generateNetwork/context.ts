import type { Stage, StructuralCodebook } from '@codaco/protocol-validation';
import type { VariableValue, NcEdge, NcNode } from '@codaco/shared-consts';

import type { ValueGenerator } from '../ValueGenerator.ts';
import type { ResolvedGenerationConfig } from './config.ts';
import type { EntityConstraints } from './constraints/types.ts';
import type { UniqueRegistry } from './constraints/uniqueRegistry.ts';

/**
 * The concrete member of the {@link Stage} discriminated union for a given
 * `type` literal (or union of literals), for typing per-stage handlers.
 */
export type StageOfType<T extends Stage['type']> = Extract<Stage, { type: T }>;

/**
 * Read-mostly inputs threaded through every generation helper, so utility
 * functions read the resolved config and shared roster state without long
 * positional parameter lists.
 */
export type GenerationContext = {
  codebook: StructuralCodebook;
  valueGen: ValueGenerator;
  config: ResolvedGenerationConfig;
  /** Roster rows already drawn into the network, shared across stages. */
  usedRosterUids: Set<string>;
  /** Pre-parsed roster rows keyed by stage id (see `generateNetwork`). */
  externalData: Record<string, NcNode[]> | undefined;
  respectSkipLogicAndFiltering: boolean;
  /** Values already issued for `unique` variables, keyed by entity scope. */
  uniqueRegistry: UniqueRegistry;
  /**
   * Each entity type's constraint descriptors, built once per run. Resolving
   * them per entity would rebuild the same descriptors for every node drawn.
   */
  entityConstraints: {
    ego: EntityConstraints;
    node: Map<string, EntityConstraints>;
    edge: Map<string, EntityConstraints>;
  };
};

/**
 * The network accumulated as stages run. Handlers mutate it in place.
 */
export type NetworkDraft = {
  egoUid: string;
  egoAttributes: Record<string, VariableValue>;
  nodes: NcNode[];
  edges: NcEdge[];
  /** Stage metadata keyed by stage index. */
  stageMetadata: Record<string, unknown>;
  /**
   * What each Sociogram's prompts wrote by connecting and highlighting nodes,
   * keyed by stage id, so that an in-progress Sociogram can undo its own
   * writes on the nodes it leaves unplaced without touching what other stages
   * wrote.
   */
  sociogramWrites: Map<string, SociogramWrites>;
};

/** A variable's value before a Sociogram wrote it, and the value it wrote. */
type AttributeWrite = {
  before: VariableValue | undefined;
  written: VariableValue | undefined;
};

export type SociogramWrites = {
  edges: NcEdge[];
  attributes: Map<NcNode, Map<string, AttributeWrite>>;
};
