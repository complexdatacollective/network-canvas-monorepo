# @codaco/protocol-builder

The React editors with which a researcher creates and edits a protocol:
the stage editors, the map of the stages, and the pages for the codebook,
resources, languages, the summary and the details of a protocol. Architect and
Fresco use the same editors. Fresco shows the map of the stages on a canvas that
can be moved and zoomed (`./stagesMap/StagesMap`). Architect shows the same map
as part of a page that scrolls (`./stagesMap/PageStagesMap`). The package is
private and is never published to npm.

The parts that need neither React nor a browser are in
[`@codaco/protocol-builder-core`](../protocol-builder-core/README.md).

## Host

An app that shows the editors is a host. It provides a `ProtocolEditorHost`
(`./host/editorHost`) through `EditorHostProvider` (`./host/EditorHostProvider`).
The host stores the protocol, decides whether the researcher may edit, and
provides undo, links between pages, resources, the preview and the download. An
editor never imports from an app, and it reads everything about the app from
the host. For example:

- `edit` makes a change to the whole protocol, and `adapter` serves the editor
  of one stage.
- `protocol` contains the current protocol and the access of the researcher. An
  editor shows its content read only unless the access is `editing`.
- `numbersStages` says whether the app shows the number of a stage. Architect
  does, and Fresco does not. Text that names a stage must follow it.

The two hosts are `apps/architect/src/protocolBuilder/architectEditorHost.ts`
and the client in `apps/fresco/lib/protocol-editing`. When you add something to
the interface, add it to both, and to the host that the stories and tests use
in `src/testing`.

## Development

```bash
pnpm --filter @codaco/protocol-builder test
pnpm --filter @codaco/protocol-builder storybook
```

`test` runs the unit tests in jsdom, and `test:storybook` runs the play function
of each story in a browser. Tests and stories never load the real Mapbox SDK.

Import a module by its path in the `exports` of `package.json`. The package
does not contain any `'use client'` directive, so import it in a Next.js app only
from a file that has one.
