import type { ReactNode } from 'react';

import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceKind } from '../types.ts';
import {
  RESOURCE_KIND_FIELD_COLORS,
  RESOURCE_KIND_ICONS,
} from './resourceKinds.ts';

export type ResourcePictureFrameProps = Readonly<{
  kind: ResourceKind;
  /**
   * `card` is as wide as its container, `row` is the thumbnail at the start of
   * a row, and `tile` is the picture of a compact list of images.
   */
  shape?: 'card' | 'row' | 'tile';
  /**
   * The picture or video, which must fill the frame (`absolute inset-0
   * size-full object-contain`). Leave it out for a resource that has none.
   */
  children?: ReactNode;
}>;

// The mark stands under the picture, so a lapsed or loading picture leaves it
// showing. The group is named, because an unnamed one would also be matched by
// any ancestor's group that contains a picture.
export default function ResourcePictureFrame({
  kind,
  shape = 'card',
  children,
}: ResourcePictureFrameProps) {
  const Icon = RESOURCE_KIND_ICONS[kind];

  const content = (
    <>
      <Icon
        aria-hidden="true"
        className={cx(
          'opacity-80 group-has-[img]/picture:hidden group-has-[video]/picture:hidden',
          shape === 'card' ? 'size-16' : 'size-7',
        )}
      />
      {children}
    </>
  );
  const className = cx(
    'group/picture relative grid shrink-0 place-items-center overflow-hidden rounded-sm',
    {
      'aspect-4/3 w-full': shape === 'card',
      'h-13 w-18': shape === 'row',
      'h-21 w-full': shape === 'tile',
    },
  );

  // On the interview's ground, so transparency reads as a participant sees it.
  return children !== undefined ? (
    <ThemedRegion theme="interview" className={className}>
      {content}
    </ThemedRegion>
  ) : (
    <div className={cx(className, RESOURCE_KIND_FIELD_COLORS[kind])}>
      {content}
    </div>
  );
}
