import type { StageSection } from '../../editors/defineStageEditor.tsx';
import ColumnMappingSection from './ColumnMappingSection.tsx';

/**
 * Which attribute of the stage's node type stores each column of its data
 * file.
 */
export const columnMapping = (): StageSection => () => <ColumnMappingSection />;
