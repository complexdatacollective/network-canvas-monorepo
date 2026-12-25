import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { fixtureVariableId } from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import PageContentSection from '../PageContentSection.tsx';

const SHORT = testId('condition/returning');
// An ego attribute the fixture protocol has, so the condition's rule is one
// the protocol accepts.
const RETURNING = fixtureVariableId('ego', 'ego_name');

const openEditor = () => ({
  stageId: 'information-1' as const,
  sections: <PageContentSection />,
});

describe('a page of content rather than a task', () => {
  it('is one rich-text editor holding the whole page, labelled Create or edit content in a section named Configure content', async () => {
    const harness = renderStageEditor(openEditor());

    const editor = await screen.findByRole('textbox', {
      name: 'Create or edit content',
    });
    expect(editor).toHaveTextContent('Welcome');
    expect(editor).toHaveTextContent('Welcome to this interview.');
    await waitFor(() => expect(harness.outline()).toHaveLength(1));
    expect(harness.outline()[0]).toEqual({
      title: 'Configure content',
      state: 'Finished',
    });
  });

  it('offers the toolbar for text and for putting attributes, conditional sections and media into it', async () => {
    const harness = renderStageEditor(openEditor());
    await screen.findByRole('textbox', { name: 'Create or edit content' });

    for (const name of [/^Text style:/, 'Insert']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    await harness.user.click(screen.getByRole('button', { name: 'Insert' }));
    for (const name of [
      /^Attribute/,
      /^Conditional section/,
      /^Image/,
      /^Audio/,
      /^Video/,
    ]) {
      expect(await screen.findByRole('menuitem', { name })).toBeInTheDocument();
    }
  });

  it('saves the stage it opened, unchanged', async () => {
    const harness = renderStageEditor(openEditor());

    await harness.roundTrip();
  });

  it('shows a conditional section of the page as its cases, and saves it unchanged', async () => {
    const returning = dynamicValueNameFor({
      kind: 'condition',
      conditionId: SHORT,
    });
    const harness = renderStageEditor({
      stage: {
        type: 'Information',
        fields: {
          label: 'Welcome',
          content: {
            'en-US': `# Welcome\n\n{${returning}, select, true {Thanks for coming back.} other {Welcome to this interview.}}`,
          },
          conditions: {
            [SHORT]: {
              rules: [
                {
                  id: testId('rule/returning'),
                  type: 'ego',
                  options: { attribute: RETURNING, operator: 'EXISTS' },
                },
              ],
            },
          },
        },
      },
      sections: <PageContentSection />,
    });

    const editor = await screen.findByRole('textbox', {
      name: 'Create or edit content',
    });
    await waitFor(() =>
      expect(editor.querySelectorAll('[data-section-case-view]')).toHaveLength(
        2,
      ),
    );
    expect(editor).toHaveTextContent('Thanks for coming back.');
    expect(editor).toHaveTextContent('Otherwise');
    await harness.roundTrip();
  });

  it('is refused while the page is empty', async () => {
    const harness = renderStageEditor({
      stage: {
        type: 'Information',
        fields: { label: 'Empty', content: { 'en-US': '' } },
      },
      sections: <PageContentSection />,
    });

    expect(await harness.submit()).toBeNull();
  });
});
