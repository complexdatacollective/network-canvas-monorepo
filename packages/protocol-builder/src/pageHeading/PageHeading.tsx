import type { ReactNode, Ref } from 'react';

import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';

type PageHeadingProps = Readonly<{
  title: ReactNode;
  description?: ReactNode;
  /** To put the focus back on the title. */
  titleRef?: Ref<HTMLHeadingElement>;
  className?: string;
}>;

/**
 * The title of a page of the protocol, and what the page is for, with the room
 * that they have below the bar and above the rest of the page.
 *
 * The title is always an `<h1>`, whatever it is made of. It is the page's only
 * top-level heading, and where the focus goes when the page opens.
 */
const PageHeading = ({
  title,
  description,
  titleRef,
  className,
}: PageHeadingProps) => (
  <div
    className={cx(
      'mx-auto flex w-full max-w-4xl flex-col gap-3 pt-9 pb-14',
      className,
    )}
  >
    <Heading ref={titleRef} level="h1" margin="none" {...routeFocusTargetProps}>
      {title}
    </Heading>
    {description ? (
      <Paragraph intent="lead" emphasis="muted" margin="none">
        {description}
      </Paragraph>
    ) : null}
  </div>
);

export default PageHeading;
