import { color, Node, Panel, Prompt } from './kit.tsx';

// The listed people can be of other types than the focal person, so slot 0 is
// the focal person's alone.
const listed = [
  { x: 60, y: 172, slot: 1, selected: false },
  { x: 130, y: 172, slot: 2, selected: true },
  { x: 200, y: 172, slot: 3, selected: false },
  { x: 270, y: 172, slot: 1, selected: true },
  { x: 340, y: 172, slot: 2, selected: false },
  { x: 60, y: 242, slot: 3, selected: true },
  { x: 130, y: 242, slot: 1, selected: false },
  { x: 200, y: 242, slot: 2, selected: false },
];

export const OneToManyDyadCensus = () => (
  <>
    <Prompt />
    {/* The tab that joins the focal person to the card. */}
    <path
      d="M150.4 130V126A10 10 0 0 0 159.1 111.1A47 47 0 1 1 240.9 111.1A10 10 0 0 0 249.6 126V130Z"
      fill={color.surface}
    />
    <Panel x={16} y={126} width={368} height={162} radius={22} />
    <Node x={200} y={88} r={38} slot={0} />
    {listed.map((node) => (
      <Node key={`${node.x}-${node.y}`} {...node} r={27} />
    ))}
  </>
);
