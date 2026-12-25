'use client';

import { Archive, History, Lock, PencilLine, Radio } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import type { Person } from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  live: {
    id: 'fresco.StatusBadge.live',
    defaultMessage: 'Live',
    description:
      'Badge on the published version of a protocol that new interviews use.',
  },
  draft: {
    id: 'fresco.StatusBadge.draft',
    defaultMessage: 'Draft',
    description:
      'Badge on the draft of a protocol, which researchers edit and which no interview uses. A noun.',
  },
  earlier: {
    id: 'fresco.StatusBadge.earlier',
    defaultMessage: 'Earlier version',
    description:
      'Badge on a published version of a protocol that is not the live one.',
  },
  olderSchema: {
    id: 'fresco.StatusBadge.olderSchema',
    defaultMessage: 'Schema {schema, number}',
    description:
      'Badge on a version of a protocol that is stored in an older protocol format. schema is the number of the format, such as 8.',
  },
  editing: {
    id: 'fresco.StatusBadge.editing',
    defaultMessage: '{username} is editing',
    description:
      'Badge on the draft of a protocol while a person edits it. username is the full user name of that person.',
  },
});

type StatusBadgeProps = Readonly<
  | { status: 'live' | 'draft' | 'earlier' }
  | { status: 'older-schema'; schema: number }
  | { status: 'editing'; person: Pick<Person, 'username'> }
>;

/** The state of a protocol, or of one version of it, as an icon and words. */
export default function StatusBadge(props: StatusBadgeProps) {
  const intl = useAppIntl();
  switch (props.status) {
    case 'live':
      return (
        <Badge tone="success" appearance="outline" icon={<Icon of={Radio} />}>
          {intl.formatMessage(messages.live)}
        </Badge>
      );
    case 'draft':
      return (
        <Badge
          tone="warning"
          appearance="outline"
          className="border-dashed"
          icon={<Icon of={PencilLine} />}
        >
          {intl.formatMessage(messages.draft)}
        </Badge>
      );
    case 'older-schema':
      return (
        <Badge tone="neutral" appearance="outline" icon={<Icon of={Archive} />}>
          {intl.formatMessage(messages.olderSchema, { schema: props.schema })}
        </Badge>
      );
    case 'editing':
      return (
        <Badge tone="info" appearance="outline" icon={<Icon of={Lock} />}>
          <bdi>
            {intl.formatMessage(messages.editing, {
              username: props.person.username,
            })}
          </bdi>
        </Badge>
      );
    case 'earlier':
    default:
      return (
        <Badge tone="neutral" appearance="outline" icon={<Icon of={History} />}>
          {intl.formatMessage(messages.earlier)}
        </Badge>
      );
  }
}

const Icon = ({ of: Shape }: Readonly<{ of: typeof Radio }>) => (
  <Shape aria-hidden className="size-3.5 shrink-0" />
);
