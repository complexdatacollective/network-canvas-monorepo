'use client';

import { ListFilter } from 'lucide-react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Checkbox from '@codaco/fresco-ui/form/fields/Checkbox';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import StatusBadge from '~/app/dashboard/protocols/_components/status/StatusBadge';
import type { ProtocolVersionOption } from '~/queries/interviews';

import type { ProtocolVersions } from './InterviewsTable/searchParams';

const messages = defineMessages({
  title: {
    id: 'fresco.ProtocolVersionFilter.title',
    defaultMessage: 'Protocol and version',
    description:
      'Title of the filter above the interviews table that narrows the list to protocols, or to some versions of a protocol. Also the label of its button when nothing is chosen.',
  },
  hint: {
    id: 'fresco.ProtocolVersionFilter.hint',
    defaultMessage: 'Choose a protocol, or only some of its versions.',
    description:
      'Description under the title of the filter that narrows the interviews table by protocol and version.',
  },
  buttonName: {
    id: 'fresco.ProtocolVersionFilter.buttonName',
    defaultMessage: 'Protocol and version: {selection}',
    description:
      'Accessible name of the button of the protocol filter when something is chosen. selection is the name of the chosen protocol with its versions, or the number of chosen protocols.',
  },
  someVersions: {
    id: 'fresco.ProtocolVersionFilter.someVersions',
    defaultMessage:
      '{name}, {count, plural, one {version} other {versions}} {versions}',
    description:
      'Label of the button of the protocol filter when only some versions of one protocol are chosen. name is the name of the protocol, versions is a list of version numbers such as “2 and 3”, count is how many numbers the list has.',
  },
  severalProtocols: {
    id: 'fresco.ProtocolVersionFilter.severalProtocols',
    defaultMessage: '{count, plural, one {# protocol} other {# protocols}}',
    description:
      'Label of the button of the protocol filter when more than one protocol is chosen. count is the number of chosen protocols.',
  },
  version: {
    id: 'fresco.ProtocolVersionFilter.version',
    defaultMessage: 'Version {version, number}',
    description:
      'Label of a checkbox in the protocol filter, below the name of a protocol, that chooses one version of the protocol.',
  },
  interviews: {
    id: 'fresco.ProtocolVersionFilter.interviews',
    defaultMessage: '{count, plural, one {# interview} other {# interviews}}',
    description:
      'Beside a protocol or a version in the protocol filter: how many interviews used it.',
  },
  clear: {
    id: 'fresco.ProtocolVersionFilter.clear',
    defaultMessage: 'Clear filter',
    description:
      'Button at the end of the protocol filter that removes every choice in it.',
  },
  noProtocols: {
    id: 'fresco.ProtocolVersionFilter.noProtocols',
    defaultMessage: 'There are no published protocols.',
    description:
      'Shown in the protocol filter above the interviews table when Fresco has no protocol that interviews can use.',
  },
});

/** The interviews of some protocols. `'all'` includes later versions. */
export default function ProtocolVersionFilter({
  protocols,
  value,
  onChange,
}: Readonly<{
  protocols: readonly ProtocolVersionOption[];
  value: readonly ProtocolVersions[];
  onChange: (value: ProtocolVersions[]) => void;
}>) {
  const intl = useAppIntl();
  const id = useId();

  const choose = (
    protocol: ProtocolVersionOption,
    versions: ProtocolVersions['versions'],
  ) => {
    const others = value.filter(
      ({ lineageId }) => lineageId !== protocol.lineageId,
    );
    const isEveryVersion =
      versions === 'all' || versions.length === protocol.versions.length;
    onChange(
      versions.length === 0
        ? others
        : [
            ...others,
            {
              lineageId: protocol.lineageId,
              versions: isEveryVersion ? 'all' : versions,
            },
          ],
    );
  };

  const [first, ...rest] = value;
  const only =
    rest.length === 0
      ? protocols.find(({ lineageId }) => lineageId === first?.lineageId)
      : undefined;
  let selection: string | null = null;
  if (first && only) {
    selection =
      first.versions === 'all'
        ? only.name
        : intl.formatMessage(messages.someVersions, {
            name: only.name,
            count: first.versions.length,
            versions: intl.formatList(
              first.versions.map((version) => intl.formatNumber(version)),
            ),
          });
  } else if (first) {
    selection = intl.formatMessage(messages.severalProtocols, {
      count: value.length,
    });
  }

  const interviews = (count: number) => (
    <span className="ms-auto shrink-0 ps-4 text-sm whitespace-nowrap">
      {intl.formatMessage(messages.interviews, { count })}
    </span>
  );

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            icon={<ListFilter aria-hidden />}
            aria-label={
              selection === null
                ? undefined
                : intl.formatMessage(messages.buttonName, { selection })
            }
            className="tablet-landscape:w-auto h-auto min-h-12 w-full max-w-full py-2 text-wrap"
          />
        }
      >
        <span dir="auto" className="text-match-parent min-w-0 wrap-anywhere">
          {selection ?? intl.formatMessage(messages.title)}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-md max-w-[calc(100vw-2rem)]">
        <PopoverTitle className="font-heading text-lg font-bold">
          {intl.formatMessage(messages.title)}
        </PopoverTitle>
        <PopoverDescription>
          {intl.formatMessage(
            protocols.length === 0 ? messages.noProtocols : messages.hint,
          )}
        </PopoverDescription>
        <ul className="mt-4 flex max-h-80 flex-col gap-4 overflow-y-auto p-1">
          {protocols.map((protocol) => {
            const versions = value.find(
              ({ lineageId }) => lineageId === protocol.lineageId,
            )?.versions;
            const chosen =
              versions === 'all'
                ? protocol.versions.map(({ versionNumber }) => versionNumber)
                : (versions ?? []);
            const protocolId = `${id}-${protocol.lineageId}`;
            return (
              <li key={protocol.lineageId}>
                <label
                  htmlFor={protocolId}
                  className="flex cursor-pointer items-start gap-3"
                >
                  <Checkbox
                    id={protocolId}
                    size="sm"
                    className="mt-1"
                    checked={versions === 'all'}
                    indeterminate={versions !== undefined && versions !== 'all'}
                    onCheckedChange={(checked) =>
                      choose(protocol, checked ? 'all' : [])
                    }
                  />
                  <span
                    dir="auto"
                    className="text-match-parent min-w-0 font-semibold wrap-anywhere"
                  >
                    {protocol.name}
                  </span>
                  {interviews(
                    protocol.versions.reduce(
                      (total, version) => total + version.interviews,
                      0,
                    ),
                  )}
                </label>
                {protocol.versions.length > 1 && (
                  <ul className="ms-8 mt-2 flex flex-col gap-2">
                    {protocol.versions.map(
                      ({ versionNumber, interviews: count }) => {
                        const versionId = `${protocolId}-${versionNumber}`;
                        return (
                          <li key={versionNumber}>
                            <label
                              htmlFor={versionId}
                              className="flex cursor-pointer items-start gap-3"
                            >
                              <Checkbox
                                id={versionId}
                                size="sm"
                                className="mt-1"
                                checked={chosen.includes(versionNumber)}
                                onCheckedChange={(checked) =>
                                  choose(
                                    protocol,
                                    checked
                                      ? [...chosen, versionNumber].toSorted(
                                          (a, b) => a - b,
                                        )
                                      : chosen
                                          .filter(
                                            (other) => other !== versionNumber,
                                          )
                                          .toSorted((a, b) => a - b),
                                  )
                                }
                              />
                              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                                <span>
                                  {intl.formatMessage(messages.version, {
                                    version: versionNumber,
                                  })}
                                </span>
                                {versionNumber === protocol.liveVersion && (
                                  <StatusBadge status="live" />
                                )}
                                {interviews(count)}
                              </span>
                            </label>
                          </li>
                        );
                      },
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        {value.length > 0 && (
          <Button
            variant="text"
            size="sm"
            className="mt-4"
            onClick={() => onChange([])}
          >
            {intl.formatMessage(messages.clear)}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
