'use client';
import { use } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

const statCardClasses = cx(
  'flex flex-col gap-4 border transition-all',
  '@3xs:flex-row @3xs:items-center @lg:gap-6',
  'hover:elevation-medium hover:scale-[102%]',
  'w-full rounded outline-none',
  'tablet-landscape:px-6 tablet-landscape:py-8 px-4 py-6',
);
function StatCard({
  title,
  dataPromise,
  render,
  icon,
}: {
  title: string;
  dataPromise: Promise<Record<string, number>>;
  render: string;
  icon: React.ReactNode;
}) {
  const intl = useAppIntl();
  const data = use(dataPromise);
  const count = data[render];

  return (
    <Surface className={statCardClasses} spacing="none">
      <div className="hidden @3xs:block">{icon}</div>
      <div>
        <Heading
          level="h2"
          variant="all-caps"
          margin="none"
          className="text-sm font-medium"
        >
          {title}
        </Heading>
        <Heading level="h1" margin="none" render={<p />}>
          {count === undefined ? undefined : intl.formatNumber(count)}
        </Heading>
      </div>
    </Surface>
  );
}

export function StatCardSkeleton({
  title,
  icon,
}: {
  title: string;
  icon: React.ReactNode;
}) {
  return (
    <Surface className={statCardClasses}>
      <div className="tablet-landscape:block hidden">{icon}</div>
      <div>
        <Heading level="h2" variant="all-caps" className="text-sm font-black">
          {title}
        </Heading>
        <Skeleton className="mt-2 h-10 w-32" />
      </div>
    </Surface>
  );
}

export default StatCard;
