import { describe, expect, it } from 'vitest';

// @vitest-environment node
//
// Regressions found in review: each design compiled to a protocol that
// validated (or failed in a way the model could not act on) but behaved wrongly
// in an interview.
import {
  fieldBlockMarkdown,
  findVariableRoleConflicts,
} from '@codaco/protocol-validation';

import { analyse } from '../analyse.ts';
import { buildProtocol } from '../build.ts';
import { buildWordingRequest } from '../feedback.ts';
import {
  sketchLayoutId,
  sketchStageId,
  sketchTypeId,
  sketchVariableId,
} from '../objectIds.ts';
import { NOW, parseDesign } from './helpers.ts';

type Json = Record<string, unknown>;
/** Participant-facing text, in Sketch's one language. */
type LocalizedText = { en: string };
type Stage = Json & {
  id: string;
  type: string;
  panels?: { dataSource: string }[];
  prompts?: { text: LocalizedText; edges?: { create?: string } }[];
  filter?: { rules: { options: Json }[] };
  skipLogic?: {
    action: string;
    filter: { join?: string; rules: { type: string; options: Json }[] };
    destination?: { type: string };
  };
};

const always = {
  mode: 'always_show',
  whenSkipped: 'next_stage',
  match: 'all',
  conditions: [],
};
const noFilter = { match: 'all', conditions: [] };
const A = (id: string, kind: string, question = 'Q?', rest: Json = {}) => ({
  id,
  label: id,
  kind,
  question,
  options: [],
  optionScores: [],
  numberRange: [],
  required: false,
  ...rest,
});
const c = (id: string) => ({
  id,
  purpose: 'p',
  interviewerNote: '',
  skipLogic: always,
});
const person = (attributes: Json[] = []) => ({
  id: 'person',
  singular: 'Person',
  plural: 'People',
  represents: 'people',
  nameQuestion: 'Name?',
  attributes,
});
const design = (over: Json) => ({
  workingTitle: 'T',
  summary: 'S.',
  rationale: 'R',
  administration: 'face_to_face',
  qualitative: true,
  burdenEstimate: {
    expectedPeople: 12,
    screens: 30,
    itemsPerPerson: 4,
    minutes: 20,
  },
  language: 'en',
  endings: [],
  includeConsent: false,
  consentText: '',
  egoAttributes: [],
  nodeTypes: [person()],
  relationships: [],
  stages: [],
  ...over,
});
const ng = (id = 'ng', extra: Json = {}) => ({
  kind: 'nameGenerator',
  ...c(id),
  nodeTypeId: 'person',
  method: 'quick_add',
  attributeIds: [],
  prompts: [{ text: 'Who?', tagAttributeId: '' }],
  minNodes: 0,
  maxNodes: 0,
  ...extra,
});

const build = async (d: Json) => {
  const r = await buildProtocol(parseDesign(d), null, { now: NOW });
  return {
    ...r,
    stages: r.protocol.stages as unknown as Stage[],
    codes: r.issues.map((i) => i.code),
  };
};
const stageById = (stages: Stage[], id: string) => {
  const s = stages.find((x) => x.id === sketchStageId(id));
  if (!s) throw new Error(`stage ${id} missing`);
  return s;
};
// Copied filters and skip logic get an id for each place they appear.
const withoutIds = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value), (key, v: unknown) =>
    key === 'id' ? undefined : v,
  );
const varNames = (protocol: unknown, type: string) =>
  Object.values(
    (
      protocol as {
        codebook: { node: Record<string, { variables: Json }> };
      }
    ).codebook.node[sketchTypeId(type)]!.variables,
  ).map((v) => (v as { name: string }).name);

describe('compiler review fixes', () => {
  it.each(['quick_add', 'form'])(
    'gives a %s generator with several prompts an "already mentioned" panel',
    async (method) => {
      const r = await build(
        design({
          nodeTypes: [person([A('age', 'number', 'Age?')])],
          stages: [
            ng('ng', {
              method,
              attributeIds: method === 'form' ? ['age'] : [],
              prompts: [
                {
                  text: 'Who do you drink with?',
                  tagAttributeId: 'drinks_with',
                },
                {
                  text: 'Who do you study with?',
                  tagAttributeId: 'studies_with',
                },
              ],
            }),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(stageById(r.stages, 'ng').panels?.[0]?.dataSource).toBe(
        'existing',
      );
    },
  );

  it('never merges the no-nodes auto-skip into a skip that ends the interview', async () => {
    const r = await build(
      design({
        egoAttributes: [A('drinks', 'yes_no', 'Do you drink?')],
        nodeTypes: [
          person([
            A('freq', 'ordered', 'How often?', {
              options: ['never', 'sometimes', 'often'],
            }),
          ]),
        ],
        stages: [
          { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
          ng(),
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: noFilter,
            skipLogic: {
              mode: 'skip_if',
              whenSkipped: 'end_interview',
              match: 'all',
              conditions: [
                {
                  about: 'participant',
                  typeId: '',
                  attributeId: 'drinks',
                  operator: 'is',
                  value: 'no',
                },
              ],
            },
            prompts: [
              {
                text: 'How often do they drink?',
                attributeId: 'freq',
                allowOther: false,
              },
            ],
          },
          { kind: 'egoForm', ...c('e2'), attributeIds: ['drinks'] },
          {
            kind: 'information',
            ...c('bye'),
            role: 'closing',
            content: 'Thanks',
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    for (const s of r.stages)
      if (s.skipLogic?.destination?.type === 'finish')
        expect(
          s.skipLogic.filter.rules.map((x) => x.options.operator),
        ).not.toContain('NOT_EXISTS');
    const sk = stageById(r.stages, 'b').skipLogic;
    expect(sk?.destination).toEqual({ type: 'finish' });
    expect(sk?.filter.rules).toHaveLength(1);
  });

  it('adds the no-nodes guard to a "show only if" condition on the participant', async () => {
    const r = await build(
      design({
        egoAttributes: [A('drinks', 'yes_no', 'Do you drink?')],
        nodeTypes: [person([A('age', 'number', 'Age?')])],
        stages: [
          { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
          ng(),
          {
            kind: 'alterForm',
            ...c('af'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
            skipLogic: {
              mode: 'show_only_if',
              whenSkipped: 'next_stage',
              match: 'all',
              conditions: [
                {
                  about: 'participant',
                  typeId: '',
                  attributeId: 'drinks',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    const sk = stageById(r.stages, 'af').skipLogic;
    expect(sk?.action).toBe('SHOW');
    expect(sk?.filter.join).toBe('AND');
    expect(sk?.filter.rules.map((x) => [x.type, x.options.operator])).toEqual([
      ['ego', 'EXACTLY'],
      ['node', 'EXISTS'],
    ]);
  });

  it('keeps a yes_no attribute that only mentions consent as ordinary data', async () => {
    const r = await build(
      design({
        egoAttributes: [
          A(
            'recontact_consent',
            'yes_no',
            'May we contact you for a follow-up study?',
          ),
        ],
        stages: [
          { kind: 'egoForm', ...c('e'), attributeIds: ['recontact_consent'] },
          ng(),
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(r.design.includeConsent).toBe(false);
    expect(r.codes).not.toContain('CONSENT_FOLDED');
    expect(r.codes).not.toContain('CONSENT_FORM_REMOVED');
    expect(r.stages.map((s) => s.type)).toContain('EgoForm');
  });

  it('folds a true consent attribute as degraded, so attempt 1 retries', async () => {
    const r = await build(
      design({
        egoAttributes: [A('consent', 'yes_no', 'Do you agree?')],
        stages: [ng()],
      }),
    );
    expect(r.design.includeConsent).toBe(true);
    expect(r.issues.find((i) => i.code === 'CONSENT_FOLDED')?.severity).toBe(
      'degraded',
    );
    expect(r.retry).toBe(true);
  });

  it('names an Other variable around a declared "<attr>_other" attribute', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
            A('role_other', 'text', 'Other role?'),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [{ text: 'Role?', attributeId: 'role', allowOther: true }],
          },
        ],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    expect(varNames(r.protocol, 'person')).toEqual(
      expect.arrayContaining(['role', 'role_other', 'role_other_2']),
    );
  });

  it('moves the form of a generator that follows an earlier one into a form after it', async () => {
    const r = await build(
      design({
        nodeTypes: [person([A('age', 'number', 'Age?')])],
        stages: [ng(), ng('later', { method: 'form', attributeIds: ['age'] })],
      }),
    );
    expect(r.codes).toContain('FORM_AFTER_NAMES');
    expect(r.retry).toBe(true);
    expect(r.validation.success).toBe(true);
    const ids = r.stages.map((s) => s.id);
    // the form is a new kind of task, so its introduction screen comes first
    expect(
      ids.slice(
        ids.indexOf(sketchStageId('later')) + 1,
        ids.indexOf(sketchStageId('later')) + 3,
      ),
    ).toEqual(['later_details_intro', 'later_details'].map(sketchStageId));
    expect(stageById(r.stages, 'later').type).toBe('NameGeneratorQuickAdd');
    const details = stageById(r.stages, 'later_details') as Stage & {
      form: { fields: unknown[] };
    };
    expect(details.type).toBe('AlterForm');
    expect(details.form.fields).toHaveLength(1);
  });

  it('keeps multi_choice attributes out of bins, which record one choice', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('roles', 'multi_choice', 'Roles?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              { text: 'Roles?', attributeId: 'roles', allowOther: false },
            ],
          },
        ],
      }),
    );
    expect(r.codes).toContain('WRONG_KIND');
    expect(r.stages.some((s) => s.type === 'CategoricalBin')).toBe(false);
  });

  it('drops a tag whose id has no usable characters instead of emitting an empty variable', async () => {
    const r = await build(
      design({
        stages: [
          ng('ng', { prompts: [{ text: '谁?', tagAttributeId: '朋友' }] }),
        ],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    expect(varNames(r.protocol, 'person')).not.toContain('');
    expect(r.codes).toContain('MISSING_ATTRIBUTE');
    expect(stageById(r.stages, 'ng').prompts).toHaveLength(1);
  });

  it('reports a filter condition on an un-sluggable attribute id', async () => {
    const r = await build(
      design({
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                { attributeId: '—', operator: 'answered', value: '' },
              ],
            },
            attributeIds: ['name'],
          },
        ],
      }),
    );
    expect(r.codes).toContain('UNKNOWN_ATTRIBUTE');
  });

  it.each([
    [
      'alterForm',
      { kind: 'alterForm', ...c('f'), nodeTypeId: 'person', filter: noFilter },
    ],
    ['form nameGenerator', ng('f', { method: 'form' })],
  ])(
    'rejects the geospatial location attribute in a %s in design terms',
    async (_, form) => {
      const r = await build(
        design({
          nodeTypes: [person([A('age', 'number', 'Age?')])],
          stages: [
            ng(),
            {
              kind: 'geospatial',
              ...c('g'),
              nodeTypeId: 'person',
              filter: noFilter,
              mapRegion: 'world',
              prompts: [{ text: 'Where?', locationAttributeId: 'country' }],
            },
            { ...form, attributeIds: ['country', 'age'] },
          ],
        }),
      );
      expect(
        r.validation.success,
        JSON.stringify(r.validation.error?.issues),
      ).toBe(true);
      expect(r.codes).toContain('WRONG_KIND');
      expect(JSON.stringify(stageById(r.stages, 'f'))).not.toContain(
        'person_country',
      );
    },
  );

  it('removes an "all" condition on a second node type, which no single node could meet', async () => {
    const nt = (id: string) => ({ ...person(), id, singular: id, plural: id });
    const r = await build(
      design({
        nodeTypes: [nt('a'), nt('b')],
        stages: [
          ng('n1', { nodeTypeId: 'a' }),
          ng('n2', { nodeTypeId: 'b' }),
          {
            kind: 'information',
            ...c('i'),
            role: 'transition',
            content: 'x',
            skipLogic: {
              mode: 'show_only_if',
              whenSkipped: 'next_stage',
              match: 'all',
              conditions: ['a', 'b'].map((typeId) => ({
                about: 'nodes',
                typeId,
                attributeId: '',
                operator: 'any_exist',
                value: '',
              })),
            },
          },
        ],
      }),
    );
    expect(r.codes).toContain('MIXED_ALL_CONDITION');
    const types = stageById(r.stages, 'i').skipLogic?.filter.rules.map(
      (x) => x.options.type,
    );
    expect(types).toEqual([sketchTypeId('a')]);
  });

  it.each([
    ['is', 'no', 'NOT'],
    ['is_not', 'yes', 'NOT'],
    ['is', 'yes', 'EXACTLY'],
    ['is_not', 'no', 'EXACTLY'],
  ])(
    'compiles yes_no %s "%s" against true, so a never-set tag counts as no',
    async (operator, value, compiled) => {
      const r = await build(
        design({
          nodeTypes: [person([A('age', 'number', 'Age?')])],
          stages: [
            ng('ng', {
              prompts: [
                { text: 'Who drinks with you?', tagAttributeId: 'drinks_with' },
              ],
            }),
            {
              kind: 'alterForm',
              ...c('af'),
              nodeTypeId: 'person',
              filter: {
                match: 'all',
                conditions: [{ attributeId: 'drinks_with', operator, value }],
              },
              attributeIds: ['age'],
            },
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(stageById(r.stages, 'af').filter?.rules[0]?.options).toMatchObject(
        { operator: compiled, value: true },
      );
    },
  );

  it.each([
    ['is', 'no', 'EXACTLY', false],
    ['is_not', 'yes', 'EXACTLY', false],
    ['is', 'yes', 'EXACTLY', true],
    ['is_not', 'no', 'EXACTLY', true],
  ])(
    'compiles a form yes_no %s "%s" exactly, so a blank answer matches neither',
    async (operator, value, compiled, compiledValue) => {
      const r = await build(
        design({
          egoAttributes: [A('drinks', 'yes_no', 'Do you drink?')],
          stages: [
            { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
            {
              kind: 'information',
              ...c('i'),
              role: 'transition',
              content: 'Thanks.',
              skipLogic: {
                mode: 'show_only_if',
                whenSkipped: 'next_stage',
                match: 'all',
                conditions: [
                  {
                    about: 'participant',
                    typeId: '',
                    attributeId: 'drinks',
                    operator,
                    value,
                  },
                ],
              },
            },
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(
        stageById(r.stages, 'i').skipLogic?.filter.rules[0]?.options,
      ).toMatchObject({ operator: compiled, value: compiledValue });
    },
  );

  it('removes a narrative whose only map has skip conditions or a filter', async () => {
    const map = (id: string, skipLogic: Json, filter: Json) => ({
      kind: 'sociogram',
      ...c(id),
      skipLogic,
      nodeTypeId: 'person',
      filter,
      prompts: [
        {
          task: 'position',
          text: 'Place them.',
          relationshipId: '',
          attributeId: '',
        },
      ],
    });
    const story = {
      kind: 'narrative',
      ...c('story'),
      nodeTypeId: 'person',
      filter: noFilter,
      views: [
        {
          label: 'Everyone',
          groupByAttributeId: '',
          relationshipIds: [],
          highlightAttributeIds: [],
        },
      ],
    };
    const conditional = {
      mode: 'skip_if',
      whenSkipped: 'next_stage',
      match: 'all',
      conditions: [
        {
          about: 'participant',
          typeId: '',
          attributeId: 'drinks',
          operator: 'is',
          value: 'no',
        },
      ],
    };
    const adults = {
      match: 'all',
      conditions: [{ attributeId: 'age', operator: 'at_least', value: '18' }],
    };
    const withMap = (mapSkip: Json, mapFilter: Json = noFilter) =>
      build(
        design({
          egoAttributes: [A('drinks', 'yes_no', 'Do you drink?')],
          nodeTypes: [person([A('age', 'number', 'Age?')])],
          stages: [
            { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
            ng('ng', { method: 'form', attributeIds: ['age'] }),
            map('map', mapSkip, mapFilter),
            story,
          ],
        }),
      );

    const skipped = await withMap(conditional);
    expect(skipped.codes).toContain('NARRATIVE_WITHOUT_MAP');
    expect(skipped.stages.some((s) => s.id === sketchStageId('story'))).toBe(
      false,
    );

    const filtered = await withMap(always, adults);
    expect(filtered.codes).not.toContain('BAD_FILTER');
    expect(filtered.codes).toContain('NARRATIVE_WITHOUT_MAP');
    expect(filtered.stages.some((s) => s.id === sketchStageId('story'))).toBe(
      false,
    );

    const shown = await withMap(always);
    expect(shown.codes).not.toContain('NARRATIVE_WITHOUT_MAP');
    expect(shown.stages.some((s) => s.id === sketchStageId('story'))).toBe(
      true,
    );
  });

  it('reports a strengthless prompt removed from a mixed with_strength census', async () => {
    const r = await build(
      design({
        relationships: [
          {
            id: 'knows',
            name: 'Know each other',
            attributes: [
              A('strength', 'ordered', '', {
                options: ['weak', 'medium', 'strong'],
              }),
            ],
          },
          { id: 'dates', name: 'Date', attributes: [] },
        ],
        stages: [
          ng(),
          {
            kind: 'relationshipCensus',
            ...c('rc'),
            nodeTypeId: 'person',
            filter: noFilter,
            method: 'with_strength',
            prompts: [
              {
                text: 'How strong?',
                relationshipId: 'knows',
                strengthAttributeId: 'strength',
                noTieLabel: '',
              },
              {
                text: 'Dating?',
                relationshipId: 'dates',
                strengthAttributeId: '',
                noTieLabel: '',
              },
            ],
          },
          {
            kind: 'information',
            ...c('i'),
            role: 'transition',
            content: 'x',
            skipLogic: {
              mode: 'show_only_if',
              whenSkipped: 'next_stage',
              match: 'any',
              conditions: [
                {
                  about: 'relationships',
                  typeId: 'dates',
                  attributeId: '',
                  operator: 'any_exist',
                  value: '',
                },
              ],
            },
          },
        ],
      }),
    );
    expect(stageById(r.stages, 'rc').prompts?.map((p) => p.text)).toEqual([
      { en: 'How strong?' },
    ]);
    const removed = r.issues.find((i) => i.code === 'NO_STRENGTH_REMOVED');
    expect(removed?.message).toContain('"Dating?" was removed');
    expect(r.issues.map((i) => i.message).join('\n')).not.toContain(
      'asked as a yes/no',
    );
    // "dates" ties are never created, so a later condition on them is reported
    expect(r.codes).toContain('CONDITION_BEFORE_COLLECTED');
  });

  it('picks a free id for a map attribute when "<id>_map" is also taken', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('country', 'text', 'Country?'),
            A('country_map', 'text', 'Map note?'),
          ]),
        ],
        stages: [
          ng('ng', {
            method: 'form',
            attributeIds: ['country', 'country_map'],
          }),
          {
            kind: 'geospatial',
            ...c('g'),
            nodeTypeId: 'person',
            filter: noFilter,
            mapRegion: 'world',
            prompts: [{ text: 'Where?', locationAttributeId: 'country' }],
          },
        ],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    expect(r.codes).toContain('LOCATION_RENAMED');
    expect(varNames(r.protocol, 'person')).toContain('country_map_2');
  });

  it('asks for consent before an opening screen that is not a welcome', async () => {
    const opening = (role: string) =>
      design({
        administration: 'face_to_face',
        qualitative: true,
        burdenEstimate: {
          expectedPeople: 12,
          screens: 30,
          itemsPerPerson: 4,
          minutes: 20,
        },
        language: 'en',
        endings: [],
        includeConsent: true,
        consentText: 'Do you agree?',
        stages: [
          { kind: 'information', ...c('intro'), role, content: 'Hello' },
          ng(),
        ],
      });
    const order = async (role: string) => {
      const { stages } = await build(opening(role));
      const ids = stages.map((s) => s.id);
      return ids.indexOf(sketchStageId('consent')) <
        ids.indexOf(sketchStageId('intro'))
        ? 'consent first'
        : 'consent after';
    };
    expect(await order('welcome')).toBe('consent after');
    expect(await order('instructions')).toBe('consent first');
  });

  it('asks every roster prompt about each person picked, so overlaps are kept', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([A('close', 'yes_no', ''), A('advice', 'yes_no', '')]),
        ],
        stages: [
          ng('roster', {
            method: 'roster',
            prompts: [
              { text: 'Who are you **close** to?', tagAttributeId: 'close' },
              {
                text: 'Who do you ask for **advice**?',
                tagAttributeId: 'advice',
              },
            ],
          }),
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    const ids = r.stages.map((s) => s.id);
    expect(
      ids.slice(
        ids.indexOf(sketchStageId('roster')) + 1,
        ids.indexOf(sketchStageId('roster')) + 3,
      ),
    ).toEqual(['roster_overlap_intro', 'roster_overlap'].map(sketchStageId));
    const form = stageById(r.stages, 'roster_overlap') as Stage & {
      form: { fields: { prompt: LocalizedText }[] };
    };
    expect(form.type).toBe('AlterForm');
    expect(form.form.fields.map((f) => f.prompt)).toEqual([
      { en: 'Who are you **close** to?' },
      { en: 'Who do you ask for **advice**?' },
    ]);
    // the form is the only writer, so its validation is never bypassed
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
    expect(JSON.stringify(stageById(r.stages, 'roster'))).not.toContain(
      'additionalAttributes',
    );
  });

  it('keeps a tag named before a form, and drops it from the form', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('advice', 'yes_no', 'Do you ask them?'),
            A('age', 'number', 'Age?'),
          ]),
        ],
        stages: [
          ng('ng', {
            prompts: [
              { text: 'Who do you ask for advice?', tagAttributeId: 'advice' },
            ],
          }),
          {
            kind: 'alterForm',
            ...c('details'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['advice', 'age'],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
    expect(r.codes).toContain('FORM_FIELD_WRITTEN_ELSEWHERE');
    expect(r.codes).not.toContain('WRITTEN_WITHOUT_VALIDATION');
  });

  it('keeps a form answer that a stage before a later bins reads', async () => {
    const closeness = A('close', 'ordered', 'How close?', {
      options: ['Not', 'Somewhat', 'Very'],
    });
    const r = await build(
      design({
        nodeTypes: [person([closeness, A('age', 'number', 'Age?')])],
        stages: [
          ng('ng'),
          {
            kind: 'alterForm',
            ...c('early'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'alterForm',
            ...c('reader'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                { attributeId: 'close', operator: 'is', value: 'Very' },
              ],
            },
            attributeIds: ['age'],
          },
          {
            kind: 'bins',
            ...c('late'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              { text: 'How close?', attributeId: 'close', allowOther: false },
            ],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
    const ids = r.stages.map((x) => x.id);
    expect(ids).toContain(sketchStageId('early'));
    expect(ids).not.toContain(sketchStageId('late'));
    expect(r.codes).toContain('WRITTEN_BY_FORM');
  });

  it('reads a tag as unset until the form that asks it has run', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([A('age', 'number', 'Age?'), A('close', 'yes_no', 'Close?')]),
        ],
        stages: [
          ng('ng', {
            prompts: [
              { text: 'Who are you close to?', tagAttributeId: 'close' },
            ],
          }),
          {
            kind: 'alterForm',
            ...c('early'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                { attributeId: 'close', operator: 'is', value: 'no' },
              ],
            },
            attributeIds: ['age'],
          },
          {
            kind: 'alterForm',
            ...c('ask'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(
      stageById(r.stages, 'early').filter?.rules[0]?.options,
    ).toMatchObject({ operator: 'NOT', value: true });
  });

  it('removes a narrative view attribute that no earlier stage collects', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('group', 'single_choice', 'Group?', {
              options: ['A', 'B'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              {
                task: 'position',
                text: 'Place them.',
                relationshipId: '',
                attributeId: '',
              },
            ],
          },
          {
            kind: 'narrative',
            ...c('story'),
            nodeTypeId: 'person',
            filter: noFilter,
            views: [
              {
                label: 'Groups',
                groupByAttributeId: 'group',
                relationshipIds: [],
                highlightAttributeIds: ['close'],
              },
            ],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(
      r.codes.filter((x) => x === 'VIEW_ATTRIBUTE_NOT_COLLECTED'),
    ).toHaveLength(2);
  });

  it('renames a reserved attribute to an id nothing else uses', async () => {
    const r = await build(
      design({
        egoAttributes: [
          A('name_value', 'text', 'Nickname?'),
          A('name', 'text', 'Full name?'),
        ],
        stages: [
          { kind: 'egoForm', ...c('e'), attributeIds: ['name_value', 'name'] },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    const fields = (
      stageById(r.stages, 'e') as Stage & {
        form: { fields: { prompt: LocalizedText }[] };
      }
    ).form.fields.map((f) => f.prompt);
    expect(fields).toEqual([{ en: 'Nickname?' }, { en: 'Full name?' }]);
  });

  it('gives a second map question on the same location its own answer', async () => {
    const r = await build(
      design({
        stages: [
          ng('ng'),
          {
            kind: 'geospatial',
            ...c('g'),
            nodeTypeId: 'person',
            filter: noFilter,
            mapRegion: 'world',
            prompts: [
              { text: 'Where were they born?', locationAttributeId: 'country' },
              { text: 'Where do they live?', locationAttributeId: 'country' },
            ],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(r.codes).toContain('LOCATION_DUPLICATE');
    expect(varNames(r.protocol, 'person')).toEqual(
      expect.arrayContaining(['country', 'country_2']),
    );
  });

  it('keeps two map questions apart when the location id is taken by another attribute', async () => {
    const r = await build(
      design({
        nodeTypes: [person([A('country', 'text', 'Which country?')])],
        stages: [
          ng('ng'),
          {
            kind: 'geospatial',
            ...c('g'),
            nodeTypeId: 'person',
            filter: noFilter,
            mapRegion: 'world',
            prompts: [
              { text: 'Where were they born?', locationAttributeId: 'country' },
              { text: 'Where do they live?', locationAttributeId: 'country' },
            ],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    const map = stageById(r.stages, 'g') as unknown as {
      prompts: { variable: string }[];
    };
    const vars = map.prompts.map((p) => p.variable);
    expect(new Set(vars).size).toBe(2);
  });

  it('keeps a map a narrative reuses when its only highlight moves to a form', async () => {
    const r = await build(
      design({
        nodeTypes: [person([A('close', 'yes_no', 'Are you close?')])],
        stages: [
          ng('ng'),
          {
            kind: 'alterForm',
            ...c('f'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              {
                task: 'highlight',
                text: 'Tap the people you are close to.',
                relationshipId: '',
                attributeId: 'close',
              },
            ],
          },
          {
            kind: 'narrative',
            ...c('story'),
            nodeTypeId: 'person',
            filter: noFilter,
            views: [
              {
                label: 'Everyone',
                groupByAttributeId: '',
                relationshipIds: [],
                highlightAttributeIds: [],
              },
            ],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
    const ids = r.stages.map((x) => x.id);
    expect(ids).toEqual(
      expect.arrayContaining(['map', 'story'].map(sketchStageId)),
    );
  });

  it('caps a roster minimum before generating its rows', async () => {
    const r = await build(
      design({
        stages: [ng('roster', { method: 'roster', minNodes: 5_000_000 })],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(r.codes).toContain('MIN_LOWERED');
    expect(JSON.stringify(r.protocol)).toContain('50 example rows');
  });

  it('generates enough placeholder rows for a roster minimum', async () => {
    const r = await build(
      design({
        stages: [ng('roster', { method: 'roster', minNodes: 15 })],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(JSON.stringify(r.protocol)).toContain('15 example rows');
  });
});

describe('instrument attributes', () => {
  it('records a scored attribute under the id it ends up with', () => {
    const scored = {
      options: ['Never', 'Sometimes', 'Often'],
      optionScores: [0, 1, 2],
    };
    const { design: d } = analyse(
      parseDesign(
        design({
          egoAttributes: [
            A('stress', 'ordered', 'How often stressed?', scored),
            A('stress', 'ordered', 'How often tired?', scored),
          ],
          stages: [{ kind: 'egoForm', ...c('e'), attributeIds: ['stress'] }],
        }),
      ),
    );
    expect(d.instrumentAttributes).toEqual(['ego/stress', 'ego/stress_2']);
  });

  const mapStages = (prompts: Json[]) => [
    ng(),
    {
      kind: 'sociogram',
      ...c('map'),
      nodeTypeId: 'person',
      filter: noFilter,
      prompts,
    },
  ];
  const connect = (relationshipId: string) => ({
    task: 'connect',
    text: `Who ${relationshipId}?`,
    relationshipId,
    attributeId: '',
  });

  it('shows only the relationship being drawn on a connect prompt', async () => {
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
          { id: 'conflict', name: 'In conflict', attributes: [] },
        ],
        stages: mapStages([connect('knows'), connect('conflict')]),
      }),
    );
    expect(r.validation.success).toBe(true);
    const prompts = stageById(r.stages, 'map').prompts as unknown as {
      edges: { create: string; display: string[] };
    }[];
    expect(prompts.map((p) => p.edges)).toEqual([
      { create: sketchTypeId('knows'), display: [sketchTypeId('knows')] },
      {
        create: sketchTypeId('conflict'),
        display: [sketchTypeId('conflict')],
      },
    ]);
  });

  const composer = {
    kind: 'networkComposer',
    ...c('canvas'),
    interviewerNote: 'Talk it through.',
    nodeTypeId: 'person',
    attributeIds: ['role'],
    groupAttributeId: 'circles',
    relationships: [{ relationshipId: 'knows', attributeIds: [] }],
  };
  const narrative = {
    kind: 'narrative',
    ...c('story'),
    nodeTypeId: 'person',
    filter: noFilter,
    views: [
      {
        label: 'Your circles',
        groupByAttributeId: 'circles',
        relationshipIds: ['knows'],
        highlightAttributeIds: [],
      },
    ],
  };
  const composerDesign = (over: Json = {}) =>
    design({
      nodeTypes: [
        person([
          A('role', 'text', 'What is their role?'),
          A('circles', 'multi_choice', '', { options: ['Work', 'Family'] }),
        ]),
      ],
      relationships: [{ id: 'knows', name: 'Know each other', attributes: [] }],
      stages: [composer, narrative],
      ...over,
    });

  it('builds a network composer that a narrative can reuse', async () => {
    const r = await build(composerDesign());
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    expect(r.retry).toBe(false);
    const canvas = stageById(r.stages, 'canvas');
    expect(canvas).toMatchObject({
      type: 'NetworkComposer',
      layout: sketchLayoutId('layout_person'),
      convexHullVariable: sketchVariableId('person_circles'),
      nodes: [
        {
          subject: { entity: 'node', type: sketchTypeId('person') },
          quickAdd: sketchVariableId('person_name'),
          form: {
            fields: [
              { variable: sketchVariableId('person_role'), component: 'Text' },
            ],
          },
        },
      ],
      edges: [{ subject: { entity: 'edge', type: sketchTypeId('knows') } }],
    });
    // it creates the people, so it is never skipped for want of them
    expect(canvas.skipLogic).toBeUndefined();
    expect(stageById(r.stages, 'story').type).toBe('Narrative');
    // the narrative reads the positions the composer set
    expect(stageById(r.stages, 'story').presets).toEqual([
      expect.objectContaining({ layout: sketchLayoutId('layout_person') }),
    ]);
    // the participant may have arranged the composer by hand
    expect(stageById(r.stages, 'story').behaviours).toMatchObject({
      automaticLayout: false,
    });
  });

  it('names the layout so it clashes with no attribute of the node type', async () => {
    const r = await build(
      composerDesign({
        nodeTypes: [
          person([
            A('role', 'text', 'What is their role?'),
            A('circles', 'multi_choice', '', { options: ['Work', 'Family'] }),
            A('layout_person', 'text', 'Where do they live?'),
          ]),
        ],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    expect(stageById(r.stages, 'canvas').layout).toBe(
      sketchLayoutId('layout_person'),
    );
    expect(r.protocol.codebook.layouts).toEqual({
      [sketchLayoutId('layout_person')]: { name: 'layout_person_2' },
    });
  });

  it.each(['layout_person_x', 'layout_person_y'])(
    'names the layout so its position columns clash with no attribute: %s',
    async (attribute) => {
      const r = await build(
        composerDesign({
          nodeTypes: [
            person([
              A('role', 'text', 'What is their role?'),
              A('circles', 'multi_choice', '', { options: ['Work', 'Family'] }),
              A(attribute, 'number', 'How far away do they live?'),
            ]),
          ],
        }),
      );
      expect(
        r.validation.success,
        JSON.stringify(r.validation.error?.issues),
      ).toBe(true);
      expect(r.protocol.codebook.layouts).toEqual({
        [sketchLayoutId('layout_person')]: { name: 'layout_person_2' },
      });
    },
  );

  it.each([
    ['self_administered', true],
    ['face_to_face', false],
  ])(
    'removes narrative and composer stages when administration is %s and qualitative is %s',
    async (administration, qualitative) => {
      const r = await build(
        composerDesign({
          administration,
          qualitative,
          stages: [
            ng(),
            {
              kind: 'sociogram',
              ...c('map'),
              nodeTypeId: 'person',
              filter: noFilter,
              prompts: [connect('knows')],
            },
            narrative,
            composer,
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(r.stages.map((s) => s.type)).not.toContain('Narrative');
      expect(r.stages.map((s) => s.type)).not.toContain('NetworkComposer');
      expect(
        r.issues.filter((i) => i.code === 'NEEDS_FACE_TO_FACE_QUALITATIVE'),
      ).toHaveLength(2);
    },
  );

  it('keeps a composer group that a later form also asks out of that form', async () => {
    const r = await build(
      composerDesign({
        stages: [
          composer,
          {
            kind: 'alterForm',
            ...c('form'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['circles', 'role'],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(findVariableRoleConflicts(r.protocol as never)).toEqual([]);
    expect(stageById(r.stages, 'canvas').convexHullVariable).toBe(
      sketchVariableId('person_circles'),
    );
  });

  it('drops a narrative when a generator after its map adds people with no position', async () => {
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ...mapStages([connect('knows')]),
          ng('ng_more'),
          {
            ...narrative,
            views: [{ ...narrative.views[0], groupByAttributeId: '' }],
          },
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(r.stages.map((s) => s.type)).not.toContain('Narrative');
    expect(
      r.issues.find((i) => i.code === 'NARRATIVE_WITHOUT_MAP')?.message,
    ).toMatch(/after that sociogram adds/);
  });

  it('keeps an earlier relationship form answer that a later strength census also asks', async () => {
    const strength = A('strength', 'ordered', 'How close are they?', {
      options: ['Not close', 'Close', 'Very close'],
    });
    const census = (id: string, method: string) => ({
      kind: 'relationshipCensus',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      method,
      prompts: [
        {
          text: 'Do these two know each other?',
          relationshipId: 'knows',
          strengthAttributeId: method === 'with_strength' ? 'strength' : '',
          noTieLabel: method === 'with_strength' ? 'Not at all' : '',
        },
      ],
    });
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [strength] },
        ],
        stages: [
          ng(),
          census('pairs', 'every_pair'),
          {
            kind: 'relationshipForm',
            ...c('tie_form'),
            relationshipId: 'knows',
            attributeIds: ['strength'],
          },
          census('strength_census', 'with_strength'),
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(findVariableRoleConflicts(r.protocol as never)).toEqual([]);
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('tie_form'));
    expect(r.stages.map((s) => s.id)).not.toContain(
      sketchStageId('strength_census'),
    );
  });

  it('drops a second bins question that would overwrite the same attribute', async () => {
    const bins = (id: string, text: string) => ({
      kind: 'bins',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      prompts: [{ text, attributeId: 'freq', allowOther: false }],
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('freq', 'ordered', 'How often?', {
              options: ['never', 'sometimes', 'often'],
            }),
          ]),
        ],
        stages: [
          ng(),
          bins('b1', 'How often do you see them?'),
          bins('b2', 'How often do you call them?'),
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_BINS_WRITER');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('b1'));
    expect(r.stages.map((s) => s.id)).not.toContain(sketchStageId('b2'));
  });

  it('drops a census question on a relationship an earlier question creates', async () => {
    const census = (id: string, text: string) => ({
      kind: 'relationshipCensus',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      method: 'every_pair',
      prompts: [
        {
          text,
          relationshipId: 'knows',
          strengthAttributeId: '',
          noTieLabel: '',
        },
      ],
    });
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng(),
          census('rc1', 'Do they know each other?'),
          census('rc2', 'Do they work together?'),
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_RELATIONSHIP_CREATOR');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('rc1'));
    expect(r.stages.map((s) => s.id)).not.toContain(sketchStageId('rc2'));
  });

  it.each([
    ['unfiltered', noFilter, true],
    [
      'filtered to close people',
      {
        match: 'all',
        conditions: [
          {
            about: 'nodes',
            typeId: 'person',
            attributeId: 'close',
            operator: 'is',
            value: 'yes',
          },
        ],
      },
      false,
    ],
  ])(
    'sends back a large %s every_pair census only when it is unfiltered',
    async (_label, filter, flagged) => {
      const r = await build(
        design({
          nodeTypes: [person([A('close', 'yes_no', 'Close?')])],
          relationships: [
            { id: 'knows', name: 'Know each other', attributes: [] },
          ],
          stages: [
            ng(),
            {
              kind: 'alterForm',
              ...c('af'),
              nodeTypeId: 'person',
              filter: noFilter,
              attributeIds: ['close'],
            },
            {
              kind: 'relationshipCensus',
              ...c('rc'),
              nodeTypeId: 'person',
              filter,
              method: 'every_pair',
              prompts: [
                {
                  text: 'Do they know each other?',
                  relationshipId: 'knows',
                  strengthAttributeId: '',
                  noTieLabel: '',
                },
              ],
            },
          ],
        }),
      );
      expect(r.codes.includes('UNFILTERED_CENSUS')).toBe(flagged);
      expect(r.retry).toBe(flagged);
    },
  );

  it('sizes the census check by the people every participant must name', async () => {
    const r = await build(
      design({
        burdenEstimate: {
          expectedPeople: 0,
          screens: 10,
          itemsPerPerson: 0,
          minutes: 10,
        },
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng('ng', { minNodes: 12 }),
          {
            kind: 'relationshipCensus',
            ...c('rc'),
            nodeTypeId: 'person',
            filter: noFilter,
            method: 'every_pair',
            prompts: [
              {
                text: 'Do they know each other?',
                relationshipId: 'knows',
                strengthAttributeId: '',
                noTieLabel: '',
              },
            ],
          },
        ],
      }),
    );
    expect(r.codes).toContain('UNFILTERED_CENSUS');
  });

  it('does not add up the minimums of generators that can reuse people', async () => {
    const r = await build(
      design({
        burdenEstimate: {
          expectedPeople: 0,
          screens: 10,
          itemsPerPerson: 0,
          minutes: 10,
        },
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng('ng1', { minNodes: 6 }),
          ng('ng2', { minNodes: 6 }),
          {
            kind: 'relationshipCensus',
            ...c('rc'),
            nodeTypeId: 'person',
            filter: noFilter,
            method: 'every_pair',
            prompts: [
              {
                text: 'Do they know each other?',
                relationshipId: 'knows',
                strengthAttributeId: '',
                noTieLabel: '',
              },
            ],
          },
        ],
      }),
    );
    expect(r.codes).not.toContain('UNFILTERED_CENSUS');
  });

  it('gives a narrative’s filter to each of its views, and the stage none', async () => {
    const view = (label: string) => ({
      label,
      groupByAttributeId: '',
      relationshipIds: [],
      highlightAttributeIds: [],
    });
    const r = await build(
      design({
        nodeTypes: [person([A('age', 'number', 'Age?')])],
        stages: [
          ng(),
          // The filter may only ask about an answer collected before it.
          {
            kind: 'alterForm',
            ...c('af'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
          },
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              {
                task: 'position',
                text: 'Place them.',
                relationshipId: '',
                attributeId: '',
              },
            ],
          },
          {
            kind: 'narrative',
            ...c('story'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                { attributeId: 'age', operator: 'answered', value: '' },
              ],
            },
            views: [view('First'), view('Second')],
          },
        ],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    const story = stageById(r.stages, 'story') as Stage & {
      presets: { filter?: { rules: unknown[] } }[];
    };
    expect(story).not.toHaveProperty('filter');
    expect(story.presets).toHaveLength(2);
    for (const preset of story.presets) {
      expect(preset.filter?.rules).toHaveLength(1);
    }
    // Each view holds a copy of its own.
    expect(withoutIds(story.presets[0]?.filter)).toEqual(
      withoutIds(story.presets[1]?.filter),
    );
    expect(story.presets[0]?.filter).not.toBe(story.presets[1]?.filter);
  });

  it('shows a map only the ties drawn between its own people', async () => {
    const census = {
      kind: 'relationshipCensus',
      ...c('rc'),
      nodeTypeId: 'person',
      filter: noFilter,
      method: 'one_at_a_time',
      prompts: [
        {
          text: 'Do they know each other?',
          relationshipId: 'knows',
          strengthAttributeId: '',
          noTieLabel: '',
        },
      ],
    };
    const story = (id: string, relationshipIds: string[]) => ({
      kind: 'narrative',
      ...c(id),
      nodeTypeId: 'place',
      filter: noFilter,
      views: relationshipIds.length
        ? [
            {
              label: 'Places',
              groupByAttributeId: '',
              relationshipIds,
              highlightAttributeIds: [],
            },
          ]
        : [],
    });
    const r = await build(
      design({
        nodeTypes: [
          person(),
          { ...person(), id: 'place', singular: 'Place', plural: 'Places' },
        ],
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng(),
          ng('ngplace', { nodeTypeId: 'place' }),
          census,
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'place',
            filter: noFilter,
            prompts: [
              {
                task: 'position',
                text: 'Place them.',
                relationshipId: '',
                attributeId: '',
              },
            ],
          },
          story('story1', ['knows']),
          story('story2', []),
        ],
      }),
    );
    console.log(
      JSON.stringify(r.issues),
      r.stages.map((s) => s.type),
    );
    expect(r.codes).toContain('RELATIONSHIP_NOT_CREATED');
    const views = r.stages
      .filter((s) => s.type === 'Narrative')
      .flatMap(
        (s) =>
          (s as Stage & { presets: { edges?: { display?: string[] } }[] })
            .presets,
      );
    expect(views.flatMap((v) => v.edges?.display ?? [])).toEqual([]);
    const map = stageById(r.stages, 'map') as Stage & {
      prompts: { edges?: unknown }[];
    };
    expect(map.prompts[0]?.edges).toBeUndefined();
  });

  it('keeps a later question when the earlier form can be skipped', async () => {
    const r = await build(
      design({
        egoAttributes: [A('drinks', 'yes_no', 'Drink?')],
        nodeTypes: [person([A('age', 'number', 'Age?')])],
        stages: [
          { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
          ng(),
          {
            kind: 'alterForm',
            ...c('af1'),
            skipLogic: {
              mode: 'skip_if',
              whenSkipped: 'next_stage',
              match: 'all',
              conditions: [
                {
                  about: 'participant',
                  typeId: '',
                  attributeId: 'drinks',
                  operator: 'is',
                  value: 'no',
                },
              ],
            },
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
          },
          {
            kind: 'alterForm',
            ...c('af2'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
          },
        ],
      }),
    );
    expect(r.codes).not.toContain('FORM_FIELD_REPEATED');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('af2'));
  });

  it('gives a generated follow-up form a free id', async () => {
    const r = await build(
      design({
        nodeTypes: [person([A('age', 'number', 'Age?')])],
        stages: [
          ng(),
          {
            kind: 'information',
            ...c('later_details'),
            role: 'instructions',
            content: 'Next.',
          },
          ng('later', { method: 'form', attributeIds: ['age'] }),
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    expect(stageById(r.stages, 'later_details_2').type).toBe('AlterForm');
  });

  it('removes a second map question that draws the same ties', async () => {
    const drawTies = (text: string) => ({
      task: 'connect',
      text,
      relationshipId: 'knows',
      attributeId: '',
    });
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng(),
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              drawTies('Who knows whom?'),
              drawTies('Who talks often?'),
            ],
          },
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_RELATIONSHIP_CREATOR');
    const map = stageById(r.stages, 'map') as Stage & { prompts: unknown[] };
    expect(map.prompts).toHaveLength(1);
  });

  it('removes a composer tie type an earlier question already creates', async () => {
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [
          ng(),
          {
            kind: 'relationshipCensus',
            ...c('rc'),
            nodeTypeId: 'person',
            filter: noFilter,
            method: 'one_at_a_time',
            prompts: [
              {
                text: 'Do they know each other?',
                relationshipId: 'knows',
                strengthAttributeId: '',
                noTieLabel: '',
              },
            ],
          },
          {
            kind: 'networkComposer',
            ...c('canvas'),
            nodeTypeId: 'person',
            attributeIds: [],
            groupAttributeId: '',
            relationships: [{ relationshipId: 'knows', attributeIds: [] }],
          },
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_RELATIONSHIP_CREATOR');
    const canvas = stageById(r.stages, 'canvas') as Stage & {
      edges?: unknown[];
    };
    expect(canvas.edges ?? []).toHaveLength(0);
  });

  it('lets a later bins stage for everyone record what a filtered form asked', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'alterForm',
            ...c('af1'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                {
                  about: 'nodes',
                  typeId: 'person',
                  attributeId: 'close',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
            attributeIds: ['role'],
          },
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
        ],
      }),
    );
    expect(r.codes).not.toContain('WRITTEN_BY_FORM');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('b'));
  });

  it('asks a form question once when two forms reach the same people', async () => {
    const af = (id: string, attributeIds: string[]) => ({
      kind: 'alterForm',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      attributeIds,
    });
    const r = await build(
      design({
        nodeTypes: [
          person([A('age', 'number', 'Age?'), A('job', 'text', 'Job?')]),
        ],
        stages: [ng(), af('af1', ['age']), af('af2', ['age', 'job'])],
      }),
    );
    expect(r.codes).toContain('FORM_FIELD_REPEATED');
    expect(r.validation.success).toBe(true);
    const af2 = stageById(r.stages, 'af2') as Stage & {
      form: { fields: { variable: string }[] };
    };
    expect(af2.form.fields).toHaveLength(1);
  });

  it('keeps a later unfiltered question when the earlier form was filtered', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([A('close', 'yes_no', 'Close?'), A('age', 'number', 'Age?')]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'alterForm',
            ...c('af1'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                {
                  about: 'nodes',
                  typeId: 'person',
                  attributeId: 'close',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
            attributeIds: ['age'],
          },
          {
            kind: 'alterForm',
            ...c('af2'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
          },
        ],
      }),
    );
    expect(r.codes).not.toContain('FORM_FIELD_REPEATED');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('af2'));
  });

  it('keeps the roster overlap form when its id needed a suffix', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('age', 'number', 'Age?'),
            A('close', 'yes_no', ''),
            A('advice', 'yes_no', ''),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('roster_overlap'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['age'],
          },
          ng('roster', {
            method: 'roster',
            prompts: [
              { text: 'Who are you **close** to?', tagAttributeId: 'close' },
              {
                text: 'Who do you ask for **advice**?',
                tagAttributeId: 'advice',
              },
            ],
          }),
        ],
      }),
    );
    expect(r.validation.success).toBe(true);
    const form = stageById(r.stages, 'roster_overlap_2') as Stage & {
      form: { fields: { prompt: LocalizedText }[] };
    };
    expect(form.form.fields).toHaveLength(2);
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
  });

  it('keeps a form that reaches everyone over an earlier filtered writer', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                {
                  about: 'nodes',
                  typeId: 'person',
                  attributeId: 'close',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
          {
            kind: 'alterForm',
            ...c('af2'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['role'],
          },
        ],
      }),
    );
    expect(r.codes).toContain('WRITTEN_BY_FORM');
    expect(r.codes).not.toContain('FORM_FIELD_WRITTEN_ELSEWHERE');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('af2'));
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
  });

  it('keeps a map with a position prompt manual, positioning first, and lays out any other automatically', async () => {
    const connectPrompt = {
      task: 'connect',
      text: 'Link the people who know each other.',
      relationshipId: 'knows',
      attributeId: '',
    };
    const positionPrompt = {
      task: 'position',
      text: 'Place the people you are close to near the centre.',
      relationshipId: '',
      attributeId: '',
    };
    const map = (id: string, prompts: Json[]) => ({
      kind: 'sociogram',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      prompts,
    });
    const r = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [ng(), map('m1', [connectPrompt, positionPrompt])],
      }),
    );
    expect(
      r.validation.success,
      JSON.stringify(r.validation.error?.issues),
    ).toBe(true);
    // Positions are a measure, so the map stays manual, and the position
    // prompt is moved first so that people are on the map for the connect one.
    const reordered = stageById(r.stages, 'm1');
    if (reordered.type !== 'Sociogram') throw new Error('m1 is not a map');
    expect(reordered.behaviours).toEqual({ automaticLayout: false });
    expect(
      (reordered.prompts ?? []).map((p) => p.edges?.create !== undefined),
    ).toEqual([false, true]);

    const placedFirst = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [ng(), map('m1', [positionPrompt, connectPrompt])],
      }),
    );
    expect(stageById(placedFirst.stages, 'm1').behaviours).toEqual({
      automaticLayout: false,
    });

    const connectOnly = await build(
      design({
        relationships: [
          { id: 'knows', name: 'Know each other', attributes: [] },
        ],
        stages: [ng(), map('m1', [connectPrompt])],
      }),
    );
    // without a position prompt, the map is laid out automatically
    expect(stageById(connectOnly.stages, 'm1').behaviours).toEqual({
      automaticLayout: true,
    });
  });

  it('drops a second highlight question on the same attribute', async () => {
    const map = (id: string, text: string) => ({
      kind: 'sociogram',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      prompts: [
        { task: 'highlight', text, relationshipId: '', attributeId: 'close' },
      ],
    });
    const r = await build(
      design({
        nodeTypes: [person([A('close', 'yes_no', 'Close?')])],
        stages: [
          ng(),
          map('m1', 'Tap the people you are close to.'),
          map('m2', 'Tap the people you trust.'),
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_HIGHLIGHT_WRITER');
    expect(JSON.stringify(stageById(r.stages, 'm1'))).toContain('close');
    expect(JSON.stringify(stageById(r.stages, 'm2'))).not.toContain(
      'you trust',
    );
  });

  it('keeps highlight questions on one attribute when their maps show different people', async () => {
    const map = (id: string, group: string) => ({
      kind: 'sociogram',
      ...c(id),
      nodeTypeId: 'person',
      filter: {
        match: 'all',
        conditions: [
          {
            about: 'nodes',
            typeId: 'person',
            attributeId: 'group',
            operator: 'includes',
            value: group,
          },
        ],
      },
      prompts: [
        {
          task: 'highlight',
          text: 'Tap the people you are close to.',
          relationshipId: '',
          attributeId: 'close',
        },
      ],
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('group', 'single_choice', 'Group?', {
              options: ['case', 'control'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['group'],
          },
          map('cases', 'case'),
          map('controls', 'control'),
        ],
      }),
    );
    expect(r.codes).not.toContain('DUPLICATE_HIGHLIGHT_WRITER');
    expect(JSON.stringify(stageById(r.stages, 'controls'))).toContain(
      'close to',
    );
  });

  it('keeps an earlier filtered writer when a stage before the form tests its answer', async () => {
    const roleIs = (value: string) => ({
      match: 'all',
      conditions: [
        {
          about: 'nodes',
          typeId: 'person',
          attributeId: 'role',
          operator: 'includes',
          value,
        },
      ],
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('age', 'number', 'Age?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                {
                  about: 'nodes',
                  typeId: 'person',
                  attributeId: 'close',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
          {
            kind: 'alterForm',
            ...c('friends'),
            nodeTypeId: 'person',
            filter: roleIs('friend'),
            attributeIds: ['age'],
          },
          {
            kind: 'alterForm',
            ...c('af2'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['role'],
          },
        ],
      }),
    );
    expect(JSON.stringify(stageById(r.stages, 'b'))).toContain('Role?');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('friends'));
    expect(findVariableRoleConflicts(r.protocol)).toEqual([]);
  });

  it('drops a repeated highlight when the two map filters can show the same person', async () => {
    const map = (id: string, condition: Record<string, string>) => ({
      kind: 'sociogram',
      ...c(id),
      nodeTypeId: 'person',
      filter: {
        match: 'all',
        conditions: [{ about: 'nodes', typeId: 'person', ...condition }],
      },
      prompts: [
        {
          task: 'highlight',
          text: 'Tap the people you are close to.',
          relationshipId: '',
          attributeId: 'close',
        },
      ],
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('age', 'number', 'Age?'),
            A('group', 'single_choice', 'Group?', {
              options: ['case', 'control'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['group', 'age'],
          },
          map('cases', {
            attributeId: 'group',
            operator: 'includes',
            value: 'case',
          }),
          map('adults', {
            attributeId: 'age',
            operator: 'greater_than',
            value: '18',
          }),
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_HIGHLIGHT_WRITER');
  });

  it('keeps an earlier writer when a stage before the form that asks everyone tests it', async () => {
    const closeIsYes = {
      match: 'all',
      conditions: [
        {
          about: 'nodes',
          typeId: 'person',
          attributeId: 'close',
          operator: 'is',
          value: 'yes',
        },
      ],
    };
    const af = (
      id: string,
      attributeIds: string[],
      filter: unknown = noFilter,
    ) => ({
      kind: 'alterForm',
      ...c(id),
      nodeTypeId: 'person',
      filter,
      attributeIds,
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('age', 'number', 'Age?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          af('af0', ['close']),
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: closeIsYes,
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
          af('close_roles', ['role'], closeIsYes),
          af('friends', ['age'], {
            match: 'all',
            conditions: [
              {
                about: 'nodes',
                typeId: 'person',
                attributeId: 'role',
                operator: 'includes',
                value: 'friend',
              },
            ],
          }),
          af('af_all', ['role']),
        ],
      }),
    );
    expect(JSON.stringify(stageById(r.stages, 'b'))).toContain('Role?');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('friends'));
  });

  it('drops a repeated highlight when two map filters name the same answer differently', async () => {
    const map = (id: string, value: string) => ({
      kind: 'sociogram',
      ...c(id),
      nodeTypeId: 'person',
      filter: {
        match: 'all',
        conditions: [
          {
            about: 'nodes',
            typeId: 'person',
            attributeId: 'adult',
            operator: 'is',
            value,
          },
        ],
      },
      prompts: [
        {
          task: 'highlight',
          text: 'Tap the people you are close to.',
          relationshipId: '',
          attributeId: 'close',
        },
      ],
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('adult', 'yes_no', 'Adult?'),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['adult'],
          },
          map('first', 'yes'),
          map('second', 'true'),
        ],
      }),
    );
    expect(r.codes).toContain('DUPLICATE_HIGHLIGHT_WRITER');
  });

  it('keeps a writer after a filtered form when a stage before the form that asks everyone tests it', async () => {
    const closeIsYes = {
      match: 'all',
      conditions: [
        {
          about: 'nodes',
          typeId: 'person',
          attributeId: 'close',
          operator: 'is',
          value: 'yes',
        },
      ],
    };
    const af = (
      id: string,
      attributeIds: string[],
      filter: unknown = noFilter,
    ) => ({
      kind: 'alterForm',
      ...c(id),
      nodeTypeId: 'person',
      filter,
      attributeIds,
    });
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('age', 'number', 'Age?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          af('af0', ['close']),
          af('close_roles', ['role'], closeIsYes),
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
          af('friends', ['age'], {
            match: 'all',
            conditions: [
              {
                about: 'nodes',
                typeId: 'person',
                attributeId: 'role',
                operator: 'includes',
                value: 'friend',
              },
            ],
          }),
          af('af_all', ['role']),
        ],
      }),
    );
    expect(JSON.stringify(stageById(r.stages, 'b'))).toContain('Role?');
    expect(r.stages.map((s) => s.id)).toContain(sketchStageId('friends'));
  });

  it('keeps an earlier writer when a narrative before the form groups by it', async () => {
    const r = await build(
      design({
        nodeTypes: [
          person([
            A('close', 'yes_no', 'Close?'),
            A('role', 'single_choice', 'Role?', {
              options: ['friend', 'family'],
            }),
          ]),
        ],
        stages: [
          ng(),
          {
            kind: 'alterForm',
            ...c('af0'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['close'],
          },
          {
            kind: 'bins',
            ...c('b'),
            nodeTypeId: 'person',
            filter: {
              match: 'all',
              conditions: [
                {
                  about: 'nodes',
                  typeId: 'person',
                  attributeId: 'close',
                  operator: 'is',
                  value: 'yes',
                },
              ],
            },
            prompts: [
              { text: 'Role?', attributeId: 'role', allowOther: false },
            ],
          },
          {
            kind: 'sociogram',
            ...c('map'),
            nodeTypeId: 'person',
            filter: noFilter,
            prompts: [
              {
                task: 'position',
                text: 'Place them.',
                relationshipId: '',
                attributeId: '',
              },
            ],
          },
          {
            kind: 'narrative',
            ...c('story'),
            nodeTypeId: 'person',
            filter: noFilter,
            views: [
              {
                label: 'Roles',
                groupByAttributeId: 'role',
                relationshipIds: [],
                highlightAttributeIds: [],
              },
            ],
          },
          {
            kind: 'alterForm',
            ...c('af2'),
            nodeTypeId: 'person',
            filter: noFilter,
            attributeIds: ['role'],
          },
        ],
      }),
    );
    expect(JSON.stringify(stageById(r.stages, 'b'))).toContain('Role?');
  });

  describe('schema 9', () => {
    const egoForm = {
      kind: 'egoForm',
      ...c('about'),
      attributeIds: ['age'],
    };
    const alterForm = {
      kind: 'alterForm',
      ...c('af'),
      nodeTypeId: 'person',
      filter: noFilter,
      attributeIds: ['age'],
    };

    it('opens only the Ego Form with a heading and text, and ends at a finish stage', async () => {
      const r = await build(
        design({
          egoAttributes: [A('age', 'number', 'Your age?')],
          nodeTypes: [person([A('age', 'number', 'Their age?')])],
          stages: [egoForm, ng(), alterForm],
        }),
      );
      expect(r.validation.success).toBe(true);
      type FormStage = Stage & {
        form: { content: LocalizedText; fields: { id: string }[] };
      };
      const about = stageById(r.stages, 'about') as FormStage;
      const af = stageById(r.stages, 'af') as FormStage;
      // Each form's document places a block for each of its fields.
      const blocks = (s: FormStage) =>
        s.form.fields.map((f) => fieldBlockMarkdown(f.id)).join('\n\n');
      expect(about.introductionPanel).toBeUndefined();
      expect(about.form.content.en).toBe(
        `# About you\n\nPlease answer the following questions about yourself.\n\n${blocks(about)}`,
      );
      expect(af.form.content.en).toBe(blocks(af));
      expect(r.stages.at(-1)?.type).toBe('FinishSession');
      expect(r.protocol.schemaVersion).toBe(9);
      expect(r.protocol.localization).toEqual({
        defaultLocale: 'en',
        locales: ['en'],
      });
    });

    it('shows braces the models wrote as written', async () => {
      const r = await build(
        design({
          stages: [
            ng('ng', {
              prompts: [{ text: 'Who {else}?', tagAttributeId: '' }],
            }),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(stageById(r.stages, 'ng').prompts?.[0]?.text).toEqual({
        en: "Who '{'else'}'?",
      });
    });

    it('writes a type name as one unpadded NFC line', async () => {
      const r = await build(
        design({
          nodeTypes: [{ ...person(), singular: ' Cafe\u0301\nregular ' }],
          stages: [ng()],
        }),
      );
      expect(r.validation.success).toBe(true);
      const codebook = r.protocol.codebook as {
        node: Record<string, { name: string }>;
      };
      expect(codebook.node[sketchTypeId('person')]?.name).toBe('Café regular');
    });
  });

  describe('task introductions', () => {
    const drinks = A('drinks', 'yes_no', 'Do you drink?');
    const skipNonDrinkers = {
      mode: 'skip_if',
      whenSkipped: 'next_stage',
      match: 'all',
      conditions: [
        {
          about: 'participant',
          typeId: '',
          attributeId: 'drinks',
          operator: 'is',
          value: 'no',
        },
      ],
    };
    const af = (id: string, extra: Json = {}) => ({
      kind: 'alterForm',
      ...c(id),
      nodeTypeId: 'person',
      filter: noFilter,
      attributeIds: ['age'],
      ...extra,
    });
    const people = person([
      A('age', 'number', 'Their age?'),
      A('job', 'text', 'Their job?'),
      A('town', 'text', 'Their town?'),
    ]);
    const ids = (stages: Stage[]) => stages.map((s) => s.id);

    it('puts an Information screen before the first stage of each kind of task', async () => {
      const r = await build(
        design({
          nodeTypes: [people],
          stages: [
            ng('ng', { minNodes: 1 }),
            ng('ng2', { prompts: [{ text: 'Who else?', tagAttributeId: '' }] }),
            af('af'),
            af('af2', { attributeIds: ['job'] }),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(ids(r.stages)).toEqual(
        [
          'researcher_notes',
          'ng_intro',
          'ng',
          'ng2',
          'af_intro',
          'af',
          'af2',
          'finish',
        ].map(sketchStageId),
      );
      const intro = stageById(r.stages, 'ng_intro') as Stage & {
        content: LocalizedText;
      };
      expect(intro.type).toBe('Information');
      // The title is the heading that opens the page, then the words.
      expect(intro.content.en).toMatch(/^# Naming people\n\n/);
      expect(intro.content.en).toContain('type the name');
    });

    it('shows the screen exactly when its stage shows', async () => {
      const r = await build(
        design({
          nodeTypes: [people],
          stages: [ng(), af('af')],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(withoutIds(stageById(r.stages, 'af_intro').skipLogic)).toEqual(
        withoutIds(stageById(r.stages, 'af').skipLogic),
      );
      expect(stageById(r.stages, 'af').skipLogic).toBeDefined();
    });

    it('introduces a task again after a stage that may not show', async () => {
      const r = await build(
        design({
          egoAttributes: [drinks],
          nodeTypes: [people],
          stages: [
            { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
            ng('ng', { minNodes: 1 }),
            af('af', { skipLogic: skipNonDrinkers }),
            af('af2', { attributeIds: ['job'] }),
            af('af3', { attributeIds: ['town'] }),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      const all = ids(r.stages);
      expect(all).toContain(sketchStageId('af3'));
      expect(all).toContain(sketchStageId('af_intro'));
      expect(all).toContain(sketchStageId('af2_intro'));
      expect(all).not.toContain(sketchStageId('af3_intro'));
    });

    it('introduces a task again after a stage skipped when no one was named', async () => {
      const colleague = {
        ...people,
        id: 'colleague',
        singular: 'Colleague',
        plural: 'Colleagues',
      };
      const stages = (minNodes: number) => [
        ng('ng', { minNodes }),
        ng('ng_c', {
          nodeTypeId: 'colleague',
          minNodes,
          prompts: [{ text: 'Who do you work with?', tagAttributeId: '' }],
        }),
        af('af'),
        af('af_c', { nodeTypeId: 'colleague' }),
      ];
      const maybe = await build(
        design({ nodeTypes: [people, colleague], stages: stages(0) }),
      );
      expect(maybe.validation.success).toBe(true);
      expect(ids(maybe.stages)).toContain(sketchStageId('af_c_intro'));
      const sure = await build(
        design({ nodeTypes: [people, colleague], stages: stages(1) }),
      );
      expect(sure.validation.success).toBe(true);
      expect(ids(sure.stages)).toContain(sketchStageId('af_intro'));
      expect(ids(sure.stages)).not.toContain(sketchStageId('af_c_intro'));
    });

    it('describes only the composer tools the stage has', async () => {
      const r = await build(
        design({
          nodeTypes: [people],
          stages: [
            {
              kind: 'networkComposer',
              ...c('nc'),
              nodeTypeId: 'person',
              attributeIds: [],
              groupAttributeId: '',
              relationships: [],
            },
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      const text = (
        stageById(r.stages, 'nc_intro') as Stage & {
          content: LocalizedText;
        }
      ).content.en;
      expect(text).toContain('Add people and move them around.');
      expect(text).not.toContain('groups');
      expect(text).not.toContain('draw lines');
    });

    it("keeps the design's own instructions screen as the introduction", async () => {
      const r = await build(
        design({
          stages: [
            {
              kind: 'information',
              ...c('how_to'),
              role: 'instructions',
              content: 'Type each name.',
            },
            ng(),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(ids(r.stages)).not.toContain(sketchStageId('ng_intro'));
    });

    it('adds its own introduction after instructions that may not show', async () => {
      const r = await build(
        design({
          egoAttributes: [drinks],
          stages: [
            { kind: 'egoForm', ...c('e'), attributeIds: ['drinks'] },
            {
              kind: 'information',
              ...c('how_to'),
              skipLogic: skipNonDrinkers,
              role: 'instructions',
              content: 'Type each name.',
            },
            ng(),
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      expect(ids(r.stages)).toContain(sketchStageId('ng_intro'));
    });

    it('explains only the map tasks that are new', async () => {
      const r = await build(
        design({
          relationships: [
            {
              id: 'knows',
              name: 'Know each other',
              attributes: [],
            },
          ],
          stages: [
            ng(),
            {
              kind: 'sociogram',
              ...c('map1'),
              nodeTypeId: 'person',
              filter: noFilter,
              prompts: [
                {
                  task: 'position',
                  text: 'Place them.',
                  relationshipId: '',
                  attributeId: '',
                },
              ],
            },
            {
              kind: 'sociogram',
              ...c('map2'),
              nodeTypeId: 'person',
              filter: noFilter,
              prompts: [
                {
                  task: 'connect',
                  text: 'Who knows whom?',
                  relationshipId: 'knows',
                  attributeId: '',
                },
              ],
            },
          ],
        }),
      );
      expect(r.validation.success).toBe(true);
      const text = (id: string) =>
        (
          stageById(r.stages, id) as Stage & {
            content: LocalizedText;
          }
        ).content.en;
      expect(text('map1_intro')).toContain('onto the circles');
      expect(text('map2_intro')).toContain('tap one and then the other');
      expect(text('map2_intro')).not.toContain('onto the circles');
    });

    it('asks the writer to word each introduction, and uses its wording', async () => {
      const d = parseDesign(design({ stages: [ng()] }));
      const { design: normalized } = analyse(d);
      expect(
        buildWordingRequest(normalized).stages.find(
          (x) => x.stageKey === 'ng/intro',
        )?.draft,
      ).toContain('type the name');
      const r = await buildProtocol(
        d,
        {
          protocolName: '',
          protocolDescription: '',
          stages: [
            {
              stageKey: 'ng/intro',
              label: '',
              title: 'Who you know',
              text: 'Add everyone you can think of.',
            },
          ],
          prompts: [],
          questions: [],
        },
        { now: NOW },
      );
      const intro = (r.protocol.stages as unknown as Stage[]).find(
        (x) => x.id === sketchStageId('ng_intro'),
      ) as Stage & {
        content: LocalizedText;
      };
      expect(intro.content).toEqual({
        en: '# Who you know\n\nAdd everyone you can think of.',
      });
    });
  });
});
