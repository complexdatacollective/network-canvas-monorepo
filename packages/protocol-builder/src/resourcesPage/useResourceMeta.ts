import { useAppIntl } from '@codaco/app-i18n/react';
import { displayAssetManifestOf } from '@codaco/protocol-builder-core/derived/assets';

import { assetMetadataMessages } from '../display/assetMetadataMessages.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';

type ResourceMeta = Readonly<{
  name: string;
  type?: string;
  source?: string;
  /** The value of an API key, unless the host withholds it. */
  value?: string;
}>;

/** What the protocol says about a resource, named as its card names it. */
export const useResourceMeta = (id: string): ResourceMeta => {
  const intl = useAppIntl();
  const manifest = useEditorProtocol(displayAssetManifestOf);
  return Object.hasOwn(manifest, id) && manifest[id] !== undefined
    ? manifest[id]
    : { name: intl.formatMessage(assetMetadataMessages.interviewNetwork) };
};
