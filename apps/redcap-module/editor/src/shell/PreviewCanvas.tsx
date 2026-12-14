import { useId, useState, useSyncExternalStore } from 'react';

import { Alert } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { Label } from '@codaco/fresco-ui/Label';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useStageIndex } from '@codaco/protocol-builder/state/hooks';
import { useProtocolReading } from '@codaco/protocol-builder/state/protocolContext';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';

import { useRedcapEditor } from './editorContext.ts';
import { launchPreview } from './launchPreview.ts';
import { stageLabel } from './stageLabel.ts';
import { useProtocolValidation } from './useProtocolValidation.ts';

type Outcome = 'opened' | 'blocked' | '';

function useRememberedSwitch(
  key: string,
  initial: boolean,
): [boolean, (next: boolean) => void] {
  const storageKey = `nc-redcap-editor:${key}`;
  const [value, setValue] = useState(() => {
    const stored = sessionStorage.getItem(storageKey);
    return stored === null ? initial : stored === 'true';
  });
  const set = (next: boolean) => {
    sessionStorage.setItem(storageKey, String(next));
    setValue(next);
  };
  return [value, set];
}

function ToggleOption({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}>) {
  const labelId = useId();
  return (
    <div className="flex items-center gap-3">
      <ToggleField
        aria-labelledby={labelId}
        value={value}
        onChange={(checked) => onChange(!!checked)}
      />
      <span id={labelId}>{label}</span>
    </div>
  );
}

export default function PreviewCanvas() {
  const editor = useRedcapEditor();
  const reading = useProtocolReading();
  const stages = useStageIndex();
  const validation = useProtocolValidation(reading);
  const selectId = useId();
  const [chosen, setChosen] = useState('');
  const [outcome, setOutcome] = useState<Outcome>('');
  const [exampleData, setExampleData] = useRememberedSwitch(
    'previewUseSyntheticData',
    true,
  );
  const [respectSkipLogic, setRespectSkipLogic] = useRememberedSwitch(
    'previewRespectSkipLogic',
    false,
  );
  const names = useSyncExternalStore(
    editor.project.subscribe,
    () => editor.project.saved().names,
  );

  const startStageId = stages.some((stage) => stage.id === chosen)
    ? chosen
    : (stages[0]?.id ?? '');
  const ready = reading.status === 'read' && validation.status === 'valid';

  const open = (startStep: number | undefined) => {
    if (!ready || reading.status !== 'read') return;
    setOutcome(
      launchPreview({
        protocol: assembleProtocolSections(reading.sections),
        protocolId: editor.protocolId,
        names,
        resources: editor.resources,
        options: { startStep, exampleData, respectSkipLogic },
      }),
    );
  };

  return (
    <>
      <Heading level="h2" tabIndex={-1} data-canvas-heading="">
        Preview
      </Heading>
      <Paragraph>
        Try the interview as a participant sees it, in a new tab. The preview
        uses the protocol as it is in this editor, including changes that are
        not published yet. Nothing that you enter in the preview is saved, and
        no REDCap record is created or changed.
      </Paragraph>
      {validation.status === 'invalid' && (
        <Alert variant="info">
          The protocol has problems, so it cannot be previewed. Fix the problems
          listed beside the editor, then preview it.
        </Alert>
      )}
      {validation.status === 'pending' && (
        <Paragraph>Checking the protocol…</Paragraph>
      )}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <ToggleOption
            label="Start preview with example data"
            value={exampleData}
            onChange={setExampleData}
          />
          <ToggleOption
            label="Respect skip logic"
            value={respectSkipLogic}
            onChange={setRespectSkipLogic}
          />
        </div>
        <div>
          <Button
            color="primary"
            aria-disabled={!ready}
            data-nc="preview-start"
            onClick={() => open(undefined)}
          >
            Preview from the start
          </Button>
        </div>
        {stages.length > 0 && (
          <div className="flex flex-col gap-2">
            <Label htmlFor={selectId}>Stage to start at</Label>
            <div className="flex flex-wrap items-center gap-3">
              <NativeSelectField
                id={selectId}
                className="w-auto max-w-full"
                options={stages.map((stage, index) => ({
                  value: stage.id,
                  label: `${index + 1}. ${stageLabel(stage, index)}`,
                }))}
                value={startStageId}
                onChange={(next) => setChosen(String(next))}
              />
              <Button
                aria-disabled={!ready}
                data-nc="preview-stage"
                onClick={() =>
                  open(stages.findIndex((stage) => stage.id === startStageId))
                }
              >
                Preview from this stage
              </Button>
            </div>
          </div>
        )}
        <div role="status">
          {outcome === 'opened' && (
            <Paragraph>The preview opened in a new tab.</Paragraph>
          )}
        </div>
        {outcome === 'blocked' && (
          <Alert variant="destructive">
            The browser did not open the preview tab. Allow pop-ups for this
            REDCap site, then try again.
          </Alert>
        )}
      </div>
    </>
  );
}
