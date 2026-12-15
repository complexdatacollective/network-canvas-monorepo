import { defineMessages } from '@codaco/app-i18n/messages';
import type { AssetBlockSize } from '@codaco/shared-consts';

// The ids these messages had as the settings of an item in a page's list of
// blocks, before a page became one text: the words are the same, so their
// translations still stand.
export const messages = defineMessages({
  unusable: {
    id: 'protocolBuilder.contentBlock.previewUnusable',
    defaultMessage:
      'This block’s resource is not in this protocol, or is not something a page can show.',
    description:
      'Shown in the text of a page participants read, in place of an image, audio recording or video placed in that text, when it points at a file the protocol no longer holds, or at one a page cannot present — a roster of people, a map layer, a key.',
  },
  descriptionLabel: {
    id: 'protocolBuilder.contentBlock.descriptionLabel',
    defaultMessage: 'Description',
    description:
      'Label of the control, in the settings of an image, audio recording or video placed in the text of a page, holding the words that stand in for the file for a participant who cannot see or hear it.',
  },
  imageDescriptionHint: {
    id: 'protocolBuilder.contentBlock.imageDescriptionHint',
    defaultMessage:
      'This is read aloud to participants who use screen reader technology. Leave it blank if the image is decorative.',
    description:
      'Guidance under the description control of an image placed in the text of a page. Decorative means the picture adds nothing a participant would miss.',
  },
  audioDescriptionHint: {
    id: 'protocolBuilder.contentBlock.audioDescriptionHint',
    defaultMessage:
      'This is read aloud, in place of the file’s name, to participants who use screen reader technology.',
    description:
      'Guidance under the description control of an audio recording placed in the text of a page.',
  },
  videoDescriptionHint: {
    id: 'protocolBuilder.contentBlock.videoDescriptionHint',
    defaultMessage:
      'This is read aloud, in place of the file’s name, to participants who use screen reader technology.',
    description:
      'Guidance under the description control of a video placed in the text of a page.',
  },
  imageFileLabel: {
    id: 'protocolBuilder.assetBlock.imageFileLabel',
    defaultMessage: 'Image',
    description:
      'Label of the control, in the settings of an image placed in the text of a page, that shows which image file it is and lets another be chosen in its place.',
  },
  audioFileLabel: {
    id: 'protocolBuilder.assetBlock.audioFileLabel',
    defaultMessage: 'Audio',
    description:
      'Label of the control, in the settings of an audio recording placed in the text of a page, that shows which audio file it is and lets another be chosen in its place.',
  },
  videoFileLabel: {
    id: 'protocolBuilder.assetBlock.videoFileLabel',
    defaultMessage: 'Video',
    description:
      'Label of the control, in the settings of a video placed in the text of a page, that shows which video file it is and lets another be chosen in its place.',
  },
  sizeFull: {
    id: 'protocolBuilder.contentBlock.sizeFull',
    defaultMessage: 'Full width',
    description:
      'Choice offered for the size at which a picture or video on a page is drawn: as wide as the page, with no limit on its height.',
  },
  sizeSmall: {
    id: 'protocolBuilder.contentBlock.sizeSmall',
    defaultMessage: 'Small',
    description:
      'Choice offered for how tall a picture or video on a page is drawn.',
  },
  sizeMedium: {
    id: 'protocolBuilder.contentBlock.sizeMedium',
    defaultMessage: 'Medium',
    description:
      'Choice offered for how tall a picture or video on a page is drawn.',
  },
  sizeLarge: {
    id: 'protocolBuilder.contentBlock.sizeLarge',
    defaultMessage: 'Large',
    description:
      'Choice offered for how tall a picture or video on a page is drawn.',
  },
  autoplay: {
    id: 'protocolBuilder.assetBlock.autoplay',
    defaultMessage: 'Start playing automatically',
    description:
      'Label of a checkbox in the settings of an audio recording or video placed in the text of a page participants read. When ticked, the recording starts by itself as the participant reaches the page; when clear, the participant starts it.',
  },
  loop: {
    id: 'protocolBuilder.assetBlock.loop',
    defaultMessage: 'Repeat when it ends',
    description:
      'Label of a checkbox in the settings of an audio recording or video placed in the text of a page participants read. When ticked, the recording starts again from the beginning each time it finishes.',
  },
});

export const DESCRIPTION_HINTS = {
  image: messages.imageDescriptionHint,
  audio: messages.audioDescriptionHint,
  video: messages.videoDescriptionHint,
} as const;

export const FILE_LABELS = {
  image: messages.imageFileLabel,
  audio: messages.audioFileLabel,
  video: messages.videoFileLabel,
} as const;

/** The name of each size a picture can be drawn at: a block's, or its own. */
export const SIZE_LABELS = {
  full: messages.sizeFull,
  small: messages.sizeSmall,
  medium: messages.sizeMedium,
  large: messages.sizeLarge,
} as const satisfies Record<AssetBlockSize | 'full', unknown>;
