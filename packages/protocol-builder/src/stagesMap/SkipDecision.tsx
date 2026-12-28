import { Split } from 'lucide-react';
import { memo, useId } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ItemHandlers } from './itemHandlers.ts';
import {
  linePath,
  type MapLabel,
  type MapNode,
  type MapPoint,
} from './layout.ts';
import { isOtherwise, type MapDecision } from './mapItems.ts';
import {
  type CardMetrics,
  FAR_LINE_HEIGHT,
  nameClassName,
  pathNameClassName,
  TIP,
  wrapStyle,
} from './mapMetrics.ts';
import MoreButton, { targetClassName } from './MoreButton.tsx';
import type { MapText } from './useMapText.ts';

const hexagon = (width: number, height: number) => {
  const middle = height / 2;
  const top: MapPoint = [width / 2, 0];
  // The outline begins in the middle of a side, so that every corner is round.
  return `${linePath(
    [
      top,
      [width - TIP, 0],
      [width, middle],
      [width - TIP, height],
      [TIP, height],
      [0, middle],
      [TIP, 0],
      top,
    ],
    9,
  )}Z`;
};

type SkipDecisionProps = Readonly<{
  node: MapNode;
  decision: MapDecision;
  metrics: CardMetrics;
  text: MapText;
  isTabStop: boolean;
  isMenuOpen: boolean;
  /** The stage of this skip logic is being moved. */
  isMoving: boolean;
  handlers: ItemHandlers;
}>;

/** A decision point, where the path divides. The skip logic of a stage is one
 * before the stage. */
function SkipDecision({
  node,
  decision,
  metrics,
  text,
  isTabStop,
  isMenuOpen,
  isMoving,
  handlers,
}: SkipDecisionProps) {
  const { id } = decision;
  const descriptionId = useId();
  const { width, height } = node;
  const outline = hexagon(width, height);
  const name =
    decision.guards === undefined ? (
      <span lang={text.lang} dir="auto" className="text-match-parent block">
        {decision.label}
      </span>
    ) : (
      text.nameOf(decision)
    );
  return (
    <div
      data-map-key={id}
      className="group/item absolute z-2 hover:z-5"
      style={{ left: node.x, top: node.y, width, height }}
    >
      <button
        type="button"
        data-map-main=""
        tabIndex={isTabStop ? 0 : -1}
        aria-label={text.labelOf(decision)}
        aria-describedby={descriptionId}
        onClick={() => handlers.open(id)}
        className="group/main text-accent-contrast relative block size-full cursor-pointer outline-none"
      >
        <svg
          aria-hidden
          width={width}
          height={height}
          fill="none"
          strokeLinejoin="round"
          className={cx(
            'absolute inset-0 overflow-visible',
            !isMoving && 'drop-shadow-sm group-hover/item:drop-shadow-lg',
          )}
        >
          <g className="opacity-0 group-focus-visible/main:opacity-100">
            <path
              d={outline}
              className="stroke-primary stroke-16 group-data-far/map:stroke-32"
            />
            <path
              d={outline}
              className="stroke-background stroke-10 group-data-far/map:stroke-16"
            />
          </g>
          {isMenuOpen && (
            <>
              <path
                d={outline}
                className="stroke-primary stroke-11 group-data-far/map:stroke-22"
              />
              <path d={outline} className="stroke-surface stroke-5" />
            </>
          )}
          <path
            d={outline}
            className={
              isMoving
                ? 'stroke-text/45 stroke-2 [stroke-dasharray:6_5]'
                : 'fill-accent group-hover/item:fill-[color-mix(in_oklab,var(--accent)_80%,var(--text))] [[data-theme=dark]_&]:group-hover/item:fill-[color-mix(in_oklab,var(--accent)_90%,var(--text))]'
            }
          />
        </svg>
        {!isMoving && (
          <>
            <span className="relative flex h-full items-center justify-center gap-3 group-data-far/map:hidden">
              <Split aria-hidden className="size-5 shrink-0 rotate-180" />
              <span
                className={nameClassName}
                style={{ ...wrapStyle, maxWidth: metrics.decisionNameWidth }}
              >
                {name}
              </span>
            </span>
            <span className="relative hidden h-full items-center justify-center gap-3 px-5 group-data-far/map:flex">
              <Split aria-hidden className="size-10 shrink-0 rotate-180" />
              <span
                className="font-heading min-w-0 font-bold tracking-normal"
                style={{
                  ...wrapStyle,
                  fontSize: metrics.farNameSize(decision),
                  lineHeight: FAR_LINE_HEIGHT,
                }}
              >
                {name}
              </span>
            </span>
          </>
        )}
      </button>
      <span id={descriptionId} hidden>
        {text.descriptionOf(decision)}
      </span>
      {!isMoving && decision.guards !== undefined && (
        <MoreButton
          ariaLabel={`More actions for the skip logic of “${text.nameOfStage(decision.guards)}”`}
          isTabStop={isTabStop}
          isShown={isMenuOpen}
          onOpen={() => handlers.openMenu(id)}
          className="text-accent-contrast hover:bg-surface/20"
          style={{ insetInlineEnd: TIP, top: height / 2 - 14 }}
        />
      )}
    </div>
  );
}

export default memo(SkipDecision);

type PathLabelProps = Readonly<{
  label: MapLabel;
  text: MapText;
  isTabStop: boolean;
  isLit: boolean;
  handlers: ItemHandlers;
}>;

/** The name of a path that leaves a decision point. It says when it is taken. */
export const PathLabel = memo(function PathLabel({
  label: { decision, link, x, y, width, height },
  text,
  isTabStop,
  isLit,
  handlers,
}: PathLabelProps) {
  const sentence = text.describePath(decision, link);
  const descriptionId = useId();
  const look = () => {
    if (isLit) return 'bg-primary text-primary-contrast ring-primary ring-2';
    return isOtherwise(decision, link)
      ? 'bg-surface text-text ring-text/35 ring-1 hover:ring-text/70'
      : 'bg-surface text-text ring-accent ring-2 hover:ring-4';
  };
  return (
    <Tooltip>
      <TooltipTrigger
        delay={250}
        closeOnClick={false}
        render={
          <button
            type="button"
            data-map-key={decision.id}
            tabIndex={isTabStop ? 0 : -1}
            aria-describedby={descriptionId}
            onClick={() => handlers.open(decision.id)}
            className={cx(
              'focusable absolute z-3 cursor-pointer rounded-full text-center group-data-far/map:pointer-events-none',
              pathNameClassName,
              targetClassName,
              look(),
            )}
            style={{ left: x, top: y, width, height }}
          >
            {link.name === undefined ? (
              text.pathNameOf(decision, link)
            ) : (
              <span lang={text.lang} dir="auto" className="text-match-parent">
                {link.name}
              </span>
            )}
          </button>
        }
      />
      <span id={descriptionId} hidden>
        {sentence}
      </span>
      <TooltipContent side="bottom">{sentence}</TooltipContent>
    </Tooltip>
  );
});
