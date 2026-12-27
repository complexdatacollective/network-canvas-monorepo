import type { ReactNode } from 'react';

/** Everything on a page of the dashboard. It scrolls below the top bar. */
export default function DashboardScrollArea({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <div
      data-testid="dashboard-layout"
      className="max-tablet-landscape:has-data-protocol-workspace:scroll-pt-[calc(var(--top-bar-height)+4rem)] flex h-dvh scroll-pt-(--top-bar-height) scrollbar-gutter-both flex-col overflow-y-auto has-data-protocol-workspace:scroll-pb-20 print:block print:h-auto print:overflow-visible"
    >
      {children}
    </div>
  );
}
