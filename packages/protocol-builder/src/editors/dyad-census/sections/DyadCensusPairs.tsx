import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useId } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type {
  CensusPairQuestions,
  CensusTypePair,
} from '@codaco/protocol-validation/edge-type-rules';

import { NodeTypeChip } from '../../../fields/EntityTypePickerField.tsx';
import type { EntityTypeNames } from '../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import {
  type DrawnPair,
  drawnPair,
  type PairArrows,
} from './drawnCensusPairs.ts';

const messages = defineMessages({
  pairsLabel: {
    id: 'protocolBuilder.censusPrompts.dyadPairsLabel',
    defaultMessage: 'Pairs that the participant is asked about',
    description:
      'Heading of the diagram in the prompt dialog of a Dyad Census or a Tie-Strength Census that shows which pairs of nodes the participant is asked about, and how many questions each pair gets.',
  },
  pairsHintOneType: {
    id: 'protocolBuilder.censusPrompts.dyadPairsHintOneType',
    defaultMessage:
      'The row below shows a pair of nodes of type {nodeType}, and how many questions the participant answers about each pair of nodes of this type.',
    description:
      'Guidance under the heading of the diagram in the prompt dialog of a Dyad Census or a Tie-Strength Census, on a stage that shows one node type. nodeType is the name of that node type.',
  },
  pairsHintSeveralTypes: {
    id: 'protocolBuilder.censusPrompts.dyadPairsHintSeveralTypes',
    defaultMessage:
      'Each row shows two of the node types on this stage, and how many questions the participant answers about each pair of nodes of those types.',
    description:
      'Guidance under the heading of the diagram in the prompt dialog of a Dyad Census or a Tie-Strength Census, on a stage that shows several node types. The diagram has one row for each pair of node types, including a node type paired with itself.',
  },
  once: {
    id: 'protocolBuilder.censusPrompts.dyadPairOnce',
    defaultMessage: 'One question about each pair',
    description:
      'Shown beside a pair of node types in the diagram of a Dyad Census or Tie-Strength Census prompt whose edge type is undirected: the participant is asked once about each pair of nodes of these types.',
  },
  bothDirections: {
    id: 'protocolBuilder.censusPrompts.dyadPairBothDirections',
    defaultMessage: 'Two questions about each pair, one for each direction',
    description:
      'Shown beside a pair of node types in the diagram of a Dyad Census or Tie-Strength Census prompt whose edge type is directed: the participant is asked about an edge from the first node to the second, and then about an edge from the second node to the first.',
  },
  oneDirection: {
    id: 'protocolBuilder.censusPrompts.dyadPairOneDirection',
    defaultMessage:
      'One question about each pair, in the direction of the arrow',
    description:
      'Shown beside a pair of node types in the diagram of a Dyad Census or Tie-Strength Census prompt whose edge type is directed, when its allowed connections permit an edge in only one direction between these types. The arrow is drawn on the line between the two node types.',
  },
  none: {
    id: 'protocolBuilder.censusPrompts.dyadPairNone',
    defaultMessage:
      'Not asked. The allowed connections of {edgeType} do not include this pair of node types.',
    description:
      'Shown beside a pair of node types in the diagram of a Dyad Census or Tie-Strength Census prompt, when the participant is never asked about a pair of nodes of these types. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  describeOnce: {
    id: 'protocolBuilder.censusPrompts.dyadDescribePairOnce',
    defaultMessage:
      '{sameType, select, true {Each pair of nodes of type {first}} other {Each pair of a node of type {first} and a node of type {second}}} is asked about once.',
    description:
      'Read by a screen reader for one row of the diagram of a Dyad Census or Tie-Strength Census prompt with an undirected edge type. sameType is true when the two node types are the same type. first and second are node type names.',
  },
  describeBothDirections: {
    id: 'protocolBuilder.censusPrompts.dyadDescribePairBothDirections',
    defaultMessage:
      '{sameType, select, true {Each pair of nodes of type {first}} other {Each pair of a node of type {first} and a node of type {second}}} is asked about twice, once for each direction of the edge.',
    description:
      'Read by a screen reader for one row of the diagram of a Dyad Census or Tie-Strength Census prompt with a directed edge type that is asked about in both directions. sameType is true when the two node types are the same type. first and second are node type names.',
  },
  describeOneDirection: {
    id: 'protocolBuilder.censusPrompts.dyadDescribePairOneDirection',
    defaultMessage:
      'Each pair of a node of type {source} and a node of type {target} is asked about once, about an edge from the node of type {source} to the node of type {target}.',
    description:
      'Read by a screen reader for one row of the diagram of a Dyad Census or Tie-Strength Census prompt with a directed edge type that is asked about in one direction only. source and target are node type names.',
  },
  describeNone: {
    id: 'protocolBuilder.censusPrompts.dyadDescribePairNone',
    defaultMessage:
      '{sameType, select, true {A pair of nodes of type {first}} other {A pair of a node of type {first} and a node of type {second}}} is not asked about, because the allowed connections of {edgeType} do not include this pair of node types.',
    description:
      'Read by a screen reader for one row of the diagram of a Dyad Census or Tie-Strength Census prompt, when the participant is never asked about a pair of nodes of these types. sameType is true when the two node types are the same type. first and second are node type names, and edgeType is the name of the edge type.',
  },
});

const LABELS: Record<CensusPairQuestions, MessageDescriptor> = {
  none: messages.none,
  once: messages.once,
  firstToSecond: messages.oneDirection,
  secondToFirst: messages.oneDirection,
  bothDirections: messages.bothDirections,
};

const ARROW = 'size-4 shrink-0';

function EdgeLine({
  edgeName,
  arrows,
  muted,
}: Readonly<{ edgeName: string; arrows: PairArrows; muted: boolean }>) {
  const line = cx(
    'h-px min-w-3 flex-1',
    muted ? 'bg-current/25' : 'bg-current/50',
  );
  return (
    <span className="flex min-w-24 flex-1 items-center gap-1 text-current/70">
      {arrows === 'both' && (
        <ArrowLeft className={`${ARROW} rtl:-scale-x-100`} />
      )}
      <span className={line} />
      <span
        dir="auto"
        className="text-match-parent max-w-40 text-sm font-semibold break-words"
      >
        {edgeName}
      </span>
      <span className={line} />
      {arrows !== 'none' && (
        <ArrowRight className={`${ARROW} rtl:-scale-x-100`} />
      )}
    </span>
  );
}

const DESCRIPTIONS: Record<
  Exclude<CensusPairQuestions, 'firstToSecond' | 'secondToFirst'>,
  MessageDescriptor
> = {
  none: messages.describeNone,
  once: messages.describeOnce,
  bothDirections: messages.describeBothDirections,
};

/** What a screen reader says about one pair of node types. */
function usePairDescription(names: EntityTypeNames, edgeName: string) {
  const intl = useAppIntl();
  return ({ start, end, questions }: DrawnPair) => {
    if (questions === 'firstToSecond' || questions === 'secondToFirst') {
      return intl.formatMessage(messages.describeOneDirection, {
        source: names.nodeType(start),
        target: names.nodeType(end),
      });
    }
    return intl.formatMessage(DESCRIPTIONS[questions], {
      sameType: String(start === end),
      first: names.nodeType(start),
      second: names.nodeType(end),
      edgeType: edgeName,
    });
  };
}

const pairKey = ({ first, second }: CensusTypePair) => `${first}\n${second}`;

/**
 * The pairs of node types that a Dyad Census or Tie-Strength Census prompt
 * asks about, each drawn
 * as its two node types joined by the edge type, with an arrowhead for each
 * direction that is asked about, and how many questions the participant
 * answers about each pair of nodes. A pair that is never asked about is shown
 * faded, with the reason.
 */
export function DyadCensusPairs({
  pairs,
  stageNodeTypes,
  edgeType,
  names,
}: Readonly<{
  pairs: readonly CensusTypePair[];
  stageNodeTypes: readonly string[];
  edgeType: string;
  names: EntityTypeNames;
}>) {
  const intl = useAppIntl();
  const labelId = useId();
  const edgeName = names.edgeType(edgeType);
  const describe = usePairDescription(names, edgeName);
  const [onlyType] = stageNodeTypes;
  const hint =
    stageNodeTypes.length === 1 && onlyType !== undefined
      ? intl.formatMessage(messages.pairsHintOneType, {
          nodeType: names.nodeType(onlyType),
        })
      : intl.formatMessage(messages.pairsHintSeveralTypes);

  return (
    <div className="@container">
      <p id={labelId} className="font-semibold">
        {intl.formatMessage(messages.pairsLabel)}
      </p>
      <p className="text-sm text-current/70">{hint}</p>
      <ul
        aria-labelledby={labelId}
        className="mt-2 flex flex-col divide-y divide-current/10"
      >
        {pairs.map((pair) => {
          const drawn = drawnPair(pair);
          const muted = drawn.questions === 'none';
          return (
            <li
              key={pairKey(pair)}
              className="flex flex-col gap-2 py-3 @xl:flex-row @xl:items-center @xl:gap-6"
            >
              <span className="sr-only">{describe(drawn)}</span>
              <span
                aria-hidden="true"
                className={cx(
                  'flex items-center gap-2 @xl:w-96 @xl:shrink-0',
                  muted && 'opacity-40',
                )}
              >
                <NodeTypeChip typeId={drawn.start} size="xs" />
                <EdgeLine
                  edgeName={edgeName}
                  arrows={drawn.arrows}
                  muted={muted}
                />
                <NodeTypeChip typeId={drawn.end} size="xs" />
              </span>
              <span
                aria-hidden="true"
                className={cx(
                  'text-sm',
                  muted ? 'text-current/70' : 'font-semibold',
                )}
              >
                {intl.formatMessage(LABELS[drawn.questions], {
                  edgeType: edgeName,
                })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The pairs that a prompt asks about, on one line of the list of prompts,
 * such as `person ←─ asks_for_advice ─→ person`.
 */
export function DyadCensusPairsLine({
  pairs,
  edgeType,
  names,
}: Readonly<{
  pairs: readonly CensusTypePair[];
  edgeType: string;
  names: EntityTypeNames;
}>) {
  const edgeName = names.edgeType(edgeType);
  const describe = usePairDescription(names, edgeName);
  const asked = pairs.filter(({ questions }) => questions !== 'none');
  return (
    <span className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-current/70">
      {asked.map((pair) => {
        const drawn = drawnPair(pair);
        return (
          <span key={pairKey(pair)}>
            <span className="sr-only">{describe(drawn)}</span>
            <span aria-hidden="true" className="flex items-center gap-2">
              <span dir="auto" className="text-match-parent">
                {names.nodeType(drawn.start)}
              </span>
              <span className="flex items-center gap-1">
                {drawn.arrows === 'both' && (
                  <ArrowLeft className={`${ARROW} rtl:-scale-x-100`} />
                )}
                <span className="h-px w-3 bg-current/50" />
                <span
                  dir="auto"
                  className="text-match-parent font-semibold break-words"
                >
                  {edgeName}
                </span>
                <span className="h-px w-3 bg-current/50" />
                {drawn.arrows !== 'none' && (
                  <ArrowRight className={`${ARROW} rtl:-scale-x-100`} />
                )}
              </span>
              <span dir="auto" className="text-match-parent">
                {names.nodeType(drawn.end)}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}
