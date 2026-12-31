/**
 * Lets recorded violations pass, so that a rule can be an error for new code
 * while the old code is still being brought up to it. The record is written by
 * `scripts/lint-baseline.mjs`.
 */

import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { suppresses } from './directives.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

export const BASELINE_DIRECTORY = 'tooling/oxlint/baseline';

/** Set to `ignore`, every violation is reported as if none were recorded. */
export const BASELINE_VARIABLE = 'CODACO_LINT_BASELINE';

const WORKSPACE_GROUPS = new Set(['apps', 'packages', 'workers', 'tooling']);

/** One file for each workspace, so that concurrent branches rarely conflict. */
export const recordFileFor = (path) => {
  const [group, workspace, ...rest] = path.split('/');
  return WORKSPACE_GROUPS.has(group) && rest.length > 0
    ? `${group}/${workspace}.json`
    : 'root.json';
};

const records = new Map();

const readRecord = (name) => {
  if (!records.has(name)) {
    let record = {};
    try {
      record = JSON.parse(
        readFileSync(`${REPO_ROOT}${BASELINE_DIRECTORY}/${name}`, 'utf8'),
      );
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    records.set(name, record);
  }
  return records.get(name);
};

const recordedCount = (rule, filename) => {
  const path = relative(REPO_ROOT, filename).split(sep).join('/');
  return readRecord(recordFileFor(path))[rule]?.[path] ?? 0;
};

const withRecord = (ruleId, name, rule) => ({
  ...rule,
  create(context) {
    const reports = [];
    const visitor = rule.create(
      Object.create(context, {
        report: { value: (descriptor) => reports.push(descriptor) },
      }),
    );
    if (Object.keys(visitor).length === 0) return visitor;

    return {
      ...visitor,
      'Program:exit'(node) {
        visitor['Program:exit']?.(node);
        if (reports.length === 0) return;

        // oxlint drops these itself, and must see them to count the directive as used.
        const isSuppressed = suppresses(context.sourceCode, ruleId);
        const counted = [];
        for (const report of reports) {
          if (isSuppressed(report)) context.report(report);
          else counted.push(report);
        }

        const recorded = recordedCount(name, context.filename);
        if (counted.length <= recorded) return;
        for (const report of counted) {
          context.report({
            ...report,
            message: `${report.message} (${counted.length} in this file, ${recorded} recorded in ${BASELINE_DIRECTORY}.)`,
          });
        }
      },
    };
  },
});

export const withBaseline = (plugin, rules) =>
  process.env[BASELINE_VARIABLE] === 'ignore'
    ? rules
    : Object.fromEntries(
        Object.entries(rules).map(([name, rule]) => [
          name,
          withRecord(`${plugin}/${name}`, name, rule),
        ]),
      );
