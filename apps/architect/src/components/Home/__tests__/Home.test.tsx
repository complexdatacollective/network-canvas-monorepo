import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Ref } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';
import type { useProtocolLibrary } from '~/hooks/useProtocolLibrary';
import type { StoredProtocolRow } from '~/utils/assetDB';
import type { LegacyStoredProtocolRow } from '~/utils/legacyProtocolLibrary';

vi.mock('~/components/AppUpdate/AppUpdatePill', () => ({
  default: () => null,
}));

// Feedback, the only control in the toolbar here, reports to analytics.
vi.mock('~/components/ProjectNav/FeedbackAction', async () => {
  const { defineToolbarChild } =
    await import('@codaco/fresco-ui/SegmentedToolbar');
  return {
    default: defineToolbarChild(
      (_props: { ref?: Ref<HTMLButtonElement> }) => null,
    ),
  };
});

const showProtocolOpenResultDialogMock = vi.hoisted(() => vi.fn());
vi.mock('~/components/protocolOpenDialogs', () => ({
  showProtocolOpenResultDialog: showProtocolOpenResultDialogMock,
}));

const dispatchMock = vi.hoisted(() => vi.fn());
vi.mock('~/ducks/hooks', () => ({
  useAppDispatch: () => dispatchMock,
}));

const actions = vi.hoisted(() => ({
  createNetcanvas: vi.fn(),
  deleteLibraryProtocol: vi.fn(),
  openBundledTemplate: vi.fn(),
  openLibraryProtocol: vi.fn(),
  openLocalNetcanvas: vi.fn(),
  planLegacyProtocolOpen: vi.fn(),
  upgradeLegacyProtocol: vi.fn(),
}));
vi.mock('~/ducks/modules/userActions/userActions', () => actions);

// The shared open flow asks the editor whether leaving needs confirming; Home
// is never in the editor, so the real store is not needed.
vi.mock('~/ducks/store', () => ({ store: { getState: () => ({}) } }));
vi.mock('~/hooks/useProtocolNavGuard', () => ({
  getLeavePersistence: () => 'no-protocol',
  isProtocolPath: (path: string) => path.startsWith('/protocol'),
  promptLeaveEditor: vi.fn(),
}));

// The files of a template and of the Sample Protocol, which are fetched.
const loadCatalogueAssetsMock = vi.hoisted(() => vi.fn());
vi.mock('~/templates/template-assets', () => ({
  loadCatalogueAssets: loadCatalogueAssetsMock,
}));

type Library = ReturnType<typeof useProtocolLibrary>;
/** The saved protocols, which a test can change while the page is open. */
const library = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  let state: Library | undefined;
  return {
    get: () => {
      if (!state) throw new Error('The library has not been set');
      return state;
    },
    set: (next: Library) => {
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});
vi.mock('~/hooks/useProtocolLibrary', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useProtocolLibrary: () =>
      useSyncExternalStore(library.subscribe, library.get),
  };
});

const bundledLegacyArchitect = vi.hoisted(() => ({
  current: null as { version: string; path: '/v8/' } | null,
}));
const goToLegacyArchitectMock = vi.hoisted(() => vi.fn());
vi.mock('~/utils/legacyArchitect', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/legacyArchitect')>()),
  getBundledLegacyArchitect: () => bundledLegacyArchitect.current,
  goToLegacyArchitect: goToLegacyArchitectMock,
}));
const getProtocolAssetCountMock = vi.hoisted(() =>
  vi.fn((_id: string) => Promise.resolve(0)),
);
vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  getProtocolAssetCount: getProtocolAssetCountMock,
}));

vi.mock('../ProtocolLoadingOverlay', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div data-testid="protocol-loading-overlay" /> : null,
}));

import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { BUNDLED_TEMPLATES } from '~/templates';
import { sampleProtocol } from '~/templates/sample-protocol';

import Home from '../Home';

const [template] = BUNDLED_TEMPLATES;
if (!template) throw new Error('No bundled templates');

const COVER = 'Design your network interview';
const CREATE = 'How do you want to start?';
const TEMPLATES = 'Choose a template';
const OPEN = 'Open a protocol';

const makeRow = (
  id: string,
  { name = `Study ${id}`, updatedAt = 1_000 } = {},
): StoredProtocolRow => ({
  id,
  name,
  schemaVersion: template.protocol.schemaVersion,
  protocol: template.protocol,
  createdAt: updatedAt,
  updatedAt,
});

const legacyRow: LegacyStoredProtocolRow = {
  id: 'legacy-1',
  name: 'Schema 8 Study',
  schemaVersion: 8,
  protocol: {
    schemaVersion: 8,
    name: 'Schema 8 Study',
    codebook: { node: {}, edge: {} },
    stages: [],
  },
  createdAt: 1_000,
  updatedAt: 1_000,
};

const makeLibrary = (changes: Partial<Library> = {}): Library => ({
  protocols: [],
  legacyProtocols: [],
  legacyChoices: [],
  isLoaded: true,
  status: 'read',
  readAgain: vi.fn(),
  ...changes,
});
const changeLibrary = (changes: Partial<Library>) =>
  act(() => library.set(makeLibrary(changes)));

/** How often the page has opened the file picker of the browser. */
let timesPickerOpened = 0;
/** The field for a file, which is not in the accessibility tree. */
const fileField = () => {
  const field = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!field) throw new Error('No field for a file');
  return field;
};

/** Draws the start screen with these saved protocols. */
const renderHome = (changes: Partial<Library> = {}) => {
  library.set(makeLibrary(changes));
  const { unmount } = render(<Home />, { wrapper: ActionToolbarProvider });
  fileField().addEventListener('click', () => {
    timesPickerOpened += 1;
  });
  return { unmount };
};

/** The button whose name starts with this. A tile has a second line. */
const button = (name: string) =>
  screen.getByRole('button', {
    name: (accessibleName) => accessibleName.startsWith(name),
  });
const press = (name: string) => userEvent.click(button(name));
/** Waits until this is the only page, and gives its title. */
const page = async (title: string) => {
  await waitFor(() => {
    const titles = screen.getAllByRole('heading', { level: 1, hidden: true });
    expect(titles.map(({ textContent }) => textContent)).toEqual([title]);
  });
  return screen.getByRole('heading', { level: 1 });
};
const goToTemplates = async () => {
  await press('Create a new protocol');
  await page(CREATE);
  await press('Use a template');
  await page(TEMPLATES);
};

/** What the actions of the store answer with. */
const answerWith = (...results: unknown[]) =>
  dispatchMock.mockImplementation(() => ({
    unwrap: () =>
      Promise.resolve(
        results.length > 1 ? results.shift() : (results[0] ?? undefined),
      ),
  }));

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  timesPickerOpened = 0;
  bundledLegacyArchitect.current = null;
  dispatchMock.mockReset();
  answerWith({ status: 'opened' });
  showProtocolOpenResultDialogMock.mockReset();
  showProtocolOpenResultDialogMock.mockResolvedValue(undefined);
  goToLegacyArchitectMock.mockReset();
  loadCatalogueAssetsMock.mockReset();
  loadCatalogueAssetsMock.mockResolvedValue([]);
  for (const action of Object.values(actions)) action.mockReset();
});

describe('<Home /> first page', () => {
  it('shows nothing until the library counts as loaded', async () => {
    renderHome({ isLoaded: false, status: 'reading' });
    expect(screen.getByRole('main')).toBeEmptyDOMElement();

    changeLibrary({ status: 'reading' });
    expect(await page(COVER)).toBeVisible();
  });

  it('has three buttons, and each does only what it says', async () => {
    renderHome();
    await page(COVER);
    expect(
      within(screen.getByRole('main'))
        .getAllByRole('button')
        .map(({ textContent }) => textContent),
    ).toEqual([
      'Create a new protocolFrom scratch or from a template',
      'Open an existing protocolFrom this device or from a file',
      'Open the Sample ProtocolA complete example to explore',
    ]);

    // With nothing saved, the only protocol to open is a file.
    await press('Open an existing protocol');
    expect(timesPickerOpened).toBe(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await page(COVER);

    await press('Create a new protocol');
    await page(CREATE);
    expect(timesPickerOpened).toBe(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('asks for a name before the Sample Protocol opens', async () => {
    const assets = [{ id: 'map', name: 'map.geojson', data: new Blob() }];
    loadCatalogueAssetsMock.mockResolvedValue(assets);
    renderHome();
    await press('Open the Sample Protocol');

    const dialog = await screen.findByRole('dialog', {
      name: 'Name your protocol',
    });
    const name = within(dialog).getByRole('textbox', { name: 'Protocol Name' });
    expect(name).toHaveValue('Sample Protocol');
    expect(timesPickerOpened).toBe(0);
    expect(dispatchMock).not.toHaveBeenCalled();

    await userEvent.clear(name);
    await userEvent.type(name, 'My example');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create Protocol' }),
    );
    await waitFor(() =>
      expect(actions.openBundledTemplate).toHaveBeenCalledExactlyOnceWith({
        protocol: sampleProtocol,
        name: 'My example',
        assets,
        sourceRef: { kind: 'sample', id: 'sample' },
      }),
    );
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledWith(
        expect.objectContaining({ result: { status: 'opened' } }),
      ),
    );
  });
});

describe('<Home /> protocol that was edited last', () => {
  it('opens from a card of its own below the three buttons', async () => {
    renderHome({
      protocols: [
        makeRow('old', { updatedAt: 1_000 }),
        makeRow('new', { updatedAt: 2_000 }),
      ],
    });
    await page(COVER);
    const buttons = within(screen.getByRole('main')).getAllByRole('button');
    expect(buttons).toHaveLength(4);
    expect(buttons[3]).toHaveTextContent(
      /^Continue editing.*Study new.*Edited/,
    );
    expect(screen.queryByText('Study old')).not.toBeInTheDocument();
    await press('Continue editing');
    expect(actions.openLibraryProtocol).toHaveBeenCalledExactlyOnceWith({
      id: 'new',
    });
  });

  it('follows the library, and has no card when nothing is saved', async () => {
    renderHome();
    await page(COVER);
    const card = () => screen.queryByRole('button', { name: /^Continue/ });
    expect(card()).not.toBeInTheDocument();
    changeLibrary({ protocols: [makeRow('one')] });
    expect(card()).toHaveTextContent('Study one');
    changeLibrary({
      protocols: [makeRow('one'), makeRow('two', { updatedAt: 9_000 })],
    });
    expect(card()).toHaveTextContent('Study two');
    changeLibrary({});
    expect(card()).not.toBeInTheDocument();
  });

  it('can be one of Architect 8, and then asks what to do with it', async () => {
    actions.planLegacyProtocolOpen.mockResolvedValue({
      status: 'ready',
      choice: undefined,
      result: { status: 'opened' },
    });
    renderHome({ legacyProtocols: [legacyRow] });
    await page(COVER);
    const card = button('Continue editing');
    expect(card).toHaveTextContent('Schema 8 Study');
    expect(card).toHaveTextContent('Schema 8');
    await userEvent.click(card);
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledOnce(),
    );
    expect(actions.openLibraryProtocol).not.toHaveBeenCalled();
  });
});

describe('<Home /> moving drawings', () => {
  const pause = () => screen.queryByRole('button', { name: 'Pause animation' });
  const play = () => screen.queryByRole('button', { name: 'Play animation' });

  it('can be paused, also for the next visit, on the page that has them', async () => {
    await withAnimationsEnabled(async () => {
      const { unmount } = renderHome();
      fireEvent.click(await screen.findByRole('button', { name: /pause/i }));
      expect(play()).toBeInTheDocument();
      unmount();

      renderHome();
      fireEvent.click(await screen.findByRole('button', { name: /play/i }));
      expect(pause()).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: /^create a new protocol/i }),
      );
      await waitFor(() => expect(pause()).toBeNull());
    });
  });

  it('do not move, and have no such button, without animations', async () => {
    renderHome();
    await screen.findByRole('heading', { level: 1 });
    expect(pause()).toBeNull();
    expect(play()).toBeNull();
  });
});

describe('<Home /> header', () => {
  it('is the only banner, beside one main region', () => {
    renderHome();
    const header = screen.getByRole('banner');
    expect(within(header).getByText('Architect')).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toContainElement(header);
  });

  it('opens every link in a new tab', async () => {
    renderHome();
    const header = within(screen.getByRole('banner'));
    await userEvent.click(header.getByRole('button', { name: 'Resources' }));
    await userEvent.click(header.getByRole('button', { name: 'Software' }));
    await userEvent.click(
      header.getByRole('button', { name: 'Open site navigation' }),
    );
    const links = await waitFor(() => {
      const found = screen
        .getAllByRole<HTMLAnchorElement>('link')
        .filter((link) => link.origin !== window.location.origin);
      const addresses = found.map(({ hostname }) => hostname);
      expect(addresses).toContain('documentation.networkcanvas.com');
      expect(addresses).toContain('community.networkcanvas.com');
      expect(addresses).toContain('interviewer.networkcanvas.com');
      return found;
    });
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noreferrer');
    }
  });

  it('lets a keyboard user skip to the page that is shown, and stays on it', async () => {
    renderHome();
    await press('Create a new protocol');
    await page(CREATE);
    const entries = window.history.length;

    await userEvent.click(
      screen.getByRole('link', { name: 'Skip to main content' }),
    );
    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.history).toHaveLength(entries);
    await page(CREATE);
  });
});

describe('<Home /> creating a protocol', () => {
  it('creates an empty protocol', async () => {
    renderHome();
    await press('Create a new protocol');
    await page(CREATE);
    await press('Start from scratch');

    const dialog = await screen.findByRole('dialog', {
      name: 'Create New Protocol',
    });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Protocol Name' }),
      'Rural carers',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create Protocol' }),
    );
    await waitFor(() =>
      expect(actions.createNetcanvas).toHaveBeenCalledExactlyOnceWith({
        name: 'Rural carers',
        localization: { defaultLocale: 'en', locales: ['en'] },
      }),
    );
    expect(actions.openBundledTemplate).not.toHaveBeenCalled();
  });

  it('creates a protocol from a template, after asking for a name', async () => {
    renderHome();
    await goToTemplates();
    await press(template.name);
    await press('Use this template');

    const dialog = await screen.findByRole('dialog', {
      name: 'Name your protocol',
    });
    expect(
      within(dialog).getByRole('textbox', { name: 'Protocol Name' }),
    ).toHaveValue(template.name);
    expect(actions.openBundledTemplate).not.toHaveBeenCalled();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create Protocol' }),
    );
    await waitFor(() =>
      expect(actions.openBundledTemplate).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          protocol: template.protocol,
          name: template.name,
          sourceRef: template.sourceRef,
        }),
      ),
    );
    expect(actions.createNetcanvas).not.toHaveBeenCalled();
  });

  it('says so when the files of a template cannot be loaded, and creates nothing', async () => {
    loadCatalogueAssetsMock.mockRejectedValue(new Error('Offline'));
    renderHome();
    await press('Open the Sample Protocol');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create Protocol' }),
    );
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          result: expect.objectContaining({ status: 'error' }),
        }),
      ),
    );
    expect(actions.openBundledTemplate).not.toHaveBeenCalled();
  });
});

describe('<Home /> pages', () => {
  it('gives the focus to the title of a page, and on the way back to the button that opened it', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await page(COVER);

    await press('Create a new protocol');
    expect(await page(CREATE)).toHaveFocus();
    await press('Use a template');
    expect(await page(TEMPLATES)).toHaveFocus();
    await press('Back');
    await page(CREATE);
    expect(button('Use a template')).toHaveFocus();
    await press('Back');
    await page(COVER);
    expect(button('Create a new protocol')).toHaveFocus();

    await press('Open an existing protocol');
    expect(await page(OPEN)).toHaveFocus();
    await press('Back');
    await page(COVER);
    expect(button('Open an existing protocol')).toHaveFocus();
  });

  it('puts a page that is leaving out of reach, and gives the focus back when the researcher turns back before it has left', async () => {
    renderHome();
    const cover = await page(COVER);
    const create = button('Create a new protocol');

    await withAnimationsEnabled(async () => {
      // Both pages are there while one slides over the other.
      fireEvent.click(create);
      expect(cover).toBeInTheDocument();
      expect(cover.closest('[inert]')).not.toBeNull();
      const title = screen.getByRole('heading', { level: 1, name: CREATE });
      expect(title).toHaveFocus();
      expect(title.closest('[inert]')).toBeNull();

      fireEvent.click(button('Back'));
      // The browser goes back a moment later, long before the slide ends.
      await waitFor(() => expect(title.closest('[inert]')).not.toBeNull());
      expect(cover).toBeInTheDocument();
      expect(cover.closest('[inert]')).toBeNull();
      expect(create).toHaveFocus();
      await page(COVER);
    });
    expect(create).toHaveFocus();
  });
});

describe('<Home /> history of the browser', () => {
  const goBack = () => act(() => window.history.back());
  const goForward = () => act(() => window.history.forward());

  const path = () => window.location.pathname;

  it('has an entry with an address of its own for every page', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await goToTemplates();
    expect(path()).toBe('/new/template');

    goBack();
    await page(CREATE);
    expect(path()).toBe('/new');
    expect(button('Use a template')).toHaveFocus();
    goBack();
    await page(COVER);
    expect(path()).toBe('/');
    expect(button('Create a new protocol')).toHaveFocus();
    goForward();
    expect(await page(CREATE)).toHaveFocus();
    goForward();
    expect(await page(TEMPLATES)).toHaveFocus();
    expect(path()).toBe('/new/template');

    act(() => window.history.go(-2));
    await page(COVER);
    await press('Open an existing protocol');
    await page(OPEN);
    expect(path()).toBe('/open');
  });

  it.each([
    ['/', COVER],
    ['/new', CREATE],
    ['/new/', CREATE],
    ['/new/template', TEMPLATES],
    ['/open', OPEN],
  ])('opens %s directly', async (address, title) => {
    window.history.replaceState(null, '', address);
    renderHome({ protocols: [makeRow('one')] });
    await page(title);
  });

  it('stays in Architect when Back is pressed on a page that was opened by its address', async () => {
    // Another website, as far as this page can tell.
    window.history.replaceState(null, '', '/elsewhere');
    window.history.pushState(null, '', '/new/template');
    const entries = window.history.length;
    const goBackInBrowser = vi.spyOn(window.history, 'back');
    renderHome();
    await page(TEMPLATES);
    await press('Back');
    await page(CREATE);
    expect(path()).toBe('/new');
    expect(button('Use a template')).toHaveFocus();
    await press('Back');
    await page(COVER);
    expect(path()).toBe('/');
    expect(goBackInBrowser).not.toHaveBeenCalled();
    goBackInBrowser.mockRestore();
    // And leaves no entries behind that lead into the pages again.
    expect(window.history).toHaveLength(entries);
  });

  it('closes a dialog when the browser leaves the page that it was opened on', async () => {
    renderHome();
    await press('Create a new protocol');
    await page(CREATE);
    await press('Start from scratch');
    await screen.findByRole('dialog', { name: 'Create New Protocol' });
    goBack();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await page(COVER);
    await waitFor(() => expect(button('Create a new protocol')).toHaveFocus());
  });

  it('does not open the information about a protocol after the browser has left the list', async () => {
    const count = Promise.withResolvers<number>();
    getProtocolAssetCountMock.mockReturnValueOnce(count.promise);
    renderHome({ protocols: [makeRow('one')] });
    await press('Open an existing protocol');
    await page(OPEN);
    await userEvent.click(button('Actions for Study one'));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'See more info' }),
    );
    await waitFor(() =>
      expect(getProtocolAssetCountMock).toHaveBeenCalledWith('one'),
    );
    goBack();
    await page(COVER);
    await act(async () => {
      count.resolve(3);
      await count.promise;
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // It opens when it is asked for again.
    await press('Open an existing protocol');
    await page(OPEN);
    await userEvent.click(button('Actions for Study one'));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'See more info' }),
    );
    expect(await screen.findByRole('dialog')).toHaveTextContent('Study one');
  });

  it('gives the focus to the first button when it goes back over two pages at once', async () => {
    renderHome();
    await goToTemplates();
    act(() => window.history.go(-2));
    await page(COVER);
    expect(button('Create a new protocol')).toHaveFocus();
  });

  it('asks the browser only once to go back, however fast the presses of Back are', async () => {
    renderHome();
    await press('Create a new protocol');
    await page(CREATE);
    const goBackInBrowser = vi.spyOn(window.history, 'back');
    const back = button('Back');
    // Both before the browser has gone back.
    fireEvent.click(back, { detail: 1 });
    fireEvent.click(back, { detail: 2 });
    expect(goBackInBrowser).toHaveBeenCalledOnce();
    await page(COVER);
    // It does so again on the next page.
    await goToTemplates();
    await press('Back');
    expect(goBackInBrowser).toHaveBeenCalledTimes(2);
    goBackInBrowser.mockRestore();
    await page(CREATE);
  });

  it('shows the page again that a protocol was opened from', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await press('Open an existing protocol');
    await page(OPEN);
    cleanup();
    act(() => window.history.pushState(null, '', '/protocol'));
    goBack();
    await waitFor(() => expect(path()).toBe('/open'));
    renderHome({ protocols: [makeRow('one')] });
    await page(OPEN);
    await press('Back');
    await page(COVER);
  });

  it('leaves the choice of what has the focus to the page when the address changes before anything is shown', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await press('Open an existing protocol');
    await page(OPEN);
    cleanup();
    renderHome({ isLoaded: false, status: 'reading' });
    // What leaving a protocol does.
    act(() => window.history.pushState(null, '', '/'));
    changeLibrary({ protocols: [makeRow('one')] });
    await page(COVER);
    expect(button('Open an existing protocol')).not.toHaveFocus();
  });
});

describe('<Home /> double click', () => {
  // The second click of a double click has a `detail` of 2.
  const secondClick = (name: string) =>
    fireEvent.click(button(name), { detail: 2 });

  it('does not act on the page that its first half opened', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await press('Create a new protocol');
    await page(CREATE);
    secondClick('Start from scratch');
    secondClick('Use a template');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await page(CREATE);
    fireEvent.click(button('Start from scratch'), { detail: 1 });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('does not open a saved protocol', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await press('Open an existing protocol');
    await page(OPEN);
    const row = screen.getByRole('gridcell', { name: /Study one/ });
    fireEvent.click(row, { detail: 2 });
    expect(actions.openLibraryProtocol).not.toHaveBeenCalled();
    fireEvent.click(row, { detail: 1 });
    expect(actions.openLibraryProtocol).toHaveBeenCalledOnce();
  });

  it('goes back one page', async () => {
    renderHome();
    await goToTemplates();
    await press('Back');
    await page(CREATE);
    secondClick('Back');
    // Time enough for the browser to go back, if it was asked to.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    await page(CREATE);
    await press('Back');
    await page(COVER);
  });

  it('works on a page that has been clicked already, and from the keyboard', async () => {
    renderHome();
    await press('Create a new protocol');
    await page(CREATE);
    fireEvent.click(button('Start from scratch'), { detail: 0 });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    secondClick('Use a template');
    await page(TEMPLATES);
  });
});

describe('<Home /> saved protocols', () => {
  const list = () => screen.findByRole('grid', { name: 'Your protocols' });
  const goToOpen = async () => {
    await press('Open an existing protocol');
    return await page(OPEN);
  };

  it('lists them on a page of their own, and opens one', async () => {
    renderHome({
      protocols: [
        makeRow('old', { updatedAt: 1_000 }),
        makeRow('new', { updatedAt: 2_000 }),
      ],
    });
    await goToOpen();
    expect(timesPickerOpened).toBe(0);

    const rows = within(await list()).getAllByRole('gridcell');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Study new');
    await userEvent.click(
      within(await list()).getByRole('gridcell', { name: /Study old/ }),
    );
    expect(actions.openLibraryProtocol).toHaveBeenCalledExactlyOnceWith({
      id: 'old',
    });
  });

  it('can open a file from that page too', async () => {
    renderHome({ protocols: [makeRow('one')] });
    await goToOpen();
    await press('Choose a file');
    expect(timesPickerOpened).toBe(1);

    const file = new File(['{}'], 'chosen.netcanvas');
    await userEvent.upload(fileField(), file);
    await waitFor(() =>
      expect(actions.openLocalNetcanvas).toHaveBeenCalledExactlyOnceWith({
        file,
        migrationApproved: false,
      }),
    );
  });

  it('says that they are being read, and not that there are none, until that is known', async () => {
    renderHome({ status: 'reading' });
    await goToOpen();
    expect(timesPickerOpened).toBe(0);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your protocols are being read.',
    );
    expect(screen.queryByText(/no saved protocols/)).not.toBeInTheDocument();

    changeLibrary({ protocols: [makeRow('one')] });
    expect(await list()).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says that there are none when that turns out to be so', async () => {
    renderHome({ status: 'reading' });
    await goToOpen();
    changeLibrary({});
    expect(
      await screen.findByRole('heading', {
        name: 'You have no saved protocols yet',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await page(OPEN);
  });

  it('says that they cannot be read, and stays there while they are read again', async () => {
    const readAgain = vi.fn();
    renderHome({ status: 'unreadable', readAgain });
    await goToOpen();
    expect(timesPickerOpened).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your protocols could not be read',
    );
    expect(screen.queryByText(/no saved protocols/)).not.toBeInTheDocument();

    await press('Try again');
    expect(readAgain).toHaveBeenCalledOnce();
    changeLibrary({ status: 'reading' });
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    await page(OPEN);

    changeLibrary({ protocols: [makeRow('one')] });
    expect(await list()).toBeInTheDocument();
    await page(OPEN);
  });

  it('says so too when they turn out to be unreadable only later', async () => {
    renderHome({ status: 'reading' });
    await goToOpen();
    changeLibrary({ status: 'unreadable' });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your protocols could not be read',
    );
    await page(OPEN);
  });

  it('stays on the page, with the focus on its title, when the last one is deleted', async () => {
    const { openDialog } = globalThis.__architectDialogMocks;
    let confirm: (answer: boolean) => void = () => undefined;
    openDialog.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          confirm = resolve;
        }),
    );
    actions.deleteLibraryProtocol.mockImplementation(() =>
      library.set(makeLibrary()),
    );
    renderHome({ protocols: [makeRow('one')] });
    const title = await goToOpen();

    const menu = button('Actions for Study one');
    await userEvent.click(menu);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Delete' }),
    );
    await waitFor(() => expect(openDialog).toHaveBeenCalledOnce());
    // The menu gives the focus back to its button when it has closed.
    await waitFor(() => expect(menu).toHaveFocus());
    await act(async () => {
      confirm(true);
      await Promise.resolve();
    });

    expect(
      await screen.findByText('You have no saved protocols yet'),
    ).toBeInTheDocument();
    expect(actions.deleteLibraryProtocol).toHaveBeenCalledExactlyOnceWith(
      'one',
    );
    expect(await page(OPEN)).toBe(title);
    expect(title).toHaveFocus();
    // The dialog, which is not drawn here, asks where the focus belongs.
    const [dialog] = openDialog.mock.calls[0] as [
      { finalFocus: () => HTMLElement | null },
    ];
    expect(dialog.finalFocus()).toBe(title);

    // There is nothing left to list, so the first page opens a file again.
    await press('Back');
    await page(COVER);
    await press('Open an existing protocol');
    expect(timesPickerOpened).toBe(1);
  });

  it('lists a first one that is saved while the page is open', async () => {
    renderHome({ status: 'reading' });
    await goToOpen();
    changeLibrary({});
    await screen.findByText('You have no saved protocols yet');
    changeLibrary({ protocols: [makeRow('one')] });
    expect(await list()).toBeInTheDocument();
    await page(OPEN);
  });
});

describe('<Home /> templates', () => {
  const filter = () =>
    screen.queryByRole('combobox', { name: 'Filter by feature' });
  const wall = () => screen.getByRole('list', { name: 'Protocol templates' });

  it('are shown with a filter that counts and marks those with a feature', async () => {
    renderHome();
    await page(COVER);
    expect(filter()).not.toBeInTheDocument();
    await press('Create a new protocol');
    await page(CREATE);
    expect(filter()).not.toBeInTheDocument();
    await press('Use a template');
    await page(TEMPLATES);
    expect(within(wall()).getAllByRole('listitem')).toHaveLength(9);
    expect(screen.queryByText(/of \d+ templates/)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Filter by feature' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'World map' }),
    );
    expect(await screen.findByText('1 of 9 templates')).toBeInTheDocument();
    expect(
      screen
        .getAllByText('Matches the filter')
        .map((mark) => mark.closest('li')?.dataset.template),
    ).toEqual(['transnational-networks']);
  });

  it('close with Escape, but only after the list of the filter has closed', async () => {
    renderHome();
    await goToTemplates();
    await press(template.name);
    const isOpen = () =>
      screen.queryByRole('button', { name: 'Close the preview' }) !== null;
    expect(isOpen()).toBe(true);

    const combobox = screen.getByRole('combobox', {
      name: 'Filter by feature',
    });
    await userEvent.click(combobox);
    await screen.findByRole('option', { name: 'World map' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(combobox).toHaveAttribute('aria-expanded', 'false'),
    );
    expect(isOpen()).toBe(true);

    act(() => combobox.focus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(isOpen()).toBe(false));
    // Escape closes a template, never the page.
    await page(TEMPLATES);
  });
});

describe('<Home /> dropped file', () => {
  const makeFile = (name = 'protocol.netcanvas') => new File(['{}'], name);
  const drop = (...files: File[]) =>
    fireEvent.drop(screen.getByRole('heading', { level: 1 }), {
      dataTransfer: {
        files,
        items: files.map((file) => ({ kind: 'file', getAsFile: () => file })),
        types: ['Files'],
      },
    });
  /**
   * Nothing on the page says that a drop was ignored, and a newer drop would
   * replace one that is still being read. Reading these files takes no more
   * than promises that are already settled, which are all done by the next task.
   */
  const dropHasBeenRead = () =>
    act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const opened = () =>
    actions.openLocalNetcanvas.mock.calls.map(([argument]) => argument);

  it('opens on every page', async () => {
    renderHome({ protocols: [makeRow('one')] });
    const files: File[] = [];
    const dropHere = async (title: string) => {
      await page(title);
      const file = makeFile(`${files.length}.netcanvas`);
      files.push(file);
      drop(file);
      await waitFor(() =>
        expect(opened()).toEqual(
          files.map((each) => ({ file: each, migrationApproved: false })),
        ),
      );
    };
    await dropHere(COVER);
    await press('Create a new protocol');
    await dropHere(CREATE);
    await press('Use a template');
    await dropHere(TEMPLATES);
    await press('Back');
    await page(CREATE);
    await press('Back');
    await page(COVER);
    await press('Open an existing protocol');
    await dropHere(OPEN);
  });

  it('opens again after its migration is approved', async () => {
    answerWith({ status: 'migration-required' }, { status: 'opened' });
    // Approve exactly what the current result asks for, as a researcher would.
    showProtocolOpenResultDialogMock.mockImplementation(
      async ({
        result,
        onApproveMigration,
      }: {
        result: { status: string };
        onApproveMigration?: () => Promise<void>;
      }) => {
        if (result.status === 'migration-required')
          await onApproveMigration?.();
      },
    );
    renderHome();
    const file = makeFile();
    drop(file);
    await waitFor(() =>
      expect(opened()).toEqual([
        { file, migrationApproved: false },
        { file, migrationApproved: true },
      ]),
    );
  });

  it('is ignored when it is one of several, or not a protocol', async () => {
    renderHome();
    drop(makeFile('first.netcanvas'), makeFile('second.netcanvas'));
    await dropHasBeenRead();
    drop(makeFile('notes.txt'));
    await dropHasBeenRead();
    expect(opened()).toEqual([]);

    // The same wait is long enough for a file that does open.
    const single = makeFile('single.netcanvas');
    drop(single);
    await dropHasBeenRead();
    expect(opened()).toEqual([{ file: single, migrationApproved: false }]);
  });

  it('is covered by the loading overlay while it is read, but its dialog is not', async () => {
    let finishReading: (result: unknown) => void = () => undefined;
    dispatchMock.mockReturnValue({
      unwrap: () =>
        new Promise((resolve) => {
          finishReading = resolve;
        }),
    });
    // The dialog stays open, for a researcher who is still reading it.
    showProtocolOpenResultDialogMock.mockReturnValue(
      new Promise(() => undefined),
    );
    renderHome();
    drop(makeFile());
    expect(
      await screen.findByTestId('protocol-loading-overlay'),
    ).toBeInTheDocument();
    expect(showProtocolOpenResultDialogMock).not.toHaveBeenCalled();

    await act(async () => {
      finishReading({ status: 'migration-required' });
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledOnce(),
    );
    expect(
      screen.queryByTestId('protocol-loading-overlay'),
    ).not.toBeInTheDocument();
  });

  it('can be kept in Architect 8 only when Architect 8 is bundled', async () => {
    answerWith({ status: 'migration-required' });
    renderHome();
    drop(makeFile());
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledTimes(1),
    );
    bundledLegacyArchitect.current = { version: '8.5.0', path: '/v8/' };
    drop(makeFile());
    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledTimes(2),
    );

    const offers = showProtocolOpenResultDialogMock.mock.calls.map(
      ([args]) => (args as { onKeepLegacy?: unknown }).onKeepLegacy,
    );
    expect(offers).toEqual([undefined, expect.any(Function)]);
  });
});

describe('<Home /> Architect 8 protocols', () => {
  const offer = {
    status: 'migration-required',
    protocolSchemaVersion: 8,
    targetSchemaVersion: 9,
    migrationNotes: [],
  };
  /** Opens the page of saved protocols, on which this is the only one. */
  const goToLegacyRow = async () => {
    renderHome({ legacyProtocols: [legacyRow] });
    await press('Open an existing protocol');
    await page(OPEN);
    return screen.findByRole('gridcell', { name: /Schema 8 Study/ });
  };
  const choose = async (item: string) => {
    await press('Actions for Schema 8 Study');
    await userEvent.click(await screen.findByRole('menuitem', { name: item }));
  };

  it('open through the choice, with the overlay off while it is shown', async () => {
    actions.planLegacyProtocolOpen.mockResolvedValue({
      status: 'ready',
      choice: undefined,
      result: offer,
    });
    showProtocolOpenResultDialogMock.mockReturnValue(
      new Promise(() => undefined),
    );
    const row = await goToLegacyRow();
    expect(timesPickerOpened).toBe(0);
    await userEvent.click(row);

    await waitFor(() =>
      expect(showProtocolOpenResultDialogMock).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ result: offer }),
      ),
    );
    expect(actions.planLegacyProtocolOpen).toHaveBeenCalledExactlyOnceWith(
      'legacy-1',
    );
    const [{ finalFocus }] = showProtocolOpenResultDialogMock.mock.calls[0] as [
      { finalFocus: () => HTMLElement | null },
    ];
    expect(finalFocus()).toBe(row);
    expect(
      screen.queryByTestId('protocol-loading-overlay'),
    ).not.toBeInTheDocument();
  });

  it('are upgraded from their menu', async () => {
    actions.planLegacyProtocolOpen.mockResolvedValue({
      status: 'ready',
      choice: undefined,
      result: offer,
    });
    showProtocolOpenResultDialogMock.mockImplementationOnce(
      ({ onApproveMigration }: { onApproveMigration: () => Promise<void> }) =>
        onApproveMigration(),
    );
    await goToLegacyRow();
    await choose('Upgrade to schema 9');
    await waitFor(() =>
      expect(actions.upgradeLegacyProtocol).toHaveBeenCalledExactlyOnceWith({
        legacyId: 'legacy-1',
      }),
    );
  });

  it('open in Architect 8 from their menu', async () => {
    bundledLegacyArchitect.current = { version: '8.5.0', path: '/v8/' };
    await goToLegacyRow();
    await choose('Open in Architect 8');
    await waitFor(() =>
      expect(goToLegacyArchitectMock).toHaveBeenCalledExactlyOnceWith(
        '/v8/?open=legacy-1',
      ),
    );
    expect(showProtocolOpenResultDialogMock).not.toHaveBeenCalled();
  });
});
