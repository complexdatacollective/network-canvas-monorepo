import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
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
        variables: { [CLOSE]: { name: 'close', type: 'boolean' } },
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

describe('Protocol Summary sort rules on a stage with several node types', () => {
  it('prints the node type of each sort rule and the order of the types', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SummaryContext.Provider
          value={{ protocol, protocolName: protocol.name, index }}
        >
          <Prompt
            text={{ en: 'Place everyone' }}
            sortOrder={[
              { id: 's1', type: PERSON, property: CLOSE, direction: 'asc' },
              { id: 's2', type: PLACE, property: VISITED, direction: 'desc' },
            ]}
            nodeTypeOrder={[PLACE, PERSON]}
          />
        </SummaryContext.Provider>
      </QueryClientProvider>,
    );

    const rules = within(rowLabelled('Sort by property')).getAllByRole(
      'listitem',
    );
    expect(rules).toHaveLength(2);
    expect(rules[0]).toHaveTextContent('Person');
    expect(rules[0]).toHaveTextContent('close');
    expect(rules[1]).toHaveTextContent('Place');
    expect(rules[1]).toHaveTextContent('visited');

    const order = within(rowLabelled('Order of node types')).getAllByRole(
      'listitem',
    );
    expect(order.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Place'),
      expect.stringContaining('Person'),
    ]);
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

const censusProtocol: CurrentProtocol = {
  ...protocol,
  codebook: {
    ...protocol.codebook,
    edge: {
      [ADVICE]: { name: 'advice', color: 'edge-color-seq-1', directed: true },
      [KNOWS]: { name: 'knows', color: 'edge-color-seq-2' },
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
          {...prompt}
        />
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

describe('Protocol Summary One to Many Dyad Census prompt', () => {
  it.each([
    [undefined, 'From the focal node to each selected node'],
    ['target', 'From each selected node to the focal node'],
  ])(
    'prints the direction of a directed prompt with focal role %s',
    (focalRole, label) => {
      renderCensusPrompt({ createEdge: ADVICE, focalRole });

      expect(rowLabelled('Direction of each edge')).toHaveTextContent(label);
    },
  );

  it('prints no direction for an undirected prompt', () => {
    renderCensusPrompt({ createEdge: KNOWS });

    expect(
      screen.queryByText('Direction of each edge'),
    ).not.toBeInTheDocument();
  });

  it('prints each order of node types', () => {
    renderCensusPrompt({
      createEdge: KNOWS,
      bucketNodeTypeOrder: [PLACE, PERSON],
      binNodeTypeOrder: [PERSON, PLACE],
    });

    const names = (label: string) =>
      within(rowLabelled(label))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(names('Order of node types for focal nodes')).toEqual([
      expect.stringContaining('Place'),
      expect.stringContaining('Person'),
    ]);
    expect(names('Order of node types in the bin')).toEqual([
      expect.stringContaining('Person'),
      expect.stringContaining('Place'),
    ]);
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
