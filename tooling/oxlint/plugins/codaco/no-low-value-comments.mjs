// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

const TS_FILE = /\.[cm]?tsx?$/u;
const DIRECTIVE =
  /^\s*(?:(?:oxlint|eslint)-|@ts-|@effect-diagnostics|prettier-ignore|biome-ignore|c8 |istanbul |#(?:end)?region)/u;
const DIVIDER_LINE = /^(?:[-=*#~_/+]{3,}.*|.*[-=*#~_]{3,})$/u;
const TEST_STEP = /^(?:arrange|act|assert|given|when|then)\s*[:.]?$/iu;
const TASK_MARKER = /\b(?:TODO|FIXME|XXX|HACK)\b/u;
const TASK_LINK = /#\d+|https?:\/\//u;
// `owner/repo#123` names another project's tracker; a bare `#123` is our own history.
const BARE_ISSUE_REF = /(?<![\w/&#-])#[1-9]\d{2,4}(?![\w-])/u;
const CODE_SPAN = /`[^`]*`/gu;
const LICENSE = /^!|@license|\bcopyright\b|\bSPDX-License-Identifier\b/iu;
const JSDOC_TYPE = /^@(?:param|returns?|type|typedef)\s+\{/u;
const EMPTY_JSDOC_TAG = /^@(?:param(?:\s+\[?[\w$.]+\]?)?|returns?)$/u;
const COMMENTED_CODE =
  /^(?:(?:(?:const|let|var)\s+[\w${}[\], ]+=.*|import\s.+\sfrom\s+["'].+["']|(?:await\s+|return\s+)?[\w$.]+\(.*\)|[\w$.[\]]+\s*=\s*.+);|(?:if|for|while|switch)\s*\(.*\)\s*\{|\}(?:\s*else\s*\{)?)$/u;
const DECLARATION =
  /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:static\s+)?(?:readonly\s+)?(?:(?:const|let|var|function\*?|class|interface|type|enum)\s+)?([A-Za-z_$][\w$]*)\s*[?!]?\s*[:=(<{]/u;
const MAX_COMMENT_LINES = 4;
const MAX_RESTATING_WORDS = 6;
const FILLER_WORDS = new Set(
  'a an the of for to in on at by with from and or is are be this that it its as get set return create new current value given whether'.split(
    ' ',
  ),
);

const stem = (word) =>
  word.length > 3 ? word.replace(/([^s])s$/u, '$1') : word;
const words = (text) =>
  (text.toLowerCase().match(/[a-z0-9]+/gu) ?? [])
    .filter((word) => !FILLER_WORDS.has(word))
    .map(stem)
    .filter((word) => !FILLER_WORDS.has(word));
const identifierWords = (name) =>
  words(
    name
      .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/gu, '$1 $2'),
  );

const commentLines = (comment) =>
  comment.value
    .split('\n')
    .map((line) => line.replace(/^\s*\*?\s?/u, '').trim())
    .filter((line) => line !== '');

/** Consecutive `//` lines at one indent read as one comment. */
const groupComments = (allComments) => {
  const groups = [];
  for (const comment of allComments) {
    const group = groups.at(-1);
    const previous = group?.comments.at(-1);
    const continues =
      comment.type === 'Line' &&
      previous?.type === 'Line' &&
      previous.loc.end.line === comment.loc.start.line - 1 &&
      previous.loc.start.column === comment.loc.start.column;
    if (continues) {
      group.comments.push(comment);
      group.lines.push(...commentLines(comment));
    } else {
      groups.push({ comments: [comment], lines: commentLines(comment) });
    }
  }
  return groups;
};

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow comments that only repeat the code, divide sections or narrate tests, and comments that are too long.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    const isTypeScript = TS_FILE.test(context.filename);

    const restatesNextName = (lastLine, lines) => {
      if (lines.some((line) => line.startsWith('@'))) return false;
      const name = DECLARATION.exec(sourceCode.lines[lastLine] ?? '')?.[1];
      if (name === undefined) return false;
      const content = words(lines.join(' '));
      if (content.length === 0 || content.length > MAX_RESTATING_WORDS) {
        return false;
      }
      const nameWords = new Set(identifierWords(name));
      return content.every((word) => nameWords.has(word));
    };

    const problem = ({ comments, lines }) => {
      if (
        lines.length === 0 ||
        comments.some(({ value }) => DIRECTIVE.test(value))
      ) {
        return undefined;
      }
      const text = comments.map(({ value }) => value).join('\n');
      const isLine = comments[0].type === 'Line';
      if (lines.some((line) => DIVIDER_LINE.test(line))) {
        return 'Remove the section divider. Split the file, or let the structure of the code show the groups.';
      }
      if (isLine && lines.length === 1 && TEST_STEP.test(lines[0])) {
        return 'Remove the label for the test step.';
      }
      if (TASK_MARKER.test(text)) {
        if (!TASK_LINK.test(text)) {
          return 'Link the issue that tracks this work, or remove the marker.';
        }
      } else if (BARE_ISSUE_REF.test(text.replace(CODE_SPAN, ''))) {
        return 'Remove the issue or pull request number, because the git history records it. Keep the reason.';
      }
      if (isTypeScript && lines.some((line) => JSDOC_TYPE.test(line))) {
        return 'Remove the JSDoc type, because TypeScript already has it.';
      }
      if (lines.some((line) => EMPTY_JSDOC_TAG.test(line))) {
        return 'Remove the JSDoc tag that has no description.';
      }
      if (isLine && lines.every((line) => COMMENTED_CODE.test(line))) {
        return 'Delete the commented-out code, because the git history keeps it.';
      }
      if (restatesNextName(comments.at(-1).loc.end.line, lines)) {
        return 'Remove the comment, because it only repeats the name below it. If there is a reason to give, give that instead.';
      }
      if (lines.length > MAX_COMMENT_LINES && !LICENSE.test(text)) {
        return `Shorten this comment to ${MAX_COMMENT_LINES} lines or fewer. Keep the constraint and remove the background.`;
      }
      return undefined;
    };

    return {
      Program() {
        for (const group of groupComments(sourceCode.getAllComments())) {
          const message = problem(group);
          if (message === undefined) continue;
          context.report({
            loc: {
              start: group.comments[0].loc.start,
              end: group.comments.at(-1).loc.end,
            },
            message,
          });
        }
      },
    };
  },
};
