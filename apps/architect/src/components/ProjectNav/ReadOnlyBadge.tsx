import { Eye } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';

const messages = defineMessages({
  readOnly: {
    id: 'architect.projectNav.projectNav.readOnly',
    defaultMessage: 'Read only',
    description:
      'Badge next to the protocol name, on the card of the protocol and in the bar at the top of its other pages, shown when the protocol is open for viewing only and cannot be edited.',
  },
});

/** Says that nothing in the open protocol can be edited, while that is so. */
const ReadOnlyBadge = () => {
  const intl = useAppIntl();
  if (useProtocolAccessMode() !== 'read-only') return null;
  return (
    <Badge
      appearance="outline"
      data-part="protocol-status"
      className="shrink-0"
    >
      <Eye className="size-3.5 shrink-0" aria-hidden />
      {intl.formatMessage(messages.readOnly)}
    </Badge>
  );
};

export default ReadOnlyBadge;
