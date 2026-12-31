import { NavigationMenu } from '@base-ui/react/navigation-menu';
import {
  AlertTriangle,
  BookOpenText,
  FileImage,
  Languages,
  type LucideIcon,
  Printer,
  Timeline,
} from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { useId } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { springs } from '@codaco/fresco-ui/motion';
import { isStageEditorPath } from '~/hooks/useProtocolNavGuard';
import { type MessageConfig, formatConfig } from '~/i18n/formatConfig';
import { OVERVIEW_PATH } from '~/navigation/pageMorph';
import {
  getHasMissingTranslations,
  getHasUnusedAssets,
  getHasUnusedVariables,
  getHasVariableRoleConflicts,
} from '~/selectors/issues';

import ExperimentsLink from './ExperimentsLink';
import NavLink from './NavLink';
const configMessages = defineMessages({
  stages: {
    id: 'architect.projectNav.projectNav.config.stages',
    defaultMessage: 'Stages',
    description:
      'Label of the navigation tab for the page showing the stages of the protocol.',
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

/** The links to the pages of the open protocol, each a `NavLink` with a key. */
export const useProtocolPageLinks = () => {
  const intl = useAppIntl();
  const [page] = useLocation();
  // A stage is edited on a page of its own, which belongs to the stages.
  const location = isStageEditorPath(page) ? OVERVIEW_PATH : page;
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

  return [...tabs, <ExperimentsLink key="experiments" />];
};

type ProtocolPagesProps = Readonly<{ className?: string }>;

/** The links to the pages of the open protocol, in a row. */
const ProtocolPages = ({ className }: ProtocolPagesProps) => {
  const links = useProtocolPageLinks();
  const layoutId = useId();
  return (
    <LayoutGroup id={layoutId}>
      <NavigationMenu.Root
        aria-label={'Protocol pages'}
        data-part="protocol-pages"
        className={className}
      >
        <NavigationMenu.List className="flex flex-wrap items-center gap-x-8 gap-y-5">
          {links.map((link) => (
            <NavigationMenu.Item key={link.key} className="flex items-center">
              {link}
            </NavigationMenu.Item>
          ))}
        </NavigationMenu.List>
      </NavigationMenu.Root>
    </LayoutGroup>
  );
};

export default ProtocolPages;
