import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';

// Until a host asks the researcher for a language, a new protocol declares
// English, as a protocol migrated from schema 8 does.
const ENGLISH: CurrentProtocol['localization'] = {
  defaultLocale: 'en',
  locales: ['en'],
};

/**
 * The protocol an authoring host starts a researcher with. Every interview has
 * to end at a finish stage, so it holds the one Network Canvas supplies, with
 * the closing text in each of its languages that has it, and the stages a
 * researcher adds go in front of it. It holds none of the interview's shared
 * words: the interview shows Network Canvas's wording for a protocol that
 * does not contain any.
 *
 * The name is used without the characters that XML cannot store, which
 * schema 9 refuses in a protocol's name: they are invisible, so a host passes
 * the name as the researcher typed or pasted it.
 */
export function createEmptyProtocol({
  name,
  description,
  localization = ENGLISH,
  nameLocale,
}: {
  name: string;
  description?: string;
  localization?: CurrentProtocol['localization'];
  /**
   * The language of the researcher's interface, which the finish stage is
   * named in where Network Canvas has wording in it; otherwise it is named in
   * the protocol's default language.
   */
  nameLocale?: string;
}): CurrentProtocol {
  return {
    name: stripXmlIllegalCharacters(name),
    ...(description === undefined ? {} : { description }),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    localization,
    stages: [
      createDefaultFinishSessionStage({
        id: createProtocolObjectId(),
        localization,
        nameLocale,
      }),
    ],
    codebook: { node: {}, edge: {}, ego: {} },
    assetManifest: {},
  };
}
