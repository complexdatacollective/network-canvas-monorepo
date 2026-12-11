import { describe, expect, it } from 'vitest';

import type { Codebook } from '../../schemas/9/schema.ts';
import { validateReferences } from '../validateEntityAttributeReferences.ts';

// Minimal fixture: Variable discriminated-union requires many optional fields
// (e.g. ordinal requires `options`); building a fully-valid Codebook inline is
// impractical so we cast through unknown once at the boundary.
const codebook = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        age: { name: 'age', type: 'number' },
        rank: { name: 'rank', type: 'ordinal' },
      },
    },
  },
} as unknown as Codebook;

describe('validateReferences', () => {
  it('reports a reference to a non-existent variable', () => {
    const issues = validateReferences(codebook, [
      {
        path: ['stages', 0, 'prompts', 0, 'variable'],
        variableId: 'MISSING',
        subject: { entity: 'node', type: 'person' },
      },
    ]);
    expect(issues).toEqual([
      {
        code: 'custom',
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
        path: ['stages', 0, 'prompts', 0, 'variable'],
      },
    ]);
  });

  it('reports a type-invalid reference when requireType excludes the variable type', () => {
    const issues = validateReferences(codebook, [
      {
        path: ['p'],
        variableId: 'age',
        subject: { entity: 'node', type: 'person' },
        requireType: ['ordinal'],
      },
    ]);
    expect(issues).toEqual([
      {
        code: 'custom',
        message:
          'This setting needs an ordinal attribute, but "age" is a number attribute.',
        path: ['p'],
      },
    ]);
  });

  it('accepts a present, type-valid reference', () => {
    const issues = validateReferences(codebook, [
      {
        path: ['p'],
        variableId: 'rank',
        subject: { entity: 'node', type: 'person' },
        requireType: ['ordinal'],
      },
    ]);
    expect(issues).toEqual([]);
  });

  it('does not treat a validation-like path outside variables as a variable validation reference', () => {
    const issues = validateReferences(codebook, [
      {
        path: ['stages', 0, 'notVariables', 'age', 'validation', 'sameAs'],
        variableId: 'rank',
        subject: { entity: 'node', type: 'person' },
      },
    ]);
    expect(issues).toEqual([]);
  });

  it('reports a type mismatch for a genuine variable validation reference path', () => {
    const path = [
      'codebook',
      'node',
      'person',
      'variables',
      'age',
      'validation',
      'sameAs',
    ];
    const issues = validateReferences(codebook, [
      {
        path,
        variableId: 'rank',
        subject: { entity: 'node', type: 'person' },
      },
    ]);
    expect(issues).toEqual([
      {
        code: 'custom',
        message:
          'The attribute "age" is compared with "rank", which is an ordinal attribute. An attribute can only be compared with another attribute of the same type.',
        path,
      },
    ]);
  });

  it('skips hits with no resolved subject', () => {
    const issues = validateReferences(codebook, [
      { path: ['f'], variableId: 'whatever', subject: undefined },
    ]);
    expect(issues).toEqual([]);
  });
});
