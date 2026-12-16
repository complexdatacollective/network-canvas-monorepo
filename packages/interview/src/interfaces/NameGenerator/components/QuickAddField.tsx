'use client';

import { Toggle } from '@base-ui/react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  AppErrorMessage,
  AppMessage,
  useAppIntl,
} from '@codaco/app-i18n/react';
import type { ValidationPropsCatalogue } from '@codaco/fresco-ui/form/Field/types';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import { useField } from '@codaco/fresco-ui/form/hooks/useField';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  FormSubmitHandler,
  ValidationContext,
} from '@codaco/fresco-ui/form/store/types';
import Icon, { type InterviewerIconName } from '@codaco/fresco-ui/Icon';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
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
  actionCircleVariants,
  actionIconClass,
  actionPlusBadgeVariants,
  actionPlusIconClass,
} from '../../../components/actionButtonVariants';
import { useCelebrate } from '../../../hooks/useCelebrate';
import { useStageSelector } from '../../../hooks/useStageSelector';
import {
  getCanAddMultipleNodes,
  getNodeIconName,
} from '../../../selectors/name-generator';
import {
  getNodeColorSelector,
  getNodeTypeDefinition,
  getPromptAdditionalAttributes,
  resolveNodeShape,
} from '../../../selectors/session';
import { useTrackWrite } from '../../../store/WritesInFlightContext';
import { interfaceMessages } from '../../messages';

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
  disabled: boolean;
  onShowInput?: () => void;
  /**
   * Adds a person with the name entered, resolving whether they were added.
   * The field clears for the next name only when this says so; a name it
   * refuses stays, with the reason shown.
   */
  onAdd: FormSubmitHandler;
  /**
   * Context required for context-dependent validations like unique, sameAs,
   * etc. — forwarded to useField exactly as Field forwards it.
   */
  validationContext?: ValidationContext;
} & Partial<ValidationPropsCatalogue>;

const renderEnterKey = (chunks: ReactNode[]) => <kbd>{chunks}</kbd>;

export default function QuickAddField(props: QuickAddFieldProps) {
  return (
    <FormStoreProvider>
      <QuickAddForm {...props} />
    </FormStoreProvider>
  );
}

function QuickAddForm({
  placeholder,
  name: targetVariable,
  disabled,
  onShowInput,
  onAdd,
  validationContext,
  ...validationProps
}: QuickAddFieldProps) {
  const intl = useAppIntl();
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

  const storeApi = useContext(FormStoreContext);
  const trackWrite = useTrackWrite();
  const isFormSubmitting = useFormStore((state) => state.isSubmitting);
  const pathOperations = useFormStore((state) => state.pathOperations);
  const resetFormField = useFormStore((state) => state.resetField);
  const wasSubmittingRef = useRef(false);
  // Set while the field's own name is being added and, if that add is
  // refused, until the field is enabled again.
  const keepOpenRef = useRef(false);
  // Whether the submission under way has added the person. Only the add's own
  // answer sets it: a name its rules refuse never reaches the add.
  const addedRef = useRef(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const circleRef = useRef<HTMLDivElement>(null);
  const celebrate = useCelebrate(circleRef, { particles: true });

  const handleSubmit: FormSubmitHandler = async (values) => {
    const result = await onAdd(values);
    if (result.success) {
      addedRef.current = true;
      keepOpenRef.current = false;
      // A fresh entry rather than a new, invalid blank value: resetting
      // restores the initial value and clears dirty/blurred/error state
      // without running required validation.
      if (pathOperations) {
        pathOperations.resetField([targetVariable]);
      } else {
        resetFormField(targetVariable);
      }
      setSubmissionCount((count) => count + 1);
      setShowErrors(false);
      celebrate();
    }
    return result;
  };

  // Each submission counts as a save under way from the moment it starts,
  // while the name is still being checked, so leaving the stage waits for it.
  // Its start and end are read from the store updates that make them, not from
  // a later render, so they always bracket the add's answer.
  useEffect(() => {
    if (!storeApi) return;
    let settle: ((stored: boolean) => void) | undefined;
    const unsubscribe = storeApi.subscribe((state, previous) => {
      if (state.isSubmitting === previous.isSubmitting) return;
      if (state.isSubmitting) {
        addedRef.current = false;
        keepOpenRef.current = true;
        trackWrite(
          new Promise<boolean>((resolve) => {
            settle = resolve;
          }),
        );
        return;
      }
      settle?.(addedRef.current);
      settle = undefined;
      if (!addedRef.current) setShowErrors(true);
    });
    return () => {
      unsubscribe();
      settle?.(false);
    };
  }, [storeApi, trackWrite]);

  // The input is disabled while a name is added, so focus returns to it once
  // the submission is over.
  useEffect(() => {
    if (wasSubmittingRef.current && !isFormSubmitting) {
      inputRef.current?.focus();
    }
    wasSubmittingRef.current = isFormSubmitting;
  }, [isFormSubmitting]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const canAddMultiple = useStageSelector(getCanAddMultipleNodes);

  // When open, the toggle previews the node being created, so it takes the
  // shape the new node will have (resolved against the prompt's additional
  // attributes, which are the only attributes set at creation time).
  const nodeShape = nodeTypeDefinition
    ? resolveNodeShape(nodeTypeDefinition.shape, newNodeAttributes)
    : 'circle';

  // The input is not wrapped in a BaseField, so nothing renders a label
  // element for it and `useField` names none (see `renderedElements`): the
  // control carries its own name. The entity label is what the participant is
  // being asked for ("Person name"); the placeholder is an instruction, so it
  // is only the fallback when the codebook type is unavailable.
  const inputLabel = nodeTypeDefinition
    ? intl.formatMessage(interfaceMessages.entityName, {
        entityLabel: nodeTypeDefinition.name,
      })
    : placeholder;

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
  }, [disabled, isFormSubmitting, submissionCount]);

  useEffect(() => {
    // Show a usage hint after 5s if the user hasn't pressed Enter yet.
    // Once the user has submitted successfully, they know the workflow.
    // Typing resets the timer.
    if (!checked || submissionCount > 0) {
      setShowTooltip(false);
      return;
    }

    setShowTooltip(false);

    const timer = setTimeout(() => {
      setShowTooltip(true);
    }, 5000);

    return () => {
      clearTimeout(timer);
    };
  }, [checked, submissionCount, fieldProps.value]);

  return (
    <FormWithoutProvider onSubmit={handleSubmit}>
      <motion.div className="relative flex items-center gap-4">
        <AnimatePresence>
          {checked && (
            <MotionSurface
              noContainer
              className="w-96 rounded-full shadow-xl"
              initial={{ opacity: 0, x: '15%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '15%' }}
            >
              <Tooltip open={showErrors && !!meta.errors?.length}>
                <TooltipTrigger render={<div className="w-full" />}>
                  <Tooltip open={showTooltip && !showErrors}>
                    <TooltipTrigger render={<div className="w-full" />}>
                      <InputField
                        ref={inputRef}
                        type="text"
                        autoFocus
                        placeholder={placeholder}
                        aria-label={inputLabel}
                        id={id}
                        name={targetVariable}
                        data-testid="quick-add-input"
                        {...fieldProps}
                        className="w-full"
                        value={fieldProps.value as string}
                        onChange={handleChange}
                        onBlur={handleBlur}
                      />
                    </TooltipTrigger>
                    <TooltipContent
                      align="center"
                      className="max-w-md text-sm"
                      sideOffset={25}
                    >
                      <AppMessage
                        message={
                          canAddMultiple
                            ? interfaceMessages.quickAddMultipleInstructions
                            : interfaceMessages.quickAddInstructions
                        }
                        values={{ kbd: renderEnterKey }}
                      />
                    </TooltipContent>
                  </Tooltip>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  align="center"
                  className="bg-destructive text-destructive-contrast [&_svg_path]:fill-destructive max-w-md text-sm"
                  sideOffset={10}
                >
                  {meta.errors?.[0] && (
                    <Paragraph margin="none">
                      <AppErrorMessage error={meta.errors[0]} />
                    </Paragraph>
                  )}
                </TooltipContent>
              </Tooltip>
            </MotionSurface>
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
              aria-label={
                checked
                  ? intl.formatMessage(interfaceMessages.quickAddInput)
                  : undefined
              }
              className="focusable relative aspect-square size-28 rounded-full"
              data-testid="quick-add-toggle"
            >
              <motion.div
                ref={circleRef}
                data-toggle-circle
                className={cx(
                  actionCircleVariants(),
                  'relative aspect-square size-28 transition-[background-color,filter,border-radius,rotate,scale] duration-300',
                  checked && nodeShape !== 'circle' && 'rounded',
                  checked &&
                    nodeShape === 'diamond' &&
                    'scale-[0.85] rotate-45',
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
                      {fieldProps.value ? (
                        // This live preview has no fit ladder, so it opts into
                        // emergency breaking to keep the input inside the shape
                        // while it is being typed.
                        <span
                          className={labelVariants({
                            className: 'wrap-anywhere',
                          })}
                        >
                          {truncateNodeLabel(fieldProps.value as string)}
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
                      <Icon
                        name={icon as InterviewerIconName}
                        className={actionIconClass}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
              <motion.div
                className={actionPlusBadgeVariants()}
                animate={
                  !checked || meta.isValid
                    ? { scale: 1, opacity: 1, rotate: 0 }
                    : { scale: 0, opacity: 0, rotate: 180 }
                }
              >
                <Plus className={actionPlusIconClass} />
              </motion.div>
            </button>
          }
        />
      </motion.div>
    </FormWithoutProvider>
  );
}
