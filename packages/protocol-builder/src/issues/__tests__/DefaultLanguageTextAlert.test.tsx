import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { interfaceTextShownBy } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';

import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import DefaultLanguageTextAlert from '../DefaultLanguageTextAlert.tsx';
import { replaceProtocol } from './replaceProtocol.ts';

const END_STAGE_ID = ProtocolObjectIdSchema.parse(
  '7e5d4c3b-2a19-4f08-9e7d-6c5b4a392817',
);

const japanese = { defaultLocale: 'ja', locales: ['ja'] };

// The interview's shared words the protocol shows, written in Japanese as a
// researcher would write them: Network Canvas has no wording there.
const withJapaneseInterfaceText = <
  Protocol extends Parameters<typeof interfaceTextShownBy>[0],
>(
  protocol: Protocol,
) => {
  const interfaceText: Record<string, Record<string, { ja: string }>> = {};
  for (const { group, key } of interfaceTextShownBy(protocol)) {
    (interfaceText[group] ??= {})[key] = { ja: '日本語' };
  }
  return { ...protocol, interfaceText };
};

// As an editor creates a protocol in a language Network Canvas supplies no
// closing text for: the finish stage starts with none.
const newFinishStage = createDefaultFinishSessionStage({
  id: END_STAGE_ID,
  localization: japanese,
});

const newJapaneseProtocol = withJapaneseInterfaceText({
  name: 'Test protocol',
  schemaVersion: 9 as const,
  localization: japanese,
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [newFinishStage],
});

// Network Canvas has no built-in wording in Japanese, so the researcher writes
// the finish stage's button and messages too.
const builtInWording = {
  finishLabel: { ja: '終了' },
  finishConfirmation: { ja: 'インタビューを終了しますか?' },
  finishFailed: { ja: 'インタビューを終了できませんでした。' },
};

// Every text is written, and the protocol names the fallback language its
// default language needs.
const writtenFinishStage = {
  ...newFinishStage,
  content: { ja: '# 終わり\n\nご協力ありがとうございました。' },
  finishedContent: { ja: '# 終了しました' },
  ...builtInWording,
};

const written = {
  ...newJapaneseProtocol,
  localization: { ...japanese, fallbackLocale: 'en' },
  stages: [writtenFinishStage],
};

const renderAlert = (protocol: CurrentProtocol) => {
  const host = createMemoryEditorHost({ protocol });
  renderWithEditorHost(<DefaultLanguageTextAlert />, { host });
  return host;
};

const TITLE = 'This protocol can’t be downloaded yet';
const EDIT_LINK = { name: 'Edit the stage that ends the interview' };

describe('<DefaultLanguageTextAlert />', () => {
  it('explains that a new protocol without closing text cannot be downloaded', () => {
    renderAlert(newJapaneseProtocol);

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        /^A stage that ends the interview has no text for its closing screen or its finished screen in Japanese\. The protocol can’t be downloaded until/,
      ),
    ).toBeInTheDocument();
  });

  it('opens the finish stage editor from its link', () => {
    const host = renderAlert(newJapaneseProtocol);

    const link = screen.getByRole('link', EDIT_LINK);
    fireEvent.click(link);
    expect(host.places).toEqual([{ page: 'stage', stageId: END_STAGE_ID }]);
  });

  it('renders nothing once the closing and finished text are written', () => {
    renderAlert(written);

    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', EDIT_LINK)).not.toBeInTheDocument();
  });

  it('appears when a researcher clears the text later, naming only what is missing', async () => {
    const host = renderAlert(written);
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();

    await act(() =>
      replaceProtocol(host, {
        ...written,
        stages: [{ ...writtenFinishStage, content: {} }],
      }),
    );

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        'A stage that ends the interview has no text for its closing screen in Japanese. The protocol can’t be downloaded until it’s added.',
      ),
    ).toBeInTheDocument();
  });

  it('asks an automatic finish stage only for its finished text', () => {
    renderAlert({
      ...newJapaneseProtocol,
      stages: [{ ...newFinishStage, mode: 'automatic' }],
    });

    expect(
      screen.getByText(
        'A stage that ends the interview has no text for its finished screen in Japanese. The protocol can’t be downloaded until it’s added.',
      ),
    ).toBeInTheDocument();
  });

  it('renders nothing for an automatic finish stage with its finished text', () => {
    renderAlert({
      ...newJapaneseProtocol,
      localization: written.localization,
      stages: [
        {
          ...newFinishStage,
          mode: 'automatic',
          finishedContent: { ja: '# 終了しました' },
          ...builtInWording,
        },
      ],
    });

    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it('then explains that the built-in wording has none in the default language, and links to it', () => {
    const host = renderAlert({
      ...written,
      stages: [{ ...writtenFinishStage, finishLabel: {} }],
    });

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Network Canvas has no built-in wording, such as button labels and messages, in Japanese. Translate it into Japanese, or make a language that has built-in wording the default. The protocol can’t be downloaded until then.',
      ),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', {
      name: 'Show the wording to translate',
    });
    fireEvent.click(link);
    expect(host.places).toEqual([
      { page: 'translations', missing: { kind: 'language', locale: 'ja' } },
    ]);
  });

  it('then asks for a fallback language once the text is written, and links to the Languages page', () => {
    const host = renderAlert({ ...written, localization: japanese });

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Network Canvas has no built-in wording in Japanese, so this protocol needs a fallback language. When an update adds text to the interview, participants see that text in the fallback language. Choose one on the Languages page. The protocol can’t be downloaded until then.',
      ),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', {
      name: 'Choose a fallback language',
    });
    fireEvent.click(link);
    expect(host.places).toEqual([{ page: 'languages' }]);
  });

  it('reports missing text before the missing fallback language', () => {
    renderAlert(newJapaneseProtocol);

    expect(screen.getByRole('link', EDIT_LINK)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Choose a fallback language' }),
    ).not.toBeInTheDocument();
  });

  it('counts only the default language', () => {
    renderAlert({
      ...written,
      localization: { defaultLocale: 'ja', locales: ['ja', 'en'] },
      stages: [
        {
          ...writtenFinishStage,
          content: {
            en: '# All done\n\nThank you.',
            ja: '# 終わり\n\nありがとう。',
          },
          finishedContent: { en: 'This interview is finished.' },
        },
      ],
    });

    expect(
      screen.getByText(
        'A stage that ends the interview has no text for its finished screen in Japanese. The protocol can’t be downloaded until it’s added.',
      ),
    ).toBeInTheDocument();
  });
});
