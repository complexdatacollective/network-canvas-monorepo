import { useEffect } from 'react';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { PortalContainerProvider } from '@codaco/fresco-ui/PortalContainer';
import { LanguageNamingProvider } from '@codaco/protocol-builder/localization/LanguageNaming';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';

import type { RedcapEditor } from '../host/client.ts';
import { languageName } from '../translations/languageNaming.ts';
import { RedcapEditorContext } from './editorContext.ts';
import Workspace from './Workspace.tsx';

const POLL_MS = 4000;

function useStatusPoll(editor: RedcapEditor) {
  useEffect(() => {
    const poll = () => void editor.project.poll();
    const timer = setInterval(poll, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [editor]);
}

export default function App({ editor }: Readonly<{ editor: RedcapEditor }>) {
  useStatusPoll(editor);
  return (
    <AnimationProvider>
      <PortalContainerProvider>
        <DialogProvider>
          <LanguageNamingProvider name={languageName}>
            <RedcapEditorContext value={editor}>
              <ProtocolBuilder
                adapter={editor.adapter}
                protocolId={editor.protocolId}
              >
                <Workspace />
              </ProtocolBuilder>
            </RedcapEditorContext>
          </LanguageNamingProvider>
        </DialogProvider>
      </PortalContainerProvider>
    </AnimationProvider>
  );
}
