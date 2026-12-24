import {
  type Carry,
  carryStageChange,
  type OpenStage,
} from '@codaco/protocol-builder/stagePage/openStageChange';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/**
 * The stage an editor has open, for a writer outside the editor (the protocol
 * review's Fix for me and Undo). One editor is open at a time — it is a route
 * — so one entry, not a registry.
 */
let open: OpenStage | null = null;

/** Said by the stage editor while it has `stageId` open; returns how to unsay it. */
export function registerOpenStage(stageId: string, carry: Carry): () => void {
  const entry: OpenStage = { stageId, carry };
  open = entry;
  return () => {
    if (open === entry) open = null;
  };
}

/** The stage an editor has open, if any (a stage being created is not). */
export const openStageId = (): string | null => open?.stageId ?? null;

/** Carries a change to the protocol into the open stage (`carryStageChange`). */
export function carryIntoOpenStage(
  before: CurrentProtocol,
  after: CurrentProtocol,
): void {
  if (open !== null) carryStageChange(open, before, after);
}
