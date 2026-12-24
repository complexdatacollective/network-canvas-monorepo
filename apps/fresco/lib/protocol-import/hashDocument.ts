import { hashProtocol as hashLegacyProtocol } from 'fresco-schema-8/protocol-validation';

import {
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
  hashProtocol,
} from '@codaco/protocol-validation';
import type { LegacyProtocol } from '~/lib/schema-8/validateImportedProtocol';

/** A schema 8 protocol is hashed as Fresco 4 hashed it. */
export const hashDocument = (protocol: CurrentProtocol | LegacyProtocol) =>
  protocol.schemaVersion === CURRENT_SCHEMA_VERSION
    ? hashProtocol(protocol)
    : hashLegacyProtocol(protocol);
