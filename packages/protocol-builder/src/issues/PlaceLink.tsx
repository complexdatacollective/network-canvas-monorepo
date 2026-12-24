import type { ReactNode } from 'react';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';

import type { EditorPlace } from '../host/editorHost.ts';
import { useEditorHost } from '../host/EditorHostProvider.tsx';

export type IssueNoteProps = Readonly<{
  /** Called when a link in the note is followed. */
  onNavigate?: () => void;
}>;

type PlaceLinkProps = IssueNoteProps &
  Readonly<{ place: EditorPlace; children: ReactNode }>;

/** A link in a note to the page of the editor where the issue is put right. */
export default function PlaceLink({
  place,
  onNavigate,
  children,
}: PlaceLinkProps) {
  const { links } = useEditorHost();
  return (
    <NativeLink
      render={({ className, children: label }) => (
        <links.Link place={place} className={className} onClick={onNavigate}>
          {label}
        </links.Link>
      )}
    >
      {children}
    </NativeLink>
  );
}
