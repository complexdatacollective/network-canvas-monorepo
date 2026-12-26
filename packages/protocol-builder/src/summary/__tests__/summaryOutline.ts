const RECORDED_ATTRIBUTES = [
  'id',
  'href',
  'lang',
  'dir',
  'colspan',
  'value',
  'aria-hidden',
  'data-attribute-type',
  'data-number',
  'data-rule-part',
];

const attributesOf = (element: Element): string =>
  RECORDED_ATTRIBUTES.flatMap((name) => {
    const value = element.getAttribute(name);
    return value === null || (name === 'id' && value.startsWith('base-ui-'))
      ? []
      : [` ${name}="${value}"`];
  }).join('');

const pictureName = (element: Element): string | null => {
  if (element.matches('img')) return element.getAttribute('alt');
  return element.matches('svg') ? element.getAttribute('aria-label') : null;
};

const linesOf = (node: Node): string[] => {
  if (node instanceof Text) {
    const words = node.data.replace(/\s+/gu, ' ').trim();
    return words === '' ? [] : [words];
  }
  if (!(node instanceof Element)) return [];
  if (node.matches('img, svg')) {
    const name = pictureName(node);
    return name ? [`<picture> ${name}`] : [];
  }
  const children = Array.from(node.childNodes).flatMap(linesOf);
  const attributes = attributesOf(node);
  return node.matches('div, span, picture, source') && attributes === ''
    ? children
    : [`<${node.localName}${attributes}>`, ...children];
};

/**
 * The words, elements and links of a summary in the order of the document,
 * one on each line. Styling is left out, so that only a change of what the
 * document says changes the outline.
 */
export const summaryOutline = (container: Element): string => {
  const surface = container.querySelector('.protocol-summary-surface');
  if (surface === null) throw new Error('There is no summary.');
  return `${linesOf(surface).join('\n')}\n`;
};
