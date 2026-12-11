import type {
  LocalizationDeclaration,
  Stage,
  StructuralCodebook,
} from '@codaco/protocol-validation';
import type { VariableValue, NcEdge, NcNode } from '@codaco/shared-consts';

import type { ValueGenerator } from '../ValueGenerator.ts';
import type { ResolvedGenerationConfig } from './config.ts';
import type { EntityScopeRef } from './constraints/generateEntityAttributes.ts';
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
  /**
   * The language whose forms the participant reads (see `generateNetwork`'s
   * `formLanguage`).
   */
  formLanguage: string;
  /**
   * The protocol's languages, which say what language a form falls back to
   * (see `generateNetwork`'s `localization`).
   */
  formLocalization: LocalizationDeclaration;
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
  /**
   * The variables of each edge type that an edge is not given when it is
   * created, because the forms that ask them ask them only inside a logic
   * block (`edgeVariablesAskedWhenShown`). An edge type without an entry is
   * given every variable.
   */
  edgeVariablesAskedWhenShown: ReadonlyMap<string, ReadonlySet<string>>;
  /**
   * Each node type's rules that the interview checks at some point
   * (`checkedConstraints`), which say which `unique` slots a value that a node
   * is given rather than drawn is held in (`uniqueSlotsHeldEqual`). A type
   * without an entry reads its `entityConstraints`.
   */
  checkedNodeConstraints?: ReadonlyMap<string, EntityConstraints>;
  /**
   * What each of the stages after the one running may write on an entity of
   * `ref`, in interview order (`writtenAfter`). A draw keeps the rules that
   * those stages check against the values that it draws
   * (`presentConstraints`). Absent outside a run of the stages.
   */
  writtenLater?: (ref: EntityScopeRef) => readonly ReadonlySet<string>[];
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
};
