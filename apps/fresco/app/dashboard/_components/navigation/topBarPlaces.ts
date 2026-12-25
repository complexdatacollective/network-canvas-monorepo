import {
  LayoutDashboard,
  type LucideIcon,
  MessagesSquare,
  ScrollText,
  Settings,
  Users,
} from 'lucide-react';
import type { Route } from 'next';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';

const messages = defineMessages({
  dashboard: {
    id: 'fresco.NavigationBar.dashboard',
    defaultMessage: 'Dashboard',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the dashboard home page with summary statistics and the activity feed.',
  },
  protocols: {
    id: 'fresco.NavigationBar.protocols',
    defaultMessage: 'Protocols',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing the uploaded interview protocols.',
  },
  participants: {
    id: 'fresco.NavigationBar.participants',
    defaultMessage: 'Participants',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing study participants.',
  },
  interviews: {
    id: 'fresco.NavigationBar.interviews',
    defaultMessage: 'Interviews',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the page listing interviews, including those in progress and finished.',
  },
  settings: {
    id: 'fresco.NavigationBar.settings',
    defaultMessage: 'Settings',
    description:
      'Link in the main navigation bar of the researcher dashboard that opens the installation settings page. Noun, not the verb.',
  },
});

export type TopBarPlace = Readonly<{
  href: Route;
  label: MessageDescriptor;
  icon: LucideIcon;
}>;

export const mainPlaces: readonly TopBarPlace[] = [
  { href: '/dashboard', label: messages.dashboard, icon: LayoutDashboard },
  {
    href: '/dashboard/protocols',
    label: messages.protocols,
    icon: ScrollText,
  },
  {
    href: '/dashboard/participants',
    label: messages.participants,
    icon: Users,
  },
  {
    href: '/dashboard/interviews',
    label: messages.interviews,
    icon: MessagesSquare,
  },
];

export const settingsPlace: TopBarPlace = {
  href: '/dashboard/settings',
  label: messages.settings,
  icon: Settings,
};

const ACTIVITY_PATH = '/dashboard/activity' satisfies Route;

/** `true` on a page inside the place, whose link leads to the page above it. */
export const currentAt = (
  { href }: TopBarPlace,
  pathname: string,
): 'page' | 'true' | undefined => {
  if (pathname === href) return 'page';
  // The address of every page starts with that of the dashboard, but only the
  // page with all activity belongs to it.
  const inside = href === '/dashboard' ? ACTIVITY_PATH : `${href}/`;
  return pathname.startsWith(inside) ? 'true' : undefined;
};
