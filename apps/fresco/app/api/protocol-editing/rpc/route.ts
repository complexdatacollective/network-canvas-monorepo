import { Effect, Exit, Layer, Scope } from 'effect';
import * as HttpEffect from 'effect/http/HttpEffect';
import * as RpcSerialization from 'effect/rpc/RpcSerialization';
import * as RpcServer from 'effect/rpc/RpcServer';
import { after } from 'next/server';

import {
  HostSession,
  HostUnauthorized,
} from '@codaco/protocol-builder-core/contract/session';
import { createCallFailureReporter } from '@codaco/protocol-builder-core/host/callFailures';
import { fixedHostSession } from '@codaco/protocol-builder-core/host/fixedHostSession';
import { getAdmittedSession } from '~/lib/auth/guards';
import { captureEvent, flushPostHog } from '~/lib/posthog-server';
import { NO_LEASE, RequestFence } from '~/lib/protocol-editing/draftWrites';
import { FrescoRpcGroup } from '~/lib/protocol-editing/frescoRpcGroup';
import { protocolHandlers } from '~/lib/protocol-editing/handlers';
import { hostCallerFor } from '~/lib/protocol-editing/hostCaller';

export const maxDuration = 60;

const TAB_ID = /^[\w-]{8,64}$/;

// Fewer digits than the largest number that the database can compare it with.
const FENCE = /^\d{1,18}$/;

function fenceOf(request: Request): bigint {
  const fence = request.headers.get('x-fresco-editor-fence');
  return fence !== null && FENCE.test(fence) ? BigInt(fence) : NO_LEASE;
}

const UNAUTHORIZED = Layer.succeed(HostSession)(
  HostSession.of(() => Effect.fail(new HostUnauthorized())),
);

/** What to send to analytics once the answer has been sent. */
const unsent: Parameters<typeof captureEvent>[] = [];

/** One for the whole server, so that it limits the reports of every request. */
const reportFailure = createCallFailureReporter({
  capture: (event, failure) => unsent.push([event, failure]),
});

async function sendReports() {
  const reports = unsent.splice(0);
  if (reports.length === 0) return;
  await Promise.all(reports.map((report) => captureEvent(...report)));
  await flushPostHog();
}

/**
 * Who is calling, decided before the call reaches the RPC server. It is not
 * passed on as a header: Effect joins the headers inside the RPC message onto
 * those of the HTTP request, so a caller could add to it.
 */
async function sessionFor(request: Request): Promise<Layer.Layer<HostSession>> {
  const tabId = request.headers.get('x-fresco-editor-tab');
  const session = await getAdmittedSession();
  if (!session || tabId === null || !TAB_ID.test(tabId)) return UNAUTHORIZED;
  return fixedHostSession(
    hostCallerFor({ user: session.user }, tabId),
    reportFailure,
  );
}

export async function POST(request: Request) {
  const services = Layer.mergeAll(
    protocolHandlers().pipe(
      Layer.provide(Layer.succeed(RequestFence)(fenceOf(request))),
    ),
    await sessionFor(request),
    RpcSerialization.layerNdjson,
  );
  const scope = Scope.makeUnsafe();
  // The answer is still being sent when this function returns.
  after(async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    await sendReports();
  });
  const handler = await Effect.runPromise(
    Effect.gen(function* () {
      const context = yield* Layer.build(services);
      const app = yield* RpcServer.toHttpEffect(FrescoRpcGroup, {
        disableFatalDefects: true,
      }).pipe(Effect.provideContext(context));
      return HttpEffect.toWebHandler(app);
    }).pipe(Effect.provideService(Scope.Scope, scope)),
  );
  return handler(request);
}
