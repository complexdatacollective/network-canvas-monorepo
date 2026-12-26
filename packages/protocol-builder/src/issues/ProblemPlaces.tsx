import { ChevronRight } from 'lucide-react';
import { Fragment, useId } from 'react';

import Heading from '@codaco/fresco-ui/typography/Heading';

import type { DescribedPlace } from './describeProtocolProblems.ts';

/** The parts of a place that lead to a problem, from the outside in. */
export const ProblemSteps = ({
  steps,
}: Readonly<{ steps: readonly string[] }>) => (
  <span className="flex flex-wrap items-center gap-1 text-sm font-semibold">
    {steps.map((step, position) => (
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
);

const Place = ({
  place,
  nameInEnglish,
}: Readonly<{ place: DescribedPlace; nameInEnglish: boolean }>) => {
  const id = useId();
  return (
    <li className="m-0 p-0">
      <Heading
        id={id}
        level="h3"
        margin="none"
        dir="auto"
        lang={nameInEnglish ? 'en' : undefined}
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
            {problem.steps.length > 0 && <ProblemSteps steps={problem.steps} />}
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
export default function ProblemPlaces({
  places,
  namesInEnglish = false,
}: Readonly<{
  places: readonly DescribedPlace[];
  /** The names of the places are the validator's own, which are English. */
  namesInEnglish?: boolean;
}>) {
  return (
    <ul className="m-0 flex list-none flex-col gap-5 p-0">
      {places.map((place) => (
        <Place key={place.key} place={place} nameInEnglish={namesInEnglish} />
      ))}
    </ul>
  );
}
