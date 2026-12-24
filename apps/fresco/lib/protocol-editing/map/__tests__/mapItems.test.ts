import { describe, expect, it } from 'vitest';

import type { CurrentProtocol, SkipLogic } from '@codaco/protocol-validation';

import { mapItems, stagesOf } from '../mapItems';
import { exampleProtocols } from './protocols';

const filter: SkipLogic['filter'] = { rules: [] };

const information = (id: string, skipLogic?: SkipLogic) => ({
  id,
  type: 'Information' as const,
  label: id,
  title: id,
  items: [],
  ...(skipLogic && { skipLogic }),
});
const finish = (id: string) => ({
  id,
  type: 'FinishSession' as const,
  label: '',
  outcome: 'ineligible' as const,
  mode: 'automatic' as const,
});

const linksOf = (stages: CurrentProtocol['stages'], id: string) =>
  mapItems({ stages }).find((item) => item.id === id)?.links;

describe('mapItems', () => {
  it('puts a decision before a stage with skip logic', () => {
    const items = mapItems({
      stages: [
        information('first'),
        information('second', { action: 'SKIP', filter }),
        finish('end'),
      ],
    });

    expect(items.map(({ kind, id }) => [kind, id])).toEqual([
      ['stage', 'first'],
      ['decision', 'skip:second'],
      ['stage', 'second'],
      ['stage', 'end'],
    ]);
    expect(items[1]).toMatchObject({ guards: 'second' });
    expect(items[3]).toMatchObject({ finish: 'ineligible', links: [] });
  });

  it('links a match past the stage for SKIP, and to it for SHOW', () => {
    const stages = (action: SkipLogic['action']) => [
      information('asked', { action, filter }),
      information('after'),
      finish('end'),
    ];

    expect(linksOf(stages('SKIP'), 'skip:asked')).toEqual([
      { to: 'after', when: filter },
      { to: 'next' },
    ]);
    expect(linksOf(stages('SHOW'), 'skip:asked')).toEqual([
      { to: 'after' },
      { to: 'next', when: filter },
    ]);
  });

  it('leads to the destination, and first to its own skip logic', () => {
    const destination = { type: 'stage' as const, stageId: 'target' };
    const stages = [
      information('source', { action: 'SKIP', filter, destination }),
      information('between'),
      information('target', { action: 'SKIP', filter }),
      finish('end'),
    ];

    expect(linksOf(stages, 'skip:source')?.[0]?.to).toBe('skip:target');
  });

  it('leads to the first finish stage for the end of the interview', () => {
    const destination = { type: 'finish' as const };
    const stages = [
      information('source', { action: 'SKIP', filter, destination }),
      information('between'),
      finish('end'),
      finish('other end'),
    ];

    expect(linksOf(stages, 'skip:source')?.[0]?.to).toBe('end');
  });

  it.each(['missing', 'before', 'source'])(
    'leads to the next stage when the destination is %s',
    (stageId) => {
      const stages = [
        information('before'),
        information('source', {
          action: 'SKIP',
          filter,
          destination: { type: 'stage', stageId },
        }),
        information('after'),
        finish('end'),
      ];

      expect(linksOf(stages, 'skip:source')?.[0]?.to).toBe('after');
    },
  );

  it('leads to the end when nothing comes after the stage', () => {
    const stages = [information('only', { action: 'SKIP', filter })];

    expect(linksOf(stages, 'skip:only')?.[0]?.to).toBe('end');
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
