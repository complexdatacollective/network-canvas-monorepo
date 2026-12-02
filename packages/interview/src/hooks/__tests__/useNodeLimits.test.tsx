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
import { StageMetadataContext } from '../../contexts/StageMetadataContext';
import { StageDynamicValues } from '../../dynamicValues/DynamicValueScope';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import type { BeforeNextFunction, RegisterBeforeNext } from '../../types';
import { suppliedStageText } from '../../wording/suppliedWording';
import useNodeLimits from '../useNodeLimits';

const showToast = vi.fn((_toast: { description: unknown }) => 'toast');

vi.mock('../../toast/useInterviewToast', () => ({
  useInterviewToast: () => ({ showToast, closeToast: vi.fn() }),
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
        <StageDynamicValues stage={stage}>
          <StageMetadataContext.Provider value={register}>
            {children}
          </StageMetadataContext.Provider>
        </StageDynamicValues>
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
  return showToast.mock.calls.at(-1)?.[0].description;
};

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
