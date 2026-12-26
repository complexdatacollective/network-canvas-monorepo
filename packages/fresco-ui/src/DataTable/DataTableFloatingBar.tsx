'use client';

import { type RowData, type Table } from '@tanstack/react-table';
import { AnimatePresence } from 'motion/react';
import { type ComponentProps } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import CloseButton from '../CloseButton';
import { useAnimationsDisabled } from '../hooks/useSafeAnimate';
import { MotionSurface } from '../layout/Surface';
import { floatingBarPresence } from '../motion';
import Paragraph from '../typography/Paragraph';
import { cx } from '../utils/cva';
import { type DataTableFeatures } from './features';

export const messages = defineMessages({
  rowsSelected: {
    id: 'frescoUi.dataTableFloatingBar.rowsSelected',
    defaultMessage:
      '{count, plural, one {# row selected} other {# rows selected}}',
    description:
      'Selection summary shown in the floating action bar above a table.',
  },
});

type DataTableFloatingBarProps<TData extends RowData> = {
  table: Table<DataTableFeatures, TData>;
  className?: string;
} & Omit<ComponentProps<typeof MotionSurface>, 'table' | 'className'>;

export function DataTableFloatingBar<TData extends RowData>({
  table,
  children,
  className,
  ...props
}: DataTableFloatingBarProps<TData>) {
  // TanStack Table returns a mutable ref with stable identity, defeating React Compiler memoization.
  'use no memo';
  const intl = useAppIntl();
  const animationsDisabled = useAnimationsDisabled();
  const selectedCount = table.getFilteredSelectedRowModel().rows.length;

  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <MotionSurface
          key="floating-bar"
          floating
          spacing="sm"
          shadow="md"
          variants={floatingBarPresence}
          initial={animationsDisabled ? false : 'initial'}
          animate="animate"
          exit="exit"
          className={cx(
            'fixed inset-x-4 bottom-4 z-50 mx-auto flex w-fit flex-wrap items-center justify-center gap-4 rounded',
            className,
          )}
          noContainer
          {...props}
        >
          <Paragraph className="shrink-0 grow" margin="none">
            {intl.formatMessage(messages.rowsSelected, {
              count: selectedCount,
            })}
          </Paragraph>
          <div className="flex gap-2">{children}</div>
          <CloseButton
            size="sm"
            className="grow"
            onClick={() => table.toggleAllRowsSelected(false)}
          />
        </MotionSurface>
      )}
    </AnimatePresence>
  );
}
