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
  fileHint: {
    id: 'protocolBuilder.assetBlock.fileHint',
    defaultMessage:
      'The file shown here. Choosing another keeps the description and other settings.',
    description:
      'Guidance under the control that shows which file an image, audio recording or video placed in the text of a page is, and lets another be chosen in its place. "Here" is this place in the text. "The description and other settings" are this image, recording or video\'s own settings (its description, its size and, for a recording, its playback); they stay as they are when a different file is chosen.',
  },
  imageSizeHint: {
    id: 'protocolBuilder.assetBlock.imageSizeHint',
    defaultMessage:
      'To change the size of the image, drag the handle at its bottom corner.',
    description:
      'Guidance in the settings of an image placed in the text of a page. While the image is selected, a small round handle is drawn at one of its bottom corners; dragging it makes the image larger or smaller.',
  },
  videoSizeHint: {
    id: 'protocolBuilder.assetBlock.videoSizeHint',
    defaultMessage:
      'To change the size of the video, drag the handle at its bottom corner.',
    description:
      'Guidance in the settings of a video placed in the text of a page. While the video is selected, a small round handle is drawn at one of its bottom corners; dragging it makes the video larger or smaller.',
  },
  sizeFull: {
    id: 'protocolBuilder.contentBlock.sizeFull',
    defaultMessage: 'Full size',
    description:
      'Choice offered for how tall a picture or video on a page is drawn: however tall it naturally is, unconstrained.',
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
  removeImage: {
    id: 'protocolBuilder.assetBlock.removeImage',
    defaultMessage: 'Delete image',
    description:
      'Button at the end of the settings of an image placed in the text of a page. It takes the image out of the text; the file itself stays in the protocol.',
  },
  removeAudio: {
    id: 'protocolBuilder.assetBlock.removeAudio',
    defaultMessage: 'Delete audio',
    description:
      'Button at the end of the settings of an audio recording placed in the text of a page. It takes the recording out of the text; the file itself stays in the protocol.',
  },
  removeVideo: {
    id: 'protocolBuilder.assetBlock.removeVideo',
    defaultMessage: 'Delete video',
    description:
      'Button at the end of the settings of a video placed in the text of a page. It takes the video out of the text; the file itself stays in the protocol.',
  },
  remove: {
    id: 'protocolBuilder.assetBlock.remove',
    defaultMessage: 'Delete',
    description:
      'Button at the end of the settings of a block in the text of a page whose file is not in the protocol, or is not something a page can show. It takes the block out of the text.',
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

/**
 * How the size of a block is changed, for the kinds of file that are drawn
 * with a size. Audio has none.
 */
export const SIZE_HINTS = {
  image: messages.imageSizeHint,
  video: messages.videoSizeHint,
} as const;

/** The name of each size a picture can be drawn at: a block's, or its own. */
export const SIZE_LABELS = {
  full: messages.sizeFull,
  small: messages.sizeSmall,
  medium: messages.sizeMedium,
  large: messages.sizeLarge,
} as const satisfies Record<AssetBlockSize | 'full', unknown>;

/** The button that deletes a block, named for the kind of file it shows. */
export const REMOVE_LABELS = {
  image: messages.removeImage,
  audio: messages.removeAudio,
  video: messages.removeVideo,
} as const;
