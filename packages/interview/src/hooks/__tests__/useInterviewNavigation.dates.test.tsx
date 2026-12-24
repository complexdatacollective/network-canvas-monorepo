import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dynamicValueNameFor,
  getLocaleMetadata,
  type Stage,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import type { InterviewPayload } from '../../contract/types';
import { getInterviewDate } from '../../selectors/interviewReads';
import { getStageAvailabilityMap } from '../../selectors/skip-logic';
import { dateRead } from '../../store/modules/ui';
import { store as createStore } from '../../store/store';
import useInterviewNavigation from '../useInterviewNavigation';

const BORN = testVariableId('born');
const YEARS = testId('function years');

const information = (id: string) => ({
  id: testId(id),
  type: 'Information',
  label: id,
  content: { en: `# ${id}` },
});

/** Shown only to participants who are 18 or older. */
const adultsOnly = {
  ...information('adults only'),
  functions: {
    [YEARS]: {
      function: 'yearsSince',
      date: {
        value: dynamicValueNameFor({
          kind: 'attribute',
          role: 'ego',
          variableId: BORN,
        }),
      },
    },
  },
  skipLogic: {
    action: 'SKIP',
    filter: {
      rules: [
        {
          type: 'function',
          id: testId('rule years'),
          options: { function: YEARS, operator: 'LESS_THAN', value: 18 },
        },
      ],
    },
  },
};

const ADULTS_ONLY = 1;

/** The participant turns 18 on 25 December 2026. */
const payload = (finishTime: string | null = null): InterviewPayload => ({
  session: {
    id: 'dates',
    startTime: '2026-12-24T12:00:00.000Z',
    finishTime,
    exportTime: null,
    lastUpdated: '2026-12-24T12:00:00.000Z',
    localeOptions: [getLocaleMetadata('en')],
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: { [BORN]: '2008-12-25' },
      },
      nodes: [],
      edges: [],
    },
  },
  protocol: {
    id: 'dates-protocol',
    hash: 'dates-hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Dates',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {
      ego: { variables: { [BORN]: { name: 'born', type: 'datetime' } } },
      node: {},
      edge: {},
    },
    assets: [],
    stages: [
      information('first'),
      adultsOnly,
      information('last'),
    ] as unknown as Stage[],
  },
});

const goToTime = (local: string) => vi.setSystemTime(new Date(local));

function renderNavigation(initialStep: number) {
  const onSync = vi.fn().mockResolvedValue(undefined);
  const store = createStore(payload(), { onSync });
  const steps: number[] = [];
  let hostSetStep: (step: number) => void = () => undefined;
  function Wrapper({ children }: { children: ReactNode }) {
    const [step, setStep] = useState(initialStep);
    hostSetStep = setStep;
    return (
      <Provider store={store}>
        <CurrentStepProvider
          currentStep={step}
          onStepChange={(next) => {
            steps.push(next);
            setStep(next);
          }}
        >
          {children}
        </CurrentStepProvider>
      </Provider>
    );
  }
  const { result } = renderHook(() => useInterviewNavigation(), {
    wrapper: Wrapper,
  });
  return {
    result,
    store,
    steps,
    onSync,
    hostMovesTo: (step: number) => {
      act(() => hostSetStep(step));
      act(() => result.current.handleExitComplete());
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  goToTime('2026-12-24T23:59:00');
});

afterEach(() => {
  vi.useRealTimers();
});

// Nobody answers anything after midnight, so nothing but the navigation
// itself can make the route read the new date.
describe('the route after midnight passes on a stage', () => {
  it('is read by the new date when Next is pressed', async () => {
    const { result, steps } = renderNavigation(0);
    goToTime('2026-12-25T00:01:00');
    await act(async () => result.current.moveForward());
    expect(steps).toEqual([ADULTS_ONLY]);
  });

  it('is read by the same date before midnight', async () => {
    const { result, steps } = renderNavigation(0);
    await act(async () => result.current.moveForward());
    expect(steps).toEqual([2]);
  });

  it('is read by the new date when Back is pressed', async () => {
    const { result, steps } = renderNavigation(2);
    goToTime('2026-12-25T00:01:00');
    await act(async () => result.current.moveBackward());
    expect(steps).toEqual([ADULTS_ONLY]);
  });

  it('is read by the new date when a stage is chosen in the stages menu', async () => {
    const { result, steps } = renderNavigation(0);
    const confirmUnavailable = vi.fn().mockResolvedValue(false);
    await act(async () =>
      result.current.goToStage(ADULTS_ONLY, confirmUnavailable),
    );
    expect(confirmUnavailable).toHaveBeenCalledTimes(1);
    expect(steps).toEqual([]);

    goToTime('2026-12-25T00:01:00');
    await act(async () =>
      result.current.goToStage(ADULTS_ONLY, confirmUnavailable),
    );
    expect(confirmUnavailable).toHaveBeenCalledTimes(1);
    expect(steps).toEqual([ADULTS_ONLY]);
  });

  it('is read by the new date when the host changes the step', () => {
    const before = renderNavigation(0);
    before.hostMovesTo(ADULTS_ONLY);
    expect(before.steps).toEqual([0]);

    const after = renderNavigation(0);
    goToTime('2026-12-25T00:01:00');
    after.hostMovesTo(ADULTS_ONLY);
    expect(after.steps).toEqual([]);
    expect(after.result.current.currentStep).toBe(ADULTS_ONLY);
    expect(after.result.current.canRenderStage).toBe(true);
  });

  it('leaves the date that the stage being left shows, until another stage is reached', async () => {
    const { result, store } = renderNavigation(0);
    goToTime('2026-12-25T00:01:00');
    await act(async () => result.current.moveForward());
    expect(getInterviewDate(store.getState())).toBe('2026-12-24');

    act(() => result.current.handleExitComplete());
    expect(getInterviewDate(store.getState())).toBe('2026-12-25');
  });
});

describe('reading the date', () => {
  it('gives the host nothing to store', () => {
    const { store, onSync } = renderNavigation(0);
    onSync.mockClear();
    goToTime('2026-12-25T00:01:00');
    act(() => {
      store.dispatch(dateRead());
    });
    expect(store.getState().ui.today).toBe('2026-12-25');
    expect(onSync).not.toHaveBeenCalled();
  });

  it('changes nothing in the store on the same day', () => {
    const { store } = renderNavigation(0);
    const before = store.getState();
    store.dispatch(dateRead());
    expect(store.getState()).toBe(before);
  });
});

describe('a finished interview', () => {
  it.each([
    '2026-12-24T13:00:00',
    '2026-12-26T12:00:00',
    '2030-01-01T12:00:00',
  ])(
    'has the route of the date on which it finished when it is reviewed at %s',
    (reviewedAt) => {
      const finishedAt = new Date('2026-12-24T12:30:00').toISOString();
      goToTime(reviewedAt);
      const store = createStore(payload(finishedAt), {
        onSync: () => Promise.resolve(),
      });
      const kinds = () =>
        Object.values(getStageAvailabilityMap(store.getState())).map(
          ({ kind }) => kind,
        );
      expect(kinds()).toEqual(['available', 'local-skip', 'available']);
      store.dispatch(dateRead());
      expect(kinds()).toEqual(['available', 'local-skip', 'available']);
      expect(getInterviewDate(store.getState())).toBe('2026-12-24');
    },
  );
});
