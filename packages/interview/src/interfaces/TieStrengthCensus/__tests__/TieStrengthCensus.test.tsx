import { configureStore } from '@reduxjs/toolkit';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  type LocaleTag,
  type LocalizationDeclaration,
  type LocalizedString,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
} from '@codaco/shared-consts';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type {
  BeforeNextFunction,
  RegisterBeforeNext,
  StageProps,
} from '../../../types';
import { navigateAsShell } from '../../__tests__/navigateAsShell';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import { isDyadCensusMetadata } from '../../DyadCensus/helpers';
import TieStrengthCensus from '../TieStrengthCensus';

// jsdom has no ResizeObserver, which the card joined to the pair measures the
// stage with.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('friendship');
const EDGE_VAR = testVariableId('strength');
const NAME_VAR = testVariableId('name');

const stage: StageProps<'TieStrengthCensus'>['stage'] = {
  id: testId('tsc1'),
  type: 'TieStrengthCensus',
  label: 'Tie Strength',
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'How strong is the tie?' },
      createEdge: EDGE_TYPE,
      nodeTypes: [NODE_TYPE],
      edgeVariable: asEntityAttributeReference(EDGE_VAR),
      negativeLabel: { en: 'No tie' },
    },
  ],
};

type OptionDef = { label: LocalizedString; value: string | number | boolean };

const makeCodebook = (
  options: OptionDef[] = [
    { label: { en: 'Weak' }, value: 1 },
    { label: { en: 'Strong' }, value: 2 },
  ],
  directed?: true,
) => ({
  node: {
    [NODE_TYPE]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: { [NAME_VAR]: { name: 'name', type: 'text' } },
    }),
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'Friendship',
      color: 'edge-color-seq-1',
      ...(directed ? { directed } : {}),
      variables: {
        [EDGE_VAR]: {
          name: 'strength',
          type: 'ordinal',
          component: 'RadioGroup',
          options: options.map((option) => ({
            id: testId(`option ${String(option.value)}`),
            ...option,
          })),
        },
      },
    },
  },
  ego: { variables: {} },
});

const codebook = makeCodebook();

const makeNodes = () => [
  {
    [entityPrimaryKeyProperty]: 'n1',
    type: NODE_TYPE,
    [entityAttributesProperty]: {},
  },
  {
    [entityPrimaryKeyProperty]: 'n2',
    type: NODE_TYPE,
    [entityAttributesProperty]: {},
  },
];

const ENGLISH_ONLY: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

type LocaleSetup = {
  localization?: LocalizationDeclaration;
  locale?: LocaleTag | null;
  stage?: StageProps<'TieStrengthCensus'>['stage'];
  nodes?: ReturnType<typeof makeNodes>;
};

function renderInterface(
  edges: NcEdge[] = [],
  codebookOverride: Record<string, unknown> = codebook,
  skipAnimations = false,
  {
    localization = ENGLISH_ONLY,
    locale = null,
    stage: stageUnderTest = stage,
    nodes = makeNodes(),
  }: LocaleSetup = {},
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes,
          edges,
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization,
        codebook: codebookOverride,
        stages: [stageUnderTest],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  const handlers = new Map<string, BeforeNextFunction>();
  const registerBeforeNext: RegisterBeforeNext = (
    keyOrFn: string | BeforeNextFunction | null,
    maybeFn?: BeforeNextFunction | null,
  ) => {
    const key = typeof keyOrFn === 'string' ? keyOrFn : '__default__';
    const fn = typeof keyOrFn === 'string' ? (maybeFn ?? null) : keyOrFn;
    if (fn === null) handlers.delete(key);
    else handlers.set(key, fn);
  };

  const moveForward = vi.fn();
  const props: StageProps<'TieStrengthCensus'> = {
    stage: stageUnderTest,
    getNavigationHelpers: () => ({ moveForward, moveBackward: vi.fn() }),
  };

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProtocolLocalization localization={localization} locale={locale}>
        <Provider store={store}>
          <TestInterviewAssets>
            <MotionConfig reducedMotion="never" skipAnimations={skipAnimations}>
              <CurrentStepProvider
                currentStep={0}
                onStepChange={() => undefined}
              >
                <StageMetadataContext.Provider value={registerBeforeNext}>
                  <StageDynamicValues stage={stageUnderTest}>
                    {children}
                  </StageDynamicValues>
                </StageMetadataContext.Provider>
              </CurrentStepProvider>
            </MotionConfig>
          </TestInterviewAssets>
        </Provider>
      </TestProtocolLocalization>
    );
  }

  render(<TieStrengthCensus {...props} />, { wrapper: Wrapper });

  const waitForFirstPair = async () => {
    await waitFor(() =>
      expect(screen.getAllByRole('option').length).toBeGreaterThan(0),
    );
  };

  const shell = (direction: 'forwards' | 'backwards') =>
    navigateAsShell(
      handlers.values(),
      store,
      stageUnderTest.prompts.length,
      direction,
    );

  return { store, waitForFirstPair, moveForward, shell };
}

describe('TieStrengthCensus interface', () => {
  it('opens directly on the first pair', async () => {
    const { waitForFirstPair } = renderInterface();
    await waitForFirstPair();
    expect(screen.getByText('How strong is the tie?')).toBeTruthy();
  });

  it('creates an edge with the prompt edgeVariable when an option is chosen', async () => {
    const { store, waitForFirstPair } = renderInterface();
    await waitForFirstPair();

    fireEvent.click(screen.getByRole('option', { name: 'Strong' }));

    await waitFor(() =>
      expect(store.getState().session.network.edges).toHaveLength(1),
    );
    const edge = store.getState().session.network.edges[0];
    expect(edge?.type).toBe(EDGE_TYPE);
    expect(edge?.[entityAttributesProperty]?.[EDGE_VAR]).toBe(2);
  });

  it('records a negative answer in stage metadata without creating an edge', async () => {
    const { store, waitForFirstPair } = renderInterface();
    await waitForFirstPair();

    fireEvent.click(screen.getByRole('option', { name: 'No tie' }));

    await waitFor(() =>
      expect(store.getState().session.stageMetadata?.[0]).toBeTruthy(),
    );
    expect(store.getState().session.network.edges).toHaveLength(0);
    expect(store.getState().session.stageMetadata?.[0]).toContainEqual([
      0,
      'n1',
      'n2',
      false,
    ]);
  });

  it('waits for the selection animation before advancing normally', async () => {
    await withAnimationsEnabled(async () => {
      const { waitForFirstPair, moveForward } = renderInterface();
      await waitForFirstPair();

      fireEvent.click(screen.getByRole('option', { name: 'No tie' }));

      expect(moveForward).not.toHaveBeenCalled();
      await waitFor(() => expect(moveForward).toHaveBeenCalledOnce());
    });
  });

  it('advances immediately when animations are disabled', async () => {
    const { waitForFirstPair, moveForward } = renderInterface(
      [],
      codebook,
      true,
    );
    await waitForFirstPair();

    fireEvent.click(screen.getByRole('option', { name: 'No tie' }));

    expect(moveForward).toHaveBeenCalledOnce();
  });

  it('does not treat a sibling-type edge without this edgeVariable as answered', async () => {
    const siblingEdge = {
      [entityPrimaryKeyProperty]: 'e1',
      type: EDGE_TYPE,
      from: 'n1',
      to: 'n2',
      [entityAttributesProperty]: {},
    } as unknown as NcEdge;

    const { waitForFirstPair } = renderInterface([siblingEdge]);
    await waitForFirstPair();

    // No option should be pre-selected: the edge exists but this prompt's
    // edgeVariable is unset, so the prompt is unanswered.
    for (const option of screen.getAllByRole('option')) {
      expect(option.getAttribute('aria-selected')).not.toBe('true');
    }
  });

  // The pair (n1, n2) joined by a strong edge drawn the other way, as an
  // earlier Sociogram may have drawn it.
  const reverseEdge: NcEdge = {
    [entityPrimaryKeyProperty]: 'e-n2-n1',
    type: EDGE_TYPE,
    from: 'n2',
    to: 'n1',
    [entityAttributesProperty]: { [EDGE_VAR]: 2 },
  };

  it('pre-selects the answer for an undirected edge stored from the second node to the first', async () => {
    const { store, waitForFirstPair } = renderInterface([reverseEdge]);
    await waitForFirstPair();
    expect(
      screen
        .getByRole('option', { name: 'Strong' })
        .getAttribute('aria-selected'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('option', { name: 'Weak' }));
    await waitFor(() =>
      expect(
        store.getState().session.network.edges[0]?.[entityAttributesProperty]?.[
          EDGE_VAR
        ],
      ).toBe(1),
    );
    expect(store.getState().session.network.edges).toHaveLength(1);
  });

  it('does not pre-select for a directed type when only the reverse edge exists', async () => {
    const { waitForFirstPair } = renderInterface(
      [reverseEdge],
      makeCodebook(undefined, true),
    );
    await waitForFirstPair();
    for (const option of screen.getAllByRole('option')) {
      expect(option.getAttribute('aria-selected')).not.toBe('true');
    }
  });

  describe("when an ordinal option's value is the literal '__none__'", () => {
    const noneCodebook = makeCodebook([
      { label: { en: 'Real none' }, value: '__none__' },
      { label: { en: 'Strong' }, value: 'strong' },
    ]);

    it('renders distinct cards for the real option and the decline option', async () => {
      const { waitForFirstPair } = renderInterface([], noneCodebook);
      await waitForFirstPair();

      // Both the real '__none__' option and the decline option must render as
      // their own cards. A collision on the React key would drop one of them.
      expect(screen.getByRole('option', { name: 'Real none' })).toBeTruthy();
      expect(screen.getByRole('option', { name: 'No tie' })).toBeTruthy();
      // Real options (2) + decline card (1) = 3.
      expect(screen.getAllByRole('option')).toHaveLength(3);
    });

    it("records the real '__none__' option as the edge value (not decline)", async () => {
      const { store, waitForFirstPair } = renderInterface([], noneCodebook);
      await waitForFirstPair();

      fireEvent.click(screen.getByRole('option', { name: 'Real none' }));

      await waitFor(() =>
        expect(store.getState().session.network.edges).toHaveLength(1),
      );
      const edge = store.getState().session.network.edges[0];
      expect(edge?.type).toBe(EDGE_TYPE);
      expect(edge?.[entityAttributesProperty]?.[EDGE_VAR]).toBe('__none__');
      // The decline path records a stage-metadata entry; choosing the real
      // option must NOT take that path.
      expect(store.getState().session.stageMetadata?.[0]).toBeFalsy();
    });

    it('still declines when the decline card is chosen', async () => {
      const { store, waitForFirstPair } = renderInterface([], noneCodebook);
      await waitForFirstPair();

      fireEvent.click(screen.getByRole('option', { name: 'No tie' }));

      await waitFor(() =>
        expect(store.getState().session.stageMetadata?.[0]).toBeTruthy(),
      );
      expect(store.getState().session.network.edges).toHaveLength(0);
      expect(store.getState().session.stageMetadata?.[0]).toContainEqual([
        0,
        'n1',
        'n2',
        false,
      ]);
    });
  });
});

describe('TieStrengthCensus option labels', () => {
  const bilingual: LocalizationDeclaration = {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
  };
  const arabicCodebook = makeCodebook([
    { label: { en: 'Weak', ar: 'ضعيفة' }, value: 1 },
    // No Arabic translation: the participant sees the default.
    { label: { en: 'Strong' }, value: 2 },
  ]);

  // The interview sets one language for everything it renders, so an option
  // names none of its own, nor does any wrapper between it and the stage.
  const marksOwnLanguage = (optionName: string) =>
    within(screen.getByRole('option', { name: optionName }))
      .getByText(optionName)
      .closest('[lang], [dir]') !== null;

  it('renders each option in the interview locale or the default, with no language of its own', async () => {
    const { waitForFirstPair } = renderInterface([], arabicCodebook, false, {
      localization: bilingual,
      locale: 'ar',
    });
    await waitForFirstPair();

    expect(marksOwnLanguage('ضعيفة')).toBe(false);
    expect(marksOwnLanguage('Strong')).toBe(false);
  });
});

describe('TieStrengthCensus dynamic values', () => {
  it('names the pair on screen in the decline label', async () => {
    const [first, second] = makeNodes();
    renderInterface([], codebook, false, {
      stage: {
        ...stage,
        prompts: stage.prompts.map((prompt) => {
          const firstName = dynamicValueNameFor({
            kind: 'attribute',
            role: 'dyadSource',
            variableId: NAME_VAR,
          });
          const secondName = dynamicValueNameFor({
            kind: 'attribute',
            role: 'dyadTarget',
            variableId: NAME_VAR,
          });
          return {
            ...prompt,
            negativeLabel: {
              en: `{${firstName}, select, missing {Not close} other {{${firstName}} and {${secondName}} are not close}}`,
            },
          };
        }),
      } as StageProps<'TieStrengthCensus'>['stage'],
      nodes: [
        { ...first!, [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
        { ...second!, [entityAttributesProperty]: { [NAME_VAR]: 'Grace' } },
      ],
    });

    expect(
      await screen.findByRole('option', {
        name: 'Ada and Grace are not close',
      }),
    ).toBeInTheDocument();
  });

  it('names each node of the pair by the label it shows', async () => {
    const [first, second] = makeNodes();
    renderInterface([], codebook, false, {
      stage: {
        ...stage,
        prompts: stage.prompts.map((prompt) => ({
          ...prompt,
          negativeLabel: {
            en: `{${dynamicValueNameFor({ kind: 'label', role: 'dyadSource' })}} and {${dynamicValueNameFor({ kind: 'label', role: 'dyadTarget' })}} are not close`,
          },
        })),
      } as StageProps<'TieStrengthCensus'>['stage'],
      // The second has no name, so it shows its number among its type.
      nodes: [
        { ...first!, [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
        second!,
      ],
    });

    expect(
      await screen.findByRole('option', {
        name: 'Ada and Node 2 are not close',
      }),
    ).toBeInTheDocument();
  });
});

describe('DynamicValueScope', () => {
  it('census roles give labels only on a two-type stage', async () => {
    const PET = testTypeId('pet');
    const PET_NAME = testVariableId('pet name');
    const [first, second] = makeNodes();
    const attribute = dynamicValueNameFor({
      kind: 'attribute',
      role: 'dyadSource',
      variableId: NAME_VAR,
    });
    const firstLabel = dynamicValueNameFor({
      kind: 'label',
      role: 'dyadSource',
    });
    const secondLabel = dynamicValueNameFor({
      kind: 'label',
      role: 'dyadTarget',
    });
    renderInterface(
      [],
      {
        ...codebook,
        node: {
          ...codebook.node,
          [PET]: withDefaultNodeLabel({
            name: 'Pet',
            color: 'node-color-seq-2',
            shape: { default: 'square' },
            variables: { [PET_NAME]: { name: 'name', type: 'text' } },
          }),
        },
      },
      false,
      {
        stage: {
          ...stage,
          prompts: stage.prompts.map((prompt) => ({
            ...prompt,
            nodeTypes: [NODE_TYPE, PET],
            negativeLabel: {
              en: `{${attribute}, select, missing {Only {${firstLabel}} and {${secondLabel}}} other {{${attribute}}}}`,
            },
          })),
        },
        nodes: [
          { ...first!, [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
          {
            ...second!,
            type: PET,
            [entityAttributesProperty]: { [PET_NAME]: 'Rex' },
          },
        ],
      },
    );

    expect(
      await screen.findByRole('option', { name: 'Only Ada and Rex' }),
    ).toBeInTheDocument();
  });

  it('census roles give attributes on a prompt of one node type when another prompt shows two', async () => {
    const PET = testTypeId('pet');
    const [first, second] = makeNodes();
    const attribute = dynamicValueNameFor({
      kind: 'attribute',
      role: 'dyadSource',
      variableId: NAME_VAR,
    });
    const [onePrompt] = stage.prompts;
    if (!onePrompt) throw new Error('expected a prompt');
    renderInterface([], codebook, false, {
      stage: {
        ...stage,
        prompts: [
          {
            ...onePrompt,
            nodeTypes: [NODE_TYPE],
            negativeLabel: {
              en: `{${attribute}, select, missing {Labels only} other {Not close to {${attribute}}}}`,
            },
          },
          {
            ...onePrompt,
            id: testId('p2'),
            nodeTypes: [NODE_TYPE, PET],
          },
        ],
      },
      nodes: [
        { ...first!, [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
        { ...second!, [entityAttributesProperty]: { [NAME_VAR]: 'Grace' } },
      ],
    });

    expect(
      await screen.findByRole('option', { name: 'Not close to Ada' }),
    ).toBeInTheDocument();
  });
});

describe('TieStrengthCensus with a directed edge type', () => {
  const directedCodebook = makeCodebook(undefined, true);
  const edge = (from: string, to: string, strength: number): NcEdge => ({
    [entityPrimaryKeyProperty]: `e-${from}-${to}`,
    type: EDGE_TYPE,
    from,
    to,
    [entityAttributesProperty]: { [EDGE_VAR]: strength },
  });
  const strengths = (edges: NcEdge[]) =>
    edges.map((each) => [
      each.from,
      each.to,
      each[entityAttributesProperty][EDGE_VAR],
    ]);

  it('each direction keeps its own strength', async () => {
    const { store, waitForFirstPair } = renderInterface(
      [edge('n2', 'n1', 1)],
      directedCodebook,
    );
    await waitForFirstPair();
    // The first step asks from n1 to n2, which has no strength yet.
    for (const option of screen.getAllByRole('option')) {
      expect(option.getAttribute('aria-selected')).not.toBe('true');
    }

    fireEvent.click(screen.getByRole('option', { name: 'Strong' }));
    await waitFor(() =>
      expect(store.getState().session.network.edges).toHaveLength(2),
    );
    expect(strengths(store.getState().session.network.edges)).toEqual([
      ['n2', 'n1', 1],
      ['n1', 'n2', 2],
    ]);
  });

  it('No tie removes only the asked direction', async () => {
    const { store, waitForFirstPair } = renderInterface(
      [edge('n1', 'n2', 2), edge('n2', 'n1', 1)],
      directedCodebook,
    );
    await waitForFirstPair();
    expect(
      screen
        .getByRole('option', { name: 'Strong' })
        .getAttribute('aria-selected'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('option', { name: 'No tie' }));
    await waitFor(() =>
      expect(store.getState().session.network.edges).toHaveLength(1),
    );
    expect(strengths(store.getState().session.network.edges)).toEqual([
      ['n2', 'n1', 1],
    ]);
    expect(store.getState().session.stageMetadata?.[0]).toEqual([
      [0, 'n1', 'n2', false],
    ]);
  });
});

// People may know each other, and may visit venues; nobody has named a venue,
// so a prompt about visits has nothing to ask.
describe('TieStrengthCensus with a prompt that has nothing to ask', () => {
  const VENUE_TYPE = testTypeId('venue');
  const VISITS_TYPE = testTypeId('visits');
  const VISITS_VAR = testVariableId('visit frequency');
  const base = makeCodebook();
  const knowsAndVisits = {
    ...base,
    node: {
      ...base.node,
      [VENUE_TYPE]: withDefaultNodeLabel({
        name: 'Venue',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: {},
      }),
    },
    edge: {
      ...base.edge,
      [VISITS_TYPE]: {
        name: 'Visits',
        color: 'edge-color-seq-2',
        directed: true,
        endpointRules: [{ sourceType: NODE_TYPE, targetType: VENUE_TYPE }],
        variables: {
          [VISITS_VAR]: {
            name: 'frequency',
            type: 'ordinal',
            component: 'RadioGroup',
            options: [
              { id: testId('option often'), label: { en: 'Often' }, value: 1 },
            ],
          },
        },
      },
    },
  };
  const censusStage = (
    edgeTypes: string[],
  ): StageProps<'TieStrengthCensus'>['stage'] => ({
    ...stage,
    prompts: edgeTypes.map((createEdge, index) => ({
      id: testId(`p${index + 1}`),
      text: { en: `Question ${index + 1}` },
      createEdge,
      nodeTypes: [NODE_TYPE, VENUE_TYPE],
      edgeVariable: asEntityAttributeReference(
        createEdge === VISITS_TYPE ? VISITS_VAR : EDGE_VAR,
      ),
      negativeLabel: { en: 'No tie' },
    })),
  });
  const people = [
    ...makeNodes(),
    {
      [entityPrimaryKeyProperty]: 'n3',
      type: NODE_TYPE,
      [entityAttributesProperty]: {},
    },
  ];
  const declined = () =>
    screen
      .getByRole('option', { name: 'No tie' })
      .getAttribute('aria-selected') === 'true';

  it('passes a prompt with nothing to ask in both directions', async () => {
    const { store, waitForFirstPair, shell } = renderInterface(
      [],
      knowsAndVisits,
      true,
      {
        stage: censusStage([EDGE_TYPE, VISITS_TYPE, EDGE_TYPE]),
        nodes: people,
      },
    );
    // Answers the pair on screen, then waits for the next pair to show
    // when the stage stays on the same prompt.
    const answerAndGoOn = async (name: string) => {
      const before = store.getState().session.promptIndex;
      fireEvent.click(screen.getByRole('option', { name }));
      await waitFor(() =>
        expect(
          screen.getByRole('option', { name }).getAttribute('aria-selected'),
        ).toBe('true'),
      );
      const where = await shell('forwards');
      if (typeof where === 'object' && where.promptIndex === before) {
        await waitFor(() => expect(declined()).toBe(false));
      }
      return where;
    };
    await waitForFirstPair();
    expect(screen.getByText('Question 1')).toBeTruthy();

    // Question 1 asks about three pairs.
    expect(await answerAndGoOn('No tie')).toEqual({ promptIndex: 0 });
    expect(await answerAndGoOn('No tie')).toEqual({ promptIndex: 0 });
    expect(await answerAndGoOn('Strong')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(screen.getByText('Question 3')).toBeTruthy());

    // Back from the first pair of Question 3 is the last pair of Question 1,
    // the one answered Strong.
    expect(await shell('backwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(screen.getByText('Question 1')).toBeTruthy());
    await waitFor(() =>
      expect(
        screen
          .getByRole('option', { name: 'Strong' })
          .getAttribute('aria-selected'),
      ).toBe('true'),
    );

    expect(await shell('forwards')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(screen.getByText('Question 3')).toBeTruthy());
    expect(await answerAndGoOn('No tie')).toEqual({ promptIndex: 2 });
    expect(await answerAndGoOn('No tie')).toEqual({ promptIndex: 2 });
    expect(await answerAndGoOn('No tie')).toBe('left the stage');

    const metadata = store.getState().session.stageMetadata?.[0];
    expect(
      isDyadCensusMetadata(metadata)
        ? new Set(metadata.map(([promptIndex]) => promptIndex))
        : undefined,
    ).toEqual(new Set([0, 2]));
  });

  it('opens on the first prompt that has something to ask', async () => {
    const { store, waitForFirstPair, shell } = renderInterface(
      [],
      knowsAndVisits,
      true,
      { stage: censusStage([VISITS_TYPE, EDGE_TYPE]) },
    );
    await waitForFirstPair();
    expect(store.getState().session.promptIndex).toBe(1);
    expect(screen.getByText('Question 2')).toBeTruthy();

    // Nothing before it has anything to ask either.
    expect(await shell('backwards')).toBe('left the stage');
  });

  it('leaves the stage when no later prompt has anything to ask', async () => {
    const { waitForFirstPair, shell } = renderInterface(
      [],
      knowsAndVisits,
      true,
      { stage: censusStage([EDGE_TYPE, VISITS_TYPE, VISITS_TYPE]) },
    );
    await waitForFirstPair();

    fireEvent.click(screen.getByRole('option', { name: 'No tie' }));
    expect(await shell('forwards')).toBe('left the stage');
  });
});
