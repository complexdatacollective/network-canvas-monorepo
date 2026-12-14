import type { IntlShape } from '@codaco/app-i18n/messages';
import {
  suppliedWordingIn,
  withSuppliedWording,
} from '@codaco/interview/supplied-wording';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { resolveDeclaredTranslation } from '@codaco/protocol-builder/localization/localizedText';
import { nameLocalizedText } from '@codaco/protocol-builder/localization/localizedTextNames';
import {
  analyzeProtocolLocalization,
  collectLocalizedStringFields,
  type CurrentProtocol,
  type DynamicValueSite,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringField,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type MessageArguments,
} from '@codaco/protocol-validation';

export type TranslationPlace =
  | Readonly<{ kind: 'stage'; stageId: string }>
  | Readonly<{ kind: 'codebook'; entity: 'node' | 'edge'; entityType: string }>
  | Readonly<{ kind: 'ego' }>
  | Readonly<{ kind: 'protocol' }>
  | Readonly<{ kind: 'interface' }>;

const locateTranslation = (
  protocol: CurrentProtocol,
  path: readonly (string | number)[],
): Readonly<{
  key: string;
  place: TranslationPlace;
  field: (string | number)[];
}> => {
  const [root, first, second] = path;
  if (root === 'stages' && typeof first === 'number') {
    const stageId = protocol.stages[first]?.id;
    if (stageId !== undefined)
      return {
        key: `stage:${stageId}`,
        place: { kind: 'stage', stageId },
        field: path.slice(2),
      };
  }
  if (root === 'codebook' && first === 'ego')
    return { key: 'ego', place: { kind: 'ego' }, field: path.slice(2) };
  if (
    root === 'codebook' &&
    (first === 'node' || first === 'edge') &&
    typeof second === 'string'
  )
    return {
      key: `${first}:${second}`,
      place: { kind: 'codebook', entity: first, entityType: second },
      field: path.slice(3),
    };
  if (root === 'interfaceText')
    return {
      key: 'interface',
      place: { kind: 'interface' },
      field: path.slice(1),
    };
  return { key: 'protocol', place: { kind: 'protocol' }, field: [...path] };
};

export type TranslationRow = Readonly<{
  path: readonly (string | number)[];
  field: readonly (string | number)[];
  format: LocalizedStringFormat;
  lines: LocalizedTextLines;
  assetBlocks?: true;
  value: LocalizedString;
  supplied?: LocalizedString;
  arguments?: MessageArguments;
  dynamicValues?: DynamicValueSite;
  schema: LocalizedStringField['schema'];
}>;

export type TranslationGroup = Readonly<{
  key: string;
  place: TranslationPlace;
  rows: readonly TranslationRow[];
}>;

const PLACE_ORDER: Record<TranslationPlace['kind'], number> = {
  stage: 0,
  codebook: 1,
  ego: 2,
  protocol: 3,
  interface: 4,
};

export function translationGroups(
  protocol: CurrentProtocol,
): readonly TranslationGroup[] {
  const shown = withSuppliedWording(protocol);
  const supplied = suppliedWordingIn(shown);
  const groups = new Map<
    string,
    { place: TranslationPlace; rows: TranslationRow[] }
  >();
  for (const hit of collectLocalizedStringFields(shown)) {
    const { key, place, field } = locateTranslation(shown, hit.path);
    const group = groups.get(key) ?? { place, rows: [] };
    groups.set(key, group);
    const wording = supplied(hit.path);
    group.rows.push({
      path: hit.path,
      field,
      format: hit.format,
      lines: hit.lines,
      ...(hit.assetBlocks === true && { assetBlocks: true as const }),
      value: hit.value,
      ...(wording === undefined ? {} : { supplied: wording }),
      schema: hit.schema,
      ...(hit.arguments === undefined ? {} : { arguments: hit.arguments }),
      ...(hit.dynamicValues === undefined
        ? {}
        : { dynamicValues: hit.dynamicValues }),
    });
  }
  return [...groups]
    .map(([key, group]) => ({ key, place: group.place, rows: group.rows }))
    .toSorted((a, b) => PLACE_ORDER[a.place.kind] - PLACE_ORDER[b.place.kind]);
}

export type LocaleCoverage = Readonly<{
  locale: LocaleTag;
  translated: number;
  missing: number;
}>;

export type LocalizationCoverage = Readonly<{
  total: number;
  locales: readonly LocaleCoverage[];
}>;

export function localizationCoverage(
  protocol: CurrentProtocol,
  groups: readonly TranslationGroup[],
): LocalizationCoverage {
  const { locales } = protocol.localization;
  const total = groups
    .flatMap((group) => group.rows)
    .filter((row) =>
      locales.some((locale) => Object.hasOwn(row.value, locale)),
    ).length;
  const missing = new Map<LocaleTag, number>();
  for (const warning of analyzeProtocolLocalization(
    withSuppliedWording(protocol),
  ))
    missing.set(warning.locale, (missing.get(warning.locale) ?? 0) + 1);
  return {
    total,
    locales: locales.map((locale) => {
      const count = missing.get(locale) ?? 0;
      return { locale, translated: total - count, missing: count };
    }),
  };
}

export function placeHeading(
  intl: IntlShape,
  protocol: CurrentProtocol,
  place: TranslationPlace,
): Readonly<{ text: string; lang?: LocaleTag }> {
  switch (place.kind) {
    case 'stage': {
      const index = protocol.stages.findIndex(({ id }) => id === place.stageId);
      const stage = protocol.stages[index];
      const label = resolveDeclaredTranslation(
        stage?.label,
        protocol.localization,
      );
      const kind =
        (stage && interfaceDisplayName(stage.type, intl)) ?? 'Unknown stage';
      return label === undefined || label.text === ''
        ? { text: `Stage ${index + 1}: ${kind}` }
        : {
            text: `Stage ${index + 1}: ${label.text} (${kind})`,
            ...(label.lang === undefined ? {} : { lang: label.lang }),
          };
    }
    case 'codebook': {
      const name =
        protocol.codebook[place.entity]?.[place.entityType]?.name ?? 'Untitled';
      return {
        text: `${place.entity === 'node' ? 'Node type' : 'Edge type'}: ${name}`,
      };
    }
    case 'ego':
      return { text: 'Ego (the participant)' };
    case 'interface':
      return { text: 'Interview wording' };
    case 'protocol':
      return { text: 'Protocol' };
    default: {
      const unhandled: never = place;
      throw new Error('Unhandled translation place', { cause: unhandled });
    }
  }
}

export function rowName(
  intl: IntlShape,
  protocol: CurrentProtocol,
  row: TranslationRow,
): string {
  const named = nameLocalizedText(intl, protocol, row.path);
  if (named !== undefined) return named.map(({ label }) => label).join(' › ');
  return row.field
    .map((segment) =>
      typeof segment === 'number' ? String(segment + 1) : segment,
    )
    .join(' › ');
}
