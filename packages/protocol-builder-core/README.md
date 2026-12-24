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

`./derived/*` contains what the pages of an editor show about a protocol: where
each attribute, entity type and resource is used, the problems that the author
should look at, and the translations that are missing. Each function takes a
protocol and gives the same result for the same object, so that a caller can
compare two results by identity. These modules return codes and paths, never
sentences: the wording belongs to `@codaco/protocol-builder` and the hosts.
