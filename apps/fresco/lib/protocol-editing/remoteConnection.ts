import { Context, Effect, Layer, ManagedRuntime } from 'effect';
import * as FetchHttpClient from 'effect/http/FetchHttpClient';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as RpcClient from 'effect/rpc/RpcClient';
import { RpcClientError } from 'effect/rpc/RpcClientError';
import type * as RpcGroup from 'effect/rpc/RpcGroup';
import * as RpcSerialization from 'effect/rpc/RpcSerialization';

import type { HostUnauthorized } from '@codaco/protocol-builder-core/contract/session';
import { createValue } from '@codaco/protocol-builder/host/createValue';

import { FrescoRpcGroup } from './frescoRpcGroup';

type Client = RpcClient.RpcClient.Flat<
  RpcGroup.Rpcs<typeof FrescoRpcGroup>,
  RpcClientError
>;

class RemoteClient extends Context.Service<RemoteClient, Client>()(
  '@codaco/fresco/protocol-editing/RemoteClient',
) {}

/** Longer than the server may take for an answer. */
const TIMEOUT = '70 seconds';

type ConnectionOptions = Readonly<{
  url: string;
  tabId: () => Promise<string>;
  /** The number of the lease that this tab has when it sends a request. */
  fence: () => bigint | null;
}>;

type NoAnswer = RpcClientError | HostUnauthorized;

/** What a procedure can answer, without the errors of the connection. */
export type Answer<A, E> = Effect.Effect<A, Exclude<E, NoAnswer>>;

export type RemoteCall<A, E> = (client: Client) => Effect.Effect<A, E>;

const hasTag = (error: unknown, tag: string) =>
  typeof error === 'object' &&
  error !== null &&
  '_tag' in error &&
  error._tag === tag;

/** Whether the server answered with an error that the procedure can have. */
const isAnswer = <E>(error: E): error is Exclude<E, NoAnswer> =>
  !hasTag(error, 'RpcClientError') && !hasTag(error, 'HostUnauthorized');

/**
 * Whether a call failed though the server could be reached and the person is
 * signed in.
 */
export const isDefect = (error: unknown) =>
  !hasTag(error, 'HostUnauthorized') &&
  !(
    error instanceof RpcClientError &&
    error.reason._tag === 'HttpError' &&
    error.reason.kind === 'TransportError'
  );

/** Every call that one page makes to `/api/protocol-editing/rpc`. */
export function connectRemote({ url, tabId, fence }: ConnectionOptions) {
  const signedOut = createValue(false);
  let calls = 0;
  let newestAnswered = 0;
  /** Ignores the answer to a call that began before the last one answered. */
  const setSignedOut = (call: number, next: boolean) => {
    if (call < newestAnswered) return;
    newestAnswered = call;
    if (signedOut.readable.getSnapshot() !== next) signedOut.set(next);
  };

  const protocol = RpcClient.layerProtocolHttp({
    url,
    transformClient: HttpClient.mapRequestEffect((request) =>
      Effect.map(Effect.promise(tabId), (tab) => {
        const lease = fence();
        return HttpClientRequest.setHeaders(
          // Effect adds a slash, for which Next.js redirects every call.
          HttpClientRequest.setUrl(request, url),
          {
            'x-fresco-editor-tab': tab,
            ...(lease !== null && { 'x-fresco-editor-fence': String(lease) }),
          },
        );
      }),
    ),
  }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]));
  const runtime = ManagedRuntime.make(
    Layer.effect(RemoteClient)(
      RpcClient.make(FrescoRpcGroup, { flatten: true }),
    ).pipe(Layer.provide(protocol)),
  );

  /**
   * Makes a call. A call that got no answer, or that a person who is signed out
   * made, ends in a defect: the contract of the shared editor has neither.
   */
  const ask = <A, E>(call: RemoteCall<A, E>): Answer<A, E> =>
    Effect.flatMap(runtime.contextEffect, (context) => {
      calls += 1;
      const number = calls;
      return Effect.flatMap(RemoteClient, call).pipe(
        Effect.timeoutOrElse({
          duration: TIMEOUT,
          orElse: () => Effect.die(new Error('The server did not answer')),
        }),
        Effect.tap(() => Effect.sync(() => setSignedOut(number, false))),
        Effect.catch((error) => {
          if (isAnswer(error)) {
            setSignedOut(number, false);
            return Effect.fail(error);
          }
          if (hasTag(error, 'HostUnauthorized')) setSignedOut(number, true);
          return Effect.die(error);
        }),
        Effect.provideContext(context),
      );
    });

  return {
    ask,
    /** The same, for code that is not written with Effect. */
    run: <A, E>(call: RemoteCall<A, E>): Promise<A> =>
      Effect.runPromise(ask(call)),
    /** Whether the last answer said that the person has to sign in again. */
    signedOut: signedOut.readable,
  };
}

export type RemoteConnection = ReturnType<typeof connectRemote>;
