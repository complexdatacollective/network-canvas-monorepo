import { Redacted } from 'effect';
import { type ReactNode, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  creationIndex,
  isProtocolObjectId,
  type NodeDefinition,
  type StageType,
} from '@codaco/protocol-validation';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import type { ProtocolLocalization } from '../localization/localizedText.ts';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import type { StageEditorActions } from '../stage-editor-contract.ts';
import type { StageEditTarget } from '../stageEdit.tsx';
import { createInMemoryHost } from './host/createInMemoryHost.ts';
import HostStageTitle from './HostStageTitle.tsx';
import { createEditorHostOver } from './memoryEditorHost.tsx';
import {
  fixtureAssetContentFor,
  fixtureAssetManifest,
  fixtureProtocolSections,
  loadFixtureStage,
} from './protocolFixture.ts';

/** DOM id of the stage form, so a play function can address it. */
const STAGE_FORM_ID = 'stage-form';

const COLLABORATOR = {
  sessionId: 'collaborator-tab',
  userId: 'collaborator',
  displayName: 'Robin',
};

export type StageEditorStoryHostProps = Readonly<{
  /**
   * The stage this story opens: a stage of the shared all-interfaces protocol,
   * by its handle (`'sociogram-1'`, see `FIXTURE_STAGE_TYPES`) or its own id.
   * With `stage`, the protocol object id `stage` is filed under.
   */
  stageId: string;
  /**
   * A stage to add to the protocol, for an interface the fixture holds no
   * stage of. It goes where a host would put a new stage of its type
   * (`creationIndex`): before the finish stage, where a participant can reach
   * it.
   */
  stage?: Readonly<{ type: StageType; fields: SectionDoc }>;
  /** The languages the protocol declares, in place of the fixture's own. */
  localization?: ProtocolLocalization;
  /** Layouts to add to the codebook, keyed by layout id. */
  layouts?: Readonly<Record<string, SectionDoc>>;
  /**
   * Node types to add to the codebook or replace in it, keyed by type id.
   *
   * Typed as the codebook's own definitions: the read model leaves out a type
   * that its schema refuses, so a story seeding one would otherwise find the
   * type missing from every picker and summary, far from the cause.
   */
  nodeTypes?: Readonly<Record<string, NodeDefinition>>;
  /** Edge types to add to the codebook or replace in it, keyed by type id. */
  edgeTypes?: Readonly<Record<string, SectionDoc>>;
  /**
   * The editor under test, given the host's own chrome.
   *
   * A render prop rather than a component prop because each named editor
   * declares the one interface it edits, and a host that took them all as one
   * type would have to widen `stageType` back to the whole union. It is also
   * what lets a family show the package's own dispatcher instead — render
   * `StageEditor` with the family's registry part, and the story proves the
   * family claims the interface its stage is of.
   */
  renderEditor: (
    props: Readonly<{
      target: StageEditTarget;
      formId: string;
      onSaved: (sectionId: ProtocolSectionId) => void;
      actions: StageEditorActions;
    }>,
  ) => ReactNode;
  /** Open the stage as a spectator, with the lock held elsewhere. */
  readOnly?: boolean;
  /**
   * Extra manifest entries this stage may reference, keyed by asset id, so a
   * stage pointing at one is a stage a host would accept.
   */
  assets?: Readonly<Record<string, SectionDoc>>;
  /**
   * The text of files that `assets` names, keyed by the filename that each
   * manifest entry gives as its `source`, such as the SVG of a custom shape.
   */
  assetContent?: Readonly<Record<string, string>>;
  /**
   * Names staged resources in sequence rather than randomly. A story that
   * imports a file renders the id it was given, and a fresh uuid on every run
   * would make the page differ from itself in every visual comparison.
   */
  createResourceId?: () => string;
  /**
   * A revision another editor makes to the open protocol, behind a control.
   *
   * The revision arrives the way every other one does — written into the
   * protocol, published on the channel, delivered to whatever is subscribed —
   * so the editor follows it without being told, and a story can put a draft on
   * screen first and watch what survives. `store.applyAsCollaborator` is the
   * seam `renderStageEditor.receiveCodebookUpdate` uses for the same reason:
   * `submit` wants the lock, and a collaborator's edit is not this editor's to
   * make.
   *
   * Behind a control rather than a timer, because the story is about the moment
   * it lands: a play decides when that is, and a reader can press it.
   */
  collaboratorRevision?: Readonly<{
    /** What the control is called, so a play can name it. */
    controlLabel: string;
    /** The section they revise. */
    section: ProtocolSectionId;
    /** What they leave in it; left out, they remove the section. */
    document?: SectionDoc;
  }>;
}>;

/**
 * The one host every stage editor's stories run in: no Redux, no router, no
 * store of its own.
 *
 * It serves the shared all-interfaces protocol over the package's own contract
 * — the same host `renderStageEditor` mounts — renders the editor, and reports
 * what a save committed. That last part is the only thing a story needs that a
 * host does not give it: an editor that saved and one that quietly did nothing
 * look identical on screen, and a play function has to be able to tell them
 * apart.
 *
 * The report is two things, because two different questions are asked of it. A
 * live region names the stage that was saved, which is what a play watches
 * for; the committed document is printed verbatim beneath it, which is where a
 * play checks that the value it just set is what the protocol now holds.
 */
export function StageEditorStoryHost({
  stageId: named,
  stage: addedStage,
  localization,
  layouts,
  nodeTypes,
  edgeTypes,
  renderEditor,
  readOnly = false,
  assets,
  assetContent,
  createResourceId,
  collaboratorRevision,
}: StageEditorStoryHostProps) {
  const stageId = storyStageId(named, addedStage);
  const [saved, setSaved] = useState<SectionDoc | null>(null);
  const [{ host, editorHost }] = useState(() => {
    const sections = storyProtocolSections({
      stageId: named,
      stage: addedStage,
      localization,
      layouts,
      nodeTypes,
      edgeTypes,
      assets,
    });
    const assetManifest = sections[sectionId({ kind: 'assets' })] ?? {};
    const built = createInMemoryHost({
      sections,
      // Both places a resource has to exist to be referenced, as
      // `renderStageEditor` seeds them: the manifest says a file is there, and
      // the gateway holds its bytes. `inspect` reads a network file rather than
      // merely describing it, so a manifest with no bytes behind it answers
      // "this host holds no bytes for that resource" — and every section a
      // roster chooses from its columns would render its empty state.
      assetContent: fixtureAssetContentFor(assetManifest, assetContent),
      ...(createResourceId === undefined ? {} : { nextId: createResourceId }),
    });
    if (readOnly) {
      built.store.acquire(sectionId({ kind: 'stage', stageId }), COLLABORATOR);
    }
    return {
      host: built,
      editorHost: createEditorHostOver(
        built,
        readOnly
          ? {
              access: {
                state: 'readOnly',
                reason: {
                  kind: 'person',
                  displayName: Redacted.make(COLLABORATOR.displayName),
                },
              },
            }
          : {},
      ),
    };
  });

  const stage = sectionId({ kind: 'stage', stageId });
  return (
    <DialogProvider>
      <EditorHostProvider host={editorHost}>
        <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
          <main className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
            {/*
            Named, because the editor below mounts live regions of its own: a
            story asking for "the status" would otherwise get whichever one the
            tree happened to render first.
          */}
            <Paragraph
              render={<output aria-live="polite" />}
              aria-label="Save status"
              margin="none"
              className="block"
            >
              {saved === null
                ? 'Nothing saved yet.'
                : `Saved “${stageLabel(saved)}”.`}
            </Paragraph>
            {collaboratorRevision !== undefined && (
              // Outside the editor's form, so pressing it is not a submit and
              // the draft the researcher has staged is not touched by it.
              <div>
                <Button
                  type="button"
                  color="secondary"
                  onClick={() => {
                    host.store.applyAsCollaborator(
                      collaboratorRevision.section,
                      collaboratorRevision.document,
                    );
                  }}
                >
                  {collaboratorRevision.controlLabel}
                </Button>
              </div>
            )}
            {saved !== null && (
              // A named region rather than a heading, so a document whose real
              // headings are the editor's own sections keep its outline — and
              // the region is the scrolling box itself, with the text inside it.
              // A stage holding a long line makes it scroll sideways, and its end
              // is then reachable only by scrolling: a reader who cannot use a
              // pointer needs to put focus here and use the arrow keys.
              <section
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region has to take focus for a keyboard to scroll it (WCAG 2.1.1)
                tabIndex={0}
                aria-label="What the host was asked to commit"
                className="focusable overflow-x-auto"
              >
                <pre className="text-xs">{JSON.stringify(saved, null, 2)}</pre>
              </section>
            )}
            {renderEditor({
              target: { sectionId: stage },
              formId: STAGE_FORM_ID,
              onSaved: (id) => setSaved(host.store.read(id).document),
              actions: hostChrome,
            })}
          </main>
        </ProtocolBuilder>
      </EditorHostProvider>
    </DialogProvider>
  );
}

/**
 * The host's own chrome: the stage's title, and the control that saves it.
 *
 * The title is here because drawing one is the host's job — the package
 * publishes the name's bindings and no title of its own — and because the slot
 * is the one place a host's chrome is inside the stage form's provider.
 *
 * The save is disabled for a spectator rather than hidden: a control that
 * disappears cannot show that editing is held elsewhere, and the researcher is
 * left wondering where the save button went.
 */
const hostChrome: StageEditorActions = ({ formId, readOnly }) => (
  <>
    <HostStageTitle />
    <div className="flex justify-end">
      <SubmitButton form={formId} disabled={readOnly}>
        Save stage
      </SubmitButton>
    </div>
  </>
);

/** The id of the stage a story opens, as {@link StageEditorStoryHost} files it. */
const storyStageId = (
  named: string,
  addedStage: StageEditorStoryHostProps['stage'],
): string => {
  if (addedStage === undefined) return loadFixtureStage(named).id;
  if (!isProtocolObjectId(named)) {
    throw new Error(
      `A story adding a stage files it under a protocol object id, not "${named}".`,
    );
  }
  return named;
};

/**
 * Every section of the protocol a story opens: the fixture's, with the story's
 * own stage, languages, layouts, entity types and asset manifest entries in
 * them. What {@link StageEditorStoryHost} serves, so a test can put a story's
 * protocol to the schema without rendering it.
 */
export function storyProtocolSections(
  props: Pick<
    StageEditorStoryHostProps,
    | 'stageId'
    | 'stage'
    | 'localization'
    | 'layouts'
    | 'nodeTypes'
    | 'edgeTypes'
    | 'assets'
  >,
): Record<string, SectionDoc> {
  return {
    ...storySections(
      storyStageId(props.stageId, props.stage),
      props.stage,
      props.localization,
      props.layouts,
      { node: props.nodeTypes, edge: props.edgeTypes },
    ),
    [sectionId({ kind: 'assets' })]: {
      ...fixtureAssetManifest(),
      ...props.assets,
    },
  };
}

/**
 * The fixture's sections, with the story's own stage, languages, layouts and
 * entity types in them.
 */
function storySections(
  stageId: string,
  stage: StageEditorStoryHostProps['stage'],
  localization: ProtocolLocalization | undefined,
  layouts: StageEditorStoryHostProps['layouts'],
  types: Readonly<{
    node: StageEditorStoryHostProps['nodeTypes'];
    edge: StageEditorStoryHostProps['edgeTypes'];
  }>,
): Record<string, SectionDoc> {
  const sections: Record<string, SectionDoc> = { ...fixtureProtocolSections() };
  for (const [layoutId, definition] of Object.entries(layouts ?? {})) {
    sections[sectionId({ kind: 'codebookLayout', layoutId })] = definition;
  }
  for (const [typeId, definition] of Object.entries(types.node ?? {})) {
    sections[sectionId({ kind: 'codebookNode', typeId })] = definition;
  }
  for (const [typeId, definition] of Object.entries(types.edge ?? {})) {
    sections[sectionId({ kind: 'codebookEdge', typeId })] = definition;
  }
  if (localization !== undefined) {
    const settings = sectionId({ kind: 'settings' });
    sections[settings] = { ...sections[settings], localization };
  }
  if (stage !== undefined) {
    sections[sectionId({ kind: 'stage', stageId })] = {
      id: stageId,
      type: stage.type,
      ...stage.fields,
    };
    const order = sectionId({ kind: 'stageOrder' });
    const stored = sections[order]?.stages;
    const stages = Array.isArray(stored)
      ? stored.filter((entry): entry is string => typeof entry === 'string')
      : [];
    if (!stages.includes(stageId)) {
      const stageTypes = stages.map((id) => {
        const type = sections[sectionId({ kind: 'stage', stageId: id })]?.type;
        return { type: typeof type === 'string' ? type : '' };
      });
      stages.splice(
        creationIndex(stageTypes, { type: stage.type }, undefined),
        0,
        stageId,
      );
    }
    sections[order] = { stages };
  }
  return sections;
}

/** The saved stage's name. */
const stageLabel = (document: SectionDoc): string =>
  typeof document.label === 'string' && document.label !== ''
    ? document.label
    : 'Untitled stage';
