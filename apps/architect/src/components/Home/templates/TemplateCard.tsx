import {
  AnimatePresence,
  motion,
  type MotionStyle,
  type MotionValue,
  useMotionValue,
  type Variants,
} from 'motion/react';
import { useLayoutEffect, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import type { BundledTemplate } from '~/templates';

import ClosedTemplate from './ClosedTemplate';
import OpenTemplate from './OpenTemplate';
import { templateDetails } from './templateDetails';
import { useCardParallax } from './useCardParallax';
import { lowerCorners, type WallBlock } from './wallLayout';

type TemplateCardProps = {
  template: BundledTemplate;
  /** The size of the wall, in cells. */
  wall: { columns: number; rows: number };
  /** The cell of the card. */
  home: WallBlock;
  /** The cells that the card lies over while it is open; null when it is not. */
  openOver: WallBlock | null;
  /** Whether the open card lies over this one. */
  covered: boolean;
  /**
   * Whether the template has the feature that the wall is filtered by, or null
   * without a filter.
   */
  matches: boolean | null;
  /** Whether the card has a row of its own where the wall has two columns. */
  alone: boolean;
  /** Whether the card has just been closed, and so takes the focus back. */
  takesFocus: boolean;
  onOpen: () => void;
  onClose: () => void;
  onUse: () => void;
};

/**
 * One card of the wall: a sheet of paper with the template's artwork on it, and
 * its text. It enters and leaves with the wall, whose labels its variants have.
 */
const TemplateCard = ({
  template,
  wall,
  home,
  openOver,
  covered,
  matches,
  alone,
  takesFocus,
  onOpen,
  onClose,
  onUse,
}: TemplateCardProps) => {
  const intl = useAppIntl();
  const reduceMotion = usePrefersReducedMotion();
  const card = useRef<HTMLLIElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const { style, onPointerMove, onPointerLeave, onFocusVisible } =
    useCardParallax(card, paper);
  const details = templateDetails[template.id];
  const placement = details?.artwork;
  const Artwork = details?.Artwork;
  const isOpen = openOver !== null;
  const place = openOver ?? home;
  const corners = lowerCorners(place, wall);

  // The pieces of the artwork come in when the card does, which may be after
  // other parts of the page.
  const opacity = useMotionValue(1);
  useLayoutEffect(() => {
    const element = card.current;
    if (!element || opacity.get() > 0) return undefined;
    element.dataset.waiting = '';
    return opacity.on('change', (value) => {
      if (value > 0) delete element.dataset.waiting;
    });
  }, [opacity]);

  const cardStyle: MotionStyle &
    Record<
      `--${string}`,
      string | number | MotionValue<string> | MotionValue<number>
    > = {
    ...style,
    opacity,
    '--art-max': `${placement?.max ?? 80}%`,
    '--art-beside': placement?.beside ?? 0.75,
    '--cells-before': home.column - place.column,
    '--cells-after': place.column + place.columns - home.column - home.columns,
    '--cells-above': home.row - place.row,
    '--cells-below': place.row + place.rows - home.row - home.rows,
  };
  const presence: Variants = {
    hidden: { opacity: 0, y: 28, scale: 0.96 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: reduced(springs.settle, reduceMotion),
    },
    exit: {
      opacity: 0,
      y: 12,
      scale: 0.97,
      transition: reduced(exitTween, reduceMotion),
    },
  };

  return (
    <motion.li
      ref={card}
      inert={covered}
      aria-hidden={covered || undefined}
      lang={intl.locale}
      data-template={template.id}
      data-open={isOpen || undefined}
      data-dimmed={(matches === false && !isOpen) || undefined}
      data-alone={alone || undefined}
      data-corner-start={corners.start || undefined}
      data-corner-end={corners.end || undefined}
      variants={presence}
      className="group/card paper-card laptop:min-h-32 tablet-portrait:max-laptop:data-alone:col-span-full max-laptop:data-open:col-span-full relative grid min-h-80 min-w-0 data-open:z-2 data-open:min-h-0 data-[growing=closing]:z-1"
      style={cardStyle}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={({ target }) =>
        // Only the button of a closed card, not the controls of an open one.
        onFocusVisible(target.matches('[aria-expanded]:focus-visible'))
      }
      onBlur={() => onFocusVisible(false)}
    >
      <motion.div
        initial={false}
        animate={
          covered ? { opacity: 0, scale: 0.94 } : { opacity: 1, scale: 1 }
        }
        transition={reduced(covered ? exitTween : springs.settle, reduceMotion)}
        className="grid min-w-0 rounded-[inherit]"
      >
        {/* The light comes from the same side in every language. */}
        <div
          data-direction-exempt
          className="paper-box paper-ground-shadow rounded-[inherit]"
        />
        <div
          ref={paper}
          data-paper
          className="paper-box paper-ground rounded-[inherit]"
        >
          {/* The clip has an element of its own, because the corners of a card
              differ: a clip that was mirrored with the artwork would not follow
              the outline of the card. */}
          <div
            aria-hidden
            data-direction-exempt
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          >
            <div
              data-mirrors={placement?.mirrors || undefined}
              className="paper-art absolute inset-0"
            >
              {Artwork && <Artwork />}
            </div>
          </div>
        </div>
        <ClosedTemplate
          template={template}
          matches={matches}
          isOpen={isOpen}
          takesFocus={takesFocus}
          onOpen={onOpen}
        />
        <AnimatePresence>
          {isOpen && (
            <OpenTemplate
              key="open"
              template={template}
              matches={matches}
              onClose={onClose}
              onUse={onUse}
            />
          )}
        </AnimatePresence>
      </motion.div>
    </motion.li>
  );
};

export default TemplateCard;
