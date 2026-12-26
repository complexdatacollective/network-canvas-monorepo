import { AnimatePresence } from 'motion/react';
import type { ReactNode } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { floatingBarPresence } from '@codaco/fresco-ui/motion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

/** The bar at the bottom of a list with what can be done with the selection. */
export default function SelectionBar({
  selectedCount,
  totalCount,
  isBusy = false,
  labels,
  onSelectAll,
  onDeselectAll,
  children,
}: Readonly<{
  selectedCount: number;
  totalCount: number;
  isBusy?: boolean;
  labels: Readonly<{
    selected: string;
    selectAll: string;
    deselectAll: string;
  }>;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  children: ReactNode;
}>) {
  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <MotionSurface
          floating
          noContainer
          spacing="sm"
          shadow="md"
          variants={floatingBarPresence}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex w-fit flex-wrap items-center justify-center gap-4 rounded"
        >
          <Paragraph margin="none" role="status" className="shrink-0 grow">
            {labels.selected}
          </Paragraph>
          {selectedCount < totalCount && (
            <Button
              size="sm"
              variant="text"
              onClick={onSelectAll}
              disabled={isBusy}
            >
              {labels.selectAll}
            </Button>
          )}
          <div className="flex items-center gap-2">{children}</div>
          <CloseButton
            size="sm"
            className="grow"
            onClick={onDeselectAll}
            title={labels.deselectAll}
          />
        </MotionSurface>
      )}
    </AnimatePresence>
  );
}
