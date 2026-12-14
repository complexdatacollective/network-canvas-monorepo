import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { STAGE_TYPES } from '@codaco/protocol-builder/stage-types';
import type { StageType } from '@codaco/protocol-validation';

export default function StageTypePicker({
  onChoose,
}: Readonly<{ onChoose: (stageType: StageType) => void }>) {
  return (
    <>
      <Heading level="h2" tabIndex={-1} data-canvas-heading="">
        Add a stage
      </Heading>
      <Paragraph>
        Choose what the new stage does. It is added before the finish stage, and
        saved to REDCap when you save it.
      </Paragraph>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {STAGE_TYPES.map((stageType) => (
          <li key={stageType}>
            <button
              type="button"
              className="focusable bg-surface-1 w-full rounded px-3 py-2 text-start"
              data-stage-type={stageType}
              onClick={() => onChoose(stageType)}
            >
              {interfaceDisplayName(stageType) ?? stageType}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
