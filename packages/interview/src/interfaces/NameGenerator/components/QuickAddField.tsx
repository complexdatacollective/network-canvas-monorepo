'use client';

import { Toggle } from '@base-ui/react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { AppErrorMessage } from '@codaco/app-i18n/react';
import type { ValidationPropsCatalogue } from '@codaco/fresco-ui/form/Field/types';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { useField } from '@codaco/fresco-ui/form/hooks/useField';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import Icon, { isInterviewerIconName } from '@codaco/fresco-ui/Icon';
import {
  labelVariants,
  type NodeColorSequence,
  truncateNodeLabel,
} from '@codaco/fresco-ui/Node';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  actionCircleClass,
  actionIconClass,
  actionPlusBadgeClass,
  actionPlusIconClass,
  clusterActionBadgeClass,
  clusterActionCircleClass,
  clusterActionPlusIconClass,
} from '../../../components/actionButtonVariants';
import { addButtonName } from '../../../components/addButtonName';
import { useCelebrate } from '../../../hooks/useCelebrate';
import { useCustomShapeSvgs } from '../../../hooks/useCustomShapeSvgs';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { getNodeIconName } from '../../../selectors/name-generator';
import {
  getNodeColorSelector,
  getNodeTypeDefinition,
  getPromptAdditionalAttributes,
  resolveNodeShape,
} from '../../../selectors/session';

function convertToNodeColor(color: NodeColorSequence): string {
  switch (color) {
    case 'node-color-seq-1':
      return 'node-1';
    case 'node-color-seq-2':
      return 'node-2';
    case 'node-color-seq-3':
      return 'node-3';
    case 'node-color-seq-4':
      return 'node-4';
    case 'node-color-seq-5':
      return 'node-5';
    case 'node-color-seq-6':
      return 'node-6';
    case 'node-color-seq-7':
      return 'node-7';
    case 'node-color-seq-8':
      return 'node-8';
    case 'custom':
      return 'node-custom';
    default:
      return color;
  }
}

type QuickAddFieldProps = {
  name: string;
  placeholder: string;
  /** The stage's line about finishing, shown beside the field. */
  /** The line under the field once it has been open a while. */
  hint: string;
  disabled: boolean;
  onShowInput?: () => void;
  /**
   * Monotonically increasing count of successful parent submissions.
   *
   * QuickNodeForm supplies this because adding a node updates the live
   * validation context before the form finishes submitting. That update
   * re-registers the field and can reset `meta.isValid`, so the field cannot
   * infer submission success from its post-submit validation state.
   */
  successfulSubmissionCount?: number;
  /**
   * Context required for context-dependent validations like unique, sameAs,
   * etc. — forwarded to useField exactly as Field forwards it.
   */
  validationContext?: ValidationContext;
} & Partial<ValidationPropsCatalogue>;

export default function QuickAddField({
  placeholder,
  name: targetVariable,
  disabled,
  onShowInput,
  successfulSubmissionCount,
  validationContext,
  hint,
  ...validationProps
}: QuickAddFieldProps) {
  const [checked, setChecked] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [submissionCount, setSubmissionCount] = useState(0);

  const { id, meta, fieldProps } = useField({
    name: targetVariable,
    nameMode: 'opaque',
    initialValue: '',
    disabled,
    validateOnChange: true,
    validateOnChangeDelay: 0,
    validationContext,
    ...validationProps,
  });

  const isFormSubmitting = useFormStore((state) => state.isSubmitting);
  const pathOperations = useFormStore((state) => state.pathOperations);
  const resetFormField = useFormStore((state) => state.resetField);
  const wasSubmittingRef = useRef(false);
  // Set while the field's own name is being added and, if that add is
  // refused, until the field is enabled again.
  const keepOpenRef = useRef(false);
  const explicitSuccessPendingRef = useRef(false);
  const previousSuccessfulSubmissionCountRef = useRef(
    successfulSubmissionCount,
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const circleRef = useRef<HTMLDivElement>(null);
  const celebrate = useCelebrate(circleRef, { particles: true });

  const resetAfterSuccessfulSubmission = useCallback(() => {
    // A successful write starts a fresh entry rather than entering a new,
    // invalid blank value. Resetting restores the field's initial value and
    // clears its dirty/blurred/error state without running required validation.
    if (pathOperations) {
      pathOperations.resetField([targetVariable]);
    } else {
      resetFormField(targetVariable);
    }
    keepOpenRef.current = false;
    setSubmissionCount((count) => count + 1);
    setShowErrors(false);
    celebrate();
  }, [pathOperations, resetFormField, targetVariable, celebrate]);

  useEffect(() => {
    if (
      successfulSubmissionCount === undefined ||
      successfulSubmissionCount === previousSuccessfulSubmissionCountRef.current
    ) {
      return;
    }

    previousSuccessfulSubmissionCountRef.current = successfulSubmissionCount;
    explicitSuccessPendingRef.current = true;
    resetAfterSuccessfulSubmission();
  }, [successfulSubmissionCount, resetAfterSuccessfulSubmission]);

  // Reset field (but stay open) when form submission succeeds, or show
  // validation errors on failed submission attempts. Standalone consumers
  // (stories and focused tests) fall back to observing the submitting state.
  useEffect(() => {
    if (isFormSubmitting && !wasSubmittingRef.current) {
      keepOpenRef.current = true;
    }
    // Detect transition from submitting to not submitting
    if (wasSubmittingRef.current && !isFormSubmitting) {
      if (explicitSuccessPendingRef.current) {
        explicitSuccessPendingRef.current = false;
      } else if (
        successfulSubmissionCount === undefined &&
        meta.isValid &&
        fieldProps.value
      ) {
        // Standalone QuickAddField consumers do not have a parent success
        // counter. Preserve the original inference for them.
        // oxlint-disable-next-line react/set-state-in-effect -- the end of a submission is seen only as a change in the form store
        resetAfterSuccessfulSubmission();
      } else {
        setShowErrors(true);
      }
      inputRef.current?.focus();
    }
    wasSubmittingRef.current = isFormSubmitting;
  }, [
    isFormSubmitting,
    meta.isValid,
    fieldProps.value,
    resetAfterSuccessfulSubmission,
    successfulSubmissionCount,
  ]);

  // The stored value is verbatim, so it is shown only if it is text.
  const typedText =
    typeof fieldProps.value === 'string' ? fieldProps.value : undefined;

  const handleChange = useCallback(
    (value: string | undefined) => {
      fieldProps.onChange(value);
    },
    [fieldProps],
  );

  const resetField = () => {
    setChecked(false);
    fieldProps.onChange('');
  };

  const handleBlur = useCallback(
    (e: React.FocusEvent) => {
      // The form disables its fields while a submission is in flight, and
      // WebKit blurs a focused control the moment it becomes disabled. That
      // blur is not the user leaving the field, so it must not close it —
      // the submit-complete effect above restores focus once re-enabled.
      if (e.target instanceof HTMLInputElement && e.target.disabled) {
        return;
      }
      if (buttonRef.current?.contains(e.relatedTarget)) {
        return;
      }
      resetField();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies -- resetField only closes and empties the field, as the one from the first render does
    [],
  );

  const showInput = () => {
    onShowInput?.();
    setChecked(true);
  };

  const nodeColor = useStageSelector(getNodeColorSelector);
  const nodeTypeDefinition = useStageSelector(getNodeTypeDefinition);
  const newNodeAttributes = useStageSelector(getPromptAdditionalAttributes);
  const icon = useStageSelector(getNodeIconName);
  const shapeSvgs = useCustomShapeSvgs();

  // When open, the toggle previews the node being created, so it takes the
  // shape the new node will have (resolved against the prompt's additional
  // attributes, which are the only attributes set at creation time).
  const nodeShape = nodeTypeDefinition
    ? resolveNodeShape(nodeTypeDefinition, newNodeAttributes, shapeSvgs)
    : 'circle';

  // Close form when disabled. A name being added can itself disable the field
  // (it takes the stage's last place), so the field closes only once that add
  // has succeeded. If it is refused, the field stays open with the name in it,
  // and takes focus back once it is enabled.
  useEffect(() => {
    if (isFormSubmitting) return;
    if (!disabled) {
      if (keepOpenRef.current) {
        keepOpenRef.current = false;
        if (document.activeElement === document.body) {
          inputRef.current?.focus();
        }
      }
      return;
    }
    if (!keepOpenRef.current) {
      setChecked(false);
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- submissionCount is a trigger: a successful add clears keepOpenRef, and a disabled field must then close
  }, [disabled, isFormSubmitting, submissionCount]);

  useEffect(() => {
    // Show a usage hint after 5s if the user hasn't pressed Enter yet.
    // Once the user has submitted successfully, they know the workflow.
    // Typing resets the timer.
    if (!checked || submissionCount > 0) {
      // oxlint-disable-next-line react/set-state-in-effect -- the hint follows the timer below, so it is hidden where the timer is not started
      setShowTooltip(false);
      return undefined;
    }

    setShowTooltip(false);

    const timer = setTimeout(() => {
      setShowTooltip(true);
    }, 5000);

    return () => {
      clearTimeout(timer);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- fieldProps.value is a trigger: typing restarts the timer
  }, [checked, submissionCount, fieldProps.value]);

  return (
    // The field opens in the navigation, before the button, widening it.
    <motion.div className="relative flex items-center gap-2">
      <AnimatePresence>
        {checked && (
          <motion.div
            // Grows from the button towards the start, widening the
            // navigation around it.
            className="overflow-hidden"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
          >
            <div className="w-72 max-w-[calc(100vw-var(--spacing)*60)] p-1.5">
              <Tooltip open={showErrors && !!meta.errors?.length}>
                <TooltipTrigger render={<div className="w-full" />}>
                  <Tooltip open={showTooltip && !showErrors}>
                    <TooltipTrigger render={<div className="w-full" />}>
                      <InputField
                        ref={inputRef}
                        type="text"
                        autoFocus
                        placeholder={placeholder}
                        // Not wrapped in a BaseField, so nothing renders a
                        // label for it: it is named by the researcher's own
                        // words asking for a name.
                        aria-label={placeholder}
                        id={id}
                        name={targetVariable}
                        data-testid="quick-add-input"
                        {...fieldProps}
                        className="w-full"
                        value={typedText}
                        onChange={handleChange}
                        onBlur={handleBlur}
                      />
                    </TooltipTrigger>
                    <TooltipContent
                      align="center"
                      className="max-w-md text-sm"
                      sideOffset={25}
                    >
                      {hint}
                    </TooltipContent>
                  </Tooltip>
                </TooltipTrigger>
                <TooltipContent
                  align="center"
                  className="bg-destructive text-destructive-contrast max-w-md text-sm"
                  arrowClassName="[&_path]:fill-destructive"
                  sideOffset={10}
                >
                  {meta.errors?.[0] && (
                    <Paragraph margin="none">
                      <AppErrorMessage error={meta.errors[0]} />
                    </Paragraph>
                  )}
                </TooltipContent>
              </Tooltip>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Toggle
        pressed={checked}
        onPressedChange={(pressed) => {
          if (pressed) {
            showInput();
          } else if (!isFormSubmitting) {
            // While a name is being checked and added the field stays open,
            // so a refusal is shown, and the name kept, where it was entered.
            resetField();
          }
        }}
        disabled={disabled}
        render={
          <button
            type="button"
            ref={buttonRef}
            aria-label={checked ? 'Quick add input' : addButtonName(icon)}
            // Open, the button shows the name being typed, which is not
            // English; closed, it holds only the icon.
            lang={checked ? undefined : 'en'}
            className="focusable relative block aspect-square size-20 rounded-full"
            data-testid="quick-add-toggle"
          >
            <motion.div
              ref={circleRef}
              data-toggle-circle
              className={cx(
                actionCircleClass,
                clusterActionCircleClass,
                'relative aspect-square transition-[background-color,filter,border-radius,rotate,scale] duration-300',
                checked && nodeShape !== 'circle' && 'rounded',
                checked && nodeShape === 'diamond' && 'scale-[0.85] rotate-45',
                disabled ? 'cursor-not-allowed saturate-0' : 'cursor-pointer',
              )}
              style={{
                backgroundColor: checked
                  ? `var(--${convertToNodeColor(nodeColor)})`
                  : 'var(--primary)',
              }}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {checked ? (
                  <motion.div
                    key="check"
                    initial={{ y: '-100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '-100%' }}
                    className={cx(
                      'flex h-full w-full items-center justify-center',
                      // Counter-rotate content inside the rotated diamond,
                      // mirroring the Node component's treatment.
                      nodeShape === 'diamond' && 'scale-[1.176] -rotate-45',
                    )}
                  >
                    {typedText ? (
                      // This live preview has no fit ladder, so it opts into
                      // emergency breaking to keep the input inside the shape
                      // while it is being typed.
                      <span
                        className={labelVariants({
                          className: 'wrap-anywhere',
                        })}
                      >
                        {truncateNodeLabel(typedText)}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2].map((i) => (
                          <motion.div
                            key={i}
                            className="size-2.5 rounded-full bg-white"
                            animate={{ y: [0, -6, 0] }}
                            transition={{
                              duration: 0.6,
                              repeat: Number.POSITIVE_INFINITY,
                              delay: i * 0.15,
                              ease: 'easeInOut',
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="plus"
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    className="flex h-full items-center justify-center"
                  >
                    {isInterviewerIconName(icon) && (
                      <Icon
                        name={icon}
                        className={actionIconClass}
                        aria-hidden
                      />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
            <motion.div
              className={cx(actionPlusBadgeClass, clusterActionBadgeClass)}
              animate={
                !checked || meta.isValid
                  ? { scale: 1, opacity: 1, rotate: 0 }
                  : { scale: 0, opacity: 0, rotate: 180 }
              }
            >
              <Plus
                className={cx(actionPlusIconClass, clusterActionPlusIconClass)}
              />
            </motion.div>
          </button>
        }
      />
    </motion.div>
  );
}
