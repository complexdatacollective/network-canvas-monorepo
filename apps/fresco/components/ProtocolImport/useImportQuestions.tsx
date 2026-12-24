'use client';

import {
  type ComponentProps,
  type ReactNode,
  Suspense,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  getLanguageChoices,
  matchLanguageChoice,
} from '@codaco/protocol-builder/languages/languageChoices';
import {
  chosenLanguages,
  LanguagePicker,
} from '@codaco/protocol-builder/languages/LanguagePicker';
import MigrationDialog from '@codaco/protocol-builder/protocolFile/MigrationDialog';
import ProtocolEditorProviders from '~/app/dashboard/protocols/[lineageId]/_shell/ProtocolEditorProviders';
import ImportMatchDialog, {
  type ImportChoice,
} from '~/app/dashboard/protocols/_components/ImportMatchDialog';
import ImportProblemsDialog, {
  type ImportProblems,
} from '~/app/dashboard/protocols/_components/ImportProblemsDialog';
import type { MigrationPreview } from '~/lib/protocol-draft/openDraft';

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
  optionValues: {
    id: 'fresco.useImportQuestions.optionValues',
    defaultMessage:
      '{count, plural, one {The upgrade changes the stored value of # option:} other {The upgrade changes the stored values of # options:}}',
    description:
      'Introduces the list of options, of categorical and ordinal attributes, whose stored values are different after a protocol is upgraded.',
  },
  optionValue: {
    id: 'fresco.useImportQuestions.optionValue',
    defaultMessage: '{attribute}: “{from}” becomes “{to}”',
    description:
      'One option whose stored value changes when a protocol is upgraded. attribute is the name of the attribute that has the option; from and to are the values before and after the upgrade.',
  },
  language: {
    id: 'fresco.useImportQuestions.language',
    defaultMessage: 'Language of the protocol',
    description:
      'Label of a list from which a researcher chooses the language in which the questions and other content of a protocol are written.',
  },
  languageHint: {
    id: 'fresco.useImportQuestions.languageHint',
    defaultMessage:
      'Choose the language in which the questions are written. You can add translations later.',
    description:
      'Hint for the list from which a researcher chooses the language of a protocol that is upgraded.',
  },
  languagePlaceholder: {
    id: 'fresco.useImportQuestions.languagePlaceholder',
    defaultMessage: 'Choose a language',
    description: 'Placeholder of a list from which one language is chosen.',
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
  notes: ComponentProps<typeof MigrationDialog>['changes'];
  optionValueChanges: MigrationPreview['optionValueChanges'];
}>;

type Shown = Readonly<{
  id: number;
  render: (open: boolean, close: () => void, remove: () => void) => ReactNode;
}>;

/**
 * The dialogs of the import. Several files can be imported at the same time,
 * so the dialogs wait for each other.
 */
export function useImportQuestions({
  onOpenDraft,
}: {
  onOpenDraft?: (lineageId: string) => void;
}) {
  const [waiting, setWaiting] = useState<readonly Shown[]>([]);
  const [closingId, setClosingId] = useState<number | null>(null);
  const nextId = useRef(0);

  const show = useCallback((render: Shown['render']) => {
    const id = (nextId.current += 1);
    setWaiting((others) => [...others, { id, render }]);
  }, []);

  /** Gives `null` when the researcher cancels. */
  const askHowToImport = (question: MatchQuestion) =>
    new Promise<ImportChoice | null>((resolve) => {
      show((open, close, remove) => {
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
      show((_open, _close, remove) => (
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
    show((open, close, remove) => (
      <ImportProblemsDialog
        open={open}
        problems={problems}
        onOpenDraft={
          onOpenDraft &&
          ((lineageId) => {
            close();
            onOpenDraft(lineageId);
          })
        }
        onClose={close}
        onExitComplete={remove}
      />
    ));

  const [current] = waiting;
  return {
    askHowToImport,
    askToUpgrade,
    tellProblems,
    dialogs: current ? (
      <Suspense fallback={null}>
        <ProtocolEditorProviders key={current.id}>
          {current.render(
            closingId !== current.id,
            () => setClosingId(current.id),
            () =>
              setWaiting((others) =>
                others.filter(({ id }) => id !== current.id),
              ),
          )}
        </ProtocolEditorProviders>
      </Suspense>
    ) : null,
  };
}

function ImportUpgradeDialog({
  fileName,
  notes,
  optionValueChanges,
  onAnswer,
}: UpgradeQuestion & Readonly<{ onAnswer: (locale: string | null) => void }>) {
  const intl = useAppIntl();
  const changesId = useId();
  return (
    <MigrationDialog
      open
      onOpenChange={() => onAnswer(null)}
      title={intl.formatMessage(messages.title, { file: fileName })}
      introduction={
        <Paragraph>{intl.formatMessage(messages.introduction)}</Paragraph>
      }
      changes={notes}
      confirmLabel={intl.formatMessage(messages.upgrade)}
      onConfirm={async (answers) => {
        const [locale] = chosenLanguages(answers);
        if (locale !== undefined) onAnswer(locale);
      }}
    >
      {optionValueChanges.length > 0 && (
        <>
          <Paragraph id={changesId}>
            {intl.formatMessage(messages.optionValues, {
              count: optionValueChanges.length,
            })}
          </Paragraph>
          <ul aria-labelledby={changesId} className="mb-6 list-disc ps-5">
            {optionValueChanges.map(({ owner, attribute, from, to }) => (
              <li
                key={JSON.stringify([owner, attribute, from])}
                className="wrap-anywhere"
              >
                <bdi>
                  {intl.formatMessage(messages.optionValue, {
                    attribute,
                    from: String(from),
                    to: String(to),
                  })}
                </bdi>
              </li>
            ))}
          </ul>
        </>
      )}
      <LanguagePicker
        single
        label={intl.formatMessage(messages.language)}
        hint={intl.formatMessage(messages.languageHint)}
        placeholder={intl.formatMessage(messages.languagePlaceholder)}
        requiredMessage={intl.formatMessage(messages.languagePlaceholder)}
        choices={getLanguageChoices(intl.locale)}
        initialValue={[matchLanguageChoice(intl.locale)]}
      />
    </MigrationDialog>
  );
}
