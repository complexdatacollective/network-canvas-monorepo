'use client';
import { motion, type Variants } from 'motion/react';
import {
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { createMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Form from '@codaco/fresco-ui/form/Form';
import { formMessages } from '@codaco/fresco-ui/form/hooks/useForm';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  FormSubmissionResult,
  FormSubmitHandler,
  ValidationContext,
} from '@codaco/fresco-ui/form/store/types';
import type { LocalizedString } from '@codaco/protocol-validation';
import type { EntityAttributesProperty, NcNode } from '@codaco/shared-consts';

import { StageChrome } from '../../../components/StageChrome';
import { formValuesToAttributePatch } from '../../../forms/formValuesToAttributePatch';
import { useValidationNetwork } from '../../../forms/useValidationNetwork';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { useStageSubjectName } from '../../../hooks/useStageSubjectName';
import {
  useContentLocale,
  useResolveLocalizedString,
} from '../../../localization/ProtocolLocalizationProvider';
import {
  getValidationContext,
  selectValidationMetadataForVariable,
  validationPropsFor,
} from '../../../selectors/forms';
import { getCodebookVariablesForSubjectType } from '../../../selectors/protocol';
import { getPromptAdditionalAttributes } from '../../../selectors/session';
import { useTrackWrite } from '../../../store/WritesInFlightContext';
import { interfaceMessages } from '../../messages';
import QuickAddField from './QuickAddField';

const containerVariants: Variants = {
  animate: {
    y: 0,
    opacity: 1,
    transition: {
      when: 'beforeChildren',
    },
  },
  initial: {
    y: '100%',
    opacity: 0,
    transition: {
      when: 'afterChildren',
    },
  },
};

/**
 * Counts each submission of the form it is rendered in as a save under way
 * from the moment it starts, while the name is still being checked, so leaving
 * the stage waits for it. Once the submission is over, it counts as stored
 * when `added` says the person was added.
 */
function TrackSubmissions({ added }: { added: RefObject<boolean> }) {
  const storeApi = useContext(FormStoreContext);
  const trackWrite = useTrackWrite();

  useEffect(() => {
    if (!storeApi) return undefined;
    let settle: ((stored: boolean) => void) | undefined;
    const unsubscribe = storeApi.subscribe((state, previous) => {
      if (state.isSubmitting === previous.isSubmitting) return;
      if (state.isSubmitting) {
        added.current = false;
        trackWrite(
          new Promise<boolean>((resolve) => {
            settle = resolve;
          }),
        );
        return;
      }
      settle?.(added.current);
      settle = undefined;
    });
    return () => {
      unsubscribe();
      settle?.(false);
    };
  }, [storeApi, trackWrite, added]);

  return null;
}

type QuickNodeFormProps = {
  disabled: boolean;
  targetVariable: string;
  /** What the field shows before anything is typed in it, as the stage
   * words it: it may name the stage's node type. */
  placeholder: LocalizedString;
  onShowForm?: () => void;
  addNode: (
    attributes: NcNode[EntityAttributesProperty],
  ) => Promise<FormSubmissionResult>;
};

const QuickNodeForm = ({
  disabled,
  targetVariable,
  placeholder,
  onShowForm,
  addNode,
}: QuickNodeFormProps) => {
  const intl = useAppIntl();
  const resolve = useResolveLocalizedString();
  const contentLocale = useContentLocale();
  const subjectName = useStageSubjectName();
  const newNodeAttributes = useStageSelector(getPromptAdditionalAttributes);
  const [successfulSubmissionCount, setSuccessfulSubmissionCount] = useState(0);
  const added = useRef(false);

  // Derive the target variable's validation props directly from its
  // codebook definition — quick-add renders its own QuickAddField and only
  // ever needs `.validation`, so this skips component resolution entirely
  // (see selectValidationMetadataForVariable).
  const stageVariables = useStageSelector(getCodebookVariablesForSubjectType);
  const targetValidationMetadata = selectValidationMetadataForVariable(
    stageVariables,
    targetVariable,
  );
  const validationProps = targetValidationMetadata
    ? validationPropsFor(targetValidationMetadata, (text) => resolve(text).text)
    : {};

  // Context-dependent rules resolve against the live network and this stage's
  // subject. Prompt-fixed attributes are the new node's sibling values even
  // though only the quick-add target is registered as a form field.
  // stageSubject is only ever null for stage types that carry no subject at
  // all (Information/Anonymisation/NarrativePedigree);
  // NameGenerator always has a node subject, so the undefined fallback here
  // is defensive only, matching the "Missing codebook entry" guard above.
  //
  // No `variableLabels`, deliberately, and this is the one screen where that is
  // the right answer rather than an omission. `QuickNodeForm` is only ever
  // reached on a NameGeneratorQuickAdd stage, whose schema carries no form: the
  // single control here is the quick-add variable, its placeholder is developer
  // copy, and the prompt-fixed `additionalAttributes` render nothing and carry
  // no text. The stage `prompt` names the whole nomination question, not any
  // one variable, so putting it in the map would produce "your answer to 'Who
  // do you turn to for advice?'" for a variable answered stages ago — and the
  // codebook variable's own `name` is a researcher identifier and may never
  // reach a participant. With nothing authored to offer, the comparison
  // validators' complete label-free sentences are the correct output.
  const baseValidationContext = useStageSelector(getValidationContext);
  // A new person, so the rules read only the others' stored answers.
  const { contextFor: validationNetworkFor } = useValidationNetwork(
    baseValidationContext,
    baseValidationContext.stageSubject,
    [targetVariable],
    undefined,
  );
  const validationNetwork = validationNetworkFor(targetVariable);
  const validationContext: ValidationContext | undefined =
    baseValidationContext.stageSubject
      ? {
          codebook: baseValidationContext.codebook,
          ...validationNetwork,
          stageSubject: baseValidationContext.stageSubject,
          currentEntityAttributes: newNodeAttributes,
        }
      : undefined;

  const handleSubmit: FormSubmitHandler = useCallback(
    async (values) => {
      if (disabled) {
        return {
          success: false,
          formErrors: [createMessageError(formMessages.submitFailed)],
        };
      }

      const patchResult = formValuesToAttributePatch(values, {
        fields: [targetVariable],
        shown: new Set([targetVariable]),
      });
      if (!patchResult.success) {
        return {
          success: false,
          formErrors: [createMessageError(formMessages.submitFailed)],
        };
      }

      const saved = await addNode({
        ...newNodeAttributes,
        ...patchResult.patch.set,
      });
      if (saved.success) {
        added.current = true;
        setSuccessfulSubmissionCount((count) => count + 1);
      }
      return saved;
    },
    [disabled, addNode, newNodeAttributes, targetVariable],
  );

  return (
    <StageChrome zone="clusterAction">
      <motion.div
        key="quick-add"
        // The navigation is screen-reader English; the name typed here is in
        // the interview's language.
        lang={contentLocale}
        variants={containerVariants}
        initial="initial"
        animate="animate"
        layout
        data-testid="quick-add-form"
      >
        <Form onSubmit={handleSubmit}>
          <TrackSubmissions added={added} />
          <QuickAddField
            name={targetVariable}
            disabled={disabled}
            // An attribute shows only text, so the values are written into
            // the sentence rather than marked out.
            placeholder={resolve(placeholder, { subject: subjectName }).text}
            hint={intl.formatMessage(interfaceMessages.quickAddHint)}
            onShowInput={onShowForm ?? undefined}
            successfulSubmissionCount={successfulSubmissionCount}
            {...validationProps}
            validationContext={validationContext}
          />
        </Form>
      </motion.div>
    </StageChrome>
  );
};

export default QuickNodeForm;
