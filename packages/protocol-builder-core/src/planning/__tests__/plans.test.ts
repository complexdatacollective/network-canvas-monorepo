import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  dynamicValueNameFor,
  optionCaseKey,
  validateProtocol,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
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
import { interviewCategoricalAttribute } from '../../testing/categoricalDynamicAttribute.ts';
import { testId, testVariableId } from '../../testing/testId.ts';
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
const INTERVIEW = sectionId({ kind: 'codebookInterview' });
const EMPTY_INTERVIEWS = [
  {},
  { dynamicAttributes: {} },
  { dynamicAttributes: undefined },
];
const interviewDocument = {
  dynamicAttributes: {
    [testVariableId('total')]: {
      name: 'total',
      type: 'number',
      value: { number: 1 },
    },
  },
};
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

  it('removes the interview’s section when it is left empty, on its own or with a stage', () => {
    const held: PlanContext = {
      documents: { ...documents, [INTERVIEW]: interviewDocument },
      access: LEASE,
    };
    for (const document of EMPTY_INTERVIEWS) {
      expect(
        planned(planSubmit(held, { sectionId: INTERVIEW, document })).writes,
      ).toEqual([[INTERVIEW, undefined]]);
      expect(
        planned(
          planSubmit(held, {
            sectionId: STAGE,
            document: stageDocument,
            codebook: [
              { sectionId: INTERVIEW, document: Redacted.make(document) },
            ],
          }),
        ).writes,
      ).toContainEqual([INTERVIEW, undefined]);
    }
    expect(
      planned(
        planSubmit(held, { sectionId: INTERVIEW, document: interviewDocument }),
      ).writes,
    ).toEqual([[INTERVIEW, interviewDocument]]);
  });
});

describe('an empty section of the interview that comes with a stage', () => {
  it.each(EMPTY_INTERVIEWS)('is left out when it is new: %o', (empty) => {
    const codebook = [
      { sectionId: INTERVIEW, document: Redacted.make(empty) },
    ] as const;
    expect(
      planned(
        planSubmit(context(), {
          sectionId: STAGE,
          document: stageDocument,
          codebook,
        }),
      ).writes,
    ).toEqual([[STAGE, stageDocument]]);
    const { id: _id, ...document } = stageDocument;
    const created = planned(
      planCreate(context(), {
        kind: 'stage',
        document,
        codebook,
        nextId: () => testId('created'),
      }),
    );
    expect(created.writes.map(([id]) => id)).not.toContain(INTERVIEW);
  });
});

describe('deleting an option that text has a version for', () => {
  const WEATHER = testId('dynamic/weather');
  const [SUN, RAIN, SNOW] = ['sun', 'rain', 'snow'].map((value) => ({
    id: testId(`option/${value}`),
    value,
    label: { en: value },
  }));
  const [nodeType] = Object.keys(development.codebook.node ?? {});
  if (!SUN || !RAIN || !SNOW || !nodeType) throw new Error('Nothing to test');
  const weather = { id: WEATHER, name: 'weather', nodeType };
  const before = interviewCategoricalAttribute({
    ...weather,
    options: [SUN, RAIN, SNOW],
  });
  const after = interviewCategoricalAttribute({
    ...weather,
    options: [SUN, SNOW],
  });
  const name = dynamicValueNameFor({
    kind: 'interviewDynamicAttribute',
    id: WEATHER,
  });
  const text = (...options: { id: string; value: string }[]) =>
    `{${name}, select, missing {Hello} ${options
      .map(({ id, value }) => `${optionCaseKey(id)} {${value}}`)
      .join(' ')} other {Hello}}`;
  const settings = documents[SETTINGS_SECTION] ?? {};
  // No stage shows this wording, so the assembled protocol leaves it out.
  const unshown = { notShown: { heading: { en: 'Kept' } } };
  const chosen: PlanContext['documents'] = {
    ...documents,
    [INTERVIEW]: before,
    [STAGE]: { ...stageDocument, content: { en: text(SUN, RAIN) } },
    [SETTINGS_SECTION]: {
      ...settings,
      interfaceText: {
        ...unshown,
        navigation: { back: { en: text(SUN, RAIN) } },
      },
    },
  };
  const validity = async (
    writes: Parameters<typeof documentsAfter>[1],
  ): Promise<unknown> => {
    const result = await validateProtocol(
      assembledCurrentProtocol(documentsAfter(chosen, writes)),
    );
    return result.success ? 'valid' : result.error;
  };

  it('starts from a valid protocol', async () => {
    expect(await validity([])).toBe('valid');
  });

  it('takes the versions out of the stages and the interface text', async () => {
    const plan = planned(
      planSubmit(
        { documents: chosen, access: LEASE },
        { sectionId: INTERVIEW, document: after },
      ),
    );
    expect(new Set(idsOf(plan.writes))).toEqual(
      new Set([INTERVIEW, STAGE, SETTINGS_SECTION]),
    );
    const written = documentsAfter(chosen, plan.writes);
    expect(written[STAGE]?.content).toEqual({ en: text(SUN) });
    expect(written[SETTINGS_SECTION]).toEqual({
      ...settings,
      interfaceText: {
        ...unshown,
        navigation: { back: { en: text(SUN) } },
      },
    });
    expect(await validity(plan.writes)).toBe('valid');
  });

  it('writes each section once when the option is deleted from a stage editor', async () => {
    const request = {
      document: chosen[STAGE] ?? {},
      codebook: [{ sectionId: INTERVIEW, document: Redacted.make(after) }],
    };
    const submitted = planned(
      planSubmit(
        { documents: chosen, access: LEASE },
        { ...request, sectionId: STAGE },
      ),
    );
    expect(idsOf(submitted.writes)).toEqual([
      STAGE,
      INTERVIEW,
      SETTINGS_SECTION,
    ]);
    expect(await validity(submitted.writes)).toBe('valid');

    const created = planned(
      planCreate(
        { documents: chosen, access: LEASE },
        {
          ...request,
          kind: 'stage',
          document: {
            type: 'Information',
            label: 'Weather',
            content: { en: text(SUN, RAIN) },
          },
          nextId: () => testId('created'),
        },
      ),
    );
    expect(idsOf(created.writes)).toEqual([
      created.sectionId,
      STAGE_ORDER_SECTION,
      INTERVIEW,
      STAGE,
      SETTINGS_SECTION,
    ]);
    expect(await validity(created.writes)).toBe('valid');
  });

  it('is refused while somebody edits a section that has the versions', () => {
    expect(
      planSubmit(
        { documents: chosen, access: heldElsewhere(STAGE) },
        { sectionId: INTERVIEW, document: after },
      ),
    ).toEqual({ status: 'blocked', blocked: [{ sectionId: STAGE }] });
  });

  it('writes no other section when no option is deleted', () => {
    const plan = planned(
      planSubmit(
        { documents: chosen, access: LEASE },
        { sectionId: INTERVIEW, document: before },
      ),
    );
    expect(plan.writes).toEqual([[INTERVIEW, before]]);
  });
});

describe('planCreate', () => {
  it('creates the interview’s section without an id, and only once', () => {
    const nextId = vi.fn(() => testId('created'));
    const request = {
      kind: 'codebookInterview',
      document: interviewDocument,
      nextId,
    } as const;
    const plan = planned(planCreate(context(), request));
    expect(plan.sectionId).toBe(INTERVIEW);
    expect(plan.writes).toEqual([[INTERVIEW, interviewDocument]]);
    expect(nextId).not.toHaveBeenCalled();
    expect(
      planCreate(
        {
          documents: documentsAfter(documents, plan.writes),
          access: LEASE,
        },
        request,
      ),
    ).toEqual({ status: 'exists', sectionId: INTERVIEW });
  });

  it.each(EMPTY_INTERVIEWS)(
    'refuses an empty section of the interview: %j',
    (document) => {
      expect(
        planCreate(context(), {
          kind: 'codebookInterview',
          document,
          nextId: () => testId('created'),
        }),
      ).toEqual({
        status: 'invalidShape',
        sectionId: INTERVIEW,
        issues: [{ path: [], message: 'An empty section cannot be created.' }],
      });
    },
  );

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

  describe('deleting an Anonymisation stage', () => {
    const anonymisation = development.stages.find(
      ({ type }) => type === 'Anonymisation',
    );
    const [nodeTypeId] = Object.keys(development.codebook.node ?? {});
    if (!anonymisation || !nodeTypeId) throw new Error('Not a usable protocol');
    const NODE = sectionId({ kind: 'codebookNode', typeId: nodeTypeId });
    const SECOND = sectionId({ kind: 'stage', stageId: testId('second') });
    const nameId = testId('name');
    const noteId = testId('note');
    const plain = {
      ...documents[NODE],
      variables: {
        [nameId]: { name: 'encrypted_name', type: 'text' },
        [noteId]: { name: 'note', type: 'text' },
      },
    };
    // The person type of the Family Pedigree encrypts its name attribute too.
    const familyMember = Object.entries(development.codebook.node ?? {}).find(
      ([, { name }]) => name === 'family member',
    );
    if (!familyMember) throw new Error('Not a usable protocol');
    const [familyTypeId, { variables: familyVariables = {} }] = familyMember;
    const FAMILY = sectionId({ kind: 'codebookNode', typeId: familyTypeId });
    const plainFamily = {
      ...documents[FAMILY],
      variables: Object.fromEntries(
        Object.entries(familyVariables).map(([id, variable]) => {
          const { encrypted: _encrypted, ...rest } = {
            encrypted: undefined,
            ...variable,
          };
          return [id, rest];
        }),
      ),
    };
    const order = documents[STAGE_ORDER_SECTION];
    const encrypted: PlanContext = {
      ...context(),
      documents: deepFreeze({
        ...documents,
        [NODE]: {
          ...plain,
          variables: {
            ...plain.variables,
            [nameId]: { ...plain.variables[nameId], encrypted: true },
          },
        },
        [SECOND]: { ...anonymisation, id: testId('second') },
        [STAGE_ORDER_SECTION]: {
          ...order,
          stages: [testId('second'), ...development.stages.map(({ id }) => id)],
        },
      }),
    };

    it.each([
      [anonymisation.id, testId('second')],
      [testId('second'), anonymisation.id],
    ])(
      'stops encrypting every attribute only with the last one (%s, then %s)',
      (first, last) => {
        const one = planned(planDeleteStage(encrypted, first));
        expect(idsOf(one.writes)).toEqual([
          sectionId({ kind: 'stage', stageId: first }),
          STAGE_ORDER_SECTION,
        ]);

        const both = planned(
          planDeleteStage(
            {
              ...encrypted,
              documents: documentsAfter(encrypted.documents, one.writes),
            },
            last,
          ),
        );
        expect(idsOf(both.writes)).toEqual([
          sectionId({ kind: 'stage', stageId: last }),
          STAGE_ORDER_SECTION,
          NODE,
          FAMILY,
        ]);
        expect(both.writes.slice(-2)).toEqual([
          [NODE, plain],
          [FAMILY, plainFamily],
        ]);
      },
    );

    it('is blocked by an editor of a node type with an encrypted attribute only for the last one', () => {
      const access = heldElsewhere(NODE);
      const one = planned(
        planDeleteStage({ ...encrypted, access }, testId('second')),
      );
      expect(
        planDeleteStage(
          {
            documents: documentsAfter(encrypted.documents, one.writes),
            access,
          },
          anonymisation.id,
        ),
      ).toEqual({ status: 'blocked', blocked: [{ sectionId: NODE }] });
    });

    it('is not what deleting any other stage does', () => {
      const plan = planned(planDeleteStage(encrypted, stage.id));
      expect(idsOf(plan.writes)).toEqual([STAGE, STAGE_ORDER_SECTION]);
    });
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

  type EveryOperation = {
    [Type in ProtocolOperation['type']]: Extract<
      ProtocolOperation,
      { type: Type }
    >;
  };

  /** An operation of every type, each with documents that it changes. */
  const casesFor = (protocol: CurrentProtocol, resourceId: string) => {
    const { defaultLocale } = protocol.localization;
    const index = protocol.stages.findIndex(
      ({ type }) => type === 'Information',
    );
    const information = protocol.stages[index];
    if (information === undefined) throw new Error('No Information stage');
    const owner = ['stages', index] as const;
    const sections = Object.fromEntries(protocolSections(protocol));
    const settings = {
      ...sections[SETTINGS_SECTION],
      localization: { defaultLocale, locales: [defaultLocale, 'es'] },
    };
    const assets = sections[ASSETS_SECTION] ?? {};
    const withoutReview = {
      ...sections,
      [SETTINGS_SECTION]: settings,
      [ASSETS_SECTION]: {
        ...assets,
        replacement: assets[resourceId],
        withheld: { type: 'apikey', name: 'A key without its value' },
      },
    };
    const withReview = {
      ...withoutReview,
      [SETTINGS_SECTION]: { ...settings, experiments: { protocolReview: {} } },
    };
    const operations: EveryOperation = {
      addLocales: { type: 'addLocales', locales: ['fr'] },
      removeLocale: { type: 'removeLocale', locale: 'es' },
      changeLocale: { type: 'changeLocale', from: 'es', to: 'es-MX' },
      setDefaultLocale: { type: 'setDefaultLocale', locale: 'es' },
      setFallbackLocale: { type: 'setFallbackLocale', locale: 'en' },
      setLocalizedStrings: {
        type: 'setLocalizedStrings',
        updates: [
          {
            path: [...owner, 'content'],
            value: { [defaultLocale]: 'Changed' },
          },
        ],
        definitions: [
          { owner, key: 'conditions', value: information.conditions ?? {} },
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
        stageId: information.id,
        beforeStageId: protocol.stages[0]?.id ?? null,
      },
      duplicateStage: {
        type: 'duplicateStage',
        stageId: information.id,
        newStageId: testId('copy'),
        label: 'Copy',
      },
      removeResource: { type: 'removeResource', resourceId },
      replaceResource: {
        type: 'replaceResource',
        resourceId,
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
      enableProtocolReview: withoutReview,
      setFallbackLocale: {
        ...withReview,
        [SETTINGS_SECTION]: {
          ...withReview[SETTINGS_SECTION],
          localization: {
            defaultLocale: 'yua',
            locales: ['yua', defaultLocale, 'es'],
          },
        },
      },
    };
    return Object.values(operations).map((operation) => ({
      type: operation.type,
      operation,
      from: startingFrom[operation.type] ?? withReview,
    }));
  };

  describe.each([
    ['Development', development, 'rubberduck'],
    [
      'all-interfaces',
      CurrentProtocolSchema.parse(allInterfaces),
      'roster_data',
    ],
  ])('on the valid %s protocol', (_name, protocol, resourceId) => {
    it.each(casesFor(protocol, resourceId))(
      'takes an operation of the type $type',
      ({ operation, from }) => {
        const plan = planned(
          planOperation({ ...context(), documents: from }, operation, '1'),
        );
        expect(plan.writes).not.toEqual([]);
      },
    );
  });

  const form = development.stages.find(({ type }) => type === 'EgoForm');
  if (form?.type !== 'EgoForm') throw new Error('No form');
  const FORM = sectionId({ kind: 'stage', stageId: form.id });
  const [firstField] = form.form.fields;

  const replacing = (
    changes: Readonly<Record<string, unknown>>,
    from = context(),
  ) =>
    planOperation(
      from,
      {
        type: 'replaceProtocol',
        base: '1',
        protocol: Object.assign(
          {},
          assembledCurrentProtocol(from.documents),
          changes,
        ),
      },
      '1',
    );

  it.each([
    [
      'condition',
      'conditions',
      { [Object.keys(stage.conditions ?? {})[0] ?? '']: { rules: 'all' } },
    ],
    [
      'function',
      'functions',
      { [testId('function')]: { function: 'unknown' } },
    ],
  ] as const)('refuses a malformed %s', (_case, key, value) => {
    const [id = ''] = Object.keys(value);
    // Only a definition that some text uses is kept.
    const name = `${key.slice(0, -1)}_${id.replaceAll('-', '_')}`;
    const shown =
      key === 'conditions'
        ? `{${name}, select, true {Yes} other {No}}`
        : `{${name}}`;
    expect(
      planOperation(
        context(),
        {
          type: 'setLocalizedStrings',
          updates: [{ path: contentPath, value: { en: shown } }],
          definitions: [{ owner: contentOwner, key, value }],
        },
        '1',
      ),
    ).toMatchObject({
      status: 'invalidShape',
      sectionId: STAGE,
      issues: [{ path: [key, id, expect.any(String)] }],
    });
  });

  it('refuses text that leaves a form without a field', () => {
    expect(
      planOperation(
        context(),
        {
          type: 'setLocalizedStrings',
          updates: [
            {
              path: [
                'stages',
                development.stages.indexOf(form),
                'form',
                'content',
              ],
              value: { en: 'No questions' },
            },
          ],
        },
        '1',
      ),
    ).toMatchObject({
      status: 'invalidShape',
      sectionId: FORM,
      issues: [{ path: ['form', 'fields'] }],
    });
  });

  it('refuses a field that a form has twice', () => {
    const fields = [
      ...form.form.fields,
      { ...firstField, id: testId('repeat') },
    ];
    expect(
      replacing({
        stages: development.stages.map((each) =>
          each === form ? { ...form, form: { ...form.form, fields } } : each,
        ),
      }),
    ).toMatchObject({
      status: 'invalidShape',
      sectionId: FORM,
      issues: [{ path: ['form', 'fields', fields.length - 1, 'variable'] }],
    });
  });

  it('refuses a language that is declared twice', () => {
    expect(
      replacing({
        localization: { defaultLocale: 'en', locales: ['en', 'es', 'es'] },
      }),
    ).toMatchObject({
      status: 'invalidShape',
      sectionId: SETTINGS_SECTION,
      issues: [{ path: ['localization', 'locales', 2] }],
    });
  });

  describe('when a stored section is malformed', () => {
    const malformed: PlanContext = {
      ...context(),
      documents: {
        ...documents,
        [STAGE]: { ...stageDocument, skipLogic: { action: 'NEVER' } },
      },
    };

    it('takes a valid protocol in its place', () => {
      const plan = planned(
        replacing({ stages: development.stages }, malformed),
      );
      expect(plan.writes).toEqual([[STAGE, stageDocument]]);
    });

    it('refuses an operation that writes it and leaves it malformed', () => {
      const plan = planOperation(
        malformed,
        {
          type: 'setLocalizedStrings',
          updates: [{ path: contentPath, value: { en: 'Changed' } }],
        },
        '1',
      );
      expect(plan).toEqual({
        status: 'invalidShape',
        sectionId: STAGE,
        issues: sectionShapeIssues(STAGE, malformed.documents[STAGE] ?? {}),
      });
      expect(plan).toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ['skipLogic', 'action'] }),
        ]),
      });
    });

    it('takes an operation that does not write it', () => {
      const plan = planned(
        planOperation(malformed, { type: 'setDetails', name: 'Renamed' }, '1'),
      );
      expect(idsOf(plan.writes)).toEqual([SETTINGS_SECTION]);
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
