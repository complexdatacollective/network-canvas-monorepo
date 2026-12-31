import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { cx } from '~/utils/cva';

import { useStartScreenMotion } from '../useStartScreenMotion';
import { MEASURE } from './StartPage';
import { useFocusOnArrival } from './useFocusOnArrival';

type StepProps = {
  title: string;
  onBack: () => void;
  /**
   * Whether the title takes the focus when the page arrives. Not when something
   * else on the page does.
   */
  takesFocus?: boolean;
  /** Controls at the end of the line of the title. */
  controls?: ReactNode;
  /** The height of the page, from which it fills the window. */
  className: string;
  children: ReactNode;
};

/**
 * A page after the first one: the way back, the title, and what is below them.
 * It scrolls only in a window that is too low for it, and then fades out below
 * the header, which has no ground of its own.
 */
const Step = ({
  title,
  onBack,
  takesFocus = true,
  controls,
  className,
  children,
}: StepProps) => {
  const { group, slide } = useStartScreenMotion();
  const heading = useFocusOnArrival<HTMLHeadingElement>(takesFocus);

  return (
    // `--below` keeps the page clear of the toolbar at the bottom of the window,
    // and further from it in a high window.
    <div className="absolute inset-0 scroll-pt-27 scroll-pb-(--below) overflow-x-hidden overflow-y-auto mask-[linear-gradient(to_bottom,transparent_4.5rem,black_6.5rem)] [--below:clamp(6.5rem,16cqh,9.5rem)]">
      <motion.div
        variants={group()}
        className={cx(
          MEASURE,
          'flex flex-col pt-[clamp(6.5rem,14cqh,7.5rem)] pb-(--below)',
          className,
        )}
      >
        <motion.div
          variants={slide()}
          className="relative z-1 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3"
        >
          <div className="flex min-w-0 flex-auto items-center gap-[clamp(0.75rem,1.4cqw,1.5rem)]">
            <IconButton
              size="lg"
              aria-label="Back"
              lang="en"
              icon={<ArrowLeft className="rtl:-scale-x-100" />}
              onClick={onBack}
              className="shrink-0"
            />
            <Heading
              ref={heading}
              level="h1"
              margin="none"
              className="min-w-0 flex-auto text-[clamp(1.75rem,min(4cqw,7cqh),4rem)] leading-none font-black tracking-[-0.03em] text-balance outline-none rtl:text-[clamp(1.75rem,min(3.6cqw,6cqh),3.5rem)] rtl:leading-[1.4]"
              {...routeFocusTargetProps}
            >
              {title}
            </Heading>
          </div>
          {controls}
        </motion.div>
        {children}
      </motion.div>
    </div>
  );
};

export default Step;
