'use client';

import { Plus, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import NewProtocolDialog from '~/app/dashboard/protocols/_components/NewProtocolDialog';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

const messages = defineMessages({
  addParticipants: {
    id: 'fresco.DashboardActions.addParticipants',
    defaultMessage: 'Add participants',
    description:
      'Link at the top of the first page of the dashboard. It opens the Participants page, where a researcher can add participants or import them from a file.',
  },
  newProtocol: {
    id: 'fresco.DashboardActions.newProtocol',
    defaultMessage: 'New protocol',
    description:
      'Button at the top of the first page of the dashboard. It opens a dialog that asks for the name and the languages of a new protocol.',
  },
});

/** What can be done from the header of the first page of the dashboard. */
export default function DashboardActions() {
  const intl = useAppIntl();
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);

  return (
    <>
      <Button asChild icon={<UserPlus aria-hidden />}>
        <GuardedLink href="/dashboard/participants">
          {intl.formatMessage(messages.addParticipants)}
        </GuardedLink>
      </Button>
      <Button
        color="primary"
        icon={<Plus aria-hidden />}
        onClick={() => setIsCreating(true)}
      >
        {intl.formatMessage(messages.newProtocol)}
      </Button>
      <NewProtocolDialog
        open={isCreating}
        onOpenChange={setIsCreating}
        onCreated={(lineageId) =>
          router.push(protocolPath(lineageId, 'draft', { page: 'stages' }))
        }
      />
    </>
  );
}
