import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The questions, and where focus goes after them, are part of these tests.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

import { Toast } from '@base-ui/react/toast';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import ProjectActions from '~/components/ProjectNav/ProjectActions';
import { changeProtocol } from '~/ducks/modules/__tests__/changeProtocol';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { nestedDrafts } from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';
import {
  templateTypeId,
  templateVariableId,
} from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';
import { codebookView } from '~/utils/codebookView';

import CodebookPage from '../CodebookPage';

/**
 * The page with the toolbar that Undo and Redo are in, over the protocol's own
 * history.
 */

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
const VENUE = templateTypeId(developmentProtocol, 'node', 'venue');
const SPARE_PERSON = testId('spare/person');
const SPARE_VENUE = testId('spare/venue');
const CONTACT_FREQ = templateVariableId(
  developmentProtocol,
  { entity: 'node', typeName: 'person' },
  'contactFreq',
);

const renderPage = (prepare?: (protocol: CurrentProtocol) => void) => {
  const protocol = structuredClone(developmentProtocol);
  prepare?.(protocol);
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setProtocolLockState('owned'));
  render(
    <StrictMode>
      <Provider store={store}>
        <DialogProvider>
          <ArchitectEditorHostProvider>
            <Toast.Provider>
              <ActionToolbarProvider>
                <ProjectActions />
              </ActionToolbarProvider>
            </Toast.Provider>
            <CodebookPage />
          </ArchitectEditorHostProvider>
        </DialogProvider>
      </Provider>
    </StrictMode>,
  );
  return { store, user: userEvent.setup() };
};
type Page = ReturnType<typeof renderPage>;

const button = (name: string) => screen.getByRole('button', { name });
const row = (name: string) => button(`Edit attribute ${name}`);
const queryRow = (name: string) =>
  screen.queryByRole('button', { name: `Edit attribute ${name}` });
const nameField = () => screen.getByRole('textbox', { name: 'Attribute name' });
const queryNameField = () =>
  screen.queryByRole('textbox', { name: 'Attribute name' });
const search = () =>
  screen.getByRole('searchbox', { name: 'Search the codebook' });
const storedName = ({ store }: Page, id = CONTACT_FREQ) =>
  getProtocol(store.getState())?.codebook.node?.[PERSON]?.variables?.[id]?.name;
const question = (name: string) => screen.findByRole('dialog', { name });

const rename = async ({ user }: Page, from: string, to: string) => {
  await user.click(row(from));
  await user.clear(nameField());
  await user.type(nameField(), to);
  await user.click(button('Save changes'));
  await waitFor(() => expect(queryNameField()).not.toBeInTheDocument());
};

const createAttribute = ({ store }: Page, name: string) => {
  const id = testId(name);
  const codebook = getProtocol(store.getState())?.codebook;
  const person = codebook?.node?.[PERSON];
  if (person === undefined) throw new Error('The protocol has no person type');
  const variables = {
    ...person.variables,
    [id]: { name, type: 'text' as const, component: 'Text' as const },
  };
  act(() =>
    changeProtocol(store, {
      codebook: {
        ...codebook,
        node: { ...codebook?.node, [PERSON]: { ...person, variables } },
      },
    }),
  );
  return id;
};

const querySection = (name: string) =>
  screen.queryByRole('heading', { level: 2, name });

beforeEach(() => {
  window.history.replaceState({}, '', '/protocol/codebook');
  codebookView.clear();
});
afterEach(() => window.history.replaceState({}, '', '/'));

describe('the page over the open protocol', () => {
  it('links to a stage at its own address', async () => {
    const { user } = renderPage();
    await user.click(
      within(
        screen
          .getByRole('heading', { level: 2, name: 'person' })
          .closest('tbody') ?? document.body,
      ).getByRole('button', { name: 'used in 18 stages' }),
    );
    const narrative = developmentProtocol.stages.find(
      ({ label }) => label === 'Narrative',
    );
    expect(
      within(await question('Used in')).getByRole('link', {
        name: 'Narrative',
      }),
    ).toHaveAttribute('href', `/protocol/stage/${narrative?.id}`);
  });

  it('counts an open row among the editors that a guard asks about', async () => {
    const { user } = renderPage();
    expect(nestedDrafts.hasOpen()).toBe(false);
    await user.click(row('contactFreq'));
    expect(nestedDrafts.hasOpen()).toBe(true);

    await user.click(button('Cancel'));
    await waitFor(() => expect(nestedDrafts.hasOpen()).toBe(false));
  });
});

describe('undo and redo on the Codebook page', () => {
  it('ask before they discard the changes of an open row', async () => {
    const page = renderPage();
    const { user } = page;
    const id = createAttribute(page, 'just_made');
    await user.click(row('just_made'));
    await user.type(nameField(), '_2');

    await user.click(button('Undo'));
    await user.click(
      within(await question('Unsaved Changes')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(nameField()).toHaveValue('just_made_2');
    expect(storedName(page, id)).toBe('just_made');

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await user.click(button('Undo'));
    await user.click(
      within(await question('Unsaved Changes')).getByRole('button', {
        name: 'Close Without Saving',
      }),
    );
    await waitFor(() => expect(storedName(page, id)).toBeUndefined());
    expect(queryNameField()).not.toBeInTheDocument();
    expect(queryRow('just_made')).not.toBeInTheDocument();
  });

  it('close a row that has to give up its changes, even where its attribute stays', async () => {
    const page = renderPage();
    const { user } = page;
    await rename(page, 'contactFreq', 'how_often');
    await user.click(row('how_often'));
    await user.type(nameField(), '_2');

    await user.click(button('Undo'));
    await user.click(
      within(await question('Unsaved Changes')).getByRole('button', {
        name: 'Close Without Saving',
      }),
    );

    await waitFor(() => expect(row('contactFreq')).toBeInTheDocument());
    expect(queryNameField()).not.toBeInTheDocument();
  });

  it('do not open a row again when its attribute comes back', async () => {
    const page = renderPage();
    const { user } = page;
    const id = createAttribute(page, 'just_made');
    await user.click(row('just_made'));

    await user.click(button('Undo'));
    await waitFor(() => expect(queryRow('just_made')).not.toBeInTheDocument());
    await user.click(button('Redo'));

    await waitFor(() => expect(storedName(page, id)).toBe('just_made'));
    expect(row('just_made')).toHaveAttribute('aria-expanded', 'false');
    expect(queryNameField()).not.toBeInTheDocument();
  });

  it('give an open row without changes the values that the attribute has again', async () => {
    const page = renderPage();
    const { user, store } = page;
    const id = createAttribute(page, 'just_made');
    await rename(page, 'just_made', 'renamed');
    await user.click(row('renamed'));
    expect(nameField()).toHaveValue('renamed');

    await user.click(button('Undo'));

    await waitFor(() => expect(nameField()).toHaveValue('just_made'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Nothing of what was undone comes back with the next change.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Attribute type' }),
      'Number',
    );
    await user.click(button('Save changes'));
    await waitFor(() => expect(queryNameField()).not.toBeInTheDocument());
    expect(
      getProtocol(store.getState())?.codebook.node?.[PERSON]?.variables?.[id],
    ).toMatchObject({ name: 'just_made', type: 'number' });
  });

  it('ask nothing of a row whose change was taken back by hand', async () => {
    const page = renderPage();
    const { user } = page;
    await rename(page, 'contactFreq', 'how_often');
    await user.click(row('how_often'));
    await user.type(nameField(), 'x{Backspace}');

    await user.click(button('Cancel'));

    await waitFor(() => expect(queryNameField()).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('another tab that takes the protocol', () => {
  it('leaves an open row what was typed, and nothing else to edit', async () => {
    const page = renderPage();
    const { user, store } = page;
    await user.click(row('contactFreq'));
    await user.type(nameField(), '_2');

    // The mode in which the page is not read-only, because an editor is open.
    act(() => void store.dispatch(setProtocolLockState('open-elsewhere')));

    expect(nameField()).toHaveValue('contactFreq_2');
    for (const name of [
      'Create node type',
      'Add layout',
      'Edit type person',
      'Delete type person',
    ]) {
      expect(button(name), name).toHaveAttribute('aria-disabled', 'true');
    }
    for (const add of screen.getAllByRole('button', {
      name: 'Add attribute',
    })) {
      expect(add).toHaveAttribute('aria-disabled', 'true');
    }

    await user.click(button('Save changes'));
    expect(await screen.findByText('Attribute not saved')).toBeInTheDocument();
    expect(nameField()).toHaveValue('contactFreq_2');
    expect(storedName(page)).toBe('contactFreq');

    act(() => void store.dispatch(setProtocolLockState('owned')));
    await user.click(button('Save changes'));
    await waitFor(() => expect(storedName(page)).toBe('contactFreq_2'));
  });
});

describe('what the filters list after a change', () => {
  it('is still the attribute that was just saved, until they change', async () => {
    const page = renderPage();
    const { user } = page;
    await user.type(search(), 'contactFreq');

    await rename(page, 'contactFreq', 'how_often');

    expect(row('how_often')).toHaveFocus();
    await user.type(search(), 'x');
    expect(queryRow('how_often')).not.toBeInTheDocument();
  });

  it('is without a section whose last attribute was deleted, and focus stays on the page', async () => {
    const page = renderPage(({ codebook }) => {
      for (const [type, id, name] of [
        [PERSON, SPARE_PERSON, 'spare_person'],
        [VENUE, SPARE_VENUE, 'spare_venue'],
      ] as const) {
        const definition = codebook.node?.[type];
        if (definition === undefined) throw new Error('No such type.');
        definition.variables = {
          ...definition.variables,
          [id]: { name, type: 'text', component: 'Text' },
        };
      }
    });
    const { user } = page;
    const deleteAttribute = async (name: string) => {
      await user.click(row(name));
      await user.click(button('Delete attribute'));
      await user.click(
        within(await question('Delete attribute')).getByRole('button', {
          name: 'Delete attribute',
        }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    };
    await user.click(
      screen.getByRole('checkbox', { name: 'Show unused only' }),
    );
    await user.type(search(), 'spare_');

    await deleteAttribute('spare_person');
    expect(querySection('person')).not.toBeInTheDocument();
    await waitFor(() => expect(button('venue')).toHaveFocus());

    await deleteAttribute('spare_venue');
    expect(querySection('venue')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Codebook' }),
      ).toHaveFocus(),
    );
  });
});
