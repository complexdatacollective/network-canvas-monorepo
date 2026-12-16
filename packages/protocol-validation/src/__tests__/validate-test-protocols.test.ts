import { describe, expect, it } from 'vitest';

import {
  CATEGORICAL_BIN_MAX_BINS,
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
  MigrationResultInvalidError,
  migrateProtocol,
  validateProtocol,
} from '../index.ts';
import { collectMigrationResources } from '../utils/dataFileColumns.ts';
import { extractProtocol } from '../utils/extractProtocol.ts';
import { downloadAndDecryptProtocols } from './utils.ts';

// Skip these tests if GITHUB_TOKEN is not available
const hasGitHubToken = !!process.env.GITHUB_TOKEN;

/**
 * The corpus, fetched while this file is being loaded rather than from a
 * `beforeAll`, because a test per protocol needs its cases before any hook has
 * run — and a test per protocol is the point.
 *
 * One loop over all ~90 of them shared a single budget and reported a failure
 * as the corpus stopping somewhere: `migrateProtocol` throws when what it
 * produced does not survive the current schema, which ends the loop, leaves every
 * protocol after it unvalidated, and names in the report only the rule that
 * was broken — never the protocol that broke it. Splitting the loop gives each
 * protocol a budget it cannot exhaust on another protocol's behalf, and puts
 * its filename in the title of whatever fails.
 *
 * The download is cached against the release asset's size, so this costs one
 * request when the corpus has not changed.
 */
/**
 * Protocols that schema 9 deliberately refuses, by the message every one of
 * their issues must carry. Each is refused for exactly that reason and nothing
 * else, so a new problem in one of them still fails the corpus.
 *
 * FGZ_SeBeMi (schema 5, last saved November 2021) has a Categorical Bin prompt
 * with eleven values. The interface lays out at most CATEGORICAL_BIN_MAX_BINS;
 * the researcher removes values in the schema 8 Architect before upgrading.
 */
const EXPECTED_REFUSALS: Readonly<Record<string, string>> = {
  'FGZ_SeBeMi_Protocol_version_1.9.netcanvas': `but at most ${CATEGORICAL_BIN_MAX_BINS} bins fit on the screen.`,
};

const protocolFiles = hasGitHubToken
  ? [...(await downloadAndDecryptProtocols()).entries()].map(
      ([filename, buffer]) => ({ filename, buffer }),
    )
  : [];

describe.skipIf(!hasGitHubToken)('Test protocols', () => {
  it('should have loaded protocols', () => {
    // Also the guard on the cases below: an empty corpus registers no tests at
    // all, which would otherwise read as a passing run.
    expect(protocolFiles.length).toBeGreaterThan(0);
  });

  it.for(protocolFiles)(
    'validates $filename',
    // Each protocol is extracted, migrated and validated inside its own test,
    // so the time that takes is charged to the protocol that takes it. Well
    // above the ~1s a protocol needs on a loaded runner, and well below the
    // 60s the whole corpus used to share.
    { timeout: 30_000 },
    async ({ filename, buffer }, ctx) => {
      const { protocol, assets } = await extractProtocol(buffer);

      // schemaVersion is typed as a number but legacy protocols carry it as a
      // numeric string ("1"); coerce those so they aren't wrongly skipped, while
      // still rejecting semver strings like "1.0.0" via the integer/range check.
      const rawVersion: unknown = protocol.schemaVersion ?? 0;
      const protocolVersion =
        typeof rawVersion === 'number' ? rawVersion : Number(rawVersion);

      // Skip protocols with non-numeric schema versions (e.g. semver strings
      // like "1.0.0"). Reported as a skip rather than passed over in a log
      // line, so a protocol this package validates nothing of is not counted
      // as one it validated.
      if (
        !Number.isInteger(protocolVersion) ||
        protocolVersion < 1 ||
        protocolVersion > CURRENT_SCHEMA_VERSION
      ) {
        ctx.skip(
          `unsupported schema version: ${String(protocol.schemaVersion)}`,
        );
      }

      const protocolName = filename.replace(/\.netcanvas$/, '');
      // What a host passes when it migrates an archive: the protocol's name,
      // the files that the archive contains, and the columns of each data
      // file that a stage creates nodes from.
      const dependencies = {
        name: protocolName,
        ...(await collectMigrationResources(protocol, assets)),
      };

      if (protocolVersion === CURRENT_SCHEMA_VERSION) {
        // Validate current-version protocols directly
        const protocolWithName = !('name' in protocol)
          ? { ...protocol, name: protocolName }
          : protocol;

        const startTime = Date.now();
        const result = await validateProtocol(protocolWithName);
        const duration = Date.now() - startTime;

        if (!result.success) {
          console.error(
            `Validation failed for ${filename} (${duration}ms):`,
            result.error,
          );
        }

        expect(result.success).toBe(true);
        return;
      }

      // Older versions are migrated to the current one, then validated.
      // `migrateProtocol` reports a migration that does not survive the
      // current schema by throwing, so it is logged here as well: that throw
      // is this corpus's likeliest failure and it carries nothing about which
      // protocol produced it.
      const expectedRefusal = EXPECTED_REFUSALS[filename];
      if (expectedRefusal !== undefined) {
        const refusal = (() => {
          try {
            migrateProtocol(protocol, undefined, dependencies);
          } catch (error) {
            return error;
          }
          return undefined;
        })();
        expect(refusal).toBeInstanceOf(MigrationResultInvalidError);
        const issues = JSON.parse(
          (refusal as Error).message.replace(
            'Migration resulted in invalid protocol: ',
            '',
          ),
        ) as { message: string }[];
        expect(issues.length).toBeGreaterThan(0);
        for (const issue of issues) {
          expect(issue.message).toContain(expectedRefusal);
        }
        return;
      }

      let migratedProtocol: CurrentProtocol;
      try {
        migratedProtocol = migrateProtocol(protocol, undefined, dependencies);
      } catch (error) {
        console.error(
          `Migration failed for ${filename} (v${protocolVersion} → v${CURRENT_SCHEMA_VERSION}):`,
          error,
        );
        throw error;
      }

      const migrationResult = await validateProtocol(migratedProtocol);

      if (!migrationResult.success) {
        console.error(
          `Migration validation failed for ${filename} (v${protocolVersion} → v${CURRENT_SCHEMA_VERSION}):`,
          migrationResult.error,
        );
      }

      expect(migrationResult.success).toBe(true);
    },
  );
});
