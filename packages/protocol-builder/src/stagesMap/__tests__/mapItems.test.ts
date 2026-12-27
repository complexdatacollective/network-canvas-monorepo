import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol, SkipLogic } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  isOtherwise,
  type MapItem,
  mapItems,
  stagesOf,
  targetOf,
} from '../mapItems.ts';
import { exampleProtocols } from './protocols.ts';

const filter: SkipLogic['filter'] = { rules: [] };

const information = (id: string, skipLogic?: SkipLogic) => ({
  id: testId(id),
  type: 'Information' as const,
  label: id,
  content: { en: id },
  ...(skipLogic && { skipLogic }),
});
const finish = (id: string) => ({
  id: testId(id),
  type: 'FinishSession' as const,
  label: '',
  outcome: 'ineligible' as const,
  mode: 'automatic' as const,
  finishedContent: { en: id },
});

const skipLinksOf = (stages: CurrentProtocol['stages'], name: string) =>
  mapItems({ stages, codebook: {} }).find(
    ({ id }) => id === `skip:${testId(name)}`,
  )?.links;

describe('mapItems', () => {
  it('puts a decision before a stage with skip logic', () => {
    const items = mapItems({
      codebook: {},
      stages: [
        information('first'),
        information('second', { action: 'SKIP', filter }),
        finish('end'),
      ],
    });

    expect(items.map(({ kind, id }) => [kind, id])).toEqual([
      ['stage', testId('first')],
      ['decision', `skip:${testId('second')}`],
      ['stage', testId('second')],
      ['stage', testId('end')],
    ]);
    expect(items[1]).toMatchObject({ guards: testId('second') });
    expect(items[3]).toMatchObject({ finish: 'ineligible', links: [] });
  });

  it('says which stages have a filter', () => {
    const narrative = {
      type: 'Narrative' as const,
      label: 'Map',
      subject: { entity: 'node' as const, types: [] },
      background: {},
    };
    const preset = { id: testId('preset'), label: { en: 'All' } };
    const stages = [
      information('page'),
      {
        id: testId('census'),
        type: 'DyadCensus',
        label: 'Census',
        subject: { entity: 'node', type: testTypeId('person') },
        prompts: [],
        filter,
      },
      { ...narrative, id: testId('all'), presets: [preset] },
      {
        ...narrative,
        id: testId('some'),
        presets: [preset, { ...preset, id: testId('other'), filter }],
      },
    ] as unknown as CurrentProtocol['stages'];

    expect(
      stagesOf(mapItems({ stages, codebook: {} })).map(
        ({ hasFilter }) => hasFilter,
      ),
    ).toEqual([false, true, false, true]);
  });

  it('gives a stage the colors of its own types and its background', () => {
    const person = testTypeId('person');
    const [stage] = stagesOf(
      mapItems({
        codebook: {
          node: { [person]: nodeTypeFixture({ color: 'node-color-seq-4' }) },
        },
        stages: [
          {
            id: testId('map'),
            type: 'Sociogram',
            label: 'Map',
            subject: { entity: 'node', types: [person] },
            layout: testVariableId('layout'),
            background: { image: testId('picture') },
            prompts: [
              {
                id: testId('prompt'),
                text: { en: 'Place them' },
              },
            ],
          },
        ],
      }),
    );

    expect(stage?.picture).toMatchObject({
      colors: { node: ['node-color-seq-4'] },
      background: { assetId: testId('picture') },
    });
  });

  it('links a match past the stage for SKIP, and to it for SHOW', () => {
    const stages = (action: SkipLogic['action']) => [
      information('asked', { action, filter }),
      information('after'),
      finish('end'),
    ];

    expect(skipLinksOf(stages('SKIP'), 'asked')).toEqual([
      { to: testId('after'), when: filter },
      { to: 'next' },
    ]);
    expect(skipLinksOf(stages('SHOW'), 'asked')).toEqual([
      { to: testId('after') },
      { to: 'next', when: filter },
    ]);
  });

  it('leads to the destination, and first to its own skip logic', () => {
    const destination = { type: 'stage' as const, stageId: testId('target') };
    const stages = [
      information('source', { action: 'SKIP', filter, destination }),
      information('between'),
      information('target', { action: 'SKIP', filter }),
      finish('end'),
    ];

    expect(skipLinksOf(stages, 'source')?.[0]?.to).toBe(
      `skip:${testId('target')}`,
    );
  });

  it('leads to the first finish stage for the end of the interview', () => {
    const destination = { type: 'finish' as const };
    const stages = [
      information('source', { action: 'SKIP', filter, destination }),
      information('between'),
      finish('end'),
      finish('other end'),
    ];

    expect(skipLinksOf(stages, 'source')?.[0]?.to).toBe(testId('end'));
  });

  it.each(['missing', 'before', 'source'])(
    'leads to the next stage when the destination is %s',
    (stageId) => {
      const stages = [
        information('before'),
        information('source', {
          action: 'SKIP',
          filter,
          destination: { type: 'stage', stageId: testId(stageId) },
        }),
        information('after'),
        finish('end'),
      ];

      expect(skipLinksOf(stages, 'source')?.[0]?.to).toBe(testId('after'));
    },
  );

  it('leads to the end when nothing comes after the stage', () => {
    const stages = [information('only', { action: 'SKIP', filter })];

    expect(skipLinksOf(stages, 'only')?.[0]?.to).toBe('end');
  });

  it.each(exampleProtocols)(
    'keeps every stage of %s in order',
    (_, protocol) => {
      expect(stagesOf(mapItems(protocol)).map(({ id }) => id)).toEqual(
        protocol.stages.map(({ id }) => id),
      );
    },
  );
});

describe('targetOf', () => {
  const stage = (id: string): MapItem => ({
    kind: 'stage',
    id,
    type: 'Information',
    label: id,
    picture: { colors: {}, background: 'circles' },
    hasFilter: false,
    links: [{ to: 'next' }],
  });
  const items = [stage('one'), stage('two'), stage('three')];

  it('finds the next item or the item with the id', () => {
    expect(targetOf(items, 0, { to: 'next' })?.id).toBe('two');
    expect(targetOf(items, 0, { to: 'three' })?.id).toBe('three');
  });

  it('finds nothing after the last item', () => {
    expect(targetOf(items, 2, { to: 'next' })).toBeUndefined();
    expect(targetOf(items, 0, { to: 'end' })).toBeUndefined();
  });
});

describe('isOtherwise', () => {
  it('is the last outcome of a decision point', () => {
    const links = [{ to: 'end', name: 'Under 18' }, { to: 'next' }] as const;
    const decision = {
      kind: 'decision',
      id: 'eligibility',
      label: 'Eligibility check',
      links,
    } as const;

    expect(links.map((link) => isOtherwise(decision, link))).toEqual([
      false,
      true,
    ]);
  });
});
