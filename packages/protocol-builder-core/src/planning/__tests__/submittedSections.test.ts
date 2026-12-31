import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  EdgeColorSequence,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import type { SectionDoc } from '../../sections/apply.ts';
import {
  ASSETS_SECTION,
  protocolSections,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '../../sections/protocolSections.ts';
import { sectionId, type ProtocolSectionId } from '../../sections/taxonomy.ts';
import { testId, testTypeId } from '../../testing/testId.ts';
import { documentsAfter } from '../documentsAfter.ts';
import {
  type CreateRequest,
  planCreate,
  planDeleteStage,
  planSubmit,
} from '../sectionPlans.ts';
import type { PlanContext, SectionWrite } from '../types.ts';

const protocol = CurrentProtocolSchema.parse(allInterfaces);
const documents: PlanContext['documents'] = Object.fromEntries(
  protocolSections(protocol),
);

const contextOf = (stored = documents): PlanContext => ({
  documents: stored,
  access: { callerHolds: () => true, blockedBy: () => [] },
});

const stageOfType = (type: CurrentProtocol['stages'][number]['type']) => {
  const stage = protocol.stages.find((each) => each.type === type);
  if (stage === undefined) throw new Error(`No ${type} stage`);
  return stage;
};
const stageSection = (stageId: string) => sectionId({ kind: 'stage', stageId });

const information = stageOfType('Information');
const INFORMATION = stageSection(information.id);
const finish = stageOfType('FinishSession');
const FINISH = stageSection(finish.id);
const ORDER = protocol.stages.map(({ id }) => id);

const writesOf = (
  plan: Readonly<{ status: string }> & {
    readonly writes?: readonly SectionWrite[];
  },
): readonly SectionWrite[] => {
  if (plan.writes === undefined) throw new Error(JSON.stringify(plan));
  return plan.writes;
};

const submit = (
  id: ProtocolSectionId,
  document: SectionDoc,
  stored = documents,
) => planSubmit(contextOf(stored), { sectionId: id, document });

const refusalAt = (id: ProtocolSectionId, path: (string | number)[]) => ({
  status: 'invalidShape',
  sectionId: id,
  issues: [{ path, message: expect.any(String) }],
});

const withOrder = (
  stages: readonly string[],
  others: PlanContext['documents'] = {},
) => ({ ...documents, ...others, [STAGE_ORDER_SECTION]: { stages } });

describe('changing the type of a submitted stage', () => {
  const MESSAGE =
    'A stage cannot be changed into the finish stage, or the finish stage into another kind of stage.';

  it.each([
    [
      'the finish stage into another',
      FINISH,
      { ...information, id: finish.id },
    ],
    [
      'another stage into a finish stage',
      INFORMATION,
      { ...finish, id: information.id },
    ],
  ])('refuses changing %s', (_case, target, document) => {
    expect(submit(target, document)).toEqual({
      status: 'invalidShape',
      sectionId: target,
      issues: [{ path: ['type'], message: MESSAGE }],
    });
  });

  it('takes a finish stage that stays one', () => {
    const renamed = { ...finish, label: 'The end' };
    expect(writesOf(submit(FINISH, renamed))).toEqual([[FINISH, renamed]]);
  });
});

describe('a submitted stage order', () => {
  const submitOrder = (stages: readonly string[], stored = documents) =>
    submit(STAGE_ORDER_SECTION, { stages }, stored);
  const refused = refusalAt(STAGE_ORDER_SECTION, ['stages']);

  it('can move any number of stages', () => {
    const stages = [...ORDER.slice(0, -1).toReversed(), finish.id];
    expect(writesOf(submitOrder(stages))).toEqual([
      [STAGE_ORDER_SECTION, { stages }],
    ]);
  });

  it.each([
    ['leaves a stage out', ORDER.slice(1)],
    ['has a stage that the protocol does not have', [testId('new'), ...ORDER]],
    ['has a stage in the place of another', [testId('new'), ...ORDER.slice(1)]],
    [
      'puts a stage after the finish stage',
      [...ORDER.slice(1), ORDER[0] ?? ''],
    ],
  ])('is refused when it %s', (_case, stages) => {
    expect(submitOrder(stages)).toEqual(refused);
  });

  it('is refused when it contains a stage twice', () => {
    const [first] = ORDER;
    const twice = ORDER.map((id, index) => (index === 1 ? first : id));
    expect(submit(STAGE_ORDER_SECTION, { stages: twice })).toEqual(
      refusalAt(STAGE_ORDER_SECTION, ['stages']),
    );
  });

  it('is refused when it puts a stage before one that skips to it', () => {
    const [source = '', destination = '', ...others] = ORDER;
    const stored = {
      ...documents,
      [stageSection(source)]: {
        ...documents[stageSection(source)],
        skipLogic: {
          action: 'SKIP',
          filter: { join: 'AND', rules: [] },
          destination: { type: 'stage', stageId: destination },
        },
      },
    };
    expect(submitOrder([destination, source, ...others], stored)).toEqual(
      refused,
    );
    expect(submitOrder([destination, source, ...others]).status).toBe('ok');
  });

  it('can change the places of finish stages among themselves', () => {
    const second = testId('second-finish');
    const stored = withOrder([...ORDER, second], {
      [stageSection(second)]: { ...finish, id: second },
    });
    const others = ORDER.slice(0, -1);
    expect(submitOrder([...others, second, finish.id], stored).status).toBe(
      'ok',
    );
    expect(submitOrder([second, ...others, finish.id], stored)).toEqual(
      refused,
    );
  });
});

describe('submitted settings', () => {
  it('keep their changes when the write carries shared words', () => {
    const document = { ...documents[SETTINGS_SECTION], name: 'Renamed' };
    const plan = planSubmit(contextOf(), {
      sectionId: SETTINGS_SECTION,
      document,
      interfaceText: [],
    });
    expect(writesOf(plan)).toEqual([
      [SETTINGS_SECTION, expect.objectContaining({ name: 'Renamed' })],
    ]);
  });
});

describe('a submitted manifest', () => {
  const [assetId = '', ...others] = Object.keys(protocol.assetManifest ?? {});
  const manifest = documents[ASSETS_SECTION] ?? {};

  it('can leave entries out', () => {
    const { [assetId]: _removed, ...rest } = manifest;
    expect(others).not.toEqual([]);
    expect(writesOf(submit(ASSETS_SECTION, rest))).toEqual([
      [ASSETS_SECTION, rest],
    ]);
  });

  it('leaves the same entries out when the write promotes a resource', () => {
    const { [assetId]: promoted, ...rest } = manifest;
    const plan = planSubmit(contextOf(), {
      sectionId: ASSETS_SECTION,
      document: rest,
      assetEntries: { promoted },
    });
    expect(writesOf(plan)).toEqual([[ASSETS_SECTION, { ...rest, promoted }]]);
  });

  it('is refused when it adds or changes an entry', () => {
    const entry = { type: 'image', name: 'A', source: 'a.png' };
    expect(submit(ASSETS_SECTION, { ...manifest, added: entry })).toEqual(
      refusalAt(ASSETS_SECTION, ['added']),
    );
    expect(submit(ASSETS_SECTION, { ...manifest, [assetId]: entry })).toEqual(
      refusalAt(ASSETS_SECTION, [assetId]),
    );
    // A key that every object inherits is not an entry.
    expect(submit(ASSETS_SECTION, { ...manifest, toString: entry })).toEqual(
      refusalAt(ASSETS_SECTION, ['toString']),
    );
  });

  it('can keep an API key that is stored without its value', () => {
    const withheld: SectionDoc = {
      ...manifest,
      withheld: { type: 'apikey', name: 'A key' },
    };
    const { [assetId]: _removed, ...rest } = withheld;
    const stored = { ...documents, [ASSETS_SECTION]: withheld };
    expect(submit(ASSETS_SECTION, rest, stored).status).toBe('ok');
  });
});

describe('a stage as it is stored', () => {
  // `columnMapping` is a required list that may be empty.
  const roster = stageOfType('NameGeneratorRoster');
  const document = {
    ...roster,
    columnMapping: [],
    skipLogic: undefined,
    cardOptions: {},
  };
  const stored = { ...roster, columnMapping: [] };
  const withoutEmpties = Object.fromEntries(
    Object.entries(stored).filter(([key]) => key !== 'cardOptions'),
  );

  it('has no undefined values or empty objects, and keeps empty lists', () => {
    const id = stageSection(roster.id);
    const [write] = writesOf(submit(id, document));
    expect(write?.[1]).toStrictEqual(withoutEmpties);

    const { id: _id, ...created } = document;
    const [createdWrite] = writesOf(
      planCreate(contextOf(), {
        kind: 'stage',
        document: created,
        nextId: () => testId('created'),
      }),
    );
    expect(createdWrite?.[1]).toStrictEqual({
      ...withoutEmpties,
      id: testId('created'),
    });
  });

  it('keeps an empty object that the stage is not valid without', () => {
    const unwritten = { ...finish, finishedContent: {}, skipLogic: undefined };
    expect(writesOf(submit(FINISH, unwritten))).toEqual([[FINISH, unwritten]]);
  });

  it('is the submitted document when there is nothing to leave out', () => {
    const [write] = writesOf(submit(INFORMATION, information));
    expect(write?.[1]).toBe(information);
  });
});

describe('the color of a new edge type', () => {
  const stored = Object.keys(protocol.codebook.edge ?? {}).length;
  const colorAt = (index: number) =>
    EdgeColorSequence[index % EdgeColorSequence.length];
  const edgeSection = (name: string) =>
    sectionId({ kind: 'codebookEdge', typeId: testTypeId(name) });

  it('is the next one when the edge type has none', () => {
    const plan = planCreate(contextOf(), {
      kind: 'codebookEdge',
      document: { name: 'Edge' },
      nextId: () => testTypeId('edge'),
    });
    expect(writesOf(plan)).toEqual([
      [edgeSection('edge'), { name: 'Edge', color: colorAt(stored) }],
    ]);
  });

  it('counts the edge types that come earlier in the same write', () => {
    const existing = Object.keys(protocol.codebook.edge ?? {})[0] ?? '';
    const EXISTING = sectionId({ kind: 'codebookEdge', typeId: existing });
    const unchanged = { name: 'Existing', variables: {} };
    const plan = planSubmit(contextOf(), {
      sectionId: INFORMATION,
      document: information,
      codebook: [
        { sectionId: EXISTING, document: Redacted.make(unchanged) },
        {
          sectionId: edgeSection('one'),
          document: Redacted.make({ name: 'One' }),
        },
        {
          sectionId: edgeSection('two'),
          document: Redacted.make({ name: 'Two', color: 'edge-color-seq-1' }),
        },
        {
          sectionId: edgeSection('three'),
          document: Redacted.make({ name: 'Three' }),
        },
      ],
    });
    const after = documentsAfter(documents, writesOf(plan));
    expect(after[EXISTING]).toEqual(unchanged);
    expect(after[edgeSection('one')]?.color).toBe(colorAt(stored));
    expect(after[edgeSection('two')]?.color).toBe('edge-color-seq-1');
    expect(after[edgeSection('three')]?.color).toBe(colorAt(stored + 2));
  });
});

describe('the finish stages of the interview', () => {
  const second = testId('second-finish');
  const placeOf = (
    document: SectionDoc,
    position: CreateRequest['position'],
  ) => {
    const { id: _id, ...rest } = document;
    const plan = planCreate(contextOf(), {
      kind: 'stage',
      document: rest,
      position,
      nextId: () => second,
    });
    const order = new Map(writesOf(plan)).get(STAGE_ORDER_SECTION)?.stages;
    return Array.isArray(order) ? order.indexOf(second) : -1;
  };
  const last = ORDER.length - 1;

  it('stay last when a stage is created', () => {
    expect(placeOf(information, 1)).toBe(1);
    for (const position of [undefined, last, last + 1, last + 9]) {
      expect(placeOf(information, position)).toBe(last);
    }
  });

  it('take a new finish stage among them, or after them', () => {
    for (const position of [undefined, last + 1, last + 9]) {
      expect(placeOf(finish, position)).toBe(last + 1);
    }
    for (const position of [0, last]) {
      expect(placeOf(finish, position)).toBe(last);
    }
  });

  it('lose all but the last one to a deletion', () => {
    expect(planDeleteStage(contextOf(), finish.id)).toEqual({
      status: 'referenced',
      remaining: [{ sectionId: STAGE_ORDER_SECTION, path: ['stages', last] }],
    });
    const two = withOrder([...ORDER, second], {
      [stageSection(second)]: { ...finish, id: second },
    });
    expect(writesOf(planDeleteStage(contextOf(two), finish.id))).toEqual([
      [FINISH, undefined],
      [
        STAGE_ORDER_SECTION,
        { stages: [...ORDER.filter((id) => id !== finish.id), second] },
      ],
    ]);
  });
});

describe('deleting a stage that another stage names', () => {
  it('is refused for a skip destination', () => {
    const [source = ''] = ORDER;
    const stored = {
      ...documents,
      [stageSection(source)]: {
        ...documents[stageSection(source)],
        skipLogic: {
          action: 'SKIP',
          filter: { join: 'AND', rules: [] },
          destination: { type: 'stage', stageId: information.id },
        },
      },
    };
    expect(planDeleteStage(contextOf(stored), information.id)).toEqual({
      status: 'referenced',
      remaining: [
        {
          sectionId: stageSection(source),
          path: ['skipLogic', 'destination', 'stageId'],
        },
      ],
    });
  });

  it('is refused for the pedigree of a Narrative Pedigree', () => {
    expect(
      planDeleteStage(contextOf(), stageOfType('FamilyPedigree').id),
    ).toEqual({
      status: 'referenced',
      remaining: [
        {
          sectionId: stageSection(stageOfType('NarrativePedigree').id),
          path: ['sourceStageId'],
        },
      ],
    });
  });
});
