import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useCallback, useState } from 'react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import type { StageEditorActionContext } from '../../stage-editor-contract.ts';
import type { StageEditTarget } from '../../stageEdit.tsx';
import StageEditor from '../../StageEditor.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import {
  fixtureProtocol,
  fixtureStageId,
} from '../../testing/protocolFixture.ts';
import {
  createOpenStageStore,
  type OpenStageStore,
} from '../openStageStore.ts';
import StageEditorChrome from '../StageEditorChrome.tsx';
import StageTitle from '../StageTitle.tsx';

const STAGE_ID = fixtureStageId('information-1');

type PageProps = Readonly<{
  name: string;
  host: MemoryEditorHost;
  openStage: OpenStageStore;
  target?: StageEditTarget;
  children?: ReactNode;
}>;

/** A host's stage page, cut down to what the shared chrome needs. */
function StagePage({
  name,
  host,
  openStage,
  target = { stageId: STAGE_ID },
  children,
}: PageProps) {
  const [outlineHost, setOutlineHost] = useState<HTMLElement | null>(null);
  const header = useCallback(
    () => <StageTitle heightVariable={`--${name}-title`} />,
    [name],
  );
  const actions = useCallback(
    ({ sections }: StageEditorActionContext) => (
      <StageEditorChrome sections={sections} outlineHost={outlineHost}>
        {children}
      </StageEditorChrome>
    ),
    [children, outlineHost],
  );
  return (
    <section aria-label={name}>
      <div ref={setOutlineHost} data-testid={`${name} outline`} />
      <EditorHostProvider host={host} openStage={openStage}>
        <ProtocolBuilder
          adapter={host.adapter}
          protocolId={host.protocol.getSnapshot().protocolId}
        >
          <StageEditor
            target={target}
            formId={`${name}-form`}
            header={header}
            actions={actions}
          />
        </ProtocolBuilder>
      </EditorHostProvider>
    </section>
  );
}

const page = (name: string): PageProps => ({
  name,
  host: createMemoryEditorHost({ protocol: fixtureProtocol() }),
  openStage: createOpenStageStore(),
});

const editableName = async (name: string) => {
  const field = await within(screen.getByRole('region', { name })).findByRole(
    'textbox',
    { name: 'Stage name' },
  );
  await waitFor(() => expect(field).not.toHaveAttribute('readonly'));
  return field;
};

const relabelled = (protocol: CurrentProtocol): CurrentProtocol => ({
  ...protocol,
  stages: protocol.stages.map((stage) =>
    stage.id === STAGE_ID ? { ...stage, label: 'Changed elsewhere' } : stage,
  ),
});

describe('the shared chrome round the open stage', () => {
  it('draws the sections in the page’s column, and the host’s own controls', async () => {
    render(
      <DialogProvider>
        <StagePage {...page('first')}>
          <button type="button">Host control</button>
        </StagePage>
      </DialogProvider>,
    );
    await editableName('first');

    expect(
      within(screen.getByTestId('first outline')).getByRole('navigation', {
        name: 'Stage sections',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Host control' }),
    ).toBeInTheDocument();
  });

  it('keeps the drafts of two stage pages apart', async () => {
    const first = page('first');
    const second = page('second');
    render(
      <DialogProvider>
        <StagePage {...first} />
        <StagePage {...second} />
      </DialogProvider>,
    );
    const name = await editableName('first');
    await editableName('second');
    const original = second.openStage.getSnapshot().stage?.label;

    await userEvent.clear(name);
    await userEvent.type(name, 'My name for it');

    await waitFor(() =>
      expect(first.openStage.getSnapshot()).toMatchObject({
        open: true,
        editing: true,
        dirty: true,
        stage: { id: STAGE_ID, label: 'My name for it' },
      }),
    );
    expect(second.openStage.getSnapshot()).toMatchObject({
      open: true,
      dirty: false,
      stage: { label: original },
    });
  });

  it('takes a change from outside into the draft, and closes with the editor', async () => {
    const props = page('first');
    const { unmount } = render(
      <DialogProvider>
        <StagePage {...props} />
      </DialogProvider>,
    );
    const name = await editableName('first');
    expect(props.openStage.openStageId()).toBe(STAGE_ID);

    const before = fixtureProtocol();
    props.openStage.carryIntoOpenStage(before, relabelled(before));
    await waitFor(() => expect(name).toHaveValue('Changed elsewhere'));

    unmount();
    expect(props.openStage.openStageId()).toBeNull();
    expect(props.openStage.getSnapshot()).toMatchObject({
      open: false,
      stage: undefined,
    });
  });

  it('does not register a stage that is being created', async () => {
    const props = page('first');
    render(
      <DialogProvider>
        <StagePage
          {...props}
          target={{ stageType: 'Information', position: 1 }}
        />
      </DialogProvider>,
    );
    await editableName('first');

    await waitFor(() => expect(props.openStage.getSnapshot().open).toBe(true));
    expect(props.openStage.openStageId()).toBeNull();
  });
});
