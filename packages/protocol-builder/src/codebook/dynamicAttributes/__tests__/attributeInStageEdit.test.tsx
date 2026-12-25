import { screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import { EditedRowContext } from '../../../form/editedRow.ts';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { FormOfItsOwnContext } from '../../../localization/useDynamicValueSite.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import {
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type RenderStageEditorOptions,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import CodebookEntityEditorDialog from '../../components/CodebookEntityEditorDialog.tsx';
import { StoredAttributeEditor } from '../StoredAttributeEditor.tsx';

const NICKNAME = testId('dynamic/nickname');
const SHOWN = `Hello {${dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: NICKNAME,
})}}`;

const en = (text: string) => ({ 'en-US': text });

/** Buttons that open the codebook's editors. */
function CodebookEditors() {
  const [opened, setOpened] = useState<'attribute' | 'ego'>();
  return (
    <>
      <button type="button" onClick={() => setOpened('attribute')}>
        Open the attribute
      </button>
      <button type="button" onClick={() => setOpened('ego')}>
        Open the ego
      </button>
      {opened === 'attribute' && (
        <StoredAttributeEditor
          open
          onClose={() => setOpened(undefined)}
          owner={{ entity: 'ego' }}
          attributeId={NICKNAME}
        />
      )}
      {opened === 'ego' && (
        <CodebookEntityEditorDialog
          session={{ key: 'ego', open: true, entity: 'ego', mode: 'edit' }}
          onClose={() => setOpened(undefined)}
          onExitComplete={() => undefined}
        />
      )}
    </>
  );
}

/** Changes the text of the open stage. */
function Page({ next }: Readonly<{ next: string }>) {
  const { applyOwnCommands } = useStageEditorForm();
  return (
    <BuilderSection sectionKey="page-content" title="Page content">
      <button
        type="button"
        onClick={() =>
          applyOwnCommands([{ op: 'set', key: 'content', value: en(next) }])
        }
      >
        Change the text
      </button>
      <CodebookEditors />
    </BuilderSection>
  );
}

/** Opens `options` in a protocol whose ego has the dynamic attribute. */
const openStage = async (options: RenderStageEditorOptions) => {
  const harness = renderStageEditor(options);
  harness.receiveCodebookUpdate({
    ego: {
      ...fixtureProtocolSections()[sectionId({ kind: 'codebookEgo' })],
      dynamicAttributes: {
        [NICKNAME]: {
          name: 'nickname',
          type: 'text',
          value: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'ego',
              variableId: fixtureVariableId('ego', 'ego_name'),
            }),
          },
        },
      },
    },
  });
  await harness.opened();
  await waitFor(() =>
    expect(
      harness.editorCodebook().ego?.dynamicAttributes?.[NICKNAME],
    ).toBeDefined(),
  );
  return harness;
};

/** A page with the text `stored`, which its button changes to `next`. */
const openPage = async (label: string, stored: string, next: string) => {
  const harness = await openStage({
    stage: { type: 'Information', fields: { label, content: en(stored) } },
    sections: <Page next={next} />,
  });
  await harness.user.click(
    screen.getByRole('button', { name: 'Change the text' }),
  );
  return harness;
};

const TYPE_LOCKED =
  'The type cannot be changed, because this attribute is used by the stage “Welcome”.';

/** Opens the attribute, and answers with its dialog. */
const openAttribute = async (user: StageEditorHarness['user']) => {
  await user.click(screen.getByRole('button', { name: 'Open the attribute' }));
  return within(
    await screen.findByRole('dialog', {
      name: 'Dynamic attribute for the ego',
    }),
  );
};

const PERSON = fixtureTypeId('node', 'person');

/** A prompt's dialog, whose button makes the prompt show the attribute. */
function PromptEditor() {
  const setFieldValue = useFormStore((state) => state.setFieldValue);
  return (
    <>
      <Field name="text" label="Text" component={LocalizedInputField} />
      <button type="button" onClick={() => setFieldValue('text', en(SHOWN))}>
        Show the attribute
      </button>
      <button type="button" onClick={() => setFieldValue('text', en('Hello'))}>
        Hide the attribute
      </button>
      <CodebookEditors />
    </>
  );
}

/** A name generator with one prompt, whose dialog is open. */
const openPrompt = async (text: string) => {
  const harness = await openStage({
    stage: {
      type: 'NameGenerator',
      fields: {
        label: 'Welcome',
        subject: { entity: 'node', types: [PERSON] },
        prompts: [{ id: testId('prompt'), text: en(text) }],
      },
    },
    sections: (
      <>
        <PromptsSection
          PromptEditor={PromptEditor}
          PromptPreview={() => <span>Prompt</span>}
          requiresSubject={false}
        />
        <CodebookEditors />
      </>
    ),
  });
  await harness.user.click(screen.getByRole('button', { name: 'Edit prompt' }));
  const prompt = within(await screen.findByRole('dialog'));
  return { user: harness.user, prompt };
};

describe('a dynamic attribute, opened from a prompt that is not saved', () => {
  it('keeps its type, and cannot be deleted, while the prompt shows it', async () => {
    const { user, prompt } = await openPrompt('Hello');
    const free = await openAttribute(user);
    expect(free.queryByText(TYPE_LOCKED)).toBeNull();
    await user.click(free.getByRole('button', { name: 'Cancel' }));

    await user.click(
      await prompt.findByRole('button', { name: 'Show the attribute' }),
    );
    const locked = await openAttribute(user);
    expect(locked.getByText(TYPE_LOCKED)).toBeInTheDocument();
    await user.click(locked.getByRole('button', { name: 'Cancel' }));

    await user.click(
      await screen.findByRole('button', { name: 'Open the ego' }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: 'Delete dynamic attribute nickname',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“nickname” cannot be deleted, because it is used by the stage “Welcome”. Remove it from there first.',
    );
  });

  it('is free again once the prompt is cancelled', async () => {
    const { user, prompt } = await openPrompt('Hello');
    await user.click(
      prompt.getByRole('button', { name: 'Show the attribute' }),
    );
    await user.click(prompt.getByRole('button', { name: 'Cancel' }));
    await user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const free = await openAttribute(user);
    expect(free.queryByText(TYPE_LOCKED)).toBeNull();
  });

  it('keeps its type while the saved prompt shows it, which Cancel would leave', async () => {
    const { user, prompt } = await openPrompt(SHOWN);
    await user.click(
      prompt.getByRole('button', { name: 'Hide the attribute' }),
    );

    const locked = await openAttribute(user);
    expect(locked.getByText(TYPE_LOCKED)).toBeInTheDocument();
  });

  it('keeps its type while an unsaved field of a Network Composer form shows it', async () => {
    // No attribute and no input control have been chosen for it yet.
    const field = { id: testId('field'), label: en(SHOWN) };
    const { user } = await openStage({
      stage: {
        type: 'NetworkComposer',
        fields: {
          label: 'Welcome',
          nodes: [
            { id: testId('entry'), subject: { entity: 'node', type: PERSON } },
          ],
        },
      },
      // The form is a list of its own, by a name that the stage does not have.
      sections: (
        <FormOfItsOwnContext value={{ entity: 'node', type: PERSON }}>
          <EditedRowContext
            value={{
              listPath: ['composer-node-form'],
              read: () => field,
              committed: () => field,
            }}
          >
            <CodebookEditors />
          </EditedRowContext>
        </FormOfItsOwnContext>
      ),
    });

    const locked = await openAttribute(user);
    expect(locked.getByText(TYPE_LOCKED)).toBeInTheDocument();
  });
});

describe('a dynamic attribute, opened from a stage that is not saved', () => {
  it.each([
    ['Welcome', 'the stage “Welcome”'],
    ['', 'this stage'],
  ])(
    'keeps its type, and cannot be deleted, while the text of the stage (named “%s”) shows it',
    async (label, place) => {
      const { user } = await openPage(label, 'Hello', SHOWN);
      await user.click(
        screen.getByRole('button', { name: 'Open the attribute' }),
      );
      const dialog = within(
        await screen.findByRole('dialog', {
          name: 'Dynamic attribute for the ego',
        }),
      );
      expect(
        dialog.getByText(
          `The type cannot be changed, because this attribute is used by ${place}.`,
        ),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Cancel' }));

      await user.click(screen.getByRole('button', { name: 'Open the ego' }));
      await user.click(
        await screen.findByRole('button', {
          name: 'Delete dynamic attribute nickname',
        }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        `“nickname” cannot be deleted, because it is used by ${place}. Remove it from there first.`,
      );
    },
  );

  it('is free to change once the stage no longer shows it, although the saved stage does', async () => {
    const { user } = await openPage('Welcome', SHOWN, 'Hello');
    await user.click(
      screen.getByRole('button', { name: 'Open the attribute' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Dynamic attribute for the ego',
      }),
    );
    expect(dialog.getByRole('combobox', { name: /^Type/ })).toBeEnabled();
    expect(dialog.queryByText(/cannot be changed/)).toBeNull();
  });
});
