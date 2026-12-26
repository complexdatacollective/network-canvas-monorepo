'use client';

import { TriangleAlert } from 'lucide-react';
import { type ComponentProps, useMemo, useState } from 'react';

import {
  defineToolbarChild,
  ToolbarButton,
  type ToolbarButtonProps,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import {
  EditorHostProvider,
  useEditorHost,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import IssuesPanel from '@codaco/protocol-builder/issues/IssuesPanel';
import { useIssuesLabel } from '@codaco/protocol-builder/issues/useProtocolIssues';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useStageIssuesSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';

/** Opens a page of the protocol, after the question of an unsaved stage. */
const GuardedPlaceLink = ({
  place,
  ...props
}: { place: EditorPlace } & Omit<
  ComponentProps<typeof GuardedLink>,
  'href'
>) => {
  const { summary, source } = useProtocol();
  return (
    <GuardedLink
      href={protocolPath(summary.lineageId, source, place)}
      {...props}
    />
  );
};

/**
 * The issues of the draft and of the open stage, behind a button that counts
 * them. It is only drawn while there are issues.
 */
function IssuesControl({
  count,
  ref,
}: Readonly<{ count: number; ref?: ToolbarButtonProps['ref'] }>) {
  const host = useEditorHost();
  const stage = useStageIssuesSlot();
  const [isListOpen, setIsListOpen] = useState(false);
  const label = useIssuesLabel(count);
  const guardedHost = useMemo(
    () => ({ ...host, links: { ...host.links, Link: GuardedPlaceLink } }),
    [host],
  );
  const onOpenChange = stage?.onOpenChange ?? setIsListOpen;

  return (
    <ToolbarPopover
      ref={ref}
      open={stage?.open ?? isListOpen}
      onOpenChange={onOpenChange}
      contentProps={{
        'aria-label': label,
        'finalFocus': stage?.finalFocus,
        'side': 'top',
        'align': 'start',
        'className':
          'flex max-h-(--available-height) max-w-[min(var(--available-width),var(--container-lg))] flex-col p-0',
      }}
      trigger={
        <ToolbarButton
          variant="soft"
          color="warning"
          collapsible
          icon={<TriangleAlert aria-hidden />}
        >
          {label}
        </ToolbarButton>
      }
    >
      <EditorHostProvider host={guardedHost}>
        <EnclosingHeadingLevel level="h1">
          <IssuesPanel
            stage={stage?.stage}
            onNavigate={() => onOpenChange(false)}
          />
        </EnclosingHeadingLevel>
      </EditorHostProvider>
    </ToolbarPopover>
  );
}

export default defineToolbarChild(IssuesControl);
