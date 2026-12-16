import { dataFileAssetIds } from '../utils/dataFileColumns.ts';

type Columns = readonly Readonly<{
  heading: string;
  inferredType: Readonly<{ type: 'text' }>;
}>[];

/**
 * The `dataFileColumns` dependency for a document whose data files a test
 * does not look at: every data file that a stage reads, as a file that a host
 * read and found no columns in, or the columns in `columns`, by asset id. The
 * 8→9 migration refuses a protocol whose data file it is not given, as a host
 * gives it the columns of every data file that it reads.
 */
export const readableDataFiles = (
  document: unknown,
  columns: Readonly<Record<string, Columns>> = {},
) => ({
  dataFileColumns: Object.fromEntries(
    dataFileAssetIds(document).map((id) => [id, columns[id] ?? []]),
  ),
});
