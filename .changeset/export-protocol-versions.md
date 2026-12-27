---
'@codaco/network-exporters': major
'@codaco/shared-consts': minor
'@codaco/interviewer': patch
'fresco': minor
---

An export can record the version of the protocol that each interview used.

In Fresco, the last column of each ego CSV file is `networkCanvasProtocolVersion`, and the `<graph>` element of each GraphML file has an `nc:protocolVersion` attribute. The files of an interview that uses a schema 8 protocol have neither, and do not change. Every export also contains `protocols.csv`, which lists the protocol, its version, its name and its schema version for each interview. The files that Interviewer exports do not change.

**Breaking, `@codaco/network-exporters`:**

- `InterviewExportInput.protocolHash` is replaced by `protocolKey`, a string that the host chooses. `ProtocolRepository.getProtocols` is given these keys, and returns the protocols by key. A host that stores each protocol once can use the hash as the key.
- `ProtocolNotFoundError.hash` is replaced by `key`.

`InterviewExportInput` also has an optional `protocolVersion`. An export that is given no version is the same as before.

`@codaco/shared-consts` exports `protocolVersionProperty` and `ncProtocolVersionProperty`. The name `networkCanvasProtocolVersion` is reserved for ego variables, so `findExportColumnConflicts` refuses it.
