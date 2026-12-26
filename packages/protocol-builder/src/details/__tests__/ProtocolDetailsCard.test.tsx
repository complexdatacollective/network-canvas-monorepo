import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, useLayoutEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorAccess, EditOutcome } from '../../host/editorHost.ts';
import { useEditorReadOnly } from '../../host/EditorHostProvider.tsx';
import { PROTOCOL_NAME_MAX_LENGTH } from '../../protocolFile/protocolName.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ProtocolDetailsCard from '../ProtocolDetailsCard.tsx';

vi.mock('@codaco/fresco-ui/reducedMotion', () => ({
  usePrefersReducedMotion: () => true,
}));

const protocol: CurrentProtocol = {
  name: 'Original protocol',
  description: 'Original description',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {},
};

const READ_ONLY: EditorAccess = {
  state: 'readOnly',
  reason: { kind: 'ownOtherTab' },
};

const renderCard = (initialName?: string, access?: EditorAccess) =>
  renderWithEditorHost(<ProtocolDetailsCard background={null} />, {
    protocol:
      initialName === undefined ? protocol : { ...protocol, name: initialName },
    access,
  }).host;

const saved = (host: MemoryEditorHost) => host.protocol.getSnapshot().protocol;

/** A change that the card did not make, such as an undo. */
const changeElsewhere = (
  host: MemoryEditorHost,
  details: Readonly<{ name?: string; description?: string }>,
) =>
  act(async () => {
    await host.edit({ type: 'setDetails', ...details });
  });

const nameControl = () =>
  screen.getByRole('textbox', { name: 'Protocol name' });

const allowanceElement = () => {
  const describedBy = nameControl().getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  const element = document.getElementById(describedBy!);
  expect(element).toBeTruthy();
  return element!;
};

const allowanceText = () => allowanceElement().textContent;

// `toHaveTextContent('')` is a substring check, so it passes against ANY
// content — silence is the one thing that matcher cannot assert. Equality on
// the text is what actually fails when the region is still holding a message.
const expectStatusSilent = () =>
  expect(screen.getByRole('status').textContent).toBe('');

// jsdom applies no stylesheet, so `sr-only` is asserted as the class it is.
// What it means in the browser — a 1x1 clipped box — is measured for real in
// `e2e/specs/responsive.spec.ts`, which reads the element's bounding box.
const SCREEN_READER_ONLY = 'sr-only';

const TOO_LONG_MESSAGE = `Protocol names are limited to ${PROTOCOL_NAME_MAX_LENGTH} characters.`;

// A ZWJ family emoji: 1 grapheme, 8 UTF-16 code units. Any cap that counts
// `value.length` charges 8 for it, which is exactly what #1397's emoji names
// must not be penalised by.
const FAMILY = '🧑‍🤝‍🧑';

describe('ProtocolDetailsCard', () => {
  it('normalizes newlines and commits the protocol name on Enter or blur', () => {
    const host = renderCard();
    const name = screen.getByRole('textbox', {
      name: 'Protocol name',
    });

    fireEvent.change(name, { target: { value: '  Renamed\nprotocol  ' } });
    expect(name).toHaveValue('  Renamed protocol  ');

    name.focus();
    fireEvent.keyDown(name, { key: 'Enter', code: 'Enter' });

    expect(document.activeElement).not.toBe(name);
    expect(saved(host).name).toBe('Renamed protocol');

    fireEvent.change(name, { target: { value: '  Blur commit  ' } });
    fireEvent.blur(name);

    expect(saved(host).name).toBe('Blur commit');
  });

  // Schema 9 refuses them in a protocol's name. They are invisible, so they
  // are removed as they arrive rather than explained.
  it('removes characters that XML cannot store as the name is typed or pasted', () => {
    const host = renderCard();
    const name = screen.getByRole('textbox', { name: 'Protocol name' });
    const bell = String.fromCharCode(0x7);
    const nonCharacter = String.fromCharCode(0xffff);

    fireEvent.change(name, {
      target: { value: `Friend${bell}ship study${nonCharacter}` },
    });
    expect(name).toHaveValue('Friendship study');

    fireEvent.blur(name);
    expect(saved(host).name).toBe('Friendship study');
  });

  it('keeps the stored name when an edit contained only those characters', () => {
    const host = renderCard();
    const name = screen.getByRole('textbox', { name: 'Protocol name' });

    fireEvent.change(name, { target: { value: String.fromCharCode(0x7) } });
    fireEvent.blur(name);

    expect(name).toHaveValue('Original protocol');
    expect(saved(host).name).toBe('Original protocol');
  });

  it('rolls a blank protocol name back to the stored value', () => {
    const host = renderCard();
    const name = screen.getByRole('textbox', {
      name: 'Protocol name',
    });

    fireEvent.change(name, { target: { value: ' \n ' } });
    fireEvent.blur(name);

    expect(name).toHaveValue('Original protocol');
    expect(saved(host).name).toBe('Original protocol');
  });

  // A whitespace-only edit trims back to the value already stored, so neither
  // the blank-name rollback above nor the dispatch guard below fires. Nothing
  // wrong reaches the store — but unless blur resyncs the control, it keeps the
  // untrimmed string, and every measurement taken from that phantom value (the
  // heading size tier, the remaining-character readout, the counter's
  // visibility) describes a name that was never saved.
  it('resyncs the control when a whitespace-only edit trims back to the stored name', () => {
    // 64 graphemes sits exactly on a heading size step, so one phantom space
    // left in the value would move the heading a whole size (see the
    // ProtocolDetailsCard story).
    const name = 'A'.repeat(64);
    const host = renderCard(name);

    fireEvent.change(nameControl(), { target: { value: `${name} ` } });
    fireEvent.blur(nameControl());

    expect(nameControl()).toHaveValue(name);
    expect(allowanceText()).toBe(
      `${PROTOCOL_NAME_MAX_LENGTH - 64} of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
    );
    expect(saved(host).name).toBe(name);
  });

  // Pinned because nothing pinned it: this guard lives in the same JSX block
  // #1397 rewrote wholesale, so a textual merge that took either side intact
  // would have dropped it in silence. The timeline's own structural no-op guard
  // (#1396) means the lost history point would not have shown up in state
  // either — only an assertion on what the host was given catches it, so that is what this
  // makes. Clicking into the name to read it, or tabbing past it, is not an
  // edit and must not be dispatched as one.
  it('does not send a rename when the field is entered and left unchanged', () => {
    const host = renderCard();
    const name = nameControl();
    name.focus();
    fireEvent.blur(name);

    expect(host.operations).toEqual([]);

    // The positive control: an edit that IS one still commits, so the guard
    // cannot pass by refusing everything.
    fireEvent.change(name, { target: { value: 'Actually renamed' } });
    fireEvent.blur(name);

    expect(host.operations).toEqual([
      { type: 'setDetails', name: 'Actually renamed' },
    ]);
    expect(saved(host).name).toBe('Actually renamed');
  });

  it('commits the description on blur and synchronizes real external changes', async () => {
    const host = renderCard();
    const description = screen.getByRole('textbox', {
      name: 'Protocol description',
    });

    fireEvent.change(description, {
      target: { value: 'A description still being edited' },
    });

    await changeElsewhere(host, { name: 'External name update' });

    expect(description).toHaveValue('A description still being edited');

    fireEvent.blur(description);
    expect(saved(host).description).toBe('A description still being edited');

    await changeElsewhere(host, { description: 'External description' });

    expect(description).toHaveValue('External description');
  });

  // #1397. The filed defect: `field-sizing: content` with no `max-height` made
  // the control's height a pure function of the stored value, so a 342-character
  // name measured 703px inside a 720px viewport and put the timeline's first row
  // at y=1189. jsdom does no layout, so the pixel proof lives in
  // `e2e/specs/responsive.spec.ts`, along with the height bound and the name's
  // own text direction; the size steps, as stored and as typed, are measured
  // by the "Name Size Steps" stories. What is left here is the stored value.
  it('keeps a legacy name the cap never saw whole', () => {
    // Arrives from IndexedDB / an imported .netcanvas, over the limit.
    renderCard('م'.repeat(342));
    expect(nameControl()).toHaveValue('م'.repeat(342));
  });

  describe('the protocol name length limit', () => {
    it('refuses an edit that pushes the name past the limit and announces why', () => {
      const host = renderCard('Short name');

      fireEvent.change(nameControl(), {
        target: { value: 'A'.repeat(PROTOCOL_NAME_MAX_LENGTH) },
      });
      expect(nameControl()).toHaveValue('A'.repeat(PROTOCOL_NAME_MAX_LENGTH));

      fireEvent.change(nameControl(), {
        target: { value: 'A'.repeat(PROTOCOL_NAME_MAX_LENGTH + 1) },
      });

      // The refused keystroke leaves no text behind, so nothing over-limit can
      // reach the store on the next blur.
      expect(nameControl()).toHaveValue('A'.repeat(PROTOCOL_NAME_MAX_LENGTH));
      expect(screen.getByRole('status')).toHaveTextContent(TOO_LONG_MESSAGE);

      fireEvent.blur(nameControl());
      expect(saved(host).name).toBe('A'.repeat(PROTOCOL_NAME_MAX_LENGTH));
    });

    it('refuses an over-limit paste without silently truncating it', () => {
      renderCard('Short name');

      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });

      // Neither accepted nor cut down to 100: the previous value stands, so the
      // researcher's clipboard content is never half-committed.
      expect(nameControl()).toHaveValue('Short name');
      expect(screen.getByRole('status')).toHaveTextContent(TOO_LONG_MESSAGE);

      // ...and the refusal is on screen, not only in the live region. A
      // `role="status"` message inside `sr-only` is a 1x1 clipped box: a
      // sighted researcher pasting a long study title would see the paste
      // simply not happen, with no error, no counter and no change of any kind.
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);
    });

    it('shows a refused edit on screen and clears it once an edit is accepted', () => {
      renderCard('Wave 2 pilot');

      // Twelve graphemes — 88 remaining. The counter is deliberately silent
      // chrome at this distance from the limit, which is precisely why the
      // refusal below needs to bring its own visible channel.
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);

      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });

      expect(nameControl()).toHaveValue('Wave 2 pilot');
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);

      // The next accepted edit resolves it: the message goes, and the line
      // falls back to being the control's silent description rather than
      // leaving a refusal sitting under a name that is now perfectly fine.
      fireEvent.change(nameControl(), { target: { value: 'Wave 3 pilot' } });
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);
      expect(allowanceText()).toBe(
        `${PROTOCOL_NAME_MAX_LENGTH - 12} of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
    });

    // The counterweight to the blur-resync tests below: blur must correct what
    // the value made false, and only that. A refusal is not a measurement of
    // the value — it says an edit was rejected, and trimming whitespace off the
    // value the researcher was left with does not make that untrue. Clearing
    // notices wholesale on blur would delete the only visible evidence that a
    // paste was dropped, at the exact moment the researcher looks away.
    it('keeps a refusal on screen when blur trims the value it was refused against', () => {
      renderCard('Wave 2 pilot');

      // Accepted, and leaves trailing whitespace for blur to trim.
      fireEvent.change(nameControl(), { target: { value: 'Wave 2 pilot ' } });
      // Refused, so the value stays as it was and the refusal is painted.
      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);

      fireEvent.blur(nameControl());

      expect(nameControl()).toHaveValue('Wave 2 pilot');
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);

      // ...and the next accepted edit still resolves it, as it always has.
      fireEvent.change(nameControl(), { target: { value: 'Wave 3 pilot' } });
      expect(allowanceElement()).not.toHaveTextContent(TOO_LONG_MESSAGE);
    });

    // The test above trims back to the name already stored, so its blur never
    // dispatches — and a refusal that survives `resyncNameChannels` is not yet
    // safe. The moment the blur DOES commit a rename, the store's `name`
    // changes, the synchronisation effect runs, and its unconditional
    // `setNotice(null)` deletes the refusal after the fact: exactly the case
    // the survival rule was written for, reached by the other door. A genuine
    // rename that also carries whitespace is what walks through it.
    it('keeps a refusal on screen when blur commits a genuine rename', () => {
      const host = renderCard('Wave 2 pilot');

      // Accepted, a real rename, and carrying whitespace for blur to trim — so
      // the dispatch guard fires rather than declining.
      fireEvent.change(nameControl(), { target: { value: 'Wave 3 pilot ' } });
      // Refused, so the value stays as it was and the refusal is painted.
      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);

      fireEvent.blur(nameControl());

      // The rename commits...
      expect(saved(host).name).toBe('Wave 3 pilot');
      expect(nameControl()).toHaveValue('Wave 3 pilot');
      // ...and the researcher can still see that their paste was dropped.
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);

      // ...and the next accepted edit still resolves it, as it always has.
      fireEvent.change(nameControl(), { target: { value: 'Wave 4 pilot' } });
      expect(allowanceElement()).not.toHaveTextContent(TOO_LONG_MESSAGE);
    });

    // The negative control for the two above. A refusal survives a rename this
    // component committed itself, because the researcher is still looking at
    // the value they were refused against. An EXTERNAL rename replaces that
    // value outright, so the refusal stops describing anything on screen and
    // has to go — which is why the fix is a provenance test and not the
    // deletion of the effect's `setNotice(null)`.
    it('clears a refusal when an external rename replaces the value it was refused against', async () => {
      const host = renderCard('Wave 2 pilot');

      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);

      await changeElsewhere(host, { name: 'Renamed elsewhere' });

      expect(nameControl()).toHaveValue('Renamed elsewhere');
      expect(allowanceElement()).not.toHaveTextContent(TOO_LONG_MESSAGE);
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);
      expectStatusSilent();
    });

    // ...and the provenance test has to be spent when it is used, not left
    // standing as a string comparison. Undo/redo makes the collision real: the
    // name this component committed comes back through the store later, from
    // somewhere else entirely. Same string, different provenance — the refusal
    // must clear, because the second arrival is an external rename like any
    // other.
    it('clears a refusal when an external rename carries the name the researcher last committed', async () => {
      const host = renderCard('Wave 2 pilot');

      // A self-initiated commit: 'Wave 3 pilot' is now the string the component
      // has recognised as its own — once.
      fireEvent.change(nameControl(), { target: { value: 'Wave 3 pilot' } });
      fireEvent.blur(nameControl());
      expect(saved(host).name).toBe('Wave 3 pilot');

      // Something else moves the name away...
      await changeElsewhere(host, { name: 'Wave 4 pilot' });

      fireEvent.change(nameControl(), { target: { value: 'B'.repeat(300) } });
      expect(allowanceElement()).toHaveTextContent(TOO_LONG_MESSAGE);

      // ...and then brings that exact string back. The researcher did not
      // commit this one.
      await changeElsewhere(host, { name: 'Wave 3 pilot' });

      expect(nameControl()).toHaveValue('Wave 3 pilot');
      expect(allowanceElement()).not.toHaveTextContent(TOO_LONG_MESSAGE);
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);
      expectStatusSilent();
    });

    it('keeps a legacy over-limit name editable downward', () => {
      const legacy = 'م'.repeat(342);
      const host = renderCard(legacy);

      // Adding to it is refused...
      fireEvent.change(nameControl(), { target: { value: `${legacy}م` } });
      expect(nameControl()).toHaveValue(legacy);

      // ...but every edit that does not make it longer is accepted, so the name
      // that triggered the bug can always be shortened. A predicate of
      // "reject anything over the limit" would trap it forever.
      fireEvent.change(nameControl(), {
        target: { value: legacy.slice(0, 200) },
      });
      expect(nameControl()).toHaveValue('م'.repeat(200));
      expect(allowanceText()).toBe(
        `100 characters over the ${PROTOCOL_NAME_MAX_LENGTH} character limit`,
      );

      fireEvent.change(nameControl(), { target: { value: 'Renamed' } });
      fireEvent.blur(nameControl());
      expect(saved(host).name).toBe('Renamed');
    });

    it('counts an emoji sequence as one character, so an emoji name reaches the full limit', () => {
      const host = renderCard('Short name');
      const emojiName = FAMILY.repeat(PROTOCOL_NAME_MAX_LENGTH);
      expect(emojiName.length).toBe(PROTOCOL_NAME_MAX_LENGTH * 8);

      fireEvent.change(nameControl(), { target: { value: emojiName } });

      // A `value.length` cap would have refused this at the 13th emoji.
      expect(nameControl()).toHaveValue(emojiName);

      fireEvent.change(nameControl(), {
        target: { value: emojiName + FAMILY },
      });
      expect(nameControl()).toHaveValue(emojiName);

      fireEvent.blur(nameControl());
      expect(saved(host).name).toBe(emojiName);
    });
  });

  describe('communicating the limit', () => {
    it('describes the remaining allowance on the control at all times', () => {
      renderCard('Short name');
      expect(allowanceText()).toBe(
        `${PROTOCOL_NAME_MAX_LENGTH - 10} of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );

      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(95) } });
      expect(allowanceText()).toBe(
        `5 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
    });

    it('paints the counter from the same count at which it starts announcing', () => {
      renderCard('Short name');
      const status = screen.getByRole('status');

      // 21 remaining: one short of the first announcement threshold, so
      // neither channel says anything.
      fireEvent.change(nameControl(), {
        target: { value: 'A'.repeat(PROTOCOL_NAME_MAX_LENGTH - 21) },
      });
      expectStatusSilent();
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);

      // 20 remaining: the live region speaks. The counter has to appear at the
      // SAME count — a screen reader being told the allowance while the
      // sighted counter is still hidden is two different products.
      fireEvent.change(nameControl(), {
        target: { value: 'A'.repeat(PROTOCOL_NAME_MAX_LENGTH - 20) },
      });
      expect(status).toHaveTextContent(
        `20 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);
    });

    it('announces the allowance only as it crosses a threshold', () => {
      renderCard('Short name');
      const status = screen.getByRole('status');

      // Far from the limit: nothing to say.
      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(50) } });
      expectStatusSilent();

      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(85) } });
      expect(status).toHaveTextContent(
        `15 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );

      // Same threshold band: silence, rather than one announcement per
      // keystroke flooding the screen reader.
      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(86) } });
      expectStatusSilent();

      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(93) } });
      expect(status).toHaveTextContent(
        `7 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
    });

    it('does not announce a rename that the researcher did not type', async () => {
      const host = renderCard('Short name');

      await changeElsewhere(host, { name: 'A'.repeat(99) });

      expect(nameControl()).toHaveValue('A'.repeat(99));
      expectStatusSilent();
      expect(allowanceText()).toBe(
        `1 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
    });

    // The value is only one of three channels a whitespace-only edit moves.
    // The two tests immediately below cover the other two — the notice and the
    // announcement baseline — and their fixtures are chosen to sit INSIDE an
    // announcement band: the resync test further up uses a 64-grapheme name,
    // where 36 and 35 remaining both fall short of every threshold, so `notice`
    // stays null throughout it and neither channel is ever live enough to go
    // stale.
    it('leaves the description agreeing with the value after a whitespace-only blur', () => {
      // 79 graphemes — 21 remaining, one short of the first threshold, so the
      // single phantom space is a threshold crossing and sets `notice`.
      const name = 'A'.repeat(79);
      renderCard(name);
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);

      fireEvent.change(nameControl(), { target: { value: `${name} ` } });
      expect(allowanceText()).toBe(
        `20 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
      expect(allowanceElement()).not.toHaveClass(SCREEN_READER_ONLY);

      fireEvent.blur(nameControl());

      // The description renders the notice IN PREFERENCE to the live count and
      // is the control's own `aria-describedby`, so a notice left on the
      // phantom's reading has the control describing itself as a name it does
      // not hold — and forces the counter into view at a count that has not
      // earned it. Resyncing only the value moves the phantom out of the field
      // and into the description.
      expect(nameControl()).toHaveValue(name);
      expect(allowanceText()).toBe(
        `21 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
      expect(allowanceElement()).toHaveClass(SCREEN_READER_ONLY);
      expectStatusSilent();
    });

    it('still announces the next genuine crossing after a whitespace-only blur', () => {
      // 89 graphemes — 11 remaining, inside the 20 band. The phantom space
      // crosses into the 10 band, which is what moves the baseline.
      const name = 'A'.repeat(89);
      renderCard(name);
      const status = screen.getByRole('status');

      fireEvent.change(nameControl(), { target: { value: `${name} ` } });
      expect(status).toHaveTextContent(
        `10 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );

      fireEvent.blur(nameControl());
      expect(nameControl()).toHaveValue(name);

      // Blur put the value back in the 20 band, so a real 90th character
      // crosses into the 10 band for the first time and has to speak. A
      // baseline still sitting on the phantom's band reads this as the band it
      // is already in and says nothing: the announcement is lost to a space
      // typed and trimmed minutes earlier.
      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(90) } });
      expect(status).toHaveTextContent(
        `10 of ${PROTOCOL_NAME_MAX_LENGTH} characters remaining`,
      );
    });

    // The blank-name rollback is the same resync in the other direction, and it
    // strands the baseline the other way round: outside every band rather than
    // inside a tighter one, so the next edit announces something the researcher
    // has not crossed instead of swallowing something they have.
    it('re-baselines the announcement after a blank name is rolled back', () => {
      // 89 graphemes — 11 remaining, inside the 20 band.
      const name = 'A'.repeat(89);
      renderCard(name);

      // Selecting the whole name and typing over it drops the count to 1, far
      // outside every band. Blur rolls the value back, and the baseline has to
      // come back with it.
      fireEvent.change(nameControl(), { target: { value: ' ' } });
      fireEvent.blur(nameControl());
      expect(nameControl()).toHaveValue(name);

      // Shortening to 85 stays inside the 20 band, so it crosses nothing and
      // must stay silent. Against a baseline left on the abandoned blank draft
      // it reads as a fresh crossing and announces an allowance the researcher
      // has been sitting inside all along.
      fireEvent.change(nameControl(), { target: { value: 'A'.repeat(85) } });
      expectStatusSilent();
    });
  });
});

describe('ProtocolDetailsCard when saving takes time or fails', () => {
  const descriptionControl = () =>
    screen.getByRole('textbox', { name: 'Protocol description' });

  const renderWithEdit = (
    edit: (memory: MemoryEditorHost) => MemoryEditorHost['edit'],
  ) => {
    const memory = createMemoryEditorHost({ protocol });
    const host = { ...memory, memory, edit: edit(memory) };
    renderWithEditorHost(<ProtocolDetailsCard background={null} />, { host });
    return host;
  };

  const FAILED: EditOutcome = { status: 'failed', retryable: true };
  const NOT_SAVED =
    'Nothing was saved, because something went wrong. Try again.';

  it('keeps a name that was not saved, says so, and saves it at the next attempt', async () => {
    let online = false;
    const host = renderWithEdit(
      (memory) => (operation) =>
        online ? memory.edit(operation) : Promise.resolve(FAILED),
    );

    fireEvent.change(nameControl(), { target: { value: 'New name' } });
    fireEvent.blur(nameControl());

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_SAVED);
    expect(nameControl()).toHaveValue('New name');
    expect(saved(host).name).toBe('Original protocol');

    online = true;
    fireEvent.change(nameControl(), { target: { value: 'Newer name' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.blur(nameControl());
    expect(saved(host).name).toBe('Newer name');
  });

  it('keeps a description that was not saved, says so, and saves it at the next attempt', async () => {
    let online = false;
    const host = renderWithEdit(
      (memory) => (operation) =>
        online ? memory.edit(operation) : Promise.resolve(FAILED),
    );

    fireEvent.change(descriptionControl(), { target: { value: 'New text' } });
    fireEvent.blur(descriptionControl());

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_SAVED);
    expect(descriptionControl()).toHaveValue('New text');

    online = true;
    fireEvent.change(descriptionControl(), { target: { value: 'Newer text' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.blur(descriptionControl());
    expect(saved(host).description).toBe('Newer text');
  });

  /** A host whose saves finish only when the test finishes them, in order. */
  const renderWithSlowEdit = () => {
    const waiting: ((failure?: EditOutcome) => Promise<void>)[] = [];
    const host = renderWithEdit(
      (memory) => (operation) =>
        new Promise((resolve) => {
          waiting.push(async (failure) =>
            resolve(failure ?? (await memory.edit(operation))),
          );
        }),
    );
    return {
      host,
      waiting,
      finishNext: (failure?: EditOutcome) =>
        act(async () => {
          const next = waiting.shift();
          if (next === undefined) throw new Error('Nothing is being saved');
          await next(failure);
        }),
    };
  };

  const fields = [
    { field: 'name', control: nameControl, original: 'Original protocol' },
    {
      field: 'description',
      control: descriptionControl,
      original: 'Original description',
    },
  ] as const;

  const enter = (control: HTMLElement, value: string) => {
    fireEvent.change(control, { target: { value } });
    fireEvent.blur(control);
  };

  describe.each(fields)('the $field', ({ field, control, original }) => {
    it('keeps what is typed while two earlier changes are being saved', async () => {
      const { host, finishNext } = renderWithSlowEdit();
      enter(control(), 'A');
      enter(control(), 'B');
      fireEvent.change(control(), { target: { value: 'B and more' } });

      await finishNext();
      expect(saved(host)[field]).toBe('A');
      expect(control()).toHaveValue('B and more');

      await finishNext();
      expect(saved(host)[field]).toBe('B');
      expect(control()).toHaveValue('B and more');

      fireEvent.blur(control());
      await finishNext();
      expect(saved(host)[field]).toBe('B and more');
    });

    it('saves the stored value again when it is typed back during a save', async () => {
      const { host, finishNext } = renderWithSlowEdit();
      enter(control(), 'A');
      enter(control(), original);

      await finishNext();
      await finishNext();

      expect(saved(host)[field]).toBe(original);
      expect(control()).toHaveValue(original);
    });

    it('shows a change made elsewhere after changes that arrived together', async () => {
      const { host, waiting } = renderWithSlowEdit();
      enter(control(), 'A');
      enter(control(), original);
      await act(async () => {
        await Promise.all(waiting.map((finish) => finish()));
      });

      await changeElsewhere(host.memory, { [field]: 'A' });

      expect(control()).toHaveValue('A');
    });

    it('removes the error when the same text is saved at the next attempt', async () => {
      const { host, finishNext } = renderWithSlowEdit();
      enter(control(), 'A');
      await finishNext(FAILED);
      expect(screen.getByRole('alert')).toHaveTextContent(NOT_SAVED);

      fireEvent.blur(control());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await finishNext();

      expect(saved(host)[field]).toBe('A');
      expect(control()).toHaveValue('A');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not report the failure of a change that a newer one replaced', async () => {
      const { host, finishNext } = renderWithSlowEdit();
      enter(control(), 'A');
      enter(control(), 'B');

      await finishNext(FAILED);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await finishNext();

      expect(saved(host)[field]).toBe('B');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('keeps what is typed while an earlier change is being saved', async () => {
    const { host, waiting } = renderWithSlowEdit();

    fireEvent.change(nameControl(), { target: { value: 'First name' } });
    fireEvent.blur(nameControl());
    fireEvent.change(descriptionControl(), { target: { value: 'First' } });
    fireEvent.blur(descriptionControl());
    fireEvent.change(nameControl(), { target: { value: 'Second name' } });
    fireEvent.change(descriptionControl(), { target: { value: 'Second' } });

    await act(async () => {
      for (const save of waiting) await save();
    });

    expect(saved(host)).toMatchObject({
      name: 'First name',
      description: 'First',
    });
    expect(nameControl()).toHaveValue('Second name');
    expect(descriptionControl()).toHaveValue('Second');
  });
});

describe('ProtocolDetailsCard while another tab owns the protocol', () => {
  // `disabled` rather than `readOnly`: a disabled textarea takes no focus, so
  // there is no blur to commit and no caret to type into.
  it('disables the name and description', () => {
    renderCard(undefined, READ_ONLY);

    expect(nameControl()).toBeDisabled();
    expect(
      screen.getByRole('textbox', { name: 'Protocol description' }),
    ).toBeDisabled();
  });

  it('keeps the codebook links', () => {
    renderCard(undefined, READ_ONLY);

    expect(screen.getAllByRole('link', { name: /types?$/ })).toHaveLength(2);
  });

  it('leaves the name and description editable outside the guard', () => {
    renderCard();

    expect(nameControl()).toBeEnabled();
    expect(
      screen.getByRole('textbox', { name: 'Protocol description' }),
    ).toBeEnabled();
  });

  describe('when an owning tab is demoted holding uncommitted drafts', () => {
    // The browser can blur a focused control as it becomes disabled. This
    // fires that blur in a layout effect, which runs after the disabled
    // attribute is committed and before the card's passive effects discard
    // the drafts.
    const BlurWhenDisabled = () => {
      const readOnly = useEditorReadOnly();
      useLayoutEffect(() => {
        if (readOnly) {
          for (const control of [nameControl(), descriptionControl()]) {
            control.dispatchEvent(
              new FocusEvent('focusout', { bubbles: true }),
            );
          }
        }
      }, [readOnly]);
      return null;
    };

    const descriptionControl = () =>
      screen.getByRole('textbox', { name: 'Protocol description' });

    const renderDemotable = (children?: ReactNode) => {
      const memory = createMemoryEditorHost({ protocol });
      const edit = vi.fn(memory.edit);
      const listeners = new Set<() => void>();
      let snapshot = memory.protocol.getSnapshot();
      const host: MemoryEditorHost = {
        ...memory,
        edit,
        protocol: {
          subscribe: (listener) => {
            listeners.add(listener);
            return () => {
              listeners.delete(listener);
            };
          },
          getSnapshot: () => snapshot,
        },
      };
      renderWithEditorHost(
        <>
          <ProtocolDetailsCard background={null} />
          {children}
        </>,
        { host },
      );

      return {
        edit,
        operations: memory.operations,
        setAccess: (access: EditorAccess) =>
          act(() => {
            snapshot = { ...snapshot, access };
            for (const listener of listeners) listener();
          }),
      };
    };

    const type = () => {
      fireEvent.change(nameControl(), { target: { value: 'Draft name' } });
      fireEvent.change(descriptionControl(), {
        target: { value: 'Draft description' },
      });
    };

    it('shows the saved metadata while read-only and again once editing returns', () => {
      const { operations, setAccess } = renderDemotable();
      type();
      expect(nameControl()).toHaveValue('Draft name');

      setAccess(READ_ONLY);
      expect(nameControl()).toHaveValue('Original protocol');
      expect(descriptionControl()).toHaveValue('Original description');

      // The reloaded protocol carries the same metadata, so only the access
      // changes on reclaim.
      setAccess({ state: 'editing' });
      expect(nameControl()).toBeEnabled();
      expect(nameControl()).toHaveValue('Original protocol');
      expect(descriptionControl()).toHaveValue('Original description');

      fireEvent.blur(nameControl());
      fireEvent.blur(descriptionControl());
      expect(operations).toEqual([]);
    });

    it('does not send the saved metadata when a save was interrupted', () => {
      const { edit, setAccess } = renderDemotable();
      edit.mockReturnValue(new Promise(() => {}));
      type();
      fireEvent.blur(nameControl());
      fireEvent.blur(descriptionControl());
      expect(edit).toHaveBeenCalledTimes(2);

      setAccess(READ_ONLY);
      setAccess({ state: 'editing' });
      fireEvent.blur(nameControl());
      fireEvent.blur(descriptionControl());

      expect(edit).toHaveBeenCalledTimes(2);
    });

    it('does not commit a draft when the control blurs as it is disabled', () => {
      const { operations, setAccess } = renderDemotable(<BlurWhenDisabled />);
      type();

      setAccess(READ_ONLY);

      expect(operations).toEqual([]);
    });
  });
});
