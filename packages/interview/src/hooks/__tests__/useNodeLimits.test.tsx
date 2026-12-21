import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dynamicValueNameFor,
  type LocalizedString,
  type Stage,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { StageMetadataContext } from '../../contexts/StageMetadataContext';
import { StageDynamicValues } from '../../dynamicValues/DynamicValueScope';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import type { BeforeNextFunction, RegisterBeforeNext } from '../../types';
import { suppliedStageText } from '../../wording/suppliedWording';
import useNodeLimits from '../useNodeLimits';

const showHint = vi.fn((_hint: { description: unknown }) => 'hint');

vi.mock('../../toast/useNavigationHints', () => ({
  useNavigationHints: () => ({ showHint, closeHint: vi.fn() }),
}));

vi.mock('../useReadyForNextStage', () => ({
  default: () => ({ updateReady: vi.fn() }),
}));

vi.mock('../../analytics/useTrack', () => ({
  useTrack: () => vi.fn(),
}));

vi.mock('../useStageSubjectName', () => ({
  useStageSubjectName: () => 'Person',
}));

const NAME = testVariableId('name');
const egoName = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: NAME,
});

const stage = {
  id: testId('stage'),
  type: 'NameGenerator',
  label: { en: 'Friends' },
} as unknown as Stage;

const store = () =>
  configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: { [NAME]: 'Ada' } },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {},
          edge: {},
          ego: { variables: { [NAME]: { name: 'name', type: 'text' } } },
        },
        stages: [stage],
      } as never,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

/** Network Canvas's English notice for a stage's minimum. */
const suppliedMinimumNotice = (): LocalizedString => {
  const found = suppliedStageText('NameGenerator', {
    defaultLocale: 'en',
    locales: ['en'],
  }).find(({ path }) => path.at(-1) === 'minNodesNotice');
  if (found === undefined) throw new Error('No supplied minimum notice');
  return found.value;
};

/** The notice the participant is shown on trying to move on too soon. */
const noticeShown = (minNodesNotice: LocalizedString, minNodes: number) => {
  const registered: { handler: BeforeNextFunction | null } = { handler: null };
  const register = ((key: unknown, fn?: BeforeNextFunction | null) => {
    if (key === 'stageValidation') registered.handler = fn ?? null;
  }) as RegisterBeforeNext;
  const reduxStore = store();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProtocolLocalization>
      <Provider store={reduxStore}>
        <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
          <StageDynamicValues stage={stage}>
            <StageMetadataContext.Provider value={register}>
              {children}
            </StageMetadataContext.Provider>
          </StageDynamicValues>
        </CurrentStepProvider>
      </Provider>
    </TestProtocolLocalization>
  );
  renderHook(
    () =>
      useNodeLimits({
        stageNodeCount: 0,
        minNodes,
        maxNodes: Infinity,
        minNodesNotice,
        isLastPrompt: true,
      }),
    { wrapper },
  );
  expect(registered.handler?.('forwards', 'step')).toBe(false);
  return showHint.mock.calls.at(-1)?.[0].description;
};

/** The hook's results, rendered in a stage with no one in it yet. */
const limitsWith = (options: {
  stageNodeCount: number;
  maxNodes: number;
  adding: number;
  readAdding: () => number;
}) => {
  const reduxStore = store();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProtocolLocalization>
      <Provider store={reduxStore}>
        <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
          <StageDynamicValues stage={stage}>{children}</StageDynamicValues>
        </CurrentStepProvider>
      </Provider>
    </TestProtocolLocalization>
  );
  return renderHook(
    () => useNodeLimits({ ...options, minNodes: 0, isLastPrompt: true }),
    { wrapper },
  ).result.current;
};

describe('the maximum, with people still being added', () => {
  it('is full once the people being added would reach it, while the notice waits for the network', () => {
    const limits = limitsWith({
      stageNodeCount: 1,
      maxNodes: 2,
      adding: 1,
      readAdding: () => 1,
    });
    expect(limits.isFull).toBe(true);
    expect(limits.maxNodesReached).toBe(false);
  });

  it('has room for another person only while the people being added now leave some', () => {
    let addingNow = 0;
    const { hasRoom } = limitsWith({
      stageNodeCount: 0,
      maxNodes: 1,
      adding: 0,
      readAdding: () => addingNow,
    });
    expect(hasRoom()).toBe(true);
    // Read when it is asked, not when the stage last rendered.
    addingNow = 1;
    expect(hasRoom()).toBe(false);
  });
});

describe('useNodeLimits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Network Canvas’s notice with the stage’s minimum', () => {
    expect(noticeShown(suppliedMinimumNotice(), 3)).toBe(
      'You must create at least 3 items before you can continue.',
    );
    expect(noticeShown(suppliedMinimumNotice(), 1)).toBe(
      'You must create at least 1 item before you can continue.',
    );
  });

  it('shows the stage’s own notice with the participant’s answers and the minimum', () => {
    expect(
      noticeShown(
        {
          en: `{${egoName}}, add at least {count, plural, one {# {subject}} other {# people}}`,
        },
        3,
      ),
    ).toBe('Ada, add at least 3 people');
  });
});
