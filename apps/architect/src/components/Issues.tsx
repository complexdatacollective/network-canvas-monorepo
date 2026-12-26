import { TriangleAlert } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';

import {
  ToolbarButton,
  ToolbarPopover,
  type ToolbarPopoverProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  EditorHostProvider,
  useEditorHost,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import IssuesPanel from '@codaco/protocol-builder/issues/IssuesPanel';
import {
  useIssuesLabel,
  useProtocolIssues,
} from '@codaco/protocol-builder/issues/useProtocolIssues';
import { useStageIssues } from '@codaco/protocol-builder/issues/useStageIssues';
import type {
  StageElsewhereStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import { NAV_BAR_REACH_VARIABLE, NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';

/**
 * Where the Issues panel opens, and how wide it may grow: a reading width, as
 * other popups of text have. Without it a long problem (the ones in other
 * stages name the stage first) widens the panel to the whole window.
 */
const issuesPanelProps: ToolbarPopoverProps['contentProps'] = {
  side: 'top',
  align: 'start',
  className:
    'p-0 max-w-[min(var(--available-width),var(--container-2xl))] max-h-(--available-height) flex flex-col',
  showArrow: true,
};

/**
 * A row leads to its field clear of the whole header, with the space that the
 * header keeps under the navigation bar.
 */
const FIELD_CLEARANCE = `var(${NAV_HEIGHT_VARIABLE}) - var(${NAV_BAR_REACH_VARIABLE}) + 1rem`;

/**
 * The Issues control's button: how many issues there are, on a pale tint of the
 * warning colour, so that it reads as a status beside the page's actions. It
 * keeps its label while the actions are drawn as icons.
 */
const IssuesTrigger = (
  props: Omit<React.ComponentProps<typeof ToolbarButton>, 'icon'>,
) => (
  <ToolbarButton
    {...props}
    variant="soft"
    color="warning"
    icon={<TriangleAlert aria-hidden />}
  />
);

/**
 * The Issues control for a toolbar outside the stage editor: the notes about
 * the protocol as a whole, while any is showing. The toolbar is drawn outside
 * the editor's host, so the panel is given the host that the page has.
 */
export function useProtocolIssuesToolbarControl(): React.ReactNode {
  const host = useEditorHost();
  const { count } = useProtocolIssues();
  const label = useIssuesLabel(count);
  const [open, setOpen] = useState(false);

  // The last note dismissed shuts the panel, and the control goes with it.
  if (open && count === 0) setOpen(false);
  if (count === 0) return null;

  return (
    <ToolbarPopover
      key="protocol-issues"
      open={open}
      onOpenChange={setOpen}
      contentProps={{ ...issuesPanelProps, 'aria-label': label }}
      trigger={<IssuesTrigger>{label}</IssuesTrigger>}
    >
      <EditorHostProvider host={host}>
        <IssuesPanel />
      </EditorHostProvider>
    </ToolbarPopover>
  );
}

type StageIssuesToolbarControl = {
  control: React.ReactNode;
  openIssues: () => void;
  /** Whether the list has at least one of the stage's own problems in it. */
  listed: boolean;
};

/** The Issues control for the stage editor's toolbar. */
export function useIssuesToolbarControl(
  problems: StageProblemsStore,
  sections?: StageSectionsStore,
  elsewhere?: StageElsewhereStore,
): StageIssuesToolbarControl {
  const host = useEditorHost();
  const { stage, count, open, onOpenChange, openIssues, listed, finalFocus } =
    useStageIssues({
      problems,
      sections,
      elsewhere,
      clearance: FIELD_CLEARANCE,
    });
  const label = useIssuesLabel(count);

  const control = useMemo<React.ReactNode>(
    () =>
      count === 0 ? null : (
        <ToolbarPopover
          key="stage-issues"
          open={open}
          onOpenChange={onOpenChange}
          contentProps={{
            ...issuesPanelProps,
            'aria-label': label,
            finalFocus,
          }}
          trigger={<IssuesTrigger>{label}</IssuesTrigger>}
        >
          <EditorHostProvider host={host}>
            <IssuesPanel stage={stage} />
          </EditorHostProvider>
        </ToolbarPopover>
      ),
    [count, finalFocus, host, label, onOpenChange, open, stage],
  );

  return { control, openIssues, listed };
}
