import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';
import type { OrdinalColorReference } from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { expect } from '../fixtures/matrix-test.js';
import type { SyntheticAssetSpec } from '../helpers/synthetic-payload.js';
import type { InterfaceScenarios, ScenarioDefinition } from './types.js';

const CHICAGO_GEOJSON_PATH = path.resolve(
  import.meta.dirname,
  '../../.storybook/static/storybook/chicago.geojson',
);
const TWO_TRACTS_GEOJSON_PATH = path.resolve(
  import.meta.dirname,
  '../fixtures/data/two-tracts.geojson',
);

const FAKE_TOKEN = 'pk.test-token-e2e';
const TOKEN_ASSET_ID = 'mapbox-token';
const CHICAGO_ASSET_ID = 'geojson-chicago';
const TWO_TRACTS_ASSET_ID = 'two-tracts';

// The raw constant Geospatial paints if the referenced CSS variable cannot be
// read (useMapbox.ts DEFAULT_FALLBACK). Scenarios assert the resolved colour is
// NOT this, proving the theme variable was actually applied.
const DEFAULT_FALLBACK_COLOR = 'rgb(226, 33, 91)';

// buildSyntheticPayload builds the asset manifest (and the resolved-asset list
// the interview reads its token/data URL from) exclusively from a scenario's
// `assets` array; `synth.addAsset` output is dropped. So BOTH the apikey and
// the geojson must be declared here, and the schema's Geospatial cross-check
// (schema.ts) rejects a mapOptions asset id that is missing from the manifest.
const TOKEN_ASSET: SyntheticAssetSpec = {
  assetId: TOKEN_ASSET_ID,
  name: 'Mapbox Token',
  type: 'apikey',
  value: FAKE_TOKEN,
};
const CHICAGO_ASSET: SyntheticAssetSpec = {
  assetId: CHICAGO_ASSET_ID,
  name: 'Chicago Tracts',
  type: 'geojson',
  source: 'chicago.geojson',
  localPath: CHICAGO_GEOJSON_PATH,
};
const TWO_TRACTS_ASSET: SyntheticAssetSpec = {
  assetId: TWO_TRACTS_ASSET_ID,
  name: 'Two Test Tracts',
  type: 'geojson',
  source: 'two-tracts.geojson',
  localPath: TWO_TRACTS_GEOJSON_PATH,
};

// A researcher's own words for the map's messages, each distinct from the text
// Network Canvas supplies, so an assertion on one proves the stage's own
// setting is what the participant sees.
const MAP_UNAVAILABLE = 'Maps are not available here - matrix check';
const OUTSIDE_AREAS_LABEL = 'Somewhere else entirely - matrix check';
// The fixture finds the search box by a name containing "search", which its
// placeholder supplies.
const SEARCH_LABEL = 'Search for a place - matrix check';
const SEARCH_NO_MATCH = 'No such place - matrix check';
const SEARCH_FAILED = 'The place search broke - matrix check';

type GeoMapOptions = {
  tokenAssetId: string;
  style: string;
  center: [number, number];
  initialZoom: number;
  dataSourceAssetId: string;
  color: OrdinalColorReference;
  targetFeatureProperty: string;
  showTransit?: boolean;
  allowSearch?: boolean;
};

/** Standard Chicago-tracts map options; override any field per scenario. */
function chicagoMapOptions(
  overrides: Partial<GeoMapOptions> = {},
): GeoMapOptions {
  return {
    tokenAssetId: TOKEN_ASSET_ID,
    style: 'mapbox://styles/mapbox/streets-v12',
    center: [-87.6298, 41.8781],
    initialZoom: 11,
    dataSourceAssetId: CHICAGO_ASSET_ID,
    color: 'ord-color-seq-1',
    targetFeatureProperty: 'census_tra',
    ...overrides,
  };
}

/**
 * A fresh builder with a Person node type whose auto-seeded "name" variable is
 * re-declared so its id is available for deterministic node labels.
 */
function newPersonInterview(typeName = 'Person') {
  const synth = new SyntheticInterview();
  const person = synth.addNodeType({ name: typeName });
  const nameVarId = person.addVariable({
    id: 'name',
    type: 'text',
    name: 'name',
  }).id;
  return { synth, person, nameVarId };
}

/**
 * Auto-seeded nodes receive random values for every codebook variable,
 * including a `{ x, y }` object for `location` types. That both lights the
 * next-button pulse before any interaction and feeds a non-string value into
 * map.setFilter on mount. Explicitly clearing the location variable(s) makes
 * seeded nodes arrive genuinely unanswered.
 */
function clearNodeLocations(
  synth: SyntheticInterview,
  nodeIndices: number[],
  locationVarIds: string[],
): void {
  for (const index of nodeIndices) {
    for (const varId of locationVarIds) {
      synth.unsetNodeAttribute(index, varId);
    }
  }
}

function buildCoreClickScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'core-click-select-and-prompt-panel',
    covers: [
      'id',
      'label',
      'interviewScript',
      'prompts',
      'prompts[].text',
      'prompts[].variable',
      'mapOptions.allowSearch=false',
      'stub-mode-contract',
    ],
    smoke: true,
    visual: true,
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const geo = synth.addStage('Geospatial', {
        label: 'Home location capture (internal)',
        interviewScript: 'Ask about primary residence.',
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      await stage.geospatial.waitForMapIdle();

      await expect(
        page.getByText('Where does this person currently live?'),
      ).toBeVisible();
      // The prompt card stays open: the person being placed and the answer
      // that they live outside the areas on the map are in it.
      const promptCard = page.getByTestId('collapsible-prompts');
      await expect(page.getByTestId('prompts-toggle')).toHaveCount(0);
      await expect(
        promptCard.getByTestId('geospatial-placing-node'),
      ).toBeVisible();
      await expect(
        promptCard.getByTestId('outside-selectable-areas-button'),
      ).toBeVisible();
      // Author-only fields are never rendered to the participant.
      await expect(
        page.getByText('Home location capture (internal)'),
      ).toHaveCount(0);
      await expect(page.getByText('Ask about primary residence.')).toHaveCount(
        0,
      );
      // allowSearch omitted: no search affordance.
      await expect(stage.geospatial.searchToggle).toHaveCount(0);

      const isStub =
        (await stage.geospatial.mapContainer.getAttribute(
          'data-geospatial-stub',
        )) === 'true';
      const browserName = page.context().browser()?.browserType().name();
      expect(isStub).toBe(browserName !== 'chromium');

      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();

      const state = await protocol.getNetworkState(interview.interviewId);
      const value = state!.nodes[0]![entityAttributesProperty][variableId];
      expect(typeof value).toBe('string');
      expect(value).not.toBe('');
    },
  };
}

function buildTargetFeaturePropertyScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'target-feature-property-and-outside-click',
    covers: [
      'mapOptions.targetFeatureProperty',
      'mapOptions.dataSourceAssetId',
      'map-click-outside-features',
    ],
    chromiumOnly: true,
    visual: true,
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: {
          tokenAssetId: TOKEN_ASSET_ID,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [0, 0],
          initialZoom: 2,
          dataSourceAssetId: TWO_TRACTS_ASSET_ID,
          color: 'ord-color-seq-1',
          targetFeatureProperty: 'tract_id',
        },
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Select the test tract for this person.',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, TWO_TRACTS_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      await stage.geospatial.waitForGeoJsonRendered();

      // Right-of-centre click (x=0.75) always lands in tract-east: the map is
      // centred on [0, 0], so screen x=0.5 is longitude 0 by construction.
      await stage.geospatial.clickOnMap(0.75, 0.5);
      await interview.expectReadyToContinue();

      const stateAfterClick = await protocol.getNetworkState(
        interview.interviewId,
      );
      expect(
        stateAfterClick!.nodes[0]![entityAttributesProperty][variableId],
      ).toBe('tract-east');

      const sourceLoaded = await page.evaluate(() => {
        const map = window.__e2eMap;
        if (!map) return false;
        return (
          map.isSourceLoaded('geojson-data') &&
          map.querySourceFeatures('geojson-data').length > 0
        );
      });
      expect(sourceLoaded).toBe(true);

      // Click far north of both tracts' +/-10 degree latitude band: a distinct
      // code path from the "Outside Selectable Areas" button.
      await stage.geospatial.clickOnMap(0.5, 0.05);
      await expect(stage.geospatial.outsideSelectableOverlay).toBeVisible();

      const stateAfterOutsideClick = await protocol.getNetworkState(
        interview.interviewId,
      );
      expect(
        stateAfterOutsideClick!.nodes[0]![entityAttributesProperty][variableId],
      ).toBe('outside-selectable-areas');
    },
  };
}

function buildOutsideSelectableAreasScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'outside-selectable-areas-button-and-deselect',
    covers: ['outside-selectable-areas', 'outsideAreasLabel'],
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions(),
        wording: { outsideAreasLabel: OUTSIDE_AREAS_LABEL },
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ interview, stage, protocol }) => {
      await stage.geospatial.waitForMapIdle();

      // The button carries the stage's own label, not Network Canvas's.
      await expect(stage.geospatial.outsideSelectableAreasButton).toHaveText(
        OUTSIDE_AREAS_LABEL,
      );

      await stage.geospatial.selectOutsideSelectableAreas();
      await expect(stage.geospatial.outsideSelectableOverlay).toBeVisible();
      await expect(
        stage.geospatial.outsideSelectableOverlay.getByRole('heading', {
          name: OUTSIDE_AREAS_LABEL,
        }),
      ).toBeVisible();
      await expect(
        stage.geospatial.outsideSelectableAreasButton,
      ).toBeDisabled();
      await interview.expectReadyToContinue();

      const stateSelected = await protocol.getNetworkState(
        interview.interviewId,
      );
      expect(
        stateSelected!.nodes[0]![entityAttributesProperty][variableId],
      ).toBe('outside-selectable-areas');

      await stage.geospatial.deselectOutsideArea();
      await expect(stage.geospatial.outsideSelectableOverlay).not.toBeVisible();
      await expect(stage.geospatial.outsideSelectableAreasButton).toBeEnabled();
      await interview.expectNotReadyToContinue();

      await expect
        .poll(async () => {
          const state = await protocol.getNetworkState(interview.interviewId);
          return state!.nodes[0]![entityAttributesProperty][variableId];
        })
        .toBeUndefined();
    },
  };
}

function buildNodeSteppingScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'node-stepping-and-navigation-boundaries',
    covers: ['node-stepping-beforeNext'],
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      synth.addInformationStage({ title: 'Before the map' });
      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 3 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });
      synth.addInformationStage({ title: 'After the map' });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      synth.setNodeAttribute(1, nameVarId, 'Node 2');
      synth.setNodeAttribute(2, nameVarId, 'Node 3');
      clearNodeLocations(synth, [0, 1, 2], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 1,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      await stage.geospatial.waitForMapIdle();

      // Step forward through the three nodes. Each intra-stage advance leaves
      // the URL step unchanged, so interview.next() would hang — click the raw
      // next button and settle on the new node badge instead.
      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      await expect(stage.geospatial.getNode('Node 2')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      await expect(stage.geospatial.getNode('Node 3')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();

      const state = await protocol.getNetworkState(interview.interviewId);
      expect(state!.nodes).toHaveLength(3);
      for (const node of state!.nodes) {
        expect(typeof node[entityAttributesProperty][variableId]).toBe(
          'string',
        );
      }

      // The last node's forward advance leaves the stage (URL step changes).
      await interview.next();
      await expect(
        page.getByRole('heading', { name: 'After the map' }),
      ).toBeVisible();

      // Back re-mounts Geospatial at the first node.
      await page.getByTestId('previous-button').click();
      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();

      // A further back from the first node leaves the stage backwards.
      await page.getByTestId('previous-button').click();
      await expect(
        page.getByRole('heading', { name: 'Before the map' }),
      ).toBeVisible();
    },
  };
}

function buildMultiPromptScenario(): ScenarioDefinition {
  let homeVarId = '';
  let workVarId = '';

  return {
    id: 'multi-prompt-cycling-and-node-cursor-reset',
    covers: ['prompts', 'prompts[].id'],
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview();
      const homeVar = person.addVariable({
        type: 'location',
        name: 'HomeLocation',
      });
      const workVar = person.addVariable({
        type: 'location',
        name: 'WorkLocation',
      });
      homeVarId = homeVar.id;
      workVarId = workVar.id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 2 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: homeVar.id,
        text: 'Where is the home location?',
      });
      geo.addPrompt({
        variable: workVar.id,
        text: 'Where is the work location?',
      });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      synth.setNodeAttribute(1, nameVarId, 'Node 2');
      clearNodeLocations(synth, [0, 1], [homeVar.id, workVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      await stage.geospatial.waitForMapIdle();

      // Prompt 1 for both nodes.
      await expect(page.getByText('Where is the home location?')).toBeVisible();
      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      await expect(stage.geospatial.getNode('Node 2')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      // Prompt boundary crossed: text switches and the node cursor resets.
      await expect(page.getByText('Where is the work location?')).toBeVisible();
      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();

      // Prompt 2 for both nodes.
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      await expect(stage.geospatial.getNode('Node 2')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();

      const state = await protocol.getNetworkState(interview.interviewId);
      expect(state!.nodes).toHaveLength(2);
      for (const node of state!.nodes) {
        const home = node[entityAttributesProperty][homeVarId];
        const work = node[entityAttributesProperty][workVarId];
        expect(typeof home).toBe('string');
        expect(home).not.toBe('');
        expect(typeof work).toBe('string');
        expect(work).not.toBe('');
      }
    },
  };
}

function buildSelectionRestoreScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'selection-restore-on-back-navigation',
    covers: ['selection-restore'],
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 2 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      synth.setNodeAttribute(1, nameVarId, 'Node 2');
      clearNodeLocations(synth, [0, 1], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      await stage.geospatial.waitForGeoJsonRendered();

      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();

      const stateNode1 = await protocol.getNetworkState(interview.interviewId);
      const node1Value =
        stateNode1!.nodes[0]![entityAttributesProperty][variableId];
      expect(typeof node1Value).toBe('string');

      // Advance to Node 2 (intra-stage) and select a different tract.
      await interview.nextButton.click();
      await expect(stage.geospatial.getNode('Node 2')).toBeVisible();
      await stage.geospatial.clickOnMap(0.35, 0.35);
      await interview.expectReadyToContinue();

      // Back to Node 1: its stored value is unchanged and the button pulses on
      // arrival with no re-selection.
      await page.getByTestId('previous-button').click();
      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();
      await interview.expectReadyToContinue();

      const stateAfterBack = await protocol.getNetworkState(
        interview.interviewId,
      );
      expect(
        stateAfterBack!.nodes[0]![entityAttributesProperty][variableId],
      ).toBe(node1Value);

      const isStub =
        (await stage.geospatial.mapContainer.getAttribute(
          'data-geospatial-stub',
        )) === 'true';
      if (!isStub) {
        // The restored selection re-applies Node 1's value to the map filter.
        await expect
          .poll(() =>
            page.evaluate(() => window.__e2eMap?.getFilter('selection')),
          )
          .toEqual(['==', 'census_tra', node1Value]);
      }
    },
  };
}

function buildSubjectFiltersScenario(): ScenarioDefinition {
  let personTypeId = '';
  let venueTypeId = '';
  let variableId = '';

  return {
    id: 'subject-filters-by-node-type',
    covers: ['subject'],
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview('Person');
      personTypeId = person.id;
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const venue = synth.addNodeType({ name: 'Venue' });
      venueTypeId = venue.id;
      const venueNameId = venue.addVariable({
        id: 'name',
        type: 'text',
        name: 'name',
      }).id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 2 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      synth.setNodeAttribute(1, nameVarId, 'Node 2');
      clearNodeLocations(synth, [0, 1], [locationVar.id]);
      synth.addManualNode(geo.id, venue.id, 'venue-1', {
        [venueNameId]: 'Venue 1',
      });
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ interview, stage, protocol }) => {
      await stage.geospatial.waitForMapIdle();

      // The Venue node is never a stage node.
      await expect(stage.geospatial.getNode('Venue 1')).toHaveCount(0);

      await expect(stage.geospatial.getNode('Node 1')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.nextButton.click();

      await expect(stage.geospatial.getNode('Node 2')).toBeVisible();
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();

      await expect(stage.geospatial.getNode('Venue 1')).toHaveCount(0);

      const state = await protocol.getNetworkState(interview.interviewId);
      const persons = state!.nodes.filter((n) => n.type === personTypeId);
      expect(persons).toHaveLength(2);
      for (const p of persons) {
        expect(typeof p[entityAttributesProperty][variableId]).toBe('string');
      }
      const venueNode = state!.nodes.find((n) => n.type === venueTypeId);
      expect(venueNode).toBeDefined();
      expect(venueNode![entityAttributesProperty][variableId]).toBeUndefined();
    },
  };
}

function buildEmptySubjectScenario(): ScenarioDefinition {
  return {
    id: 'empty-subject-passthrough',
    covers: ['empty-stage-passthrough'],
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      synth.addInformationStage({ title: 'Previous stage' });
      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });
      synth.addInformationStage({ title: 'Done' });
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview }) => {
      // No one to place on the map: navigation passes the map stage (step 1)
      // in both directions, so its prompt never shows.
      await interview.next();
      await expect(page).toHaveURL(/step=2/);
      await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
      await expect(
        page.getByText('Where does this person currently live?'),
      ).toHaveCount(0);

      await page.getByTestId('previous-button').click();
      await expect(page).toHaveURL(/step=0/);
      await expect(
        page.getByRole('heading', { name: 'Previous stage' }),
      ).toBeVisible();
    },
  };
}

function buildZoomControlsScenario(): ScenarioDefinition {
  return {
    id: 'zoom-controls-and-recenter',
    covers: [
      'mapOptions.initialZoom',
      'mapOptions.center',
      'mapOptions.showTransit=false',
    ],
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions({ initialZoom: 10 }),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, stage }) => {
      await stage.geospatial.waitForMapIdle();

      expect(await stage.geospatial.getZoomLevel()).toBe(10);

      await stage.geospatial.zoomIn();
      const zoomAfterIn = await stage.geospatial.getZoomLevel();
      expect(zoomAfterIn).toBeGreaterThan(10);

      await stage.geospatial.zoomOut();
      const zoomAfterOut = await stage.geospatial.getZoomLevel();
      expect(zoomAfterOut).toBeLessThan(zoomAfterIn!);

      await stage.geospatial.recenter();
      await expect.poll(() => stage.geospatial.getZoomLevel()).toBe(10);

      const isStub =
        (await stage.geospatial.mapContainer.getAttribute(
          'data-geospatial-stub',
        )) === 'true';
      if (!isStub) {
        // showTransit omitted: the transit layer exists but stays hidden.
        const transitVisibility = await page.evaluate(() =>
          window.__e2eMap?.getLayoutProperty('transit-lines', 'visibility'),
        );
        expect(transitVisibility).toBe('none');
      }
    },
  };
}

function buildMapStyleColorTransitScenario(): ScenarioDefinition {
  return {
    id: 'map-style-color-token-and-transit',
    covers: [
      'mapOptions.tokenAssetId',
      'mapOptions.style',
      'mapOptions.color',
      'mapOptions.showTransit',
    ],
    chromiumOnly: true,
    visual: true,
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      synth.addInformationStage({ title: 'Before the map' });
      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions({
          style: 'mapbox://styles/mapbox/dark-v11',
          color: 'ord-color-seq-4',
          showTransit: true,
        }),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage }) => {
      const stylePromise = page.waitForRequest(/styles\/v1\/mapbox\/dark-v11/, {
        timeout: 30_000,
      });
      const tileJsonPromise = page.waitForRequest(
        /mapbox\.mapbox-streets-v8\.json/,
        { timeout: 30_000 },
      );

      await interview.next(); // Information -> Geospatial; map initialises.

      const styleRequest = await stylePromise;
      await tileJsonPromise;
      expect(styleRequest.url()).toContain('dark-v11');
      // Proves tokenAssetId resolved to a real token appended to the request.
      expect(styleRequest.url()).toContain('access_token=');

      await stage.geospatial.waitForMapIdle();

      const transitVisibility = await page.evaluate(() =>
        window.__e2eMap?.getLayoutProperty('transit-lines', 'visibility'),
      );
      expect(transitVisibility).toBe('visible');

      // ord-color-seq-4 was applied, not the raw fallback constant.
      const fillColor = await page.evaluate(() =>
        window.__e2eMap?.getPaintProperty('selection', 'fill-color'),
      );
      expect(fillColor).not.toBe(DEFAULT_FALLBACK_COLOR);
    },
  };
}

function buildSearchFlowScenario(): ScenarioDefinition {
  let variableId = '';

  return {
    id: 'search-flow-select-suggestion-and-ux',
    covers: ['mapOptions.allowSearch', 'analytics-events', 'searchLabel'],
    slow: true,
    build: () => {
      const { synth, person, nameVarId } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });
      variableId = locationVar.id;

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions({ allowSearch: true }),
      });
      synth.setInterfaceText('search', 'searchLabel', SEARCH_LABEL);
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Search for or select this person’s neighbourhood.',
      });

      synth.setNodeAttribute(0, nameVarId, 'Node 1');
      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage, protocol }) => {
      const pageErrors: Error[] = [];
      page.on('pageerror', (err) => pageErrors.push(err));

      await stage.geospatial.waitForMapIdle();

      // Search renders (allowSearch true) and returns the mocked suggestion.
      await stage.geospatial.search('Sidetrack');
      await expect(stage.geospatial.getSuggestions()).toHaveCount(1);
      // The search box is labelled with the stage's own words.
      await expect(stage.geospatial.searchInput).toHaveAttribute(
        'placeholder',
        SEARCH_LABEL,
      );

      // Tabbing PAST the panel closes it and leaves focus where the browser
      // sent it: on past the map toolbar, whose other controls are reached
      // with the arrow keys. #1394: restoring focus from that close wins over
      // the browser's pending move in chromium, which would bounce Tab
      // backwards onto the toggle and wipe the query.
      await stage.geospatial.searchInput.focus();
      await page.keyboard.press('Tab');
      await expect(stage.geospatial.getSuggestions().first()).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(stage.geospatial.searchInput).not.toBeVisible();
      expect(await stage.geospatial.isSearchOpen()).toBe(false);
      await expect(stage.geospatial.searchToggle).not.toBeFocused();
      await expect(
        page.getByTestId('map-toolbar').locator(':focus'),
      ).toHaveCount(0);

      // The filed keyboard route: ArrowDown onto the suggestion, Enter to
      // choose it. Focus returns to "Search location", so the toolbar's arrow
      // keys carry on from the toggle to Zoom in — rather than focus resuming
      // where the removed option used to sit.
      await stage.geospatial.search('Sidetrack');
      await stage.geospatial.searchInput.press('ArrowDown');
      await expect(stage.geospatial.getSuggestions().first()).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(stage.geospatial.searchToggle).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(stage.geospatial.zoomInButton).toBeFocused();

      // Selecting a suggestion flies the camera to FLY_TO_ZOOM (14) but never
      // writes the location variable — only a map click does. The mocked
      // retrieve resolves instantly and reduced-motion makes the fly-to jump,
      // so assert the zoom outcome directly rather than observing the transient
      // move (which selectSuggestion's fixed idle wait would miss).
      await expect.poll(() => stage.geospatial.getZoomLevel()).toBe(14);
      await expect(stage.geospatial.searchStatus).toHaveText(
        'Map moved to Sidetrack.',
      );
      await stage.geospatial.recenter();
      await expect.poll(() => stage.geospatial.getZoomLevel()).toBe(11);

      // The mouse route ends in the same place: the option never holds focus
      // (mousedown is prevented), so this is the second, independent way the
      // panel can close on selection.
      await stage.geospatial.search('Sidetrack');
      await stage.geospatial.getSuggestions().first().click();
      await expect(stage.geospatial.searchToggle).toBeFocused();
      await expect.poll(() => stage.geospatial.getZoomLevel()).toBe(14);
      await stage.geospatial.recenter();
      await expect.poll(() => stage.geospatial.getZoomLevel()).toBe(11);

      const stateAfterSearch = await protocol.getNetworkState(
        interview.interviewId,
      );
      expect(
        stateAfterSearch!.nodes[0]![entityAttributesProperty][variableId],
      ).toBeUndefined();

      // Clear button empties the query.
      await stage.geospatial.search('Sidetrack');
      await stage.geospatial.clearSearch();
      await expect(stage.geospatial.searchInput).toHaveValue('');

      // Escape closes the panel and restores focus to the toggle.
      await stage.geospatial.searchInput.fill('Sidetrack');
      await page.keyboard.press('Escape');
      await expect(stage.geospatial.searchInput).not.toBeVisible();
      expect(await stage.geospatial.isSearchOpen()).toBe(false);
      await expect(stage.geospatial.searchToggle).toBeFocused();

      // Analytics tracking during search/selection must not throw.
      expect(pageErrors).toEqual([]);
    },
  };
}

function buildSearchNoMatchAndFailureScenario(): ScenarioDefinition {
  // Mapbox's suggest endpoint, which the e2e host mocks (mapbox-mocks.ts).
  const SUGGEST = /https:\/\/api\.mapbox\.com\/search\/searchbox\/v1\/suggest/;

  return {
    id: 'search-no-match-and-failure-wording',
    covers: ['searchNoMatch', 'interfaceText.geospatial.searchFailed'],
    // Firefox and webkit run the stub search, which never asks Mapbox.
    chromiumOnly: true,
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions({ allowSearch: true }),
      });
      synth.setInterfaceText('search', 'searchNoMatch', SEARCH_NO_MATCH);
      synth.setInterfaceText('geospatial', 'searchFailed', SEARCH_FAILED);
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Search for this person’s neighbourhood.',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, stage }) => {
      await stage.geospatial.waitForMapIdle();
      await stage.geospatial.openSearch();
      const emptyList = page.getByTestId('geospatial-search-empty');

      // A search that reached Mapbox and found nothing says nothing matched,
      // in the stage's own words, in the panel and to a screen reader.
      await page.route(SUGGEST, (route) =>
        route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: {
            suggestions: [],
            attribution: 'e2e mock',
            response_id: 'e2e-mock-empty',
          },
        }),
      );
      await stage.geospatial.searchInput.fill('Nowhere at all');
      await expect(emptyList).toHaveText(SEARCH_NO_MATCH);
      await expect(stage.geospatial.searchStatus).toHaveText(SEARCH_NO_MATCH);

      // A search that never reached Mapbox says it failed, not that nothing
      // matched. Routes registered later win, so this replaces the empty one.
      await page.route(SUGGEST, (route) =>
        route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          json: { message: 'e2e mock failure' },
        }),
      );
      await stage.geospatial.searchInput.fill('Still nowhere');
      await expect(emptyList).toHaveText(SEARCH_FAILED);
      await expect(stage.geospatial.searchStatus).toHaveText(SEARCH_FAILED);
    },
  };
}

function buildMapErrorOverlayScenario(): ScenarioDefinition {
  return {
    id: 'map-error-overlay-webgl-failure',
    covers: ['map-error-overlay', 'interfaceText.geospatial.mapUnavailable'],
    chromiumOnly: true,
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      synth.addInformationStage({ title: 'Before the map' });
      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions(),
      });
      synth.setInterfaceText('geospatial', 'mapUnavailable', MAP_UNAVAILABLE);
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage }) => {
      // The scenario starts on the Information stage, so the map has not been
      // constructed yet. Make WebGL context acquisition fail before navigating
      // so `new mapboxgl.Map()` throws synchronously inside useMapbox's
      // try/catch. The interview is a SPA, so this page-level patch persists
      // across the client-side navigation to the Geospatial stage.
      await page.evaluate(() => {
        const proto = HTMLCanvasElement.prototype;
        const original: typeof proto.getContext = Reflect.get(
          proto,
          'getContext',
        );
        Object.defineProperty(proto, 'getContext', {
          configurable: true,
          writable: true,
          value(
            this: HTMLCanvasElement,
            contextId: string,
            options?: unknown,
          ): RenderingContext | null {
            if (
              contextId === 'webgl' ||
              contextId === 'webgl2' ||
              contextId === 'experimental-webgl'
            ) {
              return null;
            }
            return original.apply(this, [contextId, options]);
          },
        });
      });

      await interview.next(); // Information -> Geospatial; map construction fails.

      await expect(stage.geospatial.mapContainer).toBeVisible();
      await expect(page.getByTestId('map-error-overlay')).toBeVisible();
      await expect(
        page.getByTestId('map-error-overlay').getByText(MAP_UNAVAILABLE),
      ).toBeVisible();

      // The stage did not crash to the error boundary and stays navigable.
      await expect(interview.nextButton).toBeEnabled();
    },
  };
}

function buildOfflineIndicatorScenario(): ScenarioDefinition {
  return {
    id: 'offline-indicator-geospatial-only',
    covers: ['offline-indicator', 'interfaceText.geospatial.offlineNotice'],
    slow: true,
    build: () => {
      const { synth, person } = newPersonInterview();
      const locationVar = person.addVariable({
        type: 'location',
        name: 'Location',
      });

      const geo = synth.addStage('Geospatial', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 1 },
        mapOptions: chicagoMapOptions(),
      });
      geo.addPrompt({
        variable: locationVar.id,
        text: 'Where does this person currently live?',
      });
      synth.addInformationStage({ title: 'Other stage' });

      clearNodeLocations(synth, [0], [locationVar.id]);
      return synth;
    },
    assets: [TOKEN_ASSET, CHICAGO_ASSET],
    currentStep: 0,
    seedNetwork: true,
    run: async ({ page, interview, stage }) => {
      await stage.geospatial.waitForMapIdle();

      const offlineBanner = page.getByText(
        'You are offline — the map will not load until you reconnect.',
      );
      await expect(offlineBanner).toHaveCount(0);

      await page.context().setOffline(true);
      await expect(offlineBanner).toBeVisible();

      await page.context().setOffline(false);
      await expect(offlineBanner).toHaveCount(0);

      // Move to the following Information stage, where the indicator must never
      // mount.
      await stage.geospatial.clickOnMap(0.5, 0.5);
      await interview.expectReadyToContinue();
      await interview.next();
      await expect(
        page.getByRole('heading', { name: 'Other stage' }),
      ).toBeVisible();

      await page.context().setOffline(true);
      // Confirm the page observed the offline transition before asserting the
      // banner's absence.
      await expect
        .poll(() => page.evaluate(() => !window.navigator.onLine))
        .toBe(true);
      await expect(offlineBanner).toHaveCount(0);

      await page.context().setOffline(false);
    },
  };
}

export const geospatialScenarios: InterfaceScenarios = {
  interfaceType: 'Geospatial',
  scenarios: [
    buildCoreClickScenario(),
    buildTargetFeaturePropertyScenario(),
    buildOutsideSelectableAreasScenario(),
    buildNodeSteppingScenario(),
    buildMultiPromptScenario(),
    buildSelectionRestoreScenario(),
    buildSubjectFiltersScenario(),
    buildEmptySubjectScenario(),
    buildZoomControlsScenario(),
    buildMapStyleColorTransitScenario(),
    buildSearchFlowScenario(),
    buildSearchNoMatchAndFailureScenario(),
    buildMapErrorOverlayScenario(),
    buildOfflineIndicatorScenario(),
  ],
};
