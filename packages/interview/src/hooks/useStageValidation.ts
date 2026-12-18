'use client';

import { useContext, useEffect, useLayoutEffect, useRef } from 'react';

import type { StageValidationKind } from '../analytics/events';
import { useTrack } from '../analytics/useTrack';
import { StageMetadataContext } from '../contexts/StageMetadataContext';
import type { InterviewNoticeContent } from '../toast/InterviewNotice';
import { useNavigationHints } from '../toast/useNavigationHints';
import type { Direction, NavigationIntent } from '../types';

type StageConstraint = {
  direction: 'forwards' | 'backwards' | 'both';
  isMet: boolean;
  /**
   * Structural validation kind for analytics. Stable, lowercase, snake_case.
   * Examples: "min_nodes", "required_field", "passphrase_mismatch".
   * Never a rendered message.
   */
  kind?: StageValidationKind;
  /**
   * Shown on the button that the participant pressed while the constraint
   * is not met, and closed once it is met.
   */
  hint: Pick<InterviewNoticeContent, 'description' | 'variant' | 'icon'> & {
    timeout?: number;
  };
};

type UseStageValidationOptions = {
  constraints: StageConstraint[];
};

/**
 * Keeps the participant on the stage while any of its constraints is not
 * met, with a hint on Back or Next that says why.
 */
function useStageValidation({ constraints }: UseStageValidationOptions) {
  const registerBeforeNext = useContext(StageMetadataContext);
  const { showHint, closeHint } = useNavigationHints();
  const track = useTrack();

  const constraintsRef = useRef(constraints);
  useLayoutEffect(() => {
    constraintsRef.current = constraints;
  });

  // The hint shown for each constraint: constraint index -> hint id
  const activeHintsRef = useRef(new Map<number, string>());
  // Track previous isMet values for auto-close
  const prevIsMetRef = useRef<boolean[]>([]);

  // Close hints when their constraints go from unmet to met
  useEffect(() => {
    const prevValues = prevIsMetRef.current;
    const activeHints = activeHintsRef.current;

    constraints.forEach((constraint, index) => {
      if (constraint.isMet && prevValues[index] === false) {
        const hintId = activeHints.get(index);
        if (hintId) {
          closeHint(hintId);
          activeHints.delete(index);
        }
      }
    });

    prevIsMetRef.current = constraints.map((c) => c.isMet);
  }, [constraints, closeHint]);

  // A stage with nothing to check registers no handler: navigation treats any
  // registered handler as a reason to keep Next live at a review's end.
  const hasConstraints = constraints.length > 0;

  // Register the keyed beforeNext handler
  useEffect(() => {
    if (!hasConstraints) return undefined;

    const handler = (direction: Direction, intent: NavigationIntent) => {
      if (intent === 'jump') {
        return true;
      }

      const currentConstraints = constraintsRef.current;
      const activeHints = activeHintsRef.current;

      for (let i = 0; i < currentConstraints.length; i++) {
        const constraint = currentConstraints[i]!;
        const matchesDirection =
          constraint.direction === 'both' || constraint.direction === direction;

        if (matchesDirection && !constraint.isMet) {
          track('stage_validation_failed', {
            validation_kind: constraint.kind ?? 'unknown',
            direction,
          });

          if (!activeHints.has(i)) {
            const hintId = showHint({
              ...constraint.hint,
              // On the button that was pressed.
              target: direction === 'forwards' ? 'forward' : 'backward',
              onRemove: () => {
                activeHints.delete(i);
              },
            });

            activeHints.set(i, hintId);
          }

          return false;
        }
      }

      return true;
    };

    registerBeforeNext('stageValidation', handler);

    const activeHints = activeHintsRef.current;

    return () => {
      registerBeforeNext('stageValidation', null);

      for (const hintId of activeHints.values()) {
        closeHint(hintId);
      }
      activeHints.clear();
    };
  }, [hasConstraints, registerBeforeNext, showHint, closeHint, track]);

  return { showHint, closeHint };
}

export default useStageValidation;
