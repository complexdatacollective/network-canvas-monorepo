import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ProblemPlaces from '../ProblemPlaces.tsx';

const places = [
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
      { key: 'other', steps: [], sentence: 'Invalid input', inEnglish: true },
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
];

describe('ProblemPlaces', () => {
  it('lists the problems under the place that has them', () => {
    render(<ProblemPlaces places={places} />);

    const problems = within(
      screen.getByRole('list', { name: 'Stage 1: Friends' }),
    ).getAllByRole('listitem');
    expect(problems.map((problem) => problem.textContent)).toEqual([
      'PromptsPrompt 2The prompt is empty.',
      'Invalid input',
    ]);
    expect(
      within(screen.getByRole('list', { name: 'Person' })).getByText(
        'Two attributes share a name.',
      ),
    ).toBeInTheDocument();
  });

  it('marks only what the validator wrote as English', () => {
    const { rerender } = render(<ProblemPlaces places={places} />);
    expect(screen.getByText('Invalid input')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('The prompt is empty.')).not.toHaveAttribute(
      'lang',
    );
    const name = screen.getByRole('heading', { name: 'Person' });
    expect(name).not.toHaveAttribute('lang');

    rerender(<ProblemPlaces places={places} namesInEnglish />);
    expect(name).toHaveAttribute('lang', 'en');
  });
});
