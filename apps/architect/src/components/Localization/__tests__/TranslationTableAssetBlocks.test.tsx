import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { testProtocol } from '~/__tests__/helpers';
import { getProtocol } from '~/selectors/protocol';

import { openCell, renderTranslationTable } from './renderTranslationTable';

const BLOCK = '![A map of the area](asset:map?size=medium&loop=false)';
const ENGLISH = `# Welcome\n\n${BLOCK}\n\nSome text`;
const FRENCH = `# Bienvenue\n\n${BLOCK}`;

const protocol = testProtocol({
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {
    map: { id: 'map', type: 'image', name: 'map.png', source: 'map.png' },
  },
  codebook: {
    node: {
      [testTypeId('person')]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
      }),
    },
    edge: {},
    ego: {},
  },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: ENGLISH, fr: FRENCH },
    },
    {
      id: createProtocolObjectId(),
      type: 'DyadCensus',
      label: 'Names',
      prompts: [
        {
          id: createProtocolObjectId(),
          text: { en: 'Name people ![x](asset:map)' },
          createEdge: testTypeId('knows'),
          nodeTypes: [testTypeId('person')],
        },
      ],
    },
  ],
});

const renderTable = (shown: CurrentProtocol = protocol) =>
  renderTranslationTable(shown);

const pageContentCell = (language: string) =>
  screen.getByRole('button', {
    name: new RegExp(`^Stage 1 .*Configure content ${language}$`),
  });

describe('TranslationTable: files placed in the text of an Information stage', () => {
  it('shows each file as one line naming it, in a cell that is read', () => {
    renderTable();

    for (const language of ['English', 'French']) {
      const blocks = pageContentCell(language)
        .closest('td')
        ?.querySelectorAll('[data-asset-block]');
      expect(blocks).toHaveLength(1);
      expect(blocks?.[0]).toHaveAttribute('data-asset-block', 'image');
      expect(blocks?.[0]).toHaveTextContent('A map of the area');
    }
  });

  // Whether text is drawn with its blocks is the field's to say, not
  // whether today's text runs over more than one line. A page whose text
  // shows a value is drawn as text that shows values, in each language,
  // including one whose translation is the file alone.
  it('names the file in a page that holds nothing else', () => {
    const [information, ...rest] = protocol.stages;
    renderTable({
      ...protocol,
      codebook: {
        ...protocol.codebook,
        ego: {
          variables: {
            [testVariableId('firstName')]: { name: 'first_name', type: 'text' },
          },
        },
      },
      stages: [
        {
          ...information,
          content: { en: `${BLOCK}\n\nWelcome to {protocolName}.`, fr: BLOCK },
        },
        ...rest,
      ],
    } as CurrentProtocol);

    for (const language of ['English', 'French']) {
      const blocks = pageContentCell(language)
        .closest('td')
        ?.querySelectorAll('[data-asset-block]');
      expect(blocks).toHaveLength(1);
      expect(blocks?.[0]).toHaveTextContent('A map of the area');
    }
  });

  it('shows no such line for text of another stage that holds the same markdown', () => {
    renderTable();

    const prompt = screen.getByRole('button', {
      name: /^Stage 2 .* English$/,
    });
    expect(
      prompt.closest('td')?.querySelector('[data-asset-block]'),
    ).toBeNull();
  });

  it('keeps the file, byte for byte, when a word of the text around it is changed and the table is saved', async () => {
    const { store, user } = renderTable();

    await user.click(pageContentCell('English'));
    const editor = await screen.findByRole('textbox', {
      name: /^Stage 1 .*Configure content English$/,
    });
    await waitFor(() => expect(editor).toHaveFocus());
    // The file is still a block in the cell being edited, not its alt text.
    expect(editor.querySelector('[data-asset-block]')).not.toBeNull();

    await user.keyboard('!');
    await openCell(user, /Back button French$/);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const stage = getProtocol(store.getState())?.stages[0];
      const content =
        stage && 'content' in stage
          ? (stage.content as Record<string, string>)
          : {};
      expect(content.en).not.toBe(ENGLISH);
    });
    const stage = getProtocol(store.getState())?.stages[0];
    const content = (
      stage && 'content' in stage ? stage.content : {}
    ) as Record<string, string>;
    // One word changed, and the block is exactly as it was written.
    expect(content.en).toContain(`\n\n${BLOCK}\n\n`);
    expect(content.en).toBe(`${ENGLISH}!`);
    expect(content.fr).toBe(FRENCH);
  });

  it('closes a file’s settings on Escape in them, and keeps the cell open with its change', async () => {
    const { user } = renderTable();
    const editor = await openCell(
      user,
      /^Stage 1 .*Configure content English$/,
    );
    await user.keyboard('!');
    expect(editor).toHaveTextContent('Some text!');

    // The file selected, as a click on it does.
    const tiptap: unknown = Reflect.get(editor, 'editor');
    if (
      typeof tiptap !== 'object' ||
      tiptap === null ||
      !('commands' in tiptap) ||
      !('state' in tiptap)
    ) {
      throw new Error('No editor');
    }
    const { commands, state } = tiptap as {
      commands: { setNodeSelection: (position: number) => boolean };
      state: {
        doc: {
          descendants: (
            visit: (node: { type: { name: string } }, at: number) => void,
          ) => void;
        };
      };
    };
    let at = -1;
    state.doc.descendants((node, position) => {
      if (node.type.name === 'assetBlock' && at < 0) at = position;
    });
    expect(at).toBeGreaterThanOrEqual(0);
    act(() => {
      commands.setNodeSelection(at);
    });

    const block = editor.querySelector<HTMLElement>('[data-asset-block]');
    if (block === null) throw new Error('No file');
    const button = await within(block).findByRole('button', {
      name: 'Image settings',
    });
    await user.click(button);
    const settings = await within(block).findByRole('group', {
      name: 'Image settings',
    });
    await waitFor(() =>
      expect(settings.contains(document.activeElement)).toBe(true),
    );

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        within(block).queryByRole('group', { name: 'Image settings' }),
      ).toBeNull(),
    );
    // Back on the button, in the cell, which is still open, with its change.
    expect(button).toHaveFocus();
    expect(
      screen.getByRole('textbox', {
        name: /^Stage 1 .*Configure content English$/,
      }),
    ).toBe(editor);
    expect(editor).toHaveTextContent('Some text!');
  });
});
