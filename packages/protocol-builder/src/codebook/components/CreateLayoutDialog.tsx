import { type FormEvent, useId, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import type { DialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { parseSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { normalizeCodebookName } from '@codaco/shared-consts';

import { layoutNameRefusal } from '../../fields/variableNameRules.ts';
import { useDiscardDraftGuard } from '../../form/discardDraftGuard.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useCreateCodebookEntity } from '../writes.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.createLayoutDialog.title',
    defaultMessage: 'Create layout',
    description:
      'Title of the dialog in which the researcher adds a layout to the codebook, and the label of the button that saves it. A layout is a named set of positions that participants place nodes in on a canvas. Create is a verb.',
  },
  nameLabel: {
    id: 'protocolBuilder.createLayoutDialog.nameLabel',
    defaultMessage: 'Layout name',
    description:
      'Label of the field for the name of a new layout, in the dialog that adds a layout to the codebook. A layout is a named set of positions that participants place nodes in on a canvas.',
  },
  nameHint: {
    id: 'protocolBuilder.createLayoutDialog.nameHint',
    defaultMessage:
      'The columns for node positions in exported data are named after the layout.',
    description:
      'Hint under the field for the name of a new layout, in the dialog that adds a layout to the codebook. The export is the file that a researcher analyzes after the interviews.',
  },
  nameRequired: {
    id: 'protocolBuilder.createLayoutDialog.nameRequired',
    defaultMessage: 'Enter a name for the layout.',
    description:
      'Problem shown under the field for the name of a new layout when it was saved empty.',
  },
  nameRefused: {
    id: 'protocolBuilder.createLayoutDialog.nameRefused',
    defaultMessage: 'A layout cannot be named “{name}”: {reason}.',
    description:
      'Problem shown under the field for the name of a new layout. name is what the researcher typed and is not translated. reason is a translated clause, such as “the codebook already has a layout called that”.',
  },
});

/** One opening of the dialog. Its key is minted per opening. */
export type CreateLayoutSession = Readonly<{ key: string }>;

type CreateLayoutDialogProps = Readonly<{
  session: DialogSession<CreateLayoutSession>;
  /** Closes the dialog: turns the session's `open` off. */
  onClose(): void;
  /** Called once the dialog has finished animating out. */
  onExitComplete(): void;
  /** Told the new layout's id once it is saved, before the dialog closes. */
  onCreated?(layoutId: string): void;
  finalFocus?: DialogProps['finalFocus'];
  readOnly?: boolean;
}>;

/**
 * Adds a layout to the codebook from a surface that is not a stage: the
 * codebook's own page.
 *
 * A stage creates its layouts from the name typed in the layout picker, which
 * also selects what was created. Here there is nothing to select, so the name
 * has a dialog; the rules for it and the write are the picker's.
 */
export default function CreateLayoutDialog(props: CreateLayoutDialogProps) {
  return <LayoutDialog key={props.session.key} {...props} />;
}

function LayoutDialog({
  session,
  onClose,
  onExitComplete,
  onCreated,
  finalFocus,
  readOnly = false,
}: CreateLayoutDialogProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const createEntity = useCreateCodebookEntity();
  const formId = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const requestClose = useDiscardDraftGuard({
    hasDraft: () => name.trim() !== '',
    onClose,
    open: session.open,
    blocked: submitting,
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // A dialog is a React descendant of what opened it, which may be a form.
    event.stopPropagation();
    if (readOnly || submitting) return;
    const typed = normalizeCodebookName(name);
    if (typed === '') {
      setError(createMessageError(messages.nameRequired));
      return;
    }
    const reason = layoutNameRefusal(typed, {
      layouts: codebook.layouts ?? {},
      nodeTypes: codebook.node ?? {},
      intl,
    });
    if (reason !== undefined) {
      setError(
        intl.formatMessage(messages.nameRefused, { name: typed, reason }),
      );
      return;
    }
    setError(undefined);
    setSubmitting(true);
    const outcome = await createEntity('layout', { name: typed });
    setSubmitting(false);
    if (outcome.status === 'refused') {
      setError(outcome.message);
      return;
    }
    const ref = parseSectionId(outcome.sectionId);
    if (ref.kind === 'codebookLayout') onCreated?.(ref.layoutId);
    onClose();
  };

  return (
    <Dialog
      open={session.open}
      onExitComplete={onExitComplete}
      title={intl.formatMessage(messages.title)}
      dismissible={!submitting}
      closeDialog={requestClose}
      {...(finalFocus === undefined ? {} : { finalFocus })}
      footer={
        <>
          <Button type="button" disabled={submitting} onClick={requestClose}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Button
            type="submit"
            form={formId}
            color="primary"
            disabled={readOnly || submitting}
            aria-busy={submitting}
          >
            {intl.formatMessage(messages.title)}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
      >
        <UnconnectedField
          name="layout-name"
          label={intl.formatMessage(messages.nameLabel)}
          hint={intl.formatMessage(messages.nameHint)}
          component={InputField}
          value={name}
          onChange={(value) => {
            setName(value ?? '');
            setError(undefined);
          }}
          autoFocus
          required
          readOnly={readOnly || submitting}
          aria-invalid={error !== undefined || undefined}
          errors={error === undefined ? [] : [error]}
          showErrors={error !== undefined}
        />
      </form>
    </Dialog>
  );
}
