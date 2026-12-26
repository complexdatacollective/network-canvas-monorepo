import { describe, expect, it } from 'vitest';

import { CurrentProtocolSchema } from '@codaco/protocol-validation';

import { ANALYTICS_STAGE_TYPES } from '../analytics/events';
import { buildStageInterview } from './stageInterview';

const ASSET_MANIFEST = {
  'mapbox-token': { type: 'apikey', name: 'Token', value: 'pk.test' },
  'geojson-data': { type: 'geojson', name: 'Areas', source: 'areas.geojson' },
  'externalData': { type: 'network', name: 'Roster', source: 'roster.json' },
};

describe('buildStageInterview', () => {
  it.each(ANALYTICS_STAGE_TYPES)(
    'builds a valid interview that opens on a %s stage',
    async (type) => {
      const { currentStep, protocol } = buildStageInterview(type);
      const { schemaVersion, localization, codebook, stages, interfaceText } =
        protocol;

      expect(stages[currentStep]?.type).toBe(type);
      const result = await CurrentProtocolSchema.safeParseAsync({
        name: protocol.name,
        schemaVersion,
        localization,
        codebook,
        stages,
        interfaceText,
        assetManifest: ASSET_MANIFEST,
      });
      expect(result.error?.issues ?? []).toEqual([]);
    },
  );
});
