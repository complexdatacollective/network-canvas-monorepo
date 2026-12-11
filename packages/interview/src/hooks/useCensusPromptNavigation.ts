'use client';

import { useLayoutEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';

import type { NcNode } from '@codaco/shared-consts';

import { usePrompts } from '../components/Prompts/usePrompts';
import type { countCensusSteps } from '../selectors/dyad-census';
import { getCodebook } from '../store/modules/protocol';
import type { BeforeNextResult, Direction } from '../types';

const nearestPromptWithSteps = (
  stepCounts: readonly number[],
  from: number,
  direction: Direction,
): number | undefined => {
  const step = direction === 'forwards' ? 1 : -1;
  for (let index = from; index >= 0 && index < stepCounts.length;) {
    if ((stepCounts[index] ?? 0) > 0) return index;
    index += step;
  }
  return undefined;
};

type CensusCodebook = Parameters<typeof countCensusSteps>[0];

/**
 * Moves a census between its prompts. Each prompt asks only the steps its
 * edge type allows among the nodes of its own node types in `nodes`, so a
 * prompt can have none while another has some. Such a prompt is never
 * shown: navigation passes it in either direction, and a stage that opens on
 * one moves to the nearest prompt that has a step.
 *
 * `countSteps` counts a prompt's steps, such as `countCensusSteps`. Pass a
 * function that keeps its identity between renders.
 */
export default function useCensusPromptNavigation<P>(
  prompts: readonly P[],
  nodes: readonly NcNode[],
  countSteps: (
    codebook: CensusCodebook,
    prompt: P,
    nodes: readonly NcNode[],
  ) => number,
) {
  const codebook = useSelector(getCodebook);
  const { promptIndex, setPrompt } = usePrompts();

  const stepCounts = useMemo(
    () => prompts.map((prompt) => countSteps(codebook, prompt, nodes)),
    [codebook, countSteps, prompts, nodes],
  );

  const openingPrompt =
    (stepCounts[promptIndex] ?? 0) > 0
      ? promptIndex
      : (nearestPromptWithSteps(stepCounts, promptIndex, 'forwards') ??
        nearestPromptWithSteps(stepCounts, promptIndex, 'backwards') ??
        promptIndex);

  // Before paint, so the empty prompt is never seen.
  useLayoutEffect(() => {
    if (openingPrompt !== promptIndex) setPrompt(openingPrompt);
  }, [openingPrompt, promptIndex, setPrompt]);

  /**
   * Leaves the current prompt in `direction` for the nearest prompt that has
   * a step, or leaves the stage when no prompt that way has one. `arrive` is
   * given the number of steps of the prompt reached. Returns the stage's
   * answer to the navigation.
   */
  const leavePrompt = (
    direction: Direction,
    arrive?: (steps: number) => void,
  ): BeforeNextResult => {
    const adjacent = promptIndex + (direction === 'forwards' ? 1 : -1);
    // From the first or last prompt the interview leaves the stage.
    if (adjacent < 0 || adjacent >= stepCounts.length) return true;
    const target = nearestPromptWithSteps(stepCounts, adjacent, direction);
    if (target === undefined) return 'FORCE';
    arrive?.(stepCounts[target] ?? 0);
    if (target === adjacent) return true;
    setPrompt(target);
    return 'MOVED_WITHIN_STAGE';
  };

  /** The prompts that have a step: the only ones the participant sees. */
  const shownPromptIndices = useMemo(
    () => stepCounts.flatMap((count, index) => (count > 0 ? [index] : [])),
    [stepCounts],
  );

  /**
   * How many steps the prompts before the current one have, so that a step
   * can be numbered uniquely across the stage.
   */
  const stepsBefore = stepCounts
    .slice(0, promptIndex)
    .reduce((sum, count) => sum + count, 0);

  return { leavePrompt, shownPromptIndices, stepsBefore };
}
