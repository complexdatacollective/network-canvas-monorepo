// @vitest-environment node
import { Exit, Redacted, Schema } from 'effect';
import * as RpcSchema from 'effect/rpc/RpcSchema';
import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  assetSourceSchema,
  createProtocolObjectId,
  readDataFileColumns,
} from '@codaco/protocol-validation';

import { sectionId, type ProtocolSectionId } from '../../sections/taxonomy.ts';
import {
  InvalidShape,
  NotLockHolder,
  PromotionFailed,
  ProtocolNotFound,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '../errors.ts';
import { ProtocolBuilderGroup, type ProtocolBuilderTag } from '../group.ts';
import {
  ProtocolEventSchema,
  ResourceInspectionSchema,
  SectionIdSchema,
  StageResourceInputSchema,
  DeletableSectionIdSchema,
  SubmitResultSchema,
} from '../schemas.ts';
import { HostSession } from '../session.ts';

type Contract = Schema.Top & {
  readonly DecodingServices: never;
  readonly EncodingServices: never;
};

const overJson = <S extends Contract>(schema: S, value: S['Type']) => {
  const codec = Schema.toCodecJson(schema);
  const encoded = Schema.encodeUnknownSync(codec)(value);
  const wire: unknown = JSON.parse(JSON.stringify(encoded));
  const decoded: S['Type'] = Schema.decodeUnknownSync(codec)(wire);
  return { wire, decoded };
};

const accepts = (schema: Contract, value: unknown) =>
  Exit.isSuccess(Schema.decodeUnknownExit(schema)(value));

const stage = sectionId({ kind: 'stage', stageId: 'information-1' });

const contentRequest = (
  source: string,
  bytes = new Uint8Array([1, 2, 250]),
) => ({
  protocolId: 'protocol-1',
  editId: 'edit-1',
  requestId: 'request-1',
  request: {
    kind: 'content' as const,
    contentKind: 'image' as const,
    name: 'A picture',
    source,
    contentType: 'image/png',
    bytes,
  },
});

const stagedContent = (source: string, bytes?: Uint8Array<ArrayBuffer>) => {
  const wire = contentRequest(source, bytes);
  return {
    ...wire,
    request: {
      ...wire.request,
      name: Redacted.make(wire.request.name),
      source: Redacted.make(wire.request.source),
      bytes: Redacted.make(wire.request.bytes),
    },
  };
};

describe('a revision sequence on the wire', () => {
  it('survives JSON as a decimal string, past the float range', () => {
    const sequence = 9_007_199_254_740_993n;
    const { wire, decoded } = overJson(SubmitResultSchema, {
      revision: { sequence, contentHash: 'hash-1' },
    });
    expect(wire).toEqual({
      revision: { sequence: '9007199254740993', contentHash: 'hash-1' },
    });
    expect(decoded.revision.sequence).toBe(sequence);
  });

  it('carries a replayable event its cursor, and presence none', () => {
    const { decoded } = overJson(ProtocolEventSchema, {
      type: 'lock',
      sectionId: stage,
      cursor: '42',
    });
    expect(decoded).toEqual({ type: 'lock', sectionId: stage, cursor: '42' });

    const presence = overJson(ProtocolEventSchema, {
      type: 'presence',
      present: [],
    });
    expect(presence.wire).toEqual({ type: 'presence', present: [] });
  });
});

describe('a section issue on the wire', () => {
  const objectId = createProtocolObjectId();
  const issue = {
    path: ['prompts', 0, 'sortOrder', 0, 'direction'],
    message: 'Invalid option',
    objectId,
  };

  it('keeps the id of the object it is about', () => {
    const { wire, decoded } = overJson(
      InvalidShape,
      new InvalidShape({ sectionId: stage, issues: [issue] }),
    );
    expect(wire).toMatchObject({ issues: [issue] });
    expect(decoded.issues).toEqual([issue]);
  });

  it('refuses an object id that is not a UUID', () => {
    expect(
      accepts(InvalidShape, {
        _tag: 'InvalidShape',
        sectionId: stage,
        issues: [{ ...issue, objectId: 'sort-rule-1' }],
      }),
    ).toBe(false);
  });
});

describe("a staged file's bytes on the wire", () => {
  it('survive JSON as base64', () => {
    const input = stagedContent('photo.png');
    const { wire, decoded } = overJson(StageResourceInputSchema, input);
    expect(wire).toMatchObject({ request: { bytes: 'AQL6' } });
    expect(decoded.request.kind).toBe('content');
    if (decoded.request.kind === 'content') {
      const decodedBytes = Redacted.value(decoded.request.bytes);
      expect(decodedBytes).toBeInstanceOf(Uint8Array);
      expect([...decodedBytes]).toEqual([1, 2, 250]);
    }
  });

  it('survive a representative asset byte for byte', () => {
    const bytes = new Uint8Array(256 * 1024).map((_, i) => (i * 31) % 256);
    const { decoded } = overJson(
      StageResourceInputSchema,
      stagedContent('large.png', bytes),
    );
    expect(
      decoded.request.kind === 'content' &&
        Redacted.value(decoded.request.bytes),
    ).toEqual(bytes);
  });
});

describe("a data file's columns on the wire", () => {
  const descriptor = {
    id: 'roster',
    kind: 'network' as const,
    name: Redacted.make('Roster'),
    status: 'committed' as const,
  };

  it('keep the order of the file, the type inferred for each column and its first values', () => {
    const columns = [
      {
        heading: 'name',
        inferredType: { type: 'text' as const },
        sampleValues: ['Ada', 'Grace'],
        storableTypes: [],
        optionValues: ['Ada', 'Grace'],
      },
      {
        heading: 'age',
        inferredType: { type: 'number' as const },
        sampleValues: ['36'],
        storableTypes: ['number' as const, 'scalar' as const],
        optionValues: [36],
      },
      {
        // A list naming two options, which an ordinal attribute cannot store.
        heading: 'level',
        inferredType: { type: 'text' as const },
        sampleValues: ['["low","high"]'],
        storableTypes: [],
        optionValues: ['low', 'high'],
        optionGroups: [['low', 'high']],
      },
      {
        heading: 'joined',
        inferredType: {
          type: 'datetime' as const,
          resolution: 'month' as const,
        },
        sampleValues: [],
        // Too many values to list as options.
        storableTypes: ['datetime' as const],
      },
    ];
    const { decoded } = overJson(ResourceInspectionSchema, {
      descriptor,
      columns: Redacted.make(columns),
    });
    expect(decoded.columns && Redacted.value(decoded.columns)).toEqual(columns);
  });

  // JSON has no way to write a number that is not finite.
  it.each([
    {
      name: 'a CSV file',
      file: {
        kind: 'csv' as const,
        content: 'code,codes\n1e999,"[1e999]"\n7,"[7]"',
      },
      optionValues: [['1e999', 7], undefined],
    },
    {
      name: 'a JSON network',
      file: {
        kind: 'json' as const,
        content:
          '{"nodes":[{"attributes":{"code":1e999,"codes":[1e999]}},{"attributes":{"code":7,"codes":[7]}}]}',
      },
      optionValues: [undefined, undefined],
    },
  ])(
    'keep the option values of $name with a number too large to be finite',
    async ({ file, optionValues }) => {
      const columns = await readDataFileColumns(file);
      const { decoded } = overJson(ResourceInspectionSchema, {
        descriptor,
        columns: Redacted.make(columns),
      });
      const received = decoded.columns && Redacted.value(decoded.columns);
      expect(received?.map((column) => column.optionValues)).toEqual(
        optionValues,
      );
    },
  );

  it('refuses a column whose type is not one that a column is inferred as', () => {
    const encodedDescriptor = { ...descriptor, name: 'Roster' };
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [
          {
            heading: 'role',
            inferredType: { type: 'categorical' },
            sampleValues: [],
            storableTypes: [],
          },
        ],
      }),
    ).toBe(false);
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [
          {
            heading: 'born',
            inferredType: { type: 'datetime' },
            sampleValues: [],
            storableTypes: [],
          },
        ],
      }),
    ).toBe(false);
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [
          {
            heading: 'born',
            inferredType: { type: 'number' },
            sampleValues: ['1990'],
            storableTypes: ['number', 'scalar', 'datetime'],
            optionValues: [1990],
          },
        ],
      }),
    ).toBe(true);
    // A column without its first values is refused.
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [
          {
            heading: 'born',
            inferredType: { type: 'number' },
            storableTypes: [],
          },
        ],
      }),
    ).toBe(false);
  });

  it('refuses a column that does not say which attribute types can store its values', () => {
    const encodedDescriptor = { ...descriptor, name: 'Roster' };
    const column = {
      heading: 'name',
      inferredType: { type: 'text' },
      sampleValues: ['Ada'],
    };
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [column],
      }),
    ).toBe(false);
    // Text and location store any value, so they are never listed.
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [{ ...column, storableTypes: ['text'] }],
      }),
    ).toBe(false);
    // A layout is not an attribute, so no column is stored in one.
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [{ ...column, storableTypes: ['layout'] }],
      }),
    ).toBe(false);
    expect(
      accepts(Schema.toCodecJson(ResourceInspectionSchema), {
        descriptor: encodedDescriptor,
        columns: [{ ...column, storableTypes: [], optionValues: [{}] }],
      }),
    ).toBe(false);
  });
});

describe('a section id', () => {
  it('refuses a string that is not one', () => {
    for (const id of ['bogus', 'stage:', 'codebook:node:', '']) {
      expect(accepts(SectionIdSchema, id)).toBe(false);
    }
  });

  it("decodes to the taxonomy's own branded id", () => {
    expect(Schema.decodeSync(SectionIdSchema)('stage:abc')).toBe(
      sectionId({ kind: 'stage', stageId: 'abc' }),
    );
    expectTypeOf<
      typeof SectionIdSchema.Type
    >().toEqualTypeOf<ProtocolSectionId>();
    expectTypeOf<typeof SectionIdSchema.Encoded>().toEqualTypeOf<string>();
    expectTypeOf<
      typeof DeletableSectionIdSchema.Type
    >().toEqualTypeOf<ProtocolSectionId>();
  });

  it('is only a stage or a layout where a deletable section is asked for', () => {
    expect(accepts(DeletableSectionIdSchema, 'stage:abc')).toBe(true);
    expect(accepts(DeletableSectionIdSchema, 'codebook:layout:abc')).toBe(true);
    for (const id of [
      'codebook:node:person',
      'codebook:ego',
      'codebook:interview',
      'settings',
    ]) {
      expect(accepts(SectionIdSchema, id)).toBe(true);
      expect(accepts(DeletableSectionIdSchema, id)).toBe(false);
    }
  });
});

describe("a staged file's name", () => {
  const REFUSED = ['..', 'a/b', 'a\\b', '', '../x.png', '/x.png'];
  const ACCEPTED = ['photo.png', 'a..b.mp4', '.hidden', 'with space.csv'];

  it.each(REFUSED)('refuses %j on both schemas', (source) => {
    expect(assetSourceSchema.safeParse(source).success).toBe(false);
    expect(accepts(StageResourceInputSchema, contentRequest(source))).toBe(
      false,
    );
  });

  it.each(ACCEPTED)('accepts %j on both schemas', (source) => {
    expect(assetSourceSchema.safeParse(source).success).toBe(true);
    expect(accepts(StageResourceInputSchema, contentRequest(source))).toBe(
      true,
    );
  });
});

const TAGS = [
  'AcquireLock',
  'Create',
  'Delete',
  'GetSection',
  'ListSections',
  'RefactorDeleteEntityType',
  'RefactorDeleteVariable',
  'RefactorSetEdgeTypeDirection',
  'ReleaseLock',
  'ResourcesDiscard',
  'ResourcesInspect',
  'ResourcesList',
  'ResourcesPreview',
  'ResourcesStage',
  'Submit',
  'WatchProtocol',
] as const satisfies ReadonlyArray<ProtocolBuilderTag>;

const failure = {
  reason: 'unavailable',
  message: 'down',
  retryable: true,
} as const;

const REFUSALS = [
  new ProtocolNotFound({ protocolId: 'protocol-1' }),
  new SectionNotFound({ sectionId: stage }),
  new NotLockHolder({ sectionId: stage }),
  new PromotionFailed({ failure }),
  new SectionExists({ sectionId: stage }),
  new InvalidShape({ sectionId: stage, issues: [] }),
  new SectionsLocked({ blocked: [] }),
  new ReferencesRemain({ remaining: [] }),
];

const BASE = ['ProtocolNotFound', 'SectionNotFound'];
const REFACTOR = [...BASE, 'ReferencesRemain', 'SectionsLocked'];

const DECLARED: Record<(typeof TAGS)[number], ReadonlyArray<string>> = {
  AcquireLock: BASE,
  ReleaseLock: BASE,
  GetSection: BASE,
  ListSections: BASE,
  WatchProtocol: BASE,
  Submit: [
    ...BASE,
    'InvalidShape',
    'NotLockHolder',
    'PromotionFailed',
    'SectionsLocked',
  ],
  Create: [
    ...BASE,
    'InvalidShape',
    'PromotionFailed',
    'SectionExists',
    'SectionsLocked',
  ],
  Delete: REFACTOR,
  RefactorDeleteVariable: REFACTOR,
  RefactorDeleteEntityType: REFACTOR,
  RefactorSetEdgeTypeDirection: [...REFACTOR, 'InvalidShape'],
  ResourcesList: BASE,
  ResourcesStage: BASE,
  ResourcesDiscard: BASE,
  ResourcesInspect: BASE,
  ResourcesPreview: BASE,
};

describe('the protocol-builder group', () => {
  const rpcs = [...ProtocolBuilderGroup.requests.values()];

  it('declares exactly the sixteen procedures, once each', () => {
    const tags = rpcs.map((rpc) => rpc._tag);
    expect(tags.length).toBe(TAGS.length);
    expect(tags.toSorted()).toEqual([...TAGS]);
  });

  it.each(TAGS)('%s refuses exactly what it refused before', (tag) => {
    const rpc = ProtocolBuilderGroup.requests.get(tag);
    if (rpc === undefined) throw new Error(`no ${tag}`);
    const error = RpcSchema.isStreamSchema(rpc.successSchema)
      ? rpc.successSchema.error
      : rpc.errorSchema;
    const declared = REFUSALS.filter((refusal) => Schema.is(error)(refusal))
      .map((refusal) => refusal._tag)
      .toSorted();
    expect(declared).toEqual(DECLARED[tag].toSorted());
  });

  it.each(TAGS)('%s runs behind the host session', (tag) => {
    const rpc = ProtocolBuilderGroup.requests.get(tag);
    expect(rpc?.middlewares.has(HostSession)).toBe(true);
  });

  it('streams only WatchProtocol', () => {
    const streaming = rpcs
      .filter((rpc) => RpcSchema.isStreamSchema(rpc.successSchema))
      .map((rpc) => rpc._tag);
    expect(streaming).toEqual(['WatchProtocol']);
  });

  it('keeps each refusal its message', () => {
    expect(REFUSALS.map((refusal) => refusal.message)).toEqual([
      'no such protocol',
      'no such section',
      'the section is not locked by this caller',
      'the resources this write promotes could not be committed',
      'the protocol already has this section',
      'the document is not shaped like this section',
      'another editor holds a section this change has to write',
      'the change would leave references this host cannot remove',
    ]);
  });
});
