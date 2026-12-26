import { act, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, StrictMode, useState } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { getLocaleMetadata, type Stage } from '@codaco/protocol-validation';

import { createInitialNetwork } from '../contract/network';
import type { InterviewPayload } from '../contract/types';
import { storeLocalePreference } from '../localization/localePreferenceStorage';
import Shell from '../Shell';
import { withInterfaceText } from '../wording/suppliedWording';
import { testId } from './testIds';

vi.mock('../hooks/useMediaQuery', () => ({ default: () => false }));
// Each stage shows its label, so a test sees at which one the interview is.
vi.mock('../interfaces', () => ({
  default: () =>
    function LabelledStage({ stage }: { stage: { label: string } }) {
      return <h1>{stage.label}</h1>;
    },
}));

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

const INTERVIEW = 'interview-1';

const information = (label: string, extra = {}) => ({
  id: testId(label),
  type: 'Information',
  label,
  content: { en: label },
  ...extra,
});
const forSpanish = {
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
};
const automaticFinish = {
  id: testId('finish'),
  type: 'FinishSession',
  label: 'Finish',
  mode: 'automatic',
  outcome: 'completed',
};

const payloadOf = (
  stages: unknown[],
  finishTime: string | null = null,
): InterviewPayload => ({
  session: {
    id: INTERVIEW,
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    localeOptions: [getLocaleMetadata('en'), getLocaleMetadata('es')],
    network: createInitialNetwork(),
  },
  protocol: withInterfaceText({
    id: 'protocol-1',
    hash: 'hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Study',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en', 'es'] },
    assets: [],
    codebook: {},
    stages: stages as Stage[],
  }),
});

const onStepChange = vi.fn<(step: number) => void>();

/** A host that owns the step, as Fresco and Interviewer do. */
function Host({
  start = 0,
  ...props
}: Partial<Parameters<typeof Shell>[0]> & {
  payload: InterviewPayload;
  start?: number;
}) {
  const [step, setStep] = useState(start);
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      <Shell
        requestedLocales={['en']}
        onSync={() => Promise.resolve()}
        onFinish={() => Promise.resolve()}
        onRequestAsset={() => Promise.resolve('')}
        analytics={{ installationId: 'test', hostApp: 'test' }}
        disableAnalytics
        currentStep={step}
        onStepChange={(next) => {
          onStepChange(next);
          setStep(next);
        }}
        {...props}
      />
    </AnimationProvider>
  );
}

const roots: Root[] = [];
/** Renders on a server, where this tab's choice is unknown, and hydrates. */
const hydrate = async (view: ReactNode) => {
  const container = document.createElement('div');
  const noChoice = vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
  try {
    container.innerHTML = renderToString(view);
  } finally {
    noChoice.mockRestore();
  }
  document.body.append(container);
  const onRecoverableError = vi.fn();
  await act(async () => {
    roots.push(hydrateRoot(container, view, { onRecoverableError }));
    await Promise.resolve();
  });
  expect(onRecoverableError).not.toHaveBeenCalled();
};

afterEach(() => {
  act(() => roots.splice(0).forEach((root) => root.unmount()));
  document.body.replaceChildren();
  window.sessionStorage.clear();
  onStepChange.mockClear();
});

const mounts = [
  ['a client render', (view: ReactNode) => void render(view)],
  [
    'a client render in strict mode',
    (view: ReactNode) => void render(<StrictMode>{view}</StrictMode>),
  ],
  ['the hydration of a server render', hydrate],
] as const;

const expectStage = (name: string) =>
  waitFor(() => expect(screen.getByRole('heading', { name })).toBeVisible());

describe.each(mounts)(
  'the route by the interview language, in %s',
  (_, mount) => {
    const startsInSpanish = payloadOf([
      information('Spanish welcome', forSpanish),
      information('Second'),
      automaticFinish,
    ]);

    it.each([
      ["the browser's languages", { requestedLocales: ['es-MX'] }, undefined],
      ['the choice made in this tab', {}, 'es'],
      ['the language that the host states', { statedLocale: 'es' }, undefined],
    ])('shows the first stage by %s', async (_name, props, chosen) => {
      if (chosen) storeLocalePreference(INTERVIEW, chosen);
      await mount(<Host payload={startsInSpanish} {...props} />);
      await expectStage('Spanish welcome');
      expect(onStepChange).not.toHaveBeenCalled();
    });

    it('passes a first stage that is for another language', async () => {
      storeLocalePreference(INTERVIEW, 'en');
      await mount(<Host payload={startsInSpanish} requestedLocales={['es']} />);
      await expectStage('Second');
    });

    it('judges a step that the host sets, which is not the one stored', async () => {
      storeLocalePreference(INTERVIEW, 'es');
      await mount(
        <Host
          payload={payloadOf([
            information('First'),
            information('Spanish only', forSpanish),
            information('Third'),
            automaticFinish,
          ])}
          start={1}
          storedStep={0}
        />,
      );
      await expectStage('Spanish only');
      expect(onStepChange).not.toHaveBeenCalled();
    });

    describe('of a finished interview', () => {
      const finished = payloadOf(
        [
          information('Second'),
          information('Spanish goodbye', forSpanish),
          automaticFinish,
        ],
        '2026-01-02T00:00:00.000Z',
      );

      it.each([
        ['es', 'Spanish goodbye'],
        ['en', 'Second'],
      ])(
        'is reviewed from the last stage in the language chosen in this tab, %s',
        async (chosen, stage) => {
          storeLocalePreference(INTERVIEW, chosen);
          await mount(<Host payload={finished} start={2} reviewMode />);
          await expectStage(stage);
        },
      );

      it('is reopened at the last stage in the language chosen in this tab', async () => {
        storeLocalePreference(INTERVIEW, 'es');
        await mount(
          <Host
            payload={finished}
            start={2}
            storedStep={2}
            openFinishedAsActive
          />,
        );
        await expectStage('Spanish goodbye');
        // The host is told where the interview was entered, and nothing else.
        expect(onStepChange.mock.calls.map(([step]) => step)).not.toContain(0);
        expect(onStepChange).toHaveBeenCalledWith(1);
      });
    });
  },
);
