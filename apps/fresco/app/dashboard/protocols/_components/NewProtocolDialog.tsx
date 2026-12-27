'use client';

import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { selectIsFormDirty } from '@codaco/fresco-ui/form/store/formStoreProvider';
import { useBaseLanguageOffer } from '@codaco/protocol-builder/languages/useBaseLanguageOffer';
import CreateDialog from '@codaco/protocol-builder/protocolFile/NewProtocolDialog';
import {
  createBlankProtocol,
  createProtocolFromTemplate,
} from '~/actions/createProtocol';
import {
  useLeaveCheck,
  useLeaveGuard,
} from '~/components/navigation/LeaveGuard';
import { useIsMounted } from '~/hooks/useIsMounted';
import type { Template } from '~/lib/protocol-templates/templates';

import ProtocolEditorProviders from '../[lineageId]/_shell/ProtocolEditorProviders';

const messages = defineMessages({
  title: {
    id: 'fresco.NewProtocolDialog.title',
    defaultMessage: 'New protocol',
    description:
      'Title of the dialog that asks for the name and the languages of a new protocol.',
  },
  fromTemplate: {
    id: 'fresco.NewProtocolDialog.fromTemplate',
    defaultMessage: 'New protocol from “{template}”',
    description:
      'Title of the dialog that asks for the name of a new protocol that starts as a copy of a template. template is the name of the template.',
  },
  lose: {
    id: 'fresco.NewProtocolDialog.lose',
    defaultMessage: 'Leave without creating the protocol?',
    description:
      'Title of the question shown when a person closes the dialog for a new protocol, or leaves the page, after typing a name or choosing languages.',
  },
  loseDescription: {
    id: 'fresco.NewProtocolDialog.loseDescription',
    defaultMessage: 'What you entered for the new protocol will be lost.',
    description:
      'Body of the question shown when a person closes the dialog for a new protocol, or leaves the page, after typing a name or choosing languages.',
  },
  loseConfirm: {
    id: 'fresco.NewProtocolDialog.loseConfirm',
    defaultMessage: 'Leave',
    description:
      'Button that closes the dialog for a new protocol, or leaves the page, so that the input is lost.',
  },
  keep: {
    id: 'fresco.NewProtocolDialog.keep',
    defaultMessage: 'Stay',
    description:
      'Button that keeps the dialog for a new protocol open, with the input in it.',
  },
});

type NewProtocolDialogProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Without one, the protocol is empty. */
  template?: Pick<Template, 'id' | 'name'>;
  onCreated: (lineageId: string) => void;
}>;

/** Asks what a new protocol needs, and creates it. */
export default function NewProtocolDialog(props: NewProtocolDialogProps) {
  const { open } = props;
  // It stays after the first use, so that it can close and return the focus.
  const [wasOpen, setWasOpen] = useState(open);
  if (open && !wasOpen) setWasOpen(true);
  if (!wasOpen) return null;

  return (
    <Suspense fallback={null}>
      <ProtocolEditorProviders>
        <Creation {...props} />
      </ProtocolEditorProviders>
    </Suspense>
  );
}

function Creation({
  open,
  onOpenChange,
  template,
  onCreated,
}: NewProtocolDialogProps) {
  const intl = useAppIntl();
  const { openDialog, closeAllDialogs } = useDialog();
  const isInsideGuard = useLeaveGuard() !== null;
  const [hasInput, setHasInput] = useState(false);
  const [isOffering, setIsOffering] = useState(false);
  // The form counts as being sent while the person chooses the base language.
  const isUnsaved = hasInput || isOffering;
  const wasAbandoned = useRef(false);
  const isMounted = useIsMounted();
  const offerBaseLanguage = useBaseLanguageOffer();

  const ask = async () =>
    (await openDialog({
      type: 'choice',
      intent: 'warning',
      title: intl.formatMessage(messages.lose),
      description: intl.formatMessage(messages.loseDescription),
      actions: {
        primary: {
          label: intl.formatMessage(messages.loseConfirm),
          value: true,
        },
        cancel: { label: intl.formatMessage(messages.keep), value: false },
      },
    })) === true;
  const close = async () => {
    if (!isUnsaved || (await ask())) onOpenChange(false);
  };

  const shared = {
    open,
    onOpenChange: () => void close(),
    children: (
      <>
        <InputWatcher onChange={setHasInput} />
        {open && isInsideGuard && (
          <PageLeaveCheck
            hasInput={isUnsaved}
            ask={ask}
            discard={() => {
              if (!isOffering) return;
              // The question about the language must not follow the person to
              // the next page.
              wasAbandoned.current = true;
              closeAllDialogs();
            }}
          />
        )}
      </>
    ),
  };
  const created = (lineageId: string) => {
    // Also when the page was left, because Next shows it again with its state.
    onOpenChange(false);
    if (isMounted.current) onCreated(lineageId);
  };
  return template ? (
    // A new form for each template, with its name.
    <CreateDialog
      {...shared}
      key={template.id}
      title={intl.formatMessage(messages.fromTemplate, {
        template: template.name,
      })}
      initialName={template.name}
      chooseLanguages={false}
      onCreate={async ({ name }) => {
        const outcome = await createProtocolFromTemplate({
          templateId: template.id,
          name,
        });
        if (outcome.status !== 'created') {
          throw new Error(`Not created: ${outcome.status}`);
        }
        created(outcome.lineageId);
      }}
    />
  ) : (
    <CreateDialog
      {...shared}
      title={intl.formatMessage(messages.title)}
      onCreate={async ({ name, locales, defaultLocale }) => {
        wasAbandoned.current = false;
        setIsOffering(true);
        const bases = await offerBaseLanguage(
          locales,
          [],
          defaultLocale,
        ).finally(() => {
          // At once, because the guard reads it when the new draft is opened.
          flushSync(() => setIsOffering(false));
        });
        if (wasAbandoned.current) return;
        const { lineageId } = await createBlankProtocol({
          name,
          locales: [...locales, ...bases],
          defaultLocale,
        });
        created(lineageId);
      }}
    />
  );
}

/** Says whether the form around it has input that is not being saved. */
function InputWatcher({
  onChange,
}: Readonly<{ onChange: (hasInput: boolean) => void }>) {
  const hasInput = useFormStore(
    (state) => selectIsFormDirty(state) && !state.isSubmitting,
  );
  useLayoutEffect(() => {
    onChange(hasInput);
    return () => onChange(false);
  }, [onChange, hasInput]);
  return null;
}

function PageLeaveCheck({
  hasInput,
  ask,
  discard,
}: Readonly<{
  hasInput: boolean;
  ask: () => Promise<boolean>;
  discard: () => void;
}>) {
  useLeaveCheck({ hasUnsaved: () => hasInput, ask, discard });
  return null;
}
