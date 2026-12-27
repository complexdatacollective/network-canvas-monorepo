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
import type { UniqueRoom } from './uniqueRoom.ts';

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
  /** The interview's ID and the protocol's name, where the caller gives them. */
  interviewId?: string | undefined;
  protocolName?: string | undefined;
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
  /**
   * How many more people or edges of a type the stage that is running may
   * add before a `unique` answer that they must give runs out of values
   * (`uniqueRoom`). Absent outside a run of the stages, where nothing limits
   * them.
   */
  room?: UniqueRoom;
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
