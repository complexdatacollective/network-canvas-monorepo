import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from '@typescript/typescript6';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * Whether an edge type is directed, and which node types it connects, is read
 * only through the helpers in
 * `packages/protocol-validation/src/utils/edgeTypeRules.ts`, so the meaning of
 * an absent setting is decided in one place. This guard parses every
 * workspace's source and fails for any file outside the allow-list that reads
 * `directed` or `endpointRules`: as a property (`.directed`, `?.directed`), by
 * destructuring (declarations, parameters, and assignments at any depth,
 * including a `for...of` head), or by naming the field in a string. A string
 * is judged by the field name, not by the call around it, so `['directed']`,
 * `in`, `Object.hasOwn`, `Reflect.get`, lodash `get` with a key, an array path
 * or a dotted path, and a constant that later indexes an object are all reads.
 * Declaring the fields in a type, writing them as the keys of an object
 * literal or class, a sentence that mentions them, and a validation problem
 * that starts with a path (`path: sentence`) are not reads.
 *
 * The allow-list names the helpers, the codebook check that validates the
 * fields, the schema 8 to 9 migration and Interviewer's schema 8 export input
 * (which both remove them) and the SyntheticInterview writer. Later
 * work adds only files that read or write the codebook fields themselves. A file that uses either word for something
 * else, such as a GraphML attribute name, is not allow-listed: the exact
 * string and the call it is the first argument of (`setAttribute`) are
 * listed for that file alone in `PERMITTED_LITERALS`. Only a string in that
 * position is skipped; the same string used as a key, a path or a constant is
 * still a read there. Every allow-listed file must still read a field, and
 * every permitted string must still be used in its position in its file, so a
 * stale entry fails. Each failure message names the files and lines involved
 * and says what to change.
 *
 * It lives at the repository root, not in a package, so that a change to any
 * workspace re-runs it: the `//#test:invariants` turbo task lists every
 * workspace's source and `pnpm-workspace.yaml` as its inputs.
 */
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const ALLOWED_FILES = new Set([
  'packages/protocol-validation/src/utils/edgeTypeRules.ts',
  'packages/protocol-validation/src/schemas/9/codebook/codebook.ts',
  // Removes both fields from every edge type a schema 8 file carries.
  'packages/protocol-validation/src/schemas/9/migration.ts',
  'packages/protocol-utilities/src/SyntheticInterview.ts',
  // Removes both fields from every schema 8 edge type Interviewer exports.
  'apps/interviewer/src/lib/export/schema8ExportInput.ts',
  // Writes `directed` and the merged rules for `RefactorSetEdgeTypeDirection`.
  'packages/protocol-builder-core/src/sections/edgeTypeDirection.ts',
  // Writes both fields and the focal role for `setEdgeTypeDirection`.
  'apps/architect/src/ducks/modules/protocol/setEdgeTypeDirection.ts',
  // Writes both fields from the edge type editor's draft.
  'packages/protocol-builder/src/codebook/edgeTypeDraft.ts',
  // Pass the direction in a `RefactorSetEdgeTypeDirection` request to the plan
  // that writes it.
  'apps/fresco/lib/protocol-editing/handlers.ts',
  'packages/protocol-builder/src/testing/host/inMemoryHandlers.ts',
]);

/**
 * Strings that name a field but mean something else, by file. A string
 * literal is skipped only when its whole text is listed for the file it is in
 * and it is the first argument of a method call named `argumentOf`.
 */
const PERMITTED_LITERALS = new Map([
  [
    // The GraphML attribute that marks one edge as directed
    // (`setAttribute('directed', 'true')`). Whether the edge type is directed
    // is still read through `isDirectedEdgeType`.
    'packages/network-exporters/src/formatters/graphml/generateDataElements.ts',
    [{ text: 'directed', argumentOf: 'setAttribute' }],
  ],
]);

const EXCLUDED_WORKSPACES = new Set([
  'apps/architect-classic',
  'apps/interviewer-classic',
  // The vendored schema 8 Fresco, kept as it shipped.
  'apps/fresco/schema-8',
]);

/** Directories a scan must not walk into: output, caches and installed code. */
const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'storybook-static',
  'test-results',
  'playwright-report',
  '.turbo',
  '.next',
  '.source',
  '.netlify',
  '.wrangler',
  '.output',
  '.git',
  '__tests__',
  '__mocks__',
]);

const FIELDS = new Set(['directed', 'endpointRules']);

const isTestFile = (name) => /\.(test|spec)\.tsx?$/.test(name);
const isSourceFile = (name) =>
  /\.tsx?$/.test(name) && !name.endsWith('.d.ts') && !isTestFile(name);

const propertyNameText = (name) =>
  name !== undefined &&
  (ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNoSubstitutionTemplateLiteral(name))
    ? name.text
    : undefined;

// Whether a dot-separated path names a field: `'directed'`, `'edge.x.directed'`.
const pathNamesField = (text) =>
  text.split('.').some((segment) => FIELDS.has(segment));

// A validation problem as it is reported, `path: sentence`, such as
// `'codebook.edge.x.directed: Expected boolean'`. No accessor takes one.
const isReportedProblem = (text) => /^\S+: \S/.test(text);

/**
 * Whether an object or array literal is the target of an assignment, so its
 * properties are read rather than written: the left of `=`, the head of a
 * `for...of` or `for...in`, or nested inside such a target.
 */
const isAssignmentTarget = (node) => {
  const { parent } = node;
  if (parent === undefined) return false;
  if (ts.isParenthesizedExpression(parent)) return isAssignmentTarget(parent);
  if (
    ts.isBinaryExpression(parent) &&
    parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
  ) {
    return parent.left === node || isAssignmentTarget(parent);
  }
  if (
    (ts.isForOfStatement(parent) || ts.isForInStatement(parent)) &&
    parent.initializer === node
  ) {
    return true;
  }
  if (ts.isPropertyAssignment(parent) && parent.initializer === node) {
    return isAssignmentTarget(parent.parent);
  }
  if (
    ts.isArrayLiteralExpression(parent) ||
    ts.isSpreadElement(parent) ||
    ts.isSpreadAssignment(parent)
  ) {
    return isAssignmentTarget(parent);
  }
  return false;
};

const isInTypePosition = (node) => {
  for (let at = node.parent; at !== undefined; at = at.parent) {
    if (ts.isTypeNode(at) || ts.isInterfaceDeclaration(at)) return true;
  }
  return false;
};

/**
 * Whether a string naming a field is a name the code writes rather than reads:
 * a module specifier, or the key of an object literal or class member that is
 * not a destructuring target.
 */
const isWrittenName = (node) => {
  const { parent } = node;
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) {
    return parent.moduleSpecifier === node;
  }
  const keyOwner = ts.isComputedPropertyName(parent) ? parent.parent : parent;
  if (
    (ts.isPropertyAssignment(keyOwner) ||
      ts.isMethodDeclaration(keyOwner) ||
      ts.isPropertyDeclaration(keyOwner) ||
      ts.isGetAccessorDeclaration(keyOwner) ||
      ts.isSetAccessorDeclaration(keyOwner)) &&
    keyOwner.name === (keyOwner === parent ? node : parent)
  ) {
    return !(
      ts.isObjectLiteralExpression(keyOwner.parent) &&
      isAssignmentTarget(keyOwner.parent)
    );
  }
  return false;
};

/**
 * A field named in a string, wherever the string is used: an element access,
 * a key test, an accessor such as `Reflect.get` or lodash `get`, a path, a
 * computed destructuring key, or a constant that later indexes an object.
 */
const namesFieldInString = (node) => {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return !isReportedProblem(node.text) && pathNamesField(node.text);
  }
  if (ts.isTemplateExpression(node)) {
    return [
      node.head,
      ...node.templateSpans.map(({ literal }) => literal),
    ].some(({ text }) => pathNamesField(text));
  }
  return false;
};

const isPermittedBy = (node, { text, argumentOf }) =>
  (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
  node.text === text &&
  ts.isCallExpression(node.parent) &&
  node.parent.arguments[0] === node &&
  ts.isPropertyAccessExpression(node.parent.expression) &&
  node.parent.expression.name.text === argumentOf;

const namesFieldOutsideTypesAndKeys = (node) =>
  namesFieldInString(node) && !isInTypePosition(node) && !isWrittenName(node);

const readsField = (node, permitted) => {
  if (ts.isPropertyAccessExpression(node)) return FIELDS.has(node.name.text);
  if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
    return FIELDS.has(propertyNameText(node.propertyName ?? node.name));
  }
  if (ts.isObjectLiteralExpression(node) && isAssignmentTarget(node)) {
    return node.properties.some((property) =>
      FIELDS.has(propertyNameText(property.name)),
    );
  }
  if (namesFieldOutsideTypesAndKeys(node)) {
    return !permitted.some((entry) => isPermittedBy(node, entry));
  }
  return false;
};

const parseSource = (source, fileName) =>
  ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

/**
 * Each read of `directed` or `endpointRules` in this source, as the line it
 * starts on (from 1) and its text. `repoPath` picks the strings that
 * `permittedLiterals` permits in this file.
 */
const edgeTypeFieldReads = (
  source,
  repoPath = 'source.ts',
  permittedLiterals = PERMITTED_LITERALS,
) => {
  const permitted = permittedLiterals.get(repoPath) ?? [];
  const sourceFile = parseSource(source, repoPath);
  const reads = [];
  const visit = (node) => {
    if (readsField(node, permitted)) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(
        node.getStart(sourceFile),
      );
      reads.push({
        line: line + 1,
        text: node.getText(sourceFile).replace(/\s+/g, ' '),
      });
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return reads;
};

const readsEdgeTypeField = (source, repoPath, permittedLiterals) =>
  edgeTypeFieldReads(source, repoPath, permittedLiterals).length > 0;

const THIS_FILE = 'scripts/invariants/edge-type-field-readers.test.mjs';
const HELPERS_FILE = 'packages/protocol-validation/src/utils/edgeTypeRules.ts';

/**
 * The failure message for files that read a field outside the helpers: each
 * file with the line and text of each read, then what to do, in the order a
 * developer should try it.
 */
const unexpectedReadersMessage = (offenders) =>
  [
    'These files read `directed` or `endpointRules` outside the edge type helpers:',
    '',
    ...offenders.flatMap(({ repoPath, reads }) => [
      `  ${repoPath}`,
      ...reads.map(({ line, text }) => `    line ${line}: ${text}`),
    ]),
    '',
    'For each read, do the first of these that applies:',
    `  1. Read the field through the helpers in ${HELPERS_FILE}: isDirectedEdgeType, isDirectedEdgeTypeInRawCodebook (for a codebook that has not been validated yet), getEndpointRules, edgeTypeAllowsEndpoints, edgeTypeAllowsAnyPair, edgeTypeAllowsFocalPair, getListedNodeTypes, getFocalNodeTypes, oneToManyRepeatsPairs (for a One-to-Many Dyad Census prompt), getCensusPairQuestions, getCensusTypePairs, censusQuestionCount (for a census prompt), getEligibleOrderedPairs, validateNetworkAgainstEndpointRules or collapseUndirectedEndpointRules. Import them from \`@codaco/protocol-validation/edge-type-rules\`.`,
    '  2. If the name belongs to something unrelated to edge types, rename the identifier.',
    `  3. If the file writes the codebook field itself, add its full repository path to ALLOWED_FILES in ${THIS_FILE}, with a comment that says what it writes.`,
    `  4. If a string literal uses the word for something else, add that exact literal for that file to PERMITTED_LITERALS in ${THIS_FILE}, as { text, argumentOf }, where argumentOf names the method that the literal is the first argument of.`,
    '',
    'See "Reading edge types" in packages/protocol-validation/README.md.',
    '',
  ].join('\n');

const staleAllowedFilesMessage = (paths) =>
  [
    `These ALLOWED_FILES entries in ${THIS_FILE} name files that no longer read \`directed\` or \`endpointRules\` (or no longer exist). Remove each entry:`,
    ...paths.map((path) => `  ${path}`),
  ].join('\n');

const stalePermittedLiteralsMessage = (entries) =>
  [
    `These PERMITTED_LITERALS entries in ${THIS_FILE} no longer skip a read in their file. Remove each entry (the literal from that file's list, and the file when its list is empty):`,
    ...entries.map(([path, text]) => `  ${path}: '${text}'`),
  ].join('\n');

/**
 * The helper names that step 1 of `message` lists: the names between the
 * helpers file and "Import them from", without the parenthetical notes.
 */
const helpersNamedInStepOne = (message) => {
  const step =
    message.split('\n').find((line) => line.startsWith('  1. ')) ?? '';
  const start = step.indexOf(`${HELPERS_FILE}: `);
  const end = step.indexOf('Import them from');
  if (start < 0 || end < start) return [];
  return step
    .slice(start + HELPERS_FILE.length + 2, end)
    .replace(/\([^)]*\)/g, '')
    .split(/,|\sor\s/)
    .map((name) => name.trim().replace(/\.$/, ''))
    .filter((name) => name.length > 0);
};

/**
 * The helper names that the README's "Reading edge types" section lists as
 * bullets, from its heading to the next `## ` heading.
 */
const helpersListedInReadme = (readme) => {
  const heading = '## Reading edge types\n';
  const start = readme.indexOf(heading);
  if (start < 0) return [];
  const next = readme.indexOf('\n## ', start + heading.length);
  const section = readme.slice(start, next < 0 ? undefined : next);
  return [...section.matchAll(/^- `([A-Za-z0-9_$]+)\(/gm)].map(
    ([, name]) => name,
  );
};

const byName = (a, b) => a.localeCompare(b);

/** Throws the unexpected readers message when a file outside `allowedFiles` reads a field. */
const assertOnlyHelpersRead = (fieldReaders, allowedFiles) => {
  const offenders = fieldReaders.filter(
    ({ repoPath }) => !allowedFiles.has(repoPath),
  );
  if (offenders.length > 0) {
    throw new Error(unexpectedReadersMessage(offenders));
  }
};

/** Throws the stale ALLOWED_FILES message when an allow-listed file reads no field. */
const assertNoStaleAllowedFiles = (fieldReaders, allowedFiles) => {
  const readerPaths = new Set(fieldReaders.map(({ repoPath }) => repoPath));
  const stale = [...allowedFiles].filter((path) => !readerPaths.has(path));
  if (stale.length > 0) throw new Error(staleAllowedFilesMessage(stale));
};

/** Whether `entry` skips a string that would otherwise be a read. */
const skipsARead = (source, repoPath, entry) => {
  const visit = (node) =>
    (namesFieldOutsideTypesAndKeys(node) && isPermittedBy(node, entry)) ||
    ts.forEachChild(node, visit);
  return visit(parseSource(source, repoPath)) === true;
};

/**
 * Each permitted string that no longer skips a read in its file, as
 * `[repoPath, text]`. A missing file makes every string listed for it stale.
 */
const stalePermittedLiterals = (permittedLiterals, readSource) =>
  [...permittedLiterals].flatMap(([repoPath, entries]) => {
    const source = readSource(repoPath);
    return entries
      .filter(
        (entry) => source === undefined || !skipsARead(source, repoPath, entry),
      )
      .map(({ text }) => [repoPath, text]);
  });

/** Throws the stale PERMITTED_LITERALS message when a permitted string skips nothing. */
const assertNoStalePermittedLiterals = (permittedLiterals, readSource) => {
  const stale = stalePermittedLiterals(permittedLiterals, readSource);
  if (stale.length > 0) throw new Error(stalePermittedLiteralsMessage(stale));
};

/** The names of the values and functions that `source` exports. */
const exportedValueNames = (source, fileName) =>
  parseSource(source, fileName).statements.flatMap((statement) => {
    if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;
      if (statement.isTypeOnly || !clause || !ts.isNamedExports(clause)) {
        return [];
      }
      return clause.elements
        .filter((element) => !element.isTypeOnly)
        .map((element) => element.name.text);
    }
    const exported = ts
      .getModifiers?.(statement)
      ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) return [];
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.flatMap((declaration) =>
        ts.isIdentifier(declaration.name) ? [declaration.name.text] : [],
      );
    }
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      return [statement.name.text];
    }
    return [];
  });

const readRepoSource = (repoPath) => {
  const path = join(repoRoot, repoPath);
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
};

const toRepoPath = (path) => relative(repoRoot, path).split(sep).join('/');

/** The workspace roots `pnpm-workspace.yaml` names, as globs and as folders. */
const workspaceRoots = () => {
  const { packages } = parse(
    readFileSync(join(repoRoot, 'pnpm-workspace.yaml'), 'utf8'),
  );
  return packages.map((glob) => {
    if (!glob.endsWith('/*'))
      return { glob, directories: [join(repoRoot, glob)] };
    const parent = join(repoRoot, glob.slice(0, -2));
    const directories = existsSync(parent)
      ? readdirSync(parent, { withFileTypes: true })
          .filter(
            (entry) =>
              entry.isDirectory() && !SKIPPED_DIRECTORIES.has(entry.name),
          )
          .map((entry) => join(parent, entry.name))
      : [];
    return { glob, directories };
  });
};

const sourceFilesUnder = (directory) => {
  if (EXCLUDED_WORKSPACES.has(toRepoPath(directory))) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name) ? [] : sourceFilesUnder(path);
    }
    return entry.isFile() && isSourceFile(entry.name) ? [path] : [];
  });
};

const scanned = new Map(
  workspaceRoots().map(({ glob, directories }) => [
    glob,
    [...new Set(directories.flatMap(sourceFilesUnder))],
  ]),
);

const readers = [...new Set([...scanned.values()].flat())]
  .map(toRepoPath)
  .map((repoPath) => ({
    repoPath,
    reads: edgeTypeFieldReads(
      readFileSync(join(repoRoot, repoPath), 'utf8'),
      repoPath,
    ),
  }))
  .filter(({ reads }) => reads.length > 0);

describe('edge type field readers', () => {
  it.each([
    'const d = definition.directed;',
    'const d = codebook.edge?.[type]?.directed;',
    "const d = definition['endpointRules'];",
    'const d = definition[`directed`];',
    'const { directed } = codebook.edge[type];',
    'const { endpointRules = [] } = definition ?? {};',
    'const { directed: isDirected } = definition;',
    "const { 'endpointRules': rules } = definition;",
    'const {\n  name,\n  directed,\n} = definition;',
    'function f({ directed }: EdgeDefinition) { return directed; }',
    'const f = ({ endpointRules }) => endpointRules;',
    'let directed; ({ directed } = definition);',
    "const d = 'directed' in definition;",
    "const d = Object.hasOwn(definition, 'endpointRules');",
    "const d = definition.hasOwnProperty('directed');",
    "const d = Object.prototype.hasOwnProperty.call(definition, 'directed');",
    "const d = Reflect.has(definition, 'endpointRules');",
    "const d = Reflect.get(definition, 'directed');",
    "const d = get(definition, 'directed', false);",
    "const d = get(definition, 'endpointRules', []);",
    "const d = get(codebook, ['edge', type, 'directed']);",
    "const d = get(codebook, 'edge.knows.endpointRules');",
    'const d = get(codebook, `edge.${type}.directed`);',
    "const d = get(codebook, 'edge.close friends.directed');",
    "const { ['directed']: d } = definition;",
    'let d; ({ a: { directed: d } } = wrapper);',
    'let d; [{ directed: d }] = list;',
    'let d; [{ directed: d } = {}] = list;',
    'let endpointRules; for ({ endpointRules } of definitions) {}',
    "let d; ({ ['endpointRules']: d } = definition);",
    "const d = Object.keys(definition).includes('directed');",
    "const KEY = 'directed'; const d = definition[KEY];",
    "const d = pick(definition, ['directed', 'endpointRules']);",
    "const d = Object.entries(definition).find(([k]) => k === 'directed');",
    "const f = (key: string) => { switch (key) { case 'endpointRules': return 1; } };",
  ])('flags the read %j', (source) => {
    expect(readsEdgeTypeField(source)).toBe(true);
  });

  it.each([
    'type EdgeDefinition = { directed?: true; endpointRules?: Rule[] };',
    'const definition = { name: "Knows", directed: true };',
    'const message = "Edge type is directed and has endpointRules";',
    '// definition.directed is read through the helpers',
    'const directed = isDirectedEdgeType(codebook, type);',
    'type R = EdgeDefinition["endpointRules"];',
    "interface EdgeDefinition { 'directed'?: true }",
    "type Key = 'directed' | 'endpointRules';",
    "const definition = { 'directed': true, ['endpointRules']: [] };",
    "class Edge { 'directed' = true; }",
    "import directed from 'directed';",
    'const message = `Edge type "${name}" is directed, which this stage cannot use.`;',
    "const message = 'The edge type is directed.';",
    'const problem = \'codebook.edge.x.endpointRules.0.sourceType: Edge type "visits" names a missing node type.\';',
    'let d; d = { directed: true };',
  ])('does not flag %j', (source) => {
    expect(readsEdgeTypeField(source)).toBe(false);
  });

  describe('permitted literals', () => {
    const exporterFile = 'packages/elsewhere/src/graphml.ts';
    const otherFile = 'packages/elsewhere/src/other.ts';
    const permitted = new Map([
      [exporterFile, [{ text: 'directed', argumentOf: 'setAttribute' }]],
    ]);

    it('a permitted literal is skipped only in its own file', () => {
      expect(
        readsEdgeTypeField(
          "element.setAttribute('directed', 'true');",
          exporterFile,
          permitted,
        ),
      ).toBe(false);
    });

    it('the same literal in another file is still a read', () => {
      expect(
        readsEdgeTypeField(
          "element.setAttribute('directed', 'true');",
          otherFile,
          permitted,
        ),
      ).toBe(true);
    });

    it('a permitted literal is skipped in an optional call too', () => {
      expect(
        readsEdgeTypeField(
          "element?.setAttribute('directed', 'true');",
          exporterFile,
          permitted,
        ),
      ).toBe(false);
    });

    it.each([
      'const d = definition.directed;',
      "const d = definition['endpointRules'];",
      "const d = get(codebook, 'edge.knows.directed');",
      'const d = get(codebook, `edge.${type}.directed`);',
      'const { directed } = definition;',
      "const d = definition['directed'];",
      'const d = definition[`directed`];',
      "const d = codebook.edge?.[type]?.['directed'];",
      "const d = 'directed' in definition;",
      "const d = Object.hasOwn(definition, 'directed');",
      "const d = Reflect.get(definition, 'directed');",
      "const d = get(definition, 'directed', false);",
      "const d = get(codebook, ['edge', type, 'directed']);",
      "const d = readOwnProperty(readOwnProperty(codebook.edge, type), 'directed') === true;",
      "const KEY = 'directed'; const d = definition[KEY];",
      "const { ['directed']: d } = definition;",
      "element.setAttribute(name, 'directed');",
      "setAttribute('directed', 'true');",
      "element.getAttribute('directed');",
    ])(
      'still flags the read %j in the file that permits a literal',
      (source) => {
        expect(readsEdgeTypeField(source, exporterFile, permitted)).toBe(true);
      },
    );

    it('a permitted literal the file no longer holds fails as stale', () => {
      const sources = new Map([
        [exporterFile, "element.setAttribute('target', id);"],
      ]);
      expect(
        stalePermittedLiterals(
          new Map([
            [exporterFile, [{ text: 'directed', argumentOf: 'setAttribute' }]],
            [
              'packages/elsewhere/src/missing.ts',
              [{ text: 'directed', argumentOf: 'setAttribute' }],
            ],
          ]),
          (repoPath) => sources.get(repoPath),
        ),
      ).toEqual([
        [exporterFile, 'directed'],
        ['packages/elsewhere/src/missing.ts', 'directed'],
      ]);
    });

    it('a permitted literal that appears only in a comment or a longer string is stale', () => {
      expect(
        stalePermittedLiterals(
          permitted,
          () => "// 'directed'\nconst message = 'directed edge';",
        ),
      ).toEqual([[exporterFile, 'directed']]);
    });

    it.each([
      "type Key = 'source' | 'directed';\nelement.setAttribute(name, 'true');",
      "const attributes = { 'directed': 'true' };",
      "import directed from 'directed';",
      "const d = definition['directed'];",
      "element.getAttribute('directed');",
    ])('a permitted literal that skips nothing in %j is stale', (source) => {
      expect(stalePermittedLiterals(permitted, () => source)).toEqual([
        [exporterFile, 'directed'],
      ]);
    });

    it('a permitted literal in its permitted position is not stale', () => {
      expect(
        stalePermittedLiterals(
          permitted,
          () => "element.setAttribute('directed', 'true');",
        ),
      ).toEqual([]);
    });

    it('every permitted literal still skips a read in its file', () => {
      expect(PERMITTED_LITERALS.size).toBeGreaterThan(0);
      assertNoStalePermittedLiterals(PERMITTED_LITERALS, readRepoSource);
    });

    it('no file is both allow-listed and given permitted literals', () => {
      expect(
        [...PERMITTED_LITERALS.keys()].filter((path) =>
          ALLOWED_FILES.has(path),
        ),
      ).toEqual([]);
    });
  });

  it('scans every workspace root', () => {
    expect([...scanned.keys()]).toEqual(
      expect.arrayContaining(['apps/*', 'packages/*', 'workers/*']),
    );
    for (const [glob, files] of scanned) {
      expect({ glob, scanned: files.length > 0 }).toEqual({
        glob,
        scanned: true,
      });
    }
  });

  it('reaches Fresco and the protocol review Worker', () => {
    const all = new Set([...scanned.values()].flat().map(toRepoPath));
    for (const prefix of [
      'apps/fresco/lib/',
      'workers/protocol-review/',
      'packages/interview/src/',
    ]) {
      expect({
        prefix,
        seen: [...all].some((path) => path.startsWith(prefix)),
      }).toEqual({ prefix, seen: true });
    }
  });

  describe('failure messages', () => {
    const offenders = [
      {
        repoPath: 'packages/elsewhere/src/reader.ts',
        reads: edgeTypeFieldReads(
          "import x from 'y';\n\nconst d = definition.directed;\nconst r = definition['endpointRules'];\nconst e = definition\n  .directed;",
          'packages/elsewhere/src/reader.ts',
        ),
      },
    ];
    const message = unexpectedReadersMessage(offenders);

    it('names each offending file with the line and text of each read', () => {
      expect(offenders[0].reads).toEqual([
        { line: 3, text: 'definition.directed' },
        { line: 4, text: "'endpointRules'" },
        { line: 5, text: 'definition .directed' },
      ]);
      expect(message).toContain('  packages/elsewhere/src/reader.ts\n');
      expect(message).toContain('    line 3: definition.directed\n');
      expect(message).toContain("    line 4: 'endpointRules'\n");
      expect(message).toContain('    line 5: definition .directed\n');
    });

    // The message and the README must name every helper that the helpers file
    // exports, so a renamed, removed or added helper fails here.
    const helperNames = exportedValueNames(
      readFileSync(join(repoRoot, HELPERS_FILE), 'utf8'),
      HELPERS_FILE,
    );

    it('reads value names from export modifiers and export clauses', () => {
      expect(
        exportedValueNames(
          [
            'export const a = 1;',
            'export function b() {}',
            'const c = 1; const d = 2; const e = 3;',
            'export { c, d as renamed, type e };',
            "export { f } from './f.ts';",
            'export type { T } from "./t.ts";',
            'export type U = string;',
            'export interface V {}',
          ].join('\n'),
          'exports.ts',
        ),
      ).toEqual(['a', 'b', 'c', 'renamed', 'f']);
    });

    it('names exactly the helpers that the helpers file exports', () => {
      expect(helperNames).toEqual(
        expect.arrayContaining([
          'isDirectedEdgeType',
          'isDirectedEdgeTypeInRawCodebook',
        ]),
      );
      expect(helpersNamedInStepOne(message).toSorted(byName)).toEqual(
        helperNames.toSorted(byName),
      );
    });

    it('lists exactly the exported helpers in the README', () => {
      const readme = readFileSync(
        join(repoRoot, 'packages/protocol-validation/README.md'),
        'utf8',
      );
      expect(helpersListedInReadme(readme).toSorted(byName)).toEqual(
        helperNames.toSorted(byName),
      );
    });

    it('reads the README list only up to the next heading', () => {
      expect(
        helpersListedInReadme(
          [
            '## Reading edge types',
            '',
            '- `isDirectedEdgeType(codebook, edgeType)`',
            '- `getEndpointRules(codebook, edgeType)`, with a note',
            '',
            '## Something else',
            '',
            '- `edgeTypeAllowsEndpoints(codebook)`',
          ].join('\n'),
        ),
      ).toEqual(['isDirectedEdgeType', 'getEndpointRules']);
    });

    it('fails the live checks with these messages', () => {
      const sampleReaders = [
        ...offenders,
        {
          repoPath: 'packages/elsewhere/src/allowed.ts',
          reads: [{ line: 1, text: 'definition.directed' }],
        },
      ];
      expect(() =>
        assertOnlyHelpersRead(
          sampleReaders,
          new Set(['packages/elsewhere/src/allowed.ts']),
        ),
      ).toThrow(/line 3: definition\.directed/);
      expect(() =>
        assertOnlyHelpersRead(
          sampleReaders,
          new Set(sampleReaders.map(({ repoPath }) => repoPath)),
        ),
      ).not.toThrow();
      expect(() =>
        assertNoStaleAllowedFiles(
          sampleReaders,
          new Set(['packages/elsewhere/src/gone.ts']),
        ),
      ).toThrow(
        /ALLOWED_FILES[^\n]*Remove each entry:\n {2}packages\/elsewhere\/src\/gone\.ts$/,
      );
      expect(() =>
        assertNoStaleAllowedFiles(
          sampleReaders,
          new Set(['packages/elsewhere/src/allowed.ts']),
        ),
      ).not.toThrow();
      const permitted = new Map([
        [
          'packages/elsewhere/src/graphml.ts',
          [{ text: 'directed', argumentOf: 'setAttribute' }],
        ],
      ]);
      expect(() =>
        assertNoStalePermittedLiterals(permitted, () => undefined),
      ).toThrow(
        /PERMITTED_LITERALS[^\n]*Remove each entry[^\n]*\n {2}packages\/elsewhere\/src\/graphml\.ts: 'directed'$/,
      );
      expect(() =>
        assertNoStalePermittedLiterals(
          permitted,
          () => "element.setAttribute('directed', 'true');",
        ),
      ).not.toThrow();
    });

    it('says what to do, in order: use the helpers, rename, ALLOWED_FILES, PERMITTED_LITERALS', () => {
      const steps = [
        `Read the field through the helpers in ${HELPERS_FILE}`,
        'isDirectedEdgeType',
        'getEndpointRules',
        'edgeTypeAllowsEndpoints',
        'rename the identifier',
        'If the file writes the codebook field itself, add its full repository path to ALLOWED_FILES',
        'If a string literal uses the word for something else, add that exact literal for that file to PERMITTED_LITERALS',
      ];
      const positions = steps.map((step) => message.indexOf(step));
      expect(positions.every((position) => position >= 0)).toBe(true);
      expect(positions).toEqual(positions.toSorted((a, b) => a - b));
      expect(message).toContain(THIS_FILE);
    });

    it('says which stale entry to remove', () => {
      expect(
        staleAllowedFilesMessage(['packages/elsewhere/src/gone.ts']),
      ).toMatch(
        /ALLOWED_FILES[^\n]*Remove each entry:\n {2}packages\/elsewhere\/src\/gone\.ts$/,
      );
      expect(
        stalePermittedLiteralsMessage([
          ['packages/elsewhere/src/graphml.ts', 'directed'],
        ]),
      ).toMatch(
        /PERMITTED_LITERALS[^\n]*Remove each entry[^\n]*\n {2}packages\/elsewhere\/src\/graphml\.ts: 'directed'$/,
      );
    });
  });

  it('finds a read in every allow-listed file', () => {
    assertNoStaleAllowedFiles(readers, ALLOWED_FILES);
  });

  it('reads directed and endpointRules only through the edge type helpers', () => {
    assertOnlyHelpersRead(readers, ALLOWED_FILES);
  });
});
