'use client';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { createMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Form from '@codaco/fresco-ui/form/Form';
import { formMessages } from '@codaco/fresco-ui/form/hooks/useForm';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import type {
  FormSubmissionResult,
  FormSubmitHandler,
} from '@codaco/fresco-ui/form/store/types';
import Icon, { isInterviewerIconName } from '@codaco/fresco-ui/Icon';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { Form as TForm } from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  type EntityPrimaryKey,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { useTrack } from '../../../analytics/useTrack';
import {
  actionCircleVariants,
  actionIconClass,
  actionPlusBadgeVariants,
  actionPlusIconClass,
} from '../../../components/actionButtonVariants';
import { addButtonName } from '../../../components/addButtonName';
import PassphraseEntry from '../../../components/PassphraseEntry';
import { useCurrentStep } from '../../../contexts/CurrentStepContext';
import { useFormDocument } from '../../../forms/useFormDocument';
import useProtocolForm from '../../../forms/useProtocolForm';
import { writeSubmissionResult } from '../../../forms/writeSubmissionResult';
import { useCelebrate } from '../../../hooks/useCelebrate';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { LocalizedText } from '../../../localization/LocalizedText';
import { getNodeIconName } from '../../../selectors/name-generator';
import { getCodebookVariablesForSubjectType } from '../../../selectors/protocol';
import { getPromptAdditionalAttributes } from '../../../selectors/session';
import type { AttributePatch } from '../../../store/entityAttributePatch';
import { updateNode as updateNodeAction } from '../../../store/modules/session';
import { useAppDispatch } from '../../../store/store';
import { useProtectedFormValues } from '../../Anonymisation/useProtectedFormValues';
import AddCornerShade from './AddCornerShade';

type NodeFormProps = {
  selectedNode: NcNode | null;
  form: TForm;
  disabled: boolean;
  onClose: () => void;
  addNode: (
    attributes: NcNode[EntityAttributesProperty],
  ) => Promise<FormSubmissionResult>;
};

/**
 * Tells the dialog whether the form inside it is submitting. The form's store
 * lives inside the dialog, so that each opening starts afresh, which leaves
 * the dialog's own controls outside it.
 */
function SubmittingObserver({
  onChange,
}: {
  onChange: (submitting: boolean) => void;
}) {
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  useLayoutEffect(() => {
    onChange(isSubmitting);
    return () => onChange(false);
  }, [isSubmitting, onChange]);
  return null;
}

const NodeForm = (props: NodeFormProps) => {
  const intl = useAppIntl();
  const { selectedNode, form, disabled, onClose, addNode } = props;

  const newNodeAttributes = useStageSelector(getPromptAdditionalAttributes);
  const icon = useStageSelector(getNodeIconName);
  const variables = useStageSelector(getCodebookVariablesForSubjectType);

  const [show, setShow] = useState(false);
  // Leaving would be read as not saving while the save still lands, and a
  // second submission would add the person twice, so neither is offered until
  // the submission settles.
  const [submitting, setSubmitting] = useState(false);

  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();
  const track = useTrack();

  const circleRef = useRef<HTMLDivElement>(null);
  const celebrate = useCelebrate(circleRef, { particles: true });

  const updateNode = useCallback(
    (payload: {
      nodeId: NcNode[EntityPrimaryKey];
      newModelData?: Record<string, unknown>;
      attributePatch: AttributePatch;
    }) => dispatch(updateNodeAction({ ...payload, currentStep })),
    [dispatch, currentStep],
  );

  // When a selected node is passed in, we are editing an existing node.
  // We need to show the form and populate it with the node's data. Compared
  // during render rather than in an effect, so the form opens in the same
  // frame the node is handed to it.
  // Seeded `null`, not `selectedNode`: the effect this replaces ran on mount,
  // so a NodeForm mounted with a node already selected opened straight into
  // the edit form. Seeding the current value would skip that first run and
  // leave such a mount showing a closed dialog.
  const [openedForNode, setOpenedForNode] = useState<NcNode | null>(null);
  if (openedForNode !== selectedNode) {
    setOpenedForNode(selectedNode);
    if (selectedNode) {
      setShow(true);
    }
  }

  const previousShowRef = useRef(false);
  useEffect(() => {
    if (show && !previousShowRef.current) {
      track(
        'node_form_opened',
        selectedNode ? { node_id: selectedNode[entityPrimaryKeyProperty] } : {},
      );
    }
    previousShowRef.current = show;
  }, [show, selectedNode, track]);

  const handleClose = useCallback(() => {
    track(
      'node_form_dismissed_without_save',
      selectedNode ? { node_id: selectedNode[entityPrimaryKeyProperty] } : {},
    );
    setShow(false);
    onClose();
  }, [onClose, selectedNode, track]);

  const variants = {
    initial: { opacity: 0, y: '100%' },
    animate: {
      opacity: 1,
      y: 0,
    },
  };

  // An edited person's encrypted answers are decrypted before the form opens,
  // and the form does not open at all until the passphrase has been entered.
  // Only the questions the form asks in the language shown count: one that
  // only another language's text asks is neither shown nor saved.
  const { fields } = useFormDocument(form);
  const editing = useProtectedFormValues(selectedNode, fields, variables);
  const editingLocked = selectedNode !== null && editing.status === 'locked';
  // Closed during render, so a locked person's form is never shown open; the
  // host is told once that commits.
  if (editingLocked && show) {
    setShow(false);
  }
  useEffect(() => {
    if (!editingLocked) return;
    onClose();
  }, [editingLocked, onClose]);

  const edited =
    selectedNode && editing.status === 'ready' ? editing : undefined;

  const { formContent, toAttributePatch, passphraseNeeded } = useProtocolForm({
    form,
    autoFocus: true,
    initialValues: edited?.values,
    currentEntityId: selectedNode?.[entityPrimaryKeyProperty],
    unavailableVariables: edited?.unavailable,
    // A new person is created with the prompt's attributes, which the
    // form's text can show while they are added.
    newEntityAttributes: newNodeAttributes,
  });

  const handleSubmit: FormSubmitHandler = useCallback(
    async (values) => {
      const patchResult = toAttributePatch(values);

      if (!patchResult.success) {
        return {
          success: false,
          formErrors: [createMessageError(formMessages.submitFailed)],
        };
      }

      const isNewNode = !selectedNode;

      const saved = isNewNode
        ? await addNode({ ...newNodeAttributes, ...patchResult.patch.set })
        : writeSubmissionResult(
            await updateNode({
              nodeId: selectedNode[entityPrimaryKeyProperty],
              attributePatch: patchResult.patch,
            }),
          );
      if (!saved.success) return saved;

      setShow(false);
      onClose();

      if (isNewNode) {
        celebrate();
      }

      return { success: true };
    },
    [
      toAttributePatch,
      selectedNode,
      addNode,
      newNodeAttributes,
      updateNode,
      onClose,
      celebrate,
    ],
  );

  return (
    <>
      <AddCornerShade />
      <AnimatePresence>
        <motion.div
          key="add-button"
          className="absolute inset-e-12 bottom-4 z-20"
          variants={variants}
        >
          <button
            type="button"
            onClick={() => setShow(true)}
            disabled={disabled}
            aria-label={addButtonName(icon)}
            lang="en"
            className="focusable relative aspect-square size-28 rounded-full"
          >
            <motion.div
              ref={circleRef}
              data-toggle-circle
              className={cx(
                actionCircleVariants(),
                'relative aspect-square size-28 transition-[background-color,filter] duration-300',
                disabled ? 'cursor-not-allowed saturate-0' : 'cursor-pointer',
              )}
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <motion.div className="flex h-full items-center justify-center">
                {isInterviewerIconName(icon) && (
                  <Icon name={icon} className={actionIconClass} aria-hidden />
                )}
              </motion.div>
            </motion.div>
            <motion.div className={actionPlusBadgeVariants()}>
              <Plus className={actionPlusIconClass} />
            </motion.div>
          </button>
        </motion.div>
      </AnimatePresence>
      <Dialog
        open={show && editing.status === 'ready'}
        title={<LocalizedText value={form.title} render={<span />} />}
        closeDialog={handleClose}
        dismissible={!submitting}
        footer={
          <Button
            key="submit"
            type="submit"
            form="node-form"
            aria-label={intl.formatMessage(commonMessages.done)}
            color="primary"
            disabled={submitting}
          >
            {intl.formatMessage(commonMessages.done)}
          </Button>
        }
      >
        <Form
          id="node-form"
          onSubmit={handleSubmit}
          className="phone-landscape:min-w-sm desktop:min-w-md w-full"
        >
          <SubmittingObserver onChange={setSubmitting} />
          <PassphraseEntry needed={passphraseNeeded} />
          {formContent}
        </Form>
      </Dialog>
    </>
  );
};

export default NodeForm;
