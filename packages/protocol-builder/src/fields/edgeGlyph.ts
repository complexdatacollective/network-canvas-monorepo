/** The arrowheads on an edge: none, at its start, at its end, or at both. */
export type EdgeArrows = 'none' | 'start' | 'end' | 'both';

/** One SVG element of an edge's drawing. */
type EdgeGlyphElement = Readonly<{
  tag: 'line' | 'polyline' | 'circle';
  className: string;
  /** Attributes that SVG and React spell the same way. */
  attributes: Readonly<Record<string, string | number>>;
}>;

/** The end of an edge. */
const dot = (cx: number): EdgeGlyphElement => ({
  tag: 'circle',
  className: 'fill-current',
  attributes: { cx, cy: 10, r: 4.5 },
});

/**
 * The drawing of an edge: a line in the colour of the nearest `--edge-color`,
 * with an arrowhead at each end that the edge points to, and with `endpoints` a
 * dot at each end of the line. As data, since it is drawn both by React
 * (`EdgeGlyph`) and in the document of a text editor (`entityTypeMarkSpec`).
 */
export const edgeGlyph = (arrows: EdgeArrows, endpoints: boolean) => {
  const width = endpoints ? 44 : 40;
  const arrowInset = endpoints ? 11 : 2;
  const lineInset = endpoints ? 9 : 1.5;
  const atStart = arrows === 'start' || arrows === 'both';
  const atEnd = arrows === 'end' || arrows === 'both';
  const x1 = atStart ? arrowInset : lineInset;
  const x2 = width - (atEnd ? arrowInset : lineInset);
  const stroke = 'fill-none stroke-(--edge-color) stroke-[2.5]';
  const head = (points: string): EdgeGlyphElement => ({
    tag: 'polyline',
    className: stroke,
    attributes: { points },
  });
  const elements: readonly EdgeGlyphElement[] = [
    {
      tag: 'line',
      className: stroke,
      attributes: { x1, y1: 10, x2, y2: 10 },
    },
    ...(atStart ? [head(`${x1 + 5},5 ${x1},10 ${x1 + 5},15`)] : []),
    ...(atEnd ? [head(`${x2 - 5},5 ${x2},10 ${x2 - 5},15`)] : []),
    ...(endpoints ? [dot(4.5), dot(width - 4.5)] : []),
  ];
  return {
    viewBox: `0 0 ${width} 20`,
    // Arrows point along the reading order.
    className: [
      'shrink-0 overflow-visible [stroke-linecap:round] [stroke-linejoin:round]',
      ...(arrows === 'none' ? [] : ['rtl:-scale-x-100']),
    ].join(' '),
    elements,
  };
};
