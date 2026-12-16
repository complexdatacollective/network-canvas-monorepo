# @codaco/protocol-validation

This npm package implements methods for validating Network Canvas protocol files against an appropriate JSON schema.

It exports three primary methods for protocol validation:

1. validateSchema - validates a schema against the JSON schema

```js
const { hasErrors, errors } = validateSchema(schemaJson);
```

2. validateLogic - validates the logic of the protocol to ensure there are no inconsistencies. This includes validations that cannot be implemented within the JSON schema.

```js
const { hasErrors, errors } = validateLogic(protocolJson);
```

3. validateProtocol - validates the protocol against the schema and logic.

```js
const result = await validateProtocol(protocolJson);
if (result.success) {
  // protocol is valid, validated data available in result.data
} else {
  // protocol is invalid
  // result.error contains the Zod error
  console.error(result.error);
}
```

It also exports several utility methods for managing protocol validation.

1. migrateProtocol - migrates protocols from one version to another

```js
// Migrates to the current schema version unless a target version is given.
const migratedProtocol = migrateProtocol(protocolJson, undefined, {
  name: 'My protocol',
});
```

The third argument names the migration's dependencies. `getMigrationInfo(from, to)`
lists them: a migration is refused without each of its `dependencies`, and
needs each of its `optionalDependencies` only for some protocols.

The migration from schema 8 to schema 9 has two optional dependencies, which
describe the protocol's files: `suppliedAssetIds`, the ids of the resources
whose files the host has, and `dataFileColumns`, the columns of each data file
that a stage creates nodes from, by asset id. The migration cannot read files,
so a host that has the protocol's files collects both with
`collectMigrationResources`, which also says which data files are missing or
cannot be read:

```js
const { protocol, assets } = await extractProtocol(netcanvasFile);
const migratedProtocol = migrateProtocol(protocol, undefined, {
  ...(await collectMigrationResources(protocol, assets)),
});
```

A host that keeps the protocol's files elsewhere and reads only its data files
passes the ids of all the files that it has as the third argument of
`collectMigrationResources`.

Each Name Generator Roster stage, and each side panel that adds nodes from a
data file, then maps every column of its file to an attribute of the stage's
node type, creating an attribute for each column that the codebook does not
declare. The new attribute is a Number if every value in the column is a
number, a Date if every value is a date written as YYYY-MM-DD or every value
is a month written as YYYY-MM, and Text otherwise. Empty values are not
counted. A heading is compared with the names that the attributes had in
schema 8. The migration refuses a protocol, with a `MigrationResourceError`
that names the file and the stage or columns, when the protocol does not
include a file that it names, such as an image or a data file (a stage or
side panel uses a file that is not among the protocol's resources, or the
resources list a file that is not among `suppliedAssetIds`), when a data
file that it reads cannot be read, when two columns of one data file give the
same position, or the same coordinate of a position, in one layout variable,
or when the data files of a node type refer to two
different layout variables by the same name, because that name is the ID of
one layout variable and the name of the other.

2. canUpgrade - checks if protocol can be upgraded from one schema version to another

```js
const canProtocolUpgrade = canUpgrade(7, 8);
```

3. getMigrationNotes - returns migration notes on the changes between a source schema version and a target schema version.

```js
const migrationNotes = getMigrationNotes(7, 8);
```

4. getVariableNamesFromNetwork - returns variable names from an external network data source

```js
const variableNames = getVariableNamesFromNetwork(network);
```

5. validateNames - validates variable names against the rule for attribute names: they may use letters from any language, numbers, spaces and punctuation, but must not be empty, start or end with a space, or contain control characters

```js
const validationResult = validateNames(variableNamesArray);
```

## Command line

`protocol-validation <file>` checks a `.netcanvas` file or a `protocol.json`
file, and exits with 1 when it is not valid. A protocol from an earlier schema
version is valid when it can be migrated to a valid current protocol. For a
`protocol.json` file, the protocol's files (see `collectMigrationResources`
above) are looked for in an `assets` folder next to it, or else in the folder
that contains it. Build the package (`pnpm --filter @codaco/protocol-validation build`)
before running the command from this repository.

## Stored protocols and interviews

A migration changes a protocol document and nothing else. No Network Canvas
host migrates stored protocols or interviews. Interviewer and Fresco keep
schema 8 ones as they are and run them in a bundled schema 8 interview;
upgrading a protocol happens only on import, or makes a new schema 9 copy with
no interviews.

## Reading edge types

Whether an edge type is directed (`directed`) and which node types it may
connect (`endpointRules`) are read only through the helpers in
`src/utils/edgeTypeRules.ts`, which decide in one place what an absent setting
means:

- `isDirectedEdgeType(codebook, edgeType)`
- `isDirectedEdgeTypeInRawCodebook(codebook, edgeType)`, for a codebook that
  has not been validated yet
- `getEndpointRules(codebook, edgeType)`
- `edgeTypeAllowsEndpoints(codebook, edgeType, sourceNodeType, targetNodeType)`
- `edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes)`
- `edgeTypeAllowsFocalPair(codebook, edgeType, focalType, listedType, focalRole)`,
  for whether an edge on a One-to-Many Dyad Census prompt may join a focal
  node to a listed node
- `getListedNodeTypes(codebook, edgeType, focalType, nodeTypes, focalRole)`,
  for the node types that a One-to-Many Dyad Census prompt lists for a focal
  node type
- `getFocalNodeTypes(codebook, edgeType, nodeTypes, focalRole)`, for the node
  types of `nodeTypes` that can be focal on a One-to-Many Dyad Census prompt
  whose focal node is at the `focalRole` end, because the edge type connects
  them to at least one type of `nodeTypes`
- `oneToManyRepeatsPairs(codebook, edgeType, focalTypes, listedTypes)`, for
  whether a One-to-Many Dyad Census prompt asks about the same edge on the
  turns of both of its nodes, so that its `removeAfterConsideration` setting
  changes something. This happens only on an undirected edge type
- `getCensusPairQuestions(codebook, edgeType, firstType, secondType)`, for
  the questions that a Dyad Census or Tie Strength Census asks about a pair of
  nodes of the two types: none, one in either direction, or one for each
  direction
- `getCensusTypePairs(codebook, edgeType, nodeTypes)`, for those questions
  about every pair of `nodeTypes` (the node types of a Dyad Census or Tie
  Strength Census prompt), including each type paired with itself
- `censusQuestionCount(questions)`, for the number of questions that a result
  of `getCensusPairQuestions` stands for
- `getEligibleOrderedPairs(codebook, edgeType, nodes)`
- `validateNetworkAgainstEndpointRules(network, codebook)`
- `collapseUndirectedEndpointRules(rules)`

Import them from the `@codaco/protocol-validation/edge-type-rules` subpath.
Whether two edges are the same edge (ordered for
a directed type, unordered for an undirected one) is decided by
`@codaco/shared-consts/edge-identity`.

The test `scripts/invariants/edge-type-field-readers.test.mjs` scans every
workspace and fails for any file that reads either field outside these
helpers. Its message lists each file with the line and text of each read, and
says what to do, in this order:

1. Read the field through the helpers above.
2. If the name belongs to something unrelated to edge types, rename the
   identifier.
3. If the file writes the codebook field itself, add its repository path to
   `ALLOWED_FILES` in that test file.
4. If a string literal uses the word for something else (such as the GraphML
   attribute `directed`), add that exact literal for that file to
   `PERMITTED_LITERALS` in the same file.

The test is permanent. Do not relax it or remove it. When an allow-listed file
stops reading a field, or a permitted literal is no longer used, the test
fails and names the entry to remove. CI runs it with the other root
invariants; `pnpm agent:test` and the git hooks do not, so run it yourself
after a change that touches edge types:

```sh
pnpm exec vitest run --config scripts/invariants/vitest.config.mts scripts/invariants/edge-type-field-readers.test.mjs
```
