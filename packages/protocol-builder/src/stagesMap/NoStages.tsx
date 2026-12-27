import { Plus } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import { useEditorReadOnly } from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  addFirst: {
    id: 'protocolBuilder.stagesMap.addFirst',
    defaultMessage: 'Add the first stage',
    description:
      'Title of the page with the stages of a protocol when there are none yet.',
  },
  noStages: {
    id: 'protocolBuilder.stagesMap.noStages',
    defaultMessage: 'This protocol has no stages',
    description:
      'Title of the page with the stages of a protocol when there are none and the protocol cannot be changed.',
  },
  addFirstDescription: {
    id: 'protocolBuilder.stagesMap.addFirstDescription',
    defaultMessage:
      'Each stage is one screen of the interview. A finish stage is added after the first stage, because every path must end at one.',
    description:
      'Explains what a stage is, on the page with the stages of a protocol when there are none yet.',
  },
  addStage: {
    id: 'protocolBuilder.stagesMap.addStage',
    defaultMessage: 'Add stage',
    description: 'Button that adds the first stage of a protocol.',
  },
});

/** Takes the place of the map while the protocol has no stages. */
export default function NoStages({ onAdd }: Readonly<{ onAdd: () => void }>) {
  const intl = useAppIntl();
  const readOnly = useEditorReadOnly();
  return (
    <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center px-4 pb-16 text-center">
      <Heading level="h2">
        {intl.formatMessage(readOnly ? messages.noStages : messages.addFirst)}
      </Heading>
      {!readOnly && (
        <>
          <Paragraph>
            {intl.formatMessage(messages.addFirstDescription)}
          </Paragraph>
          <Button size="md" icon={<Plus />} onClick={onAdd}>
            {intl.formatMessage(messages.addStage)}
          </Button>
        </>
      )}
    </div>
  );
}
