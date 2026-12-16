import { defineMessages } from '@codaco/app-i18n/messages';

import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { WordingRow, type WordingSetting } from '../../../form/WordingRow.tsx';
import StageWordingSection from '../../../sections/supplied-wording/StageWordingSection.tsx';
import {
  startingWording,
  useSuppliedStageWording,
} from '../../../sections/supplied-wording/suppliedStageWording.ts';
import type { StageSection } from '../../defineStageEditor.tsx';

export const geospatialWordingMessages = defineMessages({
  outsideAreasLabel: {
    id: 'protocolBuilder.geospatialWording.outsideAreasLabel',
    defaultMessage: 'Outside selectable areas',
    description:
      'Label of the field holding the button that lets the participant choose a place outside the areas the map allows.',
  },
  outsideAreasHint: {
    id: 'protocolBuilder.geospatialWording.outsideAreasHint',
    defaultMessage:
      'The button that marks a place outside the areas the map allows.',
    description:
      'Guidance under the field holding the outside-areas button of a map.',
  },
});

const OUTSIDE_AREAS: WordingSetting = {
  path: 'outsideAreasLabel',
  label: geospatialWordingMessages.outsideAreasLabel,
  hint: geospatialWordingMessages.outsideAreasHint,
};

const PATHS = [OUTSIDE_AREAS.path];

/**
 * The words a map shows a participant that this stage holds: the button for a
 * place outside the map's areas. The notices every map shows alike (offline,
 * unavailable, a failed search) and its search's other words are the
 * protocol's interface text.
 */
export const geospatialWording = (): StageSection => () => (
  <GeospatialWordingSection />
);

function GeospatialWordingSection() {
  const { committedFields } = useStageEditorForm();
  const supplied = useSuppliedStageWording('Geospatial');

  return (
    <StageWordingSection stageType="Geospatial" paths={PATHS}>
      {supplied !== undefined && (
        <WordingRow
          setting={OUTSIDE_AREAS}
          initialValue={startingWording(
            committedFields,
            OUTSIDE_AREAS.path,
            supplied,
          )}
        />
      )}
    </StageWordingSection>
  );
}
