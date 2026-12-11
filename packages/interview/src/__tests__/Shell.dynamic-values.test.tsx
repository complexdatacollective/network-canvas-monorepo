import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  getLocaleMetadata,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import type { InterviewPayload } from '../contract/types';
import Shell from '../Shell';
import { testId, testTypeId, testVariableId } from './testIds';

const NAME = testVariableId('name');
const NICKNAME = testVariableId('nickname');
const AGE = testVariableId('age');
const GUESS = testVariableId('guess');
const COLOUR = testVariableId('colour');
const RED = testId('option red');

/** The name text gives an attribute of the participant. */
const egoName = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'ego', variableId });
const N = {
  name: egoName(NAME),
  nickname: egoName(NICKNAME),
  colour: egoName(COLOUR),
};

vi.mock('../interfaces', async () => {
  const { default: Information } =
    await import('../interfaces/Information/Information');
  const { default: FinishSession } =
    await import('../interfaces/FinishSession/FinishSession');
  const { default: EgoForm } = await import('../interfaces/EgoForm/EgoForm');
  const { useState: useStateMock } = await import('react');
  // An Information stage with a control that makes it throw while it shows
  // its resolved text.
  function Throws(props: ComponentProps<typeof Information>) {
    const [broken, setBroken] = useStateMock(false);
    if (broken) throw new Error('stage failed');
    return (
      <>
        <Information {...props} />
        <button type="button" onClick={() => setBroken(true)}>
          Break the stage
        </button>
      </>
    );
  }
  return {
    default: (type: string) =>
      type === 'FinishSession'
        ? FinishSession
        : type === 'EgoForm'
          ? EgoForm
          : type === 'Throws'
            ? Throws
            : Information,
  };
});

vi.mock('../hooks/useMediaQuery', () => ({ default: () => false }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.stubGlobal('IntersectionObserver', ResizeObserverStub);
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * A name a participant could type, built to break out of the text it is
 * shown in if it were ever parsed: markdown emphasis, a link, raw HTML and
 * message syntax. It also stands in for any value that must not leak.
 */
const HOSTILE_NAME =
  'LEAK_SENTINEL **bold** [link](https://example.com) <img src=x onerror=alert(1)> {name}';

const GREETING = {
  en: `{${N.name}, select, missing {Welcome} other {Welcome, {${N.name}}}}`,
};

const BODY = `Thanks for **joining**{${N.name}, select, missing {.} other {, {${N.name}}.}} [Your page]({${N.name}, select, missing {https://example.com} other {https://example.com/{${N.name}}}}): {${N.nickname}, select, missing {none} other {{${N.nickname}}}}`;

const information = {
  id: testId('welcome'),
  type: 'Information' as const,
  label: { en: 'Welcome' },
  content: { en: `# ${GREETING.en}\n\n${BODY}` },
};

const finishStage = {
  id: testId('finish'),
  type: 'FinishSession' as const,
  mode: 'confirmation' as const,
  label: { en: 'Finish' },
  content: { en: '# All done\n\nThank you.' },
  finishedContent: { en: 'This interview is finished.' },
  finishLabel: { en: 'Finish' },
  finishConfirmation: { en: 'Finish this interview?' },
  finishFailed: { en: 'The interview could not be finished.' },
  outcome: 'completed' as const,
};

function makePayload({
  name,
  nickname,
}: {
  name?: string;
  nickname?: string;
}): InterviewPayload {
  return {
    session: {
      id: 'dynamic-values-session',
      startTime: '2026-01-01T00:00:00.000Z',
      finishTime: null,
      exportTime: null,
      lastUpdated: '2026-01-01T00:00:00.000Z',
      localeOptions: [getLocaleMetadata('en')],
      network: {
        ego: {
          [entityPrimaryKeyProperty]: 'ego',
          [entityAttributesProperty]: {
            ...(name !== undefined && { [NAME]: name }),
            ...(nickname !== undefined && { [NICKNAME]: nickname }),
          },
        },
        nodes: [],
        edges: [],
      },
    },
    protocol: {
      id: 'dynamic-values-protocol',
      hash: 'dynamic-values-hash',
      importedAt: '2026-01-01T00:00:00.000Z',
      name: 'Dynamic values protocol',
      schemaVersion: 9,
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook: {
        ego: {
          variables: {
            [NAME]: { name: 'name', type: 'text' },
            [NICKNAME]: { name: 'nickname', type: 'text' },
          },
        },
        node: {},
        edge: {},
      },
      assets: [],
      stages: [information, finishStage],
    },
  } as InterviewPayload;
}

function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

/** A host that follows the interview's own navigation. */
function Host({
  payload,
  posthogClient,
  disableAnalytics,
  onSync = () => Promise.resolve(),
  onFinish = () => Promise.resolve(),
}: {
  payload: InterviewPayload;
  posthogClient?: unknown;
  disableAnalytics: boolean;
  onSync?: ComponentProps<typeof Shell>['onSync'];
  onFinish?: ComponentProps<typeof Shell>['onFinish'];
}) {
  const [step, setStep] = useState(0);
  return (
    <Shell
      payload={payload}
      currentStep={step}
      onStepChange={setStep}
      onSync={onSync}
      requestedLocales={['en']}
      onFinish={onFinish}
      onRequestAsset={() => Promise.resolve('blob://asset')}
      analytics={{ installationId: 'test', hostApp: 'test' }}
      disableAnalytics={disableAnalytics}
      posthogClient={posthogClient as never}
    />
  );
}

function renderShell(
  payload: InterviewPayload,
  analytics: Omit<ComponentProps<typeof Host>, 'payload'> = {
    disableAnalytics: true,
  },
) {
  return render(<Host payload={payload} {...analytics} />, {
    wrapper: WithoutMotion,
  });
}

describe('dynamic values in a stage’s text', () => {
  it('shows the participant’s value, marked out and announced as a dynamic value', async () => {
    renderShell(makePayload({ name: 'Ada', nickname: 'C-17' }));

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName('Welcome, Ada');
    expect(heading).toHaveTextContent('Welcome, Ada');
    expect(heading.querySelector('[data-dynamic-value]')).not.toBeNull();
    expect(screen.getByText('joining').tagName).toBe('STRONG');
    expect(screen.getAllByText('C-17', { exact: false })).not.toHaveLength(0);
  });

  it('shows the version for a missing value as ordinary text', async () => {
    renderShell(makePayload({}));

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName('Welcome');
    expect(document.querySelector('[data-dynamic-value]')).toBeNull();
    expect(screen.getByText(/: none$/)).toBeInTheDocument();
  });

  it('never lets a value become markdown, HTML or a link destination', async () => {
    renderShell(
      makePayload({ name: HOSTILE_NAME, nickname: 'x)(javascript:alert(1)' }),
    );

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(`Welcome, ${HOSTILE_NAME}`);
    // The only emphasis and link are the ones the researcher wrote.
    expect(document.querySelectorAll('strong')).toHaveLength(1);
    expect(document.querySelector('img')).toBeNull();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://example.com/');
  });

  it('never sends a value to analytics or the console', async () => {
    const client = {
      capture: vi.fn(),
      register: vi.fn(),
      captureException: vi.fn(),
    };
    const consoleCalls = (
      ['log', 'info', 'warn', 'error', 'debug'] as const
    ).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );

    renderShell(
      makePayload({ name: HOSTILE_NAME, nickname: 'LEAK_SENTINEL_CASE' }),
      {
        posthogClient: client,
        disableAnalytics: false,
      },
    );
    await screen.findByRole('heading', { level: 1 });
    await userEvent.setup().click(screen.getByTestId('next-button'));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'All done' }),
      ).toBeInTheDocument(),
    );

    expect(client.capture).toHaveBeenCalled();
    const sent = JSON.stringify([
      client.capture.mock.calls,
      client.register.mock.calls,
      client.captureException.mock.calls,
      ...consoleCalls.map((spy) => spy.mock.calls),
    ]);
    expect(sent).not.toContain('LEAK_SENTINEL');
  });

  it('shows the corrected value when the participant goes back and returns', async () => {
    const payload = makePayload({ name: 'Ada' });
    payload.protocol.stages = [
      {
        id: 'about-you',
        type: 'EgoForm',
        label: { en: 'About you' },
        form: formOf(
          [
            {
              id: 'field-1',
              variable: NAME,
              prompt: { en: 'What is your name?' },
            },
          ],
          { before: '# About you' },
        ),
      },
      information,
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    payload.protocol.codebook.ego = {
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [NICKNAME]: { name: 'nickname', type: 'text', component: 'Text' },
      },
    } as InterviewPayload['protocol']['codebook']['ego'];
    renderShell(payload);

    const user = userEvent.setup();
    await screen.findByRole('textbox', { name: 'What is your name?' });
    await user.click(screen.getByTestId('next-button'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome, Ada' }),
    ).toBeInTheDocument();

    await user.click(screen.getByTestId('previous-button'));
    const name = await screen.findByRole('textbox', {
      name: 'What is your name?',
    });
    await user.clear(name);
    await user.type(name, 'Grace');
    await user.click(screen.getByTestId('next-button'));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome, Grace' }),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('Ada');
  });

  it('never persists or hands on the text a value was shown in', async () => {
    const stored = 'PERSIST_SENTINEL_Q7';
    const synced: unknown[] = [];
    const finished: unknown[] = [];
    renderShell(makePayload({ name: stored }), {
      disableAnalytics: true,
      onSync: (...args) => {
        synced.push(args);
        return Promise.resolve();
      },
      onFinish: (...args) => {
        finished.push(args);
        return Promise.resolve();
      },
    });
    const user = userEvent.setup();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: `Welcome, ${stored}`,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('next-button'));
    await user.click(await screen.findByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(synced.length).toBeGreaterThan(0));

    const persisted = JSON.stringify([
      synced,
      finished,
      Object.entries(localStorage),
      Object.entries(sessionStorage),
    ]);
    // The stored attribute is network data and is allowed where it is kept.
    expect(persisted).toContain(stored);
    expect(persisted).not.toContain(`Welcome, ${stored}`);
    expect(persisted).not.toContain(`joining, ${stored}`);
    expect(persisted).not.toContain('Thanks for');
  });

  it('never sends a value to analytics or the console when a stage showing it fails', async () => {
    const client = {
      capture: vi.fn(),
      register: vi.fn(),
      captureException: vi.fn(),
    };
    const consoleCalls = (
      ['log', 'info', 'warn', 'error', 'debug'] as const
    ).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const payload = makePayload({
      name: HOSTILE_NAME,
      nickname: 'LEAK_SENTINEL_CASE',
    });
    payload.protocol.stages = [
      { ...information, type: 'Throws' },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    renderShell(payload, { posthogClient: client, disableAnalytics: false });

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('LEAK_SENTINEL');
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Break the stage' }));

    await waitFor(() => expect(client.captureException).toHaveBeenCalled());
    expect(
      screen.getByRole('heading', { level: 1, name: 'There was an error' }),
    ).toBeInTheDocument();
    const sent = JSON.stringify([
      client.capture.mock.calls,
      client.register.mock.calls,
      client.captureException.mock.calls.map(([error, properties]) => [
        error instanceof Error
          ? [error.name, error.message, error.stack]
          : error,
        properties,
      ]),
      ...consoleCalls.map((spy) =>
        spy.mock.calls.map((call) =>
          call.map((argument) =>
            argument instanceof Error
              ? [argument.name, argument.message, argument.stack]
              : argument,
          ),
        ),
      ),
    ]);
    expect(sent).toContain('stage failed');
    expect(sent).not.toContain('LEAK_SENTINEL');
  });

  it('shows a form’s earlier answer in a later question as it is typed', async () => {
    const payload = makePayload({ name: 'Ada' });
    payload.protocol.stages = [
      {
        id: testId('about-you'),
        type: 'EgoForm',
        label: { en: 'About you' },
        form: formOf(
          [
            {
              id: testId('field-1'),
              variable: NAME,
              prompt: { en: 'What is your name?' },
            },
            {
              id: testId('field-2'),
              variable: AGE,
              prompt: {
                en: `{${N.name}, select, missing {How old are you?} other {How old are you, {${N.name}}?}}`,
              },
            },
          ],
          { before: '# About you' },
        ),
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    payload.protocol.codebook.ego = {
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [AGE]: { name: 'age', type: 'number', component: 'Number' },
      },
    } as InterviewPayload['protocol']['codebook']['ego'];
    renderShell(payload);

    // The question's accessible name announces the value it shows.
    expect(
      await screen.findByRole('spinbutton', {
        name: 'How old are you, Ada?',
      }),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    const name = screen.getByRole('textbox', { name: 'What is your name?' });
    await user.clear(name);
    expect(
      await screen.findByRole('spinbutton', { name: 'How old are you?' }),
    ).toBeInTheDocument();
    await user.type(name, 'Grace');
    expect(
      await screen.findByRole('spinbutton', {
        name: 'How old are you, Grace?',
      }),
    ).toBeInTheDocument();
  });

  it('keeps a question’s markdown when it shows a value', async () => {
    const payload = makePayload({ name: 'Ada' });
    payload.protocol.stages = [
      {
        id: testId('about-you'),
        type: 'EgoForm',
        label: { en: 'About you' },
        form: formOf(
          [
            {
              id: testId('field-1'),
              variable: AGE,
              prompt: {
                en: `**How old are you**{${N.name}, select, missing {?} other {, {${N.name}}?}}`,
              },
            },
          ],
          { before: '# About you' },
        ),
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    payload.protocol.codebook.ego = {
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [AGE]: { name: 'age', type: 'number', component: 'Number' },
      },
    } as InterviewPayload['protocol']['codebook']['ego'];
    renderShell(payload);

    const age = await screen.findByRole('spinbutton', {
      name: 'How old are you, Ada?',
    });
    expect(age).toBeInTheDocument();
    expect(screen.getByText('How old are you').tagName).toBe('STRONG');
    expect(document.body).not.toHaveTextContent('**');
  });

  it('names a question in a validation message as it reads on screen', async () => {
    const payload = makePayload({ name: 'Ada' });
    payload.protocol.stages = [
      {
        id: testId('about-you'),
        type: 'EgoForm',
        label: { en: 'About you' },
        form: formOf(
          [
            {
              id: testId('field-1'),
              variable: NAME,
              prompt: { en: 'What is your name?' },
            },
            {
              id: testId('field-2'),
              variable: AGE,
              prompt: {
                en: `{${N.name}, select, missing {How old are you?} other {How old are you, {${N.name}}?}}`,
              },
            },
            {
              id: testId('field-3'),
              variable: GUESS,
              prompt: { en: 'Guess an age' },
            },
          ],
          { before: '# About you' },
        ),
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    payload.protocol.codebook.ego = {
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [AGE]: { name: 'age', type: 'number', component: 'Number' },
        [GUESS]: {
          name: 'guess',
          type: 'number',
          component: 'Number',
          validation: { differentFrom: asEntityAttributeReference(AGE) },
        },
      },
    } as InterviewPayload['protocol']['codebook']['ego'];
    renderShell(payload);

    const user = userEvent.setup();
    const name = await screen.findByRole('textbox', {
      name: 'What is your name?',
    });
    await user.clear(name);
    await user.type(name, 'Grace');
    await user.type(
      await screen.findByRole('spinbutton', {
        name: 'How old are you, Grace?',
      }),
      '30',
    );
    await user.type(
      screen.getByRole('spinbutton', { name: /Guess an age/ }),
      '30',
    );
    await user.click(screen.getByTestId('next-button'));

    // The stored name is Ada; the question on screen names Grace.
    expect(
      (
        await screen.findAllByText(
          /Your answer must be different from your answer to 'How old are you, Grace\?'/,
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('keeps a value out of the description a block gives its file', async () => {
    const payload = makePayload({ name: HOSTILE_NAME });
    payload.protocol.assets = [
      { assetId: 'portrait', name: 'Portrait', type: 'image' },
    ] as InterviewPayload['protocol']['assets'];
    payload.protocol.stages = [
      {
        ...information,
        content: {
          en: `# Welcome\n\n![Portrait of {${N.name}}](asset:portrait)\n\nBelow the portrait.`,
        },
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    renderShell(payload);

    const image = await screen.findByRole('img');
    // The researcher's words describe the picture; the participant's answer
    // is never part of an attribute.
    expect(image.getAttribute('alt')).toBe('Portrait of');
    expect(document.body.innerHTML).not.toContain('LEAK_SENTINEL');
    expect(screen.getByText('Below the portrait.')).toBeInTheDocument();
  });

  it('shows an option’s label as the text its markdown reads', async () => {
    const payload = makePayload({});
    payload.protocol.stages = [
      {
        ...information,
        content: {
          en: `# {${N.colour}, select, missing {No colour} other {Favourite: {${N.colour}}}}\n\n${BODY}`,
        },
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    payload.protocol.codebook.ego = {
      variables: {
        ...payload.protocol.codebook.ego?.variables,
        [COLOUR]: {
          name: 'colour',
          type: 'categorical',
          options: [{ id: RED, label: { en: '**Deep** _red_' }, value: 'red' }],
        },
      },
    } as InterviewPayload['protocol']['codebook']['ego'];
    payload.session.network.ego[entityAttributesProperty] = {
      [COLOUR]: ['red'],
    };
    renderShell(payload);

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Favourite: Deep red');
  });

  it('shows the interview attributes: the protocol’s name, the interview language and the interview’s id', async () => {
    const payload = makePayload({});
    payload.protocol.stages = [
      {
        ...information,
        content: {
          en: '# {protocolName}\n\nIn {interviewLanguage}, as {interviewId}.',
        },
      },
      finishStage,
    ] as InterviewPayload['protocol']['stages'];
    renderShell(payload);

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Dynamic values protocol');
    expect(screen.getByText(/^In/, { selector: 'p' })).toHaveTextContent(
      /^In English, as dynamic-values-session\.$/,
    );
  });

  it('chooses inline logic by a rule on a function’s result, and shows the result', async () => {
    const people = testTypeId('person');
    const count = testId('function count');
    const several = testId('condition several');
    const countName = dynamicValueNameFor({ kind: 'function', id: count });
    const severalName = dynamicValueNameFor({
      kind: 'condition',
      conditionId: several,
    });
    const payloadWith = (named: number) => {
      const payload = makePayload({});
      payload.protocol.codebook.node = {
        [people]: nodeTypeFixture({ name: 'Person' }),
      };
      payload.session.network.nodes = Array.from(
        { length: named },
        (_, index) => ({
          [entityPrimaryKeyProperty]: `person-${index}`,
          type: people,
          [entityAttributesProperty]: {},
        }),
      );
      payload.protocol.stages = [
        {
          ...information,
          functions: {
            [count]: { function: 'numberOfNodes', nodeType: people },
          },
          conditions: {
            [several]: {
              rules: [
                {
                  type: 'function',
                  id: testId('rule several'),
                  options: {
                    function: count,
                    operator: 'GREATER_THAN',
                    value: 1,
                  },
                },
              ],
            },
          },
          content: {
            en: `# {${severalName}, select, true {You named {${countName}} people} other {You named one person or none}}`,
          },
        },
        finishStage,
      ] as InterviewPayload['protocol']['stages'];
      return payload;
    };

    const { unmount } = renderShell(payloadWith(3));
    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).toHaveAccessibleName('You named 3 people');
    unmount();

    renderShell(payloadWith(1));
    expect(
      await screen.findByRole('heading', { level: 1 }),
    ).toHaveAccessibleName('You named one person or none');
  });
});
