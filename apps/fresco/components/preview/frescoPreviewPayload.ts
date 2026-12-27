import {
  isPreviewMessage,
  type PreviewPayload,
} from '@codaco/protocol-builder/preview/messages';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

/** Has no files and no values of API keys: the window reads them itself. */
export type FrescoPreviewPayload = PreviewPayload &
  Readonly<{
    lineageId: string;
    source: SourceId;
    /** The number of the version, or the one that the draft will get. */
    version: number;
  }>;

export const isFrescoPreviewPayload = (
  value: unknown,
): value is FrescoPreviewPayload =>
  isPreviewMessage(value) &&
  value.type === 'preview:payload' &&
  'lineageId' in value &&
  'source' in value &&
  'version' in value;
