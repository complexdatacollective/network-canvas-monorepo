import type { ProtocolSectionId } from '../sections/taxonomy.ts';
import type {
  Blocked,
  PlanContext,
  PlannedWrites,
  SectionWrite,
} from './types.ts';

export const NOTHING_OWNED: ReadonlySet<ProtocolSectionId> =
  new Set<ProtocolSectionId>();

/** `writes`, unless the caller may not change one of their sections now. */
export function unlessBlocked(
  access: PlanContext['access'],
  writes: readonly SectionWrite[],
  owned: ReadonlySet<ProtocolSectionId> = NOTHING_OWNED,
): PlannedWrites | Blocked {
  const blocked = access.blockedBy(
    writes.map(([id]) => id),
    owned,
  );
  return blocked.length > 0
    ? { status: 'blocked', blocked }
    : { status: 'ok', writes };
}
