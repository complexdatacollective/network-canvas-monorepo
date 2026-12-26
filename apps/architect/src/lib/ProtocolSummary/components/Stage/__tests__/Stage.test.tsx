import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as renderBare, screen, within } from '@testing-library/react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';

import SummaryContext from '../../SummaryContext';
import Stage from '../Stage';

const KNOWS = testTypeId('knows');
const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NICK = testVariableId('nick');
const PLACE_NAME = testVariableId('place-name');
const OPENING = testVariableId('opening');
const LAYOUT = testVariableId('layout');
const HOURS = testVariableId('hours');
const NODE_NICK = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NICK,
});
const EGO_HOURS = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: HOURS,
});

const protocol = {
  schemaVersion: 9,
  name: 'Summary protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
  stages: [],
} satisfies CurrentProtocol;

const render = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });

const renderStage = (type: string) =>
  render(
    <SummaryContext.Provider
      value={{ protocol, protocolName: protocol.name, index: [] }}
    >
      <Stage
        id="stage"
        label="A stage"
        stageNumber={1}
        type={type}
        configuration={{}}
      />
    </SummaryContext.Provider>,
  );

const passphraseRow = () =>
  screen.queryByRole('row', { name: /Minimum passphrase length/ });

describe('Protocol Summary stage', () => {
  it('draws the illustration in the color of the stage’s node type', () => {
    const withPerson = {
      ...protocol,
      codebook: {
        ...protocol.codebook,
        node: {
          [PERSON]: nodeTypeFixture({
            name: 'Person',
            color: 'node-color-seq-4',
          }),
        },
      },
    } satisfies CurrentProtocol;
    const { container } = render(
      <SummaryContext.Provider
        value={{ protocol: withPerson, protocolName: '', index: [] }}
      >
        <Stage
          id="stage"
          label="A stage"
          stageNumber={1}
          type="NameGenerator"
          configuration={{ subject: { entity: 'node', types: [PERSON] } }}
        />
      </SummaryContext.Provider>,
    );

    expect(
      container
        .querySelector<SVGElement>('svg[data-interface] [style]')
        ?.style.getPropertyValue('--illustration-node-0'),
    ).toBe('var(--node-4)');
  });

  it('states the passphrase rules on an Anonymisation stage', () => {
    renderStage('Anonymisation');

    expect(passphraseRow()).toBeInTheDocument();
  });

  it('states no passphrase rules on any other stage', () => {
    renderStage('EgoForm');

    expect(passphraseRow()).not.toBeInTheDocument();
  });

  // A finish stage's headings are part of its closing and finished text, so
  // the summary prints both texts, its mode, finishing words and outcome below
  // the stage's name.
  it('prints a finish stage’s mode, closing and finished text, finishing words and outcome, apart from its name', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Stage
          id="finish"
          label="End of the interview"
          stageNumber={2}
          type="FinishSession"
          configuration={{
            mode: 'confirmation',
            content: {
              en: '# Thank you for taking part\n\nYour answers have been recorded.',
            },
            finishedContent: {
              en: '# All done\n\nYour answers are submitted.',
            },
            finishLabel: { en: 'Submit' },
            finishConfirmation: { en: 'Submit your answers?' },
            finishFailed: { en: 'Your answers could not be submitted.' },
            outcome: 'ineligible',
          }}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Participants confirm')).toBeInTheDocument();
    expect(screen.getByText('Thank you for taking part')).toBeInTheDocument();
    expect(
      screen.getByText('Your answers have been recorded.'),
    ).toBeInTheDocument();
    expect(screen.getByText('All done')).toBeInTheDocument();
    expect(screen.getByText('Your answers are submitted.')).toBeInTheDocument();
    for (const [label, value] of [
      ['Finish button', 'Submit'],
      ['Confirmation question', 'Submit your answers?'],
      ['If finishing fails', 'Your answers could not be submitted.'],
    ] as const) {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.getByText('End of the interview')).toBeInTheDocument();
  });

  it('leaves out the closing text and question of a finish stage that finishes automatically', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Stage
          id="finish"
          label="End of the interview"
          stageNumber={2}
          type="FinishSession"
          configuration={{
            mode: 'automatic',
            content: { en: 'Never shown.' },
            finishedContent: { en: 'Your answers are submitted.' },
            finishLabel: { en: 'Submit' },
            finishConfirmation: { en: 'Submit your answers?' },
            finishFailed: { en: 'Your answers could not be submitted.' },
            outcome: 'completed',
          }}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Finish automatically')).toBeInTheDocument();
    expect(screen.getByText('Your answers are submitted.')).toBeInTheDocument();
    expect(screen.queryByText('Never shown.')).not.toBeInTheDocument();
    expect(screen.queryByText('Submit your answers?')).not.toBeInTheDocument();
  });

  // A Language Chooser's page heading is a field of its own, where an
  // Information page's is part of its text.
  it('prints the page heading of a Language Chooser stage under its own section', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Stage
          id="languages"
          label="Languages"
          stageNumber={1}
          type="LanguageChooser"
          configuration={{ title: { en: 'Choose a language' } }}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Page Heading')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Choose a language' }),
    ).toBeInTheDocument();
  });

  it('prints the heading a roster stage shows over the people it offers', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Stage
          id="roster"
          label="Classmates"
          stageNumber={3}
          type="NameGeneratorRoster"
          configuration={{ panelTitle: { en: 'Your classmates' } }}
        />
      </SummaryContext.Provider>,
    );

    expect(
      screen.getByRole('heading', { name: 'Roster panel' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Your classmates')).toBeInTheDocument();
  });
});

describe('Protocol Summary rules that compare the result of a function', () => {
  it.each(['skipLogic', 'filter'] as const)(
    'names the function in %s',
    (setting) => {
      const COUNT = testId('function/count');
      const filter = {
        rules: [
          {
            type: 'function' as const,
            id: testId('rule/count'),
            options: {
              function: COUNT,
              operator: 'GREATER_THAN' as const,
              value: 2,
            },
          },
        ],
      };
      const withPeople: CurrentProtocol = {
        ...protocol,
        codebook: { node: { [PERSON]: nodeTypeFixture({ name: 'Person' }) } },
      };
      render(
        <SummaryContext.Provider
          value={{
            protocol: withPeople,
            protocolName: withPeople.name,
            index: [],
          }}
        >
          <Stage
            id="stage"
            label="A stage"
            stageNumber={1}
            type="Sociogram"
            configuration={{
              functions: {
                [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
              },
              ...(setting === 'skipLogic'
                ? { skipLogic: { action: 'SKIP', filter } }
                : { filter }),
            }}
          />
        </SummaryContext.Provider>,
      );

      expect(
        screen.getByText(/Number of nodes/).closest('tr'),
      ).toHaveTextContent(/Number of nodes.*Person.*greater than.*2/i);
    },
  );
});

describe('Protocol Summary rules about the number of edges of a node', () => {
  const EDGES = testId('function/edges');
  const withEdges = {
    ...protocol,
    codebook: {
      edge: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
    },
  } satisfies CurrentProtocol;

  it.each([
    [
      { edgeType: KNOWS },
      { operator: 'MOST' },
      'knows',
      'is the highest among nodes of its type',
    ],
    [
      {},
      { operator: 'FEWEST' },
      'any type',
      'is the lowest among nodes of its type',
    ],
    [
      {},
      { operator: 'GREATER_THAN', value: 2 },
      'any type',
      'is greater than 2',
    ],
  ])(
    'say the edge type and the comparison: %o, %o',
    (counted, comparison, type, words) => {
      const filter = {
        rules: [
          {
            type: 'function',
            id: testId('rule/edges'),
            options: { function: EDGES, ...comparison },
          },
        ],
      };
      render(
        <SummaryContext.Provider
          value={{
            protocol: withEdges,
            protocolName: withEdges.name,
            index: [],
          }}
        >
          <Stage
            id="stage"
            label="A stage"
            stageNumber={1}
            type="Sociogram"
            configuration={{
              functions: {
                [EDGES]: {
                  function: 'numberOfEdges',
                  about: 'node',
                  ...counted,
                },
              },
              filter,
            }}
          />
        </SummaryContext.Provider>,
      );

      expect(
        screen.getByText(/Number of edges/).closest('tr'),
      ).toHaveTextContent(`Number of edges (${type}) ${words}`);
    },
  );
});

describe('Protocol Summary edge labels participants see', () => {
  const withEdgeType = {
    ...protocol,
    codebook: {
      node: {},
      edge: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
      ego: {},
    },
  } satisfies CurrentProtocol;

  const renderConfigured = (
    type: string,
    configuration: Record<string, unknown>,
  ) =>
    render(
      <SummaryContext.Provider
        value={{
          protocol: withEdgeType,
          protocolName: withEdgeType.name,
          index: [],
        }}
      >
        <Stage
          id="stage"
          label="A stage"
          stageNumber={1}
          type={type}
          configuration={configuration}
        />
      </SummaryContext.Provider>,
    );

  it('prints each edge type a Narrative preset draws with its legend label', () => {
    renderConfigured('Narrative', {
      presets: [
        {
          id: 'preset',
          label: { en: 'Everyone' },
          layout: LAYOUT,
          edges: { display: [{ type: KNOWS, label: { en: 'Friends' } }] },
        },
      ],
    });

    const edges = screen.getByRole('row', { name: /Show edges/ });
    expect(within(edges).getByText('Friends')).toBeInTheDocument();
    expect(within(edges).getByText('knows')).toBeInTheDocument();
  });

  describe('the highlight entries of a Narrative preset', () => {
    const FAMILY = testTypeId('family');
    const CLOSE = testVariableId('close');
    const RELATIVE = testVariableId('relative');
    const LIVES_NEARBY = testVariableId('livesNearby');
    const withTypes = {
      ...protocol,
      codebook: {
        node: {
          [PERSON]: {
            name: 'person',
            color: 'node-color-seq-1',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
          },
          [FAMILY]: {
            name: 'family member',
            color: 'node-color-seq-2',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
          },
        },
        edge: {},
        ego: {},
      },
    } satisfies CurrentProtocol;
    const variable = (id: string, name: string) => ({
      id,
      name,
      type: 'boolean',
      stages: [],
      hits: [],
    });
    type Entry = {
      id: string;
      label: { en: string };
      attributes: { id: string; type: string; variable: string }[];
    };

    const printedEntries = (types: string[], highlight: Entry[]) => {
      render(
        <SummaryContext.Provider
          value={{
            protocol: withTypes,
            protocolName: withTypes.name,
            index: [
              variable(CLOSE, 'close'),
              variable(RELATIVE, 'relative'),
              variable(LIVES_NEARBY, 'lives_nearby'),
            ],
          }}
        >
          <Stage
            id="stage"
            label="A stage"
            stageNumber={1}
            type="Narrative"
            configuration={{
              subject: { entity: 'node', types },
              presets: [{ id: 'preset', label: { en: 'Everyone' }, highlight }],
            }}
          />
        </SummaryContext.Provider>,
      );
      const row = screen.getByRole('row', { name: /Highlight attributes/ });
      const [entries] = within(row).getAllByRole('list');
      if (!entries) throw new Error('No highlight entries were printed');
      return Array.from(entries.children, (entry) => entry.textContent);
    };

    it('prints each highlight entry with its attributes', () => {
      expect(
        printedEntries(
          [PERSON, FAMILY],
          [
            {
              id: 'close-entry',
              label: { en: 'Close to you' },
              attributes: [
                { id: 'a1', type: PERSON, variable: CLOSE },
                { id: 'a2', type: FAMILY, variable: RELATIVE },
              ],
            },
            {
              id: 'nearby-entry',
              label: { en: 'Nearby' },
              attributes: [{ id: 'a3', type: FAMILY, variable: LIVES_NEARBY }],
            },
          ],
        ),
      ).toStrictEqual([
        // Each attribute pill also tells assistive technology its type.
        'Close to youpersonclose (attribute type: Boolean)family memberrelative (attribute type: Boolean)',
        'Nearbyfamily memberlives_nearby (attribute type: Boolean)',
      ]);
    });

    it('prints the node type on a stage with several types even when the entries name one', () => {
      expect(
        printedEntries(
          [PERSON, FAMILY],
          [
            {
              id: 'close-entry',
              label: { en: 'Close to you' },
              attributes: [{ id: 'a1', type: PERSON, variable: CLOSE }],
            },
          ],
        ),
      ).toStrictEqual(['Close to youpersonclose (attribute type: Boolean)']);
    });

    it('prints no node type on a stage with one type', () => {
      expect(
        printedEntries(
          [PERSON],
          [
            {
              id: 'close-entry',
              label: { en: 'Close to you' },
              attributes: [{ id: 'a1', type: PERSON, variable: CLOSE }],
            },
          ],
        ),
      ).toStrictEqual(['Close to youclose (attribute type: Boolean)']);
    });
  });

  it('prints a Narrative preset’s own filter with that preset, and none for a preset without one', () => {
    renderConfigured('Narrative', {
      presets: [
        {
          id: 'filtered',
          label: { en: 'Friends only' },
          layout: LAYOUT,
          filter: {
            rules: [
              {
                id: 'rule',
                type: 'edge',
                options: { type: KNOWS, operator: 'EXISTS' },
              },
            ],
          },
        },
        { id: 'everyone', label: { en: 'Everyone' }, layout: LAYOUT },
      ],
    });

    const filtered = screen
      .getByRole('heading', { name: 'Friends only' })
      .closest('div');
    const everyone = screen
      .getByRole('heading', { name: 'Everyone' })
      .closest('div');
    if (!filtered || !everyone) throw new Error('A preset was not printed');
    const row = within(filtered).getByRole('row', { name: /Preset filter/ });
    expect(within(row).getByText('knows')).toBeInTheDocument();
    expect(
      within(everyone).queryByRole('row', { name: /Preset filter/ }),
    ).toBeNull();
  });

  it('prints each edge type a Network Composer stage lets participants draw with its label', () => {
    renderConfigured('NetworkComposer', {
      edges: [
        {
          subject: { entity: 'edge', type: KNOWS },
          label: { en: 'Friends' },
        },
      ],
    });

    const row = screen.getByRole('row', { name: /Friends/ });
    expect(within(row).getByText('knows')).toBeInTheDocument();
  });
});

describe('Protocol Summary node types a Network Composer adds', () => {
  const withNodeType = {
    ...protocol,
    codebook: {
      node: {
        [PERSON]: {
          name: 'person',
          color: 'node-color-seq-1',
          ...defaultNodeLabel(englishNodeLabelWording()),
          shape: { default: 'circle' },
        },
        [PLACE]: {
          name: 'place',
          color: 'node-color-seq-2',
          ...defaultNodeLabel(englishNodeLabelWording()),
          shape: { default: 'square' },
        },
      },
      edge: {},
      ego: {},
    },
  } satisfies CurrentProtocol;

  it('prints each node type with the label of its add button, its quick-add attribute and its editable attributes', () => {
    render(
      <SummaryContext.Provider
        value={{
          protocol: withNodeType,
          protocolName: withNodeType.name,
          index: [
            { id: NICK, name: 'nickname', type: 'text', stages: [], hits: [] },
            {
              id: PLACE_NAME,
              name: 'place name',
              type: 'text',
              stages: [],
              hits: [],
            },
            {
              id: OPENING,
              name: 'opening hours',
              type: 'text',
              stages: [],
              hits: [],
            },
          ],
        }}
      >
        <Stage
          id="stage"
          label="A stage"
          stageNumber={1}
          type="NetworkComposer"
          configuration={{
            nodes: [
              {
                id: 'entry',
                subject: { entity: 'node', type: PERSON },
                label: { en: 'Add a friend' },
                quickAdd: NICK,
              },
              {
                id: 'place-entry',
                subject: { entity: 'node', type: PLACE },
                label: { en: 'Add a place' },
                quickAdd: PLACE_NAME,
                form: { fields: [{ variable: OPENING }] },
              },
            ],
          }}
        />
      </SummaryContext.Provider>,
    );

    const section = within(
      screen.getByRole('heading', { name: 'Node types' }).closest('section') ??
        document.body,
    );
    const friend = section.getByRole('row', { name: /Add a friend/ });
    expect(within(friend).getByText('person')).toBeInTheDocument();
    expect(
      within(friend).getByRole('link', { name: /nickname/ }),
    ).toBeInTheDocument();
    expect(
      within(friend).queryByRole('link', { name: /opening hours/ }),
    ).toBeNull();

    const place = section.getByRole('row', { name: /Add a place/ });
    expect(within(place).getByText('place')).toBeInTheDocument();
    expect(
      within(place).getByRole('link', { name: /place name/ }),
    ).toBeInTheDocument();
    const editable = within(place).getAllByRole('cell').at(-1);
    if (editable === undefined) throw new Error('The row has no cells');
    expect(
      within(editable).getByRole('link', { name: /opening hours/ }),
    ).toBeInTheDocument();
  });
});

describe('Protocol Summary stage wording that the interview fills in', () => {
  it('prints a notice’s contextual attribute as its pill, not as a value the stage shows', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Stage
          id="generator"
          label="Friends"
          stageNumber={4}
          type="NameGenerator"
          configuration={{
            minNodesNotice: {
              en: '{count, plural, one {Add # more person} other {Add # more people}}',
            },
          }}
        />
      </SummaryContext.Provider>,
    );

    const row = screen.getByRole('row', { name: /Minimum not reached/ });
    // The number is the contextual attribute that the setting declares,
    // named as the Attribute menu names it; read as a value the stage shows,
    // it would print `count`.
    const pill = row.querySelector('data[data-attribute-type="number"]');
    expect(pill).toHaveTextContent('Minimum number of nodes');
    expect(within(row).queryByText('count')).not.toBeInTheDocument();
  });
});

describe('Protocol Summary form text that shows values', () => {
  it('names a value about the form’s subject by its attribute in a field’s prompt', () => {
    const formProtocol = {
      ...protocol,
      codebook: {
        node: {
          [PERSON]: nodeTypeFixture({
            name: 'Person',
            color: 'node-color-seq-1',
            variables: {
              [NICK]: { name: 'Preferred name', type: 'text' },
              [testVariableId('age')]: { name: 'Age', type: 'number' },
            },
          }),
        },
        edge: {},
        ego: {},
      },
    } as unknown as CurrentProtocol;
    render(
      <SummaryContext.Provider
        value={{
          protocol: formProtocol,
          protocolName: formProtocol.name,
          index: [],
        }}
      >
        <Stage
          id="alter-form"
          label="About each person"
          stageNumber={5}
          type="AlterForm"
          configuration={{
            subject: { entity: 'node', types: [PERSON] },
            form: formOf([
              {
                id: testId('field/age'),
                variable: testVariableId('age'),
                prompt: { en: `How old is {${NODE_NICK}}?` },
              },
            ]),
          }}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('How old is', { exact: false })).toHaveTextContent(
      'How old is Preferred name?',
    );
  });
});

describe('Protocol Summary form text', () => {
  const EMPLOYED = testVariableId('employed');
  const EMPLOYER = testVariableId('employer');
  const NAME_FIELD = testId('field/name');
  const EMPLOYER_FIELD = testId('field/employer');
  const employedName = dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: EMPLOYED,
  });
  const formProtocol = {
    ...protocol,
    codebook: {
      node: {},
      edge: {},
      ego: {
        variables: {
          [EMPLOYED]: { name: 'employed', type: 'boolean' },
          [EMPLOYER]: { name: 'employer', type: 'text' },
        },
      },
    },
  } as unknown as CurrentProtocol;
  const index = [
    {
      id: EMPLOYER,
      name: 'employer',
      type: 'text',
      component: 'Text',
      stages: [],
      hits: [],
    },
  ];

  it('prints the text of a form with each field where the text places it, including a field inside a conditional section', () => {
    render(
      <SummaryContext.Provider
        value={{
          protocol: formProtocol,
          protocolName: formProtocol.name,
          index,
        }}
      >
        <Stage
          id="ego-form"
          label="Your situation"
          stageNumber={2}
          type="EgoForm"
          configuration={{
            form: {
              content: {
                en: [
                  '# About you',
                  'Please answer these questions.',
                  fieldBlockMarkdown(NAME_FIELD),
                  `{${employedName}, select, missing {} true {${fieldBlockMarkdown(EMPLOYER_FIELD)}} other {}}`,
                ].join('\n\n'),
              },
              fields: [
                {
                  id: NAME_FIELD,
                  variable: EMPLOYED,
                  prompt: { en: 'Are you employed?' },
                },
                {
                  id: EMPLOYER_FIELD,
                  variable: EMPLOYER,
                  prompt: { en: 'Who is your employer?' },
                  hint: { en: 'The organisation that pays you.' },
                },
              ],
            },
          }}
        />
      </SummaryContext.Provider>,
    );

    // The text is drawn as markdown, never as its stored syntax.
    expect(
      screen.getByRole('heading', { name: 'About you', level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Please answer these questions.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/field:/)).not.toBeInTheDocument();

    // A field outside the conditional section is drawn in the text itself.
    const first = document.querySelector(
      `[data-field-summary="${NAME_FIELD}"]`,
    );
    expect(first).toHaveTextContent('Are you employed?');
    expect(first?.closest('[data-logic-summary]')).toBeNull();

    // The field inside the conditional section is drawn in the case that shows it,
    // with its hint, its attribute and its input control.
    const inCase = document.querySelector(
      `[data-logic-summary="answers"] [data-case-summary="true"] [data-field-summary="${EMPLOYER_FIELD}"]`,
    );
    expect(inCase).toHaveTextContent('Who is your employer?');
    expect(inCase).toHaveTextContent('The organisation that pays you.');
    expect(inCase).toHaveTextContent('employer');
    expect(
      within(inCase as HTMLElement).getByText('Input control'),
    ).toBeInTheDocument();
  });

  it('describes a field of a form written right to left in the summary’s own language and direction', () => {
    const arabicProtocol = {
      ...formProtocol,
      localization: { defaultLocale: 'ar', locales: ['ar'] },
    } as unknown as CurrentProtocol;
    render(
      <SummaryContext.Provider
        value={{
          protocol: arabicProtocol,
          protocolName: arabicProtocol.name,
          index,
        }}
      >
        <Stage
          id="ego-form"
          label="وضعك"
          stageNumber={2}
          type="EgoForm"
          configuration={{
            form: {
              content: {
                ar: ['يرجى الإجابة.', fieldBlockMarkdown(EMPLOYER_FIELD)].join(
                  '\n\n',
                ),
              },
              fields: [
                {
                  id: EMPLOYER_FIELD,
                  variable: EMPLOYER,
                  prompt: { ar: 'من هو صاحب عملك؟' },
                },
              ],
            },
          }}
        />
      </SummaryContext.Provider>,
    );

    const question = screen.getByText('يرجى الإجابة.');
    expect(question.closest('[dir]')).toHaveAttribute('dir', 'rtl');
    // The words that describe the field are the summary's, in English.
    const described = screen.getByText('Input control');
    expect(described.closest('[data-field-summary]')).not.toBeNull();
    expect(described.closest('[lang]')).toHaveAttribute('lang', 'en');
    expect(described.closest('[dir]')).toHaveAttribute('dir', 'ltr');
  });
});

describe('Protocol Summary text that reads by a number answer', () => {
  it('shows a conditional section on a number answer as the number’s pill and a case for each form of the number', () => {
    const czechProtocol = {
      ...protocol,
      localization: { defaultLocale: 'cs', locales: ['cs'] },
      codebook: {
        node: {},
        edge: {},
        ego: {
          variables: {
            [HOURS]: { name: 'Hours', type: 'number' },
          },
        },
      },
    } as unknown as CurrentProtocol;
    render(
      <SummaryContext.Provider
        value={{
          protocol: czechProtocol,
          protocolName: czechProtocol.name,
          index: [],
        }}
      >
        <Stage
          id="hours"
          label="Hodiny"
          stageNumber={6}
          type="Information"
          configuration={{
            content: {
              cs: `{${EGO_HOURS}, select, missing {} other {{${EGO_HOURS}, plural, one {Jedna hodina.} few {Několik hodin.} many {Část hodiny.} other {Mnoho hodin.}}}}`,
            },
          }}
        />
      </SummaryContext.Provider>,
    );

    // The block is named by its logic and the number's pill, and each form
    // of the number in the protocol's language is a labelled case.
    const block = document.querySelector('[data-logic-summary="number"]');
    expect(block).toHaveTextContent('Conditional section Hours');
    expect(
      block?.querySelector('data[data-attribute-type="number"]'),
    ).toHaveTextContent('Hours');
    expect(
      [...(block?.querySelectorAll('[data-case-summary]') ?? [])].map(
        (sectionCase) => sectionCase.getAttribute('data-case-summary'),
      ),
    ).toEqual(['one', 'few', 'many', 'other', 'missing']);
    expect(block?.querySelector('[data-case-summary="few"]')).toHaveTextContent(
      'When it is 2, 3, 4Několik hodin.',
    );
  });
});

describe('Protocol Summary layouts', () => {
  const withLayouts = {
    ...protocol,
    codebook: {
      ...protocol.codebook,
      layouts: { [LAYOUT]: { name: 'Seats' } },
    },
  } satisfies CurrentProtocol;

  const renderWithLayouts = (
    type: string,
    configuration: Record<string, unknown>,
  ) =>
    render(
      <SummaryContext.Provider
        value={{
          protocol: withLayouts,
          protocolName: withLayouts.name,
          index: [],
        }}
      >
        <Stage
          id="stage"
          label="A stage"
          stageNumber={1}
          type={type}
          configuration={configuration}
        />
      </SummaryContext.Provider>,
    );

  it.each(['Sociogram', 'NetworkComposer'])(
    'prints the stage layout by name on a %s stage',
    (type) => {
      renderWithLayouts(type, { layout: LAYOUT });

      const row = screen.getByRole('row', { name: /^Layout/ });
      expect(within(row).getByText('Seats')).toBeInTheDocument();
    },
  );

  it('prints each preset’s layout', () => {
    renderWithLayouts('Narrative', {
      presets: [
        { id: 'seats', label: { en: 'Seats' }, layout: LAYOUT },
        { id: 'unplaced', label: { en: 'Unplaced' } },
      ],
    });

    const seats = screen.getByRole('heading', { name: 'Seats' }).closest('div');
    const unplaced = screen
      .getByRole('heading', { name: 'Unplaced' })
      .closest('div');
    if (!seats || !unplaced) throw new Error('A preset was not printed');
    expect(
      within(within(seats).getByRole('row', { name: /^Layout/ })).getByText(
        'Seats',
        { selector: 'bdi' },
      ),
    ).toBeInTheDocument();
    expect(within(unplaced).queryByRole('row', { name: /^Layout/ })).toBeNull();
  });
  describe('Subject row', () => {
    const PEOPLE = testVariableId('gender');
    const withSubjects = {
      ...protocol,
      codebook: {
        node: {
          [PERSON]: {
            name: 'person',
            color: 'node-color-seq-1',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
            variables: {
              [PEOPLE]: {
                name: 'gender',
                type: 'categorical',
                options: [
                  {
                    id: testOptionId(PEOPLE, 'w'),
                    value: 'w',
                    label: { en: 'Woman' },
                  },
                  {
                    id: testOptionId(PEOPLE, 'm'),
                    value: 'm',
                    label: { en: 'Man' },
                  },
                ],
              },
            },
          },
          [PLACE]: {
            name: 'place',
            color: 'node-color-seq-2',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'square' },
          },
        },
        edge: {
          [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' },
        },
        ego: {},
      },
    } satisfies CurrentProtocol;

    const renderWithSubject = (
      type: string,
      configuration: ComponentProps<typeof Stage>['configuration'],
    ) =>
      render(
        <SummaryContext.Provider
          value={{
            protocol: withSubjects,
            protocolName: withSubjects.name,
            index: [],
          }}
        >
          <Stage
            id="stage"
            label="A stage"
            stageNumber={1}
            type={type}
            configuration={configuration}
          />
        </SummaryContext.Provider>,
      );

    const subjectNames = () =>
      within(screen.getByRole('row', { name: /^Subject/ }))
        .getAllByRole('link')
        // The type's own name, apart from the words of its icon.
        .map((link) => link.querySelector('bdi')?.textContent);

    it('names every node type of a node subject', () => {
      renderWithSubject('Sociogram', {
        subject: { entity: 'node', types: [PERSON, PLACE] },
      });

      expect(subjectNames()).toStrictEqual(['person', 'place']);
    });

    it('names the edge type of an edge subject', () => {
      renderWithSubject('AlterEdgeForm', {
        subject: { entity: 'edge', type: KNOWS },
      });

      expect(subjectNames()).toStrictEqual(['knows']);
    });

    it('names a Family Pedigree’s person type and words its gender options from that type', () => {
      renderWithSubject('FamilyPedigree', {
        subject: { entity: 'node', types: [PERSON] },
        nodeConfiguration: {
          genderIdentity: {
            attribute: PEOPLE,
            terms: [{ value: 'w', words: 'feminine' }],
          },
        },
      });

      expect(subjectNames()).toStrictEqual(['person']);
      const terms = screen.getByRole('row', { name: /Gender identity words/ });
      expect(
        within(terms)
          .getAllByRole('listitem')
          .map((item) => item.textContent?.split(':')[0]),
      ).toStrictEqual(['Woman', 'Man']);
    });
  });

  /**
   * The list of the stage's attributes is drawn as links, one per name, each
   * isolated in the direction that the list's text isolates it in. A name
   * with no direction of its own, such as "1-2", reads right to left in a
   * right-to-left list, which a `<bdi>` without a `dir` would show left to
   * right.
   */
  it('draws each attribute name in the direction that its list isolates it in', () => {
    const index = [
      { id: 'age', name: 'Age', type: 'number', stages: ['stage'], hits: [] },
      { id: 'band', name: '1-2', type: 'text', stages: ['stage'], hits: [] },
      { id: 'name', name: 'الاسم', type: 'text', stages: ['stage'], hits: [] },
    ];
    const namesIn = (locale: string) => {
      const { unmount } = render(
        <AppI18nProvider
          locale={locale}
          locales={ecosystemLocales}
          manageDocument={false}
        >
          <SummaryContext.Provider
            value={{ protocol, protocolName: protocol.name, index }}
          >
            <Stage
              id="stage"
              label="A stage"
              stageNumber={1}
              type="NameGenerator"
              configuration={{}}
            />
          </SummaryContext.Provider>
        </AppI18nProvider>,
      );
      const names = Array.from(
        document.querySelectorAll('a[href^="#variable-"] bdi'),
        (name) => [name.textContent, name.getAttribute('dir')],
      );
      unmount();
      return names;
    };

    // Sorted in the order of the interface's language.
    expect(namesIn('ar')).toStrictEqual([
      ['1-2', 'rtl'],
      ['الاسم', 'auto'],
      ['Age', 'auto'],
    ]);
    expect(namesIn('en')).toStrictEqual([
      ['1-2', 'ltr'],
      ['Age', 'ltr'],
      ['الاسم', 'auto'],
    ]);
  });

  // Spanish writes "e" for "y" before an /i/ sound: the list's words are
  // chosen by the names that the links show.
  it('joins the attribute names by the names that it shows', () => {
    const listIn = (names: readonly string[]) => {
      const index = names.map((name, position) => ({
        id: `variable-${position}`,
        name,
        type: 'text',
        stages: ['stage'],
        hits: [],
      }));
      const { container, unmount } = render(
        <AppI18nProvider
          locale="es"
          locales={ecosystemLocales}
          manageDocument={false}
        >
          <SummaryContext.Provider
            value={{ protocol, protocolName: protocol.name, index }}
          >
            <Stage
              id="stage"
              label="A stage"
              stageNumber={1}
              type="NameGenerator"
              configuration={{}}
            />
          </SummaryContext.Provider>
        </AppI18nProvider>,
      );
      const list = container.querySelector('a[href^="#variable-"]')
        ?.parentElement?.textContent;
      unmount();
      return list;
    };

    expect(listIn(['Ana', 'Isabel'])).toBe('Ana e Isabel');
    expect(listIn(['Ana', 'Hilda'])).toBe('Ana e Hilda');
    expect(listIn(['Ana', 'Juan'])).toBe('Ana y Juan');
  });
});
