import type { Store } from '@reduxjs/toolkit';
import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { vi } from 'vitest';

import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import type { StepChangeHandler } from '../../contract/types';
import useInterviewNavigation from '../useInterviewNavigation';

/** The interview's navigation in `store`, in a host that keeps the step. */
export function renderHostedNavigation(
  store: Store,
  {
    initialStep = 0,
    initialStageOverrideIndex,
    reviewMode = false,
  }: Readonly<{
    initialStep?: number;
    initialStageOverrideIndex?: number;
    reviewMode?: boolean;
  }> = {},
) {
  const onStepChange = vi.fn<StepChangeHandler>();

  // The host's own way to change the step, as browser Back or a link would.
  let hostSetStep: (step: number) => void = () => undefined;

  function Wrapper({ children }: { children: ReactNode }) {
    const [step, setStep] = useState(initialStep);
    hostSetStep = setStep;
    return (
      <Provider store={store}>
        <CurrentStepProvider
          currentStep={step}
          onStepChange={(nextStep, meta) => {
            onStepChange(nextStep, meta);
            setStep(nextStep);
          }}
        >
          {children}
        </CurrentStepProvider>
      </Provider>
    );
  }

  const { result } = renderHook(
    () => useInterviewNavigation(initialStageOverrideIndex, reviewMode),
    { wrapper: Wrapper },
  );
  /** The host moves to `step` itself, and the stage left finishes leaving. */
  const hostMovesTo = (step: number) => {
    act(() => hostSetStep(step));
    act(() => result.current.handleExitComplete());
  };
  return { result, onStepChange, hostMovesTo };
}
