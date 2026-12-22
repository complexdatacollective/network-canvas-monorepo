import { Redacted } from 'effect';

import type { ResourceDescriptor } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import ResourceThumbnail from './ResourceThumbnail.tsx';

export type ResourceChoiceCardProps = Readonly<{
  descriptor: ResourceDescriptor;
  current: boolean;
  onSelect: (descriptor: ResourceDescriptor) => void;
  disabled?: boolean;
}>;

/** The card of a resource that a researcher can choose, as one button. */
export default function ResourceChoiceCard({
  descriptor,
  current,
  onSelect,
  disabled = false,
}: ResourceChoiceCardProps) {
  return (
    <ResourceCard
      size="compact"
      kind={descriptor.kind}
      name={Redacted.value(descriptor.name)}
      picture={<ResourceThumbnail descriptor={descriptor} shape="row" />}
      current={current}
      onSelect={() => onSelect(descriptor)}
      disabled={disabled}
    />
  );
}
