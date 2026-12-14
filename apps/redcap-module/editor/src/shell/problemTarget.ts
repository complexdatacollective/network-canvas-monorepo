import { formatObjectPath } from '@codaco/fresco-ui/form/utils/objectPath';

export type ProblemTarget =
  | Readonly<{
      kind: 'stage';
      stageId: string;
      fieldNames: readonly string[];
      objectId?: string;
    }>
  | Readonly<{
      kind: 'section';
      section: 'settings' | 'codebook' | 'resources';
    }>
  | Readonly<{ kind: 'outline' }>;

export function locateProblem(
  path: readonly (string | number)[],
  stages: readonly Readonly<{ id: string }>[],
  objectId?: string,
): ProblemTarget {
  const [section, index, ...within] = path;
  if (section === 'stages') {
    const stage = typeof index === 'number' ? stages[index] : undefined;
    if (stage === undefined) return { kind: 'outline' };
    return {
      kind: 'stage',
      stageId: stage.id,
      fieldNames: within
        .map((_, length) => formatObjectPath(within.slice(0, length + 1)))
        .toReversed(),
      ...(objectId === undefined || objectId === stage.id ? {} : { objectId }),
    };
  }
  if (section === 'codebook') return { kind: 'section', section: 'codebook' };
  if (section === 'assetManifest') {
    return { kind: 'section', section: 'resources' };
  }
  if (section === undefined) return { kind: 'outline' };
  return { kind: 'section', section: 'settings' };
}
