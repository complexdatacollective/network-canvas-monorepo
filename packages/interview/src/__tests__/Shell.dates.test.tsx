import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import {
  dynamicValueNameFor,
  getLocaleMetadata,
  type Stage,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { createInitialNetwork } from '../contract/network';
import type { InterviewPayload } from '../contract/types';
import Shell from '../Shell';
import { testId, testVariableId } from './testIds';

vi.mock('../hooks/useMediaQuery', () => ({ default: () => false }));

vi.mock('../interfaces', async () => {
  const { default: Information } =
    await import('../interfaces/Information/Information');
  return { default: () => Information };
});

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TODAY = testId('function today');
const today = dynamicValueNameFor({ kind: 'function', id: TODAY });

/** A stage whose heading shows `name` and today's date. */
const dated = (name: string) => ({
  id: testId(name),
  type: 'Information',
  label: name,
  functions: { [TODAY]: { function: 'today' } },
  content: { en: `# ${name}: {${today}}` },
});

const payload: InterviewPayload = {
  session: {
    id: 'dates-on-screen',
    startTime: '2026-12-24T12:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-12-24T12:00:00.000Z',
    localeOptions: [getLocaleMetadata('en')],
    network: createInitialNetwork(),
  },
  protocol: {
    id: 'dates-on-screen-protocol',
    hash: 'dates-on-screen-hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Dates on screen',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {},
    assets: [],
    stages: [
      dated('First'),
      dated('Second'),
      dated('Third'),
    ] as unknown as Stage[],
  },
};

const BORN = testVariableId('born');
const YEARS = testId('function years');
const FINISH = testId('finish');

/**
 * An interview that finished on the day before the participant turned 18,
 * whose second stage is only for participants who are 18 or older.
 */
const finishedPayload: InterviewPayload = {
  session: {
    ...payload.session,
    finishTime: new Date('2026-12-24T12:30:00').toISOString(),
    finishStageId: FINISH,
    network: {
      ...payload.session.network,
      ego: {
        ...payload.session.network.ego,
        [entityAttributesProperty]: { [BORN]: '2008-12-25' },
      },
    },
  },
  protocol: {
    ...payload.protocol,
    codebook: {
      ego: { variables: { [BORN]: { name: 'born', type: 'datetime' } } },
    },
    stages: [
      dated('First'),
      {
        id: testId('adults'),
        type: 'Information',
        label: 'Adults',
        content: { en: '# Adults' },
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
      },
      { id: FINISH, type: 'FinishSession', mode: 'automatic', label: 'Finish' },
    ] as unknown as Stage[],
  },
};

function Host({
  payload: shown = payload,
  opensAt = 0,
  ...opening
}: {
  payload?: InterviewPayload;
  opensAt?: number;
  reviewMode?: boolean;
  openFinishedAsActive?: boolean;
}) {
  const [step, setStep] = useState(opensAt);
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      <Shell
        {...opening}
        payload={shown}
        currentStep={step}
        onStepChange={setStep}
        onSync={() => Promise.resolve()}
        requestedLocales={['en']}
        onFinish={() => Promise.resolve()}
        onRequestAsset={() => Promise.resolve('')}
        analytics={{ installationId: 'test', hostApp: 'test' }}
        disableAnalytics
      />
    </AnimationProvider>
  );
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
  vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('today’s date in a stage’s text', () => {
  it('stays the same on a stage that is left after midnight, and is the new date on the next', async () => {
    vi.setSystemTime(new Date('2026-12-24T23:59:00'));
    // Every heading that is shown, at any moment.
    const shown = new Set<string>();
    const observer = new MutationObserver(() => {
      for (const heading of document.querySelectorAll('h1')) {
        shown.add(heading.textContent);
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    try {
      render(<Host />);
      await screen.findByRole('heading', { name: 'First: December 24, 2026' });

      vi.setSystemTime(new Date('2026-12-25T00:01:00'));
      await userEvent.click(screen.getByTestId('next-button'));
      await screen.findByRole('heading', { name: 'Second: December 25, 2026' });
    } finally {
      observer.disconnect();
    }
    expect([...shown]).toEqual([
      'First: December 24, 2026',
      'Second: December 25, 2026',
    ]);
  });
});

describe('a finished interview that is opened on a later date', () => {
  it.each([
    ['reviewed', { reviewMode: true }],
    ['opened to be changed', { openFinishedAsActive: true }],
  ])(
    'opens at the last stage of the route on its finish date when it is %s',
    async (_, opening) => {
      vi.setSystemTime(new Date('2026-12-26T12:00:00'));
      render(<Host payload={finishedPayload} opensAt={2} {...opening} />);
      expect(
        await screen.findByRole('heading', { name: /^First|^Adults/ }),
      ).toHaveTextContent('First: December 24, 2026');
    },
  );
});
