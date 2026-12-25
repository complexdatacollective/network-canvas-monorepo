import { localCalendarDate } from '@codaco/network-query';

import { todayYmd } from './constraints/dateWindow.ts';

/**
 * A closed `[min, max]` numeric range a random draw is sampled from.
 */
type Range = { min: number; max: number };

/**
 * Tuning constants for synthetic network generation. Every value is an
 * assumption about how much data a stage should fabricate; exposing them as
 * config (resolved over {@link DEFAULT_GENERATION_CONFIG}) keeps them visible
 * and overridable instead of buried as literals. Callers pass a `Partial` of
 * this and the defaults fill the rest.
 */
export type GenerationConfig = {
  /**
   * Probability that a node on a mixed name-generator stage (one that can both
   * draw from a roster and fabricate) is drawn from the roster rather than
   * fabricated, while roster rows remain.
   */
  rosterDrawRatio: number;
  /** Node-count window used when a name-generator stage omits `behaviours`. */
  nodeCount: Range;
  /**
   * Scales the per-stage drop-out probability, which grows across the protocol
   * as `((stageIndex + 1) / stageCount) * dropOutFactor`.
   */
  dropOutFactor: number;
  /** Per-pair edge probability for Sociogram prompts. */
  sociogramEdgeProbability: Range;
  /** {x, y} position range for positions in a Sociogram's layout (unit-square inset). */
  sociogramLayoutRange: Range;
  /**
   * Chance a node is highlighted on a Sociogram prompt collecting one. Optional
   * on the public type so adding this tuning knob does not break consumers that
   * annotate a complete config object; it is always present after resolution.
   */
  sociogramHighlightProbability?: number;
  /**
   * Chance that a person whom a Name Generator panel lists from the
   * interview's network is added to the prompt. Optional on the public type,
   * as `sociogramHighlightProbability` is; it is always present after
   * resolution.
   */
  networkPanelAddProbability?: number;
  /** Per-pair edge probability for DyadCensus and TieStrengthCensus prompts. */
  censusEdgeProbability: Range;
  /** Per-pair edge probability for NetworkComposer edge types. */
  networkComposerEdgeProbability: Range;
  /**
   * Fraction of an in-progress stage's subject nodes left unplaced (always at
   * least one node), so the stage presents as partially complete.
   */
  inProgressClearRatio: number;
  /**
   * The date RelativeDatePicker bounds are resolved against, as YYYY-MM-DD.
   * Omit it and the clock is read once per run; supply it to pin the run's
   * date. Optional so that adding it did not break consumers who annotate a
   * whole config — internally it is always present, as ResolvedGenerationConfig.
   */
  today?: string;
  /**
   * The date that Today's date and Years since read, as YYYY-MM-DD, in the
   * rules of skip logic, filters and forms. During the interview they read the
   * device's local date, while date fields take their bounds from the UTC date
   * (`today`), and the two differ for part of each day. Omit it and it is the
   * supplied `today`, or the device's local date where that is omitted too.
   */
  interviewDate?: string;
};

/**
 * A config every field of which has been settled. Generation reads `today` on
 * every date draw, so resolving it once up front is what keeps a seeded run
 * reproducible: reading the clock per draw made a fixed seed stop reproducing
 * across UTC midnight.
 */
export type ResolvedGenerationConfig = GenerationConfig & {
  today: string;
  interviewDate: string;
  sociogramHighlightProbability: number;
  networkPanelAddProbability: number;
};

const DEFAULT_GENERATION_CONFIG: Omit<
  GenerationConfig,
  'today' | 'interviewDate'
> &
  Pick<
    ResolvedGenerationConfig,
    'sociogramHighlightProbability' | 'networkPanelAddProbability'
  > = {
  rosterDrawRatio: 0.7,
  nodeCount: { min: 1, max: 8 },
  dropOutFactor: 0.15,
  // A per-pair probability compounds quadratically as a network grows. The
  // former 0.3–0.5 range made medium-sized preview networks look almost
  // complete and obscured the distinction between synthetic structure and the
  // participant's own ties. Keep the default sparse while retaining the public
  // override for deliberately dense protocols.
  sociogramEdgeProbability: { min: 0.08, max: 0.15 },
  sociogramLayoutRange: { min: 0.1, max: 0.9 },
  sociogramHighlightProbability: 0.35,
  networkPanelAddProbability: 0.3,
  censusEdgeProbability: { min: 0.4, max: 0.6 },
  networkComposerEdgeProbability: { min: 0.05, max: 0.1 },
  inProgressClearRatio: 0.5,
};

/**
 * A range as the interval between its two ends: one written with its larger
 * end as `min` is read the other way round. A draw is handed `min` and `max`
 * as they are, and a draw from an inverted range throws, so every range is
 * read this way once, here, before anything draws from it.
 */
function interval({ min, max }: Range): Range {
  return min <= max ? { min, max } : { min: max, max: min };
}

export function resolveGenerationConfig(
  overrides?: Partial<GenerationConfig>,
): ResolvedGenerationConfig {
  // The dates are destructured out rather than spread over the default, so an
  // explicit `{ today: undefined }` still resolves to a date instead of
  // clobbering one.
  const { today, interviewDate, ...tuning } = overrides ?? {};
  const resolved = { ...DEFAULT_GENERATION_CONFIG, ...tuning };
  return {
    ...resolved,
    nodeCount: interval(resolved.nodeCount),
    sociogramEdgeProbability: interval(resolved.sociogramEdgeProbability),
    sociogramLayoutRange: interval(resolved.sociogramLayoutRange),
    censusEdgeProbability: interval(resolved.censusEdgeProbability),
    networkComposerEdgeProbability: interval(
      resolved.networkComposerEdgeProbability,
    ),
    today: today ?? todayYmd(),
    interviewDate:
      interviewDate ?? today ?? localCalendarDate(new Date()) ?? todayYmd(),
  };
}
