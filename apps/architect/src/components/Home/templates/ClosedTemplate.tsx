import { type CSSProperties, useEffect, useRef } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { BundledTemplate } from '~/templates';
import { cx } from '~/utils/cva';

import FilterMatch from './FilterMatch';
import { publishTextEnd } from './publishTextEnd';
import { templateDetails } from './templateDetails';
import TemplateName from './TemplateName';

/** A name of more characters than this is set smaller on the wall. */
const LONG_NAME = 43;

type ClosedTemplateProps = {
  template: BundledTemplate;
  /** Whether it matches the filter; null without a filter. */
  matches: boolean | null;
  onOpen: () => void;
  /** Whether the card has just been closed, and so takes the focus back. */
  closed: boolean;
};

/** A template's name and summary, on a button that opens the template. */
const ClosedTemplate = ({
  template,
  matches,
  onOpen,
  closed,
}: ClosedTemplateProps) => {
  const intl = useAppIntl();
  const button = useRef<HTMLButtonElement>(null);
  const details = templateDetails[template.id];

  useEffect(() => {
    if (closed) button.current?.focus();
  }, [closed]);

  const summaryWidth: CSSProperties & Record<`--${string}`, string> = {
    '--summary-wall': `${details?.summaryWidth.wall ?? 90}%`,
    '--summary-stacked': `${details?.summaryWidth.stacked ?? 74}%`,
  };

  return (
    // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the template's name and summary, in the spans below, name the button
    <button
      ref={button}
      type="button"
      aria-expanded={false}
      onClick={onOpen}
      // The area that opens the card is slightly larger than the card, so that
      // the cursor does not leave it when the card tilts away.
      className="relative block size-full cursor-pointer rounded-[inherit] text-start outline-none before:absolute before:-inset-1.75"
    >
      <span className="paper-text laptop:px-[clamp(12px,2.2cqw,26px)] laptop:py-[clamp(10px,2.8cqh,24px)] laptop:group-data-[mode=band]/card:px-4.5 laptop:group-data-[mode=band]/card:py-2.5 laptop:group-data-[mode=corner]/card:p-2.5 laptop:group-data-[mode=tall]/card:p-2.5 flex h-full flex-col items-start p-5">
        <span
          ref={publishTextEnd}
          className="block w-full"
          style={summaryWidth}
        >
          <span
            // A template's name is English in every language.
            lang="en"
            dir="auto"
            className={cx(
              'font-heading text-match-parent block max-w-5/6 text-(length:--card-name) leading-none font-extrabold tracking-tight text-balance transition-[font-size] duration-600 ease-[cubic-bezier(.22,1,.36,1)]',
              template.name.length > LONG_NAME
                ? 'laptop:max-w-none laptop:text-[calc(var(--card-name)*0.79)] laptop:group-data-[mode=band]/card:text-[clamp(14px,2cqw,20px)]'
                : 'laptop:max-w-[28cqw] laptop:group-data-[mode=band]/card:text-[clamp(15px,2.35cqw,25px)]',
              // The artwork of a slim card above or below begins before the middle.
              'laptop:group-data-[mode=band]/card:max-w-2/5',
              'laptop:group-data-[mode=tall]/card:w-[calc(var(--slim-w)-20px)] laptop:group-data-[mode=tall]/card:text-[clamp(12px,1.4cqw,16px)] laptop:group-data-[mode=tall]/card:leading-tight laptop:group-data-[mode=tall]/card:text-wrap',
              'laptop:group-data-[mode=corner]/card:w-[calc(var(--slim-w)-20px)] laptop:group-data-[mode=corner]/card:text-[clamp(12px,1.4cqw,16px)] laptop:group-data-[mode=corner]/card:leading-tight laptop:group-data-[mode=corner]/card:text-wrap',
              closed && 'paper-name-closes',
            )}
          >
            <TemplateName name={template.name} />
          </span>
          <span className="paper-summary laptop:max-w-(--summary-wall) laptop:group-data-mode/card:hidden mt-2 block max-w-[min(var(--summary-stacked),300px)] text-(length:--card-text) leading-snug text-balance">
            {details
              ? intl.formatMessage(details.summary)
              : template.description}
          </span>
          <FilterMatch matches={matches} />
        </span>
      </span>
    </button>
  );
};

export default ClosedTemplate;
