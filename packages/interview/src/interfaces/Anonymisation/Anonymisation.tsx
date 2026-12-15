'use client';

import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useContext, useEffect, useRef } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { createMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl, AppMessage } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import PasswordField from '@codaco/fresco-ui/form/fields/PasswordField';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import { formMessages } from '@codaco/fresco-ui/form/hooks/useForm';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  FormSubmissionResult,
  FormSubmitHandler,
} from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Surface, { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { exitTween, springs } from '@codaco/fresco-ui/motion';
import { ALLOWED_MARKDOWN_SECTION_TAGS } from '@codaco/fresco-ui/RenderMarkdown';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import EncryptionBackground from '../../components/EncryptedBackground';
import { submitRegisteredForm } from '../../forms/submitRegisteredForm';
import useBeforeNext from '../../hooks/useBeforeNext';
import useReadyForNextStage from '../../hooks/useReadyForNextStage';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { LocalizedMarkdown } from '../../localization/LocalizedMarkdown';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type { StageProps } from '../../types';
import { interfaceMessages } from '../messages';
import PassphraseCheckStatus from './PassphraseCheckStatus';
import { passphraseLengthRules } from './passphraseRules';
import { usePassphrase } from './usePassphrase';

type AnonymisationProps = StageProps<'Anonymisation'>;

const PASSPHRASE_ACCEPTED_TOAST_ID = 'passphrase-accepted';

function AnonymisationInner(props: AnonymisationProps) {
  const intl = useAppIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const { updateReady } = useReadyForNextStage();
  const {
    stage: { explanationText, validation },
  } = props;
  const { unlocked, passphraseChosen, unlock, lockedNotice } = usePassphrase();
  // Once a passphrase has been chosen in this interview, this stage only asks
  // for it again: it is checked, not chosen, so it needs no confirmation and
  // the length rules do not apply to it.
  const choosing = !passphraseChosen;
  const lengthRules = choosing ? passphraseLengthRules(validation) : {};
  const checking = useRef<Promise<FormSubmissionResult> | null>(null);
  // Whether Next is waiting for the check, to leave the stage once the
  // passphrase is accepted.
  const leaving = useRef(false);
  // A check can finish after the participant has gone back from the stage.
  const mounted = useRef(true);
  const { showToast, closeToast } = useInterviewToast();

  // The message that the passphrase was accepted tells the participant to
  // press Next, so it belongs to this stage, and goes when the stage goes.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      closeToast(PASSPHRASE_ACCEPTED_TOAST_ID);
    };
  }, [closeToast]);

  const validateForm = useFormStore((state) => state.validateForm);
  const formStore = useContext(FormStoreContext);

  // From an effect rather than after the check, so that a check still under
  // way when the participant leaves cannot mark the next stage ready.
  useEffect(() => {
    if (unlocked) updateReady(true);
  }, [unlocked, updateReady]);

  useBeforeNext(async (direction) => {
    if (direction === 'backwards') {
      return true;
    }
    if (unlocked) {
      return true;
    }

    // Validate against the current values rather than reading the
    // render-time isValid, which is stale while a field validation is still
    // in flight and would block a genuinely valid direct-Next attempt.
    const valid = await validateForm();

    if (!valid || !formStore) {
      // requestSubmit (NOT native submit()) so the React onSubmit handler runs
      // and its preventDefault applies — native submit() bypasses it entirely
      // and performs a real GET navigation to `/?passphrase=…`, throwing the
      // participant out of the interview.
      formRef.current?.requestSubmit();
      return false;
    }

    // Leaving waits for the passphrase to be checked, so a rejected one keeps
    // the participant here with the error rather than moving on without it.
    // The form shows the check under way as it does for its own submit.
    leaving.current = true;
    try {
      return await submitRegisteredForm(formStore, { showSubmitting: true });
    } finally {
      leaving.current = false;
    }
  });

  const checkPassphrase = useCallback(
    async (candidate: unknown): Promise<FormSubmissionResult> => {
      if (typeof candidate !== 'string') {
        return {
          success: false,
          formErrors: [createMessageError(formMessages.submitFailed)],
        };
      }

      const outcome = await unlock(candidate);
      if (outcome === 'incorrect') {
        return {
          success: false,
          fieldErrors: {
            passphrase: [
              createMessageError(runtimeMessages.passphraseIncorrect),
            ],
          },
        };
      }
      // Said once, when the passphrase is accepted here, unless Next is
      // already taking the participant on, or they have left the stage.
      if (mounted.current && !leaving.current) {
        // The form goes, so focus moves from it to the stage rather than to
        // the page.
        if (formRef.current?.contains(document.activeElement)) {
          surfaceRef.current?.focus({ preventScroll: true });
        }
        showToast({
          id: PASSPHRASE_ACCEPTED_TOAST_ID,
          variant: 'success',
          description: (
            <AppMessage message={interfaceMessages.passphraseAccepted} />
          ),
        });
      }
      return { success: true };
    },
    [unlock, showToast],
  );

  // The form's submit and the Next button can both ask for the check; while
  // one is under way, the other waits for its result instead of deriving the
  // key a second time.
  const handleSetPassphrase: FormSubmitHandler = useCallback(
    ({ passphrase: candidate }) => {
      if (checking.current) return checking.current;
      const attempt = checkPassphrase(candidate).finally(() => {
        checking.current = null;
      });
      checking.current = attempt;
      return attempt;
    },
    [checkPassphrase],
  );

  return (
    <>
      <EncryptionBackground thresholdPosition={unlocked ? 20 : 100} />
      <ScrollArea
        className="m-0 size-full"
        viewportClassName="scroll-py-(--interview-bottom-row)"
      >
        {/* oxlint-disable-next-line tailwindcss/no-conflicting-classes -- min-h-full deliberately overrides the interface utility's min-h-0, so the stage fills the scroll area */}
        <div className="interface mx-auto min-h-full max-w-[80ch] py-(--interview-bottom-row)">
          <MotionSurface
            ref={surfaceRef}
            // Takes focus from the form when the passphrase is accepted.
            tabIndex={-1}
            noContainer
            spacing="lg"
            shadow="lg"
            className="bg-surface/80 max-w-2xl backdrop-blur-xs outline-none"
            initial={{
              scale: 0.8,
              opacity: 0,
              y: 50,
            }}
            animate={{
              scale: 1,
              opacity: 1,
              y: 0,
            }}
            transition={{
              ...springs.settle,
              delay: 0.2,
            }}
          >
            <LocalizedMarkdown
              value={explanationText}
              allowedElements={ALLOWED_MARKDOWN_SECTION_TAGS}
            />

            {/* Once the passphrase is accepted, the form goes, and a toast
                says that it was accepted. */}
            <AnimatePresence>
              {!unlocked && (
                <motion.div
                  key="form"
                  initial={{ opacity: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={exitTween}
                >
                  <Surface className="mt-6" spacing="sm" shadow="sm">
                    <FormWithoutProvider
                      onSubmit={handleSetPassphrase}
                      ref={formRef}
                    >
                      {!choosing && (
                        <Paragraph>
                          <AppMessage message={lockedNotice} />
                        </Paragraph>
                      )}
                      <Field
                        component={PasswordField}
                        name="passphrase"
                        label={intl.formatMessage(runtimeMessages.passphrase)}
                        required
                        autoFocus
                        suppressPasswordManager
                        {...lengthRules}
                      />
                      {choosing && (
                        <Field
                          component={PasswordField}
                          name="passphrase-2"
                          label={intl.formatMessage(
                            interfaceMessages.confirmPassphrase,
                          )}
                          required
                          sameAs="passphrase"
                          suppressPasswordManager
                          {...lengthRules}
                        />
                      )}
                      <SubmitButton
                        key="submit"
                        aria-label="Submit"
                        type="submit"
                        icon={<ArrowRight className="rtl:rotate-180" />}
                        iconPosition="right"
                      >
                        <AppMessage message={commonMessages.continue} />
                      </SubmitButton>
                      <PassphraseCheckStatus className="mt-4" />
                    </FormWithoutProvider>
                  </Surface>
                </motion.div>
              )}
            </AnimatePresence>
          </MotionSurface>
        </div>
      </ScrollArea>
    </>
  );
}

export default function Anonymisation(props: AnonymisationProps) {
  return (
    <FormStoreProvider>
      <AnonymisationInner {...props} />
    </FormStoreProvider>
  );
}
