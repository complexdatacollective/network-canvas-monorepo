import { ChevronRight } from 'lucide-react';
import { Fragment, type MouseEvent } from 'react';
import { Link } from 'wouter';

import { cx } from '~/utils/cva';
export type BreadcrumbItem = {
  label: string;
  /** The page that the item leads to. */
  href?: string;
  /** Called when the item is followed, before the page changes. */
  onFollow?: (event: MouseEvent) => void;
  /** Names the item for the movement between pages (`pageMorph`). */
  part?: string;
};

type BreadcrumbProps = {
  items: BreadcrumbItem[];
};

const labelClasses =
  'inline-block text-current truncate max-w-xs text-match-parent';

// `truncate` clips the LOGICAL end of a string and puts the ellipsis there.
// Under the app's inherited LTR base direction, bidi reordering places the
// logical START of an RTL protocol name at the visual right, so the 320px slice
// on screen came from the MIDDLE of the name with the ellipsis on the wrong
// side. `dir="auto"` derives each label's base direction from its own first
// strong character, so an RTL name truncates from its end like an LTR one; the
// `title` exposes the whole value either way.

const Breadcrumb = ({ items }: BreadcrumbProps) => {
  return (
    <nav
      aria-label={'Breadcrumb'}
      className="flex min-w-0 flex-1 items-center gap-2.5"
    >
      {items.map((item, index) => (
        <Fragment key={item.label}>
          {index > 0 && (
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-current/40 rtl:-scale-x-100"
            />
          )}
          {item.href ? (
            <Link
              href={item.href}
              onClick={item.onFollow}
              title={item.label}
              dir="auto"
              data-part={item.part}
              className={cx(
                labelClasses,
                // As on the card, so that the one turns into the other.
                'font-heading text-lg leading-[1.2] font-black tracking-[-0.03em] hover:underline',
              )}
            >
              {item.label}
            </Link>
          ) : (
            <span className={labelClasses} dir="auto" title={item.label}>
              {item.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  );
};

export default Breadcrumb;
