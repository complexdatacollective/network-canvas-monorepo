import ProtocolInfoDialog from '~/components/Home/library/ProtocolInfoDialog';
import ProtocolsPanel from '~/components/Home/library/ProtocolsPanel';
import {
  type ProtocolLibraryActions,
  useProtocolRows,
} from '~/components/Home/library/useProtocolRows';
import { routeFocusTargetProps } from '~/components/RouteFocus';

const TITLE = 'Start screen';
const LIST_NAME = 'Your protocols';

/** The saved protocols as the start screen lists them, without the rest of it. */
const SavedProtocols = (actions: ProtocolLibraryActions) => {
  const { rows, status, readAgain, infoDialog } = useProtocolRows(actions);
  return (
    <>
      <h1 {...routeFocusTargetProps}>{TITLE}</h1>
      <span id="saved-protocols">{LIST_NAME}</span>
      <ProtocolsPanel
        rows={rows}
        status={status}
        onReadAgain={readAgain}
        labelledBy="saved-protocols"
      />
      <ProtocolInfoDialog {...infoDialog} />
    </>
  );
};

export default SavedProtocols;
