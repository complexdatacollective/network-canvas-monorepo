import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import type { BundledTemplate } from '~/templates';
import { cx } from '~/utils/cva';

import { publishArtworkFit } from './artworkFit';
import FilterMatch from './FilterMatch';
import { templateDetails } from './templateDetails';
import TemplateName from './TemplateName';
import { TEXT_LEAVES } from './textLeaves';

/** A name of more characters than this is set smaller on the wall. */
const LONG_NAME = 43;

type ClosedTemplateProps = {
  template: BundledTemplate;
  /** Whether it matches the filter; null without a filter. */
  matches: boolean | null;
  /**
   * Whether the card is open. The button then stays, unseen, so that the row
   * of the wall keeps its height.
   */
  isOpen: boolean;
  /** Whether the card has just been closed, and so takes the focus back. */
  takesFocus: boolean;
  onOpen: () => void;
};

/** A template's name and summary, on a button that opens the template. */
const ClosedTemplate = ({
  template,
  matches,
  isOpen,
  takesFocus,
  onOpen,
}: ClosedTemplateProps) => {
  const intl = useAppIntl();
  const reduceMotion = usePrefersReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const summary = useRef<HTMLSpanElement>(null);
  const details = templateDetails[template.id];

  useEffect(() => {
    if (takesFocus) button.current?.focus();
  }, [takesFocus]);

  const placement = details?.artwork;
  const { locale } = intl;
  // Not while the card is open: its size is then not that of a closed one.
  useLayoutEffect(
    () =>
      text.current && summary.current && placement && !isOpen
        ? publishArtworkFit(text.current, summary.current, placement)
        : undefined,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- another language can turn the card round without a change of its size, so the drawing is fitted afresh
    [isOpen, placement, locale],
  );

  return (
    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the template's name and summary, in the spans below, name the button
    <motion.button
      ref={button}
      type="button"
      data-card-text
      aria-expanded={false}
      inert={isOpen}
      aria-hidden={isOpen || undefined}
      onClick={onOpen}
      initial={false}
      animate={{ opacity: isOpen ? 0 : 1 }}
      transition={reduced(
        isOpen
          ? TEXT_LEAVES
          : { ...springs.settle, delay: TEXT_LEAVES.duration },
        reduceMotion,
      )}
      className="paper-card-text max-laptop:group-data-open/card:absolute max-laptop:group-data-open/card:inset-x-0 max-laptop:group-data-open/card:top-0 relative block size-full cursor-pointer rounded-[inherit] text-start outline-none"
    >
      <span className="paper-text laptop:px-[clamp(12px,2.2cqw,26px)] laptop:py-[clamp(12px,2.6cqh,22px)] flex h-full flex-col items-start p-5">
        <span ref={text} className="block w-full">
          <span
            // A template's name is English in every language.
            lang="en"
            dir="auto"
            className={cx(
              'font-heading text-match-parent block max-w-5/6 text-(length:--card-name) leading-none font-extrabold tracking-tight text-balance',
              template.name.length > LONG_NAME
                ? 'laptop:max-w-none laptop:text-[calc(var(--card-name)*0.79)]'
                : 'laptop:max-w-[28cqw]',
            )}
          >
            <TemplateName name={template.name} />
          </span>
          <span
            ref={summary}
            className="mt-(--card-space) block text-(length:--card-text) leading-(--card-leading) text-pretty"
          >
            {details
              ? intl.formatMessage(details.summary)
              : template.description}
          </span>
        </span>
        <FilterMatch matches={isOpen ? null : matches} />
      </span>
    </motion.button>
  );
};

export default ClosedTemplate;
