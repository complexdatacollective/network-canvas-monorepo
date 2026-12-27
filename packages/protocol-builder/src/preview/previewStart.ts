import { createInitialNetwork } from '@codaco/interview/contract';
import {
  buildStageAvailabilityMap,
  interviewDate,
} from '@codaco/interview/stage-availability';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/** The protocol that a preview launches, and the stage that it starts at. */
export type PreviewStart = Readonly<{
  protocol: CurrentProtocol;
  stageIndex: number;
}>;

/**
 * Whether the interview would pass over the stage that the preview starts at
 * when it starts with no nodes or edges: the stage shows only nodes or edges,
 * and would have none to show. Skip logic is left out, because a preview shows
 * the stage that it starts at whatever that stage's skip logic says.
 */
export function startsWithNothingToShow({
  protocol,
  stageIndex,
}: PreviewStart): boolean {
  const stages = protocol.stages.map(
    ({ skipLogic: _skipLogic, ...stage }) => stage,
  );
  const availability = buildStageAvailabilityMap(
    { stages, codebook: protocol.codebook },
    createInitialNetwork(),
    interviewDate(),
    { protocolName: protocol.name },
  );
  return availability[stageIndex]?.kind === 'empty';
}
