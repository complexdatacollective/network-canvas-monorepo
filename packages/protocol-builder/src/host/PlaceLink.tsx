import type { ReactNode } from 'react';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';

import type { EditorPlace } from './editorHost.ts';
import { useEditorHost } from './EditorHostProvider.tsx';

type PlaceLinkProps = Readonly<{
  place: EditorPlace;
  /** Called when the link is followed. */
  onNavigate?: () => void;
  className?: string;
  children: ReactNode;
}>;

/** A link to a place in the protocol, where the host takes the researcher. */
export default function PlaceLink({
  place,
  onNavigate,
  className,
  children,
}: PlaceLinkProps) {
  const { links } = useEditorHost();
  return (
    <NativeLink
      className={className}
      render={({ className: linkClassName, children: label }) => (
        <links.Link
          place={place}
          className={linkClassName}
          onClick={onNavigate}
        >
          {label}
        </links.Link>
      )}
    >
      {children}
    </NativeLink>
  );
}
