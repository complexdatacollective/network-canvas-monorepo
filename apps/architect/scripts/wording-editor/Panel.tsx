import { useState, type KeyboardEvent } from 'react';

import type {
  WordingMessage,
  WordingSaveRequest,
  WordingSaveResponse,
} from './protocol';

export type PanelChoice = Readonly<{ kind: string; message: WordingMessage }>;

type PanelProps = Readonly<{
  choices: readonly PanelChoice[];
  save: (request: WordingSaveRequest) => Promise<WordingSaveResponse>;
  open: (message: WordingMessage) => void;
  onSaved: (files: readonly string[]) => void;
  onClose: () => void;
}>;

const fileName = (message: WordingMessage) =>
  `${message.file.split('/').at(-1)}:${message.line}`;

const Editor = ({
  message,
  save,
  open,
  onSaved,
  onClose,
}: Omit<PanelProps, 'choices'> & Readonly<{ message: WordingMessage }>) => {
  const [english, setEnglish] = useState(message.defaultMessage);
  const [british, setBritish] = useState(message.british ?? '');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const englishChanged = english !== message.defaultMessage;
  const britishChanged =
    message.british !== undefined && british !== message.british;
  const changed = englishChanged || britishChanged;

  const submit = async () => {
    if (!changed || saving) return;
    setSaving(true);
    setError(undefined);
    const requests: WordingSaveRequest[] = [];
    if (englishChanged) {
      requests.push({
        id: message.id,
        language: 'en',
        previous: message.defaultMessage,
        wording: english,
      });
    }
    if (britishChanged) {
      requests.push({
        id: message.id,
        language: 'en-GB',
        previous: message.british ?? '',
        wording: british,
      });
    }
    const files: string[] = [];
    try {
      for (const request of requests) {
        const response = await save(request);
        if (!response.ok) throw new Error(response.error);
        files.push(response.file);
      }
      onSaved(files);
    } catch (reason) {
      const saved = files.length > 0 ? `Saved ${files.join(', ')}, but: ` : '';
      setError(
        `${saved}${reason instanceof Error ? reason.message : String(reason)}`,
      );
      setSaving(false);
    }
  };

  const saveOnShortcut = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p data-part="where">
        <span>
          <code>{message.file}</code>, line {message.line}
          <br />
          <code>{message.id}</code>
        </span>
        <button type="button" onClick={() => open(message)}>
          Open in VS Code
        </button>
      </p>
      <label>
        {message.british === undefined ? 'Wording' : 'Wording (English)'}
        <textarea
          dir="ltr"
          lang="en"
          autoFocus
          onFocus={({ currentTarget }) =>
            currentTarget.setSelectionRange(english.length, english.length)
          }
          rows={Math.min(12, Math.ceil(english.length / 60) + 1)}
          value={english}
          onChange={(event) => setEnglish(event.target.value)}
          onKeyDown={saveOnShortcut}
        />
      </label>
      {message.british !== undefined && (
        <label>
          Wording (British English). Saving this reloads the page.
          <textarea
            dir="ltr"
            lang="en"
            rows={Math.min(12, Math.ceil(british.length / 60) + 1)}
            value={british}
            onChange={(event) => setBritish(event.target.value)}
            onKeyDown={saveOnShortcut}
          />
        </label>
      )}
      <p data-part="note">{message.description}</p>
      {error !== undefined && (
        <p data-part="error" role="alert">
          {error}
        </p>
      )}
      <p data-part="actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" data-part="primary" disabled={!changed || saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </p>
    </form>
  );
};

export const Panel = ({ choices, ...props }: PanelProps) => {
  const [chosen, setChosen] = useState(choices[0]?.message.id);
  const choice = choices.find(({ message }) => message.id === chosen);
  return (
    <main>
      <h1>Edit wording</h1>
      {choices.length > 1 && (
        <fieldset>
          <legend>
            More than one message matches. The likeliest is first.
          </legend>
          {choices.map(({ kind, message }) => (
            <label key={message.id} data-part="choice">
              <input
                type="radio"
                name="message"
                checked={message.id === chosen}
                onChange={() => setChosen(message.id)}
              />
              <span>
                <strong>{message.defaultMessage}</strong>
                <br />
                {kind} · <code>{fileName(message)}</code>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {choice !== undefined && (
        <Editor key={choice.message.id} message={choice.message} {...props} />
      )}
    </main>
  );
};
