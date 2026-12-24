import type { ComponentProps, ReactNode } from 'react';

import Eyebrow from '@codaco/fresco-ui/typography/Eyebrow';
import { cx } from '@codaco/fresco-ui/utils/cva';

/**
 * The details of a codebook entry, one `DetailRow` per row. When the list is
 * wide enough every row shares one label column through the subgrid; when it
 * is narrow each label sits above its value.
 */
export const DetailList = ({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) => (
  <div className={cx('@container min-w-0', className)}>
    <dl className="grid gap-y-3 @xs:grid-cols-[fit-content(14rem)_minmax(0,1fr)] @xs:gap-x-4">
      {children}
    </dl>
  </div>
);

export const DetailRow = ({
  label,
  tone,
  children,
}: {
  label: ReactNode;
  /** `default` where a muted label would be too faint, as on a color. */
  tone?: ComponentProps<typeof Eyebrow>['tone'];
  children: ReactNode;
}) => (
  <div className="grid items-baseline gap-y-1 @xs:col-span-2 @xs:grid-cols-subgrid">
    <Eyebrow tone={tone} render={<dt />}>
      {label}
    </Eyebrow>
    <dd className="min-w-0">{children}</dd>
  </div>
);
