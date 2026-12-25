import { X } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';

const messages = defineMessages({
  remove: {
    id: 'protocolBuilder.codebookDefinitionPopover.remove',
    defaultMessage: 'Remove from this wording',
    description:
      'Button in the popover that opens when the researcher selects a pill in a text editor (the parameters of a function, or, in the table of translations, the wording of a node’s label), which takes the pill out of the text. The label itself stays in the codebook.',
  },
});

/**
 * “Remove from this wording”, the row at the foot of the settings that a
 * pill opens, under a line. The button takes the pill out of the text and
 * deletes nothing else, so it is drawn as a plain button with an X rather than
 * as a destructive one.
 */
export function RemoveFromWordingButton({
  onRemove,
}: Readonly<{ onRemove: () => void }>) {
  const intl = useAppIntl();
  return (
    // Spaced here, as what is above it may have no margin.
    <div className="border-outline mt-4 flex justify-end border-t pt-3">
      <Button
        type="button"
        variant="text"
        icon={<X aria-hidden />}
        onClick={onRemove}
      >
        {intl.formatMessage(messages.remove)}
      </Button>
    </div>
  );
}
