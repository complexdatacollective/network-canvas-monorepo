import { Effect, Layer, Queue } from 'effect';

import type { ExportEvent } from '../events';
import { parseCsvRecord } from '../formatters/__tests__/namesFixture';
import type { InterviewExportInput, ProtocolExportInput } from '../input';
import type { ExportOptions } from '../options';
import type { OutputEntry } from '../output';
import { exportPipeline } from '../pipeline';
import { InterviewRepository } from '../services/InterviewRepository';
import { Output } from '../services/Output';
import { ProtocolRepository } from '../services/ProtocolRepository';

const decoder = new TextDecoder();

const readAll = async (data: AsyncIterable<Uint8Array>) => {
  let text = '';
  for await (const chunk of data)
    text += decoder.decode(chunk, { stream: true });
  return text;
};

/** An output that keeps every file as text, by name. */
const recordingOutput = () => {
  const files = new Map<string, string>();
  const layer = Layer.succeed(Output, {
    begin: () => Effect.succeed({ id: 'recording' }),
    writeEntry: (_handle, entry: OutputEntry) =>
      Effect.promise(async () => {
        files.set(entry.name, await readAll(entry.data));
      }),
    end: () => Effect.succeed({ key: 'k' }),
  });
  return { files, layer };
};

/**
 * Runs the whole export pipeline over `interviews` of these protocols, by key.
 * Keeps every file it writes as text, by name, and the keys that it asked for.
 */
export const runRecordedExportOf = async (
  options: ExportOptions,
  interviews: InterviewExportInput[],
  protocols: Record<string, ProtocolExportInput>,
) => {
  const { files, layer: output } = recordingOutput();
  const requested: (readonly string[])[] = [];
  const repositories = Layer.mergeAll(
    Layer.succeed(InterviewRepository, {
      getForExport: () => Effect.succeed(interviews),
    }),
    Layer.succeed(ProtocolRepository, {
      getProtocols: (keys) => {
        requested.push(keys);
        return Effect.succeed(protocols);
      },
    }),
  );
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const queue = yield* Queue.unbounded<ExportEvent>();
      return yield* exportPipeline(
        interviews.map((interview) => interview.id),
        options,
        queue,
      );
    }).pipe(Effect.provide(Layer.mergeAll(repositories, output))),
  );
  return { files, result, requested };
};

/** `runRecordedExportOf`, for interviews of one protocol. */
export const runRecordedExport = (
  options: ExportOptions,
  interviews: InterviewExportInput[],
  protocol: ProtocolExportInput,
) => runRecordedExportOf(options, interviews, { [protocol.hash]: protocol });

/** The contents of the file whose name ends with `ending`, of one interview if an export has several. */
export const fileFor = (
  files: ReadonlyMap<string, string>,
  ending: string,
  interviewId = '',
): string => {
  const found = [...files].find(
    ([name]) => name.includes(interviewId) && name.endsWith(ending),
  );
  if (!found) {
    throw new Error(
      `No ${ending} file for ${interviewId || 'the interview'} among ${[...files.keys()].join(', ')}`,
    );
  }
  return found[1];
};

/**
 * The headers of a CSV file (see `fileFor`), and its rows, each as a map from
 * header to cell. No cell of it may contain a line break.
 */
export const csvFile = (
  files: ReadonlyMap<string, string>,
  ending: string,
  interviewId?: string,
) => {
  const [headerRow = '', ...rows] = fileFor(files, ending, interviewId)
    .split('\r\n')
    .filter(Boolean);
  const headers = parseCsvRecord(headerRow);
  return {
    headers,
    rows: rows.map((row) => {
      const cells = parseCsvRecord(row);
      return new Map(headers.map((header, index) => [header, cells[index]]));
    }),
  };
};

/** The cells of the node or edge `id` in `columns`. */
export const cellsOf = (
  { rows }: ReturnType<typeof csvFile>,
  id: string,
  ...columns: string[]
) => {
  const row = rows.find((each) => each.get('networkCanvasUUID') === id);
  if (!row) throw new Error(`No row for ${id}`);
  return columns.map((column) => row.get(column));
};

/** What `run` gives on a device in `timeZone`. */
export const withTimeZone = async <Result>(
  timeZone: string,
  run: () => Promise<Result>,
): Promise<Result> => {
  const before = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return await run();
  } finally {
    // Assigning undefined to process.env stores the string 'undefined'.
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
};
