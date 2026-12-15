import { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { nameLocalizedText } from '@codaco/protocol-builder/localization/localizedTextNames';
import {
  collectLocalizedStrings,
  type CurrentProtocol,
  INTERFACE_TEXT_MESSAGES,
  type LocalizedString,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type MessageArguments,
} from '@codaco/protocol-validation';

import MiniTable from './MiniTable';
import PrintedPage from './PrintedPage';
import SectionFrame from './Stage/SectionFrame';
import SummaryContext from './SummaryContext';
import { SummaryMarkdown, SummaryMessage, SummaryText } from './SummaryText';

const messages = defineMessages({
  title: {
    id: 'architect.protocolSummary.interfaceText.title',
    defaultMessage: 'Interview wording',
    description:
      'Heading of the printable protocol summary section that lists the words the interview itself shows, such as its buttons and messages, rather than text written for a stage or codebook entry.',
  },
});

/** Where the summary section starts, which the contents links to. */
export const INTERFACE_TEXT_ANCHOR = 'interface-text';

/**
 * How each of the protocol's interface texts is written, and the arguments it
 * may use, by group and name. They come from the protocol schema, as the
 * translation table's do, so the summary shows a message as the same versions
 * the table shows, and formatted text as formatted.
 */
const interfaceTextSites = (
  interfaceText: unknown,
): ReadonlyMap<
  string,
  Readonly<{
    format: LocalizedStringFormat;
    lines: LocalizedTextLines;
    arguments?: MessageArguments;
  }>
> =>
  new Map(
    collectLocalizedStrings({ interfaceText }).flatMap((site) =>
      site.path[0] !== 'interfaceText'
        ? []
        : [[site.path.slice(1).join('.'), site] as const],
    ),
  );

type Entry = Readonly<{ group: string; key: string; value: LocalizedString }>;

/**
 * The interface text a protocol holds, the groups and the entries within them
 * in the order the wording is defined in, whatever order the protocol stores
 * them in.
 */
export const heldInterfaceText = (
  interfaceText: CurrentProtocol['interfaceText'],
): readonly Entry[] => {
  const held: Readonly<
    Record<
      string,
      Readonly<Record<string, LocalizedString | undefined>> | undefined
    >
  > = interfaceText ?? {};
  // An entry that stands in for several catalog messages is listed once.
  const entries = new Map<string, Entry>();
  for (const { group, key } of INTERFACE_TEXT_MESSAGES) {
    const value = held[group]?.[key];
    if (value !== undefined)
      entries.set(`${group}.${key}`, { group, key, value });
  }
  return [...entries.values()];
};

const InterfaceText = () => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const entries = heldInterfaceText(protocol.interfaceText);
  if (entries.length === 0) return null;

  const sites = interfaceTextSites(protocol.interfaceText);
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const groupEntries = groups.get(entry.group);
    if (groupEntries) groupEntries.push(entry);
    else groups.set(entry.group, [entry]);
  }

  // The names the translation table gives them: the group, then the entry.
  const namesOf = (group: string, key: string) => {
    const [groupName, entryName] =
      nameLocalizedText(intl, protocol, ['interfaceText', group, key]) ?? [];
    return {
      group: groupName?.label ?? group,
      entry: entryName?.label ?? key,
    };
  };

  return (
    <PrintedPage id={INTERFACE_TEXT_ANCHOR}>
      <Heading level="h1">{intl.formatMessage(messages.title)}</Heading>
      {[...groups].map(([group, groupEntries]) => (
        <SectionFrame
          key={group}
          title={namesOf(group, groupEntries[0]?.key ?? '').group}
        >
          <MiniTable
            rotated
            rows={groupEntries.map(({ key, value }) => {
              const site = sites.get(`${group}.${key}`);
              const declaration = site?.arguments;
              return [
                namesOf(group, key).entry,
                declaration === undefined ? (
                  site?.format === 'markdown' ? (
                    <SummaryMarkdown
                      key={key}
                      value={value}
                      multiline={site.lines === 'multiple'}
                    />
                  ) : (
                    <SummaryText key={key} value={value} />
                  )
                ) : (
                  <SummaryMessage
                    key={key}
                    value={value}
                    messageArguments={declaration}
                  />
                ),
              ];
            })}
          />
        </SectionFrame>
      ))}
    </PrintedPage>
  );
};

export default InterfaceText;
