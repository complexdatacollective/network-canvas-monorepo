import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

/**
 * A skip-logic filter that the protocol schema accepts, whatever it asks.
 *
 * `{ join: 'AND', rules: [] }` is not accepted: a filter needs at least one
 * rule. Seeding writes straight to IndexedDB, so Architect opens an invalid
 * protocol, but it then stores no change to it. Every "nothing changed"
 * assertion would pass, whatever the app does.
 */
export const anyNodeOfFirstType = ({
  codebook,
}: Pick<CurrentProtocol, 'codebook'>) => {
  const [nodeType] = Object.keys(codebook.node ?? {});
  if (!nodeType) throw new Error('fixture has no node type to filter on');
  return {
    join: 'AND' as const,
    rules: [
      {
        type: 'node' as const,
        id: createProtocolObjectId(),
        options: { type: nodeType, operator: 'EXISTS' as const },
      },
    ],
  };
};
