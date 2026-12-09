import { render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../../__tests__/testIds';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import CensusPairCard from '../Pair';

const NAME = testVariableId('name');

// Isolate the pair's accessible name from decryption and graphical nodes;
// the names returned here are literal participant data, as in the live hook.
vi.mock('../../interfaces/Anonymisation/useNodeLabel', () => ({
  useNodeLabel: (node: NcNode | undefined) =>
    node?.[entityAttributesProperty][NAME],
}));
vi.mock('../ConnectedNode', () => ({ default: () => null }));

// jsdom has no ResizeObserver, which the card measures the stage with.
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

const person = (id: string, name?: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: name === undefined ? {} : { [NAME]: name },
  type: testTypeId('person'),
});

// The pair's name is read only by screen readers, and screen reader text
// stays in English whatever language the interview shows.
describe('pair accessibility language', () => {
  it('names the pair in English, keeping both literal names', () => {
    const first = person('a', 'Ana');
    const second = person('b', 'Irene <literal>');
    const before = structuredClone([first, second]);
    render(
      <InterviewI18nProvider>
        <fieldset aria-labelledby="pair-name">
          <CensusPairCard
            index={0}
            direction={null}
            hasEdge={null}
            fromNode={first}
            toNode={second}
            edgeColor="edge-color-seq-1"
            labelId="pair-name"
          >
            {null}
          </CensusPairCard>
        </fieldset>
      </InterviewI18nProvider>,
    );
    expect(
      screen.getByRole('group', { name: 'Ana and Irene <literal>' }),
    ).toBeInTheDocument();
    expect([first, second]).toEqual(before);
  });

  it('names nodes without a name by their place in the pair', () => {
    render(
      <InterviewI18nProvider>
        <fieldset aria-labelledby="pair-name">
          <CensusPairCard
            index={0}
            direction={null}
            hasEdge={null}
            fromNode={person('a')}
            toNode={person('b')}
            edgeColor="edge-color-seq-1"
            labelId="pair-name"
          >
            {null}
          </CensusPairCard>
        </fieldset>
      </InterviewI18nProvider>,
    );
    expect(
      screen.getByRole('group', { name: 'First item and second item' }),
    ).toBeInTheDocument();
  });

  it('names nodes whose Labels come out blank by their place in the pair', () => {
    render(
      <InterviewI18nProvider>
        <fieldset aria-labelledby="pair-name">
          <CensusPairCard
            index={0}
            direction={null}
            hasEdge={null}
            fromNode={person('a', '')}
            toNode={person('b', '')}
            edgeColor="edge-color-seq-1"
            labelId="pair-name"
          >
            {null}
          </CensusPairCard>
        </fieldset>
      </InterviewI18nProvider>,
    );
    expect(
      screen.getByRole('group', { name: 'First item and second item' }),
    ).toBeInTheDocument();
  });
});
