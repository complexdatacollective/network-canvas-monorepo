import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '../apply.ts';
import { planEdgeTypeDirection } from '../edge-type-direction.ts';
import { sectionId } from '../taxonomy.ts';

const EDGE = 'b8f1c3c0-6c1b-4a51-9d0a-0f6f2c7b1a01';
const PERSON = 'b8f1c3c0-6c1b-4a51-9d0a-0f6f2c7b1a02';
const RELATIVE = 'b8f1c3c0-6c1b-4a51-9d0a-0f6f2c7b1a03';
const CLOSENESS = 'b8f1c3c0-6c1b-4a51-9d0a-0f6f2c7b1a04';
const ORDER = sectionId({ kind: 'stageOrder' });
const stageOrder: SectionDoc = { stages: ['census', 'pedigree'] };
const EDGE_SECTION = sectionId({ kind: 'codebookEdge', typeId: EDGE });
const CENSUS = sectionId({ kind: 'stage', stageId: 'census' });
const PEDIGREE = sectionId({ kind: 'stage', stageId: 'pedigree' });

const KNOWS: SectionDoc = {
  name: 'knows',
  color: 'edge-color-seq-1',
  directed: true,
  endpointRules: [
    { sourceType: PERSON, targetType: RELATIVE },
    { sourceType: RELATIVE, targetType: PERSON },
  ],
  variables: { [CLOSENESS]: { name: 'closeness', type: 'number' } },
};

const census: SectionDoc = {
  id: 'census',
  type: 'OneToManyDyadCensus',
  prompts: [
    { id: 'one', createEdge: EDGE, focalRole: 'target' },
    { id: 'two', createEdge: 'another', focalRole: 'source' },
  ],
};

const pedigree: SectionDoc = {
  id: 'pedigree',
  type: 'FamilyPedigree',
  edgeConfiguration: { type: EDGE },
};

describe('planning a change of an edge type’s direction', () => {
  it('makes the type undirected with its rules merged and the focal roles of its prompts removed', () => {
    const plan = planEdgeTypeDirection(
      { [EDGE_SECTION]: KNOWS, [CENSUS]: census, [ORDER]: stageOrder },
      { edgeTypeId: EDGE, directed: false },
    );

    expect(plan).toEqual({
      status: 'ok',
      writes: [
        [
          EDGE_SECTION,
          {
            name: 'knows',
            color: 'edge-color-seq-1',
            endpointRules: [{ sourceType: PERSON, targetType: RELATIVE }],
            variables: KNOWS.variables,
          },
        ],
        [
          CENSUS,
          {
            ...census,
            prompts: [
              { id: 'one', createEdge: EDGE },
              { id: 'two', createEdge: 'another', focalRole: 'source' },
            ],
          },
        ],
      ],
    });
  });

  it('refuses to make the type of a Family Pedigree directed, naming where the pedigree uses it', () => {
    const { directed: _directed, ...undirected } = KNOWS;
    expect(
      planEdgeTypeDirection(
        {
          [EDGE_SECTION]: undirected,
          [PEDIGREE]: pedigree,
          [ORDER]: stageOrder,
        },
        { edgeTypeId: EDGE, directed: true },
      ),
    ).toEqual({
      status: 'referenced',
      remaining: [{ sectionId: PEDIGREE, path: ['edgeConfiguration', 'type'] }],
    });
  });

  it('lets the type of a Family Pedigree be made undirected', () => {
    expect(
      planEdgeTypeDirection(
        { [EDGE_SECTION]: KNOWS, [PEDIGREE]: pedigree, [ORDER]: stageOrder },
        { edgeTypeId: EDGE, directed: false },
      ).status,
    ).toBe('ok');
  });

  it('refuses properties the edge type section cannot hold', () => {
    const plan = planEdgeTypeDirection(
      { [EDGE_SECTION]: KNOWS },
      {
        edgeTypeId: EDGE,
        directed: true,
        properties: { ...KNOWS, name: 42 },
      },
    );
    expect(plan.status).toBe('invalidShape');
  });

  it('writes the properties with the change, keeping the stored attributes', () => {
    const plan = planEdgeTypeDirection(
      { [EDGE_SECTION]: KNOWS },
      {
        edgeTypeId: EDGE,
        directed: true,
        properties: {
          name: 'Acquainted',
          color: 'edge-color-seq-2',
          variables: {},
        },
      },
    );
    expect(plan).toEqual({
      status: 'ok',
      writes: [
        [
          EDGE_SECTION,
          {
            name: 'Acquainted',
            color: 'edge-color-seq-2',
            variables: KNOWS.variables,
            directed: true,
          },
        ],
      ],
    });
  });

  it('is not found for a type the codebook does not have', () => {
    expect(
      planEdgeTypeDirection({}, { edgeTypeId: EDGE, directed: true }),
    ).toEqual({ status: 'notFound', sectionId: EDGE_SECTION });
  });
});
