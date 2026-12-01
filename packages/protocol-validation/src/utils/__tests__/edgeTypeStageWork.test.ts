import { describe, expect, it } from 'vitest';

import { testId, testTypeId, withTestIds } from '../../__tests__/testIds.ts';
import { completeProtocol } from '../../schemas/9/__tests__/complete-localized-protocol.ts';
import { ProtocolSchemaV9 } from '../../schemas/9/schema.ts';
import { collapseUndirectedEndpointRules } from '../edgeTypeRules.ts';
import {
  findStagesWithoutEligibleWork,
  findStagesWithUnworkableFocalTypes,
} from '../edgeTypeStageWork.ts';

const protocol = ProtocolSchemaV9.parse(withTestIds(completeProtocol()));
const knows = testTypeId('knows');
const family = testTypeId('family');
const person = testTypeId('person');
const relative = testTypeId('relative');

const withEdgeRules = (
  edgeType: string,
  endpointRules: { sourceType: string; targetType: string }[],
) => ({
  ...protocol.codebook,
  edge: {
    ...protocol.codebook.edge,
    [edgeType]: { ...protocol.codebook.edge?.[edgeType], endpointRules },
  },
});

const stageIds = (stages: readonly { id: string }[]) =>
  stages.map(({ id }) => id);
const ids = (...labels: string[]) => labels.map((label) => testId(label));

describe('findStagesWithoutEligibleWork', () => {
  it('finds no stage while the edge type allows every pair', () => {
    expect(
      findStagesWithoutEligibleWork(protocol, knows, protocol.codebook),
    ).toEqual([]);
    expect(
      findStagesWithoutEligibleWork(protocol, family, protocol.codebook),
    ).toEqual([]);
  });

  it('finds each stage that creates the edge type among node types the rules leave out', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: relative, targetType: relative },
    ]);
    expect(
      stageIds(findStagesWithoutEligibleWork(protocol, knows, codebook)),
    ).toEqual(
      ids('sociogram', 'composer', 'dyadCensus', 'tieStrength', 'oneToMany'),
    );
  });

  it('finds no stage while the rules allow the stage node types', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: person, targetType: person },
    ]);
    expect(findStagesWithoutEligibleWork(protocol, knows, codebook)).toEqual(
      [],
    );
  });

  it('finds a Family Pedigree whose node type the rules do not allow at both ends', () => {
    const codebook = withEdgeRules(family, [
      { sourceType: person, targetType: relative },
    ]);
    expect(
      stageIds(findStagesWithoutEligibleWork(protocol, family, codebook)),
    ).toEqual(ids('familyPedigree'));
  });
});

describe('findStagesWithUnworkableFocalTypes', () => {
  const oneToMany = protocol.stages.find(
    (stage) => stage.type === 'OneToManyDyadCensus',
  );
  if (oneToMany === undefined) throw new Error('No One-to-Many stage.');
  const [prompt] = oneToMany.prompts;
  if (prompt === undefined) throw new Error('No One-to-Many prompt.');
  const withPrompt = (fields: {
    focalTypes?: string[];
    focalRole?: 'target';
  }) => ({
    stages: [
      {
        ...oneToMany,
        subject: { entity: 'node' as const, types: [person, relative] },
        prompts: [{ ...prompt, ...fields }],
      },
    ],
  });
  const directedWith = (
    endpointRules: { sourceType: string; targetType: string }[],
  ) => {
    const codebook = withEdgeRules(knows, endpointRules);
    return {
      ...codebook,
      edge: {
        ...codebook.edge,
        [knows]: { ...codebook.edge[knows], directed: true as const },
      },
    };
  };

  it('finds a stage whose focal type has nothing to be asked about', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: person, targetType: person },
    ]);
    expect(
      stageIds(
        findStagesWithUnworkableFocalTypes(withPrompt({}), knows, codebook),
      ),
    ).toEqual(ids('oneToMany'));
    expect(
      findStagesWithUnworkableFocalTypes(
        withPrompt({ focalTypes: [person] }),
        knows,
        codebook,
      ),
    ).toEqual([]);
  });

  it('finds a stage whose focal role no longer works for a focal type', () => {
    const codebook = directedWith([
      { sourceType: relative, targetType: person },
    ]);
    expect(
      stageIds(
        findStagesWithUnworkableFocalTypes(
          withPrompt({ focalTypes: [relative] }),
          knows,
          codebook,
        ),
      ),
    ).toEqual([]);
    expect(
      stageIds(
        findStagesWithUnworkableFocalTypes(
          withPrompt({ focalTypes: [relative], focalRole: 'target' }),
          knows,
          codebook,
        ),
      ),
    ).toEqual(ids('oneToMany'));
  });

  it('leaves a prompt whose edge type allows no pair to the other check', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: 'org', targetType: 'org' },
    ]);
    expect(
      findStagesWithUnworkableFocalTypes(withPrompt({}), knows, codebook),
    ).toEqual([]);
  });
});

describe('collapseUndirectedEndpointRules', () => {
  it('keeps the first of the rules that name the same pair of node types', () => {
    expect(
      collapseUndirectedEndpointRules([
        { sourceType: person, targetType: 'org' },
        { sourceType: person, targetType: person },
        { sourceType: 'org', targetType: person },
      ]),
    ).toEqual([
      { sourceType: person, targetType: 'org' },
      { sourceType: person, targetType: person },
    ]);
  });
});
