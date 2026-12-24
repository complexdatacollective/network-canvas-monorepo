import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import { testId } from '../../__tests__/testId.ts';
import type { ProtocolOperation } from '../../operations/types.ts';
import type { SectionDoc } from '../../sections/apply.ts';
import {
  ASSETS_SECTION,
  protocolSections,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '../../sections/protocolSections.ts';
import { sectionId, type ProtocolSectionId } from '../../sections/taxonomy.ts';
import { sectionShapeIssues } from '../../sections/validation.ts';
import { addedIssues } from '../addedIssues.ts';
import { assembledCurrentProtocol } from '../assembledCurrentProtocol.ts';
import {
  planDeleteEntityType,
  planDeleteLayout,
  planDeleteVariable,
  planSetEdgeTypeDirection,
} from '../codebookPlans.ts';
import { documentsAfter } from '../documentsAfter.ts';
import { planCommitResources, planOperation } from '../operationPlans.ts';
import { planCreate, planDeleteStage, planSubmit } from '../sectionPlans.ts';
import type { PlanContext, WriteAccess } from '../types.ts';

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

const KEY = 'geo-key';
const development = withoutSuppliedWording(developmentProtocol());

// Frozen, so that a plan which changed its input would throw.
const documents: Readonly<Record<string, SectionDoc>> = deepFreeze(
  structuredClone({
    ...Object.fromEntries(protocolSections(development)),
    [ASSETS_SECTION]: {
      ...development.assetManifest,
      [KEY]: { type: 'apikey', name: 'Key', value: 'stored' },
    },
  }),
);

const LEASE: WriteAccess = { callerHolds: () => true, blockedBy: () => [] };
const NO_LOCKS: WriteAccess = { ...LEASE, callerHolds: () => false };
const heldElsewhere = (...held: ProtocolSectionId[]): WriteAccess => ({
  callerHolds: (id) => !held.includes(id),
  blockedBy: (ids) =>
    ids.filter((id) => held.includes(id)).map((id) => ({ sectionId: id })),
});

const context = (access: WriteAccess = LEASE): PlanContext => ({
  documents,
  access,
});

const idsOf = (writes: readonly (readonly [ProtocolSectionId, unknown])[]) =>
  writes.map(([id]) => id);

const isOk = <Plan extends Readonly<{ status: string }>>(
  plan: Plan,
): plan is Extract<Plan, { status: 'ok' }> => plan.status === 'ok';

const planned = <Plan extends Readonly<{ status: string }>>(plan: Plan) => {
  if (!isOk(plan)) throw new Error(JSON.stringify(plan));
  return plan;
};

const stage = development.stages.find(({ type }) => type === 'Information');
if (stage === undefined) throw new Error('No Information stage');
const STAGE = sectionId({ kind: 'stage', stageId: stage.id });
const stageDocument = documents[STAGE] ?? {};
const contentOwner = ['stages', development.stages.indexOf(stage)] as const;
const contentPath = [...contentOwner, 'content'] as const;

describe('planSubmit', () => {
  it('writes the section, its resources, its words and its codebook in order', () => {
    const [nodeType] = Object.keys(development.codebook.node ?? {});
    const node = sectionId({ kind: 'codebookNode', typeId: nodeType ?? '' });
    const plan = planned(
      planSubmit(context(), {
        sectionId: STAGE,
        document: stageDocument,
        assetEntries: { added: { type: 'image', name: 'A', source: 'a.png' } },
        interfaceText: [],
        codebook: [
          { sectionId: node, document: Redacted.make(documents[node] ?? {}) },
        ],
      }),
    );
    expect(idsOf(plan.writes)).toEqual([
      STAGE,
      ASSETS_SECTION,
      SETTINGS_SECTION,
      node,
    ]);
  });

  it('is refused without the lock, and for a section that is not there', () => {
    const request = { sectionId: STAGE, document: stageDocument };
    expect(planSubmit(context(NO_LOCKS), request)).toEqual({
      status: 'notLockHolder',
    });
    const missing = sectionId({ kind: 'stage', stageId: 'missing' });
    expect(planSubmit(context(), { ...request, sectionId: missing })).toEqual({
      status: 'notFound',
      sectionId: missing,
    });
  });

  it('is refused while somebody edits a section that comes with it', () => {
    expect(
      planSubmit(context(heldElsewhere(SETTINGS_SECTION)), {
        sectionId: STAGE,
        document: stageDocument,
        interfaceText: [],
      }),
    ).toEqual({
      status: 'blocked',
      blocked: [{ sectionId: SETTINGS_SECTION }],
    });
  });
});

describe('planCreate', () => {
  const { id: _id, ...document } = stageDocument;

  it('writes the stage under the new id and gives it its place', () => {
    const newId = testId('created');
    const plan = planned(
      planCreate(context(), {
        kind: 'stage',
        document,
        position: 1,
        nextId: () => newId,
      }),
    );
    const created = sectionId({ kind: 'stage', stageId: newId });
    expect(plan.sectionId).toBe(created);
    expect(idsOf(plan.writes)).toEqual([created, STAGE_ORDER_SECTION]);
    const after = assembledCurrentProtocol(
      documentsAfter(documents, plan.writes),
    );
    expect(after.stages.map(({ id }) => id)).toEqual(
      development.stages.map(({ id }) => id).toSpliced(1, 0, newId),
    );
  });

  it('asks for no id when it is blocked', () => {
    const nextId = vi.fn(() => testId('created'));
    const access = heldElsewhere(STAGE_ORDER_SECTION);
    expect(
      planCreate(context(access), { kind: 'stage', document, nextId }).status,
    ).toBe('blocked');
    expect(nextId).not.toHaveBeenCalled();
    planCreate(context(), { kind: 'stage', document, nextId });
    expect(nextId).toHaveBeenCalledOnce();
  });
});

describe('the plans that remove part of the protocol', () => {
  it('leave their input as it was and write only what changes', () => {
    const plan = planned(planDeleteStage(context(), stage.id));
    expect(plan.writes[0]).toEqual([STAGE, undefined]);
    expect(idsOf(plan.writes)).toEqual([STAGE, STAGE_ORDER_SECTION]);

    // `documents` is frozen, so each of these would throw if it changed it.
    for (const typeId of Object.keys(development.codebook.node ?? {})) {
      planDeleteEntityType(context(), 'node', typeId);
      const variables = development.codebook.node?.[typeId]?.variables ?? {};
      for (const variableId of Object.keys(variables)) {
        planDeleteVariable(
          context(),
          { entity: 'node', type: typeId },
          variableId,
        );
      }
    }
    for (const layoutId of Object.keys(development.codebook.layouts ?? {})) {
      planDeleteLayout(context(), layoutId);
    }
    for (const [edgeTypeId, edge] of Object.entries(documents).flatMap(
      ([id, document]) =>
        id.startsWith('codebook:edge:')
          ? [[id.slice('codebook:edge:'.length), document] as const]
          : [],
    )) {
      expect(edge).toBeDefined();
      planSetEdgeTypeDirection(context(), { edgeTypeId, directed: true });
    }
  });

  it('are blocked by the caller’s own lock on the stage', () => {
    expect(
      planDeleteStage(context(heldElsewhere(STAGE)), stage.id).status,
    ).toBe('blocked');
    expect(planDeleteStage(context(), 'missing').status).toBe('notFound');
  });
});

describe('planOperation', () => {
  it('writes only the sections that differ, as the operation leaves them', () => {
    const plan = planned(
      planOperation(context(), { type: 'setDetails', name: 'Renamed' }, '1'),
    );
    expect(idsOf(plan.writes)).toEqual([SETTINGS_SECTION]);

    const many = planned(
      planOperation(
        context(),
        {
          type: 'changeLocale',
          from: development.localization.defaultLocale,
          to: 'cy',
        },
        '1',
      ),
    );
    expect(many.writes.length).toBeGreaterThanOrEqual(4);
    const after = assembledCurrentProtocol(
      documentsAfter(documents, many.writes),
    );
    expect(after.localization.defaultLocale).toBe('cy');
  });

  it('removes the sections that a replacement leaves out', () => {
    const current = assembledCurrentProtocol(documents);
    const plan = planned(
      planOperation(
        context(),
        {
          type: 'replaceProtocol',
          base: '1',
          protocol: {
            ...current,
            stages: current.stages.filter(({ id }) => id !== stage.id),
          },
        },
        '1',
      ),
    );
    expect(plan.writes).toContainEqual([STAGE, undefined]);
  });

  it('keeps the stored value of an API key when the protocol is replaced', () => {
    const current = assembledCurrentProtocol(documents);
    const plan = planned(
      planOperation(
        context(),
        {
          type: 'replaceProtocol',
          base: '1',
          protocol: {
            ...current,
            name: 'Fixed',
            assetManifest: {
              ...current.assetManifest,
              [KEY]: { type: 'apikey', name: 'Key', value: 'placeholder' },
            },
          },
        },
        '1',
      ),
    );
    expect(idsOf(plan.writes)).toEqual([SETTINGS_SECTION]);
    expect(JSON.stringify(plan)).not.toContain('placeholder');
  });

  it.each([
    ['a new asset', 'new-key', undefined],
    [
      'an asset of another type',
      'was-an-image',
      { type: 'image', name: 'Map', source: 'map.png' },
    ],
    ['a key stored without its value', KEY, { type: 'apikey', name: 'Map' }],
  ])(
    'never writes the value of an API key that a replacement gives to %s',
    (_case, assetId, storedAsset) => {
      const { [assetId]: _replaced, ...others } =
        documents[ASSETS_SECTION] ?? {};
      const storedAssets =
        storedAsset === undefined
          ? others
          : { ...others, [assetId]: storedAsset };
      const current = assembledCurrentProtocol(documents);
      const plan = planned(
        planOperation(
          {
            ...context(),
            documents: { ...documents, [ASSETS_SECTION]: storedAssets },
          },
          {
            type: 'replaceProtocol',
            base: '1',
            protocol: {
              ...current,
              assetManifest: {
                ...current.assetManifest,
                [assetId]: {
                  type: 'apikey',
                  name: 'Renamed',
                  value: 'submitted-value',
                },
              },
            },
          },
          '1',
        ),
      );
      expect(JSON.stringify(plan)).not.toContain('submitted-value');
      expect(new Map(plan.writes).get(ASSETS_SECTION)?.[assetId]).toEqual({
        type: 'apikey',
        name: 'Renamed',
      });
    },
  );

  it('refuses a replacement that no section can store', () => {
    const current = assembledCurrentProtocol(documents);
    expect(
      planOperation(
        context(),
        {
          type: 'replaceProtocol',
          base: '1',
          protocol: { ...current, name: '' },
        },
        '1',
      ),
    ).toMatchObject({ status: 'invalidShape', sectionId: SETTINGS_SECTION });
  });

  const image = { type: 'image', name: 'Second duck', source: 'duck-2.png' };
  const withReview = {
    ...documents,
    [ASSETS_SECTION]: { ...documents[ASSETS_SECTION], replacement: image },
    [SETTINGS_SECTION]: {
      ...documents[SETTINGS_SECTION],
      experiments: { protocolReview: {} },
    },
  };
  const everyOperation: {
    [Type in ProtocolOperation['type']]: Extract<
      ProtocolOperation,
      { type: Type }
    >;
  } = {
    addLocales: { type: 'addLocales', locales: ['fr'] },
    removeLocale: { type: 'removeLocale', locale: 'es' },
    changeLocale: { type: 'changeLocale', from: 'es', to: 'es-MX' },
    setDefaultLocale: { type: 'setDefaultLocale', locale: 'es' },
    setFallbackLocale: { type: 'setFallbackLocale', locale: 'en' },
    setLocalizedStrings: {
      type: 'setLocalizedStrings',
      updates: [{ path: contentPath, value: { en: 'Changed' } }],
      definitions: [
        {
          owner: contentOwner,
          key: 'conditions',
          value: stage.conditions ?? {},
        },
      ],
    },
    setDetails: { type: 'setDetails', name: 'Renamed', description: 'About' },
    enableProtocolReview: { type: 'enableProtocolReview' },
    disableProtocolReview: { type: 'disableProtocolReview' },
    setReviewStudyContext: {
      type: 'setReviewStudyContext',
      studyContext: {
        synopsis: 'A study',
        population: 'Adults',
        administration: 'face_to_face',
        researchQuestions: ['Who supports whom?'],
      },
    },
    moveStage: {
      type: 'moveStage',
      stageId: stage.id,
      beforeStageId: development.stages[0]?.id ?? null,
    },
    duplicateStage: {
      type: 'duplicateStage',
      stageId: stage.id,
      newStageId: testId('copy'),
      label: 'Copy',
    },
    removeResource: { type: 'removeResource', resourceId: 'rubberduck' },
    replaceResource: {
      type: 'replaceResource',
      resourceId: 'rubberduck',
      replacementId: 'replacement',
    },
    replaceProtocol: {
      type: 'replaceProtocol',
      base: '1',
      protocol: { ...assembledCurrentProtocol(withReview), name: 'Fixed' },
    },
  };
  const startingFrom: Partial<
    Record<ProtocolOperation['type'], PlanContext['documents']>
  > = {
    enableProtocolReview: documents,
    setFallbackLocale: {
      ...withReview,
      [SETTINGS_SECTION]: {
        ...withReview[SETTINGS_SECTION],
        localization: { defaultLocale: 'yua', locales: ['yua', 'en', 'es'] },
      },
    },
  };

  it.each(Object.values(everyOperation))(
    'takes a well-formed operation of the type $type',
    (operation) => {
      const plan = planned(
        planOperation(
          {
            ...context(),
            documents: startingFrom[operation.type] ?? withReview,
          },
          operation,
          '1',
        ),
      );
      expect(plan.writes).not.toEqual([]);
    },
  );

  it('refuses text definitions that make a section malformed', () => {
    const [conditionId = ''] = Object.keys(stage.conditions ?? {});
    expect(
      planOperation(
        context(),
        {
          type: 'setLocalizedStrings',
          updates: [],
          definitions: [
            {
              owner: contentOwner,
              key: 'conditions',
              value: { [conditionId]: { rules: 'all' } },
            },
          ],
        },
        '1',
      ),
    ).toMatchObject({ status: 'invalidShape', sectionId: STAGE });
  });

  describe('when a stored section is already malformed', () => {
    const form = development.stages.find(({ type }) => type === 'EgoForm');
    if (form?.type !== 'EgoForm') throw new Error('No form');
    const FORM = sectionId({ kind: 'stage', stageId: form.id });
    const { fields } = form.form;
    const malformed = (stageId: string, changes: SectionDoc): PlanContext => {
      const id = sectionId({ kind: 'stage', stageId });
      return {
        ...context(),
        documents: { ...documents, [id]: { ...documents[id], ...changes } },
      };
    };
    const badFields = (...bad: number[]) => ({
      ...form.form,
      fields: fields.map((field, index) =>
        bad.includes(index) ? { ...field, hint: 5 } : field,
      ),
    });
    const replacedBy = (
      from: PlanContext,
      stageId: string,
      changes: SectionDoc,
    ) => {
      const current = assembledCurrentProtocol(from.documents);
      return planOperation(
        from,
        {
          type: 'replaceProtocol',
          base: '1',
          protocol: {
            ...current,
            stages: current.stages.map((each) =>
              each.id === stageId ? Object.assign({}, each, changes) : each,
            ),
          },
        },
        '1',
      );
    };

    it('starts from faults that the check reports', () => {
      const from = malformed(form.id, { form: badFields(0, 1) });
      const issues = sectionShapeIssues(FORM, from.documents[FORM] ?? {});
      expect(issues.map(({ path }) => path)).toEqual([
        ['form', 'fields', 0, 'hint'],
        ['form', 'fields', 1, 'hint'],
      ]);
    });

    it.each([
      everyOperation.addLocales,
      everyOperation.changeLocale,
      everyOperation.setDetails,
      everyOperation.setLocalizedStrings,
      everyOperation.moveStage,
      everyOperation.removeResource,
    ])('still takes $type, which does not add the fault', (operation) => {
      const from = malformed(stage.id, {
        skipLogic: { action: 'NEVER' },
        label: '',
      });
      expect(planOperation(from, operation, '1').status).toBe('ok');
    });

    it('takes a change of the language that a malformed translation is in', () => {
      const from = malformed(stage.id, { content: { en: 'Text', es: '{' } });
      const pathsOf = (held: PlanContext['documents']) =>
        sectionShapeIssues(STAGE, held[STAGE] ?? {}).map(({ path }) => path);
      expect(pathsOf(from.documents)).toEqual([['content', 'es']]);
      const { writes } = planned(
        planOperation(from, everyOperation.changeLocale, '1'),
      );
      expect(pathsOf(documentsAfter(from.documents, writes))).toEqual([
        ['content', 'es-MX'],
      ]);
    });

    it('takes a repair of one fault of two', () => {
      const from = malformed(form.id, { form: badFields(0, 1) });
      expect(replacedBy(from, form.id, { form: badFields(1) }).status).toBe(
        'ok',
      );
    });

    it('takes the removal of an item before a malformed one', () => {
      const from = malformed(form.id, { form: badFields(1) });
      const { fields: held } = badFields(1);
      expect(
        replacedBy(from, form.id, {
          form: { ...form.form, fields: held.slice(1) },
        }).status,
      ).toBe('ok');
    });

    it('takes a repair that lets the check see a fault that was there', () => {
      // The check compares the fields only once each of them is well formed.
      const withRepeat = (list: readonly unknown[]) => ({
        form: {
          ...form.form,
          fields: [...list, { ...fields[1], id: testId('repeat') }],
        },
      });
      const from = malformed(form.id, withRepeat(badFields(0).fields));
      const repaired = withRepeat(fields);
      const pathsOf = (document: SectionDoc) =>
        sectionShapeIssues(FORM, document).map(({ path }) => path);
      expect(pathsOf(from.documents[FORM] ?? {})).toEqual([
        ['form', 'fields', 0, 'hint'],
      ]);
      expect(pathsOf({ ...documents[FORM], ...repaired })).toEqual([
        ['form', 'fields', fields.length, 'variable'],
      ]);
      expect(replacedBy(from, form.id, repaired).status).toBe('ok');
    });

    describe('when the write repairs one fault and causes another', () => {
      const [first, second, ...rest] = fields;
      if (first === undefined || second === undefined) {
        throw new Error('Too few fields');
      }
      const listOf = (...list: readonly unknown[]) => ({
        form: { ...form.form, fields: list },
      });
      const badHint = { ...first, hint: 5 };
      const repeat = { ...second, id: testId('repeat') };

      it.each([
        [
          'replaces a malformed field with a repeat',
          listOf(badHint, second, ...rest),
          listOf(repeat, second, ...rest),
        ],
        [
          'makes the malformed field itself a repeat',
          listOf(badHint, second, ...rest),
          listOf({ ...first, variable: second.variable }, second, ...rest),
        ],
        [
          'gives a malformed attribute the attribute of another field',
          listOf({ ...first, variable: 5 }, second, ...rest),
          listOf({ ...first, variable: second.variable }, second, ...rest),
        ],
        [
          'appends a repeat',
          listOf(badHint, second, ...rest),
          listOf(first, second, ...rest, repeat),
        ],
      ])('refuses a write that %s', (_, stored, written) => {
        expect(
          replacedBy(malformed(form.id, stored), form.id, written),
        ).toMatchObject({
          status: 'invalidShape',
          sectionId: FORM,
          issues: [
            { path: ['form', 'fields', expect.any(Number), 'variable'] },
          ],
        });
      });

      it.each([
        [
          'removes the malformed field',
          listOf(badHint, second, repeat),
          listOf(second, repeat),
        ],
        [
          'corrects the wording of a field that takes part in the repeat',
          listOf({ ...second, prompt: 5 }, repeat),
          listOf(second, repeat),
        ],
        [
          'gives a malformed attribute an attribute of its own',
          listOf({ ...first, variable: 5 }, second, repeat),
          listOf(first, second, repeat),
        ],
      ])(
        'takes a write that %s and leaves an earlier repeat',
        (_, stored, written) => {
          expect(
            replacedBy(malformed(form.id, stored), form.id, written).status,
          ).toBe('ok');
        },
      );
    });

    describe('when the malformed part is an attribute of the codebook', () => {
      const EGO = sectionId({ kind: 'codebookEgo' });
      const age = {
        name: 'age_of_ego',
        type: 'number',
        component: 'Number',
        validation: { minValue: 1, maxValue: 5 },
      };
      const attributes = (...list: readonly unknown[]) => ({
        variables: Object.fromEntries(
          list.map((each, index) => [testId(`attribute ${index}`), each]),
        ),
      });
      const planEgo = (stored: SectionDoc, written: SectionDoc) => {
        const from = {
          ...context(),
          documents: { ...documents, [EGO]: stored },
        };
        const current = assembledCurrentProtocol(from.documents);
        return planOperation(
          from,
          {
            type: 'replaceProtocol',
            base: '1',
            protocol: {
              ...current,
              codebook: Object.assign({}, current.codebook, { ego: written }),
            },
          },
          '1',
        );
      };
      const inverted = { ...age, validation: { minValue: 9, maxValue: 5 } };
      const named = (name: unknown) => ({ ...age, name });

      it('starts from attributes that are well formed', () => {
        expect(sectionShapeIssues(EGO, attributes(age))).toEqual([]);
      });

      it.each([
        [
          'limits that contradict each other',
          attributes({ ...age, validation: { minValue: 'x', maxValue: 5 } }),
          attributes(inverted),
        ],
        [
          'a name that another attribute has',
          attributes(named(5), age),
          attributes(age, age),
        ],
      ])('refuses a repair that brings in %s', (_, stored, written) => {
        expect(planEgo(stored, written)).toMatchObject({
          status: 'invalidShape',
          sectionId: EGO,
        });
      });

      it.each([
        [
          'limits that contradict each other',
          attributes(named(5), inverted),
          attributes(named('other'), inverted),
        ],
        [
          'a name that two attributes have',
          attributes(named(5), age, age),
          attributes(named('other'), age, age),
        ],
      ])('takes a repair that reveals %s', (_, stored, written) => {
        expect(sectionShapeIssues(EGO, written)).not.toEqual([]);
        expect(planEgo(stored, written).status).toBe('ok');
      });
    });

    describe('when the fault depends on a fixed value that the write brings in', () => {
      const OWNER = sectionId({ kind: 'codebookEgo' });
      const settings = documents[SETTINGS_SECTION] ?? {};
      const localized = (...locales: unknown[]) => ({
        ...settings,
        localization: { defaultLocale: 'en', locales },
      });
      const attribute = (changes: SectionDoc) => ({
        variables: {
          [testId('closeness')]: {
            name: 'closeness',
            type: 'ordinal',
            options: [
              { id: testId('close'), label: { en: 'Close' }, value: 1 },
              { id: testId('distant'), label: { en: 'Distant' }, value: 2 },
            ],
            ...changes,
          },
        },
      });
      const withComparison = (values: number[] | 5) => {
        const optionsOf = (list: number[]) =>
          list.map((value) => ({
            id: testId(`option ${value}`),
            label: { en: `Option ${value}` },
            value,
          }));
        return {
          variables: {
            [testId('one')]: {
              name: 'one',
              type: 'categorical',
              options: values === 5 ? 5 : optionsOf(values),
              validation: { required: true, sameAs: testId('two') },
            },
            [testId('two')]: {
              name: 'two',
              type: 'categorical',
              options: optionsOf([1, 2]),
              validation: { required: true },
            },
          },
        };
      };
      const withRepeatedName = (changes: SectionDoc) => ({
        variables: {
          [testId('first')]: { name: 'first', type: 'text', ...changes },
          [testId('second')]: { name: 'repeated', type: 'text' },
          [testId('third')]: { name: 'repeated', type: 'text' },
        },
      });
      const badOptions = [
        { id: testId('close'), label: 5, value: 1 },
        { id: testId('distant'), label: { en: 'Distant' }, value: 2 },
      ];
      const generator = development.stages.find(
        (each) => each.type === 'NameGenerator',
      );
      if (generator?.type !== 'NameGenerator') throw new Error('No generator');
      const GENERATOR = sectionId({ kind: 'stage', stageId: generator.id });
      const panel = {
        id: testId('panel'),
        title: { en: 'People' },
        dataSource: 'existing',
      };
      const rows = { ...panel, dataSource: 'people', columnMapping: {} };
      const withPanels = (...panels: SectionDoc[]) => ({
        ...documents[GENERATOR],
        panels,
      });
      const withoutIds = (missing: number) => ({
        ...form.form,
        fields: fields.map((field, index) =>
          index === missing ? { ...field, id: undefined } : field,
        ),
      });
      const sociogram = development.stages.find(
        (each) => each.type === 'Sociogram',
      );
      if (sociogram === undefined) throw new Error('No sociogram');
      const SOCIOGRAM = sectionId({ kind: 'stage', stageId: sociogram.id });
      const withBackground = (background: SectionDoc) => ({
        ...documents[SOCIOGRAM],
        background,
      });
      const bin = development.stages.find((each) => each.type === 'OrdinalBin');
      if (bin?.type !== 'OrdinalBin') throw new Error('No ordinal bin');
      const BIN = sectionId({ kind: 'stage', stageId: bin.id });
      const withSortRules = (...rules: SectionDoc[]) => ({
        ...documents[BIN],
        prompts: [
          {
            ...bin.prompts[0],
            binSortOrder: rules.map((changes, index) => ({
              id: testId(`rule ${index}`),
              property: testId(`attribute ${index}`),
              direction: 'asc',
              ...changes,
            })),
          },
        ],
      });
      const exists = { attribute: testId('age'), operator: 'EXISTS' };
      const withRule = (options: SectionDoc | undefined) => ({
        ...stageDocument,
        skipLogic: {
          action: 'SKIP',
          filter: {
            join: 'AND',
            rules: [
              {
                id: testId('rule'),
                type: 'ego',
                ...(options === undefined ? {} : { options }),
              },
            ],
          },
        },
      });
      const asset = (changes: SectionDoc) => ({
        duck: { type: 'image', name: 'Duck', source: 'duck.png', ...changes },
      });
      const added = (
        id: ProtocolSectionId,
        stored: SectionDoc,
        written: SectionDoc,
      ) => addedIssues(id, stored, written, new Set(['en', 'es']));

      it('starts from sections that are well formed', () => {
        expect(
          [
            sectionShapeIssues(SETTINGS_SECTION, localized('en', 'es')),
            sectionShapeIssues(OWNER, attribute({})),
            sectionShapeIssues(OWNER, withComparison([1, 2])),
            sectionShapeIssues(GENERATOR, withPanels(panel)),
            sectionShapeIssues(ASSETS_SECTION, asset({})),
            sectionShapeIssues(STAGE, withRule(exists)),
            sectionShapeIssues(BIN, withSortRules({}, {})),
            sectionShapeIssues(SOCIOGRAM, withBackground({ image: 'map' })),
          ].flat(),
        ).toEqual([]);
      });

      it('refuses a language that is declared already', () => {
        const from = {
          ...context(),
          documents: {
            ...documents,
            [SETTINGS_SECTION]: localized('en', 'es', 'not a tag'),
          },
        };
        const current = assembledCurrentProtocol(from.documents);
        expect(
          planOperation(
            from,
            {
              type: 'replaceProtocol',
              base: '1',
              protocol: {
                ...current,
                localization: {
                  defaultLocale: 'en',
                  locales: ['en', 'es', 'es'],
                },
              },
            },
            '1',
          ),
        ).toMatchObject({
          status: 'invalidShape',
          sectionId: SETTINGS_SECTION,
          issues: [{ path: ['localization', 'locales', 2] }],
        });
      });

      it('refuses a type that the options do not belong to', () => {
        const from = {
          ...context(),
          documents: {
            ...documents,
            [OWNER]: attribute({ options: badOptions }),
          },
        };
        const current = assembledCurrentProtocol(from.documents);
        expect(
          planOperation(
            from,
            {
              type: 'replaceProtocol',
              base: '1',
              protocol: {
                ...current,
                codebook: Object.assign({}, current.codebook, {
                  ego: attribute({ type: 'text' }),
                }),
              },
            },
            '1',
          ),
        ).toMatchObject({ status: 'invalidShape', sectionId: OWNER });
      });

      it('refuses a data file without a column mapping', () => {
        expect(
          replacedBy(
            malformed(generator.id, {
              panels: [{ ...panel, dataSource: 5 }],
            }),
            generator.id,
            { panels: [{ ...panel, dataSource: 'people' }] },
          ),
        ).toMatchObject({
          status: 'invalidShape',
          sectionId: GENERATOR,
          issues: [{ path: ['panels', 0, 'columnMapping'] }],
        });
      });

      it.each<[string, ProtocolSectionId, SectionDoc, SectionDoc]>([
        [
          'two languages that are the same, in the place of two malformed ones',
          SETTINGS_SECTION,
          localized('en', 5, 5),
          localized('en', 'es', 'es'),
        ],
        [
          'the same language three times',
          SETTINGS_SECTION,
          localized('en', 'es', 5, 5),
          localized('en', 'es', 'es', 'es'),
        ],
        [
          'a language in the place where the default language has to be',
          SETTINGS_SECTION,
          localized(5, 'es'),
          localized('fr', 'es'),
        ],
        [
          'a type and its input control, with the options of another type',
          OWNER,
          attribute({ options: badOptions, component: 'RadioGroup' }),
          attribute({ type: 'text', component: 'Text' }),
        ],
        [
          'a type in the place of a malformed one, with options',
          OWNER,
          attribute({ type: 5 }),
          attribute({ type: 'text', component: 'Text' }),
        ],
        [
          'a type, with options of another type that have two more faults',
          OWNER,
          attribute({ name: 5, options: [badOptions[0], badOptions[0]] }),
          attribute({ type: 'text', options: [badOptions[0], badOptions[0]] }),
        ],
        [
          'two limits that the type does not have',
          OWNER,
          attribute({ validation: { required: 5 } }),
          attribute({ validation: { minLength: 1, maxLength: 5 } }),
        ],
        [
          'a form in the place of a malformed one, with a field without an id',
          FORM,
          { ...documents[FORM], form: 5 },
          {
            ...documents[FORM],
            form: { ...form.form, fields: [{ ...fields[0], id: undefined }] },
          },
        ],
        [
          'an item without an id, after one without an id is repaired',
          FORM,
          { ...documents[FORM], form: withoutIds(0) },
          { ...documents[FORM], form: withoutIds(1) },
        ],
        [
          'the removal of a malformed image that the background needs',
          SOCIOGRAM,
          withBackground({ image: 5 }),
          withBackground({}),
        ],
        [
          'options that make a comparison with another attribute impossible',
          OWNER,
          withComparison(5),
          withComparison([3, 4]),
        ],
        [
          'the removal of malformed options that a rule needs',
          STAGE,
          withRule({ ...exists, attribute: 5 }),
          withRule(undefined),
        ],
        [
          'a sort rule without an id, after the next one is repaired',
          BIN,
          withSortRules({}, { id: 5 }),
          withSortRules({ id: undefined }, {}),
        ],
        [
          'a type of resource that has no file',
          ASSETS_SECTION,
          asset({ type: 5 }),
          asset({ type: 'apikey' }),
        ],
      ])('refuses %s', (_, id, stored, written) => {
        expect(added(id, stored, written)).not.toEqual([]);
      });

      it.each<[string, ProtocolSectionId, SectionDoc, SectionDoc]>([
        [
          'a language that was declared twice',
          SETTINGS_SECTION,
          localized('en', 'es', 'es', 'not a tag'),
          localized('en', 'es', 'es', 'fr'),
        ],
        [
          'options that the unchanged type did not have before',
          OWNER,
          attribute({ type: 'text', name: 5 }),
          attribute({ type: 'text' }),
        ],
        [
          'a data file that had no column mapping before',
          GENERATOR,
          withPanels({ ...panel, dataSource: 'people', title: 5 }),
          withPanels({ ...panel, dataSource: 'people' }),
        ],
        [
          'an id that two panels had, although a data source is repaired',
          GENERATOR,
          withPanels(panel, { ...rows, dataSource: 5 }),
          withPanels(panel, rows),
        ],
        [
          'one of two keys that the type does not have',
          OWNER,
          attribute({ type: 'text', other: 1 }),
          attribute({ type: 'text' }),
        ],
        [
          'two attributes with one name, by the removal of a malformed rule',
          OWNER,
          withRepeatedName({ validation: 5 }),
          withRepeatedName({}),
        ],
      ])('takes a repair that reveals %s', (_, id, stored, written) => {
        expect(sectionShapeIssues(id, written)).not.toEqual([]);
        expect(added(id, stored, written)).toEqual([]);
      });
    });

    it('refuses a repair that brings in too many values to vary', () => {
      const OWNER = sectionId({ kind: 'codebookEgo' });
      const repeated = { name: 'repeated', type: 'text' };
      const withChoices = (choices: unknown) => ({
        variables: {
          [testId('choices')]: choices,
          [testId('one')]: repeated,
          [testId('two')]: repeated,
        },
      });
      const revealed = (count: number) =>
        addedIssues(
          OWNER,
          withChoices(5),
          withChoices({
            name: 'choices',
            type: 'ordinal',
            options: Array.from({ length: count }, (_, value) => ({
              id: testId(`choice ${value}`),
              label: { en: `Choice ${value}` },
              value,
            })),
          }),
          new Set(['en']),
        );
      expect(revealed(5)).toEqual([]);
      expect(revealed(100)).toHaveLength(1);
    });

    it('refuses another fault, and reports that one only', () => {
      const from = malformed(form.id, { form: badFields(0) });
      expect(replacedBy(from, form.id, { form: badFields(0, 1) })).toEqual({
        status: 'invalidShape',
        sectionId: FORM,
        issues: [
          expect.objectContaining({ path: ['form', 'fields', 1, 'hint'] }),
        ],
      });
    });

    it('refuses the same fault in another place, although one is repaired', () => {
      const from = malformed(form.id, { form: badFields(0) });
      expect(replacedBy(from, form.id, { form: badFields(1) })).toMatchObject({
        status: 'invalidShape',
        sectionId: FORM,
      });
    });

    it('refuses a copy of a malformed stage, which would add its faults', () => {
      const from = malformed(stage.id, { skipLogic: { action: 'NEVER' } });
      expect(
        planOperation(from, everyOperation.duplicateStage, '1'),
      ).toMatchObject({
        status: 'invalidShape',
        sectionId: sectionId({ kind: 'stage', stageId: testId('copy') }),
      });
    });

    it('takes the removal of a malformed resource', () => {
      const from = {
        ...context(),
        documents: {
          ...documents,
          [ASSETS_SECTION]: {
            ...documents[ASSETS_SECTION],
            rubberduck: { type: 'image', name: 'Duck' },
            other: { type: 'image', name: 'Also without a source' },
          },
        },
      };
      expect(
        planOperation(from, everyOperation.removeResource, '1').status,
      ).toBe('ok');
    });
  });

  it('is blocked by a section that somebody edits, and not by others', () => {
    const rename = { type: 'setDetails', name: 'Renamed' } as const;
    expect(
      planOperation(context(heldElsewhere(SETTINGS_SECTION)), rename, '1'),
    ).toMatchObject({ status: 'blocked' });
    expect(
      planOperation(context(heldElsewhere(STAGE)), rename, '1').status,
    ).toBe('ok');
  });
});

describe('planCommitResources', () => {
  it('adds the entries to the manifest', () => {
    const entry = { type: 'image', name: 'A', source: 'a.png' };
    const plan = planned(planCommitResources(context(), { added: entry }));
    expect(plan.writes).toEqual([
      [ASSETS_SECTION, { ...documents[ASSETS_SECTION], added: entry }],
    ]);
  });
});
