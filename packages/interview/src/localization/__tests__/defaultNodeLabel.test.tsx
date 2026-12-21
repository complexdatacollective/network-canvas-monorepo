import { describe, expect, it } from 'vitest';

import {
  defaultNodeLabelText,
  defaultNodeLabelWording,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import { runtimeMessages } from '../../i18n/runtimeMessages';
import { SUPPLIED_WORDING } from '../../wording/suppliedWording';

const ENGLISH = runtimeMessages.defaultNodeLabel.defaultMessage;

describe('the starting Label, as the interview supplies its wording', () => {
  it('is the interview’s message in each language that Network Canvas supplies', () => {
    const wording = defaultNodeLabelWording(SUPPLIED_WORDING, ['en', 'fr']);
    expect(wording.en).toBe(ENGLISH);
    expect(wording.fr).toBeDefined();
    expect(wording.fr).not.toBe(ENGLISH);
  });

  it('is the wording of the supplied language that a regional variant belongs to', () => {
    expect(defaultNodeLabelWording(SUPPLIED_WORDING, ['en-AU'])).toEqual({
      'en-AU': ENGLISH,
    });
  });

  it('has no wording in a language that Network Canvas does not supply', () => {
    expect(defaultNodeLabelWording(SUPPLIED_WORDING, ['hu'])).toEqual({});
  });

  it('is written into a new node type in the names of its fixed definitions', () => {
    const wording = defaultNodeLabelWording(SUPPLIED_WORDING, ['en', 'fr']);
    const { label } = withDefaultNodeLabel({ name: 'Person' }, wording);
    expect(label).toEqual({
      en: defaultNodeLabelText(ENGLISH),
      fr: defaultNodeLabelText(wording.fr ?? ''),
    });
    expect(label.en).not.toContain('hasName');
  });
});
