import type { ReactNode } from 'react';

import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceKind } from '../types.ts';
import { RESOURCE_KIND_ICONS } from './resourceKinds.ts';

export type ResourcePictureShape = 'thumbnail' | 'canvas' | 'tile';

export type ResourcePictureFrameProps = Readonly<{
  kind: ResourceKind;
  /** `tile` is the small square of a compact list of images. */
  shape?: ResourcePictureShape;
  /**
   * The picture or video, placed in the first grid cell. Leave it out for a
   * resource that has none.
   */
  children?: ReactNode;
}>;

// Mark and picture share one grid cell, so a lapsed or loading picture leaves
// the mark showing. The group is named, because an unnamed one would also be
// matched by any ancestor's group that contains a picture.
export default function ResourcePictureFrame({
  kind,
  shape = 'thumbnail',
  children,
}: ResourcePictureFrameProps) {
  const Icon = RESOURCE_KIND_ICONS[kind];
  const hasPicture = children !== undefined;

  const content = (
    <>
      <Icon
        aria-hidden="true"
        className="col-start-1 row-start-1 size-14 opacity-60 group-has-[img]/picture:hidden group-has-[video]/picture:hidden"
      />
      {children}
    </>
  );
  const className = cx(
    'group/picture grid w-full shrink-0 place-items-center overflow-hidden',
    {
      'aspect-video rounded-t': shape === 'canvas',
      'min-h-40 rounded-t': shape === 'thumbnail',
      'h-21 rounded-sm p-2': shape === 'tile',
    },
  );

  // On the interview's ground, so transparency reads as a participant sees it.
  return hasPicture ? (
    <ThemedRegion theme="interview" className={className}>
      {content}
    </ThemedRegion>
  ) : (
    <div className={cx(className, 'bg-surface-2 text-surface-2-contrast')}>
      {content}
    </div>
  );
}
