import type { ComponentProps, ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { getLanguageChoices } from '@codaco/protocol-builder/languages/languageChoices';
import {
  chosenLanguages,
  LanguagePicker,
} from '@codaco/protocol-builder/languages/LanguagePicker';
import MigrationDialog from '@codaco/protocol-builder/protocolFile/MigrationDialog';
import type { MigrationPreview } from '~/lib/protocol-draft/migrateForEditing';

import DataChanges from './DataChanges';
import ParticipantChanges from './ParticipantChanges';

const messages = defineMessages({
  language: {
    id: 'fresco.ConfirmUpgradeDialog.language',
    defaultMessage: 'Language of the protocol',
    description:
      'Label of a list from which a researcher chooses the language in which the questions and other content of a protocol are written.',
  },
  languageHint: {
    id: 'fresco.ConfirmUpgradeDialog.languageHint',
    defaultMessage:
      'Choose the language in which the questions are written. You can add translations later.',
    description:
      'Hint for the list from which a researcher chooses the language of a protocol that is upgraded.',
  },
  languagePlaceholder: {
    id: 'fresco.ConfirmUpgradeDialog.languagePlaceholder',
    defaultMessage: 'Choose a language',
    description:
      'Placeholder of a list from which one language is chosen, and the error when none was chosen.',
  },
});

export type Upgrade = Readonly<{
  /** What every upgrade can change, from `upgradeNotes`. */
  notes: ComponentProps<typeof MigrationDialog>['changes'];
  /** What this upgrade changes. */
  preview: MigrationPreview;
}>;

/**
 * Says what an upgrade from schema 8 changes, and asks for the language of the
 * protocol, which schema 8 does not record. No language is proposed, because a
 * wrong one would mark all the text of the protocol with it.
 */
export default function ConfirmUpgradeDialog({
  open,
  onCancel,
  title,
  introduction,
  upgrade: { notes, preview },
  confirmLabel,
  onConfirm,
}: Readonly<{
  open: boolean;
  onCancel: () => void;
  title: string;
  introduction: ReactNode;
  upgrade: Upgrade;
  confirmLabel: string;
  onConfirm: (authoringLocale: string) => Promise<void>;
}>) {
  const intl = useAppIntl();
  return (
    <MigrationDialog
      open={open}
      onOpenChange={onCancel}
      title={title}
      introduction={
        <>
          {introduction}
          <ParticipantChanges changes={preview.stageChanges} />
          <DataChanges
            optionValues={preview.optionValueChanges}
            dataFiles={preview.dataFileAttributes}
          />
        </>
      }
      changes={notes}
      confirmLabel={confirmLabel}
      onConfirm={async (answers) => {
        const [locale] = chosenLanguages(answers);
        if (locale !== undefined) await onConfirm(locale);
      }}
    >
      <LanguagePicker
        single
        label={intl.formatMessage(messages.language)}
        hint={intl.formatMessage(messages.languageHint)}
        placeholder={intl.formatMessage(messages.languagePlaceholder)}
        requiredMessage={intl.formatMessage(messages.languagePlaceholder)}
        choices={getLanguageChoices(intl.locale)}
        initialValue={[]}
      />
    </MigrationDialog>
  );
}
