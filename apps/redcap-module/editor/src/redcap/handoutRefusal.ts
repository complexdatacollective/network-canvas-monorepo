import {
  type CurrentProtocol,
  findBuiltInWordingProblems,
  findFinishStageTextProblems,
  findLabelCollisions,
  findMissingFallbackLanguage,
} from '@codaco/protocol-validation';

export function handoutRefusal(protocol: CurrentProtocol): string {
  const { defaultLocale } = protocol.localization;
  const [finish] = findFinishStageTextProblems(protocol);
  if (finish !== undefined)
    return `The finish stage has no ${finish.missing.join(' or ')} in ${finish.locale}`;
  const builtIn = findBuiltInWordingProblems(protocol);
  if (builtIn.length > 0)
    return `${builtIn.length} built-in ${builtIn.length === 1 ? 'string has' : 'strings have'} no wording in ${defaultLocale}`;
  const fallback = findMissingFallbackLanguage(protocol.localization);
  if (fallback !== undefined)
    return `The protocol names no fallback language, which its default language (${fallback}) needs`;
  if (findLabelCollisions(protocol).length > 0)
    return 'Labels participants choose between read the same';
  return '';
}
