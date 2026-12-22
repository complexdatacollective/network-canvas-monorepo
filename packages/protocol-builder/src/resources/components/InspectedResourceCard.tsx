import { Redacted } from 'effect';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import type { ResourceInspection } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import ResourceDetails from './ResourceDetails.tsx';
import { resourceStatusLabel } from './resourceKinds.ts';
import ResourcePreview from './ResourcePreview.tsx';
import ResourcePreviewBand from './ResourcePreviewBand.tsx';

export type InspectedResourceCardProps = Readonly<{
  inspection: ResourceInspection;
  /**
   * How the picture above the card is framed: a band it is fitted into, as the
   * resource library frames one, or the 16:9 interview canvas it will be drawn
   * on, which is what a researcher choosing a background needs to see.
   */
  previewShape?: 'thumbnail' | 'canvas';
  /**
   * Whether the card shows the resource itself (its picture, or a player for
   * a recording). Off where the resource is already shown beside the card,
   * as a file in a text is beside its settings.
   */
  showPreview?: boolean;
  /** What a researcher may do with this resource here. */
  actions?: ReactNode;
}>;

/** The card of the resource that a field holds, with what the host read of it. */
export default function InspectedResourceCard({
  inspection,
  previewShape = 'thumbnail',
  showPreview = true,
  actions,
}: InspectedResourceCardProps) {
  const intl = useAppIntl();
  const { descriptor } = inspection;
  const name = Redacted.value(descriptor.name);

  return (
    <ResourceCard
      kind={descriptor.kind}
      name={name}
      status={{ label: resourceStatusLabel(descriptor.status, intl) }}
      actions={actions}
      {...(showPreview && {
        className: 'max-w-lg',
        picture: (
          <ResourcePreviewBand descriptor={descriptor} shape={previewShape} />
        ),
      })}
    >
      <ResourceDetails inspection={inspection} />
      {showPreview && descriptor.kind === 'audio' && (
        <ResourcePreview
          resourceId={descriptor.id}
          kind={descriptor.kind}
          name={name}
          className="w-full"
        />
      )}
    </ResourceCard>
  );
}
