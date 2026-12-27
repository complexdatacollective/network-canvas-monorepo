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

/** What the functions below need to know of each version. */
export const LINEAGE_COLUMNS = {
  id: true,
  lineageId: true,
  versionNumber: true,
  liveSince: true,
  importedAt: true,
  name: true,
  ownName: true,
} satisfies Prisma.ProtocolSelect;

export const lineageWhere = (lineageId: string): Prisma.ProtocolWhereInput => ({
  OR: [{ id: lineageId }, { lineageId }],
});

/** The versions of several lineages. The id of a later version finds nothing. */
export const lineagesWhere = (
  lineageIds: string[],
): Prisma.ProtocolWhereInput => ({
  OR: [
    { lineageId: { in: lineageIds } },
    { lineageId: null, id: { in: lineageIds } },
  ],
});

/**
 * The name that screens show. In a row that was stored before versions existed,
 * `name` is the name of the imported file, and the exports keep it.
 */
export const displayNameOf = (row: { ownName: string | null; name: string }) =>
  row.ownName ?? row.name.replace(/\.netcanvas$/i, '');

/**
 * The versions of one lineage, the live one first. The order is the one that
 * `resolveLiveVersion` uses.
 */
const liveVersionFirst = <
  Version extends {
    liveSince: Date | null;
    importedAt: Date;
    versionNumber: number | null;
  },
>(
  versions: Version[],
) =>
  versions.toSorted(
    (a, b) =>
      (b.liveSince ?? b.importedAt).getTime() -
        (a.liveSince ?? a.importedAt).getTime() ||
      versionNumberOf(b) - versionNumberOf(a),
  );

/** One entry for each lineage: its id, its live version and all its versions. */
export const groupByLineage = <
  Version extends {
    id: string;
    lineageId: string | null;
    liveSince: Date | null;
    importedAt: Date;
    versionNumber: number | null;
  },
>(
  rows: Version[],
) => {
  const lineages = new Map<string, Version[]>();
  for (const row of rows) {
    const lineageId = lineageIdOf(row);
    lineages.set(lineageId, [...(lineages.get(lineageId) ?? []), row]);
  }

  return [...lineages].flatMap(([lineageId, group]) => {
    const [live] = liveVersionFirst(group);
    if (!live) return [];
    return [
      {
        lineageId,
        live,
        versions: group.toSorted(
          (a, b) => versionNumberOf(b) - versionNumberOf(a),
        ),
      },
    ];
  });
};
