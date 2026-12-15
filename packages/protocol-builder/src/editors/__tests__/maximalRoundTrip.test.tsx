import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  collectLocalizedStringsFromSchema,
  dynamicValueNameFor,
  PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT,
  stageSchema,
  type StageType,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';

import { stageEditorRegistry } from '../../stageEditorRegistry.ts';
import {
  loadFixtureStage,
  type FixtureStageId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../testing/renderStageEditor.tsx';
import { testId, testVariableId } from '../../testing/testId.ts';
import { openStageWording } from '../family-pedigree/__tests__/editorFixtures.ts';
import {
  addFamilyMemberVariables,
  EVERY_PEDIGREE_WORD,
  RELATIVES_NOT_RECORDED_VARIABLE,
  RESEARCHER_TRACKER_TEXT,
} from '../family-pedigree/__tests__/pedigreeFixtures.ts';
import { schemaKeysFor } from './schemaKeys.ts';

/** See each editor's own test for why the rich-text editor is stood in for. */
vi.mock('../../fields/RichTextField.tsx', () => ({
  default: ({
    id,
    name,
    value,
    onChange,
  }: Readonly<{
    id?: string;
    name?: string;
    value?: unknown;
    onChange?: (next: string) => void;
  }>) => (
    <input
      id={id}
      name={name}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const knowsVariable = (name: string) =>
  fixtureVariableId({ entity: 'edge', typeName: 'knows' }, name);
const FM_OCCUPATION = testVariableId('fm_occupation');
const RELATIVES_NOT_RECORDED = testVariableId('relativesNotRecorded');
const HAS_HEART_DISEASE = testVariableId('has_heart_disease');
const FM_RELATIONSHIP = testVariableId('fm_relationship');

const nodeFilter = (name: string) => ({
  join: 'AND' as const,
  rules: [
    {
      type: 'node' as const,
      id: testId(`rule-${name}`),
      options: { type: PERSON, operator: 'EXISTS' as const },
    },
  ],
});

const edgeFilter = (name: string) => ({
  join: 'AND' as const,
  rules: [
    {
      type: 'edge' as const,
      id: testId(`rule-${name}`),
      options: { type: KNOWS, operator: 'EXISTS' as const },
    },
  ],
});

const skipLogic = {
  action: 'SHOW' as const,
  filter: nodeFilter('skip-logic'),
  destination: { type: 'finish' as const },
};

type MaximalStage = Readonly<{
  /** Names the case, and is what a failure reports. */
  interfaceName: string;
  type: StageType;
  /**
   * The fixture stage this one stands in for, where opening it as a stage of
   * its own would clash with that one: a second Family Pedigree may not
   * manage the gender identity attribute the fixture's pedigree manages.
   */
  stageId?: string;
  /** Every key this interface's schema offers, filled in. */
  fields: SectionDoc;
  /**
   * Something to wait for, so the editor has finished mounting.
   *
   * Left out, the stage name control is waited for instead: it is the one
   * control every interface's editor has, and the outline wait in the body
   * covers the sections that come after it.
   */
  settle?: () => Promise<unknown>;
  /** Files the stage shows that the fixture protocol does not contain. */
  assets?: Readonly<Record<string, SectionDoc>>;
  /** Puts in place what the stage needs that the fixture protocol lacks. */
  prepare?: (harness: StageEditorHarness) => void;
  /** Opens what holds fields only while it is open, once the editor is up. */
  reveal?: (harness: StageEditorHarness) => Promise<void>;
  /**
   * Keys the interface's schema has and its editor has no section for yet.
   * They round-trip untouched, so a researcher cannot see or change them;
   * naming one here is the way to say so rather than to claim it is owned.
   */
  unowned?: readonly string[];
  /**
   * Keys the interface's schema has that no valid stage of it can carry: a
   * dynamic attribute on a stage with no text that can show one, which the
   * protocol refuses and a save drops, and the condition that only the
   * dynamic attribute tests, which a save drops with it.
   */
  unusable?: readonly string[];
}>;

const stageName = () => screen.findByRole('textbox', { name: 'Stage name' });

/**
 * A maximal stage built from the fixture's own stage of that interface, with
 * the keys the fixture leaves out filled in here.
 *
 * The cases written out in full below came first and are kept that way: they
 * seed corners the fixture does not have at all. But writing twenty of them
 * by hand would be twenty more configurations to keep true, and the fixture
 * already holds one plausible configuration per interface that Architect's own
 * end-to-end suites drive. So the rest start from it and add only what it is
 * missing — which is a much shorter thing to read, and a much shorter thing to
 * be wrong about. `hasEverySchemaKey` below holds the result to the schema
 * either way, so a key added to an interface fails both kinds of case.
 */
const fixtureMaximal = (
  stageId: FixtureStageId,
  missingFromTheFixture: SectionDoc,
): SectionDoc => ({
  ...loadFixtureStage(stageId).fields,
  ...missingFromTheFixture,
});

/** The fixture narrative's presets, as plain objects to add a key to. */
const narrativePresetsOfFixture = (): Record<string, unknown>[] => {
  const presets = loadFixtureStage('narrative-1').fields.presets;
  return Array.isArray(presets)
    ? presets.flatMap((preset: unknown) =>
        typeof preset === 'object' && preset !== null ? [{ ...preset }] : [],
      )
    : [];
};

/** The fixture's map options, as a plain object to add a key to. */
const mapOptionsOfFixture = (): Record<string, unknown> => {
  const options = loadFixtureStage('geospatial-1').fields.mapOptions;
  return typeof options === 'object' && options !== null ? { ...options } : {};
};

const CONSENTED = testId('condition/consented');
const NAME_INITIALS = testId('function/name-initials');

/** What every stage may carry, and no fixture stage does. */
const EVERY_STAGE = {
  interviewScript: 'Read this to the participant before you begin.',
  skipLogic,
  // Tested by a logic block, and by nothing else: a save keeps it while the
  // stage's text tests it (`withTheDefinitionsUsed`), and drops it otherwise.
  conditions: {
    [CONSENTED]: {
      rules: [
        {
          id: testId('consented-rule'),
          type: 'ego',
          options: {
            attribute: fixtureVariableId('ego', 'ego_name'),
            operator: 'EXISTS',
          },
        },
      ],
    },
  },
  // The participant's initials, which the stage's text shows
  // (`withTheDefinitionsUsed`).
  functions: {
    [NAME_INITIALS]: {
      function: 'initials',
      from: {
        value: dynamicValueNameFor({
          kind: 'attribute',
          role: 'ego',
          variableId: fixtureVariableId('ego', 'ego_name'),
        }),
      },
    },
  },
};

const MAXIMAL_STAGES: MaximalStage[] = [
  {
    interfaceName: 'Information',
    type: 'Information',
    fields: {
      label: { 'en-US': 'Information' },
      content: {
        'en-US': [
          '# Welcome',
          '',
          'Welcome to this interview.',
          '',
          '![A map of the regions.](asset:rubberduck?size=large&autoplay=false&loop=false)',
        ].join('\n'),
      },
      interviewScript: 'Read this aloud.',
      skipLogic,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
    },
    assets: {
      rubberduck: { name: 'Regions map', type: 'image', source: 'map.png' },
    },
    settle: stageName,
  },
  {
    interfaceName: 'EgoForm',
    type: 'EgoForm',
    fields: {
      label: { 'en-US': 'Ego Form' },
      interviewScript: 'Ask about them.',
      skipLogic,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
      form: formOf(
        [
          {
            id: testId('field-1'),
            variable: fixtureVariableId('ego', 'ego_name'),
            prompt: { 'en-US': 'What is your name?' },
            hint: { 'en-US': 'Your full name.' },
            showValidationHints: true,
            inline: true,
          },
        ],
        { locale: 'en-US', before: '## Introduction\n\nA few questions.' },
      ),
    },
    settle: stageName,
  },
  {
    interfaceName: 'AlterForm',
    type: 'AlterForm',
    fields: {
      label: { 'en-US': 'Alter Form' },
      interviewScript: 'Ask about each person.',
      skipLogic,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
      filter: nodeFilter('stage'),
      subject: { entity: 'node', types: [PERSON] },
      form: formOf(
        [
          {
            id: testId('field-1'),
            variable: personVariable('relationship_to_ego'),
            prompt: { 'en-US': 'Relationship?' },
            hint: { 'en-US': 'How you know them.' },
            showValidationHints: true,
            inline: true,
          },
        ],
        { locale: 'en-US' },
      ),
    },
    settle: stageName,
  },
  {
    interfaceName: 'AlterEdgeForm',
    type: 'AlterEdgeForm',
    fields: {
      label: { 'en-US': 'Alter Edge Form' },
      interviewScript: 'Ask about each relationship.',
      skipLogic,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
      filter: edgeFilter('stage'),
      subject: { entity: 'edge', type: KNOWS },
      form: formOf(
        [
          {
            id: testId('field-1'),
            variable: knowsVariable('edgeNotes'),
            prompt: { 'en-US': 'Any notes?' },
            hint: { 'en-US': 'Free text.' },
            showValidationHints: true,
            inline: true,
          },
        ],
        { locale: 'en-US' },
      ),
    },
    settle: stageName,
  },
  {
    interfaceName: 'NameGenerator',
    type: 'NameGenerator',
    fields: {
      label: { 'en-US': 'Name Generator' },
      interviewScript: 'Guidance.',
      skipLogic,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
      subject: { entity: 'node', types: [PERSON] },
      form: {
        title: { 'en-US': 'Add a person' },
        ...formOf(
          [
            {
              id: testId('field-1'),
              variable: personVariable('name'),
              prompt: { 'en-US': 'What is their name?' },
              hint: { 'en-US': 'Their first name.' },
              showValidationHints: true,
              inline: true,
            },
          ],
          { locale: 'en-US' },
        ),
      },
      prompts: [
        {
          id: testId('name-generator-prompt-1'),
          text: { 'en-US': 'Who are the people you know?' },
          additionalAttributes: [
            {
              id: testId('additional-attribute-1'),
              variable: personVariable('flagged'),
              value: true,
            },
          ],
        },
      ],
      panels: [
        {
          id: testId('panel-1'),
          title: { 'en-US': 'People you named earlier' },
          dataSource: 'existing',
          filter: nodeFilter('panel-1'),
        },
        {
          id: testId('panel-2'),
          title: { 'en-US': 'From the roster' },
          dataSource: 'roster_data',
          columnMapping: [{ column: 'name', variable: personVariable('name') }],
        },
      ],
      behaviours: { minNodes: 1, maxNodes: 8 },
      minNodesNotice: {
        'en-US':
          '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        'en-US':
          'You have completed this task. Click the next arrow to continue.',
      },
    },
    settle: () => screen.findByRole('textbox', { name: 'Dialog title' }),
  },
];

/**
 * The other fifteen, from the fixture's own stages plus what they are
 * missing.
 *
 * The gaps are not evenly spread. `filter` is absent from ten of the fixture
 * stages and `interviewScript`/`skipLogic` from all of them, so those
 * three are most of what is added here — and they are exactly the keys a
 * shared section owns, which is to say the keys an editor is most likely to
 * leave off its own section list and never notice.
 */
const FIXTURE_MAXIMAL_STAGES: MaximalStage[] = [
  {
    interfaceName: 'NameGeneratorQuickAdd',
    type: 'NameGeneratorQuickAdd',
    stageId: fixtureStageId('name-generator-quick-add-1'),
    fields: fixtureMaximal('name-generator-quick-add-1', {
      ...EVERY_STAGE,
      behaviours: { minNodes: 1, maxNodes: 6 },
      panels: [
        {
          id: testId('quick-add-panel-1'),
          title: { 'en-US': 'People you named earlier' },
          dataSource: 'existing',
          filter: nodeFilter('quick-add-panel-1'),
        },
        // A panel reading a data file is what shows its error words.
        {
          id: testId('quick-add-panel-2'),
          title: { 'en-US': 'From the roster' },
          dataSource: 'roster_data',
          columnMapping: [{ column: 'name', variable: personVariable('name') }],
        },
      ],
      minNodesNotice: {
        'en-US':
          '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        'en-US':
          'You have completed this task. Click the next arrow to continue.',
      },
    }),
  },
  {
    interfaceName: 'NameGeneratorRoster',
    type: 'NameGeneratorRoster',
    stageId: fixtureStageId('name-generator-roster-1'),
    fields: fixtureMaximal('name-generator-roster-1', EVERY_STAGE),
  },
  {
    interfaceName: 'LanguageChooser',
    type: 'LanguageChooser',
    stageId: fixtureStageId('language-chooser-1'),
    fields: fixtureMaximal('language-chooser-1', EVERY_STAGE),
  },
  {
    // Every stage may carry skip logic but this one: every route through the
    // interview ends at a finish stage.
    interfaceName: 'FinishSession',
    type: 'FinishSession',
    stageId: fixtureStageId('finish'),
    fields: fixtureMaximal('finish', {
      interviewScript: EVERY_STAGE.interviewScript,
      conditions: EVERY_STAGE.conditions,
      functions: EVERY_STAGE.functions,
    }),
  },
  {
    interfaceName: 'Sociogram',
    type: 'Sociogram',
    stageId: fixtureStageId('sociogram-1'),
    fields: fixtureMaximal('sociogram-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
    }),
  },
  {
    interfaceName: 'NetworkComposer',
    type: 'NetworkComposer',
    stageId: fixtureStageId('network-composer-1'),
    fields: fixtureMaximal('network-composer-1', {
      ...EVERY_STAGE,
      nodes: [
        {
          id: testId('composer-node-1'),
          subject: { entity: 'node', type: PERSON },
          label: { 'en-US': 'Person' },
          quickAdd: personVariable('composerName'),
          form: {
            fields: [
              {
                id: testId('composer-field-1'),
                variable: personVariable('relationship_to_ego'),
                component: 'Text',
                label: { 'en-US': 'How you know them' },
                hint: { 'en-US': 'In a word or two.' },
                showValidationHints: true,
              },
            ],
          },
        },
      ],
      convexHullVariable: personVariable('contactType'),
      behaviours: { automaticLayout: true },
      edges: [
        {
          id: testId('composer-edge-1'),
          subject: { entity: 'edge', type: KNOWS },
          label: { 'en-US': 'Connection' },
          form: {
            fields: [
              {
                id: testId('composer-edge-field-1'),
                variable: knowsVariable('closeness'),
                component: 'LikertScale',
                label: { 'en-US': 'How close are you?' },
              },
            ],
          },
        },
      ],
    }),
  },
  {
    interfaceName: 'DyadCensus',
    type: 'DyadCensus',
    stageId: fixtureStageId('dyad-census-1'),
    fields: fixtureMaximal('dyad-census-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
    }),
  },
  {
    interfaceName: 'TieStrengthCensus',
    type: 'TieStrengthCensus',
    stageId: fixtureStageId('tie-strength-census-1'),
    fields: fixtureMaximal('tie-strength-census-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
    }),
  },
  {
    interfaceName: 'OneToManyDyadCensus',
    type: 'OneToManyDyadCensus',
    stageId: fixtureStageId('one-to-many-dyad-census-1'),
    fields: fixtureMaximal('one-to-many-dyad-census-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
    }),
  },
  {
    interfaceName: 'OrdinalBin',
    type: 'OrdinalBin',
    stageId: fixtureStageId('ordinal-bin-1'),
    fields: fixtureMaximal('ordinal-bin-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
      behaviours: { interactionMode: 'select', requireCompletePlacement: true },
      unplacedNodesNotice: { 'en-US': 'Place everyone to continue.' },
    }),
  },
  {
    interfaceName: 'CategoricalBin',
    type: 'CategoricalBin',
    stageId: fixtureStageId('categorical-bin-1'),
    fields: fixtureMaximal('categorical-bin-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
      behaviours: { interactionMode: 'select', requireCompletePlacement: true },
      unplacedNodesNotice: { 'en-US': 'Place everyone to continue.' },
    }),
  },
  {
    interfaceName: 'Narrative',
    type: 'Narrative',
    // A narrative has no filter of its own: each preset narrows the network
    // for itself, so the first preset carries one.
    stageId: fixtureStageId('narrative-1'),
    fields: fixtureMaximal('narrative-1', {
      ...EVERY_STAGE,
      presets: narrativePresetsOfFixture().map((preset, index) =>
        index === 0 ? { ...preset, filter: nodeFilter('preset') } : preset,
      ),
    }),
  },
  {
    interfaceName: 'Geospatial',
    type: 'Geospatial',
    stageId: fixtureStageId('geospatial-1'),
    fields: fixtureMaximal('geospatial-1', {
      ...EVERY_STAGE,
      filter: nodeFilter('stage'),
      // Searching is offered.
      mapOptions: {
        ...mapOptionsOfFixture(),
        allowSearch: true,
      },
      outsideAreasLabel: { 'en-US': 'Outside selectable areas' },
    }),
  },
  {
    interfaceName: 'FamilyPedigree',
    type: 'FamilyPedigree',
    stageId: fixtureStageId('family-pedigree-1'),
    reveal: (harness) => openStageWording(harness),
    fields: fixtureMaximal('family-pedigree-1', {
      ...EVERY_STAGE,
      nodeConfiguration: {
        ...(loadFixtureStage('family-pedigree-1').fields
          .nodeConfiguration as SectionDoc),
        relationshipToParticipantAttribute: FM_RELATIONSHIP,
      },
      form: formOf(
        [
          {
            id: testId('field-1'),
            variable: FM_OCCUPATION,
            prompt: { 'en-US': 'What do they do?' },
          },
        ],
        { locale: 'en-US' },
      ),
      completeness: {
        scope: 'thirdDegree',
        enforcement: 'recommended',
        relativesNotRecordedAttribute: RELATIVES_NOT_RECORDED,
        ...RESEARCHER_TRACKER_TEXT,
      },
      framing: 'participantPreference',
      wording: EVERY_PEDIGREE_WORD,
      nominationPrompts: [
        {
          id: testId('nomination-1'),
          text: { 'en-US': 'Who in your family has had heart disease?' },
          attribute: HAS_HEART_DISEASE,
          onlyForSexAssignedAtBirth: 'female',
        },
      ],
    }),
    // Every attribute the fixture's person type carries is bound to one of the
    // pedigree's own slots, so the attribute its extra field collects arrives
    // the way a collaborator's would.
    prepare: (harness) =>
      addFamilyMemberVariables(harness, {
        [FM_OCCUPATION]: {
          name: 'fm_occupation',
          type: 'text',
          component: 'Text',
        },
        [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
        [HAS_HEART_DISEASE]: { name: 'has_heart_disease', type: 'boolean' },
        [FM_RELATIONSHIP]: {
          name: 'fm_relationship',
          type: 'categorical',
          options: PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT.map((value) => ({
            id: testId(`option/fm_relationship/${value}`),
            value,
            label: { 'en-US': value },
          })),
        },
      }),
  },
  {
    interfaceName: 'NarrativePedigree',
    type: 'NarrativePedigree',
    stageId: fixtureStageId('narrative-pedigree-1'),
    fields: fixtureMaximal('narrative-pedigree-1', {
      ...EVERY_STAGE,
      showAtRiskStatuses: true,
      conditionText: {
        selectCondition: { 'en-US': 'Select a condition' },
        snapshotCondition: { 'en-US': '{title}: {condition}' },
        snapshotInheritance: {
          'en-US': '{title}: {condition} — inheritance for {name}',
        },
      },
    }),
  },
  {
    interfaceName: 'Anonymisation',
    type: 'Anonymisation',
    stageId: fixtureStageId('anonymisation-1'),
    fields: fixtureMaximal('anonymisation-1', EVERY_STAGE),
  },
];

/**
 * Every key each interface's schema offers, opened in the real editor and
 * saved without a single edit.
 *
 * The per-editor round trips each open ONE fixture stage, which holds a
 * plausible configuration rather than an exhaustive one — so a key no section
 * renders, or renders and then rewrites, can sit unnoticed in a corner of the
 * schema nothing in the fixture exercises. This seeds the corners.
 *
 * The claims themselves are `roundTrip`'s, not this file's: what is on SCREEN
 * (a key nothing has a field for survives untouched by design, so no
 * comparison can ever see it) and what came BACK (a key the editor renders can
 * still be dropped, rewritten, or invented by the save). Asked through the
 * shared helper so the corners are held to the same standard as the fixture
 * stages — including its reach into nested keys, which is where a maximal
 * stage has most of its content.
 */
/**
 * `fields` with `replace` made of the English of the text at `path`.
 */
const withTextAt = (
  fields: SectionDoc,
  path: readonly (string | number)[],
  replace: (english: string) => string,
): SectionDoc => {
  const write = (container: unknown, at: readonly string[]): unknown => {
    const [head, ...tail] = at;
    if (head === undefined) {
      const value =
        typeof container === 'object' && container !== null
          ? (container as Record<string, unknown>)
          : {};
      const english = value['en-US'];
      return {
        ...value,
        'en-US': replace(typeof english === 'string' ? english : ''),
      };
    }
    if (Array.isArray(container)) {
      return container.map((item, index) =>
        String(index) === head ? write(item, tail) : item,
      );
    }
    const record =
      typeof container === 'object' && container !== null
        ? (container as Record<string, unknown>)
        : {};
    return { ...record, [head]: write(record[head], tail) };
  };
  return write(fields, path.map(String)) as SectionDoc;
};

/**
 * `stage` with its function shown at the end of the first line of the first
 * text of the stage's own that can show values, and is not only a block (a
 * field or an asset alone in its paragraph), and its condition tested by a
 * logic block after the first text of several lines that can show values. A
 * save drops a function or a condition that no text uses, so a stage that
 * declares one has to use it; a stage with no text that can is left without.
 */
const withTheDefinitionsUsed = (stage: MaximalStage): MaximalStage => {
  const { type } = stage;
  let { fields } = stage;
  const unusable: string[] = [];
  const hits = collectLocalizedStringsFromSchema(
    stageSchema,
    { ...fields, type },
    'owner',
  ).filter(({ dynamicValues }) => dynamicValues !== undefined);

  if (fields.functions !== undefined) {
    const shown = `{${dynamicValueNameFor({ kind: 'function', id: NAME_INITIALS })}}`;
    const hit = hits.find(
      ({ value }) =>
        typeof value['en-US'] === 'string' && !value['en-US'].startsWith('!['),
    );
    if (hit === undefined) {
      const { functions: _unusable, ...usable } = fields;
      fields = usable;
      unusable.push('functions');
    } else {
      fields = withTextAt(fields, hit.path, (english) => {
        const [first = '', ...rest] = english.split('\n');
        return [`${first} ${shown}`, ...rest].join('\n');
      });
    }
  }

  if (fields.conditions !== undefined) {
    const tested = dynamicValueNameFor({
      kind: 'condition',
      conditionId: CONSENTED,
    });
    const hit = hits.find(
      ({ format, lines }) => format === 'markdown' && lines === 'multiple',
    );
    if (hit === undefined) {
      const { conditions: _testedByNothing, ...usable } = fields;
      fields = usable;
      unusable.push('conditions');
    } else {
      fields = withTextAt(fields, hit.path, (english) =>
        [
          english,
          `{${tested}, select, true {Thank you for agreeing.} other {Please agree first.}}`,
        ].join('\n\n'),
      );
    }
  }

  return { ...stage, fields, ...(unusable.length > 0 && { unusable }) };
};

/** Both kinds of case, as one list: nothing below cares which it is. */
const EVERY_MAXIMAL_STAGE: MaximalStage[] = [
  ...MAXIMAL_STAGES,
  ...FIXTURE_MAXIMAL_STAGES,
].map(withTheDefinitionsUsed);

describe('a maximal stage of each interface', () => {
  /**
   * The list is every interface the package registers, read off the registry.
   *
   * Without this the file is a list agreeing with itself: five cases passing,
   * fourteen interfaces with no maximal stage at all, and nothing saying so.
   * Derived from `stageEditorRegistry` rather than counted, so the interface a
   * later schema adds arrives here as a failure rather than as a gap.
   */
  it('covers every interface the package registers', () => {
    expect(EVERY_MAXIMAL_STAGE.map(({ type }) => type).toSorted()).toEqual(
      Object.keys(stageEditorRegistry).toSorted(),
    );
  });

  /**
   * And each case really is maximal, asked of the schema rather than of the
   * author.
   *
   * A case is only worth running if it carries every key the interface has: a
   * stage missing one is a stage that proves nothing about it, and the round
   * trip below would pass exactly as happily. Asserted before the mount so a
   * key added to an interface names itself here rather than surfacing as a
   * section blamed for losing something it was never given.
   */
  it.each(EVERY_MAXIMAL_STAGE)(
    '$interfaceName: carries every key its schema declares',
    ({ type, fields, unusable = [] }) => {
      expect(Object.keys(fields).toSorted()).toEqual(
        schemaKeysFor(type).filter((key) => !unusable.includes(key)),
      );
    },
  );

  it.each(EVERY_MAXIMAL_STAGE)(
    '$interfaceName: is fully editable, and saves every key unchanged',
    async ({
      type,
      stageId,
      fields,
      settle,
      assets,
      prepare,
      reveal,
      unowned = [],
    }) => {
      // No registry passed: every interface is claimed by the package's own,
      // so the dispatcher finding the editor is part of what the case shows.
      const harness = renderStageEditor({
        stage: {
          id: stageId ?? testId('stage-under-test'),
          type,
          fields,
        },
        ...(assets === undefined ? {} : { assets }),
      });
      prepare?.(harness);
      await (settle ?? stageName)();
      // Every section registers its fields on mount, and the outline is built
      // from what is registered — so a mount that has not filled the outline
      // has not finished registering.
      await waitFor(() => expect(harness.outline().length).toBeGreaterThan(2));
      await reveal?.(harness);

      // Nothing is excused unless the case says so: a maximal stage is the one
      // case where every key the interface offers must be on screen, so an
      // empty `unowned` is the whole claim about the outline.
      await harness.roundTrip({ unowned });
    },
    // Editing every key of the largest interface (Family Pedigree, with its
    // whole wording list) takes about 20 seconds on its own, the project's
    // default limit, so a busy machine timed it out.
    60_000,
  );
});
