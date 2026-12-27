import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

const messages = defineMessages({
  protocolWithVersions: {
    id: 'fresco.protocolWithVersions',
    defaultMessage:
      '{name}, {count, plural, one {version} other {versions}} {versions}',
    description:
      'A protocol and some of its versions. On the dashboard it is below the number of interviews that have not been exported; above the interviews table it is the label of the protocol filter when only some versions of one protocol are chosen. name is the name of the protocol, versions is a list of version numbers such as “2 and 3”, count is how many numbers the list has.',
  },
});

export const protocolWithVersions = (
  intl: IntlShape,
  name: string,
  versions: readonly number[],
): string =>
  intl.formatMessage(messages.protocolWithVersions, {
    name,
    count: versions.length,
    versions: intl.formatList(
      versions.map((version) => intl.formatNumber(version)),
    ),
  });
