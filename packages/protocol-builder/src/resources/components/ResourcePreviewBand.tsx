import { Redacted } from 'effect';

import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceDescriptor } from '../types.ts';
import ResourcePictureFrame, {
  type ResourcePictureShape,
} from './ResourcePictureFrame.tsx';
import ResourcePreview from './ResourcePreview.tsx';

export type ResourcePreviewBandProps = Readonly<{
  descriptor: ResourceDescriptor;
  shape?: ResourcePictureShape;
  presentational?: boolean;
}>;

/**
 * A resource's own picture, in the frame that every resource is drawn in.
 * Audio is a control, not a picture, so it shows the mark for its type.
 */
export default function ResourcePreviewBand({
  descriptor,
  shape = 'thumbnail',
  presentational = false,
}: ResourcePreviewBandProps) {
  if (descriptor.kind !== 'image' && descriptor.kind !== 'video') {
    return <ResourcePictureFrame kind={descriptor.kind} shape={shape} />;
  }

  return (
    <ResourcePictureFrame kind={descriptor.kind} shape={shape}>
      <ResourcePreview
        resourceId={descriptor.id}
        kind={descriptor.kind}
        name={Redacted.value(descriptor.name)}
        presentational={presentational}
        className={cx(
          'col-start-1 row-start-1 w-full object-contain object-center',
          {
            'size-full': shape === 'canvas',
            'max-h-40': shape === 'thumbnail',
            'size-14': shape === 'tile',
          },
        )}
      />
    </ResourcePictureFrame>
  );
}
