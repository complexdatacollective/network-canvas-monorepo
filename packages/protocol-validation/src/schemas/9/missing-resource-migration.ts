import { assetInManifest } from '../../localization/assetBlockDisplay.ts';
import {
  MigrationResourceError,
  type MigrationResourcePlace,
} from '../../migration/errors.ts';
import {
  isAssetHit,
  walkSchemaReferences,
} from '../../utils/schemaReferenceWalk.ts';
import { ProtocolSchemaV9 } from './schema.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A stage's name or a side panel's title, as a string or in the protocol's
 * default language (`defaultLocale`), trimmed; `''` when it has none.
 */
const nameIn = (value: unknown, defaultLocale: string): string => {
  const text = isRecord(value) ? value[defaultLocale] : value;
  return typeof text === 'string' ? text.trim() : '';
};

/**
 * Where the reference at `path` is: the stage whose index is its second
 * part, or a side panel of that stage. `undefined` for a reference outside
 * the stages.
 */
const placeOf = (
  protocol: Record<string, unknown>,
  path: readonly (string | number)[],
  defaultLocale: string,
): MigrationResourcePlace | undefined => {
  const [list, index, field, panelIndex] = path;
  if (list !== 'stages' || typeof index !== 'number') return undefined;
  const stage = Array.isArray(protocol.stages)
    ? protocol.stages[index]
    : undefined;
  if (!isRecord(stage)) return undefined;
  const stageName = nameIn(stage.label, defaultLocale);
  if (
    field === 'panels' &&
    typeof panelIndex === 'number' &&
    Array.isArray(stage.panels)
  ) {
    const panel = stage.panels[panelIndex];
    return {
      kind: 'panel',
      stage: stageName,
      panel: isRecord(panel) ? nameIn(panel.title, defaultLocale) : '',
    };
  }
  return { kind: 'stage', stage: stageName };
};

/**
 * Refuses the migration (`MigrationResourceError`) when a stage of the
 * migrated `protocol` uses a file that the protocol does not include: a
 * protocol that refers to a file that it does not have is not valid, so the
 * migration neither leaves the reference out nor lets the protocol fail its
 * check without saying which file is missing. The first such reference, in
 * the order of the stages, is named.
 *
 * Every place where a schema 9 protocol names a file is found from the
 * schema's `assetReference` tags (`walkSchemaReferences`), including the
 * files that an Information page shows as blocks. A schema 8 protocol named
 * files only on its stages, so only the stages are checked. A data file that
 * a stage reads was refused earlier, when its columns were mapped
 * (`mapDataFileColumns`).
 *
 * `defaultLocale` is the protocol's default language, in which a stage's name
 * and a side panel's title are read.
 */
export const refuseMissingResources = (
  protocol: Record<string, unknown>,
  defaultLocale: string,
) => {
  const manifest = isRecord(protocol.assetManifest)
    ? protocol.assetManifest
    : undefined;
  for (const hit of walkSchemaReferences(ProtocolSchemaV9, protocol)) {
    if (!isAssetHit(hit)) continue;
    if (assetInManifest(manifest, hit.assetId) !== undefined) continue;
    const place = placeOf(protocol, hit.path, defaultLocale);
    if (place === undefined) continue;
    throw new MigrationResourceError({
      kind: 'missing',
      file: hit.assetId,
      place,
    });
  }
};
