import { isEqual } from 'es-toolkit';
import { useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import {
  codebookTextOf,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import type { ValueEditorProps } from '../fields/dynamicText/codebookDefinitionSlot.ts';
import { useDynamicTextEnvironment } from '../fields/dynamicText/editorEnvironment.ts';
import { labelDraftOf, LabelField } from '../fields/dynamicText/LabelField.tsx';
import {
  nodeTypeChoiceMessages,
  NodeTypeChoices,
} from '../fields/dynamicText/NodeTypeChoice.tsx';
import { labelWordingMessages } from '../fields/dynamicText/WordingPopover.tsx';
import DialogForm, { type DialogFormErrors } from '../form/DialogForm.tsx';
import { codebookDefinitionProblems } from '../localization/dynamicAttributeProblems.ts';
import { useCodebookDynamicAttributes } from '../localization/useCodebookDynamicAttributes.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { entryOf, recordOf } from './codebookOwners.ts';

const messages = defineMessages({
  label: {
    id: 'protocolBuilder.labelDialog.label',
    defaultMessage: 'Label',
    description:
      'Name of the field of the dialog in which the researcher edits the label of a node type: the text shown on each of its nodes during the interview. The dialog opens when the researcher selects a label pill in a text editor.',
  },
  placeholder: {
    id: 'protocolBuilder.labelSection.placeholder',
    defaultMessage:
      'Write the label, or insert attributes and conditional text from the toolbar…',
    description:
      'Placeholder in the empty editor of a node type’s label. The toolbar above the editor has an Insert button, whose menu contains Attribute and Conditional text.',
  },
});

/** Returns the keyboard to the text that the pill `anchor` is in. */
const focusTextOf = (anchor: Element | null) => (): HTMLElement | null => {
  const text = anchor?.closest('[contenteditable="true"]') ?? anchor;
  return text instanceof HTMLElement && text.isConnected ? text : null;
};

/**
 * The conditions or functions of `draft` that the dialog changed or added
 * since it opened, and those that the codebook no longer has. The rest are
 * left as the codebook has them now: a change made to them elsewhere, such as
 * to a rule of a dynamic attribute, stays.
 */
const ownDefinitions = (
  draft: unknown,
  opened: unknown,
  stored: unknown,
): Record<string, unknown> => {
  const before = recordOf(opened);
  const now = recordOf(stored);
  return Object.fromEntries(
    Object.entries(recordOf(draft)).filter(
      ([id, definition]) =>
        !Object.hasOwn(now, id) || !isEqual(definition, before[id]),
    ),
  );
};

/**
 * The dialog that a node's Label pill in text opens (`LabelEditor` of
 * `CodebookDefinitionSlot`): the Label of the node's type, with a note that it
 * is the label of every node of the type. Save writes the Label, with the
 * conditions and functions that it reads (`useCodebookDynamicAttributes`):
 * with the stage inside a stage editor, and to the codebook elsewhere. Cancel
 * changes nothing. In text that cannot be edited it only shows the Label.
 *
 * For an end of an edge, whose node can be of any type, a dialog first asks
 * which node type's Label to edit: the types that the protocol's stages
 * connect with the edge type (`edgeEndNodeTypes`), or every node type where
 * none does.
 */
export function LabelDialog({
  anchor,
  open,
  onOpenChange,
  valueName,
}: ValueEditorProps) {
  const intl = useAppIntl();
  const { codebook, orderedStages } = useProtocolContext();
  const { entities } = useDynamicTextEnvironment();
  const [chosenType, setChosenType] = useState<string>();
  const parsed = parseDynamicValueName(valueName);
  if (parsed?.kind !== 'label') return null;
  const { role } = parsed;
  const nodeType =
    entities.find((entity) => entity.role === role)?.type ?? chosenType;
  const close = () => onOpenChange(false);
  const finalFocus = focusTextOf(anchor);

  if (nodeType === undefined) {
    return (
      <Dialog
        open={open}
        closeDialog={close}
        title={intl.formatMessage(nodeTypeChoiceMessages.chooseTitle)}
        finalFocus={finalFocus}
        footer={
          <Button onClick={close}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
        }
      >
        <NodeTypeChoices
          end={role === 'edgeFrom' ? 'first' : 'second'}
          edgeType={entities.find((entity) => entity.role === 'edge')?.type}
          source={{
            codebook,
            stages: orderedStages,
            stageName: (stageId) =>
              orderedStages.find(({ id }) => id === stageId)?.label ?? '',
          }}
          onChoose={setChosenType}
        />
      </Dialog>
    );
  }
  return (
    <NodeTypeLabelDialog
      nodeType={nodeType}
      open={open}
      onClose={close}
      finalFocus={finalFocus}
    />
  );
}

function NodeTypeLabelDialog({
  nodeType,
  open,
  onClose,
  finalFocus,
}: Readonly<{
  nodeType: string;
  open: boolean;
  onClose: () => void;
  finalFocus: () => HTMLElement | null;
}>) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const { saveLabel } = useCodebookDynamicAttributes();
  // Text that cannot be edited opens its Labels to read only.
  const { editable } = useDynamicTextEnvironment();
  const stored = recordOf(entryOf<unknown>(codebook.node, nodeType));
  // The Label as the dialog opened. Only the researcher's own changes are
  // written: `stored` is read again on every render, and a change made
  // elsewhere meanwhile is not one of them.
  const [opened] = useState(() => ({ label: labelDraftOf(stored) }));
  const definitionsIn = (draft: Readonly<Record<string, unknown>>) => ({
    conditions: ownDefinitions(
      draft.conditions,
      opened.label.conditions,
      stored.conditions,
    ),
    functions: ownDefinitions(
      draft.functions,
      opened.label.functions,
      stored.functions,
    ),
  });
  const type = typeof stored.name === 'string' ? stored.name : nodeType;
  const title = intl.formatMessage(labelWordingMessages.labelTitle, { type });
  const note = (
    <Alert variant="info">
      <AlertDescription>
        {intl.formatMessage(labelWordingMessages.everyNode, { type })}
      </AlertDescription>
    </Alert>
  );
  const field = {
    name: 'label',
    label: intl.formatMessage(messages.label),
    placeholder: intl.formatMessage(messages.placeholder),
    nodeType,
    stored,
  };

  if (!editable) {
    return (
      <Dialog
        open={open}
        closeDialog={onClose}
        title={title}
        finalFocus={finalFocus}
        footer={
          <Button onClick={onClose}>
            {intl.formatMessage(commonMessages.close)}
          </Button>
        }
      >
        {note}
        <UnconnectedField
          {...field}
          component={LabelField}
          value={labelDraftOf(stored)}
          readOnly
        />
      </Dialog>
    );
  }

  return (
    <DialogForm
      formId="label-editor"
      open={open}
      onClose={onClose}
      title={title}
      document={opened}
      submitLabel={intl.formatMessage(commonMessages.save)}
      finalFocus={finalFocus}
      validate={(values): DialogFormErrors | undefined => {
        const draft = recordOf(values.label);
        const { conditions, functions } = definitionsIn(draft);
        const problem = codebookDefinitionProblems(
          { entity: 'node', type: nodeType },
          {
            ...stored,
            label: draft.label,
            conditions: { ...recordOf(stored.conditions), ...conditions },
            functions: { ...recordOf(stored.functions), ...functions },
          },
          codebook,
        ).find(({ definition }) => definition === 'label');
        return problem === undefined
          ? undefined
          : { formErrors: [problem.message] };
      }}
      onSubmit={async (values): Promise<DialogFormErrors | undefined> => {
        const draft = recordOf(values.label);
        if (isEqual(draft, opened.label)) return undefined;
        const outcome = await saveLabel(
          nodeType,
          codebookTextOf(draft.label),
          definitionsIn(draft),
        );
        return outcome.status === 'refused'
          ? { formErrors: [outcome.message] }
          : undefined;
      }}
    >
      {note}
      <Field {...field} component={LabelField} autoFocus />
    </DialogForm>
  );
}
