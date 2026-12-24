import { afterAll, inject, vi } from 'vitest';

import { createDatabase, dropDatabase } from './testDatabase';

const serverUrl = inject('databaseServerUrl');
const database = await createDatabase(serverUrl, inject('databaseTemplate'));

// `~/lib/db` reads these when a test file first imports it.
vi.stubEnv('DATABASE_URL', database.url);
vi.stubEnv('DATABASE_URL_UNPOOLED', database.url);

afterAll(() => dropDatabase(serverUrl, database.name));
