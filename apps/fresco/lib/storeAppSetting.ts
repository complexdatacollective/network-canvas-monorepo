import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { type AppSetting } from '~/schemas/appSettings';

const REDACTED_KEYS: AppSetting[] = [
  'uploadThingToken',
  's3SecretAccessKey',
  's3AccessKeyId',
];

/** Stores a setting that the caller has authorized and validated. */
export async function storeAppSetting(
  key: AppSetting,
  value: string,
  username: string,
): Promise<void> {
  await prisma.appSettings.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });

  safeUpdateTag(`appSettings-${key}`);

  const displayValue = REDACTED_KEYS.includes(key) ? '[REDACTED]' : value;
  await addEvent(
    'Setting Changed',
    `"${username}" changed "${key}" to "${displayValue}"`,
    {
      kind: 'settingChanged',
      values: { username, setting: key, value: displayValue },
    },
  );
}
