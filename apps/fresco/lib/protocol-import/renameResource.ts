import { cloneDeepWith } from 'es-toolkit';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import { applyProtocolOperation } from '@codaco/protocol-builder-core/operations/applyProtocolOperation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { LegacyProtocol } from '~/lib/schema-8/validateImportedProtocol';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';

function withReferences(
  protocol: CurrentProtocol,
  resourceId: string,
  replacementId: string,
): CurrentProtocol {
  const applied = applyProtocolOperation(
    protocol,
    { type: 'replaceResource', resourceId, replacementId },
    { revision: '' },
  );
  if (applied.status === 'refused') throw new Error(applied.refusal.kind);
  // An operation leaves out the wording that Network Canvas supplies.
  return withInterfaceText(applied.protocol);
}

/** The protocol with the resource `from` and all its uses under the id `to`. */
export function renameResource<
  Protocol extends CurrentProtocol | LegacyProtocol,
>(protocol: Protocol, from: string, to: string) {
  const { [from]: resource, ...others } = protocol.assetManifest ?? {};
  if (!resource) return protocol;
  const renamed = { ...resource, id: to };
  if (protocol.schemaVersion === LEGACY_SCHEMA_VERSION) {
    // Schema 8 does not mark the settings that name a resource. All of them
    // are in the stages, and contain nothing but the id.
    return {
      ...protocol,
      stages: cloneDeepWith(protocol.stages, (value) =>
        value === from ? to : undefined,
      ),
      assetManifest: { ...others, [to]: renamed },
    };
  }
  return {
    ...withReferences(
      {
        ...protocol,
        assetManifest: { ...others, [from]: resource, [to]: renamed },
      },
      from,
      to,
    ),
    assetManifest: { ...others, [to]: renamed },
  };
}
