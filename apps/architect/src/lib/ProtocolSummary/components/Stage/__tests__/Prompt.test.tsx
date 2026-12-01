import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import SummaryContext from '../../SummaryContext';
import Prompt from '../Prompt';

const renderPrompt = (sortOrder: unknown) =>
  render(<Prompt text={{ en: 'Who do you know?' }} sortOrder={sortOrder} />);

describe('Protocol Summary prompt sort order', () => {
  it('prints each sort rule of the prompt', () => {
    renderPrompt([
      { property: '*', direction: 'desc' },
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

const protocol: CurrentProtocol = {
  schemaVersion: 9,
  name: 'Sociogram protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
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
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: { [VISITED]: { name: 'visited', type: 'boolean' } },
      },
    },
  },
  assetManifest: {},
  stages: [],
};

const index = [
  { id: CLOSE, name: 'close', type: 'boolean', stages: [] },
  { id: KIN, name: 'kin', type: 'categorical', stages: [] },
  { id: VISITED, name: 'visited', type: 'boolean', stages: [] },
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
        <Prompt text={{ en: 'Place everyone' }} {...prompt} />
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
        { id: 's4', property: '*', direction: 'desc' },
      ],
    });

    const rules = sortRules('Sort by property');
    expect(rules).toHaveLength(4);
    expect(rules[0]).toHaveTextContent('Personclose (ascending)');
    expect(rules[1]).toHaveTextContent(/^Node type \(in this order\)/);
    expect(orderedItems(rules[1])).toEqual(['Place', 'Person']);
    expect(rules[2]).toHaveTextContent('Placevisited (descending)');
    expect(rules[3]).toHaveTextContent('Order of nomination (descending)');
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
    expect(rule).toHaveTextContent(/^Personkin \(in this order\)/);
    // A value that is not one of the attribute's options prints as it is
    // stored.
    expect(orderedItems(rule)).toEqual(['Friend', 'neighbour', 'Family']);
  });
});

describe('Protocol Summary sort rules on a bin stage', () => {
  it('prints an order of values for a rule that names no node type', () => {
    renderInSummary({
      stageType: 'CategoricalBin',
      bucketSortOrder: [{ id: 's1', property: KIN, order: ['family'] }],
    });

    const [rule] = sortRules('Bucket sort order');
    expect(rule).toHaveTextContent(/^kin \(in this order\)/);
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
          stageNodeTypes={[PERSON]}
          {...prompt}
        />
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

describe('Protocol Summary One to Many Dyad Census prompt', () => {
  it.each([
    [undefined, 'From the focal node to the listed nodes'],
    ['target', 'From the listed nodes to the focal node'],
  ])(
    'prints the direction of a directed prompt with focal role %s',
    (focalRole, label) => {
      renderCensusPrompt({ createEdge: ADVICE, focalRole });

      expect(rowLabelled('Edges created on this prompt')).toHaveTextContent(
        label,
      );
    },
  );

  it('prints no direction for an undirected prompt', () => {
    renderCensusPrompt({ createEdge: KNOWS });

    expect(
      screen.queryByText('Edges created on this prompt'),
    ).not.toBeInTheDocument();
  });

  it('prints no direction where each focal node type can be at one end only', () => {
    renderCensusPrompt({
      createEdge: VISITS,
      stageNodeTypes: [PERSON, PLACE],
      focalTypes: [PERSON, PLACE],
      focalRole: 'target',
    });

    expect(
      screen.queryByText('Edges created on this prompt'),
    ).not.toBeInTheDocument();
  });

  it.each([
    [undefined, 'Keep them in the list'],
    [true, 'Remove them from the list'],
  ])(
    'prints the removal setting %s of a prompt whose turns ask about the same edges',
    (removeAfterConsideration, label) => {
      renderCensusPrompt({ createEdge: KNOWS, removeAfterConsideration });

      expect(
        rowLabelled('Nodes that have already been the focal node'),
      ).toHaveTextContent(label);
    },
  );

  it('prints the removal setting where focal node types are at opposite ends of a directed edge', () => {
    renderCensusPrompt({
      createEdge: VISITS,
      stageNodeTypes: [PERSON, PLACE],
      focalTypes: [PERSON, PLACE],
      removeAfterConsideration: true,
    });

    expect(
      rowLabelled('Nodes that have already been the focal node'),
    ).toHaveTextContent('Remove them from the list');
  });

  it('prints no removal setting where every turn asks about different edges', () => {
    renderCensusPrompt({ createEdge: ADVICE, removeAfterConsideration: true });

    expect(
      screen.queryByText('Nodes that have already been the focal node'),
    ).not.toBeInTheDocument();
  });

  it('prints the focal node types of a prompt that names them', () => {
    renderCensusPrompt({ createEdge: KNOWS, focalTypes: [PLACE] });

    const row = rowLabelled('Focal node types');
    expect(row).toHaveTextContent('Place');
    expect(row).not.toHaveTextContent('Person');
  });

  it('prints no focal node types for a prompt that does not name them', () => {
    renderCensusPrompt({ createEdge: KNOWS });

    expect(screen.queryByText('Focal node types')).not.toBeInTheDocument();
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
    expect(binRules[0]).toHaveTextContent('Personclose (ascending)');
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
