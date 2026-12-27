import { Group } from 'lucide-react';
import { memo } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';

import type { MapNode } from './layout.ts';
import type { MapGroup } from './mapItems.ts';
import { type CardMetrics, kindClassName } from './mapMetrics.ts';
import type { MapText } from './useMapText.ts';

type StageGroupProps = Readonly<{
  node: MapNode;
  group: MapGroup;
  metrics: CardMetrics;
  text: MapText;
}>;

/** The box around the stages of a group, with the name of the group above them.
 * The stages are drawn on it. */
function StageGroup({ node, group, metrics, text }: StageGroupProps) {
  const { x, y, width, height } = node;
  return (
    <div
      data-map-group={group.id}
      className="bg-primary/6 ring-primary-ink/25 absolute z-0 rounded-[24px] ring-1"
      style={{ left: x, top: y, width, height }}
    >
      <div
        className="flex items-center gap-2 px-4"
        style={{ height: metrics.headingHeight }}
      >
        <Group
          aria-hidden
          className="text-primary-ink size-5 shrink-0 group-data-far/map:size-7"
        />
        <span
          lang={text.lang}
          dir="auto"
          className="font-heading text-match-parent truncate text-[16px] leading-5 font-bold tracking-normal group-data-far/map:hidden"
        >
          {group.label}
        </span>
        <span
          lang={text.lang}
          dir="auto"
          className="font-heading text-match-parent hidden truncate leading-tight font-bold tracking-normal group-data-far/map:block"
          style={{ fontSize: metrics.farHeadingSize(group, width) }}
        >
          {group.label}
        </span>
        <span
          className={cx(
            kindClassName,
            'whitespace-nowrap group-data-far/map:hidden',
          )}
        >
          {text.countOf(group)}
        </span>
      </div>
    </div>
  );
}

export default memo(StageGroup);
