import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { informationStage } from '@codaco/protocol-validation';

import { informationStageEditor } from '../../editors/information/InformationStageEditor.ts';
import { declaredDynamicValueSite } from '../../testing/declaredDynamicValueSite.ts';
import { fieldAround } from '../../testing/fieldAround.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

/**
 * Whether a text field offers to insert a value follows the site its schema
 * declares: a stage's name is plain text that no value can be shown in, and its
 * page content may show values.
 */
describe('the Attribute menu', () => {
  it('is declared by the schema for the content and not for the label', () => {
    expect(() => declaredDynamicValueSite(informationStage, ['label'])).toThrow(
      'No localized text is declared at label.',
    );
    expect(declaredDynamicValueSite(informationStage, ['content'])).toBe(
      'stageText',
    );
  });

  it('is absent from a stage label and present on the page content', async () => {
    const { user } = renderStageEditor({
      stageId: 'information-1',
      editor: informationStageEditor.Information,
    });

    const label = fieldAround(
      await screen.findByRole('textbox', { name: 'Stage name' }),
    );
    const content = fieldAround(
      await screen.findByRole('textbox', { name: 'Create or edit content' }),
    );

    expect(within(label).queryByRole('button', { name: 'Insert' })).toBeNull();
    await user.click(within(content).getByRole('button', { name: 'Insert' }));
    expect(
      await screen.findByRole('menuitem', { name: /^Attribute/ }),
    ).toBeInTheDocument();
  });
});
