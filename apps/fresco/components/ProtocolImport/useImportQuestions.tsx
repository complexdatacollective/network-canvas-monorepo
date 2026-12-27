'use client';

import { type ComponentProps, Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import ProtocolEditorProviders from '~/app/dashboard/protocols/[lineageId]/_shell/ProtocolEditorProviders';
import ImportMatchDialog, {
  type ImportChoice,
} from '~/app/dashboard/protocols/_components/ImportMatchDialog';
import ImportProblemsDialog, {
  type ImportProblems,
} from '~/app/dashboard/protocols/_components/ImportProblemsDialog';
import ConfirmUpgradeDialog, {
  type Upgrade,
} from '~/app/dashboard/protocols/_components/upgrade/ConfirmUpgradeDialog';

import { useImportDialogs } from './ImportDialogsProvider';

const messages = defineMessages({
  title: {
    id: 'fresco.useImportQuestions.title',
    defaultMessage: 'Upgrade “{file}”',
    description:
      'Title of the dialog that asks whether to upgrade a protocol file to the current protocol format while it is imported. file is the name of the file.',
  },
  introduction: {
    id: 'fresco.useImportQuestions.introduction',
    defaultMessage:
      'This file uses schema 8. Fresco must upgrade the protocol before it can become a draft. The file itself does not change.',
    description:
      'Explains why Fresco upgrades a protocol file while it is imported. Schema 8 is an older version of the protocol format. A draft is the version of a protocol that researchers edit.',
  },
  upgrade: {
    id: 'fresco.useImportQuestions.upgrade',
    defaultMessage: 'Upgrade and import',
    description:
      'Button that upgrades a protocol file to the current protocol format and imports it.',
  },
});

type MatchQuestion = Pick<
  ComponentProps<typeof ImportMatchDialog>,
  'fileName' | 'candidates' | 'canBeSeparate'
>;
type UpgradeQuestion = Readonly<{
  fileName: string;
  upgrade: Upgrade;
}>;

/**
 * The dialogs of the import. They stay when the component that uses this hook
 * leaves the page, but then they no longer offer to open a draft, because the
 * person is somewhere else.
 */
export function useImportQuestions({
  onOpenDraft,
}: {
  onOpenDraft?: (lineageId: string) => void;
}) {
  const { show: showDialog, isAsking } = useImportDialogs();
  const show = (render: Parameters<typeof showDialog>[0]) =>
    showDialog((state) => (
      <Suspense fallback={null}>
        <ProtocolEditorProviders>{render(state)}</ProtocolEditorProviders>
      </Suspense>
    ));

  /** Gives `null` when the researcher cancels. */
  const askHowToImport = (question: MatchQuestion) =>
    new Promise<ImportChoice | null>((resolve) => {
      show(({ open, close, remove }) => {
        const answer = (choice: ImportChoice | null) => {
          resolve(choice);
          close();
        };
        return (
          <ImportMatchDialog
            {...question}
            open={open}
            onChoose={answer}
            onCancel={() => answer(null)}
            onExitComplete={remove}
          />
        );
      });
    });

  /** Gives the language of the protocol, or `null` when it is cancelled. */
  const askToUpgrade = (question: UpgradeQuestion) =>
    new Promise<string | null>((resolve) => {
      show(({ remove }) => (
        <ImportUpgradeDialog
          {...question}
          onAnswer={(locale) => {
            resolve(locale);
            remove();
          }}
        />
      ));
    });

  const tellProblems = (problems: ImportProblems) =>
    show(({ open, isCallerShown, close, remove }) => (
      <ImportProblemsDialog
        open={open}
        problems={problems}
        onOpenDraft={
          onOpenDraft && isCallerShown
            ? (lineageId) => {
                close();
                onOpenDraft(lineageId);
              }
            : undefined
        }
        onClose={close}
        onExitComplete={remove}
      />
    ));

  return { askHowToImport, askToUpgrade, tellProblems, isAsking };
}

function ImportUpgradeDialog({
  fileName,
  upgrade,
  onAnswer,
}: UpgradeQuestion & Readonly<{ onAnswer: (locale: string | null) => void }>) {
  const intl = useAppIntl();
  return (
    <ConfirmUpgradeDialog
      open
      onCancel={() => onAnswer(null)}
      title={intl.formatMessage(messages.title, { file: fileName })}
      introduction={
        <Paragraph>{intl.formatMessage(messages.introduction)}</Paragraph>
      }
      upgrade={upgrade}
      confirmLabel={intl.formatMessage(messages.upgrade)}
      onConfirm={async (locale) => onAnswer(locale)}
    />
  );
}
