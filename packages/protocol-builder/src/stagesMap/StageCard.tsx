import { Funnel } from 'lucide-react';
import { type CSSProperties, createElement, memo, useId } from 'react';

import { useDragSource } from '@codaco/fresco-ui/dnd/useDragSource';
import {
  stageTypeColorStyle,
  stageTypeIcon,
} from '@codaco/fresco-ui/stages/stageTypes';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';

import StagePicture from '../interfaces/StagePicture.tsx';
import type { ItemHandlers } from './itemHandlers.ts';
import type { MapNode } from './layout.ts';
import type { MapStage } from './mapItems.ts';
import {
  type CardMetrics,
  FAR_LINE_HEIGHT,
  FILTER_ICON,
  kindClassName,
  nameClassName,
  wrapStyle,
} from './mapMetrics.ts';
import MoreButton from './MoreButton.tsx';
import type { MapText } from './useMapText.ts';

type Look = 'plain' | 'open' | 'lifted' | 'hidden';

const FilterIcon = ({
  label,
  hasTooltip,
}: Readonly<{ label: string; hasTooltip: boolean }>) => {
  const icon = (
    <span
      className={cx(
        'text-cerulean-blue flex w-fit items-center',
        hasTooltip && 'pointer-events-auto',
      )}
      style={{ height: FILTER_ICON }}
    >
      <Funnel aria-hidden className="size-4.5" fill="currentColor" />
    </span>
  );
  if (!hasTooltip) return icon;
  return (
    <Tooltip>
      <TooltipTrigger render={icon} />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
};

/**
 * A stage as the map shows it, without anything that it can do. It is only
 * hidden while the stage is moved: a press can begin on its filter icon, and a
 * press that began on an element that has gone would also move the map.
 */
export function StageFace({
  stage,
  metrics,
  text,
  look = 'plain',
}: Readonly<{
  stage: MapStage;
  metrics: CardMetrics;
  text: MapText;
  look?: Look;
}>) {
  const { height } = metrics.size(stage);
  const { color, contrast } = stageTypeColorStyle(stage.type);
  const name = text.nameOf(stage);
  const kindStyle: CSSProperties & { '--kind-color': string } = {
    '--kind-color': color,
    'width': metrics.widths.kind,
  };
  return (
    <span
      data-part="stage-card"
      className={cx(
        'bg-surface text-text outline-primary pointer-events-none relative block rounded-[16px] outline-offset-5 [content-visibility:auto] group-focus-visible/main:outline-3 group-data-far/map:outline-offset-8 group-data-far/map:group-focus-visible/main:outline-8 motion-safe:transition-shadow',
        look === 'hidden' && 'invisible',
        look === 'plain' || look === 'hidden'
          ? 'ring-text/15 group-hover/item:ring-text/45 shadow-sm ring-1 group-hover/item:shadow-lg group-hover/item:ring-2 group-data-far/map:group-hover/item:ring-6'
          : 'ring-primary ring-3 group-data-far/map:ring-8',
        look === 'open' && 'shadow-lg',
        look === 'lifted' && 'shadow-2xl',
      )}
      style={{ height }}
    >
      <span className="flex h-full group-data-far/map:hidden">
        <span
          data-part="stage-picture"
          className="block h-full shrink-0 overflow-hidden rounded-s-[16px]"
          style={{ width: metrics.pictureWidth(stage) }}
        >
          <StagePicture
            type={stage.type}
            settings={stage.picture}
            className="block size-full"
          />
        </span>
        <span
          className="ms-[16px] flex flex-col justify-center gap-1"
          style={{ width: metrics.widths.name }}
        >
          <span
            className={cx(
              kindClassName,
              'text-(--kind-color) dark:text-[oklch(from_var(--kind-color)_max(l,0.75)_c_h)]',
            )}
            style={kindStyle}
          >
            {text.kindOf(stage)}
          </span>
          <span
            data-part="stage-name"
            lang={text.lang}
            dir="auto"
            className={cx(nameClassName, 'text-match-parent')}
            style={wrapStyle}
          >
            {name}
          </span>
          {stage.hasFilter && (
            <FilterIcon label={text.hasFilter} hasTooltip={look !== 'lifted'} />
          )}
        </span>
      </span>
      <span
        className="hidden h-full items-center gap-4 rounded-[inherit] px-6 group-data-far/map:flex"
        style={{ backgroundColor: color, color: contrast }}
      >
        {createElement(stageTypeIcon(stage.type), {
          'aria-hidden': true,
          'className': 'size-14 shrink-0',
        })}
        <span
          lang={text.lang}
          dir="auto"
          className="font-heading text-match-parent min-w-0 flex-1 font-bold tracking-normal"
          style={{
            ...wrapStyle,
            fontSize: metrics.farNameSize(stage),
            lineHeight: FAR_LINE_HEIGHT,
          }}
        >
          {name}
        </span>
      </span>
    </span>
  );
}

type StageCardProps = Readonly<{
  node: MapNode;
  stage: MapStage;
  metrics: CardMetrics;
  text: MapText;
  isTabStop: boolean;
  isMenuOpen: boolean;
  /** The stage is being moved, so only its old place is drawn. */
  isMoving: boolean;
  handlers: ItemHandlers;
}>;

/**
 * A stage on the map. A click opens it, and dragging moves it. A finger moves
 * the map instead, and moves the stage through its menu.
 */
function StageCard({
  node,
  stage,
  metrics,
  text,
  isTabStop,
  isMenuOpen,
  isMoving,
  handlers,
}: StageCardProps) {
  const { id } = stage;
  const description = text.descriptionOf(stage);
  const descriptionId = useId();
  // The map moves the card itself, and has its own keys for a move.
  const {
    dragProps: { ref },
  } = useDragSource({
    id,
    sourceMoves: true,
    scrollAware: false,
    touch: false,
    disabled: handlers.drag === undefined,
    onDragMove: (event) => handlers.drag?.(id, event),
    onDragEnd: ({ cancelled }) => handlers.endDrag?.(id, cancelled),
  });
  return (
    <div
      data-map-key={id}
      data-map-grab={handlers.drag === undefined ? undefined : ''}
      className="group/item absolute z-2 hover:z-5"
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
      }}
    >
      <button
        ref={ref}
        type="button"
        data-map-main=""
        tabIndex={isTabStop ? 0 : -1}
        aria-label={text.labelOf(stage)}
        aria-describedby={description === null ? undefined : descriptionId}
        onClick={() => handlers.open(id)}
        className="group/main relative block size-full cursor-pointer text-start outline-none"
      >
        {isMoving && (
          <span className="border-text/45 outline-primary absolute inset-0 rounded-[16px] border-2 border-dashed outline-offset-5 group-focus-visible/main:outline-3" />
        )}
        <StageFace
          stage={stage}
          metrics={metrics}
          text={text}
          look={isMoving ? 'hidden' : isMenuOpen ? 'open' : 'plain'}
        />
      </button>
      {description !== null && (
        <span id={descriptionId} hidden>
          {description}
        </span>
      )}
      {!isMoving && (
        <span
          aria-hidden
          className="bg-text text-surface font-heading pointer-events-none absolute inset-s-full top-1/2 ms-[calc(10px/var(--map-scale,1))] hidden w-max max-w-64 origin-left -translate-y-1/2 scale-[calc(1/var(--map-scale,1))] rounded-xs px-2.5 py-1.5 text-sm leading-tight font-bold group-data-far/map:group-hover/item:block group-data-far/map:group-has-focus-visible/item:block rtl:origin-right"
        >
          <span lang={text.lang} dir="auto" className="text-match-parent block">
            {text.nameOf(stage)}
          </span>
        </span>
      )}
      {!isMoving && (
        <MoreButton
          ariaLabel={`More actions for “${text.nameOf(stage)}”`}
          isTabStop={isTabStop}
          isShown={isMenuOpen}
          onOpen={() => handlers.openMenu(id)}
          className="text-text hover:bg-text/10 inset-e-1.5 top-1.5"
        />
      )}
    </div>
  );
}

export default memo(StageCard);
