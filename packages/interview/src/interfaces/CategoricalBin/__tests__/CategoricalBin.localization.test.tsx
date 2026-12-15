import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import {
  asEntityAttributeReference,
  type LocalizationDeclaration,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../../contract/types';
import protocol from '../../../store/modules/protocol';
import session, { type SessionState } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { StageProps } from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import CategoricalBin from '../CategoricalBin';

vi.mock('../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));

vi.mock('../../../analytics/useTrack', () => ({
  useTrack: () => vi.fn(),
  useCaptureException: () => vi.fn(),
}));

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('IntersectionObserver', NoopObserver);
});

const NODE_TYPE = testTypeId('person');
const CATEGORY_VARIABLE = testVariableId('category');

const LOCALIZATION: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en', 'ar'],
};

const stage: StageProps<'CategoricalBin'>['stage'] = {
  id: testId('stage'),
  type: 'CategoricalBin',
  label: { en: 'Categorise people', ar: 'تصنيف الأشخاص' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  prompts: [
    {
      id: testId('prompt'),
      text: { en: 'Which group?', ar: 'أي مجموعة؟' },
      variable: asEntityAttributeReference(CATEGORY_VARIABLE),
    },
  ],
};

const protocolPayload: ProtocolPayload = {
  id: 'protocol',
  hash: 'hash',
  importedAt: '2024-01-01T00:00:00.000Z',
  assets: [],
  name: 'Test protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'ar'] },
  codebook: {
    node: {
      [NODE_TYPE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [CATEGORY_VARIABLE]: {
            name: 'Category',
            type: 'categorical',
            component: 'CheckboxGroup',
            options: [
              {
                id: testId('CategoricalBin option 1'),
                label: { en: 'Family', ar: 'العائلة' },
                value: 'family',
              },
              // No Arabic translation: the participant sees the default.
              {
                id: testId('CategoricalBin option 2'),
                label: { en: 'Friends' },
                value: 'friends',
              },
            ],
          },
        },
      }),
    },
    edge: {},
    ego: { variables: {} },
  },
  stages: [stage],
};

const sessionState: SessionState = {
  id: 'session',
  startTime: '2024-01-01T00:00:00.000Z',
  finishTime: null,
  exportTime: null,
  lastUpdated: '2024-01-01T00:00:00.000Z',
  network: {
    ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
    nodes: [],
    edges: [],
  },
};

function renderInArabic() {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: { session: sessionState, protocol: protocolPayload },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

  render(
    <TestProtocolLocalization localization={LOCALIZATION} locale="ar">
      <Provider store={store}>
        <TestInterviewAssets>
          <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
            <DialogProvider>
              <DndStoreProvider>
                <CategoricalBin
                  stage={stage}
                  getNavigationHelpers={() => ({
                    moveForward: () => {},
                    moveBackward: () => {},
                  })}
                />
              </DndStoreProvider>
            </DialogProvider>
          </CurrentStepProvider>
        </TestInterviewAssets>
      </Provider>
    </TestProtocolLocalization>,
  );
}

// The interview sets one language for everything it renders, so a label names
// none of its own, nor does any wrapper between it and the stage.
const marksOwnLanguage = (text: string) =>
  screen.getByText(text).closest('[lang], [dir]') !== null;

describe('CategoricalBin bin labels', () => {
  it('shows a translated option label in the interview language', () => {
    renderInArabic();

    expect(marksOwnLanguage('العائلة')).toBe(false);
  });

  it('shows an untranslated option label in the default language, with no language of its own', () => {
    renderInArabic();

    expect(marksOwnLanguage('Friends')).toBe(false);
  });
});
