import { describe, expect, it } from 'vitest';

import { testId, testTypeId, withTestIds } from '../../__tests__/testIds.ts';
import { completeProtocol } from '../../schemas/9/__tests__/complete-localized-protocol.ts';
import { ProtocolSchemaV9 } from '../../schemas/9/schema.ts';
import { collapseUndirectedEndpointRules } from '../edgeTypeRules.ts';
import {
  findStagesWithoutEligibleWork,
  findUnworkableOneToManyTypes,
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

  it('judges each census prompt by its own node types', () => {
    const dyadCensus = protocol.stages.find(
      (stage) => stage.type === 'DyadCensus',
    );
    if (dyadCensus === undefined) throw new Error('No Dyad Census stage.');
    const [prompt] = dyadCensus.prompts;
    if (prompt === undefined) throw new Error('No Dyad Census prompt.');
    const withNodeTypes = (...nodeTypes: string[][]) => ({
      stages: [
        {
          ...dyadCensus,
          prompts: nodeTypes.map((types, index) => ({
            ...prompt,
            id: testId(`dyad prompt ${index}`),
            nodeTypes: types,
          })),
        },
      ],
    });
    const codebook = withEdgeRules(knows, [
      { sourceType: person, targetType: relative },
    ]);
    expect(
      findStagesWithoutEligibleWork(
        withNodeTypes([person, relative]),
        knows,
        codebook,
      ),
    ).toEqual([]);
    expect(
      stageIds(
        findStagesWithoutEligibleWork(
          withNodeTypes([person, relative], [person]),
          knows,
          codebook,
        ),
      ),
    ).toEqual(ids('dyadCensus'));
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

describe('findUnworkableOneToManyTypes', () => {
  const oneToMany = protocol.stages.find(
    (stage) => stage.type === 'OneToManyDyadCensus',
  );
  if (oneToMany === undefined) throw new Error('No One-to-Many stage.');
  const [prompt] = oneToMany.prompts;
  if (prompt === undefined) throw new Error('No One-to-Many prompt.');
  const promptId = (index: number) =>
    index === 0 ? prompt.id : testId(`prompt ${index}`);
  const both = [person, relative];
  const withPrompts = (
    ...fields: {
      focalTypes?: string[];
      listedTypes?: string[];
      focalRole?: 'target';
    }[]
  ) => ({
    stages: [
      {
        ...oneToMany,
        prompts: fields.map((field, index) => ({
          ...prompt,
          id: promptId(index),
          focalTypes: both,
          listedTypes: both,
          ...field,
        })),
      },
    ],
  });
  const found = (result: ReturnType<typeof findUnworkableOneToManyTypes>) =>
    result.map((hit) => [hit.stage.id, hit.promptId, hit.side, hit.nodeType]);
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

  it('finds each focal and listed type that has nothing at the other end, by prompt', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: person, targetType: person },
    ]);
    expect(
      found(
        findUnworkableOneToManyTypes(
          withPrompts(
            {},
            { focalTypes: [person], listedTypes: [person] },
            { focalTypes: [relative, person], listedTypes: [person] },
            // No pair at all, which is findStagesWithoutEligibleWork's.
            { focalTypes: [relative], listedTypes: [person] },
          ),
          knows,
          codebook,
        ),
      ),
    ).toEqual([
      [testId('oneToMany'), promptId(0), 'focal', relative],
      [testId('oneToMany'), promptId(0), 'listed', relative],
      [testId('oneToMany'), promptId(2), 'focal', relative],
    ]);
  });

  it("judges every focal type in the prompt's role on a directed type", () => {
    const codebook = directedWith([
      { sourceType: relative, targetType: person },
    ]);
    expect(
      findUnworkableOneToManyTypes(
        withPrompts(
          { focalTypes: [relative], listedTypes: [person] },
          {
            focalTypes: [person],
            listedTypes: [relative],
            focalRole: 'target',
          },
        ),
        knows,
        codebook,
      ),
    ).toEqual([]);
    expect(
      found(
        findUnworkableOneToManyTypes(
          withPrompts({
            focalTypes: [relative, person],
            listedTypes: [person],
          }),
          knows,
          codebook,
        ),
      ),
    ).toEqual([[testId('oneToMany'), promptId(0), 'focal', person]]);
  });

  it('leaves a prompt whose edge type allows no pair to the other check', () => {
    const codebook = withEdgeRules(knows, [
      { sourceType: 'org', targetType: 'org' },
    ]);
    expect(
      findUnworkableOneToManyTypes(withPrompts({}), knows, codebook),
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
