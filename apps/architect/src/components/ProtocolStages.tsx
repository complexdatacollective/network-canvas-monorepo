import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import {
  useEditorProtocol,
  useEditorReadOnly,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import StageChooserDialog from '@codaco/protocol-builder/stageChooser/StageChooserDialog';
import { mapItems } from '@codaco/protocol-builder/stagesMap/mapItems';
import NoStages from '@codaco/protocol-builder/stagesMap/NoStages';
import PageStagesMap from '@codaco/protocol-builder/stagesMap/PageStagesMap';
import { prefetchWalkthroughs } from '@codaco/protocol-builder/walkthrough/useWalkthrough';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { useRunOnce } from '~/hooks/useRunOnce';
import { placeToPath, skipLogicPath } from '~/protocolBuilder/editorPlaces';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { NAV_BAR_REACH_VARIABLE } from '~/utils/navHeight';

/** The seconds in which the card of the protocol appears above the stages. */
const CARD_ENTRANCE = 0.6;

const wholeProtocol = (protocol: CurrentProtocol) => protocol;

/** The stages of the open protocol, and the choice of a type for a new one. */
export default function ProtocolStages() {
  const protocol = useEditorProtocol(wholeProtocol);
  const readOnly = useEditorReadOnly();
  const [, setLocation] = useLocation();
  const isFirstMount = useRunOnce('stages-entrance');
  const [isChoosing, setIsChoosing] = useState(false);
  const [position, setPosition] = useState(0);
  const { stages } = protocol;

  // Each stage editor opened from here then has its walkthrough at hand.
  useEffect(() => {
    prefetchWalkthroughs(new Set(stages.map(({ type }) => type)));
  }, [stages]);

  // Another tab may take over the protocol while a type is being chosen.
  if (readOnly && isChoosing) setIsChoosing(false);

  const addStage = (at: number) => {
    setPosition(at);
    setIsChoosing(true);
  };

  return (
    <>
      {mapItems(protocol).length > 0 ? (
        <DndStoreProvider>
          <PageStagesMap
            protocol={protocol}
            coveredTop={`var(${NAV_BAR_REACH_VARIABLE})`}
            coveredBottom={`var(${ACTION_TOOLBAR_REACH_VARIABLE}, 0px)`}
            revealAfter={isFirstMount ? CARD_ENTRANCE : undefined}
            onAddStage={addStage}
            onOpenSkipLogic={(stageId) => setLocation(skipLogicPath(stageId))}
          />
        </DndStoreProvider>
      ) : (
        <NoStages onAdd={() => addStage(0)} />
      )}
      {/* Mounted while closed too: it has to know that the pointer has moved
          before it opens, or the first row pointed at is not highlighted. */}
      <StageChooserDialog
        open={isChoosing}
        onOpenChange={setIsChoosing}
        onChoose={(type) =>
          setLocation(placeToPath({ page: 'newStage', type, position }))
        }
      />
    </>
  );
}
