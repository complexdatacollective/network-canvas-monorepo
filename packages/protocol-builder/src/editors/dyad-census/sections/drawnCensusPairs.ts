import type {
  CensusPairQuestions,
  CensusTypePair,
} from '@codaco/protocol-validation/edge-type-rules';

/** The arrowheads on the edge between a pair: none, at its end, or at both. */
export type PairArrows = 'none' | 'end' | 'both';

/**
 * A pair of node types as the diagram draws it. A pair that is asked about in
 * one direction is drawn from its source to its target, so that its one arrow
 * always points from the start of the line to its end.
 */
export type DrawnPair = Readonly<{
  start: string;
  end: string;
  arrows: PairArrows;
  questions: CensusPairQuestions;
}>;

const ARROWS: Record<CensusPairQuestions, PairArrows> = {
  none: 'none',
  once: 'none',
  firstToSecond: 'end',
  secondToFirst: 'end',
  bothDirections: 'both',
};

export const drawnPair = ({
  first,
  second,
  questions,
}: CensusTypePair): DrawnPair =>
  questions === 'secondToFirst'
    ? { start: second, end: first, arrows: ARROWS[questions], questions }
    : { start: first, end: second, arrows: ARROWS[questions], questions };

/**
 * How the summary of a prompt describes the pairs that it asks about:
 * `once` when an undirected edge type allows every pair of the stage's node
 * types, `onceIfAllowed` when it allows only some of them, `bothDirections`
 * when a directed edge type allows every pair in both directions, and
 * `allowedDirections` when it allows only some pairs or directions.
 */
export type CensusSummaryKind =
  | 'once'
  | 'onceIfAllowed'
  | 'bothDirections'
  | 'allowedDirections';

export const censusSummaryKind = (
  directed: boolean,
  pairs: readonly CensusTypePair[],
): CensusSummaryKind => {
  if (!directed) {
    return pairs.every(({ questions }) => questions === 'once')
      ? 'once'
      : 'onceIfAllowed';
  }
  return pairs.every(({ questions }) => questions === 'bothDirections')
    ? 'bothDirections'
    : 'allowedDirections';
};

export const asksAnyPair = (pairs: readonly CensusTypePair[]) =>
  pairs.some(({ questions }) => questions !== 'none');
