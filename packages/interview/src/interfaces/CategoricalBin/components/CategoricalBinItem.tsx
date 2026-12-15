'use client';
import { Users } from 'lucide-react';
import { AnimatePresence, motion, useMotionValue } from 'motion/react';
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import useTokenRadius from '@codaco/fresco-ui/hooks/useTokenRadius';
import { exitTween, springs } from '@codaco/fresco-ui/motion';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { Stage } from '@codaco/protocol-validation';
import type { NcNode } from '@codaco/shared-consts';

import BinLabel from '../../../components/BinLabel';
import { toDropTargetOptions } from '../../../components/dragAndDropProps';
import NodeList from '../../../components/NodeList';
import { usePrompts } from '../../../components/Prompts/usePrompts';
import { useCelebrate } from '../../../hooks/useCelebrate';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { useContentFormat } from '../../../localization/useContentFormat';
import { getCurrentStageId } from '../../../selectors/session';
import type { DropSound } from '../../../sounds/InteractionSounds';
import { interfaceMessages } from '../../messages';
import BinSummary from './BinSummary';

type CategoricalBinItemProps = {
  /**
   * Index of this bin within the prompt's option set. Ids derive from the
   * index rather than the label so two options sharing a label but differing in
   * value do not collide in the dnd store or motion's layout (which would let a
   * drop resolve to the wrong bin, or unregister a still-mounted target).
   */
  index: number;
  label: string;
  isExpanded: boolean;
  /**
   * True for the circle that this bin's open panel is closing into. The
   * circle then rounds its corners in pixels until the change finishes, so
   * that they animate from the panel's corners (see `circleRadius`).
   */
  isClosingFromPanel?: boolean;
  onToggleExpand: () => void;
  catColor: string | null;
  /**
   * Places the people dropped on the bin. Resolves true only when the drop
   * commits a bin assignment for at least one of them.
   */
  onDropNodes: (nodes: readonly NcNode[]) => Promise<boolean>;
  nodes: NcNode[];
  /**
   * 1-based position among in-flow (non-expanded) bins. Drives the
   * ragged-row centring rules in CSS via [data-flow-index="N"]. Undefined
   * when this bin is the expanded one (the panel is absolutely positioned
   * and not part of the in-flow sequence).
   */
  flowOrdinal: number | undefined;
  /**
   * True while the bin cannot take anyone until the passphrase is entered
   * (see `usePlacementLocked`): the bin takes no drops and no selections, and
   * the people in it cannot be dragged out. It can still be opened to see who
   * is in it.
   */
  disabled?: boolean;
  /**
   * Present in select mode (#1652): tapping the bin places the focal person,
   * opening it moves to a button of its own, and neither the bin nor its
   * people take part in drag and drop.
   */
  select?: {
    /** The focal person's name, or undefined once everyone is placed. */
    focalName: string | undefined;
    focalNodeId: string | undefined;
    /** Resolves true only when the placement commits. */
    onSelect: () => Promise<boolean>;
    onChoose: (node: NcNode) => void;
  };
};

/**
 * What makes the people on the stage drag sources, in the drawer and in the
 * bins alike.
 */
export const BIN_NODE_DRAG_SOURCE = { type: 'NODE' };

const binItemVariants = {
  initial: { opacity: 0, scale: 0.4 },
  animate: { opacity: 1, scale: 1, transition: springs.pop },
  exit: { opacity: 0, scale: 0.4, transition: exitTween },
};

type CategoricalBinPrompts = Extract<
  Stage,
  { type: 'CategoricalBin' }
>['prompts'][number];

export const getCatBinListId = (
  stageId: string,
  promptId: string,
  index: number,
) => `CATBIN_NODE_LIST_${stageId}_${promptId}_${index}`;

export const getCatBinLayoutId = (promptId: string, index: number) =>
  `catbin-${promptId}-${index}`;

export const getCatBinDropTargetId = (
  stageId: string,
  promptId: string,
  index: number,
) => `CATBIN_ITEM_${stageId}_${promptId}_${index}`;

/**
 * Whether the membership summary still has room beneath the label. The label is
 * fitted to a share of the bin decided by the node count, never by layout, so
 * the leftovers are the label's alone and reading them cannot change them.
 */
export const useSummaryFits = (
  contentRef: RefObject<HTMLDivElement | null>,
  titleRef: RefObject<HTMLHeadingElement | null>,
  summaryTextRef: RefObject<HTMLParagraphElement | null>,
  hasSummary: boolean,
) => {
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const content = contentRef.current;
    const title = titleRef.current;
    const summaryText = summaryTextRef.current;
    if (!content || !title || !summaryText) return undefined;

    const measure = () => {
      // The whole summary, not a line of it: a summary cut mid-line reads as a
      // rendering fault, and the full membership is one tap away anyway.
      const needed = summaryText.offsetHeight;
      if (needed === 0) return;
      const gap = Number.parseFloat(getComputedStyle(content).rowGap);
      const available =
        content.clientHeight -
        title.offsetHeight -
        (Number.isNaN(gap) ? 0 : gap);
      setFits(available >= needed);
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;
    // All three are watched, for three different reasons: the bin resizes, a
    // label that steps down a rung hands room back, and the summary's own text
    // changes as people arrive and leave — a name replaced by a longer one can
    // need a second line without anything else moving.
    //
    // The summary is watched at its text element, not at the box around it.
    // Crowding the summary out holds that box at `block-size: 0`, which is a
    // size that no longer changes with its content — so a hidden summary whose
    // text later shrank could never report that it would fit again. The text
    // inside keeps its natural height throughout.
    //
    // None of the three can feed back: what the summary is measured against is
    // the room the other two leave, never its own box.
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    observer.observe(title);
    observer.observe(summaryText);
    return () => observer.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `hasSummary` says when the summary text mounts or unmounts, which the refs alone never re-run this for
  }, [contentRef, titleRef, summaryTextRef, hasSummary]);

  return fits;
};

function itemCount(count: number) {
  return count === 1 ? '1 item' : `${count} items`;
}

const CategoricalBinItem = (props: CategoricalBinItemProps) => {
  const intl = useAppIntl();
  // The count sits beside the bin's label, so in the protocol's digits.
  const contentFormat = useContentFormat();
  const {
    index,
    label,
    isExpanded,
    isClosingFromPanel = false,
    onToggleExpand,
    catColor,
    onDropNodes,
    nodes,
    flowOrdinal,
    select,
    disabled = false,
  } = props;

  const {
    prompt: { id: promptId },
  } = usePrompts<CategoricalBinPrompts>();
  const stageId = useStageSelector(getCurrentStageId);
  const binRef = useRef<HTMLDivElement>(null);
  // The expanded panel grows out of the circle through its `layoutId`, and
  // Motion keeps its corners true only for a numeric radius, so the panel's
  // `rounded-sm` is passed to `style` too.
  const panelRadius = useTokenRadius(binRef);
  // Motion animates the corners between the circle and the panel only when
  // both radii are in the same unit: between `50%` and pixels it jumps
  // straight to the end. So for those two changes the circle is rounded with
  // half its diameter in pixels instead, which draws the same circle. At rest
  // it keeps `50%`: a pixel radius stays the same size on screen while Motion
  // scales the box, so a circle shrinking to make room for another bin's
  // panel would look square until it reached its new size.
  const circleRadius = useMotionValue<number | string>('50%');
  const roundInPixels = useCallback(() => {
    const circle = binRef.current;
    if (circle) circleRadius.set(circle.offsetWidth / 2);
  }, [circleRadius]);
  // Motion keeps the radius the circle had when the panel replaced it, so
  // opening switches to pixels just before the panel appears.
  const expand = () => {
    roundInPixels();
    onToggleExpand();
  };
  // Closing reads the circle's radius on every frame, so the circle keeps
  // pixels until the change has finished (`onLayoutAnimationComplete`).
  useLayoutEffect(() => {
    if (isClosingFromPanel) roundInPixels();
  }, [isClosingFromPanel, roundInPixels]);
  const contentRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const summaryTextRef = useRef<HTMLParagraphElement>(null);
  // Announced names take the label's text, not its markdown source: a screen
  // reader should not read the asterisks around an emphasised word.
  const spokenLabel = useMemo(() => getMarkdownLabelText(label), [label]);
  const hasSummary = nodes.length > 0;
  const summaryFits = useSummaryFits(
    contentRef,
    titleRef,
    summaryTextRef,
    hasSummary,
  );
  const celebrate = useCelebrate(binRef, {
    particleSize: 'large',
    particleColor: catColor ?? 'random',
  });

  const handleDrop = async (dropped: readonly NcNode[]) => {
    const committed = await onDropNodes(dropped);
    if (committed) celebrate();
    // The bin's drop sound plays only for a placement that was saved: not
    // for a refused write, nor for an "other" question that was cancelled.
    return committed;
  };

  // Not `disabled` on the buttons: placing the last person would then drop
  // keyboard focus to the page.
  const selectUnavailable =
    disabled || select?.focalNodeId === undefined || undefined;

  const handleSelect = async () => {
    if (!select || disabled) return;
    const committed = await select.onSelect();
    if (committed) celebrate();
  };

  const listId = getCatBinListId(stageId, promptId, index);
  const layoutId = getCatBinLayoutId(promptId, index);

  const {
    dropProps: { ref: dropRef, ...dropPropsRest },
    isOver,
    willAccept,
  } = useDropTarget({
    id: getCatBinDropTargetId(stageId, promptId, index),
    ...toDropTargetOptions({
      accepts: [BIN_NODE_DRAG_SOURCE.type],
      announcedName: `Category: ${spokenLabel}`,
      dropSound: 'toggle-on' satisfies DropSound,
      onDrop: handleDrop,
    }),
    disabled: !!select || disabled,
  });

  const mergedRef = useCallback(
    (el: HTMLDivElement | null) => {
      binRef.current = el;
      dropRef(el);
    },
    [dropRef],
  );

  const colorStyle = catColor
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- @types/react does not type custom properties
      ({ '--cat-color': catColor } as React.CSSProperties)
    : {};

  if (isExpanded) {
    const panelClasses = cx(
      'catbin-expanded z-10 flex flex-col overflow-hidden rounded-sm border-4 transition-colors',
      catColor && 'border-(--cat-color)',
      !catColor && 'border-outline',
      isOver &&
        willAccept &&
        'shadow-[0_0_24px_var(--cat-color)] ring-4 ring-(--cat-color)',
    );

    const headerRowClasses = cx(
      catColor && 'bg-[oklch(from_var(--cat-color)_l_c_h/0.15)]',
      !catColor && 'bg-surface-1',
    );

    const headerClasses = cx(
      'flex shrink-0 cursor-pointer items-center gap-3 px-4 py-3',
      select ? 'min-w-0 flex-1' : headerRowClasses,
    );

    const collapseButton = (
      <button
        type="button"
        className={headerClasses}
        onClick={onToggleExpand}
        aria-expanded={true}
        aria-label={`Category ${spokenLabel}, ${itemCount(nodes.length)}, expanded`}
      >
        <OptionLabel
          label={label}
          render={<Heading level="h3" className="[&_strong]:font-black" />}
        />
        <span className="ms-auto text-sm opacity-60">
          {contentFormat.formatNumber(nodes.length)}
        </span>
      </button>
    );

    return (
      <motion.div
        ref={binRef}
        layout
        layoutId={layoutId}
        className={panelClasses}
        style={{ ...colorStyle, borderRadius: panelRadius }}
        onClick={(e) => e.stopPropagation()}
        transition={springs.settle}
        variants={binItemVariants}
        initial="initial"
        animate="animate"
      >
        {select ? (
          // The header keeps opening and closing the bin; placing someone here
          // is a button of its own beside it.
          <div className={cx(headerRowClasses, 'flex shrink-0 items-center')}>
            {collapseButton}
            <Button
              size="sm"
              className="mx-3 shrink-0"
              onClick={() => void handleSelect()}
              aria-disabled={selectUnavailable}
              aria-label={
                selectUnavailable
                  ? undefined
                  : `Place ${select.focalName ?? ''} in ${spokenLabel}`
              }
            >
              {intl.formatMessage(interfaceMessages.binSelectPlaceHere)}
            </Button>
          </div>
        ) : (
          collapseButton
        )}
        <div
          ref={dropRef}
          {...dropPropsRest}
          className="min-h-0 flex-1 overflow-hidden p-2"
        >
          <motion.div initial="initial" animate="animate" className="size-full">
            <NodeList
              id={listId}
              items={nodes}
              nodeSize="sm"
              // The bin around the list takes the drops, not the list.
              {...(select
                ? {
                    onItemClick: disabled ? undefined : select.onChoose,
                    selectedItemId: select.focalNodeId,
                  }
                : { dragSource: disabled ? undefined : BIN_NODE_DRAG_SOURCE })}
            />
          </motion.div>
        </div>
      </motion.div>
    );
  }

  const circleClasses = cx(
    'catbin-item',
    select && 'relative',
    !select && 'focusable',
    'flex min-w-0 cursor-pointer flex-col items-center justify-center overflow-hidden text-center outline-(--cat-color)',
    'border-4',
    'border-(--cat-color)',
    catColor && 'bg-[oklch(from_var(--cat-color)_l_c_h/0.1)]',
    !catColor && 'bg-surface',
    isOver &&
      willAccept &&
      'scale-110 shadow-[0_0_24px_var(--cat-color)] ring-4 ring-(--cat-color)',
  );

  return (
    <motion.div
      ref={mergedRef}
      layout
      layoutId={layoutId}
      {...dropPropsRest}
      className={circleClasses}
      data-flow-index={flowOrdinal}
      style={{
        ...colorStyle,
        borderRadius: circleRadius,
      }}
      {...(select
        ? {}
        : {
            'role': 'button',
            'tabIndex': 0,
            'onClick': (e: React.MouseEvent) => {
              e.stopPropagation();
              expand();
            },
            'aria-expanded': false,
            'aria-label': `Category ${spokenLabel}, ${itemCount(nodes.length)}`,
          })}
      transition={springs.settle}
      onLayoutAnimationComplete={() => circleRadius.set('50%')}
      variants={binItemVariants}
    >
      {select && (
        // The whole circle places the focal person. Opening the bin to see
        // who is in it moves to the smaller button below, a sibling rather
        // than a child so neither button sits inside the other.
        <button
          type="button"
          className="focusable absolute inset-0 cursor-pointer rounded-full [--focus-color:var(--cat-color)] focus-visible:-outline-offset-6 aria-disabled:cursor-default"
          onClick={(e) => {
            e.stopPropagation();
            void handleSelect();
          }}
          aria-disabled={selectUnavailable}
          aria-label={
            selectUnavailable
              ? `Category ${spokenLabel}, ${itemCount(nodes.length)}`
              : `Place ${select.focalName ?? ''} in ${spokenLabel}`
          }
          data-testid={`catbin-select-${index}`}
        />
      )}
      {select && hasSummary && (
        <button
          type="button"
          className="focusable bg-surface/80 absolute bottom-[3cqb] left-1/2 z-10 flex size-[max(2.75rem,12cqi)] -translate-x-1/2 cursor-pointer items-center justify-center rounded-full"
          onClick={(e) => {
            e.stopPropagation();
            expand();
          }}
          aria-expanded={false}
          aria-label={`Show what is in ${spokenLabel}, ${itemCount(nodes.length)}`}
          lang="en"
          data-testid={`catbin-expand-${index}`}
        >
          <Users aria-hidden className="size-1/2" />
        </button>
      )}
      <div
        ref={contentRef}
        className={cx('catbin-content', select && 'pointer-events-none')}
        data-has-summary={hasSummary || undefined}
      >
        <BinLabel
          label={label}
          variant="circle"
          containerRef={contentRef}
          elementRef={titleRef}
          // The bin reserves part of itself the moment it holds anyone, which
          // changes the label's cap without changing the box it is fitted in.
          refitOn={hasSummary ? 'reserved' : 'whole-bin'}
        />
        <AnimatePresence>
          {hasSummary && (
            <motion.div
              className="catbin-summary"
              data-crowded-out={!summaryFits || undefined}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <BinSummary ref={summaryTextRef} nodes={nodes} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default CategoricalBinItem;
