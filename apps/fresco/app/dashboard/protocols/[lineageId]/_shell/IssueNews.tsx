'use client';

import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

const messages = defineMessages({
  more: {
    id: 'fresco.IssueNews.more',
    defaultMessage:
      '{count, plural, one {The draft now has # issue.} other {The draft now has # issues.}}',
    description:
      'Said to people who use a screen reader when the number of issues in the draft of a protocol has grown.',
  },
  fewer: {
    id: 'fresco.IssueNews.fewer',
    defaultMessage:
      '{count, plural, one {# issue left.} other {# issues left.}}',
    description:
      'Said to people who use a screen reader when an issue in the draft of a protocol was solved and others are left.',
  },
  none: {
    id: 'fresco.IssueNews.none',
    defaultMessage: 'The last issue is gone.',
    description:
      'Said to people who use a screen reader when the last issue in the draft of a protocol was solved. The button that lists the issues has disappeared.',
  },
});

/** Announces a changed number of issues, but not the number at the start. */
export default function IssueNews({ count }: Readonly<{ count: number }>) {
  const intl = useAppIntl();
  const [known, setKnown] = useState<{
    count: number;
    news: 'more' | 'fewer' | 'none' | null;
  }>({ count, news: null });
  if (known.count !== count) {
    const fewer = count === 0 ? 'none' : 'fewer';
    setKnown({ count, news: count > known.count ? 'more' : fewer });
  }
  return (
    <p role="status" className="sr-only">
      {known.news !== null &&
        intl.formatMessage(messages[known.news], { count })}
    </p>
  );
}
