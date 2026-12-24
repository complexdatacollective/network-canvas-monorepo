import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import type { ProtocolBuilderProtocolContext } from '../../../protocol-context.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import CodebookSurface from '../CodebookSurface.tsx';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const AGE = testVariableId('age');
const CLOSENESS = testVariableId('closeness');
const CONSENT = testVariableId('consent');

const context: ProtocolBuilderProtocolContext = {
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        icon: 'add-a-person',
        shape: { default: 'circle' },
        variables: {
          [AGE]: {
            name: 'Age',
            type: 'number',
            component: 'Number',
          },
        },
      }),
    },
    edge: {
      [KNOWS]: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          [CLOSENESS]: {
            name: 'Closeness',
            type: 'number',
          },
        },
      },
    },
    ego: {
      variables: {
        [CONSENT]: { name: 'Consent', type: 'boolean' },
      },
    },
  },
  assets: {},
  orderedStages: [],
  issues: [
    {
      sectionId: 'codebook:node:missing',
      path: ['shape'],
      message: 'Required entity appearance is missing.',
    },
  ],
};

describe('CodebookSurface', () => {
  it('lists existing node, edge, and ego entities and reports omitted context', () => {
    render(<CodebookSurface context={context} />);

    expect(
      screen.getByRole('article', { name: 'Node type: Person' }),
    ).toBeVisible();
    expect(
      screen.getByRole('article', { name: 'Edge type: Knows' }),
    ).toBeVisible();
    expect(
      screen.getByRole('article', { name: 'Ego attributes' }),
    ).toBeVisible();
    expect(
      screen.getByRole('list', { name: 'Person attributes' }),
    ).toHaveTextContent('Age');
    expect(
      screen.getByRole('list', { name: 'Knows attributes' }),
    ).toHaveTextContent('Closeness');
    expect(
      screen.getByRole('list', { name: 'Ego attributes' }),
    ).toHaveTextContent('Consent');
    expect(
      screen.getByRole('list', { name: 'Codebook issues' }),
    ).toHaveTextContent(
      'codebook:node:missing: Required entity appearance is missing.',
    );
  });

  it('exposes entity and variable actions with complete accessible names', async () => {
    const user = userEvent.setup();
    const onCreateEntity = vi.fn();
    const onEditEntity = vi.fn();
    const onCreateVariable = vi.fn();
    const onEditVariable = vi.fn();
    render(
      <CodebookSurface
        context={context}
        onCreateEntity={onCreateEntity}
        onEditEntity={onEditEntity}
        onCreateVariable={onCreateVariable}
        onEditVariable={onEditVariable}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create node type' }));
    expect(onCreateEntity).toHaveBeenCalledWith('node');

    await user.click(
      screen.getByRole('button', { name: 'Edit Node type: Person' }),
    );
    expect(onEditEntity).toHaveBeenCalledWith({
      entity: 'node',
      type: PERSON,
    });

    await user.click(
      screen.getByRole('button', { name: 'Edit Ego attributes' }),
    );
    expect(onEditEntity).toHaveBeenCalledWith({ entity: 'ego' });

    await user.click(
      screen.getByRole('button', {
        name: 'Create attribute for Edge type: Knows',
      }),
    );
    expect(onCreateVariable).toHaveBeenCalledWith({
      entity: 'edge',
      type: KNOWS,
    });

    await user.click(
      screen.getByRole('button', {
        name: 'Edit attribute Consent for Ego attributes',
      }),
    );
    expect(onEditVariable).toHaveBeenCalledWith({ entity: 'ego' }, CONSENT);
  });

  it('offers creation for a missing ego section and names empty groups explicitly', async () => {
    const user = userEvent.setup();
    const onCreateEntity = vi.fn();
    render(
      <CodebookSurface
        context={{
          codebook: { node: {}, edge: {} },
          assets: {},
          orderedStages: [],
          issues: [],
        }}
        onCreateEntity={onCreateEntity}
      />,
    );

    expect(
      screen.getByText('No valid node types are available.'),
    ).toBeVisible();
    expect(
      screen.getByText('No valid edge types are available.'),
    ).toBeVisible();
    expect(
      screen.getByText('No valid ego definition is available.'),
    ).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Add ego attributes' }),
    );
    expect(onCreateEntity).toHaveBeenCalledWith('ego');
  });

  it('lists the dynamic attributes of each owner with what their values are, and a node type’s label on its own above the attributes', () => {
    const PLACE = testTypeId('place');
    render(
      <CodebookSurface
        context={{
          ...context,
          codebook: {
            node: {
              [PERSON]: nodeTypeFixture({
                name: 'Person',
                dynamicAttributes: {
                  [testId('dynamic-attribute/zest')]: {
                    name: 'Zest',
                    type: 'number',
                    value: { number: 3 },
                  },
                  [testId('dynamic-attribute/mood')]: {
                    name: 'Mood',
                    type: 'datetime',
                    value: { date: '2020-05-01' },
                  },
                },
              }),
              [PLACE]: {
                ...nodeTypeFixture({ name: 'Place' }),
                label: { en: 'Somewhere' },
              },
            },
            edge: {
              [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' },
            },
            ego: {
              dynamicAttributes: {
                [testId('dynamic-attribute/greeting')]: {
                  name: 'Greeting',
                  type: 'number',
                  value: { number: 1 },
                },
              },
            },
            interview: {
              dynamicAttributes: {
                [testId('dynamic-attribute/size')]: {
                  name: 'Size',
                  type: 'number',
                  value: { number: 2 },
                },
              },
            },
          },
        }}
      />,
    );

    const items = (name: string) =>
      within(screen.getByRole('list', { name }))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(items('Person dynamic attributes')).toEqual([
      'Mood (dynamic attribute, type: Date)May 1, 2020',
      'Zest (dynamic attribute, type: Number)3',
    ]);
    expect(items('Ego dynamic attributes')).toEqual([
      'Greeting (dynamic attribute, type: Number)1',
    ]);
    expect(items('Interview dynamic attributes')).toEqual([
      'Size (dynamic attribute, type: Number)2',
    ]);
    // A node or edge type with none has no list.
    for (const name of ['Place', 'Knows']) {
      expect(
        screen.queryByRole('list', { name: `${name} dynamic attributes` }),
      ).toBeNull();
    }
    for (const name of ['Person', 'Place']) {
      const card = screen.getByRole('article', { name: `Node type: ${name}` });
      const label = within(card).getByText('Text shown on the node');
      const attributes = within(card).getByRole('heading', {
        name: 'Attributes',
      });
      expect(
        label.compareDocumentPosition(attributes) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(screen.getAllByText('Text shown on the node')).toHaveLength(2);
  });

  it('shows the interview’s card also when it has no dynamic attributes', () => {
    render(<CodebookSurface context={context} />);
    const card = screen.getByRole('article', { name: 'Interview' });
    expect(card).toHaveTextContent(
      'Values about the whole interview, such as the number of people that the participant has named.',
    );
    expect(card).toHaveTextContent('No dynamic attributes are defined.');
    // It has no attributes of its own to list or create.
    expect(
      within(card).queryByRole('heading', { name: 'Attributes' }),
    ).toBeNull();
  });

  it('orders the participant, the node types, the edge types and the interview', () => {
    render(<CodebookSurface context={context} />);
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['Codebook', 'Ego', 'Node types', 'Edge types', 'Interview']);
  });

  it('opens the editor to the label or the dynamic attribute that a row names', async () => {
    const user = userEvent.setup();
    const onEditEntity = vi.fn();
    const MOOD = testId('dynamic-attribute/mood');
    const GREETING = testId('dynamic-attribute/greeting');
    const SIZE = testId('dynamic-attribute/size');
    render(
      <CodebookSurface
        context={{
          ...context,
          codebook: {
            ...context.codebook,
            node: {
              [PERSON]: nodeTypeFixture({
                name: 'Person',
                dynamicAttributes: {
                  [MOOD]: {
                    name: 'Mood',
                    type: 'number',
                    value: { number: 1 },
                  },
                },
              }),
            },
            ego: {
              dynamicAttributes: {
                [GREETING]: {
                  name: 'Greeting',
                  type: 'number',
                  value: { number: 1 },
                },
              },
            },
            interview: {
              dynamicAttributes: {
                [SIZE]: { name: 'Size', type: 'number', value: { number: 2 } },
              },
            },
          },
        }}
        onEditEntity={onEditEntity}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: 'Edit the label of Person' }),
    );
    expect(onEditEntity).toHaveBeenLastCalledWith(
      { entity: 'node', type: PERSON },
      'label',
    );

    await user.click(
      // The whole summary is in its name, however much of it is visible.
      screen.getByRole('button', {
        name: /^Edit Mood ?\(dynamic attribute, type: Number\) 1$/,
      }),
    );
    expect(onEditEntity).toHaveBeenLastCalledWith(
      { entity: 'node', type: PERSON },
      MOOD,
    );

    await user.click(screen.getByRole('button', { name: /^Edit Greeting/ }));
    expect(onEditEntity).toHaveBeenLastCalledWith({ entity: 'ego' }, GREETING);

    await user.click(screen.getByRole('button', { name: /^Edit Size/ }));
    expect(onEditEntity).toHaveBeenLastCalledWith(
      { entity: 'interview' },
      SIZE,
    );
  });
});
