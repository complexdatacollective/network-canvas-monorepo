import { Redacted } from 'effect';

import { useAppIntl } from '@codaco/app-i18n/react';

import type { ResourceDescriptor } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import { resourceStatusLabel } from './resourceKinds.ts';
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
  const intl = useAppIntl();

  return (
    <ResourceCard
      size="compact"
      kind={descriptor.kind}
      name={Redacted.value(descriptor.name)}
      status={resourceStatusLabel(descriptor.status, intl)}
      picture={<ResourceThumbnail descriptor={descriptor} shape="row" />}
      current={current}
      onSelect={() => onSelect(descriptor)}
      disabled={disabled}
    />
  );
}
