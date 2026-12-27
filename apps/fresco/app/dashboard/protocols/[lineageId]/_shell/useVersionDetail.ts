import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  interviews: {
    id: 'fresco.useVersionDetail.interviews',
    defaultMessage:
      '{count, plural, =0 {No interviews} one {# interview} other {# interviews}}',
    description:
      'Shown below the name of a published version of a protocol whose date of publication is not known: the number of interviews that use it.',
  },
  published: {
    id: 'fresco.useVersionDetail.published',
    defaultMessage:
      '{count, plural, =0 {{date}, no interviews} one {{date}, # interview} other {{date}, # interviews}}',
    description:
      'Shown below the name of a published version of a protocol: the date on which it was published, and the number of interviews that use it.',
  },
});

/** Says when a version was published, and how many interviews use it. */
export function useVersionDetail() {
  const intl = useAppIntl();
  return ({ publishedAt, interviews }: VersionSummary) =>
    publishedAt === null
      ? intl.formatMessage(messages.interviews, { count: interviews.total })
      : intl.formatMessage(messages.published, {
          count: interviews.total,
          date: intl.formatDate(publishedAt, { dateStyle: 'long' }),
        });
}
