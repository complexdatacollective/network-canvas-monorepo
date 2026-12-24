import { z } from 'zod/mini';

import { type ExportEvent } from '@codaco/network-exporters/events';
import type { ExportWarning } from '@codaco/network-exporters/output';
import { normalizeForComparison } from '@codaco/shared-consts';

const interviewProtocolSchema = z.object({
  interviewId: z.string(),
  /** The row of the version, which is not the id that researchers see. */
  versionId: z.string(),
  protocolId: z.string(),
  protocolVersion: z.number(),
  protocolName: z.string(),
  schemaVersion: z.number(),
  protocolHash: z.string(),
});

/** The version of a protocol that an exported interview used. */
export type InterviewProtocol = z.infer<typeof interviewProtocolSchema>;

export type ExportStreamEvent =
  | ExportEvent
  | { type: 'interview-protocols'; interviews: InterviewProtocol[] }
  | { type: 'file-open'; name: string }
  | { type: 'file-chunk'; b64: string }
  | { type: 'file-close' }
  | {
      type: 'complete';
      failedSessionIds?: string[];
      /** Test interviews that the export was asked to leave out. */
      excludedInterviewIds?: string[];
      warnings?: ExportWarning[];
    }
  | { type: 'error'; message: string };

const exportStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('stage'),
    stage: z.enum(['fetching', 'formatting', 'generating', 'outputting']),
    message: z.string(),
  }),
  z.object({
    type: z.literal('progress'),
    stage: z.enum(['generating', 'outputting']),
    current: z.number(),
    total: z.number(),
  }),
  z.object({
    type: z.literal('interview-protocols'),
    interviews: z.array(interviewProtocolSchema),
  }),
  z.object({ type: z.literal('file-open'), name: z.string() }),
  z.object({ type: z.literal('file-chunk'), b64: z.string() }),
  z.object({ type: z.literal('file-close') }),
  z.object({
    type: z.literal('complete'),
    failedSessionIds: z.optional(z.array(z.string())),
    excludedInterviewIds: z.optional(z.array(z.string())),
    warnings: z.optional(
      z.array(
        z.discriminatedUnion('kind', [
          z.object({
            kind: z.literal('xml-illegal-characters'),
            sessionId: z.string(),
            caseId: z.string(),
            variables: z.array(z.string()),
            caseIdChanged: z.boolean(),
          }),
          z.object({
            kind: z.literal('column-renamed'),
            protocolName: z.string(),
            format: z.enum(['csv', 'graphml']),
            entity: z.enum(['ego', 'node', 'edge']),
            entityTypeName: z.optional(z.string()),
            variable: z.string(),
            column: z.string(),
            renamedTo: z.string(),
          }),
        ]),
      ),
    ),
  }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);

/**
 * Raised when an export would write two files that are one file once extracted:
 * the same name, or names that differ only in case or Unicode normalization,
 * which macOS and Windows treat as the same. The exporter names its files so
 * this cannot happen; a file silently overwritten or skipped here would be
 * lost participant data, so it stops the export instead.
 */
export class DuplicateExportFileError extends Error {
  readonly fileName: string;

  constructor(fileName: string) {
    super(
      `The export would write more than one file named "${fileName}", and one would replace the other.`,
    );
    this.name = 'DuplicateExportFileError';
    this.fileName = fileName;
  }
}

const encoder = new TextEncoder();

export function encodeExportEvent(event: ExportStreamEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export function parseExportEventBuffer(buffer: string): {
  events: ExportStreamEvent[];
  rest: string;
} {
  const parts = buffer.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: ExportStreamEvent[] = [];
  for (const part of parts) {
    const line = part.split('\n').find((l) => l.startsWith('data: '));
    if (!line) continue;
    const parsed: unknown = JSON.parse(line.slice(6));
    const result = exportStreamEventSchema.safeParse(parsed);
    if (result.success) {
      events.push(result.data);
    }
  }
  return { events, rest };
}

export function decodeBase64Chunk(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

type ExportProgressEvent = Extract<
  ExportStreamEvent,
  { type: 'stage' | 'progress' }
>;

function concatChunks(
  chunks: Uint8Array<ArrayBuffer>[],
): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((n, chunk) => n + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export type ExportBatch = {
  files: Map<string, Uint8Array<ArrayBuffer>>;
  interviewProtocols: InterviewProtocol[];
  failedSessionIds: string[];
  excludedInterviewIds: string[];
  warnings: ExportWarning[];
};

/**
 * Reads one export batch's SSE stream: forwards progress, reassembles file
 * entries (file-open → file-chunk* → file-close), and requires the server's
 * `complete` event. A stream that ends without `complete` (e.g. a serverless
 * function killed mid-batch) throws, so the orchestrator retries it instead of
 * treating a truncated batch as success.
 */
export async function consumeBatchStream(
  body: ReadableStream<Uint8Array>,
  onProgress: (event: ExportProgressEvent) => void,
): Promise<ExportBatch> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let buffer = '';
  let streamError: string | null = null;
  let completed = false;
  let interviewProtocols: InterviewProtocol[] = [];
  let failedSessionIds: string[] = [];
  let excludedInterviewIds: string[] = [];
  let warnings: ExportWarning[] = [];
  const claimedNames = new Set<string>();
  let openName: string | null = null;
  let openChunks: Uint8Array<ArrayBuffer>[] = [];

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = parseExportEventBuffer(buffer);
    buffer = rest;
    for (const event of events) {
      switch (event.type) {
        case 'stage':
        case 'progress':
          onProgress(event);
          break;
        case 'interview-protocols':
          interviewProtocols = event.interviews;
          break;
        case 'file-open': {
          if (openName !== null) {
            throw new Error(
              'Received file-open before the previous file was closed',
            );
          }
          const claim = normalizeForComparison(event.name);
          if (claimedNames.has(claim)) {
            throw new DuplicateExportFileError(event.name);
          }
          claimedNames.add(claim);
          openName = event.name;
          openChunks = [];
          break;
        }
        case 'file-chunk':
          if (openName === null) {
            throw new Error('Received file-chunk before file-open');
          }
          openChunks.push(decodeBase64Chunk(event.b64));
          break;
        case 'file-close':
          if (openName === null) {
            throw new Error('Received file-close before file-open');
          }
          files.set(openName, concatChunks(openChunks));
          openName = null;
          openChunks = [];
          break;
        case 'error':
          streamError = event.message;
          break;
        case 'complete':
          completed = true;
          failedSessionIds = event.failedSessionIds ?? [];
          excludedInterviewIds = event.excludedInterviewIds ?? [];
          warnings = event.warnings ?? [];
          break;
      }
    }
  }

  if (streamError) throw new Error(streamError);
  if (!completed) {
    throw new Error('The export batch was interrupted before it finished.');
  }
  if (openName !== null) {
    throw new Error('The export stream ended with an unfinished file.');
  }
  return {
    files,
    interviewProtocols,
    failedSessionIds,
    excludedInterviewIds,
    warnings,
  };
}
