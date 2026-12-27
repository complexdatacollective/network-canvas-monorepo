import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ResourcesPage from '../ResourcesPage.tsx';
import { protocolWith } from './resourcesFixture.tsx';

const image = (name: string) => ({
  type: 'image' as const,
  name,
  source: name,
});

it('marks as used every file that an Information stage shows, in every language', async () => {
  renderWithEditorHost(<ResourcesPage undoScope="whileEditing" />, {
    protocol: {
      ...protocolWith(
        {
          a: image('a.png'),
          b: { type: 'audio', name: 'b.mp3', source: 'b.mp3' },
          c: { type: 'video', name: 'c.mp4', source: 'c.mp4' },
          d: image('d.png'),
          e: image('e.png'),
        },
        [
          {
            id: testId('information'),
            type: 'Information',
            label: 'Info',
            content: {
              en: '![](asset:a)\n\n![](asset:b)\n\n![](asset:c)\n\nNot shown: `![](asset:e)`',
              fr: '![](asset:d)',
            },
          },
        ],
      ),
      localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
    },
    resources: Object.fromEntries(
      ['a', 'b', 'c', 'd', 'e'].map((id) => [id, new Blob(['content'])]),
    ),
  });

  await screen.findByRole('heading', { name: 'e.png' });
  const unused = screen
    .getAllByRole('gridcell')
    .filter((card) => card.textContent.includes('Unused'))
    .map((card) => within(card).getByRole('heading').textContent);
  expect(unused).toEqual(['e.png']);
  expect(screen.getByText('1 unused resource')).toBeInTheDocument();
});
