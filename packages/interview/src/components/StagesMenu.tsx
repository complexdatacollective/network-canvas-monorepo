'use client';

import { Drawer } from '@base-ui/react/drawer';
import { createSelector } from '@reduxjs/toolkit';
import { EyeOff, RouteOff } from 'lucide-react';
import { motion, type Variants } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { CollectionFilterInput } from '@codaco/fresco-ui/collection/components/CollectionFilterInput';
import { ListLayout } from '@codaco/fresco-ui/collection/layout/ListLayout';
import type { ItemProps, Key } from '@codaco/fresco-ui/collection/types';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  getIllustrationSettings,
  type IllustrationColors,
  type IllustrationSettings,
} from '@codaco/interface-images/illustrationSettings';
import InterfaceIllustration from '@codaco/interface-images/InterfaceIllustration';
import type { StageType } from '@codaco/protocol-validation';

import { useCurrentStep } from '../contexts/CurrentStepContext';
import { useAssetUrl } from '../hooks/useAssetUrl';
import { interfaceTextMessages } from '../i18n/interfaceTextMessages';
import { runtimeMessages as messages } from '../i18n/runtimeMessages';
import {
  getSkipMap,
  getStageAvailabilityMap,
  type StageAvailability,
} from '../selectors/skip-logic';
import { getCodebook, getStages } from '../store/modules/protocol';

type StagesMenuProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Called with the index of the screen the participant chose, once the
   * drawer has closed.
   */
  onNavigate: (index: number) => void;
};

type StageListProps = {
  onSelect: (index: number) => void;
  /**
   * Whether the timeline and the stage cards are shown. Turning it on plays
   * their staggered reveal.
   */
  revealed: boolean;
};

type StageItem = {
  id: string;
  index: number;
  type: StageType;
  illustration: IllustrationSettings;
  /** The stage's name as the participant reads it. */
  label: string;
  position: string;
  isCurrent: boolean;
  isUnavailable: boolean;
  availability: StageAvailability;
};

// Stable id for the listbox so the drawer can move initial focus onto it when
// it opens (the collection then focuses the current stage).
const STAGES_MENU_LIST_ID = 'stages-menu-list';

const getIllustratedStages = createSelector(
  [getStages, getCodebook],
  (stages, codebook) =>
    stages.map((stage) => ({
      stage,
      illustration: getIllustrationSettings(stage, { codebook, stages }),
    })),
);

const keyExtractor = (item: StageItem) => item.id;
const textValueExtractor = (item: StageItem) => item.label;

// Only begin filtering once more than one character has been typed.
const FILTER_MIN_QUERY_LENGTH = 2;
// Disable Fuse relevance scores so filtered results stay in stage order rather
// than being re-sorted by match quality.
const FILTER_FUSE_OPTIONS = { includeScore: false };
// Cards sit in a spaced row; the timeline segments bridge the gap (half of
// `gap-6` = `-start-3` / `-end-3`) so the line stays continuous.
const CARD_GAP = 6;

// Timeline (line + numbered nodes) reveals as a directional "wipe"; the stage
// cards rise + fade in on a spring. Keep the whole sequence bounded so a
// long protocol doesn't turn into a slideshow.
const WIPE_DURATION = 0.16;
const NODE_LEAD = 0.05;
const CONTENT_LEAD = 0.02;
const CARD_DURATION = 0.2;

const clampStep = (base: number, count: number, maxWindow: number) =>
  count > 1 ? Math.min(base, maxWindow / (count - 1)) : 0;

type Steps = { wipe: number; content: number };

type MenuVariants = {
  card: Variants;
  line: Variants;
  node: Variants;
  content: Variants;
};

// The cards only ever reveal: when the drawer closes, they leave with it.
// `closed` is the state they start in, before the drawer has opened.
const makeVariants = (steps: Steps, reduce: boolean): MenuVariants => ({
  // The whole card fades as one unit, so the selected/hover background is
  // never visible ahead of the staggered reveal.
  card: {
    open: (i: number) => ({
      opacity: 1,
      transition: reduced(
        {
          delay: i * steps.content + CONTENT_LEAD,
          duration: CARD_DURATION,
          ease: 'easeOut',
        },
        reduce,
      ),
    }),
    closed: { opacity: 0 },
  },
  line: {
    open: (i: number) => ({
      scaleX: 1,
      transition: reduced(
        {
          delay: i * steps.wipe,
          duration: WIPE_DURATION,
          ease: 'easeInOut',
        },
        reduce,
      ),
    }),
    closed: { scaleX: 0 },
  },
  node: {
    open: (i: number) => ({
      scale: 1,
      transition: reduced(
        {
          delay: i * steps.wipe + NODE_LEAD,
          duration: 0.26,
          ease: 'easeOut',
        },
        reduce,
      ),
    }),
    closed: { scale: 0 },
  },
  content: {
    open: (i: number) => ({
      y: 0,
      transition: reduced(
        {
          delay: i * steps.content + CONTENT_LEAD,
          ...springs.pop,
        },
        reduce,
      ),
    }),
    closed: { y: reduce ? 0 : 16 },
  },
});

type StagePictureProps = Pick<StageItem, 'type' | 'illustration'>;

function StagePicture({
  type,
  illustration: { colors, background },
}: StagePictureProps) {
  return typeof background === 'object' ? (
    <StagePictureOnImage
      type={type}
      colors={colors}
      assetId={background.assetId}
    />
  ) : (
    <InterfaceIllustration
      type={type}
      colors={colors}
      background={background}
      className="size-full"
    />
  );
}

function StagePictureOnImage({
  type,
  colors,
  assetId,
}: {
  type: StageType;
  colors: IllustrationColors;
  assetId: string;
}) {
  const { url } = useAssetUrl(assetId);
  return (
    <InterfaceIllustration
      type={type}
      colors={colors}
      background={url === null ? 'blank' : { imageUrl: url }}
      className="size-full"
    />
  );
}

function StageList({ onSelect, revealed }: StageListProps) {
  const intl = useAppIntl();
  const illustratedStages = useSelector(getIllustratedStages);
  const { displayedStep: currentStageIndex } = useCurrentStep();
  const availabilityMap = useSelector(getStageAvailabilityMap);
  const skipMap = useSelector(getSkipMap);
  const reduceMotion = usePrefersReducedMotion() ?? false;

  const layout = useMemo(
    () =>
      new ListLayout<StageItem>({
        gap: CARD_GAP,
        orientation: 'horizontal',
      }),
    [],
  );

  // Finish stages are left out: a participant reaches the end of the
  // interview with Next, and a review never goes there.
  const items = useMemo<StageItem[]>(
    () =>
      illustratedStages.flatMap(({ stage, illustration }, index) => {
        if (stage.type === 'FinishSession') return [];
        const { label } = stage;
        return [
          {
            id: stage.id,
            index,
            type: stage.type,
            illustration,
            label,
            position: intl.formatNumber(index + 1, { useGrouping: false }),
            isCurrent: index === currentStageIndex,
            isUnavailable: skipMap[index] === true,
            availability: availabilityMap[index] ?? { kind: 'available' },
          },
        ];
      }),
    [illustratedStages, currentStageIndex, availabilityMap, skipMap, intl],
  );

  const currentId = items.find((item) => item.isCurrent)?.id;

  const [matchingKeys, setMatchingKeys] = useState<Set<Key> | null>(null);
  const visibleItems = useMemo(
    () =>
      matchingKeys ? items.filter((item) => matchingKeys.has(item.id)) : items,
    [items, matchingKeys],
  );
  const positionById = useMemo(() => {
    const map = new Map<string, number>();
    visibleItems.forEach((item, index) => map.set(item.id, index));
    return map;
  }, [visibleItems]);

  const firstId = visibleItems.at(0)?.id;
  const lastId = visibleItems.at(-1)?.id;
  const count = visibleItems.length;

  const steps = useMemo<Steps>(
    () => ({
      wipe: clampStep(0.07, count, 0.5),
      content: clampStep(0.09, count, 0.65),
    }),
    [count],
  );

  const variants = useMemo(
    () => makeVariants(steps, reduceMotion),
    [steps, reduceMotion],
  );

  // Centre the current stage once the drawer has opened. The collection's own
  // focus scroll only brings it to the nearest edge, which leaves an end stage
  // flush against the edge; a frame later we recentre it.
  useEffect(() => {
    if (!revealed || currentId === undefined) return undefined;
    const id = requestAnimationFrame(() => {
      document
        .getElementById(`${STAGES_MENU_LIST_ID}-item-${currentId}`)
        ?.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    return () => cancelAnimationFrame(id);
  }, [revealed, currentId]);

  const handleSelectionChange = (keys: Set<Key>) => {
    const [key] = keys;
    if (key === undefined) {
      return;
    }
    const item = items.find((candidate) => candidate.id === key);
    if (item) {
      onSelect(item.index);
    }
  };

  // `initial` matches `animate`, so the staggered reveal only plays when
  // `revealed` turns on: cards that mount later (as filter results change)
  // appear at once rather than replaying the entrance.
  const animate = revealed ? 'open' : 'closed';

  const renderItem = (item: StageItem, itemProps: ItemProps) => {
    const isFirst = item.id === firstId;
    const isLast = item.id === lastId;
    const isOnly = isFirst && isLast;
    const custom = positionById.get(item.id) ?? item.index;

    const node = (
      <motion.span
        aria-hidden
        variants={variants.node}
        custom={custom}
        initial={animate}
        animate={animate}
        className="bg-neon-coral relative flex size-8 items-center justify-center rounded-full text-xs font-bold text-white tabular-nums"
      >
        {item.position}
      </motion.span>
    );

    const isBypassed = item.availability.kind === 'bypassed';
    const AvailabilityIcon = isBypassed ? RouteOff : EyeOff;

    const label = (
      <motion.span
        variants={variants.content}
        custom={custom}
        initial={animate}
        animate={animate}
        // A stage name may be one long word: `wrap-anywhere` breaks it inside
        // the card, where `break-word` lets it widen a centred flex item and
        // run across the cards beside it.
        className="flex flex-col items-center text-center text-sm leading-tight font-bold wrap-anywhere"
      >
        <span className="line-clamp-2">{item.label}</span>
        {/* The badge on the picture shows this, so it is only read out. The
            comma keeps it apart from the name when the two are read as one. */}
        {item.isUnavailable && (
          <span className="sr-only" lang="en">
            {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
            {isBypassed ? ', outside current path' : ', hidden by answers'}
          </span>
        )}
      </motion.span>
    );

    const image = (
      <motion.span
        variants={variants.content}
        custom={custom}
        initial={animate}
        animate={animate}
        className={cx(
          // Hover/selected lift the preview via brightness + a soft inset ring
          // rather than a transform, so the continuous timeline never shifts.
          // `transition` is scoped off `transform` so it can't fight motion's y.
          'relative block shrink-0 overflow-hidden rounded-xs ring-1 ring-white/0 transition-[filter,box-shadow] duration-200 ring-inset',
          'group-hover:ring-white/25 group-hover:brightness-115',
          'group-data-selected:ring-white/30 group-data-selected:brightness-110',
          'aspect-4/3 w-full',
        )}
      >
        <StagePicture type={item.type} illustration={item.illustration} />
        {item.isUnavailable && (
          <span
            aria-hidden
            className="bg-cerulean-blue elevation-low absolute inset-e-1 top-1 flex size-6 items-center justify-center rounded-full text-white"
          >
            <AvailabilityIcon className="size-3.5" />
          </span>
        )}
      </motion.span>
    );

    return (
      <motion.button
        {...itemProps}
        type="button"
        aria-current={item.isCurrent ? 'step' : undefined}
        variants={variants.card}
        custom={custom}
        initial={animate}
        animate={animate}
        className={cx(
          // No horizontal padding on the button itself: the timeline band is
          // full width so adjacent cards' segments meet with no gap. The
          // image/label get their own padding via the inner wrapper.
          'group focusable hover:elevation-medium relative flex w-36 cursor-pointer flex-col items-center gap-3 rounded-sm py-4 text-center transition-[color,background-color,box-shadow] duration-200',
          'data-selected:bg-primary data-selected:text-primary-contrast',
          'hover:bg-accent data-focused:bg-accent',
          // Edge spacing lives on the first/last card so it survives the
          // horizontal scroll — a scroll container's own end padding is
          // dropped from the scrollable area, flushing the last card to the
          // edge.
          isFirst && 'ms-6',
          isLast && 'me-6',
        )}
      >
        <span className="relative flex h-8 w-full items-center justify-center">
          <motion.span
            aria-hidden
            variants={variants.line}
            custom={custom}
            initial={animate}
            animate={animate}
            className={cx(
              'bg-neon-coral pointer-events-none absolute top-1/2 h-1 origin-left -translate-y-1/2 rtl:origin-right',
              isOnly
                ? 'hidden'
                : isFirst
                  ? 'inset-s-1/2 -inset-e-3'
                  : isLast
                    ? '-inset-s-3 inset-e-1/2'
                    : '-inset-x-3',
            )}
          />
          {node}
        </span>
        <span className="flex w-full flex-col items-center gap-3 px-3">
          {image}
          {label}
        </span>
      </motion.button>
    );
  };

  return (
    <Collection
      items={items}
      keyExtractor={keyExtractor}
      textValueExtractor={textValueExtractor}
      layout={layout}
      renderItem={renderItem}
      // Plain (unanimated) collection path: filter changes apply instantly with
      // no enter/exit/reposition animation. The reveal once the drawer has
      // opened is driven separately by the per-item variants above.
      animate={false}
      orientation="horizontal"
      selectionMode="single"
      defaultSelectedKeys={currentId !== undefined ? [currentId] : []}
      onSelectionChange={handleSelectionChange}
      filterKeys={['label', 'position']}
      filterDebounceMs={0}
      filterMinQueryLength={FILTER_MIN_QUERY_LENGTH}
      filterFuseOptions={FILTER_FUSE_OPTIONS}
      onFilterChange={(query) => {
        if (query.length < FILTER_MIN_QUERY_LENGTH) {
          setMatchingKeys(null);
        }
      }}
      onFilterResultsChange={(keys) => setMatchingKeys(keys)}
      id={STAGES_MENU_LIST_ID}
      aria-label={'Interview screens'}
      className="min-h-0 flex-1"
      viewportClassName="py-6"
      emptyState={
        <Paragraph
          intent="smallText"
          margin="none"
          className="text-text/70 p-8"
        >
          <AppMessage message={messages.noSearchMatch} />
        </Paragraph>
      }
    >
      {(CollectionElements) => (
        <div className="flex min-h-0 flex-col">
          {CollectionElements}
          <div className="border-text/10 shrink-0 border-t p-4">
            <CollectionFilterInput
              placeholder={intl.formatMessage(
                interfaceTextMessages['search.searchLabel'],
              )}
              loadingText="Loading…"
              indexingText="Loading…"
              size="sm"
              showResultCount={false}
            />
          </div>
        </div>
      )}
    </Collection>
  );
}

/**
 * The drawer of the interview's screens, which slides up from the bottom of
 * the screen. Swiping it down, pressing Escape or tapping outside it closes
 * it, and so does choosing a screen, which the interview then goes to once
 * the drawer has closed.
 */
export default function StagesMenu({
  open,
  onOpenChange,
  onNavigate,
}: StagesMenuProps) {
  const portalContainer = usePortalContainer();
  // The cards reveal once the drawer has finished opening, and stay until it
  // has finished closing, so they leave with it.
  const [settled, setSettled] = useState(false);
  const chosenIndexRef = useRef<number | null>(null);

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        setSettled(next);
        // A screen chosen before the drawer was opened again is forgotten.
        const chosenIndex = chosenIndexRef.current;
        chosenIndexRef.current = null;
        if (!next && chosenIndex !== null) onNavigate(chosenIndex);
      }}
      swipeDirection="down"
    >
      <Drawer.Portal container={portalContainer ?? undefined}>
        <Drawer.Backdrop
          className={cx(
            'bg-overlay publish-colors fixed inset-0 backdrop-blur-xs',
            // Fades as the drawer is swiped away.
            'opacity-[calc(1-var(--drawer-swipe-progress,0))] data-ending-style:opacity-0 data-starting-style:opacity-0',
            // Base UI gives only the popup the swipe strength, so the
            // backdrop always fades at the same speed.
            'transition-opacity duration-300 data-swiping:duration-0 motion-reduce:transition-none',
          )}
        />
        <Drawer.Viewport className="fixed inset-x-0 bottom-0">
          <Drawer.Popup
            // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
            aria-label="Go to another screen"
            initialFocus={() => document.getElementById(STAGES_MENU_LIST_ID)}
            className={cx(
              'bg-surface elevation-medium flex max-h-[85vh] w-full flex-col overflow-hidden',
              'transform-[translateY(var(--drawer-swipe-movement-y,0px))] data-ending-style:transform-[translateY(100%)] data-starting-style:transform-[translateY(100%)]',
              // A swipe that lets go quickly closes it quickly.
              'transition-transform duration-300 ease-out data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*300ms)] data-swiping:duration-0 motion-reduce:transition-none',
            )}
          >
            {/* No `Drawer.Content` here: Base UI never starts a mouse or pen
                swipe inside it, and it would fill the whole drawer. */}
            <StageList
              revealed={settled}
              onSelect={(index) => {
                chosenIndexRef.current = index;
                onOpenChange(false);
              }}
            />
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
