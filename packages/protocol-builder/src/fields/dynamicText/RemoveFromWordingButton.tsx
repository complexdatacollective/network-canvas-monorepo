import { X } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';

const messages = defineMessages({
  remove: {
    id: 'protocolBuilder.codebookDefinitionPopover.remove',
    defaultMessage: 'Remove from this wording',
    description:
      'Button in the popover that opens when the researcher selects a pill in a text editor (the settings of a node’s label or a dynamic attribute, or the parameters of a function), which takes the pill out of the text. The label or dynamic attribute itself stays in the codebook.',
  },
});

/**
 * “Remove from this wording”, beneath the settings that a pill opens: it
 * takes the pill out of the text and deletes nothing else, so it is drawn
 * as a plain button with an X rather than as a destructive one.
 */
export function RemoveFromWordingButton({
  onRemove,
}: Readonly<{ onRemove: () => void }>) {
  const intl = useAppIntl();
  return (
    <Button
      type="button"
      size="sm"
      variant="text"
      icon={<X aria-hidden />}
      onClick={onRemove}
    >
      {intl.formatMessage(messages.remove)}
    </Button>
  );
}
