# @codaco/protocol-builder-core

The half of the protocol builder that has no host and no user interface: the
Effect rpc group a protocol-authoring host serves, the schemas its procedures
validate against, the typed errors it refuses with, and the host-session
middleware every procedure runs behind. A host can speak this contract without
depending on `@codaco/protocol-builder`, which contains the React editors and
therefore `@codaco/fresco-ui` — a package boundary rather than a convention,
because turbo invalidates consumers through the dependency graph regardless of
which exports they import.

It also exports `createEmptyProtocol` (`./empty-protocol`), the protocol every
authoring host starts a researcher with, so that Architect and the REDCap
module create the same one.

A host that is reached over a network also serves `ProtocolEditingGroup`
(`./contract/editingGroup`), which contains the changes to a whole protocol
(`Apply`) and the history of the caller's changes (`Undo`, `Redo` and
`GetHistory`). A host that edits in the same process, such as Architect, makes
these changes itself and does not serve this group. A host that answers one
known caller provides `fixedHostSession` (`./host/fixedHostSession`) as its
session.

A host reports the calls that fail unexpectedly with
`createCallFailureReporter` (`./host/callFailures`), which the in-process host
and `fixedHostSession` both accept. A report contains the name of the
procedure, the type of the error and the duration of the call. It never contains the
message of the error, because a message can quote the protocol. A refusal that
the contract declares is an answer, so it is not reported.

The package also contains the section model (`./sections/*`). A host stores a
protocol as section documents and the editors write commands against them, so
both sides need the same apply engine (`./sections/apply`), section IDs
(`./sections/taxonomy`), shape validation (`./sections/validation`), reference
checks (`./sections/references`), protocol assembly
(`./sections/protocol-document`) and the plan for changing the direction of an
edge type (`./sections/edge-type-direction`). That plan contains the edits that the
change makes to the stages that use the edge type, or the reason why the change
is refused.

A change to a whole protocol, such as adding a language or moving a stage, is a
`ProtocolOperation` (`./operations/types`), which is plain data. Every host makes
the change with `applyProtocolOperation` (`./operations/applyProtocolOperation`),
which returns the changed protocol or the reason why the change is refused, and
never changes the protocol that it is given. A host that changes a protocol in
any other way passes the result through `normalizeAfterChange`
(`./operations/normalizeAfterChange`) before storing it.

`./planning/*` contains what a host decides when it answers a write. Each
function takes the section documents and what the caller may write
(`WriteAccess` in `./planning/types`), and returns the sections to write as one
revision, or the reason why the write is refused. The functions store nothing
and never change the documents that they are given, so a host can call them
inside a database transaction. A host that lets one person edit the whole
protocol passes a `WriteAccess` in which nothing is blocked and the caller may
write every section.

Every module in this package can be imported by a plain Node process, without
React or a DOM. A test in `@codaco/protocol-builder` checks this
(`serverModules.test.ts`).

`./review/*` contains the parts of the automated protocol review that do not
depend on a host: the shapes of a request and of its findings
(`./review/contract`), the prompt (`./review/prompt/*`), the reader of a
model's answer (`./review/findings`), the engine that applies a suggested fix
to a protocol (`./review/protocolFix`), and the client for a researcher's own
model (`./review/ownModelClient`). The protocol review service in
`workers/protocol-review` uses the same prompt and reader.

`./derived/*` contains what the pages of an editor show about a protocol: where
each attribute, entity type and resource is used, the problems that the author
should look at, and the translations that are missing. Each function takes a
protocol and gives the same result for the same object, so that a caller can
compare two results by identity. These modules return codes and paths, never
sentences: the wording belongs to `@codaco/protocol-builder` and the hosts.
