'use client';

import {
  ArrowUpDown,
  BookMarked,
  Image,
  Languages,
  type LucideIcon,
  Minus,
  PencilLine,
  Plus,
  Route as RouteIcon,
  SlidersHorizontal,
  TriangleAlert,
  Waypoints,
} from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type {
  FrescoPlace,
  ProtocolChange,
} from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  added: {
    id: 'fresco.ChangeList.added',
    defaultMessage: 'Added',
    description:
      'Badge in a list of changes to a protocol: the item is only in the later version.',
  },
  edited: {
    id: 'fresco.ChangeList.edited',
    defaultMessage: 'Edited',
    description:
      'Badge in a list of changes to a protocol: the settings of the item are different.',
  },
  moved: {
    id: 'fresco.ChangeList.moved',
    defaultMessage: 'Moved',
    description:
      'Badge in a list of changes to a protocol: the stage has another position in the interview.',
  },
  removed: {
    id: 'fresco.ChangeList.removed',
    defaultMessage: 'Removed',
    description:
      'Badge in a list of changes to a protocol: the item is only in the earlier version.',
  },
  path: {
    id: 'fresco.ChangeList.path',
    defaultMessage: 'Order and skip logic',
    description:
      'Heading of the changes to a protocol that decide which stages a participant sees, and in which order.',
  },
  stage: {
    id: 'fresco.ChangeList.stage',
    defaultMessage: 'Stages',
    description: 'Heading of the changes to the stages of a protocol.',
  },
  codebook: {
    id: 'fresco.ChangeList.codebook',
    defaultMessage: 'Codebook',
    description:
      'Heading of the changes to the codebook of a protocol: its node types, edge types and attributes.',
  },
  resources: {
    id: 'fresco.ChangeList.resources',
    defaultMessage: 'Resources',
    description:
      'Heading of the changes to the resources of a protocol, such as its images and data files.',
  },
  languages: {
    id: 'fresco.ChangeList.languages',
    defaultMessage: 'Languages',
    description: 'Heading of the changes to the languages of a protocol.',
  },
  details: {
    id: 'fresco.ChangeList.details',
    defaultMessage: 'Details',
    description:
      'Heading of the changes to the details of a protocol, such as its name and its description.',
  },
  count: {
    id: 'fresco.ChangeList.count',
    defaultMessage: '{count, plural, one {# change} other {# changes}}',
    description:
      'Beside the heading of one part of a protocol, such as “Stages”: the number of changes to that part.',
  },
  change: {
    id: 'fresco.ChangeList.change',
    defaultMessage: 'Change',
    description:
      'Heading of the first columns of a table of the changes to a protocol. The other columns are headed by the names of the two versions. Noun.',
  },
  notIn: {
    id: 'fresco.ChangeList.notIn',
    defaultMessage: 'Not in this version',
    description:
      'Shown in a table of the changes to a protocol, in the column of the version that does not contain an item.',
  },
  onlyIn: {
    id: 'fresco.ChangeList.onlyIn',
    defaultMessage: 'Only in this version',
    description:
      'Shown in a table of the changes to a protocol, in the column of the version that contains an item, when the other version does not contain it.',
  },
  open: {
    id: 'fresco.ChangeList.open',
    defaultMessage: 'Open',
    description:
      'Button beside a change to a protocol that opens the page where the item is.',
  },
  openItem: {
    id: 'fresco.ChangeList.openItem',
    defaultMessage: 'Open {name}',
    description:
      'Accessible name of the button that opens the page where a changed item of a protocol is. name is the name of the item, such as a stage.',
  },
  previously: {
    id: 'fresco.ChangeList.previously',
    defaultMessage: 'Previously “{value}”',
    description:
      'Shown below the name of a changed item of a protocol, such as a stage, when the item has another name than before. value is the earlier name.',
  },
  showAll: {
    id: 'fresco.ChangeList.showAll',
    defaultMessage: 'Show all {count, number} changes',
    description:
      'Button below the first changes to a protocol that shows the rest of the list. count is the number of all changes, and is more than four.',
  },
  showFewer: {
    id: 'fresco.ChangeList.showFewer',
    defaultMessage: 'Show fewer changes',
    description:
      'Button below a list of changes to a protocol that hides all but the first ones again.',
  },
  affectsData: {
    id: 'fresco.ChangeList.affectsData',
    defaultMessage:
      'This affects your data. Interviews that use the later version do not collect all the data that the earlier version collects.',
    description:
      'Warning below a change to a protocol, such as an attribute that was removed.',
  },
});

const kinds = {
  added: { icon: Plus, tone: 'success' },
  edited: { icon: PencilLine, tone: 'info' },
  moved: { icon: ArrowUpDown, tone: 'accent' },
  removed: { icon: Minus, tone: 'destructive' },
} as const satisfies Record<ProtocolChange['kind'], unknown>;

const areas = [
  ['path', RouteIcon],
  ['stage', Waypoints],
  ['codebook', BookMarked],
  ['resources', Image],
  ['languages', Languages],
  ['details', SlidersHorizontal],
] as const satisfies readonly (readonly [ProtocolChange['area'], LucideIcon])[];

const KindBadge = ({ kind }: Pick<ProtocolChange, 'kind'>) => {
  const intl = useAppIntl();
  const { icon: Icon, tone } = kinds[kind];
  return (
    <Badge
      tone={tone}
      appearance="outline"
      className="whitespace-nowrap"
      icon={<Icon aria-hidden className="size-3.5 shrink-0" />}
    >
      {intl.formatMessage(messages[kind])}
    </Badge>
  );
};

const Value = ({
  children,
  isQuiet = false,
}: Readonly<{ children: string | null; isQuiet?: boolean }>) => (
  // `cx` takes `text-match-parent` for a colour, so the two are kept apart.
  <span className={cx('block text-sm', isQuiet && 'text-text/75')}>
    <span
      dir="auto"
      className="text-match-parent block wrap-anywhere whitespace-pre-line"
    >
      {children}
    </span>
  </span>
);

const columns =
  'grid grid-cols-2 gap-x-5 gap-y-2 px-6 @min-[50rem]:grid-cols-[6.5rem_minmax(0,1.45fr)_minmax(0,1.05fr)_minmax(0,1.15fr)_4.5rem] @min-[50rem]:gap-5';

type Sides = Readonly<{
  /** The heads of the columns, which may contain a control. */
  before: ReactNode;
  after: ReactNode;
  /** In place of the changes when there are none to show. */
  notice: ReactNode;
  onOpen: (place: FrescoPlace) => void;
}>;

/** The two values of a change, or what differs when it has none to show. */
function Values({ change }: Readonly<{ change: ProtocolChange }>) {
  const intl = useAppIntl();
  const { kind, before, after, detail } = change;
  const details = detail.join('\n');
  if (kind === 'edited' && before === null && after === null) {
    return (
      <div className="col-span-2">
        <Value>{details}</Value>
      </div>
    );
  }
  const missing = intl.formatMessage(messages.notIn);
  const only =
    kind === 'edited' || kind === 'moved'
      ? null
      : intl.formatMessage(messages.onlyIn);
  const cell = (
    value: string | null,
    { isMissing, hasDetails }: { isMissing: boolean; hasDetails: boolean },
  ) => (
    <div className="min-w-0">
      {isMissing ? (
        <Value isQuiet>{missing}</Value>
      ) : (
        <Value>
          {[value, hasDetails && details].filter(Boolean).join('\n') || only}
        </Value>
      )}
    </div>
  );
  return (
    <>
      {cell(before, {
        isMissing: kind === 'added',
        hasDetails: kind === 'removed',
      })}
      {cell(after, {
        isMissing: kind === 'removed',
        hasDetails: kind !== 'removed',
      })}
    </>
  );
}

function Row({
  change,
  onOpen,
}: Readonly<{ change: ProtocolChange; onOpen: Sides['onOpen'] }>) {
  const intl = useAppIntl();
  const { kind, label, what, place, affectsData } = change;
  return (
    <li className="py-3">
      <div className={cx(columns, 'items-start')}>
        <span>
          <KindBadge kind={kind} />
        </span>
        <div className="min-w-0 @max-[50rem]:col-span-2">
          <p
            dir="auto"
            className="font-heading text-match-parent font-bold wrap-anywhere"
          >
            {label}
          </p>
          <p className="text-text/75 text-sm wrap-anywhere">{what}</p>
        </div>
        <Values change={change} />
        {place !== null && (
          <Button
            size="sm"
            variant="text"
            aria-label={intl.formatMessage(messages.openItem, { name: label })}
            className="-me-4 -mt-2 justify-self-end @max-[50rem]:col-start-2 @max-[50rem]:row-start-1"
            onClick={() => onOpen(place)}
          >
            {intl.formatMessage(messages.open)}
          </Button>
        )}
      </div>
      {affectsData && (
        <p className="flex items-start gap-2 px-6 pt-2 text-sm @min-[50rem]:ms-[7.75rem]">
          <TriangleAlert
            aria-hidden
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          {intl.formatMessage(messages.affectsData)}
        </p>
      )}
    </li>
  );
}

const Table = ({
  changes,
  sides: { before, after, notice, onOpen },
}: Readonly<{ changes: readonly ProtocolChange[]; sides: Sides }>) => {
  const intl = useAppIntl();
  return (
    <Surface
      noContainer
      maxWidth="none"
      spacing="none"
      shadow="sm"
      className="@container overflow-clip"
    >
      <div className={cx(columns, 'border-outline items-start border-b py-3')}>
        <span
          aria-hidden
          className="font-heading col-span-2 self-center font-bold @max-[50rem]:hidden"
        >
          {intl.formatMessage(messages.change)}
        </span>
        <div className="min-w-0">{before}</div>
        <div className="min-w-0">{after}</div>
      </div>
      <div className="divide-outline divide-y">
        {areas.map(([area, Icon]) => {
          const inArea = changes.filter((change) => change.area === area);
          return (
            inArea.length > 0 && (
              <section key={area}>
                <div className="bg-surface-2/60 flex flex-wrap items-center gap-x-2.5 px-6 py-2.5">
                  <Icon aria-hidden className="size-5" />
                  <Heading level="h2" margin="none" className="text-base">
                    {intl.formatMessage(messages[area])}
                  </Heading>
                  <span className="text-text/75 text-sm">
                    {intl.formatMessage(messages.count, {
                      count: inArea.length,
                    })}
                  </span>
                </div>
                <ul className="divide-outline divide-y">
                  {inArea.map((change) => (
                    <Row key={change.id} change={change} onOpen={onOpen} />
                  ))}
                </ul>
              </section>
            )
          );
        })}
      </div>
      {notice && <div className="px-6 py-5">{notice}</div>}
    </Surface>
  );
};

/** What a change consists of, where there is room for only one of its values. */
const summaryOf = (
  { label, before, after, detail }: ProtocolChange,
  intl: IntlShape,
) => {
  // The label of an item that was renamed already shows the later name.
  const value =
    after === label && before !== null
      ? intl.formatMessage(messages.previously, { value: before })
      : (after ?? before);
  return [value, ...detail].filter(Boolean).join('\n');
};

/** How many changes a short list shows before the person asks for the rest. */
const FIRST = 3;

function ShortList({
  changes,
}: Readonly<{ changes: readonly ProtocolChange[] }>) {
  const intl = useAppIntl();
  const listId = useId();
  const [showsAll, setShowsAll] = useState(false);
  // A button that shows only one more change would save no space.
  const isLong = changes.length > FIRST + 1;
  const shown = isLong && !showsAll ? changes.slice(0, FIRST) : changes;
  return (
    <>
      <ul id={listId} className="divide-outline divide-y">
        {shown.map((change) => (
          <li
            key={change.id}
            className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 py-2.5"
          >
            <span>
              <KindBadge kind={change.kind} />
            </span>
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span
                  dir="auto"
                  className="font-heading text-match-parent font-bold wrap-anywhere"
                >
                  {change.label}
                </span>
                <span className="text-text/75 wrap-anywhere">
                  {change.what}
                </span>
              </p>
              <Value isQuiet>{summaryOf(change, intl)}</Value>
            </div>
          </li>
        ))}
      </ul>
      {isLong && (
        <Button
          size="sm"
          className="mt-2"
          aria-expanded={showsAll}
          aria-controls={listId}
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll
            ? intl.formatMessage(messages.showFewer)
            : intl.formatMessage(messages.showAll, { count: changes.length })}
        </Button>
      )}
    </>
  );
}

/**
 * What is different between two versions of a protocol. With `sides` it is a
 * table with both values, and otherwise a short list.
 */
export default function ChangeList({
  changes,
  sides,
}: Readonly<{ changes: readonly ProtocolChange[]; sides?: Sides }>) {
  return sides ? (
    <Table changes={changes} sides={sides} />
  ) : (
    <ShortList changes={changes} />
  );
}
