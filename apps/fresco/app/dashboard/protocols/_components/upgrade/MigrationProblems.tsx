import { TriangleAlert } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, useAppIntl } from '@codaco/app-i18n/react';
import ProtocolFailureDetails from '@codaco/protocol-builder/protocolFile/ProtocolFailureDetails';
import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';

import ChangeList from './ChangeList';

const messages = defineMessages({
  title: {
    id: 'fresco.MigrationProblems.title',
    defaultMessage: 'What needs to be corrected',
    description:
      'Heading of the list of problems that prevent the upgrade of a protocol to the current protocol format.',
  },
});

/** Why a schema 8 protocol cannot be upgraded. */
export default function MigrationProblems({
  refusal,
}: Readonly<{ refusal: MigrationRefusal }>) {
  const intl = useAppIntl();
  return (
    <>
      <ChangeList
        isProblem
        icon={TriangleAlert}
        title={intl.formatMessage(messages.title)}
        items={
          refusal.kind === 'content'
            ? refusal.problems.map(({ path, place, message }) => ({
                key: JSON.stringify([path, message]),
                name: <span lang="en">{place}</span>,
                content: <span lang="en">{message}</span>,
              }))
            : [
                {
                  key: refusal.kind,
                  content: <AppErrorMessage error={refusal.message} />,
                },
              ]
        }
      />
      {refusal.kind === 'other' && (
        <ProtocolFailureDetails detail={refusal.reason} />
      )}
    </>
  );
}
