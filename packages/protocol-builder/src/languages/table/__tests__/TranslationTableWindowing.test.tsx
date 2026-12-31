import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { translationGroupsOf } from '@codaco/protocol-builder-core/derived/translationRows';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { FIRST_NAME } from './dynamicValuesProtocol.ts';
import { largeTranslationProtocol } from './largeTranslationProtocol.ts';
import {
  insertAttribute,
  editorWithFocus,
  openCell,
  renderTranslationTable,
} from './renderTranslationTable.tsx';

const drewCell = vi.hoisted(() => vi.fn());

// Counts every cell the table draws, so a test can say how many a change draws.
vi.mock('../TranslationCell.tsx', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../TranslationCell.tsx')>();
  const Counted = (props: ComponentProps<typeof original.default>) => {
    drewCell();
    return <original.default {...props} />;
  };
  return { ...original, default: Counted };
});

const STAGES = 400;
const SCREEN_HEIGHT = 600;
// What the table expects a stage to take: its heading and one row.
const STAGE_HEIGHT = 40 + 96;

const ONLY_ENGLISH =
  'This is the only translation, and it is in English. Add a translation in another language before clearing it.';

const renderTable = (
  protocol: CurrentProtocol = largeTranslationProtocol(STAGES),
) => renderTranslationTable(protocol);

/**
 * A ResizeObserver that tells nothing until a test says a row has a height, as
 * a browser does once it has laid the row out. jsdom lays nothing out.
 */
class ControlledResizeObserver implements ResizeObserver {
  static all = new Set<ControlledResizeObserver>();
  private targets = new Set<Element>();

  // oxlint-disable-next-line no-unused-private-class-members -- `notify` calls it on each observer, where the rule looks only at `this`
  private callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    ControlledResizeObserver.all.add(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
    ControlledResizeObserver.all.delete(this);
  }

  static notify(target: Element, height: number) {
    for (const observer of ControlledResizeObserver.all) {
      if (!observer.targets.has(target)) continue;
      observer.callback(
        [
          {
            target,
            borderBoxSize: [{ blockSize: height, inlineSize: 800 }],
            contentBoxSize: [{ blockSize: height, inlineSize: 800 }],
            contentRect: new DOMRect(0, 0, 800, height),
            devicePixelContentBoxSize: [],
          },
        ],
        observer,
      );
    }
  }
}

/** Tells the table that a drawn row has been laid out at `height`. */
const laidOutAt = (row: Element, height: number) =>
  act(() => ControlledResizeObserver.notify(row, height));

// jsdom lays nothing out, so the scroller has no height unless it is given one.
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ControlledResizeObserver);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(
    function clientHeight(this: Element) {
      return this.tagName === 'SECTION' ? SCREEN_HEIGHT : 0;
    },
  );
  drewCell.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const scroller = () => {
  const element = screen.getByRole('table').parentElement;
  if (!element) throw new Error('The table has no scroller');
  return element;
};

/** Scrolls the table's scroller, and waits for the rows to follow. */
const scrollTo = async (top: number) => {
  await act(async () => {
    scroller().scrollTop = top;
    fireEvent.scroll(scroller());
  });
};

/** Focus leaves the table, so no row is held for it. */
const leaveTable = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(document.body);
  await act(async () => {});
};

/** The scroll position that brings stage `number` (counted from 1) to the top. */
const stageTop = (number: number) => (number - 1) * STAGE_HEIGHT;

const drawnRows = () =>
  screen
    .getAllByRole('rowheader')
    .filter((header) => header.getAttribute('scope') === 'row');

/** The start of every name that begins with stage `number` (counted from 1). */
const stageName = (number: number) => `^Stage · Section ${number - 1} ·`;

const stageHeading = (number: number) =>
  screen.queryByRole('rowheader', { name: new RegExp(stageName(number)) });

const rowNumbers = () =>
  Array.from(document.querySelectorAll('[data-row]'), (element) =>
    Number(element.getAttribute('data-row')),
  );

/** The name of the cell of stage `stage`'s page content in `language`. */
const contentName = (stage: number, language: string) =>
  new RegExp(`${stageName(stage)} .*Configure content ${language}$`);

/** The same cell, closed, where its row is drawn. */
const contentCell = (stage: number, language: string) =>
  screen.queryByRole('button', { name: contentName(stage, language) });

describe('TranslationTable with a large protocol', () => {
  it('draws only the rows near the screen, whatever the protocol holds', () => {
    const { host } = renderTable();
    const groups = translationGroupsOf(host.protocol.getSnapshot().protocol);
    const rows = groups.reduce((sum, group) => sum + group.rows.length, 0);
    expect(rows).toBeGreaterThan(STAGES);

    expect(drawnRows().length).toBeGreaterThan(0);
    expect(drawnRows().length).toBeLessThan(40);
    expect(
      document.querySelectorAll('td[data-field-path]').length,
    ).toBeLessThan(40 * 4);
    // A row's place in the whole table is still said, so a screen reader
    // knows how much more there is.
    expect(screen.getByRole('table')).toHaveAttribute(
      'aria-rowcount',
      String(rows + groups.length + 1),
    );
    expect(stageHeading(1)).toBeInTheDocument();
    expect(stageHeading(STAGES)).not.toBeInTheDocument();
  });

  it('draws the rows it is scrolled to, and gives up those it has scrolled past', async () => {
    renderTable();
    expect(stageHeading(1)).toBeInTheDocument();

    await scrollTo(stageTop(200));

    expect(stageHeading(200)).toBeInTheDocument();
    expect(stageHeading(1)).not.toBeInTheDocument();
    expect(drawnRows().length).toBeLessThan(40);
    // The rows keep their numbers in the whole table.
    const firstRow = drawnRows()[0]?.closest('tr');
    expect(Number(firstRow?.getAttribute('aria-rowindex'))).toBeGreaterThan(
      350,
    );
  });

  it('keeps what was typed into a row that is scrolled away and back', async () => {
    const { host, onSaved, user } = renderTable();
    await scrollTo(stageTop(8));

    // Stage 8's content has no French translation yet.
    await user.type(await openCell(user, contentName(8, 'French')), 'Bonjour');
    await user.keyboard('{Escape}{Escape}');
    await leaveTable(user);

    await scrollTo(stageTop(300));
    expect(contentCell(8, 'French')).not.toBeInTheDocument();

    await scrollTo(stageTop(8));
    expect(contentCell(8, 'French')).toHaveAccessibleDescription('Bonjour');

    // And a row that is not drawn when the table is saved is saved with it.
    await scrollTo(stageTop(300));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(host.protocol.getSnapshot().protocol.stages[7]).toMatchObject({
      content: { fr: 'Bonjour' },
    });
  });

  it('keeps the reason a cell cannot be saved when it is scrolled away and back', async () => {
    const { user } = renderTable();
    await scrollTo(stageTop(4));

    // Stage 4's content is in English only.
    await user.clear(await openCell(user, contentName(4, 'English')));
    await user.keyboard('{Escape}{Escape}');
    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
    await leaveTable(user);

    await scrollTo(stageTop(300));
    expect(contentCell(4, 'English')).not.toBeInTheDocument();

    await scrollTo(stageTop(4));
    expect(screen.getByText(ONLY_ENGLISH)).toBeInTheDocument();
    expect(contentCell(4, 'English')).toHaveAttribute('aria-invalid', 'true');
  });

  it('takes focus to the cell a refused save names, though its row is not drawn', async () => {
    const { host, onSaved, user } = renderTable();
    await scrollTo(stageTop(4));

    await user.clear(await openCell(user, contentName(4, 'English')));
    await user.keyboard('{Escape}{Escape}');
    await leaveTable(user);
    await scrollTo(stageTop(350));
    expect(contentCell(4, 'English')).not.toBeInTheDocument();
    const before = host.protocol.getSnapshot().protocol;

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await editorWithFocus(contentName(4, 'English'));
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText(ONLY_ENGLISH)).toBeInTheDocument();
  });

  it('finds a text by search though its row is not drawn', async () => {
    const { user } = renderTable();
    expect(stageHeading(251)).not.toBeInTheDocument();

    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'Section 250',
    );

    // The one text under the stage that names the section.
    await waitFor(() => expect(stageHeading(251)).toBeInTheDocument());
    expect(drawnRows()).toHaveLength(1);
    expect(screen.getByText(/^Showing 1 of /)).toBeInTheDocument();
  });

  it('moves to the next row with Ctrl+Enter from the last row drawn', async () => {
    const { user } = renderTable();
    await scrollTo(stageTop(20));
    const lastRow = Math.max(...rowNumbers());
    const last = document.querySelector<HTMLElement>(
      `button[data-row="${lastRow}"][data-col="0"]`,
    );
    if (!last) throw new Error('The last row drawn has no cell');

    await user.click(last);
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('contenteditable', 'true'),
    );
    await user.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(() =>
      expect(
        document.activeElement?.closest('tr')?.querySelector('th[scope="row"]')
          ?.id,
      ).toMatch(new RegExp(`-row-${lastRow + 1}$`)),
    );
    expect(Math.max(...rowNumbers())).toBeGreaterThanOrEqual(lastRow + 2);
  });

  it('draws no cell again for a search keystroke that leaves the rows as they were', async () => {
    const { user } = renderTable();
    const search = screen.getByRole('searchbox', {
      name: 'Search translations',
    });
    // Every row has an English text, and every English text names its section.
    await user.type(search, 'Se');
    await waitFor(() =>
      expect(screen.getByText(/^Showing [\d,]+ of /)).toBeInTheDocument(),
    );
    drewCell.mockClear();

    await user.type(search, 'c');
    await waitFor(() => expect(search).toHaveValue('Sec'));
    // The table follows the box a moment behind it.
    await act(async () => {});

    expect(drewCell).not.toHaveBeenCalled();
  });

  describe('what is drawn is held while focus is in it', () => {
    it('keeps a row drawn while focus is in a popup its editor opened', async () => {
      const { user } = renderTable();
      await scrollTo(stageTop(10));

      const name = /^Stage · Section 9 .*Configure content English$/;
      await user.click(screen.getByRole('button', { name }));
      const editor = await screen.findByRole('textbox', { name });
      await waitFor(() => expect(editor).toHaveFocus());
      const cell = editor.closest('td');
      if (!cell) throw new Error('The editor is in no cell');
      await user.click(within(cell).getByRole('button', { name: 'Add link' }));
      // The popup is drawn elsewhere in the page, outside the table.
      const url = await screen.findByRole('textbox', { name: 'Link URL' });
      expect(screen.getByRole('table')).not.toContainElement(url);
      await waitFor(() => expect(url).toHaveFocus());
      await user.type(url, 'https://example.com');

      await scrollTo(stageTop(300));
      expect(url).toBeInTheDocument();
      expect(url).toHaveFocus();
      expect(url).toHaveValue('https://example.com');

      // Held only while focus is there: it goes when focus does.
      await leaveTable(user);
      await scrollTo(stageTop(300) + 1);
      expect(url).not.toBeInTheDocument();
      expect(editor).not.toBeInTheDocument();
    });

    it('keeps a row drawn while focus is in the menu of values its editor opened', async () => {
      const protocol = largeTranslationProtocol(STAGES);
      const [firstName] = [{ name: 'first_name', type: 'text' as const }];
      protocol.codebook = {
        ...protocol.codebook,
        ego: { variables: { [testVariableId('firstName')]: firstName } },
      };
      protocol.stages = protocol.stages.map((stage, index) =>
        index === 9 && stage.type === 'Information'
          ? {
              ...stage,
              content: {
                en: `Hello, {${FIRST_NAME}}`,
              },
            }
          : stage,
      );
      const { user } = renderTable(protocol);
      await scrollTo(stageTop(10));

      const name = /^Stage · Section 9 .*Configure content English$/;
      await user.click(screen.getByRole('button', { name }));
      const editor = await screen.findByRole('textbox', { name });
      await waitFor(() => expect(editor).toHaveFocus());
      await insertAttribute(user);
      const [option] = await screen.findAllByRole('option', {
        name: /first_name/,
      });
      expect(screen.getByRole('table')).not.toContainElement(option ?? null);

      await scrollTo(stageTop(300));
      expect(option).toBeInTheDocument();
      expect(editor).toBeInTheDocument();
    });

    it('keeps a group drawn while focus is on its heading', async () => {
      renderTable();
      await scrollTo(stageTop(10));

      // The heading of the stage, which is its name.
      const link = screen.getByRole('link', { name: 'Section 9' });
      act(() => link.focus());
      expect(link).toHaveFocus();

      await scrollTo(stageTop(300));
      expect(link).toBeInTheDocument();
      expect(link).toHaveFocus();

      await leaveTable(userEvent.setup());
      await scrollTo(stageTop(300) + 1);
      expect(link).not.toBeInTheDocument();
    });
  });

  describe('row heights', () => {
    const drawnKeys = () =>
      new Set(
        Array.from(document.querySelectorAll('tr[data-window-key]'), (row) =>
          row.getAttribute('data-window-key'),
        ),
      );
    const spacerHeight = () =>
      Array.from(document.querySelectorAll('tr[aria-hidden] td')).reduce(
        (sum, spacer) =>
          sum + Number.parseFloat((spacer as HTMLElement).style.height),
        0,
      );
    /** The row at item `index` of the table, which counts headings. */
    const item = (index: number) => {
      const row = document.querySelector(`tr[aria-rowindex="${index + 2}"]`);
      if (!row) throw new Error(`Item ${index} is not drawn`);
      return row;
    };

    it('stands in for a row not drawn at the height it was measured at', async () => {
      const { host } = renderTable();
      const groups = translationGroupsOf(host.protocol.getSnapshot().protocol);
      const rows = groups.reduce((sum, group) => sum + group.rows.length, 0);
      await scrollTo(stageTop(100));
      // The texts of stages 100 and 101, which are on the screen.
      const measuredKeys = [199, 201].map((index) => {
        const row = item(index);
        laidOutAt(row, 200);
        return row.getAttribute('data-window-key');
      });

      await scrollTo(stageTop(300));

      const nowDrawn = drawnKeys();
      const measuredAway = measuredKeys.filter((key) => !nowDrawn.has(key));
      expect(measuredAway).toHaveLength(2);
      const rowsDrawn = Array.from(nowDrawn).filter((key) =>
        key?.startsWith('row:'),
      ).length;
      const headingsDrawn = nowDrawn.size - rowsDrawn;
      // What is not drawn is a heading of 40 or a row of 96, or what it was
      // measured at.
      expect(spacerHeight()).toBe(
        96 * (rows - rowsDrawn - measuredAway.length) +
          200 * measuredAway.length +
          40 * (groups.length - headingsDrawn),
      );
    });

    it('moves the scroller by what a row above the screen turns out to differ by', async () => {
      renderTable();
      const top = stageTop(100);
      await scrollTo(top);
      expect(scroller().scrollTop).toBe(top);

      // Stage 98's text ends above the top of the screen, in the rows
      // drawn beyond it.
      const above = item(97 * 2 + 1);
      laidOutAt(above, 150);
      expect(scroller().scrollTop).toBe(top + 54);

      // A row on the screen is not above it, so nothing moves for it.
      laidOutAt(item(99 * 2 + 1), 150);
      expect(scroller().scrollTop).toBe(top + 54);

      // And it moves back when the row above is shorter again.
      laidOutAt(above, 96);
      expect(scroller().scrollTop).toBe(top);
    });

    it('goes by the height the row is laid out at, not the size it is drawn at', async () => {
      renderTable();
      const top = stageTop(100);
      await scrollTo(top);
      // The dialog opens by scaling up, which makes every row look taller.
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 800, 180),
      );

      laidOutAt(item(97 * 2 + 1), 150);

      expect(scroller().scrollTop).toBe(top + 54);
    });
  });

  describe('a table small enough to draw whole', () => {
    it('is drawn as it always was', () => {
      renderTable(largeTranslationProtocol(15));

      expect(screen.getByRole('table')).not.toHaveAttribute('aria-rowcount');
      expect(document.querySelector('[data-window-key]')).toBeNull();
      expect(document.querySelector('[aria-rowindex]')).toBeNull();
      expect(document.querySelector('tr[aria-hidden]')).toBeNull();
    });
  });
});
