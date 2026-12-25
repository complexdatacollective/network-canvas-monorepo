import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';

import type { FrescoPreviewPayload } from '../frescoPreviewPayload';

/** A preview of the draft of a study, from its first stage. */
export const launchPayload = (
  change: Partial<FrescoPreviewPayload> = {},
): FrescoPreviewPayload => ({
  type: 'preview:payload',
  protocol: fixtureProtocol(),
  startStage: 0,
  useSyntheticData: false,
  earlierStageData: false,
  respectSkipLogic: false,
  lineageId: 'study',
  source: 'draft',
  version: 4,
  ...change,
});
