import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };

/** A protocol for which the Issues panel has nothing to say. */
export const PROTOCOL_WITHOUT_ISSUES: CurrentProtocol = {
  name: 'Nothing to report',
  schemaVersion: 9,
  localization: ENGLISH,
  assetManifest: {},
  codebook: {},
  stages: [
    createDefaultFinishSessionStage({
      id: testId('finish'),
      localization: ENGLISH,
    }),
  ],
};

export const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const CLOSENESS = testVariableId('closeness-layout');
export const SEATING_LAYOUT = testVariableId('seating-layout');

const label = (en: string) => ({ en });

/**
 * A Sociogram places people in Closeness. The Narrative shows people and
 * venues in Closeness and in Seating, so no stage places venues in Closeness
 * and no stage places anyone in Seating.
 */
export const UNPLACED_NODES_PROTOCOL: CurrentProtocol = {
  name: 'Layouts',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'circle' },
      },
      [VENUE]: {
        name: 'Venue',
        color: 'node-color-seq-2',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'square' },
      },
    },
    layouts: {
      [CLOSENESS]: { name: 'Closeness' },
      [SEATING_LAYOUT]: { name: 'Seating' },
    },
  },
  stages: [
    {
      id: testId('sociogram'),
      type: 'Sociogram',
      label: 'Place your contacts',
      subject: { entity: 'node', types: [PERSON] },
      layout: CLOSENESS,
      background: { concentricCircles: 4, skewedTowardCenter: true },
      prompts: [
        {
          id: testId('sociogram-prompt'),
          text: label('Place them'),
        },
      ],
    },
    {
      id: testId('narrative'),
      type: 'Narrative',
      label: 'Tell us about them',
      subject: { entity: 'node', types: [PERSON, VENUE] },
      background: { concentricCircles: 4 },
      presets: [
        {
          id: testId('closeness-preset'),
          label: label('Closeness'),
          layout: CLOSENESS,
        },
        {
          id: testId('seating-preset'),
          label: label('Seating'),
          layout: SEATING_LAYOUT,
        },
      ],
    },
  ],
};

/** The same protocol with the Narrative showing only people in Closeness. */
export const REACHABLE_LAYOUTS_PROTOCOL: CurrentProtocol = {
  ...UNPLACED_NODES_PROTOCOL,
  stages: UNPLACED_NODES_PROTOCOL.stages.map((stage) =>
    stage.type === 'Narrative'
      ? {
          ...stage,
          subject: { entity: 'node', types: [PERSON] },
          presets: stage.presets.slice(0, 1),
        }
      : stage,
  ),
};

/**
 * A protocol with an issue of most kinds: `UNPLACED_NODES_PROTOCOL` with a
 * second language and no Language Chooser stage, with Network Canvas's own
 * Mapbox key and a picture, neither of which a stage uses.
 */
export const PROTOCOL_WITH_ISSUES: CurrentProtocol = {
  ...UNPLACED_NODES_PROTOCOL,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {
    [testId('mapbox-key')]: {
      type: 'apikey',
      name: 'Mapbox key',
      value: TESTING_MAPBOX_TOKEN,
    },
    [testId('town-map')]: {
      type: 'image',
      name: 'Map of the town',
      source: 'map.png',
    },
  },
};
