import { inspect } from 'node:util';

import { Exit, Redacted, Schema } from 'effect';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { ConditionsSchema, type Functions } from '@codaco/protocol-validation';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import type {
  OperationRefusal,
  ProtocolOperation,
} from '../../operations/types.ts';
import { testId } from '../../testing/testId.ts';
import { ProtocolEditingGroup } from '../editingGroup.ts';
import {
  ApplyInputSchema,
  type OperationRefusalSchema,
  protocolOperationOf,
  ProtocolOperationSchema,
} from '../editingSchemas.ts';
import { NotEditing, OperationRefused } from '../errors.ts';
import {
  AcquireLockResultSchema,
  type ReadOnlyReason,
  ReadOnlyReasonSchema,
} from '../schemas.ts';
import { HostSession } from '../session.ts';

type Contract = Schema.Top & {
  readonly DecodingServices: never;
  readonly EncodingServices: never;
};

const overJson = <S extends Contract>(schema: S, value: S['Type']) => {
  const codec = Schema.toCodecJson(schema);
  const wire: unknown = JSON.parse(
    JSON.stringify(Schema.encodeUnknownSync(codec)(value)),
  );
  const decoded: S['Type'] = Schema.decodeUnknownSync(codec)(wire);
  return decoded;
};

const accepts = (schema: Contract, value: unknown) =>
  Exit.isSuccess(Schema.decodeUnknownExit(schema)(value));

const protocol = developmentProtocol();

type WireOperation = typeof ProtocolOperationSchema.Type;

type OperationOf<Type extends ProtocolOperation['type']> = Extract<
  WireOperation,
  { type: Type }
>;

const conditions = ConditionsSchema.parse({
  [testId('condition')]: {
    rules: [
      {
        id: testId('rule'),
        type: 'ego',
        options: { attribute: testId('attribute'), operator: 'EXISTS' },
      },
    ],
  },
});
const functions: Functions = {
  [testId('function')]: { function: 'numberOfEdges', about: 'node' },
};

const operations: {
  [Type in ProtocolOperation['type']]: readonly OperationOf<Type>[];
} = {
  addLocales: [{ type: 'addLocales', locales: ['es', 'fr'] }],
  removeLocale: [{ type: 'removeLocale', locale: 'es' }],
  changeLocale: [{ type: 'changeLocale', from: 'es', to: 'es-MX' }],
  setDefaultLocale: [{ type: 'setDefaultLocale', locale: 'es' }],
  setFallbackLocale: [
    { type: 'setFallbackLocale', locale: 'es' },
    { type: 'setFallbackLocale', locale: null },
  ],
  setLocalizedStrings: [
    {
      type: 'setLocalizedStrings',
      updates: [
        { path: ['stages', 0, 'label'], value: { en: 'Welcome' } },
        { path: ['stages', 1, 'label'] },
      ],
      definitions: [
        { owner: ['stages', 0], key: 'conditions', value: conditions },
        {
          owner: ['codebook', 'node', 'person'],
          key: 'functions',
          value: functions,
        },
        { owner: ['codebook', 'ego'], key: 'functions', value: {} },
      ],
    },
  ],
  setDetails: [
    { type: 'setDetails', name: 'Name', description: '' },
    { type: 'setDetails', name: 'Name' },
  ],
  enableProtocolReview: [{ type: 'enableProtocolReview' }],
  disableProtocolReview: [{ type: 'disableProtocolReview' }],
  setReviewStudyContext: [
    {
      type: 'setReviewStudyContext',
      studyContext: {
        synopsis: 'A study',
        population: 'Adults',
        administration: 'face_to_face',
        researchQuestions: ['Who helps?'],
      },
    },
  ],
  moveStage: [
    { type: 'moveStage', stageId: 'a', beforeStageId: 'b' },
    { type: 'moveStage', stageId: 'a', beforeStageId: null },
  ],
  duplicateStage: [
    {
      type: 'duplicateStage',
      stageId: 'a',
      newStageId: testId('copy'),
      label: 'Copy',
    },
  ],
  removeResource: [{ type: 'removeResource', resourceId: 'a' }],
  replaceResource: [
    { type: 'replaceResource', resourceId: 'a', replacementId: 'b' },
  ],
  replaceProtocol: [
    { type: 'replaceProtocol', base: '1', protocol: Redacted.make(protocol) },
  ],
};

const refusals: readonly OperationRefusal[] = [
  { kind: 'language', reason: 'would-empty' },
  { kind: 'stageNotFound', stageId: 'a' },
  { kind: 'stageMoveBlocked', stageIds: ['a', 'b'] },
  { kind: 'resourceNotFound', resourceId: 'a' },
  { kind: 'resourceTypeMismatch', expected: 'image', found: 'audio' },
  { kind: 'invalidDetails', field: 'name' },
  { kind: 'invalidStageLabel' },
  { kind: 'stale' },
];

const reasons: readonly ReadOnlyReason[] = [
  { kind: 'person', displayName: Redacted.make('Ada') },
  { kind: 'ownOtherTab' },
  { kind: 'leaseLost' },
  { kind: 'leaseLost', displayName: Redacted.make('Ada') },
  { kind: 'publishedVersion', versionNumber: 3 },
  { kind: 'olderSchema', schemaVersion: 8 },
  { kind: 'unavailable' },
];

const nameIn = (reason: ReadOnlyReason) =>
  (reason.kind === 'person' || reason.kind === 'leaseLost') &&
  reason.displayName !== undefined
    ? Redacted.value(reason.displayName)
    : undefined;

describe('the editing group', () => {
  it('has the four procedures, each behind the host session', () => {
    expect([...ProtocolEditingGroup.requests.keys()]).toEqual([
      'Apply',
      'Undo',
      'Redo',
      'GetHistory',
    ]);
    for (const rpc of ProtocolEditingGroup.requests.values()) {
      expect(rpc.middlewares.has(HostSession)).toBe(true);
    }
  });

  it('describes the same operations and refusals as the implementation', () => {
    type WireRefusal = typeof OperationRefusalSchema.Type;
    type NotCarriedAsItIs = { type: 'replaceProtocol' | 'setLocalizedStrings' };
    expectTypeOf<WireOperation['type']>().toEqualTypeOf<
      ProtocolOperation['type']
    >();
    expectTypeOf(
      protocolOperationOf,
    ).returns.toEqualTypeOf<ProtocolOperation>();
    expectTypeOf<
      Exclude<ProtocolOperation, NotCarriedAsItIs>
    >().toExtend<WireOperation>();
    expectTypeOf<WireRefusal>().toExtend<OperationRefusal>();
    expectTypeOf<OperationRefusal>().toExtend<WireRefusal>();
  });

  it.each(Object.values(operations).flat())(
    'carries $type unchanged',
    (operation) => {
      const input = { protocolId: 'p', requestId: 'r', operation };
      const { operation: carried, ...rest } = overJson(ApplyInputSchema, input);
      expect(rest).toEqual({ protocolId: 'p', requestId: 'r' });
      if (carried.type === 'commitResources') throw new Error('Not carried');
      expect(protocolOperationOf(carried)).toEqual(
        protocolOperationOf(operation),
      );
    },
  );

  it('gives the host the protocol of a replaceProtocol, which it never prints', () => {
    const named = { ...protocol, name: 'A private study' };
    const sent = { type: 'replaceProtocol', base: '1', protocol: named };
    const operation = Schema.decodeUnknownSync(
      Schema.toCodecJson(ProtocolOperationSchema),
    )(sent);
    expect(`${JSON.stringify(operation)} ${inspect(operation)}`).not.toContain(
      named.name,
    );
    expect(protocolOperationOf(operation)).toEqual(sent);
  });

  it('carries the commit of staged resources', () => {
    const input = {
      protocolId: 'p',
      requestId: 'r',
      operation: {
        type: 'commitResources',
        editId: 'e',
        resourceIds: ['a', 'b'],
      },
    } as const;
    expect(overJson(ApplyInputSchema, input)).toEqual(input);
  });

  it.each(refusals)('carries the refusal $kind', (refusal) => {
    const { refusal: decoded } = overJson(
      OperationRefused,
      new OperationRefused({ refusal }),
    );
    expect(decoded).toEqual(refusal);
  });

  it.each(reasons)('carries the read-only reason $kind', (reason) => {
    const carried = [
      overJson(ReadOnlyReasonSchema, reason),
      overJson(NotEditing, new NotEditing({ reason })).reason,
    ];
    for (const each of carried) {
      expect(each).toEqual(reason);
      expect(nameIn(each)).toBe(nameIn(reason));
    }
  });

  it.each([
    { kind: 'person', displayName: 'Ada' },
    { kind: 'leaseLost', displayName: 'Ada' },
  ])('hides the name in the reason $kind when it is printed', (sent) => {
    const reason = Schema.decodeUnknownSync(
      Schema.toCodecJson(ReadOnlyReasonSchema),
    )(sent);
    expect(nameIn(reason)).toBe('Ada');
    expect(`${JSON.stringify(reason)} ${inspect(reason)}`).not.toContain('Ada');
  });

  it.each([
    ['an unknown operation', { type: 'dropEverything' }],
    [
      'a copy of a stage with an id that no protocol accepts',
      {
        type: 'duplicateStage',
        stageId: 'a',
        newStageId: 'not an id',
        label: 'Copy',
      },
    ],
    [
      'a malformed condition',
      {
        type: 'setLocalizedStrings',
        updates: [],
        definitions: [
          {
            owner: ['stages', 0],
            key: 'conditions',
            value: { [testId('condition')]: { rules: 'all' } },
          },
        ],
      },
    ],
    [
      'a malformed function',
      {
        type: 'setLocalizedStrings',
        updates: [],
        definitions: [
          {
            owner: ['stages', 0],
            key: 'functions',
            value: {
              [testId('function')]: {
                function: 'numberOfEdges',
                about: 'edge',
              },
            },
          },
        ],
      },
    ],
    [
      'a condition where a function belongs',
      {
        type: 'setLocalizedStrings',
        updates: [],
        definitions: [
          { owner: ['stages', 0], key: 'functions', value: conditions },
        ],
      },
    ],
    [
      'a study without its synopsis',
      { type: 'setReviewStudyContext', studyContext: { population: 'x' } },
    ],
    [
      'a protocol of an older schema',
      {
        type: 'replaceProtocol',
        base: '1',
        protocol: { ...protocol, schemaVersion: 8 },
      },
    ],
    [
      'a protocol whose stages have no ids',
      {
        type: 'replaceProtocol',
        base: '1',
        protocol: { ...protocol, stages: [{ type: 'Information' }] },
      },
    ],
  ])('refuses %s', (_name, operation) => {
    expect(
      accepts(Schema.toCodecJson(ProtocolOperationSchema), operation),
    ).toBe(false);
  });
});

describe('a section opened read-only', () => {
  const answer = {
    lock: 'readOnly',
    document: {},
    revision: { sequence: '1', contentHash: 'a' },
  };

  it('says why when nobody holds it', () => {
    const reason = { kind: 'publishedVersion', versionNumber: 2 };
    const decoded = Schema.decodeUnknownSync(
      Schema.toCodecJson(AcquireLockResultSchema),
    )({ ...answer, reason });
    expect(decoded).toMatchObject({ lock: 'readOnly', reason });
    expect(decoded).not.toHaveProperty('holder');
  });

  it('is refused without a reason', () => {
    expect(
      Exit.isSuccess(
        Schema.decodeUnknownExit(Schema.toCodecJson(AcquireLockResultSchema))(
          answer,
        ),
      ),
    ).toBe(false);
  });
});
