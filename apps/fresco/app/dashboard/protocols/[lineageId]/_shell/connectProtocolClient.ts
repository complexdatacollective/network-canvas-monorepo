import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

type ConnectionOptions = Readonly<{
  lineageId: string;
  source: SourceId;
  /** The change after which the client begins to follow the draft. */
  initialCursor: string;
}>;

/** The connection of one page to the server that stores the protocol. */
export const connectProtocolClient = ({
  lineageId,
}: ConnectionOptions): ProtocolEditingClient => {
  throw new Error(`There is no connection to the protocol ${lineageId} yet`);
};
