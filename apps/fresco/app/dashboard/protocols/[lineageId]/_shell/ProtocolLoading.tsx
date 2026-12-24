import Spinner from '@codaco/fresco-ui/Spinner';

import ProtocolMain from './ProtocolMain';

/** In place of a protocol while it is being read. */
export default function ProtocolLoading() {
  return (
    <ProtocolMain className="flex items-center justify-center">
      <Spinner size="lg" />
    </ProtocolMain>
  );
}
