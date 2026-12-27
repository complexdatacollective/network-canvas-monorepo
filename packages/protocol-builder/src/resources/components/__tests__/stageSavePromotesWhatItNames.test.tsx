import { act, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';

import { ProtocolBuilder } from '../../../ProtocolBuilder.tsx';
import {
  StageEditSession,
  useStageEdit,
  type StageEdit,
  type StageEditTarget,
} from '../../../stageEdit.tsx';
import type { StagedCodebook } from '../../../state/stagedCodebook.ts';
import {
  ResourceClientProvider,
  useResourceClient,
  useStagedResources,
  type ResourceClient,
} from '../../client.tsx';
import type { ResourceDescriptor } from '../../types.ts';
import { TEST_EDIT_ID } from './resourceContext.tsx';
import {
  committedManifest,
  createResourceHost,
  STAGE_SECTION,
  stagedResources,
} from './resourceHost.ts';

const PERSON = sectionId({
  kind: 'codebookNode',
  typeId: testTypeId('person'),
});

type OpenEdit = {
  edit: StageEdit | undefined;
  client: ResourceClient | undefined;
  staged: readonly ResourceDescriptor[];
};

function renderStageEdit(target: StageEditTarget) {
  // Ids shaped like the ones a host mints, since an added stage is named by
  // one and the protocol refuses a stage id that is not.
  let minted = 0;
  const host = createResourceHost({
    nextId: () => {
      minted += 1;
      return testId(`minted-${minted}`);
    },
  });
  const open: OpenEdit = { edit: undefined, client: undefined, staged: [] };

  function Probe() {
    const edit = useStageEdit();
    const client = useResourceClient();
    const { staged } = useStagedResources();
    useEffect(() => {
      open.edit = edit;
      open.client = client;
      open.staged = staged;
    }, [client, edit, staged]);
    return null;
  }

  render(
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ResourceClientProvider editId={TEST_EDIT_ID}>
          <StageEditSession target={target}>
            <Probe />
          </StageEditSession>
        </ResourceClientProvider>
      </ProtocolBuilder>
    </DialogProvider>,
  );

  return { host, open };
}

const importImage = async (
  client: ResourceClient | undefined,
  n: number,
): Promise<string> => {
  let result: Awaited<ReturnType<ResourceClient['stageUpload']>> | undefined;
  await act(async () => {
    result = await client?.stageUpload({
      requestId: `import-${n}`,
      kind: 'image',
      name: `Shape ${n}`,
      source: `shape-${n}.svg`,
      contentType: 'image/svg+xml',
      bytes: new Uint8Array([n]),
    });
  });
  if (result?.status !== 'ok') throw new Error(`import ${n} was refused`);
  return result.data.id;
};

describe.each<[string, StageEditTarget]>([
  ['saving a stage', { sectionId: STAGE_SECTION }],
  ['adding a stage', { stageType: 'Information', position: 0 }],
])('%s', (_name, target) => {
  /**
   * A dialog opened from the stage editor stages into the stage's edit, so an
   * image imported for a custom shape stays staged after the shape is
   * deleted again. The stage's save commits only what it writes names.
   */
  it('commits the staged files the save names and discards the rest', async () => {
    const { host, open } = renderStageEdit(target);
    await waitFor(() => expect(open.edit?.identity).toBeDefined());

    const pageImage = await importImage(open.client, 1);
    const shapeImage = await importImage(open.client, 2);
    const deletedShapeImage = await importImage(open.client, 3);
    await waitFor(() => expect(open.staged).toHaveLength(3));

    const person = host.store.read(PERSON).document;
    const codebook: StagedCodebook = {
      [PERSON]: {
        base: person,
        edited: {
          ...person,
          customShapes: {
            home: { name: 'Home', asset: shapeImage },
          },
        },
      },
    };

    let outcome: Awaited<ReturnType<StageEdit['save']>> | undefined;
    await act(async () => {
      outcome = await open.edit?.save(
        {
          label: 'Welcome',
          content: { 'en-US': `Welcome\n\n![](asset:${pageImage})` },
        },
        undefined,
        codebook,
      );
    });

    expect(outcome?.status).toBe('saved');
    const manifest = Object.keys(committedManifest(host));
    expect(manifest).toContain(pageImage);
    expect(manifest).toContain(shapeImage);
    expect(manifest).not.toContain(deletedShapeImage);
    expect(
      await stagedResources(host.adapter, host.protocolId, TEST_EDIT_ID),
    ).toEqual([]);
    await waitFor(() => expect(open.staged).toEqual([]));
  });
});
