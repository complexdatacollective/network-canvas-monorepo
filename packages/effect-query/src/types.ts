import type {
  InfiniteData,
  QueryKey,
  UseInfiniteQueryOptions,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import type { Cause } from 'effect';
import type { Rpc, RpcClientError } from 'effect/rpc';

type RpcFor<Rpcs extends Rpc.Any, Tag extends Rpcs['_tag']> = Rpc.ExtractTag<
  Rpcs,
  Tag
>;

export type PayloadOf<
  Rpcs extends Rpc.Any,
  Tag extends Rpcs['_tag'],
> = Rpc.PayloadConstructor<RpcFor<Rpcs, Tag>>;

export type SuccessOf<
  Rpcs extends Rpc.Any,
  Tag extends Rpcs['_tag'],
> = Rpc.Success<RpcFor<Rpcs, Tag>>;

export type ChunkOf<
  Rpcs extends Rpc.Any,
  Tag extends Rpcs['_tag'],
> = Rpc.SuccessChunk<RpcFor<Rpcs, Tag>>;

export type ErrorOf<Rpcs extends Rpc.Any, Tag extends Rpcs['_tag']> =
  | Rpc.Error<RpcFor<Rpcs, Tag>>
  | RpcClientError.RpcClientError;

/** A call that failed. The cause tells a declared error from a defect. */
export type RpcFailure<Rpcs extends Rpc.Any> = {
  readonly tag: Rpcs['_tag'];
  readonly cause: Cause.Cause<unknown>;
  readonly durationMs: number;
};

export type StreamState<E> = {
  readonly status: 'idle' | 'streaming' | 'done' | 'failed';
  readonly error: E | undefined;
};

export type RpcQueryOptions = {
  readonly enabled?: boolean;
  readonly staleTime?: number;
};

export type RpcInfiniteQueryOptions<Page, Cursor> = RpcQueryOptions & {
  readonly getNextCursor: (page: Page) => Cursor | undefined;
};

export type RpcAdapter<Rpcs extends Rpc.Any> = {
  readonly rpcKey: <Tag extends Rpcs['_tag']>(
    tag: Tag,
    payload?: PayloadOf<Rpcs, Tag>,
  ) => QueryKey;

  readonly rpcCall: <Tag extends Rpcs['_tag']>(
    tag: Tag,
    payload: PayloadOf<Rpcs, Tag>,
    signal?: AbortSignal,
  ) => Promise<SuccessOf<Rpcs, Tag>>;

  readonly rpcQuery: <Tag extends Rpcs['_tag']>(
    tag: Tag,
    payload: PayloadOf<Rpcs, Tag>,
    options?: RpcQueryOptions,
  ) => UseQueryOptions<
    SuccessOf<Rpcs, Tag>,
    ErrorOf<Rpcs, Tag>,
    SuccessOf<Rpcs, Tag>
  >;

  readonly rpcInfiniteQuery: <Tag extends Rpcs['_tag'], Cursor>(
    tag: Tag,
    payload: Omit<PayloadOf<Rpcs, Tag>, 'cursor'>,
    options: RpcInfiniteQueryOptions<SuccessOf<Rpcs, Tag>, Cursor>,
  ) => UseInfiniteQueryOptions<
    SuccessOf<Rpcs, Tag>,
    ErrorOf<Rpcs, Tag>,
    InfiniteData<SuccessOf<Rpcs, Tag>, Cursor | undefined>,
    QueryKey,
    Cursor | undefined
  >;

  readonly rpcMutation: <Tag extends Rpcs['_tag']>(
    tag: Tag,
  ) => UseMutationOptions<
    SuccessOf<Rpcs, Tag>,
    ErrorOf<Rpcs, Tag>,
    PayloadOf<Rpcs, Tag>
  >;

  readonly rpcStream: <Tag extends Rpcs['_tag']>(
    tag: Tag,
    payload: PayloadOf<Rpcs, Tag>,
    onChunk: (chunk: ChunkOf<Rpcs, Tag>) => void,
    signal?: AbortSignal,
  ) => Promise<void>;

  readonly useRpcStream: <Tag extends Rpcs['_tag']>(
    tag: Tag,
    payload: PayloadOf<Rpcs, Tag>,
    onChunk: (chunk: ChunkOf<Rpcs, Tag>) => void,
    options?: { readonly enabled?: boolean },
  ) => StreamState<ErrorOf<Rpcs, Tag>>;
};
