import type { StageSection } from '../../defineStageEditor.tsx';
import ComposerLayoutSection from './ComposerLayoutSection.tsx';

/** Where nodes are placed on the canvas, and how they are grouped. */
export const composerLayout = (): StageSection => () => (
  <ComposerLayoutSection />
);
