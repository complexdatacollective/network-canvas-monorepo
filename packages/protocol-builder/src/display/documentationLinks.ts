import { COMMUNITY_FORUM_URL } from '@codaco/shared-consts';

import { DOCS_BASE_URL } from '../interfaces/documentation.ts';

export const documentationLinks = {
  home: DOCS_BASE_URL,
  communityForum: COMMUNITY_FORUM_URL,
  resources: `${DOCS_BASE_URL}/design-protocols/key-concepts/resources/`,
  supportedResourceTypes: `${DOCS_BASE_URL}/design-protocols/key-concepts/resources/#supported-resource-types`,
  protocolSchema: `${DOCS_BASE_URL}/get-started/advanced-topics/protocol-schema-information/`,
  savingAndBackingUp: `${DOCS_BASE_URL}/design-protocols/saving-and-backing-up/`,
  whichTranslationParticipantsSee: `${DOCS_BASE_URL}/design-protocols/tutorials/translating-your-protocol/#the-default-language-and-which-translation-participants-see`,
} as const;
