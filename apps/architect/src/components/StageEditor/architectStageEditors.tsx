import { defineStageEditor } from '@codaco/protocol-builder/editors/defineStageEditor';
import { languageChooserWording } from '@codaco/protocol-builder/editors/language-chooser/languageChooserWording';
import { ProtocolLanguages } from '@codaco/protocol-builder/languages/ProtocolLanguages';
import { interviewerGuidance } from '@codaco/protocol-builder/sections/interviewer-guidance/interviewerGuidance';
import { skipLogic } from '@codaco/protocol-builder/sections/skip-logic/skipLogic';
import StageLanguagesSection from '@codaco/protocol-builder/stagePage/StageLanguagesSection';

/**
 * Architect's own stage editors, over the package's.
 *
 * The language chooser lists the protocol's languages, and Architect is where
 * they are changed, so its list is the Languages page's own list rather than
 * the package's read-only one.
 */
export const architectStageEditors = defineStageEditor('LanguageChooser', [
  languageChooserWording(),
  () => (
    <StageLanguagesSection
      renderLanguages={(draft) => <ProtocolLanguages draft={draft} />}
    />
  ),
  skipLogic(),
  interviewerGuidance(),
]);
