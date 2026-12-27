import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Effect, Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { selectIsFormDirty } from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { isProtocolObjectId } from '@codaco/protocol-validation';

import {
  type CodebookWriteOutcome,
  useCodebookSectionWrite,
} from '../../codebook/writes.ts';
import { LocalizedInputField } from '../../fields/LocalizedStringField.tsx';
import type { EditorAccess } from '../../host/editorHost.ts';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import {
  ResourceClientProvider,
  useResourceClient,
  useStagedResources,
} from '../../resources/client.tsx';
import BuilderSection from '../../sections/BuilderSection.tsx';
import {
  StageEditSession,
  type StageEditTarget,
  useStageEdit,
  writeRefusalOf,
} from '../../stageEdit.tsx';
import StageEditor from '../../StageEditor.tsx';
import type { ProtocolBuilderAdapter } from '../../state/context.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../../testing/host/createInMemoryHost.ts';
import { enIntl, readMessage } from '../../testing/i18n.ts';
import {
  fixtureProtocolSections,
  fixtureStageIds,
  loadFixtureStage,
  fixtureStageId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { useStageEditorForm } from '../stageEditorContext.ts';
import StageEditorShell from '../StageEditorShell.tsx';

const STAGE_ID = fixtureStageId('information-1');
const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE_ID });

const en = (text: string) => ({ 'en-US': text });
const STAGE_ORDER = sectionId({ kind: 'stageOrder' });

/**
 * Whether the stage form holds unsaved work, read from inside it.
 *
 * The same selector a host's navigation blocker reads
 * (`useFormStore(selectIsFormDirty)`), so what this reports is what decides
 * whether a researcher is asked before leaving.
 */
function DirtyFlag() {
  const dirty = useFormStore(selectIsFormDirty);
  return <p data-testid="form-dirty">{dirty ? 'dirty' : 'clean'}</p>;
}

/**
 * No sections at all: the one control these tests type into is the stage's
 * NAME, and the harness's own host chrome draws that from `useStageName` — as
 * a host does. A section of its own here would register a second field under
 * the same `label` key.
 */
const nameSection = <></>;

describe('a stage somebody else is editing', () => {
  it('opens read-only, and says who has it', async () => {
    renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      readOnly: true,
    });

    // Awaited, because nothing tells the editor the stage is somebody else's
    // until the host answers its acquire.
    expect(
      await screen.findByText(
        'Robin is editing this protocol, so you can read this stage but not change it.',
      ),
    ).toBeInTheDocument();
  });
});

describe('a stage that the host opens read-only for a reason', () => {
  const readOnlyFor =
    (reason: ReadOnlyReason) =>
    (host: InMemoryHost): ProtocolBuilderAdapter =>
      host.adapterWith({
        AcquireLock: (input) =>
          Effect.map(host.handle.GetSection(input), (section) => ({
            lock: 'readOnly',
            ...section,
            reason,
          })),
      });

  const cases: readonly (readonly [ReadOnlyReason, string, string])[] = [
    [
      { kind: 'person', displayName: Redacted.make('Ada') },
      'Ada is editing this protocol, so you can read this stage but not change it.',
      'Ada is editing this protocol.',
    ],
    [
      { kind: 'ownOtherTab' },
      'Another tab is editing this stage, so you can read it but not change it.',
      'Another tab is editing it.',
    ],
    [
      { kind: 'leaseLost' },
      'You are no longer editing this protocol, so you can read this stage but not change it.',
      'You are no longer editing this protocol.',
    ],
    [
      { kind: 'leaseLost', displayName: Redacted.make('Ada') },
      'Ada is now editing this protocol, so you can read this stage but not change it.',
      'Ada is now editing this protocol.',
    ],
    [
      { kind: 'publishedVersion', versionNumber: 3 },
      'This is published version 3 of the protocol, so you can read this stage but not change it.',
      'It belongs to published version 3 of the protocol.',
    ],
    [
      { kind: 'olderSchema', schemaVersion: 8 },
      'This protocol uses version 8 of the protocol format, which is too old to edit here, so you can read this stage but not change it.',
      'This protocol uses version 8 of the protocol format, which is too old to edit here.',
    ],
    [
      { kind: 'unavailable' },
      'This protocol cannot be edited at the moment, so you can read this stage but not change it.',
      'This protocol cannot be edited at the moment.',
    ],
  ];

  it.each(cases)('says so when nobody holds it: %o', async (reason, notice) => {
    renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      adapter: readOnlyFor(reason),
    });

    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Stage name' })).toBeDisabled();
  });

  it.each(cases)(
    'gives the same reason when it refuses a change: %o',
    async (reason, notice, why) => {
      const answers: CodebookWriteOutcome[] = [];
      function CodebookChange() {
        const write = useCodebookSectionWrite();
        return (
          <button
            type="button"
            onClick={() =>
              void write({ entity: 'ego' }, (held) => held).then((answer) =>
                answers.push(answer),
              )
            }
          >
            Change the codebook
          </button>
        );
      }
      const harness = renderStageEditor({
        stageId: STAGE_ID,
        sections: <CodebookChange />,
        adapter: readOnlyFor(reason),
      });
      await screen.findByText(notice);
      const refusal = `This stage is read-only, so your change was not made. ${why}`;

      const form = harness.container.querySelector('form');
      if (form === null) throw new Error('the editor rendered no form');
      fireEvent.submit(form);
      expect(await screen.findByText(refusal)).toBeInTheDocument();

      await harness.user.click(
        screen.getByRole('button', { name: 'Change the codebook' }),
      );
      await waitFor(() => expect(answers).toHaveLength(1));
      const [answer] = answers;
      expect(
        answer?.status === 'refused' && readMessage(answer.message, enIntl),
      ).toBe(refusal);
    },
  );

  it('names whoever takes the lock afterwards', async () => {
    const { host } = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      adapter: readOnlyFor({ kind: 'unavailable' }),
    });
    await screen.findByText(/cannot be edited at the moment/);

    act(() => {
      host.store.acquire(STAGE_SECTION, {
        sessionId: 'session-9',
        userId: 'user-9',
        displayName: 'Grace',
      });
    });

    expect(
      await screen.findByText(
        'Grace is editing this stage, so you can read it but not change it.',
      ),
    ).toBeInTheDocument();
  });
});

const editorOf =
  (host: InMemoryHost, target: StageEditTarget) =>
  (hostAccess: EditorAccess) => (
    <ProtocolBuilder
      adapter={host.adapter}
      protocolId={host.protocolId}
      access={hostAccess}
    >
      <ResourceClientProvider>
        <StageEditSession target={target}>
          <RefusedWrite />
          <StageEditorShell
            actions={({ access }) => <p data-testid="access">{access}</p>}
          >
            <Field
              name="label"
              label="Name of the stage"
              component={InputField}
            />
          </StageEditorShell>
        </StageEditSession>
      </ResourceClientProvider>
    </ProtocolBuilder>
  );

/** What a control in the form says when it may not write. */
function RefusedWrite() {
  return (
    <p data-testid="refusal">{readMessage(writeRefusalOf(useStageEdit()))}</p>
  );
}

describe('a stage that is open when the host takes the right to edit away', () => {
  const lost: ReadOnlyReason = {
    kind: 'leaseLost',
    displayName: Redacted.make('Ada'),
  };
  const targets = [
    ['a stage of the protocol', { stageId: STAGE_ID }],
    ['a new stage', { stageType: 'Information', position: 0 }],
  ] as const;

  it.each(targets)(
    'can be read, and keeps its changes: %s',
    async (_, target) => {
      const host = createInMemoryHost({ sections: fixtureProtocolSections() });
      const editor = editorOf(host, target);
      const user = userEvent.setup();
      const { rerender } = render(editor({ state: 'editing' }));
      const field = () =>
        screen.findByRole('textbox', { name: 'Name of the stage' });
      await waitFor(async () => expect(await field()).toBeEnabled());
      await user.clear(await field());
      await user.type(await field(), 'Unsaved words');

      rerender(editor({ state: 'readOnly', reason: lost }));

      expect(
        await screen.findByText(
          'Ada is now editing this protocol, so you can read this stage but not change it.',
        ),
      ).toBeInTheDocument();
      expect(await field()).toBeDisabled();
      expect(await field()).toHaveValue('Unsaved words');
      expect(screen.getByTestId('access')).toHaveTextContent('readOnly');

      rerender(editor({ state: 'editing' }));

      await waitFor(async () => expect(await field()).toBeEnabled());
      expect(await field()).toHaveValue('Unsaved words');
    },
  );
});

describe('a protocol that is open in another tab of the same researcher', () => {
  const ownOtherTab: EditorAccess = {
    state: 'readOnly',
    reason: { kind: 'ownOtherTab' },
  };

  it.each([
    ['a stage of the protocol', { stageId: STAGE_ID }],
    ['a new stage', { stageType: 'Information', position: 0 }],
  ] as const)(
    'is what the notice is about, because the other tab may show another stage: %s',
    async (_, target) => {
      const host = createInMemoryHost({ sections: fixtureProtocolSections() });
      render(editorOf(host, target)(ownOtherTab));
      expect(
        await screen.findByText(
          'You are editing this protocol in another tab, so you can read this stage here but not change it.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByTestId('refusal')).toHaveTextContent(
        'This stage is read-only, so your change was not made. You are editing this protocol in another tab.',
      );
    },
  );
});

describe('a stage whose host says itself why it can only be read', () => {
  it.each([
    ['a stage of the protocol', { stageId: STAGE_ID }],
    ['a new stage', { stageType: 'Information', position: 0 }],
  ] as const)('has no notice in the editor: %s', async (_, target) => {
    const host = createInMemoryHost({ sections: fixtureProtocolSections() });
    const editor = (saysReadOnly: boolean) => (
      <ProtocolBuilder
        adapter={host.adapter}
        protocolId={host.protocolId}
        access={{
          state: 'readOnly',
          reason: { kind: 'person', displayName: Redacted.make('Ada') },
        }}
      >
        <DialogProvider>
          <StageEditor target={target} hostSaysReadOnly={saysReadOnly} />
        </DialogProvider>
      </ProtocolBuilder>
    );
    const notice = /so you can read this stage but not change it/;
    const { rerender } = render(editor(false));
    await screen.findByText(notice);
    rerender(editor(true));
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });
});

describe('a stage that is removed while it is open', () => {
  it('is read-only, and gives that reason before the reason of the host', async () => {
    const host = createInMemoryHost({ sections: fixtureProtocolSections() });
    const editor = editorOf(host, { stageId: STAGE_ID });
    const user = userEvent.setup();
    const { rerender } = render(editor({ state: 'editing' }));
    const field = () =>
      screen.findByRole('textbox', { name: 'Name of the stage' });
    await waitFor(async () => expect(await field()).toBeEnabled());
    await user.clear(await field());
    await user.type(await field(), 'Unsaved words');

    const following: EditorAccess = {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ada') },
    };
    rerender(editor(following));
    await screen.findByText(/^Ada is editing this protocol/);
    // The page of a host is drawn again with each change of the protocol.
    await act(async () => {
      host.store.applyAsCollaborator(STAGE_SECTION, undefined);
      await new Promise((resolve) => {
        setTimeout(resolve);
      });
    });
    rerender(editor(following));

    await waitFor(() =>
      expect(screen.getByTestId('refusal')).toHaveTextContent(
        'The protocol no longer contains this stage.',
      ),
    );
    expect(
      screen.queryByText(/so you can read (it|this stage) but not change it/),
    ).not.toBeInTheDocument();
    rerender(editor({ state: 'editing' }));
    expect(screen.getByTestId('access')).toHaveTextContent('readOnly');
    expect(await field()).toBeDisabled();
    expect(await field()).toHaveValue('Unsaved words');
  });
});

describe('a stage the protocol has not answered for yet', () => {
  it('is read but not typed into, and says nothing about a holder', async () => {
    const gate = gatedAcquire();
    renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      adapter: gate.adapter,
    });

    const field = await screen.findByRole('textbox', { name: 'Stage name' });
    expect(field).toBeDisabled();
    // Not the read-only banner: nobody else has this stage, and a sentence
    // naming a holder there is not one would be a lie about a collaborator.
    expect(
      screen.queryByText(/editing this stage, so you can read it/),
    ).not.toBeInTheDocument();

    await act(async () => {
      gate.release();
    });

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Stage name' })).toBeEnabled();
    });
  });
});

describe('what the host’s action slot is told about the lock', () => {
  const showAccess = ({ access }: { access: string }) => (
    <p data-testid="access">{access}</p>
  );

  it('says pending until the protocol answers, then editing', async () => {
    const gate = gatedAcquire();
    renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      adapter: gate.adapter,
      actions: showAccess,
    });

    expect(await screen.findByTestId('access')).toHaveTextContent('pending');

    await act(async () => {
      gate.release();
    });
    await waitFor(() => {
      expect(screen.getByTestId('access')).toHaveTextContent('editing');
    });
  });

  it('says readOnly for a stage somebody else holds, which pending is not', async () => {
    renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      readOnly: true,
      actions: showAccess,
    });

    await waitFor(() => {
      expect(screen.getByTestId('access')).toHaveTextContent('readOnly');
    });
  });
});

describe('what a save writes', () => {
  it('hands back the whole section, changed only where the researcher changed it', async () => {
    const seeded = loadFixtureStage(STAGE_ID);
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'A renamed page');

    const written = await harness.submit();

    expect(written).not.toBeNull();
    // Every key of the stage, not only the one on screen: a submit that wrote
    // just the mounted field would leave the rest of the section behind.
    expect(written?.stageDocument).toEqual({
      ...seeded.fields,
      id: STAGE_ID,
      type: seeded.type,
      label: 'A renamed page',
    });
    // And nothing the form invented on the way through.
    expect(Object.keys(written?.stageDocument ?? {}).toSorted()).toEqual(
      ['id', 'type', ...Object.keys(seeded.fields)].toSorted(),
    );
  });
});

/**
 * A transport that loses the answer to the first write it carries and sends
 * the identical request again — a socket that drops between the host writing
 * and the client reading it, which is the one case a client cannot tell from
 * a write that never happened.
 */
function withTheFirstAnswerLost(): Readonly<{
  adapter: (host: InMemoryHost) => ProtocolBuilderAdapter;
  resends: () => number;
}> {
  let resends = 0;
  return {
    adapter: (host) => {
      const lostSubmit = { lost: false };
      const lostCreate = { lost: false };
      const once = <A, E, R>(
        state: { lost: boolean },
        call: () => Effect.Effect<A, E, R>,
      ) =>
        Effect.flatMap(call(), (answer) => {
          if (state.lost) return Effect.succeed(answer);
          state.lost = true;
          resends += 1;
          // The first answer never reaches the client, so the very same
          // request goes out again.
          return call();
        });
      return host.adapterWith({
        Submit: (input) => once(lostSubmit, () => host.handle.Submit(input)),
        Create: (input) => once(lostCreate, () => host.handle.Create(input)),
      });
    },
    resends: () => resends,
  };
}

describe('a save whose answer is lost on the way back', () => {
  it('is written once, however many times the request reaches the host', async () => {
    const lost = withTheFirstAnswerLost();
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
      adapter: lost.adapter,
    });
    const before = harness.host.store.read(STAGE_SECTION).revision.sequence;

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Saved through a dropped socket');

    expect(await harness.submit()).not.toBeNull();

    // The request really was made twice — otherwise this proves nothing about
    // a retry — and the protocol advanced by exactly one revision, because the
    // second attempt was answered with what the first wrote rather than
    // writing a revision of its own that changed nothing.
    expect(lost.resends()).toBe(1);
    expect(harness.host.store.read(STAGE_SECTION).revision.sequence).toBe(
      before + 1n,
    );
    expect(harness.protocolSections()[STAGE_SECTION]).toMatchObject({
      label: 'Saved through a dropped socket',
    });
  });

  it('is a different write from the save the researcher makes next', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
    });
    const before = harness.host.store.read(STAGE_SECTION).revision.sequence;

    const field = () => screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field());
    await harness.user.type(field(), 'Saved once');
    expect(await harness.submit()).not.toBeNull();

    await harness.user.clear(field());
    await harness.user.type(field(), 'Saved again');
    expect(await harness.submit()).not.toBeNull();

    // Two revisions, and the protocol holds the second draft. A key shared
    // between the two saves would have the host answer the second with what
    // the first wrote: the editor would report a save that was never made,
    // and the researcher's second draft would be nowhere.
    expect(harness.host.store.read(STAGE_SECTION).revision.sequence).toBe(
      before + 2n,
    );
    expect(harness.protocolSections()[STAGE_SECTION]).toMatchObject({
      label: 'Saved again',
    });
  });

  it('adds a stage once, however many times the request reaches the host', async () => {
    const before = fixtureStageIds();
    const lost = withTheFirstAnswerLost();
    const harness = renderStageEditor({
      create: {
        type: 'Information',
        position: 1,
        fields: loadFixtureStage(STAGE_ID).fields,
      },
      sections: nameSection,
      adapter: lost.adapter,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Added through a dropped socket');

    const written = await harness.submit();
    expect(written).not.toBeNull();

    // One stage in the order, not two: a create that minted a second section
    // for the retry would leave the protocol holding the stage twice and tell
    // the editor about only one of them, which nothing could then repair.
    expect(lost.resends()).toBe(1);
    const order = orderOf(harness.protocolSections());
    expect(order.length).toBe(before.length + 1);
    expect(order).toContain(written?.sectionId.split(':').at(-1));
  });

  it('adds it once when the researcher, told the add failed, saves again', async () => {
    const before = fixtureStageIds();
    const lost = withTheFirstAnswerSwallowed();
    const harness = renderStageEditor({
      create: {
        type: 'Information',
        position: 1,
        fields: loadFixtureStage(STAGE_ID).fields,
      },
      sections: nameSection,
      adapter: lost.adapter,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Added through a dropped socket');

    // The host wrote; the researcher is told nothing was added and that they
    // should try again, and the draft is still on screen for them to do it.
    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(/This stage could not be added/),
    ).toBeInTheDocument();

    expect(await harness.submit()).not.toBeNull();

    // The same key both times, so the second attempt was answered with the
    // section the first one minted. A key minted per attempt leaves the
    // protocol holding the stage twice, and the editor is told about only one
    // of them.
    expect(new Set(lost.keys()).size).toBe(1);
    expect(lost.keys()).toHaveLength(2);
    expect(orderOf(harness.protocolSections()).length).toBe(before.length + 1);
  });
});

describe('a save the protocol refuses because the lock has gone', () => {
  it('says so, discards the draft, and leaves the stage as it was', async () => {
    const seeded = loadFixtureStage(STAGE_ID);
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Never saved');

    // Nothing tells the editor the lock has gone; it finds out here.
    harness.takeOverLock();
    const written = await harness.submit();

    expect(written).toBeNull();
    expect(
      await screen.findByText(
        /Somebody else is editing this stage now, so nothing was saved/,
      ),
    ).toBeInTheDocument();
    // The draft is gone: the control is back to what the protocol holds.
    const savedLabel = seeded.fields.label;
    if (typeof savedLabel !== 'string' || savedLabel === '') {
      throw new Error('The seeded stage has no name.');
    }
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Stage name' })).toHaveValue(
        savedLabel,
      );
    });
    expect(harness.protocolSections()[STAGE_SECTION]).toEqual({
      id: STAGE_ID,
      type: seeded.type,
      ...seeded.fields,
    });
  });

  /**
   * And the form it puts back is not this researcher's to write.
   *
   * Nothing re-acquires the section — it belongs to whoever holds it now — so
   * an editor left editable is one where every later save is refused the same
   * way, discarding another round of work each time while the page goes on
   * saying it may be written to.
   */
  it('leaves the stage read-only, named to whoever has it now', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Never saved');

    harness.takeOverLock();
    expect(await harness.submit()).toBeNull();

    await waitFor(() => {
      expect(
        screen.getByRole('textbox', { name: 'Stage name' }),
      ).toBeDisabled();
    });
    expect(
      screen.getByText(
        'Robin is editing this stage, so you can read it but not change it.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * And it does not name this researcher when the refusal names nobody.
   *
   * A lease that runs out with no one taking the section publishes no lock
   * event — an acquire that TAKES one publishes its own, and an expiry has
   * nothing to announce — so what this editor's cache still holds is the
   * presence its OWN acquire put there. Left alone, the read-only form the
   * lost lock puts back tells the researcher that they are editing the stage
   * they were just refused, and offers no account of why they cannot write it.
   */
  it('does not name this researcher as the holder when nobody is', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: nameSection,
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Never saved');

    harness.host.store.expireLease(STAGE_SECTION);
    expect(await harness.submit()).toBeNull();

    await waitFor(() => {
      expect(
        screen.getByRole('textbox', { name: 'Stage name' }),
      ).toBeDisabled();
    });
    expect(
      screen.getByText(
        'Somebody else is editing this stage, so you can read it but not change it.',
      ),
    ).toBeInTheDocument();
  });
});

describe('a save the protocol did not take', () => {
  /**
   * The draft on screen is still unsaved work, and the form has to say so.
   *
   * Dirtiness is what a host asks before letting a researcher leave: a host
   * can block navigation on it and ask whether to discard. A form rebased onto a
   * draft the protocol refused reports itself clean, so the researcher walks
   * away from work that was never written and is never asked about it.
   */
  it('leaves the form dirty, so the host still asks before discarding it', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: (
        <>
          {nameSection}
          <DirtyFlag />
        </>
      ),
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    expect(screen.getByTestId('form-dirty')).toHaveTextContent('dirty');

    // A stage has to be called something, so the save never leaves the editor
    // — the commonest refusal there is, and the one a researcher meets while
    // still typing. It is stated beside the control that holds the name,
    // wherever the host has drawn that: the name is no longer a section of the
    // editor, so nothing else on the page answers for it.
    expect(await harness.submit()).toBeNull();
    expect(
      within(
        screen
          .getByRole('textbox', { name: 'Stage name' })
          .closest('[data-field-path]') as HTMLElement,
      ).getByText('This field is required.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('form-dirty')).toHaveTextContent('dirty');
  });

  it('rebases the form once the protocol takes the save', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: (
        <>
          {nameSection}
          <DirtyFlag />
        </>
      ),
    });

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'A renamed page');
    expect(screen.getByTestId('form-dirty')).toHaveTextContent('dirty');

    expect(await harness.submit()).not.toBeNull();

    // Saved work is not unsaved work: a form still reporting itself dirty
    // makes the host ask whether to discard changes the researcher has just
    // watched it save. Read the instant `submit()` resolves rather than
    // through a `waitFor` of its own: `submit()` settles only once the form
    // has (aria-busy clears after the rebase runs), so a later, separate
    // wait here would only be re-deriving that same guarantee — and would
    // pass even if the rebase never ran, as long as *something else*
    // eventually re-rendered the flag correctly.
    expect(screen.getByTestId('form-dirty')).toHaveTextContent('clean');
  });
});

describe('a stage the protocol will not open', () => {
  it('says so instead of waiting for a document that is not coming', async () => {
    const host = createInMemoryHost({ sections: fixtureProtocolSections() });

    render(
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ResourceClientProvider>
          <StageEditSession
            target={{
              sectionId: sectionId({
                kind: 'stage',
                stageId: testId('deleted-stage'),
              }),
            }}
          >
            <StageEditorShell>{nameSection}</StageEditorShell>
          </StageEditSession>
        </ResourceClientProvider>
      </ProtocolBuilder>,
    );

    // The refusal is also the whole of what stops it being an unhandled
    // rejection: the acquire is answered rather than dropped, so vitest's own
    // unhandled-error check is the second half of this assertion.
    expect(
      await screen.findByText(
        /This stage could not be opened\. It may have been deleted/,
      ),
    ).toBeInTheDocument();
  });
});

describe('a stage the protocol does not hold yet', () => {
  it('is registered where the host said it would go', async () => {
    const before = fixtureStageIds();
    const harness = renderStageEditor({
      create: {
        type: 'Information',
        position: 1,
        // A template is not a saveable stage: every interface needs something
        // only a researcher can supply, and the sections of a real editor are
        // what fill that in. One mounted section cannot, so the stage arrives
        // already holding what the schema asks for.
        fields: loadFixtureStage(STAGE_ID).fields,
      },
      sections: nameSection,
    });

    // One change, the way selecting all and typing arrives: a stage being
    // CREATED is named for the researcher, so clearing the field first would
    // be answered with the proposal and typed over the top of it.
    const field = screen.getByRole('textbox', { name: 'Stage name' });
    fireEvent.change(field, { target: { value: 'A new page' } });
    const written = await harness.submit();

    expect(written).not.toBeNull();
    const order = orderOf(harness.protocolSections());
    const created = written?.stageDocument.id;
    expect(isProtocolObjectId(created)).toBe(true);
    expect(order[1]).toBe(created);
    expect(order.length).toBe(before.length + 1);
  });
});

/**
 * Imports a file, shows it on the page, and lists what the edit is holding, so
 * a test can watch the staging land without driving a picker. The page names
 * the file because a stage's save commits only the files the stage names.
 */
function StagedFileProbe() {
  const resources = useResourceClient();
  const { staged } = useStagedResources();
  const { storeApi } = useStageEditorForm();
  const importAndShow = async () => {
    const result = await resources.stageUpload({
      requestId: 'probe-request',
      // A picture, which a page's content can show: the stage is checked
      // against the whole protocol, which refuses any other kind there.
      kind: 'image',
      name: 'A picture',
      source: 'picture.png',
      contentType: 'image/png',
      // jsdom's `TextEncoder` answers with another realm's `Uint8Array`.
      bytes: new Uint8Array(new TextEncoder().encode('{}')),
    });
    if (result.status !== 'ok') return;
    storeApi
      ?.getState()
      .setFieldValue('content', en(`![](asset:${result.data.id})`));
  };
  return (
    <BuilderSection sectionKey="form-fields" title="Import">
      <Field name="content" label="Content" component={LocalizedInputField} />
      <button type="button" onClick={() => void importAndShow()}>
        Import a file
      </button>
      <ul>
        {staged.map((descriptor) => (
          <li key={descriptor.id}>{Redacted.value(descriptor.name)}</li>
        ))}
      </ul>
    </BuilderSection>
  );
}

const stagedProbe = (
  <>
    {nameSection}
    <StagedFileProbe />
  </>
);

describe('a file imported while the stage is open', () => {
  it('is committed in the same revision as the stage that names it', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: stagedProbe,
    });
    const before = harness.host.store.read(STAGE_SECTION).revision.sequence;

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    expect(await harness.submit()).not.toBeNull();

    const manifest = harness.protocolSections()[
      sectionId({ kind: 'assets' })
    ] as Record<string, { name?: unknown }>;
    expect(
      Object.values(manifest).some((entry) => entry.name === 'A picture'),
    ).toBe(true);
    // One revision, not two: the promotion rides the submit, so the manifest
    // entry and the stage naming it are the same write. A separate promotion
    // would leave the manifest at a revision of its own, and a protocol in
    // between the two where the bytes are committed and nothing names them.
    const stageAfter = harness.host.store.read(STAGE_SECTION).revision.sequence;
    const manifestAfter = harness.host.store.read(sectionId({ kind: 'assets' }))
      .revision.sequence;
    expect(stageAfter).toBe(before + 1n);
    expect(manifestAfter).toBe(stageAfter);
  });

  it('leaves the stage and the manifest as they were when it cannot be committed', async () => {
    const seeded = loadFixtureStage(STAGE_ID);
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: stagedProbe,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Renamed beside a lost import');

    // The staged file leaves the host behind this editor's back — swept up
    // after a restart, discarded from another window — and nothing tells the
    // edit, which submits still naming it.
    await discardStagedFilesAtTheHost(harness);

    expect(await harness.submit()).toBeNull();

    expect(
      await screen.findByText(
        /The files you imported could not be saved with this stage/,
      ),
    ).toBeInTheDocument();
    // Neither half was written: not the section, and not the manifest.
    expect(harness.protocolSections()[STAGE_SECTION]).toEqual({
      id: STAGE_ID,
      type: seeded.type,
      ...seeded.fields,
    });
    const manifest = harness.protocolSections()[
      sectionId({ kind: 'assets' })
    ] as Record<string, { name?: unknown }>;
    expect(
      Object.values(manifest).some((entry) => entry.name === 'A picture'),
    ).toBe(false);
    // And the draft is still the researcher's to save again: nothing was
    // taken, so there is nothing to start again from.
    expect(screen.getByRole('textbox', { name: 'Stage name' })).toHaveValue(
      'Renamed beside a lost import',
    );
  });

  it('leaves the draft on screen when somebody else is holding the file list', async () => {
    const seeded = loadFixtureStage(STAGE_ID);
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: stagedProbe,
      // The manifest the promotion writes, not the stage: this editor holds
      // the stage, and a save that promotes has to write both.
      heldSections: [
        { sectionId: sectionId({ kind: 'assets' }), displayName: 'Robin' },
      ],
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    const field = screen.getByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(field);
    await harness.user.type(field, 'Renamed behind a held manifest');

    expect(await harness.submit()).toBeNull();

    expect(
      await screen.findByText(
        /Robin is editing another part of the protocol that this save needs/,
      ),
    ).toBeInTheDocument();
    // Nothing was written, so there is nothing to start again from: the draft
    // is the researcher's to save once Robin has finished.
    expect(harness.protocolSections()[STAGE_SECTION]).toEqual({
      id: STAGE_ID,
      type: seeded.type,
      ...seeded.fields,
    });
    expect(screen.getByRole('textbox', { name: 'Stage name' })).toHaveValue(
      'Renamed behind a held manifest',
    );
  });

  it('is dropped when the researcher closes the stage without saving', async () => {
    const harness = renderStageEditor({
      stageId: STAGE_ID,
      sections: stagedProbe,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    await harness.cancel();

    const manifest = harness.protocolSections()[
      sectionId({ kind: 'assets' })
    ] as Record<string, { name?: unknown }>;
    expect(
      Object.values(manifest).some((entry) => entry.name === 'A picture'),
    ).toBe(false);
  });
});

describe('a file imported while a stage is being added', () => {
  it('is committed with the stage, its place in the order, and nothing in between', async () => {
    const harness = renderStageEditor({
      create: {
        type: 'Information',
        position: 1,
        fields: loadFixtureStage(STAGE_ID).fields,
      },
      sections: stagedProbe,
    });
    const orderBefore = harness.host.store.read(STAGE_ORDER).revision.sequence;

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    const written = await harness.submit();
    if (written === null) {
      throw new Error(
        `The stage was not added, so nothing was committed. The editor is showing: ${document.body.textContent ?? ''}`,
      );
    }

    const manifest = harness.protocolSections()[
      sectionId({ kind: 'assets' })
    ] as Record<string, { name?: unknown }>;
    expect(
      Object.values(manifest).some((entry) => entry.name === 'A picture'),
    ).toBe(true);

    // One revision for all three: the stage, the order that now holds it, and
    // the manifest entry it names. Two would leave a protocol in between where
    // a stage names a file nothing committed, or the bytes are committed and
    // no stage names them.
    const orderAfter = harness.host.store.read(STAGE_ORDER).revision.sequence;
    expect(orderAfter).toBe(orderBefore + 1n);
    expect(harness.host.store.read(written.sectionId).revision.sequence).toBe(
      orderAfter,
    );
    expect(
      harness.host.store.read(sectionId({ kind: 'assets' })).revision.sequence,
    ).toBe(orderAfter);
  });

  it('leaves the protocol without the stage when it cannot be committed', async () => {
    const before = fixtureStageIds();
    const harness = renderStageEditor({
      create: {
        type: 'Information',
        position: 1,
        fields: loadFixtureStage(STAGE_ID).fields,
      },
      sections: stagedProbe,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Import a file' }),
    );
    expect(await screen.findByText('A picture')).toBeInTheDocument();

    // One change, for the reason above: this stage is being created, so the
    // name is proposed and a cleared field is answered with that proposal.
    const field = screen.getByRole('textbox', { name: 'Stage name' });
    fireEvent.change(field, { target: { value: 'Never added' } });

    // The staged file leaves the host behind this editor's back, and nothing
    // tells the edit: it creates the stage still naming it.
    await discardStagedFilesAtTheHost(harness);

    expect(await harness.submit()).toBeNull();

    expect(
      await screen.findByText(
        /The files you imported could not be saved with this stage/,
      ),
    ).toBeInTheDocument();
    // Neither half was written: no stage in the order, and no manifest entry.
    expect(orderOf(harness.protocolSections())).toEqual(before);
    const manifest = harness.protocolSections()[
      sectionId({ kind: 'assets' })
    ] as Record<string, { name?: unknown }>;
    expect(
      Object.values(manifest).some((entry) => entry.name === 'A picture'),
    ).toBe(false);
    // And the draft is still the researcher's to add again.
    expect(screen.getByRole('textbox', { name: 'Stage name' })).toHaveValue(
      'Never added',
    );
  });
});

/**
 * Holds every answer to `acquireLock` until the test lets it through, which is
 * every host for as long as it takes to answer.
 */
function gatedAcquire(): Readonly<{
  adapter: (host: InMemoryHost) => ProtocolBuilderAdapter;
  release: () => void;
}> {
  const gates: (() => void)[] = [];
  return {
    adapter: (host) =>
      host.adapterWith({
        AcquireLock: (input) =>
          Effect.flatMap(host.handle.AcquireLock(input), (answer) =>
            Effect.as(
              Effect.promise(
                () => new Promise<void>((open) => gates.push(open)),
              ),
              answer,
            ),
          ),
      }),
    release: () => {
      for (const open of gates.splice(0)) open();
    },
  };
}

/**
 * Everything this edit is holding staged, dropped at the host.
 *
 * Through the contract rather than through the editor's own client: the point
 * is that the edit does NOT know, and goes on to submit a promotion for bytes
 * the host no longer has. The edit is named because that is the only way to
 * reach its staging at all — one edit's files are not another's to drop — so
 * this stands in for the host losing them rather than for a collaborator
 * taking them.
 */
async function discardStagedFilesAtTheHost(
  harness: Readonly<{ host: InMemoryHost; editId: string }>,
): Promise<void> {
  const discarded = await harness.host.adapter.rpcCall('ResourcesDiscard', {
    protocolId: harness.host.protocolId,
    editId: harness.editId,
  });
  expect(discarded.status).toBe('ok');
}

function orderOf(sections: Readonly<Record<string, unknown>>): string[] {
  const order = sections[sectionId({ kind: 'stageOrder' })];
  const stages =
    typeof order === 'object' && order !== null
      ? Reflect.get(order, 'stages')
      : undefined;
  return Array.isArray(stages)
    ? stages.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

/**
 * A host that WRITES and whose answer never arrives — the socket dropped
 * between the write and the reply, and the transport rejected the call in
 * flight rather than resending it.
 *
 * What the researcher then does is the retry: they are told the add failed and
 * they press Save again, over a socket that has come back. Only the request id
 * tells the host that this is the same intent as the write it already made.
 */
function withTheFirstAnswerSwallowed(): Readonly<{
  adapter: (host: InMemoryHost) => ProtocolBuilderAdapter;
  keys: () => readonly string[];
}> {
  const keys: string[] = [];
  let swallowed = false;
  return {
    keys: () => keys,
    adapter: (host) =>
      host.adapterWith({
        Create: (input) => {
          keys.push(input.requestId);
          return Effect.flatMap(host.handle.Create(input), (answer) => {
            if (swallowed) return Effect.succeed(answer);
            swallowed = true;
            return Effect.die(
              new Error('the socket dropped before the answer arrived'),
            );
          });
        },
      }),
  };
}
