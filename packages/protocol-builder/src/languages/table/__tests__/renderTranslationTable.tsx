import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { type ContextType, useContext } from 'react';
import { expect, type Mock, vi } from 'vitest';

import { defineAppLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorPlace } from '../../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../../testing/renderWithEditorHost.tsx';
import TranslationTable from '../TranslationTable.tsx';

type TableForm = NonNullable<ContextType<typeof FormStoreContext>>;

export type RenderedTable = Readonly<{
  host: MemoryEditorHost;
  onSaved: Mock<() => void>;
  /** The table's form, which holds each edited cell's text. */
  form: () => TableForm;
  user: UserEvent;
}>;

/** English and Arabic, for a table drawn in an interface of either. */
const INTERFACE_LOCALES = defineAppLocales([
  { locale: 'en', label: 'English', direction: 'ltr' },
  { locale: 'ar', label: 'العربية', direction: 'rtl' },
]);

/**
 * Mounts the translation table over `protocol`, as the Languages page does: in
 * its own form. With `interfaceLocale`, the interface is in that language
 * (without its catalog, so its words stay English).
 */
export const renderTranslationTable = (
  protocol: CurrentProtocol,
  {
    interfaceLocale,
    host = createMemoryEditorHost({ protocol }),
    place,
  }: Readonly<{
    interfaceLocale?: 'en' | 'ar';
    host?: MemoryEditorHost;
    /** What a link to the table asks it to show. */
    place?: Omit<Extract<EditorPlace, { page: 'translations' }>, 'page'>;
  }> = {},
): RenderedTable => {
  if (place) host.links.navigate({ page: 'translations', ...place });
  const onSaved = vi.fn<() => void>();
  const forms: TableForm[] = [];
  const FormProbe = () => {
    const form = useContext(FormStoreContext);
    if (form && !forms.includes(form)) forms.push(form);
    return null;
  };
  const table = (
    <FormStoreProvider>
      <FormProbe />
      <TranslationTable onSaved={onSaved} onCancel={vi.fn()} />
    </FormStoreProvider>
  );
  renderWithEditorHost(
    interfaceLocale === undefined ? (
      table
    ) : (
      <AppI18nProvider
        locale={interfaceLocale}
        locales={INTERFACE_LOCALES}
        manageDocument={false}
      >
        {table}
      </AppI18nProvider>
    ),
    { host },
  );
  const form = () => {
    const [only] = forms;
    if (!only) throw new Error('No form');
    return only;
  };
  return { host, onSaved, form, user: userEvent.setup() };
};

type CellName = string | RegExp;

/** The cell named `name` before it has focus: the button that opens it. */
export const closedCell = (name: CellName) =>
  screen.getByRole('button', { name });

/** Waits for the cell named `name` to be closed, and gives back its opener. */
export const closedCellOnceLeft = (name: CellName) =>
  waitFor(() => closedCell(name));

/**
 * The editor of the cell named `name`, once focus has opened the cell and
 * reached the editor: every cell is shown as participants see it until it has
 * focus, then edited in place with the rich text editor.
 */
export const editorWithFocus = async (name: CellName) => {
  const editor = await screen.findByRole('textbox', { name });
  await waitFor(() => expect(editor).toHaveFocus());
  return editor;
};

/**
 * Opens the cell named `name` with a click, unless it is open already, and
 * gives back its editor once the editor has focus.
 */
export const openCell = async (user: RenderedTable['user'], name: CellName) => {
  if (screen.queryByRole('textbox', { name }) === null) {
    await user.click(closedCell(name));
  }
  return editorWithFocus(name);
};

/** The table cell that `inCell` is in. */
export const tableCellOf = (inCell: HTMLElement) => {
  const td = inCell.closest('td');
  if (td === null) throw new Error('Not in a cell.');
  return td;
};

/**
 * The toolbar of the cell that `inCell` is in, which only an open cell
 * draws.
 */
export const cellToolbar = (inCell: HTMLElement) =>
  within(tableCellOf(inCell)).getByRole('toolbar');

/**
 * The Undo or Redo button in the toolbar of the open cell `inCell` is in.
 * Only the toolbar of a text of several lines has them: a text of one line is
 * taken back with the keys (`pressUndo`).
 */
export const historyButton = (inCell: HTMLElement, name: 'Undo' | 'Redo') =>
  within(cellToolbar(inCell)).getByRole('button', { name });

/** Presses the Undo keys with the keyboard in `editor`. */
export const pressUndo = async (
  user: RenderedTable['user'],
  editor: HTMLElement,
) => {
  act(() => editor.focus());
  await user.keyboard('{Control>}z{/Control}');
};

/** Presses the Redo keys with the keyboard in `editor`. */
export const pressRedo = async (
  user: RenderedTable['user'],
  editor: HTMLElement,
) => {
  act(() => editor.focus());
  await user.keyboard('{Control>}y{/Control}');
};

/**
 * Opens the Insert menu of the open cell `inCell` is in, and chooses the item
 * that `name` matches.
 */
export const chooseFromInsertMenu = async (
  user: RenderedTable['user'],
  inCell: HTMLElement,
  name: RegExp,
) => {
  await user.click(
    within(cellToolbar(inCell)).getByRole('button', { name: 'Insert' }),
  );
  await user.click(await screen.findByRole('menuitem', { name }));
};

/**
 * Presses `pill`, as a pointer does: the editor reads what is under the
 * pointer, which jsdom cannot place.
 */
export const clickPill = async (
  user: RenderedTable['user'],
  pill: HTMLElement,
) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

/**
 * Opens the settings of the conditional text in the open cell whose editor is
 * `editor`, and gives them back.
 */
export const openConditionalText = async (
  user: RenderedTable['user'],
  editor: HTMLElement,
) => {
  const pill = editor.querySelector<HTMLElement>(
    '[data-versions-element] [data-versions-pill]',
  );
  if (pill === null) throw new Error('The editor shows no conditional text.');
  await user.click(pill);
  return screen.findByRole('group', { name: 'Conditional text settings' });
};

/** Whether the cell that `inCell` is in is marked as not saved yet. */
export const isMarkedUnsaved = (inCell: HTMLElement) =>
  tableCellOf(inCell).querySelector('[data-unsaved-mark]') !== null;

/** Opens the Attribute list from the Insert menu of the open cell's editor. */
export const insertAttribute = async (user: UserEvent) => {
  await user.click(screen.getByRole('button', { name: 'Insert' }));
  await user.click(await screen.findByRole('menuitem', { name: /^Attribute/ }));
};
