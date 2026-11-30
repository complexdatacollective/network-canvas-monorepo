'use client';

import { KeyRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useId, useState } from 'react';

import { AppMessage } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { runtimeMessages as messages } from '../i18n/runtimeMessages';
import { usePassphrase } from '../interfaces/Anonymisation/usePassphrase';
import type { NavigationOrientation } from '../Shell';
import { barItemMotion } from './barMotion';
import { BAR_OPTION_BUTTON, barOptionIconClassName } from './barStyles';
import PassphraseOverlay from './PassphraseOverlay';

type PassphrasePrompterProps = {
  orientation: NavigationOrientation;
  /** Placement and flex behaviour of the trigger within the navigation bar. */
  className?: string;
  /** Whether the bar is appearing for the first time (see `barItemMotion`). */
  entering: boolean;
  /** Which optional controls the bar shows (see `barItemMotion`). */
  layoutDependency: string;
};

export default function PassphrasePrompter({
  orientation,
  className,
  entering,
  layoutDependency,
}: PassphrasePrompterProps) {
  const { showPassphrasePrompter, passphraseChosen } = usePassphrase();
  // Whether the open dialog chooses the interview's passphrase or asks for
  // it, fixed when it opens so that it does not change while it closes.
  const [overlay, setOverlay] = useState({ show: false, choosing: false });
  const [showTooltip, setShowTooltip] = useState(false);
  const descriptionId = useId();

  const reduceMotion = usePrefersReducedMotion() ?? false;

  const closeOverlay = useCallback(
    () => setOverlay((current) => ({ ...current, show: false })),
    [],
  );

  return (
    <>
      <TooltipProvider>
        <Tooltip open={showTooltip} onOpenChange={setShowTooltip}>
          {/* Like the bar's other optional controls, the button leaves the
              flow at once while it goes, so the rest of the bar glides
              over (see `barItemMotion`). */}
          <AnimatePresence mode="popLayout">
            {showPassphrasePrompter && (
              <motion.div
                key="lock"
                {...barItemMotion({
                  reduceMotion,
                  entering,
                  layoutDependency,
                })}
                className={className}
              >
                <TooltipTrigger
                  render={
                    <IconButton
                      {...BAR_OPTION_BUTTON}
                      className={cx(
                        barOptionIconClassName,
                        'motion-safe:[&>.lucide]:animate-shake',
                      )}
                      icon={<KeyRound />}
                      aria-label="Passphrase"
                      lang="en"
                      aria-describedby={descriptionId}
                      onClick={() =>
                        setOverlay({ show: true, choosing: !passphraseChosen })
                      }
                    />
                  }
                />
                {/* The tooltip opens only on hover or focus, so screen
                    readers get the same explanation as the button's
                    description. */}
                <span id={descriptionId} hidden>
                  <AppMessage message={messages.protectedAnswersLocked} />
                </span>
              </motion.div>
            )}
          </AnimatePresence>
          {/* A visual echo of the button's description, so assistive
              technology does not meet the same text twice. */}
          <TooltipContent
            aria-hidden="true"
            side={orientation === 'vertical' ? 'inline-end' : 'top'}
            className="max-w-[min(var(--available-width),var(--container-md))]"
          >
            <AppMessage message={messages.protectedAnswersLocked} />
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PassphraseOverlay
        show={overlay.show}
        choosing={overlay.choosing}
        onAccepted={closeOverlay}
        onClose={closeOverlay}
      />
    </>
  );
}
