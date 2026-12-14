import {
  protocolSections,
  type SplittableProtocol,
} from '@codaco/protocol-builder/host/protocolSections';

import type { fromNetcanvas } from '../redcap/openFile.ts';
import type { RedcapEditor } from './client.ts';
import { persistWith } from './handlers.ts';
import type { RedcapProtocolStore, SectionWrite } from './protocolStore.ts';
import type { RedcapProject } from './redcapProject.ts';

type OpenedFile = Awaited<ReturnType<typeof fromNetcanvas>>;

export type ProtocolReplacer = (protocol: SplittableProtocol) => Promise<void>;

export function protocolReplacer(
  store: RedcapProtocolStore,
  project: RedcapProject,
): ProtocolReplacer {
  return async (protocol) => {
    const outcome = await store.write(
      () => {
        const sections = protocolSections(protocol);
        const writes: SectionWrite[] = [...sections];
        for (const id of store.sectionIds())
          if (!sections.has(id)) writes.push([id, undefined]);
        return { status: 'write', writes };
      },
      persistWith<Error>(
        project,
        () => new Error('the protocol was saved in another window.'),
        (issues) =>
          new Error(issues.map(({ issue }) => issue.message).join(' ')),
      ),
      () => undefined,
    );
    if (outcome.status === 'refused') throw outcome.refusal;
  };
}

export async function replaceWorkingCopy(
  editor: Pick<RedcapEditor, 'replace' | 'resources'>,
  opened: OpenedFile,
): Promise<void> {
  const undo = await editor.resources.adopt(
    opened.assets.flatMap(({ id, data }) =>
      data instanceof Blob ? [{ id, data }] : [],
    ),
  );
  try {
    await editor.replace(opened.protocol);
  } catch (error) {
    undo();
    throw error;
  }
}
