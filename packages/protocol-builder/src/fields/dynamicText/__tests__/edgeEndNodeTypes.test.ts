import { describe, expect, it } from 'vitest';

import { edgeEndNodeTypes } from '../edgeEndNodeTypes.ts';

const KNOWS = 'knows';
const OTHER = 'other';

const subject = (type: string) => ({ entity: 'node', type });

describe('edgeEndNodeTypes', () => {
  it('lists the node types of every stage that creates the edge type, with those stages in order', () => {
    const stages = [
      {
        id: 'sociogram',
        type: 'Sociogram',
        subject: subject('person'),
        prompts: [
          { edges: { display: [KNOWS] } },
          { edges: { create: KNOWS } },
        ],
      },
      {
        id: 'dyad',
        type: 'DyadCensus',
        subject: subject('family'),
        prompts: [{ createEdge: KNOWS }],
      },
      {
        id: 'tie strength',
        type: 'TieStrengthCensus',
        subject: subject('person'),
        prompts: [{ createEdge: KNOWS }],
      },
      {
        id: 'one to many',
        type: 'OneToManyDyadCensus',
        subject: subject('place'),
        prompts: [{ createEdge: KNOWS }],
      },
      {
        id: 'composer',
        type: 'NetworkComposer',
        subject: subject('pet'),
        edges: [{ subject: { entity: 'edge', type: KNOWS } }],
      },
      {
        id: 'pedigree',
        type: 'FamilyPedigree',
        subject: subject('relative'),
        edgeConfiguration: { type: KNOWS, kindAttribute: 'kind' },
      },
    ];

    expect(edgeEndNodeTypes(stages, KNOWS)).toEqual([
      { nodeType: 'person', stages: ['sociogram', 'tie strength'] },
      { nodeType: 'family', stages: ['dyad'] },
      { nodeType: 'place', stages: ['one to many'] },
      { nodeType: 'pet', stages: ['composer'] },
      { nodeType: 'relative', stages: ['pedigree'] },
    ]);
  });

  it('leaves out stages that only show the edge type, create another, or create none', () => {
    const stages = [
      {
        id: 'shows',
        type: 'Sociogram',
        subject: subject('person'),
        prompts: [{ edges: { display: [KNOWS] } }],
      },
      {
        id: 'other',
        type: 'DyadCensus',
        subject: subject('person'),
        prompts: [{ createEdge: OTHER }],
      },
      {
        id: 'other pedigree',
        type: 'FamilyPedigree',
        subject: subject('relative'),
        edgeConfiguration: { type: OTHER },
      },
      {
        id: 'form',
        type: 'AlterEdgeForm',
        subject: { entity: 'edge', type: KNOWS },
      },
    ];

    expect(edgeEndNodeTypes(stages, KNOWS)).toEqual([]);
  });
});
