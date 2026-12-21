import { describe, expect, it } from 'vitest';

import type { Codebook } from '@codaco/protocol-validation';

import { edgeEndNodeTypes } from '../edgeEndNodeTypes.ts';

const KNOWS = 'knows';
const OTHER = 'other';

/** A stage subject in schema 9's shape: a list of node types. */
const subject = (...types: string[]) => ({ entity: 'node', types });

/** An undirected edge type with no endpoint rules: any types may be joined. */
const UNDIRECTED: Codebook = {
  edge: { [KNOWS]: { name: 'knows' }, [OTHER]: { name: 'other' } },
};

describe('edgeEndNodeTypes', () => {
  it('lists the node types of every stage that creates the edge type, with those stages in order', () => {
    const stages = [
      {
        id: 'sociogram',
        type: 'Sociogram',
        subject: subject('person', 'pet'),
        prompts: [
          { edges: { display: [KNOWS] } },
          { edges: { create: KNOWS } },
        ],
      },
      {
        id: 'dyad',
        type: 'DyadCensus',
        prompts: [{ createEdge: KNOWS, nodeTypes: ['family'] }],
      },
      {
        id: 'tie strength',
        type: 'TieStrengthCensus',
        prompts: [{ createEdge: KNOWS, nodeTypes: ['person'] }],
      },
      {
        id: 'one to many',
        type: 'OneToManyDyadCensus',
        prompts: [
          { createEdge: KNOWS, focalTypes: ['place'], listedTypes: ['place'] },
        ],
      },
      {
        id: 'composer',
        type: 'NetworkComposer',
        nodes: [{ subject: { entity: 'node', type: 'pet' } }],
        edges: [{ subject: { entity: 'edge', type: KNOWS } }],
      },
      {
        id: 'pedigree',
        type: 'FamilyPedigree',
        subject: subject('relative'),
        edgeConfiguration: { type: KNOWS, kindAttribute: 'kind' },
      },
    ];

    expect(edgeEndNodeTypes(stages, KNOWS, 'first', UNDIRECTED)).toEqual([
      { nodeType: 'person', stages: ['sociogram', 'tie strength'] },
      { nodeType: 'pet', stages: ['sociogram', 'composer'] },
      { nodeType: 'family', stages: ['dyad'] },
      { nodeType: 'place', stages: ['one to many'] },
      { nodeType: 'relative', stages: ['pedigree'] },
    ]);
  });

  it('lists only the types that the rules of a directed edge type allow at the chosen end', () => {
    const codebook: Codebook = {
      edge: {
        [KNOWS]: {
          name: 'visits',
          directed: true,
          endpointRules: [{ sourceType: 'person', targetType: 'clinic' }],
        },
      },
    };
    const stages = [
      {
        id: 'sociogram',
        type: 'Sociogram',
        subject: subject('person', 'clinic'),
        prompts: [{ edges: { create: KNOWS } }],
      },
      {
        // The clinics take turns as the focal node, at the target end.
        id: 'one to many',
        type: 'OneToManyDyadCensus',
        prompts: [
          {
            createEdge: KNOWS,
            focalTypes: ['clinic'],
            listedTypes: ['person'],
            focalRole: 'target',
          },
        ],
      },
    ];

    expect(edgeEndNodeTypes(stages, KNOWS, 'first', codebook)).toEqual([
      { nodeType: 'person', stages: ['sociogram', 'one to many'] },
    ]);
    expect(edgeEndNodeTypes(stages, KNOWS, 'second', codebook)).toEqual([
      { nodeType: 'clinic', stages: ['sociogram', 'one to many'] },
    ]);
  });

  it('lists both types of an undirected edge type at either end, as its rules allow', () => {
    const codebook: Codebook = {
      edge: {
        [KNOWS]: {
          name: 'knows',
          endpointRules: [{ sourceType: 'person', targetType: 'clinic' }],
        },
      },
    };
    const stages = [
      {
        id: 'sociogram',
        type: 'Sociogram',
        subject: subject('person', 'clinic', 'pet'),
        prompts: [{ edges: { create: KNOWS } }],
      },
    ];

    for (const end of ['first', 'second'] as const) {
      expect(edgeEndNodeTypes(stages, KNOWS, end, codebook)).toEqual([
        { nodeType: 'person', stages: ['sociogram'] },
        { nodeType: 'clinic', stages: ['sociogram'] },
      ]);
    }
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
        prompts: [{ createEdge: OTHER, nodeTypes: ['person'] }],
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

    expect(edgeEndNodeTypes(stages, KNOWS, 'first', UNDIRECTED)).toEqual([]);
  });
});
