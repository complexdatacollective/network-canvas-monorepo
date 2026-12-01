import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales, loadCatalog } from '@codaco/app-i18n/locales';
import { AppI18nProvider, useAppIntl } from '@codaco/app-i18n/react';
import {
  CurrentProtocolSchema,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT,
  interfaceTextArguments,
  type MessageArgument,
  type MessageArguments,
} from '@codaco/protocol-validation';

import { protocolBuilderCatalogLoaders } from '../../locales/catalogs.ts';
import { messageArgumentLabels } from '../messageArgumentLabels.ts';

/**
 * A researcher is shown every argument a localized message can use: a name
 * for each select argument and a heading over each version it chooses
 * between, and a name for each text or plural argument. An argument with no label leaves its version's
 * editor unnamed and shows the researcher a raw identifier, so this walks
 * every setting the current schema declares and fails for one a label is
 * missing for, in every language.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isSchema = (value: unknown): value is Record<string, unknown> =>
  isRecord(value) && isRecord(value._zod);

const isArgument = (value: unknown): value is MessageArgument =>
  isRecord(value) &&
  (value.kind === 'text' ||
    value.kind === 'plural' ||
    (value.kind === 'select' && Array.isArray(value.cases)));

type DeclaredArgument = Readonly<{
  /** The first setting's path that declares it, for the failure message. */
  setting: string;
  /** The arguments of the message that declares it. */
  declaration: MessageArguments;
  name: string;
  argument: MessageArgument;
}>;

/**
 * The arguments of every localized message in `schema`, read from the
 * declaration each setting is tagged with (the `localizedMessage` metadata),
 * so a setting added to the schema is covered without being listed here.
 */
function declaredArguments(schema: unknown): DeclaredArgument[] {
  const declared: DeclaredArgument[] = [];
  const seen = new Set<unknown>();

  const visit = (node: unknown, path: string) => {
    if (!isSchema(node) || seen.has(node)) return;
    seen.add(node);

    const meta: unknown =
      typeof node.meta === 'function' ? node.meta() : undefined;
    const tagged = isRecord(meta) ? meta.localizedString : undefined;
    if (isRecord(tagged) && isRecord(tagged.arguments)) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the declaration a setting is tagged with, kept whole: a message's own labels are found by it
      const declaration = tagged.arguments as MessageArguments;
      for (const [name, argument] of Object.entries(declaration)) {
        if (isArgument(argument)) {
          declared.push({ setting: path, declaration, name, argument });
        }
      }
    }

    const definition = isRecord(node._zod) ? node._zod.def : undefined;
    if (!isRecord(definition)) return;
    for (const [key, value] of Object.entries(definition)) {
      if (key === 'getter' && typeof value === 'function') {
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

const declared = declaredArguments(CurrentProtocolSchema);

const messageLanguages = [
  'en',
  ...Object.keys(protocolBuilderCatalogLoaders),
] as const;

const labelsIn = async (locale: string) => {
  const messages =
    locale === 'en'
      ? undefined
      : await loadCatalog(locale, protocolBuilderCatalogLoaders);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppI18nProvider
      locale={locale}
      locales={ecosystemLocales}
      messages={messages}
    >
      {children}
    </AppI18nProvider>
  );
  const intl = renderHook(() => useAppIntl(), { wrapper }).result.current;
  return (declaration?: MessageArguments) =>
    messageArgumentLabels(intl, declaration);
};

const isBlank = (label: string | undefined) =>
  label === undefined || label.trim() === '';

describe('the labels of a localized message’s arguments', () => {
  it('finds the arguments the schema declares', () => {
    const names = new Set(declared.map(({ name }) => name));
    // One from each kind of site: a stage's wording, a name generator's
    // notice, a narrative pedigree's heading and the interface text.
    for (const name of ['isYou', 'who', 'term', 'count', 'title', 'hasLabel']) {
      expect(names).toContain(name);
    }
    expect(
      declared.some(
        ({ argument }) =>
          argument.kind === 'select' && argument.cases.includes('twinIsYou'),
      ),
    ).toBe(true);
  });

  it.each(messageLanguages)(
    'names every select argument, its cases and every placeholder in %s',
    async (locale) => {
      const labelsOf = await labelsIn(locale);
      const unlabelled = declared.flatMap(
        ({ name, argument, setting, declaration }) => {
          const { switchLabels, caseLabels, placeholderLabels } =
            labelsOf(declaration);
          if (argument.kind !== 'select') {
            return isBlank(placeholderLabels[name])
              ? [`${setting}: placeholder “${name}”`]
              : [];
          }
          return [
            ...(isBlank(switchLabels[name])
              ? [`${setting}: switch “${name}”`]
              : []),
            ...[...new Set([...argument.cases, 'other'])]
              .filter((option) => isBlank(caseLabels[name]?.[option]))
              .map((option) => `${setting}: “${name}” case “${option}”`),
          ];
        },
      );
      expect([...new Set(unlabelled)]).toEqual([]);
    },
  );

  it('never shows an identifier where a name belongs', async () => {
    const labelsOf = await labelsIn('en');
    const identifiers = declared.flatMap(({ name, argument, declaration }) => {
      const { switchLabels, caseLabels, placeholderLabels } =
        labelsOf(declaration);
      return argument.kind === 'select'
        ? [
            ...(switchLabels[name] === name ? [name] : []),
            ...[...argument.cases].filter(
              (option) => caseLabels[name]?.[option] === option,
            ),
          ]
        : placeholderLabels[name] === name
          ? [name]
          : [];
    });
    expect(identifiers).toEqual([]);
  });

  /**
   * The default Label's wording uses argument names that other messages use
   * for something else, so its own are named by its declaration, and no
   * other message's are changed by them.
   */
  it('names the arguments of the default Label’s wording by what they show', async () => {
    const labelsOf = await labelsIn('en');
    const declaration = interfaceTextArguments(
      DEFAULT_NODE_LABEL_INTERFACE_TEXT.group,
      DEFAULT_NODE_LABEL_INTERFACE_TEXT.key,
    );
    expect(declaration).toBeDefined();
    const own = labelsOf(declaration);
    expect(own.switchLabels).toMatchObject({
      hasName: 'Find attribute (name) has an answer',
      hasLabel: 'Find attribute (label) has an answer',
    });
    expect(own.placeholderLabels).toMatchObject({
      name: 'Find attribute (name)',
      label: 'Find attribute (label)',
      number: 'Node number',
    });
    // Each version is headed by the rule that chooses it.
    expect(own.caseLabels.hasName).toEqual({
      true: 'If Find attribute (name) has an answer',
      other: 'If Find attribute (name) has no answer',
    });
    expect(own.caseLabels.hasLabel).toEqual({
      true: 'If Find attribute (label) has an answer',
      other: 'If Find attribute (label) has no answer',
    });

    const shared = labelsOf();
    expect(shared.placeholderLabels.name).toBe('Name');
    expect(shared.placeholderLabels.label).toBe('Question label');
    expect(shared.switchLabels.hasLabel).toBe(
      'How the message refers to the other question',
    );
  });
});
