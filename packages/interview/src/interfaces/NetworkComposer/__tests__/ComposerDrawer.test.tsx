import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import ComposerDrawer from '../ComposerDrawer';

function renderDrawer(title: string) {
  render(
    <InterviewI18nProvider>
      <ComposerDrawer open onClose={() => undefined} title={title}>
        <p>Contents</p>
      </ComposerDrawer>
    </InterviewI18nProvider>,
  );
}

describe('ComposerDrawer', () => {
  it('is named by its title', async () => {
    renderDrawer('Alice');

    expect(
      await screen.findByRole('dialog', { name: 'Alice' }),
    ).toBeInTheDocument();
  });

  it('keeps a name for a node whose Label comes out blank, while its heading shows nothing', async () => {
    renderDrawer('');

    const drawer = await screen.findByRole('dialog', {
      name: 'Item without a name',
    });
    const heading = drawer.querySelector('h2');
    expect(heading?.textContent).toBe('Item without a name');
    expect(heading?.firstElementChild).toHaveClass('sr-only');
  });
});
