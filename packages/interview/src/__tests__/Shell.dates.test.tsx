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

import { createInitialNetwork } from '../contract/network';
import type { InterviewPayload } from '../contract/types';
import Shell from '../Shell';
import { testId } from './testIds';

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

function Host() {
  const [step, setStep] = useState(0);
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      <Shell
        payload={payload}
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
