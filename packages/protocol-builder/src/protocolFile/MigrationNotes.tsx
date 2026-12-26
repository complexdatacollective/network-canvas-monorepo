import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  ALLOWED_MARKDOWN_SECTION_TAGS,
  applicationTextUrlTransform,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { formatMigrationNotes } from '@codaco/protocol-validation/messages';

const messages = defineMessages({
  introduction: {
    id: 'protocolBuilder.migrationNotes.introduction',
    defaultMessage:
      'If you upgrade, the following changes will be made to your protocol:',
    description:
      'Sentence in the dialog offering to upgrade an older protocol, introducing the box below it that lists every change the upgrade makes to the protocol.',
  },
  version: {
    id: 'protocolBuilder.migrationNotes.version',
    defaultMessage: 'Changes in schema version {version}:',
    description:
      'Heading above the list of changes for one schema version, in the dialog shown to researchers when the application offers to upgrade an older protocol. {version} is the schema version number.',
  },
});

type MigrationNotesProps = Readonly<{
  changes: readonly Readonly<{ version: number; notes: string }>[];
}>;

/** What an upgrade changes in a protocol, one schema version after another. */
export default function MigrationNotes({ changes }: MigrationNotesProps) {
  const intl = useAppIntl();
  const introductionId = useId();
  if (changes.length === 0) return null;
  return (
    <>
      <Paragraph id={introductionId}>
        {intl.formatMessage(messages.introduction)}
      </Paragraph>
      <ScrollArea
        aria-labelledby={introductionId}
        fade={false}
        className="bg-surface-2 h-auto max-h-72 rounded-sm"
        viewportClassName="px-4 [&_li]:mb-2 [&_li]:leading-relaxed [&_ul]:list-disc [&_ul]:ps-5"
      >
        {changes.map(({ version, notes }) => (
          <div key={version}>
            <Heading level="h3" className="text-lg">
              {intl.formatMessage(messages.version, { version })}
            </Heading>
            <RenderMarkdown
              allowedElements={ALLOWED_MARKDOWN_SECTION_TAGS}
              urlTransform={applicationTextUrlTransform}
              render={<span />}
            >
              {formatMigrationNotes(version, notes, intl)}
            </RenderMarkdown>
          </div>
        ))}
      </ScrollArea>
    </>
  );
}
