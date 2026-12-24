import { describe, expect, it } from 'vitest';

import { checkScreenReaderText } from '@codaco/app-i18n/catalog-guards';

import { packageSource, sourceFiles } from './packageSource.ts';

/**
 * Text only a screen reader reads stays English in every language, written in
 * the component rather than as a message (`@codaco/app-i18n`'s README, "Text
 * only a screen reader reads is not a message").
 */

/** Attributes whose text a sighted person also sees, so it is translated. */
const SHOWN_AS_WELL: Record<string, string> = {
  'languages/ProtocolLanguages.tsx: messages.editTranslations':
    'the same text is the button tooltip',
  'languages/ProtocolLanguages.tsx: messages.changeLanguage':
    'the same text is the button tooltip',
  'languages/table/TranslationTable.tsx: messages.search':
    'the same text is the search field placeholder',
  'preview/PreviewControls.tsx: previewControlMessages.preview':
    'the same text is the label of the button in the group',
  'preview/PreviewControls.tsx: previewControlMessages.previewSettings':
    'the same message is the tooltip of the settings button in Architect’s toolbar',
  'codebookPage/CodebookSidebar.tsx: messages.search':
    'the same text is the search field placeholder',
  'resources/components/ResourceBrowserDialog.tsx: messages.libraryTitle':
    'the same words are the visible title of the library section the region is named after',
  'review/ReviewProblemRating.tsx: control.name':
    'each rating icon button shows its name as a tooltip',
  'stageChooser/StageChooserDialog.tsx: messages.clearSearch':
    'the same text is the button title and tooltip',
  'walkthrough/StageWalkthrough.tsx: messages.collapse':
    'the same text is the button title and tooltip',
};

describe('text only a screen reader reads', () => {
  it('is looking at enough of the package to be worth trusting', () => {
    expect(sourceFiles().length).toBeGreaterThan(20);
  });

  it('is never a translated message', () => {
    expect(
      checkScreenReaderText(sourceFiles(), packageSource, SHOWN_AS_WELL),
    ).toEqual([]);
  });
});
