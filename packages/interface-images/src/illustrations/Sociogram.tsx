import {
  CanvasBackground,
  type CanvasIllustrationProps,
  Edge,
  Node,
} from './kit.tsx';

// The centre stays clear: a background image often marks the participant or
// crosses its axes there.
const top = { x: 148, y: 62 };
const left = { x: 88, y: 144 };
const lowerLeft = { x: 142, y: 232 };
const upperRight = { x: 246, y: 92 };
const right = { x: 318, y: 152 };
const lowerRight = { x: 240, y: 230 };

export const Sociogram = ({
  background = 'circles',
}: CanvasIllustrationProps) => (
  <>
    <CanvasBackground setting={background} />
    <Edge from={top} to={left} />
    <Edge from={top} to={upperRight} slot={1} />
    <Edge from={left} to={lowerLeft} slot={2} />
    <Edge from={upperRight} to={right} />
    <Edge from={upperRight} to={lowerRight} slot={1} />
    <Edge from={right} to={lowerRight} slot={2} />
    <Node {...top} slot={0} />
    <Node {...left} slot={1} selected />
    <Node {...lowerLeft} slot={2} />
    <Node {...upperRight} slot={2} selected />
    <Node {...right} slot={1} />
    <Node {...lowerRight} slot={0} selected />
  </>
);
