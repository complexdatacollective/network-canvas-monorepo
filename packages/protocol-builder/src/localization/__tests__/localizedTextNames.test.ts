import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  FIRST_STRONG_ISOLATE,
  POP_DIRECTIONAL_ISOLATE,
} from '@codaco/app-i18n/messages';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  collectLocalizedStrings,
  type CurrentProtocol,
  CurrentProtocolSchema,
  fieldBlockMarkdown,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  suppliedStageSettingPaths,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import {
  PARTICIPANT_WORDING_GROUPS,
  settingPath,
} from '../../editors/family-pedigree/sections/participantWordingSettings.ts';
import { STAGE_TYPES } from '../../stage-types.ts';
import { stageEditorRegistry } from '../../stageEditorRegistry.ts';
import { enIntl } from '../../testing/i18n.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import {
  nameLocalizedText,
  stageWordingSettings,
} from '../localizedTextNames.ts';

const WARMTH = testVariableId('warmth');
const CONTACT_OTHER = testVariableId('contactOther');
const FM_OCCUPATION = testVariableId('fm_occupation');
const BOND = testVariableId('bond');
const EGO_MOOD = testVariableId('ego_mood');
const EGO_ENERGY = testVariableId('ego_energy');
const KNOWS_NOTE = testVariableId('knows_note');
const EGO_POSTCODE = testVariableId('ego_postcode');
const RELATIVES_NOT_RECORDED = testVariableId('relativesNotRecorded');
const SECRET_NOTE = testVariableId('secretNote');
const PERSON = fixtureTypeId('node', 'person');
const NICKNAME = testId('dynamic/nickname');
const TIE = testId('dynamic/tie');
const GREETING = testId('dynamic/greeting');
const SIZE_GROUP = testId('dynamic/size group');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const FLAGGED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'flagged',
);

type Path = readonly (string | number)[];

const en = (text: string) => ({ 'en-US': text });

const fixtureStage = (type: string): Path => {
  const index = allInterfaces.stages.findIndex((stage) => stage.type === type);
  if (index < 0) throw new Error(`The fixture has no ${type} stage.`);
  return ['stages', index];
};

const scaleVariable = (name: string, minLabel: string, maxLabel: string) => ({
  name,
  type: 'scalar',
  component: 'VisualAnalogScale',
  parameters: { minLabel: en(minLabel), maxLabel: en(maxLabel) },
});

const composerScaleField = (variable: string, label: string) => ({
  id: testId(`composer-scale-field-${variable}`),
  variable,
  component: 'VisualAnalogScale',
  label: en(label),
  hint: en('Drag the slider.'),
  parameters: { minLabel: en('Not at all'), maxLabel: en('Completely') },
});

/** A text attribute whose answer must match a pattern, with both sentences. */
const patternVariable = (name: string) => ({
  name,
  type: 'text',
  component: 'Text',
  validation: {
    pattern: {
      regex: '^[A-Z]{2}$',
      hint: en('Two capital letters.'),
      errorMessage: en('Use two capital letters.'),
    },
  },
});

/**
 * A validation rule's message, showing what the supplied wording shows: the
 * limit, the count, or the other question's label.
 */
const validationMessage = (rule: string): string => {
  const shown: Readonly<Record<string, string>> = {
    minLength: '{min, plural, other {# characters}}',
    maxLength: '{max, plural, other {# characters}}',
    minValue: '{min}',
    maxValue: '{max}',
    minDate: '{min}',
    maxDate: '{max}',
    minSelected: '{count, plural, other {# options}}',
    maxSelected: '{count, plural, other {# options}}',
  };
  if (rule in shown) return `The ${rule} message: ${shown[rule]}.`;
  return [
    'differentFrom',
    'sameAs',
    'greaterThan',
    'lessThan',
    'greaterThanOrEqual',
    'lessThanOrEqual',
  ].includes(rule)
    ? `{hasLabel, select, true {The ${rule} message: {label}.} other {The ${rule} message.}}`
    : `The ${rule} message.`;
};

const panel = (name: string) => ({
  id: testId(`panel-${name}`),
  title: en('People named'),
  dataSource: 'existing',
});

/**
 * What gives the codebook owner at `owner` the Categorical dynamic attribute
 * `id`, whose options have labels to translate, with the condition that it
 * reads, about a function that every owner can use.
 */
const withCategorical = (
  owner: Path,
  id: string,
  name: string,
): (readonly [Path, unknown])[] => {
  const often = testId(`dynamic/${name}/often`);
  const conditionId = testId(`dynamic/${name}/condition`);
  const functionId = testId(`dynamic/${name}/function`);
  return [
    [
      [...owner, 'dynamicAttributes'],
      {
        [id]: {
          name,
          type: 'categorical',
          options: [
            { id: often, label: en('Often'), value: 'often' },
            {
              id: testId(`dynamic/${name}/never`),
              label: en('Never'),
              value: 'never',
            },
          ],
          value: {
            cases: [{ conditionId, when: 'met', value: { option: often } }],
          },
        },
      },
    ],
    [
      [...owner, 'conditions'],
      {
        [conditionId]: {
          rules: [
            {
              id: testId(`dynamic/${name}/rule`),
              type: 'function',
              options: { function: functionId, operator: 'EXISTS' },
            },
          ],
        },
      },
    ],
    [
      [...owner, 'functions'],
      {
        [functionId]: {
          function: 'yearsSince',
          date: { date: '2000-01-01' },
        },
      },
    ],
  ];
};

/**
 * Every localized field the all-interfaces fixture leaves empty, filled, so
 * that each one the schema declares appears at least once. Two variables are
 * renamed so that a label shows it reads the codebook name, not the id.
 */
const ADDITIONS: readonly (readonly [Path, unknown])[] = [
  [
    ['assetManifest', 'picture'],
    { type: 'image', name: 'Picture', source: 'picture.png' },
  ],
  [
    ['codebook', 'node', PERSON, 'variables', FLAGGED, 'name'],
    'Flag for follow-up',
  ],
  [['codebook', 'node', PERSON, 'label'], en('*Someone*')],
  ...withCategorical(['codebook', 'node', PERSON], NICKNAME, 'Nickname'),
  ...withCategorical(['codebook', 'edge', KNOWS], TIE, 'Tie'),
  ...withCategorical(['codebook', 'ego'], GREETING, 'Greeting'),
  [['codebook', 'interview'], {}],
  ...withCategorical(['codebook', 'interview'], SIZE_GROUP, 'Size group'),
  [
    ['codebook', 'node', PERSON, 'variables', CONTACT_TYPE, 'name'],
    'Contact type',
  ],
  [
    ['codebook', 'node', PERSON, 'variables', FLAGGED, 'options'],
    [
      { label: en('Flagged'), value: true },
      { label: en('Not flagged'), value: false },
    ],
  ],
  [
    ['codebook', 'node', PERSON, 'variables', WARMTH],
    scaleVariable('Warmth', 'Cold', 'Warm'),
  ],
  [
    ['codebook', 'node', PERSON, 'variables', CONTACT_OTHER],
    patternVariable('contactOther'),
  ],
  [
    ['codebook', 'edge', KNOWS, 'variables', KNOWS_NOTE],
    patternVariable('Note'),
  ],
  [['codebook', 'ego', 'variables', EGO_POSTCODE], patternVariable('Postcode')],
  [
    ['codebook', 'node', FAMILY_MEMBER, 'variables', FM_OCCUPATION],
    {
      name: 'Occupation',
      type: 'text',
      component: 'Text',
    },
  ],
  [
    ['codebook', 'edge', KNOWS, 'variables', BOND],
    scaleVariable('Bond', 'Weak', 'Strong'),
  ],
  [
    ['codebook', 'ego', 'variables', EGO_MOOD],
    {
      name: 'Mood',
      type: 'categorical',
      component: 'CheckboxGroup',
      options: [
        { id: testId('option/calm'), label: en('Calm'), value: 'calm' },
        { id: testId('option/busy'), label: en('Busy'), value: 'busy' },
      ],
    },
  ],
  [
    ['codebook', 'ego', 'variables', EGO_ENERGY],
    scaleVariable('Energy', 'Tired', 'Rested'),
  ],
  [
    [...fixtureStage('EgoForm'), 'form', 'fields', 0, 'hint'],
    en('Your first name is enough.'),
  ],
  [
    [...fixtureStage('Information'), 'content'],
    en('# Welcome\n\n![A picture](asset:picture)'),
  ],
  [
    [...fixtureStage('NameGenerator'), 'form', 'fields', 0, 'hint'],
    en('A first name is enough.'),
  ],
  [[...fixtureStage('NameGenerator'), 'panels'], [panel('name-generator')]],
  [[...fixtureStage('NameGeneratorQuickAdd'), 'panels'], [panel('quick-add')]],
  // The messages a name generator shows around its limits and its panels,
  // and a map's search messages, which the fixture leaves unset.
  ...(['NameGenerator', 'NameGeneratorQuickAdd'] as const).flatMap(
    (type) =>
      [
        [
          [...fixtureStage(type), 'minNodesNotice'],
          en('{count, plural, other {You must name # more people.}}'),
        ],
        [
          [...fixtureStage(type), 'maxNodesNotice'],
          en('You have named enough people.'),
        ],
      ] as const,
  ),
  // The notice a bin stage shows while its completion gate holds the
  // participant, which applies only with the gate on.
  ...(['OrdinalBin', 'CategoricalBin'] as const).flatMap(
    (type) =>
      [
        [
          [...fixtureStage(type), 'behaviours'],
          { requireCompletePlacement: true },
        ],
        [
          [...fixtureStage(type), 'unplacedNodesNotice'],
          en('Place every item before you continue.'),
        ],
      ] as const,
  ),
  [[...fixtureStage('Geospatial'), 'mapOptions', 'allowSearch'], true],
  [['interfaceText', 'geospatial', 'searchFailed'], en('The search failed.')],
  [
    [...fixtureStage('CategoricalBin'), 'prompts', 0, 'otherVariable'],
    CONTACT_OTHER,
  ],
  [
    [...fixtureStage('CategoricalBin'), 'prompts', 0, 'otherVariablePrompt'],
    en('What kind of contact?'),
  ],
  [
    [...fixtureStage('CategoricalBin'), 'prompts', 0, 'otherOptionLabel'],
    en('Something else'),
  ],
  [
    [...fixtureStage('AlterForm'), 'form', 'fields', 0, 'hint'],
    en('Answer as best you can.'),
  ],
  [
    [...fixtureStage('AlterEdgeForm'), 'form', 'fields', 0, 'hint'],
    en('Answer as best you can.'),
  ],
  [
    [...fixtureStage('FamilyPedigree'), 'form'],
    {
      content: en(`What else?\n\n${fieldBlockMarkdown(testId('field-1'))}`),
      fields: [
        {
          id: testId('field-1'),
          variable: FM_OCCUPATION,
          prompt: en('What do they do?'),
          hint: en('Their main work.'),
        },
      ],
    },
  ],
  [
    ['codebook', 'node', FAMILY_MEMBER, 'variables', RELATIVES_NOT_RECORDED],
    {
      name: 'relativesNotRecorded',
      type: 'categorical',
      options: PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS.map(
        ({ value, label }) => ({
          id: testId(`option/relatives-not-recorded/${value}`),
          value,
          label: en(label),
        }),
      ),
    },
  ],
  // The wording questions show only while participants choose the words, so
  // the fixture chooses them for the pattern check to reach their rules.
  [[...fixtureStage('FamilyPedigree'), 'framing'], 'participantPreference'],
  [
    ['interfaceText', 'familyPedigree', 'framingChoiceTitle'],
    en('How should we describe your family?'),
  ],
  [
    ['interfaceText', 'familyPedigree', 'framingChoiceDescription'],
    en('Choose the words you would like us to use for your family.'),
  ],
  [['interfaceText', 'familyPedigree', 'framingControlLabel'], en('Wording')],
  [
    ['interfaceText', 'familyPedigree', 'framingControlDescription'],
    en('Choose the words for your family.'),
  ],
  [
    [...fixtureStage('FamilyPedigree'), 'completeness'],
    {
      scope: 'firstDegree',
      enforcement: 'recommended',
      relativesNotRecordedAttribute: RELATIVES_NOT_RECORDED,
      itemText: {
        // Each names the person, as the supplied wording does.
        parents: { listItem: en('Add parents for {name}') },
        siblings: {
          listItem: en('Add brothers and sisters for {name}'),
          noneButton: en('None for {name}'),
          question: en('Does {name} have brothers or sisters?'),
        },
        children: {
          listItem: en('Add children for {name}'),
          noneButton: en('None for {name}'),
          question: en('Does {name} have children?'),
        },
        details: { listItem: en('Some details about {name} are missing') },
      },
      recommendedNote: en('You can continue without these.'),
    },
  ],
  // Every rule's message, which the fixture's own rules do not all need.
  [
    ['interfaceText', 'validation'],
    Object.fromEntries(
      [
        'required',
        'email',
        'minLength',
        'maxLength',
        'minValue',
        'maxValue',
        'minDate',
        'maxDate',
        'minSelected',
        'maxSelected',
        'unique',
        'differentFrom',
        'sameAs',
        'greaterThan',
        'lessThan',
        'greaterThanOrEqual',
        'lessThanOrEqual',
      ].map((rule) => [rule, en(validationMessage(rule))]),
    ),
  ],
  [
    [...fixtureStage('NetworkComposer'), 'nodes', 0, 'form'],
    { fields: [composerScaleField(WARMTH, 'How warm are they?')] },
  ],
  [
    [...fixtureStage('NetworkComposer'), 'edges'],
    [
      {
        id: testId('composer-knows'),
        subject: { entity: 'edge', type: KNOWS },
        label: en('Knows'),
        form: { fields: [composerScaleField(BOND, 'How strong is it?')] },
      },
    ],
  ],
  // A composer with a connection type holds the tooltip of the tool that draws it.
  [
    ['interfaceText', 'networkComposer', 'drawEdgeTooltip'],
    { 'en-US': 'Draw edge' },
  ],
  [
    ['interfaceText', 'networkComposer', 'reverseDirection'],
    en('Reverse direction'),
  ],
  [
    ['interfaceText', 'networkComposer', 'edgeDirection'],
    en('{source} to {target}'),
  ],
  [
    ['interfaceText', 'networkComposer', 'deleteBothTitle'],
    en('Delete both connections?'),
  ],
  [
    ['interfaceText', 'networkComposer', 'deleteBothDescription'],
    en(
      'The connection from {first} to {second} and the connection from {second} to {first} will both be deleted.',
    ),
  ],
  // Each setting a configuration switches on is held once that configuration is
  // on, so the fixture exercises it: grouping, automatic layout
  // and at-risk statuses.
  [[...fixtureStage('NetworkComposer'), 'convexHullVariable'], CONTACT_TYPE],
  [['interfaceText', 'networkComposer', 'groupsHeading'], en('Groups')],
  [[...fixtureStage('Narrative'), 'behaviours', 'automaticLayout'], true],
  [[...fixtureStage('NarrativePedigree'), 'showAtRiskStatuses'], true],
  [
    ['interfaceText', 'narrativePedigree', 'mayDevelop'],
    en('May develop {condition}'),
  ],
  [
    ['interfaceText', 'narrativePedigree', 'mayCarry'],
    en('May carry {condition}'),
  ],
  // A bin placed by tapping, and an encrypted answer, for the text only they
  // show.
  [
    [...fixtureStage('CategoricalBin'), 'behaviours'],
    { interactionMode: 'select' },
  ],
  [
    ['codebook', 'node', PERSON, 'variables', SECRET_NOTE],
    { name: 'secretNote', type: 'text', component: 'Text', encrypted: true },
  ],
  [['interfaceText', 'categoricalBin'], { placeHere: en('Place here') }],
  [
    ['interfaceText', 'passphrase', 'protectedAnswersLocked'],
    en(
      'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.',
    ),
  ],
  [
    ['interfaceText', 'passphrase', 'protectedAnswersNotSaved'],
    en(
      'Your answers have not been saved. Enter your passphrase, then try again.',
    ),
  ],
  [
    ['interfaceText', 'passphrase', 'answerUnavailable'],
    en('Answer unavailable'),
  ],
  [
    ['interfaceText', 'passphrase', 'answerUnavailableKept'],
    en(
      'This answer was saved earlier but cannot be shown here. Entering a new answer will replace it, so leave the field empty to keep the earlier answer.',
    ),
  ],
  // What the additions above make the interview show: an Information page
  // that shows a file, a Family Pedigree that checks completeness, and a
  // Network Composer whose inspector shows a form.
  [
    ['interfaceText', 'messages', 'itemUnavailable'],
    en('This item could not be displayed.'),
  ],
  [
    ['interfaceText', 'familyPedigree', 'trackerAllDetails'],
    en('Add required details for all family members'),
  ],
  [
    ['interfaceText', 'networkComposer', 'overtakenEditNotice'],
    en(
      'Undo or redo changed an answer while you were editing it, so your edit has not been saved. To keep your edit, change that answer again. If you continue, your edit will be lost.',
    ),
  ],
];

const setAt = (root: unknown, path: Path, value: unknown): void => {
  const parent = path
    .slice(0, -1)
    .reduce<unknown>(
      (node, key) =>
        typeof node === 'object' && node !== null
          ? Reflect.get(node, key)
          : undefined,
      root,
    );
  const key = path.at(-1);
  if (typeof parent !== 'object' || parent === null || key === undefined) {
    throw new Error(`Nothing holds ${JSON.stringify(path)}.`);
  }
  Reflect.set(parent, key, value);
};

const augmentedProtocol = (): CurrentProtocol => {
  const document: unknown = structuredClone(allInterfaces);
  for (const [path, value] of ADDITIONS) setAt(document, path, value);
  return CurrentProtocolSchema.parse(document);
};

const protocol = augmentedProtocol();

const stageAt = (type: string): Path => {
  const index = protocol.stages.findIndex((stage) => stage.type === type);
  if (index < 0) throw new Error(`The protocol has no ${type} stage.`);
  return ['stages', index];
};

const isLocalized = (schema: z.ZodType): boolean =>
  schema.meta()?.localizedString !== undefined;

// The wrappers `collectLocalizedStrings` reads through, read through the same
// way, so the two walks agree on where a localized string sits.
const unwrap = (schema: z.ZodType): z.ZodType => {
  if (isLocalized(schema)) return schema;
  let inner: unknown;
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault ||
    schema instanceof z.ZodPrefault ||
    schema instanceof z.ZodNonOptional ||
    schema instanceof z.ZodReadonly ||
    schema instanceof z.ZodCatch
  ) {
    inner = schema.def.innerType;
  } else if (schema instanceof z.ZodLazy) {
    inner = schema.def.getter();
  } else if (schema instanceof z.ZodPipe) {
    inner = schema.in;
  }
  return inner instanceof z.ZodType ? unwrap(inner) : schema;
};

const POSITION = '#';
const KEY = '*';

const stageTypeOf = (option: z.ZodType): string | undefined => {
  const node = unwrap(option);
  const type: unknown =
    node instanceof z.ZodObject ? node.shape.type : undefined;
  return type instanceof z.ZodLiteral && typeof type.value === 'string'
    ? type.value
    : undefined;
};

/**
 * Every place the schema declares a localized string, as a pattern: `#` for a
 * list position, `*` for a record key, and a stage's type in place of its
 * position in the stage list.
 */
const schemaPatterns = (
  schema: z.ZodType,
  path: readonly string[] = [],
  seen: ReadonlySet<z.ZodType> = new Set(),
): string[] => {
  const node = unwrap(schema);
  if (isLocalized(node)) return [path.join('.')];
  if (seen.has(node)) return [];
  const within = new Set(seen).add(node);
  const follow = (child: unknown, segment: string) =>
    child instanceof z.ZodType
      ? schemaPatterns(child, [...path, segment], within)
      : [];
  if (node instanceof z.ZodObject) {
    return Object.entries(node.shape).flatMap(([key, child]) =>
      follow(child, key),
    );
  }
  if (node instanceof z.ZodArray) return follow(node.element, POSITION);
  if (node instanceof z.ZodRecord) return follow(node.valueType, KEY);
  if (node instanceof z.ZodUnion) {
    const inStageList = path.join('.') === `stages.${POSITION}`;
    return node.options.flatMap((option) => {
      if (!(option instanceof z.ZodType)) return [];
      const stageType = inStageList ? stageTypeOf(option) : undefined;
      return stageType === undefined
        ? schemaPatterns(option, path, within)
        : schemaPatterns(option, ['stages', stageType], within);
    });
  }
  return [];
};

/** The pattern a concrete path matches, read off the schema along it. */
const patternAlong = (schema: z.ZodType, path: Path): string[] | undefined => {
  const node = unwrap(schema);
  const [segment, ...rest] = path;
  // A union is read through first: a node type's label is `'default'` or a
  // localized string.
  if (node instanceof z.ZodUnion) {
    for (const option of node.options) {
      if (!(option instanceof z.ZodType)) continue;
      const found = patternAlong(option, path);
      if (found) return found;
    }
    return undefined;
  }
  if (segment === undefined) return isLocalized(node) ? [] : undefined;
  const follow = (child: unknown, token: string) => {
    if (!(child instanceof z.ZodType)) return undefined;
    const tail = patternAlong(child, rest);
    return tail && [token, ...tail];
  };
  if (node instanceof z.ZodObject && typeof segment === 'string') {
    return follow(node.shape[segment], segment);
  }
  if (node instanceof z.ZodArray && typeof segment === 'number') {
    return follow(node.element, POSITION);
  }
  if (node instanceof z.ZodRecord && typeof segment === 'string') {
    return follow(node.valueType, KEY);
  }
  return undefined;
};

const patternOf = (path: Path): string => {
  const pattern = patternAlong(CurrentProtocolSchema, path);
  if (!pattern) throw new Error(`${JSON.stringify(path)} is not localized.`);
  const [root, position] = path;
  if (root === 'stages' && typeof position === 'number') {
    pattern[1] = protocol.stages[position]?.type ?? POSITION;
  }
  return pattern.join('.');
};

// A label that repeats a segment of its own schema path, holds an unformatted
// placeholder, or is a bare number is the schema showing through.
const looksRaw = (label: string, pattern: string): boolean =>
  label.trim() === '' ||
  label.includes('{') ||
  /^\d+$/u.test(label) ||
  pattern
    .split('.')
    .some(
      (segment) => segment !== POSITION && segment !== KEY && segment === label,
    );

const name = (path: Path) => nameLocalizedText(enIntl, protocol, path);

describe('nameLocalizedText', () => {
  const hits = collectLocalizedStrings(protocol);

  it('reads the schema through the same zod the protocol is built with', () => {
    expect(CurrentProtocolSchema).toBeInstanceOf(z.ZodType);
  });

  it('exercises every pattern the schema declares', () => {
    const declared = [...new Set(schemaPatterns(CurrentProtocolSchema))];
    const exercised = [...new Set(hits.map(({ path }) => patternOf(path)))];
    expect(exercised.toSorted()).toEqual(declared.toSorted());
  });

  it('exercises every interface the stage editors register', () => {
    const fixtureTypes: ReadonlySet<string> = new Set(
      protocol.stages.map((stage) => stage.type),
    );
    const missing = Object.keys(stageEditorRegistry).filter(
      (type) => !fixtureTypes.has(type),
    );
    expect(missing).toEqual([]);
  });

  it('names every localized text in human words', () => {
    const unnamed = hits.flatMap(({ path }) => {
      const pattern = patternOf(path);
      const steps = name(path);
      if (!steps || steps.length === 0) return [`${pattern}: no steps`];
      return steps
        .filter(({ label }) => looksRaw(label, pattern))
        .map(({ key, label }) => `${pattern}: ${key} reads “${label}”`);
    });
    expect(unnamed).toEqual([]);
  });

  it('names the label of a node type as the node type editor does', () => {
    expect(name(['codebook', 'node', PERSON, 'label'])).toEqual([
      { key: '["label"]', label: 'Label' },
    ]);
  });

  it.each<readonly [string, Path, string]>([
    [
      'a node type',
      ['codebook', 'node', PERSON, 'dynamicAttributes', NICKNAME],
      'Nickname',
    ],
    [
      'an edge type',
      ['codebook', 'edge', KNOWS, 'dynamicAttributes', TIE],
      'Tie',
    ],
    [
      'the participant',
      ['codebook', 'ego', 'dynamicAttributes', GREETING],
      'Greeting',
    ],
    [
      'the interview',
      ['codebook', 'interview', 'dynamicAttributes', SIZE_GROUP],
      'Size group',
    ],
  ])(
    'names the label of an option of a dynamic attribute of %s by its name and the option',
    (_entity, at, dynamicAttributeName) => {
      const id = at.at(-1);
      expect(name([...at, 'options', 0, 'label'])).toEqual([
        { key: '["dynamicAttributes"]', label: 'Dynamic attribute' },
        {
          key: JSON.stringify(['dynamicAttributes', id]),
          label: dynamicAttributeName,
        },
        {
          key: JSON.stringify(['dynamicAttributes', id, 'options', 0, 'label']),
          label: 'Option 1 label',
        },
      ]);
    },
  );

  it('names a dynamic attribute that has no name as untitled', () => {
    const unnamed = structuredClone(protocol);
    const nickname =
      unnamed.codebook.node?.[PERSON]?.dynamicAttributes?.[NICKNAME];
    if (!nickname) throw new Error('The protocol has no Nickname.');
    nickname.name = ' ';
    const at = ['codebook', 'node', PERSON, 'dynamicAttributes', NICKNAME];
    expect(
      nameLocalizedText(enIntl, unnamed, [...at, 'options', 0, 'label'])?.map(
        ({ label }) => label,
      ),
    ).toEqual(['Dynamic attribute', 'Untitled', 'Option 1 label']);
  });

  it('gives no name to a stage’s own name, which is not localized', () => {
    expect(name([...stageAt('Anonymisation'), 'label'])).toBeUndefined();
  });

  it('names the words of a pedigree’s list by the section they sit in', () => {
    expect(
      name([
        ...stageAt('FamilyPedigree'),
        'completeness',
        'itemText',
        'siblings',
        'noneButton',
      ]),
    ).toEqual([
      { key: '[]', label: 'Customize built-in wording' },
      {
        key: '["completeness","itemText","siblings","noneButton"]',
        label: 'No brothers or sisters button',
      },
    ]);
    expect(
      name([
        ...stageAt('FamilyPedigree'),
        'nodeConfiguration',
        'nameField',
        'hint',
      ]),
    ).toEqual([
      { key: '[]', label: 'Person configuration' },
      {
        key: '["nodeConfiguration","nameField","hint"]',
        label: 'Name question guidance',
      },
    ]);
  });

  it('names a prompt text by its section, position and field', () => {
    expect(name([...stageAt('NameGenerator'), 'prompts', 0, 'text'])).toEqual([
      { key: '["prompts"]', label: 'Prompts' },
      { key: '["prompts",0]', label: 'Prompt 1' },
      { key: '["prompts",0,"text"]', label: 'Prompt text' },
    ]);
  });

  it('names a form by its section', () => {
    expect(name([...stageAt('EgoForm'), 'form', 'content'])).toEqual([
      { key: '["form"]', label: 'Form Configuration' },
    ]);
  });

  it('names a form field question by the attribute it records', () => {
    expect(
      name([...stageAt('AlterForm'), 'form', 'fields', 1, 'prompt']),
    ).toEqual([
      { key: '["form"]', label: 'Form Configuration' },
      { key: '["form","fields",1]', label: 'Flag for follow-up' },
      { key: '["form","fields",1,"prompt"]', label: 'Question' },
    ]);
  });

  it('names a codebook option label', () => {
    expect(
      name([
        'codebook',
        'node',
        PERSON,
        'variables',
        CONTACT_TYPE,
        'options',
        1,
        'label',
      ]),
    ).toEqual([
      {
        key: JSON.stringify(['variables', CONTACT_TYPE]),
        label: 'Contact type',
      },
      {
        key: JSON.stringify(['variables', CONTACT_TYPE, 'options', 1, 'label']),
        label: 'Option 2 label',
      },
    ]);
  });

  it('names a codebook scalar minimum label', () => {
    expect(
      name([
        'codebook',
        'node',
        PERSON,
        'variables',
        WARMTH,
        'parameters',
        'minLabel',
      ]),
    ).toEqual([
      { key: JSON.stringify(['variables', WARMTH]), label: 'Warmth' },
      {
        key: JSON.stringify(['variables', WARMTH, 'parameters', 'minLabel']),
        label: 'Minimum label',
      },
    ]);
  });

  it('names the sentences of a text pattern rule by the rule and the field', () => {
    expect(
      name([
        'codebook',
        'node',
        PERSON,
        'variables',
        CONTACT_OTHER,
        'validation',
        'pattern',
        'errorMessage',
      ]),
    ).toEqual([
      {
        key: JSON.stringify(['variables', CONTACT_OTHER]),
        label: 'contactOther',
      },
      {
        key: JSON.stringify([
          'variables',
          CONTACT_OTHER,
          'validation',
          'pattern',
        ]),
        label: 'Must match a regular expression',
      },
      {
        key: JSON.stringify([
          'variables',
          CONTACT_OTHER,
          'validation',
          'pattern',
          'errorMessage',
        ]),
        label: 'Error message',
      },
    ]);
  });

  it('names a Narrative highlight label by the attribute it highlights', () => {
    expect(
      name([...stageAt('Narrative'), 'presets', 0, 'highlight', 0, 'label']),
    ).toEqual([
      { key: '["presets"]', label: 'Visualization presets' },
      { key: '["presets",0]', label: 'Preset 1' },
      {
        key: '["presets",0,"highlight",0,"label"]',
        label: 'Label for “Flag for follow-up”',
      },
    ]);
  });

  it('names a Narrative highlight label by the attribute of each node type it highlights', () => {
    const several = structuredClone(protocol);
    const narrative = stageAt('Narrative');
    setAt(several, [...narrative, 'subject'], {
      entity: 'node',
      types: [PERSON, FAMILY_MEMBER],
    });
    setAt(
      several,
      [...narrative, 'presets', 0, 'highlight', 0, 'attributes'],
      [
        { id: testId('highlight-person'), type: PERSON, variable: FLAGGED },
        {
          id: testId('highlight-family-member'),
          type: FAMILY_MEMBER,
          variable: RELATIVES_NOT_RECORDED,
        },
      ],
    );
    expect(
      nameLocalizedText(enIntl, several, [
        ...narrative,
        'presets',
        0,
        'highlight',
        0,
        'label',
      ])?.at(-1),
    ).toEqual({
      key: '["presets",0,"highlight",0,"label"]',
      label: `Label for “Flag for follow-up and ${several.codebook.node?.[FAMILY_MEMBER]?.variables?.[RELATIVES_NOT_RECORDED]?.name}”`,
    });
  });

  it('names an attribute once when each node type’s attribute has that name', () => {
    const several = structuredClone(protocol);
    const narrative = stageAt('Narrative');
    setAt(several, [...narrative, 'subject'], {
      entity: 'node',
      types: [PERSON, FAMILY_MEMBER],
    });
    setAt(
      several,
      [
        'codebook',
        'node',
        FAMILY_MEMBER,
        'variables',
        RELATIVES_NOT_RECORDED,
        'name',
      ],
      several.codebook.node?.[PERSON]?.variables?.[FLAGGED]?.name,
    );
    setAt(
      several,
      [...narrative, 'presets', 0, 'highlight', 0, 'attributes'],
      [
        { id: testId('highlight-person'), type: PERSON, variable: FLAGGED },
        {
          id: testId('highlight-family-member'),
          type: FAMILY_MEMBER,
          variable: RELATIVES_NOT_RECORDED,
        },
      ],
    );
    expect(
      nameLocalizedText(enIntl, several, [
        ...narrative,
        'presets',
        0,
        'highlight',
        0,
        'label',
      ])?.at(-1),
    ).toEqual({
      key: '["presets",0,"highlight",0,"label"]',
      label: 'Label for “Flag for follow-up”',
    });
  });

  it('isolates each Arabic attribute name that a Narrative highlight label is named by, in an English interface', () => {
    const several = structuredClone(protocol);
    const narrative = stageAt('Narrative');
    setAt(several, [...narrative, 'subject'], {
      entity: 'node',
      types: [PERSON, FAMILY_MEMBER],
    });
    // Each name ends in a full stop, which an English sentence would draw at
    // the start of the Arabic words if the name were not isolated.
    const flagged = 'للمتابعة.';
    const unrecorded = 'أقارب غير مسجلين.';
    setAt(
      several,
      ['codebook', 'node', PERSON, 'variables', FLAGGED, 'name'],
      flagged,
    );
    setAt(
      several,
      [
        'codebook',
        'node',
        FAMILY_MEMBER,
        'variables',
        RELATIVES_NOT_RECORDED,
        'name',
      ],
      unrecorded,
    );
    setAt(
      several,
      [...narrative, 'presets', 0, 'highlight', 0, 'attributes'],
      [
        { id: testId('highlight-person'), type: PERSON, variable: FLAGGED },
        {
          id: testId('highlight-family-member'),
          type: FAMILY_MEMBER,
          variable: RELATIVES_NOT_RECORDED,
        },
      ],
    );
    const isolated = (words: string) =>
      `${FIRST_STRONG_ISOLATE}${words}${POP_DIRECTIONAL_ISOLATE}`;
    expect(
      nameLocalizedText(enIntl, several, [
        ...narrative,
        'presets',
        0,
        'highlight',
        0,
        'label',
      ])?.at(-1)?.label,
    ).toBe(
      // The list has no right-to-left text of its own outside the isolated
      // names, so the message does not isolate it again.
      `Label for “${isolated(flagged)} and ${isolated(unrecorded)}”`,
    );
  });

  it('names a Narrative edge legend label by the edge type it draws', () => {
    expect(
      name([
        ...stageAt('Narrative'),
        'presets',
        0,
        'edges',
        'display',
        0,
        'label',
      ])?.at(-1),
    ).toEqual({
      key: '["presets",0,"edges","display",0,"label"]',
      label: `Label for “${protocol.codebook.edge?.[KNOWS]?.name}”`,
    });
  });

  it('names a Network Composer connection label by its edge type', () => {
    expect(name([...stageAt('NetworkComposer'), 'edges', 0, 'label'])).toEqual([
      { key: '["edges"]', label: 'Edge configuration' },
      {
        key: '["edges",0]',
        label: protocol.codebook.edge?.[KNOWS]?.name,
      },
      { key: '["edges",0,"label"]', label: 'Label' },
    ]);
  });

  it('gives two texts under one prompt the same leading steps', () => {
    const tieStrength = stageAt('TieStrengthCensus');
    const text = name([...tieStrength, 'prompts', 0, 'text']);
    const decline = name([...tieStrength, 'prompts', 0, 'negativeLabel']);
    expect(text?.slice(0, 2)).toEqual(decline?.slice(0, 2));
    expect(text?.at(-1)).toEqual({
      key: '["prompts",0,"text"]',
      label: 'Prompt text',
    });
    expect(decline?.at(-1)).toEqual({
      key: '["prompts",0,"negativeLabel"]',
      label: 'Decline option',
    });
  });

  it.each<{ path: Path }>([
    { path: ['name'] },
    { path: ['stages', 999, 'label'] },
    { path: [...stageAt('Anonymisation'), 'prompts', 0, 'text'] },
    { path: ['codebook', 'node', 'nobody', 'label'] },
    { path: ['codebook', 'ego', 'label'] },
  ])('returns undefined for the unknown path $path', ({ path }) => {
    expect(name(path)).toBeUndefined();
  });
});

const pathsOf = (stageType: string) =>
  stageWordingSettings(stageType).map(({ path }) => path.join('.'));

describe('stageWordingSettings', () => {
  // Every setting whose wording Network Canvas supplies is one the stage
  // editor lists to customize, so a supplied setting the rules do not list
  // fails here. The exceptions are settings their editors show in another
  // section: a roster's panel title with the panel, and a pedigree's name
  // question with the person's attributes.
  const SHOWN_IN_ANOTHER_SECTION: ReadonlySet<string> = new Set([
    'NameGeneratorRoster:panelTitle',
    'FamilyPedigree:nodeConfiguration.nameField.prompt',
    'FamilyPedigree:nodeConfiguration.nameField.hint',
  ]);

  it.each(STAGE_TYPES)('lists every supplied setting of a %s stage', (type) => {
    const supplied = suppliedStageSettingPaths(type)
      .map((path) => path.join('.'))
      .filter((path) => !SHOWN_IN_ANOTHER_SECTION.has(`${type}:${path}`));
    expect(pathsOf(type).toSorted()).toEqual(supplied.toSorted());
  });

  it('lists the settings in the order the stage editor shows them', () => {
    expect(pathsOf('NameGeneratorRoster')).toEqual([
      'minNodesNotice',
      'maxNodesNotice',
      'allAddedNotice',
    ]);
    expect(pathsOf('FinishSession')).toEqual([
      'finishLabel',
      'finishConfirmation',
      'finishFailed',
    ]);
    expect(pathsOf('FamilyPedigree')).toEqual(
      PARTICIPANT_WORDING_GROUPS.flatMap((group) =>
        group.settings.map((setting) => settingPath(group, setting)),
      ),
    );
  });

  it('labels each setting as the translation table names it', () => {
    for (const type of STAGE_TYPES) {
      const stage = protocol.stages.find(
        (candidate) => candidate.type === type,
      );
      if (stage === undefined) continue;
      for (const { path, label } of stageWordingSettings(type)) {
        expect(name([...stageAt(type), ...path])?.at(-1)?.label).toBe(
          enIntl.formatMessage(label),
        );
      }
    }
  });

  it('lists nothing for a stage type with no built-in wording', () => {
    expect(stageWordingSettings('NetworkComposer')).toEqual([]);
    expect(stageWordingSettings('NotAStageType')).toEqual([]);
  });
});
