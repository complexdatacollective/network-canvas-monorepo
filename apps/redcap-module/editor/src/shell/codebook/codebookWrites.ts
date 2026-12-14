import { Predicate, Redacted } from 'effect';

import type { CodebookSubject } from '@codaco/studio-sync/section-references';

import type { RedcapEditor } from '../../host/client.ts';
import { codebookSectionId } from '../../host/protocolStore.ts';

export type WriteOutcome = string | undefined;

const RELOAD = 'Reload this page and try again.';

function refusal(error: unknown, inUse: string): string {
  if (!Predicate.isObject(error) || !('_tag' in error))
    return `The change could not be saved. ${RELOAD}`;
  switch (error._tag) {
    case 'ReferencesRemain':
      return inUse;
    case 'SectionsLocked':
    case 'NotLockHolder':
      return 'The protocol was saved in another window. Reload this page to go on editing it.';
    case 'SectionNotFound':
      return `It is no longer in the protocol. ${RELOAD}`;
    case 'InvalidShape': {
      const issues = 'issues' in error ? error.issues : undefined;
      const first = Array.isArray(issues) ? issues[0] : undefined;
      return Predicate.isObject(first) && typeof first.message === 'string'
        ? first.message
        : `REDCap cannot store the change. ${RELOAD}`;
    }
    default:
      return `The change could not be saved. ${RELOAD}`;
  }
}

export async function deleteVariable(
  { adapter, protocolId }: RedcapEditor,
  subject: CodebookSubject,
  variableId: string,
): Promise<WriteOutcome> {
  try {
    await adapter.rpcCall('RefactorDeleteVariable', {
      protocolId,
      subject,
      variableId,
    });
    return undefined;
  } catch (error) {
    return refusal(
      error,
      'The variable cannot be deleted, because other parts of the protocol use it.',
    );
  }
}

export async function deleteEntityType(
  { adapter, protocolId }: RedcapEditor,
  entity: 'node' | 'edge',
  typeId: string,
): Promise<WriteOutcome> {
  try {
    await adapter.rpcCall('RefactorDeleteEntityType', {
      protocolId,
      entity,
      typeId,
    });
    return undefined;
  } catch (error) {
    return refusal(
      error,
      'The type cannot be deleted, because other parts of the protocol use it.',
    );
  }
}

// The codebook section is locked only for this write, so a stage that writes it is never refused.
export async function renameVariable(
  { adapter, protocolId }: RedcapEditor,
  subject: CodebookSubject,
  variableId: string,
  name: string,
  requestId: string,
): Promise<WriteOutcome> {
  const section = codebookSectionId(subject);
  try {
    const lock = await adapter.rpcCall('AcquireLock', {
      protocolId,
      sectionId: section,
    });
    if (lock.lock !== 'held')
      return 'The protocol was saved in another window. Reload this page to go on editing it.';
    const document = Redacted.value(lock.document);
    const variables: Record<string, unknown> = Predicate.isObject(
      document.variables,
    )
      ? Object.fromEntries(Object.entries(document.variables))
      : {};
    const variable = variables[variableId];
    if (!Predicate.isObject(variable))
      return `It is no longer in the protocol. ${RELOAD}`;
    await adapter.rpcCall('Submit', {
      protocolId,
      sectionId: section,
      requestId,
      document: Redacted.make({
        ...document,
        variables: { ...variables, [variableId]: { ...variable, name } },
      }),
      revision: lock.revision,
    });
    return undefined;
  } catch (error) {
    return refusal(error, `The variable could not be renamed. ${RELOAD}`);
  } finally {
    await adapter
      .rpcCall('ReleaseLock', { protocolId, sectionId: section })
      .catch(() => undefined);
  }
}
