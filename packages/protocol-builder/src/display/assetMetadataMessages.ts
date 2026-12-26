import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

export const assetMetadataMessages = defineMessages({
  image: {
    id: 'protocolBuilder.assetMetadata.image',
    defaultMessage: 'Image',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  video: {
    id: 'protocolBuilder.assetMetadata.video',
    defaultMessage: 'Video',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  audio: {
    id: 'protocolBuilder.assetMetadata.audio',
    defaultMessage: 'Audio',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  network: {
    id: 'protocolBuilder.assetMetadata.network',
    defaultMessage: 'Network',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  apikey: {
    id: 'protocolBuilder.assetMetadata.apikey',
    defaultMessage: 'API key',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  geojson: {
    id: 'protocolBuilder.assetMetadata.geojson',
    defaultMessage: 'GeoJSON',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
  interviewNetwork: {
    id: 'protocolBuilder.assetMetadata.interviewNetwork',
    defaultMessage: 'Interview network',
    description:
      'Researcher-facing resource metadata label; resource names and stable file/type identifiers are kept unchanged.',
  },
});

export const resourceUseMessages = defineMessages({
  unused: {
    id: 'protocolBuilder.assetBrowser.unusedAssetsAlert.unused',
    defaultMessage:
      '{count, plural, one {# unused resource} other {# unused resources}}',
    description:
      'Title of the warning at the top of the resource library, and in the Issues panel of the toolbar, when some resources are not used by any stage. count is the number of unused resources (uploaded files or API keys).',
  },
});

/** Format a stable resource type while preserving unknown imported identifiers. */
export function formatAssetType(type: string | undefined, intl: IntlShape) {
  const descriptor = Object.entries(assetMetadataMessages).find(
    ([value]) => value === type,
  )?.[1];
  return descriptor ? intl.formatMessage(descriptor) : type;
}
