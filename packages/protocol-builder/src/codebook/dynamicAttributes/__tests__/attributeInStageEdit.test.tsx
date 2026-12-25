import { screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import {
  fixtureProtocolSections,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import CodebookEntityEditorDialog from '../../components/CodebookEntityEditorDialog.tsx';
import { StoredAttributeEditor } from '../StoredAttributeEditor.tsx';

const NICKNAME = testId('dynamic/nickname');
const SHOWN = `Hello {${dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: NICKNAME,
})}}`;

/** Changes the text of the open stage, and opens the codebook's editors. */
function Page({ next }: Readonly<{ next: string }>) {
  const { applyOwnCommands } = useStageEditorForm();
  const [opened, setOpened] = useState<'attribute' | 'ego'>();
  return (
    <BuilderSection sectionKey="page-content" title="Page content">
      <button
        type="button"
        onClick={() =>
          applyOwnCommands([
            { op: 'set', key: 'content', value: { 'en-US': next } },
          ])
        }
      >
        Change the text
      </button>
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
    </BuilderSection>
  );
}

/** A page with the text `stored`, which its button changes to `next`. */
const openPage = async (label: string, stored: string, next: string) => {
  const harness = renderStageEditor({
    stage: {
      type: 'Information',
      fields: { label, content: { 'en-US': stored } },
    },
    sections: <Page next={next} />,
  });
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
  await harness.user.click(
    screen.getByRole('button', { name: 'Change the text' }),
  );
  return harness;
};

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
