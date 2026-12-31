import { FlaskConical } from 'lucide-react';
import { motion } from 'motion/react';
import { Link, useLocation } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { springs } from '@codaco/fresco-ui/motion';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';

import NavLink from './NavLink';

const messages = defineMessages({
  experimentalFeatures: {
    id: 'architect.projectNav.projectNav.experimentalFeatures',
    defaultMessage: 'Experimental features',
    description:
      'Name of the icon-only link in the project navigation bar that opens the page where experimental features are turned on. Shown as its tooltip, and as text in the narrow-screen menu.',
  },
});

const EXPERIMENTS_HREF = '/protocol/experiments';

/**
 * The link to the page of the experimental features. It is an icon, so its name
 * is carried by screen-reader text and a tooltip. The narrow-screen menu shows
 * the same text as a label (`data-drawer-label`, see `ProtocolBar`).
 */
const ExperimentsLink = () => {
  const label = useAppIntl().formatMessage(messages.experimentalFeatures);
  const [location] = useLocation();
  const isActive = location === EXPERIMENTS_HREF;
  return (
    <Tooltip>
      <NavLink
        href={EXPERIMENTS_HREF}
        active={isActive}
        render={<TooltipTrigger render={<Link href={EXPERIMENTS_HREF} />} />}
      >
        {isActive && (
          <motion.span
            layoutId="project-nav-active-outline"
            aria-hidden
            className="absolute -inset-2.5 rounded-full ring-2 ring-current/30"
            transition={springs.snap}
          />
        )}
        <span className="relative inline-flex items-center gap-2">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          <span className="sr-only" data-drawer-label>
            {label}
          </span>
        </span>
      </NavLink>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};

export default ExperimentsLink;
