import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';

/** A part of the overview: a heading above a panel with a list. */
export function Group({
  title,
  lead,
  action,
  children,
}: Readonly<{
  title: string;
  lead?: string;
  action?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <Heading level="h2" margin="none" className="text-xl">
            {title}
          </Heading>
          {lead !== undefined && <p className="text-text/75 text-sm">{lead}</p>}
        </div>
        {action}
      </div>
      <Surface
        noContainer
        maxWidth="none"
        spacing="none"
        shadow="sm"
        className="@container overflow-clip"
      >
        {children}
      </Surface>
    </section>
  );
}

/** One thing to do, with a sentence about it and a button at the end. */
export const ActionRow = ({
  icon: Icon,
  title,
  text,
  children,
}: Readonly<{
  icon: LucideIcon;
  title: string;
  text: ReactNode;
  children: ReactNode;
}>) => (
  <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-6 py-4 @min-[32rem]:grid-cols-[auto_minmax(0,1fr)_auto]">
    <Icon aria-hidden className="text-primary-ink size-5 shrink-0" />
    <div className="min-w-0">
      <p className="font-heading font-bold">{title}</p>
      <p className="text-text/75 text-sm">{text}</p>
    </div>
    <div className="@max-[32rem]:col-start-2">{children}</div>
  </li>
);
