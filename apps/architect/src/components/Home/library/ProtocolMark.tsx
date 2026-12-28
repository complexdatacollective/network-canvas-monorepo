import { cx } from '~/utils/cva';

/** The paper of a mark, its lines, and its three discs. */
const PAPERS = [
  'bg-[color-mix(in_oklab,var(--color-slate-blue)_24%,white)]',
  'bg-[color-mix(in_oklab,var(--color-sea-green)_24%,white)]',
  'bg-[color-mix(in_oklab,var(--color-mustard)_30%,white)]',
  'bg-[color-mix(in_oklab,var(--color-neon-coral)_18%,white)]',
];
const DISCS = [
  'fill-neon-coral',
  'fill-sea-green',
  'fill-mustard',
  'fill-slate-blue',
  'fill-cyber-grape',
];

/** The same numbers from 0 to 1 for the same text, however alike two texts are. */
const numbersFrom = (text: string) => {
  let hash = 2166136261;
  for (const character of text) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507) + 1831565813;
    return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
  };
};

/**
 * A small network that is different for each protocol, so that a researcher
 * recognizes a protocol in the list at a glance. It is made from the id, so it
 * stays the same when the protocol is renamed.
 */
const ProtocolMark = ({ id }: { id: string }) => {
  const next = numbersFrom(id);
  const paper = PAPERS[Math.floor(next() * PAPERS.length)];
  const firstColour = Math.floor(next() * DISCS.length);
  const turn = next() * Math.PI * 2;
  const discs = [0, 1, 2].map((index) => {
    const angle = turn + (index * 2 + next() * 0.9) * (Math.PI / 3);
    const distance = 11 + next() * 5;
    return {
      x: 28 + Math.cos(angle) * distance,
      y: 28 + Math.sin(angle) * distance,
      radius: 4 + next() * 4,
      fill: DISCS[(firstColour + index) % DISCS.length],
    };
  });
  const [first, ...others] = discs;
  return (
    <span
      aria-hidden
      className={cx('size-14 shrink-0 overflow-hidden rounded-2xl', paper)}
    >
      <svg viewBox="0 0 56 56" className="size-full">
        {first &&
          others.map(({ x, y }) => (
            <line
              key={`${x} ${y}`}
              x1={first.x}
              y1={first.y}
              x2={x}
              y2={y}
              className="stroke-cyber-grape stroke-[2.5]"
            />
          ))}
        {discs.map(({ x, y, radius, fill }) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r={radius} className={fill} />
        ))}
      </svg>
    </span>
  );
};

export default ProtocolMark;
