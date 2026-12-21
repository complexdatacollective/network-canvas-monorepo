import { describe, expect, it } from 'vitest';

import { loadCatalog } from '@codaco/app-i18n/locales';
import { createAppIntl } from '@codaco/app-i18n/messages';

import { protocolValidationCatalogLoaders } from '../../locales/catalogs.ts';
import { formatMigrationNotes } from '../../messages.ts';
import { getMigrationInfo } from '../migrate-protocol.ts';

const en = createAppIntl({ locale: 'en' });
const es = createAppIntl({
  locale: 'es',
  messages: await loadCatalog('es', protocolValidationCatalogLoaders),
});
const notes = getMigrationInfo(4).notes;

describe('localized migration approval notes', () => {
  it('covers every current note-bearing migration in its original order', () => {
    expect(notes.map(({ version }) => version)).toEqual([5, 6, 7, 8, 9]);
  });

  it.each(notes)(
    'retains exact English and translates every schema $version bullet',
    (note) => {
      expect(formatMigrationNotes(note.version, note.notes, en)).toBe(
        note.notes,
      );
      const translated = formatMigrationNotes(note.version, note.notes, es);
      expect(translated).not.toBe(note.notes);
      expect(translated.match(/^- /gm)?.length).toBe(
        note.notes.match(/^- /gm)?.length,
      );
      for (const [token] of note.notes.matchAll(/`[^`]+`/g)) {
        expect(translated).toContain(token);
      }
    },
  );

  it('retains literal English defaults and code braces instead of treating them as ICU values', () => {
    const latest = notes.find(({ version }) => version === 8);
    if (!latest) throw new Error('Expected schema 8 migration notes');
    const translated = formatMigrationNotes(latest.version, latest.notes, es);
    for (const value of [
      'Stage 3',
      'Information',
      'Add {node type name}',
      'Add Person',
      'Please specify',
      'Other',
      '`{ enabled }`',
      'Yes/No',
    ]) {
      expect(translated).toContain(value);
    }
    expect(translated).toContain(
      'Solo se conserva el primer campo de cada atributo.',
    );
  });

  // A migration step that removes rules can leave a filter or skip logic with
  // none, which is then removed (ruled on 21 Dec 2026), and a side panel over
  // the interview's network keeps the participant rules that schema 8
  // ignored. The notes must say both.
  it('says what happens to rules about the participant and to emptied rule sets', () => {
    const schema9 = notes.find(({ version }) => version === 9);
    if (!schema9) throw new Error('Expected schema 9 migration notes');
    const bullets = schema9.notes.split('\n');
    expect(bullets).toContain(
      '- Where the migration removes rules from a filter or from skip logic, as described in this list, the other rules are kept and are combined in the same way as before. A filter that is left with no rules is removed, so it no longer limits what its stage or side panel shows. Skip logic that is left with no rules is removed, so it no longer hides or skips its stage.',
    );
    expect(schema9.notes).toContain(
      "They are kept in the filters of side panels that list people who are already in the interview's network, and they are now checked during the interview, so these side panels may list different people than they did before.",
    );
    expect(schema9.notes).toContain(
      'so they are kept, except in a side panel that adds nodes from a data file. There they are removed,',
    );
  });

  // In a CSV file the 8→9 migration maps a column headed
  // `<attribute>_<option>` to that option of a categorical attribute
  // (`schema8OptionColumn`), so the note must not say that every column whose
  // heading is not an attribute's name or ID gets a new attribute.
  it('says that a column for an option of a categorical attribute is stored as that option', () => {
    const schema9 = notes.find(({ version }) => version === 9);
    if (!schema9) throw new Error('Expected schema 9 migration notes');
    const dataFileBullet = schema9.notes
      .split('\n')
      .find((bullet) =>
        bullet.startsWith('- Each Name Generator Roster stage, and each side'),
      );
    expect(dataFileBullet).toContain(
      'If that attribute is encrypted, the column is not stored, because data files are not encrypted. In a CSV file, a heading can also consist of three parts in this order: the name or the ID of a categorical attribute of the stage\'s node type, then "_", then the value of one of the attribute\'s options, as in "Category_friend". A column with a heading of this kind is stored in the attribute that the first part of its heading names, and no new attribute is created for it. If a node\'s value in such a column is "true", in any letter case, the option that the last part of the heading names is selected for that node. A column with a heading of this kind is not read in this way if the last part of its heading is "x" or "y". It is also not read in this way if the data file has another column whose heading is only the name or the ID of the attribute that the first part of the three-part heading names, or if an earlier column of the file is already read as the same option of that attribute. A column that is not read in this way for one of these reasons is given a new attribute of its own instead, as described below.',
    );
  });

  // A Narrative stage's filter is copied to its presets after the steps that
  // remove rules, so a filter that lost rules, or was removed, does not show
  // the same people as before. The note must not say that it does.
  it('does not say that a Narrative stage shows the same people as before', () => {
    const schema9 = notes.find(({ version }) => version === 9);
    if (!schema9) throw new Error('Expected schema 9 migration notes');
    expect(schema9.notes).not.toContain('the same people as before');
    expect(schema9.notes).toContain(
      "A filter on an existing Narrative stage is copied to every preset of that stage, so each preset shows the same people as the stage did, except where the filter's rules are changed as described in this list.",
    );
  });

  it('preserves unknown-version notes as provided', () => {
    expect(
      formatMigrationNotes(99, 'Future publisher-supplied note.', es),
    ).toBe('Future publisher-supplied note.');
  });
});
