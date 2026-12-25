import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ImportRefusal, { type ImportRefusalState } from '../ImportRefusal.tsx';

const renderRefusal = (refusal: ImportRefusalState) =>
  render(
    <ImportRefusal
      refusal={refusal}
      appName="Fresco"
      actions={<button type="button">Choose another file</button>}
    />,
  );

describe('ImportRefusal', () => {
  it('lists the problems in the content under the part that has them', () => {
    renderRefusal({
      kind: 'content',
      places: [
        {
          key: 'stage-1',
          name: 'Stage 1: Friends',
          problems: [
            {
              key: 'text',
              steps: ['Prompts', 'Prompt 2'],
              sentence: 'The prompt is empty.',
              inEnglish: false,
            },
            {
              key: 'other',
              steps: [],
              sentence: 'Invalid input',
              inEnglish: true,
            },
          ],
        },
        {
          key: 'person',
          name: 'Person',
          problems: [
            {
              key: 'name',
              steps: [],
              sentence: 'Two attributes share a name.',
              inEnglish: false,
            },
          ],
        },
      ],
    });

    expect(
      screen.getByText(
        'Fresco cannot open this protocol, because it has the following problems:',
      ),
    ).toBeInTheDocument();
    const problems = within(
      screen.getByRole('list', { name: 'Stage 1: Friends' }),
    ).getAllByRole('listitem');
    expect(problems.map((problem) => problem.textContent)).toEqual([
      'PromptsPrompt 2The prompt is empty.',
      'Invalid input',
    ]);
    // The validator writes English, which a screen reader must be told.
    expect(screen.getByText('Invalid input')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('The prompt is empty.')).not.toHaveAttribute(
      'lang',
    );
    expect(
      within(screen.getByRole('list', { name: 'Person' })).getByText(
        'Two attributes share a name.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Choose another file' }),
    ).toBeInTheDocument();
  });

  it('names each file that cannot be used, and says why', () => {
    renderRefusal({
      kind: 'files',
      files: [
        { name: 'map.png', reason: 'missing' },
        { name: 'roster.csv', reason: 'unreadable' },
      ],
    });

    expect(
      screen.getByText(
        'Fresco cannot open this protocol, because it cannot use these files:',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual([
      'map.pngThis file is missing from the protocol.',
      'roster.csvThis file cannot be read.',
    ]);
  });

  it('lists two files with the same name separately', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    renderRefusal({
      kind: 'files',
      files: [
        { name: 'map.png', reason: 'missing' },
        { name: 'map.png', reason: 'unreadable' },
      ],
    });

    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual([
      'map.pngThis file is missing from the protocol.',
      'map.pngThis file cannot be read.',
    ]);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('shows the technical details of a protocol that is not valid when asked', async () => {
    renderRefusal({
      kind: 'validation',
      technicalDetails: 'stages[0]: Invalid input',
    });

    expect(
      screen.getByText(
        'Fresco cannot open this protocol, because it is not a valid protocol.',
      ),
    ).toBeInTheDocument();
    const details = screen.getByRole('button', {
      name: 'Technical details (English)',
    });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(details);
    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('stages[0]: Invalid input')).toHaveAttribute(
      'lang',
      'en',
    );
  });
});
