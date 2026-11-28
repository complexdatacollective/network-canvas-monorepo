import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { SuperJSON } from 'superjson';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { SyntheticInterview } from '@codaco/protocol-utilities';

import StoryInterviewShell from '../../../storybook-support/StoryInterviewShell';

vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ObserverStub);
  vi.stubGlobal('IntersectionObserver', ObserverStub);
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

/**
 * An Alter Edge Form about edges between Alex, Sam and Rosalind, given as
 * `[from, to]` names, of a directed type or not.
 */
function interview(edges: [string, string][], { directed = false } = {}) {
  const si = new SyntheticInterview(1);
  const people = si.addNodeType({ name: 'Person' });
  const advice = si.addEdgeType({
    name: 'Advice',
    ...(directed ? { directed: true } : {}),
  });
  const stage = si.addStage('AlterEdgeForm', {
    subject: { entity: 'edge', type: advice.id },
  });
  const name = si.addVariableToNodeType(people.id, {
    name: 'name',
    type: 'text',
  });
  for (const person of ['Alex', 'Sam', 'Rosalind']) {
    si.addManualNode(stage.id, people.id, person, { [name.id]: person });
  }
  edges.forEach(([from, to], index) => {
    si.addManualEdge(advice.id, `edge-${index}`, from, to, {});
  });
  stage.addFormField({ component: 'TextArea', prompt: 'Describe the advice.' });
  si.addInformationStage({ title: 'After the form', text: 'Done.' });
  return SuperJSON.stringify(si.getInterviewPayload({ currentStep: 0 }));
}

const header = () => {
  const element = document.querySelector('[data-slide-header]');
  if (!(element instanceof HTMLElement)) throw new Error('No header shown');
  return element;
};

// The names in the header, in document order.
const shownPeople = () =>
  ['Alex', 'Sam', 'Rosalind']
    .filter((person) => within(header()).queryByText(person))
    .toSorted(
      (a, b) =>
        header().textContent!.indexOf(a) - header().textContent!.indexOf(b),
    );

// The answers can be given, and Next moves on, once they arrive.
const nextOnceAnswersArrive = async (
  user: ReturnType<typeof userEvent.setup>,
) => {
  await waitFor(() =>
    expect(
      screen
        .getByRole('textbox', { name: /Describe the advice/ })
        .closest('[inert]'),
    ).toBeNull(),
  );
  await user.click(screen.getByTestId('next-button'));
};

async function renderStage(rawPayload: string) {
  render(<StoryInterviewShell rawPayload={rawPayload} />, {
    wrapper: WithoutMotion,
  });
  await screen.findByRole('textbox', { name: /Describe the advice/ });
}

describe('AlterEdgeForm', () => {
  it('draws an arrowhead at the target for a directed type', async () => {
    await renderStage(interview([['Sam', 'Alex']], { directed: true }));

    expect(shownPeople()).toEqual(['Sam', 'Alex']);
    const arrowhead = header().querySelector('[data-edge-arrowhead]');
    expect(arrowhead).toBeInTheDocument();
    // The arrowhead sits after the source and before the target, pointing
    // along the reading order at the target.
    const [source, target] = [
      within(header()).getByText('Sam'),
      within(header()).getByText('Alex'),
    ];
    expect(
      source.compareDocumentPosition(arrowhead!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      target.compareDocumentPosition(arrowhead!) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    expect(within(header()).getByText('From Sam to Alex')).toHaveAttribute(
      'lang',
      'en',
    );
  });

  it('draws no arrowhead for an undirected type', async () => {
    await renderStage(interview([['Sam', 'Alex']]));

    expect(shownPeople()).toEqual(['Sam', 'Alex']);
    expect(header().querySelector('[data-edge-arrowhead]')).toBeNull();
    expect(within(header()).queryByText(/^From /)).toBeNull();
  });

  it('asks about the two edges of a reciprocal pair back to back', async () => {
    const user = userEvent.setup();
    await renderStage(
      interview(
        [
          ['Alex', 'Sam'],
          ['Alex', 'Rosalind'],
          ['Sam', 'Alex'],
        ],
        { directed: true },
      ),
    );

    expect(shownPeople()).toEqual(['Alex', 'Sam']);
    await nextOnceAnswersArrive(user);
    await waitFor(() => expect(shownPeople()).toEqual(['Sam', 'Alex']));
    await nextOnceAnswersArrive(user);
    await waitFor(() => expect(shownPeople()).toEqual(['Alex', 'Rosalind']));
  });
});
