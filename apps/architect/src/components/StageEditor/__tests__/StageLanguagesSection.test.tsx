import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it } from 'vitest';

import { withSuppliedWording } from '@codaco/interview/supplied-wording';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import type { StageEditTarget } from '@codaco/protocol-builder/stageEdit';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import { loadWalkthrough } from '@codaco/protocol-builder/walkthrough/parseWalkthrough';
import {
  type CurrentProtocol,
  createProtocolObjectId,
  ProtocolObjectIdSchema,
  validateProtocol,
} from '@codaco/protocol-validation';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import type { ArchitectStore } from '~/protocolBuilder/architectStore';
import { openStage } from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';

import { architectStageEditors } from '../architectStageEditors';
import StageEditorChrome, { StageEditorHeader } from '../StageEditorChrome';

/**
 * The language chooser's editor in Architect, over this tab's own store, as
 * the stage editor route mounts it. Every language change here is a change to
 * the whole protocol, made while a stage of it is open and possibly unsaved.
 */
const PROTOCOL_ID = 'library-row-1';
const STAGE_ID = ProtocolObjectIdSchema.parse(
  '6a0e4f8c-2b1d-4e7a-9c3f-5d8b1a2e4c60',
);
const FORM_ID = 'language-chooser-form';

const LABEL = 'Choose a language';

// German has no translations, so its row is marked as missing them.
const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr', 'de'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: STAGE_ID,
      type: 'LanguageChooser',
      label: LABEL,
      // Network Canvas's heading in each language, which a stage need not
      // hold: it is stored without it as soon as it is loaded.
      title: {
        en: 'Choose a language',
        fr: 'Choisissez une langue',
        de: 'Wählen Sie eine Sprache aus',
      },
    },
    {
      id: createProtocolObjectId(),
      type: 'FinishSession',
      label: 'Finish',
      mode: 'confirmation',
      content: {
        en: '# All done\n\nThank you.',
        fr: '# Terminé\n\nMerci.',
      },
      finishedContent: {
        en: 'This interview is finished.',
        fr: 'Cet entretien est terminé.',
      },
      finishLabel: { en: 'Finish', fr: 'Terminer' },
      finishConfirmation: {
        en: 'Finish this interview?',
        fr: 'Terminer l’entretien ?',
      },
      finishFailed: {
        en: 'The interview could not be finished.',
        fr: 'L’entretien n’a pas pu être terminé.',
      },
      outcome: 'completed',
    },
  ],
};

const savedTarget: StageEditTarget = {
  sectionId: sectionId({ kind: 'stage', stageId: STAGE_ID }),
};

const chrome = ({
  formId,
  readOnly,
  sections,
  problems,
  check,
  elsewhere,
  history,
}: StageEditorActionContext) => (
  <StageEditorChrome
    formId={formId}
    readOnly={readOnly}
    sections={sections}
    problems={problems}
    check={check}
    elsewhere={elsewhere}
    history={history}
    outlineHost={null}
    onCancel={() => undefined}
  />
);

const headerFor = (stageId: string | null) => () => (
  <StageEditorHeader stageId={stageId} />
);

/** The editor on the saved language chooser, or on `target` when given. */
function Editor({
  target = savedTarget,
}: Readonly<{ target?: StageEditTarget }>) {
  const { adapter } = useEditorHost();
  const stageId = 'sectionId' in target ? STAGE_ID : null;
  const header = useMemo(() => headerFor(stageId), [stageId]);
  return (
    <ProtocolBuilder adapter={adapter} protocolId={PROTOCOL_ID}>
      <StageEditor
        target={target}
        formId={FORM_ID}
        actions={chrome}
        header={header}
        registry={architectStageEditors}
      />
    </ProtocolBuilder>
  );
}

const mountEditor = async (
  opened: CurrentProtocol,
  target?: StageEditTarget,
) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(opened));
  render(
    <Provider store={store}>
      <Toast.Provider>
        <ActionToolbarProvider>
          <ArchitectEditorHostProvider>
            <Editor {...(target === undefined ? {} : { target })} />
          </ArchitectEditorHostProvider>
        </ActionToolbarProvider>
      </Toast.Provider>
    </Provider>,
  );
  const name = await screen.findByRole('textbox', { name: 'Stage name' });
  await waitFor(() => expect(name).not.toHaveAttribute('readonly'));
  return { store, name };
};

const openEditor = async (opened: CurrentProtocol = protocol) => {
  const { store, name } = await mountEditor(opened);
  const label = opened.stages.find((stage) => stage.id === STAGE_ID)?.label;
  await waitFor(() =>
    expect(openStage.getSnapshot().stage?.label).toEqual(label),
  );
  return { store, name };
};

const savedStage = (store: ArchitectStore) =>
  getProtocol(store.getState())?.stages.find((stage) => stage.id === STAGE_ID);

const rowOf = (language: string) => {
  const row = screen
    .getAllByRole('listitem')
    .find((item) => within(item).queryByText(language, { exact: true }));
  if (!row) throw new Error(`No row for ${language}`);
  return row;
};

const removeButton = (language: string) =>
  within(rowOf(language)).getByRole('button', {
    name: `Remove ${language}`,
  });

const finishedEditing = () =>
  screen.queryByRole('button', { name: 'Finished Editing' });

describe('the language chooser’s languages in Architect', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  // The walkthrough points at sections by key, so the section Architect
  // renders in place of the package's must carry the key the walkthrough
  // names. (The other stage types are checked in walkthroughSections.test.tsx,
  // which mounts editors without Architect's store.)
  it('renders every section the Language Chooser walkthrough points at', async () => {
    await openEditor();
    const walkthrough = await loadWalkthrough('LanguageChooser');

    const rendered = new Set(
      [...document.querySelectorAll('[data-section-key]')].map((section) =>
        section.getAttribute('data-section-key'),
      ),
    );
    expect(
      (walkthrough?.steps ?? []).flatMap((step) =>
        step.section !== undefined && !rendered.has(step.section)
          ? [`"${step.title}" names section "${step.section}"`]
          : [],
      ),
    ).toEqual([]);
    expect(walkthrough?.steps.length).toBeGreaterThan(0);
  });

  it('lists the protocol’s languages with the Languages page’s actions and links', async () => {
    await openEditor();

    expect(
      screen.getByRole('heading', { name: 'Languages' }),
    ).toBeInTheDocument();
    for (const language of ['English', 'French', 'German']) {
      expect(removeButton(language)).toBeInTheDocument();
    }
    expect(removeButton('French')).not.toHaveAttribute('aria-disabled');
    expect(removeButton('English')).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('combobox', { name: 'Default language' }),
    ).toHaveDisplayValue('English');
    expect(
      screen.getByRole('button', { name: 'Add languages' }),
    ).toBeInTheDocument();
    expect(
      within(rowOf('German')).getByText('Missing translations'),
    ).toBeVisible();
    expect(
      within(rowOf('French')).queryByText('Missing translations'),
    ).not.toBeInTheDocument();
    // The translation table belongs to the Languages page.
    expect(
      screen.queryByRole('link', { name: 'Open translation table' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Edit .* translations$/ }),
    ).not.toBeInTheDocument();
    // The sections the package's own editor has, besides its list.
    expect(
      screen.getByRole('heading', { name: 'Customize built-in wording' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Heading' })).toHaveTextContent(
      /^Choose a language$/,
    );
    expect(
      screen.getByRole('heading', { name: 'Skip logic' }),
    ).toBeInTheDocument();
  });

  it('changes the default language without touching the open stage', async () => {
    const { store } = await openEditor();

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Default language' }),
      'French',
    );

    expect(getProtocol(store.getState())?.localization.defaultLocale).toBe(
      'fr',
    );
    expect(within(rowOf('French')).getByText('Default')).toBeVisible();
    expect(openStage.getSnapshot().stage?.label).toEqual(LABEL);
    expect(openStage.getSnapshot().dirty).toBe(false);
    expect(finishedEditing()).not.toBeInTheDocument();
  });

  it('leaves nothing to save after removing a language from an untouched stage', async () => {
    const { store } = await openEditor();

    await userEvent.click(removeButton('French'));

    await waitFor(() =>
      expect(getProtocol(store.getState())?.localization.locales).toEqual([
        'en',
        'de',
      ]),
    );
    expect(savedStage(store)?.label).toEqual(LABEL);
    await waitFor(() =>
      expect(openStage.getSnapshot().stage?.label).toEqual(LABEL),
    );
    await waitFor(() => expect(openStage.getSnapshot().dirty).toBe(false));
    expect(finishedEditing()).not.toBeInTheDocument();
  });

  it('keeps the stage’s other unsaved changes, without the removed language', async () => {
    const { store, name } = await openEditor();

    await userEvent.clear(name);
    await userEvent.type(name, 'Pick a language');
    await waitFor(() => expect(openStage.getSnapshot().dirty).toBe(true));

    await userEvent.click(removeButton('French'));

    await waitFor(() =>
      expect(openStage.getSnapshot().stage?.label).toEqual('Pick a language'),
    );
    expect(openStage.getSnapshot().dirty).toBe(true);
    expect(name).toHaveValue('Pick a language');
    expect(savedStage(store)?.label).toEqual(LABEL);
  });

  it('changes the language of a language’s text in the open stage too', async () => {
    const { store } = await openEditor();
    globalThis.__architectDialogMocks.openDialog.mockResolvedValueOnce({
      languages: ['es'],
    });

    await userEvent.click(
      within(rowOf('French')).getByRole('button', {
        name: 'Change French to a different language',
      }),
    );

    const changed = LABEL;
    await waitFor(() => expect(savedStage(store)?.label).toEqual(changed));
    await waitFor(() =>
      expect(openStage.getSnapshot().stage?.label).toEqual(changed),
    );
    await waitFor(() => expect(openStage.getSnapshot().dirty).toBe(false));
    // The heading is Network Canvas's, which neither the protocol nor the
    // stage as it would be saved holds, so the change leaves it unwritten.
    expect(savedStage(store)).not.toHaveProperty('title');
    expect(openStage.getSnapshot().stage).not.toHaveProperty('title');
    // The editor shows it in Spanish, as the interview does.
    expect(
      withSuppliedWording(getProtocol(store.getState()) as CurrentProtocol)
        .stages[0],
    ).toMatchObject({
      title: {
        en: 'Choose a language',
        es: 'Elige un idioma',
        de: 'Wählen Sie eine Sprache aus',
      },
    });
  });

  it('keeps the open stage’s unsaved, reworded heading as the only wording it holds, in a language added from it', async () => {
    const { store } = await openEditor();
    globalThis.__architectDialogMocks.openDialog.mockResolvedValueOnce({
      languages: ['es', 'ja'],
    });

    const heading = screen.getByRole('textbox', { name: 'Heading' });
    await userEvent.clear(heading);
    await userEvent.type(heading, 'Pick your language');
    await waitFor(() =>
      expect(openStage.getSnapshot().stage).toMatchObject({
        title: { en: 'Pick your language' },
      }),
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Add languages' }),
    );

    await waitFor(() =>
      expect(getProtocol(store.getState())?.localization.locales).toEqual([
        'en',
        'fr',
        'de',
        'es',
        'ja',
      ]),
    );
    // The stage as it would be saved holds only the researcher's wording:
    // Network Canvas's French, German and Spanish headings are shown beside
    // it, not held. Japanese, which Network Canvas has no wording in, gains
    // nothing either.
    await waitFor(() =>
      expect(
        (openStage.getSnapshot().stage as { title?: unknown } | undefined)
          ?.title,
      ).toEqual({ en: 'Pick your language' }),
    );
    expect(openStage.getSnapshot().dirty).toBe(true);
    expect(savedStage(store)).not.toHaveProperty('title');
  });

  it('saves a stage edited across a language’s removal as a valid protocol', async () => {
    const { store, name } = await openEditor();

    await userEvent.clear(name);
    await userEvent.type(name, 'Pick a language');
    await userEvent.click(removeButton('French'));
    await waitFor(() =>
      expect(openStage.getSnapshot().stage?.label).toEqual('Pick a language'),
    );

    const save = await screen.findByRole('button', {
      name: 'Finished Editing',
    });
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    await waitFor(() =>
      expect(savedStage(store)?.label).toEqual('Pick a language'),
    );
    const saved = getProtocol(store.getState());
    if (saved === null) throw new Error('The protocol was not saved.');
    const result = await validateProtocol(saved);
    expect(result.success).toBe(true);
  });

  it('lets a language go when a stage being created rewords Network Canvas’s heading only in it', async () => {
    // No language chooser yet: the one being created is not in the protocol,
    // so Network Canvas's English heading for it is known only from the open
    // stage.
    const { store } = await mountEditor(
      {
        ...protocol,
        localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
        stages: protocol.stages.filter((stage) => stage.id !== STAGE_ID),
      },
      {
        stageType: 'LanguageChooser',
        position: 0,
        fields: { title: { fr: 'Choisis ta langue' } },
      },
    );
    await waitFor(() =>
      expect(openStage.getSnapshot().stage).toMatchObject({
        title: { fr: 'Choisis ta langue' },
      }),
    );

    const remove = removeButton('French');
    expect(remove).not.toHaveAttribute('aria-disabled');
    await userEvent.click(remove);

    await waitFor(() =>
      expect(getProtocol(store.getState())?.localization.locales).toEqual([
        'en',
      ]),
    );
    // The heading reads as Network Canvas words it in English, which the
    // stage does not hold.
    await waitFor(() =>
      expect(openStage.getSnapshot().stage).not.toHaveProperty('title'),
    );
    expect(screen.getByRole('textbox', { name: 'Heading' })).toHaveTextContent(
      /^Choose a language$/,
    );
  });
});
