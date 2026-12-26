import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
} from 'react';

import { cx } from '~/utils/cva';

/*
 * The pieces from which a template's cut-paper artwork is made. A drawing is a
 * stack of levels, and `cut-paper.css` slides each level with the cursor by
 * its own amount. Everything is drawn in one space, 600 wide and 510 high,
 * whose bottom corner sits in the bottom corner of the card.
 */

const VIEW_BOX = '0 0 600 510';

/**
 * A level is drawn twice from the same pieces: once as the shadows that they
 * cast on the levels below, and once as the pieces themselves. The two slide
 * by different amounts, which is what makes the level look raised.
 */
const LayerContext = createContext<'shadows' | 'pieces'>('pieces');

type PaperLevelProps = {
  /**
   * How far the level slides with the cursor: 1 is the nearest level, and a
   * negative level lies behind the card and slides the other way.
   */
  z: number;
  /** How far the level lies above the ground, which places its shadow. */
  lift: number;
  children: ReactNode;
};

export const PaperLevel = ({ z, lift, children }: PaperLevelProps) => {
  const style: CSSProperties & { '--z': number; '--lift': number } = {
    '--z': z,
    '--lift': lift,
  };
  return (
    <>
      <svg
        viewBox={VIEW_BOX}
        className="paper-level paper-level-shadow"
        style={style}
      >
        <LayerContext value="shadows">{children}</LayerContext>
      </svg>
      <svg
        viewBox={VIEW_BOX}
        className="paper-level paper-level-pieces"
        style={style}
      >
        {children}
      </svg>
    </>
  );
};

type PieceProps = {
  /** The fill, as a utility that reads one of the card's `--cut-*` colours. */
  className: string;
  /** Whether the piece casts a shadow on the levels below. */
  casts?: boolean;
  /** Whether the piece casts a shadow on its own level. */
  drops?: boolean;
};

/** A piece of paper of any shape. Holes are drawn as further subpaths. */
export const Sheet = ({
  d,
  className,
  casts = false,
  drops = false,
  outlined = false,
}: PieceProps & {
  d: string;
  /** Whether the piece extends beyond its shape, as an outline around it. */
  outlined?: boolean;
}) => {
  const layer = useContext(LayerContext);
  const outline =
    outlined && 'stroke-(--cut-rim) stroke-10 [stroke-linejoin:round]';
  if (layer === 'shadows') {
    return casts ? (
      <path d={d} fillRule="evenodd" className={cx(outline)} />
    ) : null;
  }
  return (
    <>
      {drops && <PieceShadow d={d} />}
      <path d={d} fillRule="evenodd" className={cx(className, outline)} />
    </>
  );
};

/** A round piece of paper. */
export const Disc = ({
  x,
  y,
  r,
  className,
  casts = false,
}: Omit<PieceProps, 'drops'> & { x: number; y: number; r: number }) => {
  const layer = useContext(LayerContext);
  if (layer === 'shadows') {
    return casts ? <circle cx={x} cy={y} r={r} /> : null;
  }
  return <circle cx={x} cy={y} r={r} className={className} />;
};

/** A shadow that lies on the level of the piece that casts it. */
export const PieceShadow = ({
  d,
  towardsStart = false,
}: {
  d: string;
  towardsStart?: boolean;
}) =>
  useContext(LayerContext) === 'shadows' ? null : (
    <path
      d={d}
      fillRule="evenodd"
      transform={towardsStart ? 'translate(-7 9)' : 'translate(4 6.5)'}
      className="fill-(--paper-shade) opacity-24"
    />
  );

/**
 * A shadow on the levels below whose shape differs from that of its piece: the
 * shadow of a label has no holes where the label has its dots.
 */
export const CastShadow = ({ d }: { d: string }) =>
  useContext(LayerContext) === 'shadows' ? <path d={d} /> : null;

/** Names a shape for `Clipped`. */
export const Clip = ({ id, children }: { id: string; children: ReactNode }) =>
  useContext(LayerContext) === 'shadows' ? null : (
    <defs>
      <clipPath id={id}>{children}</clipPath>
    </defs>
  );

/** Shows its pieces only inside a shape that `Clip` names. */
export const Clipped = ({
  by,
  children,
}: {
  by: string;
  children: ReactNode;
}) =>
  useContext(LayerContext) === 'shadows' ? null : (
    <g clipPath={`url(#${by})`}>{children}</g>
  );

type EnterProps = {
  /** Where the pieces come from when the start screen opens. */
  from: 'left' | 'right' | 'below' | 'horizon' | 'centre' | 'fold' | 'nowhere';
  /** In seconds, after the entrance of the card itself. */
  delay?: number;
  children: ReactNode;
};

export const Enter = ({ from, delay = 0, children }: EnterProps) => {
  const style: CSSProperties & { '--enter-delay': string } = {
    '--enter-delay': `${delay}s`,
  };
  return (
    <g className="paper-enter" data-from={from} style={style}>
      {children}
    </g>
  );
};

/** Pieces that move when the card changes its proportions. */
export const Part = ({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) => <g className={cx('paper-part', className)}>{children}</g>;
