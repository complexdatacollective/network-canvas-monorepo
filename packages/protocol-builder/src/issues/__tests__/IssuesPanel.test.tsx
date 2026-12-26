import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  PROTOCOL_WITH_ISSUES,
  PROTOCOL_WITHOUT_ISSUES,
} from '../../testing/issueProtocols.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import IssuesPanel from '../IssuesPanel.tsx';
import ProtocolIssueList from '../ProtocolIssueList.tsx';
import { useIssuesLabel, useProtocolIssues } from '../useProtocolIssues.ts';
import type { StageIssues } from '../useStageIssues.tsx';
import { replaceProtocol } from './replaceProtocol.ts';

const NOTES_HEADING = 'Notes about the whole protocol';

const NOTE_TITLES = [
  'Using a testing Mapbox token',
  'No stage places some nodes in a layout',
  '2 unused resources',
  'Not everything is translated yet',
  'Participants can’t choose a language',
];

/** The button of an app: present only while there is an issue. */
const IssuesButton = () => {
  const { count } = useProtocolIssues();
  const label = useIssuesLabel(count);
  return count === 0 ? null : <button type="button">{label}</button>;
};

const renderPanel = (
  protocol: CurrentProtocol,
  props: Parameters<typeof IssuesPanel>[0] = {},
) => renderWithEditorHost(<IssuesPanel {...props} />, { protocol });

const STAGE: StageIssues = {
  rows: [{ id: 'one', place: 'Title', issue: 'This field is required.' }],
  elsewhere: [],
};

describe('useProtocolIssues', () => {
  it('counts nothing, so no button is shown, for a protocol with no issue', () => {
    renderWithEditorHost(<IssuesButton />, {
      protocol: PROTOCOL_WITHOUT_ISSUES,
    });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('counts each note that is shown, and follows the protocol', async () => {
    const host = createMemoryEditorHost({ protocol: PROTOCOL_WITH_ISSUES });
    renderWithEditorHost(<IssuesButton />, { host });
    expect(
      screen.getByRole('button', { name: `${NOTE_TITLES.length} issues` }),
    ).toBeInTheDocument();

    await act(() => replaceProtocol(host, PROTOCOL_WITHOUT_ISSUES));

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('ProtocolIssueList', () => {
  it('lists every note of a protocol that has the problems', () => {
    renderWithEditorHost(<ProtocolIssueList />, {
      protocol: PROTOCOL_WITH_ISSUES,
    });

    for (const title of NOTE_TITLES) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it('lists none of them for a protocol that does not', () => {
    renderWithEditorHost(<ProtocolIssueList />, {
      protocol: PROTOCOL_WITHOUT_ISSUES,
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('IssuesPanel', () => {
  it('counts the notes in its heading, without a heading for them alone', () => {
    renderPanel(PROTOCOL_WITH_ISSUES);

    expect(screen.getByText('5 issues')).toBeInTheDocument();
    expect(screen.queryByText(NOTES_HEADING)).not.toBeInTheDocument();
  });

  it('puts the notes under their own heading after the stage’s issues', () => {
    renderPanel(PROTOCOL_WITH_ISSUES, { stage: STAGE });

    expect(screen.getByText('6 issues')).toBeInTheDocument();
    expect(screen.getByTestId('issue')).toHaveTextContent(
      'Title - This field is required.',
    );
    expect(screen.getByText(NOTES_HEADING)).toBeInTheDocument();
  });

  it('lists only the stage’s issues for a protocol with no notes', () => {
    renderPanel(PROTOCOL_WITHOUT_ISSUES, { stage: STAGE });

    expect(screen.getByText('1 issue')).toBeInTheDocument();
    expect(screen.queryByText(NOTES_HEADING)).not.toBeInTheDocument();
  });

  it('tells the app that a link in a note was followed, so that it can close the panel', () => {
    const onNavigate = vi.fn();
    const { host } = renderPanel(PROTOCOL_WITH_ISSUES, { onNavigate });

    fireEvent.click(
      screen.getByRole('link', { name: 'Go to the Resource Library' }),
    );
    expect(onNavigate).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole('link', { name: 'Show missing translations' }),
    );
    expect(onNavigate).toHaveBeenCalledTimes(2);
    expect(host.places).toHaveLength(2);
  });
});
