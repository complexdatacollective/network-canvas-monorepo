import { v4 as uuid } from 'uuid';

import {
  isStageSkipped,
  resolveSkipLogicDestinationIndex,
} from '@codaco/network-query';
import {
  isFinishSessionStage,
  type LocalizationDeclaration,
  type Stage,
  type StructuralCodebook,
} from '@codaco/protocol-validation';
import type { NcNetwork, NcNode } from '@codaco/shared-consts';

import { reservePromptFixedValues } from './generateNetwork/attributes.ts';
import {
  type GenerationConfig,
  resolveGenerationConfig,
} from './generateNetwork/config.ts';
import { buildEntityConstraints } from './generateNetwork/constraints/buildConstraints.ts';
import {
  applyComposerRenderings,
  COMPOSER_RENDERING_CONFLICT,
} from './generateNetwork/constraints/composerRenderings.ts';
import { SyntheticDataConstraintError } from './generateNetwork/constraints/error.ts';
import { readFeasibility } from './generateNetwork/constraints/feasibility.ts';
import { checkedConstraints } from './generateNetwork/constraints/presence.ts';
import { reachableStagesForFeasibility } from './generateNetwork/constraints/reachableStages.ts';
import {
  nodeWriteLineages,
  variablesNoFormAsks,
  writtenAfter,
} from './generateNetwork/constraints/stageWrites.ts';
import type { EntityConstraints } from './generateNetwork/constraints/types.ts';
import { UniqueRegistry } from './generateNetwork/constraints/uniqueRegistry.ts';
import { isContentStage } from './generateNetwork/contentStages.ts';
import type {
  GenerationContext,
  NetworkDraft,
} from './generateNetwork/context.ts';
import {
  buildCurrentNetwork,
  ruleReadsOf,
} from './generateNetwork/filtering.ts';
import { askedStages } from './generateNetwork/formAnswers.ts';
import { markStageInProgress } from './generateNetwork/inProgress.ts';
import {
  countPromptFixedValues,
  releaseExternalRosterValues,
  reserveExternalRosterValues,
} from './generateNetwork/nodes.ts';
import {
  handleAlterEdgeForm,
  handleAlterForm,
  handleCategoricalBin,
  handleDyadCensus,
  handleEgoForm,
  handleGeospatial,
  handleNameGenerators,
  handleNetworkComposer,
  handleOrdinalBin,
  handleSociogram,
  handleTieStrengthCensus,
} from './generateNetwork/stageHandlers.ts';
import { uniqueRoom } from './generateNetwork/uniqueRoom.ts';
import { ValueGenerator } from './ValueGenerator.ts';

export type GenerateNetworkParams = {
  codebook: StructuralCodebook;
  stages: Stage[];
  /**
   * Pre-parsed roster rows keyed by **stage id**. Applies to node-subject
   * name-generator stages that source people from external data — roster stages
   * (`NameGeneratorRoster`) and name generators with roster panels. Rows are
   * drawn **without replacement across all prompts and stages** via a shared
   * used-set, mirroring the runtime's exclusion of rows already in the network.
   *
   * A key's presence is three-way. An **absent** key means "no roster known":
   * a roster stage fabricates people, a name generator fabricates as usual. An
   * **empty array** means "roster known to be empty" (the asset resolved but had
   * no rows, or a panel filtered them all out): a roster stage adds nobody,
   * while a name generator still fabricates to its node counts via its manual
   * add path. A **non-empty** array draws from those rows (a roster stage only
   * from them; a name generator mixes them with fabricated people).
   *
   * Each row is a node as the interview creates it from the data file: with
   * only the columns that the stage's or the panel's `columnMapping` names,
   * each under the attribute that it is mapped to
   * (`collectRosterExternalData`). A roster stage gives a person the row's
   * values and draws nothing more; a person that it makes up without rows is
   * drawn the mapped attributes only.
   */
  externalData?: Record<string, NcNode[]>;
  /** Seed for deterministic output. A random seed is used when omitted. */
  seed?: number;
  simulateDropOut?: boolean;
  respectSkipLogicAndFiltering?: boolean;
  /**
   * Index of a stage to treat as in progress rather than complete. For
   * interaction-driven stages (OrdinalBin, CategoricalBin, Sociogram), a subset
   * of subject nodes is left without a value for the stage's prompt variables,
   * so the stage's interaction can still be exercised. Has no effect on stage
   * types where complete data is preferable (e.g. forms).
   */
  inProgressStageIndex?: number;
  /**
   * The language that the participant reads, as a locale tag. Forms are
   * answered as the form's document in this language asks them: a field that
   * the document does not place is neither drawn nor checked against its
   * rules, and a field that a conditional section hides is not answered. A form
   * without a document in this language is read in the closest related
   * language, else in the protocol's default language (see `localization`).
   */
  formLanguage: string;
  /**
   * The protocol's languages (`protocol.localization`), which say what
   * language a form falls back to, as the interview reads it: a form
   * without a document in `formLanguage` or a related language is read in
   * the protocol's default language.
   */
  localization: LocalizationDeclaration;
  /**
   * The ID that the interview will be saved with, and the name of its protocol,
   * for skip logic, filters and forms that compare them. One that is left out
   * reads as missing.
   */
  interviewId?: string;
  protocolName?: string;
  /** Overrides for generation tuning constants. See {@link GenerationConfig}. */
  config?: Partial<GenerationConfig>;
};

export type GenerateNetworkResult = {
  network: NcNetwork;
  stageMetadata: Record<string, unknown> | null;
  currentStep: number;
  droppedOut: boolean;
};

export function generateNetwork(
  params: GenerateNetworkParams,
): GenerateNetworkResult {
  const {
    codebook,
    stages: writtenStages,
    externalData,
    seed,
    simulateDropOut = false,
    respectSkipLogicAndFiltering = false,
    inProgressStageIndex,
    formLanguage,
    localization,
    interviewId,
    protocolName,
    config,
  } = params;

  const resolvedConfig = resolveGenerationConfig(config);

  // Which fields a form asks is fixed by its document in the interview's
  // language before any value is drawn, so every reader below — feasibility,
  // the variables a creating stage writes, each form's draw — reads only
  // those fields. A field that only another language asks is never drawn.
  const stages = askedStages(writtenStages, formLanguage, localization);

  const feasibilityStages = reachableStagesForFeasibility(
    codebook,
    stages,
    respectSkipLogicAndFiltering,
  );

  // A reachable NetworkComposer field carries the control it renders its
  // variable with. Where an ordinary form also renders that variable through
  // the codebook control, the generated value must satisfy both. Fold their
  // common domain into the codebook before anything reads it, so the count and
  // the draw are given the same one; see `applyComposerRenderings`.
  //
  // Its own refusal comes first and alone: where reachable controls have no
  // common window at one resolution there is nothing for feasibility to say
  // about the variable yet.
  const composed = applyComposerRenderings(
    codebook,
    feasibilityStages,
    resolvedConfig.today,
  );
  if (composed.conflicts.length > 0) {
    throw new SyntheticDataConstraintError(
      composed.conflicts,
      COMPOSER_RENDERING_CONFLICT.summary,
    );
  }
  const renderedCodebook = composed.codebook;

  // Refused before anything is drawn, and before the seed is consulted: a
  // protocol whose declared rules no value can satisfy fails the same way on
  // every seed rather than only on the ones that happen to reach the
  // contradiction. The roster rows go in because they bound how many people a
  // roster stage can add, and a stage that adds none needs no values at all.
  const feasibility = readFeasibility(
    renderedCodebook,
    feasibilityStages,
    resolvedConfig,
    externalData,
    respectSkipLogicAndFiltering,
  );
  if (feasibility.conflicts.length > 0) {
    throw new SyntheticDataConstraintError(feasibility.conflicts);
  }

  const runSeed = seed ?? Math.floor(Math.random() * 100000);
  const valueGen = new ValueGenerator(runSeed, resolvedConfig.today);

  // The variables that no form asks, whose rules the interview never checks:
  // the draw gives them values without their rules, as feasibility reads
  // them, or it would leave answers blank for rules that apply to nothing.
  const unasked = variablesNoFormAsks(renderedCodebook, feasibilityStages);

  const constraintsByType = (
    definitions: StructuralCodebook['node'] | StructuralCodebook['edge'],
    unvalidated: ReadonlyMap<string, ReadonlySet<string>>,
  ): Map<string, EntityConstraints> =>
    new Map(
      Object.entries(definitions ?? {}).map(([type, definition]) => [
        type,
        buildEntityConstraints(
          definition.variables,
          resolvedConfig.today,
          unvalidated.get(type),
        ),
      ]),
    );

  const nodeConstraints = constraintsByType(
    renderedCodebook.node,
    unasked.node,
  );
  // What the reachable stages write on the nodes that each one creates, as
  // feasibility reads it, so both hold a value that a node is given in the
  // same `unique` slots (`uniqueSlotsHeldEqual`).
  const lineages = nodeWriteLineages(feasibilityStages);
  // The stage that is running, which says what a later stage may write.
  let running = 0;
  const later = writtenAfter(stages, new Set(feasibilityStages));

  // The rendered codebook throughout, so no reader can pick up a control the
  // interview will not use. Ego is untouched by it: a composer's subject is
  // always a node, and its edge forms name edge types.
  const ctx: GenerationContext = {
    codebook: renderedCodebook,
    valueGen,
    config: resolvedConfig,
    usedRosterUids: new Set<string>(),
    externalData,
    respectSkipLogicAndFiltering,
    formLanguage,
    formLocalization: localization,
    interviewId,
    protocolName,
    uniqueRegistry: new UniqueRegistry(),
    entityConstraints: {
      ego: buildEntityConstraints(
        renderedCodebook.ego?.variables,
        resolvedConfig.today,
      ),
      node: nodeConstraints,
      edge: constraintsByType(renderedCodebook.edge, unasked.edge),
    },
    checkedNodeConstraints: new Map(
      [...nodeConstraints].map(([type, constraints]) => [
        type,
        checkedConstraints(
          constraints,
          (lineages.get(type) ?? []).map(({ steps }) => steps),
          { whenShown: true },
        ),
      ]),
    ),
    writtenLater: (ref) => later(ref, running),
    // Read from the stages that feasibility read, so the generator adds no
    // more people than the values that feasibility counted allow.
    room: uniqueRoom({
      stages: feasibilityStages,
      counts: feasibility.counts,
      uniqueSpaces: feasibility.uniqueSpaces,
      respectSkipLogicAndFiltering,
      running: () => stages[running],
      nodes: () => draft.nodes,
      edges: () => draft.edges,
    }),
  };

  // Before the first stage runs, so a value a later prompt fixes is out of the
  // way of the draws that come before it. Feasibility has already refused the
  // protocols where no assignment works, so what is left here is the ones where
  // a different draw is all that was needed.
  reservePromptFixedValues(
    ctx,
    countPromptFixedValues(stages, resolvedConfig, externalData),
  );
  // Roster rows are values the run is handed rather than ones it issues, so the
  // draws that come before their stage are steered off them here too. Each
  // stage's hold is given back once the stage has run.
  reserveExternalRosterValues(ctx, stages);

  const draft: NetworkDraft = {
    egoUid: uuid(),
    egoAttributes: {},
    nodes: [],
    edges: [],
    stageMetadata: {},
    sociogramWrites: new Map(),
  };

  const totalStages = stages.length;
  // Dropout is drawn against the length of the main route, which ends at the
  // first finish stage. Endings after it are alternatives a route reaches only
  // by skipping to one, so adding or reordering them must not change how
  // likely a participant is to drop out on the way.
  const firstFinishIndex = stages.findIndex(isFinishSessionStage);
  const routeLength =
    firstFinishIndex === -1 ? totalStages : firstFinishIndex + 1;
  let stagesVisited = 0;
  let currentStep = 0;
  let droppedOut = false;
  let reachedFinish = false;
  const indicesThatRan: number[] = [];

  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i]!;
    running = i;
    // Captured before the switch narrows `stage`, so the exhaustive-default
    // branch can still name an unsupported runtime type.
    const stageType = stage.type;

    if (respectSkipLogicAndFiltering && stage.skipLogic) {
      const { skipLogic } = stage;
      if (isStageSkipped(skipLogic, ruleReadsOf(ctx, draft, stage))) {
        // A stage that is skipped draws nobody, so the people its roster held
        // back are people nobody is waiting for.
        releaseExternalRosterValues(ctx, stage);
        const { destination } = skipLogic;
        if (destination) {
          const destinationIndex = resolveSkipLogicDestinationIndex(
            destination,
            stages,
            i,
          );
          if (destinationIndex !== undefined) {
            i = destinationIndex - 1;
          }
        }
        continue;
      }
    }

    // An automatic finish stage ends the interview on arrival, so nobody can
    // leave it unfinished; a confirming one can be left without pressing
    // Finish, like any other stage.
    if (isFinishSessionStage(stage) && stage.mode === 'automatic') {
      reachedFinish = true;
      currentStep = i;
      break;
    }

    stagesVisited += 1;

    if (simulateDropOut) {
      // Measured by the stages this route has shown rather than by position,
      // so skipped stages and bypassed endings do not count as progress.
      const dropOutChance =
        Math.min(stagesVisited / routeLength, 1) * ctx.config.dropOutFactor;
      if (valueGen.randomFloat(0, 1) < dropOutChance) {
        droppedOut = true;
        currentStep = i;
        break;
      }
    }

    // A route ends at the first finish stage it reaches, which may be an
    // earlier one than the last when skip logic sends routes to different
    // endings. Nothing after it runs.
    if (isFinishSessionStage(stage)) {
      reachedFinish = true;
      currentStep = i;
      break;
    }

    indicesThatRan.push(i);

    // Content stages run no handler at all: they add no node or edge and write
    // onto none. NarrativePedigree is one of them because it reads the shared
    // network its source FamilyPedigree stage already wrote.
    //
    // Narrowed away here rather than cased below, so that `CONTENT_STAGE_TYPES`
    // and this dispatch cannot come to disagree about what a stage does — which
    // matters because `analyseFeasibility` reads that list to tell a type only
    // such a stage names from one carrying generated values. Teaching one of
    // them to write would stop type-checking as a `case`, and dropping one from
    // the list sends it into the switch, where it is refused as unsupported.
    if (!isContentStage(stage)) {
      switch (stage.type) {
        case 'NameGenerator':
        case 'NameGeneratorQuickAdd':
        case 'NameGeneratorRoster':
          handleNameGenerators(ctx, draft, stage);
          break;
        case 'Sociogram':
          handleSociogram(ctx, draft, stage);
          break;
        case 'DyadCensus':
        case 'OneToManyDyadCensus':
          handleDyadCensus(ctx, draft, stage, i);
          break;
        case 'TieStrengthCensus':
          handleTieStrengthCensus(ctx, draft, stage, i);
          break;
        case 'OrdinalBin':
          handleOrdinalBin(ctx, draft, stage);
          break;
        case 'CategoricalBin':
          handleCategoricalBin(ctx, draft, stage);
          break;
        case 'EgoForm':
          handleEgoForm(ctx, draft, stage);
          break;
        case 'AlterForm':
          handleAlterForm(ctx, draft, stage);
          break;
        case 'AlterEdgeForm':
          handleAlterEdgeForm(ctx, draft, stage);
          break;
        case 'Geospatial':
          handleGeospatial(ctx, draft, stage);
          break;
        case 'NetworkComposer':
          handleNetworkComposer(ctx, draft, stage);
          break;
        default:
          throw new Error(
            `Unsupported stage type "${stageType}". ` +
              'Synthetic data generation does not yet support this stage type.',
          );
      }
    }

    releaseExternalRosterValues(ctx, stage);
  }

  // No stage runs after the last one.
  running = stages.length;

  // Applied as a post-pass: node creation populates every codebook variable, and
  // later stages may rewrite the same variable, so values must be cleared after
  // all stages have run.
  const inProgressStage =
    inProgressStageIndex !== undefined
      ? stages[inProgressStageIndex]
      : undefined;
  if (inProgressStageIndex !== undefined && inProgressStage) {
    // Under skip logic, a stage that was skipped or jumped over placed nobody,
    // so only the stages this route ran count as earlier writers.
    const earlierStages = respectSkipLogicAndFiltering
      ? indicesThatRan
          .filter((index) => index < inProgressStageIndex)
          .flatMap((index) => stages[index] ?? [])
      : stages.slice(0, inProgressStageIndex);
    markStageInProgress(ctx, draft, inProgressStage, earlierStages);
  }

  // A completed interview rests on the finish stage it ended at (set above),
  // where a participant's finished interview is recorded. A list without one
  // (only a fragment of a protocol, as tests pass) rests on its last stage.
  if (!droppedOut && !reachedFinish) {
    currentStep = Math.max(totalStages - 1, 0);
  }

  return {
    network: buildCurrentNetwork(draft),
    stageMetadata:
      Object.keys(draft.stageMetadata).length > 0 ? draft.stageMetadata : null,
    currentStep,
    droppedOut,
  };
}
