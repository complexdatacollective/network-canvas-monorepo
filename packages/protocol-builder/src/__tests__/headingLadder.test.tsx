import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import { CodebookEditorHost } from '../codebook/__tests__/codebookEditorHost.tsx';
import CodebookEntityEditor from '../codebook/components/CodebookEntityEditor.tsx';
import VariableEditor from '../codebook/components/VariableEditor.tsx';
import type { CodebookWriteOutcome } from '../codebook/writes.ts';
import { dyadCensusStageEditor } from '../editors/dyad-census/DyadCensusStageEditor.ts';
import { nameGeneratorStageEditor } from '../editors/name-generator/NameGeneratorStageEditor.ts';
import StageEditorShell from '../form/StageEditorShell.tsx';
import type { ProtocolBuilderProtocolContext } from '../protocol-context.ts';
import { ResourceClientProvider } from '../resources/client.tsx';
import { pageContent } from '../sections/page-content/pageContent.tsx';
import { StageEditSession } from '../stageEdit.tsx';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import { renderStageEditor } from '../testing/renderStageEditor.tsx';
import { StageEditorStoryHost } from '../testing/StageEditorStoryHost.tsx';

const PERSON = testTypeId('person');

const SUBJECT = { entity: 'node', type: PERSON } as const;
const EMPTY_CONTEXT: ProtocolBuilderProtocolContext = {
  codebook: { node: {}, edge: {} },
  assets: {},
  orderedStages: [],
  issues: [],
};
/** A host that refuses, which is what raises an editor's own alert. */
const REFUSED = async (): Promise<CodebookWriteOutcome> => ({
  status: 'refused',
  message: 'the test host does not persist changes',
  refusal: { kind: 'unexplained' },
});

const personDocument = (variables: Record<string, unknown> = {}): SectionDoc =>
  withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables,
  });

/**
 * Every heading in the document, as `level: text`, in the order a reader
 * navigating by headings meets them.
 *
 * The whole document rather than the render container: a `Dialog` portals its
 * content out, so a ladder read from the container alone would be missing the
 * half of it under test.
 *
 * A `root` narrows it to one subtree, for a surface that is only ever met
 * inside a page with a ladder of its own — a dialog opened over a stage
 * editor. What is asked of those is where their own headings sit relative to
 * the heading they were opened under, and spelling out the whole page as well
 * would make the answer change every time a section is added to an editor
 * that is not what the test is about. A skip anywhere is still caught:
 * `expectHeadingOrder` reads the whole document either way.
 */
const headingLadder = (root: ParentNode = document): string[] =>
  Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
    (heading) =>
      `${heading.tagName.toLowerCase()}: ${heading.textContent?.trim() ?? ''}`,
  );

/**
 * axe's own `heading-order` rule, over everything on screen.
 *
 * The rule exempts the first heading it meets and then refuses any jump of
 * more than one level, which is exactly the failure a component that writes a
 * heading without saying so produces. Every story gets the same rule from the
 * a11y addon when `test:storybook` replays it. What these tests add is the
 * ladder itself, heading by heading, for editors opened in dialogs and under a
 * heading level their host states.
 *
 * The count is asserted as well as the violations: axe reports a document with
 * no headings in it as inapplicable, with no violations to show, so a rendered
 * surface that quietly stopped writing headings would otherwise pass this.
 * `incomplete` nodes are asserted empty and excluded from that count: they are
 * headings axe could not judge either way, so counting them toward the total
 * would let an inconclusive verdict through as a pass. A heading that mounts
 * while axe is running is one it cannot place, so the run is repeated until
 * the page holds still long enough for a verdict.
 */
async function expectHeadingOrder(judgedAtLeast: number): Promise<void> {
  const results = await waitFor(async () => {
    const run = await axe.run(document.body, {
      runOnly: { type: 'rule', values: ['heading-order'] },
    });
    expect(
      run.incomplete.flatMap((result) => result.nodes.map((node) => node.html)),
    ).toEqual([]);
    return run;
  });

  expect(
    results.violations.flatMap((violation) =>
      violation.nodes.map((node) => node.html),
    ),
  ).toEqual([]);
  expect(
    results.passes.flatMap((result) => result.nodes).length,
  ).toBeGreaterThanOrEqual(judgedAtLeast);
}

/**
 * A dialog that lends its footer to the editor inside it, as the package's own
 * hosts do: the editor's actions are its own state, so it paints them into a
 * slot rather than handing them up.
 */
function DialogWithAFooterSlot({
  title,
  children,
}: Readonly<{
  title: string;
  children: (footerSlot: HTMLElement | null) => ReactNode;
}>) {
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null);
  return (
    <Dialog
      open
      title={title}
      closeDialog={() => undefined}
      footer={<div ref={setFooterSlot} className="contents" />}
    >
      {children(footerSlot)}
    </Dialog>
  );
}

describe('an editor opened in a dialog', () => {
  /**
   * Inside a dialog the variable editor writes NO heading of its own: the
   * dialog's title already says what the surface is, and a second heading
   * repeating it is Josh's D2. So its options section and the alerts it raises count from the dialog's
   * title, read from the enclosing statement rather than written out — a
   * hand-written level is only ever right in one of the places a reusable
   * editor is opened.
   */
  it('puts a variable editor’s alerts under the dialog title', async () => {
    const user = userEvent.setup();

    render(
      <DialogWithAFooterSlot title="Create attribute">
        {(footerSlot) => (
          <DialogProvider>
            <VariableEditor
              openId="open-1"
              mode="create"
              subject={SUBJECT}
              authoritativeDocument={personDocument()}
              variableId="new-variable"
              initialDraft={{
                name: 'choice',
                type: 'categorical',
                options: [{ label: 'Yes', value: 'yes' }],
              }}
              protocolContext={EMPTY_CONTEXT}
              chrome="dialog"
              footerSlot={footerSlot}
              onCancel={() => undefined}
              onSubmitDocument={REFUSED}
              onComplete={() => undefined}
            />
          </DialogProvider>
        )}
      </DialogWithAFooterSlot>,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));
    await screen.findByRole('alert');

    expect(headingLadder()).toEqual([
      'h2: Create attribute',
      'h3: Attribute not saved',
      'h3: Options',
    ]);
    await expectHeadingOrder(2);
  });

  /**
   * And the page host keeps its own: mounted on a screen of its own there is
   * nothing above it to name the surface, so the editor's heading is what does
   * — and its alerts count from that.
   */
  it('keeps a page-hosted variable editor’s own heading', async () => {
    const user = userEvent.setup();

    render(
      <DialogProvider>
        <VariableEditor
          openId="open-1"
          mode="create"
          subject={SUBJECT}
          authoritativeDocument={personDocument()}
          variableId="new-variable"
          initialDraft={{
            name: 'choice',
            type: 'categorical',
            options: [{ label: 'Yes', value: 'yes' }],
          }}
          protocolContext={EMPTY_CONTEXT}
          title="Define allowed values"
          onSubmitDocument={REFUSED}
          onComplete={() => undefined}
        />
      </DialogProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));
    await screen.findByRole('alert');

    expect(headingLadder()).toEqual([
      'h3: Define allowed values',
      'h4: Attribute not saved',
      'h4: Options',
    ]);
  });

  /**
   * The entity editor writes no heading of its own: the dialog's title already
   * names it, so its topic sections — Architect's — start one below that
   * title, and the alert it raises is their peer rather than their child.
   */
  it('puts the entity editor’s sections and alert under the dialog title', async () => {
    const user = userEvent.setup();

    render(
      <CodebookEditorHost>
        <CodebookEntityEditor
          mode="create"
          sessionKey="open-1"
          dialog={{ title: 'Create node type', open: true }}
          subject={SUBJECT}
          initialDraft={withDefaultNodeLabel({
            name: 'Person',
            color: 'node-color-seq-1',
            icon: 'add-a-person',
            shape: { default: 'circle' },
          })}
          existingEntityNames={[]}
          onSubmit={REFUSED}
          onApplied={() => undefined}
        />
      </CodebookEditorHost>,
    );

    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    await screen.findByRole('alert');

    expect(headingLadder()).toEqual([
      'h2: Create node type',
      'h3: Could not save this entity',
      'h3: Type identity',
      'h3: Node appearance',
      'h4: Map attribute to shape',
      'h3: Label',
      'h3: Dynamic attributes',
    ]);
    await expectHeadingOrder(5);
  });
});

describe('the stage editor shell', () => {
  const editor = (
    <StageEditorStoryHost
      stageId={fixtureStageId('information-1')}
      renderEditor={({ target, formId, onSaved, actions }) => (
        <ResourceClientProvider>
          <StageEditSession target={target} formId={formId} onSaved={onSaved}>
            <StageEditorShell actions={actions}>
              {/* The production pairing, not a hand-mount of its parts: what a
                  page's section is `pageContent`'s business. */}
              {pageContent()()}
            </StageEditorShell>
          </StageEditSession>
        </ResourceClientProvider>
      )}
    />
  );

  /**
   * The ladder a host actually produces, spelt out end to end.
   *
   * The editor states no level of its own any more: the stage's TITLE is the
   * host's — it draws one from `useStageName` wherever its page has room — so
   * the host is the only thing that knows what heading the sections sit under,
   * and it says so. This is Architect's arrangement: the route's own `h1` is
   * the stage's name, the title it draws writes the `h2` the name field is
   * labelled by, and every section of the editor is a subsection of that.
   *
   * A whole page rather than the editor on its own, because a ladder is only
   * ever right relative to what is above it — and "the editor alone writes one
   * heading" is a claim that cannot fail.
   */
  it('puts every section one below the heading its host states', async () => {
    render(
      <div>
        <h1>Who you turn to</h1>
        <h2>Stage name</h2>
        <EnclosingHeadingLevel level="h2">{editor}</EnclosingHeadingLevel>
      </div>,
    );
    // The host answers the acquire over a promise, so the form is drawn a turn
    // after the story mounts.
    await screen.findByRole('heading', { name: 'Configure content' });

    expect(headingLadder()).toEqual([
      'h1: Who you turn to',
      'h2: Stage name',
      'h3: Configure content',
      // The page's own heading, written in the text the section edits. It is
      // an `h1` element, which is how it looks, and says its place below the
      // section as `aria-level`.
      'h1: Welcome',
    ]);
    expect(screen.getByRole('heading', { name: 'Welcome' })).toHaveAttribute(
      'aria-level',
      '4',
    );
    await expectHeadingOrder(4);
  });

  /**
   * And the whole ladder moves with that statement rather than being fixed:
   * an editor opened inside a surface of its own — a panel titled by the host,
   * an editor embedded in a longer page — has its sections counted from there.
   */
  it('counts from wherever the host says the editor sits', async () => {
    render(
      <div>
        <h1>Interview</h1>
        <h2>Who you turn to</h2>
        <h3>Prompt configuration</h3>
        <EnclosingHeadingLevel level="h3">{editor}</EnclosingHeadingLevel>
      </div>,
    );
    await screen.findByRole('heading', { name: 'Configure content' });

    expect(headingLadder()).toEqual([
      'h1: Interview',
      'h2: Who you turn to',
      'h3: Prompt configuration',
      'h4: Configure content',
      'h1: Welcome',
    ]);
    expect(screen.getByRole('heading', { name: 'Welcome' })).toHaveAttribute(
      'aria-level',
      '5',
    );
    await expectHeadingOrder(5);
  });
});

describe('a row of a stage editor list, opened in its dialog', () => {
  /** The one editor that offers both of the lists asked about here. */
  const openNameGenerator = () =>
    renderStageEditor({
      stageId: fixtureStageId('name-generator-1'),
      registry: nameGeneratorStageEditor,
    });

  /**
   * The dialog is a page of its own: its title is the heading above the
   * sections that configure the row, and those sections are one below it —
   * however deep the card behind the overlay happens to sit.
   *
   * That depth is exactly what a section used to count from. `DialogPopup`
   * restarts the Surface ladder inside the overlay, so a first-level section
   * in one of these dialogs was an `h4` under the dialog's `h2` title: a skip
   * axe reports, and for a reader navigating by headings a subsection of
   * something that is not there. Both lists are reached only by opening a
   * row, so no story of the editor renders either of them.
   */
  it('puts a panel row’s sections under the dialog title', async () => {
    const harness = openNameGenerator();

    await harness.user.click(
      screen.getByRole('switch', { name: 'Side panels' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Add new panel' }),
    );

    expect(headingLadder(await screen.findByRole('dialog'))).toEqual([
      'h2: Create panel',
      'h3: Configuration',
      'h3: Panel filter',
    ]);
    await expectHeadingOrder(3);
  });

  it('puts a prompt row’s sections under the dialog title', async () => {
    const harness = openNameGenerator();

    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new prompt' }),
    );

    expect(headingLadder(await screen.findByRole('dialog'))).toEqual([
      'h2: Create prompt',
      'h3: Participant prompt',
      'h3: Additional attributes',
    ]);
    await expectHeadingOrder(3);
  });

  /**
   * A Dyad Census prompt is two topics: the question itself, and the edge
   * type that a yes creates, with the pairs of nodes that it decides. Each is
   * a group of its own under the dialog title.
   */
  it('heads the two groups of a Dyad Census prompt under its title', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('dyad-census-1'),
      registry: dyadCensusStageEditor,
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit prompt' }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(headingLadder(dialog)).toEqual([
      'h2: Edit prompt',
      'h3: Participant prompt',
      'h3: Edges created by this prompt',
    ]);
    await expectHeadingOrder(3);
  });
});
