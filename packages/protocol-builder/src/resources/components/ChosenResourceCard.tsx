import { Redacted } from 'effect';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import type { ResourceDescriptor } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import { resourceStatusLabel } from './resourceKinds.ts';
import ResourceThumbnail from './ResourceThumbnail.tsx';

export type ChosenResourceCardProps = Readonly<{
  descriptor: ResourceDescriptor;
  /**
   * Whether the card shows a picture of the resource. Off where the resource
   * is already shown beside the card, as a file in a text is beside its
   * settings.
   */
  showPreview?: boolean;
  /** What a researcher may do with this resource here. */
  actions?: ReactNode;
}>;

/** The card of the resource that a field holds, in the frame of the field. */
export default function ChosenResourceCard({
  descriptor,
  showPreview = true,
  actions,
}: ChosenResourceCardProps) {
  const intl = useAppIntl();

  return (
    <ResourceCard
      size="compact"
      kind={descriptor.kind}
      name={Redacted.value(descriptor.name)}
      status={resourceStatusLabel(descriptor.status, intl)}
      actions={actions}
      {...(showPreview && {
        picture: <ResourceThumbnail descriptor={descriptor} shape="row" />,
      })}
    />
  );
}
