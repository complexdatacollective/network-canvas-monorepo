import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId } from '../../../__tests__/testIds.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import {
  NODE_TYPE_SORT_KEY,
  NOMINATION_ORDER_SORT_KEY,
} from '../filters/sort.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

type Fields = Record<string, unknown>;

// The base protocol, whose second stage is a Sociogram, showing people and
// colleagues, each with a boolean attribute (venues are not shown), with the Sociogram's prompts and
// the `knows` edge type's settings given.
const issuesOf = (prompts: Fields[], knows: Fields = {}) => {
  const base = createBaseProtocol();
  const [nameGenerator, stage] = base.stages;
  const protocol = {
    ...base,
    codebook: {
      ...base.codebook,
      node: {
        person: {
          ...base.codebook.node.person,
          variables: {
            ...base.codebook.node.person.variables,
            trusted: { name: 'Trusted', type: 'boolean' },
          },
        },
        colleague: {
          ...base.codebook.node.colleague,
          variables: {
            ...base.codebook.node.colleague.variables,
            mentor: { name: 'Mentor', type: 'boolean' },
          },
        },
        venue: {
          ...base.codebook.node.colleague,
          name: 'Venue',
          variables: {},
        },
      },
      edge: {
        ...base.codebook.edge,
        knows: { ...base.codebook.edge.knows, ...knows },
      },
    },
    stages: [
      nameGenerator,
      {
        ...stage,
        subject: { entity: 'node', types: ['person', 'colleague'] },
        prompts: prompts.map((fields, index) => ({
          id: testId(`prompt ${index}`),
          text: localized(`Prompt ${index}`),
          ...fields,
        })),
      },
    ],
  };
  return parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol)));
};

const highlightEntry = (type: string, variable: string) => ({
  id: testId(`highlight ${type}`),
  type,
  variable,
});

const sortRule = (type: string, property: string) => ({
  id: testId(`sort ${type} ${property}`),
  type,
  property,
  direction: 'asc',
});

const nodeTypeRule = (order: string[], name = 'node type') => ({
  id: testId(`sort ${name}`),
  property: NODE_TYPE_SORT_KEY,
  order,
});

describe('a Sociogram showing several node types', () => {
  it('accepts a prompt of each kind about both types', () => {
    expect(
      issuesOf([
        {
          sortOrder: [
            nodeTypeRule(['colleague', 'person']),
            sortRule('colleague', 'colleagueName'),
            {
              id: testId('sort colleague department order'),
              type: 'colleague',
              property: 'department',
              order: ['Research', 'Sales'],
            },
            {
              id: testId('sort nomination'),
              property: NOMINATION_ORDER_SORT_KEY,
              direction: 'desc',
            },
          ],
        },
        {
          highlight: [
            highlightEntry('person', 'trusted'),
            highlightEntry('colleague', 'mentor'),
          ],
        },
        { edges: { create: 'knows' } },
      ]),
    ).toEqual([]);
  });

  it('rejects an unknown variable on every per-type row of a two-type Sociogram', () => {
    const entries = [
      highlightEntry('person', 'no-such-person-variable'),
      highlightEntry('colleague', 'no-such-colleague-variable'),
    ];
    const paths = issuesOf([{ highlight: entries }]).map(({ path }) => path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'stages.1.prompts.0.highlight.0.variable',
        'stages.1.prompts.0.highlight.1.variable',
      ]),
    );
    // Each row is judged against its own type: a variable of the other type
    // is unknown there too.
    const crossed = issuesOf([
      {
        highlight: [
          highlightEntry('person', 'mentor'),
          highlightEntry('colleague', 'trusted'),
        ],
      },
    ]).map(({ path }) => path);
    expect(crossed).toEqual(
      expect.arrayContaining([
        'stages.1.prompts.0.highlight.0.variable',
        'stages.1.prompts.0.highlight.1.variable',
      ]),
    );
  });

  it('rejects a sort rule about a codebook type the stage does not show', () => {
    expect(
      issuesOf([{ sortOrder: [sortRule('venue', 'name')] }]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.0.type',
      code: 'custom',
      message:
        'A sort rule is about node type "Venue", which this stage does not show.',
    });
  });

  it('rejects a node type rule that lists a type the stage does not show', () => {
    expect(
      issuesOf([{ sortOrder: [nodeTypeRule(['person', 'venue'])] }]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.0.order.1',
      code: 'custom',
      message:
        'A sort rule lists node type "Venue", which this stage does not show.',
    });
    // A node type rule need not list every type the stage shows.
    expect(issuesOf([{ sortOrder: [nodeTypeRule(['person'])] }])).toEqual([]);
  });

  it('rejects a sort rule that lists a value twice', () => {
    expect(
      issuesOf([
        { sortOrder: [nodeTypeRule(['person', 'colleague', 'person'])] },
      ]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.0.order.2',
      code: 'custom',
      message: 'A sort rule lists node type "Person" more than once.',
    });
    expect(
      issuesOf([
        {
          sortOrder: [
            {
              id: testId('sort department order'),
              type: 'colleague',
              property: 'department',
              order: ['Sales', 1, 'Sales'],
            },
          ],
        },
      ]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.0.order.2',
      code: 'custom',
      message: 'A sort rule lists "Sales" more than once.',
    });
  });

  it('rejects a second node type rule', () => {
    expect(
      issuesOf([
        {
          sortOrder: [
            nodeTypeRule(['person']),
            nodeTypeRule(['colleague'], 'second node type'),
          ],
        },
      ]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.1',
      code: 'custom',
      message: 'A sort order can sort by node type only once.',
    });
  });

  it('rejects a rule by nomination order or by node type that names a node type', () => {
    expect(
      issuesOf([
        { sortOrder: [sortRule('person', NOMINATION_ORDER_SORT_KEY)] },
      ]),
    ).toContainEqual({
      path: 'stages.1.prompts.0.sortOrder.0.type',
      code: 'custom',
      message:
        'A sort rule by nomination order or by node type applies to every node, so it cannot name a node type.',
    });
    expect(
      issuesOf([
        {
          sortOrder: [
            {
              id: testId('sort nomination'),
              property: NOMINATION_ORDER_SORT_KEY,
              order: ['person'],
            },
          ],
        },
      ]).map(({ path }) => path),
    ).toContain('stages.1.prompts.0.sortOrder.0');
  });

  it('rejects a prompt whose created edge type allows no pair among the stage types', () => {
    const connect = [{ edges: { create: 'knows' } }];
    const issue = {
      path: 'stages.1.prompts.0.edges.create',
      code: 'custom',
      message:
        'Edge type "Knows" allows no connection between the node types this stage shows.',
    };
    expect(
      issuesOf(connect, {
        endpointRules: [{ sourceType: 'person', targetType: 'venue' }],
        directed: true,
      }),
    ).toContainEqual(issue);
    expect(
      issuesOf(connect, {
        directed: true,
        endpointRules: [{ sourceType: 'colleague', targetType: 'person' }],
      }),
    ).not.toContainEqual(issue);
  });
});
