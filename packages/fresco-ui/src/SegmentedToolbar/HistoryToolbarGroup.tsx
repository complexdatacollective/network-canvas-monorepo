'use client';

import { Redo, Undo } from 'lucide-react';

import { useAppIntl } from '@codaco/app-i18n/react';

import { toolbarMessages } from '../form/fields/richText/toolbarMessages';
import {
  defineToolbarChild,
  ToolbarGroup,
  type ToolbarGroupProps,
  ToolbarIconButton,
} from './SegmentedToolbar';

export type HistoryToolbarGroupProps = {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  ref?: ToolbarGroupProps['ref'];
};

/**
 * Undo and Redo, for a `SegmentedToolbar`. Show the group while either is
 * possible. It always has both buttons, so that they keep their places as a
 * person steps back and forward.
 */
const HistoryToolbarGroup = defineToolbarChild(function HistoryToolbarGroup({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  ref,
}: HistoryToolbarGroupProps) {
  const intl = useAppIntl();
  return (
    <ToolbarGroup ref={ref} aria-label="History controls">
      <ToolbarIconButton
        key="undo"
        aria-label={intl.formatMessage(toolbarMessages.undo)}
        icon={<Undo className="rtl:-scale-x-100" />}
        disabled={!canUndo}
        onClick={onUndo}
      />
      <ToolbarIconButton
        key="redo"
        aria-label={intl.formatMessage(toolbarMessages.redo)}
        icon={<Redo className="rtl:-scale-x-100" />}
        disabled={!canRedo}
        onClick={onRedo}
      />
    </ToolbarGroup>
  );
});

export default HistoryToolbarGroup;
