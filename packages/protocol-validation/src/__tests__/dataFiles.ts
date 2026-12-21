import { dataFileAssetIds } from '../utils/dataFileColumns.ts';

type Columns = readonly Readonly<{
  heading: string;
  inferredType: Readonly<{ type: 'text' }>;
}>[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The resources that a host gives the migration of a document whose files a
 * test does not look at (`MigrationResources`): the file of every resource
 * that the document lists, as a host that has every file gives them, and
 * every data file that a stage reads, as a file that a host read and found no
 * columns in, or the columns in `columns`, by asset id. The 8→9 migration
 * refuses a protocol whose files it is not given, as a host gives it every
 * file that it has and the columns of every data file that it reads.
 */
export const readableDataFiles = (
  document: unknown,
  columns: Readonly<Record<string, Columns>> = {},
) => ({
  suppliedAssetIds: Object.keys(
    isRecord(document) && isRecord(document.assetManifest)
      ? document.assetManifest
      : {},
  ),
  dataFileColumns: Object.fromEntries(
    dataFileAssetIds(document).map((id) => [id, columns[id] ?? []]),
  ),
});
