import { act } from '@testing-library/react';

import { updatePrompt } from '../../store/modules/session';
import type {
  BeforeNextFunction,
  BeforeNextResult,
  Direction,
} from '../../types';

type PromptStore = {
  getState: () => { session: { promptIndex?: number } };
  dispatch: (action: ReturnType<typeof updatePrompt>) => unknown;
};

const askHandlers = async (
  handlers: Iterable<BeforeNextFunction>,
  direction: Direction,
): Promise<BeforeNextResult> => {
  let answer: BeforeNextResult = true;
  for (const handler of handlers) {
    const result = await handler(direction, 'step');
    if (result === false || result === 'MOVED_WITHIN_STAGE') return result;
    if (result === 'FORCE') answer = 'FORCE';
  }
  return answer;
};

/**
 * Asks a stage's beforeNext handlers to move in `direction` and acts on the
 * answer as the interview shell does (`useInterviewNavigation`): `true` moves
 * to the adjacent prompt, or leaves the stage from its first or last prompt,
 * and `'FORCE'` leaves the stage. Returns where the participant ends up.
 */
export async function navigateAsShell(
  handlers: Iterable<BeforeNextFunction>,
  store: PromptStore,
  promptCount: number,
  direction: Direction,
): Promise<'refused' | 'left the stage' | { promptIndex: number }> {
  const answer = await act(() => askHandlers(handlers, direction));
  const current = store.getState().session.promptIndex ?? 0;
  if (answer === false) return 'refused';
  if (answer === 'FORCE') return 'left the stage';
  if (answer === 'MOVED_WITHIN_STAGE') return { promptIndex: current };
  const adjacent = current + (direction === 'forwards' ? 1 : -1);
  if (adjacent < 0 || adjacent >= promptCount) return 'left the stage';
  await act(async () => {
    store.dispatch(updatePrompt(adjacent));
  });
  return { promptIndex: adjacent };
}
