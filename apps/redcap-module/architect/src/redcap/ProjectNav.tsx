/*
 * REDCap build: replaces apps/architect's ProjectNav (architect/vite.config.ts
 * swaps the module). Differences from Architect's own bar:
 * - REDCap's status chip (with its popover) and the save state sit beside the
 *   protocol's name (RedcapStatus.tsx);
 * - "Preview" opens Architect's preview of the whole interview, from its first
 *   stage, in place of the Experimental features link (the flask).
 */
import {
  AlertTriangle,
  BookOpenText,
  Eye,
  FileImage,
  Languages,
  type LucideIcon,
  Play,
  Printer,
  Timeline,
} from 'lucide-react';
import { motion } from 'motion/react';
import { createElement, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { springs } from '@codaco/fresco-ui/motion';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import Breadcrumb, {
  type BreadcrumbItem,
} from '~/components/ProjectNav/Breadcrumb';
import NavLink, { NAV_ITEM_CLASS_NAME } from '~/components/ProjectNav/NavLink';
import NavShell from '~/components/ProjectNav/NavShell';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';
import { type MessageConfig, formatConfig } from '~/i18n/formatConfig';
import {
  getHasMissingTranslations,
  getHasUnusedAssets,
  getHasUnusedVariables,
  getHasVariableRoleConflicts,
} from '~/selectors/issues';
import { getProtocol, getProtocolName } from '~/selectors/protocol';
import { cx } from '~/utils/cva';
import { reportError } from '~/utils/reportError';

import RedcapStatus from './RedcapStatus';
const chromeMessages = defineMessages({
  untitledProtocol: {
    id: 'architect.chrome.projectNav.projectNav.untitledProtocol',
    defaultMessage: 'Untitled protocol',
    description:
      'Name shown in the top bar breadcrumb when the open protocol has no name yet.',
  },
});
const configMessages = defineMessages({
  stages: {
    id: 'architect.projectNav.projectNav.config.stages',
    defaultMessage: 'Stages',
    description:
      'Label of the navigation tab for the page showing the timeline of stages of the protocol.',
  },
  resources: {
    id: 'architect.projectNav.projectNav.config.resources',
    defaultMessage: 'Resources',
    description:
      'Label of the navigation tab for the page that manages uploaded resources: images, video, audio, data files and map API keys.',
  },
  codebook: {
    id: 'architect.projectNav.projectNav.config.codebook',
    defaultMessage: 'Codebook',
    description:
      'Label of the navigation tab for the page listing the node types, edge types and variables of the protocol.',
  },
  languages: {
    id: 'architect.projectNav.projectNav.config.languages',
    defaultMessage: 'Languages',
    description:
      'Project navigation tab for the languages a protocol is written in and their translations.',
  },
  summary: {
    id: 'architect.projectNav.projectNav.config.summary',
    defaultMessage: 'Summary',
    description:
      'Label of the navigation tab for the page showing a printable summary of the protocol.',
  },
});
const messages = defineMessages({
  readOnly: {
    id: 'architect.projectNav.projectNav.readOnly',
    defaultMessage: 'Read only',
    description:
      'Badge in the top bar next to the protocol name, shown when the protocol is open for viewing only and cannot be edited.',
  },
});
type Tab = {
  href: string;
  label: string;
  Icon: LucideIcon;
};

const TABS: MessageConfig<Tab>[] = [
  { href: '/protocol', label: configMessages.stages, Icon: Timeline },
  {
    href: '/protocol/assets',
    label: configMessages.resources,
    Icon: FileImage,
  },
  {
    href: '/protocol/codebook',
    label: configMessages.codebook,
    Icon: BookOpenText,
  },
  {
    href: '/protocol/localization',
    label: configMessages.languages,
    Icon: Languages,
  },
  { href: '/protocol/summary', label: configMessages.summary, Icon: Printer },
];

/** Opens Architect's preview of the whole interview, from its first stage. */
function PreviewButton() {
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
          actions: { primary: { label: 'OK', value: true } },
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
        actions: { primary: { label: 'OK', value: true } },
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

const ProjectNav = () => {
  const intl = useAppIntl();
  const [location] = useLocation();
  const accessMode = useProtocolAccessMode();
  const protocolName = useSelector(getProtocolName);
  const hasUnusedAssets = useSelector(getHasUnusedAssets);
  const hasUnusedVariables = useSelector(getHasUnusedVariables);
  const hasVariableRoleConflicts = useSelector(getHasVariableRoleConflicts);
  const hasMissingTranslations = useSelector(getHasMissingTranslations);

  // Per-tab warning descriptions, keyed by href. A defined value renders a
  // warning indicator on that tab and provides its screen-reader label.
  const tabWarnings: Record<string, string | undefined> = {
    '/protocol': hasVariableRoleConflicts
      ? 'has attributes written both with and without validation'
      : undefined,
    '/protocol/assets': hasUnusedAssets ? 'has unused resources' : undefined,
    '/protocol/codebook': hasUnusedVariables
      ? 'has unused attributes'
      : undefined,
    '/protocol/localization': hasMissingTranslations
      ? 'has missing translations'
      : undefined,
  };

  const breadcrumbItems: BreadcrumbItem[] = [
    {
      label:
        protocolName ?? intl.formatMessage(chromeMessages.untitledProtocol),
    },
  ];

  const tabs = formatConfig(TABS, intl).map(({ href, label, Icon }) => {
    const isActive = location === href;
    const warning = tabWarnings[href];
    return (
      <NavLink
        key={href}
        href={href}
        active={isActive}
        render={<Link href={href} />}
      >
        {isActive && (
          <motion.span
            layoutId="project-nav-active-outline"
            aria-hidden
            className="absolute -inset-x-4 -inset-y-2 rounded-full ring-2 ring-current/30"
            transition={springs.snap}
          />
        )}
        <span className="relative inline-flex items-center gap-2">
          <span className="relative inline-flex shrink-0">
            <Icon className="size-4 shrink-0" aria-hidden />
            {warning && (
              <AlertTriangle
                aria-hidden
                className="fill-warning absolute -inset-e-1.5 -top-1.5 size-3 text-white drop-shadow-sm"
              />
            )}
          </span>
          {label}
          {warning && (
            <span className="sr-only" lang="en">
              {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
              {`(${warning})`}
            </span>
          )}
        </span>
      </NavLink>
    );
  });

  const preview = <PreviewButton key="preview" />;

  // Every page stays reachable read-only, so the tabs stay too; what changes is
  // that nothing on them can be edited, which the bar states beside the
  // protocol's name — where it stays visible on a narrow bar, whose tabs move
  // into the drawer.
  const leading = (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Breadcrumb items={breadcrumbItems} />
      {accessMode === 'read-only' && (
        <Badge appearance="outline" className="shrink-0">
          <Eye className="size-3.5 shrink-0" aria-hidden />
          {intl.formatMessage(messages.readOnly)}
        </Badge>
      )}
      <RedcapStatus />
    </div>
  );

  return <NavShell leading={leading} items={[...tabs, preview]} />;
};

export default ProjectNav;
