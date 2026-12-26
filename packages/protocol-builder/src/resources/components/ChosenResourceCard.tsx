import { Redacted } from 'effect';

import type { ResourceDescriptor } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import ResourceThumbnail from './ResourceThumbnail.tsx';

export type ChosenResourceCardProps = Readonly<{
  descriptor: ResourceDescriptor;
  /**
   * Whether the card shows a picture of the resource. Off where the resource
   * is already shown beside the card, as a file in a text is beside its
   * settings.
   */
  showPreview?: boolean;
}>;

/** The card of the resource that a field holds, in the frame of the field. */
export default function ChosenResourceCard({
  descriptor,
  showPreview = true,
}: ChosenResourceCardProps) {
  return (
    <ResourceCard
      size="compact"
      kind={descriptor.kind}
      name={Redacted.value(descriptor.name)}
      {...(showPreview && {
        picture: <ResourceThumbnail descriptor={descriptor} shape="row" />,
      })}
    />
  );
}
