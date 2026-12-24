import { describe, expect, it } from 'vitest';

import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';

import { pathToPlace, placeToPath } from '../editorPlaces.ts';

/** Each place, with the address that Architect's own links give it. */
const PLACES: readonly (readonly [string, EditorPlace])[] = [
  ['/protocol', { page: 'stages' }],
  ['/protocol?stage=stage-1', { page: 'stages', stageId: 'stage-1' }],
  ['/protocol/stage/stage-1', { page: 'stage', stageId: 'stage-1' }],
  ['/protocol/stage/a%2Fb%20%3F', { page: 'stage', stageId: 'a/b ?' }],
  [
    '/protocol/stage/new?type=Sociogram',
    { page: 'newStage', type: 'Sociogram' },
  ],
  [
    '/protocol/stage/new?type=Sociogram&insertAtIndex=0',
    { page: 'newStage', type: 'Sociogram', position: 0 },
  ],
  ['/protocol/codebook', { page: 'codebook' }],
  [
    '/protocol/codebook?entity=node&type=person',
    { page: 'codebook', link: { entity: 'node', type: 'person' } },
  ],
  [
    '/protocol/codebook?entity=edge&type=friend&attribute=closeness',
    {
      page: 'codebook',
      link: { entity: 'edge', type: 'friend', attribute: 'closeness' },
    },
  ],
  [
    '/protocol/codebook?entity=ego',
    { page: 'codebook', link: { entity: 'ego' } },
  ],
  [
    '/protocol/codebook?entity=ego&attribute=age',
    { page: 'codebook', link: { entity: 'ego', attribute: 'age' } },
  ],
  ['/protocol/assets', { page: 'resources' }],
  [
    '/protocol/assets?resource=photo',
    { page: 'resources', resourceId: 'photo' },
  ],
  ['/protocol/localization', { page: 'languages' }],
  [
    '/protocol/localization?table=open',
    { page: 'translations', missing: { kind: 'all' } },
  ],
  [
    '/protocol/localization?table=open&missing=any',
    { page: 'translations', missing: { kind: 'any' } },
  ],
  [
    '/protocol/localization?table=open&missing=fr-CA&language=fr-CA',
    {
      page: 'translations',
      missing: { kind: 'language', locale: 'fr-CA' },
      focusedLocale: 'fr-CA',
    },
  ],
  ['/protocol/summary', { page: 'summary' }],
  ['/protocol?details=all', { page: 'details' }],
  ['/protocol?details=name', { page: 'details', part: 'name' }],
  ['/protocol/experiments', { page: 'details', part: 'experiments' }],
];

const read = (address: string) => {
  const { pathname, search } = new URL(address, 'https://architect.test');
  return pathToPlace(pathname, search);
};

describe('the address of a place in the editor', () => {
  it.each(PLACES)('is %s', (address, place) => {
    expect(placeToPath(place)).toBe(address);
  });

  it.each(PLACES)('%s is read back as the same place', (address, place) => {
    expect(read(address)).toEqual(place);
  });

  it('is read without its search', () => {
    expect(pathToPlace('/protocol/codebook', '')).toEqual({ page: 'codebook' });
  });

  it.each([
    '/',
    '/preview/',
    '/protocol/removed-page',
    '/protocol/stage/',
    '/protocol/stage/one/two',
    '/protocol/stage/%zz',
    '/protocol/stage/new',
    '/protocol/stage/new?type=NotAnInterface',
  ])('%s is no place', (address) => {
    expect(read(address)).toBeNull();
  });

  it.each(['-1', '1.5', 'first', ''])(
    'leaves out a position of "%s"',
    (position) => {
      expect(
        read(`/protocol/stage/new?type=Sociogram&insertAtIndex=${position}`),
      ).toEqual({ page: 'newStage', type: 'Sociogram' });
    },
  );
});
