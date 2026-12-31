/*
 * REDCap build: replaces apps/architect's ReadOnlyBadge
 * (architect/vite.config.ts swaps the module). REDCap's status chip and the
 * save state follow the badge, on the protocol's card and in the bar.
 */
import ReadOnlyBadge from '~/components/ProjectNav/ReadOnlyBadge';

import RedcapStatus from './RedcapStatus';

export default function ProtocolStatus() {
  return (
    <>
      <ReadOnlyBadge />
      <RedcapStatus />
    </>
  );
}
