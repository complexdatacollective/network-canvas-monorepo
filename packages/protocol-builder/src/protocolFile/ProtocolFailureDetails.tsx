import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@codaco/fresco-ui/Accordion';

const messages = defineMessages({
  technicalDetails: {
    id: 'protocolBuilder.importRefusal.technicalDetails',
    defaultMessage: 'Technical details (English)',
    description:
      'Label of the collapsed section, in an error dialog about opening a protocol, that holds the underlying error text. The text inside is always English, which the label says.',
  },
});

/** The underlying error's own words, collapsed, to quote when asking for help. */
export default function ProtocolFailureDetails({
  detail,
}: Readonly<{ detail?: string }>) {
  const intl = useAppIntl();
  if (!detail) return null;
  return (
    <Accordion className="mt-4">
      <AccordionItem value="technical-details">
        <AccordionHeader>
          <AccordionTrigger>
            {intl.formatMessage(messages.technicalDetails)}
          </AccordionTrigger>
        </AccordionHeader>
        <AccordionPanel>
          <pre
            lang="en"
            dir="ltr"
            className="bg-surface-1 max-h-40 overflow-auto rounded-sm p-4 text-sm whitespace-pre-wrap"
          >
            {detail}
          </pre>
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}
