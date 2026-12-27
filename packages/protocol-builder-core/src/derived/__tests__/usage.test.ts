import { describe, expect, it } from 'vitest';

import type { Codebook } from '@codaco/protocol-validation';

import { getAllVariablesByUUID } from '../usage.ts';
import indexesProtocol from './indexesProtocol.json' with { type: 'json' };

describe('getAllVariablesByUUID()', () => {
  it('returns all variables by UUID', () => {
    const result = getAllVariablesByUUID(
      indexesProtocol.codebook as unknown as Codebook,
    );

    expect(result).toMatchSnapshot();
  });

  it('handles missing codebook', () => {
    const result = getAllVariablesByUUID(undefined as unknown as Codebook);

    expect(result).toMatchSnapshot();
  });

  it('handles missing nodeTypes', () => {
    const result = getAllVariablesByUUID({
      edge: {},
      ego: {},
    } as unknown as Codebook);

    expect(result).toMatchSnapshot();
  });

  it('handles missing edgeTypes', () => {
    const result = getAllVariablesByUUID({
      node: {},
      ego: {},
    } as unknown as Codebook);

    expect(result).toMatchSnapshot();
  });

  it('handles missing ego', () => {
    const result = getAllVariablesByUUID({
      node: {},
      edge: {},
    } as unknown as Codebook);

    expect(result).toMatchSnapshot();
  });

  it('handles missing variables', () => {
    const result = getAllVariablesByUUID({
      node: {
        foo: {},
      },
      edge: {
        bar: {},
      },
      ego: {},
    } as unknown as Codebook);

    expect(result).toMatchSnapshot();
  });
});
