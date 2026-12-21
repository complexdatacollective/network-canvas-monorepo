import { describe, expect, it } from 'vitest';

import {
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '@codaco/app-i18n/messages';

import { enIntl, esIntl, readMessage } from '../../testing/i18n.ts';
import { codebookRefusalMessage } from '../compoundFailureCopy.ts';

describe('the stages named by a refused edge type change', () => {
  const kinds = [
    'endpointRulesLeaveStageWithoutWork',
    'endpointRulesLeaveOneToManyTypesUnworkable',
  ] as const;

  it.each(kinds)(
    '%s quotes each stage in the language that the refusal is shown in',
    (kind) => {
      const refusal = codebookRefusalMessage({
        kind,
        stages: ['Ola 1', 'Ola 2'],
      });

      expect(readMessage(refusal, enIntl)).toContain('"Ola 1" and "Ola 2"');
      expect(readMessage(refusal, esIntl)).toContain('«Ola 1» y «Ola 2»');
    },
  );

  it.each(kinds)(
    '%s keeps the quotation marks outside a stage name in the other direction',
    (kind) => {
      const refusal = codebookRefusalMessage({
        kind,
        stages: ['أصدقاء!', 'Wave 2'],
      });

      expect(readMessage(refusal, enIntl)).toContain(
        `"${FSI}أصدقاء!${PDI}" and "Wave 2"`,
      );
    },
  );
});
