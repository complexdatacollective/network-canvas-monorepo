'use client';

import { useQueryState } from 'nuqs';
import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import Spinner from '@codaco/fresco-ui/Spinner';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { compareProtocols } from '~/lib/protocol-editing/compareProtocols';
import {
  comparePath,
  parseSource,
  protocolPath,
} from '~/lib/protocol-editing/paths';
import type {
  Outcome,
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import { useSourceName } from '../_shell/useSourceName';
import ChangeList from './ChangeList';

const messages = defineMessages({
  draftTitle: {
    id: 'fresco.ComparePage.draftTitle',
    defaultMessage: 'Changes in the draft',
    description:
      'Title of the page that shows what is different between a published version of a protocol and the draft.',
  },
  versionTitle: {
    id: 'fresco.ComparePage.versionTitle',
    defaultMessage: 'Changes in version {version}',
    description:
      'Title of the page that shows what is different between two published versions of a protocol. version is the number of the later version.',
  },
  count: {
    id: 'fresco.ComparePage.count',
    defaultMessage:
      '{count, plural, =0 {No changes since version {version}.} one {# change since version {version}.} other {# changes since version {version}.}} {affecting, plural, =0 {} one {# of them affects the data that you collect.} other {# of them affect the data that you collect.}}',
    description:
      'Below the title of the page that compares two versions of a protocol. version is the number of the earlier version. affecting is how many of the changes mean that the data of the two versions is different.',
  },
  noOther: {
    id: 'fresco.ComparePage.noOther',
    defaultMessage: 'There is no other version to compare with yet.',
    description:
      'Shown on the page that compares two versions of a protocol when the protocol has only one version, or only a draft.',
  },
  older: {
    id: 'fresco.ComparePage.older',
    defaultMessage: 'These versions cannot be compared',
    description:
      'Title of a notice on the page that compares two versions of a protocol.',
  },
  olderDescription: {
    id: 'fresco.ComparePage.olderDescription',
    defaultMessage:
      '{source} uses an older schema. Fresco compares only versions that use the current schema.',
    description:
      'Explains why two versions of a protocol cannot be compared. source is the name of a version, such as “Version 1”. A schema is the format of a protocol file.',
  },
  failed: {
    id: 'fresco.ComparePage.failed',
    defaultMessage: 'The version could not be loaded',
    description:
      'Title of a notice on the page that compares two versions of a protocol. The body says why.',
  },
  retry: {
    id: 'fresco.ComparePage.retry',
    defaultMessage: 'Try again',
    description:
      'Button that loads a version of a protocol again after it could not be loaded.',
  },
  comparedWith: {
    id: 'fresco.ComparePage.comparedWith',
    defaultMessage: 'Compared with: {source}',
    description:
      'Below the title of the page that compares two versions of a protocol, while there is no list of changes. source is the name of the other version, such as “Version 3”.',
  },
  with: {
    id: 'fresco.ComparePage.with',
    defaultMessage: 'Compare with',
    description:
      'Accessible name of the field in which a person chooses the version of a protocol to compare with. The names of the versions follow, such as “Version 3”.',
  },
  noChanges: {
    id: 'fresco.ComparePage.noChanges',
    defaultMessage:
      'The content is the same. Only the files of resources can be different.',
    description:
      'Shown on the page that compares two versions of a protocol when no change was found. The page does not look into the files of the resources, such as images.',
  },
  published: {
    id: 'fresco.ComparePage.published',
    defaultMessage:
      '{count, plural, =0 {{date}, no interviews} one {{date}, # interview} other {{date}, # interviews}}',
    description:
      'Below the name of a version on the page that compares two versions: the date of its publication and the number of its interviews.',
  },
  interviews: {
    id: 'fresco.ComparePage.interviews',
    defaultMessage:
      '{count, plural, =0 {No interviews} one {# interview} other {# interviews}}',
    description:
      'Below the name of a version on the page that compares two versions, when the date of its publication is not known.',
  },
  unpublished: {
    id: 'fresco.ComparePage.unpublished',
    defaultMessage: 'Not published yet',
    description:
      'Below the name of the draft on the page that compares two versions of a protocol.',
  },
});

const numberOf = (source: SourceId) =>
  source === 'draft' ? Infinity : Number(source.slice(1));

/** What a source is compared with when the address does not say. */
const defaultOther = (
  { live }: ProtocolSummary,
  source: SourceId,
  others: readonly SourceId[],
): SourceId | undefined => {
  if (source === 'draft' && live) return `v${live.versionNumber}`;
  // The newest of the versions before this one, or the one after it.
  return (
    others.find((other) => numberOf(other) < numberOf(source)) ?? others.at(-1)
  );
};

type Loaded = Readonly<{
  /** What was asked for, and the number of the attempt. */
  request: string;
  outcome: Outcome<CurrentProtocol | null>;
}>;

/** The content of a published version, or undefined while it is loaded. */
const useVersion = (rowId: string | undefined) => {
  const { client } = useProtocol();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const request = `${rowId}/${attempt}`;
  useEffect(() => {
    if (rowId === undefined) return undefined;
    let isCurrent = true;
    const load = async () => {
      const outcome = await client.versions.read(rowId);
      if (isCurrent) setLoaded({ request, outcome });
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [client, rowId, request]);
  return {
    outcome: loaded?.request === request ? loaded.outcome : undefined,
    retry: () => setAttempt((current) => current + 1),
  };
};

const SideDetail = ({ source }: Readonly<{ source: SourceId }>) => {
  const intl = useAppIntl();
  const { versions } = useProtocol().summary;
  const version = versions.find(
    ({ versionNumber }) => source === `v${versionNumber}`,
  );
  const count = version?.interviews.total ?? 0;
  const publishedAt = version?.publishedAt ?? null;
  return (
    <p className="text-text/75 mt-1 text-sm">
      {version === undefined && intl.formatMessage(messages.unpublished)}
      {version !== undefined &&
        (publishedAt === null
          ? intl.formatMessage(messages.interviews, { count })
          : intl.formatMessage(messages.published, {
              count,
              date: intl.formatDate(publishedAt, { dateStyle: 'long' }),
            }))}
    </p>
  );
};

/** What is different between the source in the address and another one. */
export default function ComparePage() {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const nameOf = useSourceName();
  const { summary, source, protocol } = useProtocol();
  const { lineageId, versions, draft } = summary;
  const [chosen, setChosen] = useQueryState('with');

  // The field changes its column when the other version becomes the later one,
  // and must then keep the focus.
  const [hasChosen, setHasChosen] = useState(false);

  const all: SourceId[] = [
    ...(draft === null ? [] : ['draft' as const]),
    ...versions.map(({ versionNumber }) => `v${versionNumber}` as const),
  ];
  const others = all.filter((other) => other !== source);
  // The content of the draft is only known where the draft is open.
  const readable = others.filter((other) => other !== 'draft');
  const requested = parseSource(chosen ?? '');
  const other =
    requested !== null && readable.includes(requested)
      ? requested
      : defaultOther(summary, source, readable);

  const { outcome, retry } = useVersion(
    versions.find(({ versionNumber }) => other === `v${versionNumber}`)?.rowId,
  );
  const isLater = other === undefined || numberOf(source) > numberOf(other);
  const to = isLater ? source : other;
  const from = isLater ? other : source;
  const otherProtocol = outcome?.data ?? null;
  const changes = useMemo(
    () =>
      protocol && otherProtocol
        ? compareProtocols({
            from: isLater ? otherProtocol : protocol,
            to: isLater ? protocol : otherProtocol,
            intl,
          })
        : null,
    [protocol, otherProtocol, isLater, intl],
  );

  const choose = (value: SourceId) => {
    setHasChosen(true);
    void (value === 'draft'
      ? push(comparePath(lineageId, 'draft', source))
      : setChosen(value));
  };
  const sideOf = (side: SourceId): ReactNode => (
    <>
      {side === source ? (
        <p className="font-heading flex min-h-10 items-center text-sm font-bold">
          {nameOf(side)}
        </p>
      ) : (
        <SelectField
          name="with"
          size="sm"
          className="@max-[50rem]:px-3"
          autoFocus={hasChosen}
          aria-label={intl.formatMessage(messages.with)}
          options={others.map((option) => ({
            value: option,
            label: nameOf(option),
          }))}
          value={side}
          onChange={(value) => {
            const next = parseSource(String(value));
            if (next !== null) choose(next);
          }}
        />
      )}
      <SideDetail source={side} />
    </>
  );

  const older =
    protocol === null ? source : outcome?.data === null ? other : undefined;
  const lead = () => {
    if (other === undefined) return intl.formatMessage(messages.noOther);
    if (changes === null) {
      return intl.formatMessage(messages.comparedWith, {
        source: nameOf(other),
      });
    }
    return intl.formatMessage(messages.count, {
      count: changes.length,
      version: from ? numberOf(from) : 0,
      affecting: changes.filter(({ affectsData }) => affectsData).length,
    });
  };

  const notice = () => {
    if (outcome?.error) {
      return (
        <Alert variant="destructive">
          <AlertTitle headingLevel="h2">
            {intl.formatMessage(messages.failed)}
          </AlertTitle>
          <AlertDescription>
            <p>{outcome.error}</p>
            <Button size="sm" className="mt-3" onClick={retry}>
              {intl.formatMessage(messages.retry)}
            </Button>
          </AlertDescription>
        </Alert>
      );
    }
    if (older !== undefined) {
      return (
        <Alert variant="info">
          <AlertTitle headingLevel="h2">
            {intl.formatMessage(messages.older)}
          </AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.olderDescription, {
              source: nameOf(older),
            })}
          </AlertDescription>
        </Alert>
      );
    }
    if (changes === null) return <Spinner className="mx-auto" />;
    return changes.length === 0 && intl.formatMessage(messages.noChanges);
  };

  return (
    <ProtocolMain>
      <PageHeader
        className="mb-8"
        headerText={
          to === 'draft'
            ? intl.formatMessage(messages.draftTitle)
            : intl.formatMessage(messages.versionTitle, {
                version: numberOf(to),
              })
        }
        subHeaderText={lead()}
      />
      {from !== undefined && (
        <ChangeList
          changes={changes ?? []}
          sides={{
            before: sideOf(from),
            after: sideOf(to),
            notice: notice(),
            onOpen: (place) => void push(protocolPath(lineageId, to, place)),
          }}
        />
      )}
    </ProtocolMain>
  );
}
