'use client';

import { KeyRound } from 'lucide-react';
import { type Ref, useCallback, useId, useState } from 'react';

import { AppMessage } from '@codaco/app-i18n/react';
import {
  defineToolbarChild,
  ToolbarIconButton,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import { runtimeMessages as messages } from '../i18n/runtimeMessages';
import { usePassphrase } from '../interfaces/Anonymisation/usePassphrase';
import PassphraseOverlay from './PassphraseOverlay';

/**
 * The state of the navigation's passphrase prompter: whether its button is
 * shown, how to open its dialog, and the dialog itself. The dialog, and the
 * description that the button refers to, are rendered outside the toolbar,
 * so they stay mounted while the button leaves once the passphrase is in
 * force.
 */
export function usePassphrasePrompter() {
  const { showPassphrasePrompter, passphraseChosen } = usePassphrase();
  // Whether the open dialog chooses the interview's passphrase or asks for
  // it, fixed when it opens so that it does not change while it closes.
  const [overlay, setOverlay] = useState({ show: false, choosing: false });
  const descriptionId = useId();

  const open = useCallback(
    () => setOverlay({ show: true, choosing: !passphraseChosen }),
    [passphraseChosen],
  );
  const close = useCallback(
    () => setOverlay((current) => ({ ...current, show: false })),
    [],
  );

  return {
    shown: showPassphrasePrompter,
    open,
    descriptionId,
    overlay: (
      <>
        {/* The tooltip opens only on hover or focus, so screen readers get
            the same explanation as the button's description. */}
        <span id={descriptionId} hidden>
          <AppMessage message={messages.protectedAnswersLocked} />
        </span>
        <PassphraseOverlay
          show={overlay.show}
          choosing={overlay.choosing}
          onAccepted={close}
          onClose={close}
        />
      </>
    ),
  };
}

type PassphrasePrompterProps = {
  ref?: Ref<HTMLButtonElement>;
  onOpen: () => void;
  /** The id of the element that explains why the passphrase is needed. */
  descriptionId: string;
};

/**
 * The navigation toolbar's passphrase button, shown when the screen needs the
 * interview's passphrase and it is not in memory.
 */
const PassphrasePrompter = defineToolbarChild(function PassphrasePrompter({
  ref,
  onOpen,
  descriptionId,
}: PassphrasePrompterProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <TooltipProvider>
      <Tooltip open={showTooltip} onOpenChange={setShowTooltip}>
        <TooltipTrigger
          render={
            <ToolbarIconButton
              ref={ref}
              className="motion-safe:[&>.lucide]:animate-shake"
              icon={<KeyRound />}
              aria-label="Passphrase"
              aria-describedby={descriptionId}
              tooltip={false}
              onClick={onOpen}
            />
          }
        />
        {/* A visual echo of the button's description, so assistive
            technology does not meet the same text twice. */}
        <TooltipContent
          aria-hidden="true"
          side="top"
          className="max-w-[min(var(--available-width),var(--container-md))]"
        >
          <AppMessage message={messages.protectedAnswersLocked} />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
});

export default PassphrasePrompter;
