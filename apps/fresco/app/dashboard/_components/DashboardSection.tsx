import { type ReactNode, useId } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';

/** A titled list on the first page of the dashboard. */
export default function DashboardSection({
  title,
  footer,
  children,
}: Readonly<{
  title: string;
  footer?: ReactNode;
  /** The items of the list. */
  children: ReactNode;
}>) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <Heading level="h2" id={id} margin="none">
        {title}
      </Heading>
      <Surface
        noContainer
        maxWidth="none"
        spacing="none"
        shadow="sm"
        className="@container"
      >
        <ul className="divide-outline divide-y">{children}</ul>
        {footer && (
          <div className="border-outline flex flex-wrap items-center gap-3 border-t px-5 py-4">
            {footer}
          </div>
        )}
      </Surface>
    </section>
  );
}
