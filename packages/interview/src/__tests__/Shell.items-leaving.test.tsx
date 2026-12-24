import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import {
  asEntityAttributeReference,
  getLocaleMetadata,
  type Stage,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import type { InterviewPayload } from '../contract/types';
import Shell from '../Shell';
import { testId, testTypeId, testVariableId } from './testIds';

vi.mock('../hooks/useMediaQuery', () => ({ default: () => false }));

// The census pauses before it moves on by itself, as it does for a participant.
vi.mock('@codaco/fresco-ui/hooks/useSafeAnimate', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useShouldSkipAnimations: () => false,
}));

vi.mock('../interfaces', async () => {
  const { default: Information } =
    await import('../interfaces/Information/Information');
  const { default: AlterForm } =
    await import('../interfaces/AlterForm/AlterForm');
  const { default: CategoricalBin } =
    await import('../interfaces/CategoricalBin/CategoricalBin');
  const { default: DyadCensus } =
    await import('../interfaces/DyadCensus/DyadCensus');
  const interfaces: Record<string, unknown> = {
    AlterForm,
    CategoricalBin,
    DyadCensus,
  };
  return { default: (type: string) => interfaces[type] ?? Information };
});

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  // Reported after mount, as a real observer would.
  observe(target: Element) {
    const bounds = target.getBoundingClientRect();
    queueMicrotask(() =>
      this.callback(
        [
          {
            target,
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: bounds,
            intersectionRect: bounds,
            rootBounds: null,
            time: 0,
          },
        ],
        this,
      ),
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
  vi.stubGlobal('scrollTo', vi.fn());
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

const PERSON = testTypeId('person');
const FRIENDS = testTypeId('friends');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const CATEGORY = testVariableId('category');
// A dynamic attribute: whether somebody has no friend yet.
const FRIENDLESS = testId('dynamic friendless');
const HAS_NO_FRIEND = testId('condition has no friend');

/** Keeps only the people without an answer to `attribute`. */
const unanswered = (attribute: string) => ({
  rules: [
    {
      type: 'node' as const,
      id: testId(`rule ${attribute}`),
      options: {
        type: PERSON,
        attribute: asEntityAttributeReference(attribute),
        operator: 'NOT_EXISTS' as const,
      },
    },
  ],
});

const people = { entity: 'node' as const, types: [PERSON] };

const alterForm = {
  id: testId('alter form'),
  type: 'AlterForm',
  label: 'Ages',
  subject: people,
  filter: unanswered(AGE),
  form: formOf([
    {
      id: testId('field age'),
      variable: asEntityAttributeReference(AGE),
      prompt: { en: 'Age' },
    },
  ]),
};

const categoricalBin = {
  id: testId('categorical bin'),
  type: 'CategoricalBin',
  label: 'Categories',
  subject: people,
  filter: unanswered(CATEGORY),
  behaviours: { interactionMode: 'select' },
  prompts: [
    {
      id: testId('bin prompt'),
      text: { en: 'Which category?' },
      variable: asEntityAttributeReference(CATEGORY),
    },
  ],
};

const dyadCensus = {
  id: testId('dyad census'),
  type: 'DyadCensus',
  label: 'Friends',
  subject: people,
  filter: {
    rules: [
      {
        type: 'node',
        id: testId('rule friendless'),
        options: {
          type: PERSON,
          attribute: FRIENDLESS,
          operator: 'EXACTLY',
          value: true,
        },
      },
    ],
  },
  prompts: [
    {
      id: testId('census prompt'),
      text: { en: 'Are they friends?' },
      createEdge: FRIENDS,
      nodeTypes: [PERSON],
    },
  ],
};

const information = (title: string) => ({
  id: testId(title),
  type: 'Information',
  label: title,
  content: { en: `# ${title}` },
});

const payloadOf = (stage: object, names: string[]): InterviewPayload => ({
  session: {
    id: 'items-leaving',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    localeOptions: [getLocaleMetadata('en')],
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: {},
      },
      nodes: names.map((name) => ({
        [entityPrimaryKeyProperty]: name,
        type: PERSON,
        [entityAttributesProperty]: { [NAME]: name },
      })),
      edges: [],
    },
  },
  protocol: {
    id: 'items-leaving-protocol',
    hash: 'items-leaving-hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Items leaving',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {
      node: {
        [PERSON]: {
          ...nodeTypeFixture({
            name: 'Person',
            variables: {
              [NAME]: { name: 'name', type: 'text', component: 'Text' },
              [AGE]: { name: 'age', type: 'number', component: 'Number' },
              [CATEGORY]: {
                name: 'category',
                type: 'categorical',
                component: 'CheckboxGroup',
                options: [
                  { id: testId('family'), value: 1, label: { en: 'Family' } },
                  { id: testId('work'), value: 2, label: { en: 'Work' } },
                ],
              },
            },
          }),
          conditions: {
            ...nodeTypeFixture().conditions,
            [HAS_NO_FRIEND]: {
              about: 'node',
              rules: [
                {
                  type: 'edge',
                  id: testId('rule has no friend'),
                  options: { type: FRIENDS, operator: 'NOT_EXISTS' },
                },
              ],
            },
          },
          dynamicAttributes: {
            [FRIENDLESS]: {
              name: 'friendless',
              type: 'boolean',
              conditionId: HAS_NO_FRIEND,
            },
          },
        },
      },
      edge: { [FRIENDS]: { name: 'Friends', color: 'edge-color-seq-1' } },
    },
    assets: [],
    stages: [
      stage,
      information('After it'),
      information('The end'),
    ] as unknown as Stage[],
  },
});

function renderShell(payload: InterviewPayload) {
  const onStepChange = vi.fn();
  const onSync = vi.fn().mockResolvedValue(undefined);
  function Host() {
    const [step, setStep] = useState(0);
    return (
      <AnimationProvider disableAnimations reducedMotion="always">
        <Shell
          payload={payload}
          currentStep={step}
          onStepChange={(next) => {
            onStepChange(next);
            setStep(next);
          }}
          onSync={onSync}
          requestedLocales={['en']}
          onFinish={() => Promise.resolve()}
          onRequestAsset={() => Promise.resolve('')}
          analytics={{ installationId: 'test', hostApp: 'test' }}
          disableAnalytics
        />
      </AnimationProvider>
    );
  }
  render(<Host />);
  const network = () =>
    (onSync.mock.lastCall?.[1] as InterviewPayload['session'] | undefined)
      ?.network;
  return { onStepChange, network };
}

// Each answer below takes everybody on the stage out of the stage's filter.
describe('a stage whose items all leave its filter', () => {
  it('a form about each person is left once by Next', async () => {
    const user = userEvent.setup();
    const { onStepChange, network } = renderShell(
      payloadOf(alterForm, ['Ann']),
    );
    await user.type(
      await screen.findByRole('spinbutton', { name: 'Age' }),
      '30',
    );
    await user.click(screen.getByTestId('next-button'));

    expect(
      await screen.findByRole('heading', { name: 'After it' }),
    ).toBeInTheDocument();
    expect(network()?.nodes[0]?.[entityAttributesProperty][AGE]).toBe(30);
    expect(onStepChange.mock.calls).toEqual([[1]]);
  });

  it('a bin stage stays until Next, and is left once', async () => {
    const user = userEvent.setup();
    const { onStepChange, network } = renderShell(
      payloadOf(categoricalBin, ['Ann']),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Place Ann in Family' }),
    );
    await vi.waitFor(() =>
      expect(network()?.nodes[0]?.[entityAttributesProperty][CATEGORY]).toEqual(
        [1],
      ),
    );
    expect(screen.getByText('Which category?')).toBeInTheDocument();
    expect(onStepChange).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('next-button'));
    expect(
      await screen.findByRole('heading', { name: 'After it' }),
    ).toBeInTheDocument();
    expect(onStepChange.mock.calls).toEqual([[1]]);
  });

  it('a census of pairs stays until Next, and is left once', async () => {
    const user = userEvent.setup();
    const { onStepChange, network } = renderShell(
      payloadOf(dyadCensus, ['Ann', 'Ben']),
    );
    await user.click(await screen.findByRole('radio', { name: 'Yes' }));
    await vi.waitFor(() => expect(network()?.edges).toHaveLength(1));
    expect(onStepChange).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('next-button'));

    expect(
      await screen.findByRole('heading', { name: 'After it' }),
    ).toBeInTheDocument();
    expect(onStepChange.mock.calls).toEqual([[1]]);
  });
});
