import { createElement, memo, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useDragSource } from '@codaco/fresco-ui/dnd/useDragSource';
import { StageBadge } from '@codaco/fresco-ui/stages/StageBadge';
import {
  stageTypeColorStyle,
  stageTypeIcon,
} from '@codaco/fresco-ui/stages/stageTypes';
import { cx } from '@codaco/fresco-ui/utils/cva';
import StageTypeImage from '@codaco/protocol-builder/interfaces/StageTypeImage';
import type { MapNode } from '~/lib/protocol-editing/map/layout';
import type { MapStage } from '~/lib/protocol-editing/map/mapItems';

import type { ItemHandlers } from './itemHandlers';
import {
  BADGE,
  type CardMetrics,
  FAR_LINE_HEIGHT,
  kindClassName,
  nameClassName,
  STRIP,
  wrapStyle,
} from './mapMetrics';
import MoreButton from './MoreButton';
import type { MapText } from './useMapText';

const messages = defineMessages({
  more: {
    id: 'fresco.StageCard.more',
    defaultMessage: 'More actions for “{stage}”',
    description:
      'Accessible name of the button on a stage of the map that opens a menu, for example to move or delete the stage. stage is the name of the stage.',
  },
});

type Look = 'plain' | 'open' | 'lifted';

/**
 * A stage as the map shows it, without anything that it can do. It takes no
 * pointer events: it goes away while the stage is moved, and a press that began
 * on an element that has gone would also move the map.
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
  return (
    <span
      className={cx(
        'bg-surface text-text outline-primary pointer-events-none relative block rounded-[16px] outline-offset-5 [content-visibility:auto] group-focus-visible/main:outline-3 group-data-far/map:outline-offset-8 group-data-far/map:group-focus-visible/main:outline-8 motion-safe:transition-shadow',
        look === 'plain'
          ? 'ring-text/15 group-hover/item:ring-text/45 shadow-sm ring-1 group-hover/item:shadow-lg group-hover/item:ring-2 group-data-far/map:group-hover/item:ring-6'
          : 'ring-primary ring-3 group-data-far/map:ring-8',
        look === 'open' && 'shadow-lg',
        look === 'lifted' && 'shadow-2xl',
      )}
      style={{ height }}
    >
      <span className="flex h-full group-data-far/map:hidden">
        <span
          className="block h-full shrink-0 overflow-hidden rounded-s-[16px]"
          style={{ width: metrics.pictureWidth(stage) }}
        >
          <StageTypeImage
            type={stage.type}
            ratio="4:3"
            sizes="20rem"
            loading="eager"
            alt=""
            className="block size-full object-contain"
          />
        </span>
        <span
          className="relative flex h-full shrink-0 items-center justify-center"
          style={{ width: STRIP }}
        >
          <span
            className={cx(
              'absolute inset-x-0 top-0 mx-auto w-[3px] bg-[color-mix(in_oklab,var(--text)_55%,var(--surface))]',
              // The path ends at a stage that ends the interview.
              stage.finish === undefined ? 'bottom-0' : 'bottom-1/2',
            )}
          />
          <span className="relative flex">
            <StageBadge type={stage.type} size={BADGE} />
          </span>
        </span>
        <span
          className="flex flex-col justify-center gap-1"
          style={{ width: metrics.widths.name }}
        >
          <span
            className={kindClassName}
            style={{ color, width: metrics.widths.kind }}
          >
            {text.kindOf(stage)}
          </span>
          <span
            lang={text.lang}
            dir="auto"
            className={cx(nameClassName, 'text-match-parent')}
            style={wrapStyle}
          >
            {name}
          </span>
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
  isReadOnly: boolean;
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
  isReadOnly,
  handlers,
}: StageCardProps) {
  const intl = useAppIntl();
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
    disabled: isReadOnly,
    onDragMove: (event) => handlers.drag(id, event),
    onDragEnd: ({ cancelled }) => handlers.endDrag(id, cancelled),
  });
  return (
    <div
      data-map-key={id}
      data-map-grab={isReadOnly ? undefined : ''}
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
        className="group/main block size-full cursor-pointer text-start outline-none"
      >
        {isMoving ? (
          <span className="border-text/45 outline-primary block size-full rounded-[16px] border-2 border-dashed outline-offset-5 group-focus-visible/main:outline-3" />
        ) : (
          <StageFace
            stage={stage}
            metrics={metrics}
            text={text}
            look={isMenuOpen ? 'open' : 'plain'}
          />
        )}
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
          label={intl.formatMessage(messages.more, {
            stage: text.nameOf(stage),
          })}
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
