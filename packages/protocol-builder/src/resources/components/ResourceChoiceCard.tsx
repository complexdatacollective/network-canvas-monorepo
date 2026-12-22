import { Redacted } from 'effect';

import { useAppIntl } from '@codaco/app-i18n/react';

import type { ResourceDescriptor } from '../types.ts';
import ResourceCard from './ResourceCard.tsx';
import ResourceDetails from './ResourceDetails.tsx';
import { resourceStatusLabel } from './resourceKinds.ts';
import ResourcePreviewBand from './ResourcePreviewBand.tsx';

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
      kind={descriptor.kind}
      name={Redacted.value(descriptor.name)}
      status={{ label: resourceStatusLabel(descriptor.status, intl) }}
      picture={<ResourcePreviewBand descriptor={descriptor} presentational />}
      current={current}
      onSelect={() => onSelect(descriptor)}
      disabled={disabled}
      className="h-full"
    >
      <ResourceDetails inspection={{ descriptor }} />
    </ResourceCard>
  );
}
