import type { StageSection } from '../../editors/defineStageEditor.tsx';
import NetworkFilterSection from './NetworkFilterSection.tsx';

/** Which part of the network this stage works on. */
export const networkFilter = (): StageSection => () => <NetworkFilterSection />;
