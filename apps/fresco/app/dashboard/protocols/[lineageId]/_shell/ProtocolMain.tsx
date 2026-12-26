import type { ReactNode } from 'react';

import { ContainerButtonSize } from '@codaco/fresco-ui/ContainerButtonSize';
import { cx } from '@codaco/fresco-ui/utils/cva';

/**
 * The main region of a page of a protocol, beside the menu. On a narrow
 * screen its bottom padding keeps the end of the page clear of the bottom bar. Its buttons are small, but
 * for those that ask to be medium: what a person comes to the page to do.
 */
export default function ProtocolMain({
  className,
  children,
}: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={cx(
        'tablet-landscape:ps-6 tablet-landscape:pe-8 tablet-landscape:pt-8 tablet-landscape:pb-8 min-w-0 flex-1 px-4 pt-6 pb-24 focus:outline-none print:p-0',
        className,
      )}
    >
      <ContainerButtonSize size="sm">{children}</ContainerButtonSize>
    </main>
  );
}
