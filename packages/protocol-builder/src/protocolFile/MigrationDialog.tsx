import { type ComponentProps, type ReactNode, useId } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';

import MigrationNotes from './MigrationNotes.tsx';

type MigrationDialogProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What the upgrade does with the protocol, above the list of changes. */
  introduction: ReactNode;
  changes: ComponentProps<typeof MigrationNotes>['changes'];
  /** Fields for what the upgrade must be told, below the list of changes. */
  children?: ReactNode;
  confirmLabel: string;
  /** Given the values of the fields in `children`, by name. */
  onConfirm: (answers: Readonly<Record<string, FieldValue>>) => Promise<void>;
}>;

/**
 * Asks whether to upgrade an older protocol. The dialog stays open, and can
 * neither be confirmed again nor cancelled, until `onConfirm` settles; if it
 * rejects, the form says so.
 */
export default function MigrationDialog(props: MigrationDialogProps) {
  return (
    <FormStoreProvider>
      <MigrationForm {...props} />
    </FormStoreProvider>
  );
}

function MigrationForm({
  open,
  onOpenChange,
  title,
  introduction,
  changes,
  children,
  confirmLabel,
  onConfirm,
}: MigrationDialogProps) {
  const intl = useAppIntl();
  const formId = useId();
  const isUpgrading = useFormStore((state) => state.isSubmitting);
  const close = () => onOpenChange(false);
  return (
    <Dialog
      open={open}
      closeDialog={close}
      dismissible={!isUpgrading}
      title={title}
      size="editor"
      footer={
        <>
          <Button color="default" disabled={isUpgrading} onClick={close}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <SubmitButton form={formId}>{confirmLabel}</SubmitButton>
        </>
      }
    >
      {introduction}
      <MigrationNotes changes={changes} />
      <FormWithoutProvider
        id={formId}
        className="mt-6"
        onSubmit={async (answers) => {
          await onConfirm(answers);
          return { success: true };
        }}
      >
        {children}
      </FormWithoutProvider>
    </Dialog>
  );
}
