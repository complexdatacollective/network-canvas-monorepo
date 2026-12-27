import { AnimatePresence, motion } from 'motion/react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { StageType } from '@codaco/protocol-validation';

import InterfaceOption from './InterfaceOption.tsx';

const messages = defineMessages({
  noInterfacesMatchYourFilterAndOr: {
    id: 'protocolBuilder.stageChooser.noInterfacesMatchYourFilterAndOr',
    defaultMessage:
      'No interfaces match your filter and/or search results. Try a different combination of types, or clear your filters and search query to see all available interfaces.',
    description:
      'Message shown in the dialog for choosing a new stage type when no interface matches the search text and the selected capability filters. Types here means the capability filter tags.',
  },
  clearSearchAndFilter: {
    id: 'protocolBuilder.stageChooser.clearSearchAndFilter',
    defaultMessage: 'Clear search and filter',
    description:
      'Button shown under the no-results message in the dialog for choosing a new stage type. Pressing it empties the search field and deselects all capability filters.',
  },
});

type InterfaceListProps = {
  items?: Array<{
    type: StageType;
  }>;
  onSelect: (type: StageType) => void;
  highlightedIndex?: number;
  handleClearSearchAndFilter: () => void;
  setHighlighted: (index: number) => void;
  removeHighlighted: (index: number) => void;
};
const InterfaceList = ({
  items = [],
  onSelect,
  highlightedIndex,
  handleClearSearchAndFilter,
  setHighlighted,
  removeHighlighted,
}: InterfaceListProps) => {
  const intl = useAppIntl();
  return (
    <motion.div className="flex flex-col">
      {items.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Paragraph className="mb-4 w-4/5 text-center">
            {intl.formatMessage(messages.noInterfacesMatchYourFilterAndOr)}
          </Paragraph>
          <Button onClick={handleClearSearchAndFilter}>
            {intl.formatMessage(messages.clearSearchAndFilter)}
          </Button>
        </div>
      )}
      <AnimatePresence initial={false}>
        {items.map(({ type: interfaceType }, index) => (
          <InterfaceOption
            key={interfaceType}
            type={interfaceType}
            onClick={onSelect}
            highlighted={index === highlightedIndex}
            setHighlighted={() => setHighlighted(index)}
            removeHighlighted={() => removeHighlighted(index)}
          />
        ))}
      </AnimatePresence>
    </motion.div>
  );
};
export default InterfaceList;
