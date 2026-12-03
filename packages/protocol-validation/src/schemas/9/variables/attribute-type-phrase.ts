/**
 * An attribute named by its type, with the article that English gives it, for
 * a sentence that a researcher reads: "an ordinal attribute", "a text
 * attribute".
 */
export const attributeOfType = (type: string): string =>
  `${/^[aeiou]/i.test(type) ? 'an' : 'a'} ${type} attribute`;
