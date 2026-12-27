import StageLanguagesSection from '../../../stagePage/StageLanguagesSection.tsx';
import type { StageSection } from '../../defineStageEditor.tsx';

/** The protocol's languages, which the participant chooses between. */
export const stageLanguages = (): StageSection => () => (
  <StageLanguagesSection />
);
