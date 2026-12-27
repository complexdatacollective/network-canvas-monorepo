import type { ReactNode } from 'react';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';

type ExternalLinkProps = {
  children: ReactNode;
  href: string;
  className?: string;
  /** Skip the prose-link treatment when another component supplies styling. */
  unstyled?: boolean;
};

/** A link to another site, which opens in a new tab. */
const ExternalLink = ({ unstyled = false, ...link }: ExternalLinkProps) => {
  const Link = unstyled ? 'a' : NativeLink;
  return <Link {...link} target="_blank" rel="noopener noreferrer" />;
};

export default ExternalLink;
