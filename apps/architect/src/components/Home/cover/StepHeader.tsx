import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { routeFocusTargetProps } from '~/components/RouteFocus';

import { useStartScreenMotion } from '../useStartScreenMotion';
import { useFocusOnArrival } from './useFocusOnArrival';

type StepHeaderProps = {
  id?: string;
  title: string;
  onBack: () => void;
  /**
   * Whether the title takes the focus when the page arrives. Not when something
   * else on the page does.
   */
  takesFocus?: boolean;
  /** Controls at the end of the line. */
  children?: ReactNode;
};

/** The title of a page after the cover, with the way back. */
const StepHeader = ({
  id,
  title,
  onBack,
  takesFocus = true,
  children,
}: StepHeaderProps) => {
  const intl = useAppIntl();
  const { rise } = useStartScreenMotion();
  const heading = useFocusOnArrival<HTMLHeadingElement>(takesFocus);

  return (
    <motion.div
      variants={rise(0.15)}
      initial="hidden"
      animate="visible"
      className="tablet-portrait:flex-nowrap relative z-1 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3"
    >
      <div className="me-auto min-w-0">
        <Heading
          ref={heading}
          id={id}
          level="h1"
          margin="none"
          className="text-[clamp(1.75rem,min(3.1cqw,5cqh),3rem)] leading-[0.95] font-extrabold tracking-tight outline-none rtl:leading-[1.4]"
          {...routeFocusTargetProps}
        >
          {title}
        </Heading>
      </div>
      {children}
      <Button
        icon={<ArrowLeft className="rtl:-scale-x-100" />}
        onClick={onBack}
        // At the end of the line on every page, so it is never what gives way.
        className="tablet-portrait:shrink-0"
      >
        {intl.formatMessage(commonMessages.back)}
      </Button>
    </motion.div>
  );
};

export default StepHeader;
