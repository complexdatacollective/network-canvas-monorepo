import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '~/utils/cva';

const LINE =
  'M25.5 29.6C37.6 41.3 48.6 51.5 64.4 66.7L67.6 63.3C54.5 51.1 43.7 40.5 28.4 26.5Z';
const SQUARE =
  'M48 51C60 50 72 49 82 49C80 60 82 70 84 80C73 78 63 78 53 80C52 70 50 60 48 51Z';
const DIAMOND =
  'M67 6C72 11 77 16 83 22C77 27 71 33 66 38C61 33 56 27 51 21C56 17 62 11 67 6Z';

/** Two people and two other things on a hill, joined by a strip of paper. */
const SampleArtwork = ({ className }: { className: string }) => (
  <svg
    aria-hidden
    viewBox="0 0 92 92"
    data-direction-exempt
    className={className}
  >
    <path
      d="M1 62C17 53 32 66 48 66C62 63 75 55 91 63L91 89L1 88Z"
      className="fill-slate-blue/25"
    />
    <g
      transform="translate(1.5 2.5)"
      className="fill-(--paper-shade) opacity-24"
    >
      <path d={LINE} />
      <circle cx={27} cy={28} r={17.5} />
      <path d={SQUARE} />
      <path d={DIAMOND} />
      <circle cx={26} cy={67} r={9} />
    </g>
    <path d={LINE} className="fill-white" />
    <circle cx={27} cy={28} r={17.5} className="fill-slate-blue" />
    <path d={SQUARE} className="fill-fresco-purple" />
    <path d={DIAMOND} className="fill-mustard" />
    <circle cx={26} cy={67} r={9} className="fill-white" />
  </svg>
);

type SampleCardProps = {
  name: string;
  /** Left out where there is little room. */
  description?: string;
  onOpen: () => void;
};

/** A protocol that is supplied with Architect, on a small piece of paper. */
const SampleCard = ({ name, description, onOpen }: SampleCardProps) => (
  <button
    type="button"
    onClick={onOpen}
    className={cx(
      'paper-note focusable flex w-full cursor-pointer items-center gap-3.5 bg-white px-4 text-start hover:bg-[color-mix(in_oklab,var(--color-slate-blue)_9%,white)]',
      description === undefined ? 'py-2' : 'py-3.5',
    )}
  >
    <SampleArtwork
      className={cx(
        'h-auto shrink-0',
        description === undefined ? 'w-12' : 'w-17',
      )}
    />
    <span className="flex min-w-0 flex-col gap-0.5">
      <Heading
        level="label"
        margin="none"
        render={<span />}
        // The name of a protocol that is written in English.
        lang="en"
        dir="auto"
        className="text-match-parent"
      >
        {name}
      </Heading>
      {description !== undefined && (
        <Paragraph
          intent="smallText"
          emphasis="muted"
          margin="none"
          render={<span />}
          className="text-balance"
        >
          {description}
        </Paragraph>
      )}
    </span>
  </button>
);

export default SampleCard;
