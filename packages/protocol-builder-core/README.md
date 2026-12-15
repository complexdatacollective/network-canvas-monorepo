# @codaco/protocol-builder-core

The half of the protocol builder that has no host and no user interface: the
Effect rpc group a protocol-authoring host serves, the schemas its procedures
validate against, the typed errors it refuses with, and the host-session
middleware every procedure runs behind. Architect's in-process host, Studio's
server and the Studio RPC boundary all speak this contract
without depending on `@codaco/protocol-builder`, which contains the React editors
and therefore `@codaco/fresco-ui` — a package boundary rather than a
convention, because turbo invalidates consumers through the dependency graph
regardless of which exports they import.

It also exports `createEmptyProtocol` (`./empty-protocol`), the protocol every
authoring host starts a researcher with, so that Architect and Studio create
the same one.

The package also contains the section model (`./sections/*`). A host stores a
protocol as section documents and the editors write commands against them, so
both sides need the same apply engine (`./sections/apply`), section IDs
(`./sections/taxonomy`), shape validation (`./sections/validation`), reference
checks (`./sections/references`) and protocol assembly
(`./sections/protocol-document`).
