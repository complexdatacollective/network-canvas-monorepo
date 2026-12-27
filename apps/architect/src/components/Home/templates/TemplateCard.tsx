import { motion, type MotionStyle, type MotionValue } from 'motion/react';
import { type FocusEvent, type ReactNode, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { BundledTemplate } from '~/templates';

import { templateDetails } from './templateDetails';
import { useCardParallax } from './useCardParallax';
import type { CardMode } from './wallLayout';

type TemplateCardProps = {
  template: BundledTemplate;
  mode: CardMode | undefined;
  /**
   * Whether the template has the feature that the wall is filtered by, or null
   * without a filter.
   */
  matches: boolean | null;
  /** Whether the card has a row of its own where the wall has two columns. */
  alone: boolean;
  /** Which of the wall's lower corners the card is in, if any. */
  corner: 'start' | 'end' | undefined;
  /** In seconds, after the start screen has opened. */
  entranceDelay: number;
  /** The text of the card: `ClosedTemplate` or `OpenTemplate`. */
  children: ReactNode;
};

/** One card of the wall: a sheet of paper with the template's artwork on it. */
const TemplateCard = ({
  template,
  mode,
  matches,
  alone,
  corner,
  entranceDelay,
  children,
}: TemplateCardProps) => {
  const intl = useAppIntl();
  const card = useRef<HTMLLIElement>(null);
  const { style, onPointerMove, onPointerLeave, onFocusVisible } =
    useCardParallax(card, mode);
  const details = templateDetails[template.id];
  const placement = details?.artwork;
  const Artwork = details?.Artwork;
  const cardStyle: MotionStyle &
    Record<
      `--${string}`,
      string | number | MotionValue<string> | MotionValue<number>
    > = {
    ...style,
    '--card-delay': `${entranceDelay}s`,
    '--art-max': `${placement?.max ?? 80}%`,
    '--art-clear':
      (mode === 'open' ? placement?.clearWhenOpen : undefined) ??
      placement?.clear ??
      0.5,
    '--band-height': placement?.band.height ?? 310,
    '--band-offset': placement?.band.offset ?? 0,
    '--tall-width': placement?.tall.width ?? 330,
    '--tall-offset': placement?.tall.offset ?? 0,
  };

  return (
    <motion.li
      ref={card}
      lang={intl.locale}
      data-template={template.id}
      data-mode={mode}
      data-dimmed={(matches === false && mode !== 'open') || undefined}
      data-alone={alone || undefined}
      data-corner={corner}
      className="group/card paper-card laptop:min-h-32 laptop:data-mode:min-h-0 tablet-portrait:max-laptop:data-alone:col-span-full max-laptop:data-[mode=open]:col-span-full max-laptop:data-[mode=open]:flex max-laptop:data-[mode=open]:flex-col max-laptop:data-[mode=open]:bg-(--cut-ground) low-wall:data-[mode=open]:col-span-full low-wall:data-[mode=open]:row-span-full low-wall:data-mode:not-data-[mode=open]:absolute low-wall:data-mode:not-data-[mode=open]:inset-0 low-wall:data-mode:not-data-[mode=open]:invisible relative min-h-80 min-w-0 data-live:z-1 data-[mode=open]:z-2"
      style={cardStyle}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={(event: FocusEvent<HTMLElement>) => {
        const { target } = event;
        // Only the button of a closed card: an open card does not tilt.
        onFocusVisible(
          target.hasAttribute('aria-expanded') &&
            target.parentElement === card.current &&
            target.matches(':focus-visible'),
        );
      }}
      onBlur={() => onFocusVisible(false)}
    >
      {/* The light comes from the same side in every language. */}
      <div
        data-direction-exempt
        className="paper-ground-shadow max-laptop:group-data-[mode=open]/card:hidden absolute inset-0 rounded-[inherit]"
      />
      <div className="paper-ground max-laptop:group-data-[mode=open]/card:relative max-laptop:group-data-[mode=open]/card:order-2 max-laptop:group-data-[mode=open]/card:h-65 max-laptop:group-data-[mode=open]/card:rounded-none absolute inset-0 rounded-[inherit]">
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
      {children}
    </motion.li>
  );
};

export default TemplateCard;
