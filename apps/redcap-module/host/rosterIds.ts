/*
 * Longitudinal prototype: a person brought forward from the previous wave
 * keeps the Network Canvas ID that they had in that wave.
 *
 * The runtime gives every roster row an ID made from the stage's node type
 * and a hash of the row and its position
 * (packages/interview/src/utils/loadExternalData.ts), so that one roster
 * used by two node types never gives two nodes the same ID. This build-time
 * patch keeps the row's own `_uid` instead, but only for a row of the
 * previous-wave roster (host/src/redcap/previousWave.ts), which names its
 * node type in PREVIOUS_WAVE_ROW, and only when the roster is read for that
 * node type. Every other roster row keeps the runtime's ID.
 *
 * The patch changes one line, at build time, so no tracked file elsewhere in
 * the monorepo changes. The build fails if that line has changed, or if the
 * bundle does not contain the file.
 */
import type { Plugin } from 'vite';

import { PREVIOUS_WAVE_ROW } from './src/redcap/previousWave.ts';

const TARGET = '/packages/interview/src/utils/loadExternalData.ts';

const FROM = 'const uuid = `${subjectType}_${hash({ node, index })}`;';

const TO = [
  `const previousWaveType = node[${JSON.stringify(PREVIOUS_WAVE_ROW)}];`,
  '    const supplied = node[entityPrimaryKeyProperty];',
  '    const uuid = previousWaveType === subjectType && typeof supplied === "string" && supplied !== ""',
  '      ? supplied',
  '      : `${subjectType}_${hash({ node, index })}`;',
].join('\n');

/** Whether `id` (a module ID, as Vite or Node gives it) is the patched file. */
export const isRosterIdsTarget = (id: string): boolean =>
  (id.replaceAll('\\', '/').split('?')[0] ?? '').endsWith(TARGET);

/** loadExternalData.ts's source with the patch applied. */
export function patchRosterIds(code: string): string {
  if (!code.includes(FROM))
    throw new Error(
      'nc-roster-ids: loadExternalData.ts changed; update the patch',
    );
  return code.replace(FROM, () => TO);
}

export function ncRosterIds(): Plugin {
  let patched = false;
  return {
    name: 'nc-roster-ids',
    enforce: 'pre',
    transform(code, id) {
      if (!isRosterIdsTarget(id)) return null;
      patched = true;
      return patchRosterIds(code);
    },
    generateBundle() {
      // A move or rename of loadExternalData.ts would otherwise drop the
      // patch without a word.
      if (!patched)
        this.error('nc-roster-ids: loadExternalData.ts was not bundled');
    },
  };
}
