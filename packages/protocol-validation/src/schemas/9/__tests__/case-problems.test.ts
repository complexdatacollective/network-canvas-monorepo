import { describe, expect, it } from 'vitest';

import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { contextualArgument } from '../contextual-values.ts';
import { FORM_DOCUMENT_PROBLEMS } from '../form-document-validation.ts';

/**
 * Architect calls the parts of conditional text and of conditional sections
 * "cases", which are chosen by "rules", so the problems that it reports do too.
 */
describe('the problems with conditional text and conditional sections', () => {
  it('names a conditional section’s parts as cases that rules choose', () => {
    expect(CONTENT_DOCUMENT_PROBLEMS.unrecognisedLogic).toContain(
      'chooses its case by rules',
    );
    expect(CONTENT_DOCUMENT_PROBLEMS.inlineChoice).toContain(
      'chooses its case by rules',
    );
    expect(FORM_DOCUMENT_PROBLEMS.sectionReadsOtherVersionField).toContain(
      'in another case of a conditional section',
    );
  });

  it('asks for a case for each value of a contextual attribute', () => {
    expect(contextualArgument({ value: 'personIsParticipant' }, [])).toEqual(
      expect.objectContaining({
        unshowable:
          'It chooses which case of the wording is shown. Give the wording a case for each of its values.',
      }),
    );
  });

  it.each(
    Object.entries({
      ...CONTENT_DOCUMENT_PROBLEMS,
      ...FORM_DOCUMENT_PROBLEMS,
    }),
  )('never calls a case a version, nor rules conditions: %s', (_, problem) => {
    expect(problem).not.toMatch(/\bversions?\b|\bconditions?\b/iu);
  });
});
