import { describe, expect, it } from 'vitest';

import { getLocaleMetadata, type Stage } from '@codaco/protocol-validation';

import { testId } from '../../__tests__/testIds';
import { createInitialNetwork } from '../../contract/network';
import type { InterviewPayload } from '../../contract/types';
import {
  localePreferenceRestored,
  requestedLocalesStated,
} from '../../store/modules/ui';
import { store as createStore } from '../../store/store';
import { getInterviewValues } from '../interviewReads';
import { getStageAvailabilityMap } from '../skip-logic';

const stages = [
  {
    id: testId('spanish only'),
    type: 'Information',
    label: 'Spanish only',
    content: { en: 'Hello' },
    skipLogic: {
      action: 'SHOW',
      filter: {
        rules: [
          {
            id: testId('rule spanish'),
            type: 'contextual',
            options: {
              attribute: 'interviewLanguage',
              operator: 'EXACTLY',
              value: 'es',
            },
          },
        ],
      },
    },
  },
] satisfies unknown[] as unknown as Stage[];

const payload: InterviewPayload = {
  session: {
    id: 'interview-1',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    localeOptions: [getLocaleMetadata('en'), getLocaleMetadata('es')],
    network: createInitialNetwork(),
  },
  protocol: {
    id: 'protocol-1',
    hash: 'hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Study',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en', 'es'] },
    assets: [],
    codebook: {},
    stages,
  },
};

describe('the language of the interview in skip logic', () => {
  it('is the language that the browser asks for, until the participant chooses another', () => {
    const store = createStore(payload, { onSync: () => Promise.resolve() });
    const route = () => getStageAvailabilityMap(store.getState())[0]?.kind;

    expect(getInterviewValues(store.getState())).toEqual({
      interviewId: 'interview-1',
      protocolName: 'Study',
      interviewLanguage: 'en',
    });
    expect(route()).toBe('local-skip');

    store.dispatch(requestedLocalesStated(['es-MX']));
    expect(route()).toBe('available');

    store.dispatch(localePreferenceRestored('en'));
    expect(route()).toBe('local-skip');
  });
});
