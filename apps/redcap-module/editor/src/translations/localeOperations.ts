import {
  suppliedWordingIn,
  withoutSuppliedWording,
  withSuppliedWording,
} from '@codaco/interview/supplied-wording';
import {
  canonicalizeLocale,
  collectLocalizedStrings,
  type CurrentProtocol,
  defaultFinishSessionTextAfterLanguageChange,
  findInterfaceOwnedOptionBindings,
  isBlankMessage,
  isFallbackLanguageChoice,
  isFinishSessionStage,
  isSuppliedOptionLabelSet,
  isUndeterminedLocale,
  type LanguageChange,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringHit,
  needsFallbackLanguage,
  suppliedOptionLabelsAfterLanguageChange,
  withFallbackLanguage,
} from '@codaco/protocol-validation';

export type LocaleOperationFailure =
  | 'invalid-tag'
  | 'already-declared'
  | 'not-declared'
  | 'default-locale'
  | 'would-empty'
  | 'not-localized-string'
  | 'blank-text'
  | 'not-fallback-choice';

export type LocaleOperationResult =
  | Readonly<{ ok: true; protocol: CurrentProtocol }>
  | Readonly<{ ok: false; reason: LocaleOperationFailure }>;

const fail = (reason: LocaleOperationFailure): LocaleOperationResult => ({
  ok: false,
  reason,
});

const produce = <T>(base: T, recipe: (draft: T) => void): T => {
  const draft = structuredClone(base);
  recipe(draft);
  return draft;
};

const isDeclared = (protocol: CurrentProtocol, locale: LocaleTag) =>
  protocol.localization.locales.includes(locale);

type LocalizedStringRewrite = (value: LocalizedString) => LocalizedString;

const withoutLocale =
  (locale: LocaleTag): LocalizedStringRewrite =>
  (value) => {
    if (!Object.hasOwn(value, locale)) return value;
    const { [locale]: _removed, ...rest } = value;
    return rest;
  };

const movedLocale =
  (from: LocaleTag, to: LocaleTag): LocalizedStringRewrite =>
  (value) =>
    Object.hasOwn(value, from)
      ? Object.fromEntries(
          Object.entries(value).map(([key, text]) => [
            key === from ? to : key,
            text,
          ]),
        )
      : value;

const setAtPath = (
  root: unknown,
  path: readonly (string | number)[],
  value: LocalizedString,
) => {
  const key = path.at(-1);
  let parent: unknown = root;
  for (const segment of path.slice(0, -1)) {
    parent =
      typeof parent === 'object' && parent !== null
        ? Reflect.get(parent, segment)
        : undefined;
  }
  if (
    key === undefined ||
    typeof parent !== 'object' ||
    parent === null ||
    !Reflect.set(parent, key, value)
  ) {
    throw new Error(
      `Localized string at ${path.join('.')} is not in the protocol it was collected from.`,
    );
  }
};

const rewriteLocalizedStrings = <T extends object>(
  document: T,
  rewrite: LocalizedStringRewrite,
): T =>
  produce(document, (draft) => {
    for (const hit of collectLocalizedStrings(document)) {
      const next = rewrite(hit.value);
      if (next !== hit.value) setAtPath(draft, hit.path, next);
    }
  });

const resolveNewLocale = (
  protocol: CurrentProtocol,
  tag: string,
):
  | Readonly<{ ok: true; locale: LocaleTag }>
  | Readonly<{ ok: false; reason: LocaleOperationFailure }> => {
  const locale = canonicalizeLocale(tag.trim());
  if (locale === undefined || isUndeterminedLocale(locale))
    return { ok: false, reason: 'invalid-tag' };
  if (isDeclared(protocol, locale))
    return { ok: false, reason: 'already-declared' };
  return { ok: true, locale };
};

const withLanguageChange = (
  original: CurrentProtocol,
  rewritten: CurrentProtocol,
  change: LanguageChange,
): CurrentProtocol => {
  const changed = produce(rewritten, (draft) => {
    draft.localization = withFallbackLanguage(
      {
        defaultLocale: change.after.defaultLocale,
        locales: [...change.after.locales],
      },
      original.localization.fallbackLocale,
    );
    for (const binding of findInterfaceOwnedOptionBindings(original)) {
      const set = binding.optionSet;
      if (!isSuppliedOptionLabelSet(set)) continue;
      const { entity, type } = binding.subject;
      const variableIn = (protocol: CurrentProtocol) =>
        (entity === 'ego'
          ? protocol.codebook.ego?.variables
          : type === undefined
            ? undefined
            : protocol.codebook[entity]?.[type]?.variables)?.[
          binding.variableId
        ];
      const variable = variableIn(original);
      const target = variableIn(draft);
      if (variable?.type !== 'categorical' || target?.type !== 'categorical')
        continue;
      target.options = suppliedOptionLabelsAfterLanguageChange(
        set,
        variable.options,
        change,
      );
    }
    original.stages.forEach((stage, index) => {
      const target = draft.stages[index];
      if (target === undefined) return;
      if (isFinishSessionStage(stage))
        Object.assign(
          target,
          defaultFinishSessionTextAfterLanguageChange(stage, change),
        );
    });
  });
  return withoutSuppliedWording(changed);
};

export const addLocales = (
  protocol: CurrentProtocol,
  tags: readonly string[],
): LocaleOperationResult => {
  const added: LocaleTag[] = [];
  for (const tag of tags) {
    const resolved = resolveNewLocale(protocol, tag);
    if (!resolved.ok) return fail(resolved.reason);
    if (added.includes(resolved.locale)) return fail('already-declared');
    added.push(resolved.locale);
  }
  const before = protocol.localization;
  return {
    ok: true,
    protocol: withLanguageChange(protocol, protocol, {
      before,
      after: { ...before, locales: [...before.locales, ...added] },
    }),
  };
};

export type LocaleRemovalImpact = Readonly<{
  translationCount: number;
  strandedStrings: readonly LocalizedStringHit[];
}>;

const getLocaleRemovalImpact = (
  texts: readonly LocalizedStringHit[],
  locale: LocaleTag,
  supplied: (
    path: LocalizedStringHit['path'],
  ) => LocalizedString | undefined = () => undefined,
): LocaleRemovalImpact => {
  const translated = new Set<string>();
  const stranded = new Map<string, LocalizedStringHit>();
  for (const hit of texts) {
    if (!Object.hasOwn(hit.value, locale)) continue;
    const place = JSON.stringify(hit.path);
    translated.add(place);
    if (
      !stranded.has(place) &&
      Object.keys(hit.value).every((key) => key === locale) &&
      Object.keys(supplied(hit.path) ?? {}).every((key) => key === locale)
    )
      stranded.set(place, hit);
  }
  return {
    translationCount: translated.size,
    strandedStrings: [...stranded.values()],
  };
};

export const removalImpactIn = (
  protocol: CurrentProtocol,
  locale: LocaleTag,
): LocaleRemovalImpact =>
  getLocaleRemovalImpact(
    collectLocalizedStrings(protocol),
    locale,
    suppliedWordingIn(protocol),
  );

export const removeLocale = (
  protocol: CurrentProtocol,
  locale: LocaleTag,
): LocaleOperationResult => {
  if (!isDeclared(protocol, locale)) return fail('not-declared');
  if (locale === protocol.localization.defaultLocale)
    return fail('default-locale');
  if (removalImpactIn(protocol, locale).strandedStrings.length > 0)
    return fail('would-empty');
  const before = protocol.localization;
  return {
    ok: true,
    protocol: withLanguageChange(
      protocol,
      rewriteLocalizedStrings(protocol, withoutLocale(locale)),
      {
        before,
        after: {
          ...before,
          locales: before.locales.filter((declared) => declared !== locale),
        },
      },
    ),
  };
};

export const setDefaultLocale = (
  protocol: CurrentProtocol,
  locale: LocaleTag,
): LocaleOperationResult => {
  if (!isDeclared(protocol, locale)) return fail('not-declared');
  const before = protocol.localization;
  return {
    ok: true,
    protocol: withLanguageChange(protocol, protocol, {
      before,
      after: { ...before, defaultLocale: locale },
    }),
  };
};

export const setFallbackLocale = (
  protocol: CurrentProtocol,
  locale: LocaleTag,
): LocaleOperationResult => {
  if (
    !needsFallbackLanguage(protocol.localization.defaultLocale) ||
    !isFallbackLanguageChoice(locale)
  )
    return fail('not-fallback-choice');
  return {
    ok: true,
    protocol: {
      ...protocol,
      localization: withFallbackLanguage(protocol.localization, locale),
    },
  };
};

const localizedStringRefusal = (
  protocol: CurrentProtocol,
  value: LocalizedString,
): LocaleOperationFailure | undefined => {
  const translations = Object.entries(value);
  if (translations.some(([locale]) => !isDeclared(protocol, locale)))
    return 'not-declared';
  if (
    translations.length === 0 ||
    translations.some(([, message]) => isBlankMessage(message))
  )
    return 'blank-text';
  return undefined;
};

export type LocalizedStringUpdate = Readonly<{
  path: readonly (string | number)[];
  value: LocalizedString;
}>;

export const setLocalizedStrings = (
  protocol: CurrentProtocol,
  updates: readonly LocalizedStringUpdate[],
): LocaleOperationResult => {
  const shown = withSuppliedWording(protocol);
  const texts = new Map(
    collectLocalizedStrings(shown).map((hit) => [
      JSON.stringify(hit.path),
      hit,
    ]),
  );
  const writes: { path: (string | number)[]; value: LocalizedString }[] = [];
  for (const { path, value } of updates) {
    const refusal = localizedStringRefusal(protocol, value);
    if (refusal !== undefined) return fail(refusal);
    const hit = texts.get(JSON.stringify(path));
    if (!hit) return fail('not-localized-string');
    writes.push({ path: hit.path, value });
  }
  return {
    ok: true,
    protocol: withoutSuppliedWording(
      produce(shown, (draft) => {
        for (const { path, value } of writes) setAtPath(draft, path, value);
      }),
    ),
  };
};

export const changeLocale = (
  protocol: CurrentProtocol,
  from: LocaleTag,
  tag: string,
): LocaleOperationResult => {
  if (!isDeclared(protocol, from)) return fail('not-declared');
  const resolved = resolveNewLocale(protocol, tag);
  if (!resolved.ok) return fail(resolved.reason);
  const to = resolved.locale;
  const before = protocol.localization;
  return {
    ok: true,
    protocol: withLanguageChange(
      protocol,
      rewriteLocalizedStrings(protocol, movedLocale(from, to)),
      {
        before,
        after: {
          defaultLocale:
            before.defaultLocale === from ? to : before.defaultLocale,
          locales: before.locales.map((declared) =>
            declared === from ? to : declared,
          ),
        },
        renamed: { [from]: to },
      },
    ),
  };
};
