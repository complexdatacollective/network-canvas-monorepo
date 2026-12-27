import { afterEach, expect, it, vi } from 'vitest';

import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import sample from '@codaco/protocols/sample';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ProtocolSummaryPage from '../ProtocolSummaryPage.tsx';
import { summaryOutline } from './summaryOutline.ts';

afterEach(() => {
  vi.useRealTimers();
});

// The file was recorded from Architect's own summary, before the summary moved
// to this package. It was changed afterwards only for these reasons:
// - the order of the headings: the line with the date of the document is a
//   paragraph, and the title of a form is an h3;
// - the Label of a node type is printed on its own, before the layouts, instead
//   of in the table of dynamic attributes, and its pill has a kind of its own;
// - a rule about the participant starts with "Ego";
// - stages have no numbers, so the box that had the number of each is gone.
it('prints the sample protocol as the same document as before', async () => {
  // Local times, because the cover prints both in the time zone of the reader.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 0, 2, 3, 4, 5) });
  const lastModified = new Date(2022, 10, 22, 20, 28, 58).toISOString();

  const { container } = renderWithEditorHost(<ProtocolSummaryPage />, {
    protocol: CurrentProtocolSchema.parse({ ...sample, lastModified }),
  });

  await expect(summaryOutline(container)).toMatchFileSnapshot(
    './sampleSummary.txt',
  );
});
