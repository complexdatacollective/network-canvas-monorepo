import { describe, expect, it } from 'vitest';

import {
  getSkipDestinationDependentStages,
  stagesBlockingMove,
} from '@codaco/protocol-builder-core/stages/stageGuards';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  fixtureProtocol,
  fixtureTypeId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import {
  deletionBlock,
  placesFor,
  withMoves,
  withoutSkipLogic,
} from '../places';
import { exampleProtocols } from './protocols';

const named = (name: string): CurrentProtocol => {
  const found = exampleProtocols.find(([known]) => known === name);
  if (found === undefined) throw new Error(`No protocol ${name}`);
  return found[1];
};

const transnational = named('transnational');
const ids = transnational.stages.map(({ id }) => id);
const source = transnational.stages.find(
  ({ skipLogic }) => skipLogic !== undefined,
);
const destination =
  source?.skipLogic?.destination?.type === 'stage'
    ? source.skipLogic.destination.stageId
    : '';

describe('placesFor', () => {
  it.each(exampleProtocols)(
    'agrees with the order rules in %s',
    (_, protocol) => {
      const { stages } = protocol;
      for (const [from, moved] of stages.entries()) {
        const places = placesFor(protocol, moved.id);
        expect(places).toHaveLength(stages.length + 1);
        for (const { beforeId, reason } of places) {
          const rest = stages.toSpliced(from, 1);
          const at =
            beforeId === moved.id
              ? from
              : beforeId === null
                ? rest.length
                : rest.findIndex(({ id }) => id === beforeId);
          const reordered = rest.toSpliced(at, 0, moved);
          const isAllowed =
            at !== from && stagesBlockingMove(stages, reordered).length === 0;
          expect(reason === null).toBe(isAllowed);
        }
      }
    },
  );

  it('says that a stage is already in a place', () => {
    const places = placesFor(transnational, ids[2] ?? '');

    expect(places.slice(2, 4).map(({ reason }) => reason)).toEqual([
      { kind: 'unchanged' },
      { kind: 'unchanged' },
    ]);
  });

  it('says that no stage can be after a finish stage', () => {
    expect(placesFor(transnational, ids[0] ?? '').at(-1)).toEqual({
      beforeId: null,
      reason: { kind: 'finishOrder' },
    });
  });

  it('names the stages when skip logic would lead back', () => {
    const [first, second, third, end] = transnational.stages;
    if (!first || !second || !third || !end || !source?.skipLogic) {
      throw new Error('The template has changed');
    }
    const protocol: CurrentProtocol = {
      ...transnational,
      stages: [
        Object.assign(structuredClone(first), {
          skipLogic: {
            ...source.skipLogic,
            destination: { type: 'stage', stageId: third.id },
          },
        }),
        second,
        third,
        ...transnational.stages.slice(3),
      ],
    };

    expect(placesFor(protocol, first.id)[3]).toEqual({
      beforeId: end.id,
      reason: {
        kind: 'skipOrder',
        source: first.id,
        destination: third.id,
      },
    });
  });
});

describe('deletionBlock', () => {
  it('keeps the destination of skip logic', () => {
    expect(
      getSkipDestinationDependentStages(transnational.stages, destination),
    ).toHaveLength(1);
    expect(deletionBlock(transnational, destination)).toEqual({
      kind: 'skipDestination',
      stageIds: [source?.id],
    });
  });

  it('keeps the last finish stage', () => {
    const protocol = named('careSupport');
    expect(deletionBlock(protocol, protocol.stages.at(-1)?.id ?? '')).toEqual({
      kind: 'lastFinish',
    });
  });

  it('keeps the pedigree that a Narrative Pedigree shows', () => {
    const protocol = fixtureProtocol();
    const narrative = protocol.stages.find(
      (stage) => stage.type === 'NarrativePedigree',
    );
    expect(deletionBlock(protocol, narrative?.sourceStageId ?? '')).toEqual({
      kind: 'pedigree',
      stageIds: [narrative?.id],
    });
  });

  it('allows any other stage', () => {
    expect(deletionBlock(transnational, ids[0] ?? '')).toBeNull();
  });
});

describe('withMoves', () => {
  const order = (protocol: CurrentProtocol) =>
    protocol.stages.map(({ id }) => id);
  const [first = '', second = '', third = '', ...rest] = ids;

  it('moves each stage in turn', () => {
    expect(
      order(
        withMoves(transnational, [
          { stageId: first, beforeId: third },
          { stageId: third, beforeId: second },
        ]),
      ),
    ).toEqual([third, second, first, ...rest]);
  });

  it('moves a stage to the end', () => {
    expect(
      order(withMoves(transnational, [{ stageId: first, beforeId: null }])),
    ).toEqual([second, third, ...rest, first]);
  });

  it('changes nothing when a stage of the move was deleted', () => {
    expect(
      withMoves(transnational, [
        { stageId: 'deleted', beforeId: first },
        { stageId: first, beforeId: 'deleted' },
      ]),
    ).toEqual(transnational);
  });
});

describe('withoutSkipLogic', () => {
  it('removes the skip logic of one stage and nothing else', () => {
    const sample = named('sample');
    const skipping = sample.stages.filter(({ skipLogic }) => skipLogic);
    const [one] = skipping;
    if (one === undefined) throw new Error('The sample has no skip logic');
    const changed = withoutSkipLogic(sample, one.id);
    expect(changed.stages.filter(({ skipLogic }) => skipLogic)).toEqual(
      skipping.slice(1),
    );
    const { skipLogic: _, ...expected } = one;
    expect(changed.stages.find(({ id }) => id === one.id)).toEqual(expected);
  });

  it('removes a function that only the skip logic compares', () => {
    const [ONLY_SKIP, ALSO_TEXT] = [testId('skip'), testId('text')];
    const protocol = fixtureProtocol();
    const stage = protocol.stages.find(({ type }) => type === 'Information');
    const nodeType = fixtureTypeId('node', 'person');
    if (stage?.type !== 'Information') throw new Error('No Information stage');
    const use = { function: 'numberOfNodes', nodeType } as const;
    const rule = (id: string) => ({
      id: testId(`rule ${id}`),
      type: 'function' as const,
      options: { function: id, operator: 'GREATER_THAN' as const, value: 2 },
    });
    const shown = dynamicValueNameFor({ kind: 'function', id: ALSO_TEXT });
    stage.functions = { [ONLY_SKIP]: use, [ALSO_TEXT]: use };
    stage.content = { 'en-US': `There are {${shown}}.` };
    stage.skipLogic = {
      action: 'SKIP',
      filter: { join: 'AND', rules: [rule(ONLY_SKIP), rule(ALSO_TEXT)] },
    };

    const changed = withoutSkipLogic(protocol, stage.id);

    expect(changed.stages.find(({ id }) => id === stage.id)).toMatchObject({
      functions: { [ALSO_TEXT]: use },
    });
    expect(JSON.stringify(changed)).not.toContain(ONLY_SKIP);
  });
});
