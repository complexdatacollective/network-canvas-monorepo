import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  getLastAvailableAuthoredStageIndex,
  interviewDate,
  InterviewI18nProvider,
  ProtocolLocalizationProvider,
} from '@codaco/interview';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';
import {
  DEFAULT_SYNTHETIC_SEED,
  generateNetwork,
} from '@codaco/protocol-utilities';
import {
  asEntityAttributeReference,
  type CurrentProtocol,
  getLocaleMetadata,
  createProtocolObjectId,
  fieldBlockMarkdown,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { withTestCodebookIds } from '../../testing/testId.ts';
import type { PreviewPayload } from '../messages.ts';

type ShellProps = ComponentProps<typeof import('@codaco/interview').Shell>;

const { shellMock } = vi.hoisted(() => ({
  shellMock: vi.fn<(props: ShellProps) => void>(),
}));
vi.mock('@codaco/interview', async () => {
  const actual =
    await vi.importActual<typeof import('@codaco/interview')>(
      '@codaco/interview',
    );
  return {
    ...actual,
    Shell: (props: ShellProps) => {
      shellMock(props);
      return (
        <div data-testid="shell-mounted">
          {/* The language the interview negotiates from the protocol's
              languages, as the Shell does. */}
          <actual.InterviewI18nProvider>
            <actual.ProtocolLocalizationProvider
              localization={props.payload.protocol.localization}
              localeOptions={props.payload.session.localeOptions}
              requestedLocales={props.requestedLocales}
              localePreference={props.statedLocale ?? null}
              onLocalePreferenceChange={() => undefined}
            >
              <span data-testid="shell-finish-description">
                {props.finishConfirmationDescription}
              </span>
              {props.completedActions?.map((action, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <button key={index} onClick={action.onAction}>
                  {action.label}
                </button>
              ))}
            </actual.ProtocolLocalizationProvider>
          </actual.InterviewI18nProvider>
        </div>
      );
    },
  };
});

const SPANISH_FINISH = 'Esto es una vista previa, así que no se guarda nada.';
const SPANISH_RESTART = 'Volver a iniciar la vista previa';

// The copy that the interview shows comes from the package's own catalogs, in
// the interview's language. These stand in for them, so that the tests do not
// depend on which strings are translated.
vi.mock('../../locales/catalogs.ts', () => ({
  protocolBuilderCatalogLoaders: {
    es: () =>
      Promise.resolve({
        default: {
          'protocolBuilder.preview.session.finishConfirmation': SPANISH_FINISH,
          'protocolBuilder.preview.session.startThePreviewAgain':
            SPANISH_RESTART,
        },
      }),
  },
}));

import { PreviewSession } from '../PreviewSession.tsx';

const readBlob = vi.fn(() => Promise.resolve(null));
const reportError = vi.fn();
const session = () => (
  <PreviewSession
    readBlob={readBlob}
    appName="Example app"
    reportError={reportError}
  />
);

const FOLLOWING_STAGE_ID = ProtocolObjectIdSchema.parse(
  '84239db1-78ef-4a5e-84ef-73bed4381dc8',
);

function QueuePreviewConfirmation({
  description,
  onConfirm,
}: {
  description: ReactNode;
  onConfirm: () => void;
}) {
  const { confirm } = useDialog();
  return (
    <button
      onClick={() =>
        void confirm({
          title: 'Preview confirmation proof',
          description,
          confirmLabel: 'Confirm preview proof',
          onConfirm,
        })
      }
    >
      Open preview confirmation
    </button>
  );
}

const ENGLISH_ONLY = { defaultLocale: 'en', locales: ['en'] };
const ENGLISH_AND_SPANISH = { defaultLocale: 'en', locales: ['en', 'es'] };

function makeProtocol(localization = ENGLISH_ONLY) {
  const text = (value: string) =>
    Object.fromEntries(localization.locales.map((locale) => [locale, value]));
  return {
    name: 'T',
    description: '',
    schemaVersion: 9,
    localization,
    stages: [
      {
        id: 's1',
        type: 'Information',
        label: 'A',
        content: text('A'),
      },
    ],
    codebook: { node: {}, edge: {}, ego: {} },
    assetManifest: {},
  };
}

function lastShellProps(): ShellProps {
  const props = shellMock.mock.calls.at(-1)?.[0];
  if (!props) throw new Error('The Shell has not rendered.');
  return props;
}

// A protocol whose validation rules cannot all be satisfied: the required
// answer's minLength exceeds its maxLength, so no value exists and
// generateNetwork throws SyntheticDataConstraintError.
function makeUnsatisfiableProtocol() {
  return withTestCodebookIds({
    name: 'T',
    description: '',
    schemaVersion: 9,
    localization: ENGLISH_ONLY,
    stages: [
      {
        id: 's1',
        type: 'NameGenerator',
        minNodesNotice: {
          en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
        },
        maxNodesNotice: {
          en: 'You have completed this task. Click the next arrow to continue.',
        },
        label: 'NG',
        subject: { entity: 'node', types: ['node-1'] },
        prompts: [{ id: 'p1', text: { en: 'Add people' } }],
        behaviours: { minNodes: 1, maxNodes: 1 },
      },
    ],
    codebook: {
      node: {
        'node-1': {
          name: 'Person',
          variables: {
            'var-code': {
              name: 'Code',
              type: 'text',
              validation: { required: true, minLength: 24, maxLength: 10 },
            },
          },
        },
      },
      edge: {},
      ego: {},
    },
    assetManifest: {},
  });
}

// An unsupported stage type makes generateNetwork throw an ordinary error
// during buildSession.
function makeUnbuildableProtocol() {
  return {
    name: 'T',
    description: '',
    schemaVersion: 9,
    localization: ENGLISH_ONLY,
    stages: [{ id: 'x', type: 'NotAStageType', label: { en: 'X' } }],
    codebook: { node: {}, edge: {}, ego: {} },
    assetManifest: {},
  };
}

function makeConsentRouteProtocol(): CurrentProtocol {
  const screeningField = createProtocolObjectId();
  const consentField = createProtocolObjectId();
  const nameField = createProtocolObjectId();
  return withTestCodebookIds<CurrentProtocol>({
    name: 'Consent route',
    description: '',
    schemaVersion: 9,
    localization: ENGLISH_ONLY,
    stages: [
      {
        id: createProtocolObjectId(),
        type: 'EgoForm',
        label: 'Consent',
        form: formOf(
          [
            {
              id: screeningField,
              variable: asEntityAttributeReference('screening'),
              prompt: { en: 'Are you eligible?' },
            },
            {
              id: consentField,
              variable: asEntityAttributeReference('consent'),
              prompt: { en: 'Do you consent?' },
            },
          ],
          { before: '# Consent\n\nReview the study information.' },
        ),
      },
      {
        id: createProtocolObjectId(),
        type: 'Information',
        label: 'Background',
        content: { en: '# Background' },
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                id: createProtocolObjectId(),
                type: 'ego',
                options: {
                  attribute: asEntityAttributeReference('consent'),
                  operator: 'EXACTLY',
                  value: false,
                },
              },
            ],
          },
          destination: { type: 'finish' },
        },
      },
      {
        id: createProtocolObjectId(),
        type: 'NameGenerator',
        minNodesNotice: {
          en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
        },
        maxNodesNotice: {
          en: 'You have completed this task. Click the next arrow to continue.',
        },
        label: 'People',
        subject: { entity: 'node', types: ['person'] },
        prompts: [
          { id: createProtocolObjectId(), text: { en: 'Name people' } },
        ],
        behaviours: { minNodes: 4, maxNodes: 4 },
        form: {
          title: { en: 'About this person' },
          ...formOf([
            {
              id: nameField,
              variable: asEntityAttributeReference('name'),
              prompt: { en: 'What is their name?' },
            },
          ]),
        },
      },
      {
        id: createProtocolObjectId(),
        type: 'Sociogram',
        label: 'Exchanges of support',
        subject: { entity: 'node', types: ['person'] },
        layout: 'layout',
        background: { concentricCircles: 3 },
        prompts: [
          {
            id: createProtocolObjectId(),
            text: { en: 'Place people' },
          },
        ],
      },
      {
        id: FOLLOWING_STAGE_ID,
        type: 'Information',
        label: 'Following stage',
        content: { en: '# Following stage' },
      },
    ],
    codebook: {
      node: {
        person: nodeTypeFixture({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            name: { name: 'Name', type: 'text' },
          },
        }),
      },
      layouts: { layout: { name: 'Layout' } },
      edge: {},
      ego: {
        variables: {
          screening: {
            name: 'Screening',
            type: 'boolean',
          },
          consent: {
            name: 'Consent',
            type: 'boolean',
          },
        },
      },
    },
    assetManifest: {},
  });
}

type TestPreviewPayload = Omit<PreviewPayload, 'protocol'> & {
  protocol: unknown;
};

function makePayload(
  overrides: Partial<TestPreviewPayload> = {},
): TestPreviewPayload {
  return {
    type: 'preview:payload',
    protocol: makeProtocol(),
    startStage: 0,
    useSyntheticData: false,
    earlierStageData: false,
    respectSkipLogic: false,
    ...overrides,
  };
}

function postPayload(
  source: unknown,
  data: unknown,
  origin = window.location.origin,
) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        source: source as MessageEventSource,
        origin,
      }),
    );
  });
}

function postPreparing(source: unknown) {
  postPayload(source, { type: 'preview:preparing' });
}

const pageWithRestart: ComponentProps<typeof PreviewSession>['renderPage'] = ({
  content,
  restart,
}) => (
  <main>
    {restart && <button onClick={restart}>Start again</button>}
    {content}
  </main>
);

describe('PreviewSession', () => {
  let originalOpener: Window | null;
  let openerStub: { postMessage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    originalOpener = window.opener;
    openerStub = { postMessage: vi.fn() };
    Object.defineProperty(window, 'opener', {
      value: openerStub,
      configurable: true,
    });
    shellMock.mockReset();
    reportError.mockReset();
  });

  afterEach(() => {
    Object.defineProperty(window, 'opener', {
      value: originalOpener,
      configurable: true,
    });
  });

  it('posts preview:ready to the opener on mount', () => {
    render(session());
    expect(openerStub.postMessage).toHaveBeenCalledWith(
      { type: 'preview:ready' },
      window.location.origin,
    );
  });

  it('mounts Shell with the payload after receiving preview:payload', async () => {
    render(session());
    postPayload(openerStub, makePayload());

    expect(await screen.findByTestId('shell-mounted')).toBeInTheDocument();
    const call = lastShellProps();
    expect(call.payload.protocol.name).toBe('T');
    expect(call.payload.session.network.nodes).toEqual([]);
    // Shell goes read-only if currentStep is provided without onStepChange — both must be wired.
    expect(call.currentStep).toBe(0);
    expect(typeof call.onStepChange).toBe('function');
  });

  it('always enables stage navigation in the preview', async () => {
    render(session());
    postPayload(openerStub, makePayload());

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.allowStageNavigation).toBe(true);
  });

  it('enables interview development tools in the preview', async () => {
    render(session());
    postPayload(openerStub, makePayload());

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.flags?.isDevelopment).toBe(true);
  });

  it('initialises currentStep from payload.startStage', async () => {
    render(session());
    postPayload(openerStub, makePayload({ startStage: 3 }));

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.currentStep).toBe(3);
  });

  it('passes a one-stage initial override without removing skip logic', async () => {
    render(session());
    const baseProtocol = makeProtocol();
    const protocol = {
      ...baseProtocol,
      stages: [
        {
          ...baseProtocol.stages[0],
          skipLogic: {
            action: 'SKIP',
            filter: { join: 'AND', rules: [] },
          },
        },
      ],
    };
    postPayload(
      openerStub,
      makePayload({ protocol, startStage: 0, respectSkipLogic: true }),
    );

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.initialStageOverrideIndex).toBe(0);
    expect(call.payload.protocol.stages[0]).toHaveProperty('skipLogic');
  });

  it('omits the initial override when skip logic is disabled', async () => {
    render(session());
    postPayload(openerStub, makePayload({ respectSkipLogic: false }));

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.initialStageOverrideIndex).toBeUndefined();
  });

  it('seeds a synthetic network when useSyntheticData is true', async () => {
    render(session());
    postPayload(openerStub, makePayload({ useSyntheticData: true }));

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    expect(call.currentStep).toBe(0);
  });

  it('answers the synthetic forms in the language that the preview starts in', async () => {
    // The Spanish form asks a question that the English form does not.
    const sharedField = createProtocolObjectId();
    const spanishField = createProtocolObjectId();
    const protocol = withTestCodebookIds({
      name: 'T',
      description: '',
      schemaVersion: 9,
      localization: ENGLISH_AND_SPANISH,
      stages: [
        {
          id: createProtocolObjectId(),
          type: 'EgoForm',
          label: 'About you',
          form: {
            content: {
              en: fieldBlockMarkdown(sharedField),
              es: [
                fieldBlockMarkdown(sharedField),
                fieldBlockMarkdown(spanishField),
              ].join('\n\n'),
            },
            fields: [
              {
                id: sharedField,
                variable: asEntityAttributeReference('age'),
                prompt: { en: 'How old are you?', es: '¿Cuántos años tienes?' },
              },
              {
                id: spanishField,
                variable: asEntityAttributeReference('region'),
                prompt: { en: 'Which region?', es: '¿Qué región?' },
              },
            ],
          },
        },
      ],
      codebook: {
        node: {},
        edge: {},
        ego: {
          variables: {
            age: { name: 'Age', type: 'number' },
            region: { name: 'Region', type: 'text' },
          },
        },
      },
      assetManifest: {},
    });
    const egoIn = async (browserLanguages: readonly string[]) => {
      const languages = vi
        .spyOn(navigator, 'languages', 'get')
        .mockReturnValue(browserLanguages);
      try {
        const { unmount } = render(session());
        postPayload(
          openerStub,
          makePayload({ protocol, useSyntheticData: true }),
        );
        await screen.findByTestId('shell-mounted');
        const ego =
          lastShellProps().payload.session.network.ego[
            entityAttributesProperty
          ];
        unmount();
        return ego;
      } finally {
        languages.mockRestore();
      }
    };

    const spanish = await egoIn(['es-MX', 'en']);
    expect(spanish[testVariableId('age')]).toBeTypeOf('number');
    expect(spanish[testVariableId('region')]).toBeTypeOf('string');

    const english = await egoIn(['en-GB']);
    expect(english[testVariableId('age')]).toBeTypeOf('number');
    expect(english).not.toHaveProperty(testVariableId('region'));
  });

  it('leaves the previewed stage partially complete in synthetic data', async () => {
    render(session());
    const protocol = withTestCodebookIds({
      name: 'T',
      description: '',
      schemaVersion: 9,
      localization: ENGLISH_ONLY,
      stages: [
        {
          id: 's1',
          type: 'NameGenerator',
          minNodesNotice: {
            en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
          },
          maxNodesNotice: {
            en: 'You have completed this task. Click the next arrow to continue.',
          },
          label: 'NG',
          subject: { entity: 'node', types: ['node-1'] },
          prompts: [{ id: 'p1', text: { en: 'Add people' } }],
          behaviours: { minNodes: 4, maxNodes: 8 },
        },
        {
          id: 's2',
          type: 'OrdinalBin',
          label: 'OB',
          subject: { entity: 'node', types: ['node-1'] },
          prompts: [
            { id: 'p2', text: { en: 'How close?' }, variable: 'var-ord' },
          ],
        },
      ],
      codebook: {
        node: {
          'node-1': {
            label: { en: 'Person' },
            variables: {
              'var-ord': {
                name: 'Closeness',
                type: 'ordinal',
                options: [
                  { label: { en: 'Low' }, value: 1 },
                  { label: { en: 'High' }, value: 2 },
                ],
              },
            },
          },
        },
        edge: {},
        ego: {},
      },
      assetManifest: {},
    });
    postPayload(
      openerStub,
      makePayload({ protocol, startStage: 1, useSyntheticData: true }),
    );

    await screen.findByTestId('shell-mounted');
    const call = lastShellProps();
    const nodes = call.payload.session.network.nodes;
    expect(nodes.length).toBeGreaterThan(0);
    const unplaced = nodes.filter(
      (n) =>
        !Object.hasOwn(n[entityAttributesProperty], testVariableId('var-ord')),
    );
    const placed = nodes.filter((n) =>
      Object.hasOwn(n[entityAttributesProperty], testVariableId('var-ord')),
    );
    expect(unplaced.length).toBeGreaterThan(0);
    expect(placed.length).toBeGreaterThan(0);
  });

  it('disables skip routing across a synthetic preview when Respect skip logic is off', async () => {
    const protocol = makeConsentRouteProtocol();
    const initial = generateNetwork({
      codebook: protocol.codebook,
      stages: protocol.stages,
      seed: DEFAULT_SYNTHETIC_SEED,
      inProgressStageIndex: 3,
      formLanguage: protocol.localization.defaultLocale,
      localization: protocol.localization,
    });
    expect(
      initial.network.ego[entityAttributesProperty][testVariableId('consent')],
    ).toBe(false);

    const randomSpy = vi
      .spyOn(Math, 'random')
      .mockReturnValue(DEFAULT_SYNTHETIC_SEED / 100_000);
    try {
      render(session());
      postPayload(
        openerStub,
        makePayload({
          protocol,
          startStage: 3,
          useSyntheticData: true,
          respectSkipLogic: false,
        }),
      );

      await screen.findByTestId('shell-mounted');
      const call = lastShellProps();

      expect(call.currentStep).toBe(3);
      expect(
        call.payload.session.network.ego[entityAttributesProperty][
          testVariableId('consent')
        ],
      ).toBe(false);
      expect(
        call.payload.protocol.stages.every(
          (stage) => !Object.hasOwn(stage, 'skipLogic'),
        ),
      ).toBe(true);
      expect(call.payload.protocol.stages[4]?.id).toBe(FOLLOWING_STAGE_ID);
      expect(
        getLastAvailableAuthoredStageIndex(
          call.payload.protocol,
          call.payload.session.network,
          interviewDate(),
          {},
        ),
      ).toBe(4);
      expect(call.initialStageOverrideIndex).toBeUndefined();
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('preserves routing but force-shows the selected stage when Respect skip logic is on', async () => {
    const protocol = makeConsentRouteProtocol();
    const randomSpy = vi
      .spyOn(Math, 'random')
      .mockReturnValue(DEFAULT_SYNTHETIC_SEED / 100_000);
    try {
      render(session());
      postPayload(
        openerStub,
        makePayload({
          protocol,
          startStage: 3,
          useSyntheticData: true,
          respectSkipLogic: true,
        }),
      );

      await screen.findByTestId('shell-mounted');
      const call = lastShellProps();

      expect(
        call.payload.session.network.ego[entityAttributesProperty][
          testVariableId('consent')
        ],
      ).toBe(false);
      expect(call.payload.protocol.stages[1]).toHaveProperty('skipLogic');
      expect(
        getLastAvailableAuthoredStageIndex(
          call.payload.protocol,
          call.payload.session.network,
          interviewDate(),
          {},
        ),
      ).toBe(0);
      expect(call.initialStageOverrideIndex).toBe(3);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('shows an error fallback when payload processing throws', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnbuildableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/couldn't build the preview/i),
    ).toBeInTheDocument();
    expect(shellMock).not.toHaveBeenCalled();
  });

  it('names the conflicting variables and offers no retry when generation is unsatisfiable', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/protocol can't be previewed/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Person/)).toBeInTheDocument();
    expect(screen.getByText(/Code/)).toBeInTheDocument();
    expect(
      screen.getByText(
        'The minimum exceeds the maximum, so no answer is allowed. Adjust these limits.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /try again/i }),
    ).not.toBeInTheDocument();
    expect(shellMock).not.toHaveBeenCalled();
  });

  it('clears a stale preview when a later rebuild is unsatisfiable', async () => {
    render(session());
    postPayload(openerStub, makePayload({ useSyntheticData: false }));
    await screen.findByTestId('shell-mounted');

    shellMock.mockClear();
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/protocol can't be previewed/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('shell-mounted')).not.toBeInTheDocument();
  });

  it('drops the rule conflicts when a later rebuild fails for another reason', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );
    await screen.findByText(/protocol can't be previewed/i);

    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnbuildableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/couldn't build the preview/i),
    ).toBeInTheDocument();
    // The earlier failure's conflicts must not survive: they describe rules the
    // second build never even reached, so telling the user to edit them is wrong.
    expect(
      screen.queryByText(/protocol can't be previewed/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        'The minimum exceeds the maximum, so no answer is allowed. Adjust these limits.',
      ),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: /try again/i }),
    ).toBeInTheDocument();
  });

  it('drops a generic failure when a later rebuild is unsatisfiable', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnbuildableProtocol(),
        useSyntheticData: true,
      }),
    );
    await screen.findByText(/couldn't build the preview/i);

    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/protocol can't be previewed/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The minimum exceeds the maximum, so no answer is allowed. Adjust these limits.',
      ),
    ).toBeInTheDocument();
    // The generic screen's retry can only fail the same way here, so no part of
    // it may survive alongside the conflict list.
    expect(
      screen.queryByText(/couldn't build the preview/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it('shows the preview once a corrected protocol arrives', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );
    await screen.findByText(/protocol can't be previewed/i);

    postPayload(openerStub, makePayload());

    expect(await screen.findByTestId('shell-mounted')).toBeInTheDocument();
    expect(
      screen.queryByText(/protocol can't be previewed/i),
    ).not.toBeInTheDocument();
  });

  it('reports an unexpected failure to the app, and names the app', async () => {
    render(session());
    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnbuildableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/Return to Example app, check the protocol/),
    ).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      'previewBuild',
    );
  });

  it('hands the payload to the app before it asks for a file', async () => {
    const roster = createProtocolObjectId();
    const stage = createProtocolObjectId();
    const calls: string[] = [];
    const payload = {
      ...makePayload({
        useSyntheticData: true,
        protocol: withTestCodebookIds({
          name: 'T',
          description: '',
          schemaVersion: 9,
          localization: ENGLISH_ONLY,
          stages: [
            {
              id: stage,
              type: 'NameGeneratorRoster',
              label: 'Roster',
              subject: { entity: 'node', types: ['person'] },
              dataSource: roster,
              prompts: [{ id: 'p1', text: { en: 'Pick people' } }],
            },
          ],
          codebook: {
            node: { person: { name: 'Person', variables: {} } },
            edge: {},
            ego: {},
          },
          assetManifest: {
            [roster]: {
              id: roster,
              type: 'network',
              name: 'People',
              source: 'people.csv',
            },
          },
        }),
      }),
      lineageId: 'lineage-1',
    };
    render(
      <PreviewSession
        readBlob={(id) => {
          calls.push(`read ${id}`);
          return Promise.resolve(null);
        }}
        appName="Example app"
        reportError={reportError}
        onReady={(arrived) => {
          expect(arrived).toBe(payload);
          calls.push('ready');
        }}
      />,
    );
    postPayload(openerStub, payload);
    await waitFor(() => expect(calls).toEqual(['ready', `read ${roster}`]));
  });

  it('fills in the values of API keys that the app left out of the payload', async () => {
    const key = createProtocolObjectId();
    const readApiKeys = vi.fn(() => Promise.resolve({ [key]: 'real-value' }));
    render(
      <PreviewSession
        readBlob={readBlob}
        readApiKeys={readApiKeys}
        appName="Example app"
        reportError={reportError}
      />,
    );
    postPayload(
      openerStub,
      makePayload({
        protocol: {
          ...makeProtocol(),
          assetManifest: {
            [key]: {
              id: key,
              type: 'apikey',
              name: 'Map',
              value: 'placeholder',
            },
          },
        },
      }),
    );
    await screen.findByTestId('shell-mounted');
    expect(lastShellProps().payload.protocol.assets).toEqual([
      { assetId: key, name: 'Map', type: 'apikey', value: 'real-value' },
    ]);
    // The development tools write the whole state to the log.
    expect(lastShellProps().flags?.isDevelopment).toBe(false);
  });

  it('does not ask for the values of API keys when the protocol has none', async () => {
    const readApiKeys = vi.fn(() => Promise.resolve({}));
    render(
      <PreviewSession
        readBlob={readBlob}
        readApiKeys={readApiKeys}
        appName="Example app"
        reportError={reportError}
      />,
    );
    postPayload(openerStub, makePayload());
    await screen.findByTestId('shell-mounted');
    expect(readApiKeys).not.toHaveBeenCalled();
  });

  it('shows files at the addresses that the app gives', async () => {
    render(
      <PreviewSession
        readBlob={readBlob}
        assetUrl={(id) => Promise.resolve(`/files/${id}`)}
        appName="Example app"
        reportError={reportError}
      />,
    );
    postPayload(openerStub, makePayload());
    await screen.findByTestId('shell-mounted');
    await expect(lastShellProps().onRequestAsset('photo')).resolves.toBe(
      '/files/photo',
    );
    expect(readBlob).not.toHaveBeenCalledWith('photo');
  });

  it('keeps the page of the app around the interview when it starts again', async () => {
    render(
      <PreviewSession
        readBlob={readBlob}
        appName="Example app"
        reportError={reportError}
        renderPage={pageWithRestart}
      />,
    );
    postPayload(openerStub, makePayload());
    await screen.findByTestId('shell-mounted');
    const first = lastShellProps().payload.session.id;
    const button = screen.getByRole('button', { name: 'Start again' });
    button.focus();
    fireEvent.click(button);
    expect(screen.queryByTestId('shell-mounted')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(openerStub.postMessage).toHaveBeenCalledTimes(2);

    postPayload(openerStub, makePayload());
    await screen.findByTestId('shell-mounted');
    expect(lastShellProps().payload.session.id).not.toBe(first);
  });

  it('shows what the app says when the page that opened the preview has gone', () => {
    Object.defineProperty(window, 'opener', {
      value: null,
      configurable: true,
    });
    render(
      <PreviewSession
        readBlob={readBlob}
        appName="Example app"
        reportError={reportError}
        ended={<p>Open it from the study</p>}
      />,
    );
    expect(screen.getByText('Open it from the study')).toBeInTheDocument();
    expect(screen.queryByText(/preview has ended/i)).not.toBeInTheDocument();
  });

  it('shows what the app says when the page that opened the preview never answers', () => {
    vi.useFakeTimers();
    try {
      render(
        <PreviewSession
          readBlob={readBlob}
          appName="Example app"
          reportError={reportError}
          ended={<p>Open it from the study</p>}
          renderPage={pageWithRestart}
        />,
      );
      expect(
        screen.getByRole('button', { name: 'Start again' }),
      ).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(screen.getByText('Open it from the study')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['in time', 4_000],
    ['late', 6_000],
  ])(
    'goes on loading while the page that opened the preview prepares it, and says so %s',
    (_, first) => {
      vi.useFakeTimers();
      try {
        render(
          <PreviewSession
            readBlob={readBlob}
            appName="Example app"
            reportError={reportError}
            ended={<p>Open it from the study</p>}
          />,
        );
        act(() => {
          vi.advanceTimersByTime(first);
        });
        postPreparing(openerStub);
        act(() => {
          vi.advanceTimersByTime(4_000);
        });
        postPreparing(openerStub);
        act(() => {
          vi.advanceTimersByTime(4_000);
        });
        expect(screen.getByText(/loading preview/i)).toBeInTheDocument();

        // The page that opened the preview has stopped answering.
        act(() => {
          vi.advanceTimersByTime(1_000);
        });
        expect(screen.getByText('Open it from the study')).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('offers no restart when the page that opened the preview goes away', async () => {
    const page = (
      <PreviewSession
        readBlob={readBlob}
        appName="Example app"
        reportError={reportError}
        ended={<p>Open it from the study</p>}
        renderPage={pageWithRestart}
      />
    );
    render(page);
    postPayload(openerStub, makePayload());
    await screen.findByTestId('shell-mounted');
    Object.defineProperty(window, 'opener', {
      value: null,
      configurable: true,
    });
    act(() =>
      lastShellProps().onStepChange?.(1, { progress: 0, totalSteps: 1 }),
    );
    expect(screen.getByText('Open it from the study')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('ignores payload messages from a non-opener source', () => {
    render(session());
    postPayload({}, makePayload());
    expect(shellMock).not.toHaveBeenCalled();
  });

  it('ignores payload messages from a different origin', () => {
    render(session());
    postPayload(openerStub, makePayload(), 'https://attacker.example');
    expect(shellMock).not.toHaveBeenCalled();
  });

  it('renders the preview-ended fallback when window.opener is null', () => {
    Object.defineProperty(window, 'opener', {
      value: null,
      configurable: true,
    });
    render(session());
    expect(screen.getByText(/preview has ended/i)).toBeInTheDocument();
  });

  it('shows a timeout fallback if the payload never arrives', () => {
    vi.useFakeTimers();
    try {
      render(session());
      expect(screen.getByText(/loading preview/i)).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(
        screen.getByText(/couldn't reach the example app tab/i),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports the rule conflicts when a payload arrives after the timeout', async () => {
    vi.useFakeTimers();
    try {
      render(session());
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(
        screen.getByText(/couldn't reach the example app tab/i),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    postPayload(
      openerStub,
      makePayload({
        protocol: makeUnsatisfiableProtocol(),
        useSyntheticData: true,
      }),
    );

    expect(
      await screen.findByText(/protocol can't be previewed/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The minimum exceeds the maximum, so no answer is allowed. Adjust these limits.',
      ),
    ).toBeInTheDocument();
    // The app answered, so blaming the connection hides the rules the user
    // can actually correct.
    expect(
      screen.queryByText(/couldn't reach the example app tab/i),
    ).not.toBeInTheDocument();
  });

  it('shows the preview when a payload arrives after the timeout and builds', async () => {
    vi.useFakeTimers();
    try {
      render(session());
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(
        screen.getByText(/couldn't reach the example app tab/i),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    postPayload(openerStub, makePayload());

    expect(await screen.findByTestId('shell-mounted')).toBeInTheDocument();
    expect(
      screen.queryByText(/couldn't reach the example app tab/i),
    ).not.toBeInTheDocument();
  });

  it('re-posts preview:ready when the user clicks Try again', () => {
    vi.useFakeTimers();
    try {
      render(session());
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      openerStub.postMessage.mockClear();

      fireEvent.click(screen.getByRole('button', { name: /try again/i }));

      expect(openerStub.postMessage).toHaveBeenCalledWith(
        { type: 'preview:ready' },
        window.location.origin,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * A finished preview shows the interview's own completed state, as a
   * participant would see it, with starting the preview again as its one
   * action.
   *
   * The Shell is mocked in this file, so these drive the contract's `onFinish`
   * and `completedActions` directly. What the real Shell does with them (the
   * completed state, where focus lands, and that Finish is gone afterwards) is
   * Architect's `e2e/specs/preview-finish.spec.ts`.
   */
  describe('finishing the preview', () => {
    async function finishInterview() {
      const { onFinish, payload } = lastShellProps();
      await act(async () => {
        await onFinish(
          payload.session.id,
          { stageId: 'finish', outcome: 'completed' },
          new AbortController().signal,
        );
      });
      return payload.session.id;
    }

    async function mountFinishedPreview() {
      render(session());
      postPayload(openerStub, makePayload());
      await screen.findByTestId('shell-mounted');
      return finishInterview();
    }

    it('records nothing on finishing, and leaves the interview to show its completed state', async () => {
      await mountFinishedPreview();

      // The Shell stays: its completed state replaces the Finish screen, so a
      // second confirmation is unreachable without a screen of the preview's own.
      expect(screen.getByTestId('shell-mounted')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: /preview finished/i }),
      ).not.toBeInTheDocument();
    });

    it('offers starting the preview again as the completed state’s action, in the interview’s language', async () => {
      const languages = vi
        .spyOn(navigator, 'languages', 'get')
        .mockReturnValue(['es-MX']);
      try {
        render(session());
        postPayload(
          openerStub,
          makePayload({ protocol: makeProtocol(ENGLISH_AND_SPANISH) }),
        );
        await screen.findByTestId('shell-mounted');
        expect(lastShellProps().completedActions).toHaveLength(1);
        expect(
          await screen.findByRole('button', { name: SPANISH_RESTART }),
        ).toBeInTheDocument();
      } finally {
        languages.mockRestore();
      }
    });

    it('asks the finish confirmation to state that a preview is never saved', async () => {
      render(session());
      postPayload(openerStub, makePayload());
      await screen.findByTestId('shell-mounted');

      // Without this the Shell falls back to the participant default
      // ("…satisfied with your responses"), which promises a permanence the
      // preview never had.
      expect(screen.getByTestId('shell-finish-description')).toHaveTextContent(
        /nothing is saved/i,
      );
    });

    it('asks the interview for the browser’s languages, never the app’s, and words the preview copy in the interview’s language', async () => {
      // The protocol is in Spanish too, so the interview shows Spanish.
      const languages = vi
        .spyOn(navigator, 'languages', 'get')
        .mockReturnValue(['es-MX', 'en-US']);
      const content = (locale: string) => (
        <AppI18nProvider locale={locale} locales={ecosystemLocales}>
          {session()}
        </AppI18nProvider>
      );
      try {
        const app = render(content('en-GB'));
        postPayload(
          openerStub,
          makePayload({ protocol: makeProtocol(ENGLISH_AND_SPANISH) }),
        );
        await screen.findByTestId('shell-mounted');
        const initialPayload = lastShellProps().payload;
        expect(lastShellProps().requestedLocales).toEqual(['es-MX', 'en-US']);
        expect(document.documentElement.lang).toBe('en-GB');
        const description = screen.getByTestId('shell-finish-description');
        await waitFor(() =>
          expect(description).toHaveTextContent(SPANISH_FINISH),
        );

        app.rerender(content('de'));

        await waitFor(() => expect(document.documentElement.lang).toBe('de'));
        expect(lastShellProps().requestedLocales).toEqual(['es-MX', 'en-US']);
        expect(lastShellProps().payload).toBe(initialPayload);
        expect(screen.getByTestId('shell-finish-description')).toBe(
          description,
        );
        expect(description).toHaveTextContent(SPANISH_FINISH);
      } finally {
        languages.mockRestore();
      }
    });

    it('keeps the actual queued preview confirmation subscribed to the language the interview shows', async () => {
      const preview = render(session());
      postPayload(openerStub, makePayload());
      await screen.findByTestId('shell-mounted');
      // Capture the actual production node before a different provider renders
      // it. React elements do not retain the context where they were created.
      const description = lastShellProps().finishConfirmationDescription;
      expect(description).toBeDefined();
      preview.unmount();
      const finish = vi.fn();
      const content = (locale: string) => (
        <AppI18nProvider locale="en-GB" locales={ecosystemLocales}>
          <InterviewI18nProvider>
            <ProtocolLocalizationProvider
              localization={ENGLISH_AND_SPANISH}
              localeOptions={ENGLISH_AND_SPANISH.locales.map((tag) =>
                getLocaleMetadata(tag),
              )}
              requestedLocales={[locale]}
              localePreference={null}
              onLocalePreferenceChange={() => undefined}
            >
              <DialogProvider>
                <QueuePreviewConfirmation
                  description={description}
                  onConfirm={finish}
                />
              </DialogProvider>
            </ProtocolLocalizationProvider>
          </InterviewI18nProvider>
        </AppI18nProvider>
      );
      const queued = render(content('en'));
      fireEvent.click(
        screen.getByRole('button', { name: 'Open preview confirmation' }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent(
        'This is a preview, so nothing is saved.',
      );
      queued.rerender(content('es-MX'));
      expect(screen.getByRole('dialog')).toBe(dialog);
      // Each switch lands once the package's catalog for it has loaded.
      await waitFor(() => expect(dialog).toHaveTextContent(SPANISH_FINISH));
      expect(document.documentElement.lang).toBe('en-GB');
      queued.rerender(content('en-GB'));
      expect(screen.getByRole('dialog')).toBe(dialog);
      await waitFor(() =>
        expect(dialog).toHaveTextContent(
          'This is a preview, so nothing is saved. Finishing ends this run of the protocol, and you can start it again afterwards.',
        ),
      );
      expect(document.documentElement.lang).toBe('en-GB');
      expect(finish).not.toHaveBeenCalled();
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Confirm preview proof' }),
      );
      await waitFor(() =>
        expect(finish).toHaveBeenCalledExactlyOnceWith(expect.any(AbortSignal)),
      );
    });

    it('restarts into a fresh session when the researcher starts the preview again', async () => {
      const finishedSessionId = await mountFinishedPreview();
      openerStub.postMessage.mockClear();

      fireEvent.click(
        screen.getByRole('button', { name: /start the preview again/i }),
      );

      // The restart re-runs the handshake rather than reviving the finished
      // run, and does not show the finished interview while it waits.
      expect(openerStub.postMessage).toHaveBeenCalledWith(
        { type: 'preview:ready' },
        window.location.origin,
      );
      expect(screen.queryByTestId('shell-mounted')).not.toBeInTheDocument();

      postPayload(openerStub, makePayload());
      expect(await screen.findByTestId('shell-mounted')).toBeInTheDocument();
      expect(lastShellProps().payload.session.id).not.toBe(finishedSessionId);
    });

    it('shows the ended-preview screen, not the completed one, once the app has closed', async () => {
      const { rerender } = render(session());
      postPayload(openerStub, makePayload());
      await screen.findByTestId('shell-mounted');
      await finishInterview();

      Object.defineProperty(window, 'opener', {
        value: null,
        configurable: true,
      });
      rerender(session());

      // "Start the preview again" needs an opener to hand the payload back, so
      // a completed run must not keep offering it after the app has gone.
      expect(screen.getByText(/preview has ended/i)).toBeInTheDocument();
      expect(screen.queryByTestId('shell-mounted')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /start the preview again/i }),
      ).not.toBeInTheDocument();
    });
  });
});
