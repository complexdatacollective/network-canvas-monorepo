/**
 * The structural rules a protocol's stage list must keep: every route through
 * the interview ends at a finish stage, and every stage is on some route.
 *
 * The timeline is a straight line until branching lands (#1694), so both rules
 * take their linear form here: the last stage is a finish stage, and nothing
 * but another finish stage follows a finish stage. A protocol may end with
 * several finish stages, so different routes can end differently: an earlier
 * stage's skip destination sends a route past the first of them to another.
 * Branching generalises the rules to every path through the timeline without
 * a schema change; callers read the problems, not the rule.
 */

type StageLike = Readonly<{ type: string }>;

export const isFinishSessionStage = <Stage extends StageLike>(
  stage: Stage | undefined,
): stage is Extract<Stage, { type: 'FinishSession' }> =>
  stage?.type === 'FinishSession';

export type TimelineStructureProblem =
  | Readonly<{
      /** The interview has no stage to end at. */
      kind: 'empty';
    }>
  | Readonly<{
      /** The route reaches the end of the interview without a finish stage. */
      kind: 'no-finish';
      /** The last stage, where that route ends. */
      stageIndex: number;
    }>
  | Readonly<{
      /** No route reaches this stage, because a finish stage comes first. */
      kind: 'unreachable';
      stageIndex: number;
      /** The finish stage every route ends at before this one. */
      finishStageIndex: number;
    }>;

export const findTimelineStructureProblems = (
  stages: readonly StageLike[],
): readonly TimelineStructureProblem[] => {
  if (stages.length === 0) return [{ kind: 'empty' }];

  const problems: TimelineStructureProblem[] = [];
  const firstFinishIndex = stages.findIndex(isFinishSessionStage);

  if (firstFinishIndex === -1) {
    problems.push({ kind: 'no-finish', stageIndex: stages.length - 1 });
    return problems;
  }

  for (let index = firstFinishIndex + 1; index < stages.length; index += 1) {
    if (isFinishSessionStage(stages[index])) continue;
    problems.push({
      kind: 'unreachable',
      stageIndex: index,
      finishStageIndex: firstFinishIndex,
    });
  }

  return problems;
};

/**
 * Where a stage being created is inserted, by every host that creates one and
 * by the editor's check of the stage before it is saved.
 *
 * Finish stages sit together at the end of the interview, so a stage that is
 * not one never goes after the first finish stage, where no participant could
 * reach it: a position at or past that stage, or no position at all, puts it
 * just before. A finish stage, a further ending, goes at the end when no
 * position is given, and never before the first finish stage, where it would
 * cut the stages between the two off: a position before it puts the new one
 * at the first finish stage's place, ahead of it among the protocol's endings.
 * A protocol with no finish stage yet gets its first at the end.
 */
export const creationIndex = (
  stages: readonly StageLike[],
  stage: StageLike,
  position: number | undefined,
): number => {
  const requested = Math.min(position ?? stages.length, stages.length);
  const firstFinish = stages.findIndex(isFinishSessionStage);
  if (isFinishSessionStage(stage)) {
    return firstFinish === -1
      ? stages.length
      : Math.max(requested, firstFinish);
  }
  return firstFinish === -1 ? requested : Math.min(requested, firstFinish);
};
