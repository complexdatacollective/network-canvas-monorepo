/*
 * REDCap build: replaces apps/architect's ExperimentsLink
 * (architect/vite.config.ts swaps the module), so that the links to the pages
 * of the protocol, on its card and in the bar, end with "Preview".
 */
import { Play } from 'lucide-react';
import { createElement, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';

import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import { NAV_ITEM_CLASS_NAME } from '~/components/ProjectNav/NavLink';
import { getProtocol } from '~/selectors/protocol';
import { cx } from '~/utils/cva';
import { reportError } from '~/utils/reportError';

/** Opens Architect's preview of the whole interview, from its first stage. */
export default function PreviewButton() {
  const protocol = useSelector(getProtocol);
  const { openDialog } = useDialog();
  const [opening, setOpening] = useState(false);
  const open = useCallback(async () => {
    if (!protocol || opening) return;
    setOpening(true);
    try {
      const result = await launchPreview({
        protocol,
        startStage: 0,
        useSyntheticData: false,
        earlierStageData: false,
        respectSkipLogic: true,
      });
      if (result.kind === 'popup-blocked')
        void openDialog({
          type: 'acknowledge',
          intent: 'info',
          title: 'The preview window was blocked',
          description:
            'Your browser blocked the window that shows the preview. Allow pop-up windows for this REDCap server, and select Preview again.',
        });
    } catch (error) {
      reportError(error);
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: 'The preview could not be opened',
        description: createElement(
          'span',
          null,
          error instanceof Error ? error.message : String(error),
        ),
      });
    } finally {
      setOpening(false);
    }
  }, [openDialog, opening, protocol]);
  // An icon on the bar, like the Experimental features link that it
  // replaces: its name is carried by screen-reader text and a tooltip, and
  // shown as text in the narrow-screen menu (`data-drawer-label`).
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={() => void open()}
            disabled={!protocol || opening}
            data-nc-action="preview"
            className={cx(NAV_ITEM_CLASS_NAME, 'hover:text-action gap-2')}
          />
        }
      >
        <Play className="size-4 shrink-0" aria-hidden />
        <span className="sr-only" data-drawer-label>
          Preview the interview
        </span>
      </TooltipTrigger>
      <TooltipContent>
        Preview the interview from its first stage
      </TooltipContent>
    </Tooltip>
  );
}
