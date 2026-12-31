import { Schema } from 'effect';

import {
  isProtocolObjectId,
  isSafeAssetSource,
} from '@codaco/protocol-validation';

import {
  isCodebookSectionId,
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '../sections/taxonomy.ts';

const NonEmptyString = Schema.String.check(Schema.isMinLength(1));

const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const ProtocolIdSchema = NonEmptyString;

function isProtocolSectionId(value: string): value is ProtocolSectionId {
  try {
    return sectionId(parseSectionId(value)) === value;
  } catch {
    return false;
  }
}

/**
 * A section id, validated by round-tripping it through the section taxonomy so
 * the branded type reaches callers without a cast.
 */
export const SectionIdSchema = Schema.String.pipe(
  Schema.refine(isProtocolSectionId, {
    message: 'not a protocol section id',
  }),
);

const SectionDocumentSchema = Schema.RedactedFromValue(
  Schema.Record(Schema.String, Schema.Unknown),
);

/**
 * Where a section document sits in the protocol's history: `sequence` orders
 * (it is the protocol's revision counter, so two sections changed by one
 * atomic operation carry the same one), `contentHash` identifies — the same
 * `contentHash` the sectioned store keys documents by.
 */
export const RevisionSchema = Schema.Struct({
  sequence: Schema.BigInt.check(Schema.isGreaterThanOrEqualToBigInt(0n)),
  contentHash: NonEmptyString,
});

export type Revision = typeof RevisionSchema.Type;

/**
 * A position in a protocol's event stream. Opaque to the package: it is handed
 * back to `WatchProtocol` as `since`, and rides every replayable event as its
 * `cursor` so a client can resume from it after a drop.
 */
const CursorSchema = NonEmptyString;

/**
 * Who is in a section, as a read-only editor needs to name them.
 *
 * Identity is the connection, not the person: two tabs of one researcher are
 * two presences, and the second opens read-only behind the first.
 */
export const PresenceSchema = Schema.Struct({
  sessionId: NonEmptyString,
  userId: NonEmptyString,
  displayName: Schema.RedactedFromValue(NonEmptyString),
  sectionId: Schema.optionalKey(SectionIdSchema),
  mode: Schema.Literals(['editing', 'viewing']),
});

export type Presence = typeof PresenceSchema.Type;

/** Where inside a section document something sits, as the schemas report it. */
export const DocumentPathSchema = Schema.Array(
  Schema.Union([Schema.String, Schema.Finite]),
);

/**
 * The id of an object inside a protocol, as `@codaco/protocol-validation`'s
 * `ProtocolObjectIdSchema` defines it.
 */
const ProtocolObjectIdString = Schema.String.pipe(
  Schema.refine(isProtocolObjectId, {
    message: 'not a protocol object id',
  }),
);

export const SectionIssueSchema = Schema.Struct({
  path: DocumentPathSchema,
  message: Schema.String,
  /** The object inside the section the issue is about, where it has an id. */
  objectId: Schema.optionalKey(ProtocolObjectIdString),
});

/** One place a section names something: a reference, at its path. */
export const SectionReferenceSchema = Schema.Struct({
  sectionId: SectionIdSchema,
  path: DocumentPathSchema,
});

export type SectionReference = typeof SectionReferenceSchema.Type;

export const SectionHolderSchema = Schema.Struct({
  sectionId: SectionIdSchema,
  holder: Schema.optionalKey(PresenceSchema),
});

export const ProtocolScopedInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
});

export const SectionListSchema = Schema.Struct({
  sectionIds: Schema.Array(SectionIdSchema),
});

export const AcquireLockInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  sectionId: SectionIdSchema,
});

/** Why a researcher can read a protocol, or a section of it, but not edit it. */
export const ReadOnlyReasonSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('person'),
    displayName: Schema.RedactedFromValue(NonEmptyString),
  }),
  Schema.Struct({ kind: Schema.Literal('ownOtherTab') }),
  Schema.Struct({
    kind: Schema.Literal('leaseLost'),
    displayName: Schema.optionalKey(Schema.RedactedFromValue(NonEmptyString)),
  }),
  Schema.Struct({
    kind: Schema.Literal('publishedVersion'),
    versionNumber: NonNegativeInt,
  }),
  Schema.Struct({
    kind: Schema.Literal('olderSchema'),
    schemaVersion: NonNegativeInt,
  }),
  Schema.Struct({ kind: Schema.Literal('unavailable') }),
]);

export type ReadOnlyReason = typeof ReadOnlyReasonSchema.Type;

export const AcquireLockResultSchema = Schema.Union([
  Schema.Struct({
    lock: Schema.Literal('held'),
    document: SectionDocumentSchema,
    revision: RevisionSchema,
  }),
  Schema.Struct({
    lock: Schema.Literal('readOnly'),
    document: SectionDocumentSchema,
    revision: RevisionSchema,
    /** Absent when nobody holds it, as in a published version. */
    holder: Schema.optionalKey(PresenceSchema),
    reason: ReadOnlyReasonSchema,
  }),
]);

export const SectionAtRevisionSchema = Schema.Struct({
  document: SectionDocumentSchema,
  revision: RevisionSchema,
});

export const WatchProtocolInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  since: Schema.optionalKey(CursorSchema),
});

/**
 * A section reached a new document, or — when `document` is absent — stopped
 * existing at this revision.
 */
const RevisionEventSchema = Schema.Struct({
  type: Schema.Literal('revision'),
  sectionId: SectionIdSchema,
  revision: RevisionSchema,
  document: Schema.optionalKey(SectionDocumentSchema),
  cursor: Schema.optionalKey(CursorSchema),
});

const LockEventSchema = Schema.Struct({
  type: Schema.Literal('lock'),
  sectionId: SectionIdSchema,
  holder: Schema.optionalKey(PresenceSchema),
  cursor: Schema.optionalKey(CursorSchema),
});

const PresenceEventSchema = Schema.Struct({
  type: Schema.Literal('presence'),
  present: Schema.Array(PresenceSchema),
});

export const ProtocolEventSchema = Schema.Union([
  RevisionEventSchema,
  LockEventSchema,
  PresenceEventSchema,
]);

export type ProtocolEvent = typeof ProtocolEventSchema.Type;

export const ResourceContentKindSchema = Schema.Literals([
  'audio',
  'geojson',
  'image',
  'network',
  'video',
]);

export const ResourceKindSchema = Schema.Literals([
  'audio',
  'geojson',
  'image',
  'network',
  'video',
  'apikey',
]);

export const ResourceStatusSchema = Schema.Literals(['committed', 'staged']);

export const ResourceDescriptorSchema = Schema.Struct({
  id: NonEmptyString,
  kind: ResourceKindSchema,
  name: Schema.RedactedFromValue(Schema.String),
  status: ResourceStatusSchema,
  /**
   * The file these bytes are held as: the one the researcher picked while the
   * resource is staged, and the name the asset manifest records once it is
   * committed. A host derives the committed one from the content, so two
   * imports of different bytes under one filename stay two assets.
   */
  source: Schema.optionalKey(Schema.RedactedFromValue(Schema.String)),
  byteLength: Schema.optionalKey(NonNegativeInt),
  contentType: Schema.optionalKey(Schema.String),
});

export type ResourceDescriptor = typeof ResourceDescriptorSchema.Type;

export const ResourceFailureReasonSchema = Schema.Literals([
  'invalid-content',
  'invalid-request',
  'not-found',
  'promotion-failed',
  'read-only',
  'too-large',
  'unavailable',
  'unsupported-kind',
]);

const PositionSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * Where a roster holds a character no export can carry, placed the way the
 * researcher finds it in their own file: rows and lines count from 1 and a CSV
 * header is row 1, a column name is placed by its position from 1 at the left,
 * and nodes count from 1 in the order the file lists them. `character` is the
 * code point written as `U+0007`.
 */
const RosterCharacterProblemSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('columnName'),
    column: PositionSchema,
    character: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('cell'),
    row: PositionSchema,
    column: Schema.String,
    character: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('attributeName'),
    node: PositionSchema,
    character: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('attributeValue'),
    node: PositionSchema,
    attribute: Schema.String,
    character: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('line'),
    line: PositionSchema,
    character: Schema.String,
  }),
]);

/**
 * What a host found wrong with the content, as a code and a place rather than
 * a sentence, so the editor can say it in the researcher's own language. The
 * failure's `message` is still there, for a client that does not know the
 * code.
 */
const ResourceFailureDetailSchema = Schema.Struct({
  code: Schema.Literal('roster-characters'),
  /** The first place in the file, in file order. */
  problem: RosterCharacterProblemSchema,
  /** How many places in the file have the problem, the first included. */
  total: PositionSchema,
});

export const ResourceGatewayFailureSchema = Schema.Struct({
  reason: ResourceFailureReasonSchema,
  message: Schema.String,
  retryable: Schema.Boolean,
  resourceId: Schema.optionalKey(Schema.String),
  detail: Schema.optionalKey(ResourceFailureDetailSchema),
});

export function resourceResult<TData extends Schema.Top>(data: TData) {
  return Schema.Union([
    Schema.Struct({ status: Schema.Literal('ok'), data }),
    Schema.Struct({
      status: Schema.Literal('failed'),
      failure: ResourceGatewayFailureSchema,
    }),
  ]);
}

/**
 * One edit: a stage editor or a codebook dialog, from the moment it opens to
 * its submit or its cancel.
 *
 * Staging belongs to the edit rather than to the connection, because a session
 * can have two open at once — a codebook dialog over a stage editor, or two
 * tabs — and one edit's cancel must not take away the file the other is about
 * to submit, nor its submit promote a file the other imported. An edit also
 * outlives a dropped socket, which a session identity does not.
 */
const EditIdSchema = NonEmptyString;

/**
 * An idempotency key: stable across an uncertain retry, so a host makes the
 * write once and tells a client whose answer was lost what that attempt wrote.
 *
 * Bounded because a host files the key: a host that stores it in a column
 * checked `BETWEEN 1 AND 512` would otherwise pass a longer one to the
 * database and return a server fault rather than the bad request it is. The
 * bound belongs here, where every host inherits it, rather than in the one host
 * that happens to have a column.
 */
export const RequestIdSchema = Schema.String.check(
  Schema.isBetweenLength(1, 512),
);

/**
 * The staged resources a submit commits along with the section naming them.
 *
 * The bytes and the manifest entries for them are written in the section's own
 * revision: a refused submit promotes nothing, and a written section never
 * names a resource whose promotion failed. The promotion carries no key of its
 * own: it is part of the write, and the write's `requestId` is what a retry
 * repeats.
 *
 * A promotion names at least one resource. A save with nothing staged omits
 * `promote` — which is what the editors' own resource lifecycle already does —
 * because an empty one is not a promotion that commits nothing: it makes the
 * write touch the asset manifest, so a collaborator holding that section is
 * enough to refuse an ordinary save, and a save that is not refused publishes
 * a manifest revision with nothing in it changed. Refused here rather than
 * ignored by each host, so no host can be the one that forgets.
 */
export const ResourcePromotionRequestSchema = Schema.Struct({
  /** The edit these resources were staged for; only its own can be promoted. */
  editId: EditIdSchema,
  resourceIds: Schema.NonEmptyArray(NonEmptyString),
});

/**
 * The committed resources a submit asks the host to delete from the asset
 * manifest, in the section's own revision.
 *
 * A request, not an order: the host deletes each one that no section names
 * once the write is applied (`retirableAssets`), and keeps one that another
 * node type or a stage still uses. An id the manifest does not have is
 * ignored. Deleting an entry writes the manifest, so a retirement is taken on
 * the terms a promotion is: an editor holding the asset manifest refuses the
 * submit, and a refused submit deletes nothing. Non-empty when present, for
 * the reason a promotion is.
 */
const ResourceRetirementSchema = Schema.NonEmptyArray(NonEmptyString);

/**
 * One entry of the interview's shared words (a protocol's `interfaceText`),
 * by group and name, as it reads after the write: its text by language.
 */
const InterfaceTextUpdateSchema = Schema.Struct({
  group: NonEmptyString,
  key: NonEmptyString,
  value: Schema.Record(Schema.String, Schema.String),
});

/**
 * The shared words a stage brings into use, written with it.
 *
 * Every stage of a kind shares some words, which the protocol holds once in
 * its settings, and only while one of its stages shows them. A stage saved
 * with a setting that shows one the protocol does not hold yet carries the
 * entry's wording here (Network Canvas's, or the researcher's own, written in
 * the editor before the save), and the host writes it into the settings in
 * the stage's own revision, so the stage and the words it shows are one
 * change. Each entry replaces the one it names and leaves the rest alone.
 *
 * Taken on the terms a promotion's manifest is: the settings are a section
 * like any other, so an editor holding them refuses the write, and words the
 * settings cannot hold refuse it as `InvalidShape` of the settings. Non-empty
 * when present, for the reason a promotion is: an empty one would make the
 * write touch the settings for nothing.
 */
const StageInterfaceTextSchema = Schema.NonEmptyArray(
  InterfaceTextUpdateSchema,
);

/** A section of the codebook: one node type, one edge type, the ego's, or one layout. */
const CodebookSectionIdSchema = SectionIdSchema.check(
  Schema.makeFilter((id) => isCodebookSectionId(id), {
    message: 'not a codebook section id',
  }),
);

/** One codebook section as a stage's write leaves it, whole. */
const StageCodebookSectionSchema = Schema.Struct({
  sectionId: CodebookSectionIdSchema,
  document: SectionDocumentSchema,
});

/**
 * The codebook changes made while a stage was being edited, written with it.
 *
 * A stage editor changes the codebook as well as the stage: it invents the
 * attributes and types its questions name, sets the rules, options and
 * controls of the attributes it asks about, and so on. Those changes are part
 * of the researcher's edit of the stage — made in it, kept with it until it is
 * saved, and thrown away with it when it is cancelled — so they reach the
 * protocol only with the stage, in the stage's own revision: the stage and the
 * codebook it relies on are one change, or neither is made.
 *
 * Each entry is a codebook section as the write leaves it, whole, and a
 * section the protocol does not hold yet is created by it (a type the
 * researcher invented in the editor, or the ego's first attribute). Taken on
 * the terms the shared words are: an editor holding one of the sections
 * refuses the write — a holder that is the writer itself is no obstacle, which
 * is how a client keeps collaborators out between reading a section and
 * writing it — and a section the codebook cannot hold refuses it as
 * `InvalidShape` of that section. Non-empty when present, and naming each
 * section once.
 */
const StageCodebookSchema = Schema.NonEmptyArray(
  StageCodebookSectionSchema,
).check(
  Schema.makeFilter(
    (sections) =>
      new Set(sections.map(({ sectionId: id }) => id)).size === sections.length,
    { message: 'a codebook section is named more than once' },
  ),
);

export type StageCodebookSection = typeof StageCodebookSectionSchema.Type;

export const SubmitInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  requestId: RequestIdSchema,
  sectionId: SectionIdSchema,
  document: SectionDocumentSchema,
  /**
   * The revision the submitted document was edited from. The holder of the
   * lock is the only writer, so this is never a reason to refuse a submit; the
   * host records it so a revision can say what it was derived from.
   */
  revision: RevisionSchema,
  promote: Schema.optionalKey(ResourcePromotionRequestSchema),
  /**
   * Committed resources the write stops using, such as the image behind a
   * custom shape the researcher deleted (`ResourceRetirementSchema`).
   */
  retire: Schema.optionalKey(ResourceRetirementSchema),
  /** For a stage: the shared words it brings in (`StageInterfaceTextSchema`). */
  interfaceText: Schema.optionalKey(StageInterfaceTextSchema),
  /** For a stage: the codebook changes made with it (`StageCodebookSchema`). */
  codebook: Schema.optionalKey(StageCodebookSchema),
});

export const SubmitResultSchema = Schema.Struct({
  revision: RevisionSchema,
  /** What `promote` committed; absent when the submit promoted nothing. */
  promoted: Schema.optionalKey(Schema.Array(ResourceDescriptorSchema)),
});

/** Sections a host mints. The rest of the taxonomy is a protocol's singletons. */
const CreatableSectionKindSchema = Schema.Literals([
  'stage',
  'codebookNode',
  'codebookEdge',
  'codebookEgo',
  'codebookInterview',
  'codebookLayout',
]);

export const CreateInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  requestId: RequestIdSchema,
  kind: CreatableSectionKindSchema,
  document: SectionDocumentSchema,
  /** Where a created stage lands in the stage order; appended when absent. */
  position: Schema.optionalKey(NonNegativeInt),
  /**
   * The staged resources the created section names, on the same terms as a
   * submit's: a stage being ADDED can carry an imported file, and there is no
   * revision of it to submit them with afterwards.
   */
  promote: Schema.optionalKey(ResourcePromotionRequestSchema),
  /**
   * For a stage: committed resources its codebook changes stop using
   * (`ResourceRetirementSchema`).
   */
  retire: Schema.optionalKey(ResourceRetirementSchema),
  /**
   * For a stage: the shared words it brings in, written in the same revision
   * (`StageInterfaceTextSchema`).
   */
  interfaceText: Schema.optionalKey(StageInterfaceTextSchema),
  /**
   * For a stage: the codebook changes made with it, written in the same
   * revision (`StageCodebookSchema`).
   */
  codebook: Schema.optionalKey(StageCodebookSchema),
});

export const CreateResultSchema = Schema.Struct({
  sectionId: SectionIdSchema,
  revision: RevisionSchema,
  /** What `promote` committed; absent when the create promoted nothing. */
  promoted: Schema.optionalKey(Schema.Array(ResourceDescriptorSchema)),
});

/** The owner of a codebook variable. The interview owns none. */
const AttributeSubjectSchema = Schema.Union([
  Schema.Struct({ entity: Schema.Literal('node'), type: NonEmptyString }),
  Schema.Struct({ entity: Schema.Literal('edge'), type: NonEmptyString }),
  Schema.Struct({ entity: Schema.Literal('ego') }),
]);

export type AttributeSubject = typeof AttributeSubjectSchema.Type;

/**
 * A host that is reached over a network needs an id for a change that takes no
 * lock too, so that it makes a repeated change once. A host in the same process
 * answers every call, so an editor for it leaves the id out.
 */
const repeatable = { requestId: Schema.optionalKey(RequestIdSchema) };

export const DeleteVariableInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  ...repeatable,
  subject: AttributeSubjectSchema,
  variableId: NonEmptyString,
});

export const DeleteEntityTypeInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  ...repeatable,
  entity: Schema.Literals(['node', 'edge']),
  typeId: NonEmptyString,
});

export const SetEdgeTypeDirectionInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  ...repeatable,
  edgeTypeId: NonEmptyString,
  directed: Schema.Boolean,
  /**
   * The rest of the edge type as the editor saves it with the change: its
   * name, colour and endpoint rules, which replace the stored ones (rules it
   * leaves out are removed). Its attributes are not among them and stay as
   * stored. Absent, only the direction changes.
   */
  properties: Schema.optionalKey(SectionDocumentSchema),
});

/**
 * The id of a section `Delete` removes: a stage or a codebook layout. A
 * codebook type goes with `RefactorDeleteEntityType`, which also sweeps the
 * references to it, and the rest of the taxonomy is a protocol's singletons.
 */
export const DeletableSectionIdSchema = SectionIdSchema.check(
  Schema.makeFilter(
    (id) => {
      const { kind } = parseSectionId(id);
      return kind === 'stage' || kind === 'codebookLayout';
    },
    { message: 'not a stage or layout section id' },
  ),
);

export const DeleteSectionInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  ...repeatable,
  sectionId: DeletableSectionIdSchema,
});

/** What one atomic change wrote, and which sections it wrote. */
export const SectionChangeResultSchema = Schema.Struct({
  revision: RevisionSchema,
  changedSections: Schema.Array(SectionIdSchema),
});

export const ResourceListInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  /** Absent lists only what the protocol has committed. */
  editId: Schema.optionalKey(EditIdSchema),
  kinds: Schema.optionalKey(Schema.Array(ResourceKindSchema)),
  status: Schema.optionalKey(ResourceStatusSchema),
});

export const ResourceListSchema = Schema.Struct({
  resources: Schema.Array(ResourceDescriptorSchema),
});

export const StageResourceInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  /** The edit importing the file, which is what holds it until it is used. */
  editId: EditIdSchema,
  requestId: RequestIdSchema,
  request: Schema.Union([
    Schema.Struct({
      kind: Schema.Literal('content'),
      contentKind: ResourceContentKindSchema,
      name: Schema.RedactedFromValue(NonEmptyString),
      /**
       * Filename the manifest will record, refused here on the terms the
       * manifest itself is validated on: a promoted `source` becomes a zip
       * entry name at export, so a name carrying a path separator or `..`
       * either escapes the archive or produces a protocol that cannot be
       * published.
       */
      source: Schema.RedactedFromValue(
        Schema.String.check(
          Schema.makeFilter(isSafeAssetSource, {
            message:
              'Asset source must be a filename without path separators or ".."',
          }),
        ),
      ),
      contentType: NonEmptyString,
      bytes: Schema.RedactedFromValue(Schema.Uint8Array),
    }),
    Schema.Struct({
      kind: Schema.Literal('secret'),
      name: Schema.RedactedFromValue(NonEmptyString),
      /**
       * The key itself. A picker holds only the asset id, because that is what
       * a stage field stores — but the value is not hidden from the editor:
       * `inspect` answers with it, and promotion writes it into the asset
       * manifest, which is part of the protocol the researcher sends on.
       */
      value: Schema.RedactedFromValue(NonEmptyString),
    }),
  ]),
});

export const StagedResourceSchema = Schema.Struct({
  descriptor: ResourceDescriptorSchema,
});

export const ResourceDiscardInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  editId: EditIdSchema,
  /** Absent discards every resource staged in this edit, and only in it. */
  resourceId: Schema.optionalKey(NonEmptyString),
});

/**
 * A discard has nothing to answer with, so its success is the status alone:
 * `resourceResult(Schema.Undefined)` would put the whole outcome on a `data`
 * key whose only value is `undefined`, which a transport that drops undefined
 * keys — or a schema that requires the key to be present — turns into a
 * result no branch of the union matches.
 */
export const ResourceDiscardResultSchema = Schema.Union([
  Schema.Struct({ status: Schema.Literal('ok') }),
  Schema.Struct({
    status: Schema.Literal('failed'),
    failure: ResourceGatewayFailureSchema,
  }),
]);

export const ResourceScopedInputSchema = Schema.Struct({
  protocolId: ProtocolIdSchema,
  /** Absent reaches only what the protocol has committed. */
  editId: Schema.optionalKey(EditIdSchema),
  resourceId: NonEmptyString,
});

/**
 * The type that an attribute created for a column of a data file starts as,
 * inferred from the column's values by protocol-validation's
 * `inferColumnType`. A date has the resolution of the column's values: a
 * whole date (YYYY-MM-DD), or a month (YYYY-MM).
 */
const InferredColumnTypeSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literals(['text', 'number']) }),
  Schema.Struct({
    type: Schema.Literal('datetime'),
    resolution: Schema.Literals(['full', 'month']),
  }),
]);

/**
 * A value of a data file that can name an option. A CSV cell such as `1e999`
 * reads as `Infinity`, so the number can be one that is not finite: refusing it
 * here would refuse the whole file.
 */
const DataFileOptionValueSchema = Schema.Union([
  Schema.String,
  // @effect-diagnostics-next-line schemaNumber:off
  Schema.Number,
  Schema.Boolean,
]);

/**
 * One column of a network data file: its heading, spelled exactly as the
 * interview reads it, the type inferred from its values, its first few
 * values that are not empty, which help a researcher recognise it, and what
 * its values can be stored in (protocol-validation's `dataFileColumnValues`):
 * the types that can store every value (`storableTypes`), the different
 * option values that the values name (`optionValues`, missing when there are
 * too many or a value cannot name an option), and the groups of those values
 * that lists name together (`optionGroups`, missing when there are none),
 * which decide whether an ordinal attribute, which stores one option, can
 * store the column's lists. A column is mapped only to an
 * attribute that can store its values (`columnCanBeStoredIn`). The values may
 * identify participants; an inspection redacts its `columns` as a whole, so
 * they never reach a log.
 */
export const DataFileColumnSchema = Schema.Struct({
  heading: Schema.String,
  inferredType: InferredColumnTypeSchema,
  sampleValues: Schema.Array(Schema.String),
  storableTypes: Schema.Array(
    Schema.Literals(['number', 'scalar', 'boolean', 'datetime']),
  ),
  optionValues: Schema.optionalKey(Schema.Array(DataFileOptionValueSchema)),
  optionGroups: Schema.optionalKey(
    Schema.Array(Schema.Array(DataFileOptionValueSchema)),
  ),
});

export const ResourceInspectionSchema = Schema.Struct({
  descriptor: ResourceDescriptorSchema,
  /**
   * An `apikey` resource's own value.
   *
   * `inspect` is where a resource says what it IS, kind by kind — the variable
   * names in a network, a picture's dimensions, a recording's length — and a
   * key's value is that same sort of fact. It is here rather than in `preview`
   * because a preview answers with a URL something renders from, and a key is
   * not one.
   *
   * There is no secrecy to keep: every host writes the value into the asset
   * manifest at promotion, which is the file the researcher sends to other
   * people, and both interview runtimes read it back from there to build a
   * map. An editor that could not read it could only draw the map the
   * participant will not see.
   */
  value: Schema.optionalKey(Schema.RedactedFromValue(Schema.String)),
  variableNames: Schema.optionalKey(
    Schema.RedactedFromValue(Schema.Array(Schema.String)),
  ),
  /**
   * A network data file's columns, in the order of the file
   * (protocol-validation's `readDataFileColumns`): the headings of a CSV
   * file, or the attribute names of a JSON network's nodes in the order in
   * which they first appear. A stage maps these columns to attributes.
   *
   * `variableNames` lists the same headings, in no order that a reader may
   * rely on, for a summary of the file; for a map layer it lists the property
   * names of its features.
   */
  columns: Schema.optionalKey(
    Schema.RedactedFromValue(Schema.Array(DataFileColumnSchema)),
  ),
  counts: Schema.optionalKey(
    Schema.Struct({ nodes: Schema.Finite, edges: Schema.Finite }),
  ),
  dimensions: Schema.optionalKey(
    Schema.Struct({ width: Schema.Finite, height: Schema.Finite }),
  ),
  durationSeconds: Schema.optionalKey(Schema.Finite),
});

export const ResourcePreviewSchema = Schema.Struct({
  resourceId: NonEmptyString,
  url: Schema.RedactedFromValue(NonEmptyString),
  /** Epoch milliseconds after which `url` may stop resolving. */
  expiresAt: Schema.optionalKey(Schema.Finite),
});
