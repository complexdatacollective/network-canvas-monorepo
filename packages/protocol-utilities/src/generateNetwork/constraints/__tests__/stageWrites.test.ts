import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Stage,
} from '@codaco/protocol-validation';

import { testId } from '../../../__tests__/testId.ts';
import { nodeWriteLineages, protocolWrites } from '../stageWrites.ts';

const sociogram: Extract<Stage, { type: 'Sociogram' }> = {
  id: testId('stageWrites/stage-soc'),
  label: { 'en-US': 'Sociogram' },
  type: 'Sociogram',
  subject: { entity: 'node', types: ['person', 'place'] },
  layout: 'layout-map',
  background: { concentricCircles: 3 },
  prompts: [
    {
      id: testId('stageWrites/prompt-highlight'),
      text: { 'en-US': 'Who and where matters most?' },
      highlight: [
        {
          id: testId('stageWrites/highlight-person'),
          type: 'person',
          variable: asEntityAttributeReference('close'),
        },
        {
          id: testId('stageWrites/highlight-place'),
          type: 'place',
          variable: asEntityAttributeReference('favourite'),
        },
      ],
    },
  ],
};

describe('protocolWrites', () => {
  it('records each highlight variable of a Sociogram showing two node types under its own type', () => {
    const writes = protocolWrites([sociogram]);

    expect(writes?.node.get('person')).toEqual(new Set(['close']));
    expect(writes?.node.get('place')).toEqual(new Set(['favourite']));
  });
});

describe('nodeWriteLineages', () => {
  const nameGenerator = (
    id: string,
    prompts: readonly { id: string; gives?: string }[],
    panels: readonly { dataSource: string }[] = [],
  ) =>
    ({
      id: testId(`stageWrites/${id}`),
      label: { 'en-US': id },
      type: 'NameGeneratorQuickAdd',
      subject: { entity: 'node', types: ['person'] },
      quickAdd: asEntityAttributeReference('name'),
      prompts: prompts.map((prompt) => ({
        id: testId(`stageWrites/${prompt.id}`),
        text: { 'en-US': 'Who?' },
        ...(prompt.gives !== undefined && {
          additionalAttributes: [
            {
              id: testId(`stageWrites/${prompt.id}-gives`),
              variable: asEntityAttributeReference(prompt.gives),
              value: true,
            },
          ],
        }),
      })),
      panels: panels.map((panel, index) => ({
        id: testId(`stageWrites/${id}-panel-${index}`),
        title: { 'en-US': 'People' },
        ...panel,
      })),
    }) as unknown as Stage;

  const givenOn = (lineage: {
    steps: readonly { given: ReadonlySet<string> }[];
  }) => lineage.steps.map((step) => [...step.given].toSorted());

  it('gives the prompts’ values of a panel that lists the network to the people whom an earlier stage added', () => {
    const lineages = nodeWriteLineages([
      nameGenerator('first', [{ id: 'first-prompt' }]),
      nameGenerator(
        'panel',
        [{ id: 'panel-prompt', gives: 'met' }],
        [{ dataSource: 'existing' }],
      ),
    ]);

    const [first] = lineages.get('person') ?? [];
    expect(first?.stageIndex).toBe(0);
    expect(givenOn(first!)).toEqual([[], ['met']]);
  });

  it('gives the values of each later prompt of the stage to the people whom an earlier prompt added', () => {
    const lineages = nodeWriteLineages([
      nameGenerator(
        'panel',
        [
          { id: 'one', gives: 'one' },
          { id: 'two', gives: 'two' },
          { id: 'three', gives: 'three' },
        ],
        [{ dataSource: 'existing' }],
      ),
    ]);

    expect((lineages.get('person') ?? []).map(givenOn)).toEqual([
      [['one'], ['three', 'two']],
      [['two'], ['three']],
      [['three']],
    ]);
  });

  it('gives nothing more where the stage has no panel that lists the network', () => {
    const lineages = nodeWriteLineages([
      nameGenerator('first', [{ id: 'first-prompt' }]),
      nameGenerator('later', [
        { id: 'one', gives: 'one' },
        { id: 'two', gives: 'two' },
      ]),
    ]);

    expect((lineages.get('person') ?? []).map(givenOn)).toEqual([
      [[]],
      [['one']],
      [['two']],
    ]);
  });
});
