import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  createPreferences,
  createPreviewOptions,
  reviewStorage,
} from '../browserChoices';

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
  localStorage.setItem('fresco:review:one', '[');
  localStorage.setItem('fresco:review-writer', '"nobody"');
  expect(createPreviewOptions().options.getSnapshot().useSyntheticData).toBe(
    true,
  );
  expect(await reviewStorage.read('one')).toMatchObject({ protocolId: 'one' });
  expect(reviewStorage.readSettings()).toMatchObject({ ownModel: null });
});
