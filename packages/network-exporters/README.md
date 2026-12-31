# @codaco/network-exporters

A runtime-agnostic [Effect-TS](https://effect.website) pipeline that exports Network Canvas interview sessions to GraphML and CSV. Hosts plug in three Layers (`InterviewRepository`, `ProtocolRepository`, `Output`) and call `exportPipeline`. The package owns no persistence, pulls in no `node:*` modules from its core, and runs unchanged on Node, browsers, and Cloudflare Workers.

## Install

`effect` is a peer dependency, so install it alongside the package. Effect 4 has not reached a stable release, so ask for the release candidate by tag:

```bash
npm install @codaco/network-exporters effect@rc
```

```ts
import { Effect, Layer, Queue } from 'effect';
import { exportPipeline } from '@codaco/network-exporters/pipeline';
import type { ExportEvent } from '@codaco/network-exporters/events';
import { makeZipOutput } from '@codaco/network-exporters/layers/ZipOutput';

const layer = Layer.mergeAll(
  MyInterviewRepository, // workspace-specific
  MyProtocolRepository, // workspace-specific
  makeZipOutput(mySink), // ships with this package
);

const program = Effect.gen(function* () {
  const queue = yield* Queue.unbounded<ExportEvent>();
  return yield* exportPipeline(interviewIds, exportOptions, queue);
});

const result = await Effect.runPromise(program.pipe(Effect.provide(layer)));
// → { status, successfulExports, failedExports, output }
```

---

## Why a package

Export logic was historically embedded in [Fresco](https://github.com/complexdatacollective/Fresco) and other Network Canvas applications. This package extracts the pipeline as a self-contained, host-agnostic library so:

- Multiple applications can share the same export semantics and file formats.
- The pipeline is testable in isolation (no Prisma, no S3, no temp files).
- Database, protocol storage, and output destinations are pluggable via Effect Layers.
- Streams flow end-to-end as `AsyncIterable<Uint8Array>` — the lowest common denominator across Node `Readable`, Web `ReadableStream`, and Workers — so the same package runs in every runtime.

---

## Architecture

```text
┌──────────────────── consumer (host application) ─────────────────────┐
│                                                                       │
│  Provides Layers for these Tags ─────────────┐                        │
│                                              ▼                        │
│              ┌───────────────────── exportPipeline ─────────────────┐ │
│              │                                                     │ │
│              │  fetching → formatting → generating → outputting    │ │
│              │     ▲           ▲             ▲            ▲        │ │
│              │     │           │             │            │        │ │
│   Interview ─┘  Protocol     pure         per-format    Output     │ │
│   Repository    Repository  (in-process)   fan-out      lifecycle  │ │
│                                                       (begin/write/│ │
│                                                          end)      │ │
│              └─────────────────────────────────────────────────────┘ │
│                                              │                        │
│                                              ▼                        │
│                            ExportReturn { status,                     │
│                                           successfulExports,          │
│                                           failedExports,              │
│                                           output: OutputResult }      │
└───────────────────────────────────────────────────────────────────────┘
```

Three injected services (`Context.Service`s) form the package's input/output boundary:

| Service               | Provided by                       | Responsibility                                                                           |
| --------------------- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| `InterviewRepository` | Host                              | `getForExport(ids)` returns sessions that refer to protocols by key                      |
| `ProtocolRepository`  | Host                              | `getProtocols(keys)` returns `Record<key, ProtocolExportInput>` for unique protocol keys |
| `Output`              | Host (or shipped `makeZipOutput`) | Stateful `begin → writeEntry × N → end`; consumes `OutputEntry { name, data }` per entry |

Sessions refer to protocols by key, so the pipeline fetches each unique protocol exactly once per run regardless of how many sessions share it. The `Output` service is stateful: `begin` is an Effect that produces an opaque handle, the pipeline writes one entry per successful generation result, and `end` returns a host-defined `OutputResult` that flows out via `ExportReturn.output`.

The host's only responsibilities are:

1. Implement the three service Layers.
2. Call `exportPipeline(ids, options, queue)` and surface progress events.

---

## Sparse attributes and stable output schemas

The formatting stage parses every session network with `NcNetworkSchema` before
any CSV or GraphML formatter receives it. Nullish input entries become absent
properties, while defined values such as `false`, `0`, `''`, and `[]` remain.
An invalid defined value produces a `session-processing` failure for that
session; it does not abort other sessions in the run.

Output schema comes from both the protocol codebook and the sparse entity data:

- Codebook declarations keep fully unanswered variables visible. This makes
  file structure stable instead of depending on which questions a participant
  happened to answer.
- Defined entity attributes without an applicable codebook declaration are
  external attributes. They remain in CSV and GraphML rather than being
  discarded.
- Absence controls data output only; it does not erase a declared column or
  key.

### CSV

Node and edge CSV files are partitioned by represented entity type. Each file's
headers include every variable declared for that type, even when the variable
is absent from every row. Ego CSV headers similarly include every declared ego
variable. When a session has zero nodes or zero edges, the header-only file
uses all node or edge definitions in the codebook.

Categorical variables expand to one column per declared option. Each layout in
the codebook expands to two coordinate columns, named after the layout (`map_x`
and `map_y` for a layout named `map`), for the node types that a stage places
in it, and for any node type that has a node with a position in it. An absent
value produces empty cells.
A defined empty categorical array produces explicit `false` option cells, so it
remains distinguishable from an unanswered categorical variable. Present
external attributes add data-driven columns using their attribute IDs.

### GraphML

GraphML declares keys for all ego, node, and edge variables in the codebook,
including variables belonging to unrepresented entity types and documents with
zero nodes or zero edges. A fully unanswered declared variable therefore keeps
its `<key>` but emits no `<data>` element.

Present external attributes receive deterministic hashed key IDs that cannot
collide with codebook variable IDs. Key allocation happens once for the whole
document, and every `<data>` element uses the allocated ID. If the same external
attribute appears on more than one entity kind, GraphML emits one `for="all"`
key rather than conflicting node and edge keys.

#### Node labels

Each node is written with a `label` (`<data key="label">`). For a protocol of
the current schema, the label is the node type's Label, in the protocol's
default language, as the participant would see it during the interview:

- A Label that shows an encrypted answer is written as `Encrypted`.
- A Label that comes out blank has no `label`.
- Today's date in a Label is the date described in
  [Dynamic attributes](#dynamic-attributes).

A Label is not a dynamic attribute. It is written only in GraphML files, never
in a CSV column.

The host must pass the protocol's `localization`, which names its default
language.

A schema 8 protocol has no Labels. Pass it with `schemaVersion: 8`, and its
nodes are labelled from the codebook alone, as they were before schema 9.

### Dynamic attributes

A protocol of the current schema can define dynamic attributes for a node type,
an edge type, the participant and the interview. Their values are not stored
with an interview. The exporter works them out from the codebook and the
network that the host passes, so they need no additional input. It then writes
each one in the same way as an attribute of its type:

| Owner           | CSV                            | GraphML                           |
| --------------- | ------------------------------ | --------------------------------- |
| Node type       | The attribute list of the type | `<data>` in each `<node>`         |
| Edge type       | The edge list of the type      | `<data>` in each `<edge>`         |
| The participant | The ego file                   | `<data>` in the `<graph>` element |
| The interview   | The ego file                   | `<data>` in the `<graph>` element |

- **Columns**: the columns of a file are, in this order, the built-in columns,
  the attributes, the dynamic attributes, the dynamic attributes of the
  interview (in the ego file), the layouts, the attributes that the codebook
  does not declare, and the version of the protocol (in the ego file, see
  [The version of the protocol](#the-version-of-the-protocol)). Names have no
  prefix. If two columns would have
  the same name, the first one keeps it, and the later one is renamed and
  reported as a `column-renamed` warning. A column of the interview is reported
  with the entity `ego`.
- **When the values are worked out**: once for each interview, from its whole
  network, before the network is divided into files. A dynamic attribute that
  counts nodes therefore has the same value in every file. The value can differ
  from the one that a rule read at an earlier point in the interview.
- **Today's date**: the date on which the interview finished (or started, if it
  has not finished), in UTC. The export input contains only the times at which
  the interview started and finished, not the participant's time zone, so for
  an interview that finished near midnight the date can differ from the date
  that the participant saw.
- **The interview's own values**: a dynamic attribute or a Label can use the ID
  of the interview and the name of the protocol, which the exporter reads from
  the export input. It cannot use the language of the interview, which is not
  saved with the interview.
- **No value**: the CSV cells are empty, including the cell of every option of a
  Categorical dynamic attribute, and GraphML has no `<data>` element. The column
  and the `<key>` are always declared.
- **Encrypted answers**: a Text dynamic attribute whose value comes from an
  encrypted answer is written as `ENCRYPTED`. A dynamic attribute that only
  tests whether an encrypted answer exists is written normally.

If the dynamic attributes of an interview cannot be worked out, that interview
is a `session-processing` failure.

### Directed edge types

An edge type can be directed in the codebook. Each edge of a directed type is
exported from its source node to its target node.

- **Edge list CSV**: each edge has its own row, with the source node in the
  `from` column and the target node in the `to` column. No column is added for
  direction, so a pair of nodes connected in both directions has two rows.
- **GraphML**: the `<graph>` element keeps `edgedefault="undirected"`, and each
  edge of a directed type has a `directed="true"` attribute.
- **Adjacency matrix** (registered, but not written by the pipeline): rows are
  sources and columns are targets. An edge of a directed type sets only the
  cell for its source row and target column, so the matrix need not be
  symmetric. An edge of an undirected type sets both cells.

The endpoint rules of an edge type, which limit the node types that it
connects, are not written to any export file.

### How an interview ended

Each interview is exported with the outcome of the finish stage it ended at,
taken from `InterviewExportInput.finishOutcome`: `completed`, `ineligible` or
`terminated`. `null` means the interview is not finished, or was finished
before finish outcomes were recorded.

- **CSV**: the ego file has a `networkCanvasFinishOutcome` column, written
  after the other session columns (`APP_VERSION`, `COMMIT_HASH`) and before
  the variable columns. The cell is empty when the outcome is
  `null`.
- **GraphML**: the `<graph>` element has an `nc:finishOutcome` attribute,
  omitted when the outcome is `null`.

As with the language, only the printed name `networkCanvasFinishOutcome` is
reserved: a variable whose column would have that name is written as
`networkCanvasFinishOutcome_2` and reported as a `column-renamed` warning, and a
variable named `finishOutcome` is exported unchanged.

### The version of the protocol

A host that stores versions of a protocol sets
`InterviewExportInput.protocolVersion` to the number of the version that the
interview used.

- **CSV**: the ego file has a `networkCanvasProtocolVersion` column, which is
  its last column. An ego variable, or a dynamic attribute of the participant or
  the interview, whose column would have that name is written as
  `networkCanvasProtocolVersion_2` and reported as a `column-renamed` warning.
- **GraphML**: the `<graph>` element has an `nc:protocolVersion` attribute.
  `nc:protocolUID` is still the hash of the protocol.

When `protocolVersion` is left out, neither format mentions a version, and an
ego variable or dynamic attribute named `networkCanvasProtocolVersion` is
exported unchanged.

---

## Public surface

Imports use sub-paths — the package has no barrel export.

| Sub-path                                                 | Exports                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@codaco/network-exporters/pipeline`                     | `exportPipeline`, type `ExportedProtocol`                                                                                                                                                                                |
| `@codaco/network-exporters/options`                      | `ExportOptions`, `ExportOptionsSchema`, type `ExportFormat`                                                                                                                                                              |
| `@codaco/network-exporters/input`                        | `InterviewExportInput`, `ProtocolExportInput`, plus session shape types (`FormattedSession`, `SessionVariables`, `SessionWithNetworkEgo`, `NodeWithResequencedID`, `EdgeWithResequencedID`, `SessionWithResequencedIDs`) |
| `@codaco/network-exporters/output`                       | `ExportResult`, `ExportSuccess`, `ExportFailure`, `ExportWarning`, `ExportReturn`, `OutputEntry`, `OutputResult`, `OutputHandle`                                                                                         |
| `@codaco/network-exporters/events`                       | `ExportEvent`, `stageMessages`                                                                                                                                                                                           |
| `@codaco/network-exporters/errors`                       | `DatabaseError`, `OutputError`, `ExportGenerationError`, `ProtocolNotFoundError`, `SessionProcessingError`, type `ExportError`, `describeExportError`                                                                    |
| `@codaco/network-exporters/services/InterviewRepository` | `InterviewRepository` Tag                                                                                                                                                                                                |
| `@codaco/network-exporters/services/ProtocolRepository`  | `ProtocolRepository` Tag                                                                                                                                                                                                 |
| `@codaco/network-exporters/services/Output`              | `Output` Tag                                                                                                                                                                                                             |
| `@codaco/network-exporters/layers/ZipOutput`             | `makeZipOutput`, type `ZipSink`                                                                                                                                                                                          |

Everything else (formatters, session helpers, dispatch logic, internal zip stream helpers) is internal and not exported.

---

## Usage

### 1. Provide an `InterviewRepository`

```ts
import { Effect, Layer } from 'effect';
import { NcNetworkSchema } from '@codaco/shared-consts';
import { DatabaseError } from '@codaco/network-exporters/errors';
import type { InterviewExportInput } from '@codaco/network-exporters/input';
import { InterviewRepository } from '@codaco/network-exporters/services/InterviewRepository';

export const PrismaInterviewRepository = Layer.succeed(InterviewRepository, {
  getForExport: (ids) =>
    Effect.gen(function* () {
      const rows = yield* Effect.tryPromise({
        try: () =>
          prisma.interview.findMany({
            where: { id: { in: [...ids] } },
            include: {
              participant: true,
              protocol: { select: { versionNumber: true } },
            },
          }),
        catch: (error) => new DatabaseError({ cause: error }),
      });

      const inputs: InterviewExportInput[] = rows.map((row) => ({
        id: row.id,
        participantIdentifier: row.participant.identifier,
        startTime: row.startTime,
        finishTime: row.finishTime,
        network: NcNetworkSchema.parse(row.network),
        protocolKey: row.protocolId,
        protocolVersion: row.protocol.versionNumber,
        finishOutcome: row.finishOutcome,
      }));

      return inputs;
    }),
});
```

The repository returns sessions that refer to their protocols by `protocolKey`, a string that the host chooses. The pipeline gets the protocols separately, from `ProtocolRepository`. Two protocols can have the same hash and different names, so a host that stores versions of a protocol gives each version its own key, such as the id of its row. A host that stores each protocol once can use the hash. `protocolVersion` is optional (see "The version of the protocol"). Hosts validate the network with `NcNetworkSchema.parse()` directly; the package no longer ships a `parseNcNetwork` helper.

### 2. Provide a `ProtocolRepository`

```ts
import { Effect, Layer } from 'effect';
import { DatabaseError } from '@codaco/network-exporters/errors';
import type { ProtocolExportInput } from '@codaco/network-exporters/input';
import { ProtocolRepository } from '@codaco/network-exporters/services/ProtocolRepository';
import { getLayoutUsage } from '@codaco/protocol-validation';

export const PrismaProtocolRepository = Layer.succeed(ProtocolRepository, {
  getProtocols: (keys) =>
    Effect.gen(function* () {
      const rows = yield* Effect.tryPromise({
        try: () =>
          prisma.protocol.findMany({ where: { id: { in: [...keys] } } }),
        catch: (error) => new DatabaseError({ cause: error }),
      });

      const map: Record<string, ProtocolExportInput> = {};
      for (const row of rows) {
        map[row.id] = {
          hash: row.hash,
          name: row.name,
          codebook: row.codebook,
          // GraphML labels each node with its type's Label in the
          // protocol's default language (see "Node labels").
          localization: row.localization,
          layoutNodeTypes: Object.fromEntries(
            Object.entries(
              getLayoutUsage({ codebook: row.codebook, stages: row.stages }),
            ).map(([layoutId, usage]) => [layoutId, usage.nodeTypes]),
          ),
        };
      }
      return map;
    }),
});
```

`layoutNodeTypes` lists, for each layout in the codebook, the node types that
the protocol's stages place in it. The exporter needs the stages for this
because a layout belongs to the codebook and not to a node type. Build it with
`getLayoutUsage` from `@codaco/protocol-validation`, as in the example above.

A schema 8 protocol is passed as
`{ hash, name, codebook, layoutNodeTypes, schemaVersion: 8 }`, after three
changes to its codebook. First, move each node layout variable (a variable of
type `layout`) out of the variables of its node types and into
`codebook.layouts`, with the variable's name as the layout's name. In
`layoutNodeTypes`, list the node types that declared the variable. Second,
remove the layout variables of ego and of edge types. Third, remove `directed`,
`endpointRules` and `dynamicAttributes` from every edge type, because a
schema 8 edge type is undirected and has no dynamic attributes. Interviewer's
`schema8ExportInput` makes these changes.

The pipeline calls `getProtocols` once per run with the unique protocol keys of the sessions. A key that the host doesn't return is treated as missing — the sessions that refer to it are routed to `failedExports` with `kind: "protocol-missing"` rather than aborting the run.

### 3. Provide an `Output`

`Output` replaces the old `FileStorage` + `FileSystem` Tags with a single stateful lifecycle. The package ships `makeZipOutput(sink)` for hosts that want today's bundled-zip behaviour: it streams entries through pure-JS `fflate` and forwards the resulting zip bytes (as an `AsyncIterable<Uint8Array>`) to a host-supplied sink callback. Hosts that don't want a zip implement `Output` directly.

#### S3 with `ZipOutput` (Node)

```ts
import { Readable } from 'node:stream';
import { Upload } from '@aws-sdk/lib-storage';
import { Effect } from 'effect';
import { OutputError } from '@codaco/network-exporters/errors';
import { makeZipOutput } from '@codaco/network-exporters/layers/ZipOutput';

const S3ZipOutput = makeZipOutput((stream, fileName) =>
  Effect.tryPromise({
    try: async () => {
      await new Upload({
        client: s3,
        params: { Bucket, Key: fileName, Body: Readable.from(stream) },
      }).done();
      return { key: fileName, url: await presign(fileName) };
    },
    catch: (cause) => new OutputError({ cause }),
  }),
);
```

`Readable.from(asyncIterable)` adapts the package's `AsyncIterable<Uint8Array>` to the Node `Readable` the AWS SDK expects. `@aws-sdk/lib-storage`'s `Upload` handles multipart upload and per-part retries internally.

#### Browser blob with `ZipOutput`

```ts
import { Effect } from 'effect';
import { OutputError } from '@codaco/network-exporters/errors';
import { makeZipOutput } from '@codaco/network-exporters/layers/ZipOutput';

const BlobZipOutput = makeZipOutput((stream) =>
  Effect.tryPromise({
    try: async () => {
      const chunks: Uint8Array[] = [];
      for await (const chunk of stream) chunks.push(chunk);
      const blob = new Blob(chunks, { type: 'application/zip' });
      return { blob, url: URL.createObjectURL(blob) };
    },
    catch: (cause) => new OutputError({ cause }),
  }),
);
```

`fflate` is pure JS, so this layer works in browsers and Cloudflare Workers without polyfills.

#### OPFS folder (no zip)

```ts
import { Effect, Layer } from 'effect';
import { OutputError } from '@codaco/network-exporters/errors';
import { Output } from '@codaco/network-exporters/services/Output';

const OPFSFolderOutput = Layer.succeed(Output, {
  begin: Effect.tryPromise({
    try: async () => ({
      dir: await navigator.storage
        .getDirectory()
        .then((root) =>
          root.getDirectoryHandle(`export-${Date.now()}`, { create: true }),
        ),
    }),
    catch: (cause) => new OutputError({ cause }),
  }),
  writeEntry: (handle, entry) =>
    Effect.tryPromise({
      try: async () => {
        const file = await handle.dir.getFileHandle(entry.name, {
          create: true,
        });
        const writable = await file.createWritable();
        for await (const chunk of entry.data) await writable.write(chunk);
        await writable.close();
      },
      catch: (cause) => new OutputError({ cause }),
    }),
  end: (handle) => Effect.succeed({ folderHandle: handle.dir }),
});
```

This implementation skips `makeZipOutput` entirely: each successful generation result is written as one OPFS file, and the returned `OutputResult` carries the directory handle back to the host. It compiles against the same `Output` Tag — no special-casing in the pipeline.

`begin` is an Effect, not a function. The pipeline runs it once for each export, and one layer can serve several exports, so each run must create a new handle. Create the handle inside the Effect, for example with `Effect.sync` or `Effect.tryPromise`. A handle passed to `Effect.succeed` is created only once, and every export would share it.

### 4. Run the pipeline

```ts
import { type Cause, Effect, Fiber, Layer, Queue, Stream } from 'effect';
import { exportPipeline } from '@codaco/network-exporters/pipeline';
import type { ExportEvent } from '@codaco/network-exporters/events';
import {
  describeExportError,
  type ExportError,
} from '@codaco/network-exporters/errors';

const exportLayer = Layer.mergeAll(
  PrismaInterviewRepository,
  PrismaProtocolRepository,
  S3ZipOutput,
);

const result = await Effect.scoped(
  Effect.gen(function* () {
    // `Cause.Done` in the error type is what lets `Queue.end` close the queue
    // below: `Queue.end` takes an `Enqueue<A, E | Done>`.
    const queue = yield* Queue.unbounded<ExportEvent, Cause.Done>();

    // Drain the queue into the UI (e.g. an SSE response). Hold the fiber:
    // finishing the export is not the same as having delivered every event,
    // and the join below is what makes delivery a property rather than a
    // matter of how the scheduler happened to interleave.
    const drain = yield* Effect.forkScoped(
      Stream.fromQueue(queue).pipe(Stream.runForEach(renderEventToClient)),
    );

    const pipelineResult = yield* exportPipeline(
      ['interview-1', 'interview-2'],
      {
        exportGraphML: true,
        exportCSV: true,
        globalOptions: {
          useScreenLayoutCoordinates: true,
          screenLayoutHeight: 1080,
          screenLayoutWidth: 1920,
        },
        // optional: defaults to os.cpus().length on Node, 4 elsewhere
        concurrency: 4,
        // optional: only used to populate session metadata
        appVersion: '3.0.0',
        commitHash: process.env.COMMIT_HASH,
      },
      queue,
    );

    // `end` lets the buffered events drain and then terminates the stream;
    // `Queue.shutdown` would discard whatever is still buffered.
    yield* Queue.end(queue);
    yield* Fiber.join(drain);

    return pipelineResult;
  }),
).pipe(
  Effect.provide(exportLayer),
  Effect.catch((error: ExportError) =>
    Effect.succeed({
      status: 'error' as const,
      message: describeExportError(error, 'running export'),
    }),
  ),
  Effect.runPromise,
);
```

`result.output` carries whatever the `Output.end` implementation returned — for `S3ZipOutput` above, that's `{ key, url }`. There are no `zipUrl` or `zipKey` fields on `ExportReturn`; hosts that want a URL read `result.output.url`.

---

## Pipeline stages

| Stage        | What happens                                                                                                                                                                                                             | Event emitted                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `fetching`   | `InterviewRepository.getForExport(ids)` resolves to `InterviewExportInput[]`                                                                                                                                             | `{ type: "stage", stage: "fetching" }`                                                                    |
| `formatting` | Per-stage Effects: `getProtocols`, partition missing, build session variables, work out dynamic attributes, insert ego, group by protocol key, resequence ids. Per-session catches route bad sessions to `failedExports` | `{ type: "stage", stage: "formatting" }`                                                                  |
| `generating` | Per-file fan-out (CSV generators + GraphML doc), bounded concurrency, each producing an `AsyncIterable<Uint8Array>`                                                                                                      | `{ type: "stage", stage: "generating" }` plus `{ type: "progress", stage: "generating", current, total }` |
| `outputting` | `Output.begin`, then `Output.writeEntry(handle, entry)` per successful file, then `Output.end(handle)`                                                                                                                   | `{ type: "stage", stage: "outputting" }` plus `{ type: "progress", stage: "outputting", current, total }` |

Four stages, four `stage` event values. `outputting` covers `begin`, every `writeEntry`, and `end`. The pipeline allocates no persistent state — there is no separate cleanup phase.

---

## Concurrency

`generateOutputFilesEffect` fans out across the cross-product of (session × format × type-partition). Concurrency is configurable via `ExportOptions.concurrency`. The default is `os.cpus().length` on Node (resolved through a guarded dynamic import) and a small fixed value elsewhere. Set it lower for memory-constrained runtimes (small serverless functions), higher for benchmarking.

```ts
{ ...options, concurrency: 2 }
```

The `outputting` stage is inherently sequential — one zip stream, written to in entry order.

---

## Error model

Two distinct error tracks, both tagged.

### Fatal errors — Effect failure channel

The pipeline raises into Effect's failure channel for unrecoverable conditions: database fetch fails, output begin/write/end fails. Each is a tagged `Data.TaggedError` instance:

| Class           | Tag                              | Raised by                                                                                                 |
| --------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `DatabaseError` | `NetworkExporters/DatabaseError` | `InterviewRepository`, `ProtocolRepository`                                                               |
| `OutputError`   | `NetworkExporters/OutputError`   | `Output.begin` / `Output.writeEntry` / `Output.end` (covers former `FileStorageError` and `ArchiveError`) |

The `ExportError` union type covers both fatal classes.

A failure inside `Output.writeEntry` is fatal — once partial bytes are in the host's bundle, retrying inline is the host's job, not the pipeline's. Hosts that need retry semantics implement them inside their `Output` layer; `fflate` failures and host sink-callback failures both surface as `OutputError`, with the original error available on `error.cause`.

`describeExportError(error, stage?)` produces a human-readable message. It dispatches on the tag and inspects `error.cause` for known runtime patterns (`code === "ENOSPC"`, OOM messages, timeouts, connection refused) before falling back to a tag-aware default. Use it at the consumer boundary — the package itself never builds user-facing strings.

```ts
Effect.catch((error) =>
  Effect.succeed({
    status: 'error' as const,
    message: describeExportError(error, 'running export'),
  }),
);
```

### Partial failures — `ExportFailure[]`

A single bad session or a single failing file does **not** abort the pipeline. Three things can land in `failedExports`:

| `kind`               | Source error             | When                                                                            |
| -------------------- | ------------------------ | ------------------------------------------------------------------------------- |
| `protocol-missing`   | `ProtocolNotFoundError`  | Session's `protocolKey` not present in `ProtocolRepository.getProtocols` result |
| `session-processing` | `SessionProcessingError` | Per-session catch in `format`, `insertEgo`, or `resequence` stages              |
| `generation`         | `ExportGenerationError`  | A per-file generator (e.g. one CSV partition) throws while the rest succeed     |

Successful files still get written to `Output` and reported.

```ts
const result = await Effect.runPromise(...);
//   ↓ ExportReturn
// {
//   status: "success" | "partial",
//   successfulExports: ExportSuccess[],
//   failedExports:     ExportFailure[],
//   warnings:          ExportWarning[], // changes made to the data; never "partial"
//   output:            OutputResult,   // host-defined
// }

if (result.status === "partial") {
	for (const failure of result.failedExports) {
		switch (failure.kind) {
			case "protocol-missing":
			case "session-processing":
			case "generation":
				console.warn(describeExportError(failure.error));
				break;
		}
	}
}
```

`status` is `"partial"` whenever `failedExports.length > 0`, regardless of which kind populated it. This split — fatal-vs-partial — is intentional: consumers can give the user a usable bundle even when one CSV failed, while still surfacing what was lost.

---

## Progress events

`exportPipeline` writes `ExportEvent`s to the queue you provide. Two event shapes:

```ts
type ExportStageEvent = {
  type: 'stage';
  stage: 'fetching' | 'formatting' | 'generating' | 'outputting';
  message: string;
};

type ExportProgressEvent = {
  type: 'progress';
  stage: 'generating' | 'outputting';
  current: number;
  total: number;
};
```

Per-entry `progress` events are emitted during both `generating` (per file produced) and `outputting` (per file written). Existing UI code that drew a bar for `generating` works unchanged for `outputting` — the shape is the same, only the `stage` value differs.

The package emits only these two event types — anything else (e.g. SSE-shaped `complete`/`error` events for client-side delivery) is the host's concern.

`stageMessages` is exported as a `Record<ExportStage, string>` of pre-localised English strings; consumers may ignore it and emit their own.

---

## Local development

This package lives in the `network-canvas-monorepo` and follows the standard scripts.

```bash
# from monorepo root
pnpm --filter @codaco/network-exporters build       # vite build
pnpm --filter @codaco/network-exporters test        # vitest --run
pnpm --filter @codaco/network-exporters test:watch
pnpm --filter @codaco/network-exporters typecheck   # tsc --noEmit
```

Internal consumers resolve `package.json#exports` directly against `src/*.ts` — no build step is required to pick up source changes. The `build` script still runs `vite build`, which emits `dist/<entry>.{js,d.ts}` per public sub-path defined in `vite.config.ts`; that output is consumed only by the published npm artifact, via `package.json#publishConfig.exports` swapped in at pack time. All runtime dependencies (`effect`, `fflate`, `@codaco/shared-consts`, `@codaco/protocol-validation`, `es-toolkit`, `sanitize-filename`, `zod`, `@xmldom/xmldom`, `ohash`) are externalised at build time. `effect` is a peer rather than a dependency, so there is exactly one copy — and one fiber runtime — in an application that also uses Effect directly.

### Adding a new entry point

1. Add the source file under `src/<path>.ts`.
2. Add the entry to `vite.config.ts` `build.lib.entry` (needed for the published `dist/` build).
3. Add the corresponding sub-path to `package.json#exports`, pointing at the new `src/<path>.ts` file.
4. Add the matching sub-path to `package.json#publishConfig.exports`, pointing at `./dist/<path>.js`/`.d.ts`, so the published artifact keeps exposing it.
5. Run `pnpm --filter @codaco/network-exporters build` and verify a matching `dist/<path>.js` + `.d.ts` lands (this validates the publish artifact only — internal consumers already see the new entry via `src/`).

### Adding a runtime dependency

Prefer the workspace catalog. If the dep already has a catalog entry in `pnpm-workspace.yaml`, reference it as `"<dep>": "catalog:"`. Otherwise add it to the catalog with a pinned version, then reference it. Make sure to externalise it in `vite.config.ts` so it isn't bundled. Browser/Workers compatibility means avoiding `node:*` imports from any new code in `src/` — `node:os` inside the guarded dynamic import in `session/generateOutputFiles.ts` is the sole exception.

---

## Versioning

This package uses [Changesets](https://github.com/changesets/changesets), like the rest of the monorepo. After making user-facing changes:

```bash
pnpm changeset
```

Pick `@codaco/network-exporters` and choose the bump type. Don't bump `package.json#version` by hand.

---

## License

GPL-3.0-or-later. See `LICENSE` at the monorepo root.
