import { Eye } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { StageChange } from '~/lib/protocol-draft/stageChanges';

import ChangeList from './ChangeList';

const messages = defineMessages({
  title: {
    id: 'fresco.ParticipantChanges.title',
    defaultMessage: 'Changes that participants may notice',
    description:
      'Heading of the list of stages of a protocol that are different for participants after the protocol is upgraded.',
  },
  introduction: {
    id: 'fresco.ParticipantChanges.introduction',
    defaultMessage:
      'The introduction of this stage becomes an Information stage before it.',
    description:
      'What the upgrade of a protocol changes in one stage. Information is the name of an interface that shows text and pictures. The name of the stage is shown beside this sentence.',
  },
  layouts: {
    id: 'fresco.ParticipantChanges.layouts',
    defaultMessage:
      'This Sociogram becomes {count, plural, one {# stage} other {# stages}}, because its prompts use different layouts.',
    description:
      'What the upgrade of a protocol changes in one stage. Sociogram is the name of an interface. A layout is a set of saved positions of nodes. count is the number of stages after the upgrade, which is at least 2.',
  },
  familyPedigree: {
    id: 'fresco.ParticipantChanges.familyPedigree',
    defaultMessage: 'This stage uses the redesigned Family Pedigree interface.',
    description:
      'What the upgrade of a protocol changes in one stage. Family Pedigree is the name of an interface.',
  },
  end: {
    id: 'fresco.ParticipantChanges.end',
    defaultMessage: 'End of the interview',
    description:
      'Shown in place of the name of a stage, in the list of stages that an upgrade of a protocol changes. The sentence beside it is about the last screen of an interview.',
  },
  finish: {
    id: 'fresco.ParticipantChanges.finish',
    defaultMessage:
      'The last screen becomes a Finish Screen stage, with wording that you can change.',
    description:
      'What the upgrade of a protocol changes at the end of an interview. Finish Screen is the name of an interface.',
  },
});

/** The parts of an interview that look different after an upgrade. */
export default function ParticipantChanges({
  changes,
}: Readonly<{ changes: readonly StageChange[] }>) {
  const intl = useAppIntl();
  return (
    <ChangeList
      icon={Eye}
      title={intl.formatMessage(messages.title)}
      items={[
        ...changes.map((change, index) => ({
          key: String(index),
          name: change.stage,
          content: intl.formatMessage(messages[change.kind], {
            count: change.kind === 'layouts' ? change.count : 0,
          }),
        })),
        {
          key: 'end',
          name: intl.formatMessage(messages.end),
          content: intl.formatMessage(messages.finish),
        },
      ]}
    />
  );
}
