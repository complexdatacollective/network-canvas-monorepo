import path from 'node:path';

import { SyntheticInterview } from '@codaco/protocol-utilities';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { AnonymisationFixture } from '../fixtures/anonymisation-fixture.js';
import { expect } from '../fixtures/matrix-test.js';
import { NameGeneratorRosterFixture } from '../fixtures/name-generator-roster-fixture.js';
import {
  EXISTING_ORDER,
  EXISTING_ORDER_FUNCTIONS,
} from '../helpers/existing-order.js';
import { DEV_PROTOCOL_ASSETS_DIR } from '../helpers/protocol-paths.js';
import type { SyntheticAssetSpec } from '../helpers/synthetic-payload.js';
import type { InterfaceScenarios } from './types.js';

const DATA_DIR = path.resolve(import.meta.dirname, '../fixtures/data');

const rosterSmallAsset = (assetId: string): SyntheticAssetSpec => ({
  assetId,
  name: 'JSON Roster',
  type: 'network',
  source: 'roster-small.json',
  localPath: path.join(DATA_DIR, 'roster-small.json'),
});

// Two entries, so a scenario can exhaust the roster in two keyboard drags.
const rosterPairAsset = (assetId: string): SyntheticAssetSpec => ({
  assetId,
  name: 'JSON Roster',
  type: 'network',
  source: 'roster-pair.json',
  localPath: path.join(DATA_DIR, 'roster-pair.json'),
});

// A well-formed roster file that happens to contain no entries — a loaded
// roster with nothing in it, which is neither an error nor an exhausted one.
const rosterEmptyAsset = (assetId: string): SyntheticAssetSpec => ({
  assetId,
  name: 'Empty Roster',
  type: 'network',
  source: 'roster-empty.json',
  localPath: path.join(DATA_DIR, 'roster-empty.json'),
});

// A researcher's own words for the roster's messages, each distinct from the
// text Network Canvas supplies, so an assertion on one proves the stage's own
// setting is what the participant sees.
const EXTERNAL_DATA_ERROR = 'The roster could not load - matrix check';
const ALL_ADDED_NOTICE = 'Everyone is on your list - matrix check';
const SEARCH_LABEL = 'Find a classmate - matrix check';
const SEARCH_NO_MATCH = 'No classmate by that name - matrix check';

// Refs captured in build() and read in run() (module-scope because each
// scenario is a plain object literal, per the run-scenario contract).
let basicJsonPersonTypeId = '';
let basicJsonAgeVarId = '';
let basicJsonLocationVarId = '';

let multiNameVarId = '';
let multiVerifiedVarId = '';
let fullNameVarId = '';

export const nameGeneratorRosterScenarios: InterfaceScenarios = {
  interfaceType: 'NameGeneratorRoster',
  scenarios: [
    {
      id: 'roster-add-basic-json',
      covers: [
        'type',
        'id',
        'label',
        'interviewScript',
        'subject',
        'dataSource',
        'cardOptions',
        'cardOptions.additionalProperties',
        'prompts',
        'prompts[].id',
        'prompts[].text',
        'behaviours',
      ],
      smoke: true,
      visual: true,
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const ageVar = personType.addVariable({ name: 'age', type: 'number' });
        const locationVar = personType.addVariable({
          name: 'location',
          type: 'text',
        });
        basicJsonPersonTypeId = personType.id;
        basicJsonAgeVarId = ageVar.id;
        basicJsonLocationVarId = locationVar.id;

        synth.addAsset({
          id: 'jsonRosterBasic',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Add Roster Contacts Basic Smoke Stage',
          interviewScript: 'Smoke-test interview script marker text',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRosterBasic',
          cardOptions: {
            additionalProperties: [
              { label: 'Age', variable: ageVar.id },
              { label: 'Location', variable: locationVar.id },
            ],
          },
        });
        stage.addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRosterBasic')],
      run: async ({ page, interview, protocol }) => {
        const roster = new NameGeneratorRosterFixture(page);

        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(6);

        const caraCard = roster.getRosterNode('Cara Chen');
        await expect(caraCard.getByText('40', { exact: true })).toBeVisible();
        await expect(
          caraCard.getByText('Denver', { exact: true }),
        ).toBeVisible();

        // Ben Brown's location is '' in roster-small.json. DataCard renders an
        // empty value as screen-reader-only "No value" text.
        const benCard = roster.getRosterNode('Ben Brown');
        await expect(
          benCard.getByText('No value', { exact: true }),
        ).toBeVisible();

        // Stage label/interviewScript are authoring/navigation metadata, never
        // rendered as participant-visible copy.
        await expect(
          page.getByText('Add Roster Contacts Basic Smoke Stage', {
            exact: true,
          }),
        ).toHaveCount(0);
        await expect(
          page.getByText('Smoke-test interview script marker text', {
            exact: true,
          }),
        ).toHaveCount(0);

        await expect(interview.nextButton).toBeEnabled();

        await roster.addNode('Cara Chen');

        const state = await protocol.getNetworkState(interview.interviewId);
        const cara = state!.nodes[0]!;
        expect(cara.type).toBe(basicJsonPersonTypeId);
        expect(cara[entityAttributesProperty][basicJsonAgeVarId]).toBe(40);
        expect(cara[entityAttributesProperty][basicJsonLocationVarId]).toBe(
          'Denver',
        );
        expect(cara.promptIDs).toHaveLength(1);
      },
    },

    {
      id: 'roster-csv-source-and-numeric-coercion',
      covers: [
        'dataSource=csv',
        'sortOptions',
        'sortOptions.sortableProperties',
      ],
      build: () => {
        const synth = new SyntheticInterview();

        // Stage A: general CSV load + add, using the shared development-protocol
        // fixture (previousInterview.csv: name,nickname,age — 98 data rows, all
        // two-digit ages, so it CANNOT prove numeric coercion by itself; that is
        // what Stage B's dedicated fixture is for).
        const personTypeA = synth.addNodeType({ name: 'Person' });
        const nameVarA = personTypeA.addVariable({
          name: 'name',
          type: 'text',
        });
        personTypeA.addVariable({ name: 'nickname', type: 'text' });
        personTypeA.addVariable({ name: 'age', type: 'number' });
        synth.addAsset({
          id: 'csvRosterGeneral',
          name: 'Previous Interview CSV',
          type: 'network',
          source: 'previousInterview.csv',
        });
        const stageA = synth.addStage('NameGeneratorRoster', {
          label: 'CSV general load',
          subject: { entity: 'node', types: [personTypeA.id] },
          dataSource: 'csvRosterGeneral',
          searchOptions: { fuzziness: 0.1, matchProperties: [nameVarA.id] },
        });
        stageA.addPrompt({
          text: 'Stage A: please add a person from this list.',
        });

        // Stage B: dedicated coercion-proof CSV with mixed digit-length ages.
        const personTypeB = synth.addNodeType({ name: 'PersonB' });
        // The "name" text variable that addNodeType seeds.
        const nameVarB = personTypeB.addVariable({
          name: 'name',
          type: 'text',
        });
        const ageVarB = personTypeB.addVariable({
          name: 'age',
          type: 'number',
        });
        personTypeB.addVariable({ name: 'location', type: 'text' });
        synth.addAsset({
          id: 'csvRosterCoercion',
          name: 'Coercion CSV',
          type: 'network',
          source: 'roster-coercion.csv',
        });
        const stageB = synth.addStage('NameGeneratorRoster', {
          label: 'CSV coercion',
          subject: { entity: 'node', types: [personTypeB.id] },
          dataSource: 'csvRosterCoercion',
          sortOptions: {
            sortOrder: [{ property: nameVarB.id, direction: 'asc' }],
            sortableProperties: [{ label: 'Age', variable: ageVarB.id }],
          },
        });
        stageB.addPrompt({ text: 'Stage B: please review these people.' });

        return synth;
      },
      assets: [
        {
          assetId: 'csvRosterGeneral',
          name: 'Previous Interview CSV',
          type: 'network',
          source: 'previousInterview.csv',
          localPath: path.join(
            DEV_PROTOCOL_ASSETS_DIR,
            'previousInterview.csv',
          ),
        },
        {
          assetId: 'csvRosterCoercion',
          name: 'Coercion CSV',
          type: 'network',
          source: 'roster-coercion.csv',
          localPath: path.join(DATA_DIR, 'roster-coercion.csv'),
        },
      ],
      run: async ({ page, stage, interview }) => {
        const roster = new NameGeneratorRosterFixture(page);

        // A focused source card is removed after a successful keyboard drag.
        // Keep the virtualized roster near that card instead of moving focus
        // to the first item and scrolling the source list back to the top.
        await expect
          .poll(() =>
            roster.sourceListbox.evaluate(
              (element) => element.scrollHeight > element.clientHeight,
            ),
          )
          .toBe(true);
        const scrollTopBeforeDrag = await roster.sourceListbox.evaluate(
          (element) => {
            element.scrollTop = Math.min(
              1200,
              element.scrollHeight - element.clientHeight,
            );
            element.dispatchEvent(new Event('scroll'));
            return element.scrollTop;
          },
        );
        expect(scrollTopBeforeDrag).toBeGreaterThan(0);

        await expect
          .poll(() =>
            roster.sourceListbox.evaluate((element) => {
              const listboxRect = element.getBoundingClientRect();
              return Array.from(
                element.querySelectorAll<HTMLElement>('[role="option"]'),
              ).some((option) => {
                const optionRect = option.getBoundingClientRect();
                return (
                  option.getAttribute('aria-label') !== 'Charles' &&
                  optionRect.top >= listboxRect.top &&
                  optionRect.bottom <= listboxRect.bottom
                );
              });
            }),
          )
          .toBe(true);

        const visibleRosterLabel = await roster.sourceListbox.evaluate(
          (element) => {
            const listboxRect = element.getBoundingClientRect();
            const option = Array.from(
              element.querySelectorAll<HTMLElement>('[role="option"]'),
            ).find((candidate) => {
              const candidateRect = candidate.getBoundingClientRect();
              return (
                candidate.getAttribute('aria-label') !== 'Charles' &&
                candidateRect.top >= listboxRect.top &&
                candidateRect.bottom <= listboxRect.bottom
              );
            });
            return option?.getAttribute('aria-label') ?? null;
          },
        );
        if (!visibleRosterLabel) {
          throw new Error('Could not find a visible roster card to drag');
        }

        await roster.addNode(visibleRosterLabel);
        await expect
          .poll(() =>
            roster.sourceListbox.evaluate((element) => element.scrollTop),
          )
          .toBeGreaterThan(scrollTopBeforeDrag / 2);

        // Stage A: narrow the 98-row CSV to one match via search, then add it —
        // avoids asserting exact counts against a virtualized list.
        await roster.search('Charles');
        await expect(roster.resultsBadge).toBeVisible();
        await roster.addNode('Charles');
        await expect(roster.getAddedNode('Charles')).toBeVisible();

        await interview.next();

        // Stage B: sort by Age. If the CSV strings "9"/"10"/"11"/"2" were
        // compared lexically instead of numerically, the order would read
        // 10, 11, 2, 9.
        await expect(stage.getPrompt(/Stage B/)).toBeVisible();
        await roster.sortBy('Age');
        await expect
          .poll(() => roster.sourceLabels())
          .toEqual(['Leo Two', 'Ivy Nine', 'Jax Ten', 'Kim Eleven']);

        await expect(roster.sortButton('Age')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      },
    },

    {
      id: 'roster-dataSource-missing-asset-error',
      covers: ['dataSource=error', 'externalDataError'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        personType.addVariable({ name: 'age', type: 'number' });
        personType.addVariable({ name: 'location', type: 'text' });

        // The schema (schema.ts:418) rejects a NameGeneratorRoster whose
        // dataSource is absent from the manifest, so a literally-unregistered
        // id cannot exercise the RUNTIME load-error UI. Instead register a real
        // network asset whose file is malformed JSON: it passes schema
        // validation but `loadExternalData` throws when it calls `.json()`,
        // driving `useExternalData` into its error state and rendering
        // NameGeneratorRoster's ErrorMessage.
        synth.addAsset({
          id: 'rosterBroken',
          name: 'Broken Roster',
          type: 'network',
          source: 'roster-broken.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Broken roster',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'rosterBroken',
        });
        synth.setInterfaceText(
          'messages',
          'externalDataError',
          EXTERNAL_DATA_ERROR,
        );
        stage.addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [
        {
          assetId: 'rosterBroken',
          name: 'Broken Roster',
          type: 'network',
          source: 'roster-broken.json',
          localPath: path.join(DATA_DIR, 'roster-broken.json'),
        },
      ],
      run: async ({ page, interview, protocol }) => {
        await expect(
          page.getByRole('heading', { name: 'Something went wrong' }),
        ).toBeVisible();
        await expect(page.getByText(EXTERNAL_DATA_ERROR)).toBeVisible();
        await expect(
          page.getByText('External data could not be loaded.'),
        ).toHaveCount(0);

        const state = await protocol.getNetworkState(interview.interviewId);
        expect(state?.nodes).toEqual([]);
      },
    },

    {
      id: 'roster-sort-order-omitted-desc-and-insertion',
      covers: ['sortOptions.sortOrder', 'sortOptions.sortOrder=existingOrder'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const nameVar = personType.addVariable({ name: 'name', type: 'text' });
        personType.addVariable({ name: 'age', type: 'number' });
        personType.addVariable({ name: 'location', type: 'text' });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        // Stage 1: no sortOptions → insertion (data-file) order preserved.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Insertion order',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        // Stage 2: name descending.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Name descending',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
            sortOptions: {
              sortOrder: [{ property: nameVar.id, direction: 'desc' }],
            },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        // Stage 3: Existing order, descending.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Insertion descending',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
            functions: EXISTING_ORDER_FUNCTIONS,
            sortOptions: {
              sortOrder: [{ function: EXISTING_ORDER, direction: 'desc' }],
            },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, interview }) => {
        const roster = new NameGeneratorRosterFixture(page);

        // Stage 1: data-file order.
        await expect
          .poll(() => roster.sourceLabels())
          .toEqual([
            'Cara Chen',
            'Amy Adams',
            'Finn Frost',
            'Ben Brown',
            'Drew Diaz',
            'Elle Evans',
          ]);

        await interview.next();

        // Stage 2: name descending.
        await expect
          .poll(() => roster.sourceLabels())
          .toEqual([
            'Finn Frost',
            'Elle Evans',
            'Drew Diaz',
            'Cara Chen',
            'Ben Brown',
            'Amy Adams',
          ]);

        await interview.next();

        // Stage 3: the reverse of the order of the rows in the data file.
        await expect
          .poll(() => roster.sourceLabels())
          .toEqual([
            'Elle Evans',
            'Drew Diaz',
            'Ben Brown',
            'Finn Frost',
            'Amy Adams',
            'Cara Chen',
          ]);
      },
    },

    {
      id: 'roster-sortable-properties-ordinal-hierarchy',
      covers: ['sortOptions.sortableProperties'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const nameVar = personType.addVariable({ name: 'name', type: 'text' });
        const closenessVar = personType.addVariable({
          name: 'closeness',
          type: 'ordinal',
          options: [
            { value: 'very-close', label: 'Very close' },
            { value: 'close', label: 'Close' },
            { value: 'not-close', label: 'Not close' },
          ],
        });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Sort by closeness hierarchy',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
          sortOptions: {
            sortOrder: [{ property: nameVar.id, direction: 'asc' }],
            sortableProperties: [
              { label: 'Closeness', variable: closenessVar.id },
              { label: 'Name', variable: nameVar.id },
            ],
          },
        });
        stage.addPrompt({ text: 'Please add the people closest to you.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page }) => {
        const roster = new NameGeneratorRosterFixture(page);

        // Wait for the roster to finish loading before sorting.
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(6);

        // 1st click: ascending by hierarchy (very-close ranked first).
        await roster.sortBy('Closeness');
        await expect(roster.sortButton('Closeness')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(roster.sortButton('Closeness')).toHaveAccessibleName(
          /\(ascending\)/,
        );

        // The two 'very-close' people (Cara, Finn) sort ahead of the
        // alphabetically-first 'Amy Adams', proving the hierarchy (not
        // alphabetical) order is used.
        await expect
          .poll(async () => new Set((await roster.sourceLabels()).slice(0, 2)))
          .toEqual(new Set(['Cara Chen', 'Finn Frost']));

        // 2nd click: descending — the very-close pair now sorts last.
        await roster.sortBy('Closeness');
        await expect(roster.sortButton('Closeness')).toHaveAccessibleName(
          /\(descending\)/,
        );
        await expect
          .poll(async () => new Set((await roster.sourceLabels()).slice(-2)))
          .toEqual(new Set(['Cara Chen', 'Finn Frost']));
      },
    },

    {
      id: 'roster-search-presence-and-fuzziness',
      covers: [
        'panelTitle',
        'searchOptions',
        'searchOptions.fuzziness',
        'searchLabel',
      ],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const nameVar = personType.addVariable({ name: 'name', type: 'text' });
        const locationVar = personType.addVariable({
          name: 'location',
          type: 'text',
        });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        // Stage A: search enabled with fuzziness, under a heading of the
        // protocol's own.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Search enabled',
            panelTitle: 'People from your class',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
            searchOptions: {
              fuzziness: 0.4,
              matchProperties: [nameVar.id, locationVar.id],
            },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });
        synth.setInterfaceText('search', 'searchLabel', SEARCH_LABEL);

        // Stage B: no searchOptions → no searchbox rendered at all.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Search absent',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, interview }) => {
        const roster = new NameGeneratorRosterFixture(page);

        // Stage A's panel is headed by the stage's own title, not the one
        // Network Canvas supplies.
        await expect(
          page.getByRole('heading', { name: 'People from your class' }),
        ).toBeVisible();
        await expect(
          page.getByRole('heading', { name: 'Available to add' }),
        ).toHaveCount(0);

        // The search box carries the stage's own label as its placeholder.
        await expect(roster.filterInput).toHaveAttribute(
          'placeholder',
          SEARCH_LABEL,
        );

        // Stage A: a name query narrows the roster (some, not all, match).
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(6);
        await roster.search('Cara Chen');
        await expect(roster.resultsBadge).toBeVisible();
        const badgeText = (await roster.resultsBadge.textContent()) ?? '';
        const count = Number(/(\d+)/.exec(badgeText)?.[1]);
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(6);
        await expect
          .poll(async () => (await roster.sourceLabels())[0])
          .toBe('Cara Chen');

        await interview.next();

        // Stage B: without searchOptions the CollectionFilterInput never renders.
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(6);
        await expect(roster.filterInput).toHaveCount(0);
      },
    },

    {
      id: 'roster-search-matchProperties-scoping',
      covers: ['searchOptions.matchProperties', 'searchNoMatch'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const locationVar = personType.addVariable({
          name: 'location',
          type: 'text',
        });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        // Search scoped to 'location' only.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Match location only',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
            searchOptions: {
              fuzziness: 0.2,
              matchProperties: [locationVar.id],
            },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });
        synth.setInterfaceText('search', 'searchNoMatch', SEARCH_NO_MATCH);

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page }) => {
        const roster = new NameGeneratorRosterFixture(page);

        // 'Drew' exists only in the name column, so a location-scoped search
        // finds nothing.
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(6);
        await roster.search('Drew');
        await expect(page.getByText(SEARCH_NO_MATCH)).toBeVisible();
        await expect(roster.emptyState).toHaveCount(0);
        // The other half of the pair below: a genuine search miss must still
        // say so, and must not be reported as an exhausted roster.
        await expect(roster.nothingLeftState).toHaveCount(0);
      },
    },

    {
      id: 'roster-exhausted-empty-state',
      covers: ['exhausted-roster-empty-state', 'allAddedNotice'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        const nameVar = personType.addVariable({ name: 'name', type: 'text' });
        const locationVar = personType.addVariable({
          name: 'location',
          type: 'text',
        });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-pair.json',
        });
        synth.addAsset({
          id: 'emptyRoster',
          name: 'Empty Roster',
          type: 'network',
          source: 'roster-empty.json',
        });

        // Stage A: search IS configured, so the filter input is on screen
        // throughout — the harder case for telling the two empty states apart,
        // and the one the report describes.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Add everyone',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'jsonRoster',
            searchOptions: {
              fuzziness: 0.4,
              matchProperties: [nameVar.id, locationVar.id],
            },
            wording: { allAddedNotice: ALL_ADDED_NOTICE },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        // Stage B: a roster file that loaded successfully and contains no
        // entries. Nothing was searched and nothing was added, so neither of
        // the other two messages is true of it.
        synth
          .addStage('NameGeneratorRoster', {
            label: 'Empty roster',
            subject: { entity: 'node', types: [personType.id] },
            dataSource: 'emptyRoster',
            wording: { allAddedNotice: ALL_ADDED_NOTICE },
          })
          .addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterPairAsset('jsonRoster'), rosterEmptyAsset('emptyRoster')],
      /**
       * #1400: a roster whose entries had all been added told the participant
       * "Nothing matched your search term." — with no search term entered, and
       * on stages that have no search at all. The panel is empty for three
       * different reasons and only one of them is a search; all three are
       * exercised here.
       *
       * Adds are drag-only (`onDrop={handleAddNode}`), so this drives the
       * keyboard DnD path the fixture uses everywhere else.
       */
      run: async ({ page, interview }) => {
        const roster = new NameGeneratorRosterFixture(page);
        // The stage's own notice, which replaces Network Canvas's on both stages.
        const nothingLeft = page.getByText(ALL_ADDED_NOTICE);

        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(2);
        await roster.addNode('Cara Chen');
        await roster.addNode('Amy Adams');

        await expect(nothingLeft).toBeVisible();
        await expect(roster.nothingLeftState).toHaveCount(0);
        await expect(roster.emptyState).toHaveCount(0);

        // Removing one puts the roster back to a normal, non-empty state — the
        // message is a report on the panel, not a latch.
        await roster.removeNode('Amy Adams');
        await expect(nothingLeft).toHaveCount(0);
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(1);

        await interview.next();

        // Stage B: an empty file says there is nothing to add, and is not a
        // search (an empty file and an exhausted roster now share their words).
        await expect(nothingLeft).toBeVisible();
        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(0);
        await expect(roster.emptyState).toHaveCount(0);
        await expect(roster.filterInput).toHaveCount(0);
      },
    },

    {
      id: 'roster-behaviours-min-nodes',
      covers: ['behaviours.minNodes', 'minNodesNotice'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Minimum two',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
          behaviours: { minNodes: 2 },
        });
        stage.addPrompt({ text: 'Please add at least two people you know.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, interview }) => {
        const roster = new NameGeneratorRosterFixture(page);
        const rosterPanel = page.getByText('Available to add');

        await roster.addNode('Cara Chen');

        // With only one node, forward navigation is blocked and a hint on
        // Next says why; the roster panel is still on screen.
        await interview.nextButton.click();
        await expect(
          page.getByText(
            /You must create at least\s*2\s*items? before you can continue\./,
          ),
        ).toBeVisible();
        await expect(rosterPanel).toBeVisible();

        await roster.addNode('Amy Adams');

        // Two nodes satisfy minNodes → navigation advances (to the implicit
        // Finish stage) and the roster panel unmounts.
        await interview.next();
        await expect(rosterPanel).toBeHidden();
      },
    },

    {
      id: 'roster-behaviours-max-nodes',
      covers: ['behaviours.maxNodes', 'maxNodesNotice'],
      visual: true,
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Maximum two',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
          behaviours: { maxNodes: 2 },
        });
        stage.addPrompt({ text: 'Please add up to two people you know.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page }) => {
        const roster = new NameGeneratorRosterFixture(page);
        const maxNodesHint = page.getByText(
          'You have completed this task. Click the next arrow to continue.',
        );

        await roster.addNode('Cara Chen');
        await roster.addNode('Amy Adams');

        // Reaching maxNodes shows the hint on Next and disables every
        // remaining source card so no more can be added.
        await expect(maxNodesHint).toBeVisible();
        await expect(
          roster.sourceListbox.locator(
            '[role="option"]:not([aria-disabled="true"])',
          ),
        ).toHaveCount(0);

        // Removing a node drops back below the limit: the hint closes
        // (driven by the recomputed node count) AND the source cards re-enable
        // so more can be added again. Both signals exercise the disabledKeys
        // fix in fresco-ui's useSelectionState, which now calls setDisabledKeys
        // on every prop change — including back to an empty set — so the stale
        // disabled Set no longer persists after the limit is released.
        await roster.removeNode('Cara Chen');
        await expect(maxNodesHint).toBeHidden();
        await expect(
          roster.sourceListbox.locator(
            '[role="option"]:not([aria-disabled="true"])',
          ),
        ).not.toHaveCount(0);
        await roster.waitForAddedNodeLayout('Amy Adams');
      },
    },

    {
      id: 'roster-multiple-prompts-additional-attributes',
      covers: ['prompts', 'prompts[].text', 'prompts[].additionalAttributes'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        // Dedupes to the auto-seeded "name" text variable — captures its id for
        // assertions below without creating a duplicate variable.
        const nameVar = personType.addVariable({ name: 'name' });
        const verifiedVar = personType.addVariable({
          name: 'verified',
          type: 'boolean',
        });
        multiNameVarId = nameVar.id;
        multiVerifiedVarId = verifiedVar.id;

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Multi-prompt roster',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
        });
        stage.addPrompt({
          text: 'Prompt 1 of 2: people you have met in person.',
          additionalAttributes: [{ variable: verifiedVar.id, value: true }],
        });
        stage.addPrompt({
          text: 'Prompt 2 of 2: people you only know online.',
        });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, stage, interview, protocol }) => {
        const roster = new NameGeneratorRosterFixture(page);

        await expect(stage.getPrompt(/Prompt 1 of 2/)).toBeVisible();
        // Pips: one per prompt (aria-hidden, read via the data attribute).
        await expect(page.locator('[data-active]')).toHaveCount(2);

        // Add under prompt 1: its additionalAttributes (verified:true) are
        // written at creation, and the node is scoped to prompt 1.
        await roster.addNode('Cara Chen');

        const state = await protocol.getNetworkState(interview.interviewId);
        expect(state?.nodes).toHaveLength(1);
        const cara = state!.nodes[0]!;
        expect(cara[entityAttributesProperty][multiNameVarId]).toBe(
          'Cara Chen',
        );
        expect(cara[entityAttributesProperty][multiVerifiedVarId]).toBe(true);
        expect(cara.promptIDs).toHaveLength(1);

        // nextButton advances the PROMPT (not the stage) while more prompts
        // remain — the URL step is unchanged, so click directly rather than
        // interview.next() (which waits for a step change that never comes).
        await interview.nextButton.click();

        await expect(stage.getPrompt(/Prompt 2 of 2/)).toBeVisible();
        // Prompt 2 has no additionalAttributes. Its per-prompt Added-Nodes list
        // is empty (promptIDs filter) even though Cara exists network-wide —
        // proving the Added list is prompt-scoped.
        await expect(roster.addedListbox.getByRole('option')).toHaveCount(0);

        // The source panel repopulates on the prompt change — the
        // useMeasureItems reset-effect now re-measures the fresh collection
        // instead of wedging at zero rows — so a node can be added under
        // prompt 2. Amy is still available (only Cara was added).
        await roster.addNode('Amy Adams');

        const finalState = await protocol.getNetworkState(
          interview.interviewId,
        );
        expect(finalState?.nodes).toHaveLength(2);
        const byName = (name: string) =>
          finalState!.nodes.find(
            (n) => n[entityAttributesProperty][multiNameVarId] === name,
          )!;
        const caraFinal = byName('Cara Chen');
        const amy = byName('Amy Adams');

        // additionalAttributes are per-prompt: the prompt-1 node keeps
        // verified:true (written from prompt 1's additionalAttributes) while the
        // prompt-2 node never receives it — prompt 2 declares none.
        expect(caraFinal[entityAttributesProperty][multiVerifiedVarId]).toBe(
          true,
        );
        expect(amy[entityAttributesProperty][multiVerifiedVarId]).not.toBe(
          true,
        );

        // Each node is scoped to exactly its own prompt.
        expect(amy.promptIDs).toHaveLength(1);
        expect(caraFinal.promptIDs).not.toEqual(amy.promptIDs);
      },
    },

    {
      id: 'roster-remove-node-round-trip',
      covers: ['remove-node-round-trip'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Remove round trip',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
        });
        stage.addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, interview, protocol }) => {
        const roster = new NameGeneratorRosterFixture(page);

        await roster.addNode('Cara Chen');

        // Pick the added node up and hover the source panel WITHOUT dropping so
        // the "Drop here to remove" overlay can be caught mid-drag.
        await roster.beginRemoveDrag('Cara Chen');
        await expect(roster.dropOverlay).toBeVisible();

        // Complete the drop: the node is removed from the network and its card
        // reappears in the source listbox under its original label.
        await roster.dropInFlight();
        await expect(roster.getRosterNode('Cara Chen')).toBeVisible();

        const state = await protocol.getNetworkState(interview.interviewId);
        expect(state?.nodes).toEqual([]);
      },
    },

    {
      id: 'roster-encrypted-attribute-asks-no-passphrase',
      covers: ['encrypted-attribute-asks-no-passphrase'],
      build: () => {
        const synth = new SyntheticInterview();
        const personType = synth.addNodeType({ name: 'Person' });
        // Redeclaring the auto-seeded "name" variable with encrypted:true
        // mutates its existing codebook entry (addVariableToNodeType dedupe).
        // A data file is stored without encryption, so its "name" column
        // cannot be stored in it, and the stage's mapping leaves it out.
        personType.addVariable({
          name: 'name',
          type: 'text',
          encrypted: true,
        });

        synth.addAsset({
          id: 'jsonRoster',
          name: 'JSON Roster',
          type: 'network',
          source: 'roster-small.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Encrypted names',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'jsonRoster',
        });
        stage.addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [rosterSmallAsset('jsonRoster')],
      run: async ({ page, interview, protocol }) => {
        const roster = new NameGeneratorRosterFixture(page);
        const firstOption = roster.sourceListbox.getByRole('option').first();

        // Nothing that the stage stores is encrypted, so the roster asks
        // for no passphrase and every card can be chosen. The names are not
        // stored, so each card shows the starting Label's "Node" and its
        // position in the roster list.
        await expect(firstOption).toHaveAccessibleName('Node 1');
        await expect(firstOption).not.toHaveAttribute('aria-disabled', 'true');
        await expect(new AnonymisationFixture(page).prompter()).toBeHidden();

        await roster.addNode('Node 1');
        await expect(roster.getAddedNode('Node 1')).toBeVisible();
        const state = await protocol.getNetworkState(interview.interviewId);
        expect(state?.nodes).toHaveLength(1);
        // The mapping is empty, so the node stores no attribute at all.
        expect(state!.nodes[0]![entityAttributesProperty]).toEqual({});
      },
    },

    {
      id: 'roster-column-mapping-default-label',
      covers: ['columnMapping', 'column-mapping-default-label'],
      build: () => {
        const synth = new SyntheticInterview();
        // The node type's starting Label reads the attribute that the stage
        // maps the file's name column to. The file's other column is not
        // mapped, so it is not stored on the nodes.
        const personType = synth.addNodeType({ name: 'Person' });
        const fullNameVar = personType.addVariable({
          name: 'Full name',
          type: 'text',
        });
        fullNameVarId = fullNameVar.id;

        synth.addAsset({
          id: 'rosterUnmappedColumns',
          name: 'Roster with unmapped columns',
          type: 'network',
          source: 'roster-uuid-mismatch.json',
        });

        const stage = synth.addStage('NameGeneratorRoster', {
          label: 'Column mapping',
          subject: { entity: 'node', types: [personType.id] },
          dataSource: 'rosterUnmappedColumns',
          columnMapping: [
            { column: 'mismatched-uuid-name', variable: fullNameVar.id },
          ],
        });
        stage.addPrompt({ text: 'Please add anyone you recognise.' });

        return synth;
      },
      assets: [
        {
          assetId: 'rosterUnmappedColumns',
          name: 'Roster with unmapped columns',
          type: 'network',
          source: 'roster-uuid-mismatch.json',
          localPath: path.join(DATA_DIR, 'roster-uuid-mismatch.json'),
        },
      ],
      run: async ({ page, interview, protocol }) => {
        const roster = new NameGeneratorRosterFixture(page);

        await expect(roster.sourceListbox.getByRole('option')).toHaveCount(3);

        // The starting Label finds the mapped name; the row with no name is
        // labelled by its place in the roster list.
        expect(await roster.sourceLabels()).toEqual([
          'Alice Smith',
          'Bob Jones',
          'Node 3',
        ]);

        // A node added from the roster carries only the mapped column.
        await roster.addNode('Alice Smith');
        await expect(roster.getAddedNode('Alice Smith')).toBeVisible();
        const state = await protocol.getNetworkState(interview.interviewId);
        const alice = state!.nodes[0]!;
        expect(alice[entityAttributesProperty]).toEqual({
          [fullNameVarId]: 'Alice Smith',
        });
      },
    },
  ],
};
