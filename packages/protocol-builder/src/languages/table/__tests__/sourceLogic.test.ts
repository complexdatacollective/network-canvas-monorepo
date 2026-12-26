import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { messageStructure } from '@codaco/protocol-validation';
import { conditionName } from '@codaco/protocol-validation/testing';

import {
  hasUntranslatedVersion,
  isUnwrittenLogic,
  isWholeLogic,
  startingTranslation,
  withMissingVersions,
} from '../sourceLogic.ts';

const condition = (name: string) => conditionName(testId(name));

const IS_YOU = condition('condition/you');
const HAS_NAME = condition('condition/named');
const IS_WOMAN = condition('condition/woman');
const LATER = condition('condition/later');

/** The person form's question: If… is the participant, else if named. */
const DECEASED = `{${IS_YOU}, select, true {Are you living or deceased?} other {{${HAS_NAME}, select, true {Is {node_name} living or deceased?} other {Is this person living or deceased?}}}}`;

const ITEMS =
  '{ego_count, select, missing {Nothing yet} other {{ego_count, plural, one {# item} other {# items}}}}';

describe('startingTranslation', () => {
  it('keeps the rules and versions of one line of logic, each version empty', () => {
    expect(startingTranslation(DECEASED, 'es', false)).toBe(
      `{${IS_YOU}, select, true {} other {{${HAS_NAME}, select, true {} other {}}}}`,
    );
  });

  it('leaves out the words around the logic', () => {
    expect(
      startingTranslation(
        `Hello. {${IS_YOU}, select, true {You} other {Them}}!`,
        'fr',
        false,
      ),
    ).toBe(`{${IS_YOU}, select, true {} other {}}`);
  });

  it('gives a number a version for each plural form of the translation’s language', () => {
    expect(startingTranslation(ITEMS, 'ar', false)).toBe(
      '{ego_count, select, missing {} other {{ego_count, plural, zero {} one {} two {} few {} many {} other {}}}}',
    );
  });

  it.each(['pl', 'ru', 'uk'])(
    'keeps a number’s Otherwise in %s, whose other plural form only fractions reach',
    (locale) => {
      const started =
        startingTranslation(
          '{n, plural, one {# friend} other {# friends}}',
          locale,
          false,
        ) ?? '';
      expect(started).toBe('{n, plural, one {} few {} many {} other {}}');
      expect(messageStructure(started)).toHaveProperty('nodes');
    },
  );

  it('starts nothing for text without logic', () => {
    expect(
      startingTranslation('Hello, {ego_name}', 'es', false),
    ).toBeUndefined();
  });

  it('keeps the conditional sections and fields of text of several lines', () => {
    const form = `Please answer.\n\n![](field:age)\n\n{${IS_YOU}, select, true {You.\n\n![](field:job)} other {Them.}}`;
    expect(startingTranslation(form, 'es', true)).toBe(
      `![](field:age)\n\n{${IS_YOU}, select, true {![](field:job)} other {}}`,
    );
  });

  it('starts nothing for text of several lines without a conditional section', () => {
    expect(
      startingTranslation(
        `Hi {${IS_YOU}, select, true {you} other {them}}.`,
        'es',
        true,
      ),
    ).toBeUndefined();
  });
});

describe('isUnwrittenLogic', () => {
  it('reads a translation started from its source and never written as no translation', () => {
    const started = startingTranslation(DECEASED, 'es', false) ?? '';
    expect(isUnwrittenLogic(started, false)).toBe(true);
  });

  it('reads logic with any words in it as a translation', () => {
    expect(
      isUnwrittenLogic(
        `{${IS_YOU}, select, true {¿Está usted con vida?} other {}}`,
        false,
      ),
    ).toBe(false);
    expect(
      isUnwrittenLogic(
        `{${IS_YOU}, select, true {{node_name}} other {}}`,
        false,
      ),
    ).toBe(false);
  });

  it('reads text without logic as no unwritten logic', () => {
    expect(isUnwrittenLogic('', false)).toBe(false);
    expect(isUnwrittenLogic('Hola', false)).toBe(false);
    expect(isUnwrittenLogic('![](field:age)', true)).toBe(false);
  });

  it('reads a form’s starting translation, which keeps its fields, as no translation', () => {
    const started =
      startingTranslation(
        `Please answer.\n\n![](field:age)\n\n{${IS_YOU}, select, true {You.\n\n![](field:job)} other {Them.}}`,
        'es',
        true,
      ) ?? '';
    expect(isUnwrittenLogic(started, true)).toBe(true);
  });

  it('does not read a blank line between fields as words', () => {
    expect(
      isUnwrittenLogic(
        `![](field:age)\n\n&nbsp;\n\n{${IS_YOU}, select, true {![](field:job)} other {}}`,
        true,
      ),
    ).toBe(true);
  });

  it('reads a form with words in a conditional section, or around it, as a translation', () => {
    expect(
      isUnwrittenLogic(
        `![](field:age)\n\n{${IS_YOU}, select, true {Tú.\n\n![](field:job)} other {}}`,
        true,
      ),
    ).toBe(false);
    expect(
      isUnwrittenLogic(
        `Responde.\n\n![](field:age)\n\n{${IS_YOU}, select, true {![](field:job)} other {}}`,
        true,
      ),
    ).toBe(false);
  });
});

describe('isWholeLogic', () => {
  it('is true for one piece of logic with nothing around it', () => {
    expect(isWholeLogic(DECEASED)).toBe(true);
    expect(isWholeLogic(` ${DECEASED} `)).toBe(true);
  });

  it('is false for logic among words, and for words alone', () => {
    expect(
      isWholeLogic(`Hi {${IS_YOU}, select, true {you} other {them}}`),
    ).toBe(false);
    expect(isWholeLogic('Hi')).toBe(false);
  });
});

describe('withMissingVersions', () => {
  it('puts an answer that the source gained into the translation’s select, empty', () => {
    const source =
      '{ego_mood, select, missing {?} happy {Happy} sad {Sad} other {Other}}';
    const translation =
      '{ego_mood, select, missing {?} happy {Content} other {Autre}}';
    expect(
      withMissingVersions(source, translation, [
        { argument: 'ego_mood', key: 'sad' },
      ]),
    ).toBe(
      '{ego_mood, select, missing {?} happy {Content} sad {} other {Autre}}',
    );
  });

  it('puts a link that the source’s If chain gained after the link before it in the source', () => {
    const source = `{${IS_YOU}, select, true {You} other {{${HAS_NAME}, select, true {Named} other {{${LATER}, select, true {Later} other {Someone}}}}}}`;
    // The translation's own link, for its grammar, stays where it is.
    const translation = `{${IS_YOU}, select, true {Usted} other {{${IS_WOMAN}, select, true {Ella} other {{${HAS_NAME}, select, true {Nombre} other {Alguien}}}}}}`;
    expect(
      withMissingVersions(source, translation, [
        { argument: LATER, key: 'true' },
      ]),
    ).toBe(
      `{${IS_YOU}, select, true {Usted} other {{${IS_WOMAN}, select, true {Ella} other {{${HAS_NAME}, select, true {Nombre} other {{${LATER}, select, true {} other {Alguien}}}}}}}}`,
    );
  });

  it('puts a link that the source gained first in the chain at its start', () => {
    const source = `{${LATER}, select, true {Later} other {{${IS_YOU}, select, true {You} other {Someone}}}}`;
    const translation = `{${IS_YOU}, select, true {Usted} other {Alguien}}`;
    expect(
      withMissingVersions(source, translation, [
        { argument: LATER, key: 'true' },
      ]),
    ).toBe(
      `{${LATER}, select, true {} other {{${IS_YOU}, select, true {Usted} other {Alguien}}}}`,
    );
  });

  it('leaves the translation as it is when nothing is missing', () => {
    expect(withMissingVersions(DECEASED, 'Hola', [])).toBe('Hola');
  });
});

describe('hasUntranslatedVersion', () => {
  it('is true while a version that the source has words in is empty', () => {
    expect(
      hasUntranslatedVersion(
        DECEASED,
        `{${IS_YOU}, select, true {¿Está usted con vida?} other {{${HAS_NAME}, select, true {} other {¿Esta persona está viva?}}}}`,
        [],
      ),
    ).toBe(true);
  });

  it('is true while the translation lacks a version of the source', () => {
    expect(
      hasUntranslatedVersion(DECEASED, 'Hola', [
        { argument: HAS_NAME, key: 'true' },
      ]),
    ).toBe(true);
  });

  it('is true while a plural form of the translation’s language is empty', () => {
    expect(
      hasUntranslatedVersion(
        ITEMS,
        '{ego_count, select, missing {Nada} other {{ego_count, plural, one {# cosa} many {} other {# cosas}}}}',
        [],
      ),
    ).toBe(true);
  });

  it('is false for a translation that fills every version', () => {
    expect(
      hasUntranslatedVersion(
        DECEASED,
        `{${IS_YOU}, select, true {¿Está usted con vida?} other {{${HAS_NAME}, select, true {¿Está {node_name} con vida?} other {¿Esta persona está viva?}}}}`,
        [],
      ),
    ).toBe(false);
  });

  it('is false for a plural form left empty in the source too', () => {
    expect(
      hasUntranslatedVersion(
        'You named {n} friend{n, plural, one {} other {s}}.',
        'Du hast {n} Freund{n, plural, one {} other {e}} genannt.',
        [],
      ),
    ).toBe(false);
  });

  it('compares a plural form that the source does not give with the source’s Otherwise', () => {
    const source = 'friend{n, plural, one {} other {s}}';
    expect(
      hasUntranslatedVersion(
        source,
        'przyjaci{n, plural, one {el} few {ół} many {} other {ela}}',
        [],
      ),
    ).toBe(true);
    expect(
      hasUntranslatedVersion(
        source,
        'przyjaci{n, plural, one {el} few {ół} many {ół} other {ela}}',
        [],
      ),
    ).toBe(false);
  });

  it('is false for a version left empty in the source too, and for the translation’s own versions', () => {
    const source = `You{${IS_YOU}, select, true { and your partner} other {}} live here`;
    expect(
      hasUntranslatedVersion(
        source,
        `Vous{${IS_YOU}, select, true { et votre partenaire} other {}}{${IS_WOMAN}, select, true {} other {}} vivez ici`,
        [],
      ),
    ).toBe(false);
  });
});
