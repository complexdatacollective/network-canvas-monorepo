import { Redacted } from 'effect';

import type { ResourceDescriptor } from '../types.ts';
import ResourcePictureFrame from './ResourcePictureFrame.tsx';
import ResourcePreview from './ResourcePreview.tsx';

export type ResourceThumbnailProps = Readonly<{
  descriptor: ResourceDescriptor;
  shape: 'row' | 'tile';
}>;

/**
 * A resource's own picture, beside or above its name, which is what names it.
 * Audio is a control, not a picture, so it shows the mark for its type.
 */
export default function ResourceThumbnail({
  descriptor,
  shape,
}: ResourceThumbnailProps) {
  if (descriptor.kind !== 'image' && descriptor.kind !== 'video') {
    return <ResourcePictureFrame kind={descriptor.kind} shape={shape} />;
  }

  return (
    <ResourcePictureFrame kind={descriptor.kind} shape={shape}>
      <ResourcePreview
        resourceId={descriptor.id}
        kind={descriptor.kind}
        name={Redacted.value(descriptor.name)}
        presentational
        className="absolute inset-0 size-full object-contain"
      />
    </ResourcePictureFrame>
  );
}
