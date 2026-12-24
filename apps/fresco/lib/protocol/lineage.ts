import { type Prisma } from '~/lib/db/generated/client';

/**
 * A lineage is all the versions of one protocol, and its id is the id of the
 * first version. A row that was stored before versions existed has no lineage
 * id and no version number: it is version 1 of its own lineage.
 */
export const lineageIdOf = (row: { id: string; lineageId: string | null }) =>
  row.lineageId ?? row.id;

export const versionNumberOf = (row: { versionNumber: number | null }) =>
  row.versionNumber ?? 1;

export const lineageWhere = (lineageId: string): Prisma.ProtocolWhereInput => ({
  OR: [{ id: lineageId }, { lineageId }],
});
