'use client';

import { useMemo } from 'react';

import UIPrompts from './Prompts/Prompts';
import { usePrompts } from './Prompts/usePrompts';

const Prompts = ({
  small,
  id,
  onExitComplete,
  shownPromptIndices,
  hidePips,
}: {
  small?: boolean;
  id?: string;
  /** Called once an outgoing prompt has finished leaving. */
  onExitComplete?: () => void;
  /**
   * The prompts the participant can reach, where the stage passes some.
   * The others have no pip. Every prompt is shown when it is absent.
   */
  shownPromptIndices?: readonly number[];
  /** Leaves out the pips, for a host that places them itself. */
  hidePips?: boolean;
}) => {
  const { prompt, prompts } = usePrompts();
  const shownPrompts = useMemo(
    () =>
      shownPromptIndices === undefined
        ? prompts
        : prompts.filter(
            (candidate, index) =>
              shownPromptIndices.includes(index) || candidate.id === prompt.id,
          ),
    [prompts, prompt.id, shownPromptIndices],
  );

  return (
    <UIPrompts
      currentPromptId={prompt.id}
      prompts={shownPrompts}
      small={small}
      id={id}
      onExitComplete={onExitComplete}
      hidePips={hidePips}
    />
  );
};

export default Prompts;
