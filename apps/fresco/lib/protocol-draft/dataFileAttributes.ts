import type {
  CurrentProtocol,
  MigrationResources,
  VersionedProtocol,
} from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';

/** The columns of a data file for which an upgrade creates attributes. */
export type DataFileAttributes = Readonly<{
  file: string;
  /** The name of the node type that gets the attributes. */
  type: string;
  columns: readonly string[];
}>;

const nameKey = (type: string, attribute: string) =>
  JSON.stringify([type, attribute].map(stripXmlIllegalCharacters));

/**
 * The columns of each data file that become attributes when a schema 8
 * protocol is migrated. `migrated` is the result, whose node types and
 * attributes can have other ids, so they are compared by name.
 */
export function dataFileAttributes(
  original: VersionedProtocol,
  migrated: CurrentProtocol,
  { dataFileColumns }: Pick<MigrationResources, 'dataFileColumns'>,
): DataFileAttributes[] {
  const existing = new Set(
    Object.values(original.codebook.node ?? {}).flatMap(({ name, variables }) =>
      Object.values<{ name: string }>(variables ?? {}).map((variable) =>
        nameKey(name, variable.name),
      ),
    ),
  );

  const found = new Map<
    string,
    { file: string; type: string; columns: Set<string> }
  >();
  for (const stage of migrated.stages) {
    if (stage.type !== 'NameGeneratorRoster' && !('panels' in stage)) continue;
    const [typeId] = stage.subject.types;
    const definition =
      typeId === undefined ? undefined : migrated.codebook.node?.[typeId];
    if (!definition) continue;
    const sources =
      stage.type === 'NameGeneratorRoster' ? [stage] : (stage.panels ?? []);

    for (const { dataSource, columnMapping = [] } of sources) {
      const read = dataFileColumns[dataSource];
      // A setting can name a column that the file does not have.
      const headings = new Set(
        read && !('failure' in read) ? read.map(({ heading }) => heading) : [],
      );
      for (const { column, variable } of columnMapping) {
        const attribute = definition.variables?.[variable];
        if (
          !attribute ||
          !headings.has(column) ||
          existing.has(nameKey(definition.name, attribute.name))
        ) {
          continue;
        }
        const key = JSON.stringify([dataSource, typeId]);
        const entry = found.get(key) ?? {
          file: migrated.assetManifest?.[dataSource]?.name ?? dataSource,
          type: definition.name,
          columns: new Set(),
        };
        entry.columns.add(column);
        found.set(key, entry);
      }
    }
  }
  return Array.from(found.values(), ({ columns, ...entry }) => ({
    ...entry,
    columns: [...columns],
  }));
}
