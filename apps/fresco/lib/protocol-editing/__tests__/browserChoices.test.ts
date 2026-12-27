import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { REVIEW_PROVIDERS } from '@codaco/protocol-builder-core/review/contract';
import { OWN_MODEL } from '@codaco/protocol-builder-core/review/ownModel';
import { emptyReviewRecord } from '@codaco/protocol-builder-core/review/record';

import {
  createPreferences,
  createPreviewOptions,
  createReviewStorage,
} from '../browserChoices';

const reviewStorage = createReviewStorage('ada');

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const refuseToStore = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });

it.each(['stored', 'refused'])(
  'remembers the choices on the next page when they are %s',
  async (outcome) => {
    if (outcome === 'refused') refuseToStore();
    createPreviewOptions().setOptions({ respectSkipLogic: true });
    createPreferences(outcome).dismissMissingTranslations(4);
    const record = await reviewStorage.read(outcome);
    await reviewStorage.write({ ...record, protocolId: outcome });

    expect(createPreviewOptions().options.getSnapshot()).toEqual({
      useSyntheticData: true,
      earlierStageData: false,
      respectSkipLogic: true,
    });
    const preferences = createPreferences(outcome);
    expect(preferences.dismissedMissingTranslations.getSnapshot()).toBe(4);
    expect(preferences.languageChooserNoteDismissed.getSnapshot()).toBe(false);
    expect(
      createPreferences('another').dismissedMissingTranslations.getSnapshot(),
    ).toBeNull();
    expect(await reviewStorage.read(outcome)).toEqual(record);
  },
);

it('tells whoever reads a choice that it changed', () => {
  const { options, setOptions } = createPreviewOptions();
  const listener = vi.fn();
  options.subscribe(listener);
  setOptions({ earlierStageData: true });
  expect(listener).toHaveBeenCalledOnce();
});

it('ignores what is stored in another form', async () => {
  localStorage.setItem('fresco:preview-options', '{"useSyntheticData":3}');
  localStorage.setItem('fresco:review:ada:one', '[');
  localStorage.setItem('fresco:review-writer:ada', '"nobody"');
  expect(createPreviewOptions().options.getSnapshot().useSyntheticData).toBe(
    true,
  );
  expect(await reviewStorage.read('one')).toMatchObject({ protocolId: 'one' });
  expect(reviewStorage.readSettings()).toMatchObject({ ownModel: null });
});

it('keeps the reviews and the model of one person from the next person', async () => {
  const ownModel = {
    address: 'https://models.example.org/v1',
    model: 'small',
    apiKey: 'test-value',
  };
  const record = { ...emptyReviewRecord('one'), shareReviews: true };
  await reviewStorage.write(record);
  reviewStorage.writeSettings({ writer: OWN_MODEL, ownModel });
  expect(await reviewStorage.read('one')).toEqual(record);
  expect(reviewStorage.readSettings()).toEqual({
    writer: OWN_MODEL,
    ownModel,
  });

  const next = createReviewStorage('ben');
  expect(await next.read('one')).toEqual(emptyReviewRecord('one'));
  expect(next.readSettings()).toEqual({
    writer: REVIEW_PROVIDERS[0],
    ownModel: null,
  });
});
