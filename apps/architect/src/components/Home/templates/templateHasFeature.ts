import type { BundledTemplate } from '~/templates';

import { templateDetails } from './templateDetails';
import { derivedFeatures, type TemplateFeature } from './templateFeatures';

/** Whether a template has a feature, by its protocol or by its tags. */
export const templateHasFeature = (
  { id, protocol }: BundledTemplate,
  feature: TemplateFeature,
): boolean =>
  derivedFeatures(protocol).has(feature) ||
  Boolean(templateDetails[id]?.tags.some((tag) => tag === feature));
