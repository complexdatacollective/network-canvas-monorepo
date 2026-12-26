import { Bar, color, Control, Panel, Radio } from './kit.tsx';

const card = { x: 56, width: 288 };
const inset = 24;
const title = { x: 94, y: 38, width: 148 };
const globe = { x: 64, radius: 16 };

/** Each language is written in its own way, so no two look alike. */
const languages = [
  { y: 72, words: [94] },
  { y: 126, words: [36, 62], chosen: true },
  { y: 180, words: [58, 26] },
];

export const LanguageChooser = () => (
  <Panel {...card} y={26} height={248} radius={20}>
    {/* The interview shows no globe: it tells this list apart from others. */}
    <g
      transform={`translate(${globe.x} ${title.y})`}
      fill="none"
      stroke={color.ink}
      strokeWidth={3.5}
      opacity={0.45}
    >
      <circle r={globe.radius} />
      <ellipse rx={7} ry={globe.radius} />
      <path d={`M${-globe.radius} 0H${globe.radius}`} />
    </g>
    <Bar x={title.x} y={title.y - 7} width={title.width} height={14} />
    {languages.map(({ y, words, chosen = false }) => (
      <Control
        key={y}
        x={inset}
        y={y}
        width={card.width - inset * 2}
        height={44}
        active={chosen}
      >
        <Radio x={26} y={22} r={9} checked={chosen} />
        {words.map((width, index) => (
          <Bar
            key={index}
            x={
              48 +
              words.slice(0, index).reduce((sum, word) => sum + word + 8, 0)
            }
            y={17}
            width={width}
            height={10}
          />
        ))}
      </Control>
    ))}
  </Panel>
);
