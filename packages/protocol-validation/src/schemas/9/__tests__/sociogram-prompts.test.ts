import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId } from '../../../__tests__/testIds.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

// The base protocol, whose second stage is a Sociogram of people, with a
// boolean attribute on people, and its Sociogram's settings changed by
// `sociogram`.
const issuesOf = (sociogram: Record<string, unknown>) => {
  const base = createBaseProtocol();
  const [nameGenerator, stage] = base.stages;
  const protocol = {
    ...base,
    codebook: {
      ...base.codebook,
      node: {
        ...base.codebook.node,
        person: {
          ...base.codebook.node.person,
          variables: {
            ...base.codebook.node.person.variables,
            trusted: { name: 'Trusted', type: 'boolean' },
          },
        },
      },
    },
    stages: [nameGenerator, { ...stage, ...sociogram }],
  };
  return parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol)));
};

const prompt = (fields: Record<string, unknown>) => ({
  prompts: [
    {
      id: testId('prompt'),
      text: localized('Who do you trust?'),
      ...fields,
    },
  ],
});

const entry = (type: string, variable: string) => ({
  id: testId(`highlight-${type}`),
  type,
  variable,
});

const neitherMessage =
  'The edges setting of a prompt must create edges or list at least one edge type to display. To create and display no edges, remove the edges setting.';

describe('Sociogram prompts', () => {
  it('accepts prompts that only position, highlight or connect nodes', () => {
    expect(
      issuesOf({
        prompts: [
          {
            id: testId('position'),
            text: localized('Place people'),
          },
          {
            id: testId('display'),
            text: localized('Place people near the people they know'),
            edges: { display: ['knows'] },
          },
          {
            id: testId('highlight'),
            text: localized('Tap the people you trust'),
            highlight: [entry('person', 'trusted')],
            edges: { display: ['knows'] },
          },
          {
            id: testId('connect'),
            text: localized('Link people who know each other'),
            edges: { create: 'knows', display: ['knows'] },
          },
        ],
      }),
    ).toEqual([]);
  });

  it('rejects a prompt that both highlights and connects nodes', () => {
    expect(
      issuesOf(
        prompt({
          highlight: [entry('person', 'trusted')],
          edges: { create: 'knows' },
        }),
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.highlight',
        code: 'custom',
        message:
          'A prompt can let participants highlight nodes or connect them, but not both.',
      },
    ]);
  });

  it('accepts a prompt that highlights nodes and displays edges', () => {
    expect(
      issuesOf(
        prompt({
          highlight: [entry('person', 'trusted')],
          edges: { display: ['knows'] },
        }),
      ),
    ).toEqual([]);
  });

  it('rejects a highlight without entries', () => {
    expect(issuesOf(prompt({ highlight: [] }))).toEqual([
      { path: 'stages.1.prompts.0.highlight', code: 'too_small' },
    ]);
  });

  it('rejects an edges setting that neither creates nor displays edges', () => {
    for (const fields of [{}, { highlight: [entry('person', 'trusted')] }]) {
      for (const edges of [{}, { display: [] }]) {
        expect(issuesOf(prompt({ ...fields, edges }))).toEqual([
          {
            path: 'stages.1.prompts.0.edges.display',
            code: 'custom',
            message: neitherMessage,
          },
        ]);
      }
    }
  });

  it('accepts an edges setting that creates edges and displays none', () => {
    expect(issuesOf(prompt({ edges: { create: 'knows' } }))).toEqual([]);
    expect(
      issuesOf(prompt({ edges: { create: 'knows', display: [] } })),
    ).toEqual([]);
  });

  it('accepts allowPositioning false on a prompt that highlights nodes', () => {
    expect(
      issuesOf(
        prompt({
          allowPositioning: false,
          highlight: [entry('person', 'trusted')],
        }),
      ),
    ).toEqual([]);
  });

  it('accepts allowPositioning false on a prompt that connects nodes', () => {
    expect(
      issuesOf(prompt({ allowPositioning: false, edges: { create: 'knows' } })),
    ).toEqual([]);
  });

  it('rejects allowPositioning false on a prompt that neither highlights nor connects nodes', () => {
    for (const fields of [{}, { edges: { display: ['knows'] } }]) {
      expect(issuesOf(prompt({ ...fields, allowPositioning: false }))).toEqual([
        {
          path: 'stages.1.prompts.0.allowPositioning',
          code: 'custom',
          message:
            'A prompt that does not let participants position nodes must let them highlight nodes or connect them.',
        },
      ]);
    }
  });

  it('accepts allowPositioning true or absent on any prompt', () => {
    for (const fields of [
      {},
      { highlight: [entry('person', 'trusted')] },
      { edges: { create: 'knows' } },
    ]) {
      expect(issuesOf(prompt(fields))).toEqual([]);
      expect(issuesOf(prompt({ ...fields, allowPositioning: true }))).toEqual(
        [],
      );
    }
  });

  it('rejects a task field', () => {
    expect(issuesOf(prompt({ task: 'layout' }))).toEqual([
      {
        path: 'stages.1.prompts.0',
        code: 'unrecognized_keys',
        keys: ['task'],
      },
    ]);
  });

  it('rejects a highlight entry for a type not on the stage', () => {
    expect(
      issuesOf(
        prompt({
          highlight: [entry('colleague', 'colleagueName')],
        }),
      ),
    ).toContainEqual({
      path: 'stages.1.prompts.0.highlight.0.type',
      code: 'custom',
      message:
        'A highlight entry is about node type "Colleague", which this stage does not show.',
    });
  });

  it('rejects two highlight entries for one type', () => {
    expect(
      issuesOf(
        prompt({
          highlight: [
            entry('person', 'trusted'),
            { ...entry('person', 'trusted'), id: testId('second') },
          ],
        }),
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.highlight.1.type',
        code: 'custom',
        message: 'A prompt highlights node type "Person" more than once.',
      },
    ]);
  });

  it('rejects a non-boolean highlight variable', () => {
    const issues = issuesOf(prompt({ highlight: [entry('person', 'age')] }));
    expect(issues.map(({ path }) => path)).toEqual([
      'stages.1.prompts.0.highlight.0.variable',
    ]);
  });

  it('rejects allowRepositioning on a Sociogram', () => {
    expect(issuesOf({ behaviours: { allowRepositioning: true } })).toEqual([
      {
        path: 'stages.1.behaviours',
        code: 'unrecognized_keys',
        keys: ['allowRepositioning'],
      },
    ]);
  });
});
