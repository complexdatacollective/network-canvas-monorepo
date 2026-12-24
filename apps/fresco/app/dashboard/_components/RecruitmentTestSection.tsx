'use client';
import { type Route } from 'next';
import { use, useState } from 'react';
import { SuperJSON } from 'superjson';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import type { Participant } from '~/lib/db/generated/client';
import {
  type GetParticipantsForSelectQuery,
  type GetParticipantsForSelectReturnType,
} from '~/queries/participants';
import {
  type GetProtocolsQuery,
  type GetProtocolsReturnType,
} from '~/queries/protocols';

const messages = defineMessages({
  selectAProtocol: {
    id: 'fresco.RecruitmentTestSection.selectAProtocol',
    defaultMessage: 'Select a Protocol...',
    description:
      'Placeholder and accessible name of the dropdown, in the recruitment test of the Developer Tools settings, for choosing which protocol to start a test interview with.',
  },
  selectAParticipant: {
    id: 'fresco.RecruitmentTestSection.selectAParticipant',
    defaultMessage: 'Select a Participant...',
    description:
      'Placeholder and accessible name of the dropdown, in the recruitment test of the Developer Tools settings, for choosing which participant the test interview is started for.',
  },
  startInterviewWithGET: {
    id: 'fresco.RecruitmentTestSection.startInterviewWithGET',
    defaultMessage: 'Start Interview with GET',
    description:
      'Button in the recruitment test of the Developer Tools settings that starts an interview by opening the interview link as a web page request. GET is the technical name of that request type; keep it untranslated.',
  },
  startInterviewWithPOST: {
    id: 'fresco.RecruitmentTestSection.startInterviewWithPOST',
    defaultMessage: 'Start Interview with POST',
    description:
      'Button in the recruitment test of the Developer Tools settings that starts an interview by sending the participant identifier in a request body. POST is the technical name of that request type; keep it untranslated.',
  },
});

export default function RecruitmentTestSection({
  protocolsPromise,
  participantsPromise,
  allowAnonymousRecruitmentPromise,
}: {
  protocolsPromise: GetProtocolsReturnType;
  participantsPromise: GetParticipantsForSelectReturnType;
  allowAnonymousRecruitmentPromise: Promise<boolean>;
}) {
  const intl = useAppIntl();

  const rawProtocols = use(protocolsPromise);
  const protocols = SuperJSON.parse<GetProtocolsQuery>(rawProtocols);
  const rawParticipants = use(participantsPromise);
  const participants =
    SuperJSON.parse<GetParticipantsForSelectQuery>(rawParticipants);
  const allowAnonymousRecruitment = use(allowAnonymousRecruitmentPromise);

  const [selectedProtocol, setSelectedProtocol] =
    useState<GetProtocolsQuery[number]>();
  const [selectedParticipant, setSelectedParticipant] = useState<Participant>();

  const router = useGuardedRouter();

  // Turning anonymous recruitment on drops any participant already chosen.
  // Adjusting during render rather than in an effect avoids the extra pass
  // that would briefly show the stale selection.
  const [lastAllowAnonymousRecruitment, setLastAllowAnonymousRecruitment] =
    useState(allowAnonymousRecruitment);
  if (lastAllowAnonymousRecruitment !== allowAnonymousRecruitment) {
    setLastAllowAnonymousRecruitment(allowAnonymousRecruitment);
    if (allowAnonymousRecruitment) {
      setSelectedParticipant(undefined);
    }
  }

  const buttonDisabled =
    !selectedProtocol || (!allowAnonymousRecruitment && !selectedParticipant);

  const getInterviewURL = (): Route => {
    // Typed routes can't check a template literal; /onboard/[protocolId] is a
    // route handler that takes the identifier as a query parameter.
    if (!selectedParticipant) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- /onboard/[protocolId] is a route; see above
      return `/onboard/${selectedProtocol?.id}` as Route;
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- /onboard/[protocolId] is a route; see above
    return `/onboard/${selectedProtocol?.id}/?participantIdentifier=${encodeURIComponent(
      selectedParticipant.identifier,
    )}` as Route;
  };

  return (
    <>
      <div className="tablet-landscape:flex-row flex flex-col gap-4">
        <SelectField
          aria-label={intl.formatMessage(messages.selectAProtocol)}
          name="Protocol"
          options={protocols.map((p) => ({ value: p.id, label: p.name }))}
          onChange={(value) => {
            const protocol = protocols.find(
              (candidate) => candidate.id === value,
            );

            setSelectedProtocol(protocol);
          }}
          value={selectedProtocol?.id}
          placeholder={intl.formatMessage(messages.selectAProtocol)}
          className="min-w-auto"
        />
        <SelectField
          aria-label={intl.formatMessage(messages.selectAParticipant)}
          name="Participant"
          options={participants.map((p) => ({
            value: p.id,
            label: p.identifier,
          }))}
          onChange={(value) => {
            const participant = participants?.find(
              (candidate) => candidate.id === value,
            );

            setSelectedParticipant(participant);
          }}
          value={selectedParticipant?.id}
          placeholder={intl.formatMessage(messages.selectAParticipant)}
          className="min-w-auto"
        />
      </div>
      <div className="tablet-landscape:flex-row mt-4 flex flex-col gap-2">
        <Button
          disabled={buttonDisabled}
          onClick={() => void router.push(getInterviewURL())}
        >
          {intl.formatMessage(messages.startInterviewWithGET)}
        </Button>
        <Button
          disabled={buttonDisabled}
          onClick={async () => {
            const response = await fetch(
              window.location.origin + getInterviewURL(),
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  participantIdentifier: selectedParticipant?.identifier,
                }),
              },
            );
            if (response.redirected) {
              window.location.href = response.url;
            }
          }}
        >
          {intl.formatMessage(messages.startInterviewWithPOST)}
        </Button>
      </div>
    </>
  );
}
