import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { StageType } from '@codaco/protocol-validation';

import type { StageEditorRegistry } from '../../stage-editor-contract.ts';
import {
  attributeTrigger,
  FIELD_LABEL,
} from '../../testing/attributePicker.ts';
import {
  expectNoLocaleLeaks,
  protocolStrings,
} from '../../testing/localeSweep.ts';
import {
  type FixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import {
  type CodebookPatch,
  renderStageEditor,
  type StageEditorHarness,
} from '../../testing/renderStageEditor.tsx';
import { categoricalBinStageEditor } from '../categorical-bin/CategoricalBinStageEditor.ts';
import { dyadCensusStageEditor } from '../dyad-census/DyadCensusStageEditor.ts';
import { nameGeneratorQuickAddStageEditor } from '../name-generator-quick-add/NameGeneratorQuickAddStageEditor.ts';
import { nameGeneratorRosterStageEditor } from '../name-generator-roster/NameGeneratorRosterStageEditor.ts';
import { oneToManyDyadCensusStageEditor } from '../one-to-many-dyad-census/OneToManyDyadCensusStageEditor.ts';
import { ordinalBinStageEditor } from '../ordinal-bin/OrdinalBinStageEditor.ts';
import { tieStrengthCensusStageEditor } from '../tie-strength-census/TieStrengthCensusStageEditor.ts';

/**
 * The fixture's stage asks more than one prompt; these tests edit its first.
 */
const findFirstEditPrompt = async () => {
  const [first] = await screen.findAllByRole('button', { name: 'Edit prompt' });
  if (!first) throw new Error('the stage has no prompt to edit');
  return first;
};

/**
 * Family 3a's editors — the three censuses, the two bins and the two name
 * generators that are not the form-based one — asked the four questions every
 * one of them owes its schema and its researcher.
 *
 * One table rather than a file per editor, because the questions are the same
 * for all of them and the answers are data: which sections the editor
 * composes, that a fixture stage survives being opened and saved, that a stage
 * using EVERY key its schema allows survives the same, that each of a prompt's
 * optional keys is authored through a control of its own, and that a Spanish
 * researcher reads no English. What only one interface can be asked lives in
 * that editor's own test beside it.
 *
 * The file keeps the name it was opened under so the family's three steps
 * merge line by line; it now covers the whole family rather than the censuses
 * and bins alone.
 */

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);

const SUBJECT = { entity: 'node', types: [PERSON] };
const BUCKET_SORT_ORDER = [
  {
    id: testId('bucket-sort-rule-1'),
    property: personVariable('name'),
    direction: 'asc',
  },
];
/** The stage's use of Existing order, which its bin order sorts by. */
const EXISTING_ORDER = testId('existing-order');
const EXISTING_ORDER_FUNCTIONS = {
  [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
};
const BIN_SORT_ORDER = [
  {
    id: testId('bin-sort-rule-1'),
    function: EXISTING_ORDER,
    direction: 'desc',
  },
];

const FILTER = {
  join: 'AND',
  rules: [
    {
      type: 'node',
      id: testId('filter-rule-1'),
      options: {
        type: PERSON,
        attribute: personVariable('age'),
        operator: 'GREATER_THAN',
        value: 18,
      },
    },
  ],
};

const SKIP_LOGIC = {
  action: 'SKIP',
  filter: {
    join: 'OR',
    rules: [
      {
        type: 'node',
        id: testId('skip-rule-1'),
        options: { type: PERSON, operator: 'NOT_EXISTS' },
      },
    ],
  },
  destination: { type: 'finish' },
};

/** What every stage in this family carries, whatever it asks about. */
const COMMON: SectionDoc = {
  interviewScript: 'Read this aloud.',
  subject: SUBJECT,
  filter: FILTER,
  skipLogic: SKIP_LOGIC,
};

/**
 * What every census carries. A census has no node type of its own: each of
 * its prompts names the node types that it asks about.
 */
const CENSUS_COMMON: SectionDoc = {
  interviewScript: COMMON.interviewScript,
  filter: FILTER,
  skipLogic: SKIP_LOGIC,
};

/** One control a researcher writes a prompt key through. */
type Control = Readonly<{
  /**
   * What the researcher reaches for.
   *
   * `attribute` is not an ARIA role: an attribute is chosen in a list that
   * the field's select box opens, and the select box is named by the field's
   * label followed by the attribute it shows. So the picker is named here the
   * way the researcher reads it, by the label of the FIELD, and found through
   * that.
   */
  role:
    | 'textbox'
    | 'combobox'
    | 'switch'
    | 'radio'
    | 'checkbox'
    | 'attribute'
    | 'list';
  /** Its accessible name, as the researcher reads it. */
  name: string;
  /**
   * Only inside the group of this name. Two open sort orders offer an
   * `Attribute` and a `Direction` each, so the name alone names two controls.
   */
  within?: string;
  /**
   * A group toggle that has to be ON. A `Section` mounts nothing while it is
   * closed and clears what is inside it when it is closed, so a group that
   * opened switched off is a key the researcher cannot see and would lose.
   */
  checked?: true;
}>;

/** How a case rewrites one prompt key, and what the save then has to carry. */
type Rewrite = Readonly<{
  key: string;
  value: unknown;
  write: (harness: StageEditorHarness) => Promise<void>;
}>;

type EditorCase = Readonly<{
  /** Names the case, and is what a failure reports. */
  interfaceName: StageType;
  /** The stage of the shared all-interfaces protocol this editor opens. */
  stageId: FixtureStageId;
  /** The editor's own registry entry, dispatched through as a host would. */
  editor: Partial<StageEditorRegistry>;
  /** The outline a researcher reads down the side of the stage, in order. */
  sections: readonly string[];
  /**
   * The capabilities this editor offers, named in Spanish, for the locale
   * sweep to switch on.
   *
   * Named rather than found, so a section that stopped saying its own name in
   * Spanish fails the sweep instead of quietly dropping out of it — and per
   * case rather than shared, because the family's editors do not all offer the
   * same ones: neither name generator has a stage filter, and only the roster
   * has three lists chosen out of a data file.
   */
  optionalSections: readonly string[];
  /**
   * The top-level stage keys those sections have a field for, and
   * `conditions`, which every stage editor registers for the "If"s its text
   * may hold.
   */
  ownedKeys: readonly string[];
  /** A stage of this type using every key its schema allows. */
  wholeStage: SectionDoc;
  /**
   * Codebook changes the whole stage needs before the dialog opens, for a key
   * the fixture's codebook cannot support as it stands.
   */
  codebook?: CodebookPatch;
  /** The one prompt that stage holds, whose keys the dialog must author. */
  prompt: Record<string, unknown>;
  /** Which control authors each of that prompt's keys. */
  authoredBy: Readonly<Record<string, readonly Control[]>>;
  rewrite: Rewrite;
}>;

/** The two controls one open sort-order group offers, inside that group. */
const sortRuleControls = (group: string): readonly Control[] => [
  { role: 'switch', name: group, checked: true },
  { role: 'attribute', name: 'Sort by', within: group },
  { role: 'combobox', name: 'Direction', within: group },
];

const DYAD_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'Do they know each other?' },
  createEdge: KNOWS,
  nodeTypes: [PERSON],
};

const TIE_STRENGTH_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'How close?' },
  createEdge: KNOWS,
  nodeTypes: [PERSON],
  edgeVariable: fixtureVariableId(
    { entity: 'edge', typeName: 'knows' },
    'closeness',
  ),
  negativeLabel: { 'en-US': 'Not connected' },
};

/**
 * Every key a One-to-Many Dyad Census prompt allows. Its sort rules about an
 * attribute each name the node type that they order, and a rule that sorts by
 * node type, the focal node types and the focal setting need a stage that
 * shows two node types and a directed edge type.
 */
const ONE_TO_MANY_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'Who does this person know?' },
  createEdge: KNOWS,
  focalTypes: [PERSON, FAMILY_MEMBER],
  listedTypes: [PERSON, FAMILY_MEMBER],
  focalRole: 'target',
  bucketSortOrder: [
    {
      id: testId('bucket-sort-rule-1'),
      type: PERSON,
      property: personVariable('name'),
      direction: 'asc',
    },
    {
      id: testId('bucket-sort-rule-2'),
      property: '@type',
      order: [FAMILY_MEMBER, PERSON],
    },
  ],
  binSortOrder: [
    {
      id: testId('bin-sort-rule-1'),
      type: FAMILY_MEMBER,
      property: fixtureVariableId(
        { entity: 'node', typeName: 'family member' },
        'genderIdentity',
      ),
      order: ['man', 'woman'],
    },
    {
      id: testId('bin-sort-rule-2'),
      function: EXISTING_ORDER,
      direction: 'desc',
    },
  ],
};

const ORDINAL_BIN_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'How often?' },
  variable: personVariable('contactFreq'),
  color: 'ord-color-seq-1',
  bucketSortOrder: BUCKET_SORT_ORDER,
  binSortOrder: BIN_SORT_ORDER,
};

/**
 * What the two name generators in this family hold that the censuses do not.
 *
 * Neither has a `filter`: the schema gives one to every census and bin here
 * and to neither generator, which is Architect's `FilteredNodeType` /
 * `NodeType` split.
 */
const WITHOUT_FILTER: SectionDoc = {
  interviewScript: COMMON.interviewScript,
  subject: SUBJECT,
  skipLogic: SKIP_LOGIC,
};

/**
 * A side panel offering the people the interview has already named.
 *
 * It carries its own `id`, as every row in this builder's lists does: the list
 * is addressed by row identity rather than by position, and a panel without
 * one is not a row the section can render.
 */
const PANEL = {
  id: testId('panel-1'),
  title: { 'en-US': 'People you already named' },
  dataSource: 'existing',
};

/**
 * Both generators' prompts are the same shape in the schema — a question and
 * the fixed values it stamps on everyone named under it — so they are asked
 * about the same prompt and the same controls.
 */
const NAME_GENERATOR_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'Who are the people you know?' },
  additionalAttributes: [
    {
      id: testId('additional-attribute-1'),
      variable: personVariable('highlighted'),
      value: true,
    },
  ],
};

const NAME_GENERATOR_PROMPT_CONTROLS: Readonly<
  Record<string, readonly Control[]>
> = {
  text: [{ role: 'textbox', name: 'Prompt text' }],
  additionalAttributes: [
    { role: 'attribute', name: 'Create or select an attribute' },
    { role: 'radio', name: 'true', checked: true },
  ],
};

/**
 * The stamp's VALUE, rewritten through the control that authors it. The
 * attribute cell of the same row would do as well; the value is the half a
 * researcher changes without changing what the prompt is about.
 */
const REWRITE_A_STAMP: Rewrite = {
  key: 'additionalAttributes',
  value: [
    {
      id: testId('additional-attribute-1'),
      variable: personVariable('highlighted'),
      value: false,
    },
  ],
  write: async (harness) => {
    await harness.user.click(screen.getByRole('radio', { name: 'false' }));
  },
};

/**
 * Every key a Categorical Bin prompt allows, which means the follow-up bin
 * switched on: the schema's own variant rule is that a prompt carries all
 * three of the fields describing it or none of them.
 */
const CATEGORICAL_BIN_PROMPT = {
  id: testId('p1'),
  text: { 'en-US': 'What kind of contact?' },
  variable: personVariable('contactType'),
  otherVariable: personVariable('relationship_to_ego'),
  otherOptionLabel: { 'en-US': 'Something else' },
  otherVariablePrompt: { 'en-US': 'What kind of contact is it?' },
  bucketSortOrder: BUCKET_SORT_ORDER,
  binSortOrder: BIN_SORT_ORDER,
};

/**
 * Replaces a rich text field's contents the way a researcher does: into the
 * field, select what is there, type over it.
 *
 * Not `clear` then `type`. `clear` empties the editor by deleting a selection
 * it made itself, and the caret it leaves behind is outside the empty
 * paragraph, so the first character typed lands in a paragraph of its own —
 * the field then holds two paragraphs and saves as a leading space plus the
 * text. Selecting through the editor's own select-all keeps the caret the
 * editor's to place, which is what a keyboard does.
 */
const retype = async (
  harness: StageEditorHarness,
  label: string,
  text: string,
) => {
  const field = screen.getByRole('textbox', { name: label });
  await harness.user.click(field);
  await harness.user.keyboard('{Control>}a{/Control}');
  await harness.user.type(field, text);
};

const CASES: readonly EditorCase[] = [
  {
    interfaceName: 'DyadCensus',
    stageId: 'dyad-census-1',
    editor: dyadCensusStageEditor,
    sections: [
      'Filter network',
      'Prompts',
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Filtrar la red',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: ['conditions', 'functions', 'label', 'prompts'],
    wholeStage: {
      ...CENSUS_COMMON,
      label: 'Full dyad census',
      prompts: [DYAD_PROMPT],
    },
    prompt: DYAD_PROMPT,
    authoredBy: {
      text: [{ role: 'textbox', name: 'Prompt text' }],
      createEdge: [{ role: 'radio', name: 'knows', checked: true }],
      nodeTypes: [{ role: 'checkbox', name: 'person', checked: true }],
    },
    rewrite: {
      key: 'createEdge',
      value: fixtureTypeId('edge', 'family_edge'),
      write: async (harness) => {
        await harness.user.click(
          screen.getByRole('radio', { name: 'family_edge' }),
        );
      },
    },
  },
  {
    interfaceName: 'TieStrengthCensus',
    stageId: 'tie-strength-census-1',
    editor: tieStrengthCensusStageEditor,
    sections: [
      'Filter network',
      'Prompts',
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Filtrar la red',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: ['conditions', 'functions', 'label', 'prompts'],
    wholeStage: {
      ...CENSUS_COMMON,
      label: 'Full tie-strength census',
      prompts: [TIE_STRENGTH_PROMPT],
    },
    prompt: TIE_STRENGTH_PROMPT,
    authoredBy: {
      text: [{ role: 'textbox', name: 'Prompt text' }],
      createEdge: [{ role: 'radio', name: 'knows', checked: true }],
      nodeTypes: [{ role: 'checkbox', name: 'person', checked: true }],
      edgeVariable: [{ role: 'attribute', name: 'Ordinal attribute' }],
      negativeLabel: [{ role: 'textbox', name: 'Decline option' }],
    },
    rewrite: {
      key: 'negativeLabel',
      value: { 'en-US': 'Never met' },
      write: (harness) => retype(harness, 'Decline option', 'Never met'),
    },
  },
  {
    interfaceName: 'OneToManyDyadCensus',
    stageId: 'one-to-many-dyad-census-1',
    editor: oneToManyDyadCensusStageEditor,
    sections: [
      'Filter network',
      'Prompts',
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Filtrar la red',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: ['conditions', 'functions', 'label', 'prompts'],
    wholeStage: {
      ...CENSUS_COMMON,
      label: 'Full one-to-many dyad census',
      prompts: [ONE_TO_MANY_PROMPT],
      functions: EXISTING_ORDER_FUNCTIONS,
    },
    codebook: {
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    },
    prompt: ONE_TO_MANY_PROMPT,
    authoredBy: {
      text: [{ role: 'textbox', name: 'Prompt text' }],
      createEdge: [{ role: 'radio', name: 'knows', checked: true }],
      focalTypes: [
        { role: 'checkbox', name: 'person', checked: true },
        { role: 'checkbox', name: 'family member', checked: true },
      ],
      listedTypes: [
        { role: 'checkbox', name: 'person', checked: true },
        { role: 'checkbox', name: 'family member', checked: true },
      ],
      focalRole: [{ role: 'radio', name: 'The Target', checked: true }],
      bucketSortOrder: [
        ...sortRuleControls('Order of focal nodes'),
        {
          role: 'list',
          name: 'Order of node types',
          within: 'Order of focal nodes',
        },
      ],
      binSortOrder: [
        ...sortRuleControls('Order of the list'),
        { role: 'list', name: 'Order of values', within: 'Order of the list' },
      ],
    },
    rewrite: {
      key: 'bucketSortOrder',
      value: [
        {
          id: testId('bucket-sort-rule-1'),
          type: PERSON,
          property: personVariable('name'),
          direction: 'desc',
        },
        {
          id: testId('bucket-sort-rule-2'),
          property: '@type',
          order: [FAMILY_MEMBER, PERSON],
        },
      ],
      write: async (harness) => {
        const group = screen.getByRole('region', {
          name: 'Order of focal nodes',
        });
        await harness.user.selectOptions(
          within(group).getByRole('combobox', { name: 'Direction' }),
          'desc',
        );
      },
    },
  },
  {
    interfaceName: 'OrdinalBin',
    stageId: 'ordinal-bin-1',
    editor: ordinalBinStageEditor,
    sections: [
      'Node configuration',
      'Filter network',
      'Prompts',
      'Placing nodes',
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Filtrar la red',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: [
      'behaviours',
      'conditions',
      'functions',
      'label',
      'prompts',
      'subject',
    ],
    wholeStage: {
      ...COMMON,
      label: 'Full ordinal bin',
      behaviours: { interactionMode: 'select', requireCompletePlacement: true },
      unplacedNodesNotice: { 'en-US': 'Place everyone to continue.' },
      prompts: [ORDINAL_BIN_PROMPT],
      functions: EXISTING_ORDER_FUNCTIONS,
    },
    prompt: ORDINAL_BIN_PROMPT,
    authoredBy: {
      text: [{ role: 'textbox', name: 'Prompt text' }],
      variable: [
        { role: 'attribute', name: 'Attribute', within: 'Ordinal response' },
      ],
      // `ord-color-seq-1` is the first swatch of the schema's own sequence.
      color: [{ role: 'radio', name: 'Sea Green', checked: true }],
      bucketSortOrder: sortRuleControls('Bucket order'),
      binSortOrder: sortRuleControls('Bin order'),
    },
    rewrite: {
      key: 'color',
      value: 'ord-color-seq-3',
      write: async (harness) => {
        await harness.user.click(screen.getByRole('radio', { name: 'Tomato' }));
      },
    },
  },
  {
    interfaceName: 'CategoricalBin',
    stageId: 'categorical-bin-1',
    editor: categoricalBinStageEditor,
    sections: [
      'Node configuration',
      'Filter network',
      'Prompts',
      'Placing nodes',
      // The fixture's bin is placed by dragging and lets nodes stay
      // unplaced, so it shows no built-in wording.
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Filtrar la red',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: [
      'behaviours',
      'conditions',
      'functions',
      'label',
      'prompts',
      'subject',
    ],
    wholeStage: {
      ...COMMON,
      label: 'Full categorical bin',
      behaviours: { interactionMode: 'select', requireCompletePlacement: true },
      unplacedNodesNotice: { 'en-US': 'Place everyone to continue.' },
      prompts: [CATEGORICAL_BIN_PROMPT],
      functions: EXISTING_ORDER_FUNCTIONS,
    },
    prompt: CATEGORICAL_BIN_PROMPT,
    authoredBy: {
      text: [{ role: 'textbox', name: 'Prompt text' }],
      variable: [
        {
          role: 'attribute',
          name: 'Attribute',
          within: 'Categorical response',
        },
      ],
      otherVariable: [
        { role: 'switch', name: 'Follow-up other option', checked: true },
        {
          role: 'attribute',
          name: 'Other attribute',
          within: 'Follow-up other option',
        },
      ],
      otherOptionLabel: [
        {
          role: 'textbox',
          name: 'Other bin label',
          within: 'Follow-up other option',
        },
      ],
      otherVariablePrompt: [
        {
          role: 'textbox',
          name: 'Follow-up question',
          within: 'Follow-up other option',
        },
      ],
      bucketSortOrder: sortRuleControls('Bucket order'),
      binSortOrder: sortRuleControls('Bin order'),
    },
    rewrite: {
      key: 'otherOptionLabel',
      value: { 'en-US': 'Anything else' },
      write: (harness) => retype(harness, 'Other bin label', 'Anything else'),
    },
  },
  {
    interfaceName: 'NameGeneratorQuickAdd',
    stageId: 'name-generator-quick-add-1',
    editor: nameGeneratorQuickAddStageEditor,
    sections: [
      'Node configuration',
      'Quick add configuration',
      'Prompts',
      'Side panels',
      'Nomination limits',
      'Customize built-in wording',
      'Skip logic',
      'Interviewer guidance',
    ],
    // No `panels` or `behaviours`: the fixture stage has neither, and both are
    // capabilities whose fields only exist once they are switched on.
    optionalSections: [
      'Paneles laterales',
      'Límites de nominación',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: [
      'addNamePlaceholder',
      'conditions',
      'functions',
      'label',
      'prompts',
      'quickAdd',
      'subject',
    ],
    wholeStage: {
      ...WITHOUT_FILTER,
      label: 'Full quick-add name generator',
      quickAdd: personVariable('name'),
      addNamePlaceholder: { 'en-US': 'Type the name of a {subject}' },
      minNodesNotice: {
        'en-US':
          '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        'en-US':
          'You have completed this task. Click the next arrow to continue.',
      },
      panels: [PANEL],
      behaviours: { minNodes: 1, maxNodes: 8 },
      prompts: [NAME_GENERATOR_PROMPT],
    },
    prompt: NAME_GENERATOR_PROMPT,
    authoredBy: NAME_GENERATOR_PROMPT_CONTROLS,
    rewrite: REWRITE_A_STAMP,
  },
  {
    interfaceName: 'NameGeneratorRoster',
    stageId: 'name-generator-roster-1',
    editor: nameGeneratorRosterStageEditor,
    sections: [
      'Node configuration',
      'Roster configuration',
      'Prompts',
      'Nomination limits',
      'Customize built-in wording',
      'Skip logic',
      'Interviewer guidance',
    ],
    optionalSections: [
      'Orden de la lista',
      'Búsqueda en la lista',
      'Límites de nominación',
      'Lógica de salto',
      'Guía para la persona entrevistadora',
    ],
    ownedKeys: [
      'allAddedNotice',
      'behaviours',
      'cardOptions',
      'columnMapping',
      'conditions',
      'dataSource',
      'functions',
      'label',
      'maxNodesNotice',
      'minNodesNotice',
      'panelTitle',
      'prompts',
      'searchOptions',
      'sortOptions',
      'subject',
    ],
    wholeStage: {
      ...WITHOUT_FILTER,
      label: 'Full roster name generator',
      dataSource: 'roster_data',
      columnMapping: [
        { column: 'name', variable: personVariable('name') },
        { column: 'age', variable: personVariable('age') },
      ],
      panelTitle: { 'en-US': 'People you could add' },
      cardOptions: {
        additionalProperties: [
          {
            id: testId('card-property-1'),
            label: { 'en-US': 'Age' },
            variable: personVariable('age'),
          },
        ],
      },
      sortOptions: {
        sortOrder: [
          {
            id: testId('roster-sort-rule-1'),
            property: personVariable('age'),
            direction: 'desc',
          },
        ],
        sortableProperties: [
          {
            id: testId('sortable-property-1'),
            label: { 'en-US': 'Age' },
            variable: personVariable('age'),
          },
        ],
      },
      searchOptions: {
        fuzziness: 0.5,
        matchProperties: [personVariable('name'), personVariable('age')],
      },
      allAddedNotice: {
        'en-US': 'There is nothing left to add from this list.',
      },
      minNodesNotice: {
        'en-US':
          '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        'en-US':
          'You have completed this task. Click the next arrow to continue.',
      },
      behaviours: { minNodes: 1, maxNodes: 8 },
      prompts: [NAME_GENERATOR_PROMPT],
    },
    prompt: NAME_GENERATOR_PROMPT,
    authoredBy: NAME_GENERATOR_PROMPT_CONTROLS,
    rewrite: REWRITE_A_STAMP,
  },
];

/** Asserts one named control is mounted, and switched on where it must be. */
function expectControl(control: Control): void {
  const scopeElement =
    control.within === undefined
      ? document.body
      : screen.getByRole('region', { name: control.within });
  if (control.role === 'attribute') {
    // Mounted means the researcher can reach the choice: the field is on
    // screen AND it offers the trigger that opens the window, rather than the
    // sentence a picker with nothing to offer shows in its place.
    // A sort order shows one picker per rule, each under the same label.
    const labels = within(scopeElement).getAllByText(control.name, {
      selector: FIELD_LABEL,
    });
    for (const label of labels) {
      const field = label.closest<HTMLElement>('[data-field-name]');
      expect(field).not.toBeNull();
      if (field !== null) expect(attributeTrigger(field)).toBeInTheDocument();
    }
    return;
  }
  const found = within(scopeElement).getAllByRole(control.role, {
    name: control.name,
  });
  if (control.checked === true) {
    for (const element of found) expect(element).toBeChecked();
  }
}

describe('the census and bin editors written as section lists', () => {
  it.each(CASES)(
    '$interfaceName renders the sections it lists, in that order',
    async ({ stageId, editor, sections }) => {
      const harness = renderStageEditor({ stageId, registry: editor });

      // Every section registers itself on mount and the outline is built from
      // what is registered — so an outline that is still short has not finished
      // mounting rather than having lost a section.
      await waitFor(() =>
        expect(harness.outline()).toHaveLength(sections.length),
      );
      expect(harness.outline().map((section) => section.title)).toEqual([
        ...sections,
      ]);
    },
  );

  /**
   * Each editor's own stage out of the shared all-interfaces protocol, opened
   * and saved without a single edit.
   *
   * Two claims, both `roundTrip`'s: the document handed back deep-equals the
   * one the protocol holds, and every key of it is owned by a section that is
   * on screen. `unowned` is empty for all three — there is nothing any of
   * these stages holds that the researcher cannot see and change.
   */
  it.each(CASES)(
    '$interfaceName saves the fixture stage it opened, losing nothing',
    async ({ stageId, editor, ownedKeys }) => {
      const harness = renderStageEditor({ stageId, registry: editor });

      await waitFor(() => expect(harness.ownedKeys()).toEqual([...ownedKeys]));
      await harness.roundTrip();
    },
  );
});

/**
 * A prompt using every optional key its interface allows, authored through the
 * dialog.
 *
 * A stage save alone cannot ask this. The prompt list is one field value of the
 * stage, so a stage saved without opening a row returns whatever it was seeded
 * with whether or not any control inside the dialog ever rendered — and opening
 * the row is not enough either, because committing one MERGES the dialog's
 * values over the row it opened on, so a key the dialog collected nothing for
 * keeps its old value through the merge and an equality check passes with the
 * control deleted.
 *
 * So each case asks three things in the dialog:
 *
 * 1. every key the seeded prompt carries is named against the control that
 *    authors it, and every one of those controls is mounted when the dialog
 *    opens. A key added to the interface and left off the list fails the first
 *    assertion; a control renamed, dropped, or left inside a group that opened
 *    switched off fails the second;
 * 2. one key per case is REWRITTEN through its control and has to arrive in the
 *    saved prompt — which is what a mounted control cannot fake: it is bound to
 *    the key it is named for rather than to nothing at all;
 * 3. every other key comes back exactly as it was opened on.
 *
 * `id` is not listed: it is the row's identity, which nothing authors.
 */
describe('a prompt that uses every optional key its interface allows', () => {
  it.each(CASES)(
    'authors every key of a $interfaceName prompt through a control of its own',
    async ({
      interfaceName,
      editor,
      wholeStage,
      codebook,
      prompt,
      authoredBy,
      rewrite,
    }) => {
      const harness = renderStageEditor({
        stage: {
          id: testId('stage-under-test'),
          type: interfaceName,
          fields: wholeStage,
        },
        registry: editor,
      });
      if (codebook !== undefined) harness.receiveCodebookUpdate(codebook);

      await harness.user.click(await findFirstEditPrompt());
      await screen.findByRole('dialog');
      // Every optional group inside the dialog opens itself from the row it was
      // given and seeds its fields as it does. Reading before they have settled
      // would prove nothing about what the dialog holds.
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled(),
      );

      expect(Object.keys(authoredBy).toSorted()).toEqual(
        Object.keys(prompt)
          .filter((key) => key !== 'id')
          .toSorted(),
      );
      for (const controls of Object.values(authoredBy)) {
        for (const control of controls) expectControl(control);
      }

      await rewrite.write(harness);
      await harness.user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      const request = await harness.submit();
      expect(request).not.toBeNull();
      expect(request?.stageDocument.prompts).toEqual([
        { ...prompt, [rewrite.key]: rewrite.value },
      ]);
    },
  );
});

/**
 * What a Spanish researcher reads in a whole census editor.
 *
 * The per-editor suites mount no provider, so they render each descriptor's
 * English `defaultMessage` and their assertions are about behaviour rather than
 * about the catalog. This is the other question, asked of every surface each
 * editor can put on screen: is there anything here a translator has already
 * answered for that the reader is getting in English anyway?
 *
 * Swept as whole EDITORS rather than as their prompt sections, because an
 * editor is more than its prompts — it mounts the shared filter, skip logic
 * and interviewer guidance sections too (and a bin, the subject), and a sweep
 * of the prompts alone would miss every sentence those put around them.
 *
 * It shares its reading with `src/__tests__/localeSweep.test.tsx`, which is
 * where the sweep is itself proved able to fail.
 */
describe('the family’s editors, swept under es', () => {
  const switchOn = async (
    harness: StageEditorHarness,
    control: HTMLElement,
  ): Promise<void> => {
    if (control.getAttribute('aria-checked') === 'true') return;
    await harness.user.click(control);
    await waitFor(() => expect(control).toBeChecked());
  };

  /**
   * Turns on everything that is off, and keeps going until nothing is.
   *
   * One pass is not enough: switching a capability on MOUNTS its fields, and
   * some of those are switches of their own. A pass that read the document once
   * would leave the second layer off and sweep a surface the researcher never
   * stops at. Bounded rather than looped to exhaustion, so a pair that turn
   * each other off fails as a test rather than hanging.
   */
  const switchEverythingOn = async (
    harness: StageEditorHarness,
  ): Promise<void> => {
    for (let pass = 0; pass < 5; pass += 1) {
      const off = screen
        .queryAllByRole('switch')
        .filter((control) => control.getAttribute('aria-checked') !== 'true');
      if (off.length === 0) return;
      for (const control of off) await switchOn(harness, control);
    }
    expect(
      screen
        .queryAllByRole('switch')
        .filter((control) => control.getAttribute('aria-checked') !== 'true'),
    ).toEqual([]);
  };

  const closeDialog = async (harness: StageEditorHarness): Promise<void> => {
    await harness.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  /**
   * Everything on screen that belongs to the researcher rather than to this
   * package: the protocol's own sections, the stage's seeded fields, and the
   * codebook the family's pickers read type and attribute names out of.
   *
   * Read out of the harness rather than listed by hand, so a fixture that gains
   * an attribute does not quietly widen the sweep's blind spot — or start
   * failing it.
   */
  const researcherWords = (harness: StageEditorHarness) =>
    protocolStrings(
      harness.protocolSections(),
      harness.seeded.fields,
      harness.hostCodebook(),
    );

  /**
   * Every surface one census editor reaches without leaving its own areas.
   *
   * The stage at rest, then with each optional section switched on — those
   * sections' fields only exist once they are — and then through the three
   * things a researcher does to the list of prompts. Inside the row dialog
   * every switch is turned on as well, which is how each family's own optional
   * fields get read.
   *
   * What it deliberately does not open is the dialog behind "Crear un tipo de
   * vínculo nuevo" and its siblings. Those are `codebook/components/`'s, whose
   * own chrome is still English on purpose — `ID_MAP.md` records it as i18n-2's
   * to finish under `codebookEntity` — so sweeping them here would report that
   * work as this family's.
   */
  const sweepEditor = async (
    family: string,
    harness: StageEditorHarness,
    optionalSections: readonly string[],
  ): Promise<void> => {
    await screen.findByRole('textbox', { name: 'Nombre de la etapa' });
    await waitFor(() =>
      expect(harness.outline().map((entry) => entry.title)).toContain(
        'Guía para la persona entrevistadora',
      ),
    );
    expectNoLocaleLeaks(`${family} at rest`, researcherWords(harness));

    // Named rather than found, so a section that stopped saying its own name in
    // Spanish fails here instead of quietly dropping out of the sweep.
    for (const section of optionalSections) {
      await switchOn(harness, screen.getByRole('switch', { name: section }));
    }
    await switchEverythingOn(harness);
    expectNoLocaleLeaks(
      `${family} with every section switched on`,
      researcherWords(harness),
    );

    // The fixture protocol may seed several prompts per stage (the One-to-Many
    // stage has two), so the rows are counted rather than assumed to be one.
    const promptRows = screen.getAllByRole('button', {
      name: 'Edit pregunta',
    }).length;
    await harness.user.click(
      screen.getByRole('button', { name: 'Crear nueva pregunta' }),
    );
    await screen.findByRole('dialog');
    expectNoLocaleLeaks(`${family}, adding a prompt`, researcherWords(harness));
    await closeDialog(harness);

    // Closing the dialog of a new prompt must not have saved one.
    expect(
      screen.getAllByRole('button', { name: 'Edit pregunta' }),
    ).toHaveLength(promptRows);

    await harness.user.click(
      screen.getAllByRole('button', { name: 'Edit pregunta' })[0]!,
    );
    await screen.findByRole('dialog');
    expectNoLocaleLeaks(
      `${family}, editing a prompt`,
      researcherWords(harness),
    );
    await switchEverythingOn(harness);
    expectNoLocaleLeaks(
      `${family}, editing a prompt with every field it offers switched on`,
      researcherWords(harness),
    );
    await closeDialog(harness);

    await harness.user.click(
      screen.getAllByRole('button', { name: 'Delete pregunta' })[0]!,
    );
    await screen.findByRole('dialog');
    expectNoLocaleLeaks(
      `${family}, removing a prompt`,
      researcherWords(harness),
    );
  };

  it.each(CASES)(
    'sweeps a $interfaceName',
    async ({ stageId, editor, optionalSections }) => {
      await sweepEditor(
        stageId,
        renderStageEditor({ stageId, locale: 'es', registry: editor }),
        optionalSections,
      );
    },
  );
});

/**
 * What Architect calls the group a prompt's question is written in, and what
 * it calls the connection control inside or beside it.
 *
 * Neither is one string. Architect heads the group "Prompt configuration"
 * where the connection an answer creates is chosen in the same group, and
 * "Participant prompt" where the group holds only the question; it names the
 * connection control "Created edge type" in the two censuses answered yes or
 * no, and "Edge type" in the one answered on a scale. The package rendered one
 * heading, one description and one label for all five, which is what this
 * pins.
 *
 * A `title` of `undefined` means the dialog is the group. No editor in the
 * family does that now: the two dyad censuses choose their edge type in a
 * group of its own, which also shows the pairs that the edge type connects.
 */
const PROMPT_GROUPS = [
  {
    interfaceName: 'DyadCensus',
    stageId: 'dyad-census-1',
    editor: dyadCensusStageEditor,
    title: 'Participant prompt',
    description:
      'Write the instruction or question participants see for this task.',
    edgeGroup: 'Edges created by this prompt',
    edgeLabel: 'Created edge type',
  },
  {
    interfaceName: 'OneToManyDyadCensus',
    stageId: 'one-to-many-dyad-census-1',
    editor: oneToManyDyadCensusStageEditor,
    title: 'Participant prompt',
    description:
      'Write the instruction or question participants see for this task.',
    edgeGroup: 'Edges created by this prompt',
    edgeLabel: 'Created edge type',
  },
  {
    interfaceName: 'TieStrengthCensus',
    stageId: 'tie-strength-census-1',
    editor: tieStrengthCensusStageEditor,
    title: 'Participant prompt',
    description:
      'Explain the relationship participants should evaluate for each pair.',
    edgeGroup: 'Edge creation',
    edgeLabel: 'Edge type',
  },
  {
    interfaceName: 'OrdinalBin',
    stageId: 'ordinal-bin-1',
    editor: ordinalBinStageEditor,
    title: 'Participant prompt',
    description:
      'Write the instruction or question participants see for this task.',
    edgeGroup: undefined,
    edgeLabel: undefined,
  },
  {
    interfaceName: 'CategoricalBin',
    stageId: 'categorical-bin-1',
    editor: categoricalBinStageEditor,
    title: 'Participant prompt',
    description:
      'Write the instruction or question participants see for this task.',
    edgeGroup: undefined,
    edgeLabel: undefined,
  },
] as const satisfies readonly {
  interfaceName: StageType;
  stageId: FixtureStageId;
  editor: Partial<StageEditorRegistry>;
  /** Absent where the dialog itself is the group — see above. */
  title: string | undefined;
  description: string;
  /**
   * The group the connection control is rendered in, where the family renders
   * it in one of its own — a group beside the prompt in the census answered on
   * a scale, and none at all where it sits with the question.
   */
  edgeGroup: string | undefined;
  edgeLabel: string | undefined;
}[];

/** The two interfaces whose prompt box Architect left unannotated. */
const BINS: readonly string[] = ['ordinal-bin-1', 'categorical-bin-1'];

describe('the group a census or bin prompt is written in', () => {
  it.each(PROMPT_GROUPS)(
    'heads a $interfaceName prompt the way Architect does',
    async ({ stageId, editor, title, description, edgeGroup, edgeLabel }) => {
      const harness = renderStageEditor({ stageId, registry: editor });

      await harness.user.click(await findFirstEditPrompt());
      const dialogEl = await screen.findByRole('dialog');
      const dialog = within(dialogEl);

      // Scoped to the group the description belongs to rather than to the
      // dialog around it: WHICH group holds the connection control is the
      // thing Architect differs on, so a search of the whole dialog would pass
      // just as well with the control moved back out of the prompt group.
      let promptGroup;
      if (title === undefined) {
        promptGroup = dialog;
        expect(dialogEl).toHaveAccessibleDescription(description);
        // The dialog IS the group, so there is no group inside it at all.
        expect(dialog.queryAllByRole('region')).toEqual([]);
      } else {
        expect(
          dialog.getByRole('heading', { name: title }),
        ).toBeInTheDocument();
        promptGroup = within(dialog.getByRole('region', { name: title }));
        expect(promptGroup.getByText(description)).toBeInTheDocument();
      }
      if (edgeLabel !== undefined) {
        const holder =
          edgeGroup === undefined
            ? promptGroup
            : within(dialog.getByRole('region', { name: edgeGroup }));
        expect(
          holder.getByRole('radiogroup', { name: edgeLabel }),
        ).toBeInTheDocument();
      }
      // The outer group is the tie-strength dialog's alone: the two dyad
      // censuses share the connection control and are not wrapped in it.
      expect(
        dialog.queryByRole('region', { name: 'Tie-strength response' }),
      ).toEqual(stageId === 'tie-strength-census-1' ? expect.anything() : null);
      // The two bins raise nothing above the prompt box. Released Architect
      // rendered the shared `PromptText` section there with no alert and no
      // hint, and the notices the rebuild put there were its own invention —
      // the same class of copy as the hints the first parity PR removed.
      if (BINS.includes(stageId)) {
        expect(promptGroup.queryByRole('status')).toBeNull();
        expect(promptGroup.queryByRole('alert')).toBeNull();
      }
    },
  );
});
