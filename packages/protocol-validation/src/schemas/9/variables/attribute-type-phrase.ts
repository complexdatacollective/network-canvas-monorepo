/**
 * The word that a sentence a researcher reads uses for each attribute type
 * whose word is not its type's id: Architect labels a `datetime` attribute
 * "Date", and "Boolean" always takes its capital. Every other type is named
 * by its id ("text", "number", "ordinal").
 */
const TYPE_WORDS: Readonly<Record<string, string>> = {
  boolean: 'Boolean',
  datetime: 'date',
};

const typeWord = (type: string): string => TYPE_WORDS[type] ?? type;

const articleFor = (word: string): string =>
  /^[aeiou]/i.test(word) ? 'an' : 'a';

/**
 * An attribute named by its type, with the article that English gives it, for
 * a sentence that a researcher reads: "an ordinal attribute", "a date
 * attribute", "a Boolean attribute".
 */
export const attributeOfType = (type: string): string => {
  const word = typeWord(type);
  return `${articleFor(word)} ${word} attribute`;
};

/**
 * An attribute of any of `types`, for a sentence that a researcher reads: "a
 * number, date or scalar attribute".
 */
export const attributeOfTypes = (types: readonly string[]): string => {
  const words = types.map(typeWord);
  const listed =
    words.length < 2
      ? words.join('')
      : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;
  return `${articleFor(words[0] ?? '')} ${listed} attribute`;
};
