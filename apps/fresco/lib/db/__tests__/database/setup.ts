import { inject, vi } from 'vitest';

import { createDatabase } from './testDatabase';

// The global setup drops it at the end of the run. An `afterAll` here would not
// run for a test file that fails to load.
const database = await createDatabase(
  inject('databaseServerUrl'),
  inject('databaseTemplate'),
);

// `~/lib/db` reads these when a test file first imports it.
vi.stubEnv('DATABASE_URL', database.url);
vi.stubEnv('DATABASE_URL_UNPOOLED', database.url);
