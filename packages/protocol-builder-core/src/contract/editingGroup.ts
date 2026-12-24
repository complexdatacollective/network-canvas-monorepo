import { Schema } from 'effect';
import * as Rpc from 'effect/rpc/Rpc';
import * as RpcGroup from 'effect/rpc/RpcGroup';

import {
  ApplyInputSchema,
  ApplyResultSchema,
  HistoryInputSchema,
  HistoryResultSchema,
  HistoryStateSchema,
} from './editingSchemas.ts';
import {
  InvalidShape,
  NotEditing,
  OperationRefused,
  PromotionFailed,
  ProtocolNotFound,
  SectionsLocked,
} from './errors.ts';
import { ProtocolScopedInputSchema } from './schemas.ts';
import { HostSession } from './session.ts';

const HistoryError = Schema.Union([
  ProtocolNotFound,
  SectionsLocked,
  NotEditing,
]);

/**
 * Changes to a whole protocol, for a host that is reached over a network. A
 * host that edits in the same process, such as Architect, applies the same
 * operations itself and does not serve this group.
 *
 * Every write is made once for its `requestId`. A repeated request gets the
 * answer of the first one.
 */
export class ProtocolEditingGroup extends RpcGroup.make(
  /**
   * Applies one operation as one revision, whatever number of sections it
   * changes. `InvalidShape` refuses an operation that would make a section
   * malformed, or would add a fault to a section that is malformed already,
   * and `PromotionFailed` a `commitResources` that names a resource which the
   * edit did not stage.
   */
  Rpc.make('Apply', {
    payload: ApplyInputSchema,
    success: ApplyResultSchema,
    error: Schema.Union([
      ProtocolNotFound,
      SectionsLocked,
      OperationRefused,
      NotEditing,
      InvalidShape,
      PromotionFailed,
    ]),
  }),

  /** Reverses the caller's last write, whichever procedure made it. */
  Rpc.make('Undo', {
    payload: HistoryInputSchema,
    success: HistoryResultSchema,
    error: HistoryError,
  }),

  Rpc.make('Redo', {
    payload: HistoryInputSchema,
    success: HistoryResultSchema,
    error: HistoryError,
  }),

  Rpc.make('GetHistory', {
    payload: ProtocolScopedInputSchema,
    success: HistoryStateSchema,
    error: ProtocolNotFound,
  }),
).middleware(HostSession) {}
