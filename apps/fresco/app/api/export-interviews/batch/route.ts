import { type Cause, Effect, Fiber, Layer, Queue, Ref, Result } from 'effect';
import { exportPipeline as legacyExportPipeline } from 'fresco-schema-8/network-exporters/pipeline';
import { after } from 'next/server';

import { type ExportEvent } from '@codaco/network-exporters/events';
import { exportPipeline } from '@codaco/network-exporters/pipeline';
import { requireApiAuth } from '~/lib/auth/guards';
import { prisma } from '~/lib/db';
import {
  makeFileStreamOutputLayer,
  makeLegacyFileStreamOutputLayer,
} from '~/lib/export/FileStreamOutput';
import { PrismaInterviewRepository } from '~/lib/export/InterviewRepository';
import { PrismaProtocolRepository } from '~/lib/export/ProtocolRepository';
import { encodeExportEvent } from '~/lib/export/streamProtocol';
import { captureException, flushPostHog } from '~/lib/posthog-server';
import { lineageIdOf, versionNumberOf } from '~/lib/protocol/lineage';
import { LegacyPrismaInterviewRepository } from '~/lib/schema-8/export/InterviewRepository';
import { LegacyPrismaProtocolRepository } from '~/lib/schema-8/export/ProtocolRepository';
import { isLegacySchemaVersion } from '~/lib/schema-8/version';
import { exportInterviewsSchema } from '~/schemas/export';

export async function POST(request: Request) {
  try {
    await requireApiAuth();
  } catch {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = exportInterviewsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const interviewIds = [...new Set(parsed.data.interviewIds)];
  const { exportOptions } = parsed.data;

  // Defense-in-depth: the client orchestrator batches at EXPORT_BATCH_SIZE
  // (200). Reject an oversized direct request so a single invocation can't
  // recreate the serverless time/memory failure this batching design avoids.
  const MAX_BATCH_INTERVIEWS = 500;
  if (interviewIds.length > MAX_BATCH_INTERVIEWS) {
    return Response.json(
      {
        error: `Too many interviews in one batch (max ${String(MAX_BATCH_INTERVIEWS)})`,
      },
      { status: 413 },
    );
  }

  const interviews = await prisma.interview.findMany({
    where: { id: { in: interviewIds } },
    select: {
      id: true,
      isSynthetic: true,
      protocol: {
        select: {
          id: true,
          lineageId: true,
          versionNumber: true,
          name: true,
          schemaVersion: true,
          hash: true,
        },
      },
    },
  });
  if (interviews.length !== interviewIds.length) {
    return Response.json(
      { error: 'One or more interviews not found' },
      { status: 404 },
    );
  }

  const excludedInterviewIds = exportOptions.excludeTestInterviews
    ? interviews.filter(({ isSynthetic }) => isSynthetic).map(({ id }) => id)
    : [];
  const excluded = new Set(excludedInterviewIds);
  const included = interviews.filter(({ id }) => !excluded.has(id));

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  // A schema 8 interview is exported by the exporter released with schema 8,
  // as Fresco 4 exported it, into the same stream. Its services share the
  // current exporter's keys, so each run is given its own layers.
  const legacyIds = new Set(
    included
      .filter(({ protocol }) => isLegacySchemaVersion(protocol.schemaVersion))
      .map(({ id }) => id),
  );
  const currentIds = interviewIds.filter(
    (id) => !legacyIds.has(id) && !excluded.has(id),
  );

  const exportLayer = Layer.mergeAll(
    PrismaInterviewRepository,
    PrismaProtocolRepository,
    makeFileStreamOutputLayer(writer),
  );
  const legacyExportLayer = Layer.mergeAll(
    LegacyPrismaInterviewRepository,
    LegacyPrismaProtocolRepository,
    makeLegacyFileStreamOutputLayer(writer),
  );

  const program = Effect.gen(function* () {
    yield* Effect.promise(() =>
      writer.write(
        encodeExportEvent({
          type: 'interview-protocols',
          interviews: included.map(({ id, protocol }) => ({
            interviewId: id,
            versionId: protocol.id,
            protocolId: lineageIdOf(protocol),
            protocolVersion: versionNumberOf(protocol),
            protocolName: protocol.name,
            schemaVersion: protocol.schemaVersion,
            protocolHash: protocol.hash,
          })),
        }),
      ),
    );

    const queue = yield* Queue.unbounded<ExportEvent, Cause.Done>();

    // Coalesce progress to one frame per integer percent (a large batch emits
    // one per file); always forward stage events.
    const lastPct = yield* Ref.make(-1);
    const progressFiber = yield* Effect.forkChild(
      Effect.forever(
        Queue.take(queue).pipe(
          Effect.flatMap((event) => {
            if (event.type === 'stage') {
              return Effect.promise(() =>
                writer.write(encodeExportEvent(event)),
              );
            }
            const pct =
              event.total > 0
                ? Math.round((event.current / event.total) * 100)
                : 0;
            return Ref.getAndSet(lastPct, pct).pipe(
              Effect.flatMap((prev) =>
                prev === pct
                  ? Effect.void
                  : Effect.promise(() =>
                      writer.write(encodeExportEvent(event)),
                    ),
              ),
            );
          }),
        ),
      ),
    );

    const current =
      currentIds.length > 0
        ? yield* exportPipeline(currentIds, exportOptions, queue).pipe(
            Effect.provide(exportLayer),
          )
        : null;
    const legacy =
      legacyIds.size > 0
        ? yield* legacyExportPipeline(
            [...legacyIds],
            exportOptions,
            queue,
          ).pipe(Effect.provide(legacyExportLayer))
        : null;
    const result = {
      failedExports: [
        ...(current?.failedExports ?? []),
        ...(legacy?.failedExports ?? []),
      ],
      // The schema 8 exporter reports no warnings: it predates them.
      warnings: current?.warnings ?? [],
    };

    yield* Fiber.interrupt(progressFiber);
    yield* Queue.end(queue);
    const remaining = yield* Effect.result(Queue.takeAll(queue));
    yield* Effect.forEach(
      Result.isSuccess(remaining) ? remaining.success : [],
      (event) => Effect.promise(() => writer.write(encodeExportEvent(event))),
    );

    return result;
  }).pipe(
    Effect.tap((result) =>
      Effect.promise(async () => {
        const failedSessionIds = [
          ...new Set(result.failedExports.map((failure) => failure.sessionId)),
        ];
        await writer.write(
          encodeExportEvent({
            type: 'complete',
            failedSessionIds,
            excludedInterviewIds,
            warnings: result.warnings,
          }),
        );
        await writer.close();
      }),
    ),
    Effect.tapError((error) =>
      Effect.promise(async () => {
        const message =
          error instanceof Error ? error.message : 'Export failed';
        try {
          await writer.write(encodeExportEvent({ type: 'error', message }));
        } catch {
          // The client has gone, so there is nobody left to tell.
        }
        try {
          await writer.close();
        } catch {
          // Already closed by the abort handler.
        }
        await captureException(error);
        await flushPostHog();
      }),
    ),
    Effect.catch(() => Effect.void),
  );

  const fiber = Effect.runFork(program);

  request.signal.addEventListener('abort', () => {
    Effect.runFork(Fiber.interrupt(fiber));
    void writer.close().catch(() => undefined);
  });

  // Keep the function alive on the platform until the run settles.
  after(() => Fiber.await(fiber).pipe(Effect.runPromise));

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
    },
  });
}
