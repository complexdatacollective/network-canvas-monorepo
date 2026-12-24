import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { focusRouteTarget } from '../navigation/RouteFocus';
import PageHeader from './PageHeader';

const text = { headerText: 'Protocols', subHeaderText: 'All your protocols.' };

describe('PageHeader', () => {
  it('is only the heading and the line below it without actions or a status', () => {
    const { container } = render(<PageHeader {...text} />);
    const header = container.firstElementChild;
    expect(header).toHaveAttribute('class', 'mx-auto max-w-3xl');
    expect([...(header?.children ?? [])].map(({ tagName }) => tagName)).toEqual(
      ['H1', 'P'],
    );
  });

  it('shows the actions and the status, outside the heading', () => {
    render(
      <PageHeader
        {...text}
        status={<span>Draft</span>}
        actions={<button type="button">Publish</button>}
      />,
    );
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName('Protocols');
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.getByText('All your protocols.')).toBeInTheDocument();
  });

  it('has the heading that a change of route moves focus to', () => {
    render(<PageHeader {...text} />);
    focusRouteTarget();
    expect(screen.getByRole('heading', { name: 'Protocols' })).toHaveFocus();
  });

  it('keeps the attributes that it is given', () => {
    render(
      <PageHeader
        {...text}
        className="w-full"
        data-testid="header"
        actions={<button type="button">Publish</button>}
      />,
    );
    expect(screen.getByTestId('header')).toHaveAttribute('class', 'w-full');
  });
});
