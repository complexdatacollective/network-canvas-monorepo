'use client';

import { BookOpenText } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import StageNameField from '@codaco/protocol-builder/fields/StageNameField';
import { useStageTypeInfo } from '@codaco/protocol-builder/interfaces/useStageTypeInfo';
import { useStageName } from '@codaco/protocol-builder/naming/useStageName';
import WalkthroughButton from '@codaco/protocol-builder/walkthrough/WalkthroughButton';

const messages = defineMessages({
  documentation: {
    id: 'fresco.StageHeader.documentation',
    defaultMessage: 'Documentation',
    description:
      'Link beside the name of the open stage, to the documentation of this type of stage. It opens in a new tab.',
  },
});

/** The name of the stage, which is a field, and what kind of stage it is. */
export default function StageHeader() {
  const intl = useAppIntl();
  const headingId = useId();
  const { interfaceName, documentationUrl } = useStageTypeInfo();
  const { label } = useStageName();
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="flex w-full flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-2"
    >
      <div className="min-w-0 flex-[1_1_20rem]">
        <h2 id={headingId} className="sr-only">
          {label}
        </h2>
        <StageNameField proposeName />
        <Paragraph margin="none" emphasis="muted">
          {interfaceName}
        </Paragraph>
      </div>
      <div className="flex flex-wrap gap-3">
        {/* Blue is for information here, and this is an action. */}
        <span className="contents [--info:var(--accent)]">
          <WalkthroughButton />
        </span>
        <Button asChild size="sm" icon={<BookOpenText aria-hidden />}>
          <a href={documentationUrl} target="_blank" rel="noopener noreferrer">
            {intl.formatMessage(messages.documentation)}
          </a>
        </Button>
      </div>
    </div>
  );
}
