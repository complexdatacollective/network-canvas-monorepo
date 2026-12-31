import ProtocolInfoDialog from '~/components/Home/library/ProtocolInfoDialog';
import ProtocolsPanel from '~/components/Home/library/ProtocolsPanel';
import {
  type ProtocolLibraryActions,
  useProtocolRows,
} from '~/components/Home/library/useProtocolRows';
import { routeFocusTargetProps } from '~/components/RouteFocus';

const TITLE = 'Open a protocol';

/**
 * The saved protocols as the page “Open a protocol” of the start screen lists
 * them, under a title that names the list, without the rest of the page.
 */
const SavedProtocols = (actions: ProtocolLibraryActions) => {
  const { rows, status, readAgain, infoDialog } = useProtocolRows(actions);
  return (
    <>
      <h1 id="saved-protocols" {...routeFocusTargetProps}>
        {TITLE}
      </h1>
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
