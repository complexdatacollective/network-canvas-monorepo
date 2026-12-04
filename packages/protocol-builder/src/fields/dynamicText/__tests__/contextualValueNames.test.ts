import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import {
  CONTEXTUAL_VALUES,
  type ContextualBinding,
  type ContextualValueId,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';

import {
  contextualCaseLabel,
  contextualValueName,
} from '../contextualValueNames.ts';

/**
 * A researcher is shown every contextual attribute that built-in wording can
 * show: a name for each in the Attribute menu, and a heading over each
 * version of the logic that chooses by a Boolean or categorical one. A value
 * or a case with no name leaves the researcher reading a raw identifier, so
 * this walks every binding that the current schema declares and fails for
 * one that has no name.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isSchema = (value: unknown): value is Record<string, unknown> =>
  isRecord(value) && isRecord(value._zod);

type DeclaredBinding = Readonly<{
  /** The first setting's path that declares it, for the failure message. */
  setting: string;
  binding: ContextualBinding;
}>;

/**
 * The binding of every piece of built-in wording in `schema`, read from the
 * declaration that each setting is tagged with (the `localizedString`
 * metadata), so a setting added to the schema is covered without being
 * listed here.
 */
function declaredBindings(schema: unknown): DeclaredBinding[] {
  const declared: DeclaredBinding[] = [];
  const seen = new Set<unknown>();

  const visit = (node: unknown, path: string) => {
    if (!isSchema(node) || seen.has(node)) return;
    seen.add(node);

    const meta: unknown =
      typeof node.meta === 'function' ? node.meta() : undefined;
    const tagged = isRecord(meta) ? meta.localizedString : undefined;
    if (isRecord(tagged) && isRecord(tagged.contextualValues)) {
      declared.push({
        setting: path,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the binding a setting is tagged with, as `localizedString` declares it
        binding: tagged.contextualValues as ContextualBinding,
      });
    }

    const definition = isRecord(node._zod) ? node._zod.def : undefined;
    if (!isRecord(definition)) return;
    for (const [key, value] of Object.entries(definition)) {
      if (key === 'getter' && typeof value === 'function') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a lazy schema's getter
        visit((value as () => unknown)(), path);
      } else if (isSchema(value)) {
        visit(value, path);
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => visit(item, `${path}[${index}]`));
      } else if (key === 'shape' && isRecord(value)) {
        for (const [field, child] of Object.entries(value)) {
          visit(child, path === '' ? field : `${path}.${field}`);
        }
      }
    }
  };

  visit(schema, '');
  return declared;
}

const declared = declaredBindings(CurrentProtocolSchema);
const intl = createAppIntl({ locale: 'en' });

const isBlank = (label: string | undefined) =>
  label === undefined || label.trim() === '';

/** The cases that a binding's entry distinguishes, `other` included. */
const casesOf = (
  value: ContextualValueId,
  cases: readonly string[] | undefined,
): readonly string[] => {
  const type = CONTEXTUAL_VALUES[value].type;
  if (type === 'boolean') return ['true', 'false'];
  if (type === 'categorical') return [...(cases ?? []), 'other'];
  return [];
};

describe('the names of contextual attributes', () => {
  it('finds the bindings the schema declares', () => {
    const values = new Set(
      declared.flatMap(({ binding }) =>
        Object.values(binding).map(({ value }) => value),
      ),
    );
    // One from each kind of site: a name generator's notice, a family
    // pedigree's wording, a narrative pedigree's heading and interface text.
    for (const value of [
      'minimumNodes',
      'whoIsParticipant',
      'relativeKind',
      'stageName',
      'otherQuestionHasLabel',
    ] as const) {
      expect(values).toContain(value);
    }
  });

  it('names every contextual attribute', () => {
    const unnamed = Object.keys(CONTEXTUAL_VALUES).filter((id) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a key of CONTEXTUAL_VALUES
      const name = contextualValueName(intl, id as ContextualValueId);
      return isBlank(name) || name === id;
    });
    expect(unnamed).toEqual([]);
  });

  it('heads every case of every Boolean and categorical attribute that wording uses', () => {
    const unheaded = declared.flatMap(({ setting, binding }) =>
      Object.entries(binding).flatMap(([name, { value, cases }]) =>
        casesOf(value, cases)
          .filter((key) => {
            const label = contextualCaseLabel(intl, value, key);
            return isBlank(label) || label === key;
          })
          .map((key) => `${setting}: “${name}” (${value}) case “${key}”`),
      ),
    );
    expect([...new Set(unheaded)]).toEqual([]);
  });

  it('heads each kind of relative with the word for it', () => {
    expect(contextualCaseLabel(intl, 'relativeKind', 'grandparent')).toMatch(
      /grand/i,
    );
  });
});
