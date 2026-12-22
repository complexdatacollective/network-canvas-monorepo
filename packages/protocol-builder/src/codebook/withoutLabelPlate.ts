import {
  LABEL_PLATE_ID,
  type ParsedNodeShapeSvg,
  parseNodeShapeSvg,
  serializeNodeShapeSvg,
} from '@codaco/fresco-ui/node/nodeShapeSvg';

const withoutLabelPlateElements = (
  children: ParsedNodeShapeSvg['children'],
): ParsedNodeShapeSvg['children'] =>
  children.flatMap((child): ParsedNodeShapeSvg['children'] => {
    if (typeof child === 'string') return [child];
    if (child.tag === 'rect' && child.attributes.id === LABEL_PLATE_ID) {
      return [];
    }
    return [{ ...child, children: withoutLabelPlateElements(child.children) }];
  });

/**
 * A custom shape's drawing without its label plate, which only frames a label
 * and reads as an empty box around none.
 */
export const withoutLabelPlate = (svg: string): string => {
  const parsed = parseNodeShapeSvg(svg);
  if (!parsed.success || parsed.shape.labelPlate !== true) return svg;
  return serializeNodeShapeSvg({
    ...parsed.shape,
    children: withoutLabelPlateElements(parsed.shape.children),
  });
};
