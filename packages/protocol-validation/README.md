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
lists them: a migration is refused without each of its `dependencies`, and does
without each of its `optionalDependencies`.

The migration from schema 8 to schema 9 has one optional dependency,
`dataFileColumns`: the columns of each data file that a stage creates nodes
from, by asset id. The migration cannot read files, so a host that has the
protocol's files reads the columns first with `collectDataFileColumns`:

```js
const { protocol, assets } = await extractProtocol(netcanvasFile);
const migratedProtocol = migrateProtocol(protocol, undefined, {
  dataFileColumns: await collectDataFileColumns(protocol, assets),
});
```

Each Name Generator Roster stage, and each side panel that adds nodes from a
data file, then maps every column of its file to an attribute of the stage's
node type, creating an attribute for each column that the codebook does not
declare. The new attribute is a Number if every value in the column is a
number, a Date if every value is a date written as YYYY-MM-DD or every value
is a month written as YYYY-MM, and Text otherwise. Empty values are not
counted. Without a file's columns, a roster maps only the columns that its
card, sort and search settings name, and a side panel maps none. The migration
notes ask the researcher to check the mapping.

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
version is valid when it can be upgraded to a valid current protocol. For a
`protocol.json` file, the data files of the upgrade (see `dataFileColumns`
above) are read from an `assets` folder next to it, or else from the folder
that contains it. Build the package (`pnpm --filter @codaco/protocol-validation build`)
before running the command from this repository.

## Stored protocols and interviews

A migration changes a protocol document and nothing else. No Network Canvas
host migrates stored protocols or interviews. Interviewer and Fresco keep
schema 8 ones as they are and run them in a bundled schema 8 interview;
upgrading a protocol happens only on import, or makes a new schema 9 copy with
no interviews. Studio stores only the current schema version.
