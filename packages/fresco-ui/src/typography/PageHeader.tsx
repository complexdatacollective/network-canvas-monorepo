'use client';

import type { HTMLAttributes, ReactNode } from 'react';

import { routeFocusTargetProps } from '../navigation/RouteFocus';
import Heading from './Heading';
import Paragraph from './Paragraph';

type PageHeaderProps = {
  headerText: string;
  subHeaderText: ReactNode;
  /** What can be done to the whole page, at the end of the header. */
  actions?: ReactNode;
  /** The state of what the page is about, beside the heading. */
  status?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

const PageHeader = ({
  headerText,
  subHeaderText,
  actions,
  status,
  className,
  ...props
}: PageHeaderProps) => {
  const heading = (
    <Heading
      level="h1"
      variant="page-heading"
      margin="none"
      {...routeFocusTargetProps}
    >
      {headerText}
    </Heading>
  );
  const text = (
    <>
      {status ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {heading}
          {status}
        </div>
      ) : (
        heading
      )}
      <Paragraph intent="lead">{subHeaderText}</Paragraph>
    </>
  );

  return (
    <div className={className ?? 'mx-auto max-w-3xl'} {...props}>
      {actions ? (
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 flex-[1_1_20rem]">{text}</div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      ) : (
        text
      )}
    </div>
  );
};

export default PageHeader;
