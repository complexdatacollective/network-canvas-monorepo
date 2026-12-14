import { useMemo, useSyncExternalStore } from 'react';

import type { ProtocolSections } from '@codaco/protocol-builder/state/protocolContext';

import { mappableProtocol } from '../../host/redcapRules.ts';
import {
  codebookFieldNames,
  type CodebookFieldNames,
} from '../../redcap/codebookFields.ts';
import { useRedcapEditor, useRedcapProject } from '../editorContext.ts';

// Read through the project's subscription: a save replaces the names, and a plain call would be memoised.
export function useCodebookFieldNames(
  sections: ProtocolSections,
): CodebookFieldNames | undefined {
  const { project } = useRedcapEditor();
  const { host } = useRedcapProject();
  const names = useSyncExternalStore(
    project.subscribe,
    () => project.saved().names,
  );
  const projectFields = useSyncExternalStore(
    project.subscribe,
    () => project.saved().projectFields,
  );
  return useMemo(() => {
    try {
      return codebookFieldNames(mappableProtocol(sections), {
        hostInstrument: host,
        names,
        projectFields,
      });
    } catch {
      return undefined;
    }
  }, [sections, names, projectFields, host]);
}
