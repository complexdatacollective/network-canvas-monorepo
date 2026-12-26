import type { ReactNode } from 'react';

/**
 * The main landmark of a dashboard page. Each page renders its own, so that a
 * page with a menu of its own can put the menu beside the landmark.
 */
export default function DashboardMain({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="tablet-landscape:gap-16 tablet-landscape:px-6 tablet-landscape:pt-10 laptop:px-12 flex grow flex-col gap-10 px-2 pt-4 pb-10 outline-none"
    >
      {children}
    </main>
  );
}
