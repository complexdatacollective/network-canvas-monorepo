import { ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@codaco/fresco-ui/Accordion';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

const messages = defineMessages({
  content: {
    id: 'protocolBuilder.importRefusal.content',
    defaultMessage:
      '{appName} cannot open this protocol, because it has the following problems:',
    description:
      'Introduces the list of problems shown when the application refuses to open a protocol because of its content, for example an empty prompt. appName is the name of the application, for example Fresco.',
  },
  files: {
    id: 'protocolBuilder.importRefusal.files',
    defaultMessage:
      '{appName} cannot open this protocol, because it cannot use these files:',
    description:
      'Introduces the list of files shown when the application refuses to open a protocol because some of the files that belong to it are missing or cannot be read. appName is the name of the application, for example Fresco.',
  },
  missing: {
    id: 'protocolBuilder.importRefusal.missingFile',
    defaultMessage: 'This file is missing from the protocol.',
    description:
      'Shown under the name of a file in the list of files that stop a protocol from being opened. The protocol refers to the file, but the file is not included in it.',
  },
  unreadable: {
    id: 'protocolBuilder.importRefusal.unreadableFile',
    defaultMessage: 'This file cannot be read.',
    description:
      'Shown under the name of a file in the list of files that stop a protocol from being opened. The file is included in the protocol, but it is damaged or is not in a format that can be read.',
  },
  validation: {
    id: 'protocolBuilder.importRefusal.validation',
    defaultMessage:
      '{appName} cannot open this protocol, because it is not a valid protocol.',
    description:
      'Shown when the application refuses to open a protocol that does not follow the rules of the Network Canvas protocol format, and the application cannot say which part is wrong. The technical details follow. appName is the name of the application, for example Fresco.',
  },
  technicalDetails: {
    id: 'protocolBuilder.importRefusal.technicalDetails',
    defaultMessage: 'Technical details (English)',
    description:
      'Label of the collapsed section, in an error dialog about opening a protocol, that holds the underlying error text. The text inside is always English, which the label says.',
  },
});

type DescribedPlace = Readonly<{
  key: string;
  /** The stage, codebook entry or other part of the protocol. */
  name: string;
  problems: readonly Readonly<{
    key: string;
    /** Where in the place the problem is, outermost first. */
    steps: readonly string[];
    sentence: string;
    /** The sentence is the validator's own, which is always English. */
    inEnglish: boolean;
  }>[];
}>;

export type ImportRefusalState =
  | Readonly<{ kind: 'content'; places: readonly DescribedPlace[] }>
  | Readonly<{
      kind: 'files';
      files: readonly Readonly<{
        name: string;
        reason: 'missing' | 'unreadable';
      }>[];
    }>
  | Readonly<{ kind: 'validation'; technicalDetails: string }>;

/** The underlying error's own words, collapsed, to quote when asking for help. */
export function ProtocolFailureDetails({
  detail,
}: Readonly<{ detail?: string }>) {
  const intl = useAppIntl();
  if (!detail) return null;
  return (
    <Accordion className="mt-4">
      <AccordionItem value="technical-details">
        <AccordionHeader>
          <AccordionTrigger>
            {intl.formatMessage(messages.technicalDetails)}
          </AccordionTrigger>
        </AccordionHeader>
        <AccordionPanel>
          <pre
            lang="en"
            dir="ltr"
            className="bg-surface-1 max-h-40 overflow-auto rounded-sm p-4 text-sm whitespace-pre-wrap"
          >
            {detail}
          </pre>
        </AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}

const listClass =
  'bg-surface-1 text-surface-1-contrast publish-colors m-0 mb-4 flex list-none flex-col gap-5 rounded-sm px-5 py-4';

const Place = ({ place }: { place: DescribedPlace }) => {
  const id = useId();
  return (
    <li className="m-0 p-0">
      <Heading
        id={id}
        level="h3"
        margin="none"
        dir="auto"
        className="text-match-parent text-lg"
      >
        {place.name}
      </Heading>
      <ul
        aria-labelledby={id}
        className="mt-2 mb-0 flex list-disc flex-col gap-2 ps-5"
      >
        {place.problems.map((problem) => (
          <li key={problem.key} className="m-0 p-0">
            {problem.steps.length > 0 && (
              <span className="flex flex-wrap items-center gap-1 text-sm font-semibold">
                {problem.steps.map((step, position) => (
                  <Fragment key={`${position}-${step}`}>
                    {position > 0 && (
                      <ChevronRight
                        aria-hidden="true"
                        className="size-3.5 shrink-0 rtl:-scale-x-100"
                      />
                    )}
                    <bdi>{step}</bdi>
                  </Fragment>
                ))}
              </span>
            )}
            <span
              dir="auto"
              lang={problem.inEnglish ? 'en' : undefined}
              className="text-match-parent block"
            >
              {problem.sentence}
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
};

/** The problems of a protocol, in a list for each place that has some. */
export const ProblemPlaces = ({
  places,
}: Readonly<{ places: readonly DescribedPlace[] }>) => (
  <ul className={listClass}>
    {places.map((place) => (
      <Place key={place.key} place={place} />
    ))}
  </ul>
);

type ImportRefusalProps = Readonly<{
  refusal: ImportRefusalState;
  appName: string;
  /** What the researcher can do next. */
  actions: ReactNode;
}>;

/** Why a protocol was not opened, and what the researcher can do about it. */
export default function ImportRefusal({
  refusal,
  appName,
  actions,
}: ImportRefusalProps) {
  const intl = useAppIntl();
  return (
    <>
      <Paragraph>
        {intl.formatMessage(messages[refusal.kind], { appName })}
      </Paragraph>
      {refusal.kind === 'content' && <ProblemPlaces places={refusal.places} />}
      {refusal.kind === 'files' && (
        <ul className={listClass}>
          {refusal.files.map(({ name, reason }, position) => (
            <li key={`${position}-${name}`} className="m-0 p-0">
              <span className="block font-semibold break-words">
                <bdi>{name}</bdi>
              </span>
              {intl.formatMessage(messages[reason])}
            </li>
          ))}
        </ul>
      )}
      {refusal.kind === 'validation' && (
        <ProtocolFailureDetails detail={refusal.technicalDetails} />
      )}
      {actions}
    </>
  );
}
