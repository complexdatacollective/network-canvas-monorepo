import type { SourceId, VersionSummary } from './viewModels';

/** The number of a version, or the one that the draft gets when published. */
export const versionOfSource = (
  source: SourceId,
  versions: readonly Pick<VersionSummary, 'versionNumber'>[],
): number =>
  source === 'draft'
    ? Math.max(0, ...versions.map(({ versionNumber }) => versionNumber)) + 1
    : Number(source.slice(1));

/** The version that a source names, or undefined for the draft. */
export const findVersion = <T extends Pick<VersionSummary, 'versionNumber'>>(
  versions: readonly T[],
  source: SourceId | undefined,
): T | undefined =>
  versions.find(({ versionNumber }) => source === `v${versionNumber}`);
