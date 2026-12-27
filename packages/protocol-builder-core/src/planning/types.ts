import type { SectionHolderSchema } from '../contract/schemas.ts';
import type { SectionDoc } from '../sections/apply.ts';
import type { SectionReference } from '../sections/references.ts';
import type { ProtocolSectionId } from '../sections/taxonomy.ts';
import type { SectionIssue } from '../sections/validation.ts';

/** A section's new document, or `undefined` for a section that is removed. */
export type SectionWrite = readonly [ProtocolSectionId, SectionDoc | undefined];

export type SectionHolder = typeof SectionHolderSchema.Type;

/**
 * What the caller of a plan may write. A host with one lock for each section
 * answers from its locks. A host that gives one editor the whole protocol
 * answers that nothing is blocked and that the caller holds every section,
 * and checks its lease when it makes the writes.
 */
export type WriteAccess = Readonly<{
  callerHolds: (id: ProtocolSectionId) => boolean;
  /**
   * The sections of `ids` that this write may not change. `owned` names those
   * that the caller changes under its own lock. Any other section must be
   * free, even of the caller's own lock: another editor in the same tab would
   * submit its draft over the change.
   */
  blockedBy: (
    ids: readonly ProtocolSectionId[],
    owned: ReadonlySet<ProtocolSectionId>,
  ) => SectionHolder[];
}>;

/** The protocol that a change is planned against. A plan never changes it. */
export type PlanContext = Readonly<{
  documents: Readonly<Record<string, SectionDoc>>;
  access: WriteAccess;
}>;

/** What to write, in the order in which a host reports it, as one revision. */
export type PlannedWrites = Readonly<{
  status: 'ok';
  writes: readonly SectionWrite[];
}>;

export type Blocked = Readonly<{
  status: 'blocked';
  blocked: SectionHolder[];
}>;

export type NotFound = Readonly<{
  status: 'notFound';
  sectionId: ProtocolSectionId;
}>;

export type Referenced = Readonly<{
  status: 'referenced';
  remaining: SectionReference[];
}>;

export type InvalidSection = Readonly<{
  status: 'invalidShape';
  sectionId: ProtocolSectionId;
  issues: SectionIssue[];
}>;
