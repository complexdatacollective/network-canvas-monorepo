import 'server-only';
import { type CurrentProtocol as LegacyProtocol } from 'fresco-schema-8/protocol-validation';
import { z } from 'zod';

import { type CurrentProtocol } from '@codaco/protocol-validation';

const assetInsertSchema = z.object({
  key: z.string().min(1),
  assetId: z.string().min(1),
  name: z.string(),
  type: z.string(),
  url: z.string(),
  size: z.number().int().nonnegative(),
  value: z.string().optional(),
});

export type AssetInsertType = z.infer<typeof assetInsertSchema>;

/**
 * Everything that `insertProtocol` is given. The protocol itself is only
 * looked at far enough to choose the schema that validates it.
 */
export const protocolInsertSchema = z.object({
  protocol: z.looseObject({ schemaVersion: z.number() }),
  protocolName: z.string().min(1),
  newAssets: z.array(assetInsertSchema),
  existingAssetIds: z.array(z.string().min(1)),
  originalFile: z.object({
    key: z.string().min(1),
    url: z.string(),
  }),
});

/**
 * What `insertProtocol` stores: a protocol at the current schema, or one the
 * researcher chose to keep at schema 8 when importing it.
 */
export type ProtocolInsert = Omit<
  z.infer<typeof protocolInsertSchema>,
  'protocol'
> & {
  protocol: CurrentProtocol | LegacyProtocol;
};
