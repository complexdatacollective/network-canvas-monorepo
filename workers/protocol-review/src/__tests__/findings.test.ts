import { describe, expect, it } from 'vitest';

import { normaliseFindings } from '@codaco/protocol-builder-core/review/findings';

import { modelFinding } from './helpers.ts';

const answerWith = (codebookEntity: unknown) =>
  JSON.stringify({
    findings: [{ ...modelFinding('A problem'), stageId: null, codebookEntity }],
  });

describe('the codebook entity of a finding', () => {
  it.each(['node', 'edge', 'ego', 'interview', null])(
    'can be %s',
    (codebookEntity) => {
      expect(normaliseFindings(answerWith(codebookEntity))).toMatchObject({
        ok: true,
        findings: [{ codebookEntity }],
      });
    },
  );

  it('cannot be anything else', () => {
    expect(normaliseFindings(answerWith('layout'))).toEqual({
      ok: false,
      reason: 'no_valid_findings',
    });
  });
});
