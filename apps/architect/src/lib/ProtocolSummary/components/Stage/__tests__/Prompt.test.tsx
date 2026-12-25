import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
  stageDynamicValueContext,
} from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import SummaryContext from '../../SummaryContext';
import { SummaryDynamicValuesContext } from '../../SummaryText';
import Prompt from '../Prompt';

const renderPrompt = (sortOrder: unknown) =>
  render(<Prompt text={{ en: 'Who do you know?' }} sortOrder={sortOrder} />);

describe('Protocol Summary prompt sort order', () => {
  it('prints each sort rule of the prompt', () => {
    renderPrompt([
      { property: 'age', direction: 'desc' },
      { property: 'name', direction: 'asc' },
    ]);

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('prints two rules that sort the same property without a key clash', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      renderPrompt([
        { property: 'name', direction: 'asc' },
        { property: 'name', direction: 'desc' },
      ]);

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(
        consoleError.mock.calls.some((call) =>
          call.some(
            (part) => typeof part === 'string' && part.includes('same key'),
          ),
        ),
      ).toBe(false);
    } finally {
      consoleError.mockRestore();
    }
  });

  it.each([
    ['text', 'name'],
    ['an object', { property: 'name', direction: 'asc' }],
    ['rules without a direction', [{ property: 'name' }]],
    ['rules without a property', [{ direction: 'asc' }]],
    ['rules that are not objects', ['name']],
  ])('prints no sort rules for %s', (_label, sortOrder) => {
    renderPrompt(sortOrder);

    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});

const PERSON = testTypeId('person');
const CLOSE = testVariableId('close');
const KIN = testVariableId('kin');
const PLACE = testTypeId('place');
const VISITED = testVariableId('visited');
/** Dynamic attributes of a person. */
const ALIAS = testId('alias');
const CIRCLE = testId('circle');
const IS_CLOSE = testId('is close');

const protocol: CurrentProtocol = {
  schemaVersion: 9,
  name: 'Sociogram protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'circle' },
        variables: {
          [CLOSE]: { name: 'close', type: 'boolean' },
          [KIN]: {
            name: 'kin',
            type: 'categorical',
            options: [
              {
                id: testOptionId(KIN, 'family'),
                value: 'family',
                label: { en: 'Family' },
              },
              {
                id: testOptionId(KIN, 'friend'),
                value: 'friend',
                label: { en: 'Friend' },
              },
            ],
          },
        },
        dynamicAttributes: {
          [ALIAS]: {
            name: 'alias',
            type: 'text',
            value: { value: attributeName('node', KIN) },
          },
          [CIRCLE]: {
            name: 'circle',
            type: 'categorical',
            options: [
              {
                id: testOptionId(CIRCLE, 'inner'),
                value: 'inner',
                label: { en: 'Inner' },
              },
              {
                id: testOptionId(CIRCLE, 'outer'),
                value: 'outer',
                label: { en: 'Outer' },
              },
            ],
            value: {
              cases: [
                {
                  conditionId: IS_CLOSE,
                  when: 'met',
                  value: { option: testOptionId(CIRCLE, 'inner') },
                },
              ],
            },
          },
        },
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'square' },
        variables: { [VISITED]: { name: 'visited', type: 'boolean' } },
      },
    },
  },
  assetManifest: {},
  stages: [],
};

/** The functions that the stage's sort rules use. */
const EXISTING_ORDER = testId('existing order');
const NAME_LETTERS = testId('name letters');
const FUNCTIONS = {
  [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
  [NAME_LETTERS]: {
    function: 'firstLetters',
    from: { value: dynamicAttributeName('node', ALIAS) },
    count: { number: 2 },
  },
};

const index = [
  { id: CLOSE, name: 'close', type: 'boolean', stages: [], hits: [] },
  { id: KIN, name: 'kin', type: 'categorical', stages: [], hits: [] },
  { id: VISITED, name: 'visited', type: 'boolean', stages: [], hits: [] },
];

describe('Protocol Summary Sociogram task', () => {
  it('prints the nomination task and each highlight entry', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SummaryContext.Provider
          value={{ protocol, protocolName: protocol.name, index }}
        >
          <Prompt
            text={{ en: 'Who are you close to?' }}
            stageType="Sociogram"
            highlight={[
              { id: 'h1', type: PERSON, variable: CLOSE },
              { id: 'h2', type: PLACE, variable: VISITED },
            ]}
          />
        </SummaryContext.Provider>
      </QueryClientProvider>,
    );

    const taskRow = screen.getByText('Task').closest('tr');
    expect(taskRow).toHaveTextContent('Nominate nodes');
    const highlightRows = screen
      .getAllByText('Nomination attribute')
      .map((label) => label.closest('tr'));
    expect(highlightRows).toHaveLength(2);
    expect(highlightRows[0]).toHaveTextContent('Person');
    expect(highlightRows[0]).toHaveTextContent('close');
    expect(highlightRows[0]).not.toHaveTextContent('visited');
    expect(highlightRows[1]).toHaveTextContent('Place');
    expect(highlightRows[1]).toHaveTextContent('visited');
    expect(highlightRows[1]).not.toHaveTextContent('close');
  });

  it.each([
    ['positions nodes', {}, 'Position nodes'],
    ['connects nodes', { edges: { create: 'knows' } }, 'Connect nodes'],
  ])('prints the task of a prompt that %s', (_name, shape, label) => {
    render(
      <Prompt
        text={{ en: 'Who do you know?' }}
        stageType="Sociogram"
        {...shape}
      />,
    );

    expect(screen.getByText('Task').closest('tr')).toHaveTextContent(label);
    expect(screen.queryByText('Nomination attribute')).not.toBeInTheDocument();
  });

  it.each([
    ['allows it by default', {}, 'Yes'],
    ['turns it off', { allowPositioning: false }, 'No'],
  ])(
    'says whether participants can position nodes during a connect task that %s',
    (_name, setting, value) => {
      render(
        <Prompt
          text={{ en: 'Who do you know?' }}
          stageType="Sociogram"
          edges={{ create: 'knows' }}
          {...setting}
        />,
      );

      const row = screen.getByText('Allow positioning').closest('tr');
      expect(row).toHaveTextContent(value);
    },
  );

  it('says nothing more about positioning during a positioning task', () => {
    render(<Prompt text={{ en: 'Who do you know?' }} stageType="Sociogram" />);

    expect(screen.queryByText('Allow positioning')).not.toBeInTheDocument();
  });

  it('prints no task on a prompt of another stage type', () => {
    render(
      <Prompt text={{ en: 'Who do you know?' }} stageType="NameGenerator" />,
    );

    expect(screen.queryByText('Task')).not.toBeInTheDocument();
  });
});

const rowLabelled = (label: string): HTMLElement => {
  const row = screen.getByText(label).closest('tr');
  if (row === null) throw new Error(`No row is labelled ${label}.`);
  return row;
};

const renderInSummary = (prompt: Record<string, unknown>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index }}
      >
        <SummaryDynamicValuesContext
          value={{
            context: stageDynamicValueContext({
              codebook: protocol.codebook,
              stage: {
                type: 'Sociogram',
                subject: { entity: 'node', types: [PERSON, PLACE] },
                functions: FUNCTIONS,
              },
            }),
          }}
        >
          <Prompt text={{ en: 'Place everyone' }} {...prompt} />
        </SummaryDynamicValuesContext>
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

/** The sort rules of a row, each with the numbered list it ends with. */
const sortRules = (label: string) => {
  const [list] = within(rowLabelled(label)).getAllByRole('list');
  if (list === undefined) throw new Error(`The ${label} row has no list.`);
  return Array.from(list.children).filter(
    (item): item is HTMLElement => item instanceof HTMLElement,
  );
};

const orderedItems = (rule: HTMLElement | undefined) => {
  if (rule === undefined) throw new Error('The sort rule is missing.');
  return within(within(rule).getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
};

describe('Protocol Summary sort rules on a stage with several node types', () => {
  it('prints each rule in order, with its node type when it has one', () => {
    renderInSummary({
      sortOrder: [
        { id: 's1', type: PERSON, property: CLOSE, direction: 'asc' },
        { id: 's2', property: '@type', order: [PLACE, PERSON] },
        { id: 's3', type: PLACE, property: VISITED, direction: 'desc' },
        { id: 's4', function: EXISTING_ORDER, direction: 'desc' },
        { id: 's5', function: NAME_LETTERS, direction: 'asc' },
      ],
    });

    const rules = sortRules('Sort by property');
    expect(rules).toHaveLength(5);
    // Each attribute pill also tells assistive technology its type.
    expect(rules[0]).toHaveTextContent(
      'Personclose (attribute type: Boolean) (ascending)',
    );
    expect(rules[1]).toHaveTextContent(/^Node type \(in this order\)/);
    expect(orderedItems(rules[1])).toEqual(['Place', 'Person']);
    expect(rules[2]).toHaveTextContent(
      'Placevisited (attribute type: Boolean) (descending)',
    );
    expect(rules[3]).toHaveTextContent(
      'Existing order (function) (descending)',
    );
    // With its parameters, as the stage's text names it.
    expect(rules[4]).toHaveTextContent(
      'First letters (alias, 2) (function) (ascending)',
    );
    expect(screen.queryByText('Order of node types')).not.toBeInTheDocument();
  });

  it("prints a rule's order of values as the attribute's option labels", () => {
    renderInSummary({
      sortOrder: [
        {
          id: 's1',
          type: PERSON,
          property: KIN,
          order: ['friend', 'neighbour', 'family'],
        },
      ],
    });

    const [rule] = sortRules('Sort by property');
    expect(rule).toHaveTextContent(
      /^Personkin \(attribute type: Categorical\) \(in this order\)/,
    );
    // A value that is not one of the attribute's options prints as it is
    // stored.
    expect(orderedItems(rule)).toEqual(['Friend', 'neighbour', 'Family']);
  });
});

describe('Protocol Summary sort rules by a function', () => {
  it('prints no list for a rule without a direction', () => {
    renderInSummary({
      stageType: 'Sociogram',
      sortOrder: [{ id: 's1', function: EXISTING_ORDER }],
    });
    expect(screen.queryByText(/Existing order/)).not.toBeInTheDocument();
  });
});

describe('Protocol Summary sort rules by a dynamic attribute', () => {
  it('prints it as a link to its description, with the labels of the options of one of type Categorical', () => {
    renderInSummary({
      stageType: 'OrdinalBin',
      binSortOrder: [
        { id: 's1', property: ALIAS, direction: 'asc' },
        { id: 's2', property: CIRCLE, order: ['outer', 'inner'] },
      ],
    });

    const [byAlias, byCircle] = sortRules('Bin sort order');
    expect(byAlias).toHaveTextContent(
      'alias (dynamic attribute, type: Text) (ascending)',
    );
    expect(within(byAlias!).getByRole('link')).toHaveAttribute(
      'href',
      `#dynamic-attribute-${ALIAS}`,
    );
    expect(byCircle).toHaveTextContent(
      /^circle \(dynamic attribute, type: Categorical\) \(in this order\)/,
    );
    expect(orderedItems(byCircle)).toEqual(['Outer', 'Inner']);
  });
});

describe('Protocol Summary sort rules on a bin stage', () => {
  it('prints an order of values for a rule that names no node type', () => {
    renderInSummary({
      stageType: 'CategoricalBin',
      bucketSortOrder: [{ id: 's1', property: KIN, order: ['family'] }],
    });

    const [rule] = sortRules('Bucket sort order');
    expect(rule).toHaveTextContent(
      /^kin \(attribute type: Categorical\) \(in this order\)/,
    );
    expect(orderedItems(rule)).toEqual(['Family']);
  });
});

describe('Protocol Summary sort rules that repeat a node type and property', () => {
  it('prints each rule without a key clash', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <SummaryContext.Provider
            value={{ protocol, protocolName: protocol.name, index }}
          >
            <Prompt
              text={{ en: 'Place everyone' }}
              sortOrder={[
                { id: 's1', type: PERSON, property: CLOSE, direction: 'asc' },
                { id: 's2', type: PERSON, property: CLOSE, direction: 'desc' },
              ]}
            />
          </SummaryContext.Provider>
        </QueryClientProvider>,
      );

      expect(
        within(rowLabelled('Sort by property')).getAllByRole('listitem'),
      ).toHaveLength(2);
      expect(
        consoleError.mock.calls.some((call) =>
          call.some(
            (part) => typeof part === 'string' && part.includes('same key'),
          ),
        ),
      ).toBe(false);
    } finally {
      consoleError.mockRestore();
    }
  });
});

const ADVICE = testTypeId('advice');
const KNOWS = testTypeId('knows');
const VISITS = testTypeId('visits');

const censusProtocol: CurrentProtocol = {
  ...protocol,
  codebook: {
    ...protocol.codebook,
    edge: {
      [ADVICE]: { name: 'advice', color: 'edge-color-seq-1', directed: true },
      [KNOWS]: { name: 'knows', color: 'edge-color-seq-2' },
      [VISITS]: {
        name: 'visits',
        color: 'edge-color-seq-3',
        directed: true,
        endpointRules: [{ sourceType: PERSON, targetType: PLACE }],
      },
    },
  },
};

const renderCensusPrompt = (prompt: Record<string, unknown>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SummaryContext.Provider
        value={{
          protocol: censusProtocol,
          protocolName: censusProtocol.name,
          index,
        }}
      >
        <Prompt
          text={{ en: 'Who does this person ask for advice?' }}
          stageType="OneToManyDyadCensus"
          focalTypes={[PERSON]}
          listedTypes={[PERSON]}
          {...prompt}
        />
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

const ASK_ONCE =
  'Ask about each pair once. A node that has been shown is no longer listed.';
const ASK_TWICE =
  'Ask about each pair twice. The answers that the participant gave earlier are already selected.';

describe('Protocol Summary One to Many Dyad Census prompt', () => {
  it('prints the focal and the listed node types', () => {
    renderCensusPrompt({
      createEdge: VISITS,
      focalTypes: [PLACE],
      listedTypes: [PERSON],
      focalRole: 'target',
    });

    const focal = rowLabelled('Focal node types');
    expect(focal).toHaveTextContent('Place');
    expect(focal).not.toHaveTextContent('Person');
    const listed = rowLabelled('Listed node types');
    expect(listed).toHaveTextContent('Person');
    expect(listed).not.toHaveTextContent('Place');
  });

  it.each([
    [undefined, 'From the focal node to the listed nodes'],
    ['target', 'From the listed nodes to the focal node'],
  ])(
    'prints the direction of a directed prompt with focal role %s',
    (focalRole, label) => {
      renderCensusPrompt({ createEdge: ADVICE, focalRole });

      expect(rowLabelled('Edge direction')).toHaveTextContent(label);
    },
  );

  it('prints no direction for an undirected prompt', () => {
    renderCensusPrompt({ createEdge: KNOWS });

    expect(screen.queryByText('Edge direction')).not.toBeInTheDocument();
  });

  it.each([
    [undefined, ASK_TWICE],
    [true, ASK_ONCE],
  ])(
    'prints the repeated pairs setting %s of a prompt on which a pair comes up twice',
    (removeAfterConsideration, label) => {
      renderCensusPrompt({ createEdge: KNOWS, removeAfterConsideration });

      expect(rowLabelled('Repeated pairs')).toHaveTextContent(label);
    },
  );

  it.each([
    ['a directed edge type', { createEdge: ADVICE }],
    [
      'focal and listed node types that differ',
      { createEdge: KNOWS, listedTypes: [PLACE] },
    ],
  ])('prints no repeated pairs setting for %s', (_label, prompt) => {
    renderCensusPrompt({ ...prompt, removeAfterConsideration: true });

    expect(screen.queryByText('Repeated pairs')).not.toBeInTheDocument();
  });

  it('prints the node type rule of each sort order', () => {
    renderCensusPrompt({
      createEdge: KNOWS,
      bucketSortOrder: [
        { id: 's1', property: '@type', order: [PLACE, PERSON] },
      ],
      binSortOrder: [
        { id: 's2', type: PERSON, property: CLOSE, direction: 'asc' },
        { id: 's3', property: '@type', order: [PERSON, PLACE] },
      ],
    });

    const [focalRule] = sortRules('Bucket sort order');
    expect(orderedItems(focalRule)).toEqual(['Place', 'Person']);
    const binRules = sortRules('Bin sort order');
    expect(binRules).toHaveLength(2);
    expect(binRules[0]).toHaveTextContent(
      'Personclose (attribute type: Boolean) (ascending)',
    );
    expect(orderedItems(binRules[1])).toEqual(['Person', 'Place']);
  });
});

describe('Protocol Summary prompt text', () => {
  it('prints the text as the first row of the prompt table', () => {
    renderPrompt([{ property: 'name', direction: 'asc' }]);

    const row = rowLabelled('Prompt');
    expect(row).toHaveTextContent('Who do you know?');
    expect(row.parentElement?.firstElementChild).toBe(row);
  });

  it('prints the text in a table when the prompt has no other settings', () => {
    renderPrompt(undefined);

    expect(rowLabelled('Prompt')).toHaveTextContent('Who do you know?');
  });
});

const renderDyadCensusPrompt = (
  createEdge: string,
  nodeTypes: readonly string[],
  stageType = 'DyadCensus',
) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SummaryContext.Provider
        value={{
          protocol: censusProtocol,
          protocolName: censusProtocol.name,
          index,
        }}
      >
        <Prompt
          text={{ en: 'Do these two know each other?' }}
          stageType={stageType}
          nodeTypes={nodeTypes}
          createEdge={createEdge}
        />
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

const PAIRS = 'Pairs that the participant is asked about';

const pairItems = () =>
  within(rowLabelled(PAIRS))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('Protocol Summary Dyad Census prompt', () => {
  it('prints each pair of node types once for an undirected edge type', () => {
    renderDyadCensusPrompt(KNOWS, [PERSON, PLACE]);

    expect(pairItems()).toEqual([
      'PersonPersonOne question about each pair',
      'PersonPlaceOne question about each pair',
      'PlacePlaceOne question about each pair',
    ]);
  });

  it('prints each pair of node types in both directions for a directed edge type', () => {
    renderDyadCensusPrompt(ADVICE, [PERSON]);

    expect(pairItems()).toEqual([
      'PersonPersonTwo questions about each pair, one for each direction',
    ]);
  });

  it('prints only the pairs and the direction that the allowed connections include', () => {
    renderDyadCensusPrompt(VISITS, [PLACE, PERSON]);

    expect(pairItems()).toEqual([
      'PersonPlaceOne question about each pair, about an edge from the node of type Person to the node of type Place',
    ]);
  });

  it('prints the pairs of a Tie-Strength Census prompt', () => {
    renderDyadCensusPrompt(ADVICE, [PERSON], 'TieStrengthCensus');

    expect(pairItems()).toEqual([
      'PersonPersonTwo questions about each pair, one for each direction',
    ]);
  });

  it.each([
    ['an edge type that connects no pair', VISITS, [PLACE], 'DyadCensus'],
    ['another stage type', KNOWS, [PERSON], 'OneToManyDyadCensus'],
  ])('prints no pairs for %s', (_label, edgeType, nodeTypes, stageType) => {
    renderDyadCensusPrompt(edgeType, nodeTypes, stageType);

    expect(screen.queryByText(PAIRS)).not.toBeInTheDocument();
  });

  it.each(['DyadCensus', 'TieStrengthCensus'])(
    'prints the node types of a %s prompt, including those in no pair that it asks about',
    (stageType) => {
      renderDyadCensusPrompt(VISITS, [PLACE], stageType);

      expect(rowLabelled('Node types')).toHaveTextContent('Place');
    },
  );

  it('prints no census node types on a One to Many Dyad Census prompt', () => {
    renderDyadCensusPrompt(KNOWS, [PERSON], 'OneToManyDyadCensus');

    expect(screen.queryByText('Node types')).not.toBeInTheDocument();
  });
});
