import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';

/**
 * Whether a draft contains nothing that is not published. Fresco keeps such a
 * draft, and shows it only to a person who opens the draft to edit it. Nothing
 * is lost, because the draft can be made again from its version.
 *
 * It does not matter whether that version is live. A draft without a version is
 * not published, and neither is one that was upgraded to the current schema.
 */
export const isSameAsPublished = ({
  sequence,
  cleanSequence,
  baseVersion,
}: Readonly<{
  sequence: bigint;
  cleanSequence: bigint;
  baseVersion: Readonly<{ schemaVersion: number }> | null;
}>): boolean =>
  baseVersion !== null &&
  sequence <= cleanSequence &&
  baseVersion.schemaVersion >= CURRENT_SCHEMA_VERSION;
