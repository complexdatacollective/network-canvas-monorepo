import { chunk, uniqBy } from 'es-toolkit';
import { zip } from 'fflate';

import {
  type ExportWarning,
  uniqueExportWarnings,
} from '@codaco/network-exporters/output';
import {
  ncProtocolNameProperty,
  ncProtocolVersionProperty,
  ncSessionProperty,
  normalizeForComparison,
  protocolProperty,
} from '@codaco/shared-consts';
import {
  consumeBatchStream,
  DuplicateExportFileError,
  type ExportBatch,
  type InterviewProtocol,
} from '~/lib/export/streamProtocol';
import { versionFileUrl } from '~/lib/protocol-editing/downloadProtocol';
import type { FrescoExportOptions } from '~/schemas/export';
import stringifyCSV from '~/utils/stringifyCSV';

export const EXPORT_BATCH_SIZE = 200;
const EXPORT_CONCURRENCY = 3;
export const EXPORT_BATCH_RETRIES = 2;

const PROTOCOLS_FILE = 'protocols.csv';

const BATCH_ENDPOINT = '/api/export-interviews/batch';

type BatchExportResult = {
  blob: Blob;
  exportedIds: string[];
  failedIds: string[];
  /** Test interviews that the options left out. They were not exported. */
  excludedIds: string[];
  /**
   * In batch order. A warning about the protocol, which every batch of its
   * interviews reports, is kept once.
   */
  warnings: ExportWarning[];
};

function abortError(): DOMException {
  return new DOMException('The export was aborted.', 'AbortError');
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function backoffDelay(attempt: number, signal: AbortSignal): Promise<void> {
  const ms = 500 * 2 ** attempt;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function withRetry<Result>(
  attemptOnce: () => Promise<Result>,
  signal: AbortSignal,
): Promise<Result> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= EXPORT_BATCH_RETRIES; attempt++) {
    if (signal.aborted) throw abortError();
    try {
      return await attemptOnce();
    } catch (error) {
      if (signal.aborted) throw error;
      // The server names its files the same way on every attempt, so a retry
      // would fail the same way.
      if (error instanceof DuplicateExportFileError) throw error;
      lastError = error;
      if (attempt < EXPORT_BATCH_RETRIES) await backoffDelay(attempt, signal);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Export batch failed');
}

const fetchBatch = (
  interviewIds: string[],
  exportOptions: FrescoExportOptions,
  signal: AbortSignal,
): Promise<ExportBatch> =>
  withRetry(async () => {
    const res = await fetch(BATCH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ interviewIds, exportOptions }),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`Export batch failed with status ${String(res.status)}`);
    }
    return consumeBatchStream(res.body, () => undefined);
  }, signal);

const fetchProtocolFile = (
  versionId: string,
  signal: AbortSignal,
): Promise<Uint8Array> =>
  withRetry(async () => {
    const res = await fetch(versionFileUrl(versionId), { signal });
    if (!res.ok) {
      throw new Error(
        `A protocol file could not be read: status ${String(res.status)}`,
      );
    }
    return new Uint8Array(await res.arrayBuffer());
  }, signal);

// File systems cap a single name at 255 bytes, not characters.
const MAX_FILE_NAME_BYTES = 255;

const utf8 = new TextEncoder();

const truncateToBytes = (value: string, maxBytes: number): string => {
  let bytes = 0;
  let end = 0;
  for (const character of value) {
    bytes += utf8.encode(character).length;
    if (bytes > maxBytes) break;
    end += character.length;
  }
  return value.slice(0, end);
};

/**
 * The name `name` is given in the combined archive: its own, unless an earlier
 * batch already claimed it, in which case a counter before the extension
 * tells the two apart.
 *
 * Each batch is named by the server on its own, and the exporter's prefix,
 * `{caseId}_{sessionId}`, is cut to fit the file system's limit, so a long
 * case id can leave two sessions in different batches with one name. Within a
 * batch the exporter already tells such files apart; across batches only this
 * can. Both files hold real participant data, so neither may replace the
 * other, and neither is a reason to abandon the export.
 */
function claimName(name: string, claimed: Set<string>): string {
  if (!claimed.has(normalizeForComparison(name))) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let counter = 2; ; counter += 1) {
    const suffix = `_${String(counter)}${extension}`;
    const candidate = `${truncateToBytes(
      stem,
      MAX_FILE_NAME_BYTES - utf8.encode(suffix).length,
    )}${suffix}`;
    if (!claimed.has(normalizeForComparison(candidate))) return candidate;
  }
}

function protocolFileName({
  protocolName,
  protocolVersion,
}: InterviewProtocol): string {
  const suffix = `_v${String(protocolVersion)}.netcanvas`;
  const stem = protocolName
    .replace(/\.netcanvas$/i, '')
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, '_');
  return `${truncateToBytes(
    stem,
    MAX_FILE_NAME_BYTES - utf8.encode(suffix).length,
  )}${suffix}`;
}

/**
 * Which version of which protocol each exported interview used. Its session
 * column has the name that the interview files give it, and `protocolUID` is
 * the hash that GraphML files give as `nc:protocolUID`.
 */
const protocolsCSV = (interviews: InterviewProtocol[]): Uint8Array =>
  utf8.encode(
    stringifyCSV(
      interviews.map((interview) => ({
        [ncSessionProperty]: interview.interviewId,
        protocolId: interview.protocolId,
        [ncProtocolVersionProperty]: String(interview.protocolVersion),
        [ncProtocolNameProperty]: interview.protocolName,
        schemaVersion: String(interview.schemaVersion),
        [protocolProperty]: interview.protocolHash,
      })),
    ),
  );

function zipAsync(
  files: Record<string, Uint8Array>,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) =>
      error ? reject(error) : resolve(data),
    );
  });
}

/**
 * Orchestrates a batched export entirely client-side: bounded per-batch
 * requests (with retry), then one zip in the browser. Two files of one batch
 * with the same name fail the export, since the exporter names a batch's files
 * so that cannot happen; a name a later batch repeats is told apart (see
 * `claimName`). The single zip means each server request stays small, so a
 * large export never approaches the serverless time/memory limit.
 */
export async function runBatchedExport(
  interviewIds: string[],
  exportOptions: FrescoExportOptions,
  signal: AbortSignal,
  onProgress: (completed: number, total: number) => void,
): Promise<BatchExportResult> {
  const ids = [...new Set(interviewIds)];
  const total = ids.length;
  if (signal.aborted) throw abortError();

  const batches = chunk(ids, EXPORT_BATCH_SIZE);
  const batchFiles = new Map<number, Map<string, Uint8Array<ArrayBuffer>>>();
  const failedIds = new Set<string>();
  const excludedIds = new Set<string>();
  const protocolByInterview = new Map<string, InterviewProtocol>();
  const batchWarnings = new Map<number, ExportWarning[]>();
  let completed = 0;

  // Abort sibling batches as soon as one fails, and propagate external cancel.
  const internal = new AbortController();
  const onExternalAbort = () => internal.abort();
  signal.addEventListener('abort', onExternalAbort, { once: true });

  let cursor = 0;
  const worker = async () => {
    for (;;) {
      if (internal.signal.aborted) throw abortError();
      const index = cursor++;
      if (index >= batches.length) return;
      const batch = batches[index]!;
      const result = await fetchBatch(batch, exportOptions, internal.signal);
      batchFiles.set(index, result.files);
      for (const id of result.failedSessionIds) failedIds.add(id);
      for (const id of result.excludedInterviewIds) excludedIds.add(id);
      for (const interview of result.interviewProtocols) {
        protocolByInterview.set(interview.interviewId, interview);
      }
      batchWarnings.set(index, result.warnings);
      completed += batch.length;
      onProgress(completed, total);
    }
  };

  try {
    const workerCount = Math.min(EXPORT_CONCURRENCY, batches.length || 1);
    // First failure aborts the siblings. Collect every outcome (rather than
    // Promise.all, which rejects with whichever rejection lands first) so we can
    // surface the genuine batch error instead of a sibling's by-product
    // AbortError.
    const outcomes = await Promise.allSettled(
      Array.from({ length: workerCount }, () =>
        worker().catch((error: unknown) => {
          internal.abort();
          throw error;
        }),
      ),
    );
    if (signal.aborted) throw abortError();
    const genuineFailure = outcomes.find(
      (outcome): outcome is PromiseRejectedResult =>
        outcome.status === 'rejected' && !isAbortError(outcome.reason),
    );
    if (genuineFailure) throw genuineFailure.reason;
    const aborted = outcomes.find(
      (outcome): outcome is PromiseRejectedResult =>
        outcome.status === 'rejected',
    );
    if (aborted) throw aborted.reason;
  } finally {
    signal.removeEventListener('abort', onExternalAbort);
  }

  // Batches finish in any order; name their files in the order they were
  // asked for, so the same export names its files the same way every time.
  const entries: [string, Uint8Array][] = [];
  const claimedNames = new Set<string>();
  const addEntry = (name: string, bytes: Uint8Array) => {
    const claimed = claimName(name, claimedNames);
    claimedNames.add(normalizeForComparison(claimed));
    entries.push([claimed, bytes]);
  };

  const exportedIds = ids.filter(
    (id) => !failedIds.has(id) && !excludedIds.has(id),
  );
  const interviewProtocols = exportedIds.flatMap(
    (id) => protocolByInterview.get(id) ?? [],
  );
  if (interviewProtocols.length > 0) {
    addEntry(PROTOCOLS_FILE, protocolsCSV(interviewProtocols));
  }
  for (let index = 0; index < batches.length; index++) {
    for (const [name, bytes] of batchFiles.get(index) ?? []) {
      addEntry(name, bytes);
    }
  }
  if (exportOptions.includeProtocolFiles) {
    const versions = uniqBy(interviewProtocols, ({ versionId }) => versionId);
    for (const version of versions) {
      addEntry(
        protocolFileName(version),
        await fetchProtocolFile(version.versionId, signal),
      );
    }
  }
  const zipped = await zipAsync(Object.fromEntries(entries));
  // Assembling a large archive takes a while, and a cancel in that time must
  // still stop the download and leave the interviews unmarked.
  if (signal.aborted) throw abortError();
  const blob = new Blob([zipped], { type: 'application/zip' });
  // Batches finish in any order; report them in the order they were asked for.
  const warnings = uniqueExportWarnings(
    batches.flatMap((_, index) => batchWarnings.get(index) ?? []),
  );
  return {
    blob,
    exportedIds,
    failedIds: [...failedIds],
    excludedIds: [...excludedIds],
    warnings,
  };
}
