import { describe, expect, it } from 'vitest';

import {
  chooseInterfacePath,
  newStagePath,
  parseSource,
  protocolHomePath,
  protocolPath,
  reviewPath,
  skipLogicPath,
  upgradePath,
} from '../paths';

describe('parseSource', () => {
  it.each(['draft', 'v1', 'v12'])('accepts %s', (value) => {
    expect(parseSource(value)).toBe(value);
  });

  it.each(['v0', 'v01', 'v-1', 'V1', '', 'v', 'v1.5', 'v1 ', 'Draft'])(
    'refuses "%s"',
    (value) => {
      expect(parseSource(value)).toBeNull();
    },
  );
});

describe('protocolPath', () => {
  it.each([
    [{ page: 'overview' }, 'overview'],
    [{ page: 'stages' }, 'stages'],
    [{ page: 'stages', stageId: 'a&b' }, 'stages?stage=a%26b'],
    [{ page: 'stage', stageId: 'a/b #1' }, 'stages/a%2Fb%20%231'],
    [{ page: 'newStage', type: 'Sociogram' }, 'stages/new?type=Sociogram'],
    [
      { page: 'newStage', type: 'Sociogram', position: 0 },
      'stages/new?type=Sociogram&at=0',
    ],
    [{ page: 'codebook' }, 'codebook'],
    [
      { page: 'codebook', link: { entity: 'node', type: 'a', attribute: 'b' } },
      'codebook?entity=node&type=a&attribute=b',
    ],
    [{ page: 'resources', resourceId: 'r1' }, 'resources?resource=r1'],
    [{ page: 'languages' }, 'languages'],
    [
      { page: 'translations', missing: { kind: 'all' } },
      'languages?table=open',
    ],
    [
      {
        page: 'translations',
        missing: { kind: 'language', locale: 'fr' },
        focusedLocale: 'es',
      },
      'languages?table=open&missing=fr&language=es',
    ],
    [
      { page: 'translations', missing: { kind: 'any' } },
      'languages?table=open&missing=any',
    ],
    [{ page: 'summary' }, 'summary'],
    [{ page: 'details' }, 'details'],
    [{ page: 'details', part: 'name' }, 'details#name'],
  ] as const)('gives the address of %o', (place, expected) => {
    expect(protocolPath('lineage', 'v2', place)).toBe(
      `/dashboard/protocols/lineage/v2/${expected}`,
    );
  });

  it('encodes the id of the protocol', () => {
    expect(protocolPath('a/b?c', 'draft', { page: 'stages' })).toBe(
      '/dashboard/protocols/a%2Fb%3Fc/draft/stages',
    );
  });
});

describe('newStagePath', () => {
  it('leads to a new stage of the draft', () => {
    expect(newStagePath('lineage', { type: 'Sociogram', at: 3 })).toBe(
      '/dashboard/protocols/lineage/draft/stages/new?type=Sociogram&at=3',
    );
  });
});

describe('chooseInterfacePath', () => {
  it('leads to the choice of an interface for a position', () => {
    expect(chooseInterfacePath('lineage', 3)).toBe(
      '/dashboard/protocols/lineage/draft/stages/new?at=3',
    );
  });
});

describe('skipLogicPath', () => {
  it('leads to the skip logic in the editor of the stage', () => {
    expect(skipLogicPath('lineage', 'v2', 'stage')).toBe(
      '/dashboard/protocols/lineage/v2/stages/stage#skip-logic',
    );
  });
});

describe('protocolHomePath', () => {
  it('leads to the protocol, with an encoded id', () => {
    expect(protocolHomePath('a/b')).toBe('/dashboard/protocols/a%2Fb');
  });
});

describe('upgradePath', () => {
  it('leads to the version, with the question about the upgrade', () => {
    expect(upgradePath('lineage', 2)).toBe(
      '/dashboard/protocols/lineage/v2/stages?dialog=upgrade',
    );
  });
});

describe('reviewPath', () => {
  it('leads to the review of the draft or a version', () => {
    expect(reviewPath('a/b', 'v2')).toBe(
      '/dashboard/protocols/a%2Fb/v2/review',
    );
  });
});
