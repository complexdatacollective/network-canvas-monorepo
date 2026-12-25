const VERSION = 'version:';

/**
 * What a published version is called in a request about resources. The id of
 * its row is not enough: the first version has the same id as the draft.
 */
export const versionProtocolId = (versionId: string) =>
  `${VERSION}${versionId}`;

/** The version that a request is about, or null for the draft. */
export const versionIdIn = (protocolId: string): string | null =>
  protocolId.startsWith(VERSION) ? protocolId.slice(VERSION.length) : null;
