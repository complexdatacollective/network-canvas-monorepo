import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { type ReactNode, useEffect, useRef } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';

import { useStartScreenMotion } from '../useStartScreenMotion';

type StepHeaderProps = {
  id?: string;
  title: string;
  onBack: () => void;
  /** Controls at the end of the line. */
  children?: ReactNode;
};

/** The title of a page after the cover, with the way back. */
const StepHeader = ({ id, title, onBack, children }: StepHeaderProps) => {
  const intl = useAppIntl();
  const { rise } = useStartScreenMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <motion.div
      variants={rise(0.15)}
      initial="hidden"
      animate="visible"
      className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3"
    >
      <div className="me-auto">
        <Heading
          ref={heading}
          id={id}
          level="h1"
          margin="none"
          tabIndex={-1}
          className="text-[clamp(1.75rem,min(3.1cqw,5cqh),3rem)] leading-[0.95] font-extrabold tracking-tight outline-none"
        >
          {title}
        </Heading>
      </div>
      {children}
      <Button
        icon={<ArrowLeft className="rtl:-scale-x-100" />}
        onClick={onBack}
      >
        {intl.formatMessage(commonMessages.back)}
      </Button>
    </motion.div>
  );
};

export default StepHeader;
