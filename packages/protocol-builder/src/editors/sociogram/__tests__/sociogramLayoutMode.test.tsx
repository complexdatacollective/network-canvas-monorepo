import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { sociogramLayout } from '../sections/SociogramLayoutSection.tsx';

const Layout = sociogramLayout();

const openLayout = () => ({
  stageId: 'sociogram-1' as const,
  sections: <Layout />,
});

describe('how a sociogram arranges its nodes when the stage opens', () => {
  it('saves the layout the stage opened with, unchanged', async () => {
    const harness = renderStageEditor(openLayout());

    // Everything else about a sociogram belongs to sections this mount does
    // not include.
    await harness.roundTrip({
      unowned: ['subject', 'prompts', 'background', 'tooltips'],
    });
  });

  it('hands the arranging back to the participant', async () => {
    const harness = renderStageEditor(openLayout());

    await harness.user.click(
      await screen.findByRole('option', { name: /Manual mode/ }),
    );

    const saved = await harness.submit();
    expect(saved?.stageDocument.behaviours).toEqual({
      automaticLayout: false,
    });
  });
});
