import { describe, expect, it } from 'vitest';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import {
  getFamilyPedigreeDependentStages,
  isLastAnonymisationStage,
  isLastFinishStage,
  stagesBlockingMove,
} from '../stageGuards.ts';

const { stages } = developmentProtocol();
const finish = stages.at(-1);
const pedigree = stages.find(({ type }) => type === 'FamilyPedigree');
if (!finish || !pedigree) throw new Error('Not the stages expected');

describe('stagesBlockingMove', () => {
  it('allows the order the stages are in', () => {
    expect(stagesBlockingMove(stages, stages)).toEqual([]);
  });

  it('names each stage that would follow a finish stage', () => {
    const reordered = [...stages.slice(0, -2), finish, ...stages.slice(-2, -1)];
    expect(stagesBlockingMove(stages, reordered)).toEqual([stages.at(-2)?.id]);
  });
});

describe('isLastFinishStage', () => {
  it('is true only of a finish stage that is the only one', () => {
    expect(isLastFinishStage(stages, finish.id)).toBe(true);
    expect(isLastFinishStage(stages, pedigree.id)).toBe(false);
    expect(
      isLastFinishStage([...stages, { ...finish, id: pedigree.id }], finish.id),
    ).toBe(false);
  });
});

describe('isLastAnonymisationStage', () => {
  it('is true only of an Anonymisation stage that is the only one', () => {
    const anonymisation = stages.find(({ type }) => type === 'Anonymisation');
    if (!anonymisation) throw new Error('No Anonymisation stage');
    expect(isLastAnonymisationStage(stages, anonymisation.id)).toBe(true);
    expect(isLastAnonymisationStage(stages, finish.id)).toBe(false);
    expect(
      isLastAnonymisationStage(
        [...stages, { ...anonymisation, id: finish.id }],
        anonymisation.id,
      ),
    ).toBe(false);
  });
});

describe('getFamilyPedigreeDependentStages', () => {
  it('finds the stage that describes the people of the pedigree', () => {
    expect(
      getFamilyPedigreeDependentStages(stages, pedigree.id).map(
        ({ type }) => type,
      ),
    ).toEqual(['NarrativePedigree']);
  });
});
