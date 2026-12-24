import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { SectionDoc } from '../sections/apply.ts';
import { assembleProtocolSections } from '../sections/protocolDocument.ts';

const isCurrentProtocol = (
  value: Record<string, unknown>,
): value is Record<string, unknown> & CurrentProtocol =>
  value.schemaVersion === 9;

/** The protocol that a host's sections make. A host stores no older schema. */
export function assembledCurrentProtocol(
  documents: Readonly<Record<string, SectionDoc>>,
): Record<string, unknown> & CurrentProtocol {
  const protocol = assembleProtocolSections(documents);
  if (!isCurrentProtocol(protocol)) {
    throw new Error('Only a protocol of the current schema can be edited');
  }
  return protocol;
}
