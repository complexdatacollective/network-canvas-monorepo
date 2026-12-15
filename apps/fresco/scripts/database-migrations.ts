export const BASELINE_MIGRATION = '0_init';

const MIGRATIONS_TABLE = '_prisma_migrations';

export type MigrationDatabase = {
  listTables: () => Promise<string[]>;
  resolveBaseline: () => void;
  schemaDiffers: () => boolean;
  appliedMigrations: () => Promise<string[]>;
  localMigrations: () => string[];
  deploy: () => void;
  log: (message: string) => void;
};

export function findPendingMigrations(
  local: readonly string[],
  applied: readonly string[],
): string[] {
  const appliedNames = new Set(applied);
  return local.filter((name) => !appliedNames.has(name)).toSorted();
}

export async function applyMigrations(db: MigrationDatabase): Promise<void> {
  const tables = await db.listTables();
  const historyExists = tables.includes(MIGRATIONS_TABLE);

  // A database created by `prisma db push` (Fresco's early betas) has the
  // baseline's tables but no migration history, so the baseline is recorded
  // as applied rather than run against tables that already exist.
  const applyWorkaround = !historyExists && tables.length > 0;
  db.log(`Should apply workaround: ${applyWorkaround}`);

  if (applyWorkaround) {
    db.log(
      `Workaround needed! Running: prisma migrate resolve --applied ${BASELINE_MIGRATION}`,
    );
    db.resolveBaseline();
  }

  const schemaDiffers = db.schemaDiffers();

  // The structural diff cannot see a migration that only changes data or adds
  // a constraint Prisma does not model, so pending migrations are checked too.
  const applied =
    historyExists || applyWorkaround ? await db.appliedMigrations() : [];
  const pending = findPendingMigrations(db.localMigrations(), applied);

  if (pending.length > 0) {
    db.log(`Pending migrations: ${pending.join(', ')}`);
  }

  if (!schemaDiffers && pending.length === 0) {
    db.log('No migrations needed.');
    return;
  }

  const reasons = [
    schemaDiffers ? 'the database schema differs from schema.prisma' : null,
    pending.length > 0 ? `${pending.length} migration(s) are pending` : null,
  ].filter((reason) => reason !== null);

  db.log(`Running: prisma migrate deploy (${reasons.join('; ')})`);
  db.deploy();
  db.log('Migrations applied successfully.');
}
