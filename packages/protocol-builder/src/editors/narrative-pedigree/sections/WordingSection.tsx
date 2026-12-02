import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { WordingRow, type WordingSetting } from '../../../form/WordingRow.tsx';
import StageWordingSection from '../../../sections/supplied-wording/StageWordingSection.tsx';
import {
  startingWording,
  useSuppliedStageWording,
} from '../../../sections/supplied-wording/suppliedStageWording.ts';
import { narrativePedigreeMessages as messages } from './narrativePedigreeMessages.ts';

const STAGE_TYPE = 'NarrativePedigree';

/**
 * The snapshot button, the condition picker and the snapshot titles. The
 * titles can show the stage's name, the condition's name and the name of the
 * person in focus, which the interview supplies as they are saved.
 */
const SETTINGS: readonly WordingSetting[] = [
  {
    path: 'saveSnapshot',
    label: messages.saveSnapshotButtonLabel,
    hint: messages.saveSnapshotHint,
  },
  {
    path: 'conditionText.selectCondition',
    label: messages.selectConditionLabel,
    hint: messages.selectConditionHint,
  },
  {
    path: 'conditionText.snapshotCondition',
    label: messages.snapshotConditionLabel,
    hint: messages.snapshotConditionHint,
  },
  {
    path: 'conditionText.snapshotInheritance',
    label: messages.snapshotInheritanceLabel,
    hint: messages.snapshotInheritanceHint,
  },
];

/**
 * The words a participant reads on the pedigree that this stage holds: the
 * snapshot button, the condition picker and the snapshot titles. Each starts
 * with Network Canvas's wording. The key and the focus button are the same on
 * every Narrative Pedigree stage, so the protocol holds them once (see
 * `SharedStageWording`).
 */
export default function WordingSection() {
  const { committedFields } = useStageEditorForm();
  const supplied = useSuppliedStageWording(STAGE_TYPE);

  return (
    <StageWordingSection
      stageType={STAGE_TYPE}
      paths={SETTINGS.map((setting) => setting.path)}
    >
      {supplied !== undefined &&
        SETTINGS.map((setting) => (
          <WordingRow
            key={setting.path}
            setting={setting}
            initialValue={startingWording(
              committedFields,
              setting.path,
              supplied,
            )}
          />
        ))}
    </StageWordingSection>
  );
}
