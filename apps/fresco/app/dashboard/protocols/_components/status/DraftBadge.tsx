import { PencilLine } from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@codaco/fresco-ui/Badge';

/** Marks a draft, always with the same pencil, dashed line and color. */
export default function DraftBadge({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Badge
      tone="accent"
      appearance="outline"
      className="border-dashed [--badge-color:var(--draft)]"
      icon={<PencilLine aria-hidden className="size-3.5 shrink-0" />}
    >
      {children}
    </Badge>
  );
}
