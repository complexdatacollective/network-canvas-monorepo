import { describe, expect, it } from 'vitest';

import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';

import { buildMapboxToken } from '../../resources/__tests__/buildMapboxToken.ts';
import { RETIRED_MAPBOX_TOKEN_IDS } from '../../resources/mapboxTokens.ts';
import { apiKeyOriginsOf } from '../issues.ts';

const localization = { defaultLocale: 'en', locales: ['en'] };

const originsIn = (
  assetManifest: NonNullable<CurrentProtocol['assetManifest']>,
) =>
  apiKeyOriginsOf({
    name: 'Test protocol',
    schemaVersion: 9,
    localization,
    codebook: {},
    assetManifest,
    stages: [
      createDefaultFinishSessionStage({
        id: ProtocolObjectIdSchema.parse(
          '7e5d4c3b-2a19-4f08-9e7d-6c5b4a392817',
        ),
        localization,
      }),
    ],
  });

const originOf = (value: string) =>
  originsIn({ key: { type: 'apikey', name: 'Mapbox key', value } }).get('key');

describe('apiKeyOriginsOf', () => {
  it('recognises the current testing token by its value', () => {
    expect(originOf(TESTING_MAPBOX_TOKEN)).toBe('testing');
  });

  it('recognises each retired testing token by the id inside it', () => {
    expect(RETIRED_MAPBOX_TOKEN_IDS.length).toBeGreaterThan(0);
    for (const id of RETIRED_MAPBOX_TOKEN_IDS) {
      expect(originOf(buildMapboxToken(id))).toBe('retired');
    }
  });

  it.each([
    'pk.some.other.token',
    buildMapboxToken('cmnotretired000000000000'),
  ])('calls any other token the researcher’s own: %s', (value) => {
    expect(originOf(value)).toBe('own');
  });

  it('reads only API keys', () => {
    expect(
      originsIn({
        note: {
          type: 'image',
          name: 'Not a key',
          source: buildMapboxToken(RETIRED_MAPBOX_TOKEN_IDS[0]),
        },
      }).size,
    ).toBe(0);
  });
});
