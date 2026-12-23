import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import {
  blockChromeProblems,
  CHROME_BLOCK_SELECTOR,
  pointAtBlock,
  settledAt,
} from '@codaco/fresco-ui/storybook-support/blockChrome';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
} from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../editors/alter-form/AlterFormStageEditor.ts';
import StageEditorShell from '../form/StageEditorShell.tsx';
import { ResourceClientProvider } from '../resources/client.tsx';
import PageContentSection from '../sections/page-content/PageContentSection.tsx';
import { StageEditSession } from '../stageEdit.tsx';
import StageEditor from '../StageEditor.tsx';
import {
  fixtureStageId,
  fixtureVariableId,
  loadFixtureStage,
} from './protocolFixture.ts';
import { StageEditorStoryHost } from './StageEditorStoryHost.tsx';
import { testId } from './testId.ts';

const EGO_NAME = fixtureVariableId('ego', 'ego_name');

const meta = {
  title: 'Protocol Builder/Stage editors/Story host',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('information-1'),
    renderEditor: ({ target, formId, onSaved, actions }) => (
      <ResourceClientProvider>
        <StageEditSession target={target} formId={formId} onSaved={onSaved}>
          <StageEditorShell actions={actions}>
            <PageContentSection />
          </StageEditorShell>
        </StageEditSession>
      </ResourceClientProvider>
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The host every stage editor’s stories run in. It serves one stage of the shared all-interfaces protocol over the package’s own host contract — the same host the package’s tests are written against — renders whatever editor the story names, and reports what a save committed. Shown here with shared sections rather than a named editor, because the families that own those editors are still landing.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The stage as the fixture protocol holds it. The play renames it and saves,
 * so the story settles on the document the host was asked to commit — which is
 * the whole reason this host exists rather than a bare session.
 */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // The stage's name, drawn by this host's own chrome from the bindings the
    // package publishes — where the stage sits in the interview, the picture
    // of the interface and the badge naming it are a HOST's to draw, and this
    // one draws none of them.
    //
    // Awaited: the host answers the acquire over a promise, so the editor is
    // drawn a turn after the story mounts.
    const name = await canvas.findByRole('textbox', { name: 'Stage name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Welcome screen');
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Welcome screen”.');
    });
    const committed = canvas.getByRole('region', {
      name: 'What the host was asked to commit',
    });
    await expect(committed).toHaveTextContent('"label": "Welcome screen"');
    // A stage with a long line makes this box scroll sideways, and the end of
    // that line is only reachable by scrolling it. So it has to take focus: a
    // reader who cannot use a pointer has no other way there.
    committed.focus();
    await expect(committed).toHaveFocus();
  },
};

/**
 * Someone else holds the stage: the holder is named, every control is inert,
 * and the host's own save control is DISABLED rather than gone.
 *
 * The last of those is the one worth a play. A control that disappears cannot
 * say why, and the researcher is left looking for the save button rather than
 * reading the line that explains there is nothing to save. So the assertion is
 * "present, and disabled", never "absent".
 */
export const Spectating: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // Boot: the editor is on screen at all. Its own controls are read below,
    // and this is what waits for them to exist.
    const name = await canvas.findByRole('textbox', { name: 'Stage name' });

    // The holder by name, because "somebody" is what the shell falls back to
    // when the host does not say who, and this host does.
    await expect(
      await canvas.findByText(
        'Robin is editing this stage, so you can read it but not change it.',
      ),
    ).toBeInTheDocument();

    // Inert, and not merely styled that way: a disabled control is one the
    // keyboard cannot reach either.
    await expect(name).toBeDisabled();

    // Every one of them, not that one, and with no exceptions: the editor
    // renders nothing a spectator may operate. The shell disables its fields
    // through a React context rather than a `<fieldset disabled>`, so each
    // control has to read it — and one that forgets stays live beside a page
    // that says it cannot be changed. Read off the DOM rather than by role
    // because the question is which controls EXIST: a role query answers for
    // the roles it is asked about, which is the wrong shape for "and nothing
    // else".
    const controls = [
      ...canvasElement.querySelectorAll<HTMLElement>(
        'input, textarea, select, button',
      ),
    ];

    // A page that rendered no controls would satisfy the loop by vacuity.
    await expect(controls.length).toBeGreaterThan(1);
    for (const control of controls) {
      await expect(control).toBeDisabled();
    }

    const save = canvas.getByRole('button', { name: 'Save stage' });
    await expect(save).toBeInTheDocument();
    await expect(save).toBeDisabled();
  },
};

/**
 * A collaborator's revision arrives while the researcher is part-way through
 * an edit.
 *
 * Two things have to be true at once, and only one of them is obvious. The
 * editor has to SHOW the change — a form that goes on offering a one-line box
 * after somebody moved that attribute to a text area is describing a codebook
 * nobody has — and it must not take the researcher's draft away to do it. An
 * editor that reloaded the stage from the protocol on every revision would
 * pass the first half and silently discard an afternoon's work.
 *
 * The revision renames the attribute as well. The attribute's pill, in
 * the field's tab, shows the new name, and what proves the rename was not
 * echoed back into this researcher's edit is the save at the end.
 *
 * The revision is a codebook one rather than a change to this stage, because a
 * collaborator cannot revise a stage this editor holds the lock on: that is
 * what the lock is. What they can do is change something the stage points at.
 */
export const ACollaboratorRevisesTheCodebook: Story = {
  args: {
    stageId: fixtureStageId('ego-form-1'),
    // Through the package's own dispatcher, with no registry passed, so the
    // editor is the one a host would get for this interface.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor {...editor} actions={actions} />
    ),
    collaboratorRevision: {
      controlLabel: 'Rename the attribute as a collaborator',
      section: sectionId({ kind: 'codebookEgo' }),
      document: {
        variables: {
          [EGO_NAME]: {
            name: 'given_name',
            type: 'text',
            component: 'TextArea',
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // Boot, then the codebook read, as two waits: the editor mounting and the
    // form field's block resolving its attribute through the protocol cache
    // are different questions, and one budget covering both is a budget for
    // neither.
    const stageName = await canvas.findByRole('textbox', {
      name: 'Stage name',
    });
    const form = await canvas.findByRole('textbox', { name: 'Form content' });

    // A field's attribute is named in its tab, which the pointer over the
    // field shows.
    const fieldTab = () => {
      const field = form.querySelector<HTMLElement>('[data-field-id]');
      if (field === null) throw new Error('The form has no field.');
      pointAtBlock(field);
      return waitFor(() => {
        const tab = field.querySelector<HTMLElement>('[data-block-tab]');
        if (tab === null) throw new Error('The field shows no tab.');
        return tab;
      });
    };

    await waitFor(async () => {
      await expect(
        form.querySelector('[data-field-control] input'),
      ).not.toBeNull();
    });
    await expect(await fieldTab()).toHaveTextContent('ego_name');

    // The researcher's draft: typed, not saved. Nothing has been committed, so
    // the only place this value exists is the open edit.
    await userEvent.clear(stageName);
    await userEvent.type(stageName, 'About you');

    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Rename the attribute as a collaborator',
      }),
    );

    // Their change, on screen, without this editor having asked for it: the
    // new control at once, and the new name in the field's tab.
    await waitFor(async () => {
      await expect(
        form.querySelector('[data-field-control] textarea'),
      ).not.toBeNull();
    });
    await expect(await fieldTab()).toHaveTextContent('given_name');

    // And the draft is still the researcher's. Read after the revision landed
    // rather than before, which is the whole point: a re-read of the stage
    // would have put "Ego Form" back here.
    await expect(stageName).toHaveValue('About you');
    await expect(
      canvas.getByRole('status', { name: 'Save status' }),
    ).toHaveTextContent('Nothing saved yet.');

    // And it saves as the researcher left it: their draft, and nothing of the
    // collaborator's rename written back as this edit.
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “About you”.');
    });
  },
};

const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const CHROME_TYPE_FIELD = testId('story/chrome/contact-type');
const CHROME_FLAGGED_FIELD = testId('story/chrome/flagged');
/**
 * A tenth of a second of near silence as a WAV file, written in characters
 * that are each one byte, so that it can be given as a file's text.
 */
const CHROME_AUDIO = (() => {
  const bytes = (value: number, size: number) =>
    String.fromCodePoint(
      ...Array.from(
        { length: size },
        (_, index) => (value >> (8 * index)) & 0xff,
      ),
    );
  const samples = 800;
  return [
    'RIFF',
    bytes(36 + samples, 4),
    'WAVEfmt ',
    bytes(16, 4),
    bytes(1, 2),
    bytes(1, 2),
    bytes(8000, 4),
    bytes(8000, 4),
    bytes(1, 2),
    bytes(8, 2),
    'data',
    bytes(samples, 4),
    String.fromCodePoint(0x7f).repeat(samples),
  ].join('');
})();
const CHROME_SQUARE = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#7b8cde"/></svg>`;

/**
 * Every kind of block that shows a tab, among a heading and paragraphs: a
 * field at the top level and one in a branch of a logic block, the logic
 * block, audio as the last block of the branch, a picture with its corner
 * at full size and small, a video, a file that the protocol does not have,
 * and audio as the last block of the form.
 */
const CHROME_FORM = {
  type: 'AlterForm' as const,
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    form: {
      content: {
        'en-US': [
          '# Before you start',
          'Please read this before you start.',
          fieldBlockMarkdown(CHROME_TYPE_FIELD),
          `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: personVariable('contactFreq') })}, select, missing {} other {Thank you for telling us.\n\n${fieldBlockMarkdown(CHROME_FLAGGED_FIELD)}\n\n![](asset:chrome-audio)}}`,
          '![](asset:chrome-picture)',
          '![](asset:chrome-picture?size=small)',
          '![](asset:chrome-video?autoplay=false)',
          '![](asset:chrome-gone)',
          'Thank you.',
          '![](asset:chrome-audio)',
        ].join('\n\n'),
      },
      fields: [
        {
          id: CHROME_TYPE_FIELD,
          variable: personVariable('contactType'),
          prompt: { 'en-US': 'How do you know them?' },
        },
        {
          id: CHROME_FLAGGED_FIELD,
          variable: personVariable('flagged'),
          prompt: { 'en-US': 'Should we follow up?' },
        },
      ],
    },
  },
};

/**
 * No block's tab, shelf, handle or picture corner covers what the form
 * shows: another block's line, the block's own question, file or heading,
 * or the edge of the branch or the text that the block is in. Each block
 * is pointed at, and then has its settings opened in its shelf, where it has
 * any. Audio at the end of a branch or of the form has its tab moved up
 * beside it.
 */
export const BlockChromeNeverCoversContent: Story = {
  args: {
    stageId: testId('story/chrome-form'),
    stage: CHROME_FORM,
    assets: {
      'chrome-picture': {
        type: 'image',
        name: 'square.svg',
        source: 'square.svg',
      },
      'chrome-audio': {
        type: 'audio',
        name: 'welcome.wav',
        source: 'welcome.wav',
      },
      // A player over content that does not decode, as the video stories
      // draw one (`VIDEO_RESOURCE`): its element and its controls.
      'chrome-video': {
        type: 'video',
        name: 'walkthrough.mp4',
        source: 'walkthrough.mp4',
      },
    },
    assetContent: {
      'square.svg': CHROME_SQUARE,
      'welcome.wav': CHROME_AUDIO,
      'walkthrough.mp4': 'not-a-real-mp4',
    },
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={alterFormStageEditor}
        actions={actions}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form content',
    });
    const blocks = await waitFor(() => {
      const found = [
        ...editor.querySelectorAll<HTMLElement>(CHROME_BLOCK_SELECTOR),
      ];
      expect(found).toHaveLength(9);
      return found;
    });
    const host = editor.closest('[data-block-frames-host]');
    if (host === null) throw new Error('No frames');
    const checked: string[] = [];
    const measured = { chrome: 0, own: 0, others: 0 };
    const check = async (block: HTMLElement, state: string) => {
      const { problems, counts } = blockChromeProblems(editor, block);
      await expect(problems).toEqual([]);
      measured.chrome += counts.chrome;
      measured.own += counts.own;
      measured.others += counts.others;
      checked.push(`${block.textContent?.slice(0, 24) ?? ''} (${state})`);
    };
    for (const block of blocks) {
      block.scrollIntoView({ block: 'center' });
      // As the page scrolls, the browser says what is under its own pointer.
      // The block is pointed at after that, or it would be the last to say
      // where the pointer is.
      await settledAt(block);
      pointAtBlock(block);
      const tab = await waitFor(() => {
        const shown = host.querySelectorAll<HTMLElement>('[data-block-tab]');
        expect(shown).toHaveLength(1);
        const [only] = shown;
        if (only === undefined || !block.contains(only)) {
          throw new Error('The tab is another block’s');
        }
        return only;
      });
      await settledAt(tab);
      await check(block, 'pointed at');
      const settings = tab.querySelector<HTMLElement>('[data-block-action]');
      if (settings === null) continue;
      await userEvent.click(settings);
      const opened = await waitFor(() => {
        const found = block.querySelector('[data-block-shelf]');
        if (found === null) throw new Error('No settings');
        return found;
      });
      await settledAt(opened);
      await settledAt(tab);
      await check(block, 'settings open');
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(opened).not.toBeInTheDocument());
      editor.focus();
      // The selection that comes back can show or hide a field's empty hint,
      // which moves the blocks after it.
      await new Promise((resolve) => setTimeout(resolve, 50));
      await settledAt(editor);
    }
    // Every block pointed at, and the eight that have settings opened too:
    // the file that the protocol does not have has none.
    await expect(checked).toHaveLength(blocks.length + 8);
    await expect(measured.chrome).toBeGreaterThan(0);
    await expect(measured.own).toBeGreaterThan(0);
    await expect(measured.others).toBeGreaterThan(0);
  },
};
