import { Bar, Node, NodeDrawer, Prompt } from './kit.tsx';

const categories = [
  { x: 72, fill: 'var(--cat-1)', label: 50, names: 34, target: false },
  { x: 200, fill: 'var(--cat-2)', label: 42, target: true },
  { x: 328, fill: 'var(--cat-3)', label: 56, names: 40, target: false },
];

export const CategoricalBin = () => (
  <>
    <Prompt />
    {categories.map(({ x, fill, label, names, target }) => (
      <g key={x} transform={`translate(${x} 113)`}>
        <circle
          r={target ? 60 : 55}
          fill={fill}
          fillOpacity={0.14}
          stroke={fill}
          strokeWidth={target ? 11 : 5}
        />
        <Bar x={-label / 2} y={names ? -11 : -14} width={label} height={10} />
        {/* Who is in the category: their names, and not their nodes. */}
        {names && <Bar x={-names / 2} y={6} width={names} height={6} />}
      </g>
    ))}
    <NodeDrawer y={196} />
    {/* The person being dragged, crossing into the highlighted category. */}
    <Node x={226} y={158} r={27} slot={1} />
  </>
);
